begin;
alter table public.task_departments add column function_name text
  check (function_name is null or length(trim(function_name)) between 1 and 100);
grant select (function_name), update (function_name) on public.task_departments to authenticated;
commit;
