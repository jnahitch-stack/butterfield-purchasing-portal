import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve, extname } from 'node:path'
import { test } from 'node:test'
import { chromium } from 'playwright-core'

const dist=resolve('dist')
const server=createServer(async(req,res)=>{
  const path=resolve(dist,'.'+new URL(req.url,'http://localhost').pathname)
  const file=path===dist?resolve(dist,'index.html'):path
  if(!file.startsWith(dist+'/')){res.writeHead(404).end();return}
  try{
    const data=await readFile(file)
    res.writeHead(200,{'Content-Type':{'.html':'text/html','.js':'text/javascript','.css':'text/css'}[extname(file)]})
    res.end(data)
  }catch{res.writeHead(404).end()}
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const url='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']})
const output=process.env.CN01_SCREENSHOTS
if(output)await mkdir(output,{recursive:true})
const notebook=(page,name)=>page.getByRole('region',{name,exact:true})
const state=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('centurian-next-cn01-v1')))
const center=async locator=>{const r=await locator.boundingBox();assert.ok(r);return {x:r.x+r.width/2,y:r.y+r.height/2}}
const errors=[]
const external=[]
async function pageFor(options){
 const page=await browser.newPage(options)
 page.setDefaultTimeout(3500)
 page.on('pageerror',error=>errors.push(error.message))
 await page.route('**/*',route=>{
   if(route.request().url().startsWith(url+'/'))return route.continue()
   external.push(route.request().url());return route.abort()
 })
 await page.goto(url)
 return page
}
async function gesture(page,source,target,{alt=false,cancel=false}={}){
 const from=await center(source)
 await page.mouse.move(from.x,from.y)
 await page.mouse.down()
 await page.mouse.move(from.x+9,from.y+2,{steps:3})
 const to=typeof target==='function'?await target():target
 if(alt)await page.keyboard.down('Alt')
 await page.mouse.move(to.x,to.y,{steps:16})
 if(cancel)await page.keyboard.press('Escape')
 await page.mouse.up()
 if(alt)await page.keyboard.up('Alt')
}
const feedback=page=>page.getByRole('status')
const line=(pad,name)=>pad.locator('.task-line').filter({hasText:name})
const before=async locator=>{const r=await locator.boundingBox();assert.ok(r);return {x:r.x+r.width*.5,y:r.y+2}}
const after=async locator=>{const r=await locator.boundingBox();assert.ok(r);return {x:r.x+r.width*.5,y:r.y+r.height-2}}

try {
 await test('notebook context and urgency are local and completed visibility retains task records',async()=>{
  const page=await pageFor({viewport:{width:1440,height:930}})
  await page.evaluate(()=>{
    const key='centurian-next-cn01-v1'
    const value=JSON.parse(localStorage.getItem(key))
    value.tasks.survey.completedAt='2020-01-01T00:00:00Z'
    localStorage.setItem(key,JSON.stringify(value))
  })
  await page.reload()
  const pad=notebook(page,'Harbour Retail')
  await pad.getByRole('button',{name:'Edit Check supplier prices',exact:true}).waitFor()
  assert.equal(await pad.getByRole('button',{name:'Edit Confirm survey allowance',exact:true}).count(),0)
  await page.getByLabel('Show older completed tasks').check()
  await pad.getByRole('button',{name:'Edit Confirm survey allowance',exact:true}).waitFor()
  assert.equal((await state(page)).tasks.survey.done,true)
  await pad.getByLabel('Notepad options for Harbour Retail').click()
  await pad.getByRole('combobox',{name:'Workspace for new actions',exact:true}).selectOption('ridge')
  await pad.getByLabel('Mark notebook urgent').check()
  await pad.getByLabel('Notepad options for Harbour Retail').click()
  const capture=pad.getByRole('textbox',{name:'Write in Harbour Retail'})
  await capture.fill('Inspect site plans')
  await capture.press('Enter')
  const data=await state(page)
  assert.equal(Object.values(data.tasks).find(task=>task.text==='Inspect site plans').workspace,'ridge')
  assert.equal(data.tasks.price.workspace,'harbour')
  assert.equal(data.tasks.tender.priority,'Normal')
  assert.equal(data.pads.find(item=>item.id==='harbour-pad').urgent,true)
  await page.close()
 })
 await test('dated daily plan links three masters, reorders independently and moves the original subtree reference',async()=>{
  const page=await pageFor({viewport:{width:1440,height:950}})
  await page.evaluate(()=>{
    const key='centurian-next-cn01-v1'
    const data=JSON.parse(localStorage.getItem(key))
    const [project,quotes,next]=data.pads
    quotes.mode='automatic'
    quotes.filter.workspace='harbour'
    quotes.desktop={x:16,y:18,w:370,h:500}
    next.desktop={x:1000,y:18,w:350,h:470}
    for(const name of ['master-two','master-three','child-two','child-three']){
      data.tasks[name]={...data.tasks.tender,id:name,text:name,priority:name==='master-three'?'Urgent':'Normal',discussion:[],
        parent:name==='child-two'?'master-two':name==='child-three'?'master-three':undefined}
    }
    data.pads=[quotes,next]
    localStorage.setItem(key,JSON.stringify(data))
  })
  await page.reload()
  await page.getByRole('button',{name:'New daily plan',exact:true}).click()
  const pad=notebook(page,'Daily plan')
  await pad.locator('time[datetime]').waitFor()
  const date=await pad.locator('time').getAttribute('datetime')
  assert.match(date,/^\d{4}-\d{2}-\d{2}$/)
  // Relocate the new plan with its real keyboard grip so the source remains usable.
  const grip=pad.getByRole('button',{name:'Move notepad Daily plan'})
  for(let index=0;index<23;index++)await grip.press('ArrowRight')
  const quotes=notebook(page,'Quotes')
  for(const master of ['Issue Harbour tender','master-two','master-three']){
    const menu=quotes.getByLabel('Action options for '+master,{exact:true}).locator('..')
    await quotes.getByLabel('Action options for '+master,{exact:true}).click()
    await menu.getByLabel('Other notepad').selectOption({label:'Daily plan'})
    assert.equal(await menu.getByRole('button',{name:'Move',exact:true}).isDisabled(),true)
    await menu.getByRole('button',{name:'Link',exact:true}).click()
    await pad.getByRole('button',{name:'Edit '+master,exact:true}).waitFor()
  }
  const id=await pad.getAttribute('data-pad')
  const third=pad.getByRole('button',{name:'Drag master-three',exact:true})
  await third.press('Alt+ArrowUp')
  await third.press('Alt+ArrowUp')
  assert.deepEqual((await state(page)).pads.find(item=>item.id===id).references,['master-three','tender','master-two'])
  const menu=pad.getByLabel('Action options for master-three',{exact:true}).locator('..')
  await pad.getByLabel('Action options for master-three',{exact:true}).click()
  await menu.getByLabel('Other notepad').selectOption({label:'Site delivery'})
  await menu.getByRole('button',{name:'Move',exact:true}).click()
  await page.reload()
  assert.equal(await pad.locator('time').getAttribute('datetime'),date)
  await notebook(page,'Site delivery').getByRole('button',{name:'Edit child-three',exact:true}).waitFor()
  await quotes.getByRole('button',{name:'Edit child-three',exact:true}).waitFor()
  assert.deepEqual((await state(page)).pads.find(item=>item.id===id).references,['tender','master-two'])
  assert.equal((await state(page)).tasks['child-three'].parent,'master-three')
  await page.close()
 })
 await test('master drag preserves its subtree and an empty row editor creates nothing',async()=>{
  const page=await pageFor({viewport:{width:1440,height:930}})
  const harbour=notebook(page,'Harbour Retail')
  await harbour.getByRole('button',{name:'Focus Harbour Retail',exact:true}).click()
  const source=harbour.getByRole('button',{name:'Drag Issue Harbour tender',exact:true})
  const writer=harbour.getByRole('textbox',{name:'Write in Harbour Retail'})
  await writer.fill('Second master');await writer.press('Enter')
  const count=Object.keys((await state(page)).tasks).length
  await harbour.getByRole('button',{name:'Add child to Issue Harbour tender',exact:true}).click()
  await harbour.locator('[data-task=tender] > form').getByRole('textbox').press('Escape')
  assert.equal(Object.keys((await state(page)).tasks).length,count)
  await gesture(page,source,()=>center(harbour.getByText('Drop to nest under Second master',{exact:true})))
  const nested=await state(page)
  assert.equal(nested.tasks.tender.parent,Object.values(nested.tasks).find(task=>task.text==='Second master').id)
  assert.equal(nested.tasks.price.parent,'tender')
  await gesture(page,source,()=>center(harbour.getByText('Drop here to promote to a master',{exact:true})))
  const promoted=await state(page)
  assert.equal(promoted.tasks.tender.parent,undefined)
  assert.equal(promoted.tasks.price.parent,'tender')
  await page.close()
 })
 await test('review menus dismiss without clearing child entry and search retains workspace context',async()=>{
  const page=await pageFor({viewport:{width:1440,height:930}})
  const pad=notebook(page,'Harbour Retail')
  const row=pad.locator('[data-task="tender"] > .task-card')
  const menu=row.locator('details.task-menu')
  await row.getByLabel('Action options for Issue Harbour tender').click()
  await menu.getByRole('button',{name:'Add child',exact:true}).click()
  assert.equal(await menu.getAttribute('open'),null)
  const child=pad.getByRole('textbox',{name:'Write in Harbour Retail'})
  await child.fill('Unsaved child')
  await row.getByLabel('Action options for Issue Harbour tender').click()
  await page.keyboard.press('Escape')
  assert.equal(await menu.getAttribute('open'),null)
  await row.getByLabel('Action options for Issue Harbour tender').click()
  await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'My Work',exact:true}).click()
  assert.equal(await menu.getAttribute('open'),null)
  assert.equal(await child.inputValue(),'Unsaved child')
  assert.equal(await child.getAttribute('placeholder'),'Write a child action…')
  const completed=pad.locator('[data-task="survey"] > .task-card')
  const completedMenu=completed.locator('details.task-menu')
  await completed.getByLabel('Action options for Confirm survey allowance').click()
  await page.keyboard.press('Escape')
  assert.equal(await completedMenu.getAttribute('open'),null)
  await page.getByRole('button',{name:'New notepad',exact:true}).click()
  await notebook(page,'Untitled notebook').waitFor()
  await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Workspaces',exact:true}).click()
  await page.getByRole('searchbox',{name:'Search',exact:true}).fill('supplier prices')
  assert.equal(await page.getByRole('navigation',{name:'Primary'}).getByRole('button',{name:'Workspaces',exact:true}).getAttribute('aria-current'),'page')
  await page.getByRole('region',{name:'Task search results'}).getByRole('button',{name:'Check supplier prices',exact:true}).click()
  await page.getByRole('complementary',{name:'Task details'}).getByRole('heading',{name:'Check supplier prices'}).waitFor()
  await page.close()
 })
 await test('desk, direct manipulation, canonical updates and context',async t=>{
  const page=await pageFor({viewport:{width:1440,height:930}})
  const harbour=notebook(page,'Harbour Retail'),quotes=notebook(page,'Quotes')
  const move=harbour.getByRole('button',{name:'Move notepad Harbour Retail'})
  const resize=harbour.getByRole('button',{name:'Resize Harbour Retail'})
  await t.test('pointer movement and continuous resizing persist on reload',async()=>{
   const original=(await state(page)).pads[0].desktop
   const from=await center(move)
   await gesture(page,move,{x:from.x+90,y:from.y+38})
   const moved=(await state(page)).pads[0].desktop
   assert.ok(moved.x>=original.x+85&&moved.y>=original.y+33)
   const corner=await center(resize)
   await gesture(page,resize,{x:corner.x+36,y:corner.y+53})
   const final=(await state(page)).pads[0].desktop
   assert.ok(final.w>=moved.w+30&&final.h>=moved.h+46)
   await page.reload()
   assert.deepEqual((await state(page)).pads[0].desktop,final)
   assert.ok((await state(page)).pads[0].z>(await state(page)).pads[1].z)
   await move.focus();await move.press('ArrowLeft')
   assert.equal((await state(page)).pads[0].desktop.x,final.x-16)
   await harbour.getByRole('button',{name:'Minimise Harbour Retail'}).click()
   assert.equal(await harbour.locator('.pad-body').count(),0)
   const restore=page.getByRole('button',{name:'Restore Harbour Retail'})
   await restore.focus()
   assert.equal(await page.locator('.minimised-preview').isVisible(),true)
   await restore.press('Escape')
   assert.equal(await page.locator('.minimised-preview').isVisible(),false)
   await page.reload()
   assert.equal(await harbour.count(),0)
   await restore.press('Enter')
   await harbour.waitFor()
   assert.equal((await state(page)).pads[0].desktop.x,final.x-16)
   await harbour.getByRole('button',{name:'Focus Harbour Retail'}).click()
   assert.equal(await quotes.count(),0)
   await page.getByRole('button',{name:'Restore desk',exact:true}).click()
   await quotes.waitFor()
   // Put the two notebooks apart again for subsequent direct gesture assertions.
   const handle=await center(move)
   await gesture(page,move,{x:handle.x-85,y:handle.y-38})
  })
  await t.test('inline creation, repeated capture, multiline paste and rename',async()=>{
   const name=page.getByRole('textbox',{name:'New notepad name'})
   await name.fill('Site notes');await name.press('Enter')
   const pad=notebook(page,'Site notes'),field=pad.getByRole('textbox',{name:'Write in Site notes'})
   assert.equal(await field.evaluate(input=>input===document.activeElement),true)
   await field.fill('One quick action');await field.press('Enter')
   assert.equal(await field.evaluate(input=>input===document.activeElement),true)
   await field.fill('Second quick action')
   await field.evaluate(el=>{el.value='Second quick action';el.setSelectionRange(el.value.length,el.value.length)})
   await field.press('Shift+Enter');await field.press('End');await page.keyboard.insertText('Third quick action');await field.press('Enter')
   await pad.getByRole('button',{name:'Edit Third quick action'}).waitFor()
   await page.context().grantPermissions(['clipboard-read','clipboard-write'])
   await page.evaluate(()=>navigator.clipboard.writeText('Pasted action one\nPasted action two'))
   await field.press('Control+v');await field.press('Enter')
   await pad.getByRole('button',{name:'Edit Pasted action two'}).waitFor()
   const title=pad.getByRole('textbox',{name:'Rename Site notes'})
   await title.fill('Field notes');await title.press('Enter')
   const renamed=notebook(page,'Field notes')
   const grip=renamed.getByRole('button',{name:'Move notepad Field notes'}),from=await center(grip)
   await gesture(page,grip,{x:from.x+820,y:from.y+5})
   await renamed.getByRole('button',{name:'Minimise Field notes'}).click()
  })
  await t.test('real reorder, cancellation, cross-pad move, link and undo',async()=>{
   const handle=quotes.getByRole('button',{name:'Drag Call back about samples'})
   const drawing=line(quotes,'Review drawings')
   await gesture(page,handle,()=>before(drawing))
   assert.deepEqual((await state(page)).pads[1].references,['price','samples','drawing'])
   await gesture(page,handle,()=>after(drawing),{cancel:true})
   assert.deepEqual((await state(page)).pads[1].references,['price','samples','drawing'])
   assert.equal(await feedback(page).textContent(),'Drag cancelled.')
   await gesture(page,handle,()=>before(line(harbour,'Issue Harbour tender')))
   assert.ok((await state(page)).pads[0].references.includes('samples'))
   assert.ok(!(await state(page)).pads[1].references.includes('samples'))
   await page.getByRole('button',{name:'Undo',exact:true}).click()
   assert.ok((await state(page)).pads[1].references.includes('samples'))
   await gesture(page,handle,()=>before(line(harbour,'Issue Harbour tender')),{alt:true})
   const linked=await state(page)
   assert.ok(linked.pads[0].references.includes('samples')&&linked.pads[1].references.includes('samples'))
   assert.equal(Object.values(linked.tasks).filter(task=>task.text==='Call back about samples').length,1)
  })
  await t.test('pointer nesting, cycle rejection, keyboard outdent and inline child capture',async()=>{
   const sample=harbour.getByRole('button',{name:'Drag Call back about samples'})
   await gesture(page,sample,()=>center(harbour.getByText('Drop to nest under Issue Harbour tender',{exact:true})))
   assert.equal((await state(page)).tasks.samples.parent,'tender')
   const parent=harbour.getByRole('button',{name:'Drag Issue Harbour tender'})
   await gesture(page,parent,()=>center(harbour.getByText('Drop to nest under Call back about samples',{exact:true})))
   assert.match(await feedback(page).textContent(),/cannot be nested/)
   await sample.press('Alt+ArrowLeft')
   assert.equal((await state(page)).tasks.samples.parent,undefined)
   const options=harbour.getByLabel('Action options for Call back about samples',{exact:true})
   await options.click()
   await harbour.getByRole('button',{name:'Add child',exact:true}).click()
   const write=harbour.getByRole('textbox',{name:'Write in Harbour Retail'})
   await write.fill('Check sample measurements');await write.press('Enter')
   assert.equal(Object.values((await state(page)).tasks).find(task=>task.text==='Check sample measurements').parent,'samples')
  })
  await t.test('one task updates across notebooks and workspace; filtering retains master',async()=>{
   await harbour.getByRole('checkbox',{name:'Complete Check supplier prices'}).click()
   assert.equal(await quotes.getByRole('checkbox',{name:'Reopen Check supplier prices'}).isChecked(),true)
   await harbour.getByRole('checkbox',{name:'Reopen Check supplier prices'}).click()
   await harbour.getByRole('button',{name:'Edit Check supplier prices'}).click()
   const editor=harbour.getByRole('textbox',{name:'Edit action text'})
   await editor.fill('Confirm supplier pricing');await editor.press('Enter')
   await quotes.getByRole('button',{name:'Edit Confirm supplier pricing'}).waitFor()
   await harbour.getByRole('button',{name:'Assign Confirm supplier pricing'}).click()
   await page.getByRole('searchbox',{name:'Find a person'}).fill('Alex')
   await page.getByRole('button',{name:'Alex Morgan',exact:true}).click()
   assert.match(await quotes.getByRole('button',{name:'Assign Confirm supplier pricing'}).textContent(),/Alex Morgan$/)
   await page.locator('.filter-bar').getByLabel('Person',{exact:true}).selectOption('Alex Morgan')
   await harbour.getByText('Master task context',{exact:true}).waitFor()
   await page.locator('.filter-bar').getByLabel('Workspace',{exact:true}).selectOption('harbour')
   await page.locator('.filter-bar').getByLabel('Department',{exact:true}).selectOption('Estimating')
   await page.locator('.filter-bar').getByLabel('Status',{exact:true}).selectOption('Open')
   await page.locator('.filter-bar').getByLabel('Deadline',{exact:true}).selectOption('undated')
   await page.getByRole('searchbox',{name:'Search',exact:true}).fill('supplier')
   await harbour.getByRole('button',{name:'Edit Confirm supplier pricing'}).waitFor()
   assert.equal(await harbour.getByRole('button',{name:'Edit Confirm survey allowance'}).count(),0)
   await page.locator('.filter-bar').getByRole('button',{name:'Clear filters'}).click()
   await page.getByLabel('Scope',{exact:true}).selectOption('My Requests')
   await quotes.getByRole('button',{name:'Edit Confirm supplier pricing'}).waitFor()
   await page.getByLabel('Scope',{exact:true}).selectOption('Team')
   await page.getByRole('button',{name:'Workspaces',exact:true}).click()
   await page.getByRole('button',{name:'Edit Confirm supplier pricing',exact:true}).waitFor()
   await page.getByRole('button',{name:'My Work',exact:true}).click()
  })
  await t.test('automatic membership rejects direct drop; discussion, files, history, chat and simulated inbox',async()=>{
   await quotes.getByLabel('Notepad options for Quotes',{exact:true}).click()
   await quotes.getByLabel('Membership',{exact:true}).selectOption('automatic')
   await quotes.getByLabel('Notepad options for Quotes',{exact:true}).click()
   // Keep the absolute target within the automatic pad and outside its header.
   const body=quotes.locator('.pad-body')
   await gesture(page,harbour.getByRole('button',{name:'Drag Call back about samples'}),()=>center(body))
   assert.match(await feedback(page).textContent(),/uses filters/)
   await harbour.getByRole('button',{name:'Open details for Confirm supplier pricing'}).click()
   const drawer=page.getByRole('complementary',{name:'Task details'})
   await drawer.getByRole('textbox',{name:'Task discussion message'}).fill('Keep this draft')
   await drawer.getByRole('button',{name:'Close task details'}).click()
   await quotes.getByRole('button',{name:'Open details for Confirm supplier pricing'}).click()
   assert.equal(await drawer.getByRole('textbox',{name:'Task discussion message'}).inputValue(),'Keep this draft')
   await drawer.getByRole('button',{name:'Send reply'}).click()
   await drawer.getByText('Keep this draft',{exact:true}).waitFor()
   await drawer.getByRole('button',{name:'Files',exact:true}).click()
   const download=page.waitForEvent('download')
   await drawer.getByRole('button',{name:'Download sample reference'}).click()
   assert.equal((await download).suggestedFilename(),'synthetic-task-reference.txt')
   await drawer.getByRole('button',{name:'Details',exact:true}).click()
   await drawer.getByText('Task ID',{exact:true}).waitFor()
   await drawer.getByRole('button',{name:'History',exact:true}).click()
   await drawer.getByText('Assigned to Alex Morgan',{exact:true}).waitFor()
   await drawer.getByRole('button',{name:'Discussion',exact:true}).click()
   await drawer.getByText('Follow-up, escalation or review',{exact:true}).click()
   await drawer.getByLabel('Action',{exact:true}).selectOption('review')
   await drawer.getByLabel('Reason',{exact:true}).fill('Confirm quote assumptions')
   await drawer.getByRole('button',{name:'Record simulated request'}).click()
   await drawer.getByRole('button',{name:'Open workspace'}).click()
   await page.getByRole('button',{name:'Files',exact:true}).click()
   await page.getByRole('button',{name:'Download sample reference'}).first().waitFor()
   await page.getByRole('button',{name:'Chat',exact:true}).click()
   await page.getByRole('textbox',{name:'Workspace message'}).fill('Link for our review')
   await page.getByLabel('Reference an action').selectOption('price')
   await page.getByRole('button',{name:'Send',exact:true}).click()
   await page.getByText('Link for our review',{exact:true}).waitFor()
   await page.getByRole('button',{name:'Inbox',exact:true}).click()
   await page.getByRole('button',{name:/review for Alex Morgan.*Confirm quote assumptions/}).waitFor()
   await page.getByRole('button',{name:'My Work',exact:true}).click()
   if(output)await page.screenshot({path:output+'/desktop.png'})
  })
  await page.close()
 })
 await test('mobile touch move, resize and task reorder plus keyboard resize',async()=>{
  const page=await pageFor({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  const pad=notebook(page,'Harbour Retail')
  const handle=pad.getByRole('button',{name:'Move notepad Harbour Retail'})
  const p=await center(handle),client=await page.context().newCDPSession(page)
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y}]})
  for(let dy=10;dy<=60;dy+=10)await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:p.x,y:p.y+dy}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  assert.ok((await state(page)).pads[0].mobile.y>=65)
  const resize=pad.getByRole('button',{name:'Resize Harbour Retail'})
  const corner=await center(resize)
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:corner.x,y:corner.y}]})
  for(let dy=8;dy<=40;dy+=8)await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:corner.x,y:corner.y+dy}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  assert.equal((await state(page)).pads[0].mobile.h,378)
  await resize.press('ArrowDown')
  assert.equal((await state(page)).pads[0].mobile.h,394)
  const source=pad.getByRole('button',{name:'Drag Confirm survey allowance'})
  const start=await center(source)
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]})
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x+8,y:start.y}]})
  const dest=await before(line(pad,'Check supplier prices'))
  for(let i=1;i<=12;i++)await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[
    {x:start.x+8+(dest.x-start.x-8)*i/12,y:start.y+(dest.y-start.y)*i/12}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  assert.deepEqual((await state(page)).pads[0].references,['tender','survey','price'])
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  if(output)await page.screenshot({path:output+'/mobile.png'})
  await page.close()
 })
 await test('keyboard link, reference removal and pointer autoscroll',async()=>{
  const page=await pageFor({viewport:{width:1440,height:930}})
  const harbour=notebook(page,'Harbour Retail'),quotes=notebook(page,'Quotes')
  const options=quotes.getByLabel('Action options for Call back about samples',{exact:true})
  await options.press('Enter')
  await quotes.getByRole('combobox',{name:'Other notepad'}).selectOption('harbour-pad')
  await quotes.getByRole('button',{name:'Link',exact:true}).press('Enter')
  await harbour.getByRole('button',{name:'Edit Call back about samples'}).waitFor()
  await harbour.getByLabel('Action options for Call back about samples',{exact:true}).press('Enter')
  await harbour.getByRole('button',{name:'Remove reference',exact:true}).press('Enter')
  assert.ok((await state(page)).tasks.samples)
  const field=harbour.getByRole('textbox',{name:'Write in Harbour Retail'})
  await field.fill(Array.from({length:24},(_,i)=>'Autoscroll sample '+i).join('\n'));await field.press('Enter')
  const first=await center(harbour.getByRole('button',{name:'Drag Issue Harbour tender'}))
  const body=harbour.locator('.pad-body'),bounds=await body.boundingBox()
  await page.mouse.move(first.x,first.y);await page.mouse.down()
  await page.mouse.move(bounds.x+40,bounds.y+bounds.height-5,{steps:10})
  await page.waitForFunction(()=>document.querySelector('[data-pad="harbour-pad"] .pad-body').scrollTop>30)
  await page.keyboard.press('Escape');await page.mouse.up()
  assert.equal(await feedback(page).textContent(),'Drag cancelled.')
  await page.close()
 })
 await test('CN-02 palettes persist independently and semantic task styles stay readable',async()=>{
  const page=await pageFor({viewport:{width:1440,height:900},reducedMotion:'reduce'})
  const harbour=notebook(page,'Harbour Retail'),quotes=notebook(page,'Quotes'),site=notebook(page,'Site delivery')
  if(output)await page.screenshot({path:output+'/after-desktop.png'})
  await page.waitForFunction(()=>localStorage.getItem("centurian-next-cn01-v1"))
  const original=await state(page)
  const palette=harbour.getByRole('button',{name:'Colour for Harbour Retail',exact:true})
  const measureContrast=()=>page.evaluate(()=> {
   const canvas=document.createElement('canvas');canvas.width=1;canvas.height=1
   const ctx=canvas.getContext('2d',{willReadFrequently:true})
   const luminance=([r,g,b])=>[r,g,b].reduce((a,n,i)=>a+[.2126,.7152,.0722][i]*(n/255<=.04045?n/255/12.92:((n/255+.055)/1.055)**2.4),0)
   const cards=[...document.querySelectorAll('.notepad .task-card')]
   const read=()=>Array.from(ctx.getImageData(0,0,1,1).data)
   const layer=colour=>{ctx.fillStyle=colour;ctx.fillRect(0,0,1,1)}
   return cards.map(card=>{
    const text=card.querySelector('.task-text');if(!text)return null
    ctx.clearRect(0,0,1,1);layer('#fff')
    layer(getComputedStyle(card.closest('.notepad')).backgroundColor)
    layer(getComputedStyle(card).backgroundColor)
    const background=luminance(read())
    layer(getComputedStyle(text).color)
    const ink=luminance(read())
    return {appearance:card.dataset.appearance,ratio:(Math.max(ink,background)+.05)/(Math.min(ink,background)+.05)}
   }).filter(Boolean)
  })
  const contrast=await measureContrast()
  assert.ok(contrast.every(row=>row.ratio>=4.5),JSON.stringify(contrast))
  const paletteNames=['Lemon','Peach','Coral','Pink','Lilac','Sky','Blue','Mint','Teal','Lime','Neutral']
  await palette.press('Enter')
  const picker=page.getByRole('dialog',{name:'Colour for Harbour Retail'})
  assert.equal(await picker.getByRole('button').count(),11)
  assert.equal(await picker.getByRole('button',{name:'Lemon',exact:true}).getAttribute('aria-pressed'),'true')
  if(output)await page.screenshot({path:output+'/palette.png'})
  await page.keyboard.press('Escape')
  assert.equal(await palette.evaluate(node=>node===document.activeElement),true)
  for(const colour of paletteNames){
   await palette.click()
   await picker.getByRole('button',{name:colour,exact:true}).click()
   assert.equal((await state(page)).pads.find(pad=>pad.id==='harbour-pad').colour,colour.toLowerCase())
   assert.deepEqual((await state(page)).tasks,original.tasks)
   assert.deepEqual((await state(page)).pads.find(pad=>pad.id==='harbour-pad').references,original.pads[0].references)
   const measured=await measureContrast()
   assert.ok(measured.every(row=>row.ratio>=4.5),colour+' '+JSON.stringify(measured))
  }
  await palette.click();await picker.getByRole('button',{name:'Teal',exact:true}).click()
  const move=harbour.getByRole('button',{name:'Move notepad Harbour Retail'})
  const p=await center(move);await gesture(page,move,{x:p.x+31,y:p.y+20})
  const corner=await center(harbour.getByRole('button',{name:'Resize Harbour Retail'}))
  await gesture(page,harbour.getByRole('button',{name:'Resize Harbour Retail'}),{x:corner.x+24,y:corner.y+32})
  const saved=(await state(page)).pads[0]
  await page.reload()
  assert.equal(await harbour.getAttribute('data-colour'),'teal')
  assert.deepEqual((await state(page)).pads[0].desktop,saved.desktop)
  const card=(pad,task)=>pad.locator('.task-branch[data-task="'+task+'"] > .task-card')
  assert.equal(await card(harbour,'price').getAttribute('data-appearance'),'urgent')
  assert.equal(await card(harbour,'survey').getAttribute('data-appearance'),'complete')
  assert.equal(await card(quotes,'drawing').getAttribute('data-appearance'),'high')
  assert.equal(await card(harbour,'tender').getAttribute('data-appearance'),'normal')
  await card(site,'proof').getByText('Overdue',{exact:false}).waitFor()
  assert.equal(await card(harbour,'survey').locator('.priority-chip svg').count(),0)
  assert.equal(await card(harbour,'price').locator('.priority-chip svg').count(),1)
  assert.equal(await card(harbour,'price').locator('.department-chip').textContent(),await card(quotes,'price').locator('.department-chip').textContent())

  await harbour.getByRole('button',{name:'Priority for Check supplier prices'}).click()
  await page.getByRole('dialog',{name:'Priority for Check supplier prices'}).getByRole('button',{name:'High',exact:true}).click()
  assert.equal(await card(quotes,'price').getAttribute('data-appearance'),'high')
  await harbour.getByRole('button',{name:'Due date for Check supplier prices'}).click()
  await page.getByLabel('Deadline date',{exact:true}).fill('2027-01-20')
  await page.getByRole('button',{name:'Done',exact:true}).click()
  await card(quotes,'price').getByText('20 Jan',{exact:true}).waitFor()
  await harbour.getByRole('button',{name:'Workspace for Check supplier prices'}).click()
  await page.getByRole('searchbox',{name:'Find a workspace'}).fill('Bristol')
  await page.getByRole('button',{name:/Ridge Offices Bristol/}).click()
  await card(quotes,'price').getByText('Ridge Offices',{exact:true}).waitFor()

  await harbour.getByRole('button',{name:'Assign Check supplier prices'}).click()
  if(output)await page.screenshot({path:output+'/assignment.png'})
  await page.keyboard.press('Escape')
  const pending=harbour.getByRole('textbox',{name:'Write in Harbour Retail'})
  await pending.fill('Unsaved writing draft')
  const deskScroll=await page.locator('.desk-scroll').evaluate(node=>node.scrollTop)
  await harbour.getByRole('button',{name:'Open details for Check supplier prices'}).click()
  if(output)await page.screenshot({path:output+'/discussion.png'})
  await page.getByRole('button',{name:'Close task details'}).click()
  assert.equal(await pending.inputValue(),'Unsaved writing draft')
  assert.equal(await page.locator('.desk-scroll').evaluate(node=>node.scrollTop),deskScroll)
  await page.addScriptTag({path:resolve('node_modules/axe-core/axe.min.js')})
  const results=await page.evaluate(async()=>await axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}))
  assert.deepEqual(results.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[])
  await page.close()
 })
 await test('CN-02 mobile focused layout at 390 and 320 pixels',async()=>{
  const page=await pageFor({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  const harbour=notebook(page,'Harbour Retail')
  if(output)await page.screenshot({path:output+'/after-mobile.png'})
  await harbour.getByRole('button',{name:'Minimise Harbour Retail'}).tap()
  await page.getByRole('button',{name:'Restore Harbour Retail'}).tap()
  await harbour.getByRole('button',{name:'Focus Harbour Retail'}).tap()
  await page.setViewportSize({width:320,height:760})
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  await harbour.getByRole('button',{name:'Colour for Harbour Retail'}).tap()
  const picker=page.getByRole('dialog',{name:'Colour for Harbour Retail'})
  await picker.getByRole('button',{name:'Mint',exact:true}).tap()
  assert.equal(await harbour.getAttribute('data-colour'),'mint')
  await harbour.getByRole('textbox',{name:'Write in Harbour Retail'}).fill('Mobile design check')
  await harbour.getByRole('textbox',{name:'Write in Harbour Retail'}).press('Enter')
  await harbour.getByRole('button',{name:'Edit Mobile design check'}).waitFor()
  if(output)await page.screenshot({path:output+'/narrow-focused.png'})
  await page.close()
 })
 await test('staging register is read-only and connected desk edits canonical tasks',async()=>{
  const page=await browser.newPage()
  const remote='https://abcdefghijklmnopqrst.supabase.co'
  const calls=[]
  const staff='stage@example.butterfieldsigns.co.uk'
  const user={id:'11111111-1111-4111-8111-111111111111',email:staff,aud:'authenticated',created_at:'2026-12-01',app_metadata:{},user_metadata:{}}
  const token=['eyJhbGciOiJIUzI1NiJ9',Buffer.from(JSON.stringify({sub:user.id,exp:2000000000})).toString('base64url'),'test'].join('.')
  const task={owner:staff,created_by:staff,personnel_id:null,description:'Original master',project:'Original job',
    project_id:null,department:'General',updated_at:'2026-12-14T08:00:00Z',status:'To do',priority:'Normal',due:null,activity_id:null,follows_programme:false,request_type:'Task'}
  let active=true
  let admin=false
  let childStatus='To do'
  let childVisible=true
  const spaceTasks=[]
  let captureAttempts=0
  let captureId=''
  const captured=[]
  const chat=[]
  let chatAttempt
  const spaceUploads=[]
  const taskUploads=[]
  let chatFiles=[]
  let mentionRead=null
  const historicalMention={id:'mention-one',body:'Can you check the programme?',author:'colleague@example.butterfieldsigns.co.uk',created_at:'2026-12-14T07:00:00Z',reply_to:null}
  await page.route(url+'/staging-config.json',route=>route.fulfill({json:{url:remote,publishableKey:'sb_publishable_testfixture'}}))
  await page.route(remote+'/**',async route=>{
    const request=route.request(),parsed=new URL(request.url())
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, HEAD, POST, PATCH, OPTIONS'}
    if(request.method()==='OPTIONS'){await route.fulfill({status:204,headers});return}
    calls.push([request.method(),parsed.pathname])
    const {pathname,searchParams}=parsed
    if(pathname==='/auth/v1/token')return route.fulfill({headers,json:{access_token:token,refresh_token:'staging-fixture-refresh',expires_in:3600,token_type:'bearer',user}})
    if(pathname==='/auth/v1/user')return route.fulfill({headers,json:user})
    if(pathname==='/auth/v1/logout')return route.fulfill({headers,status:204})
    if(pathname==='/rest/v1/rpc/task_admin')return route.fulfill({headers,json:admin})
    if(pathname==='/rest/v1/task_members'||pathname==='/rest/v1/task_types'||pathname==='/rest/v1/collaborative_notepads')return route.fulfill({headers,json:[]})
    if(pathname==='/rest/v1/rpc/company_user')return route.fulfill({headers,json:active})
    if(pathname==='/rest/v1/centurian_spaces')return route.fulfill({headers,json:[{id:'space-one',name:'Existing workspace'},{id:'space-two',name:'Other workspace'}]})
    if(pathname==='/rest/v1/centurian_space_tasks')return route.fulfill({headers,json:spaceTasks.map(task_id=>({task_id}))})
    if(pathname==='/rest/v1/rpc/centurian_create_space_task'){
      const payload=request.postDataJSON()
      assert.equal(payload.p_space,'space-one')
      assert.equal(payload.p_description,'Legacy workspace draft')
      assert.equal(payload.p_owner,null)
      spaceTasks.push('linked-task')
      captured.push({...task,id:'linked-task',description:payload.p_description,parent_id:null})
      return route.fulfill({headers,json:'linked-task'})
    }
    if(pathname==='/rest/v1/centurian_chat_mentions'){
      if(request.method()==='PATCH'){
        assert.equal(searchParams.get('recipient'),'eq.'+staff)
        assert.equal(searchParams.get('message_id'),'eq.mention-one')
        mentionRead=request.postDataJSON().read_at
        return route.fulfill({headers,status:204})
      }
      return route.fulfill({headers,json:[{message_id:historicalMention.id,space_id:'space-one',
        author:historicalMention.author,created_at:historicalMention.created_at,read_at:mentionRead}]})
    }
    if(pathname==='/rest/v1/task_notifications')return route.fulfill({headers,json:[
      {id:'allocation-one',task_id:'child',created_at:'2026-12-14T08:00:00Z',read_at:null}
    ]})
    if(pathname==='/rest/v1/centurian_messages'){
      if(searchParams.has('task_id')||searchParams.get('space_id')==='eq.space-two')return route.fulfill({headers,json:[]})
      if(searchParams.get('id')==='eq.mention-one')return route.fulfill({headers,json:historicalMention})
      assert.equal(searchParams.get('space_id'),'eq.space-one')
      return route.fulfill({headers,json:[...chat].reverse()})
    }
    if(pathname==='/rest/v1/centurian_project_files')return route.fulfill({headers,json:chatFiles})
    if(pathname.startsWith('/storage/v1/object/centurian-project-files/')){
      assert.match(pathname,new RegExp('/space-one/'+user.id+'/[0-9a-f-]+-quote.pdf$'))
      if(request.method()==='HEAD'){
        assert.deepEqual(spaceUploads,[pathname])
        return route.fulfill({headers,status:200})
      }
      assert.equal(request.method(),'POST')
      spaceUploads.push(pathname)
      return route.fulfill({headers,status:503,json:{message:'Upload response lost'}})
    }
    if(pathname.startsWith('/storage/v1/object/task-evidence/')){
      assert.match(pathname,new RegExp('/child/cn-upload/'+user.id+'/[0-9a-f-]+_proof.txt$'))
      assert.equal(request.method(),'POST')
      taskUploads.push(pathname.split('/task-evidence/')[1])
      return route.fulfill({headers,json:{Key:pathname}})
    }
    if(pathname==='/storage/v1/object/list/task-evidence'){
      return route.fulfill({headers,json:[]})
    }
    if(pathname==='/rest/v1/centurian_task_files')return route.fulfill({headers,json:taskUploads.map(object_path=>({object_path,file_name:'proof.txt',message_id:null}))})
    if(pathname==='/rest/v1/rpc/send_task_attachments')return route.fulfill({headers,json:null})
    if(pathname==='/rest/v1/centurian_discussion_reply_notifications'||pathname==='/rest/v1/centurian_discussion_follows'||pathname==='/rest/v1/centurian_inbox_snoozes'||pathname==='/rest/v1/centurian_task_mentions'||pathname==='/rest/v1/centurian_accountability')return route.fulfill({headers,json:[]})
    if(pathname==='/rest/v1/rpc/centurian_send_to_space'){
      const message=request.postDataJSON()
      assert.equal(message.p_space,'space-one')
      assert.equal(message.p_body,'Check the quote')
      assert.deepEqual(message.p_files,[{
        object_path:spaceUploads[0].replace('/storage/v1/object/centurian-project-files/',''),
        file_name:'quote.pdf',mime_type:'application/pdf',size_bytes:5
      }])
      if(!chatAttempt){
        chatAttempt=message.p_submission
        return route.fulfill({headers,status:503,json:{message:'Temporary outage'}})
      }
      assert.equal(message.p_submission,chatAttempt)
      chatFiles=message.p_files.map(file=>({...file,id:'file-one',message_id:chatAttempt}))
      chat.push({id:chatAttempt,body:message.p_body,author:staff,created_at:'2026-12-14T08:00:00Z',reply_to:null})
      return route.fulfill({headers,json:chatAttempt})
    }
    if(pathname==='/rest/v1/rpc/capture_task'){
      const payload=request.postDataJSON()
      assert.equal(payload.p_assignee,staff)
      assert.equal(payload.p_department,'General')
      captureAttempts++
      if(captureAttempts===1){captureId=payload.p_id;return route.fulfill({headers,status:503,json:{message:'Retry the capture'}})}
      assert.equal(payload.p_id,captureId)
      captured.push({...task,id:payload.p_id,description:payload.p_description,parent_id:null})
      return route.fulfill({headers,json:payload.p_id})
    }
    if(pathname==='/rest/v1/task_departments')return route.fulfill({headers,json:[{name:'General'}]})
    if(pathname==='/rest/v1/tasks'&&request.method()==='PATCH'){
      assert.equal(searchParams.get('id'),'eq.child')
      assert.equal(searchParams.get('updated_at'),'eq.2026-12-14T08:00:00Z')
      assert.deepEqual(request.postDataJSON(),{status:'Complete'})
      childStatus='Complete'
      return route.fulfill({headers,json:{id:'child'}})
    }
    if(pathname==='/rest/v1/tasks'){
      const offset=Number(searchParams.get('offset'))
      const records=offset===0?[{...task,id:'master',parent_id:null,owner:'someone@example.butterfieldsigns.co.uk'},
        ...Array.from({length:199},(_,i)=>({...task,id:'filler'+i,parent_id:null,description:'Filler '+i}))]
        :[{...task,id:'child',parent_id:'master',description:'Original child',status:childStatus,follows_programme:true,due:'2026-12-18'},
          {...task,id:'standalone',parent_id:'unreadable',description:'Visible task with inaccessible parent'},...captured]
      assert.equal(searchParams.get('private'),'eq.false')
      assert.equal(searchParams.get('archived_at'),'is.null')
      return route.fulfill({headers,json:records.filter(row=>childVisible||row.id!=='child')})
    }
    return route.fulfill({headers,json:[]})
  })
  await page.goto(url+'/?mode=register-audit')
  async function signIn(){
    await page.getByLabel('Email',{exact:true}).fill(staff)
    await page.getByLabel('Password',{exact:true}).fill('synthetic-staging-password')
    await page.getByRole('button',{name:'Sign in to staging'}).click()
  }
  await signIn()
  const register=page.getByRole('region',{name:'Staging task register'})
  await register.getByText('Original child',{exact:true}).waitFor()
  assert.equal(await register.locator('[data-task-id="master"] [data-task-id="child"]').count(),1)
  await register.getByText('2026-12-18 · Programme controlled',{exact:true}).waitFor()
  await register.getByText('Visible task with inaccessible parent',{exact:true}).waitFor()
  assert.equal(await register.locator('[data-task-id="unreadable"]').count(),0)
  assert.equal(calls.filter(([method,path])=>method==='GET'&&path==='/rest/v1/tasks').length,2)
  assert.equal(await state(page),null)
  assert.ok(calls.filter(([,path])=>path.startsWith('/rest/')).every(([method])=>method==='GET'))
  await page.getByRole('button',{name:'Sign out'}).click()
  await register.waitFor({state:'hidden'})
  active=false
  await signIn()
  await page.getByRole('alert').getByText('This account is not active in Centurian staging.').waitFor()
  assert.equal(calls.filter(([,path])=>path==='/rest/v1/tasks').length,2)
  active=true
  await page.goto(url+'/?mode=desk-staging')
  await page.evaluate(key=>{
    const filter={person:'',workspace:'',department:'',status:'',deadline:'',search:''}
    localStorage.setItem(key,JSON.stringify([
      {id:'tasks',name:'My Notebook',mode:'automatic',references:[],filter,desktop:{x:28,y:26,w:505,h:570},z:1,collapsed:false},
      {id:'existing-pad',name:'Existing private pad',mode:'manual',references:['filler0'],filter,
        desktop:{x:560,y:26,w:350,h:310},z:2,collapsed:false}
    ]))
  },'centurian-next-stage-layout:'+remote+':'+staff)
  await signIn()
  const existingPad=page.getByRole('region',{name:'Existing private pad',exact:true})
  await existingPad.getByRole('button',{name:'Edit Filler 0',exact:true}).waitFor()
  const padOptions=existingPad.getByLabel('Notepad options for Existing private pad')
  await padOptions.click()
  await existingPad.getByRole('button',{name:'Sharing settings',exact:true}).click()
  const visibility=existingPad.getByRole('combobox',{name:'Visibility',exact:true})
  assert.equal(await visibility.inputValue(),'private')
  await visibility.click()
  assert.equal(await visibility.evaluate(node=>node===document.activeElement),true,'pointer opens the private pad selector without starting a drag')
  await page.keyboard.press('Escape')
  await visibility.selectOption('shared')
  await existingPad.getByRole('combobox',{name:'Department',exact:true}).selectOption('General')
  assert.equal(await existingPad.getByRole('button',{name:'Save sharing',exact:true}).isEnabled(),true)
  await padOptions.click()
  const notebook=page.getByRole('region',{name:'My Notebook',exact:true})
  await notebook.getByRole('checkbox',{name:'Complete Original child'}).click()
  await notebook.getByRole('checkbox',{name:'Reopen Original child'}).waitFor()
  const input=notebook.getByRole('textbox',{name:'Write in My Notebook'})
  await input.fill('Canonical captured task')
  await input.press('Enter')
  await page.getByRole('alert').getByText('0 saved. 1 remaining. Retry the capture',{exact:true}).waitFor()
  assert.equal(await input.inputValue(),'Canonical captured task')
  await input.press('Enter')
  await notebook.getByRole('button',{name:'Edit Canonical captured task'}).waitFor()
  assert.equal(captured.length,1)
  const primary=page.getByRole('navigation',{name:'Primary'})
  assert.deepEqual(await primary.getByRole('button').allTextContents(),['My Work','Meetings','Workspaces','Inbox'])
  await primary.getByRole('button',{name:'Workspaces',exact:true}).click()
  assert.equal(new URL(page.url()).searchParams.get('view'),'workspaces')
  assert.equal(await notebook.isVisible(),false)
  await page.getByRole('region',{name:'Workspaces',exact:true}).getByRole('combobox').selectOption({label:'Existing workspace'})
  await page.getByRole('button',{name:'Chat',exact:true}).click()
  const discussion=page.getByRole('region',{name:'Workspace chat'})
  const draft=discussion.getByRole('textbox',{name:'Message',exact:true})
  await draft.fill('Check the quote')
  await primary.getByRole('button',{name:'Inbox',exact:true}).click()
  assert.equal(new URL(page.url()).searchParams.get('view'),'inbox')
  const mention=page.getByRole('listitem').filter({hasText:'Workspace mention from'})
  await mention.getByRole('button',{name:/Workspace mention/}).click()
  await page.getByRole('button',{name:'Open conversation',exact:true}).click()
  await discussion.getByText(historicalMention.body,{exact:true}).waitFor()
  assert.equal(new URL(page.url()).searchParams.get('message'),'mention-one')
  await primary.getByRole('button',{name:'Inbox',exact:true}).click()
  await mention.getByRole('button',{name:/Workspace mention/}).click()
  await page.getByRole('button',{name:'Mark read',exact:true}).click()
  await mention.waitFor({state:'hidden'})
  await page.getByRole('button',{name:'Notifications · 1 unread'}).waitFor()
  assert.ok(mentionRead)
  await primary.getByRole('button',{name:'Workspaces',exact:true}).click()
  assert.equal(await draft.inputValue(),'Check the quote')
  await discussion.getByLabel('Attach files').setInputFiles({name:'quote.pdf',mimeType:'application/pdf',buffer:Buffer.from('quote')})
  await discussion.getByRole('button',{name:'Send message'}).click()
  await discussion.getByRole('alert').getByText('Could not confirm the upload. Your files are still selected.').waitFor()
  assert.equal(await draft.inputValue(),'Check the quote')
  await discussion.getByRole('button',{name:'Retry upload'}).click()
  await discussion.getByText('Check the quote',{exact:true}).waitFor()
  await discussion.getByRole('listitem').filter({hasText:'Check the quote'}).getByRole('button',{name:'quote.pdf'}).waitFor()
  assert.equal(spaceUploads.length,1)
  assert.equal(chat.length,1)
  assert.equal(await draft.inputValue(),'')
  if(output){
    await page.screenshot({path:resolve(output,'connected-workspaces-desktop.png')})
    await page.setViewportSize({width:390,height:844})
    await page.screenshot({path:resolve(output,'connected-workspaces-mobile.png')})
  }
  await primary.getByRole('button',{name:'Inbox',exact:true}).click()
  if(output){
    await page.screenshot({path:resolve(output,'connected-inbox-'+(page.viewportSize().width===390?'mobile':'desktop')+'.png')})
    await page.setViewportSize({width:1280,height:900})
    await page.screenshot({path:resolve(output,'connected-inbox-desktop.png')})
  }
  await primary.getByRole('button',{name:'My Work',exact:true}).click()
  if(output){
    await page.screenshot({path:resolve(output,'connected-my-work-desktop.png')})
    await page.setViewportSize({width:390,height:844})
    await page.screenshot({path:resolve(output,'connected-my-work-mobile.png')})
    await page.setViewportSize({width:1280,height:900})
  }
  await primary.getByRole('button',{name:'Workspaces',exact:true}).click()
  const workspaces=page.getByRole('region',{name:'Workspaces',exact:true})
  await workspaces.getByRole('button',{name:'Work',exact:true}).click()
  await workspaces.getByLabel('Action',{exact:true}).fill('Legacy workspace draft')
  const workspacePicker=workspaces.getByLabel('Workspace',{exact:true})
  await workspacePicker.selectOption('space-two')
  assert.equal(await workspaces.getByLabel('Action',{exact:true}).inputValue(),'')
  await page.goBack()
  assert.equal(await workspacePicker.inputValue(),'space-one')
  assert.equal(await workspaces.getByLabel('Action',{exact:true}).inputValue(),'Legacy workspace draft')
  await workspaces.getByRole('button',{name:'Add action'}).click()
  await workspaces.getByRole('button',{name:'Edit Legacy workspace draft',exact:true}).waitFor()
  assert.equal(spaceTasks.length,1)
  await primary.getByRole('button',{name:'My Work',exact:true}).click()
  await notebook.getByRole('button',{name:'Open details for Original child'}).click()
  const attachments=page.getByRole('region',{name:'Task attachments'})
  await attachments.getByLabel('Attach files').setInputFiles({name:'proof.txt',mimeType:'text/plain',buffer:Buffer.from('proof')})
  await attachments.getByRole('button',{name:'Upload files'}).click()
  await attachments.getByRole('button',{name:'proof.txt',exact:true}).waitFor()
  assert.equal(taskUploads.length,1)
  const drawer=page.getByRole('complementary',{name:'Task details'})
  await drawer.getByRole('textbox',{name:'Message',exact:true}).fill('Child draft')
  await notebook.getByRole('button',{name:'Open details for Canonical captured task'}).evaluate(button=>button.click())
  await drawer.getByRole('heading',{name:'Canonical captured task',exact:true}).waitFor()
  assert.equal(await drawer.getByRole('textbox',{name:'Message',exact:true}).inputValue(),'')
  await page.goBack()
  await drawer.getByRole('heading',{name:'Original child',exact:true}).waitFor()
  assert.equal(await drawer.getByRole('textbox',{name:'Message',exact:true}).inputValue(),'Child draft')
  await page.goForward()
  await drawer.getByRole('heading',{name:'Canonical captured task',exact:true}).waitFor()
  await drawer.getByRole('button',{name:'Close task details'}).click()
  await drawer.waitFor({state:'hidden'})
  await notebook.getByRole('button',{name:'Open details for Original child'}).click()
  childVisible=false
  await page.getByRole('button',{name:'Refresh tasks'}).evaluate(button=>button.click())
  await page.getByText('This task is unavailable or you do not have access.',{exact:true}).waitFor()
  await drawer.waitFor({state:'hidden'})
  await primary.getByRole('button',{name:'Inbox',exact:true}).click()
  await page.getByRole('button',{name:'Task allocation · Task unavailable'}).waitFor()
  assert.equal(await state(page),null)
  assert.equal(await primary.getByRole('button',{name:'Admin',exact:true}).count(),0)
  await page.evaluate(()=>{history.pushState(null,'','?mode=staging&view=admin');window.dispatchEvent(new PopStateEvent('popstate'))})
  await page.getByText('Administrator access required.',{exact:true}).waitFor()
  assert.equal(await page.getByRole('region',{name:'Administration'}).count(),0)
  assert.equal(calls.some(([,path])=>path==='/rest/v1/task_members'),false)
  admin=true
  await page.getByRole('button',{name:'Refresh tasks'}).click()
  await page.getByRole('heading',{name:'Users and permissions'}).waitFor()
  assert.equal(await primary.getByRole('button',{name:'Admin',exact:true}).getAttribute('aria-current'),'page')
  assert.equal(calls.some(([,path])=>path==='/rest/v1/task_members'),true)
  await page.close()
 })
 await test('staging adapter blocks the live project before sign-in or any outbound request',async()=>{
  const page=await browser.newPage()
  let outbound=0
  await page.route('**/*',route=>{
    if(route.request().url()===url+'/staging-config.json')return route.fulfill({
      json:{url:'https://qojzhtkqigygwqzatkqc.supabase.co',publishableKey:'sb_publishable_never_sent'}})
    if(!route.request().url().startsWith(url+'/')){outbound++;return route.abort()}
    return route.continue()
  })
  await page.goto(url+'/?mode=staging')
  await page.getByText('Use an isolated Supabase project or a local Supabase instance.').waitFor()
  assert.equal(outbound,0)
  assert.equal(await page.getByRole('button',{name:'Sign in to staging'}).count(),0)
  await page.close()
 })
 assert.deepEqual(errors,[])
 assert.deepEqual(external,[])
}finally{
 await browser.close()
 await new Promise(resolve=>server.close(resolve))
}
