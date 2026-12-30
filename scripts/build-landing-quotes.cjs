'use strict';
// Writes the homepage price table into index.html, so readers without JavaScript, search engines and link previews see
// real, dated prices. The page replaces them with newer quotes as soon as the live feed answers.
//   node scripts/build-landing-quotes.cjs            uses the prices saved in scripts/landing-quotes.json
//   node scripts/build-landing-quotes.cjs --refresh  first reads FYNX's own market snapshot; keeps the saved prices when it cannot
//   node scripts/build-landing-quotes.cjs --check    only compares
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), page = path.join(root, 'index.html'), saved = path.join(__dirname, 'landing-quotes.json');
const SNAPSHOT = 'https://raw.githubusercontent.com/EA-LA/FYNX-web/terminal-data/markets.json';
const START = '<tbody id="landingQuoteRows">', END = '</tbody>';
const ROWS = [['SPY', 'SPY', 'S&amp;P 500 ETF', 2], ['QQQ', 'QQQ', 'Nasdaq 100 ETF', 2], ['DIA', 'DIA', 'Dow Jones ETF', 2], ['BTC-USD', 'BTC', 'Bitcoin', 2], ['EURUSD=X', 'EUR/USD', 'Euro / US dollar', 4]];

/** Keeps only the fields the table shows. Throws unless every row has a positive price, a change and a past date. */
function pick(snapshot, now = Date.now()) {
  const quotes = {};
  for (const [symbol] of ROWS) {
    const q = snapshot?.quotes?.[symbol], at = Date.parse(q?.asOf);
    if (!(Number.isFinite(q?.price) && q.price > 0) || !Number.isFinite(q.changePercent) || q.currency !== 'USD' || !Number.isFinite(at) || at > now + 300000) throw Error('No usable quote for ' + symbol);
    quotes[symbol] = {price: q.price, changePercent: q.changePercent, asOf: new Date(at).toISOString()};
  }
  return {source: 'Yahoo Finance', quotes};
}
const when = iso => new Date(iso).toLocaleString('en-US', {timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'}).replace(/\u202f/g, ' ') + ' ET';
function rows(data) {
  return ROWS.map(([symbol, short, name, digits]) => {
    const q = data.quotes[symbol], change = Number(q.changePercent.toFixed(2));
    return `<tr data-fynx-static data-symbol="${symbol}"><td><strong>${short}</strong><small>${name}</small></td>`
      + `<td><a href="/tools/research-heatmap">${q.price.toLocaleString('en-US', {minimumFractionDigits: digits, maximumFractionDigits: digits})}</a><small>USD · ${data.source}</small><time datetime="${q.asOf}">${when(q.asOf)}</time></td>`
      + `<td class="${change > 0 ? 'nr-positive' : change < 0 ? 'nr-negative' : ''}">${change > 0 ? '▲ ' : change < 0 ? '▼ ' : ''}${Math.abs(change).toFixed(2)}%</td></tr>`;
  }).join('');
}
// A network failure must leave a real, dated briefing. Compare neither
// performance nor directions when the saved feed omits its reference interval.
function savedBrief(data) {
  const {QQQ,DIA}=data.quotes;
  const more='<a href="/intelligence/">Read FYNX Intelligence →</a>';
  if (data.source!=='Yahoo Finance' || !QQQ || !DIA || QQQ.asOf!==DIA.asOf ||
      !Number.isFinite(Date.parse(QQQ.asOf)) || ![QQQ,DIA].every(q=>Number.isFinite(q.price)&&q.price>0)) return more;
  return `<small>Saved ETF prices · ${when(QQQ.asOf)} · Yahoo Finance</small>`+
    `<a href="/tools/research-heatmap">QQQ $${QQQ.price.toFixed(2)} · DIA $${DIA.price.toFixed(2)}</a>${more}`;
}
function build(html, data) {
  const from = html.indexOf(START), to = html.indexOf(END, from);
  if (from < 0 || to < 0) throw Error('The price table is missing from index.html');
  return (html.slice(0, from + START.length) + rows(data) + html.slice(to))
    .replace(/<div id="fw-lead">[\s\S]*?<\/div>/,()=>'<div id="fw-lead">'+savedBrief(data)+'</div>');
}
// Each market has its own close. A newer crypto tick must never roll an ETF
// back to a previous session, even if the snapshot as a whole is newer.
async function refresh(previous, fetcher = fetch, now = Date.now()) {
  try {
    const response = await fetcher(SNAPSHOT, {signal: AbortSignal.timeout(20000)});
    if (!response.ok) throw Error('HTTP ' + response.status);
    const next = pick(await response.json(), now);
    let changed = false;
    for (const [symbol, quote] of Object.entries(next.quotes)) {
      const saved = previous.quotes[symbol];
      if (Date.parse(quote.asOf) < Date.parse(saved?.asOf)) next.quotes[symbol] = saved;
      else if (quote.asOf !== saved?.asOf || quote.price !== saved.price || quote.changePercent !== saved.changePercent) changed = true;
    }
    return changed ? next : previous;
  } catch (error) {
    console.warn('Homepage prices: kept the saved, dated ones (' + error.message + ').');
    return previous;
  }
}
module.exports = {build, pick, refresh, rows, ROWS};
if (require.main === module) (async () => {
  let data = JSON.parse(fs.readFileSync(saved, 'utf8'));
  if (process.argv.includes('--refresh')) {
    data = await refresh(data);
    fs.writeFileSync(saved, JSON.stringify(data, null, 2) + '\n');
  }
  const html = fs.readFileSync(page, 'utf8'), next = build(html, data);
  if (process.argv.includes('--check')) { if (next !== html) { console.error('Run node scripts/build-landing-quotes.cjs'); process.exitCode = 1; } }
  else if (next !== html) fs.writeFileSync(page, next);
})();
