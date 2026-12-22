'use strict';
/* SEC Form 4 ("statement of changes in beneficial ownership") for one company, parsed from the ownership XML.
 * Reports only what the form says: who, their role, the transaction code, shares, price and shares held afterwards. */
const DAY_RE = /^\d{4}-\d\d-\d\d$/;
// Transaction codes from the SEC's Form 4 instructions.
const CODES = {P: 'Bought on the open market', S: 'Sold on the open market', A: 'Granted by the company', D: 'Returned to the company', F: 'Withheld to pay tax or exercise cost', M: 'Exercised or converted', G: 'Gift', C: 'Converted a derivative', X: 'Exercised an option', J: 'Other (see filing)', I: 'Discretionary plan trade', W: 'Inheritance', V: 'Reported early', L: 'Small purchase', U: 'Tendered in a takeover', K: 'Equity swap', E: 'Short position expired', H: 'Long position expired', O: 'Exercised out of the money', Z: 'Voting trust'};
const ENT = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"};
const text = s => String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ENT[e]).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff))).replace(/\s+/g, ' ').trim();
const block = (xml, tag) => new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`).exec(xml)?.[1] ?? null;
const blocks = (xml, tag) => [...String(xml).matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'g'))].map(m => m[1]);
const value = (xml, tag) => { const b = block(xml || '', tag); return b === null ? null : text(block(b, 'value') ?? b) || null; };
const number = s => s === null || s === '' || !Number.isFinite(Number(s)) ? null : Number(s);
const yes = s => /^(1|true)$/i.test(String(s || ''));

function parseForm4(xml) {
  const doc = block(String(xml || ''), 'ownershipDocument'); if (!doc || !/^4/.test(value(doc, 'documentType') || '')) return null;
  const owners = blocks(doc, 'reportingOwner').map(o => {
    const rel = block(o, 'reportingOwnerRelationship') || '', roles = [];
    if (yes(value(rel, 'isOfficer'))) roles.push(value(rel, 'officerTitle') || 'Officer');
    if (yes(value(rel, 'isDirector'))) roles.push('Director');
    if (yes(value(rel, 'isTenPercentOwner'))) roles.push('Owner of 10% or more');
    if (!roles.length && yes(value(rel, 'isOther'))) roles.push(value(rel, 'otherText') || 'Other');
    return {name: (value(o, 'rptOwnerName') || '').slice(0, 120), role: roles.join(', ').slice(0, 120)};
  });
  const trades = blocks(block(doc, 'nonDerivativeTable') || '', 'nonDerivativeTransaction').map(t => {
    const code = value(t, 'transactionCode'), shares = number(value(t, 'transactionShares')), price = number(value(t, 'transactionPricePerShare')), date = value(t, 'transactionDate')?.slice(0, 10);
    return {date: DAY_RE.test(date || '') ? date : null, code, meaning: CODES[code] || 'See filing', security: (value(t, 'securityTitle') || '').slice(0, 80), shares, price,
      value: shares !== null && price > 0 ? Math.round(shares * price * 100) / 100 : null, acquired: value(t, 'transactionAcquiredDisposedCode') === 'A', after: number(value(t, 'sharesOwnedFollowingTransaction')), indirect: value(t, 'directOrIndirectOwnership') === 'I'};
  }).filter(t => t.date && t.shares !== null);
  return {issuer: (value(block(doc, 'issuer') || '', 'issuerName') || '').slice(0, 160), issuerCik: Number(value(block(doc, 'issuer') || '', 'issuerCik')) || null, symbol: (value(block(doc, 'issuer') || '', 'issuerTradingSymbol') || '').slice(0, 12), owners, planned: yes(value(doc, 'aff10b5One')), trades};
}
// The most recent Form 4 filings in a company's SEC submissions index. The listed document is the styled view
// ("xslF345X05/form4.xml"); the data is the same file one level up.
function form4List(sub, cik, limit = 10) {
  const r = sub?.filings?.recent || {}, out = [];
  for (let i = 0; i < (r.form || []).length && out.length < limit; i++) {
    if (!/^4(\/A)?$/.test(r.form[i])) continue;
    const accession = String(r.accessionNumber?.[i] || ''), filed = String(r.filingDate?.[i] || ''), doc = String(r.primaryDocument?.[i] || '').replace(/^xsl[\w]+\//, '');
    if (!/^\d{10}-\d\d-\d{6}$/.test(accession) || !DAY_RE.test(filed) || !/^[\w.\-]+\.xml$/i.test(doc)) continue;
    const folder = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accession.replace(/-/g, '')}/`;
    out.push({accession, filed, amended: r.form[i] === '4/A', xml: folder + doc, url: `${folder}${accession}-index.htm`});
  }
  return out;
}
module.exports = {parseForm4, form4List, CODES};
