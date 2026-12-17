begin;
create table public.centurian_inbox_snoozes(
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  notification_key text not null check(length(notification_key) between 1 and 90),
  until_at timestamptz not null,
  primary key(user_id,notification_key)
);
alter table public.centurian_inbox_snoozes enable row level security;
create policy own_inbox_snoozes on public.centurian_inbox_snoozes to authenticated
  using(user_id=auth.uid() and public.company_user())
  with check(user_id=auth.uid() and public.company_user());
revoke all on public.centurian_inbox_snoozes from public,anon,authenticated;
grant select,insert,update(notification_key,until_at),delete on public.centurian_inbox_snoozes to authenticated;
commit;
