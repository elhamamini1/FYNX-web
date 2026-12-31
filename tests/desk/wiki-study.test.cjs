'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),{JSDOM}=require('jsdom');
const paths=require('../../assets/js/desk/learn-paths-data.js');
const routes=new Set(Object.values(require('../../assets/config/url-routes.json')));
test('workshops use genuine internal routes, complete prompts and four validated answers',()=>{
  const newPaths=paths.PATHS.slice(12);
  assert.equal(newPaths.length,11);
  assert.equal(new Set(paths.PATHS.map(p=>p.id)).size,paths.PATHS.length);
  for (const p of paths.PATHS) assert(['Beginner','Intermediate','Advanced','Professional'].includes(p.level));
  for(const p of newPaths){
    assert.equal(p.quiz.length,4);
    for(const [i,x] of p.steps.entries()){
      assert(routes.has(x.url),x.url);
      assert(p.quiz[i].ask.includes(x.body[0]));
      assert(p.quiz[i].options[p.quiz[i].answer]);
    }
    assert(paths.grade(p,p.quiz.map(q=>q.answer)).passed);
  }
});
test('save a lesson, review a card, complete a course and restore progress without a certificate name',t=>{
  const dom=new JSDOM('<button id="path-large"></button><p id="path-status"></p><div id="path-list"></div><section id="path-view"></section>',{url:'https://example.test/learn/paths#literacy',runScripts:'outside-only'});
  const w=dom.window,d=w.document;
  t.after(()=>w.close());
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  for(const file of ['common','academy','learn-paths-data','exercises','learn-paths']) w.eval(fs.readFileSync(__dirname+'/../../assets/js/desk/'+file+'.js','utf8'));
  const buttons=d.querySelectorAll('[data-flashcards] button');
  buttons[0].click();
  assert.equal(buttons[0].getAttribute('aria-expanded'),'true');
  buttons[1].click();
  assert.equal(buttons[0].getAttribute('aria-expanded'),'false');
  d.querySelector('[data-bookmark]').click();
  assert(d.querySelector('a[href="#literacy/cash"]'));
  d.querySelectorAll('[data-step]').forEach(b=>b.click());
  const form=d.querySelector('.dk-quiz');
  [0,1,2,0].forEach((answer,i)=>{form.elements['q'+i].value=String(answer);});
  form.querySelector('button[type=submit]').click();
  assert.match(d.querySelector('.dk-certificate').textContent,/Not a professional/);
  const name=d.querySelector('[data-cert] input');
  name.value='Example Reader';
  name.dispatchEvent(new w.Event('input'));
  const stored=w.localStorage.getItem('fynx.desk.paths.v1');
  assert(!stored.includes('Example Reader'));
  assert.deepEqual(JSON.parse(stored).literacy.saved,['cash']);
  assert(paths.progress(paths.PATHS.find(p=>p.id==='literacy'),JSON.parse(stored)).complete);
  const pick=d.querySelector('#course-level');
  pick.value='Professional';
  pick.dispatchEvent(new w.Event('change'));
  assert.equal(d.querySelectorAll('#path-list article:not([hidden])').length,paths.PATHS.filter(p=>p.level==='Professional').length);
});
