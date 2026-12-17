// Targeted regression only. Real PostgreSQL RLS in PGlite, synthetic identities.
// Playwright intercepts all HTTP and supplies fixture Auth and scoped REST reads.
import {PGlite} from '@electric-sql/pglite'
import {chromium} from 'playwright-core'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {operation} from '../docs/notepad-rc/prepare.mjs'

const db=new PGlite()
const read=path=>readFileSync(path,'utf8')
const rows=async(sql,args)=>(await db.query(sql,args)).rows
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const email=n=>'fixture'+n+'@butterfieldsigns.co.uk'
const as=async n=>db.exec(n?`set role authenticated;set request.jwt.claims='${JSON.stringify({sub:id(n),email:email(n)})}'`:'reset role; reset request.jwt.claims')
const migrations='supabase/migrations/'
const upgrade=read(migrations+'20261217150000_pad_access.sql')
await db.exec(read('tests/fixtures/rev-3.9.10.sql'))
await db.exec('create publication supabase_realtime;alter table auth.users add column email text,add column deleted_at timestamptz,add column banned_until timestamptz')
for(const file of readdirSync(migrations).filter(f=>f.endsWith('.sql')&&f<'20261217150000').sort())
  await db.exec(read(migrations+file))
await db.exec("insert into public.task_departments(name) values ('Commercial') on conflict do nothing;insert into public.task_types(name) values ('Task') on conflict do nothing")
for(let n=1;n<=7;n++){
  await rows('insert into public.task_personnel(id,display_name,email) values($1,$2,$3)',[id(100+n),'Sample '+n,n===2?null:email(n)])
  if(n===2)continue
  await rows('insert into auth.users(id,email) values($1,$2)',[id(n),email(n)])
  await rows("insert into public.task_members(email,active,can_submit,can_subtasks,view_departments,edit_departments) values($1,$2,true,true,array['Commercial'],array['Commercial'])",[email(n),n!==6])
}
await rows("insert into public.task_personnel(display_name,email) values('SAMPLE 7',null)")
await rows("insert into public.task_admins(email) values($1)",[email(5)])
const graph={people:[1,2,3,4].map(n=>[id(100+n),n===2?null:id(n)]),edges:[1,2,3].map(n=>[id(100+n),id(101+n)])}
const map=async()=>db.exec(operation(graph,true))
const preview=async g=>(await db.exec(operation(g,false))).at(-2).rows.map(r=>r.status)
assert.deepEqual(await preview(graph),['linked','unlinked','linked','linked'])
assert.deepEqual(await preview({...graph,people:[...graph.people,[id(106),id(6)],[id(108),null]]}),
  ['linked','unlinked','linked','linked','membership review','missing personnel'])
await as(1)
await rows("select public.configure_notepad($1,'Legacy',false,null,'{}','{}')",[id(10)])
await rows("select public.write_notepad_task($1,$2,null,'Commercial','Legacy secret',true)",[id(11),id(10)])
await as()
const snapshot=()=>Promise.all(['tasks','task_personnel','task_members','task_admins','task_departments','auth.users','collaborative_notepads'].map(table=>
  rows('select '+(table==='collaborative_notepads'?'id,owner_id,name,department,colleagues,shared':'*')+' from '+table+' order by 1')))
const before=await snapshot()
async function legacyAllocation(owner){
  await as(1)
  await rows("select public.write_notepad_task(t.id,p_changes=>jsonb_build_object('owner',$1::text),p_version=>t.updated_at) from public.tasks t where t.id=$2",[owner,id(11)])
  await as()
}
await legacyAllocation(email(4))
await assert.rejects(db.exec(upgrade),/Hold for private grant review/)
await db.exec('rollback')
await legacyAllocation(null)
console.log('PASS linked and unlinked identities distinguished, missing and inactive endpoints flagged. Legacy grant blocks upgrade.')
const assets=process.argv[2]
assert.ok(assets,'Pass the directory containing both compiled modes')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']})
try{
  const page=await browser.newPage({serviceWorkers:'block'})
  page.setDefaultTimeout(6000)
  const user={id:id(4),email:email(4),aud:'authenticated',role:'authenticated'}
  const token=['{}',JSON.stringify({sub:user.id,exp:Math.floor(Date.now()/1000)+3600}),'test'].map(v=>Buffer.from(v).toString('base64url')).join('.')
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}
  let mode='register-recovery'
  const writes=[]
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname
    const json=data=>route.fulfill({headers,json:data})
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers})
    if(url.host==='fixture.invalid'){
      if(p==='/beta-config.json')return json({url:'https://qojzhtkqigygwqzatkqc.supabase.co',publishableKey:'sb_publishable_synthetic'})
      if(p==='/'||/^\/assets\/[\w.-]+$/.test(p))return route.fulfill({path:join(assets,mode,p==='/'?'index.html':p)})
      return route.abort()
    }
    if(p==='/auth/v1/token')return json({access_token:token,refresh_token:'fixture',expires_in:3600,token_type:'bearer',user})
    if(p==='/auth/v1/user')return json(user)
    if(mode==='register-recovery'&&req.method()!=='GET')writes.push(p)
    if(p==='/rest/v1/rpc/company_user')return json(true)
    if(p==='/rest/v1/rpc/task_admin')return json(false)
    if(p==='/rest/v1/task_departments')return json([{name:'Commercial'}])
    if(p==='/rest/v1/tasks'||p==='/rest/v1/collaborative_notepads'){
      const select=url.searchParams.get('select')
      assert.match(select,/^[a-z_,]+$/)
      const data=await rows('select '+select+' from public.'+p.split('/').pop()+' order by id')
      return json(data)
    }
    return json([])
  })
  await as(4)
  await page.goto('https://fixture.invalid/')
  await page.getByLabel('Email',{exact:true}).fill(user.email)
  await page.getByLabel('Password',{exact:true}).fill('synthetic-only')
  await page.getByRole('button',{name:'Sign in',exact:true}).click()
  const scope=page.getByRole('combobox',{name:'Scope',exact:true})
  await scope.selectOption('all')
  await page.getByText('0 matching',{exact:true}).waitFor()
  await as()
  const baseline=await snapshot()
  await db.exec(upgrade)
  assert.deepEqual(await snapshot(),baseline)
  await map()
  await map()
  assert.equal((await rows('select employee from centurian_internal.reporting')).length,3)
  assert.equal((await rows('select id from auth.users where id=$1',[id(2)])).length,0)
  await assert.rejects(rows('insert into centurian_internal.reporting values($1,$2)',[id(104),id(101)]),/Reporting cycle/)
  await assert.rejects(rows('update centurian_internal.reporting set manager=$1 where employee=$2',[id(101),id(102)]),/Reporting cycle/)
  console.log('PASS B01 recovery register, preservation, idempotent mapping and cycle rejection')
  await as(1)
  const save=async(secret,v)=>rows("select public.save_pad($1,'Workload',false,$2,'{}','{}',false,$3,true,'{}')",[id(20),secret,v])
  await save(false,-1)
  for(const n of [21,22,23])await rows("select public.write_notepad_task($1,$2,$3,'Commercial',$4,$5)",[id(n),id(20),n===23?id(22):null,n===21?'One visible action':'Protected '+n,n===22])
  const visible=async n=>{
    await as(n)
    return (await rows('select id from public.tasks order by id')).map(t=>t.id)
  }
  assert.deepEqual(await visible(1),[11,21,22,23].map(id))
  assert.deepEqual(await visible(2),[])
  for(const n of [3,4])assert.deepEqual(await visible(n),[id(21)])
  console.log('PASS personnel-only intermediary carries visibility but cannot sign in or read. Indirect managers see one canonical action.')
  assert.deepEqual(await visible(5),[])
  assert.deepEqual(await rows('select id from public.collaborative_notepads'),[])
  await assert.rejects(rows('select * from centurian_internal.reporting'),/permission denied/)
  await as(4)
  await assert.rejects(rows("select public.write_notepad_task($1,$2,null,'Commercial','Rejected')",[id(24),id(20)]),/read only/)
  await as()
  await rows("update public.task_members set active=false where email=$1",[email(3)])
  assert.deepEqual(await visible(3),[])
  assert.deepEqual(await visible(4),[])
  await as()
  await rows("update public.task_members set active=true where email=$1",[email(3)])
  await rows("update centurian_internal.reporting_people set employed=false where person_id=$1",[id(102)])
  assert.deepEqual(await visible(4),[])
  await as()
  await rows("update centurian_internal.reporting_people set employed=true where person_id=$1",[id(102)])
  await rows("update auth.users set banned_until=now()+interval '1 day' where id=$1",[id(4)])
  assert.deepEqual(await visible(4),[])
  await as()
  await rows("update auth.users set banned_until=null where id=$1",[id(4)])
  await rows('update auth.users set email=$1 where id=$2',[email(4).toUpperCase(),id(7)])
  assert.deepEqual(await visible(4),[])
  await as()
  assert.deepEqual(await preview(graph),['linked','unlinked','linked','invalid login'])
  await rows('update auth.users set email=$1 where id=$2',[email(7),id(7)])
  await rows('delete from centurian_internal.reporting where employee=$1',[id(102)])
  assert.deepEqual(await visible(4),[])
  await as()
  await map()
  console.log('PASS inactive employment, deactivated membership, banned Auth, ambiguous identity and revoked relationship all deny access')
  await as(1)
  await save(true,1)
  for(const n of [2,3,4,5])assert.deepEqual(await visible(n),[])
  await as(1)
  await save(false,2)
  await as(4)
  console.log('PASS three levels, owner-only pad and task, protected child, admin/department denial, inactive link and manager write denial')
  async function forward(){
    mode='calm-lake'
    await page.reload()
    await page.getByRole('combobox',{name:'View',exact:true}).selectOption('dCommercial')
    await page.getByText(/Commercial · 1 outstanding/).waitFor()
    assert.equal(await page.getByText(/Protected|Legacy secret/).count(),0)
    assert.equal(await page.getByRole('button',{name:'Edit One visible action',exact:true}).count(),2)
  }
  await forward()
  await page.waitForLoadState('networkidle')
  mode='register-recovery'
  await page.reload()
  await scope.selectOption('all')
  await page.getByText('1 matching',{exact:true}).waitFor()
  await page.getByText('One visible action',{exact:true}).waitFor()
  assert.equal(await page.getByText(/Protected|Legacy secret/).count(),0)
  assert.equal(await page.getByRole('button',{name:'New notepad'}).count(),0)
  assert.deepEqual(writes,[])
  await forward()
  await as()
  const after=await snapshot()
  assert.deepEqual(after.slice(1,6),before.slice(1,6))
  assert.deepEqual(after[0].find(r=>r.id===id(11)),baseline[0][0])
  console.log('PASS exact release bundles, one canonical task on two pads, frontend-only rollback after writes and roll-forward')
}finally{await browser.close();await db.close()}
