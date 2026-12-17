// Private input contains reviewed personnel UUIDs, pinned Auth UUIDs (or
// explicit null for unlinked personnel) and edges. No inference from names.
import {readFileSync,writeFileSync,realpathSync} from 'node:fs'
import {resolve,relative} from 'node:path'
import {fileURLToPath} from 'node:url'

export function operation({people,edges},apply=false){
  const uuid=value=>{
    if(typeof value!=='string'||!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value))
      throw Error('Invalid UUID')
    return "'"+value+"'::uuid"
  }
  const ids=new Map(people)
  const logins=people.map(p=>p[1]).filter(x=>x!==null)
  if(!people.length||!edges.length||ids.size!==people.length||new Set(logins).size!==logins.length||
    new Map(edges).size!==edges.length||edges.some(([a,b])=>a===b||!ids.has(a)||!ids.has(b)))
    throw Error('Invalid or ambiguous input')
  const nodes=people.map(([id,login])=>'('+uuid(id)+','+(login===null?'null::uuid':uuid(login))+')').join(',\n')
  const links=edges.map(([a,b])=>'('+uuid(a)+','+uuid(b)+')').join(',\n')
  const check=`with proposed(person_id,login_id) as (values ${nodes}),
  checked as (
    select x.person_id,case
      when p.id is null then 'missing personnel'
      when p.email is not null and (trim(p.email)='' or
        (select count(*) from public.task_personnel t where lower(trim(t.email))=lower(trim(p.email)))<>1) then 'ambiguous personnel'
      when x.login_id is null then case when
        exists(select from auth.users a where lower(a.email)=lower(trim(p.email))) or
        exists(select from public.task_members t where lower(trim(t.email))=lower(trim(p.email)))
        then 'unexpected link' else 'unlinked' end
      when u.id is null or u.deleted_at is not null or u.banned_until>now() or
        lower(u.email) is distinct from lower(trim(p.email)) or
        (select count(*) from auth.users a where lower(a.email)=lower(u.email))<>1 then 'invalid login'
      when (select count(*) from public.task_members m where lower(trim(m.email))=lower(u.email))<>1
        or not exists(select from public.task_members m where m.email=lower(u.email) and m.active) then 'membership review'
      else 'linked' end status
    from proposed x left join public.task_personnel p on p.id=x.person_id
    left join auth.users u on u.id=x.login_id
  )`
  if(!apply)return `begin read only;\n${check} select * from checked order by person_id;\nrollback;\n`
  return `begin;
set local lock_timeout='5s';
lock table centurian_internal.reporting,centurian_internal.reporting_people in exclusive mode;
lock table public.task_members,public.task_personnel in share row exclusive mode;
do $$
begin
  if exists(${check} select from checked where status not in ('linked','unlinked'))
    then raise exception 'Identity or membership mismatch'; end if;
  insert into centurian_internal.reporting_people(person_id,employed,login_id)
    select person_id,true,login_id from (values ${nodes}) as v(person_id,login_id)
    on conflict(person_id) do nothing;
  if exists(select from (values ${nodes}) as v(person_id,login_id)
    join centurian_internal.reporting_people r using(person_id)
    where not r.employed or r.login_id is distinct from v.login_id)
    then raise exception 'Employment or identity conflict'; end if;
  insert into centurian_internal.reporting(employee,manager) values ${links}
    on conflict(employee) do nothing;
  if exists(select from (values ${links}) as v(employee,manager)
    join centurian_internal.reporting r using(employee) where v.manager<>r.manager)
    then raise exception 'Conflicting manager'; end if;
end $$;
commit;\n`
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const dest=realpathSync(process.argv[2])
  const repo=fileURLToPath(new URL('../../',import.meta.url))
  if(!relative(repo,dest).startsWith('../'))throw Error('Use a private path outside the repository')
  const graph=JSON.parse(readFileSync(0,'utf8'))
  for(const name of ['preview','apply'])writeFileSync(resolve(dest,name+'.sql'),operation(graph,name==='apply'),{mode:0o600,flag:'wx'})
}
