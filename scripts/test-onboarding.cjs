'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const root = path.resolve(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), O = require('../assets/js/onboarding.js');
const done = (interests, level = null) => ({v: 1, interests, level, done: true, hidden: false, opened: []});
test('every suggested page exists, is public, and every topic and symbol is known', () => {
  const news = read('assets/js/news-preferences.js'), desk = read('assets/js/home-desk.js');
  for (const [id, [, topics, watch]] of Object.entries(O.INTERESTS)) {
    for (const t of topics) assert(news.includes(`"id":"${t}"`) || news.includes(`['${t}',`), 'topic ' + t);
    for (const s of watch) assert(desk.includes(`['${s}',`), 'symbol ' + s);
    assert.equal(O.STEPS[id].length, 2);
    for (const [, href] of O.STEPS[id]) assert(fs.existsSync(path.join(root, href.slice(1) + '.html')), href);
  }
});
test('steps follow the interests in turn and beginners start with learning', () => {
  assert.deepEqual(O.plan(done(['forex', 'crypto'], 'beginner')).steps.map(s => s[1]), ['/learn/lessons/forex/understanding-currency-pair-behavior', '/learn/lessons/crypto/crypto-market-structure-in-24-7-markets', '/tools/position-size', '/tools/crypto']);
  assert.equal(O.plan(done(['forex'], 'professional')).steps[0][1], '/tools/position-size');
  assert.equal(O.plan(done(Object.keys(O.INTERESTS), 'advanced')).steps.length, 4); assert(O.plan(done(Object.keys(O.INTERESTS))).watch.length <= 8);
  assert.deepEqual(O.plan(null), {topics: [], watch: [], steps: []}); assert.equal(O.clean({v: 1, interests: ['<script>'], level: 'root'}).interests.length, 0);
});
function open({mail = false, user = 'u1', record, search = '', topics = ['stocks', 'economics', 'technology']} = {}) {
  const dom = new JSDOM('<main><div id="fynx-home-content" tabindex="-1"><h1 id="fynx-home-briefing">Briefing</h1></div></main>', {url: 'https://fynxnews.com/home' + search, runScripts: 'outside-only'}), {window} = dom, calls = [];
  window.setTimeout = fn => { fn(); return 1; }; if (mail) { window.FYNX_GROWTH = {mail: true}; window.FynxSetMail = v => calls.push(['mail', v]); } if (record) window.localStorage.setItem(O.KEY, JSON.stringify(record)); if (user) window.FynxIdentity = {uid: user};
  window.FYNXYourNews = {getTopics: () => topics, setTopics: t => calls.push(['topics', t])}; window.FynxHomeDesk = {setFirstWatchlist: w => calls.push(['watch', w])};
  window.eval(read('assets/js/onboarding.js')); return {window, doc: window.document, calls, saved: () => JSON.parse(window.localStorage.getItem(O.KEY)), submit: () => window.document.querySelector('form.ob').dispatchEvent(new window.Event('submit', {cancelable: true}))};
}
test('a new member answers once and gets topics, a watchlist and next steps', () => {
  const p = open(); assert.equal(p.doc.querySelectorAll('.ob fieldset').length, 2); p.submit(); assert.match(p.doc.querySelector('.ob-note').textContent, /Choose at least one/); assert.equal(p.calls.length, 0);
  p.doc.querySelector('[value=crypto]').checked = true; p.doc.querySelector('[value=beginner]').checked = true; p.submit();
  assert.deepEqual(JSON.parse(JSON.stringify(p.calls)), [['topics', ['cryptocurrency', 'blockchain']], ['watch', ['BTC-USD', 'ETH-USD', 'SOL-USD']]]); assert.equal(p.saved().done, true);
  assert.equal(p.doc.querySelector('.ob-list a').getAttribute('href'), '/learn/lessons/crypto/crypto-market-structure-in-24-7-markets');
  p.doc.addEventListener('click', e => e.preventDefault()); p.doc.querySelector('.ob-list a').click(); assert.equal(p.saved().opened.length, 1);
});
test('email is offered only when switched on, unticked, and sent only after a yes', () => {
  assert.equal(open().doc.querySelector('[name=mail]'), null); const no = open({mail: true}); assert.equal(no.doc.querySelector('[name=mail]').checked, false); no.doc.querySelector('[value=stocks]').checked = true; no.submit(); assert.equal(no.calls.some(c => c[0] === 'mail'), false);
  const yes = open({mail: true}); yes.doc.querySelector('[name=mail]').checked = true; yes.submit(); assert.deepEqual(yes.calls.filter(c => c[0] === 'mail').map(c => c[1]), [true]);
});
test('topics a reader already chose are kept', () => { const p = open({topics: ['world']}); p.doc.querySelector('[value=crypto]').checked = true; p.submit(); assert.deepEqual([...p.calls[0][1]], ['world', 'cryptocurrency', 'blockchain']); });
test('topics wait for a new account that is still loading, and are set once', () => {
  const p = open(), sync = {uid: 'u1', ready: false}; let tell; p.window.FynxAccountSync = {sync, subscribe: fn => { tell = fn; fn(sync); return () => {}; }};
  p.doc.querySelector('[value=forex]').checked = true; p.submit(); assert.equal(p.calls.filter(c => c[0] === 'topics').length, 0);
  sync.ready = true; tell(sync); tell(sync); assert.equal(p.calls.filter(c => c[0] === 'topics').length, 1);
});
test('skipping is remembered, visitors are not asked, and set-up can be reopened', () => {
  const p = open(); p.doc.querySelector('.ob-skip').click(); assert.equal(p.doc.querySelector('.ob'), null); assert.equal(p.saved().hidden, true); assert.equal(p.calls.length, 0);
  assert.equal(open({record: p.saved()}).doc.querySelector('.ob'), null); assert(open({record: p.saved(), search: '?setup=1'}).doc.querySelector('form.ob')); assert.equal(open({user: null}).doc.querySelector('.ob'), null);
  const again = open({record: done(['stocks'], 'advanced')}); assert.equal(again.doc.querySelector('form.ob'), null); assert.equal(again.calls.length, 0, 'opening the dashboard changes nothing'); again.doc.querySelector('.ob-link').click(); assert.equal(again.doc.querySelector('[value=stocks]').checked, true);
});
test('answers follow the account like other settings', () => { assert.equal(require('../assets/js/saved-settings-core.js').synced(O.KEY), true); assert(read('assets/js/site-theme-init.js').includes('fynx\\.onboarding\\.v1')); });

const launcher = read('assets/js/auth-launcher.js');
function tool({draft, url = 'https://fynxnews.com/tools/debt-payoff', html} = {}) {
  const dom = new JSDOM(html || `<main><section><input id="loan" type="number" value="10000"><select id="kind"><option value="a" selected>A</option><option value="b">B</option></select><input id="pw" type="password"><input id="mail" type="email"><button id="calc" type="button">Calculate</button><button data-scenario-run="calc" type="button">Copy</button></section></main><a id="join" href="/auth/signup?returnTo=%2Ftools%2Fdebt-payoff">Join</a>`, {url, runScripts: 'outside-only'}), {window} = dom; let runs = 0;
  window.document.getElementById('calc')?.addEventListener('click', () => runs++); if (draft) window.sessionStorage.setItem('fynx.signin.draft', JSON.stringify(draft)); window.eval(launcher.replace(/import\(/g, 'Promise.reject('));
  return {window, doc: window.document, get runs() { return runs; }, load: async () => { window.dispatchEvent(new window.Event('load')); await new Promise(r => setTimeout(r, 20)); }};
}
test('entries survive signing in, once, and never include a password or email', async () => {
  const a = tool(); a.doc.getElementById('loan').value = '12345'; a.doc.getElementById('kind').value = 'b'; a.doc.getElementById('pw').value = 'secret'; a.doc.getElementById('mail').value = 'x@example.test'; a.doc.getElementById('join').click();
  const kept = JSON.parse(a.window.sessionStorage.getItem('fynx.signin.draft')); assert.deepEqual(kept.values, {loan: '12345', kind: 'b'}); assert.equal(a.window.location.search, '', 'nothing goes into the address');
  const b = tool({draft: kept}); await b.load(); assert.equal(b.doc.getElementById('loan').value, '12345'); assert.equal(b.doc.getElementById('kind').value, 'b'); assert.equal(b.runs, 1); assert.match(b.doc.querySelector('.fx-draft-note').textContent, /back/); assert.equal(b.window.sessionStorage.getItem('fynx.signin.draft'), null);
});
test('old, foreign and unneeded drafts are not used', async () => {
  const old = tool({draft: {path: '/tools/debt-payoff', at: Date.now() - 2 * 3600000, values: {loan: '1'}}}); await old.load(); assert.equal(old.doc.getElementById('loan').value, '10000');
  const other = tool({draft: {path: '/tools/pip', at: Date.now(), values: {loan: '1'}}}); await other.load(); assert.equal(other.doc.getElementById('loan').value, '10000'); assert(other.window.sessionStorage.getItem('fynx.signin.draft'), 'kept for its own page');
  const plain = tool(); plain.doc.getElementById('join').click(); assert.equal(plain.window.sessionStorage.length, 0, 'an untouched tool leaves nothing');
});

test('research suggestions match the selected interests and retain the beginner path', () => {
  const choices=['stocks','portfolio','economy'];
  const advanced=O.plan(done(choices,'advanced')), beginner=O.plan(done(choices,'beginner'));
  assert.deepEqual(advanced.steps.slice(0,3).map(s=>s[1]),['/company','/research/notebook','/research/global-risk']);
  assert.match(beginner.steps[0][1],/^\/learn\//);
  assert.deepEqual(advanced.watch,beginner.watch);
  assert.deepEqual(advanced.topics,beginner.topics);
});
