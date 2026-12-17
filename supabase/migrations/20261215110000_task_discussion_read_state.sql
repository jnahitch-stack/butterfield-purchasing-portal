begin;

create table public.centurian_task_discussion_reads(
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  message_id uuid not null,
  foreign key(message_id,task_id) references public.centurian_messages(id,task_id) on delete cascade,
  primary key(task_id,user_id)
);
alter table public.centurian_task_discussion_reads enable row level security;
create policy own_task_discussion_reads on public.centurian_task_discussion_reads for all to authenticated
  using(user_id=auth.uid() and exists(select 1 from public.tasks t where t.id=task_id))
  with check(user_id=auth.uid() and exists(select 1 from public.tasks t where t.id=task_id));
revoke all on public.centurian_task_discussion_reads from public,anon,authenticated;
grant select,insert,update(message_id) on public.centurian_task_discussion_reads to authenticated;

create index cn_task_thread_cursor on public.centurian_messages(task_id,created_at desc,id desc) where task_id is not null;

create function public.mark_task_discussion_read(p_task uuid,p_message uuid)
returns void language plpgsql security invoker set search_path='' as $$
begin
  if not exists(select 1 from public.centurian_messages m where m.id=p_message and m.task_id=p_task) then
    raise exception 'Task discussion unavailable';
  end if;
  insert into public.centurian_task_discussion_reads(task_id,message_id) values(p_task,p_message)
    on conflict(task_id,user_id) do update set message_id=excluded.message_id
    where exists(select 1 from public.centurian_messages old join public.centurian_messages new on new.id=excluded.message_id
      where old.id=centurian_task_discussion_reads.message_id and (old.created_at,old.id)<(new.created_at,new.id));
  update public.centurian_task_mentions n set read_at=now()
    where n.task_id=p_task and n.recipient=public.company_email() and n.read_at is null
      and exists(select 1 from public.centurian_messages m join public.centurian_messages last on last.id=p_message
        where m.id=n.message_id and (m.created_at,m.id)<=(last.created_at,last.id));
end;
$$;

create function public.unread_task_discussions()
returns table(task_id uuid) language sql stable security invoker set search_path='' as $$
  select t.id from public.tasks t
  left join public.centurian_task_discussion_reads r on r.task_id=t.id and r.user_id=auth.uid()
  left join public.centurian_messages seen on seen.id=r.message_id
  where exists(select 1 from public.centurian_messages m where m.task_id=t.id and m.author<>public.company_email()
    and (seen.id is null or (m.created_at,m.id)>(seen.created_at,seen.id)));
$$;
create function public.task_discussion_summary()
returns table(task_id uuid,messages integer,files integer)
language sql stable security invoker set search_path='' as $$
  with counts as (
    select m.task_id,count(*)::integer messages,0 files from public.centurian_messages m
      where m.task_id is not null group by m.task_id
    union all
    select f.task_id,0,count(*)::integer from public.centurian_task_files f group by f.task_id
  )
  select c.task_id,sum(c.messages)::integer,sum(c.files)::integer from counts c group by c.task_id order by c.task_id;
$$;
revoke all on function public.task_discussion_summary() from public,anon;
grant execute on function public.task_discussion_summary() to authenticated;

revoke all on function public.mark_task_discussion_read(uuid,uuid),public.unread_task_discussions() from public,anon;
grant execute on function public.mark_task_discussion_read(uuid,uuid),public.unread_task_discussions() to authenticated;

commit;
