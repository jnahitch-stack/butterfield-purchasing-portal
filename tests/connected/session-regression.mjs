import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { test } from 'node:test'
import { chromium } from 'playwright-core'
import { createClient } from '../../centurian-next/node_modules/@supabase/supabase-js/dist/index.mjs'

const status=JSON.parse(await readFile(process.env.CN05_STATUS,'utf8'))
const origin=new URL(status.API_URL)
assert.equal(origin.origin,'http://127.0.0.1:54321','Use only the disposable local API')
assert.equal(process.env.CN05_DB,'supabase_db_cn05-regression')
assert.match(status.PUBLISHABLE_KEY||'',/^sb_publishable_/,'Local publishable key required')
const adminKey=status.SECRET_KEY||status.SERVICE_ROLE_KEY
assert.ok(adminKey,'Local Auth Admin credential required')
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
  global:{fetch:(input,init)=>fetch(input,{...init,redirect:'error'})}}
const api=key=>createClient(origin.origin,key,options)
const admin=api(adminKey)
const anon=api(status.PUBLISHABLE_KEY)
function result(response,label){
  assert.ok(!response.error,label)
  return response.data
}
function sql(query){
  execFileSync('docker',['exec','-i',process.env.CN05_DB,'sh','-c',
    'PGPASSWORD="$POSTGRES_PASSWORD" exec psql -X -h 127.0.0.1 -v ON_ERROR_STOP=1 -U supabase_admin -d postgres'],
    {input:query,stdio:['pipe','ignore','ignore']})
}

const prefix='cn05-fixture-'+randomBytes(6).toString('hex')
const roles={}
for(const role of ['owner','member','admin','nonmember','inactive']){
  const email=prefix+'-'+role+'@butterfieldsigns.co.uk'
  const password=randomBytes(32).toString('base64url')
  const account=result(await admin.auth.admin.createUser({email,password,email_confirm:true}), 'create synthetic '+role)
  const client=api(status.PUBLISHABLE_KEY)
  result(await client.auth.signInWithPassword({email,password}),'sign in synthetic '+role)
  roles[role]={email,password,id:account.user.id,client}
}
const {owner,member,nonmember,inactive}=roles
sql(`insert into public.task_departments(name) values ('General') on conflict do nothing;
insert into public.task_types(name) values ('Task') on conflict do nothing;
insert into public.task_admins(email) values ('${roles.admin.email}');
insert into public.task_members(email,display_name,active,can_submit,can_subtasks,can_view_own,can_edit_own,can_complete,can_allocate,view_departments,edit_departments)
values ${Object.entries(roles).map(([role,row])=>`('${row.email}','${role}',${role!=='inactive'},true,true,true,true,true,true,array['General'],array['General'])`).join(',')};`)
assert.equal(result(await roles.admin.client.rpc('task_admin'),'administrator check'),true)
assert.equal(result(await inactive.client.rpc('company_user'),'inactive entitlement check'),false)
for(const bucket of ['centurian-project-files','task-evidence']){
  result(await admin.storage.createBucket(bucket,{public:false}),'create private test bucket')
}
const space=randomUUID()
const task=randomUUID()
const taskName='Connected synthetic action'
assert.equal(result(await owner.client.rpc('create_workspace',{p_id:space,p_name:'Connected synthetic workspace'}),'create workspace'),space)
sql(`insert into public.centurian_space_members(space_id,email) values ('${space}','${member.email}');`)

const server=createServer(async (request,response)=>{
  const path=new URL(request.url,'http://127.0.0.1').pathname
  if(path==='/staging-config.json'){
    response.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({url:origin.origin,publishableKey:status.PUBLISHABLE_KEY}))
    return
  }
  if(path!=='/'&&!/^\/assets\/[A-Za-z0-9_.-]+$/.test(path)){response.writeHead(404).end();return}
  try{
    const data=await readFile(join(process.env.CN05_REPO,'centurian-next','dist',path==='/'?'index.html':path))
    response.writeHead(200,{'Content-Type':path.endsWith('.css')?'text/css':path.endsWith('.js')?'text/javascript':'text/html'}).end(data)
  }catch{response.writeHead(404).end()}
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const url='http://127.0.0.1:'+server.address().port+'/?mode=staging'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']})
async function pageFor(role,{clock=false}={}){
  const context=await browser.newContext()
  const page=await context.newPage()
  page.setDefaultTimeout(10000)
  if(clock)await page.clock.install()
  await page.goto(url)
  await page.getByLabel('Email',{exact:true}).fill(role.email)
  try{await page.getByLabel('Password',{exact:true}).fill(role.password)}
  catch{throw new Error('Could not enter the synthetic password in the local browser')}
  await page.getByRole('button',{name:'Sign in to staging',exact:true}).click()
  await page.getByRole('navigation',{name:'Primary'}).waitFor()
  return page
}
try{
  const pageA=await pageFor(owner,{clock:true})
  const pageB=await pageFor(member,{clock:true})
  assert.notEqual(pageA.context(),pageB.context())
  const details=pageB.getByRole('button',{name:'Open details for '+taskName})
  const path=space+'/'+owner.id+'/fixture.png'
  await test('anonymous task denial and owner writes through real RPC and Storage',async()=>{
    assert.ok((await anon.from('tasks').select('id').limit(0)).error)
    assert.ok((await nonmember.client.from('centurian_spaces').select('id').eq('id',space)).data?.length===0)
    assert.equal(result(await owner.client.rpc('capture_task',{p_id:task,p_description:taskName,p_department:'General',
      p_project:space,p_parent:null,p_assignee:member.email,p_due:null}),'capture canonical task'),task)
    const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64')
    result(await owner.client.storage.from('centurian-project-files').upload(path,png,{contentType:'image/png'}),'upload private attachment')
    result(await owner.client.rpc('centurian_send_to_space',{p_space:space,p_submission:randomUUID(),p_body:'Connected synthetic file',
      p_files:[{object_path:path,file_name:'fixture.png',mime_type:'image/png',size_bytes:png.length}],p_reply:null}),'publish workspace file')
    result(await member.client.storage.from('centurian-project-files').download(path),'member downloads before revocation')
    assert.ok((await nonmember.client.storage.from('centurian-project-files').download(path)).error)
  })
  await test('second session discovers the newly created canonical task without manual refresh',async()=>{
    await pageB.clock.fastForward(31_000)
    await details.waitFor({timeout:36000})
  })
  await test('revocation denies task and file access and clears drawer, draft and preview',async()=>{
    // Establish the starting state even if the independent refresh assertion failed.
    await pageB.getByRole('button',{name:'Refresh tasks',exact:true}).click()
    await details.click()
    await pageB.getByRole('textbox',{name:'Message',exact:true}).fill('Private unsent fixture draft')
    await pageB.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Workspaces'}).click()
    await pageB.getByRole('region',{name:'Workspaces',exact:true}).getByLabel('Workspace',{exact:true}).selectOption(space)
    await pageB.getByRole('button',{name:'Files',exact:true}).click()
    await pageB.getByRole('region',{name:'Workspace files',exact:true}).getByRole('button',{name:'fixture.png',exact:true}).click()
    await pageB.getByRole('region',{name:'Attachment preview'}).waitFor()
    const operator=roles.admin.client
    const reassigned=result(await operator.from('tasks').update({owner:owner.email}).eq('id',task).select('id'),'administrator reassigns task')
    assert.equal(reassigned.length,1)
    const narrowed=result(await operator.from('task_members').update({view_departments:[]}).eq('email',member.email).select('email'),'administrator removes department access')
    assert.equal(narrowed.length,1)
    const removed=result(await operator.from('centurian_space_members').delete().eq('space_id',space).eq('email',member.email).select('space_id'),'administrator removes workspace access')
    assert.equal(removed.length,1)
    assert.deepEqual(result(await member.client.from('tasks').select('id').eq('id',task),'query revoked task'),[])
    assert.ok((await member.client.storage.from('centurian-project-files').download(path)).error)
    await pageB.clock.fastForward(31_000)
    await pageB.getByRole('region',{name:'Attachment preview'}).waitFor({state:'hidden',timeout:36000})
    await pageB.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'My Work'}).click()
    await details.waitFor({state:'hidden',timeout:36000})
    assert.equal(await pageB.getByText('Private unsent fixture draft',{exact:true}).count(),0)
    const restored=result(await operator.from('tasks').update({owner:member.email}).eq('id',task).select('id'),'administrator restores task allocation')
    assert.equal(restored.length,1)
    result(await operator.from('centurian_space_members').insert({space_id:space,email:member.email}),'administrator restores workspace access')
    const visible=result(await member.client.from('tasks').select('id').eq('id',task),'read restored task')
    assert.deepEqual(visible,[{id:task}])
    await pageB.clock.fastForward(31_000)
    await details.waitFor({timeout:36000})
    await details.click()
    assert.equal(await pageB.getByRole('textbox',{name:'Message',exact:true}).inputValue(),'')
    await pageB.getByRole('button',{name:'Close task details',exact:true}).click()
  })
  await test('connected personal notebook context captures with the same workspace without moving existing tasks',async()=>{
    // Exercise a pre-existing browser-local plan with workspace bindings.
    await pageA.getByRole('button',{name:'New daily plan',exact:true}).click()
    const title=pageA.getByLabel('Rename Daily plan',{exact:true})
    await title.fill('Untitled notebook')
    await title.press('Enter')
    const pad=pageA.getByRole('region',{name:'Untitled notebook',exact:true})
    await pad.getByLabel('Notepad options for Untitled notebook').click()
    await pad.getByRole('combobox',{name:'Workspace for new actions',exact:true}).selectOption(space)
    await pad.getByLabel('Mark notebook urgent').check()
    await pad.getByLabel('Notepad options for Untitled notebook').click()
    await pad.getByLabel('Urgent notebook').waitFor()
    const undo=pageA.getByRole('button',{name:'Undo notebook change',exact:true})
    await undo.click()
    await pad.getByLabel('Urgent notebook').waitFor({state:'hidden'})
    await undo.click()
    await pad.getByLabel('Notepad options for Untitled notebook').click()
    const workspace=pad.getByRole('combobox',{name:'Workspace for new actions',exact:true})
    assert.equal(await workspace.inputValue(),'')
    await workspace.selectOption(space)
    await pad.getByLabel('Notepad options for Untitled notebook').click()
    const text='Fixture action inherits notebook workspace'
    const entry=pad.getByRole('textbox',{name:'Write in Untitled notebook'})
    await entry.fill(text)
    await entry.press('Enter')
    await pad.getByRole('button',{name:'Edit '+text,exact:true}).waitFor()
    const rows=result(await owner.client.from('tasks').select('project_id').eq('description',text),'read captured workspace')
    assert.deepEqual(rows,[{project_id:space}])
    const original=result(await owner.client.from('tasks').select('project_id').eq('id',task),'read unchanged first task workspace')
    assert.deepEqual(original,[{project_id:space}])
  })
  await test('completion visibility ages the real completion timestamp without losing history',async()=>{
    const text='Fixture action inherits notebook workspace'
    const pad=pageA.getByRole('region',{name:'Untitled notebook',exact:true})
    const records=result(await owner.client.from('tasks').select('id').eq('description',text),'read fixture task for completion')
    assert.equal(records.length,1)
    const taskId=records[0].id
    await pad.getByRole('checkbox',{name:'Complete '+text,exact:true}).click()
    await pad.getByRole('checkbox',{name:'Reopen '+text,exact:true}).waitFor()
    const completed=result(await owner.client.from('tasks').select('status,completed_at').eq('id',taskId).single(),'read stored completion timestamp')
    assert.equal(completed.status,'Complete')
    assert.ok(Number.isFinite(Date.parse(completed.completed_at)))
    // Advance only the browser's clock. Auth, DB and audit traffic remain real.
    await pageA.clock.fastForward(25*3600000)
    await pad.getByRole('checkbox',{name:'Reopen '+text,exact:true}).waitFor({state:'hidden'})
    await pageA.getByLabel('Show older completed tasks').check()
    await pad.getByRole('checkbox',{name:'Reopen '+text,exact:true}).click()
    await pad.getByRole('checkbox',{name:'Complete '+text,exact:true}).waitFor()
    const history=result(await owner.client.from('task_history').select('event').eq('task_id',taskId),'read authorized task history')
    assert.ok(history.filter(entry=>entry.event==='Updated').length>=2)
  })
  await test('inline workspace creation deduplicates and hierarchy changes are versioned and audited',async()=>{
    await pageA.getByRole('button',{name:'New daily plan',exact:true}).click()
    const pad=pageA.getByRole('region',{name:'Daily plan',exact:true})
    await pad.locator('time[datetime]').waitFor()
    await pad.getByLabel('Notepad options for Daily plan').click()
    const label='Connected daily plan workspace'
    await pad.getByRole('textbox',{name:'New workspace name'}).fill(label)
    await pad.getByRole('button',{name:'Create workspace and bind'}).click()
    await pageA.waitForFunction(name=>Array.from(document.querySelectorAll('select')).some(select=>select.selectedOptions[0]?.text===name),label)
    const workspace=result(await owner.client.rpc('create_notebook_workspace',{p_id:randomUUID(),p_name:label.toUpperCase()}),'reuse workspace')
    assert.equal(await pad.getByRole('combobox',{name:'Workspace for new actions'}).inputValue(),workspace)
    assert.ok((await inactive.client.rpc('create_notebook_workspace',{p_id:randomUUID(),p_name:label})).error)
    await pad.getByLabel('Notepad options for Daily plan').click()
    const [master,child,grandchild]=[randomUUID(),randomUUID(),randomUUID()]
    async function createTask(id,description,parent=null){
      result(await owner.client.rpc('capture_task',{p_id:id,p_description:description,p_department:'General',
        p_project:workspace,p_parent:parent,p_assignee:owner.email,p_due:null}),'capture hierarchy fixture')
    }
    await createTask(master,'Daily plan master')
    await createTask(child,'Daily plan child')
    await createTask(grandchild,'Daily plan grandchild',child)
    const record=async id=>result(await owner.client.from('tasks').select('id,parent_id,updated_at').eq('id',id).single(),'read version')
    const original=await record(child)
    const update=async (client,id,parent,version)=>
      client.from('tasks').update({parent_id:parent}).eq('id',id).eq('updated_at',version).select('id')
    assert.deepEqual(result(await update(owner.client,child,master,original.updated_at),'nest canonical task'),[{id:child}])
    assert.equal((await record(grandchild)).parent_id,child)
    assert.deepEqual(result(await update(owner.client,child,null,original.updated_at),'stale detach attempt'),[])
    assert.ok((await update(owner.client,master,grandchild,(await record(master)).updated_at)).error)
    const denied=await update(nonmember.client,child,null,(await record(child)).updated_at)
    assert.ok(denied.error||!denied.data?.length)
    result(await update(owner.client,child,null,(await record(child)).updated_at),'detach canonical task')
    assert.equal((await record(child)).parent_id,null)
    const audit=result(await owner.client.from('task_history').select('changes').eq('task_id',child),'read task hierarchy audit')
    assert.equal(audit.filter(event=>Object.hasOwn(event.changes,'parent_id')).length,2)
    const legacy=randomUUID()
    result(await owner.client.rpc('capture_task',{p_id:legacy,p_description:'Legacy task allocation',p_department:'General',
      p_project:null,p_parent:null,p_assignee:owner.email,p_due:null}),'capture unlinked task')
    await pageA.getByRole('button',{name:'Refresh tasks',exact:true}).click()
    const notebook=pageA.getByRole('region',{name:'My Notebook',exact:true})
    await notebook.getByRole('button',{name:'Focus My Notebook',exact:true}).click()
    await notebook.getByRole('button',{name:'Workspace for Legacy task allocation',exact:true}).click()
    const picker=pageA.getByRole('dialog',{name:'Workspace for Legacy task allocation'})
    await picker.getByRole('searchbox',{name:'Find a workspace'}).fill('Connected inline task workspace')
    await picker.getByRole('button',{name:/^Create workspace/}).click()
    await pageA.getByRole('region',{name:'My Notebook',exact:true}).getByRole('button',{name:'Workspace for Legacy task allocation',exact:true})
      .getByText('Connected inline task workspace',{exact:true}).waitFor()
    const allocated=result(await owner.client.from('tasks').select('id,description,project_id,parent_id').eq('id',legacy).single(),'read linked legacy task')
    assert.ok(allocated.project_id)
    assert.equal(allocated.description,'Legacy task allocation')
    assert.equal(allocated.parent_id,null)

  })
  await test('project and team views edit the same task and task discussion reaches authorized recipients once',async()=>{
    const workspace=result(await owner.client.rpc('create_notebook_workspace',{p_id:randomUUID(),p_name:'Connected daily plan workspace'}),'find meeting workspace')
    sql(`insert into public.centurian_space_members(space_id,email) values ('${workspace}','${member.email}') on conflict do nothing;`)
    const text='Daily plan master'
    const {id:canonical}=result(await owner.client.from('tasks').select('id').eq('description',text).single(),'find meeting action')
    await pageA.getByRole('button',{name:'Refresh tasks',exact:true}).click()
    await pageA.getByRole('button',{name:'Meetings',exact:true}).click()
    const meeting=pageA.getByRole('region',{name:'Team meeting actions'})
    await meeting.getByRole('checkbox',{name:'Me',exact:true}).check()
    await meeting.getByRole('button',{name:'Edit '+text,exact:true}).waitFor()
    await pageA.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Workspaces'}).click()
    const projects=pageA.getByRole('region',{name:'Workspaces',exact:true})
    await projects.getByRole('combobox',{name:'Workspace',exact:true}).selectOption(workspace)
    const register=projects.getByRole('region',{name:'Project meeting actions'})
    await register.getByRole('button',{name:'Priority for '+text,exact:true}).click()
    await pageA.getByRole('button',{name:'High',exact:true}).click()
    await pageA.getByRole('button',{name:'Priority for '+text,exact:true}).getByText('High',{exact:true}).waitFor()
    assert.equal(result(await owner.client.from('tasks').select('priority').eq('id',canonical).single(),'read project priority').priority,'High')
    await register.getByRole('button',{name:'Open details for '+text,exact:true}).click()
    const panel=pageA.getByRole('complementary',{name:'Task details'})
    await panel.getByText('Task ID: '+canonical,{exact:true}).waitFor()
    await panel.getByRole('button',{name:'Close task details'}).click()
    await projects.getByRole('button',{name:'Chat',exact:true}).click()
    await projects.getByLabel('Project task threads',{exact:true}).getByRole('button',{name:text,exact:true}).click()
    const message=panel.getByRole('textbox',{name:'Message',exact:true})
    await message.fill('@'+member.email.split('@')[0].slice(0,-3))
    await panel.getByRole('button',{name:'member',exact:true}).click()
    const token='@'+member.email.split('@')[0]
    await message.fill('Meeting action '+token+' '+token)
    await panel.getByRole('button',{name:'Send message',exact:true}).click()
    await panel.locator('ol.messages li').getByText('Meeting action '+token+' '+token,{exact:true}).waitFor()
    const transfer=await pageA.evaluateHandle(()=>{
      const files=new DataTransfer()
      files.items.add(new File(['Dummy meeting notes'],'meeting-notes.txt',{type:'text/plain'}))
      return files
    })
    const discussion=panel.getByRole('region',{name:'Task discussion',exact:true})
    await pageA.waitForFunction(()=>Array.from(document.querySelectorAll('section[aria-label="Task discussion"] button'))
      .some(button=>button.textContent==='Refresh discussion'&&!button.disabled&&button.checkVisibility()))
    await discussion.dispatchEvent('drop',{dataTransfer:transfer})
    await discussion.getByRole('button',{name:'Cancel selected files',exact:true}).click()
    assert.equal(await discussion.getByRole('button',{name:'Remove meeting-notes.txt',exact:true}).count(),0)
    await discussion.dispatchEvent('drop',{dataTransfer:transfer})
    await transfer.dispose()
    await discussion.getByRole('button',{name:'Remove meeting-notes.txt',exact:true}).waitFor()
    const dept='@dept:'+Buffer.from('general').toString('hex')
    await message.fill('Department check '+dept+' '+token)
    await Promise.all([
      pageA.waitForResponse(response=>response.url().endsWith('/rpc/send_task_attachments')&&response.ok()),
      panel.getByRole('button',{name:'Send message',exact:true}).click()
    ])
    const posted=panel.locator('ol.messages li').filter({hasText:'Department check '+dept+' '+token})
    await posted.getByRole('button',{name:'meeting-notes.txt',exact:true}).waitFor()
    const published=result(await member.client.from('centurian_task_files').select('file_name,message_id').eq('task_id',canonical),'find connected drop attachment')
    assert.equal(published.length,1)
    assert.equal(published[0].file_name,'meeting-notes.txt')
    assert.ok(published[0].message_id)
    const search=pageA.getByRole('searchbox',{name:'Search',exact:true})
    await search.fill('meeting-notes.txt')
    await pageA.getByRole('region',{name:'Task search results'}).getByRole('button',{name:'Task file · meeting-notes.txt',exact:true}).click()
    await panel.getByRole('button',{name:'Files',exact:true,pressed:true}).waitFor()
    await panel.getByText('Matching file: meeting-notes.txt',{exact:true}).waitFor()
    const mentions=result(await member.client.from('centurian_task_mentions').select('message_id').eq('task_id',canonical),'recipient task mention')
    assert.equal(mentions.length,2)
    const firstMessage=result(await member.client.from('centurian_messages').select('id').eq('task_id',canonical)
      .eq('body','Meeting action '+token+' '+token).single(),'find root to follow')
    result(await member.client.from('centurian_discussion_follows').insert({message_id:firstMessage.id}),'follow a canonical thread')
    assert.ok((await nonmember.client.from('centurian_discussion_follows').insert({message_id:firstMessage.id})).error)
    for(const role of [nonmember,inactive,owner]){
      const other=result(await role.client.from('centurian_task_mentions').select('message_id').eq('task_id',canonical),'no delivery outside intended recipient')
      assert.equal(other.length,0)
    }
    await pageB.getByRole('button',{name:'Refresh tasks',exact:true}).click()
    await pageB.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Inbox'}).click()
    await pageB.getByRole('button',{name:'Refresh inbox'}).click()
    await pageB.getByRole('button',{name:/^Task mention · /}).first().click()
    await pageB.getByRole('button',{name:'Open conversation',exact:true}).click()
    await pageB.getByRole('complementary',{name:'Task details'}).getByText('Meeting action '+token+' '+token,{exact:true}).waitFor()
    const inboxDiscussion=pageB.getByRole('complementary',{name:'Task details'})
    const unreadTasks=result(await member.client.rpc('unread_task_discussions'),'read discussion unread state')
    assert.ok(unreadTasks.some(row=>row.task_id===canonical))
    await Promise.all([
      pageB.waitForResponse(response=>response.url().endsWith('/rpc/mark_task_discussion_read')&&response.ok()),
      inboxDiscussion.getByRole('button',{name:'Mark conversation as read',exact:true}).click()
    ])
    const read=result(await member.client.from('centurian_task_mentions').select('read_at').eq('message_id',mentions[0].message_id).single(),'read acknowledgement')
    assert.ok(read.read_at)
    const remaining=result(await member.client.rpc('unread_task_discussions'),'confirm task cursor')
    assert.ok(!remaining.some(row=>row.task_id===canonical))
    await pageA.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Meetings',exact:true}).click()
    await pageA.getByRole('region',{name:'Team meeting actions'}).getByRole('button',{name:'Discuss '+text,exact:true}).click()
    const original=panel.getByRole('listitem').filter({hasText:'Meeting action '+token+' '+token})
    await original.getByText('Thread and replies',{exact:true}).click()
    await original.getByRole('button',{name:'Reply',exact:true}).click()
    await panel.getByRole('textbox',{name:'Message',exact:true}).fill('Follow-up from the notebook meeting')
    await panel.getByRole('button',{name:'Send message',exact:true}).click()
    await panel.locator('ol.messages li').getByText('Follow-up from the notebook meeting',{exact:true}).waitFor()
    const thread=result(await member.client.from('centurian_messages').select('id,task_id,space_id,reply_to,body')
      .eq('task_id',canonical),'verify canonical reply from second surface')
    const first=thread.find(row=>row.body==='Meeting action '+token+' '+token)
    const follow=thread.filter(row=>row.body==='Follow-up from the notebook meeting')
    assert.equal(follow.length,1)
    assert.equal(follow[0].reply_to,first.id)
    assert.equal(follow[0].space_id,null)
    assert.deepEqual(result(await member.client.from('centurian_discussion_reply_notifications').select('message_id').eq('task_id',canonical),
      'member receives followed reply'),[{message_id:follow[0].id}])
    assert.deepEqual(result(await owner.client.from('centurian_discussion_reply_notifications').select('message_id').eq('task_id',canonical),
      'sender does not receive notification'),[])
    result(await member.client.from('centurian_discussion_follows').delete().eq('message_id',firstMessage.id),'unfollow thread')


  })
  await test('requests and discussion files retain task identity and enforce recipient and storage boundaries',async()=>{
    const {id:canonical,owner:allocated,status:originalStatus}=result(await owner.client.from('tasks').select('id,owner,status')
      .eq('description','Daily plan master').single(),'read existing task')
    const request=randomUUID()
    const payload={p_id:request,p_task:canonical,p_recipient:member.email,p_kind:'Review',p_reason:'Check the proposed programme'}
    assert.ok((await owner.client.rpc('request_task_accountability',{...payload,p_recipient:nonmember.email})).error)
    assert.equal(result(await owner.client.rpc('request_task_accountability',payload),'request independent review'),request)
    assert.equal(result(await owner.client.rpc('request_task_accountability',payload),'retry request'),request)
    const action={p_id:request,p_task:canonical,p_resolve:true}
    assert.ok((await nonmember.client.rpc('act_on_task_accountability',action)).error)
    result(await member.client.rpc('act_on_task_accountability',{...action,p_resolve:false}),'acknowledge request')
    result(await member.client.rpc('act_on_task_accountability',action),'resolve the request')
    const record=result(await owner.client.from('centurian_accountability').select('acknowledged_at,resolved_at').eq('id',request).single(),'read resolved request')
    assert.ok(record.acknowledged_at&&record.resolved_at)
    const taskState=result(await owner.client.from('tasks').select('owner,status').eq('id',canonical).single(),'read unchanged task state')
    assert.deepEqual(taskState,{owner:allocated,status:originalStatus})
    const file=canonical+'/cn-upload/'+owner.id+'/'+randomUUID()+'_review.txt'
    result(await owner.client.storage.from('task-evidence').upload(file,Buffer.from('review')),'upload pending task file')
    assert.ok((await member.client.storage.from('task-evidence').download(file)).error)
    const message=randomUUID()
    const delivery={p_task:canonical,p_submission:message,p_body:'Review this attachment',p_files:[{object_path:file,file_name:'review.txt'}],p_reply:null}
    assert.equal(result(await owner.client.rpc('send_task_attachments',delivery),'publish task file with its message'),message)
    assert.equal(result(await owner.client.rpc('send_task_attachments',delivery),'retry task file'),message)
    result(await member.client.storage.from('task-evidence').download(file),'authorized recipient retrieves published file')
    assert.ok((await nonmember.client.storage.from('task-evidence').download(file)).error)
    const files=result(await member.client.from('centurian_task_files').select('message_id').eq('object_path',file),'read linked file metadata')
    assert.deepEqual(files,[{message_id:message}])
    const cancelled=canonical+'/cn-upload/'+owner.id+'/'+randomUUID()+'_cancelled.txt'
    result(await owner.client.storage.from('task-evidence').upload(cancelled,Buffer.from('cancel')),'upload pending cancellation fixture')
    result(await owner.client.storage.from('task-evidence').remove([cancelled]),'remove unpublished task file')
    assert.ok((await owner.client.storage.from('task-evidence').download(cancelled)).error)
  })
  await test('shared meeting records retain canonical links and respect workspace permissions',async()=>{
    const taskRow=result(await owner.client.from('tasks').select('id,project_id').eq('description','Daily plan master').single(),'meeting task')
    const meeting=randomUUID()
    const record={p_id:meeting,p_workspace:taskRow.project_id,p_date:'2026-12-15',p_title:'Tender coordination',
      p_agenda:'Design pack',p_discussion:'Confirm ownership',p_aob:'Review lead times',p_tasks:[taskRow.id]}
    result(await owner.client.rpc('save_workspace_meeting',record),'save workspace meeting')
    const history=result(await member.client.from('centurian_workspace_meetings').select('title,centurian_workspace_meeting_actions(task_id)')
      .eq('id',meeting).single(),'member sees shared notes and canonical action')
    assert.deepEqual(history,{title:'Tender coordination',centurian_workspace_meeting_actions:[{task_id:taskRow.id}]})
    assert.ok((await member.client.rpc('save_workspace_meeting',{...record,p_title:'Overwrite by member'})).error)
    assert.deepEqual(result(await nonmember.client.from('centurian_workspace_meetings').select('id').eq('id',meeting),'nonmember meeting denial'),[])
    assert.ok((await nonmember.client.rpc('save_workspace_meeting',{...record,p_id:randomUUID()})).error)
    const prefs=await member.client.from('centurian_inbox_snoozes').upsert({notification_key:'fixture',until_at:new Date(Date.now()+3600000).toISOString()},
      {onConflict:'user_id,notification_key'})
    result(prefs,'save own snooze')
    assert.deepEqual(result(await owner.client.from('centurian_inbox_snoozes').select('notification_key'),'no cross-user snooze access'),[])
  })
  await test('Shared notepads enforce canonical task privacy, revocation and attachment access',async()=>{
    const book=randomUUID(),shared=randomUUID(),secret=randomUUID(),child=randomUUID()
    const legacyAccess=result(await member.client.from('tasks').select('id').eq('id',task),'existing task visibility before notebook changes')
    sql(`update public.task_members set view_departments='{}',edit_departments='{}' where email='${nonmember.email}';`)
    const settings={p_id:book,p_name:'Connected collaborative notebook',p_shared:true,p_departments:['General'],p_confidential:false,p_business:false,p_revision:-1,p_confirm:true,p_colleagues:[],p_adopt:[]}
    result(await owner.client.rpc('save_pad',settings),'share notebook with department')
    async function visible(role,id){
      return result(await role.client.from('tasks').select('id,owner,updated_at').eq('id',id).maybeSingle(),'read authorized notebook task')
    }
    for(const [role,id,label,isPrivate,parent] of [
      [owner,shared,'Shared action',false,null],[owner,secret,'Private action',true,null],
      [owner,child,'Private child',false,secret]
    ]){
      assert.equal(result(await role.client.rpc('write_notepad_task',{p_id:id,p_book:book,p_parent:parent,
        p_department:'General',p_description:label,p_private:isPrivate}),'capture canonical notebook task'),id)
    }
    assert.equal((await visible(member,shared)).owner,null)
    assert.equal(await visible(member,secret),null)
    assert.equal(await visible(member,child),null)
    assert.equal(await visible(nonmember,shared),null)
    for(const page of [pageA,pageB]){
      await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'My Work',exact:true}).click()
      await page.getByRole('button',{name:'Refresh tasks',exact:true}).click()
    }
    const pad=pageB.getByRole('region',{name:'Connected collaborative notebook',exact:true})
    await pad.getByRole('button',{name:'Edit Shared action',exact:true}).waitFor()
    assert.equal(await pad.getByRole('button',{name:'Edit Private action',exact:true}).count(),0)
    assert.equal(await visible(roles.admin,secret),null)
    assert.deepEqual(result(await nonmember.client.from('collaborative_notepads').select('id').eq('id',book),'hide notebook metadata'),[])
    const version=(await visible(member,shared)).updated_at
    result(await member.client.rpc('write_notepad_task',{p_id:shared,p_version:version,p_changes:{description:'Colleague updated the action'}}),'collaborate on unallocated action')
    assert.ok((await nonmember.client.rpc('write_notepad_task',{p_id:shared,p_version:version,p_changes:{description:'Denied'}})).error)
    assert.ok((await member.client.rpc('save_pad',{...settings,p_shared:false})).error)
    assert.ok((await owner.client.rpc('beta_link_legacy_task',{p_task:shared,p_project:space,p_updated:(await visible(owner,shared)).updated_at})).error)
    const privatePath=secret+'/cn-upload/'+owner.id+'/privacy.txt'
    result(await owner.client.storage.from('task-evidence').upload(privatePath,Buffer.from('private')),'upload authorized private evidence')
    assert.ok((await member.client.storage.from('task-evidence').download(privatePath)).error)
    result(await owner.client.rpc('send_task_attachments',{p_task:secret,p_submission:randomUUID(),p_body:'Private connected discussion',
      p_files:[{object_path:privatePath,file_name:'privacy.txt'}],p_reply:null}),'publish private task attachment and discussion')
    assert.deepEqual(result(await member.client.from('centurian_messages').select('id,body').eq('task_id',secret),'hide private discussion'),[])
    const counts=result(await member.client.rpc('task_discussion_summary'),'privacy scoped count')
    assert.equal(counts.some(row=>row.task_id===secret||row.task_id===child),false)
    assert.ok((await owner.client.rpc('write_notepad_task',{p_id:secret,p_version:(await visible(owner,secret)).updated_at,
      p_changes:{owner:member.email}})).error)
    assert.equal(await visible(member,secret),null)
    result(await member.client.rpc('write_notepad_task',{p_id:shared,p_version:(await visible(member,shared)).updated_at,
      p_changes:{owner:member.email}}),'self allocate')
    assert.equal((await visible(owner,shared)).owner,member.email)
    result(await owner.client.rpc('save_pad',{...settings,p_revision:1,p_departments:[],p_colleagues:[nonmember.email]}),'replace audience')
    assert.equal(await visible(member,shared),null)
    assert.equal((await visible(nonmember,shared)).owner,member.email)
    await pageB.getByRole('button',{name:'Refresh tasks',exact:true}).click()
    await pad.waitFor({state:'hidden'})
    assert.ok((await member.client.storage.from('task-evidence').download(privatePath)).error)
    assert.deepEqual(result(await member.client.from('tasks').select('id').eq('id',task),'existing task visibility after notebook changes'),legacyAccess)
    sql(`update public.task_members set view_departments=array['General'],edit_departments=array['General'] where email='${nonmember.email}';`)
  })
  await test('B01 populated private pad shares only selected actions through the browser and survives reload',async()=>{
    const name='B01 existing private pad',selected='B01 selected action',retained='B01 unselected action'
    sql(`insert into public.task_personnel(display_name,email) values ('Fixture sharing colleague','${member.email}');
      update public.task_members set view_departments='{}',edit_departments='{}' where email='${member.email}';`)
    const editor=await pageFor(owner),viewer=await pageFor(member)
    const pad=editor.getByRole('region',{name,exact:true})
    const viewerPad=viewer.getByRole('region',{name,exact:true})
    editor.on('dialog',dialog=>dialog.accept())
    const approve=async()=>{
      const requests=result(await roles.admin.client.rpc('pending_conversions'),'admin requests')
      assert.equal(requests.length,1)
      const args={p_token:requests[0].token}
      assert.ok((await owner.client.rpc('apply_conversion',args)).error)
      const operator=await pageFor(roles.admin)
      operator.on('dialog',dialog=>dialog.accept())
      await operator.getByRole('button',{name:'Admin',exact:true}).click()
      await operator.getByText('Notepad conversions (1)',{exact:true}).click()
      assert.equal(await operator.getByText(retained,{exact:false}).count(),0)
      await operator.getByRole('button',{name:'Approve conversion'}).click()
      await operator.getByText('Notepad conversions (0)',{exact:true}).waitFor()
      await operator.context().close()
      assert.ok((await roles.admin.client.rpc('apply_conversion',args)).error)
      await editor.getByRole('button',{name:'Refresh tasks',exact:true}).click()
    }
    const options=pad.getByLabel('Notepad options for '+name)
    async function settings(){
      await options.click()
      await pad.getByRole('button',{name:'Sharing settings',exact:true}).click()
    }
    try{
      await editor.getByRole('textbox',{name:'New notepad name',exact:true}).fill(name)
      await editor.getByRole('button',{name:'New notepad',exact:true}).click()
      await editor.getByLabel('Private notebook',{exact:true}).check()
      await editor.getByRole('button',{name:'Create notepad',exact:true}).click()
      const writer=pad.getByRole('textbox',{name:'Write in '+name,exact:true})
      for(const action of [selected,retained]){
        if(action===retained)await pad.getByLabel('Private',{exact:true}).check()
        await writer.fill(action)
        await writer.press('Enter')
        await pad.getByRole('button',{name:'Edit '+action,exact:true}).waitFor()
      }
      const originals=result(await owner.client.from('tasks').select('id,description,owner')
        .in('description',[selected,retained]).order('description'),'original canonical action IDs')
      assert.equal(originals.length,2)
      await settings()
      const visibility=pad.getByRole('combobox',{name:'Visibility',exact:true})
      assert.equal(await visibility.inputValue(),'private')
      await visibility.click()
      assert.equal(await visibility.evaluate(node=>node===document.activeElement),true)
      await editor.keyboard.press('Escape')
      await visibility.selectOption('shared')
      await pad.getByRole('listbox',{name:'Colleagues',exact:true}).selectOption(member.email)
      await pad.getByRole('combobox',{name:'Department',exact:true}).selectOption('')
      assert.ok(originals.every(t=>t.owner===owner.email))
      const save=pad.getByRole('button',{name:'Save sharing',exact:true})
      await save.click()
      await save.waitFor({state:'hidden'})
      assert.deepEqual(result(await member.client.from('tasks').select('id').in('id',originals.map(t=>t.id)),'pending stays private'),[])
      await approve()
      await viewer.getByRole('button',{name:'Refresh tasks',exact:true}).click()
      await viewerPad.getByRole('button',{name:'Edit '+selected,exact:true}).waitFor()
      assert.equal(await viewerPad.getByRole('button',{name:'Edit '+retained,exact:true}).count(),0)
      const visible=result(await member.client.from('tasks').select('id,description,owner')
        .in('description',[selected,retained]),'selected task only through colleague access')
      assert.deepEqual(visible,originals.filter(row=>row.description===selected))
      assert.deepEqual(result(await owner.client.from('tasks').select('id,description,owner')
        .in('description',[selected,retained]).order('description'),'both original actions remain'),originals)
      await editor.reload()
      await editor.getByLabel('Email',{exact:true}).fill(owner.email)
      await editor.getByLabel('Password',{exact:true}).fill(owner.password)
      await editor.getByRole('button',{name:'Sign in to staging',exact:true}).click()
      await settings()
      assert.equal(await visibility.inputValue(),'shared')
      assert.deepEqual(await pad.getByRole('listbox',{name:'Colleagues',exact:true}).evaluate(
        node=>Array.from(node.selectedOptions,option=>option.value)),[member.email])
      await pad.getByRole('combobox',{name:'Department',exact:true}).selectOption('General')
      await pad.getByRole('listbox',{name:'Colleagues',exact:true}).selectOption([])
      await save.click()
      await save.waitFor({state:'hidden'})
      await viewer.getByRole('button',{name:'Refresh tasks',exact:true}).click()
      await viewerPad.waitFor({state:'hidden'})
      sql(`update public.task_members set view_departments=array['General'],edit_departments=array['General'] where email='${member.email}';`)
      await viewer.getByRole('button',{name:'Refresh tasks',exact:true}).click()
      await viewerPad.getByRole('button',{name:'Edit '+selected,exact:true}).waitFor()
      assert.equal(await viewerPad.getByRole('button',{name:'Edit '+retained,exact:true}).count(),0)
      await pad.getByRole('button',{name:'Sharing settings',exact:true}).click()
      assert.equal(await pad.getByRole('combobox',{name:'Department',exact:true}).inputValue(),'General')
      await visibility.selectOption('private')
      await save.click()
      await save.waitFor({state:'hidden'})
      await approve()
      await viewer.getByRole('button',{name:'Refresh tasks',exact:true}).click()
      await viewerPad.waitFor({state:'hidden'})
    }finally{
      sql(`update public.task_members set view_departments=array['General'],edit_departments=array['General'] where email='${member.email}';`)
      await editor.context().close()
      await viewer.context().close()
    }
  })
  await test('Manager mapping, personal tabs, department totals, allocation and revocation',async()=>{
    const book=randomUUID(),entry=randomUUID(),hidden=randomUUID()
    sql(`insert into public.task_personnel(display_name,email) values ('Fixture notebook owner','${owner.email}') on conflict do nothing;
      insert into centurian_internal.reporting_people select p.id,true,u.id from public.task_personnel p join auth.users u using(email)
        where u.id in ('${owner.id}','${member.id}');
      insert into centurian_internal.reporting select e.person_id,m.person_id from centurian_internal.reporting_people e
        cross join centurian_internal.reporting_people m where e.login_id='${owner.id}' and m.login_id='${member.id}';
      insert into public.task_departments(name) values ('Field') on conflict do nothing;
      update public.task_members set view_departments=array['Field'],edit_departments='{}' where email='${nonmember.email}'`)
    const settings={p_id:book,p_name:'Manager review',p_revision:-1,p_shared:false,p_business:false,
      p_confidential:false,p_departments:[],p_colleagues:[],p_adopt:[],p_confirm:true}
    const save=changes=>owner.client.rpc('save_pad',{...settings,...changes})
    result(await save({}),'business notebook')
    for(const id of [entry,hidden])result(await owner.client.rpc('write_notepad_task',{p_id:id,p_book:book,
      p_description:id===entry?'Review outstanding':'Restricted review',p_department:'Field',p_private:id===hidden}),'create action')
    const read=async role=>result(await role.client.from('tasks').select('id,updated_at,owner').eq('collaborative_notepad',book),'read actions')
    assert.deepEqual(await read(roles.admin),[])
    assert.deepEqual(await read(nonmember),[])
    const rows=await read(member)
    assert.deepEqual(rows.map(t=>t.id),[entry])
    assert.equal(rows[0].owner,owner.email)
    result(await owner.client.rpc('write_notepad_task',{p_id:entry,p_version:rows[0].updated_at,
      p_changes:{owner:member.email,priority:'Urgent',due:'2020-01-01'}}),'cross department allocation')
    const reviewer=await pageFor(member)
    const pad=reviewer.getByRole('region',{name:'Manager review',exact:true})
    await pad.getByRole('button',{name:'Edit Review outstanding',exact:true}).waitFor()
    await reviewer.getByRole('combobox',{name:'View',exact:true}).selectOption('dField')
    await reviewer.getByText('Field · 1 outstanding · 0 unallocated · 1 urgent · 1 overdue',{exact:true}).click()
    const rects=await reviewer.locator('.desk .notepad:visible').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()))
    assert.ok(rects.length>=2)
    for(const [i,a] of rects.entries())for(const b of rects.slice(i+1))
      assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top)
    if(process.env.PAD_SCREENSHOT)await reviewer.screenshot({path:process.env.PAD_SCREENSHOT})
    await reviewer.getByRole('button',{name:/Me · 1 outstanding/}).click()
    await pad.getByLabel('Minimise Manager review',{exact:true}).click()
    await reviewer.getByLabel('Restore Manager review',{exact:true}).hover()
    await reviewer.locator('.minimised-preview:visible').getByText('Review outstanding',{exact:true}).waitFor()
    await reviewer.getByRole('button',{name:'Refresh tasks',exact:true}).click()
    await reviewer.getByLabel('Restore Manager review',{exact:true}).click()
    assert.ok((await save({p_revision:1,p_confidential:true,p_confirm:false})).error)
    result(await save({p_revision:1,p_confidential:true}),'private notebook')
    assert.deepEqual(await read(member),[])
    assert.deepEqual(await read(roles.admin),[])
    await reviewer.getByRole('button',{name:'Refresh tasks',exact:true}).click()
    await pad.waitFor({state:'hidden'})
    await reviewer.context().close()
  })
  await test('Browser creates a multi-department shared pad and expands to all active business users',async()=>{
    const page=await pageFor(owner)
    const label='Field and General'
    await page.getByRole('textbox',{name:'New notepad name'}).fill(label)
    await page.getByRole('button',{name:'New notepad',exact:true}).click()
    const form=page.locator('.desk-view > .notebook-sharing')
    await form.getByRole('combobox',{name:'Visibility'}).selectOption('shared')
    assert.equal(await form.getByRole('combobox',{name:'Department',exact:true}).inputValue(),'General')
    await form.getByText('Additional departments',{exact:true}).click()
    await form.getByRole('checkbox',{name:'Field'}).check()
    await form.getByRole('button',{name:'Create notepad'}).click()
    const pad=page.getByRole('region',{name:label,exact:true})
    const input=pad.getByRole('textbox',{name:'Write in '+label})
    await input.fill('Ordinary shared capture')
    await input.press('Enter')
    await pad.getByRole('button',{name:'Edit Ordinary shared capture'}).waitFor()
    const rows=async user=>result(await user.client.from('tasks').select('id,owner').eq('description','Ordinary shared capture'),'department audience')
    const actions=await rows(owner)
    assert.equal(actions.length,1)
    assert.equal(actions[0].owner,null)
    assert.deepEqual(await rows(nonmember),actions)
    assert.deepEqual(await rows(member),actions)
    sql(`update public.task_members set view_departments='{}',edit_departments='{}' where email='${nonmember.email}'`)
    assert.deepEqual(await rows(nonmember),[])
    await pad.getByLabel('Notepad options for '+label).click()
    await pad.getByRole('button',{name:'Sharing settings'}).click()
    await pad.getByRole('checkbox',{name:'All business users'}).check()
    page.once('dialog',d=>d.accept())
    const save=pad.getByRole('button',{name:'Save sharing'})
    await save.click()
    await save.waitFor({state:'hidden'})
    assert.deepEqual(await rows(nonmember),actions)
    assert.deepEqual(await rows(inactive),[])
    await page.context().close()
  })
  await test('Inbox renders notifications beyond the first REST page',async()=>{
    sql(`insert into public.task_notifications(task_id,recipient) select '${task}','${member.email}' from generate_series(1,105);`)
    await pageB.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Inbox'}).click()
    await pageB.getByRole('button',{name:'Refresh inbox'}).click()
    const inbox=pageB.getByRole('region',{name:'Inbox',exact:true})
    await inbox.getByRole('button',{name:'New Allocations',exact:true}).click()
    await inbox.getByText(/^\d+ related events$/).first().click()
    await inbox.getByRole('listitem').nth(104).waitFor()
    assert.ok(await inbox.getByRole('listitem').count()>=105)
  })
}finally{
  await browser.close()
  await new Promise(resolve=>server.close(resolve))
}
