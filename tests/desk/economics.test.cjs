'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {JSDOM}=require('jsdom');
const root=require('node:path').resolve(__dirname,'../..');
const read=file=>fs.readFileSync(root+'/'+file,'utf8');
const stamp=new Date().toISOString();
const month=n=>new Date(Date.UTC(new Date().getUTCFullYear(),new Date().getUTCMonth()-n,1)).toISOString().slice(0,10);
function fixture(id,name,unit,values){
  return {id,name,unit,frequency:'Monthly',source:'BLS',category:'Labor',url:'https://data.bls.gov/timeseries/LNS14000000',
    retrieved:stamp,data:values.map((v,i)=>[month(values.length-i-1),v])};
}
const unemployment=fixture('UNRATE','Unemployment rate','%',[4,4.3,4.2]);
const gap=fixture('sahm-gap','Sahm-style estimate','pp',[-.1,0,.2]);
async function harness(t,query,series,configure){
  const dom=new JSDOM(read('markets/economic-data.html'),{runScripts:'outside-only',url:'https://fynxnews.com/markets/economic-data'+query});
  const w=dom.window; t.after(()=>w.close());
  w.ResizeObserver=class {observe(){}};
  w.AbortSignal.timeout=()=>null;
  const requests=[];
  w.fetch=async(url,options)=>{
    requests.push({url,options});
    const answer=url.includes('assistant.js')?{enabled:false,research:true}:{generatedAt:stamp,series};
    return {ok:true,headers:{get:()=>''},text:async()=>JSON.stringify(answer)};
  };
  configure?.(w);
  for(const src of ['common','discovery-core','discovery','economics','series'])w.eval(read('assets/js/desk/'+src+'.js'));
  await new Promise(done=>setImmediate(done));
  return {doc:w.document,w,requests};
}
test('Legacy snapshots keep navigation and select a relevant available fallback',async t=>{
  const {doc}=await harness(t,'?source=cycle',{CPI:fixture('CPI','Prices','index',[2,3]),UNRATE:unemployment});
  assert.equal(doc.querySelector('.md-graph h2').textContent,'Unemployment rate');
  assert.match(doc.querySelector('.eco-note').textContent,/Unavailable/);
  assert.equal(doc.querySelectorAll('.eco-nav a').length,6);
});
test('Signed comparisons work, save locally, and refuse a disabled AI provider without a POST',async t=>{
  const {doc,w,requests}=await harness(t,'?source=cycle&series=sahm-gap&with=UNRATE',{UNRATE:unemployment,gap});
  assert.match(w.location.search,/mode=standard/);
  assert.equal(doc.querySelectorAll('.md-chart .md-key').length,2);
  doc.querySelector('.eco-save').click();
  assert.deepEqual(Object.keys(JSON.parse(w.localStorage.getItem('fynx-economic-series-v1'))),['sahm-gap']);
  doc.querySelector('.eco-brief input').value='What changed?';
  doc.querySelector('.eco-brief form').dispatchEvent(new w.Event('submit',{cancelable:true}));
  await new Promise(done=>setImmediate(done));
  assert.match(doc.querySelector('.eco-answer').textContent,/off/);
  assert.ok(requests.every(r=>!r.options.method && !r.url.includes('sahm-gap')));
});
test('selecting a late chart range restores focus and reveals it within the options row',async t=>{
  const {doc,w}=await harness(t,'',{UNRATE:unemployment});
  const group='.md-tabs[aria-label="Chart range"]';
  const last=doc.querySelector(group+' button:last-child');
  // JSDOM does not lay out the replacement row. Supply a narrow scrollport
  // and a final option that starts beyond its right edge.
  const proto=w.HTMLElement.prototype;
  Object.defineProperties(proto,{
    scrollWidth:{get(){return this.matches(group)?390:0;}},
    clientWidth:{get(){return this.matches(group)?280:0;}}
  });
  proto.getBoundingClientRect=function(){
    return this.matches(group)?{left:20,right:300}:{left:330,right:410};
  };
  last.focus();
  last.click();
  await new Promise(done=>setImmediate(done));
  const row=doc.querySelector(group),pressed=row.querySelector('[aria-pressed=true]');
  assert.equal(pressed.textContent,last.textContent);
  assert.equal(doc.activeElement,pressed);
  assert.ok(row.scrollLeft>=110);
});
test('Earlier revisions trigger a device-local badge and can be marked reviewed',async t=>{
  const edited={...gap,revisions:[{date:gap.data[0][0],from:0,to:-.1,seen:stamp}]};
  const {doc}=await harness(t,'?source=saved',{edited},w=>w.localStorage.setItem('fynx-economic-series-v1',
    JSON.stringify({'sahm-gap':{date:month(0),value:.2,revision:''}})));
  assert.match(doc.querySelector('.eco-strip').textContent,/New/);
  assert.match(doc.querySelector('.eco-revisions').textContent,/Revision history · 1/);
  doc.querySelector('.eco-note button').click();
  assert.doesNotMatch(doc.querySelector('.eco-strip').textContent,/New/);
});
test('The file tool does not request the remote dataset or expose research controls',async t=>{
  const {doc,requests}=await harness(t,'?source=file',{});
  assert.ok(doc.querySelector('input[type=file]'));assert.equal(requests.length,0);
  assert.equal(doc.querySelector('.eco-brief'),null);
});
test('The static page and generator include the assets, link to Excel and preserve existing links',()=>{
  const page=read('markets/economic-data.html'),generator=read('scripts/build-market-discovery.cjs');
  for(const file of ['assets/js/desk/economics.js','assets/js/desk/series.js','assets/css/economics.css','assets/js/desk/geo.js','assets/js/fynx-calendar.js']){
    assert.ok(page.includes('/'+file) && generator.includes('/'+file));
  }
  assert.ok(page.indexOf('desk/economics.js')<page.indexOf('desk/series.js'));
  assert.match(read('assets/data/macro/economics-power-query.txt'),/market-discovery-data\/economy.json/);
  assert.match(read('macro-desk.html'),/economic-data\?source=liquidity/);
});
