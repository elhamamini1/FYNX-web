'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file),'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));
async function setup(t, offline = false) {
  const dom = new JSDOM(read('research/global-risk.html'),{
    runScripts:'outside-only',url:'https://fynxnews.com/research/global-risk?country=JP&event=2022-03-16'
  });
  const w = dom.window;
  t.after(()=>w.close());
  for(const file of ['desk/common','places','market-memory-core','research/studies-core']) w.eval(read('assets/js/'+file+'.js'));
  const generatedAt = new Date().toISOString();
  w.FynxDesk.getJSON = async url => {
    if (url.startsWith('/assets/')) return JSON.parse(read(url.slice(1)));
    if (offline) throw Error('offline');
    if (url.endsWith('countries.json')) return {generatedAt,indicatorsAt:generatedAt,countries:{
      JP:{name:'Japan',iso2:'JP',iso3:'JPN',data:{inflation:{value:0,year:2024}}},
      US:{name:'United States',iso2:'US',iso3:'USA',data:{growth:{value:1.25,year:2024}}}
    }};
    if (url.endsWith('pulse.json')) return {generatedAt,items:[
      {symbol:'^VIX',price:21.23,asOf:generatedAt,changePercent:-2},
      {symbol:'^TNX',price:4.15,asOf:'invalid'}
    ]};
    if (url.endsWith('hazards.json')) return {generatedAt,stale:true,alerts:[
      {level:'med',title:'<img src=x>',from:generatedAt,src:'GDACS'}
    ]};
    throw Error('Unexpected request');
  };
  w.eval(read('assets/js/connected/global-risk.js'));
  await settle();
  return {w, $:id=>w.document.getElementById(id)};
}
test('world indicators distinguish zero from missing, country links follow selection and alerts render as text', async t=>{
  const {w,$}=await setup(t);
  assert.equal($('country-news').pathname,'/news/country-japan');
  assert.match($('country-values').textContent,/0\.00%/);
  assert.match($('country-values').textContent,/Unavailable/);
  assert.match($('country-debt').href,/country=JPN/);
  $('country').value='US';
  $('country').dispatchEvent(new w.Event('change'));
  assert.match(w.location.search,/country=US/);
  assert.match($('country-values').textContent,/1\.25%/);
  assert.match($('risk-prices').textContent,/21\.23/);
  assert.doesNotMatch($('risk-prices').textContent,/4\.15/);
  assert.match($('hazards').textContent,/Older or partial/);
  assert.equal($('hazards').querySelector('img'),null);
});
test('offline sources preserve country links and actual matched replay, including step boundaries and date reset',async t=>{
  const {w,$}=await setup(t,true);
  assert.match($('hazards').textContent,/Try again/);
  assert.match($('country-values').textContent,/Try again/);
  assert.equal($('country-news').pathname,'/news/country-japan');
  assert.equal($('fed-date').value,'2022-03-16');
  assert.equal($('fed-date').options.length,72);
  const [back,next]=$('replay-controls').querySelectorAll('button');
  assert.ok(back.disabled);
  const result = ()=>$('replay-result').textContent;
  const original=result();
  assert.match(original,/Fed hike on Mar 16, 2022/);
  const prices=JSON.parse(read('assets/data/research/bars/XAUUSD-D1.json')).bars;
  const price=day=>prices.find(row=>row.time.startsWith(day)).close;
  const expected=w.FynxDesk.pct((price('2022-03-16')/price('2022-03-15')-1)*100);
  assert.ok(original.includes(expected));
  assert.equal($('replay-result').querySelectorAll('circle').length,6);
  next.click();
  assert.equal($('replay-result').querySelectorAll('circle').length,9);
  assert.notEqual(result(),original);
  back.click();
  assert.equal(result(),original);
  for(let i=0;i<5;i++) next.click();
  assert.ok(next.disabled);
  $('fed-date').selectedIndex=0;
  $('fed-date').dispatchEvent(new w.Event('change'));
  assert.ok(back.disabled);
  assert.match(result(),/Decision day/);
});
