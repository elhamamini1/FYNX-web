'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const read = path => fs.readFileSync(path, 'utf8');
const enhance = read('assets/js/learning-center.js');
const topics = ['stocks', 'funds', 'futures', 'forex', 'crypto', 'indices', 'bonds', 'economy', 'options'];

function open(path) {
  const html = read('learn/' + path.split('?')[0] + '.html');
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
      assert.equal(d.querySelectorAll('.study-layout a[aria-current=page]').length, 2);
      assert.deepEqual([...d.querySelectorAll('#topicChips a')].map(a => a.pathname), topics.map(name => '/learn/' + name + '-' + section));
      assert.deepEqual([...d.querySelectorAll('.study-sections a')].map(a => a.pathname), ['howto', 'quizzes', 'glossary'].map(key => '/learn/' + topic + '-' + key));
      assert.equal(d.querySelector('.study-sections .active').pathname, '/learn/' + page);
      assert.equal(d.querySelectorAll('.study-count').length, 3);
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
        terms.forEach(term => assert.equal(term.querySelector('a').hash, '#' + term.id));
        search.value = 'not-a-glossary-entry';
        search.dispatchEvent(new w.Event('input'));
        assert.ok(terms.every(term => term.hidden));
        search.value = terms[0].querySelector('strong').textContent.toUpperCase();
        search.dispatchEvent(new w.Event('input'));
        assert.equal(terms[0].hidden, false);
        d.querySelector('.study-toolbar button').click();
        assert.ok(terms.every(term => !term.hidden));
      }
    } finally {
      w.close();
    }
  }
});

test('query template preserves selected market and section', () => {
  const {d, w} = open('topic?topic=options&section=quizzes');
  try {
    assert.equal(d.querySelector('#topicChips .active').pathname, '/learn/options-quizzes');
    assert.equal(d.querySelectorAll('button.opt').length, 20);
  } finally { w.close(); }
});
