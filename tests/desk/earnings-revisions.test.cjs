'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {JSDOM} = require('jsdom');
const {fetchEarnings} = require('../../scripts/refresh-terminal-markets.cjs');
const {forecasts} = require('../../scripts/stock-list-snapshots.cjs');
const {revisionSeries} = require('../../assets/js/desk/stock-lists-core.js');
const read = file => readFileSync(join(__dirname,'../..',file),'utf8');

const event = {symbol:'EX',date:'2027-01-06',fiscalQuarter:'Nov/2026',epsForecast:0.25,estimates:3};
const sample = (hour, events, previous) => forecasts({
  generatedAt:new Date(Date.UTC(2026,11,28,hour)).toISOString(),events
},previous);
const legacy = {asOf:'2026-12-27T22:00:00.000Z',rows:[
  {...event,initial:0.25,epsForecast:0.20,firstSeen:'2026-12-27T10:00:00.000Z'}
]};

test('Nasdaq accounting losses, zeroes, and missing values remain distinct and each issuer has one coverage bucket', async () => {
  const when = Date.parse('2026-12-29T05:00:00Z');
  const row = {symbol:'BIG',marketCap:'$5,000,000,000',fiscalQuarterEnding:'Nov/2026',epsForecast:'($0.18)',lastYearEPS:'($0.10)',noOfEsts:'2'};
  const doc = await fetchEarnings(when,async url=>({data:{rows:url.endsWith('2026-12-29') ? [
    row, {...row,symbol:'ZERO',marketCap:'$10,000,000',epsForecast:0}, {...row,symbol:'LOSS',marketCap:'$100',epsForecast:'($0.25)'},
    {...row,symbol:'NONE',epsForecast:'N/A'}, {...row,symbol:'BAD',marketCap:'$500',epsForecast:'$'}
  ]:[]}}));
  assert.deepEqual(doc.events.map(e=>[e.symbol,e.epsForecast,e.lastYearEPS]),[['BIG',-0.18,-0.1],['NONE',null,-0.1]]);
  assert.deepEqual(doc.otherForecasts.map(e=>[e.symbol,e.epsForecast]),[['ZERO',0],['LOSS',-0.25]]);
  const feed = forecasts({...doc,generatedAt:new Date(when).toISOString()});
  assert.equal(feed.rows.length,3);
  assert.equal(feed.expanded,true);
});

test('legacy endpoints upgrade without imputing analyst counts, missing dates, repeated observations or changed quarters', () => {
  const missed = sample(0,[],legacy);
  const first = sample(1,[event,event],missed);
  assert.equal(first.rows.length,1);
  assert.deepEqual(first.rows[0].observations,[
    [legacy.rows[0].firstSeen,0.25,null,null],
    [legacy.asOf,0.2,3,event.date],
    [first.asOf,0.25,3,event.date]
  ]);
  const unchanged = sample(1,[event],first);
  assert.deepEqual(unchanged,first);
  assert.throws(()=>sample(0,[event],first), /No new/);
  assert.deepEqual(sample(2,[event,{...event,epsForecast:0}],first).rows,[]);
  const newPeriod = sample(2,[{...event,fiscalQuarter:'Dec/2026'}],first);
  assert.equal(newPeriod.rows[0].observations.length,1);
  assert.equal(newPeriod.pending[0].observations.length,3);
});

test('retention bounds each series but keeps its starting EPS without adding observations during gaps', () => {
  let current;
  for (let h=0; h<70; h++) current=sample(h,h%4===0 ? [] : [event],current);
  const row = current.rows[0];
  const series = revisionSeries(row,current.asOf);
  assert.equal(series.length,48);
  assert.equal(series[0][0],row.firstSeen);
  assert.equal(series.at(-1)[0],current.asOf);
  assert.equal(series.some(([at])=>new Date(at).getUTCHours()%4===0),false);
});

function mount(t,path,query='') {
  const dom = new JSDOM(read(path+'.html'),{runScripts:'outside-only',url:'https://fynxnews.com/'+path+query});
  t.after(()=>dom.window.close());
  const w=dom.window, run=file=>w.eval(read('assets/js/desk/'+file+'.js'));
  run('common');
  return {w,run,get:s=>w.document.querySelector(s),all:s=>[...w.document.querySelectorAll(s)]};
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('a revisions deep link selects exactly one ticker, exports source-dated observations, and resets safely', async t => {
  const {w,run,get,all}=mount(t,'markets/stock-lists','?list=revisions&symbol=EX');
  const rows=[['EX','Example',1],['EXA','Another example',1]];
  const feed=sample(1,[event,{...event,symbol:'EXA'}],legacy);
  w.FynxDesk.snapshot=async (_,file)=>file==='scanner.json' ? {stocks:{rows,asOf:feed.asOf}} : {lists:{revisions:feed}};
  w.FynxDesk.getJSON=async()=>({});
  let csv;
  w.FynxDesk.download=(_,data)=>{csv=data;};
  for(const script of ['discovery-core','discovery','stock-lists-core','stock-lists']) run(script);
  await settle();
  assert.equal(all('.md-detail tbody tr').length,3);
  assert.match(get('.md-detail h3').textContent,/^EX · Nov\/2026/);
  assert.equal(all('#desk-tool button.md-ticker').length,1);
  assert.equal(get('.md-detail a').getAttribute('href'),'/earnings?symbol=EX');
  all('.md-detail button').find(b=>b.textContent==='Export history').click();
  assert.match(csv,/EX,Nov\/2026,2026-12-28T01:00:00.000Z,0.25,0.05,3,2027-01-06,Nasdaq earnings calendar/);
  assert.match(csv,/EX,Nov\/2026,2026-12-27T10:00:00.000Z,0.25,,,,Nasdaq earnings calendar/);
  get('#desk-tool>.md-tools button').click();
  assert.equal(w.location.search,'?list=revisions');
  assert.equal(all('#desk-tool button.md-ticker').length,2);
  get('[aria-label="View EPS history for EXA"]').click();
  assert.equal(all('.md-detail tbody tr').length,1);
  assert.equal(get('.md-detail tbody tr td:nth-child(3)').textContent,'—');
});

test('earnings coverage and ticker links preserve reported facts separately from upcoming forecasts',async t=>{
  const {w,run,get,all}=mount(t,'earnings','?symbol=EX');
  const day = new Date(Date.now()+86400000).toISOString().slice(0,10);
  const upcoming = {...event,date:day,marketCap:1000,epsForecast:-0.25,name:'Example'};
  w.FynxDesk.snapshot=async()=>({generatedAt:new Date().toISOString(),from:day,to:day,
    events:[{...upcoming,symbol:'BIG',marketCap:1e10,epsForecast:null}],otherForecasts:[upcoming]});
  w.FynxDesk.research=async qs=>qs.includes('directory') ? {companies:[{symbol:'EX',cik:1}]} :
    {source:'SEC EDGAR', releases:[{accession:'0000000001-26-000001',filed:'2026-10-10',acceptedET:'16:30',session:'after close',eps:{basis:'basic',quarterEnd:'2026-09-30',eps:0.32}}]};
  run('earnings');
  await settle();
  assert.equal(all('#earnings-calendar tbody tr').length,2);
  assert.match(get('#earnings-company').textContent,/\$0\.32 basic/);
  assert.match(get('#earnings-company').textContent,/16:30, after close/);
  const scope=get('#earnings-scope');
  scope.value='forecast';scope.dispatchEvent(new w.Event('change'));
  assert.equal(all('#earnings-calendar tbody tr').length,1);
  assert.match(get('#earnings-calendar').textContent,/−\$0\.25/);
  assert.equal(get('#earnings-calendar a').getAttribute('href'),'/markets/stock-lists?list=revisions&symbol=EX');
  scope.value='large';scope.dispatchEvent(new w.Event('change'));
  assert.equal(get('#earnings-calendar tbody button').textContent,'BIG');
  assert.equal(get('#earnings-calendar a'),null);
});
