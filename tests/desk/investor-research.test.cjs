'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path');
const {JSDOM}=require('jsdom');
const C=require('../../assets/js/desk/discovery-core.js');
const S=require('../../assets/js/desk/screener-core.js');
const F=require('../../assets/js/desk/fund-calendar-core.js');
const I=require('../../assets/js/desk/index-lab-core.js');
const R=require('../../assets/js/research/core.js');
const P=require('../../assets/js/terminal/prodesk-core.js');
const metrics=Object.fromEntries(C.peerMetrics(R).map(m=>[m.id,m]));
const source=p=>fs.readFileSync(path.join(__dirname,'../..',p),'utf8');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs. '+b);
const settle=()=>new Promise(r=>setImmediate(r));

test('public peer charts work without the gated Terminal bundle',()=>{
  assert.doesNotMatch(source('assets/js/desk/equities.js'),/import\(['"][^'"]*terminal\/|FynxProDesk/);
  const publicMetrics=C.peerMetrics(R);
  for(const id of ['margin','operatingMargin','freeMargin'])assert.ok(publicMetrics.some(m=>m.id===id));
});

function issuer(symbol,cik,month,values){
  const report={cik,periods:[],annual:{}};
  values.forEach(([revenue,income,operatingCash,capex],i)=>{
    const year=2019+i, end=year+'-'+month+'-30', start=(year-1)+'-'+month+'-30';
    const fact=(id,value)=>{
      const m=R.metrics.find(m=>m.id===id);
      return {value,unit:m.unit,tag:m.tags[0],start,end,filed:year+'-12-01',accession:'0001234567-21-000012'};
    };
    report.annual[end]={revenue:fact('revenue',revenue),income:fact('income',income),operatingCash:fact('operatingCash',operatingCash),capex:fact('capex',capex)};
    report.periods.unshift(end);
  });
  return {symbol,report};
}
test('Shared fiscal years keep issuer-specific ends and original inputs, including growth and indexing',()=>{
  const a=issuer('AA',1,'06',[[100,20,25,5],[120,36,30,10],[150,30,40,10]]);
  const b=issuer('BB',2,'09',[[50,5,20,5],[75,9,30,5],[90,9,40,5]]);
  const indexed=C.peerSeries(R,[a,b],metrics.revenue,'index');
  assert.deepEqual(indexed.lines[0].data,[['2019',100],['2020',120],['2021',150]]);
  assert.equal(indexed.lines[1].data.at(-1)[1],180);
  assert.deepEqual(indexed.rows.slice(0,2).map(r=>r.date),['2021-06-30','2021-09-30']);
  assert.equal(indexed.stats[0].n,3);
  const change=C.peerSeries(R,[a,b],metrics.revenue,'growth');
  near(change.lines[0].data[0][1],20);
  assert.equal(change.rows[0].items.length,2);
  const margin=C.peerSeries(R,[a,b],metrics.margin,'growth');
  assert.equal(margin.unit,'pp');
  near(margin.lines[0].data[1][1],-10);
  assert.equal(margin.rows[0].items.length,4);
  const free=C.peerSeries(R,[a,b],metrics.freeMargin,'level');
  near(free.rows[0].value,20);
  assert.equal(free.rows[0].items.length,3);
  assert.deepEqual(C.peerSeries(R,[a],metrics.freeCash,'level').lines[0].data.map(d=>d[1]),[20,20,30]);
});

test('Annual comparisons reject unmatched durations, unit changes, invalid accession, missing years and losses as denominators',()=>{
  const a=issuer('AA',1,'06',[[100,1,25,5],[110,20,30,10],[120,30,40,10]]);
  const records=a.report.annual, last=records['2021-06-30'];
  last.income.start='2020-07-01';
  assert.equal(C.peerHistory(R,a.report,metrics.margin).size,2);
  last.capex.value=-10;
  assert.equal(C.peerHistory(R,a.report,metrics.freeCash).size,2);
  last.revenue.unit='EUR';
  assert.equal(C.peerHistory(R,a.report,metrics.revenue).size,2);
  last.revenue.unit='USD';
  last.revenue.tag='SalesRevenueNet';
  assert.equal(C.peerSeries(R,[a],metrics.revenue,'growth').rows.length,1);
  records['2020-06-30'].revenue.accession='../../bad';
  assert.equal(C.peerSeries(R,[a],metrics.revenue,'growth').rows.length,0);
  records['2019-06-30'].income.value=-1;
  assert.deepEqual(C.peerSeries(R,[a],metrics.income,'growth').rows.map(r=>r.year),['2021']);
  assert.equal(C.peerSeries(R,[a],metrics.income,'index').lines.length,0);
  assert.equal(C.peerHistory(R,a.report,metrics.assets).size,0);
});

test('Sector rank applies to the pre-filter universe, ties follow Terminal and absent fields remain missing',()=>{
  const rows=[null,-10,0,10,10,50,60].map((margin,i)=>({symbol:'EX'+i,margin,sector:'Tech',country:'United States'}));
  S.sectorRanks(rows);
  for(const row of rows.slice(1))near(row.marginRank,100*P.percentileRank(rows.map(r=>r.margin),row.margin));
  assert.equal(rows[0].marginRank,undefined);
  assert.equal(rows[3].marginRank,rows[4].marginRank);
  assert.deepEqual(S.filter(rows,{country:'United States',marginRankMin:70}).map(r=>r.symbol),['EX5','EX6']);
  const ratios=S.ratios({revenue:100e6,netIncome:-4e6,equity:20e6},200e6);
  assert.equal(ratios.ps,2);assert.equal(ratios.pb,10);assert.equal(ratios.earningsYield,-2);
  assert.equal(ratios.endRoe,-20);assert.equal(ratios.pe,null);assert.equal(ratios.debtM,null);
  assert.equal(S.filter([ratios],{debtMMin:0}).length,0);
});

test('Risk uses Index Lab daily returns on a complete 126-session SPY window',()=>{
  const days=Array.from({length:127},(_,i)=>new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10));
  const prices=days.map((d,i)=>[d,100+i]);
  const quote=symbol=>({symbol,group:'Equity funds',currency:'USD',history:prices});
  const assets=I.catalog(null,{quotes:{SPY:quote('SPY'),ABC:quote('ABC')}});
  const r=S.etfHistory({symbol:'ABC'},assets,I);
  near(r.beta,1);near(r.tracking,0);near(r.drawdown,0);assert.ok(r.volatility>0);
  assets.get('ABC').prices.delete(days[12]);
  assert.equal(S.etfHistory({symbol:'ABC'},assets,I).beta,undefined);
  assets.get('ABC').stale=true;
  assert.deepEqual(S.etfHistory({symbol:'ABC'},assets,I),{});
});

test('All SEC reports and position groups validate, match filing dates and preserve missing symbols',()=>{
  const index=require('../../assets/data/fund-positions/index.json'), bySymbol=F.fundIndex(index);
  const holdings=Array.from({length:10},(_,i)=>require('../../assets/data/fund-positions/'+i+'.json'));
  assert.equal(new Set(bySymbol.values()).size,Object.keys(index.reports).length);
  assert.ok(bySymbol.size>4000);
  let count=0;
  for(const r of new Set(bySymbol.values())){
    const h=F.fundPositions(holdings[+r.filing.at(-1)],r);
    if(!h.rows.length)continue;
    count++;
    assert.ok(h.rows.length<=10&&h.count>=h.rows.length);
    assert.ok(h.rows.every((v,i)=>!i||h.rows[i-1].weight>=v.weight));
    assert.ok(r.date<=r.filed);
  }
  assert.equal(count,holdings.reduce((n,h)=>n+Object.keys(h.reports).length,0));
  if(index.period==='Q3 2026'){
    const v=bySymbol.get('VOO');
    assert.equal(v.filing,bySymbol.get('VFIAX').filing);
    assert.equal(v.date,'2026-06-30');
    const h=F.fundPositions(holdings[3],v);
    assert.equal(h.rows[0].symbol,null);
    assert.equal(h.rows[0].name,'NVIDIA CORP');
    assert.equal(h.rows[0].weight,7.51423725);
    assert.equal(bySymbol.has('SPY'),false);
    assert.throws(()=>F.fundPositions({...holdings[3],period:'Q1 2026'},v));
  }
  assert.equal(F.filingURL(20,'../../bad'),null);
});

test('Screen selections round-trip locally, hand off to Compare and safely export all rows',async t=>{
  const dom=new JSDOM(source('screener.html'),{runScripts:'outside-only',url:'https://www.fynxfinanceworld.com/screener'});
  t.after(()=>dom.window.close());
  const w=dom.window,doc=w.document,get=s=>doc.querySelector(s);
  const run=n=>w.eval(source('assets/js/desk/'+n+'.js'));
  run('common');run('screener-core');run('discovery-core');
  const rows=Array.from({length:55},(_,i)=>['A'+i,' =BAD()',3,1,8,200e6,'Tech','Software','US',2002,[]]);
  const companies=Object.fromEntries(rows.map(([s])=>[s,{revenue:100e6,netIncome:4e6}]));
  w.FynxDesk.snapshot=async branch=>branch==='terminal-data'?{stocks:{rows}}:{year:2024,companies};
  let csv='';
  w.FynxDesk.download=(name,data)=>{csv=data;};
  run('screener');await settle();
  get('[name=psMin]').value='1.99';
  get('#screen-form button[type=submit]').click();
  get('#screen-name').value='Sales';
  get('#screen-save').click();
  get('#screen-form button[type=reset]').click();
  await new Promise(r=>setTimeout(r,10));
  get('#screen-saved button').click();
  assert.equal(get('[name=psMin]').value,'1.99');
  assert.ok(get('[data-sort=ps]'));
  assert.equal(doc.querySelectorAll('#screen-output tbody tr').length,50);
  get('#screen-status + div button').click();
  assert.equal(csv.trim().split('\r\n').length,56);
  assert.match(csv,/' =BAD/);
  get('#screen-output input').click();
  const watch=[...doc.querySelectorAll('button')].find(b=>b.textContent.startsWith('Add selected'));
  watch.click();
  assert.deepEqual(JSON.parse(w.localStorage.getItem('fynx.market.stars.1')),['A0']);
  assert.ok(get('a[href*="symbols=A0&metric=revenue"]'));
  get('[name=universe]').value='stars';
  get('#screen-form button[type=submit]').click();
  assert.equal(doc.querySelectorAll('#screen-output tbody tr').length,1);
  get('[name=psMax]').value='1';
  get('#screen-form button[type=submit]').click();
  assert.match(get('#screen-output').textContent,/Check the range/);
  assert.equal(get('#screen-status + div button'),null);
});
