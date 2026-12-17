begin;
-- Preserve functional routing rows and existing assignments. One Commercial
-- classification replaces the three department names in active work.
insert into public.task_departments(name,active,function_name)
values ('Commercial',true,'Commercial')
on conflict(name) do update set active=true,function_name='Commercial';
insert into public.task_routing(route) values ('Commercial') on conflict do nothing;

update public.task_members m set
  view_departments=array(select distinct case when lower(d) in ('estimating','procurement','purchasing','commercial') then 'Commercial' else d end
    from unnest(m.view_departments) d order by 1),
  edit_departments=array(select distinct case when lower(d) in ('estimating','procurement','purchasing','commercial') then 'Commercial' else d end
    from unnest(m.edit_departments) d order by 1)
where exists(select 1 from unnest(m.view_departments||m.edit_departments) d
  where lower(d) in ('estimating','procurement','purchasing') or (lower(d)='commercial' and d<>'Commercial'));

-- Suspend only the application edit guard within this transaction. Other
-- constraints and triggers remain active. Preserve business timestamps.
alter table public.tasks disable trigger task_guard;
update public.tasks set department='Commercial' where department<>'Commercial'
  and lower(department) in ('estimating','procurement','purchasing','commercial');
alter table public.tasks enable trigger task_guard;

update public.nb01_notebooks set department='Commercial' where department<>'Commercial'
  and lower(department) in ('estimating','procurement','purchasing','commercial');
update public.collaborative_notepads set department='Commercial' where department<>'Commercial'
  and lower(department) in ('estimating','procurement','purchasing','commercial');
update public.task_departments set active=false where name<>'Commercial'
  and lower(name) in ('estimating','procurement','purchasing','commercial');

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
   new.department='Commercial';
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
   if new.request_type in ('RFQ','RFP') then new.department='Commercial'; end if;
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

commit;
