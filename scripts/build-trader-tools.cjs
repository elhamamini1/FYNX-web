#!/usr/bin/env node
'use strict';
/* Write /event-lab, /rule-guard and /trade-coach (content/trader-tools.cjs) and register them. Safe to run again.
 * Usage: node scripts/build-trader-tools.cjs, then npm run build:site for metadata. */
const fs = require('node:fs'), path = require('node:path'), {render, register} = require('./build-desk-pages.cjs'), {pages} = require('../content/trader-tools.cjs');
const root = path.resolve(__dirname, '..'), V = '20261226-trader-tools-1', url = p => '/' + p.file.replace(/\.html$/, '');
const related = [{file: 'market-memory.html', glyph: '▤', short: 'Market Memory', hint: 'Full event statistics'}, {file: 'prop-index.html', glyph: '⚑', short: 'Prop firm rules', hint: 'Rules, with sources'}, {file: 'journal.html', glyph: '✎', short: 'Journal', hint: 'Record your trades'}];
const group = {pages: [...pages, ...related], eyebrow: 'FYNX / TRADER TOOLS', menu: 'TRADER TOOLS', label: 'Trader tools', url};
function build() {
  const shell = fs.readFileSync(path.join(root, 'tools/research-score.html'), 'utf8');
  for (const p of pages) {
    const html = render(shell, p, group)
      .replace(/(<link rel="stylesheet" href="\/assets\/css\/desk-pages\.css[^>]*>)/, `$1<link rel="stylesheet" href="/assets/css/trader-tools.css?v=${V}">`)
      .replace(/<script src="\/assets\/js\/desk\/common\.js[^\n]*/, m => [...(p.before || []).map(s => `<script src="/assets/js/${s}?v=${V}" defer></script>`), m].join('\n'));
    fs.writeFileSync(path.join(root, p.file), html.replace(`<a href="${url(p)}">${p.h1}<span class="quant-new-badge">`, `<a href="${url(p)}" aria-current="page">${p.h1}<span class="quant-new-badge">`));
  }
  register(pages, url); console.log(`Trader tools written: ${pages.length}`);
}
if (require.main === module) build();
module.exports = {build, pages, url};
