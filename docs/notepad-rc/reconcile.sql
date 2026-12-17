-- Read only. Run in a restricted session on the clone on both sides of the
-- migration. Keep the fingerprints internal. Publish only counts and equality.
begin read only;
with records as (
  select 'tasks' kind,to_jsonb(t) data from public.tasks t
  union all select 'pads',jsonb_build_array(id,owner_id,name,department,colleagues,shared) from public.collaborative_notepads
  union all select 'allocations',jsonb_build_array(id,owner,personnel_id,due,parent_id) from public.tasks
  union all select 'members',to_jsonb(m) from public.task_members m
  union all select 'admins',to_jsonb(a) from public.task_admins a
  union all select 'people',to_jsonb(p) from public.task_personnel p
  union all select 'departments',to_jsonb(d) from public.task_departments d
  union all select 'routing',to_jsonb(r) from public.task_routing r
  union all select 'users',jsonb_build_array(id,email) from auth.users
  union all select 'files',to_jsonb(f) from public.centurian_task_files f
  union all select 'messages',to_jsonb(m) from public.centurian_messages m
  union all select 'project access',to_jsonb(m) from public.centurian_space_members m
  union all select 'stored objects',jsonb_build_array(bucket_id,name) from storage.objects
)
select kind,count(*),md5(string_agg(md5(data::text),'' order by md5(data::text))) fingerprint
from records group by kind order by kind;
select count(*) as prior_private_grants_to_review from public.tasks
where notebook_private and owner is not null and owner<>created_by;
select count(*) as active_members_without_unique_personnel_match from public.task_members m
where m.active and (select count(*) from public.task_personnel p where lower(p.email)=m.email)<>1;
select count(*) as ambiguous_home_departments from public.task_members m
where active and cardinality(edit_departments)<>1 and cardinality(view_departments)<>1;
rollback;
