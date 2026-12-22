'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const root = path.join(__dirname, '../..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const {pages, url} = require('../../scripts/build-desk-pages.cjs');
test('every desk page is complete, labelled and registered once', () => {
  const index = JSON.parse(read('assets/resource-index.json')), design = JSON.parse(read('scripts/design-inventory.json')), routes = JSON.parse(read('assets/config/url-routes.json')), sitemap = read('sitemap.xml'), menu = require('../../assets/js/public-sections.js').groups.flatMap(g => g.entries.map(e => e.path));
  for (const p of pages) {
    const doc = new JSDOM(read(p.file)).window.document, u = url(p), where = m => `${p.file}: ${m}`;
    assert.equal(doc.querySelectorAll('h1').length, 1, where('one h1')); assert.equal(doc.querySelector('link[rel=canonical]').getAttribute('href'), 'https://www.fynxfinanceworld.com' + u); assert.match(doc.body.textContent, /Educational information, not investment advice\./, where('notice')); assert.ok(doc.querySelector('.tool-explainer'));
    const ids = [...doc.querySelectorAll('[id]')].map(n => n.id); assert.equal(new Set(ids).size, ids.length, where('unique ids')); for (const n of doc.querySelectorAll('[aria-labelledby]')) assert.ok(doc.getElementById(n.getAttribute('aria-labelledby')), where('label target'));
    for (const n of doc.querySelectorAll('main input, main select')) assert.ok(n.closest('label'), where('label for ' + (n.name || n.id)));
    for (const s of doc.querySelectorAll('script[src^="/assets/js/desk/"], script[src^="/assets/vendor/"], link[href^="/assets/css/desk"]')) assert.ok(fs.existsSync(path.join(root, (s.src || s.href).split('?')[0])), where('asset'));
    // The release build seals assets/js/terminal/ for members, so free pages must not load anything from it.
    assert.equal(doc.querySelector('script[src^="/assets/js/terminal/"]'), null, where('no member-only script'));
    for (const a of doc.querySelectorAll('main a[target=_blank]')) assert.match(a.rel, /noopener/); assert.equal(index.filter(e => e.url === u).length, 1); assert.equal(design.filter(d => d.page === p.file).length, 1); assert.equal(routes['/' + p.file], u); assert.equal(sitemap.split(`<loc>https://www.fynxfinanceworld.com${u}</loc>`).length, 2); assert.ok(menu.includes(u), where('menu link'));
    if (p.tool) assert.equal(new JSDOM(read('calculator.html')).window.document.querySelectorAll(`#toolsGrid a[href="${u}"]`).length, 1);
  }
  assert.ok(!/assets\/js\/desk\//.test(read('index.html')), 'no new scripts on the homepage');
});
test('the public map library matches the Terminal copy', () => assert.equal(read('assets/js/desk/geo.js'), read('assets/js/terminal/geo.js')));
test('prop firm rows match the verified rule files and carry a source and date', () => {
  const data = JSON.parse(read('content/prop-firms-index.json')); for (const p of [...data.programs, ...data.closures]) assert.match(p.source, /^https:\/\//); for (const p of data.programs) assert.match(p.checked, /^\d{4}-\d\d-\d\d$/);
  const row = data.programs.find(p => p.config), cfg = JSON.parse(read(`config/prop-firms/${row.config}.json`)); assert.equal(row.checked, cfg.verifiedOn); assert.equal(row.targets, cfg.phases.filter(x => x.profitTargetFraction).map(x => x.profitTargetFraction * 100 + '%').join(', then ')); assert.ok(row.daily.startsWith(cfg.dailyLoss.fraction * 100 + '%') && row.maximum.startsWith(cfg.maximumLoss.fraction * 100 + '%'));
});
test('tooltips come from the glossaries and mark prose only, once per term', () => {
  assert.equal(require('../../scripts/build-glossary-tips.cjs').build(), read('assets/data/glossary-tips.json'), 'run node scripts/build-glossary-tips.cjs');
  const tips = require('../../assets/js/desk/glossary-tips.js'), terms = JSON.parse(read('assets/data/glossary-tips.json')), doc = new JSDOM('<article><h2>Slippage</h2><p>Slippage and more slippage. <a href="#">Drawdown</a> hurts; a drawdown is a fall. The word pipe is not a pip. gdp and GDP.</p><div>Leverage</div></article>').window.document, before = doc.body.textContent;
  tips.mark(doc.querySelector('article'), terms); assert.equal(doc.body.textContent, before, 'text is unchanged'); assert.deepEqual([...doc.querySelectorAll('.dk-tip')].map(b => b.textContent), ['Slippage', 'drawdown', 'pip', 'GDP']); assert.equal(doc.querySelector('h2 .dk-tip, a .dk-tip'), null);
  for (const t of terms) { const [page, id] = t.href.slice(1).split('#'); const html = read(page + '.html'); if (id) assert.ok(html.includes(`id="${id}"`), t.href); }
});
