'use strict';
// Editorial order is deliberate. A field is a path through existing records,
// not another definition page or a change to the primary A–Z classification.
const {esc,icon} = require('./layout.cjs');
const {product} = require('../../content/topic-products.cjs');
const fields = [
  ['Accounting','accounting','accounts-receivable inventory accounts-payable retained-earnings cash-flow-analysis','earnings-news'],
  ['Banking','banking','banking checking-account savings-account certificate-of-deposit credit-unions','banking'],
  ['Corporate finance','corporate','corporate-finance capital-structure cost-of-capital wacc discounted-cash-flow business-valuation','business'],
  ['Personal finance','personal','budgeting emergency-fund savings-account debt-repayment net-worth','personal-finance'],
  ['Investment banking','corporate','investment-banking capital-raising initial-public-offering corporate-finance-advisory','business'],
  ['Private equity','private','private-equity leveraged-buyout leveraged-finance internal-rate-of-return','private-equity'],
  ['Venture capital','private','angel-investor venture-capital equity-funding private-placement','venture-capital'],
  ['Hedge funds','investing','hedge-funds global-macro leverage market-risk','investing'],
  ['Asset management','investing','asset-management mutual-funds index-fund investment-performance','investing'],
  ['Wealth management','investing','wealth-management financial-advisor risk-profile portfolio-review','financial-advisors'],
  ['Financial planning','personal','long-term-planning goal-saving insurance retirement estate-planning','personal-finance'],
  ['Economics','economics','economic-analysis economic-growth price-stability employment','economics'],
  ['Macroeconomics','economics','gdp fiscal-policy money-supply monetary-policy','economics'],
  ['Microeconomics','economics','price market-efficiency agency-theory behavioral-biases','economics'],
  ['Stock markets','markets','stocks stock-market stock-exchange market-index market-makers','stocks'],
  ['Fixed income','markets','fixed-income bonds fixed-rate-bond zero-coupon-bond credit-ratings','markets'],
  ['Commodities','markets','commodities gold agricultural-commodities commodity-hedging','commodities'],
  ['Foreign exchange','markets','forex-market currency-pairs exchange-rates currency-hedging','forex'],
  ['Cryptocurrency','fintech','cryptocurrency stablecoins digital-wallets digital-assets','crypto-news'],
  ['Blockchain','fintech','blockchain tokenized-assets stablecoins digital-payments','technology'],
  ['Derivatives','markets','derivatives exchange-traded-derivatives over-the-counter hedging','markets'],
  ['Options','markets','options call-option put-option options-strategies','markets'],
  ['Futures','markets','futures commodity-derivatives hedging commodity-trading-types','commodities'],
  ['Portfolio management','investing','portfolio-management asset-allocation diversification rebalancing investment-performance','investing'],
  ['Risk management','risk','risk-management credit-risk liquidity-risk market-risk value-at-risk','markets'],
  ['Financial modeling','mathematics','financial-forecast scenario-analysis sensitivity-analysis model-risk','earnings-news'],
  ['Business valuation','corporate','business-valuation discounted-cash-flow valuation-multiples asset-based-valuation','earnings-news'],
  ['Mergers and acquisitions','private','mergers-and-acquisitions corporate-restructuring leveraged-buyout spin-off','business'],
  ['Capital markets','markets','capital-market equity-capital-markets debt-capital-markets private-placement','markets'],
  ['Insurance','insurance','insurance life-insurance insurance-underwriting reinsurance','insurance'],
  ['Real estate','real-estate','real-estate mortgage rental-income reit','real-estate'],
  ['Retirement planning','personal','retirement pension defined-contribution-pension annuity','retirement'],
  ['Taxation','public','tax-planning income-tax capital-gains corporate-tax','taxes'],
  ['Estate planning','personal','estate-planning will trust nomination','personal-finance'],
  ['Financial technology','fintech','fintech digital-banks digital-payments regtech','technology'],
  ['Financial regulations','risk','financial-regulators compliance sec financial-conduct-authority','bank-regulation'],
  ['International finance','economics','international-finance balance-of-payments capital-flows exchange-rates','forex'],
  ['Central banking','public','central-banks federal-reserve bank-of-england european-central-bank','central-banks'],
  ['Monetary policy','economics','monetary-policy policy-rate quantitative-easing quantitative-tightening','federal-reserve'],
  ['Business management','business','corporate-governance corporate-budget working-capital inventory','business'],
  ['Entrepreneurship','business','business-income angel-investor capital-raising business-loans','small-business'],
  ['Financial mathematics','mathematics','time-value-of-money net-present-value internal-rate-of-return correlation','investing'],
  ['Financial history','economics','financial-bubbles market-crashes financial-stability monetary-gold','history'],
  ['Behavioral finance','investing','behavioral-finance behavioral-biases overconfidence-bias financial-bubbles','investing'],
  ['Alternative investments','investing','alternative-investments private-credit hedge-funds commodities','investing'],
  ['Trade finance','specialized','trade-finance letter-of-credit trade-credit factoring','business'],
  ['Islamic finance','specialized','islamic-finance islamic-banks sukuk','banking']
].map(([title,category,keys,desk])=>({
  title,category,keys:keys.split(' '),desk,slug:title.toLowerCase().replace(/ /g,'-')
}));

function subjectPaths(records) {
  return fields.map(field=>{
    const steps=field.keys.map(key=>{
      const row=records.get(key);
      if (!row) throw Error('Missing Wiki subject destination '+key);
      return row;
    });
    const tools=new Map();
    if (field.slug==='macroeconomics') tools.set('/tools/economic-calendar#economic-calendar-feed','Follow scheduled releases');
    if (field.slug==='stock-markets') tools.set('/corporate-finance/dividends-and-buybacks','Model a stock split');
    for(const key of field.keys) {
      const tool=product(key);
      if(tool && !tool.url.startsWith('/explore')) tools.set(tool.url,tool.action);
    }
    return {...field,steps,tools,href:'/wiki/subjects#'+field.slug};
  });
}
function subjects(records) {
  const paths=subjectPaths(records);
  const content=`<div class="wrap subject-guide"><h1>Finance by subject</h1>
    <p class="intro">Choose a field, follow its concepts in order and try a related tool. Each step opens the original reading.</p>
    <div class="filters" hidden id="field-filter"><label>Find a subject or concept<input id="find-field" type="search" placeholder="Try WACC or banking" autocomplete="off"></label>
      <span role="status" id="field-count"></span><button class="button" type="button" id="all-fields">Show all</button></div>
    <div class="field-list">${paths.map(({slug,title,steps,tools,desk})=>`<section class="field" id="${slug}">
      <div><small>${esc(steps[0].source)}</small><h2>${esc(title)}</h2></div>
      <div><ol>${steps.map(r=>`<li><a href="${esc(r.href)}">${esc(r.title)}</a></li>`).join('')}</ol>
      <div class="field-actions">${[...tools].slice(0,3).map(([url,action])=>`<a href="${esc(url)}">${esc(action)} ${icon('arrow')}</a>`).join('')}
      <a href="/news/${desk}">${esc(desk.replace(/-/g,' '))} news ${icon('arrow')}</a></div></div>
    </section>`).join('')}</div></div>`;
  return {route:'/wiki/subjects',title:'Finance by subject',description:'Follow connected readings, tools and news across 47 fields, from personal finance and markets to business valuation and Islamic finance.',content,resource:true};
}
module.exports={fields,subjectPaths,subjects};
