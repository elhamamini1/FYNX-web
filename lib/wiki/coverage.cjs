'use strict';
// Use only dated headlines from the current FYNX Intelligence edition. Links
// lead into the existing reader, where source access and entitlement checks run.
const {esc,date}=require('./layout.cjs');
const {articles}=require('../../intelligence/data/articles.json');
const patterns={
  inflation:/\binflation\b/i, 'price-stability':/\binflation\b/i,
  'federal-reserve':/\b(?:federal reserve|fomc|fed minutes)\b/i,
  'bank-of-england':/\bbank of england\b/i, 'central-banks':/\bcentral banks?\b/i,
  'venture-capital':/\bventure capital\b/i,'private-equity':/\bprivate equity\b/i,
  'mergers-and-acquisitions':/\b(?:merger|acquisition|takeover)\b/i,
  mortgage:/\bmortgage(?:s| rates)\b/i, 'government-bonds':/\b(?:treasury yields?|government bonds?)\b/i,
  'stock-exchange':/\bstock exchange\b/i, gold:/\bgold (?:prices?|futures|bullion)\b/i,
  cryptocurrency:/\b(?:bitcoin|cryptocurrency|ethereum)\b/i,stablecoins:/\bstablecoins?\b/i,
  'financial-stability':/\bfinancial stability\b/i, 'wealth-management':/\bwealth management\b/i,
  'precious-metals':/\bprecious metals\b/i,'cross-border-payments':/\bcross-border payments\b/i
};
function relatedCoverage(slug,stories=articles) {
  const pattern=patterns[slug];
  if (!pattern) return '';
  const story=stories.filter(s=>/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s.slug)&&
    typeof s.headline==='string'&&pattern.test(s.headline)&&s.sources?.[0]?.publisher&&
    Number.isFinite(Date.parse(s.publishedAt))&&Date.parse(s.publishedAt)<=Date.now())
    .sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt))[0];
  if(!story) return '';
  return `<div class="wiki-coverage"><small>Related reporting · ${date(story.publishedAt)} · ${esc(story.sources[0].publisher)}</small>
    <a href="/intelligence/${story.slug}/">${esc(story.headline)}</a></div>`;
}
module.exports={relatedCoverage};
