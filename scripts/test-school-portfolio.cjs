'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const {JSDOM} = require('jsdom');
const read = f => fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8');
const lesson = require('../content/company-pages.cjs').find(page => page.key === 'schools').body;

test('student exercise remains in the static page and links to both simulations', () => {
  assert(read('schools.html').includes(lesson));
  assert(lesson.includes('/paper-trading'));
  assert(lesson.includes('/research/notebook#classroom'));
  assert(read('research/notebook.html').includes('id="classroom"'));
});

test('every scenario grades the position and portfolio independently and clears stale answers', t => {
  const dom = new JSDOM(lesson, {runScripts:'outside-only'});
  t.after(() => dom.window.close());
  const w = dom.window;
  const get = name => w.document.getElementById('class-'+name);
  const form = get('portfolio'), first = get('first'), total = get('total'), feedback = get('feedback');
  assert(form.hidden);
  w.eval(read('assets/js/school-portfolio.js'));
  assert(!form.hidden);
  const outcomes = [
    [[4400,10200], [3400,9600], [3600,9200], [4200,10000]],
    [[6600,10500], [5100,9200], [5400,9200], [6300,10200]],
    [[2200,9900], [1700,10000], [1800,9200], [2100,9800]]
  ];
  for (const [i, row] of outcomes.entries()) {
    get('mix').selectedIndex = i;
    get('mix').dispatchEvent(new w.Event('change'));
    for (const [j, [value, end]] of row.entries()) {
      get('move').selectedIndex = j;
      get('move').dispatchEvent(new w.Event('change'));
      assert.equal(first.value + total.value + feedback.textContent, '');
      form.requestSubmit();
      assert.equal(feedback.textContent, '');
      first.value = value;
      total.value = end - 2000;
      form.requestSubmit();
      assert.match(feedback.textContent, /^1 of 2 correct/);
      total.value = end;
      total.dispatchEvent(new w.Event('input', {bubbles:true}));
      assert.equal(feedback.textContent, '');
      form.requestSubmit();
      assert.match(feedback.textContent, /^2 of 2 correct/);
      assert(feedback.textContent.includes('(' + (end-10000)/100 + '%)'));
    }
  }
  form.reset();
  assert.equal(first.value + total.value + feedback.textContent, '');
});
