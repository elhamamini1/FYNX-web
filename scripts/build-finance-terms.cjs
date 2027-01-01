#!/usr/bin/env node
'use strict';
/* Write one page per meaning, /finance-map/<slug>, at build time (the folder is not committed).
 * Content: content/finance-terms/. Metadata, sitemap and clean links are added by the later site build steps. */
const fs = require('node:fs'), path = require('node:path');
const map = require('../content/finance-map.cjs'), {load, url} = require('./finance-terms.cjs'), {product} = require('../content/topic-products.cjs');
const {readingIndex, numerals} = require('../lib/wiki/volumes.cjs');
const {book, plate, CHECKED} = require('../lib/wiki/books.cjs');
const SITE = 'https://www.fynxfinanceworld.com', V = '20261231-reading-1', UPDATED = ['2026-12-24', 'December 24, 2026'];
const esc = v => String(v).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const plain = t => t.replace(/ \(.*\)$/, ''), cap = s => s[0].toUpperCase() + s.slice(1);
const json = v => JSON.stringify(v).replace(/</g, '\\u003c');
// Google shows about 60 characters, so long names get a shorter ending.
function heading(t) {
  const endings = /(^|\.)regulators\./.test(t.places[0]) ? ['What It Is and What It Does', 'What It Does'] : ['Definition, Use and Example', 'Definition and Example', 'Definition'];
  const ending = endings.find(e => t.title.length + e.length + 9 <= 66);
  return ending ? `${t.title}: ${ending}` : t.title;
}
function describe(text) {
  if (text.length <= 158) return text;
  const first = text.match(/^.{60,158}?[.](?= )/); if (first) return first[0];
  return text.slice(0, 154).replace(/[\s,;:]+\S*$/, '') + '…';
}
// Link the first mention of other pages. Only names that cannot be mistaken for ordinary words.
const SINGLE = ['diversification', 'leverage', 'dividends', 'inflation-linked bonds', 'hedging', 'securitization', 'arbitrage', 'stablecoins', 'warrants', 'swaption', 'derivatives', 'collateralized debt obligation', 'repo', 'eurobond', 'factoring', 'underwriting', 'bankruptcy', 'annuity', 'rebalancing', 'cryptocurrency', 'blockchain', 'mortgage'];
const SKIP = new Set(['financial system', 'personal loan', 'private banking', 'market data', 'trade execution', 'public funds', 'goal saving']);
function phrases(terms) {
  const out = [];
  for (const t of terms.values()) { const p = plain(t.title); if ((/[ -]/.test(p) && !/[(),]/.test(p) && !SKIP.has(p.toLowerCase())) || SINGLE.includes(p.toLowerCase())) { out.push([p, t.slug]); if (/[a-z]s$/.test(p) && / /.test(p)) out.push([p.slice(0, -1), t.slug]); else if (/ /.test(p) && /[a-rt-xz]$/.test(p)) out.push([p + 's', t.slug]); } }
  out.push(['mortgages', 'mortgage']);
  return out.filter(([, s]) => terms.has(s)).sort((a, b) => b[0].length - a[0].length);
}
function linker(list, self) {
  const used = new Set([self]); let left = 6;
  return text => {
    let parts = [text];
    for (const [phrase, slug] of list) {
      if (!left) break; if (used.has(slug)) continue;
      for (let i = 0; i < parts.length; i++) {
        if (typeof parts[i] !== 'string') continue;
        const m = new RegExp(`(?<![\\w-])${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'i').exec(parts[i]); if (!m) continue;
        parts.splice(i, 1, parts[i].slice(0, m.index), {href: url(slug), text: m[0]}, parts[i].slice(m.index + m[0].length)); used.add(slug); left--; break;
      }
    }
    return parts.map(p => typeof p === 'string' ? esc(p) : `<a href="${p.href}">${esc(p.text)}</a>`).join('');
  };
}
function renderer() {
  const {terms, page, nodes} = load(), list = phrases(terms);
  const reading = readingIndex();
  function bookLink(slug, division) {
    const {href, book, chapter, volume} = reading(slug, division);
    return `<a class="ft-reading" href="${href}">
      <span class="ft-cover ft-volume-${volume}" aria-hidden="true">${numerals[volume-1]}</span>
      <span><small>FYNX Wiki · Book ${numerals[volume-1]}</small><strong>${esc(book)}</strong>
      <span>${esc(chapter)} <span aria-hidden="true">→</span></span></span></a>`;
  }
  const chain = id => { const out = []; for (let n = nodes.get(id); n; n = nodes.get(n.parent)) out.unshift(n); return out; };
  const label = n => cap(n.name), term = id => terms.get(page.get(id));
  // The branch of the tree this page belongs to, drawn with the map's own lines.
  function branch(id) {
    const up = chain(id), on = new Set(up.map(n => n.id)), top = up.slice(0, 3), below = up[Math.min(up.length - 1, 2)];
    const link = (n, cls) => `<a class="fm-n${n.id === id ? ' fm-on' : on.has(n.id) ? ' fm-up' : ''}${cls || ''}" href="${url(page.get(n.id))}"${n.id === id ? ' aria-current="page"' : ''}>${esc(n.name)}</a>`;
    const rows = (items, deep) => items.length ? `<ul>${items.map(x => { const kids = deep ? rows(x.children, true) : ''; return `<li${kids ? ' class="fm-group"' : ''}><span class="fm-row">${x.names.map(n => link({id: n.id, name: n.name})).join(', ')}</span>${kids}</li>`; }).join('')}</ul>` : '';
    return `<div class="ft-branch">${top.map((n, i) => `<p class="${['fm-root', 'fm-head', 'fm-box'][i]}">${link(n)}</p>`).join('')}<div class="fm-sheet">${rows(below.children, up.length > 2)}</div></div>`;
  }
  const strip = id => { const root = chain(id)[0], m = map.maps.find(x => x.id === root.id), at = chain(id)[1]?.id;
    return `<div class="ft-strip"><p class="ft-strip-root"><a href="${url(page.get(m.id))}">${esc(m.root)}</a></p><ul>${m.divisions.map(d => `<li><a href="${url(page.get(d.id))}"${d.id === at ? ' class="is-here"' : ''}>${esc(d.names[0].name)}</a></li>`).join('')}</ul></div>`; };
  function render(shell, t) {
    const home = t.places[0], up = chain(home), link = linker(list, t.slug), others = t.places.slice(1).filter((id, i, all) => all.findIndex(x => nodes.get(x).parent === nodes.get(id).parent) === i);
    const short = plain(t.title), division = up[1], section = (id, title, text) => `<section aria-labelledby="${id}"><h2 id="${id}">${title}</h2><p>${text}</p></section>`;
    const siblings = up.length > 1 ? nodes.get(nodes.get(home).parent).children.flatMap(c => c.names).filter(n => page.get(n.id) !== t.slug) : [];
    const seen = new Set([t.slug]), related = [...nodes.get(home).children.flatMap(c => c.names), ...siblings].filter(n => { const s = page.get(n.id); return !seen.has(s) && seen.add(s); }).slice(0, 8);
    const crumbs = [['Finance Map', map.path], ...(division && division.id !== home ? [[label(division), url(page.get(division.id))]] : [])];
    const title = heading(t), tool = product(t.slug), long = book(t.slug);
    // A short definition has room for a specific next step. Mirror the real
    // action on the page, without cutting a definition short to make it fit.
    const action = tool?.action.replace(/\bmy\b/g, 'your');
    const summary = action && t.definition.length + action.length + 2 <= 158
      ? `${t.definition} ${action}${/[.?!]$/.test(action) ? '' : '.'}` : describe(t.definition);
    const schema = {'@context': 'https://schema.org', '@graph': [
      {'@type': 'BreadcrumbList', itemListElement: [['FYNX', '/'], ...crumbs, [t.title, url(t.slug)]].map(([name, p], i) => ({'@type': 'ListItem', position: i + 1, name, item: SITE + p}))},
      {'@type': 'DefinedTerm', '@id': SITE + url(t.slug) + '#term', name: short, ...(t.title !== short ? {alternateName: t.title.match(/\((.*)\)$/)[1]} : {}), description: t.definition, url: SITE + url(t.slug), inDefinedTermSet: {'@type': 'DefinedTermSet', name: map.name, url: SITE + map.path}}]};
    const main = `<main id="main" class="research-main fm-main ft">
<!-- discovery-crumb:start --><div class="resource-wayfinding"><nav aria-label="Breadcrumb"><a href="/">Home</a>${crumbs.map(([n, p]) => `<span>/</span><a href="${p}">${esc(n)}</a>`).join('')}</nav><div><a href="/explore">Find a resource</a><button type="button" data-save-resource>Save resource</button></div></div><!-- discovery-crumb:end -->
<div class="ft-grid"><article class="ft-text reader-main" id="desk-tool" tabindex="-1">
<div class="reader-wayfinding"><nav class="ft-edition" aria-label="Encyclopedia"><a href="/wiki">FYNX Wiki</a><span aria-hidden="true">/</span><a href="/wiki/a-z">A–Z Index</a></nav></div>
<h1>${esc(t.title)}</h1>
<p class="ft-definition">${esc(t.definition)}</p>
<p class="ft-go">${tool ? `<a class="ft-button ft-do" href="${esc(tool.url)}">${esc(tool.action)}</a>` : ''}<a class="ft-button ft-map" href="${map.path}#${home}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15M15 6v15"/></svg>See it on the map</a></p>
${long ? `<div class="wb"><div class="wb-top">${plate(t.slug)}${long.facts}</div>${long.contents([['example', 'Example'], ['watch', 'What to watch out for'], ['related', 'Related terms']])}</div>` : ''}
${section('how', 'How it works', link(t.how))}
${section('why', 'Why it matters', link(t.why))}${long ? `\n<div class="wb wb-body">${long.body}${long.jump}</div>` : ''}
<section class="ft-example" aria-labelledby="example"><h2 id="example">Example</h2><p>${link(t.example)}</p></section>
${section('watch', 'What to watch out for', link(t.watch))}${long ? `\n<div class="wb">${long.sources}</div>` : ''}
${related.length ? `<section aria-labelledby="related"><h2 id="related">Related terms</h2><ul class="ft-related">${related.map(n => `<li><a href="${url(page.get(n.id))}">${esc(plain(terms.get(page.get(n.id)).title))}</a></li>`).join('')}</ul></section>` : ''}
<p class="ft-note">Educational information, not investment, tax or legal advice. Examples use round numbers. Rules differ by country. Updated <time datetime="${long ? CHECKED : UPDATED[0]}">${long ? 'January 1, 2027' : UPDATED[1]}</time>.</p></article>
<aside class="ft-side" aria-labelledby="place">${bookLink(t.slug,division?.id)}<h2 id="place">Where it sits</h2>${branch(home)}${others.length ? `<div class="ft-also"><h3>Also on the map</h3><ul>${others.map(id => `<li><a href="${map.path}#${id}">${chain(id).slice(1, -1).map(label).map(esc).join(' › ') || esc(label(nodes.get(id)))}</a></li>`).join('')}</ul></div>` : ''}</aside></div>
<section class="ft-all" aria-labelledby="all"><h2 id="all">All of finance on one map</h2><p>This is one of ${terms.size} topics on the ${map.name}. Drag, zoom and tap any name to see what it means and what it connects to.</p>${strip(home)}<p><a class="ft-button" href="${map.path}">Open the full map</a></p></section>
<details class="ft-markets"><summary>Market snapshots</summary><div data-live-pulse></div></details>
</main>`;
    return shell.replace(/<main[\s\S]*<\/main>/, () => main)
      .replace(/<!-- discovery-schema:start -->[\s\S]*?<!-- discovery-schema:end -->/, () => `<!-- discovery-schema:start --><script type="application/ld+json">${json(schema)}</script><!-- discovery-schema:end -->`)
      .replace(/<!-- search-identity:start -->[\s\S]*?<!-- search-identity:end -->/, '')
      .replace(/<title>[^<]*<\/title>/, () => `<title>${esc(title)}</title>\n<meta name="description" content="${esc(summary)}">\n<link rel="canonical" href="${SITE}${url(t.slug)}">`)
      .replace(/<link rel="stylesheet" href="\/assets\/css\/finance-map\.css[^>]*>/, `<link rel="stylesheet" href="/assets/css/finance-map.css?v=${V}"><link rel="preload" href="/assets/fonts/wiki/source-serif-4.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/assets/css/finance-terms.css?v=${V}">${book(t.slug) ? `<link rel="stylesheet" href="/assets/css/wiki-books.css?v=${CHECKED}">` : ''}`)
      .replace(/<script src="\/assets\/js\/desk\/finance-map\.js[^>]*><\/script>\n?/, '').replace(' data-no-assistant', '')
      .replace('Skip to the map', 'Skip to the definition')
      .replace(/<noscript><p class="notice">Enable JavaScript[\s\S]*?<\/noscript>/, '');
  }
  return {terms, page, nodes, render};
}
// The map page is the shell. Drop its own title, description, canonical and social tags, whichever form they are in.
function blank(html) {
  const end = html.indexOf('</head>');
  const head = html.slice(0, end).replace(/<!-- site-metadata:start -->[\s\S]*?<!-- site-metadata:end -->/, '').replace(/<title>[\s\S]*?<\/title>|<meta (?:name="(?:description|robots|twitter:[^"]*)"|property="og:[^"]*")[^>]*>|<link rel="canonical"[^>]*>/g, '');
  return head + '<title></title>\n' + html.slice(end);
}
function build(root = path.resolve(__dirname, '..')) {
  const out = path.join(root, map.path.slice(1)), {terms, render} = renderer(), shell = blank(fs.readFileSync(path.join(root, 'finance-map.html'), 'utf8'));
  fs.rmSync(out, {recursive: true, force: true}); fs.mkdirSync(out, {recursive: true});
  for (const t of terms.values()) fs.writeFileSync(path.join(out, t.slug + '.html'), render(shell, t));
  console.log(`Finance terms written: ${terms.size} pages`);
}
if (require.main === module) build();
module.exports = {build, renderer, describe, heading, blank};
