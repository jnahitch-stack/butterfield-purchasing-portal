begin;

create table public.centurian_workspace_meetings(
  id uuid primary key,
  workspace uuid not null references public.centurian_spaces(id),
  author text not null default public.company_email(),
  date date not null,
  title text not null check (length(trim(title)) between 1 and 200),
  agenda text not null check (length(agenda)<=12000),
  discussion text not null check (length(discussion)<=12000),
  aob text not null check (length(aob)<=12000)
);
alter table public.centurian_workspace_meetings enable row level security;
create policy workspace_meeting_read on public.centurian_workspace_meetings for select to authenticated
  using(exists(select 1 from public.centurian_spaces s where s.id=workspace));
create index centurian_workspace_meeting_history on public.centurian_workspace_meetings(workspace,date desc);

create table public.centurian_workspace_meeting_actions(
  meeting_id uuid not null references public.centurian_workspace_meetings(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  primary key(meeting_id,task_id)
);
alter table public.centurian_workspace_meeting_actions enable row level security;
create policy workspace_meeting_action_read on public.centurian_workspace_meeting_actions for select to authenticated
  using(exists(select 1 from public.centurian_workspace_meetings m where m.id=meeting_id)
    and exists(select 1 from public.tasks t where t.id=task_id));
revoke all on public.centurian_workspace_meetings,public.centurian_workspace_meeting_actions from public,anon,authenticated;
grant select on public.centurian_workspace_meetings,public.centurian_workspace_meeting_actions to authenticated;

create function public.save_workspace_meeting(p_id uuid,p_workspace uuid,p_date date,p_title text,p_agenda text,p_discussion text,p_aob text,p_tasks uuid[])
returns void language plpgsql security definer set search_path='' as $$
begin
  if not centurian_internal.beta_access(p_workspace) or not public.member_permission('submit')
    or p_id is null or coalesce(cardinality(p_tasks),0)>100 then raise exception 'Meeting save is unavailable'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text,1220));
  insert into public.centurian_workspace_meetings(id,workspace,date,title,agenda,discussion,aob)
    values(p_id,p_workspace,p_date,trim(p_title),p_agenda,p_discussion,p_aob)
    on conflict(id) do update set date=excluded.date,title=excluded.title,agenda=excluded.agenda,discussion=excluded.discussion,aob=excluded.aob
    where centurian_workspace_meetings.author=public.company_email() and centurian_workspace_meetings.workspace=p_workspace;
  if not found then raise exception 'Only the original organiser can edit this meeting'; end if;
  if exists(select 1 from unnest(p_tasks) link(task_id) where not exists(
    select 1 from public.tasks t where t.id=link.task_id and t.project_id=p_workspace and not t.private and t.archived_at is null
    and exists(select 1 from centurian_internal.discussion_audience(null,t.id) a where a.email=public.company_email())
  )) then raise exception 'Choose authorized shared actions from the same workspace'; end if;
  delete from public.centurian_workspace_meeting_actions where meeting_id=p_id;
  insert into public.centurian_workspace_meeting_actions(meeting_id,task_id)
    select p_id,link from unnest(p_tasks) link on conflict do nothing;
end;
$$;
revoke all on function public.save_workspace_meeting(uuid,uuid,date,text,text,text,text,uuid[]) from public,anon;
grant execute on function public.save_workspace_meeting(uuid,uuid,date,text,text,text,text,uuid[]) to authenticated;
commit;
