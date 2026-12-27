'use strict';
/* FYNX Intelligence: link a story to markets and companies it actually names.
 * Matching is deliberately conservative. A market is linked only when the headline
 * or source brief names it (or its central bank / currency / benchmark); companies
 * only by a curated name list, an explicit exchange ticker, or a distinctive listed
 * company name. Nothing is inferred from vague themes. */

// [pattern, symbols, asset class, label]
const MARKET_RULES = [
  [/\bEUR\/?USD\b/i, ['EURUSD=X'], 'forex', 'Euro'],
  [/\bAUD\/?USD\b/i, ['AUDUSD=X'], 'forex', 'Australia'],
  [/\bGBP\/?USD\b/i, ['GBPUSD=X'], 'forex', 'United Kingdom'],
  [/\b(Federal Reserve|the Fed\b|Fed's|Fed (?:chair|governor|official|president)|FOMC|Jerome Powell)\b/i, ['^TNX', 'DX-Y.NYB'], 'rates', 'US monetary policy'],
  [/\b(U\.?S\.? (?:inflation|CPI|consumer prices|PCE|consumer price index|core inflation))\b/i, ['^TNX', 'DX-Y.NYB'], 'rates', 'US inflation'],
  [/\b(?:U\.?S\.? (?:nonfarm|non-farm|payrolls|jobless claims|unemployment rate|jobs report)|nonfarm payrolls)\b/i, ['^TNX', 'DX-Y.NYB'], 'rates', 'US labour market'],
  [/\b(Treasur(?:y|ies) yields?|Treasuries)\b/i, ['^TNX', 'TLT'], 'rates', 'US Treasuries'],
  [/\b(ECB|European Central Bank|Lagarde|euro ?zone|eurozone)\b/i, ['EURUSD=X', '^STOXX50E'], 'forex', 'Euro area'],
  [/\b(euro)\b(?! ?stoxx)/i, ['EURUSD=X'], 'forex', 'Euro'],
  [/\b(Bank of England|BoE|Andrew Bailey|sterling(?!\s+[A-Z]\.)|British pound|the pound|UK (?:inflation|economy|gilts?)|gilts?)\b/i, ['GBPUSD=X', '^FTSE'], 'forex', 'United Kingdom'],
  [/\b(Bank of Japan|BoJ|Ueda|yen|Japan(?:ese)? (?:economy|inflation|stocks|bonds))\b/i, ['JPY=X', '^N225'], 'forex', 'Japan'],
  [/\b(Nikkei)\b/i, ['^N225'], 'indices', 'Japan equities'],
  [/\b(yuan|renminbi|PBOC|People's Bank of China|China's economy|Chinese (?:economy|exports|imports|stocks))\b/i, ['CNY=X', '000001.SS', '^HSI'], 'forex', 'China'],
  [/\b(Hang Seng|Hong Kong stocks)\b/i, ['^HSI'], 'indices', 'Hong Kong equities'],
  [/\b(Reserve Bank of Australia|RBA|Aussie dollar|Australian dollar)\b/i, ['AUDUSD=X'], 'forex', 'Australia'],
  [/\b(Bank of Canada|Canadian dollar|loonie)\b/i, ['CAD=X', '^GSPTSE'], 'forex', 'Canada'],
  [/\b(Swiss franc|SNB|Swiss National Bank)\b/i, ['CHF=X'], 'forex', 'Switzerland'],
  [/\b(Indian rupee|Reserve Bank of India|RBI)\b/i, ['INR=X'], 'forex', 'India'],
  [/\b(Mexican peso|Banxico)\b/i, ['MXN=X'], 'forex', 'Mexico'],
  [/\b(Brazil(?:ian)? real|Bovespa|Banco Central do Brasil)\b/i, ['BRL=X', '^BVSP'], 'forex', 'Brazil'],
  [/\b(Turkish lira)\b/i, ['TRY=X'], 'forex', 'Turkey'],
  [/\b(rand|South African Reserve Bank)\b/, ['ZAR=X'], 'forex', 'South Africa'],
  [/\b(KOSPI)\b/i, ['^KS11'], 'indices', 'South Korea'],
  [/\b(Korean won|Bank of Korea)\b/i, ['KRW=X'], 'forex', 'South Korea'],
  [/\b(DAX|German stocks|Bundesbank)\b/, ['^GDAXI'], 'indices', 'Germany'],
  [/\b(CAC 40|French stocks)\b/i, ['^FCHI'], 'indices', 'France'],
  [/\b(FTSE 100|FTSE)\b/, ['^FTSE'], 'indices', 'UK equities'],
  [/\b(dollar index|DXY|U\.?S\.? dollar|greenback)\b/i, ['DX-Y.NYB'], 'forex', 'US dollar'],
  [/\b(S&P 500|S&P500|Wall Street(?= (?:rallies|gains|falls|slides|stocks|opens|closes|drops|rises|rebounds|sinks|slips)\b)|U\.?S\.? stocks|U\.?S\.? stock market|U\.?S\.? stock futures)\b/i, ['^GSPC', 'ES=F'], 'indices', 'US equities'],
  [/\b(Dow Jones|the Dow\b|Dow futures)\b/i, ['^DJI'], 'indices', 'Dow Jones'],
  [/\b(Nifty|Sensex)\b/i, ['^NSEI'], 'indices', 'India'],
  [/\b(Nasdaq)\b(?!\s*:)/i, ['^IXIC'], 'indices', 'Nasdaq'],
  [/\b(Russell 2000|small[- ]caps?)\b/i, ['^RUT'], 'indices', 'US small caps'],
  [/\b(VIX|volatility index)\b/i, ['^VIX'], 'indices', 'Equity volatility'],
  [/\b(crude|oil prices?|Brent|WTI|OPEC\+?|oil (?:market|output|supply|demand|futures))\b/i, ['BZ=F', 'CL=F', 'XLE'], 'commodities', 'Crude oil'],
  [/\b(natural gas|LNG)\b/i, ['NG=F'], 'commodities', 'Natural gas'],
  [/\b(gold)\b(?! ?(?:man|en|fields|medal))/i, ['GC=F', 'GLD'], 'commodities', 'Gold'],
  [/\b(silver)\b(?! (?:medals?|medallists?|lining|screen))/i, ['SI=F'], 'commodities', 'Silver'],
  [/\b(copper)\b/i, ['HG=F'], 'commodities', 'Copper'],
  [/\b(wheat)\b/i, ['ZW=F'], 'commodities', 'Wheat'],
  [/\b(corn)\b/i, ['ZC=F'], 'commodities', 'Corn'],
  [/\b(soybeans?)\b/i, ['ZS=F'], 'commodities', 'Soybeans'],
  [/\b(coffee)\b/i, ['KC=F'], 'commodities', 'Coffee'],
  [/\b(cocoa)\b/i, ['CC=F'], 'commodities', 'Cocoa'],
  [/\b(bitcoin|BTC)\b/i, ['BTC-USD', 'IBIT'], 'crypto', 'Bitcoin'],
  [/\b(ether|ethereum|ETH)\b/i, ['ETH-USD'], 'crypto', 'Ethereum'],
  [/\b(solana)\b/i, ['SOL-USD'], 'crypto', 'Solana'],
  [/\b(XRP|Ripple)\b/, ['XRP-USD'], 'crypto', 'XRP'],
  [/\b(dogecoin)\b/i, ['DOGE-USD'], 'crypto', 'Dogecoin'],
  [/\b(crypto(?:currency|currencies)?|stablecoins?|digital assets?)\b/i, ['BTC-USD', 'ETH-USD'], 'crypto', 'Crypto market'],
  [/\b(semiconductors?|chipmakers?|chip stocks|chips?\b(?! ?(?:in|away)))/i, ['SMH'], 'stocks', 'Semiconductors'],
  [/\b(banks? stocks|bank shares|big banks|lenders)\b/i, ['XLF'], 'stocks', 'Banks'],
  [/\b(U\.?S\.? (?:housing|home sales|mortgage rates?|homebuilders?))\b/i, ['XLRE'], 'stocks', 'Housing'],
];

// Curated companies: name variants → [ticker, sector]. Covers the most-reported US listings.
const COMPANIES = [
  ['Apple', 'AAPL', 'Technology'], ['Microsoft', 'MSFT', 'Technology'], ['Nvidia|NVIDIA', 'NVDA', 'Semiconductors'], ['Amazon', 'AMZN', 'Consumer & cloud'],
  ['Alphabet|Google', 'GOOGL', 'Communication services'], ['Meta Platforms|Meta\\b|Facebook|Instagram', 'META', 'Communication services'], ['Tesla', 'TSLA', 'Autos'],
  ['Broadcom', 'AVGO', 'Semiconductors'], ['Berkshire Hathaway|Berkshire', 'BRK-B', 'Financials'], ['JPMorgan|JP Morgan|JPMorgan Chase', 'JPM', 'Banks'],
  ['Visa\\b(?! (?:rules|policy|applications?|holders?|program|fees?|ban|restrictions|overstay))', 'V', 'Payments'], ['Mastercard', 'MA', 'Payments'], ['Eli Lilly|Lilly', 'LLY', 'Pharmaceuticals'],
  ['UnitedHealth', 'UNH', 'Health insurance'], ['Walmart', 'WMT', 'Retail'], ['Costco', 'COST', 'Retail'], ['Home Depot', 'HD', 'Retail'], ['Procter & Gamble|P&G', 'PG', 'Consumer staples'],
  ['Johnson & Johnson|J&J', 'JNJ', 'Healthcare'], ['Exxon|ExxonMobil|Exxon Mobil', 'XOM', 'Energy'], ['Chevron', 'CVX', 'Energy'], ['Oracle', 'ORCL', 'Software'],
  ['Salesforce', 'CRM', 'Software'], ['Netflix', 'NFLX', 'Media'], ['AMD|Advanced Micro Devices', 'AMD', 'Semiconductors'], ['Intel\\b', 'INTC', 'Semiconductors'],
  ['Palantir', 'PLTR', 'Software'], ['Disney', 'DIS', 'Media'], ['Coca-Cola|Coca Cola', 'KO', 'Beverages'], ['Bank of America|BofA', 'BAC', 'Banks'],
  ['Goldman Sachs|Goldman', 'GS', 'Banks'], ['Morgan Stanley', 'MS', 'Banks'], ['Citigroup|Citi\\b', 'C', 'Banks'], ['Wells Fargo', 'WFC', 'Banks'], ['BlackRock', 'BLK', 'Asset management'],
  ['Boeing', 'BA', 'Aerospace'], ['Lockheed Martin', 'LMT', 'Defense'], ['RTX|Raytheon', 'RTX', 'Defense'], ['General Electric|GE Aerospace', 'GE', 'Industrials'], ['Caterpillar', 'CAT', 'Industrials'],
  ['Pfizer', 'PFE', 'Pharmaceuticals'], ['Merck', 'MRK', 'Pharmaceuticals'], ['AbbVie', 'ABBV', 'Pharmaceuticals'], ['Novo Nordisk', 'NVO', 'Pharmaceuticals'], ['Moderna', 'MRNA', 'Biotech'],
  ['Starbucks', 'SBUX', 'Restaurants'], ["McDonald's|McDonalds", 'MCD', 'Restaurants'], ['Nike', 'NKE', 'Apparel'], ['Target Corp|Target\\b(?= (?:shares|stock|earnings|sales|CEO))', 'TGT', 'Retail'],
  ['PepsiCo|Pepsi', 'PEP', 'Beverages'], ['Uber', 'UBER', 'Mobility'], ['Airbnb', 'ABNB', 'Travel'], ['PayPal', 'PYPL', 'Payments'], ['Coinbase', 'COIN', 'Crypto'],
  ['MicroStrategy|Strategy Inc', 'MSTR', 'Crypto'], ['Micron', 'MU', 'Semiconductors'], ['Qualcomm', 'QCOM', 'Semiconductors'], ['Arm Holdings', 'ARM', 'Semiconductors'],
  ['TSMC|Taiwan Semiconductor', 'TSM', 'Semiconductors'], ['ASML', 'ASML', 'Semiconductors'], ['Super Micro|Supermicro', 'SMCI', 'Hardware'], ['Dell\\b', 'DELL', 'Hardware'],
  ['IBM', 'IBM', 'Technology'], ['Cisco', 'CSCO', 'Networking'], ['Adobe', 'ADBE', 'Software'], ['ServiceNow', 'NOW', 'Software'], ['Snowflake', 'SNOW', 'Software'],
  ['CrowdStrike', 'CRWD', 'Cybersecurity'], ['Palo Alto Networks', 'PANW', 'Cybersecurity'], ['Shopify', 'SHOP', 'E-commerce'], ['Spotify', 'SPOT', 'Media'],
  ['Ford\\b', 'F', 'Autos'], ['General Motors|\\bGM\\b', 'GM', 'Autos'], ['Rivian', 'RIVN', 'Autos'], ['Lucid', 'LCID', 'Autos'], ['Toyota', 'TM', 'Autos'],
  ['Delta Air Lines|Delta\\b(?= (?:Air|shares|stock|earnings|flights))', 'DAL', 'Airlines'], ['United Airlines', 'UAL', 'Airlines'], ['American Airlines', 'AAL', 'Airlines'], ['Southwest Airlines', 'LUV', 'Airlines'],
  ['Verizon', 'VZ', 'Telecom'], ['AT&T', 'T', 'Telecom'], ['T-Mobile', 'TMUS', 'Telecom'], ['Comcast', 'CMCSA', 'Media'], ['Warner Bros', 'WBD', 'Media'], ['Paramount', 'PARA', 'Media'],
  ['CoreWeave', 'CRWV', 'AI infrastructure'], ['OpenAI', null, 'AI (private)'], ['Anthropic', null, 'AI (private)'], ['SpaceX', null, 'Aerospace (private)'],
  ['Robinhood', 'HOOD', 'Brokerage'], ['Charles Schwab|Schwab', 'SCHW', 'Brokerage'], ['American Express|Amex', 'AXP', 'Payments'], ['Block Inc|Square', 'XYZ', 'Payments'],
  ['Alibaba', 'BABA', 'E-commerce'], ['Tencent', 'TCEHY', 'Technology'], ['BYD', 'BYDDY', 'Autos'], ['Samsung', null, 'Technology (Korea-listed)'], ['Sony', 'SONY', 'Technology'],
  ['Shell\\b', 'SHEL', 'Energy'], ['BP\\b', 'BP', 'Energy'], ['ConocoPhillips', 'COP', 'Energy'], ['Occidental', 'OXY', 'Energy'], ['Halliburton', 'HAL', 'Energy'],
  ['UPS\\b|United Parcel Service', 'UPS', 'Logistics'], ['FedEx', 'FDX', 'Logistics'], ['Kalshi', null, 'Prediction markets (private)'], ['Polymarket', null, 'Prediction markets (private)'],
  ['Wynn', 'WYNN', 'Casinos'], ['Las Vegas Sands', 'LVS', 'Casinos'], ['Magnolia Oil', 'MGY', 'Energy'], ['Hims & Hers', 'HIMS', 'Healthcare'], ['Walgreens', 'WBA', 'Retail'], ['CVS', 'CVS', 'Healthcare'],
].map(([names, ticker, sector]) => ({re: new RegExp('\\b(?:' + names + ')', ''), ticker, sector, name: names.split('|')[0].replace(/\\b.*$/, '').replace(/\\\\b/g, '')}));

const SUFFIX = /\s*(?:,|\s)\s*(?:Inc\.?|Incorporated|Corp\.?|Corporation|Holdings?|Ltd\.?|Limited|plc|PLC|Group|Co\.?|Company|N\.V\.|S\.A\.|SE|AG|Technologies|Technology|Class [A-Z].*|Common Stock.*|Ordinary Shares?.*|American Depositary.*)$/;
function shortName(full) {
  let n = String(full).split(' - ')[0].trim();
  for (let i = 0; i < 4; i++) n = n.replace(SUFFIX, '').trim();
  return n.replace(/[,.]$/, '');
}
/* Listed names that can be matched safely by exact phrase: two or more words (≥ 9 chars),
 * or a single word with an internal capital (CoreWeave, PayPal). Plain dictionary words
 * ("Target", "Global") never match on their own. */
function buildListingIndex(rows = []) {
  const map = new Map();
  for (const [ticker, full, type, exchange] of rows) {
    if (type !== 'EQUITY' || !/^[A-Z]{1,5}$/.test(ticker)) continue;
    const name = shortName(full);
    const multi = /\s/.test(name) && name.length >= 9 && !/^(?:The|First|United|American|National|Global|International|General|New|Great)\s\w+$/i.test(name);
    const camel = /^[A-Z][a-z]+[A-Z][A-Za-z]+$/.test(name) && name.length >= 6;
    if ((multi || camel) && !map.has(name.toLowerCase())) map.set(name.toLowerCase(), {name, ticker, exchange});
  }
  return map;
}
function findListings(text, index) {
  const found = [], lower = ' ' + text.toLowerCase().replace(/[^a-z0-9&.' -]/g, ' ') + ' ';
  for (const [key, row] of index) if (lower.includes(' ' + key + ' ') || lower.includes(' ' + key + "'s ")) found.push(row);
  return found;
}

function classOf(symbol, q) {
  const g = String(q?.group || '');
  if (/^\^(TNX|FVX|TYX|IRX)$/.test(symbol) || /T-Note|T-Bond|Treasur/i.test(q?.name || '') || /bond/i.test(g)) return 'rates';
  if (/=X$|^DX-Y|^6[EJB]=F/.test(symbol)) return 'forex';
  if (/-USD$|^BTC=F|^IBIT$/.test(symbol)) return 'crypto';
  // Equity index futures (E-mini S&P 500, Nasdaq 100, Dow, Russell 2000) are indices, not commodities.
  if (/^(ES|NQ|YM|RTY|MES|MNQ|MYM|M2K)=F$/.test(symbol) || /^equity futures$/i.test(g)) return 'indices';
  if (/=F$|^(GLD|SLV|GDX|USO|UNG|DBA)$/.test(symbol)) return 'commodities';
  if (/^\^/.test(symbol) || /^(SPY|VOO|QQQ|IWM|DIA|VTI)$/.test(symbol)) return 'indices';
  return 'stocks';
}
const CUTOFF = 0.8;
const analyst = /^(?:['’]s)?\s+(?:analysts?|strategists?|economists?|recommends?|backs|predicts?|suggests?|says?|sees|advises?|warns?|expects?|calls? for|tips?|upgrades?|downgrades?|rates|raises? (?:its )?(?:target|rating)|cuts? (?:its )?(?:target|rating))\b/i;
const corporate = /\b(?:shares?|stocks?|earnings|revenue|profit|loss|results?|CEO|buyback|merger|acqui\w+|dividend|guidance|deal|agreement|layoffs?|sales|investors?|bonds?|debt|valuation|investment|files|launches?|announces?|cuts?|secures?|raises?|quarterly)\b/i;
const exchangeKey = value => /^(nasdaq|nms|ngm|ncm)/i.test(value) ? 'NASDAQ' : /^(nyse american|amex)/i.test(value) ? 'AMEX' : /^(nyse|nyq)/i.test(value) ? 'NYSE' : null;
function linkStory(text, {listings, quotes}) {
  const markets = new Map(), themes = [], companies = new Map();
  const uncertain = [];
  const lines = text.split(/\s*\n\s*/);
  for (const line of lines) {
    // A country mention is not evidence for a local stock index. When the
    // report is about a currency pair, do not use a benchmark as a proxy.
    const pair = /\b(?:EUR|AUD|GBP)\/?USD\b|\b(?:against|versus|vs\.?) (?:the )?(?:us |australian |canadian )?(?:dollar|euro|yen|pound|rupee)\b/i.test(line);
    const exact=[...line.matchAll(/\b(EUR|USD|GBP|AUD|JPY|CAD|CHF|NZD|CNY|KRW|INR|MXN|BRL|ZAR)\s*\/?\s*(USD|EUR|AUD|GBP|JPY|CAD|CHF|NZD|CNY|KRW|INR|MXN|BRL|ZAR)\b/gi)];
    for (const [mention,left,right] of exact) {
      const base=left.toUpperCase(), counter=right.toUpperCase();
      const symbol=(base==='USD'?'':base)+counter+'=X';
      if (!quotes[symbol]) { uncertain.push(symbol); continue; }
      const label=base+'/'+counter;
      themes.push({label,assetClass:'forex'});
      markets.set(symbol,{symbol,assetClass:'forex',theme:label,confidence:1,matchReason:'Named currency pair · '+label});
    }
    const hits = MARKET_RULES.map(([re,symbols,assetClass,label])=>{
      const m = re.exec(line);
      return m && {at:m.index,mention:m[0],symbols,assetClass,label};
    }).filter(Boolean).sort((a,b)=>a.at-b.at);
    for (const {symbols,assetClass,label,mention} of hits) {
      if (exact.length && (assetClass==='forex'||assetClass==='rates')) continue;
      if (pair && !symbols.some(s=>s.endsWith('=X'))) continue;
      themes.push({label,assetClass});
      for (const symbol of symbols) {
        if (assetClass==='forex' && symbol.startsWith('^')) continue;
        if (pair && !symbol.endsWith('=X')) continue;
        if (quotes[symbol] && !markets.has(symbol)) markets.set(symbol,{symbol, assetClass:classOf(symbol, quotes[symbol]),theme:label,confidence:0.9,matchReason:label+' context from “'+mention+'”'});
      }
    }
    function add(c, m, explicit=false) {
      const tail=line.slice(m.index+m[0].length);
      const before=line.slice(0,m.index);
      const quoted = analyst.test(tail) || /\b(?:according to|analysts? at|strategists? at|economists? at|reported by|says|via)\s*$/i.test(before);
      const unrelated = /^(?:['’]s)?\s+(?:growers?|orchards?|harvest|pie|juice|practice|gas stations?|beach|shoes?|river|county)\b/i.test(tail);
      const confidence = quoted || unrelated ? 0.1 : explicit ? 1 : corporate.test(line) ? 0.85 : 0.5;
      if (confidence<CUTOFF) { uncertain.push(c.ticker || c.name); return; }
      companies.set(c.ticker || c.name,{...c,confidence,matchReason:(explicit?'Instrument identifier':'Company event')+' · '+m[0]});
    }
    for (const c of COMPANIES) {
      const m=c.re.exec(line);
      if (m && !/^[a-z\d]/i.test(line.slice(m.index+m[0].length))) add({name:c.name.replace(/\\/g,''),ticker:c.ticker,sector:c.sector},m);
    }
    for (const m of line.matchAll(/\b(NASDAQ|NYSE|NYSE American|AMEX|Nasdaq)\s*:\s*([A-Z]{1,5})\b|\$([A-Z]{2,5})\b/g)) {
      const t=m[2]||m[3], listed=quotes[t] || (listings && [...listings.values()].find(x=>x.ticker===t));
      const exchange = exchangeKey(listed?.exchange || listed?.fullExchangeName || '');
      if ((!listed && !companies.has(t)) || (m[1] && exchange && exchange!==exchangeKey(m[1])) || classOf(t,quotes[t])!=='stocks' || /^(USD|EUR|GBP|AUD|CAD|JPY|ETH|BTC)$/.test(t)) {
        uncertain.push(t); companies.delete(t); continue;
      }
      add(companies.get(t)||{name:listed?.name||t,ticker:t,sector:null},m,true);
    }
    if (listings) for (const row of findListings(line,listings)) if (!companies.has(row.ticker) && !uncertain.includes(row.ticker)) {
      add({name:row.name,ticker:row.ticker,sector:null},{index:line.toLowerCase().indexOf(row.name.toLowerCase()),0:row.name});
    }
  }
  return {markets:[...markets.values()],themes:[...new Map(themes.map(t=>[t.label,t])).values()],companies:[...companies.values()],uncertain:[...new Set(uncertain)].filter(t=>!companies.has(t))};
}
module.exports = {classOf, linkStory, buildListingIndex, shortName, MARKET_RULES, COMPANIES, CUTOFF};
