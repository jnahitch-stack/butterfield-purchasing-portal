begin;

create or replace function centurian_internal.beta_task_context()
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
    if tg_op='INSERT' or (new.status not in ('Complete','Cancelled') and new.archived_at is null) then
      new.due := coalesce(new.due,anchor);
    end if;
  elsif not new.follows_programme then new.deadline_offset:=null;
  end if;
  return new;
end;
$$;
create function public.beta_allocate_existing_task(
  p_task uuid,p_project uuid,p_activity uuid,p_updated timestamptz,p_follow boolean
) returns void
language plpgsql security definer set search_path='' as $$
declare task_row public.tasks%rowtype;
begin
  if not public.task_admin() or not centurian_internal.beta_access(p_project) then
    raise exception 'Administrator and project access required';
  end if;
  if p_updated is null then raise exception 'Task version required'; end if;
  select * into task_row from public.tasks where id=p_task for update;
  if not found or task_row.updated_at is distinct from p_updated then
    raise exception 'Task changed. Reopen and retry';
  end if;
  if task_row.archived_at is not null then raise exception 'Restore the task before allocation'; end if;
  if task_row.project_id is not null and task_row.project_id<>p_project then
    raise exception 'Task belongs to a different project';
  end if;
  if p_activity is not null then
    perform 1 from public.beta_programme where id=p_activity and project_id=p_project for share;
    if not found then raise exception 'Choose an activity from this project'; end if;
    if task_row.activity_id is not null then raise exception 'Task already has a programme activity'; end if;
  end if;
  if task_row.project_id is null then
    perform public.beta_link_legacy_task(p_task,p_project,p_updated);
  end if;
  if p_activity is not null then
    perform set_config('centurian.beta_allocate_activity','on',true);
    update public.tasks set activity_id=p_activity,
      follows_programme=coalesce(p_follow,true)
    where id=p_task;
    perform set_config('centurian.beta_allocate_activity','off',true);
  end if;
end;
$$;
revoke all on function public.beta_allocate_existing_task(uuid,uuid,uuid,timestamptz,boolean) from public,anon;
grant execute on function public.beta_allocate_existing_task(uuid,uuid,uuid,timestamptz,boolean) to authenticated;

commit;
