'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname,'..');
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const sections = require('../assets/js/public-sections.js');
const entries = sections.groups.flatMap(g => g.entries);
const routes = entries.map(e => e.path);
const actions = require('../content/section-actions.cjs');
const matches = require('../assets/js/content-relevance.js').matchesTopic;

function view(t, url, html, scripts) {
  const dom = new JSDOM(html, {url:'https://fynxnews.com'+url, runScripts:'outside-only'});
  t.after(() => dom.window.close());
  dom.window.HTMLElement.prototype.scrollIntoView = function () {};
  for (const script of scripts) dom.window.eval(read('assets/js/'+script+'.js'));
  return dom.window.document;
}

test('The section directory keeps one link per destination and includes each specialized market view', () => {
  assert.equal(routes.length, new Set(routes).size);
  for (const p of ['/markets/stock-lists','/markets/stock-ideas#daily','/markets/funds',
    '/markets/funds#mutual-top','/markets/funds#etf-top','/markets/funds#strategies',
    '/markets/options-calendar','/markets/trending?by=volume','/markets/breadth?by=high',
    '/screener?theme=software','/screener?theme=ai','/screener?theme=miners','/screener?cap=small',
    '/lists#latin-america','/lists#middle-east','/markets/rankings?market=canada',
    '/personal-finance/retirement-accounts#locations','/finance-map/cryptocurrency','/news/puzzles#forecast']) {
    assert.ok(routes.includes(p),p);
  }
  const lists = routes.filter(p => p.startsWith('/markets/stock-lists?list='));
  assert.equal(lists.length,16);
  const script = read('assets/js/desk/stock-lists.js');
  for (const p of lists) assert.ok(script.includes(p.split('=')[1]+':['),p);
  for (const type of ['car','home','life','renters','pet','travel','warranty']) {
    assert.ok(routes.includes('/personal-finance/insurance#compare-'+type),type);
  }
});

test('Topic filters use the same alternate terms without duplicate calculator or simulator rows', t => {
  const doc = view(t,'/topics',read('topics.html'),['company-pages']);
  const input = doc.querySelector('#cp-topic');
  for (const [term,p] of [['virtual stock exchange','/paper-trading'],['mortgage calculator','/news/real-estate#calculators'],
    ['multiple quotes','/markets/compare'],['fund comparison','/tools/fund-comparison'],['rising profit estimates','/markets/stock-lists?list=revisions']]) {
    input.value = term;
    input.dispatchEvent(new doc.defaultView.Event('input'));
    assert.equal(doc.querySelectorAll('#cp-topic-list li:not([hidden]) a[href="'+p+'"]').length,1,term);
  }
});

test('Industry and equity coverage requires relevant titles, including word boundaries', () => {
  for (const [slug,good,bad] of [
    ['ai-stocks','Nasdaq rally lifts AI stocks as spending rises','Dubai stocks climb after air traffic resumes'],
    ['magnificent-seven','Magnificent Seven stocks rise after earnings','Film festival celebrates The Magnificent Seven'],
    ['software','Cloud software companies adopt usage pricing','New smartphones go on sale this weekend']]) {
    assert.equal(matches({title:good},slug),true);
    assert.equal(matches({title:bad},slug),false);
    assert.ok(routes.includes('/news/'+slug));
    assert.ok(read('news/'+slug+'.html').includes('data-newsroom-stories'));
    assert.ok(read('scripts/news-topics.txt').includes(slug));
  }
});

test('Section shortcuts open the intended panels, with outside links marked as such', t => {
  for (const [slug,hash] of [['residential','listings'],['press-releases','newswires'],['financial-advisors','advisor-careers'],['personal-finance','money-questions']]) {
    const url = '/news/'+slug+'#'+hash;
    assert.ok(routes.includes(url));
    const doc = view(t,url,read('news/'+slug+'.html'),['section-actions']);
    assert.ok(doc.getElementById(hash).open);
    for (const a of doc.querySelectorAll('.section-action a[href^="https:"]')) {
      assert.equal(a.target,'_blank');
      assert.ok(a.relList.contains('noopener'));
    }
  }
});

test('Property comparisons stay on the page and the external lookup sends only a five-digit ZIP code', t => {
  const doc = view(t,'/news/residential#listings',actions.residential,['section-actions']);
  const submit = form => doc.getElementById(form).dispatchEvent(new doc.defaultView.Event('submit',{cancelable:true}));
  const result = doc.querySelector('#listing-compare output');
  assert.equal(submit('listing-compare'),false);
  assert.match(result.textContent,/positive/);
  for (const [id,v] of Object.entries({priceA:200000,areaA:1000,priceB:450000,areaB:1500})) doc.getElementById(id).value = v;
  assert.equal(submit('listing-compare'),false);
  assert.match(result.textContent,/Home A costs \$100.00 less/);
  doc.getElementById('listing-zip').value = '12/a';
  assert.equal(submit('listing-search'),false);
  doc.getElementById('listing-zip').value = '02108';
  assert.ok(submit('listing-search'));
  assert.equal(doc.getElementById('listing-search').action,'https://www.realtor.com/realestateandhomes-search/02108');
  assert.equal(doc.querySelectorAll('#listing-search [name]').length,0);
  assert.equal(doc.defaultView.localStorage.length,0);
});

test('Stock practice links open individual lessons and preserve progress and quiz scoring', t => {
  const prefix = '/learn/paths#stock-practice/';
  const doc = view(t,prefix+'short',read('learn/paths.html'),['desk/common','desk/learn-paths-data','desk/learn-paths']);
  const w = doc.defaultView;
  assert.equal(doc.querySelectorAll('.dk-steps > li').length,12);
  for (const route of routes.filter(r=>r.startsWith(prefix))) {
    w.history.replaceState(null,'',route);
    w.dispatchEvent(new w.Event('hashchange'));
    const row = doc.querySelector('[data-step="'+route.slice(prefix.length)+'"]').closest('li');
    assert.ok(row.querySelector('details').open);
    assert.equal(row.querySelector('h4'),doc.activeElement);
    assert.ok(row.querySelector('details a[href]'));
  }
  doc.querySelector('[data-step="short"]').click();
  const quiz = doc.querySelector('.dk-quiz');
  [1,0,2,1].forEach((value,i)=>{ quiz.elements['q'+i].value = String(value); });
  quiz.dispatchEvent(new w.Event('submit',{cancelable:true}));
  assert.match(quiz.textContent,/4 of 4 right/);
  const saved = JSON.parse(w.localStorage.getItem('fynx.desk.paths.v1'))['stock-practice'];
  assert.deepEqual(saved.steps,['short']);
  assert.ok(saved.passed);
});
