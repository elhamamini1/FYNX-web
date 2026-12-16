'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const read = p => fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const code = read('assets/js/glossary-study.js');

function open(t, before, setup) {
  const dom = new JSDOM(read('trading-glossary.html'),{runScripts:'outside-only',url:'https://www.fynxfinanceworld.com/trading-glossary'});
  t.after(() => dom.window.close());
  const doc=dom.window.document;
  const id=name=>doc.getElementById('glossary-study'+(name?'-'+name:''));
  const cards=[...doc.querySelectorAll('.glossary-grid > .term-card')];
  assert.equal(id().hidden,true);
  assert.equal(id('link').hidden,true);
  before?.(cards);
  setup?.(dom.window);
  dom.window.eval(code);
  const change=value=>{
    id('topic').value=value;
    id('topic').dispatchEvent(new dom.window.Event('change',{bubbles:true}));
  };
  return {doc,id,cards,change};
}

test('public Explore links to the glossary and initial card uses just its core definitions',t=>{
  const explore=new JSDOM(read('explore.html'));
  t.after(()=>explore.window.close());
  assert.ok(explore.window.document.querySelector('a[href="/trading-glossary"]'));
  const p=open(t);
  assert.equal(p.id().hidden,false);
  assert.equal(p.id('link').hidden,false);
  assert.equal(p.id('term').textContent,p.cards[0].querySelector('h3').textContent);
  assert.match(p.id('position').textContent,new RegExp('Term 1 of '+p.cards.length+'$'));
  assert.equal(p.id('definition').hidden,true);
  assert.equal(p.id('definition').textContent,'');
  assert.equal(p.id('reveal').getAttribute('aria-expanded'),'false');
  assert.doesNotMatch(code,/fetch\s*\(|XMLHttpRequest|sessionStorage|history\./);
});

test('reveal and hide do not change the original definition or focus; Next clears it',t=>{
  const p=open(t);
  const reveal=p.id('reveal');
  const definition=p.id('definition');
  const original=p.cards[0].querySelector('p').textContent.trim();
  reveal.focus();
  reveal.click();
  assert.equal(p.doc.activeElement,reveal);
  assert.equal(definition.hidden,false);
  assert.equal(definition.textContent,original);
  assert.equal(reveal.getAttribute('aria-expanded'),'true');
  reveal.click();
  assert.equal(definition.hidden,true);
  reveal.click();
  p.id('next').click();
  assert.equal(definition.hidden,true);
  assert.equal(definition.textContent,'');
  assert.equal(reveal.getAttribute('aria-expanded'),'false');
  assert.equal(p.id('term').textContent,p.cards[1].querySelector('h3').textContent);
  assert.equal(p.cards[0].querySelector('p').textContent.trim(),original);
});

test('topic selection resets the card and does not depend on glossary search visibility',t=>{
  const p=open(t,cards=>{
    for(const card of cards) card.hidden=true;
  });
  const risk=p.cards.filter(card=>card.querySelector('.badge').textContent.trim()==='Risk');
  assert.ok(risk.length>1);
  p.id('reveal').click();
  p.change('Risk');
  assert.equal(p.id('definition').hidden,true);
  assert.equal(p.id('term').textContent,risk[0].querySelector('h3').textContent);
  assert.equal(p.id('position').textContent,'Risk · Term 1 of '+risk.length);
  p.id('back').click();
  assert.equal(p.id('term').textContent,risk.at(-1).querySelector('h3').textContent);
  assert.equal(p.id('next').textContent,'Start deck over');
  p.id('next').click();
  assert.equal(p.id('term').textContent,risk[0].querySelector('h3').textContent);
  assert.equal(p.cards.filter(card=>card.hidden).length,p.cards.length);
  p.change('');
  assert.equal(p.id('term').textContent,p.cards[0].querySelector('h3').textContent);
});

test('a term with multiple topics appears in each subject deck without duplicating the card',t=>{
  const p=open(t);
  const shared=p.cards.find(card=>card.querySelector('h3')?.textContent.trim()==='Market Cap');
  assert.equal(shared.querySelector('.badge').textContent.trim(),'Stocks/Crypto');
  const definition=shared.querySelector('p').textContent.trim();
  const labels=[...p.id('topic').options].map(option=>option.value);
  for(const label of ['Crypto','Stocks','Stocks/Crypto']){
    assert.equal(labels.filter(option=>option===label).length,1);
    const expected=p.cards.filter(card=>{
      const tag=card.querySelector('.badge').textContent.trim();
      return tag===label || tag.split('/').map(part=>part.trim()).includes(label);
    }).map(card=>card.querySelector('h3').textContent.trim());
    p.change(label);
    const visited=[];
    for(let i=0;i<expected.length;i++){
      const current=p.id('term').textContent;
      visited.push(current);
      if(current==='Market Cap'){
        assert.equal(p.id('definition').hidden,true);
        p.id('reveal').click();
        assert.equal(p.id('definition').textContent,definition);
      }
      if(i+1<expected.length) p.id('next').click();
    }
    assert.deepEqual(visited,expected);
    assert.equal(visited.filter(term=>term==='Market Cap').length,1);
    assert.equal(p.id('next').disabled,expected.length===1);
  }
});


test('shuffle visits each selected term once, hides the answer, and preserves original order when changing topics',t=>{
  const p=open(t,cards=>{cards[0].ownerDocument.defaultView.Math.random=()=>0;});
  const expected=p.cards.filter(card=>card.querySelector('.badge').textContent.trim()==='Risk').map(card=>card.querySelector('h3').textContent.trim());
  assert.ok(expected.length>1);
  p.change('Risk');
  p.id('reveal').click();
  const shuffle=p.id('shuffle');
  shuffle.focus();
  shuffle.click();
  assert.equal(p.doc.activeElement,shuffle);
  assert.equal(p.id('definition').hidden,true);
  assert.equal(p.id('reveal').getAttribute('aria-expanded'),'false');
  assert.equal(p.id('term').textContent,expected[1]);
  const visited=[];
  for(let i=0;i<expected.length;i++){
    visited.push(p.id('term').textContent);
    p.id('next').click();
  }
  assert.deepEqual(visited.slice().sort(),expected.slice().sort());
  assert.equal(p.id('term').textContent,visited[0]);
  p.change('');
  assert.equal(p.id('term').textContent,p.cards[0].querySelector('h3').textContent.trim());
  p.change('Risk');
  assert.equal(p.id('term').textContent,expected[0]);
  const singleton=[...p.id('topic').options].map(option=>option.value).find(topic=>topic && p.cards.filter(card=>{
    const tag=card.querySelector('.badge').textContent.trim();
    return tag===topic || tag.split('/').map(part=>part.trim()).includes(topic);
  }).length===1);
  if(singleton){
    p.change(singleton);
    assert.equal(shuffle.disabled,true);
    p.change('');
    assert.equal(shuffle.disabled,false);
  }
});

test('the public alphabet names its links and focuses existing letter fragments without changing tab order',t=>{
 const dom=new JSDOM(read('trading-glossary.html'));
 t.after(()=>dom.window.close());
 const {document}=dom.window;
 const nav=document.querySelector('nav.alpha-nav');
 assert.equal(nav.getAttribute('aria-label'),'Glossary alphabet');
 const links=[...nav.querySelectorAll('a')];
 const sections=[...document.querySelectorAll('section[id^="letter-"]')];
 assert.equal(links.length,sections.length);
 assert.ok(links.length>10);
 for(const [i,link] of links.entries()){
  const label='Terms starting with '+link.textContent.trim();
  assert.equal(link.getAttribute('aria-label'),label);
  assert.equal(link.getAttribute('href'),'#'+sections[i].id);
  assert.equal(sections[i].getAttribute('aria-label'),label);
  assert.equal(sections[i].getAttribute('role'),'group');
  assert.equal(sections[i].tabIndex,-1);
  assert.equal(sections[i].getAttribute('tabindex'),'-1');
  sections[i].focus();
  assert.equal(document.activeElement,sections[i]);
 }
});

const reviewKey='fynx:glossary-review:v1:en';
test('marked cards form their own deck and removing the last returns to all terms',t=>{
  const p=open(t), first=p.id('term').textContent, mark=p.id('mark');
  mark.focus();mark.click();
  assert.equal(p.doc.activeElement,mark);
  assert.equal(mark.textContent,'Remove from review');
  p.id('next').click();
  const second=p.id('term').textContent;
  mark.click();
  p.change('__review__');
  assert.equal(p.id('term').textContent,first);
  p.id('reveal').click();mark.click();
  assert.equal(p.id('term').textContent,second);
  assert.equal(p.id('definition').hidden,true);
  mark.click();
  assert.equal(p.id('topic').value,'');
  assert.equal(p.id('term').textContent,first);
  assert.match(p.id('review-status').textContent,/No marked terms left/);
  assert.equal(p.doc.activeElement,mark);
});
test('stored cards reopen, duplicates and unknown entries are ignored',t=>{
  const p=open(t,undefined,w=>{
    const first=w.document.querySelector('.glossary-grid > .term-card');
    const key=JSON.stringify([first.querySelector('h3').textContent.trim(),first.querySelector('.badge').textContent.trim()]);
    w.localStorage.setItem(reviewKey,JSON.stringify([key,key,'not a card',true]));
  });
  const opt=p.id('topic').querySelector('[value="__review__"]');
  assert.equal(opt.textContent,'Marked for review (1)');
  p.change('__review__');
  assert.equal(p.id('next').disabled,true);
  assert.equal(p.id('mark').textContent,'Remove from review');
});
test('unreadable storage leaves the feature usable without falsely reporting persistence',t=>{
  const p=open(t,undefined,w=>Object.defineProperty(w,'localStorage',{get(){throw Error('storage disabled');}}));
  p.id('mark').click();
  assert.match(p.id('review-status').textContent,/until this page reloads/);
  p.change('__review__');
  assert.equal(p.id('mark').textContent,'Remove from review');
});
