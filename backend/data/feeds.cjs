'use strict';
// Published data feeds that FYNX products read today, with the freshness each one promises.
// The scheduled GitHub Actions jobs publish these snapshots to data branches. The status
// monitor reads only the timestamp of each file; it never re-fetches the upstream providers.
const RAW = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/';
const min = 60000, hour = 60 * min;

// maxAgeMs is a little longer than the schedule so one slow run is not flagged as late.
const feeds = [
  { id: 'terminal-markets', name: 'Terminal markets', branch: 'terminal-data', file: 'markets.json', field: 'generatedAt', every: '15 min', maxAgeMs: 45 * min, sources: ['yahoo-finance', 'nasdaq-com'], products: ['Terminal', 'Home'] },
  { id: 'terminal-options', name: 'Options chains', branch: 'terminal-data', file: 'options.json', field: 'generatedAt', every: '15 min', maxAgeMs: 45 * min, sources: ['cboe'], products: ['Terminal OptLab'] },
  { id: 'terminal-earnings', name: 'Earnings calendar', branch: 'terminal-data', file: 'earnings.json', field: 'generatedAt', every: '15 min', maxAgeMs: 45 * min, sources: ['nasdaq-com'], products: ['Terminal'] },
  // refresh-positioning.cjs reuses both snapshots for six hours. Allow another hour for scheduling.
  { id: 'terminal-cot', name: 'Commitments of Traders', branch: 'terminal-data', file: 'cot.json', field: 'generatedAt', every: '6 hours', maxAgeMs: 7 * hour, sources: ['cftc-cot'], products: ['Terminal'] },
  { id: 'terminal-policy', name: 'Policy rates', branch: 'terminal-data', file: 'policy.json', field: 'generatedAt', every: '6 hours', maxAgeMs: 7 * hour, sources: ['bis'], products: ['Terminal'] },
  { id: 'terminal-scanner', name: 'Market scanner', branch: 'terminal-data', file: 'scanner.json', field: 'generatedAt', every: '15 min', maxAgeMs: 45 * min, sources: ['nasdaq-com', 'coingecko'], products: ['Terminal'] },
  { id: 'terminal-movers', name: 'Market movers', branch: 'terminal-data', file: 'movers.json', field: 'generatedAt', every: '15 min', maxAgeMs: 45 * min, sources: ['nasdaq-com', 'coingecko'], products: ['Home', 'Terminal'] },
  { id: 'terminal-equities', name: 'Index members and closes', branch: 'terminal-data', file: 'equities.json', field: 'generatedAt', every: '15 min', maxAgeMs: 45 * min, sources: ['wikipedia', 'nasdaq-com', 'yahoo-finance'], products: ['Terminal'] },
  { id: 'terminal-sentiment', name: 'Fear & Greed and sentiment', branch: 'terminal-data', file: 'sentiment.json', field: 'generatedAt', every: '15 min', maxAgeMs: 45 * min, sources: ['alternative-me', 'fred', 'umich-sentiment', 'yahoo-finance'], products: ['Terminal'] },
  { id: 'terminal-pulse', name: 'Market pulse', branch: 'terminal-data', file: 'pulse.json', field: 'generatedAt', every: '15 min', maxAgeMs: 45 * min, sources: ['yahoo-finance'], products: ['Home'] },
  { id: 'world-countries', name: 'World country data', branch: 'world-data', file: 'countries.json', field: 'generatedAt', every: '1 hour', maxAgeMs: 3 * hour, sources: ['world-bank', 'bls', 'coinbase-exchange'], products: ['World'] },
  { id: 'world-hazards', name: 'World hazards', branch: 'world-data', file: 'hazards.json', field: 'generatedAt', every: '1 hour', maxAgeMs: 3 * hour, sources: ['usgs', 'nasa-eonet', 'openfema', 'gdacs'], products: ['World'] },
  { id: 'world-news', name: 'World news', branch: 'world-data', file: 'news-all.json', field: 'fetchedAt', every: '1 hour', maxAgeMs: 3 * hour, sources: ['gdelt', 'google-news'], products: ['World', 'News'] },
  { id: 'macro-desk', name: 'Macro Desk', branch: 'macro-data', file: 'desk.json', field: 'generatedAt', every: '15 min', maxAgeMs: 45 * min, sources: ['treasury-yields', 'ecb', 'boe', 'nyfed-markets', 'bis', 'yahoo-finance'], products: ['Macro Desk'] },
  { id: 'research-calendar', name: 'Economic calendar', branch: 'research-data', file: 'assets/data/research/calendar.json', field: 'updatedAt', every: '1 hour', maxAgeMs: 3 * hour, sources: ['forexfactory'], products: ['Research', 'Calendar'] },
  { id: 'research-edge', name: 'Edge Radar snapshot', branch: 'research-data', file: 'assets/data/research/edge.json', field: 'generatedAt', every: 'nightly', maxAgeMs: 36 * hour, sources: ['dukascopy', 'fred', 'cftc-cot'], products: ['Edge Radar'] },
  { id: 'research-manifest', name: 'Research bars', branch: 'research-data', file: 'assets/data/research/manifest.json', field: 'generatedAt', every: 'nightly', maxAgeMs: 36 * hour, sources: ['dukascopy'], products: ['Research', 'Quant Analyst'] }
];

const url = f => RAW + f.branch + '/' + f.file;

function grade(feed, stamp, now, stale = false) {
  const t = Date.parse(stamp);
  if (!Number.isFinite(t) || t > now + 300000) return { state: 'unknown', ageMs: null };
  const ageMs = Math.max(0, now - t);
  return { state: stale ? 'stale' : ageMs <= feed.maxAgeMs ? 'fresh' : ageMs <= feed.maxAgeMs * 4 ? 'late' : 'stale', ageMs, updatedAt: new Date(t).toISOString() };
}

// Reads each feed once (bounded, parallel) and grades it. `request` is injectable for tests.
async function check({ request = fetch, now = Date.now, timeoutMs = 8000 } = {}) {
  const t = now();
  const results = await Promise.all(feeds.map(async f => {
    try {
      const r = await request(url(f), { signal: AbortSignal.timeout(timeoutMs), redirect: 'follow' });
      if (!r.ok) return { id: f.id, name: f.name, every: f.every, state: 'unreachable', http: r.status };
      const body = await r.json();
      return { id: f.id, name: f.name, every: f.every, products: f.products, sources: f.sources, ...grade(f, body?.[f.field], t, body?.stale === true) };
    } catch (e) {
      return { id: f.id, name: f.name, every: f.every, state: 'unreachable', error: String(e && e.name || 'error') };
    }
  }));
  const count = s => results.filter(r => r.state === s).length;
  return { checkedAt: new Date(t).toISOString(), summary: { total: results.length, fresh: count('fresh'), late: count('late'), stale: count('stale'), unreachable: count('unreachable') + count('unknown') }, feeds: results };
}

module.exports = { feeds, url, grade, check };
