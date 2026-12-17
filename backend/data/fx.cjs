'use strict';
// FX quotes for FYNX apps, served through FYNX Data so no provider key ever ships in an app.
//
// Chain: Twelve Data (existing subscription, key in Secret Manager) → ECB reference cross rate (open license).
// The response keeps Twelve Data's `price` string field so the iOS parser needs no format change.
// Channel: internal (FYNX apps only). Twelve Data is display-only, so this endpoint is never
// listed in the Developer API, MCP or downloads.
const { createDataClient, DataError } = require('./core.cjs');
const license = require('./license.cjs');
const reference = require('../developer-reference.cjs');

const CODE = /^[A-Z]{3}$/;
const ECB_CODES = ['EUR', ...reference.quotes];

function parsePair(raw) {
  const s = String(raw || '').toUpperCase().replace(/[^A-Z/]/g, '');
  const [base, quote] = s.includes('/') ? s.split('/') : [s.slice(0, 3), s.slice(3, 6)];
  if (!CODE.test(base || '') || !CODE.test(quote || '') || base === quote) throw new DataError('Use a currency pair like EUR/USD.', 'invalid_input');
  return { base, quote, symbol: `${base}/${quote}` };
}

function createFxService({ key = process.env.TWELVEDATA_API_KEY, request = fetch, now = Date.now, dailyBudget = Number(process.env.FYNX_DATA_TD_DAILY_BUDGET || 700), ecb = reference.read } = {}) {
  // One shared client per instance: identical requests inside the TTL cost one upstream call.
  const client = createDataClient({ now, budgets: { 'twelve-data': dailyBudget }, limits: { 'twelve-data': { perMinute: 8 } }, timeoutMs: 6000 });

  const twelveData = pair => ({
    sourceId: 'twelve-data',
    validate: v => Number.isFinite(Number(v)) && Number(v) > 0,
    fetch: async () => {
      if (!key) throw new DataError('Twelve Data is not configured.', 'not_configured');
      const url = new URL('https://api.twelvedata.com/price');
      url.searchParams.set('symbol', pair.symbol); url.searchParams.set('apikey', key);
      const r = await request(url, { redirect: 'error' });
      if (!r.ok) throw new DataError('Twelve Data HTTP ' + r.status, 'upstream_http');
      const body = await r.json();
      if (body && body.status === 'error') throw new DataError('Twelve Data error', 'upstream_error');
      return String(body && body.price);
    }
  });

  // EUR-based ECB rates give a cross rate for any two supported currencies.
  const ecbCross = pair => ({
    sourceId: 'ecb',
    validate: v => Number.isFinite(Number(v)) && Number(v) > 0,
    fetch: async () => {
      if (!ECB_CODES.includes(pair.base) || !ECB_CODES.includes(pair.quote)) throw new DataError('Pair not covered by ECB reference rates.', 'unsupported');
      const last = async code => code === 'EUR' ? 1 : Number((await ecb('fx', { quote: code, limit: 1 })).rows.at(-1).rate);
      const [b, q] = await Promise.all([last(pair.base), last(pair.quote)]);
      return (q / b).toPrecision(8);
    }
  });

  async function quote(rawPair) {
    const pair = parsePair(rawPair);
    const result = await client.get('fx:' + pair.symbol, { providers: [twelveData(pair), ecbCross(pair)], ttlMs: 60000, staleTtlMs: 6 * 3600000 });
    license.assertDistributable(result.source, 'internal');
    const note = license.notice(result.source);
    return {
      symbol: pair.symbol, price: String(Number(result.data)), source: note.source, attribution: note.attribution,
      basis: result.source === 'ecb' ? 'ECB daily reference rate' : 'Indicative quote',
      retrieved_at: result.retrievedAt, status: result.status
    };
  }

  return { quote, parsePair, report: client.report };
}

module.exports = { createFxService, parsePair };
