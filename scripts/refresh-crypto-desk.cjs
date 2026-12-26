#!/usr/bin/env node
'use strict';
/* Data for the Crypto Desk (/crypto). No key, no paid plan. Published to the separate `crypto-data` branch by
 * .github/workflows/refresh-crypto-desk.yml.
 *   Bitview (bitview.space, CC BY 4.0, commercial use allowed with credit): on-chain series, cost basis, mining.
 *   Hyperliquid public info API: perpetual futures, funding and hourly candles.
 *   SEC EDGAR (public domain): crypto held by companies, net assets of listed crypto funds.
 *   The site's own terminal-data branch: coin prices (CoinGecko), fund prices and crypto sentiment that FYNX already shows.
 * Every part is independent. A part that fails keeps its last good copy, marked stale. Nothing is estimated here.
 * Usage: node scripts/refresh-crypto-desk.cjs <output folder> [previous folder] */
const fs = require('node:fs'), path = require('node:path');
const C = require('../assets/js/crypto/core.js'), M = require('../assets/js/crypto/metrics.js');
const wait = ms => new Promise(r => setTimeout(r, ms)), {num} = C, FIRST = '2009-01-01', START = '2011-01-01';
const AGENT = 'FYNX Finance World support@fynxfinanceworld.com', now = Date.now(), stampNow = new Date(now).toISOString();
const round = (v, p = 6) => num(v) ? +v.toPrecision(p) : null;

async function read(url, {tries = 3, pause = 250, post, text, timeout = 40000} = {}) {
  let problem; for (let n = 0; n < tries; n++) { await wait(n ? 4000 * n : pause); try { const r = await fetch(url, {method: post ? 'POST' : 'GET', body: post ? JSON.stringify(post) : undefined, headers: {'User-Agent': AGENT, Accept: text ? 'text/html' : 'application/json', ...(post ? {'Content-Type': 'application/json'} : {})}, signal: AbortSignal.timeout(timeout)}); if (r.status === 404) throw Object.assign(Error('HTTP 404'), {gone: true}); if (!r.ok) throw Error('HTTP ' + r.status); return await (text ? r.text() : r.json()); } catch (e) { problem = e; if (e.gone) break; } } throw Error(`${url.slice(0, 120)}: ${problem.message}`);
}

/* ==== On-chain ==== */
const BV = 'https://bitview.space/api/';
/* Whole days only: the day in progress is left out, because counts for it are not complete. */
async function series(names) {
  const from = C.between(FIRST, START), today = C.between(FIRST, C.iso(now)), out = {};
  for (let i = 0; i < names.length; i += 4) { const part = names.slice(i, i + 4); let rows;
    try { rows = await read(`${BV}series/bulk?series=${part.join(',')}&index=day&start=${from}&end=${today}`); if (rows.length !== part.length) throw Error('short answer'); }
    catch (e) { rows = []; for (const name of part) try { rows.push((await read(`${BV}series/bulk?series=${name}&index=day&start=${from}&end=${today}`))[0]); } catch (x) { console.warn('::warning::' + x.message); rows.push(null); } }
    part.forEach((name, k) => { const r = rows[k]; if (r?.start === from && Array.isArray(r.data) && r.data.length > 5000) out[name] = r.data.map(v => num(v) ? v : null); else if (r) console.warn(`::warning::${name}: unexpected answer`); }); }
  return out;
}
const weekly = (values, start) => { const out = []; for (let i = values.length - 1; i >= 0; i -= 7) out.push([C.addDays(start, i), values[i]]); return out.reverse(); };
async function onchain() {
  const wanted = [...M.LIST.map(x => x.series), ...M.BALANCES.map(x => x.series), ...M.AGES.map(x => x.series)], raw = await series([...new Set(wanted)]), files = {}, metrics = {};
  const at = id => raw[M.byId[id].series]; for (const id of ['price', 'mvrv', 'realized-cap', 'sth-realized-price', 'sth-sopr', 'net-realized', 'in-profit', 'active', 'volume', 'supply']) if (!at(id)) throw Error('Missing series: ' + id);
  const n = at('price').length, asOf = C.addDays(START, n - 1);
  for (const x of M.LIST) { const values = raw[x.series]; if (!values || values.length !== n || !num(values[n - 1])) { console.warn(`::warning::${x.id}: no value for ${asOf}`); continue; }
    const smooth = C.average(values, x.smooth || 1), i = n - 1; let from = C.between(START, '2013-01-01'); let hi = -1, lo = -1; /* The first two years had almost no trading, so records start in 2013. */ values.forEach((v, k) => { if (!num(v) || k < from) return; if (hi < 0 || v > values[hi]) hi = k; if (lo < 0 || v < values[lo]) lo = k; });
    metrics[x.id] = {now: round(values[i]), smooth: x.smooth ? round(smooth[i]) : undefined, day: round(values[i - 1]), week: round(smooth[i - 7]), month: round(smooth[i - 30]), year: round(smooth[i - 365]), rank: round(C.rank(smooth, i, C.WINDOW), 3), high: [round(values[hi]), C.addDays(START, hi)], low: [round(values[lo]), C.addDays(START, lo)], spark: Array.from({length: 40}, (_, k) => round(smooth[i - (39 - k) * 9], 4))};
    files[`onchain/${x.id}.json`] = {id: x.id, start: START, asOf, values: values.map(v => round(v))}; }
  // The score for every day of the last four years.
  const inputs = C.lensInputs({price: at('price'), sthCost: at('sth-realized-price'), realizedCap: at('realized-cap'), net: at('net-realized'), sthSopr: at('sth-sopr'), inProfit: at('in-profit'), active: at('active'), volume: at('volume')}), history = [];
  for (let i = n - 1460; i < n; i++) history.push([C.addDays(START, i), round(C.scoreAt(inputs, i).score, 3)]);
  const score = C.scoreAt(inputs, n - 1), tidy = Object.fromEntries(Object.entries(score.lenses).map(([k, l]) => [k, {score: round(l.score, 3), month: round(C.scoreAt(inputs, n - 31).lenses[k].score, 3), parts: Object.fromEntries(Object.entries(l.parts).map(([p, v]) => [p, v && {value: round(v.value, 4), rank: round(v.rank, 3)}]))}]));
  files['summary.json'] = {asOf, metrics, score: {now: round(score.score, 3), week: history.at(-8)[1], month: history.at(-31)[1], year: history.at(-366)[1], lenses: tidy, history}};
  // Heatmap: each week's rank within the four years before it.
  const weeks = []; for (let i = n - 1; i > C.WINDOW; i -= 7) weeks.push(i); weeks.reverse();
  files['cycle.json'] = {asOf, dates: weeks.map(i => C.addDays(START, i)), price: weeks.map(i => round(at('price')[i], 5)), rows: Object.fromEntries(M.HEAT.filter(id => at(id)).map(id => { const s = C.average(at(id), M.byId[id].smooth || 1); return [id, weeks.map(i => { const r = C.rank(s, i, C.WINDOW); return num(r) ? Math.round(r) : null; })]; }))};
  const group = list => list.filter(x => raw[x.series]).map(x => { const v = raw[x.series], i = n - 1; return {id: x.id, name: x.name, now: round(v[i], 8), week: round(v[i - 7], 8), month: round(v[i - 30], 8), quarter: round(v[i - 91], 8), year: round(v[i - 365], 8), history: weekly(v, START).slice(-520).map(p => round(p[1], 6))}; });
  const dates = weekly(at('price'), START).slice(-520).map(p => p[0]), counts = {};
  for (const b of M.BALANCES) try { counts[b.id] = (await read(`${BV}series/bulk?series=${b.count}&index=day&start=-32&end=-1`))[0].data.at(-1); } catch (e) { console.warn('::warning::' + e.message); }
  files['holders.json'] = {asOf, supply: round(at('supply')[n - 1], 9), supplyHistory: weekly(at('supply'), START).slice(-520).map(p => round(p[1], 8)), dates, price: weekly(at('price'), START).slice(-520).map(p => round(p[1], 5)), balances: group(M.BALANCES).map(b => ({...b, count: counts[b.id] ?? null})), ages: group(M.AGES)};
  return files;
}
async function costBasis() {
  const out = {}, WIDTH = 1000;
  for (const id of ['all', 'sth', 'lth']) { const d = await read(`${BV}urpd/${id}?agg=lin${WIDTH}`); if (!(d.supply > 1e5) || d.buckets.price.length !== d.buckets.supply.length) throw Error('Unexpected cost basis answer'); out[id] = {supply: round(d.supply, 9), rows: d.buckets.price.map((p, i) => [p, round(d.buckets.supply[i], 6)])}; if (id === 'all') Object.assign(out, {height: d.height, asOf: d.date, price: d.close, width: WIDTH}); }
  // The same picture a month and a year ago, to show where coins moved.
  for (const [key, days] of [['month', 30], ['year', 365]]) try { const day = C.addDays(C.iso(now), -days), d = await read(`${BV}urpd/all/${day}?agg=lin${WIDTH}`); out[key] = {date: d.date, price: d.close, rows: d.buckets.price.map((p, i) => [p, round(d.buckets.supply[i], 6)])}; } catch (e) { console.warn('::warning::' + e.message); }
  return {'cost-basis.json': out};
}
async function mining() {
  const [week, month, year, adjustments, next, fees, height, live] = await Promise.all([read(BV + 'v1/mining/pools/1w'), read(BV + 'v1/mining/pools/1m'), read(BV + 'v1/mining/pools/1y'), read(BV + 'v1/mining/difficulty-adjustments/3y'), read(BV + 'v1/difficulty-adjustment'), read(BV + 'v1/fees/recommended'), read(BV + 'blocks/tip/height'), read(BV + 'series/bulk?series=price,hash_price,difficulty,fees_sum_24h,block_count_sum_24h,hashrate&index=day&start=-1')]);
  const pools = d => ({blocks: d.blockCount, list: d.pools.filter(p => p.blockCount).map(p => [p.name, p.blockCount])}), v = live.map(x => x.data.at(-1));
  if (!num(height) || !(v[2] > 1e12)) throw Error('Unexpected mining answer');
  return {'mining.json': {height, price: v[0], hashprice: round(v[1]), difficulty: v[2], feesPerBlock: round(v[3] / Math.max(1, v[4]), 5), hashrate: round(v[5]), adjustments: adjustments.map(a => [C.iso(a[0] * 1000), a[1], round(a[2]), round((a[3] - 1) * 100, 4)]), next: {progress: round(next.progressPercent, 4), change: round(next.difficultyChange, 3), date: new Date(next.estimatedRetargetDate).toISOString(), blocks: next.remainingBlocks, blockMinutes: round(next.timeAvg / 6e4, 4)}, fees, pools: {week: pools(week), month: pools(month), year: pools(year)}}};
}

/* ==== Futures ==== */
const HL = body => read('https://api.hyperliquid.xyz/info', {post: body, pause: 900}), MAP = ['BTC', 'ETH', 'SOL', 'XRP', 'BNB', 'HYPE', 'DOGE'];
async function futures(before) {
  const [meta, ctx] = await HL({type: 'metaAndAssetCtxs'}), rows = meta.universe.map((u, i) => { const c = ctx[i], price = +c.markPx, oi = +c.openInterest * price; return u.isDelisted || !(price > 0) || !(oi > 0) ? null : {coin: u.name, price: round(price), change: round(C.change(+c.prevDayPx, price), 4), oi: Math.round(oi), volume: Math.round(+c.dayNtlVlm), funding: round(C.yearly(+c.funding, 1), 4), premium: round(+c.premium * 100, 3), max: u.maxLeverage}; }).filter(Boolean).sort((a, b) => b.oi - a.oi);
  if (rows.length < 50) throw Error('Only ' + rows.length + ' contracts');
  const venues = {}; let sample = null;
  try { for (const [coin, list] of await HL({type: 'predictedFundings'})) { const v = {}; for (const [venue, d] of list) if (d && num(+d.fundingRate)) { sample ||= {coin, venue, ...d}; const hours = d.fundingIntervalHours || (venue === 'HlPerp' ? 1 : 8); v[venue] = round(C.yearly(+d.fundingRate, hours), 4); } if (Object.keys(v).length > 1) venues[coin] = v; } console.log('  predicted funding sample', JSON.stringify(sample)); } catch (e) { console.warn('::warning::' + e.message); }
  const candles = {}, funding = {};
  for (const coin of MAP) {
    const c = await HL({type: 'candleSnapshot', req: {coin, interval: '1h', startTime: now - 30 * 864e5, endTime: now}}); candles[coin] = c.map(x => [Math.round(x.t / 36e5), round(+x.h), round(+x.l), round(+x.c), round(+x.v * +x.c, 5)]);
    let from = now - 30 * 864e5; const points = []; for (let k = 0; k < 3; k++) { const f = await HL({type: 'fundingHistory', coin, startTime: from}); points.push(...f); if (f.length < 500) break; from = f.at(-1).time + 1; }
    // Eight-hour averages, as a yearly rate.
    const slots = new Map(); for (const p of points) { const k = Math.floor(p.time / 288e5); slots.set(k, [...(slots.get(k) || []), +p.fundingRate]); } funding[coin] = [...slots].map(([k, v]) => [k * 8, round(C.yearly(C.sum(v) / v.length, 1), 4)]);
  }
  // Open interest has no public history, so FYNX keeps its own from the day this desk opened: hourly for 30 days, then every eight hours for a year.
  const hour = Math.floor(now / 36e5), old = before?.history || [], top = Object.fromEntries(rows.slice(0, 20).map(r => [r.coin, r.oi])), total = C.futuresTotals(rows);
  const history = [...old.filter(h => h.h < hour && (hour - h.h <= 720 || (h.h % 8 === 0 && hour - h.h <= 8760))), {h: hour, oi: Math.round(total.oi), f: round(total.funding, 4), coins: top}];
  return {'futures.json': {source: 'Hyperliquid', rows, venues, funding, history}, 'candles.json': {source: 'Hyperliquid', interval: '1h', candles}};
}

/* ==== SEC ==== */
const quarters = n => { const d = new Date(now); let y = d.getUTCFullYear(), q = Math.floor(d.getUTCMonth() / 3); if (!q) { q = 4; y--; } return Array.from({length: n}, () => { const r = `CY${y}Q${q}I`; if (!--q) { q = 4; y--; } return r; }); };
const frame = async (tag, quarter) => { try { return (await read(`https://data.sec.gov/api/xbrl/frames/us-gaap/${tag}/USD/${quarter}.json`, {tries: 2})).data; } catch (e) { if (!/404/.test(e.message)) console.warn('::warning::' + e.message); return []; } };
const filing = f => `https://www.sec.gov/Archives/edgar/data/${f.cik}/${f.accn.replace(/-/g, '')}/`, title = s => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s.&(-])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(Llc|Lp|Usa|Us|N\.v|Plc|Mara|Bnb|Gd|Ai|Ton|Xrp|Tao|Lm|Sol)\b/g, x => x.toUpperCase()).replace(/^MARA/, 'MARA') : s).replace(/\s+/g, ' ').trim();
// Coins that belong to customers are not the company’s own. Robinhood says in its 10-Q that users’ coins are held in custody and are not on its balance sheet.
const CUSTODY = new Set([1783879]);
const FUND = /\b(ETF|ETP|Trust|Fund|Funds)\b/i;
async function sec(scanner) {
  const list = Object.values(await read('https://www.sec.gov/files/company_tickers.json')), tickers = new Map(), byTicker = new Map(); for (const c of list) { if (!tickers.has(c.cik_str)) tickers.set(c.cik_str, c.ticker); byTicker.set(c.ticker, c.cik_str); }
  const Q = quarters(6), held = {};
  for (const q of Q) { const [total, current, later] = [await frame('CryptoAssetFairValue', q), await frame('CryptoAssetFairValueCurrent', q), await frame('CryptoAssetFairValueNoncurrent', q)], map = new Map(); console.log('  ', q, total.length, current.length, later.length);
    for (const [key, rows] of [['total', total], ['current', current], ['later', later]]) for (const f of rows) map.set(f.cik, {...(map.get(f.cik) || {name: f.entityName, cik: f.cik, end: f.end, url: filing(f)}), [key]: f.val});
    // A total is used as reported. Without one, current and long-term holdings are added, unless a company reported the same figure under both.
    held[q] = new Map([...map].map(([cik, r]) => [cik, {...r, value: r.total ?? (r.current != null && r.current === r.later ? r.current : (r.current || 0) + (r.later || 0))}])); }
  const seen = new Map(); for (const q of Q.slice(0, 3)) for (const [cik, r] of held[q]) if (!seen.has(cik) && r.value > 0 && !FUND.test(r.name) && !CUSTODY.has(cik)) seen.set(cik, {...r, q});
  const companies = [...seen.values()].map(r => { const i = Q.indexOf(r.q), old = held[Q[i + 1]]?.get(r.cik); return {name: title(r.name), ticker: tickers.get(r.cik) || null, value: r.value, end: r.end, url: r.url, before: old?.value ?? null}; }).sort((a, b) => b.value - a.value);
  if (companies.length < 20) throw Error('Only ' + companies.length + ' companies');
  // Large holders that tag their coins in their own way are read one by one.
  const missing = []; for (const t of ['MSTR', 'MARA', 'BMNR', 'GME', 'XXI', 'BLSH', 'GLXY', 'HUT', 'DJT', 'CIFR', 'SMLR', 'XYZ', 'FWDI', 'SBET']) { const cik = byTicker.get(t); if (!cik || companies.some(c => c.ticker === t || seen.has(cik))) continue; try { const facts = (await read(`https://data.sec.gov/api/xbrl/companyfacts/CIK${String(cik).padStart(10, '0')}.json`, {tries: 2, timeout: 60000})), found = []; for (const [space, tags] of Object.entries(facts.facts)) for (const [tag, d] of Object.entries(tags)) if (/crypto|digitalasset|bitcoin/i.test(tag) && d.units?.USD) { const v = d.units.USD.filter(x => !x.start).sort((a, b) => a.end < b.end ? 1 : a.end > b.end ? -1 : a.filed < b.filed ? 1 : -1)[0]; if (v) found.push([space + ':' + tag, v.val, v.end, v.accn]); } found.sort((a, b) => a[2] < b[2] ? 1 : a[2] > b[2] ? -1 : b[1] - a[1]); console.log('  ', t, JSON.stringify(found.slice(0, 6)));
      const pick = found.find(f => /FairValue|^us-gaap:(CryptoAsset|DigitalAsset)|DigitalAssets?(Net|Noncurrent|Current)?/i.test(f[0]) && !/Cost|Gain|Loss|Impair|Unreal|Purchase|Sale|Pledg|Restrict|Borrow|Collateral|Customer|Obligation|Payable|Receivable/i.test(f[0]) && Date.parse(f[2]) > now - 220 * 864e5); if (pick) { if (pick[1] > 0) companies.push({name: title(facts.entityName), ticker: t, value: pick[1], end: pick[2], url: filing({cik, accn: pick[3]}), before: null}); } else missing.push(t); } catch (e) { console.warn('::warning::' + e.message); missing.push(t); } }
  companies.sort((a, b) => b.value - a.value);
  // Listed crypto funds that hold coins report net assets each quarter.
  const funds = [], want = new Map((scanner?.etfs?.rows || []).filter(r => r[5]?.includes('crypto')).map(r => [byTicker.get(r[0]), r]).filter(x => x[0])), found = {};
  for (const q of Q) { const rows = new Map(); for (const tag of ['AssetsNet', 'StockholdersEquity', 'Assets']) for (const f of await frame(tag, q)) if (want.has(f.cik) && !rows.has(f.cik)) rows.set(f.cik, f); found[q] = rows; console.log('  funds', q, rows.size); }
  for (const [cik, r] of want) { const points = Q.map(q => found[q].get(cik)).filter(Boolean).map(f => [f.end, f.val]); if (points.length && points[0][1] > 0) funds.push({ticker: r[0], name: r[1], end: points[0][0], assets: points[0][1], before: points[1]?.[1] ?? null, history: points.reverse(), url: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=10-&dateb=&owner=include&count=10`}); }
  // A fund whose last report is more than two quarters old would mislead next to the others.
  for (let i = funds.length - 1; i >= 0; i--) if (Date.parse(funds[i].end) < now - 200 * 864e5) funds.splice(i, 1);
  // BlackRock's trusts label net assets in their own way, so the figure is read from the statement in each quarterly report.
  for (const t of ['IBIT', 'ETHA', 'ETHB']) { const r = (scanner?.etfs?.rows || []).find(x => x[0] === t), cik = byTicker.get(t); if (!r || !cik || funds.some(f => f.ticker === t)) continue; try {
    const f = (await read(`https://data.sec.gov/submissions/CIK${String(cik).padStart(10, '0')}.json`)).filings.recent, points = []; for (let i = 0; i < f.form.length && points.length < 6; i++) if (/^10-[QK]$/.test(f.form[i])) { const page = (await read(`https://www.sec.gov/Archives/edgar/data/${cik}/${f.accessionNumber[i].replace(/-/g, '')}/R2.htm`, {text: true})).replace(/&#160;|&nbsp;/g, ' '), row = page.match(/>\s*(?:Total )?Net Assets\s*<[\s\S]*?<td class="nump">\s*\$?\s*([\d,]+)/i), unit = /In Thousands/i.test(page) ? 1e3 : /In Millions/i.test(page) ? 1e6 : 1, v = row ? Number(row[1].replace(/,/g, '')) * unit : NaN; if (v > 1e6) points.push([f.reportDate[i], v]); else console.warn(`::warning::${t} ${f.reportDate[i]}: no net assets line`); }
    if (points.length) funds.push({ticker: t, name: r[1], end: points[0][0], assets: points[0][1], before: points[1]?.[1] ?? null, history: points.reverse(), url: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=10-&dateb=&owner=include&count=10`}); console.log('  ', t, JSON.stringify(points)); } catch (e) { console.warn('::warning::' + e.message); } }
  funds.sort((a, b) => b.assets - a.assets); console.log('  ', companies.length, 'companies', JSON.stringify(companies.slice(0, 12).map(c => [c.ticker, c.name, c.value, c.end])), funds.length, 'funds', JSON.stringify(funds.slice(0, 8).map(f => [f.ticker, f.assets, f.end])));
  return {'treasuries.json': {companies, missing}, 'funds-filed.json': {funds}};
}

/* ==== Coins and funds the site already publishes, without the stock lists ==== */
const own = file => read('https://raw.githubusercontent.com/' + (process.env.GITHUB_REPOSITORY || 'elhamamini1/FYNX-web') + '/terminal-data/' + file);
async function coins(before, scanner) {
  const mood = (await own('sentiment.json')).crypto, c = scanner.crypto, cap = f => C.sum(c.rows.filter(f).map(r => r[7] || 0)), total = cap(() => true), day = c.asOf.slice(0, 10);
  const totals = {total, btc: cap(r => r[0] === 'bitcoin') / total * 100, eth: cap(r => r[0] === 'ethereum') / total * 100, stable: cap(r => (r[11] || []).includes('stable')), volume: C.sum(c.rows.map(r => r[8] || 0))};
  const history = [...(before?.history || []).filter(h => h[0] !== day), [day, Math.round(total), round(totals.btc, 4), Math.round(totals.stable)]].slice(-1100);
  const slim = x => x && {asOf: x.asOf, now: x.score ?? round(x.value, 3), label: x.label, week: x.week?.score ?? round(x.week, 3), month: x.month?.score ?? round(x.month, 3), history: x.history.map(h => [h[0], round(h[1], 3)])};
  return {'coins.json': {asOf: c.asOf, fields: c.fields, rows: c.rows.map(r => r.map(v => num(v) ? round(v) : v)), totals, history, fear: slim(mood.fng), season: slim(mood.season)},
    'funds.json': {asOf: scanner.etfs.asOf, rows: scanner.etfs.rows.filter(r => r[5]?.includes('crypto')).map(r => [r[0], r[1], r[2], round(r[3], 4), r[4], r[5].filter(t => t !== 'crypto')])}};
}

// Raise this after a change to how a file is made, so the next run rebuilds every part instead of keeping a recent copy.
const REVISION = 2;
async function main() {
  const [dir, before] = process.argv.slice(2), old = f => { try { return JSON.parse(fs.readFileSync(path.join(before, f), 'utf8')); } catch (_) { return null; } };
  const save = (f, v) => { fs.mkdirSync(path.dirname(path.join(dir, f)), {recursive: true}); fs.writeFileSync(path.join(dir, f), JSON.stringify(v)); }, scanner = await own('scanner.json').catch(e => { console.warn('::warning::' + e.message); return null; });
  const PARTS = [['on-chain', onchain, ['summary.json', 'cycle.json', 'holders.json', ...M.LIST.map(x => `onchain/${x.id}.json`)], 6], ['cost basis', costBasis, ['cost-basis.json'], 6], ['mining', mining, ['mining.json'], 1], ['futures', () => futures(old('futures.json')), ['futures.json', 'candles.json'], 0], ['SEC', () => sec(scanner), ['treasuries.json', 'funds-filed.json'], 24], ['coins', () => { if (!scanner) throw Error('no coin list'); return coins(old('coins.json'), scanner); }, ['coins.json', 'funds.json'], 0]];
  let good = 0; for (const [name, job, files, hours] of PARTS) {
    // Slow-moving parts are read less often than the hourly run.
    const last = old(files[0]), fresh = last && !last.stale && last.revision === REVISION && now - Date.parse(last.generatedAt) < hours * 36e5 - 6e5;
    if (fresh) { for (const f of files) { const o = old(f); if (o) save(f, o); } good++; console.log(name, 'still fresh'); continue; }
    try { const out = await job(); for (const [f, v] of Object.entries(out)) { save(f, {version: 1, revision: REVISION, generatedAt: stampNow, ...v}); if (!f.startsWith('onchain/')) console.log(name, f, Math.round(fs.statSync(path.join(dir, f)).size / 1024) + ' KB'); } good++; }
    catch (e) { console.warn(`::warning::${name}: ${e.message}. ${last ? 'Keeping the last copy.' : 'Not available.'}`); for (const f of files) { const o = old(f); if (o) save(f, {...o, stale: true}); } }
  }
  if (!good) throw Error('No source could be read. Nothing was published.');
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = {onchain, costBasis, mining, futures, sec, coins, quarters, weekly};
