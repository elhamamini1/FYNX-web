'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const root = path.join(__dirname, '../..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const {renderer, describe, heading, blank} = require('../../scripts/build-finance-terms.cjs'), {url} = require('../../scripts/finance-terms.cjs');
const {terms, page, nodes, render} = renderer(), shell = blank(read('finance-map.html')), all = [...terms.values()], html = new Map(all.map(t => [t.slug, render(shell, t)]));

test('every name on the map opens a page that exists, and every page is on the map', () => {
  const doc = new JSDOM(read('finance-map.html')).window.document, links = [...doc.querySelectorAll('.fm-n')];
  assert.equal(links.length, nodes.size);
  for (const a of links) assert.equal(a.getAttribute('href'), url(page.get(a.id)), a.id + ': run npm run build:map');
  for (const t of all) assert.ok(t.places.length, t.slug);
});
test('each page has its own title and description, short enough for search results', () => {
  const titles = new Set(), descriptions = new Set();
  for (const t of all) {
    const h = html.get(t.slug), title = h.match(/<title>([^<]*)<\/title>/g); assert.equal(title.length, 1, t.slug);
    assert.ok(title[0].includes(heading(t).replace(/&/g, '&amp;')), t.slug); assert.ok(heading(t).length <= 80, heading(t));
    const d = describe(t.definition); assert.ok(d.length >= 40 && d.length <= 160, `${t.slug}: ${d.length}`);
    assert.equal(h.match(/<meta name="description"/g).length, 1, t.slug); assert.equal(h.match(/<link rel="canonical"/g).length, 1, t.slug);
    titles.add(heading(t)); descriptions.add(d);
  }
  assert.equal(titles.size, all.length); assert.equal(descriptions.size, all.length);
});
test('links between pages work and every part is written', () => {
  for (const t of all) {
    for (const part of ['definition', 'how', 'why', 'example', 'watch']) assert.ok(t[part].length > 25 && /[.!?)]$/.test(t[part]), `${t.slug} ${part}`);
    for (const [, slug, id] of html.get(t.slug).matchAll(/href="\/finance-map(?:\/([^"#]+))?(?:#([^"]+))?"/g)) { if (slug) assert.ok(terms.has(slug), `${t.slug} -> ${slug}`); if (id) assert.ok(nodes.has(id), `${t.slug} -> #${id}`); }
  }
});
test('a sample page is readable: one h1, labelled sections, valid structured data', () => {
  for (const slug of ['net-present-value', 'finance', 'personal-finance', 'bonds', 'sec', 'insurance']) {
    const doc = new JSDOM(html.get(slug)).window.document, ids = [...doc.querySelectorAll('[id]')].map(n => n.id);
    assert.equal(doc.querySelectorAll('h1').length, 1); assert.equal(new Set(ids).size, ids.length, slug);
    for (const n of doc.querySelectorAll('[aria-labelledby]')) assert.ok(doc.getElementById(n.getAttribute('aria-labelledby')), slug);
    const data = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent)['@graph']; assert.deepEqual(data.map(x => x['@type']), ['BreadcrumbList', 'DefinedTerm']); assert.equal(data[1].description, terms.get(slug).definition);
    assert.ok(doc.querySelector(`.ft-branch .fm-on[aria-current=page]`), slug);
  }
});

test('each definition links to its own passage in the generated Wiki library', () => {
  const pages = new Map(require('../../scripts/build-wiki.cjs').publication().pages
    .map(p => [p.route, p.content]));
  for (const [slug, source] of html) {
    for (const [, route] of source.matchAll(/href="(\/wiki[^"#]*)/g)) {
      assert.ok(pages.has(route), slug + ' -> ' + route);
    }
    const link = source.match(/class="ft-reading" href="([^"#]+)#([^"]+)"/);
    assert.ok(link, slug);
    const [, chapter, anchor] = link;
    assert.equal(anchor, 'term-' + slug);
    assert.ok(pages.get(chapter)?.includes('id="' + anchor + '"'), chapter + '#' + anchor);
    assert.ok(source.includes('<p class="ft-go">'), 'Wiki article actions for ' + slug);
    assert.ok(source.indexOf('data-live-pulse') > source.indexOf('class="ft-all"'), slug);
  }
});
