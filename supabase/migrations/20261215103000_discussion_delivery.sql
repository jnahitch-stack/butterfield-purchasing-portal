begin;

-- Use the same task visibility conditions as the authenticated task policies,
-- evaluated for the intended recipient instead of for the sending session.
create function centurian_internal.discussion_audience(p_space uuid,p_task uuid)
returns table(email text,display_name text,departments text[])
language sql stable security definer set search_path='' as $$
  with accounts as (
    select m.email,m.display_name,m.view_departments||m.edit_departments departments,
      m.can_view_own,m.can_view_unallocated,m.can_rfq,m.can_rfp,
      exists(select 1 from public.task_admins a where a.email=m.email) admin
    from public.task_members m where m.active
    union all
    select a.email,split_part(a.email,'@',1),'{}',false,false,true,true,true
    from public.task_admins a where not exists(select 1 from public.task_members m where m.active and m.email=a.email)
  )
  select a.email,a.display_name,a.departments
  from accounts a
  left join public.tasks t on t.id=p_task
  where a.email ~ '^[a-z0-9_+.-]+@butterfieldsigns\.co\.uk$'
    and (
      (p_space is not null and p_task is null and exists(select 1 from public.centurian_spaces s where s.id=p_space)
        and (a.admin or exists(select 1 from public.centurian_space_members sm where sm.space_id=p_space and sm.email=a.email)))
      or (p_space is null and t.id is not null
        and (a.admin or (not t.private and t.archived_at is null
          and (t.owner=a.email or (t.created_by=a.email and a.can_view_own)
            or (t.owner is null and a.can_view_unallocated) or t.department=any(a.departments))
          and (t.request_type<>'RFQ' or a.can_rfq) and (t.request_type<>'RFP' or a.can_rfp)))
        and (t.project_id is null or a.admin or exists(
          select 1 from public.centurian_space_members sm where sm.space_id=t.project_id and sm.email=a.email)))
    );
$$;

create function public.discussion_mention_options(p_space uuid,p_task uuid)
returns table(token text,label text,kind text)
language sql stable security definer set search_path='' as $$
  with audience as (select * from centurian_internal.discussion_audience(p_space,p_task)),
  allowed as (select 1 from audience where email=public.company_email() and public.company_user())
  select split_part(email,'@',1),coalesce(nullif(display_name,''),split_part(email,'@',1)),'person'
    from audience where email<>public.company_email() and exists(select 1 from allowed)
  union
  select 'dept:'||encode(convert_to(lower(d.name),'UTF8'),'hex'),d.name,'department'
    from public.task_departments d where d.active and exists(select 1 from allowed)
      and exists(select 1 from audience a where a.email<>public.company_email() and d.name=any(a.departments))
  order by 2,1;
$$;

create table public.centurian_task_mentions(
  recipient text not null,
  message_id uuid not null references public.centurian_messages(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  author text not null,
  created_at timestamptz not null,
  read_at timestamptz,
  primary key(recipient,message_id)
);
alter table public.centurian_task_mentions enable row level security;
create policy own_task_mentions on public.centurian_task_mentions for all to authenticated
  using(recipient=public.company_email() and exists(select 1 from public.tasks t where t.id=task_id))
  with check(recipient=public.company_email() and exists(select 1 from public.tasks t where t.id=task_id));
create index centurian_task_mentions_unread on public.centurian_task_mentions(recipient,task_id) where read_at is null;

create function centurian_internal.route_discussion_mentions()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.task_id is not null then
    insert into public.centurian_task_mentions(recipient,message_id,task_id,author,created_at)
    select a.email,new.id,new.task_id,new.author,new.created_at
    from centurian_internal.discussion_audience(null,new.task_id) a
    where a.email<>new.author and exists(
      select 1 from regexp_matches(lower(new.body),'(?<![[:alnum:]_+@.:-])@(dept:[a-f0-9]+|[[:alnum:]_+.-]+)(?![[:alnum:]_+@.:-])','g') token
      where rtrim(token[1],'.')=split_part(a.email,'@',1) or exists(
        select 1 from public.task_departments d where d.active and d.name=any(a.departments)
          and rtrim(token[1],'.')='dept:'||encode(convert_to(lower(d.name),'UTF8'),'hex'))
    ) on conflict do nothing;
  else
    insert into public.centurian_chat_mentions(recipient,message_id,space_id,author,created_at)
    select a.email,new.id,new.space_id,new.author,new.created_at
    from centurian_internal.discussion_audience(new.space_id,null) a
    where a.email<>new.author and exists(
      select 1 from regexp_matches(lower(new.body),'(?<![[:alnum:]_+@.:-])@dept:([a-f0-9]+)(?![[:alnum:]_+@:-])','g') token
      join public.task_departments d on token[1]=encode(convert_to(lower(d.name),'UTF8'),'hex')
      where d.active and d.name=any(a.departments)
    ) on conflict do nothing;
  end if;
  return new;
end;
$$;
create trigger cn_discussion_mentions after insert on public.centurian_messages
  for each row when (position('@' in new.body)>0)
  execute function centurian_internal.route_discussion_mentions();

alter table public.centurian_messages add constraint cn_message_task_pair unique(id,task_id);
alter table public.centurian_messages add constraint cn_task_reply_context
  foreign key(reply_to,task_id) references public.centurian_messages(id,task_id);
alter table public.centurian_messages drop constraint centurian_message_reply_requires_space;
alter table public.centurian_messages add constraint cn_message_not_self_reply check(reply_to is distinct from id);

revoke all on function centurian_internal.discussion_audience(uuid,uuid),centurian_internal.route_discussion_mentions() from public,anon,authenticated;
revoke all on function public.discussion_mention_options(uuid,uuid) from public,anon;
grant execute on function public.discussion_mention_options(uuid,uuid) to authenticated;
revoke all on public.centurian_task_mentions from public,anon,authenticated;
grant select, update(read_at) on public.centurian_task_mentions to authenticated;

commit;
