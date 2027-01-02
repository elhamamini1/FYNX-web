'use strict';
// Text that must be in the HTML before any script runs: place profiles, reading guides, worked examples and structured data.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const {STATES, COUNTRIES, REGIONS, CITIES} = require('../assets/js/local-news.js');
const {placeSummary, weatherLinks} = require('./place-summary.cjs'), {BORDERS, currency} = require('../content/place-context.cjs');
const guides = require('../content/topic-guides-more.cjs'), examples = require('../content/finance-examples.cjs'), {groups} = require('../assets/js/public-sections.js');
const exists = href => fs.existsSync(path.join(root, href.split('?')[0] + '.html'));
const BAD = /undefined|NaN|null|Infinity|\[object/;

test('State borders are complete and go both ways', () => {
  assert.equal(Object.keys(BORDERS).length, 50);
  for (const [a, list] of Object.entries(BORDERS)) for (const b of list.split(' ').filter(Boolean)) assert.ok(BORDERS[b]?.split(' ').includes(a), `${a} and ${b}`);
});
test('Every place has a profile with real text and working links', () => {
  const texts = new Set();
  for (const p of [...STATES, ...COUNTRIES, ...REGIONS, ...CITIES]) {
    const slug = p.key || 'local-' + p.id, html = placeSummary(slug), text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    assert.ok(text.length > 180, slug); assert.doesNotMatch(text, BAD, slug); assert.ok(!texts.has(text), slug + ' repeats another place'); texts.add(text);
    assert.ok(!html.includes(`href="/news/${slug}"`), slug + ' links itself');
    for (const [, href] of html.matchAll(/href="(\/[^"]+)"/g)) assert.ok(exists(href), slug + ' ' + href);
  }
  for (const c of COUNTRIES) assert.match(currency(c.iso2) || '', /\([A-Z]{3}\)$/, c.id);
  assert.equal([...weatherLinks().matchAll(/<a /g)].length, STATES.length + COUNTRIES.length + CITIES.length);
});
test('Each reading guide belongs to a section and is complete', () => {
  const built = new Set(groups.flatMap(g => g.entries.filter(e => e.build).map(e => e.slug)));
  for (const [slug, g] of Object.entries(guides)) {
    assert.ok(built.has(slug), slug); assert.equal(g.points.length, 3, slug); assert.equal(g.terms.length, 4, slug); assert.equal(g.sources.length, 3, slug); assert.equal(g.tools.length, 3, slug);
    for (const [, , href] of g.sources) assert.match(href, /^https:\/\//, slug); for (const [, , href] of g.tools) assert.ok(exists(href), `${slug} ${href}`);
    assert.ok(g.deck.length <= 145, slug);
  }
});
test('Worked examples on the calculators match the engine', () => {
  const esc = v => String(v).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  for (const [key, e] of Object.entries(examples)) {
    const html = read(key + '.html'), rows = e.rows(); assert.ok(html.includes(`id="example-${key.split('/').pop()}"`), key);
    for (const r of rows) for (const c of r) { assert.doesNotMatch(c, BAD, key); assert.ok(html.includes(`>${esc(c)}</t`), `${key}: ${c}. Run node scripts/build-money-pages.cjs`); }
  }
  // Checked by hand with the textbook formulas.
  assert.equal(examples['tools/option-pricing'].rows()[2][1], '$6.41'); assert.equal(examples['tools/bond-calculator'].rows()[3][2], '92.21'); assert.equal(examples['personal-finance/loan-calculator'].rows()[3][1], '$506.91');
});
test('Hand-written translations cover both languages', () => {
  const {languages, text} = require('../i18n/editorial-guides.json'), C = require('./i18n/core.cjs');
  for (const [en, row] of Object.entries(text)) { assert.equal(row.length, languages.length, en); row.forEach((t, i) => assert.deepEqual(C.validate(en, t, languages[i]), [], en)); }
});
test('A page without its own structured data gets a breadcrumb and a page record, once', () => {
  const {transformPage, inspect} = require('./build-site-metadata.cjs'), page = '<!doctype html><html lang="en"><head><title>Energy</title><meta name="description" content="A description that is long enough."></head><body><h1>Energy</h1></body></html>';
  const once = transformPage('markets/energy.html', page).html, twice = transformPage('markets/energy.html', once).html;
  assert.equal(once, twice); const types = inspect(once).schemas.flatMap(s => s['@graph']).map(s => s['@type']); assert.deepEqual(types, ['BreadcrumbList', 'WebPage']);
});
test('The older server-rendered header is covered until the shared header is complete', () => {
  const css = read('assets/css/terminal-header.css'), init = read('assets/js/site-theme-init.js');
  assert.match(css, /html\.masthead-boot body\[data-fynx-terminal\]::before/);
  for (const part of ['#header', '.discovery-header', '.terminal-navigation', '.nav-menu']) assert(css.slice(css.indexOf('html.masthead-boot body'), css.indexOf('html.masthead-boot body[data-fynx-terminal]::before')).includes(part), part);
  // The early requests only help when they match the addresses the header itself loads.
  const header = read('assets/js/terminal-header.js'), menu = read('assets/js/public-menu.js');
  for (const [file, source] of [['public-menu.css', header], ['public-menu.js', header], ['public-sections.js', menu], ['page-name.js', menu]]) {
    const at = text => text.match(new RegExp(file.replace('.', '\\.') + '\\?v=([\\w-]+)'))[1];
    assert.equal(at(init), at(source), file);
  }
});
test('Public pages hold the header at its final size on phones', () => {
  assert.match(read('assets/js/site-theme-init.js'), /classList\.add\('masthead-boot','fynx-public'\)/);
  assert.match(read('assets/css/terminal-header.css'), /html\.fynx-public body\[data-fynx-terminal\]:not\(\.terminal-masthead-ready\) > \.discovery-header/);
});
test('Calculators and guides show the same sections, in the same order, as the shared header', () => {
  const list = source => [...source.matchAll(/\['([^']+)',\s*'(\/[^']*)'/g)].map(m => m.slice(1, 3).join(' '));
  const header = read('assets/js/terminal-header.js'), menu = read('assets/js/public-menu.js');
  const shared = list(header.slice(header.indexOf('const primary = ['), header.indexOf('const exact = primary')));
  assert.equal(shared.length, 9);
  assert.deepEqual(list(menu.slice(menu.indexOf('const SECTIONS = ['), menu.indexOf('function sectionRow'))), shared);
});
test('Research desks with their own source notes still end with the shared footer', () => {
  const {JSDOM} = require('jsdom');
  return Promise.all(['md-footer', 'edge-footer', 'quant-disclaimer'].map(async inside => {
    const dom = new JSDOM(`<!doctype html><body data-fynx-terminal data-fynx-layout="standalone"><main><footer class="${inside}">Source notes</footer></main></body>`, {url: 'https://fynxnews.com/macro-desk', runScripts: 'outside-only'});
    dom.window.eval(read('assets/js/company-products.js'));
    await new Promise(resolve => dom.window.addEventListener('load', resolve));
    const footer = dom.window.document.querySelector('#fynx-footer');
    assert(footer && !footer.closest('main'), inside);
    assert.equal(dom.window.document.querySelector('main footer').textContent, 'Source notes');
    dom.window.close();
  }));
});
test('A calculator without its own footer gets the shared one, and the embedded copy does not', async () => {
  const {JSDOM} = require('jsdom');
  const html = read('tools/fibonacci.html').replace(/<script[\s\S]*?<\/script>/g, '');
  assert.doesNotMatch(html, /<footer/);
  const dom = new JSDOM(html, {url: 'https://fynxnews.com/tools/fibonacci', runScripts: 'outside-only'});
  dom.window.eval(read('assets/js/company-products.js'));
  await new Promise(resolve => dom.window.addEventListener('load', resolve));
  assert(dom.window.document.querySelector('#fynx-footer'));
  dom.window.close();
});
test('Calculator examples name real fields, fill blank forms only and then calculate', () => {
  const {JSDOM} = require('jsdom');
  for (const tool of ['pip', 'risk-reward', 'crypto', 'stock', 'options']) {
    const html = read(`tools/${tool}.html`);
    assert.match(html, /assets\/js\/example-values\.js/, tool);
    const dom = new JSDOM(html.replace(/<script[\s\S]*?<\/script>/g, ''), {runScripts: 'outside-only'}), doc = dom.window.document;
    dom.window.eval(read('assets/js/example-values.js'));
    const line = doc.querySelector('[data-calc-example]'), values = Object.entries(JSON.parse(line.dataset.calcExample));
    assert.equal(line.hidden, false, tool);
    let runs = 0; doc.getElementById(line.dataset.calcRun).addEventListener('click', () => runs++);
    const first = doc.getElementById(values[0][0]);
    first.value = '7'; line.querySelector('button').click();
    assert.deepEqual([first.value, runs], ['7', 0], tool + ' replaced a typed value');
    first.value = ''; line.querySelector('button').click();
    for (const [id, value] of values) assert.equal(doc.getElementById(id).value, value, tool + ' ' + id);
    assert.equal(runs, 1, tool);
    dom.window.close();
  }
});
test('The plans page uses the shared public header', () => {
  for (const file of ['assets/js/terminal-header.js', 'assets/js/site-theme-init.js']) assert.match(read(file), /\(\?:terminal\|funded\)\(\?:\[/, file);
});
test('The contact form prepares an email, follows the topic in the address and sends nothing itself', async () => {
  const {JSDOM} = require('jsdom'), script = read('assets/js/contact-message.js');
  assert.doesNotMatch(script, /fetch\(|XMLHttpRequest|sendBeacon/);
  const open = query => {
    const dom = new JSDOM(read('contact.html').replace(/<script[\s\S]*?<\/script>/g, ''), {url: 'https://fynxnews.com/contact' + query, runScripts: 'outside-only'});
    dom.window.eval(script); return dom;
  };
  const partner = open('?topic=partnerships'), form = partner.window.document.querySelector('[data-contact-form]');
  assert.equal(form.elements.topic.value, 'partnerships');
  assert.equal(form.querySelector('[data-for=business]').hidden, false); assert.equal(form.querySelector('[data-for=support]').hidden, true);
  const other = open('?topic=unknown'), plain = other.window.document.querySelector('[data-contact-form]');
  assert.equal(plain.elements.topic.value, 'product'); assert.equal(plain.querySelector('[data-for=business]').hidden, true);
  let copied = ''; Object.defineProperty(other.window.navigator, 'clipboard', {value: {writeText: async text => { copied = text; }}});
  plain.elements.page.value = '/tools/pip'; plain.elements.message.value = 'The result is blank.';
  plain.querySelector('[data-contact-copy]').click(); await new Promise(r => setTimeout(r, 5));
  assert.equal(copied, 'To: fynxteam5@gmail.com\nSubject: FYNX: Question about a product\n\nPage: /tools/pip\n\nThe result is blank.\n');
  partner.window.close(); other.window.close();
});
test('Research tools that need typed figures offer an example', () => {
  for (const [file, id] of [['reconciliation', 'rc-example'], ['trade-flows', 'tf-example'], ['document-compare', 'mi-example'], ['private-capital', 'mi-example'], ['power-economics', 'mi-example'], ['offering-book', 'ob-example'], ['identifiers', 'mi-example']])
    for (const source of [`content/${file}.cjs`, `research/${file}.html`]) assert.ok(read(source).includes(`id="${id}"`), source);
});
test('Pages shown inside the calendar hide their own header', () => {
  assert.match(read('assets/js/module-loader.js'), /fynx-embedded body[^{]*>\.fw-compact[^{]*\{display:none!important\}/);
});
test('Product guides end with the shared footer and keep their skip link first', () => {
  for (const file of ['partnerships', 'financial-terminal', 'news/personalized-financial-news', 'tools/saved-research-workspace', 'tools/trading-account-analytics']) {
    const html = read(file + '.html');
    assert.match(html, /company-products:assets:start[\s\S]*assets\/js\/company-products\.js/, file);
    assert.ok(html.indexOf('discovery-skip') < html.indexOf('fynx-products-launch"'), file);
  }
});
test('Required withdrawals: each year of birth gets the right deadline', async () => {
  const {JSDOM} = require('jsdom');
  const dom = new JSDOM(read('tools/required-withdrawals.html').replace(/<script[\s\S]*?<\/script>/g, ''), {url: 'https://fynxnews.com/tools/required-withdrawals', runScripts: 'outside-only'}), w = dom.window;
  const RealDate = w.Date; w.eval("{const D=Date;Date=class extends D{constructor(...a){super(...(a.length?a:['2027-01-15T12:00:00']))}static now(){return new D('2027-01-15T12:00:00').getTime()}}}");
  for (const file of ['common', 'investing-core', 'investing-pages']) w.eval(read(`assets/js/desk/${file}.js`));
  const doc = w.document, form = doc.querySelector('#rmd-form');
  form.querySelector('select').value = 'owner'; form.querySelector('select').dispatchEvent(new w.Event('change', {bubbles: true}));
  const show = year => { const field = [...form.querySelectorAll('input')].find(i => /born/i.test(i.closest('label')?.textContent || doc.querySelector(`label[for="${i.id}"]`)?.textContent || '')); field.value = year; form.dispatchEvent(new w.Event('submit', {bubbles: true, cancelable: true})); return doc.querySelector('#rmd-output').textContent; };
  assert.match(show('1954'), /First due by\s*April 1, 2028/);
  const second = show('1953'); assert.match(second, /December 31, 2027/); assert.match(second, /you must take two in 2027: that one by April 1, 2027/);
  for (const year of ['1952', '1940']) { const text = show(year); assert.match(text, /December 31, 2027/, year); assert.doesNotMatch(text, /must take two|null|First due/, year); }
  assert.match(show('1960'), /First due by\s*April 1, 2036/);
  void RealDate; w.close();
});
