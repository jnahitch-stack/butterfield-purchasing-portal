import {PGlite} from '@electric-sql/pglite';
import {readFileSync, readdirSync} from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite();
const fixture = new URL('./fixtures/rev-3.9.10.sql', import.meta.url);
const migrations = new URL('../supabase/migrations/', import.meta.url);
const migration = readdirSync(migrations).find(name => name.endsWith('_rev_3_9_11_project_spaces.sql'));
assert.ok(migration, 'Rev 3.9.11 migration is present');
await db.exec(readFileSync(fixture, 'utf8'));
await db.exec(readFileSync(new URL(migration, migrations), 'utf8'));

const mentionMigration = readdirSync(migrations).find(name => name.endsWith('_rev_3_9_12_chat_mentions.sql'));
assert.ok(mentionMigration);
await db.exec('create publication supabase_realtime');
await db.exec(readFileSync(new URL(mentionMigration, migrations), 'utf8'));

const uuid = n => '00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [admin, member, outsider, suspended, message, reply, submission, child, foreign, noPermission] =
  Array.from({length:10}, (_,i) => uuid(i+1));
const email = name => name+'@butterfieldsigns.co.uk';
const claims = (user, name) => JSON.stringify({sub:user, email:email(name)});
async function asUser(user, name) {
  await db.exec("set role authenticated; set request.jwt.claims = '"+claims(user,name)+"'");
}
async function reset() {await db.exec('reset role');}
const rows = async (sql,args) => (await db.query(sql,args)).rows;
const department = 'General';
await db.query('insert into auth.users(id) values ($1),($2),($3),($4),($5)', [admin,member,outsider,suspended,noPermission]);
await db.query('insert into public.task_admins(email) values ($1)', [email('admin')]);
await db.query(`insert into public.task_members(email,display_name,active,can_submit,can_subtasks,can_view_own,can_edit_own,can_complete,can_allocate,view_departments,edit_departments)
 values ($1,'Member',true,true,true,true,true,true,true,array['General'],array['General']),
 ($2,'Outsider',true,true,true,true,true,true,true,array['General'],array['General']),
 ($3,'Suspended',false,true,true,true,true,true,true,array['General'],array['General']),
 ($4,'Reader',true,false,false,false,false,false,false,array['General'],'{}')`,[email('member'),email('outsider'),email('suspended'),email('reader')]);
await db.query('insert into public.task_departments(name) values ($1)',[department]);
await db.exec("insert into public.task_types(name) values ('Task');");
await asUser(admin,'admin');
await db.query("insert into public.centurian_spaces(name) values ('Production test one'),('Production test two')");
await reset();
const spaces = await rows("select id from public.centurian_spaces order by name");
const [a,b] = spaces.map(item=>item.id);
await db.query('insert into public.centurian_space_members(space_id,email) values ($1,$2),($1,$3),($1,$4),($5,$6)',[a,email('member'),email('suspended'),email('reader'),b,email('outsider')]);
const send = (room, tx, body, files=[], target=null) => rows('select public.centurian_send_to_space($1,$2,$3,$4,$5) id',[room,tx,body,JSON.stringify(files),target]);
const path = a+'/'+member+'/test.txt';
const attachment = {object_path:path,file_name:'test.txt',mime_type:'text/plain',size_bytes:4};
const create = (room, tx, parent=null, source=null, owner=null, due='2026-12-08') =>
 rows("select public.centurian_create_space_task($1,$2,'Prepare drawings','General','Normal','2026-12-07',$3,$4,$5,$6,null) id",[room,tx,due,parent,source,owner]);
const unread = () => rows('select * from public.centurian_unread_spaces()');
const mark = id => rows('select public.centurian_mark_space_read($1,$2)',[a,id]);

await db.exec('reset role; set role anon');
await assert.rejects(unread(), /permission denied/);
await assert.rejects(create(a,submission), /permission denied/);
await asUser(outsider,'outsider');
await assert.rejects(create(a,submission), /Project access denied/);
await assert.rejects(send(a,message,'Outside'), /Project access denied/);
await assert.rejects(db.query("insert into storage.objects values ('centurian-project-files',$1)",[path]), /row-level security/);
await asUser(suspended,'suspended');
await assert.rejects(create(a,submission), /Task submission permission required/);
await asUser(noPermission,'reader');
await assert.rejects(create(a,submission), /Task submission permission required/);
await asUser(member,'member');
await assert.rejects(send(a,message,'With attachment',[attachment]), /row-level security/);
assert.equal((await rows('select id from public.centurian_messages')).length,0);
await db.query("insert into storage.objects values ('centurian-project-files',$1)",[path]);
await asUser(noPermission,'reader');
assert.equal((await rows("select name from storage.objects where name=$1",[path])).length,0);
await asUser(member,'member');
assert.deepEqual(await send(a,message,'With attachment',[attachment]),[{id:message}]);
assert.deepEqual(await send(a,message,'With attachment',[attachment]),[{id:message}]);
assert.equal((await rows('select * from public.centurian_project_files')).length,1);
assert.equal((await rows("delete from storage.objects where name=$1 returning name",[path])).length,0);
assert.deepEqual(await unread(),[]);
const directPath = a+'/'+member+'/direct.txt';
const direct = {...attachment,object_path:directPath,file_name:'direct.txt'};
await db.query("insert into storage.objects values ('centurian-project-files',$1)",[directPath]);
await send(a,uuid(22),null,[direct]);
await send(a,uuid(22),null,[direct]);
assert.equal((await rows('select * from public.centurian_project_files where message_id is null')).length,1);
const abandoned = a+'/'+member+'/abandoned.txt';
await db.query("insert into storage.objects values ('centurian-project-files',$1)",[abandoned]);
assert.equal((await rows("delete from storage.objects where name=$1 returning name",[abandoned])).length,1);
await asUser(noPermission,'reader');
assert.equal((await rows("select name from storage.objects where name=$1",[path])).length,1);
await asUser(admin,'admin');
assert.deepEqual(await unread(),[{space_id:a}]);
await mark(message);
assert.deepEqual(await unread(),[]);
await assert.rejects(send(b,foreign,'Wrong thread',[],message), /foreign key/);
await send(a,reply,'A reply',[],message);
await asUser(member,'member');
assert.deepEqual(await unread(),[{space_id:a}]);
await mark(reply);
await mark(message);
assert.deepEqual(await unread(),[]);
await assert.rejects(create(a,submission,null,message,email('member'),'2026-12-04'), /Check the task/);
const [{id:task}] = await create(a,submission,null,message,email('member'));
assert.deepEqual(await create(a,submission,null,message,email('member')),[{id:task}]);
await assert.rejects(create(a,uuid(21),null,message), /already been converted/);
const [{id:subtask}] = await create(a,child,task,null,email('member'));
assert.equal((await rows('select parent_id from public.tasks where id=$1',[subtask]))[0].parent_id,task);
assert.equal((await rows('select * from public.centurian_space_tasks where space_id=$1',[a])).length,2);
await assert.rejects(db.query('insert into public.centurian_space_tasks values ($1,$2)',[a,task]), /row-level security/);
await db.query("update public.tasks set status='Complete' where id=$1",[subtask]);
assert.equal((await rows('select completed_by from public.tasks where id=$1',[subtask]))[0].completed_by,email('member'));
assert.equal((await rows('select request_details from public.tasks where id=$1',[task]))[0].request_details.sourceMessageId,message);
await asUser(outsider,'outsider');
assert.deepEqual(await unread(),[]);
assert.equal((await rows('select * from storage.objects')).length,0);
await asUser(outsider,'outsider');
assert.deepEqual(await rows('select * from public.centurian_mention_candidates($1)',[a]),[]);
await asUser(admin,'admin');
const mentioned = uuid(30);
await send(a,mentioned,'Check @member and @MEMBER. Skip member@butterfieldsigns.co.uk and @suspended.');
assert.deepEqual(await send(a,mentioned,'Check @member'),[{id:mentioned}]);
assert.equal((await rows('select * from public.centurian_chat_mentions')).length,0);
await asUser(member,'member');
assert.deepEqual(await rows('select message_id from public.centurian_chat_mentions'),[{message_id:mentioned}]);
await db.query('update public.centurian_chat_mentions set read_at=now() where message_id=$1',[mentioned]);
assert.equal((await rows('select * from public.centurian_chat_mentions where read_at is null')).length,0);
await asUser(admin,'admin');
await db.query('delete from public.centurian_space_members where space_id=$1 and email=$2',[a,email('member')]);
await asUser(member,'member');
assert.equal((await rows('select * from public.centurian_messages')).length,0);
assert.equal((await rows('select * from public.centurian_project_files')).length,0);
assert.equal((await rows('select * from storage.objects')).length,0);
assert.deepEqual(await unread(),[]);
assert.equal((await rows('select * from public.centurian_chat_mentions')).length,0);
console.log('Database regression passed: storage RLS, rollback, retry, replies, unread cursors, task/subtask linkage, completion and membership removal.');
await db.close();
