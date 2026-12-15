begin;

create function public.create_notebook_workspace(p_id uuid, p_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare existing uuid;
begin
  if not public.company_user() or p_id is null then raise exception 'Active account required'; end if;
  if p_name is null or length(trim(p_name)) not between 1 and 200 then
    raise exception 'Enter a workspace name of up to 200 characters';
  end if;
  if not exists(select 1 from public.beta_settings where creation_enabled for share) then
    raise exception 'Workspace creation is switched off';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(lower(trim(p_name)),1512));
  select s.id into existing from public.centurian_spaces s
    where lower(trim(s.name)) = lower(trim(p_name)) and centurian_internal.beta_access(s.id)
    order by (s.id = p_id) desc,s.id limit 1;
  return coalesce(existing,public.create_workspace(p_id,p_name));
end;
$$;

-- Serialize parent updates, including direct table writes. The trigger reads
-- ancestor IDs internally so hidden descendants cannot bypass cycle checks.
create function centurian_internal.guard_task_parent()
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
    or (not public.task_admin() and (target.private or target.owner is distinct from public.company_email())) then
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
   if not found or (not public.task_admin() and (parent_task.private or parent_task.owner is distinct from public.company_email())) then raise exception 'Only the parent owner or administrator can create linked tasks'; end if;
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
  elsif new.request_type in ('Task','Tender') and not new.private and new.owner is null then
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

create trigger cn_guard_task_parent before update of parent_id on public.tasks
for each row execute function centurian_internal.guard_task_parent();

revoke all on function public.create_notebook_workspace(uuid,text) from public,anon;
grant execute on function public.create_notebook_workspace(uuid,text) to authenticated;
revoke all on function centurian_internal.guard_task_parent() from public,anon,authenticated;

commit;
