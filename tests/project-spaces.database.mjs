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
await asUser(admin,'admin');
const [{id:legacy,updated_at:legacyVersion}]=await rows("insert into public.tasks(project,description,department) values ('Legacy','Keep existing identity','General') returning id,updated_at");
const [{id:legacyChild}]=await rows("insert into public.tasks(project,description,department,parent_id) values ('Legacy','Keep existing child','General',$1) returning id",[legacy]);
await reset();
await db.exec(readFileSync(new URL('20261208090000_preconstruction_beta.sql',migrations),'utf8'));
await asUser(admin,'admin');
const legacyWriter=await rows("insert into public.tasks(project,description,department) values ('Legacy client','Compatibility test','General') returning project_id");
assert.deepEqual(legacyWriter,[{project_id:null}]);
await reset();
await rows('update public.beta_settings set require_project_on_new_tasks=true');
const project=uuid(90), otherProject=uuid(91), milestone=uuid(92);
const makeProject=(id,name)=>rows("select public.beta_create_project($1,$2,'Synthetic Customer','North Site','') id",[id,name]);
const programme=id=>rows('select * from public.beta_programme where project_id=$1 order by position',[id]);
await asUser(member,'member');
assert.deepEqual(await makeProject(project,'Tender Review'),[{id:project}]);
assert.deepEqual(await makeProject(project,'Tender Review'),[{id:project}]);
let items=await programme(project);
assert.deepEqual(items.map(item=>item.label),['Quote','Survey','Design','Manufacture','Install']);
assert.ok(items.every(item=>item.finish===null));
assert.equal((await rows('select id from public.centurian_spaces where id=$1',[project])).length,1);
const quote=items[0].id;
await rows("select public.beta_add_item($1,$2,'Order Received',true)",[project,milestone]);
await assert.rejects(rows("insert into public.tasks(project,description,department) values ('No job','Invalid','General')"),/Select a project/);
const addAction=(label,due,linked)=>rows(`insert into public.tasks(project_id,project,activity_id,description,department,owner,due,follows_programme)
  values ($1,'Tender Review',$2,$3,'General',$4,$5,$6) returning id`,[project,quote,label,email('member'),due,linked]);
const [[{id:undated}],[{id:relative}],[{id:fixed}],[{id:finished}]] = await Promise.all([
  addAction('Review tender documents',null,true),addAction('Request estimate','2026-12-12',true),
  addAction('Review replies','2026-12-13',false),addAction('Issue quote manually','2026-12-14',true)
]);
await rows("update public.tasks set status='Complete' where id=$1",[finished]);
const schedule=(version,finish)=>rows("select public.beta_schedule($1,$2,$3,'2026-12-08',$4)",[project,quote,version,finish]);
const dueOf=async id=>(await rows('select due::text,deadline_offset from public.tasks where id=$1',[id]))[0];
await schedule(1,'2026-12-10');
assert.deepEqual(await dueOf(undated),{due:'2026-12-10',deadline_offset:0});
assert.deepEqual(await dueOf(relative),{due:'2026-12-12',deadline_offset:2});
await schedule(2,'2026-12-17');
assert.equal((await dueOf(undated)).due,'2026-12-17');
assert.equal((await dueOf(relative)).due,'2026-12-19');
assert.equal((await dueOf(fixed)).due,'2026-12-13');
assert.equal((await dueOf(finished)).due,'2026-12-14');
await assert.rejects(schedule(2,'2026-12-18'),/Programme changed/);
await assert.rejects(rows('select public.beta_schedule($1,$2,3,null,null)',[project,quote]),/Detach or complete/);
const [nested]=await rows("insert into public.tasks(project,description,department,parent_id) values ('Inherited','Review tender pack','General',$1) returning project_id,activity_id",[undated]);
assert.deepEqual(nested,{project_id:project,activity_id:quote});
assert.equal((await rows('select task_id from public.centurian_space_tasks where space_id=$1',[project])).length,5);
await asUser(outsider,'outsider');
assert.deepEqual(await programme(project),[]);
assert.deepEqual(await rows('select id from public.tasks where project_id=$1',[project]),[]);
await assert.rejects(schedule(3,'2026-12-18'),/Project access denied/);
await makeProject(otherProject,'Other Job');
await asUser(admin,'admin');
assert.deepEqual(await rows('select project_id from public.tasks where id=$1',[legacy]),[{project_id:null}]);
await rows('select public.beta_link_legacy_task($1,$2,$3)',[legacy,project,legacyVersion]);
assert.deepEqual(await rows('select project_id,parent_id from public.tasks where id=$1',[legacyChild]),[{project_id:project,parent_id:legacy}]);
assert.equal((await rows('select id from public.task_history where task_id=$1',[legacy])).length,2);
const foreignActivity=(await programme(otherProject))[0].id;
await assert.rejects(rows("insert into public.tasks(project_id,activity_id,project,description,department) values ($1,$2,'Project','Invalid','General')",[project,foreignActivity]),/Activity must belong|foreign key/);
const [oldSpaceTask]=await rows('select updated_at from public.tasks where id=$1',[task]);
const oldMessages=await rows('select id from public.centurian_messages where space_id=$1 order by id',[a]);
assert.deepEqual(await rows("select public.beta_adopt_space($1,'Customer','Site','') id",[a]),[{id:a}]);
await rows('select public.beta_link_legacy_task($1,$2,$3)',[task,a,oldSpaceTask.updated_at]);
assert.deepEqual(await rows('select id from public.centurian_messages where space_id=$1 order by id',[a]),oldMessages);
assert.equal((await rows('select project_id from public.tasks where id=$1',[subtask]))[0].project_id,a);
await rows('update public.beta_settings set creation_enabled=false');
await asUser(member,'member');
await assert.rejects(makeProject(uuid(93),'Disabled'),/switched off/);
assert.equal((await programme(project)).length,6);
await asUser(suspended,'suspended');
assert.deepEqual(await programme(project),[]);
await assert.rejects(makeProject(uuid(94),'Suspended'),/Active account required/);
await reset();
await db.exec(readFileSync(new URL('20261208103000_beta_programme_context.sql',migrations),'utf8'));
await asUser(admin,'admin');
await rows('select public.beta_capture_baseline($1)',[project]);
const [beforeBaseline]=await rows('select forecast::text,items from public.beta_baselines where project_id=$1',[project]);
await schedule(3,'2026-12-22');
await rows('select public.beta_capture_baseline($1)',[project]);
assert.deepEqual((await rows('select forecast::text,items from public.beta_baselines where project_id=$1',[project]))[0],beforeBaseline);
await rows("select public.beta_edit_details($1,$2,4,'Review access drawings','{}')",[project,quote]);
await assert.rejects(rows("select public.beta_edit_details($1,$2,4,'Stale','{}')",[project,quote]),/Programme changed/);
const requirement=uuid(95);
await rows("select public.beta_save_resource($1,$2,$3,'HIAB',2,'Planning only')",[project,quote,requirement]);
assert.deepEqual(await rows('select activity_id,quantity from public.beta_resources where id=$1',[requirement]),[{activity_id:quote,quantity:2}]);
assert.equal((await rows('select id from public.beta_programme_history where activity_id=$1',[quote])).length,3);
await reset();
await rows('update public.beta_programme set planning_locked=true where id=$1',[quote]);
await asUser(admin,'admin');
await assert.rejects(schedule(5,'2026-12-23'),/fixed dates/);
assert.equal((await dueOf(undated)).due,'2026-12-22');
await asUser(outsider,'outsider');
assert.deepEqual(await rows('select id from public.beta_resources where project_id=$1',[project]),[]);
assert.deepEqual(await rows('select project_id from public.beta_baselines where project_id=$1',[project]),[]);
await assert.rejects(rows("select public.beta_save_resource($1,$2,$3,'HIAB',2,'Forbidden')",[project,quote,requirement]),/Project access denied/);
await reset();
await db.exec(readFileSync(new URL('20261208113000_allocate_existing_programme_tasks.sql',migrations),'utf8'));
await asUser(admin,'admin');
const survey=(await programme(project)).find(item=>item.label==='Survey').id;
await rows("select public.beta_schedule($1,$2,1,'2026-12-10','2026-12-15')",[project,survey]);
const allocate=(task,job,activity,version,follow=true)=>rows(
  'select public.beta_allocate_existing_task($1,$2,$3,$4,$5)',[task,job,activity,version,follow]);
const [linkedVersion]=await rows('select updated_at from public.tasks where id=$1',[legacyChild]);
await assert.rejects(allocate(legacyChild,project,foreignActivity,linkedVersion.updated_at),/activity from this project/);
await assert.rejects(allocate(legacyChild,project,survey,'2000-01-01'),/Task changed/);
await db.query("update public.tasks set due='2026-12-17' where id=$1",[legacyChild]);
const [datedVersion]=await rows('select updated_at from public.tasks where id=$1',[legacyChild]);
await allocate(legacyChild,project,survey,datedVersion.updated_at);
assert.deepEqual(await dueOf(legacyChild),{due:'2026-12-17',deadline_offset:2});
await rows("select public.beta_schedule($1,$2,2,'2026-12-10','2026-12-18')",[project,survey]);
assert.equal((await dueOf(legacyChild)).due,'2026-12-20');
const [state]=await rows('select activity_id,parent_id from public.tasks where id=$1',[legacyChild]);
assert.deepEqual(state,{activity_id:survey,parent_id:legacy});
const [rootState]=await rows('select activity_id from public.tasks where id=$1',[legacy]);
assert.equal(rootState.activity_id,null);
await asUser(member,'member');
await assert.rejects(allocate(legacyChild,project,survey,datedVersion.updated_at),/Administrator/);
await reset();
await db.exec(readFileSync(new URL('20261209100000_department_functions.sql',migrations),'utf8'));
await db.exec(readFileSync(new URL("20261214150000_quick_work.sql",migrations),"utf8"));
await asUser(admin,'admin');
await rows("update public.task_departments set function_name='Commercial' where name='General'");
assert.deepEqual(await rows("select function_name from public.task_departments where name='General'"),[{function_name:'Commercial'}]);
await asUser(member,'member');
await rows("update public.task_departments set function_name='Production' where name='General'");
assert.deepEqual(await rows("select function_name from public.task_departments where name='General'"),[{function_name:'Commercial'}]);
const quickId=uuid(80), quickChild=uuid(81), workspace=uuid(82), sameName=uuid(83), delegated=uuid(84);
const workspaceCreate=(id,name='Workshop')=>rows('select public.create_workspace($1,$2) id',[id,name]);
const capture=(id,{description='Order samples',project=null,parent=null,assignee=email('member'),due=null}={})=>
  rows("select public.capture_task($1,$2,'General',$3,$4,$5,$6) id",[id,description,project,parent,assignee,due]);
const taskVersion=async id=>(await rows('select updated_at::text from public.tasks where id=$1',[id]))[0]?.updated_at;
const attach=(id,project,version)=>rows('select public.beta_link_legacy_task($1,$2,$3)',[id,project,version]);

// Exercise personal capture with no department editing or allocation rights.
await reset();
await rows("update public.task_members set edit_departments='{}',can_allocate=false where email=$1",[email('member')]);
await asUser(member,'member');
await assert.rejects(capture(delegated,{assignee:email('outsider')}),/Allocation permission/);
assert.deepEqual(await capture(quickId),[{id:quickId}]);
assert.deepEqual(await capture(quickId),[{id:quickId}]);
assert.deepEqual(await rows('select owner,status,priority,due,project_id,created_by from public.tasks where id=$1',[quickId]),
  [{owner:email('member'),status:'To do',priority:'Normal',due:null,project_id:null,created_by:email('member')}]);
const staleQuick=await taskVersion(quickId);
await rows("update public.tasks set due='2026-12-24' where id=$1",[quickId]);
await capture(quickChild,{description:'Check colour',parent:quickId});
await assert.rejects(workspaceCreate(workspace),/switched off/);
await asUser(admin,'admin');
await rows('update public.beta_settings set creation_enabled=true');
await asUser(member,'member');
assert.deepEqual(await workspaceCreate(workspace),[{id:workspace}]);
assert.deepEqual(await workspaceCreate(workspace),[{id:workspace}]);
assert.deepEqual(await workspaceCreate(sameName),[{id:sameName}]);
await assert.rejects(attach(quickId,workspace,staleQuick),/Task changed/);
await attach(quickId,workspace,await taskVersion(quickId));
assert.deepEqual(await rows('select id,project_id from public.tasks where id in ($1,$2) order by id',[quickId,quickChild]),
  [{id:quickId,project_id:workspace},{id:quickChild,project_id:workspace}]);
await rows("select public.workspace_details($1,'Synthetic client','Synthetic site','JOB-01')",[workspace]);
assert.deepEqual(await rows('select customer,site from public.beta_projects where id=$1',[workspace]),
  [{customer:'Synthetic client',site:'Synthetic site'}]);
await rows("update public.tasks set status='Complete' where id=$1",[quickChild]);
assert.equal((await rows('select completed_by from public.tasks where id=$1',[quickChild]))[0].completed_by,email('member'));
await asUser(outsider,'outsider');
assert.deepEqual(await rows('select id from public.tasks where id=$1',[quickId]),[]);
await assert.rejects(capture(delegated,{project:workspace,assignee:email('outsider')}),/Workspace access denied/);
await assert.rejects(rows("select public.workspace_details($1,'Other','','')",[workspace]),/Workspace access denied/);
await asUser(suspended,'suspended');
await assert.rejects(workspaceCreate(uuid(85)),/Active account required/);
await assert.rejects(capture(uuid(86)),/submission permission/);
await asUser(admin,'admin');
await assert.rejects(rows("select public.beta_create_project($1,'Formal project','','','')",[uuid(87)]),/Customer and site/);
await rows("insert into public.centurian_space_members(space_id,email) values($1,$2)",[workspace,email('outsider')]);
await reset();
await rows("update public.task_members set edit_departments=array['General'],can_allocate=true where email=$1",[email('member')]);
await asUser(member,'member');
await capture(delegated,{project:workspace,assignee:email('outsider')});
assert.deepEqual(await rows('select id,created_by,owner from public.tasks where id=$1',[delegated]),
  [{id:delegated,created_by:email('member'),owner:email('outsider')}]);
await asUser(outsider,'outsider');
assert.deepEqual(await rows('select id,project_id from public.tasks where id=$1',[delegated]),
  [{id:delegated,project_id:workspace}]);
await assert.rejects(rows("select public.workspace_details($1,'Other','','')",[workspace]),/owner or administrator/);
await reset();
const snapshotTasks=()=>rows('select to_jsonb(t) task from public.tasks t order by id');
const beforeNotebooks=await snapshotTasks();
await db.exec(readFileSync(new URL('20261214160000_nb01_notebooks.sql',migrations),'utf8'));
assert.deepEqual(await snapshotTasks(),beforeNotebooks);
const [bookA,bookB,outsiderBook]=[uuid(88),uuid(89),uuid(90)];
const addNotebook=(id, title, position)=>rows(
  "insert into public.nb01_notebooks(id,name,mode,position) values($1,$2,'manual',$3) returning id",
  [id,title,position]);
const addRef=(book,task,from=null)=>rows('select public.nb01_add_reference($1,$2,$3)',[book,task,from]);
await asUser(member,'member');
assert.deepEqual(await rows('select * from public.nb01_pilot'),[]);
await assert.rejects(addNotebook(bookA,'Quotes',10),/row-level security/);
await assert.rejects(rows('insert into public.nb01_pilot(user_id,enabled) values($1,true)',[member]),/permission denied/);
await reset();
await rows('insert into public.nb01_pilot(user_id,enabled) values($1,true),($2,true),($3,true)',[member,outsider,suspended]);
await asUser(member,'member');
await addNotebook(bookA,'Client',10);
await addNotebook(bookB,'Quotes',20);
await assert.rejects(rows('update public.nb01_pilot set enabled=false where user_id=$1',[member]),/permission denied/);
await rows("update public.nb01_pilot set scope='Team',focused_notebook=$1 where user_id=$2",[bookB,member]);
assert.deepEqual(await rows('select scope,focused_notebook from public.nb01_pilot'),[{scope:'Team',focused_notebook:bookB}]);
await addRef(bookA,quickId);
await addRef(bookB,quickId);
await addRef(bookA,quickId);
assert.deepEqual(await rows('select notebook_id,task_id from public.nb01_references order by notebook_id'),
  [{notebook_id:bookA,task_id:quickId},{notebook_id:bookB,task_id:quickId}]);
await rows('select public.nb01_swap_order(null,$1,$2)',[bookA,bookB]);
assert.deepEqual(await rows('select id from public.nb01_notebooks order by position'),[{id:bookB},{id:bookA}]);
await asUser(outsider,'outsider');
await addNotebook(outsiderBook,'My private notebook',10);
assert.deepEqual(await rows('select id from public.nb01_notebooks'),[{id:outsiderBook}]);
assert.deepEqual(await rows('select * from public.nb01_references'),[]);
await assert.rejects(rows('update public.nb01_pilot set focused_notebook=$1 where user_id=$2',[bookB,outsider]),/Notebook unavailable/);
await assert.rejects(addRef(bookA,delegated),/row-level security/);
await assert.rejects(addRef(outsiderBook,delegated,bookA),/source reference/);
await addRef(outsiderBook,delegated);
await asUser(member,'member');
await addRef(bookB,quickId,bookA);
assert.deepEqual(await rows('select notebook_id from public.nb01_references'),[{notebook_id:bookB}]);
await rows('delete from public.nb01_notebooks where id=$1',[bookB]);
assert.deepEqual(await rows('select focused_notebook from public.nb01_pilot'),[{focused_notebook:null}]);
assert.deepEqual(await rows('select id from public.tasks where id=$1',[quickId]),[{id:quickId}]);
await asUser(suspended,'suspended');
assert.deepEqual(await rows('select id from public.nb01_notebooks'),[]);
await assert.rejects(addNotebook(uuid(91),'Suspended',10),/row-level security/);
await reset();
await rows('delete from public.centurian_space_members where space_id=$1 and email=$2',[workspace,email('outsider')]);
await asUser(outsider,'outsider');
assert.deepEqual(await rows('select task_id from public.nb01_references'),[]);
await assert.rejects(addRef(outsiderBook,delegated),/row-level security/);
await reset();
await rows('update public.nb01_pilot set enabled=false where user_id=$1',[member]);
await asUser(member,'member');
assert.deepEqual(await rows('select id from public.nb01_notebooks'),[]);
await assert.rejects(addNotebook(uuid(92),'Disabled',10),/row-level security/);
await reset();
assert.deepEqual(await rows('select id from public.nb01_notebooks where id=$1',[bookA]),[{id:bookA}]);
assert.deepEqual(await snapshotTasks(),beforeNotebooks);
console.log('NB-01 notebook persistence, permission and rollback regression passed.');
console.log('Quick Work database regression passed.');
console.log('Pre-construction data regression passed.');

await reset();
await db.exec("alter table auth.users add column email text, add column deleted_at timestamptz, add column banned_until timestamptz; update auth.users set email='member@butterfieldsigns.co.uk' where id='"+member+"';");
await db.exec("insert into public.task_departments(name) values ('Estimating'),('Procurement'),('Purchasing') on conflict do nothing");
await db.query("update public.task_members set view_departments=array['General','Estimating','Procurement'] where email=$1",[email('member')]);
for(const name of readdirSync(migrations).filter(name=>name>='20261215101500'&&!name.endsWith('_pad_access.sql')).sort()){
  await reset();
  await db.exec(readFileSync(new URL(name,migrations),'utf8'));
}
await asUser(member,'member');
assert.deepEqual(await rows('select view_departments from public.task_members where email=$1',[email('member')]),[{view_departments:['Commercial','General']}]);
const notebook=uuid(210),collaborative=uuid(211),restricted=uuid(212);
await db.query("select public.configure_notepad($1,'Regression pad',true,'General','{}','{}')",[notebook]);
await db.query("select public.write_notepad_task($1,$2,null,'General','Unallocated notebook task')",[collaborative,notebook]);
await db.query("select public.write_notepad_task($1,$2,null,'General','Private notebook task',true)",[restricted,notebook]);
await asUser(outsider,'outsider');
assert.deepEqual(await rows("select id,owner from public.tasks where id in ($1,$2)",[collaborative,restricted]),[{id:collaborative,owner:null}]);
await asUser(admin,'admin');
assert.deepEqual(await rows("select id from public.tasks where id=$1",[restricted]),[]);
await asUser(member,'member');
const legacyPad=uuid(220)
await db.query("select public.configure_notepad($1,'Legacy',false,null,'{}','{}')",[legacyPad])
for(let i=0;i<9;i++)await db.query("select public.write_notepad_task($1,$2,null,'General',$3,$4)",[uuid(221+i),legacyPad,'Legacy '+i,i===0])
await reset()
await db.query("insert into public.task_personnel(display_name,email) values ('Reviewer',$1)",[email('outsider')])
const snapshot=async()=>Promise.all(['tasks','task_members','task_departments','task_admins','task_personnel','centurian_messages','auth.users','collaborative_notepads'].map(async table=>{
  const data=await rows('select '+(table==='collaborative_notepads'?'id,name,owner_id,department,shared,colleagues':'*')+' from '+table)
  return data.map(row=>JSON.stringify(row)).sort()
}))
const before=await snapshot()
const upgrade=readFileSync(new URL('20261217150000_pad_access.sql',migrations),'utf8')
await db.exec(upgrade.replace(/commit;\s*$/i,'rollback;'))
assert.deepEqual(await snapshot(),before)
assert.equal((await rows("select to_regclass('centurian_internal.reporting') as installed"))[0].installed,null)
console.log('Transaction rollback and pre-upgrade equality passed')
await db.exec(upgrade)
assert.deepEqual(await snapshot(),before)
console.log('Before/after equality (tasks, members, departments, administrators, personnel, messages, users, pads)',before.map(r=>r.length))
await db.query("update auth.users set email=$1 where id=$2",[email('outsider'),outsider])
await db.query("insert into public.task_personnel(display_name,email) values ('Fixture owner',$1)",[email('member')])
await db.exec(`insert into centurian_internal.reporting_people select p.id,true,u.id from public.task_personnel p join auth.users u using(email);
insert into centurian_internal.reporting select e.person_id,m.person_id from centurian_internal.reporting_people e cross join centurian_internal.reporting_people m where e.login_id='${member}' and m.login_id='${outsider}'`)
for(const [user,name] of [[outsider,'outsider'],[admin,'admin']]){
  await asUser(user,name)
  assert.deepEqual(await rows('select id from public.collaborative_notepads where id=$1',[legacyPad]),[])
  assert.deepEqual(await rows('select id from public.tasks where collaborative_notepad=$1 or id=$2',[legacyPad,restricted]),[])
}
await asUser(member,'member')
await assert.rejects(db.query("select public.configure_notepad($1,'Bypass',true,'General','{}','{}')",[legacyPad]))
const localAction=uuid(260),unselected=uuid(261)
for(const key of [localAction,unselected])await db.query("insert into public.tasks(id,description,department,owner,project) values ($1,'Local action','General',$2,'Standalone')",[key,email('member')])
await db.query("select public.save_pad($1,'Registered',true,false,array['General'],'{}',false,-1,true,array[$2::uuid])",[uuid(262),localAction])
assert.deepEqual(await rows('select id from public.tasks where collaborative_notepad=$1',[uuid(262)]),[{id:localAction}])
assert.equal((await rows('select collaborative_notepad from public.tasks where id=$1',[unselected]))[0].collaborative_notepad,null)
await db.query("select public.save_pad($1,'Business',true,false,array['General','Commercial'],'{}',false,-1,true,'{}')",[uuid(250)])
await db.query("select public.save_pad($1,'Business',true,false,'{}','{}',true,1,true,'{}')",[uuid(250)])
await asUser(admin,'admin')
assert.equal((await rows('select id from public.collaborative_notepads where id=$1',[uuid(250)])).length,1)
await asUser(member,'member')
assert.equal((await rows("select public.save_pad($1,'Regression pad',false,true,'{}','{}',false,0,true,'{}') result",[notebook]))[0].result,'pending')
await asUser(admin,'admin')
await db.query('select public.apply_conversion(token) from public.pending_conversions()')
await asUser(outsider,'outsider');
assert.deepEqual(await rows("select id from public.tasks where id=$1",[collaborative]),[]);
await reset();
await db.close();
console.log('Collaborative notebook and private task SQL fixture regression passed.');
