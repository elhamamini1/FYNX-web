#!/usr/bin/env node
'use strict';
/* Write the investing pages (content/investing-pages.cjs) in the same shell as the other free desk pages, and register them.
 * Usage: npm run build:investing, then npm run build:site for metadata and library cards. Safe to run again. */
const fs = require('node:fs'), path = require('node:path');
const {render: shell, register} = require('./build-desk-pages.cjs'), pages = require('../content/investing-pages.cjs');
const root = path.resolve(__dirname, '..'), V = '20261226-investing-1', url = p => '/' + p.file.replace(/\.html$/, '');
const group = {pages, eyebrow: 'FYNX / INVESTING', menu: 'INVESTING', label: 'Investing tools', url};
const SCRIPTS = ['desk/common.js', 'desk/investing-core.js', 'desk/investing-pages.js'].map(f => `<script src="/assets/js/${f}?v=${V}" defer></script>`).join('\n');
function render(base, p) {
  const extra = p.run === 'value' ? '<link rel="stylesheet" href="/assets/css/valuation.css?v=1"><script defer src="/assets/js/desk/valuation.js?v=1"></script><script defer src="/assets/js/desk/model.js?v=1"></script>' : ['ideas','checkup'].includes(p.run) ? '<script defer src="/assets/js/desk/valuation.js?v=1"></script>' : '';
  const scripts = ['social', 'rmd'].includes(p.run)
    ? SCRIPTS.replace('investing-pages.js?v=' + V, 'investing-pages.js?v=' + require('./release-asset-overrides/investing.json')['assets/js/desk/investing-pages.js'])
    : SCRIPTS;
  return shell(base, {...p, scripts: []}, group)
    .replace('id="desk-tool" tabindex="-1">', `id="desk-tool" tabindex="-1" data-invest="${p.run}">`)
    .replace(/(<link rel="stylesheet" href="\/assets\/css\/desk-pages\.css[^>]*>)/, `$1<link rel="stylesheet" href="/assets/css/investing.css?v=${V}">`)
    .replace(/(<script src="\/assets\/js\/live-pulse\.js)/, () => `${extra}${scripts}\n<script src="/assets/js/live-pulse.js`);
}
function build() {
  fs.copyFileSync(path.join(root,'backend/valuation.js'),path.join(root,'assets/js/desk/valuation.js'));
  const base = fs.readFileSync(path.join(root, 'tools/research-score.html'), 'utf8');
  for (const p of pages) { const html = render(base, p); if (!html.includes('investing-pages.js')) throw Error(p.file + ': the shell has changed and the scripts were not added'); fs.writeFileSync(path.join(root, p.file), html); }
  register(pages, url);
  console.log(`Investing pages written: ${pages.length}`);
}
if (require.main === module) build();
module.exports = {build, render, pages, url};
