'use strict';
const Reader = require('../../backend/news-reader.cjs');
const {COMPANIES} = require('./entities.cjs');
const {investingEdition} = require('./source-provenance.cjs');

function canonical(value) {
  const safe = Reader.safeURL(value);
  if (!safe) return null;
  const u = new URL(safe);
  for (const k of [...u.searchParams.keys()]) if (/^(?:mc_[ce]id|msclkid|dclid|igshid|ref_src|ref_url|_hsenc|_hsmi|mkt_tok)$/i.test(k)) u.searchParams.delete(k);
  u.searchParams.sort();
  return u.href;
}
const words = s => String(s).toLowerCase().normalize('NFKC').replace(/['’]s\b/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
// Use shared origin only where the feed names it, the regional wire IDs agree,
// or both title and precise timestamp match. Outlet count alone is not corroboration.
function reports(sources) {
  // One article can connect two apparent outlets through a common wire,
  // original URL or syndication. Count connected groups independent of order.
  const groups=[];
  for(const s of sources){
    const wire=investingEdition(s), url=canonical(s.url||s.link);
    const publisher=words(s.wireService||s.publisher||s.source||'');
    const keys=new Set();
    if(publisher)keys.add('publisher:'+publisher);
    if(wire)keys.add('wire:'+wire.key);
    if(url)keys.add('url:'+url);
    if(s.title&&s.publishedAt)keys.add('copy:'+words(s.title)+'|'+s.publishedAt);
    if(!keys.size)continue;
    for(let i=groups.length-1;i>=0;i--){
      if(![...keys].some(k=>groups[i].has(k)))continue;
      for(const key of groups[i])keys.add(key);
      groups.splice(i,1);
    }
    groups.push(keys);
  }
  return groups.length;
}
function signature(title) {
  const t = words(title);
  const has = re => re.test(t);
  const kind = has(/\b(correction|corrects|retracts|retraction)\b/) ? 'correction' :
    has(/\b(denies|denied|disputes?|rejects?|no deal|not reached|abandoned|scraps|cancelled|canceled|false)\b/) ? 'denial' :
    has(/\b(approv\w+|regulator\w*|regulatory|antitrust|clears?|blocks?|veto\w*)\b/) ? 'regulatory' :
    has(/\b(negotiations|talks|discusses|rumou?rs?|considers)\b/) ? 'talks' :
    has(/\b(closes|completed?|finalizes)\b.*\b(deal|sale|acquisition|merger)\b/) ? 'completion' :
    has(/\b(deal|agreements?|agrees?|acqui\w+|merger|transaction|buyout)\b/) ? 'deal' :
    has(/\b(earnings|profit|quarterly|results)\b/) ? 'earnings' : '';
  const polarity = has(/\b(fall\w*|drop\w*|down|declin\w+|loss\w*|slip\w*|cut\w*|miss\w*|lower|decreas\w+|blocks?)\b/) ? -1 :
    has(/\b(growth|gain\w*|rise\w*|up|rally|profit\w*|jump\w*|beat\w*|higher|increas\w+|approv\w+)\b/) ? 1 : 0;
  const periods = t.match(/\b(?:q[1-4]|[1-4]q|(?:first|second|third|fourth) quarter|fy ?20\d\d|20\d\d)\b/g) || [];
  const ordinal = {first:'q1',second:'q2',third:'q3',fourth:'q4'};
  const period = p => ordinal[p.split(' ')[0]] || p.replace(/^([1-4])q$/,'q$1').replace(/^fy ?/,'');
  const amounts = [...title.toLowerCase().matchAll(/(?:[$€£]\s*\d[\d,.]*|\d[\d,.]*(?=\s*(?:million|billion|bn|trillion|%)))\s*(?:million|billion|bn|trillion|%|[mbt]\b)?/g)]
    .map(m=>m[0].trim().replace(/[ ,]/g,'').replace(/billion|bn/g,'b').replace(/trillion/,'t').replace('million','m').replace(/(\d)\.0+(?=\D|$)/,'$1'));
  const entities = [...new Set((title.match(/\b[A-Z][A-Z0-9]{1,9}\b/g)||[]).filter(w=>!/^([A-Z]{2,3}D|US|UK|CEO|Q\d|LNG|IPO|GDP|CPI|ETF|NYSE)$/.test(w)))];
  const companies=COMPANIES.filter(c=>c.re.test(title)).map(c=>c.ticker||c.name);
  return {kind,polarity,periods:[...new Set(periods.map(period))].sort(),amounts:[...new Set(amounts)].sort(),entities,companies,t};
}
const overlap=(a,b)=>a.filter(x=>b.includes(x));
// One outlet printing the price or quarter that another leaves out is the same
// report. Two different prices or quarters are not. Every member of a group is
// compared, so a silent report can never bridge two that disagree.
const conflict=(a,b)=>a.length>0 && b.length>0 && !overlap(a,b).length;
const silent=(a,b)=>(a.length>0)!==(b.length>0);
function sameEvent(a,b,similar) {
  if (Math.abs(Date.parse(a.publishedAt)-Date.parse(b.publishedAt))>=30*3600000) return false;
  const l=a.signature || signature(a.title), r=b.signature || signature(b.title);
  if (l.t===r.t && l.amounts.join()===r.amounts.join()) return true;
  if (l.kind!==r.kind && (l.kind && r.kind || ['regulatory','denial','correction','talks','completion'].includes(l.kind||r.kind))) return false;
  if (l.polarity*r.polarity===-1 || conflict(l.periods,r.periods) || conflict(l.amounts,r.amounts)) return false;
  if (l.companies.length && r.companies.length && !overlap(l.companies,r.companies).length) return false;
  if (l.entities.length && r.entities.length && !overlap(l.entities,r.entities).length) return false;
  // A shared buyer or commodity alone does not identify the seller.
  if (l.kind==='deal' && r.kind==='deal' && l.entities.some(x=>!r.entities.includes(x)) &&
      r.entities.some(x=>!l.entities.includes(x))) return false;
  if (l.kind==='deal' && r.kind==='deal' && overlap(l.entities,r.entities).length>=1 &&
      overlap(a.terms,b.terms).filter(x=>!['deal','agreement','agrees','signs','reaches'].includes(x)).length>=2) return true;
  // With a figure or period missing on one side there is less to check, so most
  // of the wording must agree. A few shared topic words are not the same event.
  if (silent(l.periods,r.periods) || silent(l.amounts,r.amounts)) {
    if (overlap(a.terms,b.terms).length/Math.max(a.terms.length,b.terms.length)<0.5) return false;
  }
  return similar(a,b);
}
function rank(items) {
  const score = i => (i.kind==='official-release'?100:0) + (Reader.editorialTier(i)||1)*10 +
    Math.min(6,i.terms?.length||0) + Number(Boolean(i.description)) + Number(Boolean(i.signature?.kind));
  return [...items].sort((a,b)=>score(b)-score(a)||Date.parse(b.publishedAt)-Date.parse(a.publishedAt)||a.url.localeCompare(b.url));
}
const redirect = url => /(^|\.)news\.google\.com$/.test(new URL(url).hostname);
// Resolve only candidates which have multiple reports, before the editorial
// screen. A failed resolution remains a hold. Preserve IDs for inbound links.
async function resolveCandidate(item, resolver) {
  if (!redirect(item.url)) return;
  const resolved = Reader.safeURL(await resolver(item.url));
  if (!resolved || redirect(resolved)) throw Error('unresolved redirect');
  item.feedId = item.id;
  item.url = resolved;
  item.id = Reader.articleId(resolved);
}

// Group only high-confidence duplicates on the recent index. Every previously
// published slug stays in the archive, searchable and individually linkable.
function editions(records) {
  const events=[];
  for (const record of records) {
    const title=record.headline, sig=signature(title);
    const row={title,signature:sig,publishedAt:record.sources[0].publishedAt,
      terms:[...new Set(sig.t.split(' ').filter(t=>t.length>=4))],record};
    const group=events.find(items=>items.every(peer=>sameEvent(row,peer,()=>false)));
    if (group) group.push(row);
    else events.push([row]);
  }
  const members=new Map(), leads=[];
  for (const items of events) {
    const rows=items.map(i=>i.record).sort((a,b)=>reports(b.sources)-reports(a.sources)||
      Reader.editorialTier({source:b.sources[0].publisher})-Reader.editorialTier({source:a.sources[0].publisher})||
      b.stats.length-a.stats.length||Date.parse(b.publishedAt)-Date.parse(a.publishedAt)||a.slug.localeCompare(b.slug));
    leads.push(rows[0]);
    if (rows.length>1) for (const r of rows) members.set(r.slug,rows.filter(x=>x!==r));
  }
  return {members,leads};
}
module.exports={canonical,reports,signature,sameEvent,rank,resolveCandidate,redirect,editions};
