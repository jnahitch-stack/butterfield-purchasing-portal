-- Rev 3.9.10 schema-only regression fixture. Never apply to a hosted project.
-- The auth schema and Storage objects table below are local test substitutes.
create role anon; create role authenticated; create schema auth; create schema storage; create schema centurian_internal;

create table auth.users (id uuid primary key);

create function auth.jwt() returns jsonb stable language sql as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;

create function auth.uid() returns uuid stable language sql as $$ select (auth.jwt()->>'sub')::uuid $$;

create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:cardinality(string_to_array(name, '/'))-1] $$;

create table storage.objects (bucket_id text not null, name text not null, primary key(bucket_id,name));

alter table storage.objects enable row level security;

grant usage on schema auth, storage to authenticated; grant select, insert, delete on storage.objects to authenticated;

set check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.company_email()
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ select lower(coalesce(auth.jwt()->>'email','')) $function$
;

CREATE OR REPLACE FUNCTION public.task_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select public.company_user() and exists(select 1 from public.task_admins where email=public.company_email()) $function$
;

CREATE OR REPLACE FUNCTION public.task_completion_stamp()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$ begin
 if new.status='Complete' then
  if tg_op='INSERT' then new.completed_at=now(); new.completed_by=public.company_email();
  elsif old.status is distinct from 'Complete' then new.completed_at=now(); new.completed_by=public.company_email();
  else new.completed_at=old.completed_at; new.completed_by=old.completed_by; end if;
 else new.completed_at=null; new.completed_by=null; end if;
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.request_route(kind text, dept text, detail jsonb)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select owner from public.task_routing where route=case
 when kind in ('Review','Escalation') then 'Review'
 when kind='RFQ' and detail->>'rfqType' is distinct from 'Technical estimating' then 'Commercial'
 when kind='RFQ' then 'Estimating'
 when kind='RFP' then 'Procurement'
 else dept end
$function$
;

CREATE OR REPLACE FUNCTION public.company_user()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select auth.uid() is not null and public.company_email() ~ '^[^@[:space:]]+@butterfieldsigns\.co\.uk$' and (exists(select 1 from public.task_admins where email=public.company_email()) or exists(select 1 from public.task_members where email=public.company_email() and active))
$function$
;

CREATE OR REPLACE FUNCTION centurian_internal.notify_assignment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if new.owner is not null and (tg_op='INSERT' or new.owner is distinct from old.owner) then
 insert into public.task_notifications(task_id,recipient) values(new.id,new.owner);
 end if;
 return new;
end $function$
;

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
  if new.parent_id is distinct from old.parent_id then raise exception 'Parent cannot be changed'; end if;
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
end $function$
;

CREATE OR REPLACE FUNCTION public.member_permission(p text, dep text DEFAULT ''::text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
select public.task_admin() or coalesce((select case p when 'submit' then can_submit when 'own' then can_view_own when 'unallocated' then can_view_unallocated when 'edit_own' then can_edit_own when 'complete' then can_complete when 'review' then can_review when 'subtasks' then can_subtasks when 'view_department' then dep=any(view_departments) or dep=any(edit_departments) when 'edit_department' then dep=any(edit_departments) when 'allocate' then can_allocate when 'RFQ' then can_rfq when 'RFP' then can_rfp else false end from public.task_members where email=public.company_email() and active),false)
$function$
;

CREATE OR REPLACE FUNCTION public.centurian_publish_files(p_space uuid, p_body text, p_files jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare mid uuid; f jsonb;
begin
 if not public.company_user() or not exists(select 1 from public.centurian_spaces s where s.id=p_space) then raise exception 'Project access denied'; end if;
 if jsonb_typeof(p_files) is distinct from 'array' or jsonb_array_length(p_files) not between 1 and 20 then raise exception 'Select 1 to 20 files'; end if;
 if p_body is not null then
 insert into public.centurian_messages(space_id,body) values(p_space,coalesce(nullif(trim(p_body),''),'Shared attachments')) returning id into mid;
 end if;
 for f in select value from jsonb_array_elements(p_files) loop
 insert into public.centurian_project_files(space_id,message_id,object_path,file_name,mime_type,size_bytes) values(p_space,mid,f->>'object_path',f->>'file_name',coalesce(f->>'mime_type',''),(f->>'size_bytes')::bigint);
 end loop;
 return mid;
end $function$
;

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
 if (new.project is distinct from old.project or new.description is distinct from old.description or new.department is distinct from old.department or new.priority is distinct from old.priority or new.due is distinct from old.due) and not public.member_permission('edit_department',old.department) then raise exception 'Department editing permission required';end if;
 if new.status='Complete' and old.status<>'Complete' and not public.member_permission('complete') then raise exception 'Completion permission required';end if;
 end if;
 new.id=old.id;new.created_by=old.created_by;new.created_at=old.created_at;
 new.updated_at=case when (to_jsonb(new)-'updated_at') is distinct from (to_jsonb(old)-'updated_at') then now() else old.updated_at end;return new;
end $function$
;

CREATE OR REPLACE FUNCTION centurian_internal.capture_task_history()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare delta jsonb;
begin
if tg_op='INSERT' then
insert into public.task_history(task_id,actor,event,changes) values(new.id, nullif(public.company_email(),''),'Created',jsonb_build_object('initial',to_jsonb(new)-'updated_at'));
else
select coalesce(jsonb_object_agg(n.key,jsonb_build_object('before',o.value,'after',n.value)),'{}'::jsonb) into delta from jsonb_each(to_jsonb(new)-'updated_at') n join jsonb_each(to_jsonb(old)-'updated_at') o using(key) where n.value is distinct from o.value;
if delta<>'{}'::jsonb then insert into public.task_history(task_id,actor,event,changes) values(new.id,nullif(public.company_email(),''),'Updated',delta); end if;
end if;
return new;
end $function$
;

CREATE OR REPLACE FUNCTION centurian_internal.guard_personnel()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare person_email text;
begin
if (tg_op='INSERT' and new.personnel_id is not null) or (tg_op='UPDATE' and new.personnel_id is distinct from old.personnel_id) then
if not public.task_admin() then raise exception 'Administrator required for personnel allocation'; end if;
end if;
if new.personnel_id is not null then
select email into person_email from public.task_personnel where id=new.personnel_id;
if new.private or new.owner is distinct from person_email then raise exception 'Personnel and account allocation mismatch'; end if;
end if;
return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.centurian_link_personnel(p_person uuid, p_email text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare person_name text; old_email text;
begin
if not public.task_admin() then raise exception 'Administrator required'; end if;
select display_name,email into person_name,old_email from public.task_personnel where id=p_person for update;
if not found or (old_email is not null and old_email<>p_email) then raise exception 'Invalid personnel link'; end if;
if not exists(select 1 from public.task_members where email=p_email) then raise exception 'Member not found'; end if;
update public.task_personnel set email=p_email where id=p_person;
update public.tasks set owner=p_email,personnel_id=p_person where personnel_id=p_person and owner is null and not private;
end; $function$
;

create table public."centurian_messages" ("id" uuid default gen_random_uuid() not null,"space_id" uuid,"task_id" uuid,"author" text default company_email() not null,"body" text not null,"created_at" timestamp with time zone default now() not null); alter table public."centurian_messages" enable row level security;

create table public."centurian_project_files" ("id" uuid default gen_random_uuid() not null,"space_id" uuid not null,"message_id" uuid,"object_path" text not null,"file_name" text not null,"mime_type" text default ''::text not null,"size_bytes" bigint not null,"uploaded_by" text default company_email() not null,"created_at" timestamp with time zone default now() not null); alter table public."centurian_project_files" enable row level security;

create table public."centurian_space_members" ("space_id" uuid not null,"email" text not null); alter table public."centurian_space_members" enable row level security;

create table public."centurian_space_tasks" ("space_id" uuid not null,"task_id" uuid not null); alter table public."centurian_space_tasks" enable row level security;

create table public."centurian_spaces" ("id" uuid default gen_random_uuid() not null,"name" text not null,"created_by" text default company_email() not null,"created_at" timestamp with time zone default now() not null); alter table public."centurian_spaces" enable row level security;

create table public."task_admins" ("email" text not null); alter table public."task_admins" enable row level security;

create table public."task_departments" ("name" text not null,"active" boolean default true not null,"colour" text default '#64748B'::text not null); alter table public."task_departments" enable row level security;

create table public."task_history" ("id" bigint not null,"task_id" uuid not null,"occurred_at" timestamp with time zone default now() not null,"actor" text,"event" text not null,"changes" jsonb not null); alter table public."task_history" enable row level security;

create table public."task_members" ("email" text not null,"display_name" text default ''::text not null,"active" boolean default false not null,"can_submit" boolean default true not null,"can_view_own" boolean default true not null,"can_view_unallocated" boolean default false not null,"can_edit_own" boolean default false not null,"can_complete" boolean default false not null,"can_review" boolean default false not null,"can_subtasks" boolean default false not null,"view_departments" text[] default '{}'::text[] not null,"edit_departments" text[] default '{}'::text[] not null,"can_allocate" boolean default false not null,"can_rfq" boolean default true not null,"can_rfp" boolean default true not null); alter table public."task_members" enable row level security;

create table public."task_notifications" ("id" uuid default gen_random_uuid() not null,"task_id" uuid not null,"recipient" text not null,"created_at" timestamp with time zone default now() not null,"read_at" timestamp with time zone); alter table public."task_notifications" enable row level security;

create table public."task_personnel" ("id" uuid default gen_random_uuid() not null,"display_name" text not null,"email" text); alter table public."task_personnel" enable row level security;

create table public."task_routing" ("route" text not null,"owner" text); alter table public."task_routing" enable row level security;

create table public."task_types" ("name" text not null,"active" boolean default true not null); alter table public."task_types" enable row level security;

create table public."tasks" ("id" uuid default gen_random_uuid() not null,"project" text not null,"description" text not null,"department" text not null,"owner" text,"priority" text default 'Normal'::text not null,"status" text default 'To do'::text not null,"due" date,"notes" text default ''::text not null,"private" boolean default false not null,"created_by" text default company_email() not null,"created_at" timestamp with time zone default now() not null,"updated_at" timestamp with time zone default now() not null,"completed_at" timestamp with time zone,"completed_by" text,"links" jsonb default '[]'::jsonb not null,"request_type" text default 'Task'::text not null,"request_details" jsonb default '{}'::jsonb not null,"request_stage" text default ''::text not null,"po_reference" text default ''::text not null,"parent_id" uuid,"archived_at" timestamp with time zone,"personnel_id" uuid); alter table public."tasks" enable row level security;

alter table public."centurian_spaces" add constraint "centurian_spaces_pkey" PRIMARY KEY (id);

alter table public."task_members" add constraint "task_members_pkey" PRIMARY KEY (email);

alter table public."task_personnel" add constraint "task_personnel_pkey" PRIMARY KEY (id);

alter table public."centurian_space_members" add constraint "centurian_space_members_pkey" PRIMARY KEY (space_id, email);

alter table public."task_departments" add constraint "task_departments_pkey" PRIMARY KEY (name);

alter table public."tasks" add constraint "tasks_pkey" PRIMARY KEY (id);

alter table public."task_types" add constraint "task_types_pkey" PRIMARY KEY (name);

alter table public."centurian_space_tasks" add constraint "centurian_space_tasks_pkey" PRIMARY KEY (space_id, task_id);

alter table public."centurian_messages" add constraint "centurian_messages_pkey" PRIMARY KEY (id);

alter table public."task_routing" add constraint "task_routing_pkey" PRIMARY KEY (route);

alter table public."task_notifications" add constraint "task_notifications_pkey" PRIMARY KEY (id);

alter table public."centurian_project_files" add constraint "centurian_project_files_pkey" PRIMARY KEY (id);

alter table public."task_history" add constraint "task_history_pkey" PRIMARY KEY (id);

alter table public."task_admins" add constraint "task_admins_pkey" PRIMARY KEY (email);

alter table public."centurian_messages" add constraint "centurian_messages_id_space_unique" UNIQUE (id, space_id);

alter table public."task_personnel" add constraint "task_personnel_email_key" UNIQUE (email);

alter table public."centurian_project_files" add constraint "centurian_project_files_object_path_key" UNIQUE (object_path);

alter table public."task_personnel" add constraint "task_personnel_display_name_key" UNIQUE (display_name);

alter table public."centurian_spaces" add constraint "centurian_spaces_name_check" CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 200)));

alter table public."task_departments" add constraint "task_departments_colour_check" CHECK ((colour ~ '^#[0-9A-Fa-f]{6}$'::text));

alter table public."tasks" add constraint "tasks_project_check" CHECK (((length(TRIM(BOTH FROM project)) >= 1) AND (length(TRIM(BOTH FROM project)) <= 200)));

alter table public."tasks" add constraint "tasks_description_check" CHECK (((length(TRIM(BOTH FROM description)) >= 1) AND (length(TRIM(BOTH FROM description)) <= 4000)));

alter table public."tasks" add constraint "tasks_owner_check" CHECK (((owner IS NULL) OR (owner ~ '^[^@[:space:]]+@butterfieldsigns\.co\.uk$'::text)));

alter table public."tasks" add constraint "tasks_status_check" CHECK ((status = ANY (ARRAY['To do'::text, 'In progress'::text, 'Waiting'::text, 'Complete'::text, 'Cancelled'::text])));

alter table public."tasks" add constraint "tasks_notes_check" CHECK ((length(notes) <= 8000));

alter table public."tasks" add constraint "tasks_request_details_check" CHECK (((jsonb_typeof(request_details) = 'object'::text) AND (length((request_details)::text) <= 12000)));

alter table public."tasks" add constraint "tasks_request_stage_check" CHECK ((request_stage = ANY (ARRAY[''::text, 'Received'::text, 'Estimating'::text, 'Review'::text, 'Issued'::text, 'Submitted'::text, 'Quoting'::text, 'Ordered'::text, 'Goods received'::text])));

alter table public."tasks" add constraint "tasks_po_reference_check" CHECK ((length(po_reference) <= 200));

alter table public."task_routing" add constraint "task_routing_owner_check" CHECK (((owner IS NULL) OR (owner ~ '^[^@[:space:]]+@butterfieldsigns\.co\.uk$'::text)));

alter table public."task_members" add constraint "task_members_email_check" CHECK ((email ~ '^[^@[:space:]]+@butterfieldsigns\.co\.uk$'::text));

alter table public."task_departments" add constraint "task_departments_name_check" CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 80)));

alter table public."task_types" add constraint "task_types_name_check" CHECK (((length(TRIM(BOTH FROM name)) >= 1) AND (length(TRIM(BOTH FROM name)) <= 80)));

alter table public."tasks" add constraint "tasks_priority_check" CHECK ((priority = ANY (ARRAY['Low'::text, 'Normal'::text, 'High'::text, 'Urgent'::text])));

alter table public."task_routing" add constraint "task_routing_route_check" CHECK (((length(TRIM(BOTH FROM route)) >= 1) AND (length(TRIM(BOTH FROM route)) <= 80)));

alter table public."task_admins" add constraint "task_admins_email_check" CHECK ((email ~ '^[^@[:space:]]+@butterfieldsigns\.co\.uk$'::text));

alter table public."task_personnel" add constraint "task_personnel_display_name_check" CHECK (((length(TRIM(BOTH FROM display_name)) >= 1) AND (length(TRIM(BOTH FROM display_name)) <= 150)));

alter table public."task_personnel" add constraint "task_personnel_email_check" CHECK (((email IS NULL) OR (email ~ '^[^@[:space:]]+@butterfieldsigns[.]co[.]uk$'::text)));

alter table public."centurian_messages" add constraint "centurian_messages_body_check" CHECK (((length(TRIM(BOTH FROM body)) >= 1) AND (length(TRIM(BOTH FROM body)) <= 8000)));

alter table public."centurian_messages" add constraint "centurian_messages_check" CHECK ((num_nonnulls(space_id, task_id) = 1));

alter table public."centurian_project_files" add constraint "centurian_project_files_file_name_check" CHECK (((length(file_name) >= 1) AND (length(file_name) <= 255)));

alter table public."centurian_project_files" add constraint "centurian_project_files_size_bytes_check" CHECK (((size_bytes >= 0) AND (size_bytes <= 20971520)));

alter table public."centurian_project_files" add constraint "centurian_project_files_check" CHECK ((split_part(object_path, '/'::text, 1) = (space_id)::text));

alter table public."tasks" add constraint "tasks_type_catalogue" FOREIGN KEY (request_type) REFERENCES task_types(name);

alter table public."centurian_messages" add constraint "centurian_messages_space_id_fkey" FOREIGN KEY (space_id) REFERENCES centurian_spaces(id) ON DELETE CASCADE;

alter table public."centurian_messages" add constraint "centurian_messages_task_id_fkey" FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE;

alter table public."tasks" add constraint "tasks_dept_catalogue" FOREIGN KEY (department) REFERENCES task_departments(name);

alter table public."centurian_space_tasks" add constraint "centurian_space_tasks_space_id_fkey" FOREIGN KEY (space_id) REFERENCES centurian_spaces(id) ON DELETE CASCADE;

alter table public."centurian_space_tasks" add constraint "centurian_space_tasks_task_id_fkey" FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE;

alter table public."centurian_project_files" add constraint "centurian_project_files_message_id_space_id_fkey" FOREIGN KEY (message_id, space_id) REFERENCES centurian_messages(id, space_id);

alter table public."task_notifications" add constraint "task_notifications_task_id_fkey" FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE;

alter table public."tasks" add constraint "tasks_personnel_id_fkey" FOREIGN KEY (personnel_id) REFERENCES task_personnel(id);

alter table public."centurian_space_members" add constraint "centurian_space_members_space_id_fkey" FOREIGN KEY (space_id) REFERENCES centurian_spaces(id) ON DELETE CASCADE;

alter table public."centurian_space_members" add constraint "centurian_space_members_email_fkey" FOREIGN KEY (email) REFERENCES task_members(email);

alter table public."tasks" add constraint "tasks_parent_id_fkey" FOREIGN KEY (parent_id) REFERENCES tasks(id);

alter table public."centurian_project_files" add constraint "centurian_project_files_space_id_fkey" FOREIGN KEY (space_id) REFERENCES centurian_spaces(id);

create policy "task_evidence_read" on "storage"."objects" for SELECT to authenticated using (((bucket_id = 'task-evidence'::text) AND company_user() AND (EXISTS ( SELECT 1
   FROM tasks t
  WHERE ((t.id)::text = (storage.foldername(objects.name))[1])))));

create policy "task_evidence_add" on "storage"."objects" for INSERT to authenticated with check (((bucket_id = 'task-evidence'::text) AND company_user() AND (EXISTS ( SELECT 1
   FROM tasks t
  WHERE (((t.id)::text = (storage.foldername(objects.name))[1]) AND (task_admin() OR ((NOT t.private) AND (t.owner = company_email()))))))));

create policy "routing_read" on "public"."task_routing" for SELECT to authenticated using (company_user());

create policy "routing_admin" on "public"."task_routing" for UPDATE to authenticated using (task_admin()) with check (task_admin());

create policy "notification_read" on "public"."task_notifications" for SELECT to authenticated using ((company_user() AND (recipient = company_email())));

create policy "notification_ack" on "public"."task_notifications" for UPDATE to authenticated using ((company_user() AND (recipient = company_email()))) with check ((company_user() AND (recipient = company_email())));

create policy "member_read" on "public"."task_members" for SELECT to authenticated using (((email = lower(COALESCE((auth.jwt() ->> 'email'::text), ''::text))) OR task_admin()));

create policy "member_admin" on "public"."task_members" for UPDATE to authenticated using (task_admin()) with check (task_admin());

create policy "task_read" on "public"."tasks" for SELECT to authenticated using ((company_user() AND (task_admin() OR ((NOT private) AND (archived_at IS NULL) AND ((owner = company_email()) OR ((created_by = company_email()) AND member_permission('own'::text)) OR ((owner IS NULL) AND member_permission('unallocated'::text)) OR member_permission('view_department'::text, department)) AND ((request_type <> ALL (ARRAY['RFQ'::text, 'RFP'::text])) OR member_permission(request_type))))));

create policy "task_update" on "public"."tasks" for UPDATE to authenticated using ((company_user() AND (task_admin() OR ((NOT private) AND (archived_at IS NULL) AND (((owner = company_email()) AND member_permission('edit_own'::text)) OR member_permission('edit_department'::text, department)))))) with check ((company_user() AND (task_admin() OR ((NOT private) AND (archived_at IS NULL) AND (((owner = company_email()) AND member_permission('edit_own'::text)) OR member_permission('edit_department'::text, department)))) AND ((NOT private) OR (owner = company_email()))));

create policy "task_add" on "public"."tasks" for INSERT to authenticated with check ((company_user() AND (created_by = company_email()) AND (task_admin() OR ((NOT private) AND (status = 'To do'::text) AND member_permission('submit'::text) AND ((request_type <> ALL (ARRAY['RFQ'::text, 'RFP'::text])) OR member_permission(request_type)) AND ((parent_id IS NULL) OR member_permission(
CASE
    WHEN (request_type = ANY (ARRAY['Review'::text, 'Escalation'::text])) THEN 'review'::text
    ELSE 'subtasks'::text
END)) AND ((NOT (owner IS DISTINCT FROM request_route(request_type, department, request_details))) OR member_permission('allocate'::text)))) AND ((NOT private) OR (owner = company_email()))));

create policy "dept_read" on "public"."task_departments" for SELECT to authenticated using (company_user());

create policy "dept_add" on "public"."task_departments" for INSERT to authenticated with check (task_admin());

create policy "dept_edit" on "public"."task_departments" for UPDATE to authenticated using (task_admin()) with check (task_admin());

create policy "type_read" on "public"."task_types" for SELECT to authenticated using (company_user());

create policy "type_add" on "public"."task_types" for INSERT to authenticated with check (task_admin());

create policy "type_edit" on "public"."task_types" for UPDATE to authenticated using (task_admin()) with check (task_admin());

create policy "routing_add" on "public"."task_routing" for INSERT to authenticated with check (task_admin());

create policy "history_visible_task" on "public"."task_history" for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM tasks t
  WHERE (t.id = task_history.task_id))));

create policy "personnel_read" on "public"."task_personnel" for SELECT to authenticated using (company_user());

create policy "personnel_insert" on "public"."task_personnel" for INSERT to authenticated with check (task_admin());

create policy "personnel_update" on "public"."task_personnel" for UPDATE to authenticated using (task_admin()) with check (task_admin());

create policy "centurian_admin_member_insert" on "public"."task_members" for INSERT to authenticated with check (( SELECT task_admin() AS task_admin));

create policy "space_members_read" on "public"."centurian_space_members" for SELECT to authenticated using ((company_user() AND (task_admin() OR (email = company_email()))));

create policy "space_members_add" on "public"."centurian_space_members" for INSERT to authenticated with check ((company_user() AND task_admin() AND (EXISTS ( SELECT 1
   FROM task_members m
  WHERE ((m.email = centurian_space_members.email) AND m.active)))));

create policy "space_members_remove" on "public"."centurian_space_members" for DELETE to authenticated using ((company_user() AND task_admin()));

create policy "spaces_read" on "public"."centurian_spaces" for SELECT to authenticated using ((company_user() AND (task_admin() OR (EXISTS ( SELECT 1
   FROM centurian_space_members m
  WHERE ((m.space_id = centurian_spaces.id) AND (m.email = company_email())))))));

create policy "spaces_add" on "public"."centurian_spaces" for INSERT to authenticated with check ((company_user() AND task_admin() AND (created_by = company_email())));

create policy "space_tasks_read" on "public"."centurian_space_tasks" for SELECT to authenticated using ((company_user() AND (EXISTS ( SELECT 1
   FROM centurian_spaces s
  WHERE (s.id = centurian_space_tasks.space_id))) AND (EXISTS ( SELECT 1
   FROM tasks t
  WHERE ((t.id = centurian_space_tasks.task_id) AND (NOT t.private) AND (t.archived_at IS NULL))))));

create policy "space_tasks_add" on "public"."centurian_space_tasks" for INSERT to authenticated with check ((company_user() AND task_admin() AND (EXISTS ( SELECT 1
   FROM tasks t
  WHERE ((t.id = centurian_space_tasks.task_id) AND (NOT t.private) AND (t.archived_at IS NULL))))));

create policy "space_tasks_remove" on "public"."centurian_space_tasks" for DELETE to authenticated using ((company_user() AND task_admin()));

create policy "messages_read" on "public"."centurian_messages" for SELECT to authenticated using ((company_user() AND (((space_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM centurian_spaces s
  WHERE (s.id = centurian_messages.space_id)))) OR ((task_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM tasks t
  WHERE (t.id = centurian_messages.task_id)))))));

create policy "messages_add" on "public"."centurian_messages" for INSERT to authenticated with check ((company_user() AND (author = company_email()) AND (((space_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM centurian_spaces s
  WHERE (s.id = centurian_messages.space_id)))) OR ((task_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM tasks t
  WHERE ((t.id = centurian_messages.task_id) AND (t.archived_at IS NULL))))))));

create policy "project_files_read" on "public"."centurian_project_files" for SELECT to authenticated using ((company_user() AND (EXISTS ( SELECT 1
   FROM centurian_spaces s
  WHERE (s.id = centurian_project_files.space_id)))));

create policy "project_files_add" on "public"."centurian_project_files" for INSERT to authenticated with check ((company_user() AND (uploaded_by = company_email()) AND (split_part(object_path, '/'::text, 2) = (auth.uid())::text) AND (EXISTS ( SELECT 1
   FROM centurian_spaces s
  WHERE (s.id = centurian_project_files.space_id))) AND ((message_id IS NULL) OR (EXISTS ( SELECT 1
   FROM centurian_messages m
  WHERE ((m.id = centurian_project_files.message_id) AND (m.space_id = centurian_project_files.space_id) AND (m.author = company_email())))))));

create policy "centurian_project_objects_read" on "storage"."objects" for SELECT to authenticated using (((bucket_id = 'centurian-project-files'::text) AND company_user() AND (EXISTS ( SELECT 1
   FROM centurian_spaces s
  WHERE ((s.id)::text = split_part(s.name, '/'::text, 1))))));

create policy "centurian_project_objects_add" on "storage"."objects" for INSERT to authenticated with check (((bucket_id = 'centurian-project-files'::text) AND company_user() AND (split_part(name, '/'::text, 2) = (auth.uid())::text) AND (EXISTS ( SELECT 1
   FROM centurian_spaces s
  WHERE ((s.id)::text = split_part(s.name, '/'::text, 1))))));

create policy "centurian_project_objects_cleanup" on "storage"."objects" for DELETE to authenticated using (((bucket_id = 'centurian-project-files'::text) AND company_user() AND (split_part(name, '/'::text, 2) = (auth.uid())::text) AND (EXISTS ( SELECT 1
   FROM centurian_spaces s
  WHERE ((s.id)::text = split_part(s.name, '/'::text, 1)))) AND (NOT (EXISTS ( SELECT 1
   FROM centurian_project_files f
  WHERE (f.object_path = objects.name))))));

grant INSERT (body,space_id,task_id) on public."centurian_messages" to authenticated;

grant SELECT (author,body,created_at,id,space_id,task_id) on public."centurian_messages" to authenticated;

grant INSERT (file_name,message_id,mime_type,object_path,size_bytes,space_id) on public."centurian_project_files" to authenticated;

grant SELECT (created_at,file_name,id,message_id,mime_type,object_path,size_bytes,space_id,uploaded_by) on public."centurian_project_files" to authenticated;

grant INSERT (email,space_id) on public."centurian_space_members" to authenticated;

grant SELECT (email,space_id) on public."centurian_space_members" to authenticated;

grant INSERT (space_id,task_id) on public."centurian_space_tasks" to authenticated;

grant SELECT (space_id,task_id) on public."centurian_space_tasks" to authenticated;

grant INSERT (name) on public."centurian_spaces" to authenticated;

grant SELECT (created_at,created_by,id,name) on public."centurian_spaces" to authenticated;

grant INSERT (active,colour,name) on public."task_departments" to authenticated;

grant REFERENCES (active,colour,name) on public."task_departments" to authenticated;

grant SELECT (active,colour,name) on public."task_departments" to authenticated;

grant UPDATE (active,colour,name) on public."task_departments" to authenticated;

grant SELECT (actor,changes,event,id,occurred_at,task_id) on public."task_history" to authenticated;

grant INSERT (active,can_allocate,can_complete,can_edit_own,can_review,can_rfp,can_rfq,can_submit,can_subtasks,can_view_own,can_view_unallocated,display_name,edit_departments,email,view_departments) on public."task_members" to authenticated;

grant SELECT (active,can_allocate,can_complete,can_edit_own,can_review,can_rfp,can_rfq,can_submit,can_subtasks,can_view_own,can_view_unallocated,display_name,edit_departments,email,view_departments) on public."task_members" to authenticated;

grant UPDATE (active,can_allocate,can_complete,can_edit_own,can_review,can_rfp,can_rfq,can_submit,can_subtasks,can_view_own,can_view_unallocated,display_name,edit_departments,email,view_departments) on public."task_members" to authenticated;

grant SELECT (created_at,id,read_at,recipient,task_id) on public."task_notifications" to authenticated;

grant UPDATE (read_at) on public."task_notifications" to authenticated;

grant INSERT (display_name,email,id) on public."task_personnel" to authenticated;

grant SELECT (display_name,email,id) on public."task_personnel" to authenticated;

grant UPDATE (display_name,email,id) on public."task_personnel" to authenticated;

grant INSERT (owner,route) on public."task_routing" to authenticated;

grant SELECT (owner,route) on public."task_routing" to authenticated;

grant UPDATE (owner,route) on public."task_routing" to authenticated;

grant INSERT (active,name) on public."task_types" to authenticated;

grant REFERENCES (active,name) on public."task_types" to authenticated;

grant SELECT (active,name) on public."task_types" to authenticated;

grant UPDATE (active,name) on public."task_types" to authenticated;

grant INSERT (archived_at,completed_at,completed_by,created_at,created_by,department,description,due,id,links,notes,owner,parent_id,personnel_id,po_reference,priority,private,project,request_details,request_stage,request_type,status,updated_at) on public."tasks" to authenticated;

grant SELECT (archived_at,completed_at,completed_by,created_at,created_by,department,description,due,id,links,notes,owner,parent_id,personnel_id,po_reference,priority,private,project,request_details,request_stage,request_type,status,updated_at) on public."tasks" to authenticated;

grant UPDATE (archived_at,completed_at,completed_by,created_at,created_by,department,description,due,id,links,notes,owner,parent_id,personnel_id,po_reference,priority,private,project,request_details,request_stage,request_type,status,updated_at) on public."tasks" to authenticated;

CREATE TRIGGER task_guard BEFORE INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION task_guard();

CREATE TRIGGER z_task_completion_stamp BEFORE INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION task_completion_stamp();

CREATE TRIGGER task_assignment_notification AFTER INSERT OR UPDATE OF owner ON public.tasks FOR EACH ROW EXECUTE FUNCTION centurian_internal.notify_assignment();

CREATE TRIGGER y_request_guard BEFORE INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION request_guard();

CREATE TRIGGER capture_task_history AFTER INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION centurian_internal.capture_task_history();

CREATE TRIGGER zz_personnel_guard BEFORE INSERT OR UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION centurian_internal.guard_personnel();

set check_function_bodies = on;
alter table public.task_history alter column id add generated by default as identity;
grant delete on public.centurian_space_members, public.centurian_space_tasks to authenticated;
grant select on public.centurian_messages to authenticated;
