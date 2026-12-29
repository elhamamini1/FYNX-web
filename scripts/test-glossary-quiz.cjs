'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path'), fs = require('node:fs');
const {JSDOM} = require('jsdom');
const read = file => fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');
const scoreStorageName = 'fynx.glossary.quiz.v1.en';
const tick = () => new Promise(resolve => setTimeout(resolve,0));
function setup(t,options = {}) {
  const dom = new JSDOM(read('trading-glossary.html'),{runScripts:'outside-only',url:'https://fynxnews.com/trading-glossary'});
  t.after(()=>dom.window.close());
  const w = dom.window, doc=w.document, by=id=>doc.getElementById('gq-'+id);
  const requests = [];
  w.matchMedia = () => ({matches:true});
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.confirm = () => true;
  w.fetch = async url => {
    requests.push(url);
    if (options.offline && url.includes('options-')) throw Error('Offline');
    return {ok:true,text:async()=>read(url.slice(1)+'.html')};
  };
  w.FynxConsent = {allows:choice=>choice === 'personalization' && !!options.allowed,decided:()=>true,open(){}};
  if (options.saved) w.localStorage.setItem(scoreStorageName,options.saved);
  if (options.blocked) Object.defineProperty(w,'localStorage',{get(){throw Error('Blocked');}});
  for (const script of ['search','study','quiz']) w.eval(read('assets/js/glossary-'+script+'.js'));
  const begin = async (name='core',size=1) => {
    by('deck').value=name;
    by('size').value=String(size);
    by('start').click();
    await tick();
  };
  const question=()=>by('round').querySelector('h3').textContent;
  const choices=()=>[...by('round').querySelectorAll('.gq-answers button')];
  function answer(core,right) {
    const term=core.find(c=>c.definition===question()).term;
    const choice=choices().find(b=>(b.textContent===term)===right);
    choice.click();
    assert.ok(choices().every(b=>b.disabled));
  }
  const press = name => [...by('round').querySelectorAll('button')].find(b=>b.textContent===name).click();
  return {by,doc,w,requests,begin,question,choices,answer,press,core:w.FynxGlossaryStudy.cards()};
}
test('Page-only progress uses existing definitions and brings misses back before unseen cards',async t=>{
  const p=setup(t);
  assert.equal(p.by('save').hidden,true);
  await p.begin();
  const first=p.question();
  p.answer(p.core,false);
  assert.match(p.by('score').textContent,/1 to review/);
  assert.equal(p.w.localStorage.getItem(scoreStorageName),null);
  assert.match(p.by('round').querySelector('a').getAttribute('href'),/^\/trading-glossary\?q=/);
  p.press('See results');
  p.press('Choose a deck');
  await p.begin();
  assert.equal(p.question(),first);
  p.answer(p.core,true);
  assert.match(p.by('score').textContent,/0 to review/);
  p.press('See results');
  p.press('Choose a deck');
  await p.begin('missed');
  assert.match(p.by('note').textContent,/No missed/);
  await p.begin();
  assert.notEqual(p.question(),first);
  assert.deepEqual(p.requests,[]);
});
test('The current flashcard deck includes marked terms and clearing a quiz leaves marked cards intact',async t=>{
  const p=setup(t);
  p.doc.getElementById('glossary-study-mark').click();
  const topic=p.doc.getElementById('glossary-study-topic');
  topic.value='__review__';
  topic.dispatchEvent(new p.w.Event('change'));
  await p.begin('cards',10);
  assert.equal(p.question(),p.core[0].definition);
  p.answer(p.core,false);
  p.press('See results');
  p.press('Retry this round’s misses');
  assert.equal(p.question(),p.core[0].definition);
  p.by('clear').click();
  assert.equal(p.w.FynxGlossaryStudy.cards(true).length,1);
  assert.match(p.by('score').textContent,/^0 terms/);
});
test('Personalization and explicit opt-in are both required. Saved misses survive reload, then revocation removes them',async t=>{
  const p=setup(t,{allowed:true});
  await p.begin();
  p.answer(p.core,false);
  assert.equal(p.w.localStorage.getItem(scoreStorageName),null);
  p.by('save').click();
  const saved=p.w.localStorage.getItem(scoreStorageName);
  assert.equal(JSON.parse(saved).length,1);
  const options={allowed:true,saved};
  const q=setup(t,options);
  await q.begin('missed');
  assert.equal(q.question(),p.question());
  options.allowed=false;
  q.w.dispatchEvent(new q.w.Event('fynx:consent'));
  assert.equal(q.w.localStorage.getItem(scoreStorageName),null);
  assert.match(q.by('score').textContent,/^0 terms/);
});
test('Blocked storage and corrupt records never prevent practice or turn saved values into links',async t=>{
  const p=setup(t,{blocked:true,allowed:true});
  p.by('save').click();
  assert.match(p.by('storage').textContent,/Could not save/);
  await p.begin();
  p.answer(p.core,true);
  const q=setup(t,{allowed:true,saved:JSON.stringify([['javascript:alert(1)',{right:false,at:1}],null,['/learn/forex-glossary#term-pip',{}]])});
  assert.equal(q.by('review').querySelectorAll('a').length,0);
});
test('All nine market decks use verified pages. Outage recovery retries missing markets only',async t=>{
  const options={offline:true};
  const p=setup(t,options);
  await p.begin('Options');
  assert.match(p.by('note').textContent,/unavailable/);
  assert.equal(p.requests.length,9);
  options.offline=false;
  await p.begin('Options');
  assert.equal(p.requests.length,10);
  const {items}=await p.w.FynxGlossaryMarkets.load();
  assert.equal(new Set(items.map(i=>i.topic)).size,9);
  p.press('End round');
  for (const market of p.w.FynxGlossaryMarkets.names) {
    await p.begin(market,10);
    const cards=items.filter(c=>c.topic===market);
    const seen=new Set();
    for (const [index] of cards.entries()) {
      const card=cards.find(c=>c.definition===p.question());
      assert.ok(card);
      seen.add(card.href);
      assert.equal(new Set(p.choices().map(b=>b.textContent.toLowerCase())).size,4);
      p.answer(cards,true);
      assert.equal(p.by('round').querySelector('a').getAttribute('href'),card.href);
      p.press(index+1===cards.length?'See results':'Next question');
    }
    assert.equal(seen.size,cards.length);
    p.press('Choose a deck');
  }
  assert.equal(p.requests.length,10);
});
