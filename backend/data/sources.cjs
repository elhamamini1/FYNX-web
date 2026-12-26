'use strict';
// FYNX Data source and licensing registry.
//
// One entry per external data provider that a FYNX product calls today.
// It records where each provider is used and what its terms allow.
//
// License classes
//   open        Public domain or an open license that allows commercial redistribution (attribution may apply).
//   conditional Redistribution allowed only under conditions FYNX Data must enforce (see `conditions`).
//   display     May be shown inside FYNX's own products with attribution. Never redistributed through the API, MCP or downloads.
//   restricted  No commercial license on the terms FYNX uses today. Existing website use is unchanged
//               (owner instruction, Dec 17 2026) but blocked from every external channel and scheduled for replacement.
//   private     A customer's own account data. Returned only to that customer.
//   review      Terms not confirmed yet. Blocked externally until reviewed.
//
// Channels
//   internal  FYNX's own websites and apps
//   api       FYNX Developer API (external developers and customers)
//   mcp       FYNX MCP server (AI assistants)
//   download  Bulk or commercial file downloads
//
// `verified` is the date the terms were last checked against the provider's own page.
// This registry is an engineering control, not legal advice. Open questions are listed in docs/fynx-data/licensing.md.

const VERIFIED = '2026-12-17';
const ch = (internal, api, mcp, download) => ({ internal, api, mcp, download });
const OPEN = ch(true, true, true, true);
const API_ONLY = ch(true, true, true, false);
const DISPLAY = ch(true, false, false, false);
const PRIVATE = ch(false, false, false, false); // served only to the owning customer by its own product

const sources = [
  // ---- Official and public-sector sources -------------------------------------------------
  {
    id: 'sec-edgar', name: 'SEC EDGAR', provider: 'U.S. Securities and Exchange Commission', category: 'fundamentals',
    hosts: ['data.sec.gov', 'www.sec.gov'],
    usedBy: ['backend/research-data.cjs', 'backend/developer-reference.cjs', 'backend/filings-core.cjs', 'assets/js/research/financials.js', 'assets/js/terminal/app.js', 'scripts/refresh-crypto-desk.cjs'],
    datasets: ['companies', 'filings', 'financials', 'revenue', 'insider-transactions', 'institutional-ownership'],
    license: { class: 'open', summary: 'U.S. federal government data in the public domain.', attribution: 'Source: U.S. SEC EDGAR',
      terms: 'https://www.sec.gov/os/accessing-edgar-data' },
    channels: OPEN, rateLimit: { perSecond: 10, note: 'SEC fair access: max 10 requests/second; declare a User-Agent with contact email.' }
  },
  {
    id: 'treasury-fiscal', name: 'Treasury Fiscal Data', provider: 'U.S. Treasury, Bureau of the Fiscal Service', category: 'macro',
    hosts: ['api.fiscaldata.treasury.gov'], usedBy: ['backend/developer-treasury.cjs'],
    datasets: ['treasury-records', 'debt', 'interest-rates'],
    license: { class: 'open', summary: 'U.S. federal government data; Fiscal Data API terms permit public use.', attribution: 'Source: U.S. Treasury Fiscal Data',
      terms: 'https://fiscaldata.treasury.gov/api-documentation/' },
    channels: OPEN
  },
  {
    id: 'treasury-yields', name: 'Treasury Daily Yield Curve', provider: 'U.S. Department of the Treasury', category: 'rates',
    hosts: ['home.treasury.gov'], usedBy: ['scripts/refresh-macro-desk.cjs'], datasets: ['yield-curve'],
    license: { class: 'open', summary: 'U.S. federal government data in the public domain.', attribution: 'Source: U.S. Treasury',
      terms: 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates' },
    channels: OPEN
  },
  {
    id: 'federal-reserve', name: 'Federal Reserve Board releases', provider: 'Board of Governors of the Federal Reserve System', category: 'macro',
    hosts: ['www.federalreserve.gov'], usedBy: ['backend/market-feed.js'], datasets: ['official-releases', 'policy-rate'],
    license: { class: 'open', summary: 'Federal Reserve Board publications are generally public domain; third-party content excluded.', attribution: 'Source: Federal Reserve Board',
      terms: 'https://www.federalreserve.gov/disclaimer.htm' },
    channels: OPEN
  },
  {
    id: 'bea', name: 'BEA releases', provider: 'U.S. Bureau of Economic Analysis', category: 'macro',
    hosts: ['www.bea.gov', 'apps.bea.gov'], usedBy: ['backend/market-feed.js'], datasets: ['official-releases', 'gdp', 'pce'],
    license: { class: 'open', summary: 'U.S. federal government data in the public domain.', attribution: 'Source: U.S. BEA', terms: 'https://www.bea.gov/help/guidelines-for-citing-bea' },
    channels: OPEN
  },
  {
    id: 'bls', name: 'BLS Public Data API', provider: 'U.S. Bureau of Labor Statistics', category: 'macro',
    hosts: ['api.bls.gov'], usedBy: ['scripts/refresh-world-data.cjs'], datasets: ['cpi', 'unemployment', 'payrolls'],
    license: { class: 'open', summary: 'U.S. federal government data in the public domain.', attribution: 'Source: U.S. BLS', terms: 'https://www.bls.gov/opub/copyright-information.htm' },
    channels: OPEN, rateLimit: { perDay: 25, note: 'v1 keyless limit. A free v2 registration key raises it to 500/day (no cost).' }
  },
  {
    id: 'dol-claims', name: 'Unemployment Insurance claims', provider: 'U.S. Department of Labor', category: 'macro',
    hosts: ['oui.doleta.gov'], usedBy: ['scripts/refresh-public-research.cjs', 'backend/market-memory/events.cjs'], datasets: ['jobless-claims'],
    license: { class: 'open', summary: 'U.S. federal government data in the public domain.', attribution: 'Source: U.S. Department of Labor', terms: 'https://www.dol.gov/general/aboutdol/copyright' },
    channels: OPEN
  },
  {
    id: 'cftc-cot', name: 'Commitments of Traders', provider: 'U.S. Commodity Futures Trading Commission', category: 'positioning',
    hosts: ['publicreporting.cftc.gov'], usedBy: ['scripts/refresh-positioning.cjs', 'backend/edge/providers.cjs', 'assets/js/cot-feed.js'], datasets: ['cot'],
    license: { class: 'open', summary: 'U.S. federal government data in the public domain.', attribution: 'Source: CFTC Commitments of Traders', terms: 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm' },
    channels: OPEN
  },
  {
    id: 'nyfed-markets', name: 'New York Fed Markets Data API', provider: 'Federal Reserve Bank of New York', category: 'rates',
    hosts: ['markets.newyorkfed.org'], usedBy: ['scripts/refresh-macro-desk.cjs'], datasets: ['effr', 'sofr', 'reference-rates'],
    license: { class: 'conditional', summary: 'Reference rates may be republished subject to the New York Fed Terms of Use and its required republication notice.',
      attribution: 'The data is subject to the Terms of Use posted at newyorkfed.org. The New York Fed is not responsible for publication of the data by FYNX, does not sanction or endorse any particular republication, and has no liability for your use.',
      terms: 'https://www.newyorkfed.org/privacy/termsofuse', conditions: ['Include the required republication notice with every response.'] },
    channels: API_ONLY
  },
  {
    id: 'ecb', name: 'ECB Data Portal', provider: 'European Central Bank', category: 'fx',
    hosts: ['data-api.ecb.europa.eu', 'www.ecb.europa.eu'], usedBy: ['backend/developer-reference.cjs', 'scripts/refresh-macro-desk.cjs', 'api/reference.js'],
    datasets: ['fx-reference-rates', 'euro-yield-curve'],
    license: { class: 'conditional', summary: 'ESCB statistics may be reused free of charge, commercially or not, if the source is quoted and the statistics are not modified. Third-party data excluded.',
      attribution: 'Source: ECB statistics', terms: 'https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html',
      conditions: ['Quote the source.', 'Do not modify the statistics or metadata.'] },
    channels: OPEN
  },
  {
    id: 'bis', name: 'BIS Data Portal', provider: 'Bank for International Settlements', category: 'rates',
    hosts: ['data.bis.org', 'stats.bis.org'], usedBy: ['backend/macro-data.js', 'scripts/refresh-macro-desk.cjs', 'scripts/refresh-positioning.cjs'], datasets: ['policy-rates'],
    license: { class: 'conditional', summary: 'Use is unrestricted if BIS is cited, use is not misleading, and in a commercial product the statistics add no extra charge for users.',
      attribution: 'Source: Bank for International Settlements', terms: 'https://www.bis.org/terms_statistics.htm',
      conditions: ['Cite BIS.', 'Must not imply BIS endorsement.', 'No additional charge for the BIS statistics in a commercial product.'] },
    // Paid API plans would charge per call, so external channels stay off until pricing excludes BIS calls (owner decision).
    channels: DISPLAY, pending: 'Enable for the API/MCP only on free, unmetered routes. Owner decision on pricing required.'
  },
  {
    id: 'world-bank', name: 'World Bank Indicators API', provider: 'World Bank', category: 'macro',
    hosts: ['api.worldbank.org'], usedBy: ['backend/macro-data.js', 'scripts/refresh-world-data.cjs'], datasets: ['gdp-growth', 'inflation', 'unemployment'],
    license: { class: 'open', summary: 'World Bank datasets are licensed under Creative Commons Attribution 4.0 unless noted.', attribution: 'Source: World Bank, CC BY 4.0',
      terms: 'https://www.worldbank.org/en/about/legal/terms-of-use-for-datasets' },
    channels: OPEN
  },
  {
    id: 'boe', name: 'Bank of England Database', provider: 'Bank of England', category: 'rates',
    hosts: ['www.bankofengland.co.uk'], usedBy: ['scripts/refresh-macro-desk.cjs'], datasets: ['gbp-yield-curve', 'bank-rate'],
    license: { class: 'review', summary: 'The Database has its own reuse terms. External reuse has not been confirmed yet.', attribution: 'Source: Bank of England',
      terms: 'https://www.bankofengland.co.uk/legal' },
    channels: DISPLAY
  },
  {
    id: 'fred', name: 'FRED', provider: 'Federal Reserve Bank of St. Louis', category: 'macro',
    hosts: ['fred.stlouisfed.org', 'api.stlouisfed.org'], usedBy: ['backend/edge/providers.cjs', 'backend/research-data.cjs', 'backend/investor-kit-core.cjs', 'scripts/refresh-sentiment.cjs'],
    datasets: ['vix-close', 'consumer-sentiment', 'unemployment', 'cpi', 'fed-target'],
    license: { class: 'display', summary: 'FRED terms cover personal, non-commercial use; third-party series need the owner\'s permission for commercial redistribution. Public-domain series are sourced from the originating agency for external use.',
      attribution: 'Source: FRED, Federal Reserve Bank of St. Louis, and the original source', terms: 'https://fred.stlouisfed.org/legal/' },
    channels: DISPLAY,
    // Where each series used today must come from for external channels.
    series: {
      UNRATE: { owner: 'bls', external: 'Use BLS series LNS14000000 directly.' },
      CPIAUCSL: { owner: 'bls', external: 'Use BLS series CUSR0000SA0 directly.' },
      DFEDTARU: { owner: 'federal-reserve', external: 'Use the Federal Reserve Board H.15 / policy statement.' },
      VIXCLS: { owner: 'cboe', external: 'Copyrighted Cboe series. Not redistributable.' },
      UMCSENT: { owner: 'umich-sentiment', external: 'Copyrighted University of Michigan series. Not redistributable.' }
    }
  },
  {
    id: 'frankfurter', name: 'Frankfurter', provider: 'Frankfurter (open source, ECB-derived)', category: 'fx',
    hosts: ['api.frankfurter.dev'], usedBy: ['backend/market-analytics.js'], datasets: ['fx-reference-rates'],
    license: { class: 'conditional', summary: 'Open-source service republishing ECB reference rates; ECB reuse conditions apply. FYNX Data serves the same rates from the ECB directly for external use.',
      attribution: 'Source: ECB statistics via Frankfurter', terms: 'https://frankfurter.dev/' },
    channels: DISPLAY
  },
  {
    id: 'gdelt', name: 'GDELT Project', provider: 'The GDELT Project', category: 'news',
    hosts: ['api.gdeltproject.org'], usedBy: ['scripts/refresh-world-data.cjs', 'fn/search.js', 'scripts/collect-news.py'], datasets: ['world-events', 'news-index'],
    license: { class: 'open', summary: 'Unlimited and unrestricted use, including commercial; redistribution allowed with a citation and link.',
      attribution: 'Data: The GDELT Project (https://www.gdeltproject.org/)', terms: 'https://www.gdeltproject.org/about.html#termsofuse' },
    channels: OPEN
  },
  {
    id: 'usgs', name: 'USGS Earthquake feed', provider: 'U.S. Geological Survey', category: 'alternative',
    hosts: ['earthquake.usgs.gov'], usedBy: ['scripts/refresh-world-data.cjs'], datasets: ['earthquakes'],
    license: { class: 'open', summary: 'U.S. federal government data in the public domain.', attribution: 'Source: USGS', terms: 'https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits' },
    channels: OPEN
  },
  {
    id: 'nasa-eonet', name: 'NASA EONET', provider: 'NASA', category: 'alternative',
    hosts: ['eonet.gsfc.nasa.gov'], usedBy: ['scripts/refresh-world-data.cjs'], datasets: ['natural-events'],
    license: { class: 'open', summary: 'NASA data is generally not copyrighted; event sources may carry their own terms.', attribution: 'Source: NASA EONET', terms: 'https://www.nasa.gov/nasa-brand-center/images-and-media/' },
    channels: OPEN
  },
  {
    id: 'openfema', name: 'OpenFEMA', provider: 'U.S. Federal Emergency Management Agency', category: 'alternative',
    hosts: ['www.fema.gov'], usedBy: ['scripts/refresh-world-data.cjs'], datasets: ['disaster-declarations'],
    license: { class: 'open', summary: 'U.S. federal government data; OpenFEMA terms require not implying FEMA endorsement.', attribution: 'Source: FEMA OpenFEMA (not endorsed by FEMA)', terms: 'https://www.fema.gov/about/openfema/terms-conditions' },
    channels: OPEN
  },
  {
    id: 'gdacs', name: 'GDACS', provider: 'European Commission JRC / UN OCHA', category: 'alternative',
    hosts: ['www.gdacs.org'], usedBy: ['scripts/refresh-world-data.cjs'], datasets: ['disaster-alerts'],
    license: { class: 'review', summary: 'Reuse terms for redistribution have not been confirmed.', attribution: 'Source: GDACS', terms: 'https://www.gdacs.org/About/termsofuse.aspx' },
    channels: DISPLAY
  },
  {
    id: 'central-bank-sites', name: 'Central bank websites (links)', provider: 'BoJ, RBA, Bank of Canada, Japan MoF and others', category: 'macro',
    hosts: ['www.boj.or.jp', 'www.rba.gov.au', 'www.bankofcanada.ca', 'www.mof.go.jp'], usedBy: ['backend/market-feed.js', 'assets/js/market-intelligence-data.js'], datasets: ['official-links'],
    license: { class: 'display', summary: 'Linked, not copied. Each site keeps its own terms.', attribution: 'Links to the official source', terms: '' },
    channels: DISPLAY
  },

  // ---- Commercial and third-party sources ------------------------------------------------
  {
    id: 'twelve-data', name: 'Twelve Data', provider: 'Twelve Data', category: 'market-prices',
    hosts: ['api.twelvedata.com'], usedBy: ['backend/quant/providers.cjs', 'FYNX-app: FYNX/FXPriceService.swift'], datasets: ['quotes', 'fx-quotes'],
    license: { class: 'display', summary: 'Display inside FYNX products with attribution. Redistribution needs an Enterprise agreement or Redistribution Rights add-on.',
      attribution: 'Data provided by Twelve Data', terms: 'https://support.twelvedata.com/en/articles/12647398-attribution-rules' },
    channels: DISPLAY, secret: 'QUANT_QUOTES_API_KEY',
    security: 'The iOS app read a key from the app bundle. Phase 1 moves every call behind the fynxDataFx proxy so no key ships in the app.'
  },
  {
    id: 'dukascopy', name: 'Dukascopy historical data', provider: 'Dukascopy Bank', category: 'market-prices',
    hosts: ['www.dukascopy.com', 'datafeed.dukascopy.com'], usedBy: ['backend/quant/providers.cjs', 'backend/quant/data.cjs', 'backend/edge/engine.cjs', 'scripts/refresh-public-research.cjs'], datasets: ['fx-history', 'candles'],
    license: { class: 'review', summary: 'Free historical feed. Commercial redistribution terms not confirmed; treated as internal analytics input only.', attribution: 'Source: Dukascopy', terms: 'https://www.dukascopy.com/swiss/english/legal/' },
    channels: DISPLAY
  },
  {
    id: 'coinbase-exchange', name: 'Coinbase Exchange market data', provider: 'Coinbase', category: 'crypto',
    hosts: ['api.exchange.coinbase.com'], usedBy: ['backend/market-analytics.js', 'backend/research-data.cjs', 'scripts/refresh-world-data.cjs'], datasets: ['crypto-quotes', 'order-book'],
    license: { class: 'restricted', summary: 'Market Data Terms restrict redistributing, displaying or disseminating the data and derived works without authorisation.',
      terms: 'https://www.coinbase.com/legal/market_data' },
    channels: DISPLAY, replacement: { plan: 'Become a Coinbase authorised redistributor, or use a licensed crypto feed (needs owner approval).', cost: 'unknown' }
  },
  {
    id: 'coingecko', name: 'CoinGecko (Demo plan)', provider: 'CoinGecko', category: 'crypto',
    hosts: ['api.coingecko.com'], usedBy: ['scripts/refresh-scanner.cjs'], datasets: ['crypto-markets'],
    license: { class: 'restricted', summary: 'Demo plan requires attribution and has no commercial license. Commercial license starts on paid plans; redistribution needs Enterprise.',
      attribution: 'Data provided by CoinGecko', terms: 'https://www.coingecko.com/en/api/pricing' },
    channels: DISPLAY, replacement: { plan: 'CoinGecko Basic plan adds a commercial display license (paid; needs owner approval). Redistribution needs Enterprise.', cost: 'paid' }
  },
  {
    id: 'bitview', name: 'Bitview on-chain bitcoin data', provider: 'Bitview', category: 'crypto',
    hosts: ['bitview.space'], usedBy: ['scripts/refresh-crypto-desk.cjs'], datasets: ['crypto-onchain'], verified: '2026-12-26',
    license: { class: 'open', summary: 'Data and charts under CC BY 4.0: any use, commercial included, with credit, a link to the license and a note of changes.',
      attribution: 'On-chain data: Bitview (bitview.space), CC BY 4.0', terms: 'https://bitview.space/terms/' },
    channels: DISPLAY
  },
  {
    id: 'hyperliquid', name: 'Hyperliquid public info API', provider: 'Hyperliquid', category: 'crypto',
    hosts: ['api.hyperliquid.xyz'], usedBy: ['scripts/refresh-crypto-desk.cjs'], datasets: ['crypto-futures'], verified: '2026-12-26',
    license: { class: 'review', summary: 'Public API without a key. The documentation sets rate limits but does not address commercial display or redistribution; shown on the website only.',
      attribution: 'Futures data: Hyperliquid public API', terms: 'https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/rate-limits-and-user-limits' },
    channels: DISPLAY, rateLimit: { perMinute: 60, note: 'Weight limit of 1,200 a minute per address; most info requests weigh 20.' }
  },
  {
    id: 'alternative-me', name: 'Crypto Fear & Greed Index', provider: 'alternative.me', category: 'sentiment',
    hosts: ['api.alternative.me'], usedBy: ['scripts/refresh-sentiment.cjs'], datasets: ['crypto-fear-greed'],
    license: { class: 'display', summary: 'Commercial use allowed with attribution right next to the displayed data. API redistribution is not addressed; ask before enabling.',
      attribution: 'Crypto Fear & Greed Index by alternative.me', terms: 'https://alternative.me/crypto/fear-and-greed-index/' },
    channels: DISPLAY
  },
  {
    id: 'exchangerate-api-open', name: 'ExchangeRate-API open access', provider: 'ExchangeRate-API', category: 'fx',
    hosts: ['open.er-api.com'], usedBy: ['FYNX-app: FYNX/FXPriceService.swift'], datasets: ['fx-reference-rates'],
    license: { class: 'display', summary: 'Free for personal or commercial currency conversion with an attribution link. Redistribution not allowed.',
      attribution: 'Rates By Exchange Rate API', terms: 'https://www.exchangerate-api.com/docs/free' },
    channels: DISPLAY, replacement: { plan: 'iOS falls back to FYNX Data ECB reference rates (open) instead.', cost: 'free' }
  },
  {
    id: 'cboe', name: 'Cboe delayed quotes and VIX history', provider: 'Cboe Global Markets', category: 'derivatives',
    hosts: ['cdn.cboe.com', 'www.cboe.com'], usedBy: ['backend/market-analytics.js', 'backend/vix-data.cjs', 'scripts/refresh-terminal-markets.cjs', 'scripts/refresh-public-research.cjs'], datasets: ['vix-history', 'options-chains'],
    license: { class: 'restricted', summary: 'Proprietary Cboe data. Website use is governed by Cboe website terms; external redistribution is prohibited without a data agreement.',
      terms: 'https://www.cboe.com/terms/' },
    channels: DISPLAY, replacement: { plan: 'Cboe data agreement or a licensed options vendor (paid; needs owner approval).', cost: 'paid' }
  },
  {
    id: 'yahoo-finance', name: 'Yahoo Finance (unofficial endpoints)', provider: 'Yahoo', category: 'market-prices',
    hosts: ['query1.finance.yahoo.com', 'finance.yahoo.com'], usedBy: ['backend/research-data.cjs', 'fn/market.js', 'backend/published-intelligence.cjs', 'scripts/refresh-macro-desk.cjs', 'scripts/build-intelligence.cjs', 'scripts/refresh-equities.cjs', 'scripts/refresh-sentiment.cjs', 'scripts/refresh-terminal-markets.cjs'],
    datasets: ['quotes', 'index-levels', 'candles'],
    license: { class: 'restricted', summary: 'Unofficial endpoints. Yahoo API terms bar earning income from the APIs without written permission.',
      terms: 'https://legal.yahoo.com/us/en/yahoo/terms/product-atos/apiforydn/index.html' },
    channels: DISPLAY, replacement: { plan: 'FX: ECB reference rates. Yields: U.S. Treasury. Quotes: Twelve Data (existing subscription, display only). Index levels: licensed vendor (needs approval).', cost: 'mixed' }
  },
  {
    id: 'nasdaq-com', name: 'Nasdaq.com (unofficial endpoints)', provider: 'Nasdaq', category: 'market-prices',
    hosts: ['api.nasdaq.com', 'www.nasdaq.com'], usedBy: ['backend/research-data.cjs', 'scripts/refresh-equities.cjs', 'scripts/refresh-scanner.cjs', 'scripts/refresh-terminal-markets.cjs'],
    datasets: ['index-constituents', 'screener', 'earnings-calendar'],
    license: { class: 'restricted', summary: 'Website endpoints with no published API license.', terms: 'https://www.nasdaq.com/terms-of-use' },
    channels: DISPLAY, replacement: { plan: 'Earnings: SEC 8-K Item 2.02 filings (public domain). Constituents: issuer-published ETF holdings or licensed vendor.', cost: 'free/partial' }
  },
  {
    id: 'forexfactory', name: 'ForexFactory calendar (faireconomy feed)', provider: 'Fair Economy, Inc.', category: 'macro',
    hosts: ['nfs.faireconomy.media', 'www.forexfactory.com'], usedBy: ['scripts/refresh-public-research.cjs', 'scripts/refresh-macro-desk.cjs'], datasets: ['economic-calendar'],
    license: { class: 'restricted', summary: 'No published license for reuse of the calendar feed.', terms: 'https://www.forexfactory.com/notices' },
    channels: DISPLAY, replacement: { plan: 'Build the calendar from official release schedules: BLS, BEA, Federal Reserve FOMC, ECB, BoE (all free).', cost: 'free' }
  },
  {
    id: 'umich-sentiment', name: 'University of Michigan Surveys of Consumers', provider: 'University of Michigan', category: 'sentiment',
    hosts: ['www.sca.isr.umich.edu'], usedBy: ['scripts/refresh-sentiment.cjs'], datasets: ['consumer-sentiment'],
    license: { class: 'restricted', summary: 'Copyrighted series. Redistribution needs the University of Michigan\'s permission.', terms: 'https://www.sca.isr.umich.edu/' },
    channels: DISPLAY, replacement: { plan: 'Request permission from the University of Michigan, or show a link only.', cost: 'unknown' }
  },
  {
    id: 'wikipedia', name: 'Wikipedia (index constituent lists)', provider: 'Wikimedia Foundation', category: 'reference',
    hosts: ['en.wikipedia.org'], usedBy: ['scripts/refresh-equities.cjs'], datasets: ['index-constituents'],
    license: { class: 'display', summary: 'Text under CC BY-SA 4.0 (share-alike). Kept for internal display with attribution; not redistributed.',
      attribution: 'Source: Wikipedia, CC BY-SA 4.0', terms: 'https://en.wikipedia.org/wiki/Wikipedia:Copyrights' },
    channels: DISPLAY
  },
  {
    id: 'google-news', name: 'Google News RSS', provider: 'Google', category: 'news',
    hosts: ['news.google.com'], usedBy: ['backend/market-feed.js', 'backend/symbol-news.js', 'backend/news-images.cjs', 'fn/preview.js', 'scripts/refresh-world-data.cjs', 'FYNX-app: FYNX/SymbolNewsManager.swift'],
    datasets: ['headlines'],
    license: { class: 'restricted', summary: 'Aggregated publisher headlines. Linking out is fine; redistribution is not licensed.', terms: 'https://policies.google.com/terms' },
    channels: DISPLAY, replacement: { plan: 'GDELT news index (open, commercial use allowed) plus official release feeds.', cost: 'free' }
  },
  {
    id: 'publisher-rss', name: 'Publisher RSS feeds', provider: 'CNBC, Reuters, MarketWatch, Investing.com, FXStreet, CoinDesk', category: 'news',
    hosts: ['www.cnbc.com', 'feeds.reuters.com', 'www.marketwatch.com', 'www.investing.com', 'www.fxstreet.com', 'www.coindesk.com'],
    usedBy: ['backend/market-feed.js', 'backend/publisher-feed-reader.cjs', 'FYNX-app: FYNX/MarketNewsList.swift'], datasets: ['headlines'],
    license: { class: 'display', summary: 'Headline and link-out display only, per each publisher\'s RSS terms. Never redistributed.', terms: '' },
    channels: DISPLAY
  },
  {
    id: 'unsplash', name: 'Unsplash', provider: 'Unsplash', category: 'media',
    hosts: ['api.unsplash.com', 'images.unsplash.com'], usedBy: ['backend/news-unsplash.cjs'], datasets: ['article-images'],
    license: { class: 'display', summary: 'Unsplash license and API guidelines: hotlink images and credit the photographer.', attribution: 'Photo by <photographer> on Unsplash', terms: 'https://unsplash.com/api-terms' },
    channels: DISPLAY
  },
  {
    id: 'trading-economics', name: 'Trading Economics calendar', provider: 'Trading Economics', category: 'macro',
    hosts: ['api.tradingeconomics.com'], usedBy: ['backend/quant/providers.cjs'], datasets: ['economic-calendar'],
    license: { class: 'restricted', summary: 'Paid commercial API. Use depends on the subscription; no subscription is recorded.', terms: 'https://tradingeconomics.com/terms' },
    channels: DISPLAY, replacement: { plan: 'Official release schedules (same plan as ForexFactory).', cost: 'free' }
  },
  {
    id: 'tradingview-widgets', name: 'TradingView widgets', provider: 'TradingView', category: 'charts',
    hosts: ['s3.tradingview.com'], usedBy: ['market-analysis.html', 'markets/*.html', 'FYNX-app: heatmap and timeline views'], datasets: ['embedded-charts'],
    license: { class: 'display', summary: 'Embedded widgets under TradingView widget terms. FYNX never receives the data.', terms: 'https://www.tradingview.com/widget-policies/' },
    channels: DISPLAY
  },

  // ---- Customer account connections -----------------------------------------------------
  {
    id: 'metaapi', name: 'MetaApi (MT4/MT5 accounts)', provider: 'MetaApi', category: 'accounts',
    hosts: ['mt-provisioning-api-v1.agiliumtrade.ai'], usedBy: ['backend/accounts/providers/metaapi.cjs', 'FYNX-app: FYNX/PropFirmModeViewModel.swift'], datasets: ['account-balances', 'trade-history'],
    license: { class: 'private', summary: 'The customer\'s own trading account data. Never aggregated or redistributed.', terms: 'https://metaapi.cloud/terms' },
    channels: PRIVATE
  },
  {
    id: 'exchange-accounts', name: 'Exchange account connections', provider: 'Binance and other exchanges', category: 'accounts',
    hosts: [], usedBy: ['backend/accounts/providers/exchanges.cjs'], datasets: ['account-balances', 'trade-history'],
    license: { class: 'private', summary: 'The customer\'s own exchange account data, read with the customer\'s read-only key.', terms: '' },
    channels: PRIVATE
  }
];

const byId = new Map(sources.map(s => [s.id, s]));
module.exports = { VERIFIED, sources, byId, get: id => byId.get(id) || null };
