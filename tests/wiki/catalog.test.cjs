'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const {load, url} = require('../../scripts/finance-terms.cjs');
const {inventory} = require('../../lib/wiki/catalog.cjs');
const {report} = require('../../scripts/wiki-inventory.cjs');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const snapshot = inventory();
const {rows, concepts, placements} = snapshot;
const bySlug = new Map(concepts.map(c => [c.slug, c]));

test('every legacy URL is preserved once without creating Wiki articles', () => {
  const {terms, page} = load();
  assert.equal(placements, page.size);
  for (const t of terms.values()) {
    const entry = bySlug.get(t.slug);
    assert.equal(entry.href, url(t.slug));
    assert.equal(entry.definition, t.definition);
    assert.equal(entry.title, t.title);
  }
  assert.equal(new Set(concepts.map(c => c.id)).size, concepts.length);
  assert.equal(bySlug.size, concepts.length);
  assert.equal(new Set(concepts.map(c => c.category)).size, 16);
  const destinations = concepts.flatMap(c => [c.href, ...c.links.map(link => link.href)]);
  assert.deepEqual(destinations.sort(), rows.map(row => row.href).sort());
  assert.equal(new Set(destinations).size, rows.length);
  assert.ok(destinations.every(url => /^\/(?:finance-map\/|learn\/|trading-glossary\?)/.test(url)));
  for (const c of concepts) assert.ok(c.related.every(slug => bySlug.has(slug) && slug !== c.slug));
  assert.equal(report(snapshot), read('docs/wiki-inventory.md'));
});

test('same meaning consolidates links while ambiguous names remain searchable', () => {
  assert.deepEqual(bySlug.get('drawdown').links.map(link => link.source), ['Trading Glossary','Stocks Glossary']);
  assert.ok(bySlug.get('internal-rate-of-return').aliases.includes('IRR'));
  assert.ok(bySlug.get('multiple-of-invested-capital').aliases.includes('MOIC'));
  assert.ok(bySlug.get('trading-volume').aliases.includes('Volume'));
  const senses = key => concepts.filter(c => c.aliases.includes(key)).map(c => c.slug).sort();
  assert.deepEqual(senses('Spread'), ['bond-spread','spread']);
  assert.deepEqual(senses('CMA'), ['saudi-capital-market-authority','uae-capital-market-authority']);
  assert.deepEqual(senses('Margin'), ['initial-margin','maintenance-margin','margin','margin-loan']);
});

test('every trading card link restores the intended visible term in the existing finder', () => {
  const dom = new JSDOM(read('trading-glossary.html'), {url:'https://example.org/trading-glossary', runScripts:'outside-only'});
  const win = dom.window;
  win.fetch = undefined;
  win.eval(read('assets/js/glossary-search.js'));
  const cards = [...win.document.querySelectorAll('section[id^="letter-"] article.term-card')];
  const links = rows.filter(row => row.source === 'Trading Glossary');
  assert.equal(links.length, cards.length);
  for (const {href, title} of links) {
    win.history.replaceState(null, '', href);
    win.dispatchEvent(new win.PopStateEvent('popstate'));
    const section = win.document.querySelector(win.location.hash);
    assert.ok(section && !section.hidden, href);
    const match = [...section.querySelectorAll('.term-card:not([hidden]) h3')].some(h => h.textContent.trim() === title);
    assert.ok(match, href);
  }
  win.close();
});

test('all Learn glossary term anchors are included, even when secondary', () => {
  for (const file of fs.readdirSync(path.join(root, 'learn')).filter(f => f.endsWith('-glossary.html'))) {
    const dom = new JSDOM(read('learn/' + file));
    const terms = [...dom.window.document.querySelectorAll('.glossary article.term')];
    const route = '/learn/' + file.slice(0, -5) + '#';
    const links = rows.filter(row => row.href.startsWith(route));
    assert.deepEqual(links.map(row => row.href), terms.map(node => route + node.id));
    dom.window.close();
  }
});
