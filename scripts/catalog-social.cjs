'use strict';
// The public library supplies both the search label and social card copy.
// Keep the hand-edited product cards, and never turn private or dated URLs
// into evergreen cards. A path separator can't occur inside these slugs.
const {products} = require('../content/product-seo.cjs');
const curated = new Set(products.map(p => p.file));
const tools = /^\/(?:personal-finance|corporate-finance|financial-system|public-finance|markets|crypto|tools|research)(?:\/[a-z0-9-]+)?$/;
const sections = /^\/(?:apps|business-review|careers|chart-of-the-week|events|explainers|graphics|help|lists|member-benefits|originals|press|schools|submit-a-tip|topics|updates|weather)$/;
const cards = new Map();
for (const entry of require('../assets/resource-index.json')) {
  const {url, title, description, category} = entry;
  const file = url.slice(1) + '.html';
  if (curated.has(file) || url === '/research/my-note' || !(tools.test(url) || sections.test(url))) continue;
  cards.set(file, {file, id: 'catalog-' + url.slice(1).replaceAll('/', '--'), h1: title, description, category});
}
module.exports = cards;
