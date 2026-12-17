begin;

create table public.collaborative_notepads (
  id uuid primary key,
  owner_id uuid not null references auth.users(id),
  name text not null check (length(trim(name)) between 1 and 80),
  department text references public.task_departments(name),
  colleagues text[] not null default '{}',
  shared boolean not null default false,
  check (not shared or department is not null or cardinality(colleagues)>0)
);
alter table public.collaborative_notepads enable row level security;
revoke all on public.collaborative_notepads from public,anon,authenticated;
grant select on public.collaborative_notepads to authenticated;

alter table public.tasks
  add column collaborative_notepad uuid references public.collaborative_notepads(id),
  add column notebook_private boolean not null default false,
  add constraint collaborative_task_context check (
    (collaborative_notepad is null and not notebook_private) or
    (collaborative_notepad is not null and project_id is null and activity_id is null and request_type='Task' and not private)
  );
create index tasks_collaborative_notepad on public.tasks(collaborative_notepad) where collaborative_notepad is not null;
grant select(collaborative_notepad,notebook_private) on public.tasks to authenticated;

create function centurian_internal.notepad_member(book public.collaborative_notepads)
returns boolean language sql stable security invoker set search_path='' as $$
  select public.company_user() and (book.owner_id=auth.uid() or (book.shared and (
    public.company_email()=any(book.colleagues) or (book.department is not null and
      exists(select 1 from public.task_members m where m.email=public.company_email() and m.active
        and book.department=any(m.view_departments||m.edit_departments)))
  )));
$$;
revoke all on function centurian_internal.notepad_member(public.collaborative_notepads) from public,anon;
grant execute on function centurian_internal.notepad_member(public.collaborative_notepads) to authenticated;
create policy collaborative_notepads_read on public.collaborative_notepads for select to authenticated
  using (centurian_internal.notepad_member(collaborative_notepads));

-- A visible child must also have a visible ancestor chain. The lookup bypasses
-- task RLS only inside this predicate, so the policy never recurses into itself.
create function centurian_internal.notebook_task_visible_to(task_id uuid,viewer text)
returns boolean language sql stable security definer set search_path='' as $$
  with recursive chain as (
    select t.id,t.parent_id,t.created_by,t.owner,t.notebook_private,t.collaborative_notepad,t.archived_at
      from public.tasks t where t.id=task_id and t.collaborative_notepad is not null
    union
    select t.id,t.parent_id,t.created_by,t.owner,t.notebook_private,t.collaborative_notepad,t.archived_at
      from public.tasks t join chain on chain.parent_id=t.id and chain.collaborative_notepad=t.collaborative_notepad
  )
  select count(*)>0 and coalesce(bool_and(
    chain.archived_at is null and
    case when chain.notebook_private then viewer in (chain.created_by,coalesce(chain.owner,''))
      else exists(select 1 from auth.users u where u.id=b.owner_id and lower(u.email)=viewer)
        or (b.shared and (viewer=any(b.colleagues) or exists(
          select 1 from public.task_members m where m.active and m.email=viewer
            and b.department=any(m.view_departments||m.edit_departments)
        ))) end
  ),false)
  from chain join public.collaborative_notepads b on b.id=chain.collaborative_notepad;
$$;
-- The email-based form is internal. Only the policy-facing predicate accepts
-- a task ID from the browser and it always evaluates the current identity.
revoke all on function centurian_internal.notebook_task_visible_to(uuid,text) from public,anon,authenticated;
create function centurian_internal.notebook_task_visible(task_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select public.company_user() and centurian_internal.notebook_task_visible_to(task_id,public.company_email());
$$;
revoke all on function centurian_internal.notebook_task_visible(uuid) from public,anon;
grant execute on function centurian_internal.notebook_task_visible(uuid) to authenticated;

create policy notepad_task_read on public.tasks for select to authenticated
  using (collaborative_notepad is not null and centurian_internal.notebook_task_visible(id));
create policy notepad_task_privacy on public.tasks as restrictive for select to authenticated
  using (collaborative_notepad is null or centurian_internal.notebook_task_visible(id));
create policy notepad_task_edit_path on public.tasks as restrictive for update to authenticated
  using (collaborative_notepad is null) with check (collaborative_notepad is null);
create policy notepad_task_insert_path on public.tasks as restrictive for insert to authenticated
  with check (collaborative_notepad is null);

-- Legacy notifications and dual-linked messages must also respect task RLS.
create policy notepad_notification_task on public.task_notifications as restrictive for select to authenticated
  using (exists(select 1 from public.tasks t where t.id=task_id));
create policy notepad_message_task on public.centurian_messages as restrictive for all to authenticated
  using (task_id is null or exists(select 1 from public.tasks t where t.id=task_id))
  with check (task_id is null or exists(select 1 from public.tasks t where t.id=task_id));
create policy notepad_workspace_link on public.centurian_space_tasks as restrictive for insert to authenticated
  with check (exists(select 1 from public.tasks t where t.id=task_id and t.collaborative_notepad is null));

create or replace function centurian_internal.guard_task_parent()
returns trigger language plpgsql security definer set search_path='' as $$
declare target public.tasks%rowtype;
begin
  if new.parent_id is not distinct from old.parent_id then return new; end if;
  perform pg_advisory_xact_lock(15122026);
  if old.archived_at is not null or old.status = 'Cancelled' or old.request_type <> 'Task'
    or not public.company_user() or (old.project_id is not null and not centurian_internal.beta_access(old.project_id))
    or not public.member_permission('subtasks') then
    raise exception 'Task hierarchy editing is unavailable';
  end if;
  if new.parent_id is null then return new; end if;
  select * into target from public.tasks where id=new.parent_id;
  if not found or target.project_id is distinct from old.project_id
    or target.private is distinct from old.private
    or target.activity_id is distinct from old.activity_id
    or target.follows_programme is distinct from old.follows_programme
    or (old.project_id is null and target.project is distinct from old.project)
    or target.archived_at is not null or target.status in ('Complete','Cancelled') or target.request_type <> 'Task'
    or (not public.task_admin() and (target.private or target.owner is distinct from public.company_email())
      and not coalesce(current_setting('centurian.notepad_write',true)='on' and old.collaborative_notepad is not null
        and target.collaborative_notepad=old.collaborative_notepad and centurian_internal.notebook_task_visible(target.id),false)) then
    raise exception 'Choose an editable master in the same project and programme context';
  end if;
  if exists(
    with recursive ancestors(id,parent_id) as (
      select target.id,target.parent_id
      union
      select t.id,t.parent_id from public.tasks t join ancestors a on t.id=a.parent_id
    ) select 1 from ancestors where id=old.id
  ) then raise exception 'A task cannot be nested beneath itself or its descendants'; end if;
  return new;
end;
$$;

create function centurian_internal.guard_notebook_tree()
returns trigger language plpgsql security definer set search_path='' as $$
declare parent_book uuid;
begin
  if new.parent_id is not null then
    select collaborative_notepad into parent_book from public.tasks where id=new.parent_id for share;
    if new.collaborative_notepad is distinct from parent_book then
      raise exception 'A notebook task and its master must belong to the same notebook';
    end if;
  end if;
  if tg_op='UPDATE' and new.collaborative_notepad is distinct from old.collaborative_notepad
    and exists(select 1 from public.tasks c where c.parent_id=new.id) then
    raise exception 'A master with children cannot change notebook access';
  end if;
  return new;
end;
$$;
revoke all on function centurian_internal.guard_notebook_tree() from public,anon,authenticated;
create trigger cn_guard_notebook_tree before insert or update of parent_id,collaborative_notepad on public.tasks
  for each row execute function centurian_internal.guard_notebook_tree();

-- Only the checked internals can write ACLs. Public wrappers preserve the request identity.
create function centurian_internal.configure_notepad(p_id uuid,p_name text,p_shared boolean,p_department text,
  p_colleagues text[],p_adopt uuid[])
returns void language plpgsql security definer set search_path='' as $$
declare book public.collaborative_notepads%rowtype; adopted uuid; caller text:=public.company_email();
begin
  if not public.company_user() or p_id is null or p_shared is null then raise exception 'Notebook unavailable'; end if;
  if not p_shared and coalesce(cardinality(p_adopt),0)>0 then raise exception 'Select a shared notebook first'; end if;
  if p_department is not null and not exists(select 1 from public.task_departments d where d.name=p_department and d.active)
    then raise exception 'Choose an active department'; end if;
  if p_department is not null and not (public.task_admin() or public.member_permission('view_department',p_department)
      or public.member_permission('edit_department',p_department)) then raise exception 'Choose one of your departments'; end if;
  if exists(select 1 from unnest(p_colleagues) as invited(email) where invited.email is null or not exists(
    select 1 from public.task_members m where m.email=invited.email and m.active))
    then raise exception 'Choose active colleagues'; end if;
  insert into public.collaborative_notepads(id,owner_id,name) values(p_id,auth.uid(),trim(p_name)) on conflict do nothing;
  select * into book from public.collaborative_notepads where id=p_id for update;
  if book.owner_id is distinct from auth.uid() then raise exception 'Only the notebook owner can change sharing'; end if;
  update public.collaborative_notepads set name=trim(p_name),shared=p_shared,
    department=case when p_shared then p_department end,
    colleagues=case when p_shared then coalesce(p_colleagues,'{}') else '{}' end where id=p_id;
  if p_shared and not book.shared then
    -- Publishing a formerly private pad requires explicit task selection.
    -- Existing task-level overrides stay private even if the caller includes them.
    update public.tasks t set notebook_private=true where t.collaborative_notepad=p_id
      and not t.notebook_private and not (
        t.created_by=caller and t.id=any(coalesce(p_adopt,'{}')) and t.parent_id is null
        and not exists(select 1 from public.tasks c where c.parent_id=t.id)
      );
  end if;
  foreach adopted in array coalesce(p_adopt,'{}') loop
    if exists(select 1 from public.tasks t where t.id=adopted and t.collaborative_notepad=p_id
      and t.created_by=caller and not t.notebook_private and t.parent_id is null) then
      continue;
    end if;
    update public.tasks t set collaborative_notepad=p_id
    where t.id=adopted and t.created_by=caller and (t.owner=caller or t.owner is null)
      and t.collaborative_notepad is null and t.project_id is null and t.activity_id is null and t.project in ('','Standalone')
      and t.parent_id is null and t.request_type='Task' and not t.private and t.archived_at is null
      and not exists(select 1 from public.tasks c where c.parent_id=t.id)
      and not exists(select 1 from public.centurian_space_tasks l where l.task_id=t.id);
    if not found then raise exception 'Only your standalone tasks without project links or children can be shared from an existing pad'; end if;
  end loop;
end;
$$;

create function centurian_internal.write_notepad_task(p_id uuid,p_book uuid,p_parent uuid,p_department text,
  p_description text,p_private boolean,p_changes jsonb,p_version timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare book public.collaborative_notepads%rowtype; existing public.tasks%rowtype;
  caller text:=public.company_email(); assignee text; parent public.tasks%rowtype;
begin
  if not public.company_user() or p_id is null then raise exception 'Task unavailable'; end if;
  select * into existing from public.tasks where id=p_id for update;
  if found then
    if existing.collaborative_notepad is null or not centurian_internal.notebook_task_visible(p_id) then raise exception 'Task unavailable'; end if;
    if p_version is null then
      if existing.created_by=caller and existing.collaborative_notepad=p_book then return p_id; end if;
      raise exception 'Task unavailable';
    end if;
    if existing.updated_at is distinct from p_version or existing.status='Cancelled' then raise exception 'Refresh this task before retrying'; end if;
    -- Explicit access changes belong to the creator, never the pad owner or administrator by default.
    if (p_changes ? 'private' or p_changes ? 'owner') and existing.created_by<>caller then raise exception 'Only the task creator can change task access'; end if;
    if p_changes-'description'-'status'-'due'-'priority'-'owner'-'private'-'parent_id'<>'{}'::jsonb then raise exception 'Unsupported task change'; end if;
    if p_changes ? 'status' and (p_changes->>'status' not in ('To do','Complete') or
      (p_changes->>'status'='Complete' and not public.member_permission('complete'))) then raise exception 'Completion permission required'; end if;
    assignee:=case when p_changes ? 'owner' then p_changes->>'owner' else existing.owner end;
    if p_changes ? 'owner' and assignee is not null and not exists(
      select 1 from public.task_members m where m.email=assignee and m.active
    ) then raise exception 'Choose an active employee'; end if;
    if p_changes ? 'description' and coalesce(length(trim(p_changes->>'description')),0) not between 1 and 4000
      then raise exception 'Enter a task of up to 4,000 characters'; end if;
    if p_changes ? 'parent_id' then
      if existing.created_by<>caller or not public.member_permission('subtasks') then
        raise exception 'Only the task creator can change its master';
      end if;
      if exists(with recursive ancestors as (
        select id,parent_id,notebook_private from public.tasks where id=existing.parent_id
        union
        select t.id,t.parent_id,t.notebook_private from public.tasks t join ancestors a on t.id=a.parent_id
      ) select 1 from ancestors where notebook_private) then
        raise exception 'An action cannot move out from under a private master';
      end if;
    end if;
    perform set_config('centurian.notepad_write','on',true);
    update public.tasks set
      description=coalesce(trim(p_changes->>'description'),description),
      status=coalesce(p_changes->>'status',status),
      due=case when p_changes ? 'due' then (p_changes->>'due')::date else due end,
      priority=coalesce(p_changes->>'priority',priority),
      parent_id=case when p_changes ? 'parent_id' then (p_changes->>'parent_id')::uuid else parent_id end,
      owner=assignee, notebook_private=coalesce((p_changes->>'private')::boolean,notebook_private)
    where id=p_id;
    perform set_config('centurian.notepad_write','off',true);
    return p_id;
  end if;
  if p_version is not null or not public.member_permission('submit') then raise exception 'Task unavailable'; end if;
  select * into book from public.collaborative_notepads where id=p_book for share;
  if not found or not centurian_internal.notepad_member(book) then raise exception 'Notebook unavailable'; end if;
  if p_parent is not null then
    select * into parent from public.tasks where id=p_parent for share;
    if not found or parent.collaborative_notepad is distinct from p_book or
      not centurian_internal.notebook_task_visible(p_parent) or not public.member_permission('subtasks')
      or parent.status in ('Complete','Cancelled') then raise exception 'Master unavailable'; end if;
  end if;
  if coalesce(length(trim(p_description)),0) not between 1 and 4000 then raise exception 'Enter a task of up to 4,000 characters'; end if;
  p_department:=coalesce(parent.department,book.department,p_department);
  if not exists(select 1 from public.task_departments d where d.name=p_department and d.active) then raise exception 'Choose an active department'; end if;
  insert into public.tasks(id,project,description,department,owner,parent_id,collaborative_notepad,notebook_private)
    values(p_id,'Standalone',trim(p_description),p_department,null,p_parent,p_book,coalesce(p_private,false) or coalesce(parent.notebook_private,false));
  return p_id;
end;
$$;

CREATE OR REPLACE FUNCTION public.task_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if tg_op='INSERT' then new.created_at=now();new.updated_at=now();if not public.task_admin() then new.archived_at=null;end if;return new;end if;
 if not public.task_admin() and not coalesce(current_user not in ('anon','authenticated')
   and old.collaborative_notepad is not null and current_setting('centurian.notepad_write',true)='on',false) then
 if new.private is distinct from old.private or new.archived_at is distinct from old.archived_at or new.status='Cancelled' then raise exception 'Administrator permission required';end if;
 if new.owner is distinct from old.owner and not public.member_permission('allocate') then raise exception 'Allocation permission required';end if;
 if (new.project is distinct from old.project or new.description is distinct from old.description or new.department is distinct from old.department or new.priority is distinct from old.priority or (new.due is distinct from old.due and not (old.owner is not distinct from public.company_email() and public.member_permission('edit_own')
    and old.request_type='Task' and old.activity_id is null)
    and not coalesce(current_user <> 'authenticated' and current_setting('centurian.beta_propagate',true)='on',false))) and not public.member_permission('edit_department',old.department) then raise exception 'Department editing permission required';end if;
 if new.status='Complete' and old.status<>'Complete' and not public.member_permission('complete') then raise exception 'Completion permission required';end if;
 end if;
 new.id=old.id;new.created_by=old.created_by;new.created_at=old.created_at;
 new.updated_at=case when (to_jsonb(new)-'updated_at') is distinct from (to_jsonb(old)-'updated_at') then now() else old.updated_at end;return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.request_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare parent_task public.tasks%rowtype;
begin
 if tg_op='INSERT' then
  if new.parent_id is not null then
   select * into parent_task from public.tasks where id=new.parent_id;
   if not found or (new.collaborative_notepad is null and not public.task_admin() and (parent_task.private or parent_task.owner is distinct from public.company_email())) then raise exception 'Only the parent owner or administrator can create linked tasks'; end if;
   if parent_task.status in ('Complete','Cancelled') then raise exception 'Reopen the parent task first'; end if;
   new.private=parent_task.private; new.project=parent_task.project;
   if new.private then new.owner=public.company_email(); end if;
  end if;
  if new.request_type in ('Review','Escalation') then
   if new.parent_id is null then raise exception 'A linked review requires a parent task'; end if;
   new.department=parent_task.department;
   new.owner=case when parent_task.private then public.company_email() else public.request_route(new.request_type,new.department,new.request_details) end;
   new.status='To do'; new.priority=case when new.request_type='Escalation' then 'Urgent' else 'High' end;
  elsif new.request_type in ('RFQ','RFP') then
   new.department=case when new.request_type='RFP' then 'Procurement' else 'Estimating' end;
   new.request_stage=case when new.request_type='RFP' then 'Submitted' else 'Received' end;
   if not new.private and (not public.task_admin() or new.owner is null) then new.owner=public.request_route(new.request_type,new.department,new.request_details); end if;
  elsif new.request_type in ('Task','Tender') and not new.private and new.owner is null and new.collaborative_notepad is null then
   new.owner=public.request_route(new.request_type,new.department,new.request_details);
  end if;
 else
  -- Ordinary task hierarchy changes are validated by cn_guard_task_parent.
  if not public.task_admin() and (new.request_type is distinct from old.request_type or new.request_details is distinct from old.request_details) then raise exception 'Only the administrator can amend request type or details'; end if;
  if new.request_type is distinct from old.request_type then
   if old.request_type in ('Review','Escalation') or new.request_type in ('Review','Escalation') then raise exception 'Linked reviews and escalations cannot be reclassified'; end if;
   new.request_stage=case new.request_type when 'RFP' then 'Submitted' when 'RFQ' then 'Received' else '' end;
   new.po_reference='';
   if new.request_type='RFP' then new.department='Procurement'; elsif new.request_type='RFQ' then new.department='Estimating'; end if;
  end if;
 end if;
 if new.request_type='RFP' then
  if new.request_stage not in ('Submitted','Quoting','Ordered','Goods received') then raise exception 'Invalid purchasing stage'; end if;
  if new.request_stage in ('Ordered','Goods received') and trim(new.po_reference)='' then raise exception 'A purchase order reference is required'; end if;
  if new.status='Complete' and new.request_stage<>'Goods received' then raise exception 'Record receipt before completing this RFP'; end if;
 elsif new.request_type='RFQ' then
  if new.request_stage not in ('Received','Estimating','Review','Issued') then raise exception 'Invalid RFQ stage'; end if;
 end if;
 return new;
end $function$;

create function public.configure_notepad(p_id uuid,p_name text,p_shared boolean,p_department text,p_colleagues text[],p_adopt uuid[])
returns void language sql security definer set search_path='' as $$
  select centurian_internal.configure_notepad(p_id,p_name,p_shared,p_department,p_colleagues,p_adopt);
$$;
create function public.write_notepad_task(p_id uuid,p_book uuid default null,p_parent uuid default null,p_department text default null,
  p_description text default null,p_private boolean default false,p_changes jsonb default '{}',p_version timestamptz default null)
returns uuid language sql security definer set search_path='' as $$
  select centurian_internal.write_notepad_task(p_id,p_book,p_parent,p_department,p_description,p_private,p_changes,p_version);
$$;
revoke all on function public.configure_notepad(uuid,text,boolean,text,text[],uuid[]),
  centurian_internal.configure_notepad(uuid,text,boolean,text,text[],uuid[]),
  public.write_notepad_task(uuid,uuid,uuid,text,text,boolean,jsonb,timestamptz),
  centurian_internal.write_notepad_task(uuid,uuid,uuid,text,text,boolean,jsonb,timestamptz) from public,anon;
grant execute on function public.configure_notepad(uuid,text,boolean,text,text[],uuid[]),
  public.write_notepad_task(uuid,uuid,uuid,text,text,boolean,jsonb,timestamptz) to authenticated;
revoke all on function centurian_internal.configure_notepad(uuid,text,boolean,text,text[],uuid[]),
  centurian_internal.write_notepad_task(uuid,uuid,uuid,text,text,boolean,jsonb,timestamptz) from authenticated;
create or replace function centurian_internal.discussion_audience(p_space uuid,p_task uuid)
returns table(email text,display_name text,departments text[])
language sql stable security definer set search_path='' as $$
  with accounts as (
    select m.email,m.display_name,m.view_departments||m.edit_departments departments,
      m.can_view_own,m.can_view_unallocated,m.can_rfq,m.can_rfp,
      exists(select 1 from public.task_admins a where a.email=m.email) admin
    from public.task_members m where m.active
    union all
    select a.email,split_part(a.email,'@',1),'{}',false,false,true,true,true
    from public.task_admins a where not exists(select 1 from public.task_members m where m.active and m.email=a.email)
  )
  select a.email,a.display_name,a.departments
  from accounts a
  left join public.tasks t on t.id=p_task
  where a.email ~ '^[a-z0-9_+.-]+@butterfieldsigns\.co\.uk$'
    and (
      (p_space is not null and p_task is null and exists(select 1 from public.centurian_spaces s where s.id=p_space)
        and (a.admin or exists(select 1 from public.centurian_space_members sm where sm.space_id=p_space and sm.email=a.email)))
      or (p_space is null and t.collaborative_notepad is not null and centurian_internal.notebook_task_visible_to(t.id,a.email))
      or (p_space is null and t.id is not null and t.collaborative_notepad is null
        and (a.admin or (not t.private and t.archived_at is null
          and (t.owner=a.email or (t.created_by=a.email and a.can_view_own)
            or (t.owner is null and a.can_view_unallocated) or t.department=any(a.departments))
          and (t.request_type<>'RFQ' or a.can_rfq) and (t.request_type<>'RFP' or a.can_rfp)))
        and (t.project_id is null or a.admin or exists(
          select 1 from public.centurian_space_members sm where sm.space_id=t.project_id and sm.email=a.email)))
    );
$$;

alter policy task_evidence_add on storage.objects with check(
  bucket_id='task-evidence' and public.company_user()
  and exists(select 1 from public.tasks t where t.id::text=split_part(objects.name,'/',1)
    and (t.collaborative_notepad is not null or public.task_admin() or (not t.private and t.owner=public.company_email())))
  and (split_part(objects.name,'/',2)<>'cn-upload' or split_part(objects.name,'/',3)=auth.uid()::text)
);
create or replace function public.send_task_attachments(p_task uuid,p_submission uuid,p_body text,p_files jsonb,p_reply uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare caller text:=public.company_email(); listing jsonb;
begin
  if not public.company_user() or p_submission is null or jsonb_typeof(p_files) is distinct from 'array'
    or not exists(select 1 from centurian_internal.discussion_audience(null,p_task) a where a.email=caller)
    or not exists(select 1 from public.tasks t where t.id=p_task and t.archived_at is null
      and (t.collaborative_notepad is not null or public.task_admin() or (not t.private and t.owner=caller))) then
    raise exception 'Task attachment submission unavailable';
  end if;
  if jsonb_array_length(p_files) not between 1 and 20 then raise exception 'Choose up to twenty files'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_submission::text,1515));
  for listing in select value from jsonb_array_elements(p_files) loop
    if split_part(listing->>'object_path','/',1) is distinct from p_task::text
      or split_part(listing->>'object_path','/',2) is distinct from 'cn-upload'
      or split_part(listing->>'object_path','/',3) is distinct from auth.uid()::text then
      raise exception 'Invalid attachment path';
    end if;
    perform 1 from storage.objects o where o.bucket_id='task-evidence' and o.name=listing->>'object_path' for share;
    if not found then raise exception 'Attachment upload not found'; end if;
  end loop;
  if p_body is not null then
    insert into public.centurian_messages(id,task_id,body,reply_to)
      values(p_submission,p_task,p_body,p_reply) on conflict(id) do nothing;
    if not exists(select 1 from public.centurian_messages m where m.id=p_submission and m.task_id=p_task
      and m.author=caller and m.body=p_body and m.reply_to is not distinct from p_reply) then
      raise exception 'Message submission mismatch';
    end if;
  end if;
  for listing in select value from jsonb_array_elements(p_files) loop
    insert into public.centurian_task_files(object_path,task_id,message_id,file_name,uploader)
      values(listing->>'object_path',p_task,case when p_body is not null then p_submission end,listing->>'file_name',caller)
      on conflict(object_path) do nothing;
    if not exists(select 1 from public.centurian_task_files f where f.object_path=listing->>'object_path'
      and f.task_id=p_task and f.uploader=caller and f.message_id is not distinct from case when p_body is not null then p_submission end) then
      raise exception 'Attachment submission mismatch';
    end if;
  end loop;
  return case when p_body is not null then p_submission end;
end;
$$;
commit;
