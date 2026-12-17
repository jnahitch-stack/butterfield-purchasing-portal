// Offline compiler. Read the approved JSON pairs on stdin. Never commit input or output.
import {readFileSync,writeFileSync,realpathSync} from 'node:fs'
import {resolve,relative} from 'node:path'
import {fileURLToPath} from 'node:url'

export function operation(pairs,apply=false){
  if(!Array.isArray(pairs)||!pairs.length||pairs.some(pair=>!Array.isArray(pair)||pair.length!==2||
    pair.some(name=>typeof name!=='string'||!name.trim())))throw Error('Expected employee and manager name pairs')
  const input=Buffer.from(JSON.stringify(pairs)).toString('base64')
  const resolvePairs=`with supplied as (
    select n,lower(btrim(pair->>0)) employee,lower(btrim(pair->>1)) manager
    from jsonb_array_elements(convert_from(decode('${input}','base64'),'UTF8')::jsonb)
      with ordinality as src(pair,n)
  ), names as (
    select employee label from supplied union select manager from supplied
  ), unique_person as (
    select label,min(lower(trim(p.email))) email
    from names join public.task_personnel p on lower(trim(p.display_name))=label
    group by label having count(*)=1
  ), eligible as (
    select p.label,m.email,u.id
    from unique_person p join public.task_members m on m.email=p.email and m.active
    join auth.users u on lower(u.email)=m.email
    where (select count(*) from public.task_personnel t where lower(trim(t.email))=p.email)=1
      and (select count(*) from auth.users a where lower(a.email)=p.email)=1
      and (select count(*) from public.task_members t where lower(t.email)=p.email)=1
      and to_jsonb(u)->>'deleted_at' is null
      and coalesce((to_jsonb(u)->>'banned_until')::timestamptz<=now(),true)
  ), resolved as (
    select s.n,e.email employee,m.email manager,
      case when e.id is null or m.id is null then 'skip unmatched, inactive or ambiguous'
           when e.id=m.id then 'skip self'
           when (select count(*) from supplied d where d.employee=s.employee)>1 then 'skip duplicate employee'
           else 'eligible' end status
    from supplied s left join eligible e on e.label=s.employee left join eligible m on m.label=s.manager
  )`
  if(!apply)return `begin read only;
${resolvePairs}
select n,status from resolved order by n;
rollback;\n`
  return `begin;
set local lock_timeout='5s';
lock table centurian_internal.reporting in exclusive mode;
lock table public.task_members,public.task_personnel in share mode;
${resolvePairs}, added as (
  insert into centurian_internal.reporting(employee,manager)
    select employee,manager from resolved where status='eligible'
    on conflict(employee) do nothing returning employee
)
select n,case when status<>'eligible' then status
  when a.employee is not null then 'added'
  when r.manager=s.manager then 'already present'
  else 'skip conflicting mapping' end outcome
from resolved s left join added a using(employee)
left join centurian_internal.reporting r using(employee) order by n;
commit;\n`
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const dest=realpathSync(process.argv[2])
  const repo=fileURLToPath(new URL('../../',import.meta.url))
  if(!relative(repo,dest).startsWith('../'))throw Error('Use a private path outside the repository')
  const pairs=JSON.parse(readFileSync(0,'utf8'))
  for(const name of ['preview','apply'])writeFileSync(resolve(dest,name+'.sql'),operation(pairs,name==='apply'),{mode:0o600,flag:'wx'})
}
