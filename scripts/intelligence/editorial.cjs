'use strict';
// Editorial decisions live outside the site package and are tied to one version of the evidence.
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const P = require('./publication.cjs');
const Events = require('./events.cjs');
const ledger = require('../../content/intelligence-reviews.json');
// A mechanical correction is separate from an editor's decision. Record
// the original edit time once, including across clean checkouts of the archive.
const repair = require('../../content/intelligence-volatility-repair.json');
const affected = new Set(repair.slugs);
function correctVolatility(record,now) {
  if (!affected.has(record.slug) || now<Date.parse(repair.at)) return;
  for (const point of record.dataPoints || []) {
    const stat=record.stats?.find(s=>s.symbol===point.symbol);
    if (!(stat?.sigma>0 && Math.abs(stat.day)>stat.sigma && Number.isFinite(stat.zscore)) ||
        !point.text.includes('within one typical daily swing')) continue;
    point.text=point.text.replace('within one typical daily swing','about '+Math.abs(stat.zscore).toFixed(1)+'× its typical daily swing')
      .replace(', yet still the largest',' and the largest');
    if (Date.parse(record.updatedAt)<Date.parse(repair.at)) record.updatedAt=repair.at;
  }
}
const nonempty = s => typeof s === 'string' && !!s.trim();
const normalize = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const promo = /\b(?:betting sites?|bookmaker|promo code|online casino|stocks? (?:i.d|to) buy|price news chart and price|sponsored content|press release)\b/i;
const toKey = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
function sourceKey(s) {
  if (!s || !nonempty(s.publisher) || !nonempty(s.title) || !P.validTime(s.publishedAt) || !P.safeSource(s.url)) return null;
  const url = new URL(s.url);
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  url.hash = '';
  for (const k of [...url.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/i.test(k)) url.searchParams.delete(k);
  return Events.canonical(url.href);
}
function validObservation(s, at) {
  return s && nonempty(s.symbol) && nonempty(s.name) && nonempty(s.source) && !s.stale &&
    ['bp','%'].includes(s.unit) && P.validTime(s.asOf) && Date.parse(s.asOf) <= at + 300000 &&
    [s.day,s.price,s.m1,s.high?.value,s.low?.value].every(Number.isFinite) &&
    (s.unit === 'bp' || (s.low.value > 0 && s.day > -100 && s.m1 > -100)) &&
    s.low.value < s.high.value && s.low.value <= s.price && s.price <= s.high.value &&
    [s.high.date,s.low.date,s.historyStart].every(d => /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d))) &&
    s.high.date >= s.historyStart && s.low.date >= s.historyStart &&
    s.high.date <= s.asOf.slice(0,10) && s.low.date <= s.asOf.slice(0,10);
}
function errors(r, now) {
  const issues = [];
  if (!P.validSlug(r.slug) || !nonempty(r.headline) || !r.facts?.some(nonempty) || !r.dataPoints?.some(p=>nonempty(p.text))) issues.push('incomplete brief');
  if (!P.validTime(r.publishedAt) || !P.validTime(r.updatedAt) || Date.parse(r.publishedAt)>Date.parse(r.updatedAt) || Date.parse(r.updatedAt)>now+300000) issues.push('invalid publication time');
  if (!r.sources?.length || r.sources.some(s=>!sourceKey(s) || Date.parse(s.publishedAt)>Date.parse(r.updatedAt)+600000)) issues.push('missing or invalid source');
  if (!r.stats?.length || !r.stats.every(s=>validObservation(s,Date.parse(r.updatedAt)))) issues.push('invalid market observation');
  if (r.excerpt?.image && !P.articleImage(r,now)) issues.push('unverified image');
  return issues;
}
function review(r, events = [], now = Date.now()) {
  const digest = P.contentFingerprint(r);
  const corrections = affected.has(r.slug) && Date.parse(r.updatedAt)>=Date.parse(repair.at) && now>=Date.parse(repair.at)
    ? [{at:repair.at,text:repair.text}] : [];
  if (r.attributionCorrection) corrections.push(r.attributionCorrection);
  let status = 'pending-review', last = -Infinity;
  if (!Array.isArray(events)) throw Error('Invalid review log for '+r.slug);
  for (const e of events) {
    const at = Date.parse(e.at);
    if (!['draft','pending-review','approved','rejected'].includes(e.status) ||
        !P.validTime(e.at) || at<=last || at>now || !/^[a-f0-9]{64}$/.test(e.digest) ||
        !nonempty(e.reason) || !nonempty(e.reviewer)) throw Error('Invalid editorial event for '+r.slug);
    last = at;
    if (e.correction !== undefined) {
      if (!nonempty(e.correction) || e.status !== 'approved') throw Error('Unapproved correction for '+r.slug);
      corrections.push({at:e.at,text:e.correction});
    }
    status = e.status;
    if (e.digest !== digest) {
      if (status !== 'rejected') status = 'pending-review';
      continue;
    }
    if (e.status === 'approved' && (at<Date.parse(r.updatedAt) || !Array.isArray(e.checkedSources) ||
        !r.sources.length || !r.sources.every(s=>sourceKey(s) && e.checkedSources.includes(s.url)) ||
        e.originalContributionChecked !== true)) throw Error('Approval lacks source or originality checks for '+r.slug);
  }
  return {status,digest,corrections};
}
// Match across runs, not just within the last feed batch. Prefer the most
// informative version for search. Never erase or redirect an old bookmark.
function screening() {
  const titles = new Map(), analyses = new Map(), reports = new Map();
  return (r, remember = true) => {
    const issues = [];
    const title = normalize(r.headline);
    const analysis = toKey(r.stats.map(q=>[q.symbol,q.asOf,q.price,q.day,q.m1,q.high?.value,q.low?.value]).sort());
    const primary = sourceKey(r.sources[0]);
    if (promo.test(title)) issues.push('promotional or listing');
    if (Events.reports(r.sources)<2 || new Set(r.sources.map(s=>normalize(s.publisher))).size<2 || new Set(r.sources.map(sourceKey)).size<2) issues.push('single source');
    if (r.sources.some(s=>/(^|\.)news\.google\.com$/.test(new URL(s.url).hostname))) issues.push('unresolved redirect');
    if (titles.has(title) || reports.has(primary)) issues.push('duplicate report');
    if (analyses.has(analysis)) issues.push('repeated calculation');
    const related = titles.get(title) || reports.get(primary) || analyses.get(analysis);
    if (remember && !related) {
      titles.set(title,r.slug);
      reports.set(primary,r.slug);
      analyses.set(analysis,r.slug);
    }
    return {issues,related};
  };
}
function inventory(records, now=Date.now(), decisions=ledger) {
  const screen=screening(), rows=new Map();
  const score = r => Math.min(4,r.sources.length)*10 + r.stats.length;
  for (const r of [...records].sort((a,b)=>score(b)-score(a)||a.publishedAt.localeCompare(b.publishedAt)||a.slug.localeCompare(b.slug))) {
    if (rows.has(r.slug)) throw Error('Duplicate slug '+r.slug);
    const invalid = errors(r,now);
    if (invalid.length) throw Error(r.slug+': '+invalid.join(', '));
    const decision = review(r,Object.hasOwn(decisions,r.slug)?decisions[r.slug]:[],now);
    const {issues,related} = screen(r, !['draft','rejected'].includes(decision.status));
    // Single-source legacy pages with their own distinct measurements stay
    // accessible. All new records must clear the stricter feed checks.
    const index = !['draft','rejected'].includes(decision.status) &&
      !issues.some(i=>i!=='single source') && (r.method==='data'||decision.status==='approved');
    rows.set(r.slug,{...decision,issues,related,index,advertising:false});
  }
  for (const slug of Object.keys(decisions)) if (!rows.has(slug)) throw Error('Unknown review target '+slug);
  return rows;
}
function records(dir) {
  return ['articles','archive'].flatMap(name=>JSON.parse(fs.readFileSync(path.join(dir,name+'.json'),'utf8')).articles);
}
// One-way repair of automated comparisons where a named analyst was
// mistaken for the subject. Never invent a quote or rewrite an approval.
// Keep the previous evidence digest and the correction with the record.
function repairAttribution(record, now, publisher, decisions=ledger) {
  if (record.method!=='data' || record.narrative || Object.hasOwn(decisions,record.slug) ||
      !record.companies?.length || record.attributionCorrection) return;
  const text=record.sources.map(s=>s.title).join('\n');
  if (!/\b(?:recommends?|backs|strategists?|analysts?|economists?|according to)\b/i.test(text)) return;
  const quotes=Object.fromEntries(record.stats.map(s=>[s.symbol,s]));
  const link=require('./entities.cjs').linkStory(text,{quotes});
  if (!record.stats.some(s=>link.uncertain.includes(s.symbol))) return;
  const accepted=new Map([...link.markets.map(m=>[m.symbol,m]),...link.companies.map(c=>[c.ticker,c])]);
  const retained=record.stats.filter(s=>accepted.has(s.symbol));
  if (!retained.length) return;
  const change = require('./attribution-repair.json')[record.slug];
  if (!change || now<Date.parse(change.at) || P.contentFingerprint(record)!==change.previousDigest) return;
  record.stats=retained.map(s=>({...s,matchReason:accepted.get(s.symbol).matchReason,confidence:accepted.get(s.symbol).confidence}));
  record.markets=record.stats.map(s=>s.symbol);
  record.dataPoints=record.dataPoints.filter(p=>!p.symbol || accepted.has(p.symbol));
  record.companies=link.companies;
  record.themes=link.themes;
  record.summary=publisher.summaryLine(record);
  record.whyData=publisher.whyLine(record);
  record.attributionCorrection=change;
}
module.exports = {repairAttribution,correctVolatility,errors,review,inventory,records,screening,sourceKey,validObservation};
if(require.main===module) {
  const data=records(path.resolve(__dirname,'../../intelligence/data'));
  const rows=inventory(data);
  console.log(JSON.stringify(data.map(r=>({slug:r.slug,...rows.get(r.slug),sources:r.sources.map(s=>s.url)})),null,2));
}
