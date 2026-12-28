#!/usr/bin/env node
'use strict';
/* Write the finance products and register them: /personal-finance, /corporate-finance, /public-finance, /financial-system and the
 * investing tools under /tools. Content: content/money-pages.cjs and content/finance-pages.cjs.
 * Usage: npm run build:money, then npm run build:site for metadata and library cards. Safe to run again. */
const fs = require('node:fs'), path = require('node:path');
const {render: shell, register} = require('./build-desk-pages.cjs'), money = require('../content/money-pages.cjs'), finance = require('../content/finance-pages.cjs');
const examples = require('../content/finance-examples.cjs'), institutions = require('../content/institutions.cjs'), {load, url: topic} = require('./finance-terms.cjs');
const {live} = require('../content/topic-products.cjs');
const root = path.resolve(__dirname, '..'), V = '20261226-finance-3', SITE = 'https://www.fynxfinanceworld.com';
const url = p => '/' + p.file.replace(/\.html$/, ''), esc = v => String(v).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const groups = [{menu: 'PERSONAL FINANCE', label: 'Personal finance', home: ['My Money', '/personal-finance'], pages: [...money, ...finance.personal]}, ...finance.groups].map(g => ({...g, eyebrow: '', url}));
const pages = groups.flatMap(g => g.pages), BASE = ['property-calc.js', 'desk/common.js', 'money/core.js', 'money/store.js', 'money/ui.js', 'finance/core.js'];
const comparisonPages = new Set(['personal-finance/insurance.html', 'personal-finance/retirement-accounts.html']);
const scripts = p => [...BASE, ...(p.app ? [...(p.uses?.includes('more') || ['specialist', 'planning'].includes(p.app) ? ['finance/more.js'] : []), 'finance/workspace.js', ...(p.uses?.includes('official') ? ['finance/official.js'] : []), `finance/${p.app}.js`] : ['money/pages.js'])].map(f => `<script src="/assets/js/${f}?v=${V}" defer></script>`).join('\n')
  + (comparisonPages.has(p.file) ? '\n<script src="/assets/js/money/comparisons.js?v=20261228-compare-1" defer></script>' : '');
// Reuse the Finance Map's tool mapping so visitors can look up a term and return to the same tool.
const {terms} = load();
function guides(p) {
  const slugs = live.filter(t => t.url.split('#')[0] === url(p)).flatMap(t => t.terms).slice(0, 3);
  if (!slugs.length) return '';
  return `<nav class="mn-guides" aria-label="Related finance guides"><strong>Related guides</strong>${slugs.map(slug => `<a href="${topic(slug)}">${esc(terms.get(slug).title)}</a>`).join('')}</nav>`;
}
/* The directory is written into the page, so it can be read and searched without JavaScript. */
function directory() {
  const rows = Object.entries(institutions).map(([slug, [kind, place, site]]) => { const t = terms.get(slug); if (!t) throw Error('No topic for ' + slug); return {slug, kind, place, site, title: t.title, text: t.definition}; }).sort((a, b) => a.place.localeCompare(b.place) || a.title.localeCompare(b.title));
  return `<ul class="mn-directory" id="fx-directory">${rows.map(r => `<li data-place="${esc(r.place)}" data-kind="${esc(r.kind)}"><h3><a href="${topic(r.slug)}">${esc(r.title)}</a></h3><p>${esc(r.text)}</p><p class="mn-note">${esc(r.place)}, ${esc(r.kind.toLowerCase())} · <a href="${esc(r.site)}" target="_blank" rel="noopener noreferrer">Official site ↗︎</a></p></li>`).join('')}</ul>`;
}
/* A worked example in the HTML, computed by the page's own engine (content/finance-examples.cjs). */
function example(p) {
  const key = p.file.replace(/\.html$/, ''), e = examples[key]; if (!e) return '';
  const rows = e.rows(), id = 'example-' + key.split('/').pop();
  if (rows.length < 3 || rows.some(r => r.length !== e.head.length || r.some(c => !c || /undefined|NaN|null|Infinity/.test(c)))) throw Error('Incomplete example on ' + key);
  return `<section class="tool-explainer worked-example" aria-labelledby="${id}"><div class="discovery-kicker">WORKED EXAMPLE</div><h2 id="${id}">${esc(e.title)}</h2><p>${esc(e.intro)}</p><div class="worked-table-wrap" role="region" tabindex="0" aria-labelledby="${id}"><table class="worked-table"><thead><tr>${e.head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${esc(r[0])}</th>${r.slice(1).map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="worked-note">${esc(e.note)}</p></section>\n`;
}
function render(base, p, group) {
  const config = p.set ? `<script type="application/json" id="fx-config">${JSON.stringify({set: p.set}).replace(/</g, '\\u003c')}</script>` : '';
  const body = `<div class="mn" ${p.app ? `data-finance="${p.run}"` : `data-money="${p.money}"`}><div class="mn-where"><noscript>Enable JavaScript to use the interactive tool.</noscript><a href="#money-help">How to use ${esc(p.h1)}</a></div>${p.directory ? directory() : ''}</div>${config}`;
  const faq = `<section class="desk-sources tool-explainer mn-faq"><div><h2>Questions</h2></div>${p.faq.map(([q, a]) => `<div><h3>${q}</h3><p>${a}</p></div>`).join('')}</section>`;
  const [homeName, homeUrl] = p.file.startsWith('financial-system') ? ['Financial System', '/financial-system'] : group.home, inner = url(p) !== homeUrl, trail = [['FYNX', '/'], ...(homeUrl.includes('?') ? [] : [[homeName, homeUrl]]), ...(inner ? [[p.h1, url(p)]] : [])];
  const schema = {'@context': 'https://schema.org', '@graph': [
    {'@type': 'BreadcrumbList', itemListElement: trail.map(([name, to], i) => ({'@type': 'ListItem', position: i + 1, name, item: SITE + to}))},
    {'@type': 'WebApplication', name: p.h1, description: p.description, url: SITE + url(p), applicationCategory: 'FinanceApplication', operatingSystem: 'Any', isAccessibleForFree: true, offers: {'@type': 'Offer', price: '0', priceCurrency: 'USD'}}]};
  return shell(base, {...p, body}, group)
    .replace('<noscript><p class="notice">Enable JavaScript to use the research tools. You can still follow the source links and read the methodology on this page.</p></noscript>', '')
    .replace('<!-- discovery-schema:start --><!-- discovery-schema:end -->', () => `<!-- discovery-schema:start --><script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script><!-- discovery-schema:end -->`)
    .replace('<span class="status-dot"></span> Free to use. Not investment advice.', `<span class="status-dot"></span> ${p.app === 'economy' ? 'Free. Official sources.' : 'Free. No bank login.'}`)
    .replace(/(<p class="muted small" style="margin:24px 0">)/, () => `${faq}\n${guides(p)}\n<p class="muted small" style="margin:24px 0">`)
    .replace(/<span>\/<\/span><a href="\/explore\?category=Tools">Tools<\/a>/, inner ? `<span>/</span><a href="${homeUrl}">${homeName}</a>` : '$&')
    .replace('<section class="desk-sources tool-explainer">', () => example(p) + '<section id="money-help" class="desk-sources tool-explainer">')
    .replace(/(<link rel="stylesheet" href="\/assets\/css\/desk-pages\.css[^>]*>)/, `$1<link rel="stylesheet" href="/assets/css/money.css?v=${V}">${comparisonPages.has(p.file) ? '<link rel="stylesheet" href="/assets/css/money-comparisons.css?v=20261228-compare-1">' : ''}`)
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
