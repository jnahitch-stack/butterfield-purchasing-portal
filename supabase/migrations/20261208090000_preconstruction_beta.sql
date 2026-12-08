begin;

create table public.beta_settings (
  singleton boolean primary key default true check (singleton),
  creation_enabled boolean not null default true,
  require_project_on_new_tasks boolean not null default false
);
insert into public.beta_settings default values;
create table public.beta_projects (
  id uuid primary key references public.centurian_spaces(id),
  customer text not null check (length(trim(customer)) between 1 and 200),
  site text not null check (length(trim(site)) between 1 and 200),
  reference text not null default '' check (length(reference)<=200),
  created_by text not null
);
create table public.beta_programme (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.beta_projects(id),
  label text not null check (length(trim(label)) between 1 and 200),
  position integer not null,
  milestone boolean not null default false,
  starts date,
  finish date,
  version integer not null default 1,
  unique (id, project_id),
  check ((starts is null and finish is null)
    or (finish is not null and (milestone and starts is null
      or not milestone and starts is not null and starts <= finish)))
);
alter table public.tasks
  add column project_id uuid references public.beta_projects(id),
  add column activity_id uuid,
  add column follows_programme boolean not null default false,
  add column deadline_offset integer,
  add constraint beta_activity_project foreign key (activity_id,project_id) references public.beta_programme(id,project_id),
  add constraint beta_task_activity check (activity_id is null or project_id is not null),
  add constraint beta_task_deadline check (not follows_programme or activity_id is not null);
alter table public.tasks alter column follows_programme set default true;
create index beta_tasks_activity on public.tasks(activity_id);
create index beta_tasks_project on public.tasks(project_id);
alter table public.beta_settings enable row level security;
alter table public.beta_projects enable row level security;
alter table public.beta_programme enable row level security;
revoke all on public.beta_settings,public.beta_projects,public.beta_programme from public,anon,authenticated;
grant select on public.beta_settings,public.beta_projects,public.beta_programme to authenticated;
grant update(creation_enabled) on public.beta_settings to authenticated;
grant select(project_id,activity_id,follows_programme,deadline_offset) on public.tasks to authenticated;
grant insert(id,project_id,activity_id,follows_programme),update(project_id,follows_programme)
on public.tasks to authenticated;
create policy beta_settings_read on public.beta_settings for select to authenticated using (public.company_user());
create policy beta_settings_update on public.beta_settings for update to authenticated using (public.task_admin()) with check (public.task_admin());
create policy beta_project_read on public.beta_projects for select to authenticated using (
  exists(select 1 from public.centurian_spaces s where s.id=beta_projects.id)
);
create policy beta_programme_read on public.beta_programme for select to authenticated using (
  exists(select 1 from public.beta_projects p where p.id=project_id)
);

-- Existing task policies continue to apply. Project membership adds a second
-- boundary and legacy tasks with no project retain their original rules.
create policy beta_task_scope on public.tasks as restrictive for all to authenticated
using (project_id is null or exists(select 1 from public.beta_projects p where p.id=project_id))
with check (project_id is null or exists(select 1 from public.beta_projects p where p.id=project_id));

create function centurian_internal.beta_access(p_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select public.company_user() and exists (
    select 1 from public.beta_projects p where p.id=p_id and
      (public.task_admin() or exists(select 1 from public.centurian_space_members m
        where m.space_id=p.id and m.email=public.company_email()))
  );
$$;
revoke all on function centurian_internal.beta_access(uuid) from public,anon,authenticated;

create function public.beta_create_project(p_id uuid,p_name text,p_customer text,p_site text,p_reference text)
returns uuid language plpgsql security definer set search_path='' as $$
begin
  if not public.company_user() or p_id is null then raise exception 'Active account required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text,1208));
  if exists(select 1 from public.beta_projects where id=p_id and created_by=public.company_email()) then
    return p_id;
  end if;
  if not exists(select 1 from public.beta_settings where creation_enabled for share) then
    raise exception 'Project creation is switched off';
  end if;
  insert into public.centurian_spaces(id,name) values(p_id,trim(p_name));
  insert into public.beta_projects values(p_id,trim(p_customer),trim(p_site),coalesce(trim(p_reference),''),public.company_email());
  if not public.task_admin() or exists(select 1 from public.task_members where email=public.company_email() and active) then
    insert into public.centurian_space_members(space_id,email) values(p_id,public.company_email());
  end if;
  insert into public.beta_programme(project_id,label,position)
    select p_id,label,ord from unnest(array['Quote','Survey','Design','Manufacture','Install']) with ordinality t(label,ord);
  return p_id;
end;
$$;

create function public.beta_add_item(p_project uuid,p_id uuid,p_label text,p_milestone boolean)
returns uuid language plpgsql security definer set search_path='' as $$
begin
  if not centurian_internal.beta_access(p_project) then raise exception 'Project access denied'; end if;
  perform 1 from public.beta_projects where id=p_project for update;
  insert into public.beta_programme(id,project_id,label,position,milestone)
    select p_id,p_project,trim(p_label),coalesce(max(position),0)+1,p_milestone
    from public.beta_programme where project_id=p_project
    on conflict(id) do nothing;
  if not exists(select 1 from public.beta_programme where id=p_id and project_id=p_project) then
    raise exception 'Programme identifier already in use';
  end if;
  return p_id;
end;
$$;

create function centurian_internal.beta_deadline_anchor(p_item uuid,p_project uuid)
returns table(finish date) language sql security definer set search_path='' as $$
  select a.finish from public.beta_programme a
  where a.id=p_item and a.project_id=p_project and centurian_internal.beta_access(p_project) for share;
$$;
revoke all on function centurian_internal.beta_deadline_anchor(uuid,uuid) from public,anon;
revoke all on function centurian_internal.beta_deadline_anchor(uuid,uuid) from authenticated;

create function centurian_internal.beta_task_context()
returns trigger language plpgsql security definer set search_path='' as $$
declare parent_task public.tasks%rowtype; anchor date; project_name text; propagate boolean;
begin
  propagate := current_user <> 'authenticated' and current_setting('centurian.beta_propagate',true)='on';
  if tg_op='INSERT' and new.parent_id is not null then
    select * into parent_task from public.tasks where id=new.parent_id;
    if not found then raise exception 'Parent task unavailable'; end if;
    if parent_task.project_id is null then
      if new.project_id is not null or exists(select 1 from public.beta_settings where require_project_on_new_tasks) then
        raise exception 'Link the parent to a project first';
      end if;
      new.follows_programme:=false;
      return new;
    end if;
    if new.project_id is not null and new.project_id<>parent_task.project_id then raise exception 'Subtask belongs to its parent project'; end if;
    if new.activity_id is not null and new.activity_id is distinct from parent_task.activity_id then raise exception 'Subtask inherits the parent activity'; end if;
    new.project_id := parent_task.project_id;
    new.activity_id := parent_task.activity_id;
    new.follows_programme := parent_task.follows_programme;
  end if;
  if tg_op='UPDATE' then
    if old.project_id is not null and new.project_id is distinct from old.project_id then raise exception 'Project cannot be changed'; end if;
    if new.activity_id is distinct from old.activity_id then raise exception 'Activity cannot be changed'; end if;
    if propagate then return new; end if;
    if new.follows_programme is distinct from old.follows_programme and not public.task_admin()
       and not public.member_permission('edit_department',old.department) then
      raise exception 'Department editing permission required to change deadline mode';
    end if;
    if old.project_id is null and new.project_id is not null and
       (current_user = 'authenticated' or current_setting('centurian.beta_link',true) is distinct from 'on') then
      raise exception 'Use the legacy task link operation';
    end if;
  end if;
  if new.project_id is null then
    if tg_op='INSERT' and exists(select 1 from public.beta_settings where require_project_on_new_tasks) then
      raise exception 'Select a project';
    end if;
    new.follows_programme:=false;
    return new;
  end if;
  select s.name into project_name from public.centurian_spaces s where s.id=new.project_id;
  if tg_op='INSERT' and (project_name is null or not centurian_internal.beta_access(new.project_id)) then raise exception 'Project access denied'; end if;
  if tg_op='INSERT' then new.project := project_name; end if;
  if new.activity_id is null then new.follows_programme:=false; end if;
  if new.follows_programme and (tg_op='INSERT' or new.due is distinct from old.due or not old.follows_programme) then
    select finish into anchor from centurian_internal.beta_deadline_anchor(new.activity_id,new.project_id);
    if not found then raise exception 'Activity must belong to the project'; end if;
    new.deadline_offset := case when anchor is not null then coalesce(new.due-anchor,0) end;
    new.due := coalesce(new.due,anchor);
  elsif not new.follows_programme then new.deadline_offset:=null;
  end if;
  return new;
end;
$$;
create trigger zzzz_beta_task_context before insert or update on public.tasks
  for each row execute function centurian_internal.beta_task_context();

create function centurian_internal.beta_space_task_link()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.project_id is not null then
    insert into public.centurian_space_tasks(space_id,task_id) values(new.project_id,new.id)
      on conflict do nothing;
  end if;
  return new;
end;
$$;
create trigger beta_space_task_link after insert or update of project_id on public.tasks
  for each row execute function centurian_internal.beta_space_task_link();

create function public.beta_schedule(p_project uuid,p_item uuid,p_version integer,p_start date,p_finish date)
returns integer language plpgsql security definer set search_path='' as $$
declare item public.beta_programme%rowtype;
begin
  if not centurian_internal.beta_access(p_project) then raise exception 'Project access denied'; end if;
  select * into item from public.beta_programme where id=p_item and project_id=p_project for update;
  if not found or item.version<>p_version then raise exception 'Programme changed. Reopen the item and retry'; end if;
  if item.finish is distinct from p_finish then
    if p_finish is null and exists(select 1 from public.tasks where activity_id=p_item and follows_programme
      and status not in ('Complete','Cancelled') and archived_at is null) then
      raise exception 'Detach or complete open linked tasks before removing the programme date';
    end if;
    perform set_config('centurian.beta_propagate','on',true);
    update public.tasks set
      deadline_offset=coalesce(deadline_offset,due-p_finish,0),
      due=p_finish+coalesce(deadline_offset,due-p_finish,0)
    where activity_id=p_item and follows_programme and status not in ('Complete','Cancelled') and archived_at is null;
    perform set_config('centurian.beta_propagate','off',true);
  end if;
  update public.beta_programme set starts=p_start,finish=p_finish,version=version+1 where id=p_item;
  return item.version+1;
end;
$$;

create function public.beta_link_legacy_task(p_task uuid,p_project uuid,p_updated timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare root public.tasks%rowtype;
begin
  if not public.task_admin() or not centurian_internal.beta_access(p_project) then raise exception 'Administrator required'; end if;
  select * into root from public.tasks where id=p_task for update;
  if not found or root.updated_at<>p_updated then raise exception 'Task changed. Reopen and retry'; end if;
  if root.parent_id is not null or root.project_id is not null then raise exception 'Choose an unlinked root task'; end if;
  perform set_config('centurian.beta_link','on',true);
  perform 1 from public.tasks where id in (
    with recursive tree(id) as (select p_task union select t.id from public.tasks t join tree on t.parent_id=tree.id)
      select id from tree
  ) for update;
  if exists(with recursive tree(id) as (select p_task union select t.id from public.tasks t join tree on t.parent_id=tree.id)
    select 1 from public.tasks t join tree using(id) where t.project_id is not null) then
    raise exception 'A descendant already has a project';
  end if;
  if exists(with recursive tree(id) as (select p_task union select t.id from public.tasks t join tree on t.parent_id=tree.id)
    select 1 from public.centurian_space_tasks st join tree on tree.id=st.task_id where st.space_id<>p_project) then
    raise exception 'This task tree already has a link to a different space';
  end if;
  with recursive tree(id) as (select p_task union select t.id from public.tasks t join tree on t.parent_id=tree.id)
  update public.tasks t set project_id=p_project from tree where t.id=tree.id;
  perform set_config('centurian.beta_link','off',true);
end;
$$;

revoke all on function public.beta_create_project(uuid,text,text,text,text),public.beta_add_item(uuid,uuid,text,boolean),
 public.beta_schedule(uuid,uuid,integer,date,date),public.beta_link_legacy_task(uuid,uuid,timestamptz) from public,anon;
grant execute on function public.beta_create_project(uuid,text,text,text,text),public.beta_add_item(uuid,uuid,text,boolean),
 public.beta_schedule(uuid,uuid,integer,date,date),public.beta_link_legacy_task(uuid,uuid,timestamptz) to authenticated;
alter publication supabase_realtime add table public.beta_projects,public.beta_programme,public.beta_settings;
CREATE OR REPLACE FUNCTION public.task_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if tg_op='INSERT' then new.created_at=now();new.updated_at=now();if not public.task_admin() then new.archived_at=null;end if;return new;end if;
 if not public.task_admin() then
 if new.private is distinct from old.private or new.archived_at is distinct from old.archived_at or new.status='Cancelled' then raise exception 'Administrator permission required';end if;
 if new.owner is distinct from old.owner and not public.member_permission('allocate') then raise exception 'Allocation permission required';end if;
 if (new.project is distinct from old.project or new.description is distinct from old.description or new.department is distinct from old.department or new.priority is distinct from old.priority or (new.due is distinct from old.due and not coalesce(current_user <> 'authenticated' and current_setting('centurian.beta_propagate',true)='on',false))) and not public.member_permission('edit_department',old.department) then raise exception 'Department editing permission required';end if;
 if new.status='Complete' and old.status<>'Complete' and not public.member_permission('complete') then raise exception 'Completion permission required';end if;
 end if;
 new.id=old.id;new.created_by=old.created_by;new.created_at=old.created_at;
 new.updated_at=case when (to_jsonb(new)-'updated_at') is distinct from (to_jsonb(old)-'updated_at') then now() else old.updated_at end;return new;
end $function$
;

create or replace function public.centurian_create_space_task(
  p_space uuid, p_submission uuid, p_description text, p_department text, p_priority text,
  p_start date, p_due date, p_parent uuid, p_message uuid, p_owner text, p_personnel uuid
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  caller_email text := public.company_email();
  caller_id uuid := auth.uid();
  caller_admin boolean := public.task_admin();
  space_name text;
  saved_task uuid;
  parent_task public.tasks%rowtype;
begin
  if not public.company_user() or not public.member_permission('submit') or p_submission is null then
    raise exception 'Task submission permission required';
  end if;
  select s.name into space_name from public.centurian_spaces s
    where s.id = p_space and (caller_admin or exists (
      select 1 from public.centurian_space_members m where m.space_id = s.id and m.email = caller_email
    ));
  if not found or (not centurian_internal.beta_access(p_space)
      and exists(select 1 from public.beta_settings where require_project_on_new_tasks)) then
    raise exception 'Select an accessible project';
  end if;

  if p_message is not null then
    if not exists (select 1 from public.centurian_messages where id = p_message and space_id = p_space) then
      raise exception 'Source message does not belong to this project';
    end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_message::text, 3912));
    if exists (select 1 from centurian_internal.space_task_submissions
               where space_id = p_space and source_message_id = p_message and submission_id <> p_submission) then
      raise exception 'This message has already been converted into a task';
    end if;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_submission::text, 3913));
  select task_id into saved_task from centurian_internal.space_task_submissions
    where submission_id = p_submission and space_id = p_space and actor = caller_id;
  if found then return saved_task; end if;

  if p_description is null or length(trim(p_description)) not between 1 and 4000
      or p_priority is null or p_priority not in ('Low','Normal','High','Urgent')
      or (p_start is not null and p_due is not null and p_start > p_due) then
    raise exception 'Check the task description, priority and dates';
  end if;
  if not exists (select 1 from public.task_departments where name = p_department and active) then
    raise exception 'Choose an active department';
  end if;
  if not caller_admin and (p_owner is not null or p_personnel is not null)
      and (not public.member_permission('allocate') or not public.member_permission('edit_department', p_department)) then
    raise exception 'Allocation permission required for this department';
  end if;

  if p_parent is not null then
    select t.* into parent_task from public.tasks t
      join public.centurian_space_tasks st on st.task_id = t.id and st.space_id = p_space
      where t.id = p_parent and not t.private and t.archived_at is null
        and (caller_admin or (t.owner = caller_email and public.member_permission('subtasks')
             and (t.request_type not in ('RFQ','RFP') or public.member_permission(t.request_type))))
      for share of t;
    if not found then raise exception 'Only the parent owner or administrator can add subtasks to this project task'; end if;
  end if;

  insert into public.tasks(project, description, department, priority, due, request_details, parent_id, owner, personnel_id, project_id)
    values (space_name, trim(p_description), p_department, p_priority, p_due,
            jsonb_strip_nulls(jsonb_build_object('startDate', p_start, 'sourceMessageId', p_message,
                                                'sourceSpaceId', case when p_message is not null then p_space end)),
            p_parent, p_owner, p_personnel,
            case when centurian_internal.beta_access(p_space) then p_space end)
    returning id into saved_task;
  if not centurian_internal.beta_access(p_space) then
    insert into public.centurian_space_tasks(space_id,task_id) values(p_space,saved_task);
  end if;
  insert into centurian_internal.space_task_submissions(submission_id, space_id, actor, task_id, source_message_id)
    values (p_submission, p_space, caller_id, saved_task, p_message);
  return saved_task;
end
$$;
create function centurian_internal.beta_check_space_link()
returns trigger language plpgsql security definer set search_path='' as $$
declare canonical uuid;
begin
  if tg_op='DELETE' then
    select project_id into canonical from public.tasks where id=old.task_id;
    if canonical=old.space_id then raise exception 'The project owns this task'; end if;
    return old;
  end if;
  select project_id into canonical from public.tasks where id=new.task_id;
  if canonical is not null and canonical is distinct from new.space_id then raise exception 'Link the task to this project through its task record'; end if;
  return new;
end;
$$;
create trigger beta_check_space_link before insert or delete on public.centurian_space_tasks
  for each row execute function centurian_internal.beta_check_space_link();
revoke all on function centurian_internal.beta_check_space_link(),centurian_internal.beta_task_context(),
 centurian_internal.beta_space_task_link() from public,anon,authenticated;
create function public.beta_adopt_space(p_space uuid,p_customer text,p_site text,p_reference text)
returns uuid language plpgsql security definer set search_path='' as $$
begin
  if not public.task_admin() then raise exception 'Administrator required'; end if;
  perform 1 from public.centurian_spaces where id=p_space for update;
  if not found then raise exception 'Project Space unavailable'; end if;
  if exists(select 1 from public.beta_projects where id=p_space) then return p_space; end if;
  if not exists(select 1 from public.beta_settings where creation_enabled for share) then
    raise exception 'Project creation is switched off';
  end if;
  insert into public.beta_projects values(p_space,trim(p_customer),trim(p_site),coalesce(trim(p_reference),''),public.company_email());
  insert into public.beta_programme(project_id,label,position)
    select p_space,label,ord from unnest(array['Quote','Survey','Design','Manufacture','Install']) with ordinality t(label,ord);
  return p_space;
end;
$$;
revoke all on function public.beta_adopt_space(uuid,text,text,text) from public,anon;
grant execute on function public.beta_adopt_space(uuid,text,text,text) to authenticated;
commit;
