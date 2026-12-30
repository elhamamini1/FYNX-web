'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {validate,compose,refresh} = require('./refresh-billionaires.cjs');
const {build} = require('./build-billionaires.cjs');
const {inspect,SITE} = require('./build-site-metadata.cjs');
const {select,link,dollars,movement,row} = require('../assets/js/billionaires-core.js');
const data = require('../assets/data/billionaires.json');
const {people} = data;
const root = path.resolve(__dirname,'..');
const close = (a,b)=>assert(Math.abs(a-b)<.000001, a+' differs from '+b);
function temporary(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fynx-wealth-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
// Use the checked-in edition to test malformed source responses offline.
const date = data.asOf.slice(0,10);
function fixture(observation = date) {
  const list=people.map(p=>({uri:p.slug,name:p.name,networth:p.netWorthB*1000,rank:p.rank,industry:[p.industry],source:[p.business],citizenship:'us'}));
  return {date:observation,count:list.length,list,total:list.reduce((a,p)=>a+p.networth,0)};
}
test('one unique rank per qualifying entry, dated USD totals and exact weekly comparisons',()=>{
  assert(people.length>=2500 && people.length<=data.sourceCount);
  assert.equal(new Set(people.map(p=>p.slug)).size, people.length);
  assert.equal(data.trend.at(-1).date,date);
  close(data.trend.at(-1).netWorthB,people.slice(0,10).reduce((a,p)=>a+p.netWorthB,0));
  if (data.previousAsOf) assert.equal(Date.parse(data.asOf)-Date.parse(data.previousAsOf),7*86400000);
  for (const [i,p] of people.entries()) {
    assert.match(p.slug,/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert(p.country && p.industry && p.name && p.business);
    assert.equal(p.rank,i+1);
    assert(p.netWorthB>=1 && (i===0 || p.netWorthB<=people[i-1].netWorthB));
    assert.deepEqual(p.history.at(-1),{date,netWorthB:p.netWorthB});
    for(const [j,h] of p.history.entries()) {
      assert(h.netWorthB>=1 && (j===0 || h.date>p.history[j-1].date));
    }
    const prior = p.history.find(h=>h.date===data.previousAsOf?.slice(0,10));
    if (prior) {
      close(p.changeB,p.netWorthB-prior.netWorthB);
      assert(p.previousRank>0);
    } else assert(p.changeB==null && p.previousRank==null);
  }
});
test('a truncated, duplicated, unsafe or inconsistent edition fails closed',()=>{
  for (const bad of [
    f=>f.list.pop(),f=>f.list[1].uri=f.list[0].uri,f=>f.list[0].rank=0,
    f=>f.list[0].uri='../escape',f=>f.list[1].name='<img>',f=>f.list[0].networth=NaN,
    f=>f.total+=2,f=>f.date='2000-01-01'
  ]) { const f=fixture();bad(f);assert.throws(()=>validate(f,date)); }
});
test('a failed refresh cannot overwrite the verified data or change its date',async t=>{
  const file=path.join(temporary(t),'snapshot.json');
  const good=JSON.stringify(data);
  fs.writeFileSync(file,good);
  for (const load of [async()=>{throw Error('offline');},async()=> '2000-01-01',async()=> '2999-01-01',async key=>key==='latest'?date:{}]) {
    await assert.rejects(refresh({file,load,now:Date.parse(date)}));
    assert.equal(fs.readFileSync(file,'utf8'),good);
  }
});
test('no false weekly change for mismatched identities, missing dates, or values below a billion',()=>{
  const prior=new Date(Date.parse(date)-7*86400000).toISOString().slice(0,10);
  const older=fixture(prior), now=fixture();
  older.list[0].name+=' (another profile)';
  now.total-=now.list.at(-1).networth-999.99;
  now.list.at(-1).networth=999.99;
  const result=compose([now,older],{},{});
  assert.equal(result.people.length,people.length-1);
  assert.equal(result.people[0].changeB,undefined);
  assert.equal(result.people[1].changeB,0);
  assert.equal(compose([now],{},{}).previousAsOf,undefined);
});
test('filters, signs and percentages preserve global rank and escape publisher text',()=>{
  assert.deepEqual(select(people,{group:'top'}).map(p=>p.rank),[1,2,3,4,5,6,7,8,9,10]);
  for (const group of ['gains','losses']) {
    const matches=select(people,{group,sort:group==='gains'?'gain':'loss'});
    assert(matches.every((p,i)=> (group==='gains'?p.changeB>0:p.changeB<0) && (!i || Math.abs(p.changeB)<=Math.abs(matches[i-1].changeB))));
  }
  assert(select(people,{group:'women'}).every(p=>p.gender==='f'));
  assert(select(people,{group:'young'}).every(p=>p.age>0 && p.age<40));
  const sample=people.find(p=>p.bio);
  assert(select(people,{q:sample.company,country:sample.country,industry:sample.industry}).includes(sample));
  assert.match(movement({netWorthB:11,changeB:1},true),/\+10%/);
  assert.match(movement({netWorthB:11}),/—/);
  assert.equal(dollars(10),'$10B');
  assert.equal(dollars(.05),'$50M');
  assert(!row({...sample,name:'<script>'},1000).includes('<script>'));
});
test('profiles and the ranking are crawlable, attributed and share a lightweight search index',t=>{
  const dir=temporary(t), assets=path.join(dir,'assets/data');
  fs.mkdirSync(assets,{recursive:true});
  fs.writeFileSync(path.join(assets,'billionaires.json'),JSON.stringify(data));
  build(dir);
  const search=JSON.parse(fs.readFileSync(path.join(assets,'billionaires-search.json'))).people;
  assert.deepEqual(search.map(link),people.map(link));
  const home=fs.readFileSync(path.join(dir,'billionaires/index.html'),'utf8');
  const list=inspect(home).schemas[0].mainEntity;
  assert.equal(list.itemListElement.length,10);
  assert.equal(list.itemListElement[0].url,SITE+link(people[0]));
  assert.match(home,/World Billionaires/);
  assert.ok(home.includes('href="/explore"'), 'The ranking must link back to the resource library');
  assert.match(home,/billionaires-LICENSE.txt/);
  for (const p of people.filter(p=>p.bio)) {
    assert(home.includes('href="'+link(p)+'"'));
    const html=fs.readFileSync(path.join(dir,link(p),'index.html'),'utf8');
    const meta=inspect(html);
    assert.equal(meta.canonical,SITE+link(p));
    assert.equal(meta.schemas[0].mainEntity['@type'],'Person');
    assert.equal(meta.schemas[0].dateModified,date);
    assert.equal(meta.schemas[0].mainEntity.description,p.bio);
    assert.match(p.sourceUrl,/^https:\/\//);
    assert(p.analysis && p.company && !meta.meta.robots.includes('noindex'));
    if (p.photo) {
      assert.match(p.photo.url,/^\/assets\/images\/billionaires\/[a-z0-9-]+\.(jpg|png|webp)$/);
      assert(fs.statSync(path.join(root,p.photo.url)).size>1000);
      assert(p.photo.credit && p.photo.license);
      for (const url of [p.photo.sourceUrl,p.photo.licenseUrl]) assert(url.startsWith('https://') && html.includes(url.replaceAll('&','&amp;')));
    }
  }
});
