/* Terminal membership plugin: the "last one today" nudge and the header plan button.
 * The nudge names the category that was used (analysis, strategy backtest, AI forecast), reaches Plus members (whose
 * limit only Professional removes), says when the allowance resets, and also follows T.gate run buttons. The header
 * button says when a spent allowance comes back. */
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const {JSDOM} = require('jsdom');
const plan = fs.readFileSync(path.join(__dirname, '../assets/js/fynx-plan.js'), 'utf8');
const plugin = fs.readFileSync(path.join(__dirname, '../assets/js/terminal/membership.js'), 'utf8');

function load(state, counts = {}) {
  const dom = new JSDOM('<!doctype html><html><head></head><body><div id="hdr"><span id="fx-build"></span></div><main id="host"></main></body></html>',
    {url: 'https://www.fynxfinanceworld.com/terminal', runScripts: 'outside-only'});
  const w = dom.window; w.__FYNX_PLAN_TEST__ = true; w.eval(plan);
  const resetAt = Date.now() + 3 * 3600000;
  w.localStorage.setItem('fynx.usage.v1', JSON.stringify({day: '', who: state.uid || 'guest', counts, keys: {}, server: !!state.signedIn, resetAt}));
  w.FYNXPlan._test.set({call: async () => { throw new Error('offline'); }}, state);
  w.eval(plugin);
  const doc = w.document;
  const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const btn = (text, cls, fn) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const T = {el, btn, store: {get: () => ''}};
  const pages = {};
  const PG = {add: (name, label, render) => { pages[name] = render; }, setHead() {}};
  for (const fn of w.FynxTerminalPlugins) fn(T, PG);
  return {w, doc, T, PG, pages, host: doc.getElementById('host')};
}
const flush = () => new Promise(r => setTimeout(r, 0));

(async () => {
  // Plus member about to use the last backtest: the nudge names backtests, pitches Professional and gives the reset.
  {
    const {PG, pages, host} = load({tier: 'plus', uid: 'p1', signedIn: true, verified: true}, {backtest: 48});
    PG.add('btest', 'Backtest', h => { h.append('report'); });
    // Server unreachable → local counter: 49 of 50 used after this run.
    await pages.btest(host, '', () => true);
    const bar = host.querySelector('.fx-plan-nudge');
    assert.ok(bar, 'Plus members see the nudge when one run is left');
    assert.equal(bar.getAttribute('role'), 'status');
    assert.match(bar.textContent, /One strategy backtest left today\./);
    assert.doesNotMatch(bar.textContent, /analysis/);
    assert.match(bar.textContent, /Professional removes the daily limit/);
    assert.match(bar.textContent, /Resets at .+ your time \(00:00 UTC\)\./);
    // A re-render into the same host never stacks two banners.
    await pages.btest(host, '', () => true);
    assert.equal(host.querySelectorAll('.fx-plan-nudge').length, 1);
  }
  // Free account, last AI forecast through a run button (T.gate): the nudge follows the gate too.
  {
    const {T, host} = load({tier: 'free', uid: 'f1', signedIn: true, verified: true}, {ai: 1});
    assert.equal(await T.gate('ai', 'k1', host, 'Kronos AI forecast'), true);
    const bar = host.querySelector('.fx-plan-nudge');
    assert.ok(bar, 'T.gate shows the nudge');
    assert.match(bar.textContent, /That was today's last AI forecast\./);
    assert.match(bar.textContent, /without a daily allowance/);
  }
  // Professional: unlimited, no nudge.
  {
    const {PG, pages, host} = load({tier: 'pro', uid: 'x1', signedIn: true, verified: true}, {analysis: 400});
    PG.add('panic', 'Panic', h => { h.append('ok'); });
    await pages.panic(host, '', () => true);
    assert.equal(host.querySelector('.fx-plan-nudge'), null);
  }
  // Header button: a spent allowance says when it resets; a remaining one does not.
  {
    const {doc} = load({tier: 'starter', uid: 's1', signedIn: true, verified: true}, {analysis: 15});
    await flush();
    const b = doc.getElementById('fx-plan');
    assert.match(b.getAttribute('aria-label'), /0 of 15 advanced analyses left today\. Resets at .+ your time \(00:00 UTC\)\. Open plans\./);
    assert.match(b.title, /Resets at/);
  }
  {
    const {doc} = load({tier: 'starter', uid: 's2', signedIn: true, verified: true}, {analysis: 3});
    await flush();
    const b = doc.getElementById('fx-plan');
    assert.match(b.getAttribute('aria-label'), /12 of 15 advanced analyses left today\. Open plans\./);
    assert.doesNotMatch(b.title, /Resets/);
  }
  console.log('terminal membership nudge: ok');
})().catch(e => { console.error(e); process.exit(1); });
