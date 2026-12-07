begin;
create table public.centurian_spaces (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(trim(name)) between 1 and 200),
 created_by text not null default public.company_email(),
 created_at timestamptz not null default now()
);
create table public.centurian_space_members (
 space_id uuid not null references public.centurian_spaces(id) on delete cascade,
 email text not null references public.task_members(email),
 primary key(space_id,email)
);
create table public.centurian_messages (
 id uuid primary key default gen_random_uuid(),
 space_id uuid references public.centurian_spaces(id) on delete cascade,
 task_id uuid references public.tasks(id) on delete cascade,
 author text not null default public.company_email(),
 body text not null check(length(trim(body)) between 1 and 8000),
 created_at timestamptz not null default now(),
 check(num_nonnulls(space_id,task_id)=1)
);
create table public.centurian_space_tasks (
 space_id uuid not null references public.centurian_spaces(id) on delete cascade,
 task_id uuid not null references public.tasks(id) on delete cascade,
 primary key(space_id,task_id)
);
create index on public.centurian_messages(space_id,created_at);
create index on public.centurian_messages(task_id,created_at);
create index on public.centurian_space_members(email,space_id);
alter table public.centurian_spaces enable row level security;
alter table public.centurian_space_members enable row level security;
alter table public.centurian_messages enable row level security;
alter table public.centurian_space_tasks enable row level security;
revoke all on public.centurian_spaces,public.centurian_space_members,public.centurian_messages,public.centurian_space_tasks from public,anon,authenticated;
grant select,insert on public.centurian_spaces,public.centurian_messages to authenticated;
grant select,insert,delete on public.centurian_space_members,public.centurian_space_tasks to authenticated;
create policy space_members_read on public.centurian_space_members for select to authenticated using (public.company_user() and (public.task_admin() or email=public.company_email()));
create policy space_members_add on public.centurian_space_members for insert to authenticated with check(public.company_user() and public.task_admin() and exists(select 1 from public.task_members m where m.email=centurian_space_members.email and m.active));
create policy space_members_remove on public.centurian_space_members for delete to authenticated using(public.company_user() and public.task_admin());
create policy spaces_read on public.centurian_spaces for select to authenticated using(public.company_user() and (public.task_admin() or exists(select 1 from public.centurian_space_members m where m.space_id=id and m.email=public.company_email())));
create policy spaces_add on public.centurian_spaces for insert to authenticated with check(public.company_user() and public.task_admin() and created_by=public.company_email());
create policy space_tasks_read on public.centurian_space_tasks for select to authenticated using(public.company_user() and exists(select 1 from public.centurian_spaces s where s.id=space_id) and exists(select 1 from public.tasks t where t.id=task_id and not t.private and t.archived_at is null));
create policy space_tasks_add on public.centurian_space_tasks for insert to authenticated with check(public.company_user() and public.task_admin() and exists(select 1 from public.tasks t where t.id=task_id and not t.private and t.archived_at is null));
create policy space_tasks_remove on public.centurian_space_tasks for delete to authenticated using(public.company_user() and public.task_admin());
create policy messages_read on public.centurian_messages for select to authenticated using(public.company_user() and ((space_id is not null and exists(select 1 from public.centurian_spaces s where s.id=space_id)) or (task_id is not null and exists(select 1 from public.tasks t where t.id=task_id))));
create policy messages_add on public.centurian_messages for insert to authenticated with check(public.company_user() and author=public.company_email() and ((space_id is not null and exists(select 1 from public.centurian_spaces s where s.id=space_id)) or (task_id is not null and exists(select 1 from public.tasks t where t.id=task_id and t.archived_at is null))));
alter publication supabase_realtime add table public.centurian_messages,public.centurian_space_members,public.centurian_spaces,public.centurian_space_tasks;
commit;