'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const {discovery} = require('./reader-discovery.cjs');

const script = fs.readFileSync(require.resolve('../assets/js/membership.js'),'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));
const article = {id:'f'.repeat(64),title:'Fixture results published',coverageLevel:'headline-only'};
const guest = {signedIn:false};
const member = {signedIn:true,uid:'member',tier:'starter',verified:true,access:{reading:true}};
function page(t,route,index) {
  const dom = new JSDOM('<main><section data-reader-loaded hidden><div data-reader-research></div></section></main>', {
    url:'https://www.fynxfinanceworld.com'+route,runScripts:'outside-only'
  });
  const w = dom.window;
  t.after(()=>w.close());
  const requests=[];
  let change;
  w.FYNXPlan = {ready:async()=>guest,onChange:fn=>{change=fn;},server:async query=>{
    requests.push(query.action);
    return {links:[],markets:[]};
  }};
  w.AbortSignal.timeout=()=>undefined;
  w.fetch=async url=>{
    requests.push(url);
    return {ok:true,json:async()=>index};
  };
  w.eval(script);
  return {w,change,requests,q:selector=>w.document.querySelector(selector)};
}

test('changing an offer keeps the selected desk and return path',t=>{
  const route='/terminal#ANOMALY';
  const {w,q}=page(t,route);
  w.FynxMembership.wall(q('main'),guest,true);
  assert.equal(q('input:checked').value,'pro');
  assert.equal(q('.member-next').getAttribute('href'),'/pro?plan=pro#plans');
  q('input[value="plus"]').click();
  assert.equal(q('.member-next').getAttribute('href'),'/pro?plan=plus#plans');
  q('.member-next').addEventListener('click',e=>e.preventDefault());
  q('.member-next').click();
  assert.equal(JSON.parse(w.sessionStorage.getItem('fynx.plan.return')).path,route);
  assert.equal(new URL(q('.member-actions a').href).searchParams.get('returnTo'),route);
});

test('a short story identifier requires the same title, and research requires server access',async t=>{
  const now=Date.now();
  const story={headline:article.title,publishedAt:new Date(now).toISOString(),slug:'fixture-report',
    articleIds:[article.id.slice(0,16)],markets:['XXX','YYY'],body:'never sent',sources:[{url:'https://example.org/report'}]};
  const stat={symbol:'XXX',name:'Current observation',source:'Fixture data',price:10,day:2,unit:'%',asOf:story.publishedAt};
  const index=discovery({generatedAt:story.publishedAt,articles:[
    {...story,stats:[stat,{...stat,symbol:'YYY',name:'Old observation',asOf:new Date(now-7*86400000).toISOString()}]},
    {...story,sources:[],slug:'different',headline:'Unrelated headline'},
    {...story,slug:'../invalid',sources:[]}
  ]});
  assert.doesNotMatch(JSON.stringify(index),/never sent|example\.org/);
  const {w,q,requests,change}=page(t,'/news/article?id='+article.id,index);
  let opened=0;
  w.FynxMembership.reader({...article,coverageLevel:'publisher-excerpt'},()=>opened++);
  await tick();
  assert.deepEqual(requests,[]);
  assert.equal(q('input:checked').value,'starter');
  assert.equal(new URL(q('.member-actions a').href).searchParams.get('returnTo'),w.location.pathname+w.location.search);
  change(member);
  await tick();
  assert.deepEqual(requests,['coverage','/assets/data/reader-discovery.json']);
  assert.equal(opened,1);
  const area=q('[data-reader-research]');
  assert.match(area.textContent,/Current observation/);
  assert.doesNotMatch(area.textContent,/Old observation|Unrelated headline/);
  assert.equal(area.querySelectorAll('a').length,1);
  assert.equal(area.querySelector('a').getAttribute('href'),'/intelligence/fixture-report/');
  change(guest);
  assert.equal(q('[data-reader-loaded]').hidden,true);
  assert.equal(area.textContent,'');
});

test('related reports collapse duplicate headlines and ignore generic market wording',async t=>{
  const at=Date.now();
  const index={stories:[
    {at,title:'Dollar and currencies rally',slug:'first'},
    {at:at-5000,title:'Dollar and currencies rally!',slug:'second'},
    {at,title:'Global stocks move into new territory',slug:'off-topic'}
  ],quotes:[]};
  const {w,q,change}=page(t,'/news/article?id='+article.id,index);
  w.FYNXPlan.server=async()=>({links:[
    {at,score:2,slug:'alternate',title:'Dollar and currencies rally'},
    {at,score:2,slug:'unrelated',title:'Global calls for reform'}
  ]});
  w.FynxMembership.reader({...article,title:'Global calls to move currencies into the dollar'},()=>{});
  await tick();
  change(member);
  await tick();
  const links=q('[data-reader-research]').querySelectorAll('a');
  assert.equal(links.length,1);
  assert.equal(links[0].pathname,'/intelligence/first/');
});

test('only verified members can read while optional comparisons are slow, revoked access closes the reader',async t=>{
 const {w,q,change}=page(t,'/news/article?id='+article.id);
 let reject,opened=0;
 w.FYNXPlan.server=()=>new Promise((resolve,fail)=>{reject=fail;});
 w.FynxMembership.reader(article,()=>opened++);
 await tick();
 change({...member,checking:true});assert.equal(opened,0);
 change({...member,verified:false});assert.equal(opened,0);
 change(member);await tick();
 assert.equal(opened,1);assert.equal(q('[data-reader-loaded]').hidden,false);
 reject(Object.assign(Error(),{code:'permission-denied'}));await tick();
 assert.equal(q('[data-reader-loaded]').hidden,true);
 change(guest);assert.equal(q('[data-reader-loaded]').hidden,true);
});

test('a headline alone does not pitch a subscription or promise more reporting',async t=>{
 const {w,q}=page(t,'/news/article?id='+article.id);
 w.FynxMembership.reader(article,()=>assert.fail('guest'));await tick();
 assert.match(q('main').textContent,/Only the headline/);assert.equal(q('.member-offers'),null);
 assert.equal(q('.member-next').getAttribute('href'),'/news');
});
