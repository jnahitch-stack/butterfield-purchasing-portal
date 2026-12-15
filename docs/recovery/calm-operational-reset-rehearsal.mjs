import {PGlite} from '@electric-sql/pglite'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const db=await PGlite.create()
const files=readdirSync('supabase/migrations').sort()
const apply=async f=>{await db.exec(readFileSync('supabase/migrations/'+f,'utf8'));console.log('applied',f)}
const query=async q=>(await db.query(q)).rows
const A='10000000-0000-4000-8000-000000000001', B='10000000-0000-4000-8000-000000000002', W='10000000-0000-4000-8000-000000000003', T='10000000-0000-4000-8000-000000000004', C='10000000-0000-4000-8000-000000000005', N='10000000-0000-4000-8000-000000000006'
const owner='owner@butterfieldsigns.co.uk', other='other@butterfieldsigns.co.uk'
const use=(id,email)=>db.exec(`set role authenticated; set request.jwt.claims='${JSON.stringify({sub:id,email})}';`)
await db.exec(readFileSync('tests/fixtures/rev-3.9.10.sql','utf8'))
await db.exec('create publication supabase_realtime')
for(const f of files.filter(f=>f<'20261215'))await apply(f)
await db.exec(`insert into auth.users values ('${A}'),('${B}');
insert into public.task_admins(email) values ('${owner}');
insert into public.task_departments(name,function_name) values ('General','Production');
insert into public.task_types(name) values ('Task');
insert into public.task_members(email,display_name,active,view_departments) values ('${owner}','Owner',true,array['General']),('${other}','Outside',true,array['General']);
insert into public.nb01_pilot(user_id,enabled) values ('${A}',true);`)
await use(A,owner)
await db.exec(`select beta_create_project('${W}','Rehearsal','Synthetic customer','Synthetic site','REH');
select capture_task('${T}','Existing master','General','${W}',null,'${owner}',null);
select beta_allocate_existing_task('${T}','${W}',(select id from public.beta_programme where project_id='${W}' order by id limit 1),(select updated_at from public.tasks where id='${T}'),true);
select capture_task('${C}','Existing child','General','${W}','${T}','${owner}',null);
insert into public.centurian_messages(task_id,body) values ('${T}','Existing discussion');
insert into storage.objects(bucket_id,name) values ('task-evidence','${T}/legacy.pdf');
insert into public.nb01_notebooks(id,name,mode) values ('${N}','Existing notebook','manual');
select nb01_add_reference('${N}','${T}',null); reset role;`)

for (const f of files.filter(f=>f.startsWith('20261215'))) await apply(f)
await db.exec(`update public.nb01_pilot set focused_notebook='${N}' where user_id='${A}';
insert into public.centurian_workspace_meetings(id,workspace,author,date,title,agenda,discussion,aob)
values ('10000000-0000-4000-8000-000000000008','${W}','${owner}','2026-12-15','Synthetic meeting','','','');
insert into public.centurian_workspace_meeting_actions(meeting_id,task_id) values ('10000000-0000-4000-8000-000000000008','${T}');
update public.tasks set archived_at=now() where id='${C}';
insert into public.centurian_inbox_snoozes(user_id,notification_key,until_at) values ('${A}','fixture',now());
`);
const retained=['auth.users','public.task_admins','public.task_members','public.task_personnel','public.task_departments','public.task_types','public.task_routing','public.beta_settings','storage.objects']
const inventory=async()=>Promise.all(retained.map(t=>query(`select to_jsonb(t) from ${t} t order by to_jsonb(t)::text`)))
const security=async()=>query("select schemaname,tablename,policyname,qual,with_check from pg_policies order by 1,2,3")
const initial=await inventory(), rules=await security()
const statements=[
 'centurian_task_files','centurian_project_files','centurian_workspace_meetings','nb01_notebooks','centurian_inbox_snoozes',
 'centurian_messages','tasks','task_history','beta_resources','beta_baselines','beta_programme','beta_programme_history',
 'beta_projects','centurian_spaces'
]
const dependent=['centurian_workspace_meeting_actions','nb01_references','centurian_accountability','centurian_chat_mentions',
 'centurian_discussion_follows','centurian_discussion_reply_notifications','centurian_space_members','centurian_space_reads',
 'centurian_space_tasks','centurian_task_discussion_reads','centurian_task_mentions','task_notifications','centurian_internal.space_task_submissions']
await db.exec('begin')
for(const t of statements)await db.exec('delete from public.'+t)
for(const t of [...statements,...dependent])assert.equal((await query('select count(*)::int n from '+(t.includes('.')?t:'public.'+t)))[0].n,0,t)
assert.deepEqual(await inventory(),initial)
assert.deepEqual(await security(),rules)
assert.deepEqual(await query('select enabled,scope,focused_notebook from public.nb01_pilot'),[{enabled:true,scope:'My work',focused_notebook:null}])
await db.exec('commit')
console.log('PASS: scoped operational DML cleared '+(statements.length+dependent.length)+' tables including archived task and programme audit history; retained account/configuration rows and policies byte-for-byte. Storage inventory remained untouched by SQL.')
await db.close()
