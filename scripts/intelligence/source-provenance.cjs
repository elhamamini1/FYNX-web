'use strict';

// Only recognize the confirmed Investing.com international/Nigeria wire format.
// A shared headline alone isn't enough to infer common reporting.
function investingEdition(source) {
  let url;
  try { url = new URL(source.url); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const host = url.hostname.replace(/^www\./, '');
  if ((host === 'investing.com' && source.publisher !== 'Investing.com') ||
      (host === 'ng.investing.com' && source.publisher !== 'Investing.com Nigeria') ||
      !['investing.com', 'ng.investing.com'].includes(host)) return null;
  const slug = /^\/news\/[^/]+\/([a-z0-9-]+)-93ch-\d+\/?$/i.exec(url.pathname);
  const title = String(source.title || '').normalize('NFKC').trim().toLowerCase()
    .replace(/(?:\s*[-–—]\s*|\s+)by\s+investing\.com$/i, '').replace(/\s+/g, ' ').trim();
  const at = Date.parse(source.publishedAt);
  return slug && title && Number.isFinite(at) ? {host, key:slug[1].toLowerCase()+'|'+title, at} : null;
}

function reportingLine(sources, when) {
  const [primary] = sources, others = sources.length - 1;
  return `${primary.publisher} reported this story on ${when(primary.publishedAt)}${others ? `, and ${others} other outlet${others > 1 ? 's' : ''} (${sources.slice(1, 4).map(s => s.publisher).join(', ')}) covered the same development` : ''}.`;
}

function presentationRecord(record, when) {
  // Apply only to the reviewed article while the existing translated editions
  // have exact correction copy. Don't withdraw other articles' localized URLs.
  if (record.slug !== 'snb-sees-elevated-inflation-ahead-moderate-global-4c9a1f') return record;
  // Don't rewrite editorial or AI prose, or remove a regional excerpt's attribution.
  if (record.method !== 'data' || record.narrative || record.excerpt || record.sources?.length < 2) return record;
  const sources = [], editions = [], recognized = [];
  for (const source of record.sources || []) {
    const item = investingEdition(source);
    const owner = item && recognized.find(x => x.item.host === 'investing.com' && item.host === 'ng.investing.com' && x.item.key === item.key &&
      Math.abs(x.item.at - item.at) <= 5 * 60 * 1000);
    if (owner) editions.push({source, originalURL:owner.source.url});
    else { sources.push(source); if (item) recognized.push({source,item}); }
  }
  if (!editions.length || typeof record.summary !== 'string' || !Array.isArray(record.facts)) return record;
  const original = reportingLine(record.sources, when);
  if (record.summary !== original && !record.summary.startsWith(original + ' ')) return record;
  const repeats = new Set(editions.map(({source}) => `${source.publisher} (${when(source.publishedAt)}): ${source.title}`));
  return {...record, sources, editions, facts:record.facts.filter(fact => !repeats.has(fact)),
    summary:reportingLine(sources, when) + record.summary.slice(original.length)};
}

module.exports = {presentationRecord,investingEdition};
