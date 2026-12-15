begin;

create table public.centurian_task_files(
  object_path text primary key,
  task_id uuid not null references public.tasks(id) on delete cascade,
  message_id uuid,
  file_name text not null check(length(file_name) between 1 and 255),
  created_at timestamptz not null default now(),
  uploader text not null,
  foreign key(message_id,task_id) references public.centurian_messages(id,task_id)
);
alter table public.centurian_task_files enable row level security;
create policy cn_task_file_read on public.centurian_task_files for select to authenticated
  using(exists(select 1 from public.tasks t where t.id=task_id));
create index cn_task_file_task on public.centurian_task_files(task_id,created_at desc);
revoke all on public.centurian_task_files from public,anon,authenticated;
grant select on public.centurian_task_files to authenticated;

-- Existing task-evidence names are unchanged. New submissions use a private
-- uploader subfolder until their metadata and optional message are committed.
alter policy task_evidence_read on storage.objects using(
  bucket_id='task-evidence' and public.company_user()
  and exists(select 1 from public.tasks t where t.id::text=split_part(objects.name,'/',1))
  and (split_part(objects.name,'/',2)<>'cn-upload' or split_part(objects.name,'/',3)=auth.uid()::text
    or exists(select 1 from public.centurian_task_files f where f.object_path=objects.name))
);
alter policy task_evidence_add on storage.objects with check(
  bucket_id='task-evidence' and public.company_user()
  and exists(select 1 from public.tasks t where t.id::text=split_part(objects.name,'/',1)
    and (public.task_admin() or (not t.private and t.owner=public.company_email())))
  and (split_part(objects.name,'/',2)<>'cn-upload' or split_part(objects.name,'/',3)=auth.uid()::text)
);
create policy cn_unpublished_task_evidence_delete on storage.objects for delete to authenticated using(
  bucket_id='task-evidence' and public.company_user() and split_part(objects.name,'/',2)='cn-upload'
  and split_part(objects.name,'/',3)=auth.uid()::text
  and exists(select 1 from public.tasks t where t.id::text=split_part(objects.name,'/',1))
  and not exists(select 1 from public.centurian_task_files f where f.object_path=objects.name)
);

create function public.send_task_attachments(p_task uuid,p_submission uuid,p_body text,p_files jsonb,p_reply uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare caller text:=public.company_email(); listing jsonb;
begin
  if not public.company_user() or p_submission is null or jsonb_typeof(p_files) is distinct from 'array'
    or not exists(select 1 from centurian_internal.discussion_audience(null,p_task) a where a.email=caller)
    or not exists(select 1 from public.tasks t where t.id=p_task and t.archived_at is null
      and (public.task_admin() or (not t.private and t.owner=caller))) then
    raise exception 'Task attachment submission unavailable';
  end if;
  if jsonb_array_length(p_files) not between 1 and 20 then raise exception 'Choose up to twenty files'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_submission::text,1515));
  for listing in select value from jsonb_array_elements(p_files) loop
    if split_part(listing->>'object_path','/',1) is distinct from p_task::text
      or split_part(listing->>'object_path','/',2) is distinct from 'cn-upload'
      or split_part(listing->>'object_path','/',3) is distinct from auth.uid()::text then
      raise exception 'Invalid attachment path';
    end if;
    perform 1 from storage.objects o where o.bucket_id='task-evidence' and o.name=listing->>'object_path' for share;
    if not found then raise exception 'Attachment upload not found'; end if;
  end loop;
  if p_body is not null then
    insert into public.centurian_messages(id,task_id,body,reply_to)
      values(p_submission,p_task,p_body,p_reply) on conflict(id) do nothing;
    if not exists(select 1 from public.centurian_messages m where m.id=p_submission and m.task_id=p_task
      and m.author=caller and m.body=p_body and m.reply_to is not distinct from p_reply) then
      raise exception 'Message submission mismatch';
    end if;
  end if;
  for listing in select value from jsonb_array_elements(p_files) loop
    insert into public.centurian_task_files(object_path,task_id,message_id,file_name,uploader)
      values(listing->>'object_path',p_task,case when p_body is not null then p_submission end,listing->>'file_name',caller)
      on conflict(object_path) do nothing;
    if not exists(select 1 from public.centurian_task_files f where f.object_path=listing->>'object_path'
      and f.task_id=p_task and f.uploader=caller and f.message_id is not distinct from case when p_body is not null then p_submission end) then
      raise exception 'Attachment submission mismatch';
    end if;
  end loop;
  return case when p_body is not null then p_submission end;
end;
$$;
revoke all on function public.send_task_attachments(uuid,uuid,text,jsonb,uuid) from public,anon;
grant execute on function public.send_task_attachments(uuid,uuid,text,jsonb,uuid) to authenticated;

commit;
