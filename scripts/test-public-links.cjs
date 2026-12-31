'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {parse} = require('parse5');
const {publicSiteFiles} = require('./public-site-files.cjs');
const {canonicalPath} = require('./url-routing.cjs');
const {publication} = require('./build-wiki.cjs');
const root = path.resolve(__dirname, '..');
const pages = publicSiteFiles(root);
const routes = new Set(pages.map(canonicalPath));
// Wiki pages are generated only in dist. Resolve exact production routes,
// keeping unpublished articles and unknown chapter paths out of this set.
for (const {route} of publication().pages) routes.add(route);
// The wallet is packaged verbatim, separately from the main site's HTML transforms.
if (fs.existsSync(path.join(root,'wallet/index.html'))) routes.add('/wallet/');
const broken = new Map(), legacy = new Map();
let checked = 0;
for (const file of pages) {
  const base = 'https://www.fynxfinanceworld.com' + canonicalPath(file);
  function walk(node) {
    for (const attr of node.attrs || []) {
      if (!['href','src','action'].includes(attr.name) || !attr.value || attr.value.startsWith('#')) continue;
      let url;
      try {url = new URL(attr.value, base);} catch {continue;}
      if (url.origin !== 'https://www.fynxfinanceworld.com') continue;
      if (url.pathname.startsWith('/api/') && !/\.html$/.test(url.pathname) && !routes.has(url.pathname) && !fs.existsSync(path.join(root, url.pathname))) continue;
      checked++;
      // This historic URL looks like an options tool but goes to debt repayment.
      // Keep the redirect for bookmarks and never advertise it as a calculator.
      if (/\.html$/.test(url.pathname) || url.pathname === '/tools/options-payoff') legacy.set(url.pathname, file);
      const target = path.join(root, decodeURIComponent(url.pathname));
      if (!routes.has(url.pathname) && !(fs.existsSync(target) && fs.statSync(target).isFile())) broken.set(url.pathname, file);
    }
    for (const child of node.childNodes || []) walk(child);
  }
  walk(parse(fs.readFileSync(path.join(root,file),'utf8')));
}
assert.deepEqual([...legacy], [], 'Public HTML still links to legacy document URLs');
assert.deepEqual([...broken], [], 'Public HTML links to missing local routes/assets');
console.log(`Public link audit passed: ${checked} local references across ${pages.length} pages.`);
