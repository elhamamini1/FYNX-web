'use strict';
// The privacy choices: what is off by default, what each answer does, and that nobody is asked twice.
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const root = path.resolve(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), code = read('assets/js/consent.js'), KEY = 'fynx.consent.v1';
const tick = () => new Promise(r => setImmediate(r));
async function open({url = 'https://fynxnews.com/tools/crypto', stored = {}, session = {}, gpc = false, dnt, lang = 'en', body = '<footer><p>FYNX</p><nav><a href="/cookie-policy">Cookies</a></nav></footer>', blocked = false} = {}) {
  const dom = new JSDOM(`<!doctype html><html lang="${lang}"><head></head><body><main><a id="s" href="/cookie-policy#cookie-settings">x</a></main>${body}</body></html>`, {url, runScripts: 'outside-only', pretendToBeVisual: true}), {window} = dom;
  if (gpc) Object.defineProperty(window.navigator, 'globalPrivacyControl', {value: true}); if (dnt) Object.defineProperty(window.navigator, 'doNotTrack', {value: dnt});
  for (const [k, v] of Object.entries(stored)) window.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); for (const [k, v] of Object.entries(session)) window.sessionStorage.setItem(k, v);
  if (blocked) window.Storage.prototype.setItem = () => { throw Error('blocked'); };
  window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); }; window.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  window.fetch = async () => ({ok: true, json: async () => JSON.parse(read('assets/consent-text.json'))}); const timers = []; window.setTimeout = (fn, ms) => { timers.push([ms || 0, fn]); return timers.length; }; window.clearTimeout = () => {};
  const events = []; window.addEventListener('fynx:consent', e => events.push(e.detail));
  if (window.document.readyState === 'loading') await new Promise(r => window.document.addEventListener('DOMContentLoaded', r, {once: true})); if (window.document.readyState !== 'complete') await new Promise(r => window.addEventListener('load', r, {once: true}));
  window.eval(code); const run = async () => { for (const [, fn] of timers.splice(0)) fn(); for (let i = 0; i < 6; i++) await tick(); }; await run(); await run();
  const shadow = () => window.document.getElementById('fynx-consent')?.shadowRoot, bar = () => shadow()?.querySelector('.bar') || null, dialog = () => shadow()?.querySelector('dialog[open]') || null;
  const press = (scope, name) => { const b = [...scope.querySelectorAll('button')].find(x => x.textContent === name || x.getAttribute('aria-label') === name); assert(b, name); b.click(); };
  return {window, doc: window.document, events, run, bar, dialog, press, api: window.FynxConsent, saved: () => JSON.parse(window.localStorage.getItem(KEY)), growth: () => !!window.document.querySelector('script[data-fynx-growth]'), close: () => window.close()};
}
const answer = (more = {}, at = Date.now()) => ({[KEY]: {v: 1, at: new Date(at).toISOString(), by: 'custom', personalization: false, analytics: false, ...more}});

test('everything optional is off before an answer, and ignoring the banner changes nothing', async () => {
  const p = await open(); assert(p.bar()); assert.deepEqual({...p.api.get()}, {personalization: false, analytics: false, decided: false, signal: false}); assert.equal(p.growth(), false); assert.deepEqual(Object.keys(p.window.localStorage), []); p.close();
});
test('the banner offers three clear choices, with accept and reject equal', async () => {
  const p = await open(), buttons = [...p.bar().querySelectorAll('button')]; assert.deepEqual(buttons.map(b => b.textContent || b.getAttribute('aria-label')), ['Reject optional cookies', 'Accept all cookies', 'Manage preferences', 'Close and keep optional cookies off']);
  assert.equal(buttons[0].className, buttons[1].className); assert.equal(p.bar().getAttribute('role'), 'region'); assert.equal(p.bar().getAttribute('aria-modal'), null); assert.notEqual(p.doc.activeElement?.id, 'fynx-consent', 'focus is left alone'); p.close();
});
test('accept turns both on, starts counting and is remembered', async () => {
  const p = await open(); p.press(p.bar(), 'Accept all cookies'); assert.equal(p.bar(), null); assert(p.api.allows('analytics') && p.api.allows('personalization')); assert.equal(p.growth(), true); assert.deepEqual({...p.events.at(-1)}, {personalization: true, analytics: true});
  const again = await open({stored: {[KEY]: p.saved()}}); assert.equal(again.bar(), null); assert.equal(again.growth(), true); p.close(); again.close();
});
for (const [name, label, by] of [['reject', 'Reject optional cookies', 'reject'], ['close', 'Close and keep optional cookies off', 'closed']]) test(`${name} means no, and nobody is asked again`, async () => {
  const p = await open(); p.press(p.bar(), label); assert.equal(p.bar(), null); assert.equal(p.growth(), false); const s = p.saved(); assert.equal(s.analytics, false); assert.equal(s.personalization, false); assert.equal(s.by, by);
  const again = await open({stored: {[KEY]: s}}); assert.equal(again.bar(), null); assert.equal(again.growth(), false); p.close(); again.close();
});
test('the settings start off, save each switch by itself, and closing them saves nothing', async () => {
  const p = await open(); p.press(p.bar(), 'Manage preferences'); await p.run(); let d = p.dialog(); assert(d); const inputs = [...d.querySelectorAll('input[role=switch]')]; assert.equal(inputs.length, 2); assert(inputs.every(i => !i.checked && !i.disabled)); assert.match(d.textContent, /Always on/);
  p.press(d, 'Close'); assert.equal(p.dialog(), null); assert.equal(p.window.localStorage.getItem(KEY), null); assert(p.bar(), 'the question is still open');
  p.doc.getElementById('s').click(); await p.run(); d = p.dialog(); d.querySelectorAll('input')[1].checked = true; p.press(d, 'Save choices'); assert.deepEqual({...p.api.get()}, {personalization: false, analytics: true, decided: true, signal: false}); assert.equal(p.bar(), null); assert.equal(p.dialog(), null); p.close();
});
test('taking analytics or personalization back removes what they stored, and nothing else', async () => {
  const keep = {fynx_theme: 'dark', fynx_trades: '[1]', 'fynx.saved-resources.v1': '["/tools/pip"]', 'fynx.plan.return': 'x'}, news = {version: 1, topics: ['energy'], history: [{id: 'a'}]};
  const p = await open({stored: {...answer({analytics: true, personalization: true}), ...keep, 'fynx.measure.day': '2026-12-24', 'fynx.measure.test.a': 'b', 'fynx.recent-resources.v1': '["/tools/pip"]', 'fynx.promotions.v1': {}, 'fynx.research.seen.v1': '[]', fynx_video_recent_v1: '[]', 'fynx.newsSearch.recent.v1': '["x"]', fynx_your_news_v1: news}, session: {'fynx.measure.visit': '1'}});
  p.api.choose({}); assert.deepEqual(Object.keys(p.window.localStorage).sort(), [KEY, ...Object.keys(keep), 'fynx_your_news_v1'].sort()); assert.equal(p.window.sessionStorage.length, 0); assert.deepEqual(JSON.parse(p.window.localStorage.getItem('fynx_your_news_v1')), {...news, history: []}); p.close();
});
test('a member who says no keeps the recent pages stored in the account', async () => {
  const p = await open({stored: {fynx_auth_email: 'reader@example.test', 'fynx.recent-resources.v1': '["/tools/pip"]', 'fynx.promotions.v1': {}}}); p.press(p.bar(), 'Reject optional cookies'); assert(p.window.localStorage.getItem('fynx.recent-resources.v1')); assert(p.window.localStorage.getItem('fynx_auth_email')); assert.equal(p.window.localStorage.getItem('fynx.promotions.v1'), null); p.close();
});
test('browser privacy signals are respected without asking', async () => {
  for (const signal of [{gpc: true}, {dnt: '1'}]) { const p = await open(signal); assert.equal(p.bar(), null); p.api.choose({analytics: true, personalization: true}); assert.equal(p.api.allows('analytics'), false); assert.equal(p.growth(), false); p.api.open(); await p.run(); const [, a] = p.dialog().querySelectorAll('input'); assert(a.disabled && !a.checked); assert.match(p.dialog().textContent, /asks sites not to track/); p.close(); }
});
test('earlier answers about visit counts are kept, and widen to nothing else', async () => {
  for (const [old, analytics] of [['yes', true], ['no', false]]) { const p = await open({stored: {'fynx.measure.choice': old}}); assert.equal(p.bar(), null); assert.deepEqual({...p.api.get()}, {personalization: false, analytics, decided: true, signal: false}); assert.equal(p.window.localStorage.getItem('fynx.measure.choice'), null); p.close(); }
});
test('an answer lasts a year; broken or old ones count as no answer', async () => {
  for (const [stored, asked] of [[answer({analytics: true}, Date.now() - 300 * 864e5), false], [answer({analytics: true}, Date.now() - 366 * 864e5), true], [{[KEY]: '{'}, true], [answer({v: 2, analytics: true}), true], [answer({analytics: 'yes'}), false]]) { const p = await open({stored}); assert.equal(!!p.bar(), asked); if (asked || stored[KEY].analytics === 'yes') assert.equal(p.api.allows('analytics'), false); p.close(); }
});
test('sign-in, checkout return, set-up, owner and policy pages are not interrupted, but keep an earlier yes', async () => {
  for (const url of ['/auth/signup', '/auth/login', '/welcome', '/pro?checkout=complete', '/owner', '/owner-growth', '/cookie-policy', '/privacy']) { const p = await open({url: 'https://fynxnews.com' + url}); assert.equal(p.bar(), null, url); p.close(); }
  const p = await open({url: 'https://fynxnews.com/auth/signup', stored: answer({analytics: true})}); assert.equal(p.growth(), true); p.close(); const other = await open({url: 'https://preview.example/'}); assert.equal(other.bar(), null); assert.equal(other.growth(), false); other.close();
});
test('the banner waits for a sign-in prompt to close', async () => {
  const p = await open({body: '<div class="fx-gg"></div>'}); assert.equal(p.bar(), null); p.doc.querySelector('.fx-gg').remove(); await p.run(); assert(p.bar()); p.close();
});
test('a browser that cannot remember is not asked on every page', async () => { const p = await open({blocked: true}); assert.equal(p.bar(), null); assert.equal(p.api.allows('analytics'), false); p.close(); });
test('every footer leads back to the settings', async () => {
  const p = await open({stored: answer()}), a = p.doc.querySelector('footer a[href*="#cookie-settings"]'); assert.equal(a.textContent, 'Cookie settings'); a.click(); await p.run(); assert(p.dialog()); p.close();
  const list = await open({stored: answer(), body: '<footer><ul><li><a href="/cookie-policy">Cookie Policy</a></li></ul></footer>'}); assert.equal(list.doc.querySelectorAll('footer li').length, 2); list.close();
  assert.match(read('assets/js/company-products.js'), /\['Cookie settings','\/cookie-policy#cookie-settings'\]/);
});
test('a choice in another tab applies here', async () => {
  const p = await open(); p.window.localStorage.setItem(KEY, JSON.stringify(answer({analytics: true})[KEY])); p.window.dispatchEvent(new p.window.StorageEvent('storage', {key: KEY})); assert.equal(p.bar(), null); assert.equal(p.growth(), true); p.close();
});
test('the words are complete in every language, and right-to-left languages read that way', async () => {
  const words = JSON.parse(read('assets/consent-text.json')), en = code.match(/const EN = \{([\s\S]*?)\n  \};/)[1], keys = [...en.matchAll(/(?:^|\s)(\w+): '/g)].map(m => m[1]).sort();
  assert.equal(Object.keys(words).length, 14); for (const [lang, w] of Object.entries(words)) { assert.deepEqual(Object.keys(w).sort(), keys, lang); assert(Object.values(w).every(v => v.trim()), lang); }
  const p = await open({lang: 'fa'}); assert.equal(p.bar().dir, 'rtl'); assert.match(p.bar().textContent, /کوکی/); p.close(); const none = await open({lang: 'sw'}); assert.match(none.bar().textContent, /Accept all cookies/); assert.equal(none.bar().lang, 'en'); none.close();
});
test('the early answer in site-theme-init.js agrees with consent.js', async () => {
  const early = read('assets/js/site-theme-init.js').match(/window\.FynxConsent \|\|= (\{allows[\s\S]*?\n  \}\});/)[1];
  for (const options of [{}, {stored: answer({analytics: true})}, {stored: answer({personalization: true})}, {stored: answer({analytics: true}), gpc: true}, {stored: answer({analytics: true}), dnt: 'yes'}, {stored: answer({analytics: true}, Date.now() - 400 * 864e5)}, {stored: {[KEY]: 'null'}}, {stored: answer({analytics: true, v: 9})}]) { const p = await open(options), e = p.window.eval('(' + early + ')'); for (const k of ['analytics', 'personalization', 'advertising', 'v']) assert.equal(e.allows(k), p.api.allows(k), k); p.close(); }
});
