'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const read = path => fs.readFileSync(path, 'utf8');
const enhance = read('assets/js/learning-center.js');
const topics = ['stocks', 'funds', 'futures', 'forex', 'crypto', 'indices', 'bonds', 'economy', 'options'];

function open(path, html = read('learn/' + path.split('?')[0] + '.html')) {
  const dom = new JSDOM(html, {url: 'https://fynxnews.com/learn/' + path, runScripts: 'outside-only'});
  const w = dom.window;
  const d = w.document;
  w.eval([...d.scripts].find(script => script.textContent.includes('function renderKpis()')).textContent);
  w.eval(enhance);
  return {d, w};
}

for (const topic of topics) test(topic + ' has working study links, inline lessons, practice and term search', () => {
  for (const section of ['howto', 'quizzes', 'glossary']) {
    const page = topic + '-' + section;
    const {d, w} = open(page);
    try {
      const sectionRow = section === 'glossary' ? '.study-rail .chips' : '.study-sections';
      assert.equal(d.querySelectorAll('#topicChips a[aria-current=page]').length, 1);
      assert.equal(d.querySelectorAll(sectionRow + ' a[aria-current=page]').length, 1);
      assert.deepEqual([...d.querySelectorAll('#topicChips a')].map(a => a.pathname), topics.map(name => '/learn/' + name + '-' + section));
      assert.deepEqual([...d.querySelectorAll(sectionRow + ' a')].map(a => a.pathname), ['howto', 'quizzes', 'glossary'].map(key => '/learn/' + topic + '-' + key));
      assert.equal(d.querySelector(sectionRow + ' .active').pathname, '/learn/' + page);
      assert.deepEqual([...d.querySelectorAll(sectionRow + ' a')].map(a => a.textContent.trim()), ['How to Trade', 'Trading Quizzes', 'Glossary']);
      if (section !== 'glossary') assert.equal(d.querySelector('#topicChips').nextElementSibling, d.querySelector('.study-sections'));
      assert.equal(d.querySelectorAll('#kpis .kpi:not([hidden])').length, 5);
      if (section === 'howto') {
        const button = d.querySelector('.study-action');
        const lessons = [...d.querySelectorAll('.read-lesson')];
        assert.equal(lessons.length, 5);
        button.click();
        assert.ok(lessons.every(lesson => lesson.open));
        button.click();
        assert.ok(lessons.every(lesson => !lesson.open));
      } else if (section === 'quizzes') {
        const cards = [...d.querySelectorAll('.quiz-card')];
        const [review, reset] = d.querySelectorAll('.study-toolbar button');
        const status = d.querySelector('.study-status');
        assert.equal(cards.length, 5);
        cards.forEach(card => {
          const buttons = card.querySelectorAll('button.opt');
          const correct = Number(card.dataset.answer);
          const feedback = card.querySelector('.answer');
          assert.ok(correct >= 0 && correct < buttons.length);
          assert.equal(feedback.hidden, true);
          buttons[correct].click();
          assert.equal(feedback.hidden, false);
          assert.equal(feedback.querySelector('.study-result').textContent, 'Correct');
          assert.equal(feedback.querySelector('strong:nth-of-type(2)').nextSibling.textContent.trim(), buttons[correct].lastChild.textContent);
          buttons[(correct + 1) % buttons.length].click();
          assert.equal(card.querySelector('.is-wrong'), null);
        });
        assert.match(status.textContent, /5 of 5 answered · 5 correct/);
        reset.click();
        assert.equal(d.querySelectorAll('.answer[hidden]').length, 5);
        const wrong = (Number(cards[0].dataset.answer) + 1) % 4;
        cards[0].querySelectorAll('.opt')[wrong].click();
        assert.equal(cards[0].querySelector('.study-result').textContent, 'Incorrect');
        review.click();
        assert.match(status.textContent, /1 of 5 answered · 0 correct/);
        assert.equal(d.querySelectorAll('.answer[hidden]').length, 0);
        assert.equal(new URL(d.querySelector('.panel a').href).searchParams.get('topic'), topic);
      } else {
        const search = d.querySelector('.study-filter');
        const terms = [...d.querySelectorAll('.glossary .term')];
        assert.ok(terms.length > 0);
        assert.equal(d.querySelectorAll('.study-filter').length, 1);
        assert.equal(d.querySelectorAll('.glossary .term-link').length, terms.length);
        terms.forEach(term => assert.equal(term.parentElement.querySelector('.term-link').hash, '#' + term.id));
        assert.equal(d.querySelectorAll('.definitions ~ details.study-guide').length, 1);
        search.value = 'not-a-glossary-entry';
        search.dispatchEvent(new w.Event('input'));
        assert.ok(terms.every(term => term.parentElement.hidden));
        search.value = terms[0].querySelector('strong').textContent.toUpperCase();
        search.dispatchEvent(new w.Event('input'));
        assert.equal(terms[0].parentElement.hidden, false);
        search.value = '';
        search.dispatchEvent(new w.Event('input'));
        assert.ok(terms.every(term => !term.parentElement.hidden));
      }
    } finally {
      w.close();
    }
  }
});

test('a glossary built from the topic template survives a second load with one filter', () => {
  const page = new JSDOM(read('learn/topic.html'), {
    url: 'https://fynxnews.com/learn/topic?topic=options&section=glossary',
    runScripts: 'outside-only'
  });
  try {
    const {document} = page.window;
    document.body.dataset.learningTopic = 'options';
    document.body.dataset.learningSection = 'glossary';
    for (const script of document.querySelectorAll('script:not([src]):not([type])')) {
      page.window.eval(script.textContent);
    }
    const {d, w} = open('options-glossary', page.serialize());
    try {
      assert.equal(d.querySelectorAll('link[data-study-layout]').length, 0);
      assert.equal(d.querySelectorAll('.study-filter').length, 1);
      assert.equal(d.querySelectorAll('a[href="#term-theta"]').length, 1);
      assert.equal(d.querySelectorAll('.study-rail #chipGlossary').length, 1);
      assert.equal(d.querySelector('h1').textContent, document.querySelector('h1').textContent);
    } finally { w.close(); }
  } finally { page.window.close(); }
});

test('query template preserves selected market and section', () => {
  const {d, w} = open('topic?topic=options&section=quizzes');
  try {
    assert.equal(d.querySelector('#topicChips .active').pathname, '/learn/options-quizzes');
    assert.equal(d.querySelectorAll('button.opt').length, 20);
  } finally { w.close(); }
});

test('the Learn hub has one glossary entry and one reset handler per example', () => {
  const dom = new JSDOM(read('learn.html'), {runScripts: 'outside-only', url: 'https://fynxnews.com/learn'});
  try {
    const d = dom.window.document;
    assert.equal(d.querySelectorAll('main a[href="/trading-glossary"]').length, 1);
    assert.equal(d.querySelectorAll('.hub-intro a[href="#worked-cases"]').length, 1);
    assert.equal(d.querySelectorAll('.learn-shortcuts').length, 0);
    const scripts = [...d.scripts].filter(script => script.textContent.includes('reset.className="case-reset"'));
    assert.equal(scripts.length, 1);
    dom.window.eval(scripts[0].textContent);
    const ranges = d.querySelectorAll('#worked-cases input[type=range]');
    assert.equal(ranges.length, 5);
    assert.equal(d.querySelectorAll('#worked-cases .case-reset').length, ranges.length);
    for (const input of ranges) {
      const button = input.nextElementSibling.nextElementSibling;
      input.value = input.defaultValue === input.max ? input.min : input.max;
      button.click();
      assert.equal(input.value, input.defaultValue);
    }
  } finally { dom.window.close(); }
});

test('query glossary keeps one link per term and one search control', () => {
  const {d,w} = open('topic?topic=options&section=glossary');
  try {
    w.eval(enhance);
    assert.equal(d.querySelectorAll('.study-filter').length, 1);
    assert.equal(d.querySelectorAll('a[href="#term-theta"]').length, 1);
    assert.equal(d.querySelectorAll('.study-rail a[href="/learn"]').length, 1);
    assert.equal(d.querySelectorAll('#topicChips a').length, 9);
  } finally { w.close(); }
});
