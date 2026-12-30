'use strict';

// Only request the provider tables a user opens. A missing table must not
// erase the rest of the report or turn an unavailable figure into zero.
const number = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = typeof v === 'string' ? v.trim().replace(/^\$/, '').replace(/%$/, '') : '';
  return /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s) ? Number(s.replace(/,/g, '')) : null;
};
const label = (v) => (typeof v === 'string' ? v.trim().slice(0, 120) : '');
const rows = (table) => (Array.isArray(table?.rows) ? table.rows.slice(0, 24) : []);
const counts = (o) => ({buy: number(o?.buy), hold: number(o?.hold), sell: number(o?.sell)});
const forecast = (table) =>
  rows(table)
    .filter((x) => label(x?.fiscalEnd))
    .map((x) => ({
      period: label(x.fiscalEnd),
      eps: number(x.consensusEPSForecast),
      high: number(x.highEPSForecast),
      low: number(x.lowEPSForecast),
      analysts: number(x.noOfEstimates),
      up: number(x.up),
      down: number(x.down)
    }));
function parse(part, d) {
  switch (part) {
    case 'ratings':
      return label(d.meanRatingType)
        ? {
            consensus: label(d.meanRatingType),
            brokers: Array.isArray(d.brokerNames) ? d.brokerNames.slice(0, 100).map(label).filter(Boolean) : []
          }
        : null;
    case 'target': {
      const c = d.consensusOverview;
      if (!c || number(c.priceTarget) == null) return null;
      const history = Array.isArray(d.historicalConsensus) ? d.historicalConsensus.slice(-13) : [];
      return {
        ...counts(c),
        mean: number(c.priceTarget),
        low: number(c.lowPriceTarget),
        high: number(c.highPriceTarget),
        history: history
          .filter((x) => label(x?.z?.date))
          .map((x) => ({date: label(x.z.date), ...counts(x.z), rating: label(x.z.consensus)}))
      };
    }
    case 'estimates': {
      const annual = forecast(d.yearlyForecast),
        quarterly = forecast(d.quarterlyForecast);
      return annual.length || quarterly.length ? {annual, quarterly} : null;
    }
    case 'short': {
      const list = rows(d.shortInterestTable)
        .filter((x) => label(x?.settlementDate))
        .map((x) => ({
          date: label(x.settlementDate),
          shares: number(x.interest),
          volume: number(x.avgDailyShareVolume),
          days: number(x.daysToCover)
        }));
      return list.length ? list : null;
    }
    case 'owners': {
      const percent = number(d.ownershipSummary?.SharesOutstandingPCT?.value);
      const holders = rows(d.holdingsTransactions?.table)
        .filter((x) => label(x?.ownerName))
        .map((x) => ({
          name: label(x.ownerName),
          date: label(x.date),
          shares: number(x.sharesHeld),
          change: number(x.sharesChange)
        }));
      return percent != null || holders.length ? {percent, holders} : null;
    }
    case 'summary': {
      const side = (key) => {
        const [value, size] = label(d.bidAsk?.[key + ' * Size']?.value).split('*');
        return {price: number(value), size: number(size)};
      };
      const s = d.summaryData;
      if (!s && !d.bidAsk) return null;
      return {
        bid: side('Bid'),
        ask: side('Ask'),
        marketCap: number(s?.MarketCap?.value),
        yieldPct: number(s?.Yield?.value),
        dividend: number(s?.AnnualizedDividend?.value),
        exDate: label(s?.ExDividendDate?.value),
        payDate: label(s?.DividendPaymentDate?.value)
      };
    }
  }
  return null;
}

async function equity(params, {json, cached, now, body}) {
  const sym = String(params.symbol || '').toUpperCase();
  if (!/^[A-Z]{1,6}(?:[.-][A-Z])?$/.test(sym)) throw Object.assign(Error('Choose a US stock ticker.'), {status: 400});
  if (params.q === 'funds') return etfs(sym, {body, cached});
  const s = sym.replace('-', '.');
  const paths = {
    summary: 'quote/' + s + '/summary?assetclass=stocks',
    ratings: 'analyst/' + s + '/ratings',
    target: 'analyst/' + s + '/targetprice',
    estimates: 'analyst/' + s + '/earnings-forecast',
    short: 'quote/' + s + '/short-interest?assetclass=stocks',
    owners: 'company/' + s + '/institutional-holdings?limit=12&type=TOTAL'
  };
  const sections = {summary: ['summary'], analysts: ['ratings', 'target', 'estimates'], positions: ['owners', 'short']};
  if (!Object.hasOwn(sections, params.q)) throw Object.assign(Error('Choose an equity research section.'), {status: 400});
  const parts = sections[params.q];
  const results = await Promise.allSettled(
    parts.map((key) =>
      cached('nasdaq:' + key + ':' + s, key === 'summary' ? 120000 : 3600000, async () => {
        const r = await json('https://api.nasdaq.com/api/' + paths[key], 400000, 'application/json, text/plain, */*', {
          'Accept-Language': 'en-US,en;q=0.9',
          Origin: 'https://www.nasdaq.com',
          Referer: 'https://www.nasdaq.com/'
        });
        if (!r?.data || (r.data.symbol && String(r.data.symbol).toUpperCase().replace('-', '.') !== s))
          throw Error('Unavailable instrument.');
        const value = parse(key, r.data);
        if (!value) throw Error('Unavailable table.');
        return {value, read: new Date(now()).toISOString()};
      })
    )
  );
  const out = {symbol: sym, source: 'Nasdaq', read: {}};
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      out[parts[i]] = r.value.value;
      out.read[parts[i]] = r.value.read;
    }
  });
  if (!Object.keys(out.read).length) throw Error('Nasdaq has no available data for this section.');
  return out;
}
module.exports = {equity, parse};

// Issuer-published holdings. Source files are shared across symbols and
// cached by fund. Only the selected issuer's position leaves the service.
const funds = {
  IVV: '239726/ishares-core-s-p-500-etf',
  ITOT: '239724/ishares-core-s-p-total-u-s-stock-market-etf',
  IWF: '239706/ishares-russell-1000-growth-etf',
  IYW: '239522/ishares-u-s-technology-etf',
  IWM: '239710/ishares-russell-2000-etf'
};
function positions(csv) {
  const lines = csv.replace(/^\uFEFF/, '').split(/\r?\n/);
  const date = lines.find((x) => x.startsWith('Fund Holdings as of,'))?.match(/"([A-Z][a-z]{2} \d{1,2}, \d{4})"/)?.[1];
  const i = lines.findIndex((x) => x.startsWith('Ticker,Name,'));
  if (!date || i < 0 || !Number.isFinite(Date.parse(date))) throw Error('No dated fund holdings.');
  const cols = lines[i].split(',');
  const qty = cols.indexOf('Quantity'),
    asset = cols.indexOf('Asset Class');
  const weight = cols.includes('Market Weight') ? cols.indexOf('Market Weight') : cols.indexOf('Weight (%)');
  if (Math.min(qty, asset, weight) < 0) throw Error('Unsupported holdings format.');
  const holdings = new Map();
  for (const line of lines.slice(i + 1)) {
    if (!line.startsWith('"')) continue;
    const row = [...line.matchAll(/(?:^|,)"((?:[^"]|"")*)"/g)].map((m) => m[1].replace(/""/g, '"'));
    if (row.length !== cols.length || row[asset] !== 'Equity' || !/^[A-Z][A-Z.-]{0,9}$/.test(row[0])) continue;
    const symbol = row[0].replace('.', '-');
    const shares = number(row[qty]),
      pct = number(row[weight]);
    if (shares == null || pct == null || shares < 0 || pct < 0 || pct > 100) continue;
    holdings.set(symbol, holdings.has(symbol) ? null : {shares, pct});
  }
  if (!holdings.size) throw Error('Holdings unavailable.');
  return {date, holdings};
}
async function etfs(sym, {body, cached}) {
  const entries = Object.entries(funds),
    results = [];
  // Two requests at most per batch, even on a cold start.
  for (let i = 0; i < entries.length; i += 2) {
    results.push(
      ...(await Promise.all(
        entries.slice(i, i + 2).map(async ([fund, path]) => {
          const url = 'https://www.ishares.com/us/products/' + path;
          try {
            const data = await cached('fund:' + fund, 6 * 3600000, async () =>
              positions(await body(url + '/latest-holdings.csv', 2200000, 'text/csv'))
            );
            const position = data.holdings.get(sym.replace('.', '-'));
            return {
              fund,
              url,
              date: data.date,
              status: position ? 'held' : position === null ? 'ambiguous' : 'no match',
              ...position
            };
          } catch {
            return {fund, url, status: 'unavailable'};
          }
        })
      ))
    );
  }
  return {symbol: sym, source: 'iShares', funds: results};
}
module.exports.positions = positions;
