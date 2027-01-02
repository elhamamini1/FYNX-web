'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const C = require('../../assets/js/desk/credit-monitor-core.js');
const fragment = require('../../content/credit-monitor.cjs');
const source = name => readFileSync(join(__dirname,'../../assets/js/desk',name+'.js'),'utf8');
const scan = {stocks:{asOf:'2026-12-26T10:20:00Z',rows:[
  ['AAA','Alpha',1,1,1,2,'Energy'],['AAA.B','Alpha Class B',1,1,1,2,'Energy'],
  ['BBB','Beta',1,1,1,2,'Utilities'],['CCC','Gamma',1,1,1,2,'Finance'],
  ['DDD','Delta',1,1,1,2,'Energy'],['EEE','Epsilon',1,1,1,2,'Energy']
]}};
const alpha = {cik:123,year:2025,assets:[100,90],current:[40,60],currentDebts:[50,40],
  debt:[30,18],debtNow:[9],cashFlow:[-12,0]};
const financials = {unit:'USD thousands',generatedAt:'2026-12-26T17:00:00Z',companies:{
  AAA:alpha,'AAA.B':alpha,
  BBB:{cik:124,year:2026,assets:[80],current:[60],currentDebts:[30],cashFlow:[-2]},
  CCC:{...alpha,cik:125},
  DDD:{cik:126,year:2025,assets:[75,72],debt:[0,3],current:[999],currentDebts:[0]},
  EEE:{cik:127,year:2026,assets:[0],current:[40],currentDebts:[20]}
}};
const rows = C.universe(scan,financials);
test('SEC screen deduplicates by CIK and computes matched-year ratios without adding current debt',()=>{
  assert.deepEqual(rows.map(r=>r.symbol),['AAA','BBB','DDD']);
  assert.deepEqual(rows[0].tickers,['AAA','AAA.B']);
  assert.equal(rows[0].current,0.8);
  assert.equal(rows[0].currentChange,-0.7);
  assert.equal(rows[0].leverage,30);
  assert.equal(rows[0].leverageChange,10);
  assert.deepEqual(C.universe(scan,{...financials,unit:'USD'}),[]);
  assert.deepEqual(C.universe(null,financials),[]);
});
test('A company with several listings is named after the most traded one',()=>{
  const row=(symbol,name,volume)=>[symbol,name,1,1,volume,1,'Energy'];
  const lead=list=>C.universe({stocks:{rows:list}},{unit:'USD thousands',companies:Object.fromEntries(list.map(r=>[r[0],alpha]))})[0];
  const note=row('AAZ','Alpha Notes',0), common=row('ALPH','Alpha Corp',900), small=row('ALPP','Alpha Preferred',5);
  for (const list of [[note,common,small],[common,note,small],[small,note,common]]) {
    const r=lead(list);
    assert.deepEqual([r.symbol,r.name,r.tickers[0],r.tickers.length],['ALPH','Alpha Corp','ALPH',3]);
  }
});
test('Deterioration screens require both observations and distinguish missing balances from zero',()=>{
  for (const signal of ['falling','rising','both','shortfall','negative']) {
    assert.deepEqual(C.screen(rows,{signal}).map(r=>r.symbol),['AAA']);
  }
  assert.equal(rows[1].currentChange,null);
  assert.equal(rows[1].leverage,null);
  assert.equal(rows[2].current,null);
  assert.equal(rows[2].leverage,0);
  assert.equal(C.screen(rows,{search:'aaa.b'})[0].cik,123);
  assert.equal(C.screen(rows,{sector:'Energy',year:'2026'}).length,0);
  assert.deepEqual(C.screen(rows,{order:'leverageChange'}).map(r=>r.symbol),['AAA','DDD','BBB']);
});
test('Balance-sheet shocks preserve source data, validate bounds and never invent a missing liability',()=>{
  assert.deepEqual(C.stress(rows[0],25,20),{ratio:0.5,before:-10,after:-30});
  assert.equal(C.stress(rows[0],100,0).ratio,0);
  for(const cut of [null, NaN, -1, 105]) assert.equal(C.stress(rows[0],cut,0),null);
  assert.equal(C.stress(rows[2],0,0),null);
  assert.equal(rows[0].ca,40);
});
test('Loss scenarios require complete exposures, honor zero and cap PD at 100%',()=>{
  const positions = [{symbol:'A',exposure:1000,pd:10,lgd:50},{symbol:'B',exposure:2000,pd:95,lgd:20}];
  const result = C.portfolio(positions,10);
  assert.equal(result.base,430);
  assert.equal(result.stressed,500);
  assert.equal(result.items[1].adjusted,100);
  for(const field of ['pd','lgd','exposure']) {
    for(const value of [NaN,null,'',-1,Infinity]) assert.equal(C.portfolio([{...positions[0],[field]:value}],0),null);
    assert.equal(C.portfolio([{...positions[0],[field]:0}],0).base,0);
  }
  assert.equal(C.portfolio(positions,101),null);
  assert.equal(C.portfolio([],1),null);
});

async function mount(t,fail=false) {
  const dom = new JSDOM('<main class="md">'+fragment+'</main>',{runScripts:'outside-only',url:'https://fynxnews.com/research/credit-monitor'});
  t.after(()=>dom.window.close());
  const w=dom.window, doc=w.document;
  for (const script of ['common','screener-core','credit-monitor-core']) w.eval(source(script));
  let exported;
  w.FynxDesk.download = (name,text)=> {exported={name,text};};
  w.FynxDesk.snapshot = async (branch,file) => {
    if(fail) {fail=false; throw Error('Offline');}
    if(branch==='terminal-data' && file==='scanner.json') return scan;
    if(branch==='investing-data' && file==='quality.json') return financials;
    throw Error('Unexpected endpoint');
  };
  w.eval(source('credit-monitor'));
  await new Promise(resolve=>setImmediate(resolve));
  const find = selector => doc.querySelector(selector);
  function enter(selector,val) {
    const node=find(selector);
    node.value=val;
    node.dispatchEvent(new w.Event(node.tagName==='SELECT'?'change':'input'));
  }
  return {w,find,enter,getExport:()=>exported};
}
test('Browser filters, compares and exports only selected issuers, keeps risk inputs private and clears on removal',async t=>{
  const {w,find,enter,getExport} = await mount(t);
  assert.equal(find('#cm-work').hidden,false);
  enter('#cm-signal','both');
  assert.equal(find('#cm-list tbody').rows.length,1);
  find('#cm-export').click();
  assert.match(getExport().text,/AAA.B/);
  assert.doesNotMatch(getExport().text,/Beta/);
  find('[data-cik="123"]').click();
  find('#cm-reset').click();
  find('[data-cik="124"]').click();
  find('[data-cm-mode="compare"]').click();
  enter('#cm-cut','25');enter('#cm-rise','20');
  assert.match(find('#cm-analysis').textContent,/0.50×/);
  find('#cm-save-stress').click();
  assert.match(getExport().text,/25,20,0.5,-10,-30/);
  enter('#cm-cut','-1');
  assert.equal(find('#cm-save-stress').disabled,true);
  find('[data-cm-mode="loss"]').click();
  for(const sym of ['AAA','BBB']) {
    enter('[aria-label="'+sym+' Exposure (USD)"]','1000');
    enter('[aria-label="'+sym+' One-year PD (%)"]','10');
  }
  enter('[aria-label="AAA LGD (%)"]','50');
  assert.equal(find('#cm-save-loss').disabled,true);
  enter('[aria-label="BBB LGD (%)"]','50');
  enter('#cm-shock','5');
  assert.match(find('#cm-totals').textContent,/\$150.00/);
  find('#cm-save-loss').click();
  assert.match(getExport().text,/AAA,1000,10,5,15,50,50,75/);
  find('#cm-basket button').click();
  assert.doesNotMatch(find('#cm-inputs').textContent,/Alpha/);
  find('[data-cm-mode="screen"]').click();
  find('[data-cik="123"]').click();
  find('[data-cm-mode="loss"]').click();
  assert.equal(find('[aria-label="AAA Exposure (USD)"]').value,'');
  assert.equal(find('[aria-label="BBB Exposure (USD)"]').value,'1000');
  assert.equal(w.location.search,'');
  assert.equal(w.localStorage.length,0);
});
test('Missing sources produce a retry state and no simulated company data',async t=>{
  const {find} = await mount(t,true);
  assert.equal(find('#cm-work').hidden,true);
  assert.equal(find('#cm-retry').hidden,false);
  assert.equal(find('#cm-list tbody'),null);
  find('#cm-retry').click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(find('#cm-work').hidden,false);
  assert.equal(find('#cm-list tbody').rows.length,3);
});
test('Memo uses selected issuer frame years, source dates, stress observations and explicit missing values',()=>{
  const opts = {cut:55,rise:5,stamps:[financials.generatedAt,scan.stocks.asOf],notes:new Map([[123,'Review interest expense.']]),created:'2026-12-28T20:00:00Z'};
  const memo = C.memo(rows,opts);
  assert.match(memo,/SEC frames retrieved 2026-12-26T17:00:00.000Z/);
  assert.match(memo,/Nasdaq listings retrieved 2026-12-26T10:20:00.000Z/);
  assert.match(memo,/SEC frame 2025 compared with 2024/);
  assert.match(memo,/SEC frame 2026 compared with 2025/);
  assert.match(memo,/CIK=123/);
  assert.match(memo,/Review interest expense/);
  assert.match(memo,/Annual operating cash flow turned negative/);
  assert.match(memo,/Working capital turns negative under this shock/);
  assert.match(memo,/Long-term debt \/ assets  unavailable/);
  assert.match(memo,/Insufficient current assets or liability data/);
  assert.doesNotMatch(memo,/undefined|NaN|Infinity/);
  assert.equal(C.memo(rows,{...opts,cut:NaN}),'');
  assert.equal(C.memo([],opts),'');
});
test('Memo preview, local text download, issuer isolation and private note cleanup',async t=>{
  const {w,find,enter,getExport} = await mount(t);
  find('[data-cik="123"]').click();
  find('[data-cik="124"]').click();
  find('[data-cm-mode="compare"]').click();
  find('#cm-memo summary').click();
  enter('[aria-label="AAA analyst notes"]','<em>Alpha</em> review');
  enter('[aria-label="BBB analyst notes"]','Beta trend');
  enter('#cm-cut','25');
  enter('#cm-rise','20');
  assert.equal(find('#cm-draft em'),null);
  assert.match(find('#cm-draft').textContent,/Stressed ratio  0.5×/);
  find('#cm-save-memo').click();
  assert.equal(getExport().name,'fynx-credit-memo.txt');
  assert.match(getExport().text,/<em>Alpha<\/em> review/);
  assert.match(getExport().text,/Beta trend/);
  assert.doesNotMatch(getExport().text,/Delta/);
  enter('#cm-cut','-5');
  assert.equal(find('#cm-save-memo').disabled,true);
  find('#cm-restore').click();
  assert.equal(find('#cm-save-memo').disabled,false);
  find('[data-cm-mode="screen"]').click();
  assert.equal(find('#cm-draft').textContent,'');
  find('[data-cik="123"]').click();
  find('[data-cik="123"]').click();
  find('[data-cm-mode="compare"]').click();
  assert.equal(find('[aria-label="AAA analyst notes"]').value,'');
  assert.equal(find('[aria-label="BBB analyst notes"]').value,'Beta trend');
  find('#cm-clear-memo').click();
  assert.doesNotMatch(find('#cm-draft').textContent,/Beta trend/);
  enter('[aria-label="BBB analyst notes"]','Private notes');
  w.dispatchEvent(new w.Event('pagehide'));
  assert.equal(find('[aria-label="BBB analyst notes"]').value,'');
  assert.doesNotMatch(find('#cm-draft').textContent,/Private notes/);
  assert.equal(w.localStorage.length+w.sessionStorage.length,0);
  assert.equal(w.location.search,'');
});
