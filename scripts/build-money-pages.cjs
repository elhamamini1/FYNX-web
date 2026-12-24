#!/usr/bin/env node
'use strict';
/* Write the Personal Finance products (/personal-finance and the pages below it) from content/money-pages.cjs and register them.
 * Usage: npm run build:money, then npm run build:site for metadata and library cards. Safe to run again. */
const fs = require('node:fs'), path = require('node:path');
const {render: shell, register} = require('./build-desk-pages.cjs'), pages = require('../content/money-pages.cjs');
const root = path.resolve(__dirname, '..'), V = '20261224-money-1';
const url = p => '/personal-finance' + (p.slug ? '/' + p.slug : '');
const group = {pages, eyebrow: '', menu: 'PERSONAL FINANCE', label: 'Personal finance', url};
const file = name => `/assets/js/${name}?v=${V}`;
function render(base, p) {
  const body = `<div class="mn" data-money="${p.money}"><p class="loading" role="status">Opening your workspace…</p></div>`;
  const faq = `<section class="desk-sources tool-explainer mn-faq"><div><h2>Questions</h2></div>${p.faq.map(([q, a]) => `<div><h3>${q}</h3><p>${a}</p></div>`).join('')}</section>`;
  const SITE = 'https://www.fynxfinanceworld.com', trail = [['FYNX', '/'], ['My Money', '/personal-finance'], ...(p.slug ? [[p.h1, url(p)]] : [])];
  const schema = {'@context': 'https://schema.org', '@graph': [
    {'@type': 'BreadcrumbList', itemListElement: trail.map(([name, to], i) => ({'@type': 'ListItem', position: i + 1, name, item: SITE + to}))},
    {'@type': 'WebApplication', name: p.h1, description: p.description, url: SITE + url(p), applicationCategory: 'FinanceApplication', operatingSystem: 'Any', isAccessibleForFree: true, offers: {'@type': 'Offer', price: '0', priceCurrency: 'USD'}}]};
  return shell(base, {...p, body}, group)
    .replace('<!-- discovery-schema:start --><!-- discovery-schema:end -->', () => `<!-- discovery-schema:start --><script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script><!-- discovery-schema:end -->`)
    .replace('<span class="status-dot"></span> Free to use. Not investment advice.', '<span class="status-dot"></span> Free. No bank login.')
    .replace(/(<p class="muted small" style="margin:24px 0">)/, `${faq}\n$1`)
    .replace(/<span>\/<\/span><a href="\/explore\?category=Tools">Tools<\/a>/, p.slug ? '<span>/</span><a href="/personal-finance">My Money</a>' : '$&')
    .replace(/(<link rel="stylesheet" href="\/assets\/css\/desk-pages\.css[^>]*>)/, `$1<link rel="stylesheet" href="/assets/css/money.css?v=${V}">`)
    .replace(/<script src="\/assets\/js\/desk\/common\.js[^\n]*\n?/, '')
    .replace(/(<script src="\/assets\/js\/live-pulse\.js)/, `${['property-calc.js', 'desk/common.js', 'money/core.js', 'money/store.js', 'money/ui.js', 'money/pages.js'].map(f => `<script src="${file(f)}" defer></script>`).join('\n')}\n$1`);
}
function build() {
  const base = fs.readFileSync(path.join(root, 'tools/research-score.html'), 'utf8');
  fs.mkdirSync(path.join(root, 'personal-finance'), {recursive: true});
  for (const p of pages) fs.writeFileSync(path.join(root, p.file), render(base, p));
  register(pages, url);
  console.log(`Personal finance pages written: ${pages.length}`);
}
if (require.main === module) build();
module.exports = {build, render, pages, url};
