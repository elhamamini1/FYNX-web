'use strict';
// Real client and Enterprise service. Only authentication, company data and Firestore are isolated.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const {createEnterpriseService}=require('../backend/enterprise-service.cjs');
const {FakeDB}=require('../backend/test-support/account-sync-fake-db.cjs');
const root=process.env.TEST_SITE_ROOT||path.resolve(__dirname,'..');
const db=new FakeDB();
const enterprise=createEnterpriseService({db,ownerOf:async()=>false,rateLimit:1000});
const user=uid=>({uid,email:uid+'@fund.example',emailVerified:true,displayName:uid.toUpperCase(),disabled:false});
const call=(uid,data)=>enterprise.handle(user(uid),data);
const origin='https://notebook.test';
const stub=`
  export function watchUser(listener){
    window.asUser = uid=>{ window.sessionId=uid; listener(uid?{uid,emailVerified:true}:null); };
    window.asUser(window.sessionId);
    return ()=>{window.asUser=null;};
  }
  export async function call(action,data){
    const out=await window.teamCall(window.sessionId,{action,...data});
    if(out.code) throw Object.assign(Error(out.code),{code:'functions/'+out.code});
    return out.value;
  }`;

(async()=>{
  await call('owner',{action:'createOrg',settings:{name:'Board Example',firmType:'hedge_fund',allowedDomains:['fund.example']}});
  for(const role of ['analyst','viewer']){
    const invite=await call('owner',{action:'invite',email:role+'@fund.example',role});
    await call(role,{action:'acceptInvite',inviteId:invite.inviteId});
  }
  const bin=process.env.FYNX_CHROMIUM_PATH||process.env.CHROMIUM_PATH;
  const browser=await chromium.launch(bin?{executablePath:bin}:{channel:'chrome'});
  const calls=[],errors=[];
  async function open(uid,width){
    const page=await browser.newPage({viewport:{width,height:880}});
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(5500);
    await page.addInitScript(id=>{window.sessionId=id;},uid);
    await page.exposeFunction('teamCall',async(id,body)=>{
      calls.push(body);
      try{return {value:await call(id,body)};}catch(error){return {code:error.code||'internal'};}
    });
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin)return route.abort();
      if(url.pathname==='/enterprise/console-api.js')return route.fulfill({contentType:'text/javascript',body:stub});
      if(url.pathname==='/research/notebook')return route.fulfill({path:path.join(root,'research/notebook.html')});
      if(/^\/assets\/[a-z0-9_./-]+\.(?:css|js|png|svg|woff2?)$/i.test(url.pathname)){
        const file=path.resolve(root,'.'+url.pathname);
        if(file.startsWith(path.resolve(root,'assets')+path.sep)&&fs.existsSync(file))return route.fulfill({path:file});
      }
      return route.abort();
    });
    await page.goto(origin+'/research/notebook');
    const find=text=>page.locator('#team-workspace').filter({hasText:text}).waitFor();
    const press=text=>page.getByRole('button',{name:text,exact:true}).click();
    const view=()=>page.locator('#team-board summary').first().click();
    const reply=async(stance,note)=>{
      await page.getByLabel('Your stance').selectOption(stance);
      await page.getByLabel('Evidence for your view').fill(note);
      await press('Share team response');
    };
    await press('Open team workspace');
    await find(uid?'Board Example':'Sign in');
    return {page,find,press,view,reply};
  }
  try{
    const {page,find,press,view}=await open('owner',390);
    await page.fill('#symbol','NVDA');await page.fill('#units','9427');await page.fill('#basis','77');
    await press('Add position');
    await page.getByText('Thesis, evidence and forecast',{exact:true}).click();
    await page.getByLabel('Investment thesis').fill('Quarterly orders');
    await page.getByLabel('Notebook position').focus();
    await page.getByLabel('Notebook position').selectOption('NVDA');
    await press('Preview team draft');
    await page.getByLabel('Investment thesis').fill('<b>New evidence</b>');
    await press('Share NVDA with Board Example');
    await find('position changed');assert.equal(calls.length,1);
    await press('Preview team draft');await press('Share NVDA with Board Example');
    await find('Shared with your organization');
    const sent=calls.at(-1);
    assert.deepEqual(Object.keys(sent).sort(),['action','draft','expectedUid','orgId']);
    assert.deepEqual(Object.keys(sent.draft).sort(),['counter','due','relation','symbol','target','thesis']);
    assert(!JSON.stringify(sent.draft).includes('9427'));
    await view();
    const analyst=await open('analyst',1366);
    await analyst.view();await analyst.find('<b>New evidence</b>');
    assert.equal(await analyst.page.locator('.team-text b').count(),0);
    await analyst.reply('Challenge','Review supplier disclosures');
    await analyst.find('Response saved');
    assert.equal(await analyst.page.getByRole('button',{name:'Delete review'}).count(),0);
    const viewer=await open('viewer',320);
    await viewer.view();await viewer.find('Review supplier disclosures');
    assert.equal(await viewer.page.getByLabel('Your stance').count(),0);
    assert.equal(await viewer.page.getByLabel('Notebook position').count(),0);
    const overflow=await viewer.page.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(e=>[e.tagName,e.id,e.className,e.getBoundingClientRect().right]));
    assert(await viewer.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),JSON.stringify(overflow));
    await viewer.page.evaluate(()=>window.asUser('other'));await viewer.find('Account changed');
    assert.equal(await viewer.page.locator('#team-board').innerText(),'');
    page.on('dialog',dialog=>dialog.accept());
    await press('Close review');await find('review changed');
    await press('Open team workspace');await find('Board Example');await view();
    await find('Review supplier disclosures');
    await press('Close review');await find('Review closed.');
    await analyst.press('Refresh team reviews');await analyst.find('Closed');
    assert.equal(await analyst.page.getByLabel('Your stance').count(),0);
    await press('Delete review');await find('No shared reviews yet');
    await press('Close workspace');assert.equal(await page.locator('#team-board').innerText(),'');
    await open(null,390);
    assert.deepEqual(errors,[]);
    console.log('Owner, analyst and viewer journeys passed with real Enterprise handlers, isolated browser sessions and local storage fixtures.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
