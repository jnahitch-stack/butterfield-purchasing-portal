import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';

const html=await readFile(new URL('./index.html',import.meta.url));
const server=createServer((_,res)=>{res.setHeader('Content-Type','text/html');res.end(html);});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:'+server.address().port);
  const panel=name=>page.locator('.panel').filter({has:page.getByRole('heading',{name,exact:true})});
  const row=(book,text)=>panel(book).locator('.row').filter({hasText:text});
  const exact=name=>page.getByRole('button',{name,exact:true});
  const leeds='Harbour Retail · Leeds';

  await page.getByRole('combobox',{name:'Person'}).selectOption('Alex Morgan');
  await panel(leeds).getByText('Master task context').waitFor();
  await row(leeds,'Check supplier prices').waitFor();
  assert.equal(await row(leeds,'Confirm survey allowance').count(),0);
  await exact('Clear filters').click();

  const first=row(leeds,'Check supplier prices');
  await first.getByRole('checkbox').check();
  assert.equal(await row('Quotes','Check supplier prices').getByRole('checkbox').isChecked(),true);
  await exact('Workspaces').click();
  assert.equal(await row(leeds,'Check supplier prices').getByRole('checkbox').isChecked(),true);
  await exact('My Work').click();

  const capture=page.getByRole('textbox',{name:'Quick entry in My scratchpad'});
  await capture.fill('Collect new samples\n'+('x'.repeat(301)));
  await capture.press('Enter');
  await row('My scratchpad','Collect new samples').waitFor();
  assert.equal((await capture.inputValue()).length,301);
  await row('My scratchpad','Collect new samples').getByRole('button',{name:'Add child'}).click();
  const child=panel('My scratchpad').getByRole('textbox',{name:'Child action for Collect new samples'});
  await child.fill('Label sample box');await child.press('Enter');
  await row('My scratchpad','Label sample box').waitFor();
  assert.equal(await row('My scratchpad','Label sample box').getByRole('combobox',{name:'Owner'}).inputValue(),'Me');
  await row('My scratchpad','Label sample box').getByRole('combobox',{name:'Owner'}).selectOption('Sam Taylor');
  await exact('Inbox').click();
  await page.getByText('Label sample box assigned to Sam Taylor').waitFor();
  await exact('My Work').click();

  const thread=row(leeds,'Check supplier prices').getByRole('button',{name:/Discussion/});
  await thread.click();
  await page.getByRole('textbox',{name:'Discussion message'}).fill('Synthetic reply');
  await exact('Send in demo').click();
  await page.getByText('Me: Synthetic reply').waitFor();
  await exact('Close').click();
  await panel('My scratchpad').getByRole('button',{name:'Settings'}).click();
  await page.getByRole('textbox',{name:'Notebook name'}).fill('Samples');
  await exact('Save notebook').click();
  await page.reload();
  await row('Samples','Collect new samples').waitFor();
  await exact('New notebook').click();
  await page.getByRole('textbox',{name:'Notebook name'}).fill('Review notes');
  await exact('Save notebook').click();
  await panel('Review notes').getByRole('button',{name:'Add existing action'}).click();
  await page.getByRole('textbox',{name:'Find an action'}).fill('Collect new samples');
  await exact('Add reference').click();
  await row('Review notes','Collect new samples').waitFor();
  await panel('Review notes').getByRole('button',{name:'Remove notebook'}).click();
  await row('Samples','Collect new samples').waitFor();
  assert.equal(await panel('Review notes').count(),0);
  await row(leeds,'Check supplier prices').getByRole('checkbox',{name:'Reopen Check supplier prices'}).waitFor();
  if(process.env.NB01_SCREENSHOTS)await page.screenshot({path:process.env.NB01_SCREENSHOTS+'/desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.getByRole('textbox',{name:'Quick entry in Samples'}).fill('Mobile capture');
  await page.getByRole('textbox',{name:'Quick entry in Samples'}).press('Enter');
  await row('Samples','Mobile capture').waitFor();
  if(process.env.NB01_SCREENSHOTS)await page.screenshot({path:process.env.NB01_SCREENSHOTS+'/mobile.png',fullPage:true});
  assert.deepEqual(errors,[]);
  console.log('NB-01 prototype browser checks passed');
}finally{
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
