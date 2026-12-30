'use strict';
// SEC metadata and bounded primary-document extraction. Only structured fields and
// matched labels leave this module. Never forward a document body or an address.
const {entity} = require('./statements-core.cjs');
const {recentFilings} = require('./filings-core.cjs');
const FORMS = '8-K,6-K,S-1,S-3,S-3ASR,F-1,F-3,F-3ASR,424B1,424B2,424B3,424B4,424B5,424B7,424B8,FWP,RW,POS AM,EFFECT,SCHEDULE 13D,SCHEDULE 13G,144,25,25-NSE';
const allowed = new Set(FORMS.split(','));
const accOK = a => /^\d{10}-\d{2}-\d{6}$/.test(a);
const fileNumber = v => /^333-\d{1,9}(?:-\d{1,3})?$/.test(v) ? v : undefined;
const base = form => form.replace(/\/A$/, '');
const covers = form => allowed.has(base(form));
const isDay = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
function date(v) {
  const m = /^(\d\d?)\/(\d\d?)\/(\d{4})$/.exec(v);
  const d = m ? [m[3],m[1].padStart(2,'0'),m[2].padStart(2,'0')].join('-') : v;
  return isDay(d) ? d : undefined;
}
function indexPage(payload, day) {
  const total = payload?.hits?.total?.value, hits = payload?.hits?.hits;
  if (!isDay(day) || !Number.isInteger(total) || total < 0 || !Array.isArray(hits) || payload.timed_out || payload._shards?.failed) throw Error('Invalid SEC search response');
  const rows = [];
  for (const h of hits) {
    const s = h?._source, form = String(s?.form || ''), acc = s?.adsh;
    if (!covers(form) || !accOK(acc) || !h._id?.startsWith(acc + ':') || s.file_date !== day || s.file_type !== form) continue;
    // EDGAR Search lists the subject company before the filer for 144 and 13D/G.
    // The XML issuer CIK is checked separately before attributing any amounts.
    const [company, party] = (s.display_names || []).map(entity);
    if (!company?.cik || !company.name || company.cik !== Number(s.ciks?.[0])) continue;
    const row = {acc, day, form, cik:company.cik, name:company.name, symbols:company.tickers,
      file:fileNumber(s.file_num?.[0]), items:(s.items || []).filter(x => /^\d\.\d{2}$/.test(x))};
    if (/^(144|SCHEDULE )/.test(form) && party) row.party = party.name;
    rows.push(row);
  }
  return {total, rows, capped:payload.hits.total.relation === 'gte'};
}
function history(sub, cik) {
  const data = recentFilings(sub, cik, 1000), r = sub.filings.recent;
  const eastern = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/New_York', dateStyle:'short', timeStyle:'medium'});
  const indexes = new Map(r.accessionNumber.map((acc,i) => [acc,i]));
  const rows = data.filings.filter(f => covers(f.form)).map(f => {
    const i = indexes.get(f.accession), when = r.acceptanceDateTime?.[i];
    const row = {acc:f.accession, day:f.filed, form:f.form, cik:+cik, name:data.name, symbols:data.tickers,
      items:f.items.map(item => item.code), file:fileNumber(r.fileNumber?.[i]), description:f.description};
    if (when && Number.isFinite(Date.parse(when))) row.accepted = eastern.format(new Date(when));
    if (f.form === 'EFFECT') {
      const [reg,,effective] = String(r.items?.[i] || '').split(',');
      row.effective = date(effective?.trim().slice(0,10));
      if (/^(?:[SF]-[13]|POS AM)$/.test(reg?.trim())) row.registration = reg.trim();
    }
    return row;
  });
  return {cik:+cik, name:data.name, symbols:data.tickers, rows, since:data.filings.at(-1)?.filed,
    older:Boolean(data.olderFiles || data.total > 1000), count:data.filings.length};
}
function archiveURL(cik, acc) {
  if (!/^\d{1,10}$/.test(String(cik)) || +cik < 1 || !accOK(acc)) throw Object.assign(Error('Invalid SEC identifiers'), {status:400});
  return 'https://www.sec.gov/Archives/edgar/data/' + Number(cik) + '/' + acc.replace(/-/g,'') + '/' + acc + '.txt';
}
// Use just the opening of the complete submission, which includes both the
// EDGAR acceptance stamp and the primary document. Stop before exhibits.
async function prefix(response) {
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let text = '', left = 256 * 1024;
  try {
    while (left > 0) {
      const {done,value} = await reader.read();
      if (done) break;
      text += decoder.decode(value.subarray(0,left), {stream:true});
      left -= value.length;
      if (text.includes('</DOCUMENT>')) break;
    }
  } finally { await reader.cancel(); }
  return text.split('</DOCUMENT>',1)[0];
}
function plain(v) {
  return v.replace(/<[^>]{0,4096}>/g,' ').replace(/&#(\d{1,7});/g, (_,n) => +n <= 0x10ffff ? String.fromCodePoint(+n) : ' ')
    .replace(/&amp;/gi,'&').replace(/&(?:nbsp|thinsp);|\u200b/gi,' ').replace(/&(?:ndash|mdash|hyphen);|[‐‑–—]/gi,'-')
    .replace(/&(?:ldquo|rdquo|quot);/gi,'"').replace(/\s+/g,' ').trim();
}
const blocks = (xml, key) => Array.from(xml.matchAll(new RegExp('<'+key+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+key+'>','gi')), m => m[1]);
const tag = (xml, key) => plain(blocks(xml,key)[0] || '').slice(0,160);
function number(v) {
  const n = String(v || '').replace(/,/g,'');
  return /^\d{1,15}(?:\.\d{1,9})?$/.test(n) ? Number(n) : undefined;
}
function ownership(xml, form) {
  const g = form.includes('13G');
  const persons = blocks(xml,g ? 'coverPageHeaderReportingPersonDetails' : 'reportingPersonInfo').map(b => {
    const pct = number(tag(b,g ? 'classPercent' : 'percentOfClass'));
    return {party:tag(b,'reportingPersonName'), pct:pct <= 100 ? pct : undefined,
      shares:number(tag(b,g ? 'reportingPersonBeneficiallyOwnedAggregateNumberOfShares' : 'aggregateAmountOwned'))};
  }).filter(p => p.party);
  return {persons, event:date(tag(xml,g ? 'eventDateRequiresFilingThisStatement' : 'dateOfEvent')),
    security:tag(xml,'securitiesClassTitle') || tag(xml,'securitiesClass'),
    blocker:/\b(?:beneficial ownership limitation|ownership blocker|blocker provision)\b/i.test(xml),
    exit:/\b(?:ceased to (?:be the beneficial owner of|beneficially own)|no longer beneficially owns?) more than (?:five|5)\s*(?:percent|%)/i.test(plain(xml))};
}
function sales(xml) {
  return {party:tag(xml,'nameOfPersonForWhoseAccountTheSecuritiesAreToBeSold'),
    relationship:blocks(xml,'relationshipToIssuer').map(plain).join(', ').slice(0,160),
    lots:blocks(xml,'securitiesInformation').map(b => ({
      security:tag(b,'securitiesClassTitle'), shares:number(tag(b,'noOfUnitsSold')),
      value:number(tag(b,'aggregateMarketValue')), outstanding:number(tag(b,'noOfUnitsOutstanding')),
      saleDate:date(tag(b,'approxSaleDate')), broker:tag(blocks(b,'brokerOrMarketmakerDetails')[0] || '','name')
    }))};
}
// Terms are mentions in the filing, not transaction outcomes. Restrict price
// extraction to an explicit offer price and keep units separate from shares.
const terms = [
  ['ATM', /\bat[- ]the[- ]market (?:equity |sales |stock )?(?:offering|program|agreement|issuance|sales|facility)\b/i],
  ['Equity line', /\b(?:equity line of credit|equity purchase facility|standby equity purchase agreement|committed equity facility)\b/i],
  ['Variable conversion', /\b(?:variable (?:rate|conversion price) (?:convertible|notes?|debentures?|financing)|conversion price (?:shall be |is )?(?:equal to |at )?\d+(?:\.\d+)?% (?:of|discount to) (?:the )?(?:lowest |average |daily |closing )?(?:vwap|trading price|market price)|floating conversion price)\b/i],
  ['PIPE', /\b(?:PIPE (?:investment|financing|offering|transaction)|private investment in public equity)\b/i],
  ['Registered direct', /\bregistered direct offering\b/i],
  ['Resale', /\b(?:resale by|selling (?:stockholders?|shareholders?|securityholders?)|offered for resale)\b/i],
  ['Private placement', /\bprivate placement of\b/i],
  ['Best efforts', /\bbest[- ]efforts (?:basis|offering)\b/i],
  ['IPO', /\binitial public offering of (?:our|the company)/i],
  ['Convertible', /\bconvertible (?:senior |secured |unsecured )?(?:notes?|debentures?|preferred|bonds?|debt)\b/i],
  ['Warrants', /\b(?:pre[- ]funded warrants?|warrants? (?:to purchase|exercisable for|exercise price))\b/i]
];
function financing(text) {
  const t = plain(text).slice(0,40000), cover = t.slice(0,14000);
  const tags = terms.filter(([,re]) => re.test(t)).map(([label]) => label);
  const p = /\b(?:offering|offer|purchase) price (?:of |is |will be )?\$\s*([\d,.]+) (?:per|for each) (?:common |ordinary )?(share|unit|ADS)\b/i.exec(cover);
  const g = /\b(?:aggregate )?gross proceeds (?:to (?:us|the company) )?(?:(?:of|are|will be|are expected to be|were) )?(?:approximately )?\$\s*([\d,]+(?:\.\d+)?)(?: (million|billion|thousand))?\b/i.exec(cover);
  const limit = /\b(?:aggregate (?:offering|sales?) price (?:of )?(?:up to |not to exceed )?|up to (?:an aggregate of )?)\$\s*([\d,]+(?:\.\d+)?)(?: (million|billion|thousand))?\b/i.exec(cover);
  const amount = m => m && number(m[1]) > 0 ? number(m[1])*({million:1e6,billion:1e9,thousand:1e3}[m[2]?.toLowerCase()] || 1) : undefined;
  return {tags, price:p ? number(p[1]) : undefined, unit:p?.[2].toLowerCase(), gross:amount(g), limit:amount(limit)};
}
function details(raw, cik, acc) {
  const header = raw.split('</SEC-HEADER>')[0], form = /CONFORMED SUBMISSION TYPE:\s*([^\r\n]+)/.exec(header)?.[1].trim();
  if (!form || !covers(form) || !accOK(acc) || !header.includes('ACCESSION NUMBER:') ||
      /ACCESSION NUMBER:\s*(\S+)/.exec(header)?.[1] !== acc ||
      !Array.from(header.matchAll(/CENTRAL INDEX KEY:\s*(\d+)/g),m => +m[1]).includes(+cik)) throw Error('Unmatched SEC submission');
  const stamp = /<ACCEPTANCE-DATETIME>(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)/.exec(header);
  const out = {form, acc, cik:+cik, read:true};
  if (stamp) out.accepted = stamp[1]+'-'+stamp[2]+'-'+stamp[3]+' '+stamp[4]+':'+stamp[5]+':'+stamp[6];
  const doc = raw.split('<TEXT>')[1]?.split('</TEXT>')[0];
  if (!doc) throw Error('Missing primary document');
  if (/^(144|SCHEDULE |EFFECT)/.test(form)) {
    const xml = doc.replace(/<(\/?)\w+:/g,'<$1');
    if (form === 'EFFECT') return {...out, effective:date(tag(xml,'finalEffectivenessDispDate')), registration:tag(xml,'form')};
    if (+tag(xml,'issuerCik') !== +cik) throw Error('Issuer mismatch');
    return {...out,...(form.startsWith('144') ? sales(xml) : ownership(xml,form))};
  }
  return /^(25|RW)/.test(form) ? out : {...out,...financing(doc)};
}
module.exports = {FORMS, indexPage, history, archiveURL, prefix, details, financing, isDay};
