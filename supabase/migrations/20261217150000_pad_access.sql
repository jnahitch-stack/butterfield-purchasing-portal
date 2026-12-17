begin;
-- This upgrade is for B01 only. Never silently grandfather or remove a
-- historical exception that could conflict with owner-only confidentiality.
set local lock_timeout='5s';
lock table public.collaborative_notepads,public.tasks in share row exclusive mode;
do $$
begin
 if exists(select from public.tasks where notebook_private and owner is not null and owner<>created_by)
 then raise exception 'Hold for private grant review'; end if;
end $$;
alter table public.collaborative_notepads
  add column confidential boolean not null default true,
  add column extra_departments text[] not null default '{}',
  add column business boolean not null default false,
  add column revision int not null default 0;
update public.collaborative_notepads set confidential=false where shared;
alter table public.collaborative_notepads drop constraint collaborative_notepads_check,
  add check (not shared or (not confidential and (business or department is not null or cardinality(colleagues)>0)));

-- No inferred line managers. Populate only from reviewed personnel mappings.
-- Explicit employment state is independent of application access. An unlinked
-- employee has no login_id. A removed Auth record must not become an unlinked
-- intermediary, so retain the pinned UUID when a login disappears.
create table centurian_internal.reporting_people (
 person_id uuid primary key references public.task_personnel(id),
 employed boolean not null,
 login_id uuid unique
);
revoke all on centurian_internal.reporting_people from public,anon,authenticated;
create table centurian_internal.reporting (
 employee uuid primary key references centurian_internal.reporting_people(person_id),
 manager uuid not null references centurian_internal.reporting_people(person_id),
 check(employee<>manager)
);
create index reporting_manager_idx on centurian_internal.reporting(manager);
create table centurian_internal.pad_audit (
 at_time timestamptz default now(), actor uuid default auth.uid(), book uuid, action text, version int
);
create table centurian_internal.conversions (
 token uuid primary key default gen_random_uuid(), book uuid unique references public.collaborative_notepads,
 requester uuid, target_shared boolean, confidential boolean, departments text[], colleagues text[], business boolean,
 expires timestamptz default now()+interval '1 day'
);
revoke all on centurian_internal.reporting,centurian_internal.pad_audit,centurian_internal.conversions from public,anon,authenticated;

-- Only the protected mapping operation writes this graph. Serialize writers
-- before checking the entire resulting graph, including multi-row changes.
create function centurian_internal.check_reporting() returns trigger
language plpgsql set search_path='' as $$
begin
 if exists(
   with recursive paths(employee,manager) as (
     select employee,manager from centurian_internal.reporting
     union
     select p.employee,r.manager from paths p join centurian_internal.reporting r on r.employee=p.manager
   ) select from paths where employee=manager
 ) then raise exception 'Reporting cycle'; end if;
 return null;
end $$;
revoke all on function centurian_internal.check_reporting() from public,anon,authenticated;
create trigger reporting_acyclic after insert or update on centurian_internal.reporting
 for each statement execute function centurian_internal.check_reporting();

create function centurian_internal.manages(subject uuid,viewer text) returns boolean
language sql stable security definer set search_path='' as $$
 with recursive chain(person_id) as (
   select person_id from centurian_internal.reporting_people where login_id=subject
   union
   select r.manager from chain c join centurian_internal.reporting r on r.employee=c.person_id
 ), checked as (
   select rp.person_id,rp.login_id,m.email,
     rp.employed and case when rp.login_id is null then
       -- Only explicitly unlinked people may carry a path without membership.
       p.email is null or (trim(p.email)<>'' and
         not exists(select from auth.users a where lower(a.email)=lower(trim(p.email))) and
         not exists(select from public.task_members t where lower(t.email)=lower(trim(p.email))) and
         not exists(select from public.task_personnel d where d.id<>p.id and lower(trim(d.email))=lower(trim(p.email))))
     else coalesce(m.active and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
       and lower(u.email)=m.email and m.email=lower(trim(p.email))
       and not exists(select from public.task_personnel d where d.id<>p.id and lower(trim(d.email))=m.email)
       and not exists(select from auth.users a where a.id<>u.id and lower(a.email)=m.email)
       and not exists(select from public.task_members t where t.email<>m.email and lower(trim(t.email))=m.email),false)
     end valid
   from chain c join centurian_internal.reporting_people rp on rp.person_id=c.person_id
   join public.task_personnel p on p.id=rp.person_id
   left join auth.users u on u.id=rp.login_id
   left join public.task_members m on m.email=lower(u.email)
 ), reachable(person_id) as (
   select person_id from checked where login_id=subject and valid
   union
   select r.manager from reachable c join centurian_internal.reporting r on r.employee=c.person_id
     join checked next_person on next_person.person_id=r.manager and next_person.valid
 )
 select exists(select from reachable r join checked v using(person_id)
   where v.email=viewer and v.login_id is not null and v.login_id<>subject
     -- Notification audience evaluation can name another recipient. For the
     -- session itself also bind the JWT subject, not just its email claim.
     and (viewer is distinct from public.company_email() or v.login_id=auth.uid()));
$$;
revoke all on function centurian_internal.manages(uuid,text) from public,anon,authenticated;

create function centurian_internal.pad_access(b public.collaborative_notepads, viewer text)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from auth.users u where u.id=b.owner_id and lower(u.email)=viewer)
 or (not b.confidential and exists(select from public.task_members m where m.email=viewer and m.active and
 case when b.shared then b.business or viewer=any(b.colleagues)
   or (array[b.department]||b.extra_departments) && (m.view_departments||m.edit_departments)
 else centurian_internal.manages(b.owner_id,viewer) end))
 or (b.business and b.shared and exists(select from public.task_admins a where a.email=viewer));
$$;
revoke all on function centurian_internal.pad_access(public.collaborative_notepads,text) from public,anon,authenticated;
create or replace function centurian_internal.notepad_member(book public.collaborative_notepads)
returns boolean language sql stable security definer set search_path='' as $$
 select public.company_user() and centurian_internal.pad_access(book,public.company_email());
$$;

create or replace function centurian_internal.notebook_task_visible_to(task_id uuid,viewer text)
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
    (not b.confidential or centurian_internal.pad_access(b,viewer)) and
    case when chain.notebook_private then viewer=chain.created_by
    else centurian_internal.pad_access(b,viewer) end
  ),false)
  from chain join public.collaborative_notepads b on b.id=chain.collaborative_notepad;
$$;

revoke execute on function public.configure_notepad(uuid,text,boolean,text,text[],uuid[]) from public,anon,authenticated;
create function public.save_pad(p_id uuid,p_name text,p_shared boolean,p_confidential boolean,p_departments text[],
 p_colleagues text[],p_business boolean,p_revision int,p_confirm boolean,p_adopt uuid[])
returns text language plpgsql security definer set search_path='' as $$
declare b public.collaborative_notepads; fresh boolean; conversion boolean; d text; adopted uuid;
begin
 if not public.company_user() or p_id is null or p_shared is null or p_confidential is null or p_business is null
   or p_departments is null or p_colleagues is null then raise exception 'Invalid settings'; end if;
 if not p_shared or p_business then p_departments:='{}'; p_colleagues:='{}'; end if;
 if not p_shared then p_business:=false; else p_confidential:=false; end if;
 foreach d in array p_departments loop
   if not exists(select from public.task_departments where name=d and active) then raise exception 'Inactive department'; end if;
 end loop;
 if exists(select from unnest(p_colleagues) c where not exists(select from public.task_members where email=c and active))
 then raise exception 'Inactive colleague'; end if;
 select * into b from public.collaborative_notepads where id=p_id for update;
 fresh:=not found;
 if fresh then
   if p_revision is distinct from -1 then raise exception 'Refresh first'; end if;
   insert into public.collaborative_notepads(id,name,owner_id) values(p_id,trim(p_name),auth.uid()) returning * into b;
 elsif b.owner_id is distinct from auth.uid() or b.revision is distinct from p_revision then raise exception 'Owner only. Refresh first'; end if;
 if (not fresh or cardinality(p_adopt)>0) and p_confirm is not true then raise exception 'Confirm audience first'; end if;
 conversion:=not fresh and b.shared<>p_shared;
 delete from centurian_internal.conversions where book=p_id;
 if conversion and not public.task_admin() then
   insert into centurian_internal.conversions(book,requester,target_shared,confidential,departments,colleagues,business)
     values(p_id,auth.uid(),p_shared,p_confidential,p_departments,p_colleagues,p_business);
   insert into centurian_internal.pad_audit(book,action,version) values(p_id,'requested',b.revision);
   return 'pending';
 end if;
 if cardinality(p_adopt)>0 then
   if not fresh or not p_shared then raise exception 'Only select standalone actions on registration'; end if;
   -- Registration never publishes the other browser-local references.
   foreach adopted in array p_adopt loop
     update public.tasks t set collaborative_notepad=p_id
     where t.id=adopted and t.created_by=public.company_email() and (t.owner=public.company_email() or t.owner is null)
       and t.collaborative_notepad is null and t.project_id is null and t.activity_id is null
       and t.project in ('','Standalone') and t.parent_id is null and t.request_type='Task'
       and not t.private and t.archived_at is null and t.personnel_id is null
       and not exists(select from public.tasks child where child.parent_id=t.id)
       and not exists(select from public.centurian_space_tasks link where link.task_id=t.id);
     if not found then raise exception 'Only your standalone actions without project links or children can be registered'; end if;
   end loop;
 end if;
 update public.collaborative_notepads set name=trim(p_name),shared=p_shared,confidential=p_confidential,
   department=p_departments[1],extra_departments=p_departments[2:],colleagues=p_colleagues,business=p_business,
   revision=revision+1 where id=p_id;
 insert into centurian_internal.pad_audit(book,action,version) values(p_id,case when conversion then 'converted' else 'saved' end,b.revision+1);
 return 'saved';
end $$;

create function public.pending_conversions() returns table(token uuid,requester text,target_shared boolean,
 confidential boolean,departments text[],colleagues text[],business boolean)
language sql stable security definer set search_path='' as $$
 select c.token,u.email::text,c.target_shared,c.confidential,c.departments,c.colleagues,c.business
 from centurian_internal.conversions c join auth.users u on u.id=c.requester
 where public.task_admin() and c.expires>now()
$$;
create function public.apply_conversion(p_token uuid) returns void language plpgsql security definer set search_path='' as $$
declare c centurian_internal.conversions; v int;
begin
 if not public.task_admin() then raise exception 'Admin only'; end if;
 perform 1 from public.collaborative_notepads where id=(select book from centurian_internal.conversions where token=p_token) for update;
 delete from centurian_internal.conversions where token=p_token and expires>now() returning * into c;
 if not found then raise exception 'Expired or cancelled'; end if;
 update public.collaborative_notepads set shared=c.target_shared,confidential=c.confidential,
 department=c.departments[1],extra_departments=c.departments[2:],business=c.business,colleagues=c.colleagues,
 revision=revision+1 where id=c.book and owner_id=c.requester returning revision into v;
 if not found then raise exception 'Owner changed'; end if;
 insert into centurian_internal.pad_audit(book,action,version) values(c.book,'approved',v);
end $$;
revoke all on function public.save_pad(uuid,text,boolean,boolean,text[],text[],boolean,int,boolean,uuid[]),public.pending_conversions(),public.apply_conversion(uuid) from public,anon;
grant execute on function public.save_pad(uuid,text,boolean,boolean,text[],text[],boolean,int,boolean,uuid[]),public.pending_conversions(),public.apply_conversion(uuid) to authenticated;
create or replace function centurian_internal.write_notepad_task(p_id uuid,p_book uuid,p_parent uuid,p_department text,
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
    if p_changes ? 'private' and existing.created_by<>caller then raise exception 'Only the task creator can change task access'; end if;
    if p_changes-'description'-'status'-'due'-'priority'-'owner'-'private'-'parent_id'<>'{}'::jsonb then raise exception 'Unsupported task change'; end if;
    if p_changes ? 'status' and (p_changes->>'status' not in ('To do','Complete') or
      (p_changes->>'status'='Complete' and not public.member_permission('complete'))) then raise exception 'Completion permission required'; end if;
    assignee:=case when p_changes ? 'owner' then p_changes->>'owner' else existing.owner end;
    select * into book from public.collaborative_notepads where id=existing.collaborative_notepad for share;
    if not book.shared and book.owner_id<>auth.uid() then raise exception 'Individual workload is read only'; end if;
    if p_changes ? 'private' then
      if (p_changes->>'private')::boolean is false and not centurian_internal.pad_access(book,caller)
        then raise exception 'Notebook access required'; end if;
      insert into centurian_internal.pad_audit(book,action,version) values(book.id,'task privacy',book.revision);
    end if;
    if p_changes ? 'owner' and assignee is distinct from existing.owner then
      if not public.member_permission('allocate') and not (existing.owner is null and assignee is not distinct from caller and public.member_permission('own'))
        then raise exception 'Allocation permission required'; end if;
      if assignee is not null and (book.confidential or coalesce((p_changes->>'private')::boolean,existing.notebook_private)
        or exists(with recursive ancestors as (
          select id,parent_id,notebook_private from public.tasks where id=existing.parent_id
          union select t.id,t.parent_id,t.notebook_private from public.tasks t join ancestors a on a.parent_id=t.id
        ) select from ancestors where notebook_private)) and assignee<>existing.created_by
        then raise exception 'Change privacy before delegation'; end if;
    end if;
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
  if not book.shared and book.owner_id<>auth.uid() then raise exception 'Individual workload is read only'; end if;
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
    values(p_id,'Standalone',trim(p_description),p_department,case when not book.shared then
      (select lower(email) from auth.users where id=book.owner_id) end,p_parent,p_book,coalesce(p_private,false) or coalesce(parent.notebook_private,false));
  return p_id;
end;
$$;

create function public.my_pad_departments() returns text[]
language sql stable security invoker set search_path='' as $$
 select edit_departments||view_departments from public.task_members where email=public.company_email() and active
$$;
revoke all on function public.my_pad_departments() from public,anon;
grant execute on function public.my_pad_departments() to authenticated;
notify pgrst, 'reload schema';
commit;
