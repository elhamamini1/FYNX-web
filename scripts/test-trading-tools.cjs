'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const read=file=>fs.readFileSync(file,'utf8');
function open(t,file,marker){
  const dom=new JSDOM(read(file),{url:'https://fynxnews.com/'+file,runScripts:'outside-only'});
  const w=dom.window,d=w.document;
  t.after(()=>w.close());
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  if(marker)w.eval([...d.scripts].find(x=>x.textContent.includes(marker)).textContent);
  return {w,d};
}
test('all eight paths return a full lesson, public calculator and matching quiz',t=>{
  const {w,d}=open(t,'learn.html','function showCashFlow()');
  for(const goal of d.querySelectorAll('[name=goal]'))for(const level of d.querySelectorAll('[name=level]')){
    goal.click();level.click();
    d.querySelector('#learning-path').dispatchEvent(new w.Event('submit',{cancelable:true}));
    const links=d.querySelectorAll('#lesson-match a');
    assert.equal(links.length,3);
    assert(links[0].pathname.startsWith('/learn/lessons/'+goal.value+'/'));
    assert(links[1].pathname.startsWith('/tools/'));
    assert.equal(new URL(links[2].href).searchParams.get('topic'),goal.value);
    for(const link of links)assert(fs.existsSync('.'+link.pathname+'.html'),link.href);
  }
  assert(d.querySelector('.learning-grid').compareDocumentPosition(d.querySelector('.career-feature')) & w.Node.DOCUMENT_POSITION_FOLLOWING);
  assert(d.querySelector('#learn-photo-credits').closest('.learn-wrap'));
});
test('scenarios update both results and reset without changing the baseline',t=>{
  const {d,w}=open(t,'learn.html','function showCashFlow()');
  const cases=[
    ['receivables',8,'$4 million','$0 million'],
    ['inflation-cash-input',4,'$572.00','$1,000.00'],
    ['rates-curve-input',4,'-20 bp','$675.56'],
    ['oil-fx-input',1.25,'€60,800.00','-16.4%'],
    ['portfolio-weights-input',-100,'$8,990.00','-10.10%']
  ];
  for(const [id,value,a,b] of cases){
    const input=d.getElementById(id),host=input.closest('details');
    const results=()=>[...host.querySelectorAll('output strong')].map(x=>x.textContent.replace('−','-'));
    const original=results();
    input.value=value;input.dispatchEvent(new w.Event('input'));
    assert.deepEqual(results(),[a,b],id);
    host.querySelector('.case-reset').click();
    assert.deepEqual(results(),original);
    assert(host.querySelector('a[href^="/tools/"]'));
  }
});
test('all lesson cards have an inline worked example, exercise and standalone destination',t=>{
  for(const topic of Object.keys(require('../content/lesson-details.cjs'))){
    const file='learn/'+topic+'-howto.html';
    const {d}=open(t,file);
    const cards=d.querySelectorAll('.lesson-card');
    assert.equal(cards.length,5);
    for(const card of cards){
      const link=card.querySelector('h3 a');
      assert(fs.existsSync('.'+link.pathname+'.html'),link.pathname);
      assert.match(card.querySelector('.read-lesson').textContent,/Worked example.+Try it/);
    }
    assert.equal(require('./lesson-readers.cjs').readers(read(file),topic),read(file));
  }
});
test('every bank question resolves to an existing review destination',t=>{
  const {w,d}=open(t,'trading-quizzes.html');
  const source=[...d.scripts].find(s=>s.textContent.includes('function finishQuiz()')).textContent;
  w.eval(source+'\nwindow.reviewDestinations=QUIZ_BANK.map(reviewLink);window.explanations=QUIZ_BANK.map(q=>q.explanation);');
  assert.equal(w.reviewDestinations.length,110);
  for(const text of w.explanations)assert.ok(text && !/^The correct answer is/i.test(text));
  assert.equal(new Set(w.explanations).size,w.reviewDestinations.length);
  for(const answer of w.reviewDestinations){
    const template=d.createElement('div');template.innerHTML=answer;
    const link=template.querySelector('a');
    assert(link);
    assert.doesNotMatch(link.textContent,/undefined|24 7/);
    const doc='.'+link.pathname+'.html';
    assert(fs.existsSync(doc),doc);
    if(link.hash)assert(read(doc).includes('id="'+link.hash.slice(1)+'"'));
  }
});
test('the anonymous report is reachable from both cards and does not grant a private workspace',t=>{
  const {d}=open(t,'calculator.html');
  for(const name of ['journal-analytics','trading-process-review']){
    const link=d.querySelector('#toolsGrid a[href="/tools/'+name+'#sample-report"]');
    assert(link);
    assert.doesNotMatch(link.textContent,/undefined|24 7/);
    const {d:page}=open(t,'.'+link.pathname+'.html');
    assert.match(page.querySelector('.tool-access').textContent,/Essential/);
    assert.match(page.getElementById('sample-report').textContent,/FICTIONAL DATA/);
    assert.deepEqual([...page.querySelectorAll('#sample-report details[open] dd')].map(n=>n.textContent),['$30.00','$5.00','1.20','$90.00']);
    assert.match(page.getElementById('sample-report').textContent,/3 of 5 checks complete · 60%/);
  }
});
test('signup follows account changes and never reports success for an older function or a failed request',async t=>{
  const {w,d}=open(t,'briefings.html');
  assert.equal(new URL(d.getElementById('daily-login').href).searchParams.get('returnTo'),'/briefings#daily-brief');
  const calls=[];
  w.consent=data=>new Promise((resolve,reject)=>calls.push({data,resolve,reject}));
  w.auth={};w.onAuthStateChanged=(_,cb)=>{w.change=user=>{w.auth.currentUser=user;cb(user);};};
  w.eval(read('assets/js/daily-brief.js').replace(/^import .*|^const consent=.*/gm,''));
  const button=d.getElementById('daily-choice'),status=d.getElementById('daily-state');
  const tick=()=>new Promise(r=>setImmediate(r));
  w.change(null);assert(button.hidden);
  w.change({uid:'alice'});w.change({uid:'bob'});
  calls.shift().resolve({data:{daily:true,active:true}});await tick();
  assert(button.hidden);
  calls.shift().resolve({data:{consent:true}});await tick();
  assert.match(status.textContent,/couldn’t confirm/);
  button.click();calls.shift().resolve({data:{daily:false,active:false}});await tick();
  button.click();assert.equal(calls[0].data.expectedUid,'bob');assert.equal(calls[0].data.action,'daily-set');
  calls.shift().reject(Error('offline'));await tick();assert.match(status.textContent,/couldn’t confirm/);
  button.click();calls.shift().resolve({data:{daily:true,active:false}});await tick();
  assert.match(status.textContent,/has not started/);
  button.click();assert.equal(calls[0].data.daily,false);
  w.change(null);calls.shift().resolve({data:{daily:false,active:true}});await tick();
  assert(button.hidden);assert(!d.getElementById('daily-login').hidden);
});
