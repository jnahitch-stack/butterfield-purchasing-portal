import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

if(!process.argv[2])throw new Error('Provide the packaged business review HTML file.')
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',
  args:['--no-sandbox']
})
const visuals=process.env.CENTURIAN_REVIEW_SCREENSHOTS
if(visuals)await mkdir(visuals,{recursive:true})
async function capture(page,name){
  if(visuals)await page.screenshot({path:join(visuals,name+'.png'),animations:'disabled'})
}
try {
  const page=await browser.newPage({viewport:{width:1440,height:930}})
  const remoteRequests=[]
  const errors=[]
  page.on('request',request=>{if(/^https?:/.test(request.url()))remoteRequests.push(request.url())})
  page.on('pageerror',error=>errors.push(error.message))
  const url=/^https?:/.test(process.argv[2])?new URL(process.argv[2]):pathToFileURL(process.argv[2])
  url.searchParams.set('mode','staging')
  await page.goto(url.href)
  const label=page.getByText('Business review · Synthetic data · This browser only',{exact:true})
  await label.waitFor()
  const nav=page.getByRole('navigation',{name:'Primary'})
  assert.deepEqual(await nav.getByRole('button').allTextContents(),['My Work','Meetings','Workspaces','Inbox'])
  await capture(page,'01-my-work-desktop')
  const pad=page.getByRole('region',{name:'Harbour Retail',exact:true})
  const handle=pad.getByRole('button',{name:'Move notepad Harbour Retail'})
  const before=await pad.boundingBox()
  const grip=await handle.boundingBox()
  assert.ok(before&&grip)
  const x=grip.x+grip.width/2
  const y=grip.y+grip.height/2
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+70,y+25,{steps:8})
  await page.mouse.up()
  const after=await pad.boundingBox()
  assert.ok(after&&after.x>before.x+55)
  await pad.getByRole('button',{name:'Assign Check supplier prices'}).click()
  await page.getByRole('searchbox',{name:'Find a person'}).fill('Alex')
  await page.getByRole('button',{name:'Alex Morgan',exact:true}).click()
  assert.match(await pad.getByRole('button',{name:'Assign Check supplier prices'}).textContent(),/Alex Morgan$/)
  await pad.getByRole('button',{name:'Open details for Check supplier prices'}).click()
  const drawer=page.getByRole('complementary',{name:'Task details'})
  const taskDrop=await page.evaluateHandle(()=>{
    const transfer=new DataTransfer()
    transfer.items.add(new File(['Dummy task drop'],'task-dummy.txt',{type:'text/plain'}))
    return transfer
  })
  const taskFiles=drawer.getByRole('region',{name:'Review files'})
  await taskFiles.dispatchEvent('drop',{dataTransfer:taskDrop})
  await taskFiles.getByRole('button',{name:'Remove pending task-dummy.txt',exact:true}).click()
  assert.equal(await taskFiles.getByRole('list',{name:'Pending files'}).count(),0)
  await taskFiles.dispatchEvent('drop',{dataTransfer:taskDrop})
  await taskFiles.getByRole('button',{name:'Cancel selected files',exact:true}).click()
  assert.equal(await taskFiles.getByRole('list',{name:'Pending files'}).count(),0)
  await taskFiles.dispatchEvent('drop',{dataTransfer:taskDrop})
  await drawer.getByRole('button',{name:'Upload files',exact:true}).click()
  await drawer.getByRole('button',{name:'Download task-dummy.txt',exact:true}).waitFor()
  await taskDrop.dispose()
  await drawer.getByRole('button',{name:'Files',exact:true}).click()
  await drawer.getByRole('button',{name:'Download task-dummy.txt',exact:true}).waitFor()
  await drawer.getByRole('button',{name:'Close task details',exact:true}).click()
  await page.getByRole('button',{name:'Meetings',exact:true}).click()
  const team=page.getByRole('region',{name:'Team meeting actions'})
  await team.getByRole('checkbox',{name:'Alex Morgan',exact:true}).check()
  await page.getByRole('textbox',{name:'Topic',exact:true}).fill('Tender review')
  await team.getByRole('button',{name:'Edit Check supplier prices',exact:true}).waitFor()
  await capture(page,'02-team-review-desktop')
  await nav.getByRole('button',{name:'Workspaces',exact:true}).click()
  const project=page.getByRole('region',{name:'Project meeting actions'})
  await project.getByRole('button',{name:'Open details for Check supplier prices',exact:true}).click()
  await capture(page,'03-workspace-details-desktop')
  await page.getByRole('button',{name:'Close task details',exact:true}).click()
  await page.getByRole('button',{name:'Chat',exact:true}).click()
  await page.getByRole('textbox',{name:'Workspace message'}).fill('Review chat exercise')
  await page.getByRole('button',{name:'Send',exact:true}).click()
  await page.getByText('Review chat exercise',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Files',exact:true}).click()
  await page.getByLabel('Add review files').setInputFiles({
    name:'review-dummy.txt',mimeType:'text/plain',buffer:Buffer.from('Dummy review attachment')
  })
  const tray=page.getByRole('region',{name:'Review files'})
  assert.equal(await tray.getByRole('button',{name:'Download task-dummy.txt',exact:true}).count(),0)
  const dropped=await page.evaluateHandle(()=>{
    const transfer=new DataTransfer()
    transfer.items.add(new File(['Dummy drop'],'dropped-review.txt',{type:'text/plain'}))
    return transfer
  })
  await tray.dispatchEvent('drop',{dataTransfer:dropped})
  await tray.getByRole('button',{name:'Upload files',exact:true}).click()
  await tray.getByRole('button',{name:'Download dropped-review.txt',exact:true}).waitFor()
  await dropped.dispose()
  const download=page.waitForEvent('download')
  await page.getByRole('button',{name:'Download review-dummy.txt'}).click()
  assert.equal((await download).suggestedFilename(),'review-dummy.txt')
  await nav.getByRole('button',{name:'Inbox',exact:true}).click()
  await page.getByText('Simulated notifications',{exact:true}).waitFor()
  await capture(page,'04-inbox-desktop')
  await label.waitFor()
  await nav.getByRole('button',{name:'Workspaces',exact:true}).click()
  await page.getByRole('button',{name:'Files',exact:true}).click()
  await page.getByRole('button',{name:'Remove review-dummy.txt',exact:true}).click()
  assert.equal(await page.getByRole('button',{name:'Download review-dummy.txt'}).count(),0)
  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1})
  await mobile.goto(url.href)
  const mNav=mobile.getByRole('navigation',{name:'Primary'})
  await mNav.waitFor()
  const tabs=await mNav.getByRole('button').evaluateAll(buttons=>buttons.map(button=>Math.round(button.getBoundingClientRect().top)))
  assert.equal(new Set(tabs).size,1,'all primary tabs fit in one mobile row')
  assert.ok((await mobile.locator('.brand').boundingBox()).y>=0,'the mobile header starts inside the viewport')
  await capture(mobile,'05-my-work-mobile')
  await mobile.getByRole('button',{name:'Meetings',exact:true}).click()
  const mTeam=mobile.getByRole('region',{name:'Team meeting actions'})
  await mTeam.getByRole('checkbox',{name:'Alex Morgan',exact:true}).check()
  await capture(mobile,'06-team-review-mobile')
  await mNav.getByRole('button',{name:'Workspaces',exact:true}).click()
  await mobile.getByRole('region',{name:'Project meeting actions'}).getByRole('button',{name:'Open details for Check supplier prices',exact:true}).click()
  await capture(mobile,'07-workspace-details-mobile')
  await mobile.getByRole('button',{name:'Close task details',exact:true}).click()
  await mNav.getByRole('button',{name:'Inbox',exact:true}).click()
  await capture(mobile,'08-inbox-mobile')
  assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
  await mobile.close()
  if(visuals){
    await page.evaluate(()=>{
      const key='centurian-next-cn01-v1'
      const state=JSON.parse(localStorage.getItem(key))
      const titles=['Review supplier quote','Issue panel drawings','Check delivery window','Confirm approval','Price sample signage','Update risk register']
      const groups=['General','Estimating','Projects','Procurement']
      for(let index=0;index<72;index++){
        const id='dense-action-'+index
        state.tasks[id]={id,text:titles[index%titles.length]+' '+(index+1),owner:['Me','Alex Morgan','Sam Taylor'][index%3],
          requester:'Me',workspace:'harbour',department:groups[index%4],parent:index%6?'dense-action-'+(index-index%6):undefined,
          due:index%3?'2027-01-15':'2025-12-15',done:index%7===0,priority:['Normal','Urgent','High','Low'][index%4],discussion:[]}
        if(index<24)state.events.push({id:'fixture-event-'+index,task:id,kind:['mention','assignment','review'][index%3],
          text:['Discussion update','Task allocated','Review requested'][index%3],at:'2026-12-15T09:00:00Z',read:index%5===0})
      }
      localStorage.setItem(key,JSON.stringify(state))
    })
    await page.reload()
    await nav.getByRole('button',{name:'Workspaces',exact:true}).click()
    const project=page.getByRole('region',{name:'Project meeting actions'})
    assert.ok(await project.locator('.task-branch').count()>=72)
    await capture(page,'09-dense-workspace-desktop')
    await nav.getByRole('button',{name:'Inbox',exact:true}).click()
    assert.ok(await page.getByRole('region',{name:'Inbox',exact:true}).getByRole('listitem').count()>=24)
    await page.getByRole('region',{name:'Inbox',exact:true}).getByRole('listitem').first().getByRole('button').click()
    await capture(page,'10-dense-inbox-desktop')
    await page.setViewportSize({width:390,height:844})
    await capture(page,'11-dense-inbox-mobile')
    await nav.getByRole('button',{name:'Workspaces',exact:true}).click()
    await capture(page,'12-dense-workspace-mobile')
  }
  assert.deepEqual(errors,[])
  assert.deepEqual(remoteRequests,/^https?:/.test(url.protocol)?(visuals?[url.href,page.url()]:[url.href]):[])
  console.log('PASS: Chromium review package, persistent synthetic label, navigation, drag, inline allocation, chat, add/download/remove file and Inbox. Only the local HTML request.')
}finally{
  await browser.close()
}
