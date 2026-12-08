begin;
alter table public.beta_programme add column notes text not null default '' check(length(notes)<=8000),
 add column accepted_finish date, add column actual_finish date,
 add column planning_locked boolean not null default false,
 add column visit_context jsonb not null default '{}' check(jsonb_typeof(visit_context)='object' and length(visit_context::text)<=12000);
grant select(notes,visit_context,accepted_finish,actual_finish,planning_locked) on public.beta_programme to authenticated;

create table public.beta_baselines (
 project_id uuid primary key references public.beta_projects(id),
 captured_at timestamptz not null default now(),
 captured_by text not null,
 forecast date,
 items jsonb not null
);
create table public.beta_resources (
 id uuid primary key,
 project_id uuid not null,
 activity_id uuid not null,
 kind text not null check(kind in ('Surveyor','Installation crew','HIAB','Dedicated delivery','ROI/NI delivery','Electrician','Access equipment')),
 quantity integer not null check(quantity between 1 and 9999),
 detail text not null check(length(detail)<=500),
 foreign key(activity_id,project_id) references public.beta_programme(id,project_id)
);
create table public.beta_programme_history (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.beta_projects(id),
 activity_id uuid not null,
 created_at timestamptz not null default now(),
 actor text not null,
 kind text not null,
 changes jsonb not null
);
alter table public.beta_baselines enable row level security;
alter table public.beta_resources enable row level security;
alter table public.beta_programme_history enable row level security;
revoke all on public.beta_baselines,public.beta_resources,public.beta_programme_history from public,anon,authenticated;
grant select on public.beta_baselines,public.beta_resources,public.beta_programme_history to authenticated;
create policy beta_baseline_read on public.beta_baselines for select to authenticated using(exists(select 1 from public.beta_projects p where p.id=project_id));
create policy beta_resource_read on public.beta_resources for select to authenticated using(exists(select 1 from public.beta_projects p where p.id=project_id));
create policy beta_history_read on public.beta_programme_history for select to authenticated using(exists(select 1 from public.beta_projects p where p.id=project_id));

create function public.beta_capture_baseline(p_project uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not centurian_internal.beta_access(p_project) or not public.task_admin() then raise exception 'Administrator required'; end if;
 insert into public.beta_baselines(project_id,captured_by,forecast,items)
 select p_project,public.company_email(),max(finish) filter(where not milestone),coalesce(jsonb_object_agg(id,jsonb_build_object('starts',starts,'finish',finish)),'{}')
 from public.beta_programme where project_id=p_project
 on conflict(project_id) do nothing;
end $$;

create function public.beta_edit_details(p_project uuid,p_item uuid,p_version integer,p_notes text,p_visit jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not centurian_internal.beta_access(p_project) then raise exception 'Project access denied'; end if;
 update public.beta_programme set notes=p_notes,visit_context=p_visit,version=version+1
 where id=p_item and project_id=p_project and version=p_version and not milestone;
 if not found then raise exception 'Programme changed. Reopen the item and retry'; end if;
end $$;

create function public.beta_save_resource(p_project uuid,p_item uuid,p_id uuid,p_kind text,p_quantity integer,p_detail text) returns void
language plpgsql security definer set search_path='' as $$
declare before_row jsonb; after_row jsonb;
begin
 if not centurian_internal.beta_access(p_project) then raise exception 'Project access denied'; end if;
 perform 1 from public.beta_programme where id=p_item and project_id=p_project and not milestone for update;
 if not found then raise exception 'Select a planning activity'; end if;
 select to_jsonb(r) into before_row from public.beta_resources r where r.id=p_id and r.project_id=p_project and r.activity_id=p_item;
 insert into public.beta_resources as r values(p_id,p_project,p_item,p_kind,p_quantity,trim(p_detail))
 on conflict(id) do update set kind=excluded.kind,quantity=excluded.quantity,detail=excluded.detail
 where r.project_id=p_project and r.activity_id=p_item returning to_jsonb(r) into after_row;
 if after_row is null then raise exception 'Resource identifier already in use'; end if;
 if after_row is distinct from before_row then
  insert into public.beta_programme_history(project_id,activity_id,actor,kind,changes)
  values(p_project,p_item,public.company_email(),'Resource',jsonb_build_object('before',before_row,'after',after_row));
 end if;
end $$;

create function public.beta_add_milestone(p_project uuid,p_id uuid,p_label text,p_date date)
returns uuid language plpgsql security definer set search_path='' as $$
begin
 perform public.beta_add_item(p_project,p_id,p_label,true);
 if p_date is not null and exists(select 1 from public.beta_programme
   where id=p_id and project_id=p_project and milestone and version=1 and finish is null) then
   perform public.beta_schedule(p_project,p_id,1,null,p_date);
 end if;
 return p_id;
end $$;
revoke all on function public.beta_add_milestone(uuid,uuid,text,date) from public,anon;
grant execute on function public.beta_add_milestone(uuid,uuid,text,date) to authenticated;

create function public.beta_remove_milestone(p_project uuid,p_item uuid,p_version integer) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not centurian_internal.beta_access(p_project) then raise exception 'Project access denied'; end if;
 perform 1 from public.beta_programme where id=p_item and project_id=p_project and version=p_version and milestone for update;
 if not found then raise exception 'Milestone changed. Reopen and retry'; end if;
 if exists(select 1 from public.tasks where activity_id=p_item) then raise exception 'Linked tasks must be retained. Leave this milestone in place'; end if;
 delete from public.beta_programme where id=p_item;
end $$;

create function centurian_internal.beta_audit_programme() returns trigger
language plpgsql security definer set search_path='' as $$
declare row_data public.beta_programme;
begin
 row_data:=case when tg_op='DELETE' then old else new end;
 if tg_op='UPDATE' and (to_jsonb(old)-'version')=(to_jsonb(new)-'version') then return new; end if;
 insert into public.beta_programme_history(project_id,activity_id,actor,kind,changes)
 values(row_data.project_id,row_data.id,public.company_email(),tg_op,
  jsonb_build_object('before',case when tg_op<>'INSERT' then to_jsonb(old) end,
    'after',case when tg_op<>'DELETE' then to_jsonb(new) end));
 return row_data;
end $$;
create trigger beta_audit_programme after insert or update or delete on public.beta_programme
 for each row execute function centurian_internal.beta_audit_programme();
revoke all on function centurian_internal.beta_audit_programme() from public,anon,authenticated;
revoke all on function public.beta_capture_baseline(uuid),public.beta_edit_details(uuid,uuid,integer,text,jsonb),
 public.beta_save_resource(uuid,uuid,uuid,text,integer,text),public.beta_remove_milestone(uuid,uuid,integer) from public,anon;
grant execute on function public.beta_capture_baseline(uuid),public.beta_edit_details(uuid,uuid,integer,text,jsonb),
 public.beta_save_resource(uuid,uuid,uuid,text,integer,text),public.beta_remove_milestone(uuid,uuid,integer) to authenticated;
-- Source dates and fixed status are read-only to application users.
create function centurian_internal.beta_guard_fixed_dates() returns trigger
language plpgsql set search_path='' as $$
begin
 if old.planning_locked and (new.starts,new.finish) is distinct from (old.starts,old.finish) then
  raise exception 'This activity has fixed dates';
 end if;
 return new;
end $$;
create trigger beta_guard_fixed_dates before update on public.beta_programme
 for each row execute function centurian_internal.beta_guard_fixed_dates();
revoke all on function centurian_internal.beta_guard_fixed_dates() from public,anon,authenticated;
commit;
