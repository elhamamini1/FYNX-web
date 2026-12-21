'use strict';
// Load the shared content relevance rules (assets/js/content-relevance.js) on every page that renders news
// cards or section feeds, immediately before the first of those scripts so it is ready when they draw.
// Also writes assets/data/content-relevance.json, the same rules for the Python news collector.
const fs = require('node:fs');
const path = require('node:path');
const {publicSiteFiles} = require('./public-site-files.cjs');

const VERSION = require('./release-asset-overrides/content-relevance.json')['assets/js/content-relevance.js'];
const TAG = `<script src="/assets/js/content-relevance.js?v=${VERSION}" defer></script>`;
const CONSUMERS = /<script\b[^>]*\bsrc="[^"]*\/assets\/js\/(?:coverage|newsroom-media|newsroom-page|fx-desks|terminal-home|your-news|news-intelligence)\.js[^"]*"[^>]*>/;

function inject(html) {
  if (html.includes('/assets/js/content-relevance.js')) return html;
  const match = CONSUMERS.exec(html);
  if (!match) return html;
  return html.slice(0, match.index) + TAG + html.slice(match.index);
}

function exportRules(root) {
  const rules = require(path.join(root, 'assets/js/content-relevance.js')).rules();
  const target = path.join(root, 'assets/data/content-relevance.json');
  const text = JSON.stringify(rules, null, 1) + '\n';
  if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== text) fs.writeFileSync(target, text);
  return rules;
}

function exportLocal(root) {
  const rules = require(path.join(root, 'assets/js/local-news.js')).rules();
  const target = path.join(root, 'assets/data/local-cities.json');
  const text = JSON.stringify(rules, null, 1) + '\n';
  if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== text) fs.writeFileSync(target, text);
}
function build(root) {
  exportRules(root);
  exportLocal(root);
  let changed = 0;
  for (const file of publicSiteFiles(root)) {
    const target = path.join(root, file);
    const html = fs.readFileSync(target, 'utf8');
    const next = inject(html);
    if (next !== html) { fs.writeFileSync(target, next); changed++; }
  }
  return changed;
}

module.exports = {build, inject, exportRules, exportLocal, TAG, VERSION};
if (require.main === module) console.log('content relevance loaded on', build(path.resolve(__dirname, '..')), 'pages');
