'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const { PLANS, run } = require('../backend/consumer-core.cjs');

async function withPaidResult(tool, exercise, tier = 'starter', fixture = {}) {
  const dom = new JSDOM(fs.readFileSync('pro.html', 'utf8'), {
    url: 'https://www.fynxfinanceworld.com/pro.html?tool=' + tool
  });
  const { window } = dom;
  try {
    const { document } = window;
    const style = document.createElement('style');
    style.textContent = fs.readFileSync('assets/css/pro-workspace.css', 'utf8');
    document.head.append(style);
    let ready, ran, changeAuth;
    const auth = {currentUser:{uid:'synthetic-pro'}};
    const requests = [];
    const modules = {
      '../../auth/firebase.js': { app: {}, auth, authPersistenceReady: Promise.resolve() },
      'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js': {
        onAuthStateChanged: (_, fn) => {
          changeAuth = uid => fn(auth.currentUser = uid ? {uid} : null);
          ready = changeAuth('synthetic-pro');
        }
      },
      'https://www.gstatic.com/firebasejs/10.12.5/firebase-functions.js': {
        getFunctions: () => ({}),
        httpsCallable: () => async req => {
          requests.push(req);
          if (req.action === 'status') return { data: { tier, plans: PLANS } };
          if (req.action === 'list') return { data: { items: fixture.list ? await fixture.list() : [], limit: 25 } };
          ran = req;
          const result = run(req.product, req.input, fixture.trades ?? [{ pl: 120, currency: 'USD' }, { pl: -40, currency: 'USD' }]);
          return { data: { result: fixture.result ? fixture.result(result) : result } };
        }
      }
    };
    const ctx = vm.createContext({
      window, document, location: window.location, history: window.history,
      URL: fixture.URL ?? URL, URLSearchParams, Blob, setTimeout: window.setTimeout.bind(window), sessionStorage: window.sessionStorage,
      matchMedia: () => ({matches:false}),
      loadModule: async path => modules[path.split(/[?#]/)[0]]
    });
    vm.runInContext(fs.readFileSync('assets/js/pro-catalog.js', 'utf8'), ctx);
    const app = fs.readFileSync('assets/js/pro-workspace.js', 'utf8').replace(/\bimport\(/g, 'loadModule(');
    await vm.runInContext('(async () => {' + app + '})()', ctx);
    await ready;
    assert.match(document.getElementById('accessMessage').textContent, /Included/);
    await exercise({window, document, lastRequest: () => ran, requests, changeAuth});
  } finally {
    window.close();
  }
}

test('paid Trade Review result preserves note line breaks and wraps long research references', async () => {
  await withPaidResult('review', async ({window, document, lastRequest}) => {
    const note = 'Event: CPI\n\n  Plan: reduce risk\nhttps://example.invalid/research/' + 'ABC'.repeat(70);
    const field = document.getElementById('tool-notes');
    field.value = note;
    field.dispatchEvent(new window.Event('input', { bubbles: true }));
    document.getElementById('runTool').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(lastRequest()?.product, 'review');
    const rendered = [...document.querySelectorAll('#workbench #result > p')]
      .find(p => p.textContent === note);
    assert.ok(rendered, 'the original reference remains in the result');
    assert.equal(window.getComputedStyle(rendered).whiteSpace, 'pre-wrap');
    assert.notEqual(window.getComputedStyle(document.querySelector('.intro')).whiteSpace, 'pre-wrap');
    assert.equal(window.getComputedStyle(rendered).overflowWrap, 'anywhere');
    assert.notEqual(window.getComputedStyle(document.querySelector('.intro')).overflowWrap, 'anywhere');
  });
});

test('paid Journal path details have a 44 px minimum target without changing other disclosures', async () => {
  await withPaidResult('analytics', async ({window, document}) => {
    document.getElementById('runTool').click();
    await new Promise(resolve => setImmediate(resolve));
    const inspector = document.querySelector('#workbench #result details.path-inspector > summary');
    assert.ok(inspector, 'Journal Intelligence result has the native path disclosure');
    assert.equal(window.getComputedStyle(inspector).minHeight, '44px');
    const other = [...document.querySelectorAll('summary')].find(el => !el.closest('#workbench'));
    assert.ok(other, 'unrelated disclosures remain outside the paid workbench');
    assert.notEqual(window.getComputedStyle(other).minHeight, '44px');
  });
});

test('paid Research Watchlist keeps long symbols visible without changing their news links', async () => {
  await withPaidResult('watchlist', async ({window, document, lastRequest}) => {
    const symbol = 'NASDAQ100WEEKLYCALL20261218USD';
    const field = document.getElementById('tool-symbols');
    field.value = symbol;
    field.dispatchEvent(new window.Event('input', { bubbles: true }));
    document.getElementById('runTool').click();
    await new Promise(resolve => setImmediate(resolve));
    const link = document.querySelector('#workbench #result > ul > li > a');
    assert.ok(link);
    assert.equal(lastRequest()?.product, 'watchlist');
    assert.ok(link.textContent.startsWith(symbol));
    assert.equal(link.getAttribute('href'), '/tools/symbol-news?q=' + symbol);
    assert.equal(window.getComputedStyle(link).overflowWrap, 'anywhere');
    link.focus();
    assert.equal(document.activeElement, link);
  });
});

test('paid Journal download stays one target and keeps its file name', async () => {
  await withPaidResult('export', async ({window, document, lastRequest}) => {
    document.getElementById('runTool').click();
    await new Promise(resolve => setImmediate(resolve));
    const link = document.querySelector('#workbench #result > a[download]');
    assert.ok(link);
    assert.equal(lastRequest()?.product, 'export');
    try {
      assert.equal(link.download, 'fynx-journal.csv');
      assert.equal(window.getComputedStyle(link).display, 'inline-block');
      assert.equal(window.getComputedStyle(link).maxWidth, '100%');
      link.focus();
      assert.equal(document.activeElement, link);
    } finally {
      URL.revokeObjectURL(link.href);
    }
  });
});

test('paid Portfolio Stress can wrap a long symbol without changing its numeric cells', async () => {
  await withPaidResult('portfolio', async ({window, document, lastRequest}) => {
    const symbol = 'NASDAQ100WEEKLYCALL20261218USD';
    const positions = document.getElementById('tool-positions');
    positions.value = symbol + ', 6000\nSPY, -2000';
    positions.dispatchEvent(new window.Event('input', { bubbles: true }));
    document.getElementById('runTool').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(lastRequest()?.product, 'portfolio');
    const table = document.querySelector('#workbench #result table');
    assert.equal(table.caption.textContent, 'Portfolio stress test results');
    const cells = [...table.tBodies[0].rows[0].cells];
    assert.deepEqual(cells.map(cell => cell.textContent), [symbol, (6000).toLocaleString(), '-300']);
    assert.equal(window.getComputedStyle(cells[0]).overflowWrap, 'anywhere');
    assert.notEqual(window.getComputedStyle(cells[1]).overflowWrap, 'anywhere');
    assert.notEqual(window.getComputedStyle(cells[2]).overflowWrap, 'anywhere');
  }, 'plus');
});

test('print isolates paid results and stale notices, but not unrun workspaces', async () => {
  await withPaidResult('risk', async ({window, document}) => {
    const styles = [...document.styleSheets].flatMap(sheet => [...sheet.cssRules]);
    const print = styles.find(rule => rule.media?.mediaText === 'print');
    assert.ok(print);
    const hide = [...print.cssRules].find(rule => rule.style?.display === 'none');
    assert.ok(hide);
    const hiddenInPrint = element => element.matches(hide.selectorText);
    const toolForm = document.getElementById('toolForm');
    const result = document.getElementById('result');
    const heading = document.getElementById('toolTitle');
    const saved = document.getElementById('savedItems').closest('.workbench > *');
    const header = document.querySelector('body > header');
    assert.equal(hiddenInPrint(toolForm), false);
    assert.equal(hiddenInPrint(header), false);
    document.getElementById('runTool').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(result.querySelector('.metric-grid'));
    for (const shown of [result, heading]) assert.equal(hiddenInPrint(shown), false);
    for (const hidden of [toolForm, saved, header, document.getElementById('toolGuide')])
      assert.equal(hiddenInPrint(hidden), true);
    assert.notEqual(window.getComputedStyle(toolForm).display, 'none', 'screen controls remain usable');
    const entry = document.getElementById('tool-entry');
    entry.value = '101';
    entry.dispatchEvent(new window.Event('input', { bubbles: true }));
    for (const hidden of [toolForm, saved, header, document.getElementById('toolGuide')])
      assert.equal(hiddenInPrint(hidden), true, 'edited result must not print account UI');
    assert.equal(hiddenInPrint(result), false);
    assert.equal(hiddenInPrint(heading), false);
    assert.equal(result.querySelector('.metric-grid'), null);
    const notice = result.querySelector('p.print-stale-result:only-child');
    assert.match(notice?.textContent || '', /Run this tool again/);
    assert.notEqual(window.getComputedStyle(toolForm).display, 'none', 'edited inputs remain usable on screen');
    entry.value = '102';
    entry.dispatchEvent(new window.Event('input', { bubbles: true }));
    assert.equal(result.firstElementChild, notice, 'additional edits do not restore full-page printing');
    document.getElementById('runTool').click();
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(result.querySelector('.metric-grid'));
    assert.equal(result.querySelector('.print-stale-result'), null);
    assert.equal(hiddenInPrint(toolForm), true);
  });
});

test('paid Portfolio Stress driver symbols wrap without hiding or changing contribution values', async () => {
  await withPaidResult('portfolio', async ({window, document}) => {
    const symbol = 'NASDAQ100WEEKLYCALL20261218USD';
    const positions = document.getElementById('tool-positions');
    positions.value = symbol + ', 6000\nSPY, -2000';
    positions.dispatchEvent(new window.Event('input', { bubbles: true }));
    document.getElementById('runTool').click();
    await new Promise(resolve => setImmediate(resolve));
    const drivers = document.querySelector('#result details.portfolio-drivers');
    assert.ok(drivers);
    drivers.open = true;
    const [rowHeader, ...cells] = drivers.querySelector('tbody tr').cells;
    assert.equal(rowHeader.scope, 'row');
    assert.equal(rowHeader.textContent, symbol);
    assert.equal(window.getComputedStyle(rowHeader).overflowWrap, 'anywhere');
    assert.deepEqual(cells.map(cell => cell.textContent), ['Loss', '-300', '100.0%']);
    for (const cell of cells) assert.notEqual(window.getComputedStyle(cell).overflowWrap, 'anywhere');
  }, 'plus');
});


test('paid Portfolio Stress shows the selected-symbol-stays-flat result with one net driver',async()=>{
 await withPaidResult('portfolio',async({document,window,requests})=>{
  const field=(key,value)=>{
   const input=document.getElementById('tool-'+key);
   input.value=value;
   input.dispatchEvent(new window.Event('input',{bubbles:true}));
  };
  field('balance','10000');
  field('shock','-5');
  for (const positions of ['SPY, 6000','SPY, 6000\nQQQ, 2000\nQQQ, -2000']) {
   field('positions',positions);
   document.getElementById('runTool').click();
   await new Promise(setImmediate);
   const preview=document.querySelector('.portfolio-symbol-preview');
   const pick=preview.querySelector('select'),status=preview.querySelector('[role=status]');
   assert.deepEqual([...pick.options].map(option=>option.value),['','SPY']);
   const before=requests.length;
   pick.value='SPY';
   pick.dispatchEvent(new window.Event('change',{bubbles:true}));
   assert.match(status.textContent,/SPY only .*P\/L: -300/);
   assert.equal(status.lastElementChild.textContent,
    'All except SPY move (-5%): P/L: 0; modeled equity: '+(10000).toLocaleString()+'.');
   assert.equal(requests.length,before,'the preview does not run or save another analysis');
   pick.value='';
   pick.dispatchEvent(new window.Event('change',{bubbles:true}));
   assert.equal(status.textContent,'');
  }
 },'plus');
});

const fortyJournalTrades=Array.from({length:40},(_,i)=>({
 date:new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10),currency:'USD',pl:i<20?-2:i<30?3:0
}));
test('paid Journal shows equal-sized realized outcomes with one analysis request',async()=>{
 await withPaidResult('analytics',async({document,requests})=>{
  document.getElementById('runTool').click();
  await new Promise(resolve=>setImmediate(resolve));
  const title=document.getElementById('journal-trade-windows');
  assert.equal(title?.textContent,'Latest 20 trades vs. prior 20');
  const region=title.parentElement;
  assert.deepEqual([...region.querySelectorAll('time')].map(el=>el.dateTime),['2025-01-21','2025-02-09','2025-01-01','2025-01-20']);
  assert.match(region.textContent,/10 wins · 0 losses · 10 break-even/);
  assert.match(region.textContent,/Net realized P\/L: 30 USD/);
  assert.match(region.textContent,/Net realized P\/L: -40 USD/);
  assert.deepEqual(requests.map(req=>req.action),['status','list','run']);
 },'starter',{trades:fortyJournalTrades});
});
test('paid Journal only compares counts when money is not comparable',async()=>{
 await withPaidResult('analytics',async({document})=>{
  document.getElementById('runTool').click();
  await new Promise(resolve=>setImmediate(resolve));
  const region=document.getElementById('journal-trade-windows').parentElement;
  assert.match(region.textContent,/10 wins · 0 losses · 10 break-even/);
  assert.match(region.textContent,/Net P\/L is unavailable/);
  assert.doesNotMatch(region.textContent,/Net realized P\/L:/);
 },'starter',{trades:fortyJournalTrades.map((trade,i)=>i===20?{...trade,currency:'EUR'}:trade)});
});
test('paid Journal stays compatible with older live results',async()=>{
 await withPaidResult('analytics',async({document})=>{
  document.getElementById('runTool').click();
  await new Promise(resolve=>setImmediate(resolve));
  const region=document.getElementById('journal-trade-windows').parentElement;
  assert.match(region.textContent,/not available in this response/);
  assert.equal(region.querySelector('button'),null);
  assert.doesNotMatch(region.textContent,/Net realized P\/L:/);
  assert.ok(document.querySelector('#result .metric-grid'));
 },'starter',{result:({journalTradeWindows,...result})=>result});
});

const savedRow=(id,name)=>({id,name,product:'analytics',createdAt:Date.UTC(2025,0,2),input:{},result:{trades:1}});
async function withDelayedSavedList(exercise){
 let calls=0,reply;
 const rows=[savedRow('saved-a','Weekly review'),savedRow('saved-b','Weekly review')];
 await withPaidResult('analytics',async ctx=>{
  const refresh=async()=>{
   ctx.document.getElementById('loadSaved').click();
   await new Promise(resolve=>setImmediate(resolve));
   assert.equal(typeof reply,'function');
  };
  const finish=async value=>{reply(value);await new Promise(resolve=>setImmediate(resolve));};
  await exercise({...ctx,rows,refresh,finish});
 },'starter',{list:async()=>calls++===0?rows:new Promise(resolve=>{reply=resolve;})});
}
test('paid workspace refresh retains keyboard focus during a pending list request',async()=>{
 await withDelayedSavedList(async({document,rows,refresh,finish,requests})=>{
  const button=document.getElementById('loadSaved');
  button.focus();
  await refresh();
  assert.equal(button.disabled,false);
  assert.equal(button.getAttribute('aria-disabled'),'true');
  assert.equal(document.activeElement,button);
  button.click();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(requests.filter(request=>request.action==='list').length,2,'a second activation is blocked by the existing busy guard');
  await finish([rows[1],rows[0]]);
  assert.equal(button.hasAttribute('aria-disabled'),false);
  assert.equal(document.activeElement,button);
  assert.equal(document.querySelectorAll('#savedItems article').length,2);
 });
});
test('paid workspace refresh does not steal focus when another control is active',async()=>{
 await withDelayedSavedList(async({document,rows,refresh,finish})=>{
  const search=document.getElementById('savedSearch');
  search.focus();
  await refresh();
  assert.equal(document.getElementById('loadSaved').disabled,true);
  await finish(rows);
  assert.equal(document.activeElement,search);
 });
});

test('paid trade-window CSV exports the reviewed summary with no new analysis, and old controls cannot replay it',async()=>{
 await withPaidResult('analytics',async({window,document,requests})=>{
  const downloads=[];
  window.HTMLAnchorElement.prototype.click=function(){downloads.push([this.getAttribute('href'),this.download]);};
  document.getElementById('runTool').click();
  await new Promise(resolve=>setImmediate(resolve));
  const button=[...document.querySelectorAll('#result button')].find(x=>x.textContent==='Download trade-window summary (.csv)');
  assert.ok(button,'a valid paid summary offers the export');
  button.click();
  assert.equal(downloads.length,1);
  const [url,name]=downloads[0];
  assert.equal(name,'fynx-journal-trade-windows.csv');
  try{
   assert.equal(await (await fetch(url)).text(),[
    'Window,First recorded date,Last recorded date,Wins,Losses,Break-even,Net realized P/L,Currency',
    'Latest 20 trades,2025-01-21,2025-02-09,10,0,10,30,USD',
    'Previous 20 trades,2025-01-01,2025-01-20,0,20,0,-40,USD',''
   ].join('\r\n'));
  }finally{URL.revokeObjectURL(url);}
  document.getElementById('runTool').click();
  await new Promise(resolve=>setImmediate(resolve));
  button.click();
  assert.equal(downloads.length,1,'an old result cannot be downloaded after rerunning');
  assert.deepEqual(requests.map(r=>r.action),['status','list','run','run']);
 },'starter',{trades:fortyJournalTrades});
});

test('trade-window CSV leaves amounts and currency blank when windows are incomparable',async()=>{
 await withPaidResult('analytics',async({window,document})=>{
  let url;
  window.HTMLAnchorElement.prototype.click=function(){url=this.href;};
  document.getElementById('runTool').click();
  await new Promise(resolve=>setImmediate(resolve));
  const button=[...document.querySelectorAll('#result button')].find(x=>x.textContent==='Download trade-window summary (.csv)');
  assert.ok(button);
  button.click();
  try{
   const rows=(await (await fetch(url)).text()).trimEnd().split('\r\n');
   assert.equal(rows[1],'Latest 20 trades,2025-01-21,2025-02-09,10,0,10,,');
   assert.equal(rows[2],'Previous 20 trades,2025-01-01,2025-01-20,0,20,0,,');
  }finally{URL.revokeObjectURL(url);}
 },'starter',{trades:fortyJournalTrades.map((trade,i)=>i===20?{...trade,currency:'EUR'}:trade)});
});

test('paid trade-window CSV is absent when the comparison cannot be verified',async()=>{
 await withPaidResult('analytics',async({document})=>{
  document.getElementById('runTool').click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(document.getElementById('result').textContent,/needs 40 trades/);
  assert.doesNotMatch(document.getElementById('result').textContent,/Download trade-window summary/);
 });
});

test('paid Simulator reports the zero-expectancy win rate and margin for current and saved assumptions', async () => {
  const input={balance:10000,riskPct:1,winRate:40,rewardRisk:1.5,trades:50};
  const saved={id:'fixture-break-even',name:'Saved scenario',product:'simulation',input,
    result:run('simulation',input),createdAt:1764800000000};
  await withPaidResult('simulation', async ({window,document,requests}) => {
    const settle=()=>new Promise(resolve=>setImmediate(resolve));
    const benchmark=()=>document.querySelector('.simulation-win-rate');
    const change=(key,value)=>{
      const field=document.getElementById('tool-'+key);field.value=String(value);
      field.dispatchEvent(new window.Event('input',{bubbles:true}));
    };
    const runCurrent=async()=>{document.getElementById('runTool').click();await settle();};
    document.getElementById('workbench').scrollIntoView=()=>{};
    const open=[...document.querySelectorAll('#savedItems button')].find(b=>b.getAttribute('aria-label')?.startsWith('Open Saved scenario'));
    assert.ok(open,'the saved fixture is available');
    open.click();
    assert.match(benchmark()?.textContent,/Saved result: 40% assumed vs 40% break-even; at break-even\./);
    assert.deepEqual(requests.map(r=>r.action),['status','list']);
    [...document.querySelectorAll('.simulation-compare button')].find(b=>b.textContent==='Pin saved result as baseline').click();
    change('winRate',40);
    change('rewardRisk',2);
    assert.equal(benchmark(),null,'editing inputs removes the old number');
    await runCurrent();
    const changed=()=>[...document.querySelectorAll('[aria-label="Changed simulation inputs"] li')].map(li=>li.textContent);
    assert.deepEqual(changed(),['Reward/risk: 1.5 → 2']);
    assert.match(benchmark().textContent,/Latest run: 40% assumed vs 33\.33% break-even; 6\.67 percentage points above\./);
    assert.match(benchmark().textContent,/Baseline: 40% assumed vs 40% break-even; at break-even\./);
    assert.match(benchmark().textContent,/excludes fees and slippage/);
    assert.match(benchmark().textContent,/not the chance of a profitable account/);
    change('winRate',0);
    await runCurrent();
    assert.deepEqual(changed(),['Win rate: 40% → 0%','Reward/risk: 1.5 → 2']);
    assert.match(benchmark().textContent,/0% assumed vs 33\.33% break-even; 33\.33 percentage points below/);
    change('winRate',100);
    await runCurrent();
    assert.match(benchmark().textContent,/100% assumed vs 33\.33% break-even; 66\.67 percentage points above/);
    change('winRate',33.3334);
    await runCurrent();
    assert.match(benchmark().textContent,/less than 0\.01 percentage points above/);
    change('rewardRisk',1.5);
    change('winRate',40.00001);
    await runCurrent();
    assert.deepEqual(changed(),['Win rate: 40% → 40.00001%']);
    change('winRate',40);
    assert.equal(document.querySelector('[aria-label="Changed simulation inputs"]'),null);
    await runCurrent();
    assert.deepEqual(changed(),[]);
    assert.match(document.querySelector('.simulation-compare').textContent,/All five recorded inputs match.*different model version/);
    assert.deepEqual(requests.map(r=>r.action),['status','list','run','run','run','run','run','run']);
  }, 'pro', {list:()=>[saved]});
});

test('paid scenario and stress disclosures have larger native targets only in their results', async () => {
  for (const [tool, tier, selector, label] of [
    ['scenarios', 'starter', '.scenario-cost-preview', 'Preview trading costs'],
    ['portfolio', 'plus', '.portfolio-drivers', 'Inspect stress drivers by symbol']
  ]) {
    await withPaidResult(tool, async ({window, document, lastRequest}) => {
      document.getElementById('runTool').click();
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(lastRequest()?.product, tool);
      const summary = document.querySelector('#workbench #result ' + selector + ' > summary');
      assert.ok(summary, 'native paid disclosure is rendered');
      assert.equal(summary.parentElement.tagName, 'DETAILS');
      assert.equal(summary.textContent, label);
      assert.equal(window.getComputedStyle(summary).minHeight, '44px');
      assert.equal(window.getComputedStyle(summary).cursor, 'pointer');
      const unrelated = document.createElement('details');
      unrelated.className = selector.slice(1);
      unrelated.append(document.createElement('summary'));
      document.body.append(unrelated);
      assert.notEqual(window.getComputedStyle(unrelated.firstElementChild).minHeight, '44px');
      assert.notEqual(window.getComputedStyle(unrelated.firstElementChild).cursor, 'pointer');
    }, tier);
  }
});

const recurrenceSelector='[data-saved-watchlist-recurrence]';
const recurrenceItem=(id, age, symbols, extra={})=>({
  id, name:id, product:'watchlist', createdAt:Date.UTC(2026, 0, 20)-86400000*age,
  result:{symbols}, ...extra
});
test('paid saved-watchlist summary counts repeated symbols across the most recent five eligible saves', async () => {
  const item=recurrenceItem;
  const items=[item('sixth',6,['TSLA']),item('b',2,['MSFT','AAPL']),item('a',1,[' msft ','MSFT','AAPL']),
    item('c',3,['MSFT']),item('d',4,['AAPL']),item('e',5,['TSLA']),
    item('locked',0,['META'],{locked:true}),item('duplicate',0,['META']),item('duplicate',0,['META']),
    item('undated',0,['META'],{createdAt:undefined}),item('future',0,['META'],{createdAt:Date.UTC(2099,0,1)})];
  await withPaidResult('watchlist', ({document,requests})=>{
    const panel=document.querySelector(recurrenceSelector);
    assert.deepEqual([...panel.querySelectorAll('li')].map(x=>x.textContent),['AAPL: 3 of 5 saves','MSFT: 3 of 5 saves']);
    assert.match(panel.textContent,/not live prices/);
    assert.deepEqual([...panel.querySelectorAll('time')].map(x=>x.dateTime.slice(0,10)),['2026-01-15','2026-01-19']);
    assert.ok(document.querySelector('[data-saved-watchlist-compare]'),'existing pair comparison stays available');
    assert.deepEqual(requests.map(x=>x.action),['status','list']);
  },'starter',{list:()=>items});
});
test('watchlist summary distinguishes no repeats, too few eligible saves, and a tied cutoff', async ()=>{
  const item=recurrenceItem, inspect=async (items, check)=>withPaidResult('watchlist',({document})=>check(document.querySelector(recurrenceSelector)),'starter',{list:()=>items});
  const items=Array.from({length:5},(_,i)=>item('save'+i,i,['SYMBOL'+i]));
  await inspect(items,p=>assert.match(p.textContent,/No symbol appears/));
  await inspect(items.slice(0,2),p=>assert.equal(p,null));
  await inspect([...items,item('tie',4,['OTHER'])],p=>{
    assert.match(p.textContent,/share the timestamp/);
    assert.equal(p.querySelector('ul'),null);
  });
});

test('compares only eligible saved Journal snapshots and never runs a new analysis',async()=>{
 const mk=(id,trades,winRate,netPL,unit,extras={})=>({id,name:id,product:'analytics',createdAt:Date.UTC(2026,0,20),result:{trades,winRate,netPL,journalCurrency:{unit}},...extras});
 const items=[mk('First',20,55,100,'USD'),mk('Second',24,62.5,155,'USD'),mk('EUR',10,50,40,'EUR'),mk('Empty',0,0,0,'USD'),
  mk('Tiny',21,55.001,100.001,'USD'),mk('Duplicate',1,100,99,'USD'),mk('Duplicate',1,100,99,'USD',{locked:true}),
  mk('Locked',1,100,99,'USD',{locked:true}),mk('Future',1,100,99,'USD',{createdAt:Date.UTC(2099,0,1)}),mk('Invalid',-1,100,99,'USD')];
 await withPaidResult('analytics',({document,window,requests})=>{
  const panel=document.querySelector('[data-saved-journal-compare]'),[a,b]=panel.querySelectorAll('select');
  assert.deepEqual([...a.options].map(x=>x.value),['','First','Second','EUR','Empty','Tiny']);
  function pick(first,second){a.value=first;b.value=second;b.dispatchEvent(new window.Event('change'));return panel.querySelector('ul').textContent;}
  assert.match(pick('First','Second'),/\+4.*\+7\.5 percentage points.*\+55 USD/);
  assert.match(pick('Second','First'),/−4.*−7\.5 percentage points.*−55 USD/);
  assert.match(pick('First','EUR'),/same verified currency/);
  assert.match(pick('First','Empty'),/Win rate change unavailable/);
  assert.match(pick('First','Tiny'),/\+<0\.01 percentage points/);
  assert.equal(pick('First','First'),'');
  assert.deepEqual(requests.map(x=>x.action),['status','list']);
 },'starter',{list:()=>items});
});

test('Journal comparison exports only the chosen summaries and never runs a new analysis',async()=>{
 const files=[];
 class FixtureURL extends URL {
  static createObjectURL(blob){files.push(blob); return 'blob:test';}
  static revokeObjectURL(){}
 }
 const date=Date.UTC(2026,0,20),make=(id,name,trades,winRate,netPL,unit)=>({id,name,product:'analytics',
  createdAt:date,result:{trades,winRate,netPL,journalCurrency:{unit}}});
 const items=[make('a','=Private, first',10,20,5,'USD'),make('b','Private second',20,35,9,'USD'),make('c','Private third',25,40,12,'EUR')];
 await withPaidResult('analytics',async({document,window,requests})=>{
  const panel=document.querySelector('[data-saved-journal-compare]'),[a,b]=panel.querySelectorAll('select');
  const button=[...panel.querySelectorAll('button')].find(el=>el.textContent.includes('Download Journal comparison'));
  assert.ok(button);assert.equal(button.hidden,true);
  panel.open=true;window.HTMLAnchorElement.prototype.click=()=>{};
  const choose=second=>{a.value='a';b.value=second;b.dispatchEvent(new window.Event('change'));};
  choose('b');button.click();assert.equal(files.length,1);
  const csv=await files[0].text();
  assert.match(csv,/First,2026-01-20T00:00:00.000Z,10,20,5,USD,/);
  assert.match(csv,/Second,2026-01-20T00:00:00.000Z,20,35,9,USD,/);
  assert.doesNotMatch(csv,/Private/);
  choose('c');button.click();assert.match(await files[1].text(),/Second,2026-01-20T00:00:00.000Z,25,40,,,Saved snapshot/);
  choose('a');assert.equal(button.hidden,true);button.click();
  choose('b');panel.open=false;button.click();
  panel.open=true;panel.remove();button.click();
  assert.equal(files.length,2);assert.deepEqual(requests.map(x=>x.action),['status','list']);
 },'starter',{list:()=>items,URL:FixtureURL});
});

test('stress comparison returns focus when refresh fails or an account switches',async()=>{
 const items=['a','b','c'].map((id,i)=>{
  const input={balance:10000,shock:i===2?2:1,positions:[{symbol:'AAPL',value:2500}]};
  return {id,name:id,product:'portfolio',createdAt:Date.UTC(2026,0,20),input,result:run('portfolio',input,[])};
 });
 let fail=false;
 await withPaidResult('portfolio',async({document,window,requests,changeAuth})=>{
  const find=()=>document.querySelector('[data-saved-portfolio-stress-compare]');
  const heading=document.querySelector('.saved h2');
  const choose=()=>{
   const panel=find();panel.open=true;
   const [a,b]=panel.querySelectorAll('select'),button=panel.querySelector('button');
   a.value='a';b.value='b';b.dispatchEvent(new window.Event('change'));
   return {panel,b,button};
  };
  const first=choose();
  first.button.focus();
  first.b.dispatchEvent(new window.Event('change'));
  assert.equal(document.activeElement,first.button);
  first.b.value='c';first.b.dispatchEvent(new window.Event('change'));
  assert.equal(document.activeElement,first.b);
  assert.equal(first.button.parentElement.hidden,true);
  fail=true;await document.getElementById('loadSaved').onclick();
  assert.equal(find(),null);
  assert.equal(document.activeElement,heading);
  fail=false;await document.getElementById('loadSaved').onclick();
  const second=choose();second.button.focus();
  await changeAuth('synthetic-alt');
  assert.equal(second.panel.isConnected,false);
  assert.equal(document.activeElement,heading);
  assert.equal(find().querySelector('select').value,'');
  const refresh=document.getElementById('loadSaved');refresh.focus();
  await changeAuth(null);
  assert.equal(document.activeElement,refresh);
  assert.equal(find(),null);
  assert.ok(requests.every(req=>['status','list'].includes(req.action)));
 },'plus',{list:()=>{if(fail)throw Error('Synthetic list failure');return items;}});
});

test('signing out restores focus if the saved Journal comparison owned it',async()=>{
 const items=['a','b'].map((id,i)=>({id,name:id,product:'analytics',createdAt:Date.UTC(2026,0,20),result:{trades:i+10,winRate:50,netPL:5,journalCurrency:{unit:'USD'}}}));
 await withPaidResult('analytics',async({document,changeAuth})=>{
  const panel=document.querySelector('[data-saved-journal-compare]');
  panel.open=true;
  const select=panel.querySelector('select');select.focus();
  assert.equal(document.activeElement,select);
  await changeAuth(null);
  assert.equal(panel.isConnected,false);
  assert.equal(document.activeElement,document.querySelector('.saved h2'));
 },'starter',{list:()=>items});
});
