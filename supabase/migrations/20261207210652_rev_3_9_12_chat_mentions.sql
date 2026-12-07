begin;

create table public.centurian_chat_mentions (
  message_id uuid not null,
  space_id uuid not null,
  recipient text not null,
  author text not null,
  created_at timestamptz not null,
  read_at timestamptz,
  primary key (recipient, message_id),
  foreign key (message_id, space_id) references public.centurian_messages(id, space_id) on delete cascade
);
alter table public.centurian_chat_mentions enable row level security;
revoke all on public.centurian_chat_mentions from public, anon, authenticated;
grant select, update(read_at) on public.centurian_chat_mentions to authenticated;
create policy own_chat_mentions on public.centurian_chat_mentions for all to authenticated
  using (recipient = public.company_email() and exists (
    select 1 from public.centurian_spaces s where s.id = space_id
  ))
  with check (recipient = public.company_email() and exists (
    select 1 from public.centurian_spaces s where s.id = space_id
  ));
create index centurian_chat_mentions_message_idx on public.centurian_chat_mentions(message_id, space_id);
create index centurian_chat_mentions_unread_idx on public.centurian_chat_mentions(recipient, created_at desc)
  where read_at is null;
alter publication supabase_realtime add table public.centurian_chat_mentions;

create function public.centurian_mention_candidates(p_space uuid)
returns table (handle text, display_name text)
language sql stable security definer set search_path = '' as $$
  select split_part(c.email, '@', 1), c.display_name
  from (
    select m.email, m.display_name
    from public.centurian_space_members sm
    join public.task_members m on m.email = sm.email and m.active
    where sm.space_id = p_space
    union
    select a.email, coalesce(p.display_name, split_part(a.email, '@', 1))
    from public.task_admins a
    left join public.task_personnel p on p.email = a.email
  ) c
  where public.company_user() and c.email <> public.company_email()
    and split_part(c.email, '@', 1) ~ '^[a-z0-9_+.-]+$'
    and exists (
      select 1 from public.centurian_spaces s where s.id = p_space and
        (public.task_admin() or exists (
          select 1 from public.centurian_space_members sm
          where sm.space_id = s.id and sm.email = public.company_email()
        ))
    )
  order by 2, 1;
$$;
revoke all on function public.centurian_mention_candidates(uuid) from public, anon;
grant execute on function public.centurian_mention_candidates(uuid) to authenticated;

create function centurian_internal.notify_chat_mentions()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.centurian_chat_mentions(message_id, space_id, recipient, author, created_at)
  select new.id, new.space_id, c.handle || '@butterfieldsigns.co.uk', new.author, new.created_at
  from public.centurian_mention_candidates(new.space_id) c
  where c.handle in (
    select lower(rtrim(token[1], '.'))
    from regexp_matches(new.body, '(?<![[:alnum:]_+@.-])@([[:alnum:]_+.-]+)(?![[:alnum:]_+@.-])', 'g') token
  )
  on conflict do nothing;
  return new;
end;
$$;
revoke all on function centurian_internal.notify_chat_mentions() from public, anon, authenticated;
create trigger notify_chat_mentions after insert on public.centurian_messages
  for each row when (new.space_id is not null and position('@' in new.body) > 0)
  execute function centurian_internal.notify_chat_mentions();

commit;
