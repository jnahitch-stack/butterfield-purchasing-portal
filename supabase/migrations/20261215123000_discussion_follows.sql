begin;

create table public.centurian_discussion_follows(
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  message_id uuid not null references public.centurian_messages(id) on delete cascade,
  primary key(user_id,message_id)
);
alter table public.centurian_discussion_follows enable row level security;
create policy own_discussion_follows on public.centurian_discussion_follows to authenticated
  using(user_id=auth.uid() and exists(select 1 from public.centurian_messages m where m.id=message_id))
  with check(user_id=auth.uid() and exists(select 1 from public.centurian_messages m where m.id=message_id));
create index centurian_discussion_follow_message on public.centurian_discussion_follows(message_id);

create table public.centurian_discussion_reply_notifications (
  user_id uuid not null references auth.users(id) on delete cascade,
  message_id uuid not null references public.centurian_messages(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete cascade,
  space_id uuid references public.centurian_spaces(id) on delete cascade,
  author text not null,
  created_at timestamptz not null,
  read_at timestamptz,
  primary key(user_id,message_id),
  check(num_nonnulls(task_id,space_id)=1)
);
alter table public.centurian_discussion_reply_notifications enable row level security;
create policy own_reply_notifications on public.centurian_discussion_reply_notifications to authenticated
  using(user_id=auth.uid() and exists(select 1 from public.centurian_messages m where m.id=message_id))
  with check(user_id=auth.uid() and exists(select 1 from public.centurian_messages m where m.id=message_id));
create index centurian_reply_notification_order on public.centurian_discussion_reply_notifications(user_id,created_at desc);

create function centurian_internal.notify_followed_reply()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.centurian_discussion_reply_notifications(user_id,message_id,task_id,space_id,author,created_at)
    with recursive ancestry(id,parent) as (
      select m.id,m.reply_to from public.centurian_messages m where m.id=new.reply_to
      union select m.id,m.reply_to from public.centurian_messages m join ancestry a on m.id=a.parent
    )
    select distinct f.user_id,new.id,new.task_id,new.space_id,new.author,new.created_at
    from ancestry a join public.centurian_discussion_follows f on f.message_id=a.id
    join auth.users u on u.id=f.user_id
    join centurian_internal.discussion_audience(new.space_id,new.task_id) audience on audience.email=lower(u.email)
    where audience.email<>new.author
      and not exists(select 1 from public.centurian_chat_mentions n where n.recipient=audience.email and n.message_id=new.id)
      and not exists(select 1 from public.centurian_task_mentions n where n.recipient=audience.email and n.message_id=new.id)
    on conflict do nothing;
  return new;
end;
$$;
revoke all on function centurian_internal.notify_followed_reply() from public,anon,authenticated;
create trigger zz_notify_followed_reply after insert on public.centurian_messages
  for each row when(new.reply_to is not null) execute function centurian_internal.notify_followed_reply();
revoke all on public.centurian_discussion_follows,public.centurian_discussion_reply_notifications from public,anon,authenticated;
grant select,insert(message_id),delete on public.centurian_discussion_follows to authenticated;
grant select,update(read_at) on public.centurian_discussion_reply_notifications to authenticated;

commit;
