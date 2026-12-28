'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {JSDOM} = require('jsdom');
const {etfTime} = require('../../scripts/refresh-scanner.cjs');
const {fetchEarnings,buildPulse} = require('../../scripts/refresh-terminal-markets.cjs');
const {sources,snapshotStamp} = require('../../assets/js/desk/investing-core.js');
const read = file => readFileSync(join(__dirname,'../..',file),'utf8');
const settle = () => new Promise(resolve=>setImmediate(resolve));
const now = Date.parse('2026-12-29T01:05:00Z');
const current = new Date(now).toISOString();
const prior = '2026-12-24T21:59:00.000Z';
function mount(t,file,hash='') {
  const dom = new JSDOM(read(file+'.html'),{runScripts:'outside-only',url:'https://fynxnews.com/'+file+hash});
  const w=dom.window;
  t.after(()=>w.close());
  w.AbortSignal = AbortSignal;
  w.Date.now = ()=>now;
  const run = name=>w.eval(read('assets/js/desk/'+name+'.js'));
  run('common');
  return {w,run,get:s=>w.document.querySelector(s)};
}

test('Nasdaq ETF timestamps respect exchange daylight saving time and reject missing or impossible dates',()=>{
  assert.equal(etfTime('12/24/2026 4:59:00 PM'),prior);
  assert.equal(etfTime('07/06/2026 4:59:00 PM'),'2026-07-06T20:59:00.000Z');
  assert.equal(etfTime('07/06/2026 12:00:00 AM'),'2026-07-06T04:00:00.000Z');
  for (const value of [null, '', '07/39/2026 4:59:00 PM', '03/08/2026 2:15:00 AM']) assert.throws(()=>etfTime(value));
});
test('A quote retained individually or on a full outage stays stale in the pulse',()=>{
  const q={'^GSPC':{price:22,asOf:prior,status:'stale'},'^IXIC':{price:24,asOf:current}};
  assert.deepEqual(buildPulse(q).map(r=>r.stale),[true,false]);
  assert.deepEqual(buildPulse(q,true).map(r=>[r.stale,r.asOf]),[[true,prior],[true,current]]);
});
test('Earnings start on New York day, separate partial outages and keep all returned dates',async t=>{
  t.mock.method(console,'warn',()=>{});
  const calendar = await fetchEarnings(now,async url=>{
    const date = new URL(url).searchParams.get('date');
    if (date==='2026-12-29') throw Error('Network unavailable');
    if (date==='2026-12-30') return {data:null};
    if (date==='2026-12-31') return {data:{rows:[]}};
    return {data:{rows:Array.from({length:61},(_,i)=>({symbol:'A'+i,marketCap:'$6,000,000,000'}))}};
  });
  assert.equal(calendar.from,'2026-12-28');
  assert.deepEqual(calendar.missingDays,['2026-12-29','2026-12-30']);
  assert.equal(calendar.events.length,305);
  assert.equal(calendar.events.at(-1).date,calendar.to);
  await assert.rejects(fetchEarnings(now,async()=>({data:{}})),/unavailable/);
});
test('Investment screens label only the relevant quote clocks and distinguish retained snapshots',()=>{
  const iso = new Date().toISOString();
  const scan = {stocks:{asOf:iso},etfs:{asOf:iso,stale:true}};
  const a = sources(scan,{generatedAt:iso},null,[{fund:true}]);
  assert.match(a,/ETFs as of .*older snapshot/);
  assert.doesNotMatch(a,/stocks|financials/);
  const b = sources(scan,{generatedAt:iso,stale:true},null,[{}, {fund:true}]);
  assert.match(b,/stocks retrieved .*financials retrieved .*older snapshot.*ETFs as of/);
  assert.match(snapshotStamp('no',false,36,now),/time unavailable/);
  assert.match(snapshotStamp(prior,false,36,now),/older snapshot/);
  assert.match(snapshotStamp(current,false,36,now-900000),/ahead/);
});

test('Fund refresh failures and CDN regressions preserve the most recent good rows and selected period',async t=>{
  const {w,run,get} = mount(t,'markets/funds','#etf-top');
  let response = {etfs:{asOf:current,rows:[['AAA','Alpha',4,3,7,[]],['BBB','Beta',4,2,8,[]]]}};
  w.FynxDesk.snapshot = async()=>response;
  run('fund-calendar-core'); run('funds'); await settle();
  const period=get('#fc-controls select');
  period.value='year'; period.dispatchEvent(new w.Event('change'));
  for (const bad of [null,{etfs:{asOf:current,rows:[]}},{etfs:{asOf:prior,rows:[['ZZZ','Old',7,5,1,[]]]}}]) {
    response = bad; get('#fc-refresh').click(); await settle();
    assert.match(get('#fc-status').textContent,/Could not refresh/);
    assert.equal(get('#fc-controls select').value,'year');
    assert.equal(get('#fc-results tbody .fc-etf a').textContent,'BBB');
    assert.equal(get('#fc-refresh').disabled,false);
  }
  response = {etfs:{asOf:current,rows:[['XXX','New',7,5,1,[]]]}};
  get('#fc-refresh').click(); await settle();
  assert.doesNotMatch(get('#fc-status').textContent,/Could not refresh/);
  assert.equal(get('#fc-results tbody .fc-etf a').textContent,'XXX');
});
test('A retained board warns even on fresh timestamps and a later fetch cannot roll quotes back',async t=>{
  const {w,run,get} = mount(t,'markets/rates-bonds');
  let data={generatedAt:current,stale:true,items:[{symbol:'^TNX',name:'Ten year',price:4.75,group:'Yields',asOf:current}]};
  w.fetch = async()=>({ok:true,json:async()=>data});
  run('board-core'); run('market-board'); await settle();
  assert.match(get('#mb-status').textContent,/older snapshot/);
  assert.match(get('#mb-tables tbody tr').textContent,/older/);
  data={...data,stale:false,generatedAt:prior,items:[{...data.items[0],price:12}]};
  get('#mb-refresh').click(); await settle();
  assert.match(get('#mb-status').textContent,/Could not update/);
  assert.match(get('#mb-tables tbody tr').textContent,/4.750%/);
});
test('Missing ETF data can be retried in the same screener mode without duplicating sectors',async t=>{
  const {w,run,get} = mount(t,'screener');
  let data = {stocks:{asOf:current,rows:[['EX','Example',12,1.2,500,9000,'Energy']]}};
  w.FynxDesk.snapshot=async branch=>branch==='terminal-data'?data:null;
  run('screener-core'); run('screener'); await settle();
  get('[data-kind="etf"]').click();
  assert.match(get('#screen-output').textContent,/ETF snapshot/);
  data.etfs={asOf:current,stale:true,rows:[['ABC','Example ETF',9,2,1,[]]]};
  get('#screen-output button').click(); await settle();
  assert.match(get('#screen-status').textContent,/1 fund matches.*older snapshot/);
  assert.equal(get('[name=sector]').options.length,2);
});
test('Expired earnings calendars do not represent past events as upcoming',async t=>{
  const {w,run,get} = mount(t,'earnings');
  w.FynxDesk.snapshot=async()=>({from:'2023-01-01',to:'2023-01-04',generatedAt:prior,events:[{date:'2023-01-03',symbol:'AAA'}]});
  run('earnings'); await settle();
  assert.match(get('#earnings-calendar').textContent,/ended/);
  assert.equal(get('#earnings-calendar tbody'),null);
  assert.match(get('#earnings-source').textContent,/Older snapshot/);
});

test('ETF-only holdings stay usable without a stock feed or invented zero dividends',async t=>{
  const {w,get,run} = mount(t,'tools/portfolio-checkup');
  w.FynxDesk.snapshot = async branch => branch === 'terminal-data'
    ? {etfs:{asOf:prior,rows:[['AAA','ETF example',12,0,1,[]]]}} : {companies:{}};
  run('investing-core'); run('investing-pages');
  get('#check-form [name=holdings]').value='AAA 10';
  get('#check-form').dispatchEvent(new w.Event('submit',{cancelable:true}));
  await settle();
  assert.match(get('#check-status').textContent,/ETFs as of .*older snapshot/);
  assert.match(get('#check-output').textContent,/No available stock yields/);
  assert.match(get('#check-output').textContent,/Company checks unavailable/);
});
