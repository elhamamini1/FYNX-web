'use strict';

// Read the same sources as the public Map and the glossary finder. Nothing here
// creates Wiki articles or promotes these concise definitions to reviewed copy.
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const map = require('../../content/finance-map.cjs');
const {load, url} = require('../../scripts/finance-terms.cjs');
const {product} = require('../../content/topic-products.cjs');
const root = path.resolve(__dirname, '../..');

const branches = {
  'personal-finance': 'personal', 'corporate-finance': 'corporate', 'public-finance': 'public',
  'investment-and-trading': 'investing', 'specialized-fields': 'specialized',
  finance: 'business', 'financial-system': 'public', system: 'public',
  'asset-classes': 'markets', 'risk-management': 'risk', 'international-finance': 'economics',
  'quantitative-finance': 'mathematics', 'finance-theory': 'mathematics', 'fintech-and-digital': 'fintech',
  markets: 'markets', 'financial-markets': 'markets', instruments: 'markets', 'financial-instruments': 'markets',
  institutions: 'banking', 'financial-institutions': 'banking', services: 'banking', 'financial-services': 'banking',
  regulators: 'risk', 'monetary-policy': 'economics'
};
const sections = {
  'central-and-multilateral': 'public', funds: 'investing', 'insurance-and-pension': 'insurance',
  'cash-and-deposits': 'banking', 'trading-and-broking': 'markets', 'asset-and-wealth': 'investing',
  'insurance-and-support': 'insurance'
};
// A topic can sit in several branches. Choose one shelf for browsing while
// retaining the complete set of placements and edges in the inventory.
const exceptions = {
  accounting: 'accounts-payable accounts-receivable retained-earnings inventory accounting-standards iasb fund-audit public-audit financial-ratios cash-flow-analysis fund-administration earnings',
  banking: 'bank-deposits savings-account recurring-deposit fixed-deposit loans syndicated-loans certificate-of-deposit term-loan revolving-credit trade-credit financial-guarantee',
  business: 'corporate-governance holding-companies agency-theory joint-venture spin-off bankruptcy corporate-restructuring corporate-budget financial-forecast special-purpose-vehicle employee-stock-options',
  corporate: 'commercial-paper cash cash-management capital-raising corporate-finance-advisory capital-structure',
  economics: 'economic-analysis fiscal-policy expansionary-fiscal-policy contractionary-fiscal-policy automatic-stabilizers fiscal-rules',
  fintech: 'digital-assets cryptocurrency stablecoins tokenized-assets digital-instruments digital-wallets digital-banks peer-to-peer-lending',
  insurance: 'insurance life-insurance health-insurance disability-insurance property-insurance motor-insurance liability-insurance annuity insurance-claims reinsurance catastrophe-bonds non-life-policy',
  investing: 'asset-allocation risk-profile portfolio-review investment-funds investment-research asset-management financial-advisor',
  markets: 'stocks bonds mutual-funds etf gold trading-volume trading brokerage market-index market-makers broker-dealers proprietary-trading-firms hft-firms',
  mathematics: 'statistics-in-finance quantitative-analysis sensitivity-analysis scenario-analysis correlation',
  private: 'private-equity private-credit private-markets private-placement private-funds unlisted-equity angel-investor leveraged-finance leveraged-buyout venture-capital mergers-and-acquisitions multiple-of-invested-capital',
  public: 'multilateral-institutions settlement clearing securities-depositories central-counterparty post-trade-services financial-market-infrastructure monetary-gold reserve-assets special-drawing-rights',
  'real-estate': 'mortgage loan-against-property real-estate rental-income project-finance public-infrastructure reit rmbs cmbs',
  risk: 'compliance country-risk fraud-protection project-risk credit-ratings',
  specialized: 'family-offices alternative-data machine-learning-in-finance trade-finance wealth-management market-data financial-information-services islamic-banks'
};
const assigned = new Map(Object.entries(exceptions).flatMap(([id, list]) => list.split(' ').map(s => [s, id])));
function discipline(term) {
  const [top, branch, section] = term.places[0].split('.');
  return assigned.get(term.slug) || (top === 'system' && sections[section]) || branches[branch] || branches[top];
}

const extra = {
  'private-equity': ['PE'], 'margin-loan': ['Margin', 'Brokerage margin', 'Buying on margin'],
  'initial-margin': ['Margin', 'Derivatives margin'], 'maintenance-margin': ['Margin', 'Derivatives margin'],
  'federal-reserve': ['Fed'], 'uae-capital-market-authority': ['SCA', 'CMA'], 'saudi-capital-market-authority': ['CMA'],
  'forex-market': ['FX', 'Forex'], 'current-account-balance': ['Current account'], 'checking-account': ['Current account'],
  'financial-advisor': ['Financial adviser'], 'algorithmic-trading': ['Algo trading'], 'mutual-funds': ['Mutual fund'],
  'technical-indicators': ['Technical indicator'], 'market-cap': ['Market capitalization', 'Market capitalisation'],
  'lot-size': ['Lot'], spread: ['Bid-ask spread'], 'bond-spread': ['Yield spread'], swap: ['Overnight financing'],
  atr: ['Average true range'], fomo: ['Fear of missing out'], cpi: ['Consumer price index'],
  pce: ['Personal consumption expenditures', 'PCE price index'], nfp: ['Nonfarm payrolls', 'Non-farm payrolls'],
  pmi: ['Purchasing managers index'], gdp: ['Gross domestic product'], dxy: ['US Dollar Index'],
  nav: ['Net asset value'], aum: ['Assets under management'], vwap: ['Volume weighted average price'],
  'a-d-line': ['Advance decline line'], vix: ['Volatility Index'], 'iv-rank': ['Implied volatility rank']
};

function aliases(title, slug, names = []) {
  const hint = title.match(/\(([^)]+)\)/)?.[1];
  const values = [title.replace(/ \([^)]+\)/, ''), ...(extra[slug] || []), ...names];
  if (hint && !['Government', 'UK', 'Federal', 'Hong Kong', 'Balance of Payments', 'General'].includes(hint)) {
    values.push(slug === 'esg' ? hint : hint.split(', ')[0]);
  }
  return [...new Map(values.map(n => [n.toLowerCase(), n])).values()].filter(n => n.toLowerCase() !== title.toLowerCase());
}

function mapRows({terms, page, nodes}) {
  return [...terms.values()].map(t => {
    const {slug, title, places, definition} = t;
    const up = [];
    for (let n = nodes.get(places[0]); n; n = nodes.get(n.parent)) up.unshift(n);
    const shelf = up[Math.min(up.length - 1, 2)];
    const related = new Set();
    for (const place of places) {
      const {parent, children} = nodes.get(place);
      if (parent) related.add(page.get(parent));
      for (const group of [...children, ...(nodes.get(parent)?.children || [])]) {
        for (const name of group.names) related.add(page.get(name.id));
      }
    }
    related.delete(slug);
    const tool = product(slug);
    return {
      slug, title, definition, aliases: aliases(title, slug, places.map(p => map.alias[p]).filter(Boolean)),
      category: discipline(t), subcategory: shelf.name, related: [...related], href: url(slug), source: 'Finance Map',
      body: [t.how,t.why,t.example,t.watch].join(' '), places, tools: tool ? [{href: tool.url, action: tool.action}] : []
    };
  });
}

const badges = {
  Risk: 'risk', Psychology: 'investing', Technical: 'investing', Charting: 'investing',
  'Corporate finance': 'corporate', Strategy: 'investing', Macro: 'investing'
};
const markets = {
  bonds: 'markets', crypto: 'fintech', economy: 'economics', forex: 'markets', funds: 'investing',
  futures: 'markets', indices: 'markets', options: 'markets', stocks: 'markets'
};
// Explicit equivalences only. A newly colliding slug must be reviewed rather
// than silently coalesced. Different meanings keep their own display labels.
const equivalents = {
  trading: {
    drawdown: 'drawdown', 'fundamental-analysis': 'fundamental-analysis', futures: 'futures',
    hedging: 'hedging', leverage: 'leverage', options: 'options', scalping: 'scalping',
    'swing-trading': 'swing-trading', 'technical-analysis': 'technical-analysis',
    indicator: 'technical-indicators', 'position-size': 'position-sizing', volume: 'trading-volume'
  },
  crypto: {slippage: 'slippage'}, funds: {rebalance: 'rebalancing'},
  forex: {lot: 'lot-size', spread: 'spread', pip: 'pip', correlation: 'correlation'},
  stocks: {atr: 'atr', gap: 'gap', drawdown: 'drawdown'}
};
const labels = {
  spread: 'Bid–ask spread', 'bond-spread': 'Bond yield spread', swap: 'Swap (overnight FX financing)',
  margin: 'Trading margin', 'initial-margin': 'Initial margin (futures)', 'maintenance-margin': 'Maintenance margin (futures)'
};

function glossaryRows(market) {
  const trading = market === 'trading';
  const label = market[0].toUpperCase() + market.slice(1);
  const base = trading ? '/trading-glossary' : '/learn/' + market + '-glossary';
  const dom = new JSDOM(fs.readFileSync(path.join(root, base + '.html'), 'utf8'));
  const terms = dom.window.document.querySelectorAll(trading ? 'section[id^="letter-"] article.term-card' : '.glossary article.term');
  if (!terms.length) throw Error('No glossary records in ' + base);
  const rows = [...terms].map(node => {
    const title = node.querySelector(trading ? 'h3' : 'strong').textContent.trim();
    const definition = node.querySelector('p').textContent.trim();
    const subcategory = trading ? node.querySelector('.badge').textContent.trim() : label;
    const key = map.slug(title.replace(/ \(.+\)$/, ''));
    const slug = market === 'bonds' && key === 'spread' ? 'bond-spread' : key;
    const anchor = trading ? node.closest('section').id : node.id;
    if (!/^(term|letter)-[a-z0-9-]+$/.test(anchor)) throw Error('Bad anchor for ' + title);
    const query = trading ? '?q=' + encodeURIComponent(title) : '';
    const tools = [...node.querySelectorAll('a[href]')].map(a => ({href: a.getAttribute('href'), action: a.textContent.trim()}));
    return {
      slug, title, definition, aliases: aliases(title, slug), category: assigned.get(slug) || (trading ? badges[subcategory] || 'markets' : markets[market]),
      subcategory, related: [], href: base + query + '#' + anchor, source: label + ' Glossary',
      equivalent: equivalents[market]?.[key], tools
    };
  });
  dom.window.close();
  return rows;
}

function inventory() {
  const data = load();
  const rows = [...mapRows(data), ...['trading', ...Object.keys(markets)].flatMap(glossaryRows)];
  const bySlug = new Map(), urls = new Set();
  for (const row of rows) {
    const {slug, title, definition, category, href, source, related, subcategory} = row;
    if (!title || !definition || !subcategory || !category || !/^[a-z0-9-]+$/.test(slug) || urls.has(href)) throw Error('Invalid or duplicate source record ' + href);
    urls.add(href);
    if (row.equivalent) {
      const match = bySlug.get(row.equivalent);
      if (!match) throw Error('Missing equivalent for ' + href);
      match.links.push({href, source});
      match.aliases = [...new Set([...match.aliases, title, ...row.aliases])].filter(a => a.toLowerCase() !== match.title.toLowerCase());
      continue;
    }
    if (bySlug.has(slug)) throw Error('Review new meaning of ' + slug + ' at ' + href);
    const name = labels[slug] || title;
    bySlug.set(slug, {
      id: (source === 'Finance Map' ? 'map:' : 'glossary:') + slug, slug, title: name, definition,
      aliases: [...new Set([...row.aliases, ...(name === title ? [] : [title])])],
      category, subcategory, related, href, source, body:row.body, links: []
    });
  }
  for (const entry of bySlug.values()) {
    if (entry.related.some(slug => !bySlug.has(slug))) throw Error('Missing relation for ' + entry.slug);
  }
  return {rows, concepts: [...bySlug.values()], placements: data.page.size};
}
const catalog = () => inventory().concepts;
module.exports = {catalog, inventory};
