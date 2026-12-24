#!/usr/bin/env node
'use strict';
/* Write /finance-map from content/finance-map.cjs inside the shared research shell and register the page.
 * The whole tree is in the HTML, so it can be read, searched and indexed without JavaScript. Safe to run again. */
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), V = '20261224-terms-1', SITE = 'https://www.fynxfinanceworld.com';
const map = require('../content/finance-map.cjs'), {render: shell} = require('./build-desk-pages.cjs');
const {load, url: termUrl} = require('./finance-terms.cjs'), {terms, page: pages} = load();
const read = f => fs.readFileSync(path.join(root, f), 'utf8'), write = (f, s) => fs.writeFileSync(path.join(root, f), s);
const esc = v => String(v).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const page = {
  file: 'finance-map.html', category: 'Learning', image: 'learn', name: 'Finance Map: All of Finance on One Page', h1: map.name, scripts: ['finance-map'], sources: [], how: '', body: '', lead: '',
  description: 'See all of finance as one tree: personal, corporate and public finance, investing, the global financial system and regulators. Search any name and trace it.',
  keywords: 'map of finance tree financial system markets institutions instruments regulators learn finance'
};
// One name = one link to its page. Its id is its place in the tree, so it stays the same when names are added around it.
const name = ({id, name}, text) => {
  const deep = map.deeper[id], alias = map.alias[id], term = terms.get(pages.get(id)), same = term.title.toLowerCase() === name.toLowerCase();
  return `<a class="fm-n" id="${id}" href="${termUrl(term.slug)}"${same ? '' : ` data-title="${esc(term.title)}"`}${deep ? ` data-deeper="${deep}"` : ''}${alias ? ` data-alias="${esc(alias)}"` : ''}>${esc(text || name)}</a>`;
};
const list = nodes => nodes.length ? `<ul>${nodes.map(n => `<li${n.children.length ? ' class="fm-group"' : ''}><span class="fm-row">${n.names.map(x => name(x)).join(', ')}</span>${list(n.children)}</li>`).join('')}</ul>` : '';
const cell = box => `<div class="fm-cell"><h4 class="fm-box">${name(box.names[0])}</h4>${list(box.children)}</div>`;
const pairs = boxes => boxes.map((b, i) => i % 2 ? '' : `<div class="fm-pair">${cell(b)}${boxes[i + 1] ? cell(boxes[i + 1]) : ''}</div>`).join('\n');
const division = (d, i) => `<section class="fm-div"><h3 class="fm-head">${name(d.names[0], `${i + 1}. ${d.names[0].name}`)}</h3>\n${pairs(d.children)}</section>`;
const sheet = (m, i) => `<div class="fm-sheet fm-${m.key}" id="map-${m.key}" data-map="${m.key}"${i ? ' data-second' : ''}><h2 class="fm-root">${name({id: m.id, name: m.root})}</h2><div class="fm-divs">${m.divisions.map(division).join('\n')}</div></div>`;
const count = () => { let n = 0; const walk = x => { n += x.names.length; x.children.forEach(walk); }; map.maps.forEach(m => m.divisions.forEach(walk)); return n; };

function main() {
  return `<main id="main" class="research-main fm-main">
<!-- discovery-crumb:start --><div class="resource-wayfinding"><nav aria-label="Breadcrumb"><a href="/">Home</a><span>/</span><a href="/learn">Learn</a></nav><div><a href="/explore">Find a resource</a><button type="button" data-save-resource>Save resource</button></div></div><!-- discovery-crumb:end -->
<div class="desk-heading fm-heading"><div><h1>${map.name}</h1><p class="desk-lead">All of finance on one page. Tap any name to learn what it means.</p></div></div>
<div class="fm" id="desk-tool" tabindex="-1">
<div class="fm-bar"><div class="fm-tabs" role="group" aria-label="Choose a map">${map.maps.map((m, i) => `<button type="button" data-tab="${m.key}" aria-pressed="${!i}">${m.tab}</button>`).join('')}</div>
<div class="fm-find"><label><span class="fm-sr">Find a name on the map</span><input id="fm-search" type="search" placeholder="Find a name, like bonds" autocomplete="off" spellcheck="false" maxlength="40"></label><div id="fm-results" class="fm-results" hidden></div></div></div>
<div class="fm-chips" role="group" aria-label="Go to a division"></div>
<a class="fm-skip" href="#fm-after">Skip the map</a>
<div class="fm-stage"><div class="fm-view" id="fm-view" role="region" aria-label="Finance tree">
${map.maps.map(sheet).join('\n')}
</div>
<div class="fm-info" id="fm-info" role="status" hidden></div>
<div class="fm-tools" role="group" aria-label="Map view"><button type="button" data-do="in" aria-label="Zoom in">+</button><button type="button" data-do="out" aria-label="Zoom out">−</button><button type="button" data-do="fit">Whole map</button><button type="button" data-do="list" aria-pressed="false">List</button><button type="button" data-do="full" aria-pressed="false">Full screen</button></div></div>
</div>
<section class="desk-sources tool-explainer" id="fm-after"><div><h2>How to read the map</h2><p>Start at the top and go down. Each division splits into boxes, and each box lists what belongs inside it. Tap a name to open its page, with a definition, why it matters and an example. Search for a name and the yellow line shows its way back to the top.</p></div><div><h3>Two maps</h3><p>The first covers all of finance. The second opens up one division, the financial system, and goes further into its markets, institutions, instruments, services and regulators.</p></div><div><h3>Same name, different places</h3><p>Bonds appear under personal investing, company funding and government debt, because each uses them for a different reason. Rules and regulators differ by country and can change.</p></div></section>
<p class="muted small" style="margin:24px 0">Educational information, not investment advice. <a href="/risk-disclosure">Financial risk disclosure</a></p>
</main>`;
}
function render() {
  const base = shell(read('tools/research-score.html'), page).replace(/<main[\s\S]*<\/main>/, main);
  return base.replace(/<script src="\/assets\/js\/desk\/common\.js[^\n]*\n<script src="\/assets\/js\/desk\/finance-map\.js[^>]*><\/script>/, `<script src="/assets/js/desk/finance-map.js?v=${V}" defer></script>`)
    .replace(/<link rel="stylesheet" href="\/assets\/css\/desk-pages\.css[^>]*>/, `<link rel="stylesheet" href="/assets/css/finance-map.css?v=${V}">`)
    .replace('Skip to the tool', 'Skip to the map')
    // The floating assistant button would cover names on the map.
    .replace('<body ', '<body data-no-assistant ');
}
function build() {
  write(page.file, render());
  const json = f => JSON.parse(read(f)), save = (f, v) => write(f, JSON.stringify(v, null, 2) + '\n');
  const index = json('assets/resource-index.json'), design = json('scripts/design-inventory.json'), meta = json('scripts/site-page-metadata.json'), routes = json('assets/config/url-routes.json');
  const entry = {url: map.path, title: page.name, description: page.description, category: page.category, topic: '', keywords: page.keywords}, at = index.findIndex(e => e.url === map.path);
  if (at < 0) index.splice(index.findLastIndex(e => e.category === page.category) + 1, 0, entry); else index[at] = entry;
  if (!design.some(d => d.page === page.file)) design.push({page: page.file, layout: 'standalone', section: 'LEARN'});
  meta[page.file] = {name: page.name, description: page.description, image: page.image}; routes['/' + page.file] = map.path;
  save('assets/resource-index.json', index); save('scripts/design-inventory.json', design); save('scripts/site-page-metadata.json', meta); save('assets/config/url-routes.json', routes);
  const sitemap = read('sitemap.xml'), loc = `<loc>${SITE}${map.path}</loc>`;
  if (!sitemap.includes(loc)) write('sitemap.xml', sitemap.replace('</urlset>', `  <url>${loc}</url>\n</urlset>`));
  console.log(`Finance map written: ${count()} names`);
}
if (require.main === module) build();
module.exports = {build, render, page, count};
