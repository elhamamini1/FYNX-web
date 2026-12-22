#!/usr/bin/env node
'use strict';
/* Build assets/data/glossary-tips.json from the existing glossaries, so the tooltips never drift from those pages.
 * Usage: node scripts/build-glossary-tips.cjs [--check] */
const fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const root = path.resolve(__dirname, '..'), target = path.join(root, 'assets/data/glossary-tips.json');
// Everyday words, and words whose market meaning does not fit most sentences on news and lesson pages.
const SKIP = new Set(['delta', 'float', 'tick', 'range', 'trend', 'theme', 'gap', 'session', 'position', 'lot', 'volume', 'close', 'open', 'wick', 'body', 'exit', 'entry', 'roll', 'basis', 'curve', 'beta', 'alpha', 'gamma', 'theta', 'vega', 'execution', 'risk', 'journal', 'setup', 'confirmation', 'momentum', 'retest', 'sweep', 'bid', 'ask', 'news', 'session high', 'session low', 'long', 'short', 'pullback', 'breakout', 'bias', 'edge', 'fill', 'target', 'support', 'resistance', 'bar', 'candle', 'major', 'minor', 'cross', 'flat', 'hold', 'spot', 'scale', 'sector', 'benchmark', 'breadth', 'carry', 'fair value', 'balance', 'discipline', 'fomo', 'consistency', 'market', 'liquid', 'halving', 'bridge', 'gas', 'wallet', 'stable', 'growth', 'policy', 'call', 'put', 'margin', 'correction', 'duration', 'exposure', 'consensus', 'auction', 'options', 'coupon', 'indicator', 'internals', 'dominance', 'divergence', 'spread', 'swap', 'invalidation', 'rotation', 'earnings', 'liquidation', 'yield']);
function build() {
  const terms = new Map(), add = (name, text, href) => { const key = name.trim().toLowerCase(); if (key.length < 3 || SKIP.has(key) || terms.has(key) || !text) return; terms.set(key, {term: name.trim(), text: text.replace(/\s+/g, ' ').trim(), href}); };
  for (const file of fs.readdirSync(path.join(root, 'learn')).filter(f => f.endsWith('-glossary.html')).sort()) {
    const doc = new JSDOM(fs.readFileSync(path.join(root, 'learn', file), 'utf8')).window.document;
    for (const t of doc.querySelectorAll('.glossary article.term')) add(t.querySelector('strong').textContent, t.querySelector('p').textContent, `/learn/${file.replace('.html', '')}#${t.id}`);
  }
  const doc = new JSDOM(fs.readFileSync(path.join(root, 'trading-glossary.html'), 'utf8')).window.document;
  for (const c of doc.querySelectorAll('.term-card')) add(c.querySelector('h3').textContent, c.querySelector('p').textContent, '/trading-glossary');
  return JSON.stringify([...terms.values()].sort((a, b) => a.term.localeCompare(b.term, 'en')), null, 1) + '\n';
}
if (require.main === module) {
  const next = build();
  if (process.argv.includes('--check')) { if (fs.readFileSync(target, 'utf8') !== next) throw new Error('Run node scripts/build-glossary-tips.cjs'); } else fs.writeFileSync(target, next);
  console.log(JSON.parse(next).length, 'glossary tips');
}
module.exports = {build, SKIP};
