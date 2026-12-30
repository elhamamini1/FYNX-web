#!/usr/bin/env node
'use strict';
/* Write the company and Explore pages (content/company-pages.cjs) in the shared shell and register them. Safe to run again. */
const fs = require('node:fs'), path = require('node:path');
const {render, register} = require('./build-desk-pages.cjs');
const pages = require('../content/company-pages.cjs'), root = path.resolve(__dirname, '..'), V = '20261225-world-1';
const read = f => fs.readFileSync(path.join(root, f), 'utf8'), write = (f, s) => fs.writeFileSync(path.join(root, f), s), url = p => '/' + p.key;
const text = s => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
/* Structured data only where the page really shows questions with answers. */
function schema(p) {
  if (p.key !== 'help' && p.key !== 'explainers') return '';
  const items = [...p.body.matchAll(/<details class="cp-faq"><summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p><\/details>/g)].map(m => ({'@type': 'Question', name: text(m[1]), acceptedAnswer: {'@type': 'Answer', text: text(m[2])}}));
  return `<script type="application/ld+json">${JSON.stringify({'@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: items}).replace(/</g, '\\u003c')}</script>\n`;
}
const NAV = {help: 'Help', 'submit-a-tip': 'Submit a tip', events: 'Events and Q&amp;A', graphics: 'Graphics', 'chart-of-the-week': 'Chart of the Week', explainers: 'Explainers', schools: 'Schools', originals: 'Originals', updates: 'What’s new', press: 'Press', careers: 'Careers', lists: 'Lists', topics: 'All topics', apps: 'Apps', 'member-benefits': 'Member benefits'};
function build() {
  const shell = read('tools/research-score.html');
  for (const p of pages) {
    const nav = Object.entries(NAV).map(([k, t]) => `<a href="/${k}"${k === p.key ? ' aria-current="page"' : ''}>${t}</a>`).join('');
    const main = `<main id="main" class="research-main md cp" data-company-page="${p.key}">\n  <nav class="md-nav" aria-label="Explore FYNX">${nav}</nav>\n  <div class="md-title"><div><h1>${p.h1}</h1><p>${p.lead}</p></div></div>\n  <div id="desk-tool" tabindex="-1">\n${p.body}\n  </div>\n</main>`;
    const scripts = (p.key === 'graphics' ? `<script src="/assets/js/desk/board-core.js?v=${V}" defer></script>\n` : '') + `<script src="/assets/js/company-pages.js?v=${V}" defer></script>`;
    write(p.file, render(shell, {...p, h1: text(p.h1), glyph: '', short: '', hint: ''}).replace(/<main[\s\S]*<\/main>/, () => main).replace('Skip to the tool', 'Skip to the page')
      .replace(/<script src="\/assets\/js\/live-pulse\.js[^>]*><\/script>/, '')
      .replace(/<link rel="stylesheet" href="\/assets\/css\/desk-pages\.css[^>]*>/, `<link rel="stylesheet" href="/assets/css/market-discovery.css?v=20261224-discovery-2">\n<link rel="stylesheet" href="/assets/css/company-pages.css?v=${V}">`)
      .replace('</head>', () => scripts + '\n' + schema(p) + '</head>'));
  }
  register(pages.map(p => ({...p})), url);
  console.log(`Company pages written: ${pages.length}`);
}
if (require.main === module) build();
module.exports = {pages, url, build, schema};
