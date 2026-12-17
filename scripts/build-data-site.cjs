#!/usr/bin/env node
// Builds data.fynxfinanceworld.com (data-site/public) from the FYNX Data registry.
//   node scripts/build-data-site.cjs          write data/*.json and refresh the shared header/footer in every page
//   node scripts/build-data-site.cjs --check  fail if anything committed is out of date (used by tests)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const registry = require('../backend/data/sources.cjs');
const catalog = require('../backend/data/datasets.cjs');
const feeds = require('../backend/data/feeds.cjs');

const OUT = path.resolve(__dirname, '../data-site/public');
const CHECK = process.argv.includes('--check');
const PAGES = [['index.html', 'Overview'], ['catalog.html', 'Catalog'], ['sources.html', 'Sources'], ['status.html', 'Status'], ['docs.html', 'Docs']];
const MAIN = 'https://www.fynxfinanceworld.com';

const LOGO = '<svg viewBox="0 0 44 44" aria-hidden="true"><rect width="44" height="44" rx="10" fill="currentColor"/><g transform="translate(7 4)" fill="none" stroke="var(--bg)" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 32C3 18 11 3 17 3c9 0 8 15-1 24L7 34M14 5c-3 10 0 20 12 28"/></g></svg>';

function header(current) {
  const links = PAGES.map(([file, label]) => {
    const href = file === 'index.html' ? '/' : '/' + file.replace('.html', '');
    return `<a href="${href}"${file === current ? ' aria-current="page"' : ''}>${label}</a>`;
  }).join('');
  return `<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap">
  <a class="brand" href="/" aria-label="FYNX Data home">${LOGO}FYNX <span>Data</span></a>
  <nav class="nav" aria-label="FYNX Data">${links}</nav>
  <a class="btn primary" href="${MAIN}/api/access">Get an API key</a>
</div></header>`;
}

const FOOTER = `<footer><div class="wrap">
  <div>© FYNX. Data is provided for information only and is not investment advice.</div>
  <nav aria-label="FYNX"><a href="${MAIN}/">FYNX Finance World</a><a href="${MAIN}/api/">Developer API</a><a href="${MAIN}/terminal">Terminal</a><a href="${MAIN}/data-sources">Data sources</a><a href="${MAIN}/terms">Terms</a><a href="${MAIN}/privacy">Privacy</a></nav>
</div></footer>`;

let stale = [];
function write(rel, content) {
  const file = path.join(OUT, rel);
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  if (current === content) return;
  if (CHECK) { stale.push(rel); return; }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function replaceBlock(html, name, content) {
  const re = new RegExp(`<!-- ${name}:start -->[\\s\\S]*?<!-- ${name}:end -->`);
  if (!re.test(html)) throw new Error(`Missing ${name} block`);
  return html.replace(re, `<!-- ${name}:start -->\n${content}\n<!-- ${name}:end -->`);
}

// Catalog data shared by every page. Only registry facts; no invented metrics.
const body = {
  verified: registry.VERIFIED,
  categories: catalog.CATEGORIES,
  datasets: catalog.catalog().map(({ notices, ...d }) => d),
  sources: registry.sources.map(s => ({
    id: s.id, name: s.name, provider: s.provider, category: s.category, license: s.license.class, summary: s.license.summary,
    attribution: s.license.attribution || null, terms: s.license.terms || null, channels: s.channels,
    replacement: s.replacement ? s.replacement.plan : (s.pending || null)
  }))
};
write('data/catalog.json', JSON.stringify(body, null, 1) + '\n');
write('data/feeds.json', JSON.stringify({ feeds: feeds.feeds.map(f => ({ id: f.id, name: f.name, url: feeds.url(f), field: f.field, every: f.every, maxAgeMs: f.maxAgeMs, products: f.products })) }, null, 1) + '\n');

for (const [file] of PAGES.concat([['404.html']])) {
  const p = path.join(OUT, file);
  let html = fs.readFileSync(p, 'utf8');
  html = replaceBlock(html, 'header', header(file));
  html = replaceBlock(html, 'footer', FOOTER);
  write(file, html);
}

if (CHECK && stale.length) { console.error('FYNX Data site is out of date. Run: node scripts/build-data-site.cjs\n  ' + stale.join('\n  ')); process.exit(1); }
console.log(CHECK ? 'FYNX Data site is up to date.' : `FYNX Data site built: ${body.datasets.length} datasets, ${body.sources.length} sources.`);
