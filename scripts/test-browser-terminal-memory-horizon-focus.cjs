const path=require('node:path');process.chdir(path.join(__dirname,'..'));
const {chromium}=require('playwright'), fs=require('node:fs'), a=require('node:assert/strict');
(async()=>{const b=await chromium.launch({executablePath:process.env.FYNX_CHROMIUM_PATH});
try{for(const width of [1365,390,320]){
const c=await b.newContext({viewport:{width,height:835},hasTouch:width<500,isMobile:width<500,serviceWorkers:'block'});
try{
await c.routeWebSocket('**/*',s=>s.close());
const origin='https://fixture.invalid', bs=n=>Array.from({length:n},(_,i)=>({time:new Date(Date.UTC(2024,0,1+i)).toISOString(),open:100+i,high:101+i,low:99+i,close:100+i}));
let delayed;
await c.route('**/*',async r=>{
const u=new URL(r.request().url());
if(u.origin===origin && u.pathname==='/terminal')return r.fulfill({contentType:'text/html',body:`<meta name="viewport" content="width=device-width"><main></main>
<script src="/core.js"></script><script src="/ui.js"></script><script src="/plugin.js"></script><script>
const T={S:{sym:{symbol:'XAUUSD'}}, el(tag,cls,text){const n=document.createElement(tag);n.className=cls||'';n.textContent=text||'';return n},PAGE_NAMES:[]};
FynxTerminalPlugins[0](T,{add(id,label,render){if(id==='memory')render(document.querySelector('main'));}});
</script>`});
if(u.origin===origin&&['/core.js','/ui.js','/plugin.js'].includes(u.pathname))return r.fulfill({contentType:'application/javascript',body:fs.readFileSync('assets/js/'+{'/core.js':'market-memory-core.js','/ui.js':'market-memory-ui.js','/plugin.js':'terminal/market-memory.js'}[u.pathname])});
if(u.origin!==origin)return r.abort();
if(u.pathname.endsWith('/events.json'))return r.fulfill({json:{fomc:{events:[{date:'2024-02-10',decision:'hold'}]}}});
if(u.pathname.endsWith('/BTCUSD-D1.json'))await new Promise(resolve=>{delayed=resolve;});
if(u.pathname.includes('/bars/'))return r.fulfill({json:{bars:bs(u.pathname.includes('BTCUSD')?2:110)}});
return r.abort();});
const p=await c.newPage(), errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5000);
await p.goto(origin+'/terminal');const body=p.locator('[data-mm-body]'), range=p.locator('[data-mm-range]'), select=p.locator('[data-mm-market]');
await body.waitFor({state:'visible'});a.match(await range.innerText(),/Gold/);
await select.selectOption('BTCUSD');await p.getByText(/Loading Bitcoin/).waitFor();await body.waitFor({state:'hidden'});
for(let i=0;i<80&&!delayed;i++)await new Promise(r=>setTimeout(r,25));a.ok(delayed);delayed();
await p.getByText('Not enough price history for this market.').waitFor();a.equal(await body.isHidden(),true);
await select.selectOption('EURUSD');await body.waitFor({state:'visible'});a.match(await range.innerText(),/EUR[/]USD/);
const tab=p.getByRole('tab',{name:'7 days',exact:true});await tab.focus();await tab.press('Enter');await p.getByRole('tab',{name:'7 days',exact:true}).and(p.locator('[aria-selected=true]')).waitFor();
a.equal(await tab.evaluate(el=>el===document.activeElement),true,'horizon tab retains focus');
const tableButton=p.getByRole('button',{name:'30 days',exact:true});await tableButton.focus();await tableButton.press('Space');
await p.getByRole('tab',{name:'30 days',exact:true}).and(p.locator('[aria-selected=true]')).waitFor();
a.equal(await tableButton.evaluate(el=>el===document.activeElement),true,'table horizon button retains focus');a.deepEqual(errors,[]);
console.log(width,'Terminal plugin: market recovery and both horizon focus controls passed');
}finally{await c.close()}
}}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
