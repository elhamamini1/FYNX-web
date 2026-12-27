'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const P = require('../assets/js/puzzles.js');

test('every sudoku has exactly one solution and the requested number of clues, and the same seed gives the same puzzle', () => {
  for (const [level, givens] of [['easy', 40], ['medium', 32], ['hard', 27]]) {
    const g = P.sudoku('test-' + level, level);
    assert.equal(P.countSolutions(g.puzzle), 1);
    assert.ok(g.puzzle.filter(Boolean).length >= givens && g.puzzle.filter(Boolean).length <= givens + 3, level);
    assert.equal(P.conflicts(g.solution).size, 0);
    g.puzzle.forEach((v, i) => { if (v) assert.equal(v, g.solution[i]); });
    assert.deepEqual(P.sudoku('test-' + level, level).puzzle, g.puzzle);
  }
  const grid = new Array(81).fill(0); grid[0] = 5; grid[8] = 5;
  assert.deepEqual([...P.conflicts(grid)].sort((a, b) => a - b), [0, 8]);
});

test('market math answers match their worked solutions', () => {
  const r = P.rng('math');
  for (let i = 0; i < 300; i++) {
    const level = ['easy', 'medium', 'hard'][i % 3];
    const q = P.mathProblem(r, level);
    assert.ok(Number.isFinite(q.answer), q.q);
    assert.ok(P.checkNumber(String(q.answer), q), q.q);
    assert.ok(!P.checkNumber(String(q.answer + q.tol * 3 + 1), q), q.q);
    if (/dividend yield/.test(q.q)) assert.ok(q.answer > 0 && q.answer <= 10.5, 'realistic yield: ' + q.q);
  }
  const loss = P.MATH.recover(() => 0, 'easy');
  assert.equal(loss.answer, 11.1, 'a 10% loss needs 11.1% to recover');
  assert.ok(P.checkNumber('11.1%', loss) && P.checkNumber(' 11.1 ', loss));
  const grow = P.MATH.compound(() => 0, 'easy');
  assert.equal(grow.answer, 1103, '$1,000 at 5% for 2 years');
  assert.ok(P.checkNumber('$1,103', grow) && P.checkNumber('1102', grow) && !P.checkNumber('1100', grow));
});

test('content is complete: trivia has one right answer among unique options, words fit their clues', () => {
  const levels = {};
  for (const t of P.TRIVIA) {
    levels[t.level] = (levels[t.level] || 0) + 1;
    const options = [t.answer, ...t.wrong];
    assert.equal(new Set(options).size, options.length, t.question);
    assert.ok(t.why.length > 20, t.question);
  }
  assert.ok(levels.easy >= 8 && levels.medium >= 8 && levels.hard >= 8);
  for (const w of P.WORDS) {
    assert.match(w.answer, /^[A-Z]+$/);
    assert.ok(!w.clue.toUpperCase().includes(w.answer), 'the clue does not give away ' + w.answer);
  }
});

test('the daily set is the same all day, and streaks count consecutive days', () => {
  assert.deepEqual(P.dailySet('2026-12-21').map(q => q.type), ['trivia', 'word', 'math', 'trivia', 'math']);
  assert.deepEqual(JSON.stringify(P.dailySet('2026-12-21')), JSON.stringify(P.dailySet('2026-12-21')));
  assert.notDeepEqual(JSON.stringify(P.dailySet('2026-12-21')), JSON.stringify(P.dailySet('2026-12-22')));
  let d = P.recordDaily({}, '2026-12-20', 3, 5);
  d = P.recordDaily(d, '2026-12-21', 5, 5);
  assert.deepEqual(d.streak, {last: '2026-12-21', count: 2, best: 2});
  d = P.recordDaily(d, '2026-12-23', 4, 5);
  assert.deepEqual(d.streak, {last: '2026-12-23', count: 1, best: 2}, 'a missed day restarts the streak');
  assert.deepEqual(d.daily['2026-12-21'], {score: 5, total: 5});
});

const windows = [];
test.after(() => windows.forEach(w => w.close()));
function page(hash = '') {
  const dom = new JSDOM('<!doctype html><main><div data-world-feature="puzzles"></div></main>', {url: 'https://fynxnews.com/news/puzzles' + hash, runScripts: 'outside-only'});
  const w = dom.window;
  windows.push(w);
  w.eval(fs.readFileSync(path.join(__dirname, '../assets/js/puzzles.js'), 'utf8'));
  return w;
}

test('the daily challenge scores five one-try questions and saves the result and streak', () => {
  const w = page();
  const day = new Date(2026, 11, 21, 9);
  w.FynxPuzzles.mount(w.document.querySelector('[data-world-feature]'), {now: () => day});
  const d = w.document;
  const set = P.dailySet('2026-12-21');
  for (const [i, q] of set.entries()) {
    if (q.type === 'trivia') [...d.querySelectorAll('.pz-options button')].find(b => b.textContent === q.item.answer).click();
    else {
      d.querySelector('.pz-form input').value = q.type === 'word' ? q.item.answer.toLowerCase() : String(q.item.answer);
      d.querySelector('.pz-form').dispatchEvent(new w.Event('submit', {cancelable: true}));
    }
    if (i < set.length - 1) d.querySelector('.pz-next').click();
  }
  assert.match(d.querySelector('.pz-stage').textContent, /Done: 5 out of 5/);
  const saved = JSON.parse(w.localStorage.getItem('fynx.puzzles.v1'));
  assert.deepEqual(saved.daily['2026-12-21'], {score: 5, total: 5});
  assert.equal(saved.streak.count, 1);
  assert.match(d.querySelector('.pz-stats').textContent, /5\/5 today · Streak: 1 day/);
  // Coming back the same day shows the result instead of a second attempt.
  w.FynxPuzzles.mount(d.querySelector('[data-world-feature]'), {now: () => day});
  assert.match(d.querySelector('.pz-stage').textContent, /You scored 5 out of 5 today/);
});

test('a wrong trivia answer is marked, the right one shown, and the tally saved; sudoku opens from its link', () => {
  let w = page('#trivia');
  w.FynxPuzzles.mount(w.document.querySelector('[data-world-feature]'));
  const d = w.document;
  assert.equal(d.querySelector('.pz-tabs [aria-pressed=true]').textContent, 'Finance trivia');
  const question = d.querySelector('.pz-q h3').textContent;
  const item = P.TRIVIA.find(t => t.question === question);
  [...d.querySelectorAll('.pz-options button')].find(b => b.textContent !== item.answer).click();
  assert.ok(d.querySelector('.pz-options .is-right').textContent === item.answer);
  assert.match(d.querySelector('.pz-result').textContent, /^Not quite/);
  assert.deepEqual(JSON.parse(w.localStorage.getItem('fynx.puzzles.v1')).totals.trivia, {played: 1, correct: 0});

  w = page('#sudoku');
  w.FynxPuzzles.mount(w.document.querySelector('[data-world-feature]'));
  const cells = [...w.document.querySelectorAll('.pz-cell')];
  assert.equal(cells.length, 81);
  const open = cells.find(c => !c.readOnly);
  open.value = 'x7'; open.dispatchEvent(new w.Event('input'));
  assert.equal(open.value, '7', 'only digits 1–9 are kept');
  assert.equal(w.document.querySelectorAll('[role=row]').length, 9);
});

const C = require('../assets/js/crossword.js');
test('every daily crossword connects, and every run of letters is an answer with a clue', () => {
  for (const {answer, clue} of C.WORDS) { assert.match(answer, /^[A-Z]{3,10}$/); assert.ok(!clue.toUpperCase().includes(answer), answer); }
  for (let d = 0; d < 60; d++) {
    const g = C.build('2027-' + d), runs = [];
    for (const down of [false, true]) for (let a = 0; a < (down ? g.width : g.height); a++) {
      let run = '';
      for (let b = 0; b <= (down ? g.height : g.width); b++) { const c = b < (down ? g.height : g.width) ? g.cells[down ? b * g.width + a : a * g.width + b] : ''; if (c) run += c; else { if (run.length > 1) runs.push(run); run = ''; } }
    }
    assert.deepEqual(runs.sort(), g.words.map(w => w.answer).sort()); assert.ok(g.words.length >= 9 && g.width <= 10);
    assert.deepEqual(C.build('2027-' + d).cells, g.cells);
  }
});

test('the crossword opens from its link, keeps the letters of the day, checks them and records a finish', () => {
  const day = new Date(2026, 11, 26, 9), g = C.build('2026-12-26');
  const w = page('#crossword'); w.eval(fs.readFileSync(path.join(__dirname, '../assets/js/crossword.js'), 'utf8'));
  const d = w.document, host = d.querySelector('[data-world-feature]'), start = () => w.FynxPuzzles.mount(host, {now: () => day});
  const type = (input, v) => { input.value = v; input.dispatchEvent(new w.Event('input')); };
  start(); assert.equal(d.querySelector('.pz-tabs [aria-pressed=true]').textContent, 'Crossword');
  let boxes = [...d.querySelectorAll('.pz-square input')]; const letters = g.cells.filter(Boolean); assert.equal(boxes.length, letters.length);
  type(boxes[0], letters[0] === 'Z' ? 'a' : 'z'); [...d.querySelectorAll('.pz-actions button')].find(b => b.textContent === 'Check').click();
  assert.match(d.querySelector('.pz-progress').textContent, /^1 letter is wrong/); assert.ok(boxes[0].classList.contains('is-wrong'));
  start(); boxes = [...d.querySelectorAll('.pz-square input')]; assert.ok(boxes[0].value, 'kept after coming back');
  boxes.forEach((b, i) => type(b, letters[i].toLowerCase()));
  assert.match(d.querySelector('.pz-progress').textContent, /^Solved in/);
  const saved = JSON.parse(w.localStorage.getItem('fynx.puzzles.v1')); assert.equal(saved.totals.crossword.correct, 1);
  start(); assert.equal(JSON.parse(w.localStorage.getItem('fynx.puzzles.v1')).totals.crossword.played, 1, 'counted once a day');
});

test('word search and cipher deep links open and save completed original puzzles',()=>{
  const day = new Date(2026, 11, 26, 9);
  const w=page('#word-search'),d=w.document,host=d.querySelector('[data-world-feature]');
  w.FynxPuzzles.mount(host,{now:()=>day});
  const cells=[...d.querySelectorAll('.pz-word-search button')];
  assert.equal(cells.length,100);
  for(const {cells:indices} of P.wordSearch('search-2026-12-26').placements){
    cells[indices[0]].click();cells[indices.at(-1)].click();
  }
  assert.match(d.querySelector('.pz-progress').textContent,/All words found/);
  assert.equal(JSON.parse(w.localStorage.getItem('fynx.puzzles.v1')).totals['word-search'].correct,1);
  d.querySelector('[data-game="cipher"]').click();
  const item=P.cipherPuzzle('cipher-2026-12-26');
  assert.match(d.querySelector('.pz-stage h3').textContent,new RegExp(item.encoded));
  d.querySelector('.pz-form input').value=item.answer;
  d.querySelector('.pz-form').dispatchEvent(new w.Event('submit',{cancelable:true}));
  assert.equal(JSON.parse(w.localStorage.getItem('fynx.puzzles.v1')).totals.cipher.correct,1);
});
