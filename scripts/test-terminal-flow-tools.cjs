'use strict';
/* Run node --test scripts/test-terminal-flow-tools.cjs for deterministic checks.
 * With FYNX_FLOW_LIVE=1, a local Terminal harness also verifies current exchange responses.
 * Like test-terminal-pro-tools-e2e, the harness omits account/ads and runs only local scripts. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname,'..');
const window = {FynxProMath:require('../assets/js/terminal/pro-math.js')};
const core = {ProDesk:{usd:String}, QuantResearch:{ui:{}}, PAGE_NAMES:[]}, pages = new Map();
vm.runInNewContext(fs.readFileSync(path.join(root,'assets/js/terminal/flow-tools.js'),'utf8'),{window});
window.FynxTerminalPlugins[0](core,{add:(name,title,render) => pages.set(name,render)});
const F = core.FlowTools;
const now = Date.parse('2026-01-15T00:00:00Z'), hour = 3600000;
const sample = (t, c = 100, v = 10) => [t/1000,String(c),String(c+1),String(c-1),String(c),String(c),String(v),9];
const payload = rows => ({result:{XXBTZUSD:rows,last:Math.floor(now/1000)},error:[]});
const history = (c=100,v=10) => F.parseBars(payload([...Array.from({length:48},(_,i)=>sample(now-(49-i)*hour)),sample(now-hour,c,v),sample(now,1000,100000)]),60,now);
test('Commands register with the Terminal page stack',()=>{
  assert.deepEqual(core.PAGE_NAMES,['WHALE','CSCAN','LIQMAP']);
  assert.ok(core.PAGE_NAMES.every(n=>typeof pages.get(n.toLowerCase())==='function'));
});
test('Book links select the visible USD pair before routing and label unavailable markets',()=>{
  const calls = [];
  const terminal = {...core, PAGE_NAMES:[],btn:(label,cls,click)=>({label,click}),
    OrderFlow:{pairFor:id=>id==='ETH-USD'?'ETH/USD':null,switchPair:p=>calls.push(p)}};
  window.FynxTerminalPlugins[0](terminal,{add(){},open:p=>calls.push(p)});
  const {bookLink} = terminal.FlowTools;
  for (const page of ['dom','oflow']) {
    const link = bookLink('ETH',page,'Book');
    assert.equal(link.label,'Book'); link.click();
    assert.deepEqual(calls.splice(0),['ETH/USD',page]);
  }
  const uncovered = bookLink('HYPE','oflow','Order flow');
  assert.match(uncovered.label,/other pairs/); uncovered.click();
  const all = bookLink('','dom','Order book');
  assert.match(all.label,/choose pair/); all.click();
  assert.deepEqual(calls,['oflow','dom']);
});
test('Kraken bars exclude the running candle, stale samples and discontinuities',()=>{
  assert.equal(history().length,49); assert.equal(history().at(-1).c,100);
  assert.equal(F.parseBars(payload([sample(now-4*hour),sample(now-hour),sample(now)]),60,now).length,1);
  assert.throws(()=>F.parseBars(payload([sample(now-4*hour),sample(now-3*hour)]),60,now));
  assert.throws(()=>F.parseBars(payload([sample(now-hour,100,-1),sample(now)]),60,now));
  assert.throws(()=>F.parseBars({error:['Rate limit exceeded']},60,now));
});
test('Volume and breakout exclude the signal candle from the 20-bar baseline, RSI reuses Wilder',()=>{
  const flat = F.signals('BTC',history(),60);
  assert.equal(flat.rsi,50); assert.equal(flat.tags.length,0); assert.equal(flat.turnover,24000);
  const up = F.signals('BTC',history(120,20),60);
  assert.equal(up.rsi,100); assert.equal(up.volume,2); assert.equal(up.turnover,25400);
  assert.deepEqual([...up.tags],['Volume spike','Breakout up','Overbought']);
  const down = F.signals('BTC',history(80),60);
  assert.equal(down.rsi,0); assert.deepEqual([...down.tags],['Breakout down','Oversold']);
  assert.throws(()=>F.signals('BTC',history(),15));
});
test('Trade accounting is per pair and print, with fresh USD notional and separate taker sides',()=>{
  const a = {symbol:'BTC/USD',trade_id:2,side:'buy',price:50000,qty:2,timestamp:new Date(now).toISOString()};
  const b = {...a,side:'sell',symbol:'ETH/USD',price:2500};
  const t = F.totals([F.trade(a,now),F.trade(b,now)]);
  assert.equal(t.buy,100000); assert.equal(t.sell,5000); assert.equal(t.by.length,2); assert.equal(t.largest.coin,'BTC');
  assert.equal(F.trade(a,now+601000),undefined);
  assert.equal(F.trade({...a,qty:0},now),undefined);
  assert.equal(F.trade({...a,symbol:'PF_XBTUSD'},now,true).coin,'BTC');
  assert.equal(F.trade({...a,symbol:'PF_XBTUSD'},now),undefined);
});
test('Perpetual funding excludes missing, suspended or expired snapshots',()=>{
  const a = {symbol:'PF_XBTUSD',relative_funding_rate:-.0001,timestamp:new Date(now).toISOString(),next_funding_rate_time:new Date(now+hour).toISOString()};
  assert.equal(F.fundingRow(a,now).rate,-.0001);
  assert.equal(F.fundingRow(a,now+hour),undefined);
  assert.equal(F.fundingRow({...a,suspended:true},now),undefined);
  assert.equal(F.fundingRow({...a,relative_funding_rate:null},now),undefined);
});
test('Estimated levels decay and crossed levels vanish before new exposure is added',()=>{
  const a = {c:100,h:100,l:100,vwap:100,v:2};
  const d = F.density([a,{...a,v:0}], [10]);
  assert.ok(Math.abs(d.above[0].price - 110)<1e-9);
  assert.equal(d.below[0].price,90); assert.equal(d.above[0].weight,50); assert.equal(d.share,null);
  const hit = F.density([a,{...a,v:0,l:90}],[25]);
  assert.equal(hit.below.length,0); assert.equal(hit.above.length,1); assert.equal(hit.share,0);
  const cleared = F.density([a,{...a,v:0,l:90,h:112}],[25]);
  assert.equal(cleared.below.length+cleared.above.length,0); assert.equal(Math.max(...cleared.columns.at(-1)),0);
  assert.throws(()=>F.density([{...a,v:0}],[10]));
});
test('Map alerts fire for an observed crossing or touch, never a repeated value',()=>{
  assert.ok(F.crossed(99,100,100)); assert.ok(F.crossed(101,97,100));
  assert.ok(!F.crossed(100,100,100)); assert.ok(!F.crossed(100,99,100)); assert.ok(!F.crossed(103,101,100));
});
test('Only explicitly flagged Deribit perpetual liquidation prints appear',()=>{
  const a = {instrument_name:'BTC-PERPETUAL',direction:'sell',amount:500,price:99,timestamp:now};
  assert.equal(F.liquidation(a,'BTC'),undefined);
  assert.equal(F.liquidation({...a,liquidation:'MT'},'BTC')[1],'Both');
  assert.equal(F.liquidation({...a,liquidation:'M'},'ETH'),undefined);
});
const {parsePositioning, fetchPositioning} = require('./refresh-terminal-markets.cjs');
const okx = rows => ({code:'0',data:rows.map(a => a.map(String))});
test('OKX publishes completed periods, preserves true zeroes and divides taker buys by sells',()=>{
  const data = okx([[now,10,50],[now-hour,10,15],[now-2*hour,5,0],[now-3*hour,0,2],[now-4*hour,2,null],[now-5*hour,2,'']]);
  assert.deepEqual(parsePositioning(data,'takers',now),[[now-2*hour,0],[now-hour,1.5]]);
  assert.deepEqual(parsePositioning({code:'-1',data:data.data},'takers',now),[]);
  assert.deepEqual(parsePositioning(okx([[now-hour,1.2],[now-hour,1.3],[now+hour,1.5]]),'accounts',now),[[now-hour,1.2]]);
});
test('The publisher caches the last complete hour, labels retained samples and isolates OKX outages',async()=>{
  let calls = 0;
  const get = async url => {
    calls++; assert.match(url,/^(https:\/\/www.okx.com\/api\/v5\/rubik\/stat\/)/);
    return okx([[now-hour,8,6]]);
  };
  const first = await fetchPositioning(null,now,get);
  assert.equal(calls,8); assert.equal(first.BTC.period,'1H');
  assert.equal(first.ETH.metrics.takers.rows[0][1],.75);
  const kept = await fetchPositioning(first,now+120000,get);
  assert.equal(calls,8); assert.deepEqual(first,kept);
  const unavailable = async () => { throw Error('Provider offline'); };
  const retained = await fetchPositioning(first,now+hour,unavailable);
  assert.ok(retained.BTC.metrics.accounts.stale);
  assert.deepEqual(retained.ETH.metrics.takers.rows,first.ETH.metrics.takers.rows);
  assert.deepEqual(await fetchPositioning(first,now+49*hour,unavailable),{});
  assert.deepEqual(await fetchPositioning(null,now,unavailable),{});
  const partial = await fetchPositioning(first,now+hour,async url=>url.includes('taker-volume') ? okx([[now,4,1]]) : {code:'500'});
  assert.equal(partial.BTC.metrics.takers.stale,false);
  assert.equal(partial.BTC.metrics.takers.rows[0][1],.25);
  assert.equal(partial.ETH.metrics.topPositions.stale,true);
});
test('Positioning cards reject wrong instruments, future periods and expired samples',async()=>{
  const okxPositioning = await fetchPositioning(null,now,async()=>okx([[now-hour,4,1]]));
  const snapshot = {okxPositioning};
  assert.equal(F.positionRows(snapshot,'BTC','takers',now)[0][1],.25);
  assert.equal(F.positionRows(snapshot,'ETH','topAccounts',now+50*hour).length,0);
  assert.equal(F.positionRows(snapshot,'ETH','accounts',now-hour).length,0);
  snapshot.okxPositioning.BTC.instrument = 'ETH-USDT-SWAP';
  assert.equal(F.positionRows(snapshot,'BTC','takers',now).length,0);
});
if (process.env.FYNX_FLOW_LIVE === '1') test('Live Chromium smoke · Kraken and Deribit read-only feeds', {timeout:100000}, async () => {
  const {chromium} = require('playwright');
  const browser = await chromium.launch({executablePath:process.env.FYNX_CHROMIUM_PATH});
  const origin = 'https://www.fynxfinanceworld.com', errors = [];
  const html = fs.readFileSync(path.join(root,'terminal.html'),'utf8')
    .replace(/<!-- terminal-gate:start -->[\s\S]*?<!-- terminal-gate:end -->/,'')
    .replace(/<div class="ftg-wait"[\s\S]*?<\/div>/,'')
    .replace(/<!-- FYNX ADSENSE VERIFICATION START -->[\s\S]*?<!-- FYNX ADSENSE VERIFICATION END -->/,'')
    .replace(/<script type="module"[^>]*><\/script>/g,'');
  try {
    const okxPositioning = await fetchPositioning(null,Date.now());
    for (const coin of ['BTC','ETH']) assert.equal(Object.keys(okxPositioning[coin]?.metrics || {}).length,4);
    const page = await browser.newPage({viewport:{width:1400,height:910}});
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('console',m=>{ if(m.type()==='error' && !m.text().includes('Failed to load resource'))console.log(m.text().slice(0,300)); });
    await page.route('**/*',route=>{
      const url = new URL(route.request().url());
      if (url.hostname === 'raw.githubusercontent.com' && url.pathname.endsWith('/terminal-data/markets.json')) {
        return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({version:1,quotes:{},okxPositioning})});
      }
      if (url.origin === 'https://api.kraken.com') return route.continue();
      if (url.origin === origin && url.pathname === '/terminal.html') return route.fulfill({contentType:'text/html',body:html});
      const file = path.join(root,url.pathname);
      if (url.origin === origin && file.startsWith(root+'/assets/') && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({path:file});
      return route.fulfill({status:404,contentType:'application/json',body:'{}'});
    });
    await page.goto(origin+'/terminal.html');
    await page.locator('#fx-main[aria-busy="false"]').waitFor({state:'attached',timeout:15000});
    const dismiss = page.getByRole('button',{name:'Reject optional cookies'});
    await dismiss.waitFor({timeout:3500}).catch(()=>{});
    if (await dismiss.isVisible()) await dismiss.click();
    async function command(code) {
      await page.fill('#fx-command',code); await page.press('#fx-command','Enter');
      await page.locator('.cf-page').waitFor({timeout:6000});
    }
    async function check(name) {
      console.log(name,(await page.locator('.cf-page').innerText()).slice(0,450));
      if (await dismiss.isVisible()) await dismiss.click();
      for (const width of [1536,390]) {
        await page.setViewportSize({width,height:width === 390 ? 930 : 1100});
        await page.waitForTimeout(350);
        const overflow = await page.locator('#fx-page-body').evaluate(el=>el.scrollWidth-el.clientWidth);
        assert.ok(overflow<=2,'page exceeded width by '+overflow+'px');
        if (process.env.FYNX_SHOTS) {
          if (width === 390) {
            const target = name === 'whale' ? '.cf-page .fx-ql-kpis' : name === 'cscan' ? '.cf-page' : '.cf-page .fx-ql-kpis';
            await page.locator(target).evaluate(el=>el.scrollIntoView({block:'start'}));
            await page.waitForTimeout(350);
          }
          await page.screenshot({path:path.join(process.env.FYNX_SHOTS,name+(width===390?'-phone':'')+'.png')});
        }
      }
      await page.setViewportSize({width:1400,height:910});
    }
    await command('WHALE');
    await page.locator('.cf-page .cf-state',{hasText:'Streaming'}).waitFor({timeout:10000});
    await page.locator('.cf-page .pd-bar select').nth(1).selectOption('1000');
    await page.locator('.cf-page .cf-bubbles svg').waitFor({timeout:5000});
    await page.waitForTimeout(1200); await check('whale');
    await page.getByRole('button',{name:'Freeze view'}).click();
    await page.getByRole('button',{name:'Resume view'}).click();
    await command('CSCAN');
    await page.locator('.cf-page .pd-tbl tbody tr').nth(3).waitFor({timeout:14000});
    if (process.env.FYNX_SHOTS) await page.locator('.cf-page .cf-state',{hasText:'Scanned 20/20'}).waitFor({timeout:42000});
    await check('cscan');
    await page.locator('.cf-page input[type=search]').fill('BTC');
    await page.locator('.cf-page .pd-tbl tbody tr').first().getByRole('button').click();
    await page.locator('.cf-surface canvas').waitFor({timeout:12000});
    await page.locator('.cf-state',{hasText:'Deribit BTC-PERPETUAL · Streaming'}).waitFor({timeout:8000});
    await page.locator('.cf-level').first().click();
    await page.locator('.cf-state',{hasText:'1 armed'}).waitFor({timeout:4000});
    await check('liqmap');
    await page.locator('.cf-page .pd-bar select').nth(2).selectOption('25');
    await page.locator('.cf-surface').press('ArrowLeft');
    assert.match(await page.locator('.cf-heat .cf-state').innerText(),/intensity/);
    await page.fill('#fx-command','PULSE BTC'); await page.press('#fx-command','Enter');
    await page.locator('.cf-ratios').waitFor({timeout:10000});
    await page.locator('.cm-profile').waitFor({timeout:12000});
    assert.equal(await page.locator('.cf-ratios svg').count(),4);
    await page.locator('.cf-ratios~details summary').click();
    assert.equal(await page.locator('.cf-ratios~details tbody tr').count(),24);
    for (const width of [1536,390]) {
      await page.setViewportSize({width,height:width === 390 ? 930 : 1100});
      await page.locator('.cf-ratios').evaluate(el=>el.parentNode.parentNode.scrollIntoView({block:'center'}));
      await page.waitForTimeout(550);
      const overflow = await page.locator('#fx-page-body').evaluate(el=>el.scrollWidth-el.clientWidth);
      assert.ok(overflow<=2,'PULSE exceeded width by '+overflow+'px');
      if (process.env.FYNX_SHOTS) await page.screenshot({path:path.join(process.env.FYNX_SHOTS,'okx'+(width===390?'-phone':'')+'.png')});
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});
