#!/usr/bin/env node
'use strict';
/* Write the finance products and register them: /personal-finance, /corporate-finance, /public-finance, /financial-system and the
 * investing tools under /tools. Content: content/money-pages.cjs and content/finance-pages.cjs.
 * Usage: npm run build:money, then npm run build:site for metadata and library cards. Safe to run again. */
const fs = require('node:fs'), path = require('node:path');
const {render: shell, register} = require('./build-desk-pages.cjs'), money = require('../content/money-pages.cjs'), finance = require('../content/finance-pages.cjs');
const institutions = require('../content/institutions.cjs'), {load, url: topic} = require('./finance-terms.cjs');
const root = path.resolve(__dirname, '..'), V = '20261224-finance-2', SITE = 'https://www.fynxfinanceworld.com';
const url = p => '/' + p.file.replace(/\.html$/, ''), esc = v => String(v).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const groups = [{menu: 'PERSONAL FINANCE', label: 'Personal finance', home: ['My Money', '/personal-finance'], pages: [...money, ...finance.personal]}, ...finance.groups].map(g => ({...g, eyebrow: '', url}));
const pages = groups.flatMap(g => g.pages), BASE = ['property-calc.js', 'desk/common.js', 'money/core.js', 'money/store.js', 'money/ui.js', 'finance/core.js'];
const scripts = p => [...BASE, ...(p.app ? [...(p.uses?.includes('more') || ['specialist', 'planning'].includes(p.app) ? ['finance/more.js'] : []), 'finance/workspace.js', ...(p.uses?.includes('official') ? ['finance/official.js'] : []), `finance/${p.app}.js`] : ['money/pages.js'])].map(f => `<script src="/assets/js/${f}?v=${V}" defer></script>`).join('\n');
/* The directory is written into the page, so it can be read and searched without JavaScript. */
function directory() {
  const {terms} = load(), rows = Object.entries(institutions).map(([slug, [kind, place, site]]) => { const t = terms.get(slug); if (!t) throw Error('No topic for ' + slug); return {slug, kind, place, site, title: t.title, text: t.definition}; }).sort((a, b) => a.place.localeCompare(b.place) || a.title.localeCompare(b.title));
  return `<ul class="mn-directory" id="fx-directory">${rows.map(r => `<li data-place="${esc(r.place)}" data-kind="${esc(r.kind)}"><h3><a href="${topic(r.slug)}">${esc(r.title)}</a></h3><p>${esc(r.text)}</p><p class="mn-note">${esc(r.place)}, ${esc(r.kind.toLowerCase())} · <a href="${esc(r.site)}" target="_blank" rel="noopener noreferrer">Official site ↗︎</a></p></li>`).join('')}</ul>`;
}
function render(base, p, group) {
  const config = p.set ? `<script type="application/json" id="fx-config">${JSON.stringify({set: p.set}).replace(/</g, '\\u003c')}</script>` : '';
  const body = `<div class="mn" ${p.app ? `data-finance="${p.run}"` : `data-money="${p.money}"`}><p class="loading" role="status">Opening…</p>${p.directory ? directory() : ''}</div>${config}`;
  const faq = `<section class="desk-sources tool-explainer mn-faq"><div><h2>Questions</h2></div>${p.faq.map(([q, a]) => `<div><h3>${q}</h3><p>${a}</p></div>`).join('')}</section>`;
  const [homeName, homeUrl] = p.file.startsWith('financial-system') ? ['Financial System', '/financial-system'] : group.home, inner = url(p) !== homeUrl, trail = [['FYNX', '/'], ...(homeUrl.includes('?') ? [] : [[homeName, homeUrl]]), ...(inner ? [[p.h1, url(p)]] : [])];
  const schema = {'@context': 'https://schema.org', '@graph': [
    {'@type': 'BreadcrumbList', itemListElement: trail.map(([name, to], i) => ({'@type': 'ListItem', position: i + 1, name, item: SITE + to}))},
    {'@type': 'WebApplication', name: p.h1, description: p.description, url: SITE + url(p), applicationCategory: 'FinanceApplication', operatingSystem: 'Any', isAccessibleForFree: true, offers: {'@type': 'Offer', price: '0', priceCurrency: 'USD'}}]};
  return shell(base, {...p, body}, group)
    .replace('<!-- discovery-schema:start --><!-- discovery-schema:end -->', () => `<!-- discovery-schema:start --><script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script><!-- discovery-schema:end -->`)
    .replace('<span class="status-dot"></span> Free to use. Not investment advice.', `<span class="status-dot"></span> ${p.app === 'economy' ? 'Free. Official sources.' : 'Free. No bank login.'}`)
    .replace(/(<p class="muted small" style="margin:24px 0">)/, () => `${faq}\n<p class="muted small" style="margin:24px 0">`)
    .replace(/<span>\/<\/span><a href="\/explore\?category=Tools">Tools<\/a>/, inner ? `<span>/</span><a href="${homeUrl}">${homeName}</a>` : '$&')
    .replace(/(<link rel="stylesheet" href="\/assets\/css\/desk-pages\.css[^>]*>)/, `$1<link rel="stylesheet" href="/assets/css/money.css?v=${V}">`)
    .replace(/<script src="\/assets\/js\/desk\/common\.js[^\n]*\n?/, '')
    .replace(/(<script src="\/assets\/js\/live-pulse\.js)/, () => `${scripts(p)}\n<script src="/assets/js/live-pulse.js`);
}
function build() {
  const base = fs.readFileSync(path.join(root, 'tools/research-score.html'), 'utf8');
  for (const g of groups) for (const p of g.pages) { fs.mkdirSync(path.dirname(path.join(root, p.file)), {recursive: true}); fs.writeFileSync(path.join(root, p.file), render(base, p, g)); }
  register(pages, url);
  console.log(`Finance pages written: ${pages.length}`);
}
if (require.main === module) build();
module.exports = {build, render, pages, groups, url};
