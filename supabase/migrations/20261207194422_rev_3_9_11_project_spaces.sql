begin;

create schema if not exists centurian_internal;

-- Resolve this lookup outside Storage RLS to avoid a policy cycle. Callers
-- can check only objects they uploaded under their own user directory.
create function centurian_internal.project_upload_exists(p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.company_user() and split_part(p_path, '/', 2) = auth.uid()::text
    and exists (select 1 from storage.objects o
                where o.bucket_id = 'centurian-project-files' and o.name = p_path);
$$;
revoke all on function centurian_internal.project_upload_exists(text) from public, anon;
grant execute on function centurian_internal.project_upload_exists(text) to authenticated;

alter policy centurian_project_objects_read on storage.objects using (
  bucket_id = 'centurian-project-files' and public.company_user()
  and exists (select 1 from public.centurian_spaces s
              where s.id::text = split_part(objects.name, '/', 1))
  and (split_part(objects.name, '/', 2) = (select auth.uid())::text
       or exists (select 1 from public.centurian_project_files f
                  where f.object_path = objects.name))
);
alter policy centurian_project_objects_add on storage.objects with check (
  bucket_id = 'centurian-project-files' and public.company_user()
  and split_part(objects.name, '/', 2) = (select auth.uid())::text
  and exists (select 1 from public.centurian_spaces s
              where s.id::text = split_part(objects.name, '/', 1))
);
alter policy centurian_project_objects_cleanup on storage.objects using (
  bucket_id = 'centurian-project-files' and public.company_user()
  and split_part(objects.name, '/', 2) = (select auth.uid())::text
  and exists (select 1 from public.centurian_spaces s
              where s.id::text = split_part(objects.name, '/', 1))
  and not exists (select 1 from public.centurian_project_files f
                  where f.object_path = objects.name)
);
alter policy project_files_add on public.centurian_project_files with check (
  public.company_user() and uploaded_by = public.company_email()
  and split_part(object_path, '/', 2) = (select auth.uid())::text
  and exists (select 1 from public.centurian_spaces s where s.id = space_id)
  and centurian_internal.project_upload_exists(object_path)
  and (message_id is null or exists (
    select 1 from public.centurian_messages m
    where m.id = message_id and m.space_id = centurian_project_files.space_id
      and m.author = public.company_email()
  ))
);

alter table public.centurian_messages add column reply_to uuid;
alter table public.centurian_messages add constraint centurian_message_reply
  foreign key (reply_to, space_id) references public.centurian_messages (id, space_id);
alter table public.centurian_messages add constraint centurian_message_reply_requires_space
  check (reply_to is null or (space_id is not null and reply_to <> id));
grant insert (id, reply_to) on public.centurian_messages to authenticated;

create index centurian_messages_space_cursor_idx
  on public.centurian_messages (space_id, created_at desc, id desc);
create index centurian_project_files_message_space_idx
  on public.centurian_project_files (message_id, space_id);

create function public.centurian_send_to_space(
  p_space uuid, p_submission uuid, p_body text, p_files jsonb, p_reply uuid
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  file_row jsonb;
  first_path text;
  message_id uuid;
  existing_count integer;
  expected_count integer;
begin
  if p_submission is null or not exists (select 1 from public.centurian_spaces where id = p_space) then
    raise exception 'Project access denied';
  end if;
  if jsonb_typeof(p_files) is distinct from 'array' then
    raise exception 'Invalid attachment list';
  end if;
  expected_count := jsonb_array_length(p_files);
  if expected_count > 20 or (p_body is null and expected_count = 0)
      or (p_body is not null and trim(p_body) = '' and expected_count = 0)
      or (p_body is null and p_reply is not null) then
    raise exception 'Enter a message or select up to 20 attachments';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_submission::text, 3911));
  first_path := p_files->0->>'object_path';
  if p_body is not null then
    message_id := p_submission;
    if exists (select 1 from public.centurian_messages m where m.id = message_id
               and m.space_id = p_space and m.author = public.company_email()) then
      return message_id;
    end if;
    insert into public.centurian_messages(id, space_id, body, reply_to)
      values (message_id, p_space, coalesce(nullif(trim(p_body), ''), 'Shared attachments'), p_reply);
  elsif exists (select 1 from public.centurian_project_files f
                where f.object_path = first_path and f.space_id = p_space
                  and f.uploaded_by = public.company_email() and f.message_id is null) then
    select count(*) into existing_count from public.centurian_project_files f
      where f.space_id = p_space and f.uploaded_by = public.company_email() and f.message_id is null
        and f.object_path in (select value->>'object_path' from jsonb_array_elements(p_files));
    if existing_count <> expected_count then
      raise exception 'This upload has already been submitted with different files';
    end if;
    return null;
  end if;

  for file_row in select value from jsonb_array_elements(p_files) loop
    insert into public.centurian_project_files(space_id, message_id, object_path, file_name, mime_type, size_bytes)
      values (p_space, message_id, file_row->>'object_path', file_row->>'file_name',
              coalesce(file_row->>'mime_type', ''), (file_row->>'size_bytes')::bigint);
  end loop;
  return message_id;
end
$$;
revoke all on function public.centurian_send_to_space(uuid,uuid,text,jsonb,uuid) from public, anon;
grant execute on function public.centurian_send_to_space(uuid,uuid,text,jsonb,uuid) to authenticated;

create table public.centurian_space_reads (
  space_id uuid not null references public.centurian_spaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  message_id uuid not null,
  primary key (space_id, user_id),
  foreign key (message_id, space_id) references public.centurian_messages (id, space_id) on delete cascade
);
alter table public.centurian_space_reads enable row level security;
revoke all on public.centurian_space_reads from public, anon, authenticated;
grant select, insert on public.centurian_space_reads to authenticated;
grant update(message_id) on public.centurian_space_reads to authenticated;
create policy centurian_space_read_own on public.centurian_space_reads for all to authenticated
  using (user_id = (select auth.uid()) and exists (
    select 1 from public.centurian_spaces s where s.id = space_id
  ))
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.centurian_spaces s where s.id = space_id
  ));

create function public.centurian_mark_space_read(p_space uuid, p_message uuid)
returns void language sql security invoker set search_path = '' as $$
  insert into public.centurian_space_reads as r (space_id, user_id, message_id)
    select m.space_id, auth.uid(), m.id from public.centurian_messages m
    where m.space_id = p_space and m.id = p_message
  on conflict (space_id, user_id) do update set message_id = excluded.message_id
    where exists (
      select 1 from public.centurian_messages older, public.centurian_messages newer
      where older.id = r.message_id and newer.id = excluded.message_id
        and (older.created_at, older.id) < (newer.created_at, newer.id)
    );
$$;

create function public.centurian_unread_spaces()
returns table (space_id uuid) language sql stable security invoker set search_path = '' as $$
  select s.id
  from public.centurian_spaces s
  left join public.centurian_space_reads r on r.space_id = s.id and r.user_id = (select auth.uid())
  left join public.centurian_messages seen on seen.id = r.message_id
  where exists (
    select 1 from public.centurian_messages m
    where m.space_id = s.id and m.author <> public.company_email()
      and (seen.id is null or (m.created_at, m.id) > (seen.created_at, seen.id))
  );
$$;
revoke all on function public.centurian_mark_space_read(uuid,uuid), public.centurian_unread_spaces()
  from public, anon;
grant execute on function public.centurian_mark_space_read(uuid,uuid), public.centurian_unread_spaces()
  to authenticated;

-- The private receipt table keeps task creation idempotent independently of link edits.
create table centurian_internal.space_task_submissions (
  submission_id uuid primary key,
  space_id uuid not null references public.centurian_spaces(id) on delete cascade,
  actor uuid not null,
  task_id uuid not null references public.tasks(id) on delete cascade,
  source_message_id uuid,
  foreign key (source_message_id, space_id) references public.centurian_messages (id, space_id),
  unique (space_id, source_message_id)
);
revoke all on centurian_internal.space_task_submissions from public, anon, authenticated;

-- Link creation is administrator-only in the existing API. This fixed-purpose
-- function creates and links one ordinary task, with explicit caller checks.
create function public.centurian_create_space_task(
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
  if not found then raise exception 'Project access denied'; end if;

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

  insert into public.tasks(project, description, department, priority, due, request_details, parent_id, owner, personnel_id)
    values (space_name, trim(p_description), p_department, p_priority, p_due,
            jsonb_strip_nulls(jsonb_build_object('startDate', p_start, 'sourceMessageId', p_message,
                                                'sourceSpaceId', case when p_message is not null then p_space end)),
            p_parent, p_owner, p_personnel)
    returning id into saved_task;
  insert into public.centurian_space_tasks(space_id, task_id) values (p_space, saved_task);
  insert into centurian_internal.space_task_submissions(submission_id, space_id, actor, task_id, source_message_id)
    values (p_submission, p_space, caller_id, saved_task, p_message);
  return saved_task;
end
$$;
revoke all on function public.centurian_create_space_task(uuid,uuid,text,text,text,date,date,uuid,uuid,text,uuid)
  from public, anon;
grant execute on function public.centurian_create_space_task(uuid,uuid,text,text,text,date,date,uuid,uuid,text,uuid)
  to authenticated;

commit;
