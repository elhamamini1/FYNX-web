'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const Events=require('../../scripts/intelligence/events.cjs');
const Q=require('../../scripts/intelligence/editorial.cjs');
const B=require('../../scripts/build-intelligence.cjs');
const P=require('../../scripts/intelligence/publication.cjs');
const E=require('../../scripts/intelligence/entities.cjs');
const R=require('../../scripts/intelligence/render.cjs');
const {next,alert}=require('../../scripts/intelligence/cycles.cjs');
const stamp='2026-12-09T07:45:00Z';
const sources=['one','two'].map(publisher=>({title:publisher+' reports on an acquisition',url:'https://'+publisher+'.example/story',publisher,publishedAt:stamp}));

test('machine labels retain all positives and distinguish transaction, denial, approval, earnings periods and amounts',()=>{
  const sample=require('./editorial-sample.cjs')();
  assert.deepEqual(sample.summary,{correct:11,unsupported:0,missing:0,duplicateCards:0,wrongMerges:0});
  const linked=E.linkStory('Citi analyst recommends Apple shares before earnings',{quotes:{}});
  assert.deepEqual(linked.companies.map(c=>c.ticker),['AAPL']);
  assert.ok(linked.companies.every(c=>c.confidence>=E.CUTOFF && c.matchReason));
  assert.deepEqual(linked.uncertain,['C']);
  assert.deepEqual(E.linkStory('Wall Street analysts recommend two banks',{quotes:{'^GSPC':{},'ES=F':{}}}).markets,[]);
  assert.deepEqual(E.linkStory('Wall Street bullish on China',{quotes:{'^GSPC':{},'ES=F':{}}}).markets,[]);
});
test('canonical aliases, wire attribution and same-time syndicated headlines count once',()=>{
  assert.equal(Events.canonical('https://one.example/story?z=2&utm_source=ad&a=1&mc_cid=id#x'),'https://one.example/story?a=1&z=2');
  assert.equal(Events.reports(sources),2);
  assert.equal(Events.reports(sources.map(s=>({...s,wireService:'Wire A'}))),1);
  assert.equal(Events.reports(sources.map(s=>({...s,title:'same syndicated release'}))),1);
  const primary={...sources[0],source:'Test authority',kind:'official-release'};
  assert.equal(Events.rank([{...sources[1],source:'Reuters'},primary])[0],primary);
});
test('publisher URLs must resolve safely before screening and feed IDs remain recoverable',async()=>{
  const redirect={...sources[0],id:'old-feed-id',url:'https://news.google.com/rss/articles/fixture'};
  const candidate={headline:'An example story',sources:[redirect,sources[1]],stats:[]};
  assert.ok(Q.screening()(candidate).issues.includes('unresolved redirect'));
  await assert.rejects(Events.resolveCandidate(redirect,async()=>'javascript:alert(1)'));
  assert.equal(redirect.id,'old-feed-id');
  await Events.resolveCandidate(redirect,async()=>sources[0].url);
  assert.equal(redirect.feedId,'old-feed-id');
  assert.match(redirect.id,/^[a-f0-9]{64}$/);
  assert.deepEqual(Q.screening()(candidate).issues,[]);
});
test('successful but empty cycles, failures, and recovery have separate counters',()=>{
  const empty=next(next({},{created:0},true),{created:0},true);
  assert.deepEqual(empty,{empty:2,failed:0});
  const failed=next(next(empty,null,false),{created:1},false);
  assert.deepEqual(failed,{empty:0,failed:2});
  assert.deepEqual(next(failed,{created:1},true),{empty:0,failed:0});
});
test('a silent stall turns the run red about once a day instead of staying green',()=>{
  let state={}; const red=[];
  for (let i=1;i<=12;i++) { state=next(state,{created:0},true); if (alert(state)) red.push(i); }
  assert.deepEqual(red,[6,12]);
  assert.equal(alert(next(state,{created:1},true)),false);
  assert.equal(alert({failed:1,empty:0}),false);
  assert.equal(alert({failed:2,empty:0}),true);
});
test('archived automated correction is bound to its original evidence and remains dated',()=>{
  const corrections=require('../../scripts/intelligence/attribution-repair.json');
  const all=Q.records(require('node:path').resolve(__dirname,'../../intelligence/data'));
  for (const [slug,change] of Object.entries(corrections)) {
    const record=all.find(r=>r.slug===slug), original=structuredClone(record);
    const at=Date.parse(change.at)+3600000;
    Q.repairAttribution(record,at,B);
    Object.assign(record,P.publicationDates(record,original,at));
    assert.equal(record.publishedAt,original.publishedAt);
    assert.ok(record.attributionCorrection);
    assert.deepEqual(record.stats.map(s=>s.symbol),['EURUSD=X','AUDUSD=X']);
    const page=R.articlePage(record,{bySlug:new Map(),assets:''});
    for(const pair of ['EURUSD','AUDUSD']) assert.ok(page.includes('href="/markets/currencies?pair='+pair+'"'));
    assert.equal((page.match(/href="\/markets\/currencies\?pair=/g)||[]).length,2);
    assert.ok(record.dataPoints.every(p=>p.symbol!=='C'));
    assert.ok(Q.review(record,[],at).corrections.some(c=>c.at===change.at));
    assert.equal(P.publicationDates(record,record,at+3600000).updatedAt,record.updatedAt);
    assert.equal(Q.review(record,[],at).status,'pending-review');
  }
  const versions=all.filter(r=>['cac60c','ccb2cd','e48462'].includes(r.slug.slice(-6)));
  const {leads,members}=Events.editions(versions);
  assert.equal(leads.length,1);
  const page=R.articlePage(leads[0],{members,bySlug:new Map(),assets:''});
  for(const row of versions) {
    assert.ok(page.includes('/intelligence/'+row.slug+'/'));
    for (const source of row.sources) assert.ok(page.includes('href="'+R.esc(source.url)+'"'));
  }
});
