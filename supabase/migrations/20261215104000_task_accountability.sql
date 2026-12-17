begin;

create table public.centurian_accountability (
  id uuid primary key,
  task_id uuid not null references public.tasks(id) on delete cascade,
  requester text not null,
  recipient text not null,
  kind text not null check (kind in ('Follow-up','Escalation','Review')),
  reason text not null check (length(trim(reason)) between 1 and 4000),
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  resolved_at timestamptz
);
alter table public.centurian_accountability enable row level security;
create index centurian_accountability_recipient on public.centurian_accountability(recipient,created_at desc);
create index centurian_accountability_task on public.centurian_accountability(task_id,created_at desc);
create policy accountability_participants on public.centurian_accountability for select to authenticated
  using(public.company_user() and public.company_email() in (requester,recipient)
    and exists(select 1 from public.tasks t where t.id=task_id));
revoke all on public.centurian_accountability from public,anon,authenticated;
grant select on public.centurian_accountability to authenticated;

create function public.request_task_accountability(p_id uuid,p_task uuid,p_recipient text,p_kind text,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare caller text :=public.company_email();
begin
  if not public.company_user() or not public.member_permission('submit') or p_id is null or p_recipient=caller
    or not exists(select 1 from centurian_internal.discussion_audience(null,p_task) a where a.email=caller)
    or not exists(select 1 from centurian_internal.discussion_audience(null,p_task) a where a.email=p_recipient)
    or not exists(select 1 from public.tasks t where t.id=p_task and t.archived_at is null and t.status<>'Cancelled') then
    raise exception 'This task or recipient is not available for requests';
  end if;
  insert into public.centurian_accountability(id,task_id,requester,recipient,kind,reason)
    values(p_id,p_task,caller,p_recipient,p_kind,trim(p_reason)) on conflict(id) do nothing;
  if exists(select 1 from public.centurian_accountability where id=p_id and requester=caller
    and task_id=p_task and recipient=p_recipient and kind=p_kind and reason=trim(p_reason)) then return p_id; end if;
  raise exception 'The request could not be confirmed';
end;
$$;

create function public.act_on_task_accountability(p_id uuid,p_task uuid,p_resolve boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.company_user() or not exists(
    select 1 from centurian_internal.discussion_audience(null,p_task) a where a.email=public.company_email()
  ) then raise exception 'Task request unavailable'; end if;
  update public.centurian_accountability set acknowledged_at=coalesce(acknowledged_at,now()),
    resolved_at=case when p_resolve then coalesce(resolved_at,now()) else resolved_at end
    where id=p_id and task_id=p_task and recipient=public.company_email();
  if not found then raise exception 'Task request unavailable'; end if;
end;
$$;

revoke all on function public.request_task_accountability(uuid,uuid,text,text,text),
  public.act_on_task_accountability(uuid,uuid,boolean) from public,anon;
grant execute on function public.request_task_accountability(uuid,uuid,text,text,text),
  public.act_on_task_accountability(uuid,uuid,boolean) to authenticated;

commit;
