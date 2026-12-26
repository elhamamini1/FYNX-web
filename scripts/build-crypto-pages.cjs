#!/usr/bin/env node
'use strict';
/* Write the Crypto Desk pages (/crypto and /crypto/...) and register them. Content: content/crypto-pages.cjs.
 * Usage: npm run build:crypto, then npm run build:site for metadata and library cards. Safe to run again. */
const fs = require('node:fs'), path = require('node:path');
const {render: shell, register} = require('./build-desk-pages.cjs'), pages = require('../content/crypto-pages.cjs');
const root = path.resolve(__dirname, '..'), V = '20261226-crypto-1', SITE = 'https://www.fynxfinanceworld.com';
const url = p => '/' + p.file.replace(/\.html$/, ''), group = {pages, eyebrow: '', menu: 'CRYPTO DESK', label: 'Crypto Desk', url};
const scripts = p => ['desk/common.js', 'crypto/metrics.js', 'crypto/core.js', 'crypto/ui.js', `crypto/${p.app}.js`].map(f => `<script src="/assets/js/${f}?v=${V}" defer></script>`).join('\n');
function render(base, p) {
  const body = `<div class="mn cd" data-crypto="${p.run}"><p class="loading" role="status">Opening…</p><noscript><p class="notice">This page needs JavaScript to load its data.</p></noscript></div>`;
  const faq = `<section class="desk-sources tool-explainer mn-faq"><div><h2>Questions</h2></div>${p.faq.map(([q, a]) => `<div><h3>${q}</h3><p>${a}</p></div>`).join('')}</section>`;
  const inner = p.slug, trail = [['FYNX', '/'], ['Crypto Desk', '/crypto'], ...(inner ? [[p.h1, url(p)]] : [])];
  const schema = {'@context': 'https://schema.org', '@graph': [
    {'@type': 'BreadcrumbList', itemListElement: trail.map(([name, to], i) => ({'@type': 'ListItem', position: i + 1, name, item: SITE + to}))},
    {'@type': 'WebApplication', name: p.h1, description: p.description, url: SITE + url(p), applicationCategory: 'FinanceApplication', operatingSystem: 'Any', isAccessibleForFree: true, offers: {'@type': 'Offer', price: '0', priceCurrency: 'USD'}}]};
  return shell(base, {...p, body}, group)
    .replace('<!-- discovery-schema:start --><!-- discovery-schema:end -->', () => `<!-- discovery-schema:start --><script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script><!-- discovery-schema:end -->`)
    .replace('<span class="status-dot"></span> Free to use. Not investment advice.', '<span class="status-dot"></span> Free. Not investment advice.')
    .replace(/(<p class="muted small" style="margin:24px 0">)/, () => `${faq}\n<p class="muted small" style="margin:24px 0">`)
    .replace(/<span>\/<\/span><a href="\/explore\?category=Markets">Markets<\/a>/, inner ? '<span>/</span><a href="/crypto">Crypto Desk</a>' : '$&')
    .replace(/(<link rel="stylesheet" href="\/assets\/css\/desk-pages\.css[^>]*>)/, `$1<link rel="stylesheet" href="/assets/css/money.css?v=20261224-finance-2"><link rel="stylesheet" href="/assets/css/crypto-desk.css?v=${V}">`)
    .replace(/<script src="\/assets\/js\/desk\/common\.js[^\n]*\n?/, '')
    .replace(/(<script src="\/assets\/js\/live-pulse\.js)/, () => `${scripts(p)}\n<script src="/assets/js/live-pulse.js`);
}
function build() {
  const base = fs.readFileSync(path.join(root, 'tools/research-score.html'), 'utf8');
  for (const p of pages) { fs.mkdirSync(path.dirname(path.join(root, p.file)), {recursive: true}); fs.writeFileSync(path.join(root, p.file), render(base, p)); }
  register(pages, url); console.log(`Crypto Desk pages written: ${pages.length}`);
}
if (require.main === module) build();
module.exports = {build, render, pages, url};
