'use strict';
const tools = require('./intelligence-pages.cjs');
const products = require('./company-products.cjs').flatMap(g=>g.items);
const paths = [
  ['Companies & credit','Review an issuer', ['credit-monitor','identifiers','document-compare','/company','/tools/company-financials','/markets/filings','/markets/big-investors','/tools/industry-analysis','/tools/bond-calculator']],
  ['Portfolio & benchmarks','Measure performance',['index-lab','/tools/portfolio-checkup','/tools/portfolio-stress-test','/markets/funds','/tools/fund-comparison','/research/studies','/quant-analyst']],
  ['Private markets','Model a transaction',['private-capital','offering-book','/tools/private-fund-returns','/corporate-finance/mergers-and-lbo','/tools/fair-value','/pro?tool=valuation#workbench','/news/deals','/markets/ipos']],
  ['Energy & supply chains','Trace business exposure',['trade-flows','power-economics','/markets/energy','/tools/trade-finance-calculator','/tools/carbon-and-esg','/research/global-risk','/financial-system/capital-flows']],
  ['Data & operations','Check data and manage access',['reconciliation','https://data.fynxfinanceworld.com/','/api/','/enterprise/','/tools/securitization-calculator','/tools/forwards-and-swaps']],
  ['Research & AI','Read the evidence',['/tools/financial-research-assistant','/research/notebook','/news/artificial-intelligence','/research/special-reports','/events','/macro-desk#md-cb-title','/macro-desk','/learn/paths#valuation']]
];
const more={
 '/markets/big-investors':['Institutional ownership','Check disclosed positions in reported holdings.'],
 '/markets/filings':['SEC filings','Find issuer disclosures and original reports by company, form and date.'],
 '/markets/funds':['Funds','Compare asset levels, reported flows and ETF price performance.'],
 '/corporate-finance/mergers-and-lbo':['Mergers and buyouts','Assess synergies and financing assumptions for a proposed acquisition.'],
 '/news/deals':['Deal news','Read sourced reports on transactions and takeovers.'],
 '/markets/ipos':['IPO watch','Review new listings and their trading history.'],
 '/financial-system/capital-flows':['Capital flows','Compare cross-border investment and financing across countries.'],
 '/news/artificial-intelligence':['AI coverage','Follow the companies, policy decisions and infrastructure behind AI.'],
 '/research/special-reports':['Special reports','Read the evidence behind a research theme.'],
 '/macro-desk#md-cb-title':['Monetary policy','Review policy rate changes, decisions and official sources.'],
 '/learn/paths#valuation':['Valuation course','Work through company valuation exercises and test your understanding.']
};
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
function card(key) {
 const found = tools.find(t=>t.id===key) || products.find(t=>t.href.replace('.html','')===key);
 if(!found&&!more[key]) throw Error(key);
 const [name,desc]=more[key] || [found.name,found.description];
 const href=found?.id ? found.href : key;
 return '<a class="mi-card" data-keywords="'+escape(found?.keywords||'')+'" href="'+escape(href)+'"><strong>'+escape(name)+' <span aria-hidden="true">↗</span></strong><small>'+escape(desc)+'</small>'+(found?.status?'<small>'+escape(found.status)+'</small>':'')+'</a>';
}
const group=([name,title,keys])=>'<section class="mi-collection"><h3>'+escape(title)+'</h3><div class="mi-products">'+keys.map(card).join('')+'</div></section>';
module.exports = '<div class="md-tools" id="mi-find"><label><span>Find a workflow</span><input type="search" id="mi-filter" placeholder="Search by tool or task"></label><label><span>Research area</span><select id="mi-area"><option value="">All areas</option>'+paths.map(([name],i)=>'<option value="'+i+'">'+escape(name)+'</option>').join('')+'</select></label><a href="#industries">Compare industries ↓</a></div>'+
 '<p class="md-meta" role="status" id="mi-total"></p><div class="mi-catalog">'+paths.map(group).join('')+'</div>'+
 '<section id="industries"><div class="md-between"><h2>Industry explorer</h2><div class="md-tools"><label><span>Sector</span><select id="mi-sector"><option value="">Compare all sectors</option></select></label><button type="button" id="mi-refresh">Refresh</button></div></div><p id="mi-stamp" class="md-meta" role="status"></p><div id="mi-result"></div></section>'+
 '<section class="md-notes"><div><h2>Coverage</h2><p>Use a sector to compare its industries. Select a row to review individual issuers. The Nasdaq stock screener covers U.S. listings including foreign companies. A company can have multiple share classes.</p></div><div><h2>Reading the table</h2><p>Daily changes are equally weighted across available returns. Market capitalization adds available listing values and may count an issuer more than once. Delayed snapshots can miss new listings and corporate actions.</p><a href="https://www.nasdaq.com/market-activity/stocks/screener">Nasdaq screener ↗</a></div></section>';
