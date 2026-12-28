#!/usr/bin/env node
'use strict';
/* Write the free desk pages (content/desk-pages.cjs) inside the same shell as /tools/research-score, and register them in
 * the library index, layout inventory, metadata, sitemap and calculator directory. Safe to run again: nothing is duplicated.
 * Usage: node scripts/build-desk-pages.cjs, then npm run build:site for metadata and library cards. */
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), V = '20261222-desk-1', SITE = 'https://www.fynxfinanceworld.com';
const pages = require('../content/desk-pages.cjs');
const read = f => fs.readFileSync(path.join(root, f), 'utf8'), write = (f, s) => fs.writeFileSync(path.join(root, f), s);
const json = f => JSON.parse(read(f)), save = (f, v) => write(f, JSON.stringify(v, null, 2) + '\n');
const esc = v => String(v).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const url = p => '/' + p.file.replace(/\.html$/, '');

/* `group` lets another set of pages (scripts/build-money-pages.cjs) use the same shell with its own side menu. */
function render(shell, p, group = {pages, eyebrow: 'FYNX / FREE TOOLS', menu: 'FREE TOOLS', label: 'Free tools', url}) {
  const url = group.url, nav = group.pages.map(x => `<a href="${url(x)}"${x.file === p.file ? ' aria-current="page"' : ''}><span class="nav-glyph" aria-hidden="true">${x.glyph}</span><span>${x.short}<small>${x.hint}</small></span><span aria-hidden="true">↗︎</span></a>`).join('\n      ');
  const crumb = p.category === 'Learning' ? '<a href="/learn">Learn</a>' : `<a href="/explore?category=${p.category}">${p.category}</a>`;
  const main = `<main id="main" class="research-main dk-tool">
<!-- discovery-crumb:start --><div class="resource-wayfinding"><nav aria-label="Breadcrumb"><a href="/">Home</a><span>/</span>${crumb}</nav><div><a href="/explore">Find a resource</a><button type="button" data-save-resource>Save resource</button></div></div><!-- discovery-crumb:end -->
<div class="desk-heading"><div>${group.eyebrow ? `<p class="eyebrow">${group.eyebrow}</p>` : ''}<h1>${esc(p.h1)}</h1><p class="desk-lead">${esc(p.lead)}</p></div><div class="desk-badge"><span class="status-dot"></span> Free to use. Not investment advice.</div></div>
  <div class="desk-layout">
    <aside class="desk-sidebar"><p class="eyebrow">${group.menu}</p><nav id="desk-nav" aria-label="${group.label}">
      ${nav}
    </nav></aside>
    <div class="desk-workspace" id="desk-tool" tabindex="-1">
${p.body}
    </div>
  </div>
  <section class="desk-sources tool-explainer"><div><h2>How to use this page</h2><p>${p.how}</p></div>${p.sources.map(([h, t]) => `<div><h3>${h}</h3><p>${t}</p></div>`).join('')}</section>
<p class="muted small" style="margin:24px 0">Free public page. <a href="/risk-disclosure">Financial risk disclosure</a> · <a href="/data-sources">Data sources and limitations</a></p>
</main>`;
  const scripts = (p.file==='learn/paths.html' ? '<link rel="stylesheet" href="/assets/css/valuation.css?v=1"><script defer src="/assets/vendor/jstat.min.js"></script><script defer src="/assets/js/desk/labs.js?v=1"></script>' : '') + [p.decimal && '/assets/vendor/decimal.js', p.geo && '/assets/js/desk/geo.js', p.scripts.length && '/assets/js/desk/common.js', ...p.scripts.map(s => `/assets/js/desk/${s}.js`)].filter(Boolean).map(s => `<script src="${s}?v=${V}" defer></script>`).join('\n');
  return shell.replace(/<main[\s\S]*<\/main>/, () => main)
    .replace(/<!-- discovery-schema:start -->[\s\S]*?<!-- discovery-schema:end -->/, '<!-- discovery-schema:start --><!-- discovery-schema:end -->').replace(/<!-- search-identity:start -->[\s\S]*?<!-- search-identity:end -->/, '').replace(/<!-- product-schema:start -->[\s\S]*?<!-- product-schema:end -->/, '')
    .replace(/<!-- site-metadata:start -->[\s\S]*?<!-- site-metadata:end -->/, `<title>${esc(p.name)} | FYNX</title>\n<meta name="description" content="${esc(p.description)}">\n<link rel="canonical" href="${SITE}${url(p)}">`)
    .replace(/<link rel="stylesheet" href="\/assets\/css\/research-score\.css[^>]*>/, `<link rel="stylesheet" href="/assets/css/desk-pages.css?v=${V}">`)
    .replace(/<script src="\/assets\/js\/terminal\/ratings-core\.js[^\n]*\n<script src="\/assets\/js\/research-score\.js[^\n]*/, () => scripts)
    .replace(/ data-research-panel="score"/, '').replace('href="#score-tool">Skip to the research score', 'href="#desk-tool">Skip to the tool')
    .replace('<a href="/tools/research-desk" aria-current="page">', '<a href="/tools/research-desk">');
}
/* Add pages to the library, layout list, metadata, routes, sitemap and calculator directory. Running it again changes nothing. */
function register(pages, url) {
  const index = json('assets/resource-index.json'), design = json('scripts/design-inventory.json'), meta = json('scripts/site-page-metadata.json'), routes = json('assets/config/url-routes.json');
  let sitemap = read('sitemap.xml'), calculator = read('calculator.html');
  for (const p of pages) {
    const u = url(p);
    const entry = {url: u, title: p.name, description: p.description, category: p.category, topic: '', keywords: p.keywords}, at = index.findIndex(e => e.url === u);
    // The library lists resources by category, so keep new ones beside their own kind.
    if (at < 0) index.splice(index.findLastIndex(e => e.category === p.category) + 1, 0, entry); else index[at] = entry;
    if (!design.some(d => d.page === p.file)) design.push({page: p.file, layout: 'standalone', section: 'TOOLS'});
    meta[p.file] = {...meta[p.file], name: p.name, description: p.description, image: p.image}; routes['/' + p.file] = u;
    if (!sitemap.includes(`<loc>${SITE}${u}</loc>`)) sitemap = sitemap.replace('</urlset>', `  <url><loc>${SITE}${u}</loc></url>\n</urlset>`);
    if (p.tool && !calculator.includes(`href="${u}"`)) calculator = calculator.replace(/(id="toolsGrid">)/, (_, open) => `${open}<article class="tool-card"><div class="tool-head"><h3 class="tool-title">${esc(p.h1)}</h3><span class="tool-chip">Free tool</span></div><p class="tool-desc">${esc(p.description)}</p><a class="tool-link" href="${u}">Open tool →</a></article>`)
      // The page redraws its cards from this list, so both must hold the same tools in the same order.
      .replace('const tools = [', () => `const tools = [\n  ${JSON.stringify({name: p.h1, file: u, desc: p.description, access: 'Free tool'}, null, 2).replace(/\n/g, '\n  ')},`);
  }
  save('assets/resource-index.json', index); save('scripts/design-inventory.json', design); save('scripts/site-page-metadata.json', meta); save('assets/config/url-routes.json', routes); write('sitemap.xml', sitemap); write('calculator.html', calculator);
}
function build() {
  const shell = read('tools/research-score.html');
  for (const p of pages) write(p.file, render(shell, p));
  register(pages, url);
  console.log(`Desk pages written: ${pages.length}`);
}
if (require.main === module) build();
module.exports = {build, render, register, pages, url};
