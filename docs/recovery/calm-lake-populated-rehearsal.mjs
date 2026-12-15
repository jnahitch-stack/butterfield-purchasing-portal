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
const tables=['auth.users','public.task_members','public.tasks','public.centurian_spaces','public.centurian_messages','storage.objects','public.nb01_notebooks','public.nb01_references','public.beta_programme','public.task_departments']
const inventory=async db=>Promise.all(tables.map(async t=>(await db.query(`select to_jsonb(t) as row from ${t} t order by to_jsonb(t)::text`)).rows))
const before=await inventory(db)
const snap=await db.dumpDataDir('gzip')
for(const f of files.filter(f=>f.startsWith('20261215')))await apply(f)
assert.deepEqual(await inventory(db),before)
console.log('PASS: 10 populated relation inventories unchanged across all eight migrations')
await use(A,owner)
assert.equal((await query(`select count(*)::int as n from storage.objects where bucket_id='task-evidence' and name='${T}/legacy.pdf'`))[0].n,1)
await db.exec(`insert into storage.objects(bucket_id,name) values ('task-evidence','${T}/classic-new.pdf');`)
assert.equal((await query(`update public.tasks set description='Classic edit' where id='${T}' returning id`)).length,1)
const tree=await query(`select id,parent_id,activity_id,follows_programme from public.tasks order by id`)
assert.equal(tree[1].parent_id,T)
assert.equal(tree[1].activity_id,tree[0].activity_id)
assert.equal(tree[0].follows_programme,true)
assert.equal((await query('select function_name from public.task_departments'))[0].function_name,'Production')
assert.equal((await query('select count(*)::int n from public.nb01_references'))[0].n,1)
await db.exec('reset role')
await use(B,other)
assert.equal((await query('select count(*)::int n from storage.objects'))[0].n,0)
assert.equal((await query('select count(*)::int n from public.tasks'))[0].n,0)
console.log('PASS: Classic edit and legacy upload/read, inherited programme context, department and NB-01 reads, nonmember task/file denial')
await db.close()
const restored=await PGlite.create({loadDataDir:snap})
assert.deepEqual(await inventory(restored),before)
console.log('PASS: disposable populated database snapshot restore matched pre-change inventories; Storage represented as metadata')
await restored.close()
