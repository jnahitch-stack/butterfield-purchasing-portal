import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {chromium} from 'playwright-core';

const html = await readFile(new URL('../centurian/index.html', import.meta.url), 'utf8');
const server = createServer((request, response) => {
  if(request.url==='/beta-config.json'){
    response.writeHead(200,{'Content-Type':'application/json'});
    response.end(JSON.stringify({url:'http://127.0.0.1:54321',publishableKey:'synthetic'}));
    return;
  }
  response.writeHead(200, {'Content-Type':'text/html; charset=utf-8'});
  response.end(html);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  args:['--no-sandbox']
});

try {
  const page = await browser.newPage();
  const errors = [];
  await page.route('https://butterfieldsigns.com/**', route => route.fulfill({status:204}));
  page.on('pageerror', error => {errors.push(error.message); console.error(error.stack);});
  page.on('console', message => {if (message.type() === 'error') console.error(message.text());});
  page.on('requestfailed', request => console.error(request.url(),request.failure()));
  page.setDefaultTimeout(5000);
  await page.route('https://cdn.jsdelivr.net/npm/@supabase/**', route => route.fulfill({
    contentType:'text/javascript', headers:{'access-control-allow-origin':'*'}, body:`
    export function createClient() {
      const actor = 'admin@butterfieldsigns.co.uk';
      const person = '00000000-0000-4000-8000-000000000001';
      const space = '00000000-0000-4000-8000-000000000002';
      const source = '00000000-0000-4000-8000-000000000003';
      const now = new Date().toISOString();
      const legacyId='00000000-0000-4000-8000-000000000099';
      const childId='00000000-0000-4000-8000-000000000098';
      const legacy=(id,description,parent_id=null)=>({id,description,parent_id,project:'Old label',
        department:'General',owner:actor,status:'To do',request_type:'Task',priority:'Normal',
        created_at:now,updated_at:now,request_details:{}});
      const data = {
        beta_projects:[],beta_settings:[{creation_enabled:true}],beta_programme:[],
        tasks:[legacy(legacyId,'Existing drawing task'),legacy(childId,'Existing child task',legacyId)], task_personnel:[], task_members:[], task_notifications:[], task_routing:[],
        task_departments:[{name:'General',active:true}], task_types:[{name:'Task',active:true}],
        centurian_spaces:[{id:space,name:'Sample site'}], centurian_space_tasks:[],
        centurian_messages:[{id:source,space_id:space,author:'member@butterfieldsigns.co.uk',body:'Check the site drawings',created_at:now}],
        centurian_project_files:[],centurian_chat_mentions:[]
      };
      const channels = new Set();
      const uploads = new Map();
      const submissions = [];
      let failPublish = true, unread = true;
      const ok = data => ({data,error:null});
      class Query {
        constructor(table) {this.table=table;this.filters=[];}
        select() {return this;}
        order() {return this;}
        limit(n) {this.take=n;return this;}
        range(a,b) {this.skip=a;this.take=b-a+1;return this;}
        eq(field,value) {this.filters.push(row=>row[field]===value);return this;}
        is(field,value) {this.filters.push(row=>row[field]===value);return this;}
        in(field,values) {this.filters.push(row=>values.includes(row[field]));return this;}
        single() {return this.maybeSingle();}
        maybeSingle() {this.one=true;return this;}
        update(payload) {this.payload=payload;return this;}
        insert(payload) {this.inserted=payload;return this;}
        then(resolve,reject) {
          if(this.inserted){
            const parent=data.tasks.find(task=>task.id===this.inserted.parent_id);
            const row={id:crypto.randomUUID(),created_at:new Date().toISOString(),updated_at:new Date().toISOString(),
              project_id:parent?.project_id,activity_id:parent?.activity_id,status:'To do',author:actor,...this.inserted};
            data[this.table].push(row);
            return Promise.resolve(ok(null)).then(resolve,reject);
          }
          let rows = (data[this.table] || []).filter(row=>this.filters.every(match=>match(row)));
          if (this.payload) for (const row of rows) Object.assign(row,this.payload,{updated_at:new Date().toISOString()});
          if (this.take) rows=rows.slice(this.skip || 0,(this.skip || 0)+this.take);
          return Promise.resolve(ok(this.one ? rows[0] || null : structuredClone(rows))).then(resolve,reject);
        }
      }
      const db = {
        from: table => new Query(table),
        auth:{getUser:async()=>ok({user:{id:person,email:actor}})},
        storage:{from:()=>({
          upload:async(path,file)=>{uploads.set(path,file.name);return ok({path});},
          exists:async path=>ok(uploads.has(path)),
          remove:async paths=>{for(const path of paths) uploads.delete(path);return ok([]);}
        })},
        channel:()=>({
          listeners:[], on(_,options,listener){this.listeners.push([options.table,listener]);return this;},
          subscribe(cb){channels.add(this);queueMicrotask(()=>cb?.('SUBSCRIBED'));return this;}
        }),
        removeChannel(channel){channels.delete(channel);},
        async rpc(name,args) {
          if (name==='centurian_mention_candidates') return ok([{handle:'member',display_name:'Project Member'}]);
          if (name==='beta_create_project'){
            data.beta_projects.push({id:args.p_id,centurian_spaces:{name:args.p_name},customer:args.p_customer,site:args.p_site});
            data.beta_programme.push({id:crypto.randomUUID(),project_id:args.p_id,label:'Design',milestone:false});
            return ok(args.p_id);
          }
          if (name==='beta_allocate_existing_task'){
            for(const task of data.tasks.filter(row=>row.id===args.p_task||row.parent_id===args.p_task)){
              task.project_id=args.p_project;
              if(task.id===args.p_task && args.p_activity)task.activity_id=args.p_activity;
            }
            return ok(null);
          }
          if (name==='task_admin') return ok(true);
          if (name==='centurian_unread_spaces') return ok(unread ? [{space_id:space}] : []);
          if (name==='centurian_mark_space_read') {unread=false;return ok(null);}
          if (name==='centurian_send_to_space') {
            submissions.push(structuredClone(args));
            if (failPublish) {failPublish=false;return {error:{message:'Simulated network failure'}};}
            if (args.p_body!==null) data.centurian_messages.push({
              id:args.p_submission,space_id:space,author:actor,body:args.p_body,
              created_at:new Date().toISOString(),reply_to:args.p_reply
            });
            for (const file of args.p_files) data.centurian_project_files.push({
              ...file,space_id:space,message_id:args.p_body===null?null:args.p_submission,
              id:crypto.randomUUID(),created_at:new Date().toISOString(),uploaded_by:actor
            });
            return ok(args.p_submission);
          }
          if (name==='centurian_create_space_task') {
            const id = crypto.randomUUID();
            data.tasks.push({
              id,project_id:space,project:'Sample site',description:args.p_description,department:args.p_department,
              owner:args.p_owner,status:'To do',priority:args.p_priority,due:args.p_due,
              parent_id:args.p_parent, created_by:actor, request_type:'Task',
              request_details:{startDate:args.p_start,sourceSpaceId:space,sourceMessageId:args.p_message},
              created_at:new Date().toISOString(),updated_at:new Date().toISOString()
            });
            data.centurian_space_tasks.push({space_id:space,task_id:id});
            return ok(id);
          }
          return {error:{message:'Unexpected RPC '+name}};
        }
      };
      window.fixture = {
        data, uploads, submissions,
        emit(table){for(const channel of channels) for(const [target,listener] of channel.listeners) if(table===target) listener();}
      };
      return db;
    }`
  }));
  await page.goto('http://127.0.0.1:'+server.address().port);
  const nav = name => page.locator('nav').getByRole('button',{name});
  const exactButton = name => page.getByRole('button',{name,exact:true});
  const waitText = text => page.getByText(text,{exact:true}).first().waitFor();
  await exactButton('Table').click();
  const legacyRow = page.locator('tr').filter({hasText:'Existing drawing task'});
  await legacyRow.getByRole('button',{name:'Allocate project',exact:true}).click();
  await exactButton('Create a project').click();
  await page.locator('#modal input[name=name]').fill('Riverside Works');
  await page.locator('#modal input[name=customer]').fill('Synthetic customer');
  await page.locator('#modal input[name=site]').fill('Synthetic site');
  await exactButton('Create project').click();
  await page.getByRole('heading',{name:'Allocate project',exact:true}).waitFor();
  await exactButton('Link task and subtasks').click();
  await legacyRow.getByText('Riverside Works',{exact:false}).waitFor();
  const linked=await page.evaluate(()=>window.fixture.data.tasks.slice(0,2));
  assert.equal(linked[0].project_id,linked[1].project_id);
  assert.equal(linked[0].owner,'admin@butterfieldsigns.co.uk');
  await legacyRow.getByRole('button',{name:'Link programme activity',exact:true}).click();
  const activity=page.getByRole('combobox',{name:'Programme activity'});
  await activity.selectOption({label:'Design'});
  await exactButton('Link activity').click();
  await page.locator('#modal').waitFor({state:'hidden'});
  const linkedActivity=await page.evaluate(()=>({
    actual:window.fixture.data.tasks[0].activity_id,
    expected:window.fixture.data.beta_programme[0].id,
    child:window.fixture.data.tasks[1].activity_id
  }));
  assert.equal(linkedActivity.actual,linkedActivity.expected);
  assert.equal(linkedActivity.child,undefined);
  const filter=page.getByRole('combobox',{name:'Filter by project'});
  await filter.selectOption('@unlinked');
  await legacyRow.waitFor({state:'hidden'});
  await filter.selectOption('');
  const grouping=page.getByRole('combobox',{name:'Group tasks by'});
  await grouping.selectOption('Client');
  const client=page.locator('[data-task-group]').filter({hasText:'Synthetic customer'}).first();
  await client.click();
  await legacyRow.waitFor({state:'hidden'});
  await client.click();
  await legacyRow.waitFor();
  await legacyRow.locator('[data-expand]').click();
  await page.locator('tr').filter({hasText:'Existing child task'}).waitFor();
  await page.getByRole('checkbox',{name:'Show subtasks'}).uncheck();
  await page.locator('tr').filter({hasText:'Existing child task'}).waitFor({state:'hidden'});
  await page.getByRole('checkbox',{name:'Show subtasks'}).check();
  await legacyRow.getByRole('button',{name:'+ Subtask',exact:true}).click();
  const subtaskForm=page.locator('#create');
  await subtaskForm.locator('textarea').fill('Subtask added from table');
  await subtaskForm.getByRole('button',{name:'Add task',exact:true}).click();
  await page.locator('tr').filter({hasText:'Subtask added from table'}).waitFor();
  await grouping.selectOption('');
  await exactButton('Calendar').click();
  await nav(/Project Spaces.*unread/).waitFor();
  await nav(/Project Spaces/).click();
  await waitText('Check the site drawings');

  await page.evaluate(() => {
    const source = window.fixture.data.centurian_messages[0];
    window.fixture.data.centurian_chat_mentions.push({
      message_id:source.id,space_id:source.space_id,author:source.author,
      created_at:source.created_at,recipient:'admin@butterfieldsigns.co.uk',read_at:null
    });
    window.fixture.emit('centurian_chat_mentions');
  });
  await page.locator('#bellCount').waitFor();
  await page.locator('#bell').click();
  await page.getByRole('button',{name:/mentioned you/}).click();
  await waitText('Check the site drawings');
  assert.ok(await page.evaluate(() => window.fixture.data.centurian_chat_mentions[0].read_at));
  const composer = page.getByRole('textbox',{name:'Message',exact:true});
  await composer.fill('@proj');
  await exactButton('Project Member (@member)').click();
  assert.equal(await composer.inputValue(),'@member ');
  await composer.fill('Draft with a file');
  await page.locator('.project-upload input[type=file], .spaces-grid input[type=file]').setInputFiles({
    name:'drawing.txt',mimeType:'text/plain',buffer:Buffer.from('drawing')
  });
  await exactButton('Tasks').click();
  await exactButton('Chat').click();
  await composer.waitFor();
  assert.equal(await composer.inputValue(),'Draft with a file');
  await page.getByRole('button',{name:'Remove drawing.txt'}).waitFor();

  await page.evaluate(() => {
    document.activeElement.blur();
    window.fixture.oldComposer = document.querySelector('.chat-compose textarea');
    window.fixture.emit('tasks');
  });
  await page.waitForFunction(() => {
    const current = document.querySelector('.chat-compose textarea');
    return current && current !== window.fixture.oldComposer;
  });
  assert.equal(await composer.inputValue(),'Draft with a file');
  await page.getByRole('button',{name:'Remove drawing.txt'}).waitFor();
  await exactButton('Send').click();
  await waitText('Simulated network failure');
  await exactButton('Retry send').click();
  await waitText('Draft with a file');
  await exactButton('drawing.txt').first().waitFor();
  const retry = await page.evaluate(() => ({
    calls:window.fixture.submissions, uploads:window.fixture.uploads.size
  }));
  assert.equal(retry.calls.length,2);
  assert.deepEqual(retry.calls[0],retry.calls[1]);
  assert.equal(retry.uploads,1);

  await exactButton('Reply').first().click();
  await page.getByText(/Replying to .*Check the site drawings/).waitFor();
  await composer.fill('Confirmed');
  await exactButton('Send').click();
  await waitText('Confirmed');
  assert.equal(await page.evaluate(() => window.fixture.submissions.at(-1).p_reply), await page.evaluate(() => window.fixture.data.centurian_messages[0].id));

  await exactButton('Create task').first().click();
  const taskForm = page.locator('#spaceTask');
  await taskForm.waitFor();
  assert.equal(await taskForm.locator('textarea').inputValue(),'Check the site drawings');
  await taskForm.getByRole('button',{name:'Create task'}).click();
  const task = page.locator('.space-task').filter({hasText:'Check the site drawings'});
  await task.waitFor();
  await task.getByRole('button',{name:'Add subtask'}).click();
  await taskForm.locator('textarea').fill('Verify dimensions');
  await taskForm.getByRole('button',{name:'Create task'}).click();
  const child = page.locator('.space-subtasks .space-task').filter({hasText:'Verify dimensions'});
  await child.waitFor();
  await child.getByRole('button',{name:/^Due:/}).click();
  const due = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/London'}).format(new Date(Date.now()+86400000));
  await child.locator('input[type=date]').fill(due);
  await child.getByRole('button',{name:'Save',exact:true}).click();
  await child.getByRole('button',{name:'Due: '+due}).waitFor();
  await child.getByRole('button',{name:/^Owner:/}).click();
  await child.getByRole('combobox',{name:'Owner'}).selectOption('admin@butterfieldsigns.co.uk');
  await child.getByRole('button',{name:'Save',exact:true}).click();
  await child.getByRole('button',{name:/^Owner:.*admin/i}).waitFor();
  await nav('Work Management').click();
  await page.locator('[data-day="'+due+'"]').click();
  await waitText('Verify dimensions');
  await nav(/Project Spaces/).click();
  await child.waitFor();
  await child.getByRole('button',{name:'Complete',exact:true}).click();
  await child.getByText('Complete',{exact:true}).waitFor();
  const tasks = await page.evaluate(() => window.fixture.data.tasks.filter(task=>task.project==='Sample site'));
  assert.equal(tasks[1].parent_id,tasks[0].id);
  assert.equal(tasks[1].due,due);
  assert.equal(tasks[1].owner,'admin@butterfieldsigns.co.uk');
  await exactButton('Chat').click();
  await page.getByText(/^Task threads/).click();
  await page.locator('details[open]').getByRole('button',{name:'Check the site drawings',exact:true}).click();
  await page.getByRole('textbox',{name:'Task comment'}).fill('Task thread message');
  await page.locator('[data-project-task-thread]').getByRole('button',{name:'Send',exact:true}).click();
  await page.getByText('Task thread message',{exact:true}).waitFor();
  const sentComment=await page.evaluate(()=>window.fixture.data.centurian_messages.find(message=>message.body==='Task thread message'));
  assert.equal(sentComment.task_id,tasks[0].id);
  assert.equal(sentComment.space_id,undefined);
  await nav('Projects').click();
  await page.getByRole('button',{name:'Riverside Works',exact:true}).click();
  const design=page.locator('.beta-row').filter({hasText:'Design'});
  await design.getByRole('button',{name:'+ Action',exact:true}).click();
  const actionInput=page.locator('.beta-expanded input[name=action]');
  await actionInput.fill('New action without refreshing');
  const actionForm=await actionInput.elementHandle();
  await page.getByRole('button',{name:'Add action',exact:true}).click();
  const action=page.locator('.beta-action').filter({hasText:'New action without refreshing'});
  await action.waitFor();
  assert.equal(await actionForm.evaluate(element=>element.isConnected),true);
  await action.getByRole('button',{name:'+ Subtask',exact:true}).click();
  await page.locator('#create textarea').fill('Nested programme action');
  await page.locator('#create').getByRole('button',{name:'Add task',exact:true}).click();
  await page.locator('.beta-action').filter({hasText:'Nested programme action'}).waitFor();
  assert.equal(await actionForm.evaluate(element=>element.isConnected),true);
  assert.deepEqual(errors,[]);
  console.log('Project Spaces browser regression passed.');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
