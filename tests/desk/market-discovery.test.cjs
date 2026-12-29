'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const {JSDOM} = require('jsdom');
const C = require('../../assets/js/desk/discovery-core.js');
const {align,blsRows,parseIndex,points} = require('../../scripts/refresh-market-discovery.cjs');
const {pages} = require('../../scripts/build-market-discovery.cjs');
const read = file => fs.readFileSync(path.join(__dirname,'../..',file),'utf8');

test('Breadth excludes unavailable windows and distinguishes unchanged stocks',()=>{
  const rising = Array.from({length:200},(_,i)=>i+1);
  const last = C.technical(rising), flat = C.technical(rising.map(()=>1));
  assert.equal(last.high,true);
  assert.equal(last.low,false);
  assert.equal(last.ma50,C.move(200,175.5));
  assert.equal(last.ma200,C.move(200,100.5));
  assert.equal(flat.high,false);
  const missing = C.technical([null,...rising.slice(1)]);
  assert.equal(missing.ma200,null);
  assert.equal(missing.ma50,last.ma50);
  assert.deepEqual(C.breadth([last,flat,missing,C.technical(rising.reverse())],'ma200'),{up:1,down:1,flat:1,total:3});
  assert.equal(C.technical([1,null,2]).day,null);
});
test('Known issuer share classes use a single listing and unknown issuers stay separate',()=>{
  const rows = [{symbol:'A',cap:10,facts:{cik:1}},{symbol:'B',cap:25,facts:{cik:1}},{symbol:'C'},{symbol:'D'}];
  assert.deepEqual(C.issuers(rows).map(r=>r.symbol),['B','C','D']);
});
test('History aligns on actual dates without padding prices or including non-shared dates',()=>{
  const a=[['2026-01-01',30],['2026-01-02',10],['2026-01-03',8],['2026-01-04',15]];
  const b=[['2026-01-02',20],['2026-01-04',10]];
  assert.deepEqual(align({A:a,B:b}).prices.B,[null,20,null,10]);
  const lines=[{data:a},{data:b}];
  assert.deepEqual(C.common(lines,'return').map(l=>l.data.map(r=>r[1])),[[0,50],[0,-50]]);
  assert.equal(C.common(lines,'index')[0].data[1][1],150);
  assert.deepEqual(C.common(lines,'return','2026-01-03'),[]);
  assert.deepEqual(C.common([{data:[['01',0],['02',20]]}],'index'),[]);
});
test('Calendar changes use the actual prior month or year and skip missing periods',()=>{
  const monthly={frequency:'Monthly',data:[['2025-01-01',100],['2025-03-01',110],['2026-01-01',125],['2026-02-01',135]]};
  assert.deepEqual(C.transform(monthly,'year').data,[['2026-01-01',25]]);
  assert.deepEqual(C.transform(monthly,'delta').data,[['2026-02-01',10]]);
  const daily={frequency:'Daily',data:[['2026-01-02',3.25],['2026-01-05',3]]};
  assert.deepEqual(C.transform(daily,'delta').data,[['2026-01-05',-.25]]);
});
test('Invalid BLS readings, annual summaries and impossible dates are excluded',()=>{
  assert.deepEqual(blsRows({data:['M13','M02','M01'].map((period,i)=>({year:2025,period,value:['42','0','-'][i]}))}),[['2025-02-01',0]]);
  assert.deepEqual(points([['2025-02-29',60],['2025-02-28',42],['2025-02-28',41],['2025-02-27',NaN]]),[['2025-02-28',41]]);
});
test('EDGAR rows match issuer, date and accession, with a single link per issuer and filing',()=>{
  const accession='0000320193-26-000026';
  const line='320193|Apple Inc.|10-K|20261223|edgar/data/320193/'+accession+'.txt';
  const data=parseIndex([line,line,line.replace('20261223','20261221'),line.replace('/320193/','/11/'),line.replace('edgar/','https://invalid/')].join('\n'),'2026-12-23');
  assert.equal(data.length,1);
  assert.equal(data[0][4],accession);
  assert.equal(C.secLinks('0000320193',accession).index,'https://www.sec.gov/Archives/edgar/data/320193/000032019326000026/'+accession+'-index.htm');
  assert.equal(C.secLinks(320193,'../x'),null);
});
test('Positions omit incomplete quotes and use the combined cost basis for return',()=>{
  const portfolio=C.portfolio([{symbol:'A',price:110},{symbol:'B',price:80},{symbol:'C',price:null}],{A:{units:2,cost:100},B:{units:1,cost:50},C:{units:3,cost:25}});
  assert.equal(portfolio.market,300);
  assert.equal(portfolio.basis,250);
  assert.equal(portfolio.gain,50);
  assert.equal(portfolio.positions.length,2);
  assert.ok(Math.abs(portfolio.change-20)<1e-10);
  assert.equal(C.portfolio([],{}).change,null);
});
test('All discovery links have clean routes, page titles, search results and a way back',()=>{
  const routes=JSON.parse(read('assets/config/url-routes.json')),index=JSON.parse(read('assets/resource-index.json'));
  const urls=pages.map(([key])=>'/markets/'+key);
  const market=read('markets/index.html'),sections=read('assets/js/public-sections.js');
  assert.equal(new Set(urls).size,7);
  for(const url of urls){
    const doc=new JSDOM(read(url.slice(1)+'.html')).window.document;
    assert.equal(routes[url+'.html'],url);
    assert.equal(index.filter(item=>item.url===url).length,1);
    assert.ok(doc.title && doc.querySelector('main.md h1').textContent);
    assert.ok(market.includes('"'+url+'"') && sections.includes("'"+url+"'"));
    assert.deepEqual(Array.from(doc.querySelectorAll('.md-nav a'),n=>n.getAttribute('href')),urls);
    assert.equal(doc.querySelector('.md-nav [aria-current=page]').getAttribute('href'),url);
  }
});

test('A narrower stock map preserves relative areas without squeezing labels',()=>{
  const ranked=Array.from({length:28},(_,i)=>({symbol:'ABCD'+i,cap:1000/(i+1)}));
  const mobile=C.tileLayout(ranked,252,340),desktop=C.tileLayout(ranked,780,440);
  assert.ok(desktop.length>mobile.length && mobile.length>1);
  for(const tiles of [mobile,desktop]){
    const ratio=tiles[0].w*tiles[0].h/tiles[0].row.cap;
    for(const {w,h,row} of tiles){
      assert.ok(w>=row.symbol.length*8+5 && h>=36);
      assert.ok(Math.abs(w*h/row.cap-ratio)<1e-8);
    }
  }
  assert.deepEqual(C.tileLayout([],320,340),[]);
});

test('side-by-side figures and CSV share SEC data, keep blanks distinct from zero and exclude fund fundamentals', async t => {
  const {window:w} = new JSDOM(read('markets/compare.html'), {url:'https://www.fynxfinanceworld.com/markets/compare?symbols=AAA,AAA,BBB,CCC',runScripts:'outside-only'});
  t.after(()=>w.close());
  for(const file of ['common','screener-core','discovery-core','discovery']) w.eval(read('assets/js/desk/'+file+'.js'));
  const scan={stocks:{rows:[['AAA','Alpha',20,1,22,200],['BBB','Beta',11,0,15,100]]},etfs:{rows:[['CCC','Fund',43]]}};
  const facts={year:2025,generatedAt:'2026-12-20T00:00:00Z',companies:{
    AAA:{revenue:120,revenuePrior:100,equity:40,debt:0},
    BBB:{revenue:80,revenuePrior:null,equity:-10,debt:15}
  }};
  let csv;
  w.FynxDesk.snapshot=async branch=>branch==='fundamentals-data'?facts:scan;
  w.FynxDesk.getJSON=async()=>{throw new Error('No history');};
  w.FynxDesk.download=(name,contents)=>{ csv=contents;assert.equal(name,'fynx-comparison.csv'); };
  w.eval(read('assets/js/desk/equities.js'));
  await new Promise(resolve=>setImmediate(resolve));
  const rows=Array.from(w.document.querySelectorAll('table[aria-label="Comparison by measure"] tr'),row=>Array.from(row.cells,c=>c.textContent));
  assert.deepEqual(rows[0],['Measure','AAA','BBB','CCC']);
  assert.deepEqual(rows.find(r=>r[0]==='Sales growth'),['Sales growth','+20.00%','—','—']);
  assert.deepEqual(rows.find(r=>r[0]==='Debt / equity'),['Debt / equity','0.00×','—','—']);
  assert.equal(w.document.querySelectorAll('.md-compare a[href^="/markets/filings?"]').length,2);
  Array.from(w.document.querySelectorAll('button')).find(b=>b.textContent==='Download comparison').click();
  const [headers,...lines]=csv.trim().split('\r\n').map(row=>row.split(','));
  const values=key=>lines.map(row=>row[headers.indexOf(key)]);
  assert.deepEqual(values('SEC frame year'),['2025','2025','']);
  assert.deepEqual(values('Price return %'),['','','']);
  assert.deepEqual(values('Debt / equity'),['0','','']);
});
