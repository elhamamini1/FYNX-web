'use strict';
// FYNX Data catalog. Every dataset points to the registry sources it is built from
// and to the endpoint that already serves it. Nothing here is a new data pipeline:
// it describes what exists and what external channels may serve.
const license = require('./license.cjs');

const CATEGORIES = [
  { id: 'market-prices', name: 'Market prices', icon: 'chart' },
  { id: 'historical', name: 'Historical data', icon: 'history' },
  { id: 'fundamentals', name: 'Company fundamentals', icon: 'building' },
  { id: 'macro', name: 'Macroeconomics', icon: 'globe' },
  { id: 'ownership', name: 'Institutional ownership', icon: 'bank' },
  { id: 'news', name: 'Financial news', icon: 'news' },
  { id: 'derivatives', name: 'Derivatives', icon: 'options' },
  { id: 'analytics', name: 'FYNX analytics', icon: 'spark' }
];

// status: available = served externally today; internal = used inside FYNX products only; planned = roadmap.
const datasets = [
  { id: 'fx-reference-rates', name: 'FX reference rates', category: 'market-prices', frequency: 'Daily (ECB, ~16:00 CET)', sources: ['ecb'],
    status: 'available', api: 'POST /v1/markets/fx', description: 'Euro reference rates for USD, GBP, JPY, CHF, CAD and AUD, last 65 business days.' },
  { id: 'fx-quotes', name: 'FX quotes', category: 'market-prices', frequency: 'Up to 1 minute', sources: ['twelve-data', 'ecb'],
    status: 'internal', internal: 'iOS app, Terminal', description: 'Indicative FX prices for FYNX apps. Display only under the Twelve Data license.' },
  { id: 'quotes', name: 'Stock, index and commodity quotes', category: 'market-prices', frequency: '15 minutes', sources: ['twelve-data', 'yahoo-finance', 'nasdaq-com'],
    status: 'internal', internal: 'Terminal, Home, Markets', description: 'Delayed quotes for FYNX products. A licensed vendor is needed before external use.' },
  { id: 'crypto-quotes', name: 'Crypto prices', category: 'market-prices', frequency: '15 minutes', sources: ['coinbase-exchange', 'coingecko'],
    status: 'internal', internal: 'Terminal scanner, World', description: 'Crypto prices and market caps for FYNX products.' },
  { id: 'yield-curve', name: 'U.S. Treasury yield curve', category: 'historical', frequency: 'Daily', sources: ['treasury-yields'],
    status: 'planned', internal: 'Macro Desk', description: 'Par yield curve rates from the U.S. Treasury.' },
  { id: 'treasury-records', name: 'U.S. Treasury fiscal records', category: 'historical', frequency: 'Daily to monthly', sources: ['treasury-fiscal'],
    status: 'available', api: 'POST /v1/markets/treasury', description: 'Published Treasury datasets by record date.' },
  { id: 'fx-history', name: 'FX history (candles)', category: 'historical', frequency: 'Intraday to daily', sources: ['dukascopy'],
    status: 'internal', internal: 'Quant Analyst, Edge Radar', description: 'Historical FX candles for FYNX analytics engines.' },
  { id: 'companies', name: 'Company directory', category: 'fundamentals', frequency: 'Daily', sources: ['sec-edgar'],
    status: 'available', api: 'POST /v1/markets/companies', description: 'SEC company IDs (CIK) by name or ticker.' },
  { id: 'filings', name: 'SEC filings', category: 'fundamentals', frequency: 'As filed', sources: ['sec-edgar'],
    status: 'available', api: 'POST /v1/markets/filings', description: 'Recent filings with direct document links, grouped by type.' },
  { id: 'financials', name: 'Annual financials', category: 'fundamentals', frequency: 'As filed', sources: ['sec-edgar'],
    status: 'available', api: 'POST /v1/markets/financials', description: 'US GAAP metrics from XBRL company facts.' },
  { id: 'revenue', name: 'Quarterly revenue', category: 'fundamentals', frequency: 'As filed', sources: ['sec-edgar'],
    status: 'available', api: 'POST /v1/markets/revenue', description: 'Quarterly revenue in USD from SEC filings.' },
  { id: 'macro-indicators', name: 'Macro indicators', category: 'macro', frequency: 'Annual', sources: ['world-bank'],
    status: 'planned', internal: 'Macro Desk, World', description: 'GDP growth, CPI inflation and unemployment by country.' },
  { id: 'us-labor', name: 'U.S. labour and prices', category: 'macro', frequency: 'Monthly / weekly', sources: ['bls', 'dol-claims'],
    status: 'planned', internal: 'World, Research', description: 'CPI, unemployment and jobless claims from the originating agencies.' },
  { id: 'policy-rates', name: 'Central bank policy rates', category: 'macro', frequency: 'Weekly', sources: ['bis'],
    status: 'internal', internal: 'Macro Desk (webMacroData)', description: 'Policy rates for major economies. External use waits on a pricing decision (BIS terms).' },
  { id: 'reference-rates', name: 'U.S. reference rates (EFFR, SOFR)', category: 'macro', frequency: 'Daily', sources: ['nyfed-markets'],
    status: 'planned', internal: 'Macro Desk', description: 'New York Fed reference rates, served with the required notice.' },
  { id: 'official-releases', name: 'Official releases', category: 'macro', frequency: 'As published', sources: ['federal-reserve', 'bea', 'ecb'],
    status: 'internal', internal: 'News, Home (webMarketFeed)', description: 'Release metadata from the Federal Reserve, BEA and ECB.' },
  { id: 'cot', name: 'Commitments of Traders', category: 'ownership', frequency: 'Weekly (Friday)', sources: ['cftc-cot'],
    status: 'planned', internal: 'Terminal positioning', description: 'Futures positioning by trader category.' },
  { id: 'institutional-ownership', name: '13F institutional holdings', category: 'ownership', frequency: 'Quarterly', sources: ['sec-edgar'],
    status: 'planned', description: 'Holdings reported on Form 13F.' },
  { id: 'insider-transactions', name: 'Insider transactions', category: 'ownership', frequency: 'As filed', sources: ['sec-edgar'],
    status: 'planned', description: 'Forms 3, 4 and 5 from SEC EDGAR.' },
  { id: 'headlines', name: 'Market headlines', category: 'news', frequency: '5 minutes', sources: ['publisher-rss', 'google-news'],
    status: 'internal', internal: 'News, Home', description: 'Publisher headlines with link-out only.' },
  { id: 'world-events', name: 'World events index', category: 'news', frequency: '15 minutes', sources: ['gdelt'],
    status: 'planned', internal: 'World', description: 'Global news and event index from GDELT.' },
  { id: 'vix', name: 'Volatility (VIX)', category: 'derivatives', frequency: 'Daily', sources: ['cboe'],
    status: 'internal', internal: 'Terminal, Research', description: 'Cboe volatility index history. Proprietary to Cboe.' },
  { id: 'options-chains', name: 'Options chains', category: 'derivatives', frequency: 'Delayed', sources: ['cboe'],
    status: 'internal', internal: 'Terminal OptLab', description: 'Delayed options chains. Proprietary to Cboe.' },
  { id: 'options-analytics', name: 'Options analytics', category: 'analytics', frequency: 'On request', sources: [],
    status: 'available', api: 'POST /v1/options/*', description: 'Black-Scholes pricing, implied volatility, payoff, probability and expected move. Computed from your inputs.' },
  { id: 'risk-analytics', name: 'Risk and portfolio analytics', category: 'analytics', frequency: 'On request', sources: [],
    status: 'available', api: 'POST /v1/risk/*, /v1/portfolio/*', description: 'Position size, margin, drawdown, exposure and performance.' },
  { id: 'indicators', name: 'Technical indicators', category: 'analytics', frequency: 'On request', sources: [],
    status: 'available', api: 'POST /v1/indicators/*', description: 'SMA, EMA, RSI, MACD, Bollinger, ATR, stochastic, VWAP and screening.' },
  { id: 'market-hours', name: 'Market hours and holidays', category: 'analytics', frequency: 'Static calendar', sources: [],
    status: 'available', api: 'POST /v1/markets/status, /holidays, /sessions', description: 'Exchange status, holidays and FX sessions.' },
  { id: 'fynx-scores', name: 'FYNX sentiment and risk scores', category: 'analytics', frequency: 'Planned', sources: [],
    status: 'planned', description: 'Original FYNX indicators built only from cleared inputs.' }
];

// A dataset may leave FYNX on a channel only if every source it uses is cleared for that channel.
// Datasets computed from the caller's own inputs (no sources) are always distributable.
function channelsFor(dataset) {
  const out = {};
  for (const c of license.CHANNELS) out[c] = dataset.sources.every(id => license.decide(id, c).allowed);
  return out;
}

function catalog() {
  return datasets.map(d => ({ ...d, channels: channelsFor(d), notices: d.sources.map(license.notice).filter(Boolean) }));
}

module.exports = { CATEGORIES, datasets, catalog, channelsFor };
