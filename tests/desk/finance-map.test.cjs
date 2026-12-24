'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const root = path.join(__dirname, '../..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const map = require('../../content/finance-map.cjs'), {render, page, count} = require('../../scripts/build-finance-map.cjs');
const doc = new JSDOM(read(page.file)).window.document, names = [...doc.querySelectorAll('.fm-n')];

test('the published page holds every name in the outline, once, in order', () => {
  const fresh = new JSDOM(render()).window.document;
  assert.deepEqual(names.map(a => a.id + '|' + a.textContent), [...fresh.querySelectorAll('.fm-n')].map(a => a.id + '|' + a.textContent), 'run npm run build:map');
  assert.equal(names.length, count() + map.maps.length);
  const ids = [...doc.querySelectorAll('[id]')].map(n => n.id); assert.equal(new Set(ids).size, ids.length, 'unique ids');
  for (const a of names) { assert.match(a.getAttribute('href'), /^\/finance-map\/[a-z0-9-]+$/); assert.ok(a.textContent.trim()); }
});
test('the tree keeps its shape: 6 and 5 divisions of 6 boxes, none empty', () => {
  assert.deepEqual(map.maps.map(m => m.divisions.length), [6, 5]);
  for (const d of map.maps.flatMap(m => m.divisions)) { assert.equal(d.children.length, 6, d.id); for (const b of d.children) assert.ok(b.children.length, b.id); }
});
test('links to the deeper map and other names point at real places', () => {
  const ids = new Set([...names.map(a => a.id), ...map.maps.map(m => m.key)]);
  for (const [from, to] of Object.entries(map.deeper)) assert.ok(ids.has(from) && ids.has(to), from);
  for (const id of Object.keys(map.alias)) assert.ok(ids.has(id), id);
});
test('the page is registered and every menu carries it in the Terminal amber', () => {
  assert.equal(JSON.parse(read('assets/resource-index.json')).filter(e => e.url === map.path).length, 1);
  assert.equal(JSON.parse(read('assets/config/url-routes.json'))['/' + page.file], map.path);
  assert.equal(read('sitemap.xml').split(`<loc>https://www.fynxfinanceworld.com${map.path}</loc>`).length, 2);
  assert.ok(require('../../assets/js/public-sections.js').groups.some(g => g.entries.some(e => e.path === map.path)));
  const header = read('assets/js/terminal-header.js'); assert.match(header, /actions\.append\(terminalUtility\(\), mapUtility\(\)/);
  assert.match(read('assets/js/iphone-navigation.js'), /financeMap\.classList\.add\('phone-terminal'\)/);
  assert.match(read('assets/js/public-menu.js'), /\.phone-terminal/);
});
