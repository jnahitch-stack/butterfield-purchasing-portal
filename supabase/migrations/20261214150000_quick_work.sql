begin;

alter table public.beta_projects
  drop constraint beta_projects_customer_check,
  drop constraint beta_projects_site_check,
  add check (length(trim(customer)) <= 200),
  add check (length(trim(site)) <= 200);

create or replace function public.beta_create_project(p_id uuid,p_name text,p_customer text,p_site text,p_reference text)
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
  if nullif(trim(p_customer),'') is null or nullif(trim(p_site),'') is null then
    raise exception 'Customer and site are required for formal projects';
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

create function public.create_workspace(p_id uuid, p_name text)
returns uuid language plpgsql security definer set search_path='' as $$
begin
  if not public.company_user() or p_id is null then raise exception 'Active account required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text,1208));
  if exists(select 1 from public.beta_projects where id=p_id and created_by=public.company_email()) then
    return p_id;
  end if;
  if not exists(select 1 from public.beta_settings where creation_enabled for share) then
    raise exception 'Workspace creation is switched off';
  end if;
  if p_name is null or length(trim(p_name)) not between 1 and 200 then
    raise exception 'Enter a workspace name of up to 200 characters';
  end if;
  insert into public.centurian_spaces(id,name) values(p_id,trim(p_name));
  insert into public.beta_projects(id,customer,site,created_by)
    values(p_id,'','',public.company_email());
  insert into public.centurian_space_members(space_id,email)
    select p_id,email from public.task_members where email=public.company_email() and active;
  return p_id;
end;
$$;

create function public.workspace_details(p_id uuid, p_customer text, p_site text, p_reference text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not centurian_internal.beta_access(p_id) then raise exception 'Workspace access denied'; end if;
  update public.beta_projects set customer=coalesce(trim(p_customer),''),
    site=coalesce(trim(p_site),''), reference=coalesce(trim(p_reference),'')
    where id=p_id and (public.task_admin() or created_by=public.company_email());
  if not found then raise exception 'Workspace owner or administrator required'; end if;
end;
$$;

create function public.capture_task(p_id uuid, p_description text, p_department text,
  p_project uuid, p_parent uuid, p_assignee text, p_due date)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  caller text := public.company_email();
  parent public.tasks%rowtype;
  label text := 'Standalone';
  project uuid := p_project;
begin
  if not public.company_user() or not public.member_permission('submit') or p_id is null then
    raise exception 'Task submission permission required';
  end if;
  if p_description is null or length(trim(p_description)) not between 1 and 4000 then
    raise exception 'Enter a task of up to 4,000 characters';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text,3914));
  if exists(select 1 from public.tasks where id=p_id and created_by=caller) then return p_id; end if;
  if p_parent is not null then
    select * into parent from public.tasks where id=p_parent and not private and archived_at is null
      and (public.task_admin() or (owner=caller and public.member_permission('subtasks')
        and (request_type not in ('RFQ','RFP') or public.member_permission(request_type))))
      for update;
    if not found then raise exception 'Subtask permission required'; end if;
    project := parent.project_id;
    p_department := parent.department;
    label := parent.project;
    if parent.follows_programme and p_due is not null then
      raise exception 'This subtask takes its deadline from the programme';
    end if;
  end if;
  if not exists(select 1 from public.task_departments where name=p_department and active) then
    raise exception 'Choose an active department';
  end if;
  if p_assignee is distinct from caller and not public.task_admin() and
       (not public.member_permission('allocate') or not public.member_permission('edit_department',p_department)) then
    raise exception 'Allocation permission required for this department';
  end if;
  if p_assignee is not null and p_assignee<>caller and not exists(
    select 1 from public.task_members where email=p_assignee and active
  ) then raise exception 'Choose an active assignee'; end if;
  if project is not null then
    if not centurian_internal.beta_access(project) then raise exception 'Workspace access denied'; end if;
    if p_assignee is not null and not exists(select 1 from public.centurian_space_members
      where space_id=project and email=p_assignee) and not (p_assignee=caller and public.task_admin()) then
      raise exception 'Choose a workspace participant';
    end if;
    select name into label from public.centurian_spaces where id=project;
  end if;
  insert into public.tasks(id,project,description,department,priority,owner,due,parent_id,project_id)
    values(p_id,label,trim(p_description),p_department,'Normal',p_assignee,p_due,p_parent,project);
  return p_id;
end;
$$;

create or replace function public.beta_link_legacy_task(p_task uuid,p_project uuid,p_updated timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare root public.tasks%rowtype;
begin
  if not centurian_internal.beta_access(p_project) then raise exception 'Workspace access denied'; end if;
  select * into root from public.tasks where id=p_task for update;
  if not found or root.updated_at is distinct from p_updated then raise exception 'Task changed. Reopen and retry'; end if;
  if root.parent_id is not null or root.project_id is not null then raise exception 'Choose an unlinked root task'; end if;
  perform set_config('centurian.beta_link','on',true);
  perform 1 from public.tasks where id in (
    with recursive tree(id) as (select p_task union select t.id from public.tasks t join tree on t.parent_id=tree.id)
      select id from tree
  ) for update;
  if not public.task_admin() and (
    not public.member_permission('edit_own') or exists(
      with recursive tree(id) as (select p_task union select t.id from public.tasks t join tree on t.parent_id=tree.id)
      select 1 from public.tasks t join tree using(id)
      where t.owner is distinct from public.company_email() or t.private or
        t.archived_at is not null or t.request_type <> 'Task'
    )
  ) then raise exception 'You can only move ordinary tasks and subtasks assigned to you'; end if;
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

create or replace function centurian_internal.beta_task_context()
returns trigger language plpgsql security definer set search_path='' as $$
declare parent_task public.tasks%rowtype; anchor date; project_name text; propagate boolean;
begin
  propagate := current_user <> 'authenticated' and current_setting('centurian.beta_propagate',true)='on';
  if tg_op='INSERT' and new.parent_id is not null then
    -- Serialize with workspace association so a new child inherits the committed context.
    select * into parent_task from public.tasks where id=new.parent_id for share;
    if not found then raise exception 'Parent task unavailable'; end if;
    if parent_task.project_id is null then
      if new.project_id is not null or (new.request_type <> 'Task' and
        exists(select 1 from public.beta_settings where require_project_on_new_tasks)) then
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
    if new.activity_id is distinct from old.activity_id and (
      old.activity_id is not null or new.activity_id is null or not public.task_admin()
      or current_setting('centurian.beta_allocate_activity',true) is distinct from 'on'
    ) then raise exception 'Use programme allocation to link an existing task'; end if;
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
    if tg_op='INSERT' and new.request_type <> 'Task' and
       exists(select 1 from public.beta_settings where require_project_on_new_tasks) then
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
    if tg_op='INSERT' or (new.status not in ('Complete','Cancelled') and new.archived_at is null) then
      new.due := coalesce(new.due,anchor);
    end if;
  elsif not new.follows_programme then new.deadline_offset:=null;
  end if;
  return new;
end;
$$;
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
 if (new.project is distinct from old.project or new.description is distinct from old.description or new.department is distinct from old.department or new.priority is distinct from old.priority or (new.due is distinct from old.due and not (old.owner is not distinct from public.company_email() and public.member_permission('edit_own')
    and old.request_type='Task' and old.activity_id is null)
    and not coalesce(current_user <> 'authenticated' and current_setting('centurian.beta_propagate',true)='on',false))) and not public.member_permission('edit_department',old.department) then raise exception 'Department editing permission required';end if;
 if new.status='Complete' and old.status<>'Complete' and not public.member_permission('complete') then raise exception 'Completion permission required';end if;
 end if;
 new.id=old.id;new.created_by=old.created_by;new.created_at=old.created_at;
 new.updated_at=case when (to_jsonb(new)-'updated_at') is distinct from (to_jsonb(old)-'updated_at') then now() else old.updated_at end;return new;
end $function$
;

revoke all on function public.create_workspace(uuid,text), public.workspace_details(uuid,text,text,text),
  public.capture_task(uuid,text,text,uuid,uuid,text,date) from public,anon;
grant execute on function public.create_workspace(uuid,text), public.workspace_details(uuid,text,text,text),
  public.capture_task(uuid,text,text,uuid,uuid,text,date) to authenticated;
commit;
