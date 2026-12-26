'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const root = path.join(__dirname, '../..'), read = f => fs.readFileSync(path.join(root, f), 'utf8'), {pages, url, render} = require('../../scripts/build-investing-pages.cjs');
test('every investing page is complete, labelled and registered once', () => {
  const index = JSON.parse(read('assets/resource-index.json')), design = JSON.parse(read('scripts/design-inventory.json')), routes = JSON.parse(read('assets/config/url-routes.json')), sitemap = read('sitemap.xml'), code = read('assets/js/desk/investing-pages.js');
  for (const p of pages) {
    const doc = new JSDOM(read(p.file)).window.document, u = url(p), where = m => `${p.file}: ${m}`;
    assert.equal(doc.querySelectorAll('h1').length, 1, where('one h1')); assert.match(doc.body.textContent, /Educational information, not investment advice/, where('notice')); assert.equal(doc.querySelector('[data-invest]').dataset.invest, p.run); assert.match(code, new RegExp(`(async )?${p.run}\\(\\) \\{`), where('behaviour'));
    const ids = [...doc.querySelectorAll('[id]')].map(n => n.id); assert.equal(new Set(ids).size, ids.length, where('unique ids')); for (const n of doc.querySelectorAll('[aria-labelledby]')) assert.ok(doc.getElementById(n.getAttribute('aria-labelledby')), where('label target')); for (const n of doc.querySelectorAll('main input, main select, main textarea')) assert.ok(n.closest('label'), where('label for ' + (n.name || n.id)));
    for (const s of doc.querySelectorAll('script[src^="/assets/js/desk/"], link[href^="/assets/css/"]')) assert.ok(fs.existsSync(path.join(root, (s.getAttribute('src') || s.getAttribute('href')).split('?')[0])), where('asset')); assert.equal(doc.querySelector('script[src^="/assets/js/terminal/"]'), null, where('no member-only script'));
    for (const a of doc.querySelectorAll('main a[target=_blank]')) assert.match(a.rel, /noopener/); assert.equal(index.filter(e => e.url === u).length, 1); assert.equal(design.filter(d => d.page === p.file).length, 1); assert.equal(routes['/' + p.file], u); assert.equal(sitemap.split(`${u}</loc>`).length, 2, where('sitemap')); assert.ok(p.description.length >= 110 && p.description.length <= 165, where('description length ' + p.description.length));
    if (p.tool) assert.equal(new JSDOM(read('calculator.html')).window.document.querySelectorAll(`#toolsGrid a[href="${u}"]`).length, 1);
  }
});
test('the pages match their source', () => { const base = read('tools/research-score.html'); for (const p of pages) assert.equal(read(p.file).match(/<div class="desk-workspace"[\s\S]*?<section class="desk-sources/)[0], render(base, p).match(/<div class="desk-workspace"[\s\S]*?<section class="desk-sources/)[0], p.file + ': run npm run build:investing'); });
test('the Terminal loads the shared maths before its plugin', () => { const t = read('terminal.html'), a = t.indexOf('desk/investing-core.js'), b = t.indexOf('terminal/investing.js'), c = t.indexOf('terminal/app.js'); assert.ok(a > 0 && a < b && b < c); assert.match(t, /terminal-investing\.css/); });
