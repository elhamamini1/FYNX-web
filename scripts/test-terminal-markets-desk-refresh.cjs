'use strict';
const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const { readFileSync } = require('node:fs');
const path = require('node:path');
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const root = path.join(__dirname, '..');
const read = p => readFileSync(path.join(root, p), 'utf8');
const origin = 'https://terminal-fixture.invalid';
let browser;
before(async () => { browser = await chromium.launch({ executablePath: process.env.FYNX_CHROMIUM_PATH }); });
after(async () => { await browser?.close(); });

const {plusShell}=require('./protect-membership.cjs');
const terminal=read('terminal.html');
const shell=plusShell(terminal.slice(terminal.indexOf('<a class="fx-skip"'),terminal.indexOf('<noscript>',terminal.indexOf('<a class="fx-skip"'))));
const fixtures = `
 window.FYNXPlan={};

 const symbol='SPY', dates=Array.from({length:70},(_,i)=>new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10));
 const quotes={quotes:{SPY:{price:200,changePercent:1,asOf:'2026-03-11T00:00:00Z',basis:'Fixture close',source:'Fixture source',sourceURL:''}},fetchedAt:'2026-03-11T00:00:00Z'};
 const history={bars:dates.map((date,i)=>({date,open:100+i,close:101+i,low:99+i,high:102+i})),source:'Fixture source',sourceURL:''};
 const pending={quotes:[],history:[]}, calls={quotes:0,history:0};
 window.fixtureCalls=calls;
 window.finishRefresh=fail=>{
   for(const key of ['quotes','history'])for(const [yes,no] of pending[key].splice(0)) {
    if(fail)no(new Error('Fixture unavailable'));else yes(key==='quotes'?quotes:history);
   }
 };
 const queue=kind=>++calls[kind]===1?Promise.resolve(kind==='quotes'?quotes:history)
   :new Promise((resolve,reject)=>pending[kind].push([resolve,reject]));
 window.FynxTerminalData={instruments:[{symbol,shortName:symbol,name:'S&P 500 ETF',group:'ETF'}],loadBriefing:async()=>({items:[]}),loadQuotes:()=>queue('quotes'),loadHistory:()=>queue('history')};
 `;
for(const width of [1365,390,320]){
 test('Terminal Markets keeps Refresh focused without starting duplicate loads at '+width,async()=>{
  const ctx=await browser.newContext({viewport:{width,height:900},isMobile:width<500,hasTouch:width<500,serviceWorkers:'block'});
  try{
   const page=await ctx.newPage();
   await ctx.routeWebSocket('**/*',socket=>socket.close());
   await ctx.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    if(url.pathname==='/terminal')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/terminal-gate.css"><body class="fx-terminal fx-plus">'+shell+'<script>'+fixtures+'</script><script src="/markets-desk.js"></script><script>FynxMarketsDesk("fixture-account")</script></body>'});
    if(url.pathname==='/markets-desk.js')return route.fulfill({contentType:'application/javascript',body:read('assets/js/terminal/market-panels.js')+'\n'+read('assets/js/markets-desk.js')});
    if(url.pathname==='/terminal-gate.css')return route.fulfill({contentType:'text/css',body:read('assets/css/terminal-gate.css')});
    return route.abort();
   });
   await page.goto(origin+'/terminal');
   const notice=page.locator('#fx-cmd-msg'), refresh=page.getByRole('button',{name:/^Refresh quotes/});
   const focused=()=>refresh.evaluate(e=>e===document.activeElement);
   await refresh.getByText(/DELAYED/).waitFor({timeout:2500});
   await refresh.focus();await refresh.press('Enter');
   assert.match(await notice.innerText(),/Checking sources/);
   assert.equal(await focused(),true,'keyboard focus stays on Refresh while requests are pending');
   assert.equal(await refresh.getAttribute('aria-disabled'),'true');
   await refresh.press('Enter');await refresh.dispatchEvent('click');
   assert.deepEqual(await page.evaluate(()=>fixtureCalls),{quotes:2,history:2});
   await page.evaluate(()=>finishRefresh(true));
   await notice.getByText(/No verified prices available/).waitFor({timeout:2500});
   assert.equal(await focused(),true);
   assert.equal(await refresh.isEnabled(),true);
   await refresh.press('Space');
   assert.match(await notice.innerText(),/Checking sources/);
   await page.evaluate(()=>finishRefresh(false));
   await notice.getByText(/Indicative quotes/).waitFor({timeout:2500});
   assert.equal(await focused(),true);
   assert.deepEqual(await page.evaluate(()=>fixtureCalls),{quotes:3,history:3});
   assert.equal(await page.getByRole('slider',{name:/S&P 500 ETF daily closes/}).count(),1);
  }finally{await ctx.close();}
 });
}
