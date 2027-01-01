/* Public FYNX ecosystem. Availability describes the destination, not a launch claim.
 * Public route and availability copy reviewed: 2026-12-10. Keep names/URLs shared by menu and directory. */
'use strict';
const item = (name, href, description, status) => ({name, href, description, ...(status ? {status} : {})});
const site = (name, href, label, description, status) => ({...item(name, href, description, status), site:label});
module.exports = [
  {id:'data-enterprise',title:'Institutional products',items:[
    item('FYNX Data','https://data.fynxfinanceworld.com/','Compare financial datasets, check feed status and review sources and licensing.','Public catalog'),
    item('FYNX API','/api/','Build a request from an API example, check the required scope and test enabled routes.','Request builder'),
    item('FYNX Enterprise','/enterprise/','Plan API capacity, open your organization console and manage team permissions.','Sign in with FYNX'),
  ]},
  // Every FYNX website in one place. `site` is the address people type, shown under the name; long addresses get a short label.
  {id:'websites',title:'FYNX websites',items:[
    site('FYNX News','/','fynxnews.com','The main FYNX website: market news, research, calculators and your workspace.'),
    {...site('FYNX Trade','https://www.fynxfunded.com/trade/demo','fynxfunded.com/trade','Create a free account on the Trade site and practice with virtual funds in stock contracts, crypto and forex.','Free demo'),keywords:'FYNX Practice Trading simulator'},
    {...site('FYNX Wiki','/wiki','fynxnews.com/wiki','The financial encyclopedia: finance terms in plain language, with formulas, comparisons and country pages.'),keywords:'glossary definitions dictionary'},
    site('FYNX Blog','https://blog.fynxnews.com/','blog.fynxnews.com','Read product updates, company stories and trading routines.'),
    site('Public roadmap','https://roadmap.fynxnews.com/','roadmap.fynxnews.com','Follow what is being built and what comes next.'),
    site('FYNX Mobile tour','https://site.fynxnews.com/','fynxnews.com/iphone','See the screens, features and guides for the iPhone app, with help for people who already have it.','Product tour'),
    site('FYNX Finance World Wallet','/wallet/','fynxfinanceworld.com/wallet','Use free crypto safety tools and join the waitlist. In development. No wallets or real transactions are available yet.','In development'),
    site('Fynx Money','https://elhamamini1.github.io/fynx-finance-world/','Money management for traders','Follow money-management development for traders. Real bank connections are not available.','Early-access waitlist'),
    site('FYNX Docs','https://elhamamini1.github.io/fynx-docs/','Guides and reference','Product documentation and help across FYNX.'),
    site('FYNX Funded','https://www.fynxfunded.com/','fynxfunded.com','FYNX charges fees for simulated trading evaluations on a separate site. New purchases are paused. FYNX Trade is free.','Purchases paused'),
  ]},
  {id:'company',title:'The company',items:[
    item('About FYNX','/about.html','Our story, purpose and the ecosystem we are building.'),
    item('Founder','/founder.html','Why FYNX was founded.'),
    item('Contact & support','/contact.html','Get in touch with the FYNX team.'),
    item('Careers','/careers.html','Open roles, when there are any, and how to introduce yourself.'),
    item('Press','/press.html','Company facts, announcements, the media contact and where to follow us.'),
  ]},
  {id:'support',title:'For customers',items:[
    item('Help Center','/help.html','Answers about accounts, plans, news, data and privacy.'),
    item('Account settings','/account-settings.html','Change your details, photo and sign-in options.'),
    item('What’s new','/updates.html','New pages, tools and changes, newest first.'),
    item('Submit a tip','/submit-a-tip.html','Tell the newsroom what you know, or report a mistake.'),
    item('Connection help','/accessibility.html','Open FYNX on school, work and managed networks.'),
  ]},
  {id:'industry',title:'By industry',items:[
    item('Law & regulation','/news/law.html','Court rulings, new rules and settlements that affect business.'),
    item('Tax','/news/taxes.html','US brackets, deadlines and calculators.'),
    item('Government','/public-finance.html','Compare public debt, budgets and spending.'),
    item('Energy','/markets/energy.html','Oil, gas and fuel prices with energy funds.'),
    item('Real estate','/news/real-estate.html','Housing news, mortgage rates and property calculators.'),
  ]},
  {id:'products',title:'FYNX products',items:[
    {...item('FYNX Terminal','/terminal.html','Free historical demo. Plus includes four Markets panels. Professional includes all desks and the certificate course.','Free demo · Paid desks'),featured:true,desks:['Stocks','Forex','Bonds','Crypto','Funds','Futures','Indices','Economy','Options','Commodities']},
    item('My workspace','/workspace.html','Your account’s saved stories, watchlists, notes and portfolios across devices.'),
    item('Finance World','/home.html','Your workspace for finance, markets and trading research.'),
    item('FYNX Mobile','/apps#iphone','Check iPhone availability, see the mobile feature tour and use the web workspace.','iOS & web'),
    item('Compare financial products','/compare','Compare providers and calculate the cost of your own offers.'),
    item('My briefing','/briefings','Build a personal reading and listening list with market research and learning tools.'),
    item('Advisor guides','/advisor','Prepare for client meetings and print discussion guides.'),
    item('FYNX Pro','/pro.html','Explore advanced tools, membership features and plans.'),
    item('My accounts','/profile/accounts/','Trading account analytics and statement imports. Connections await the account service.','Connections pending'),
  ]},
  {id:'intelligence-research',title:'Market intelligence',items:require('./intelligence-pages.cjs').map(({name,href,description})=>item(name,href,description))},
  {id:'research',title:'Markets & research',items:[
    {...item('Company Intelligence','/company','Look up a US ticker for its chart, news, earnings, insider activity and SEC filings.'),shortcut:'Research a stock'},
    {...item('Stock Ideas','/markets/stock-ideas','Screen companies by profitability, value, growth or dividends. Inspect the rules for every list.'),shortcut:'Screen companies'},
    {...item('Fair Value','/tools/fair-value','Change growth assumptions and compare valuation estimates with a delayed stock price.'),shortcut:'Estimate fair value'},
    {...item('Portfolio Notebook','/research/notebook','Build a personal market brief, test rate scenarios and track your investment theses and forecasts.'),shortcut:'Test a scenario'},
    {...item('Global Risk','/research/global-risk','Check national indicators, rates and global disruptions. Replay market moves after a Fed decision.'),shortcut:'Explore global risk'},
    {...item('Crypto Desk','/crypto','Review Bitcoin on-chain measures, market cycles, ETF holdings and futures funding.'),shortcut:'Study crypto'},
    item('Macro Desk','/macro-desk','Compare central bank decisions, government bond yields and currencies.'),
    item('Market Studies','/research/studies','Review historical moves around economic events, compare markets and test allocations.'),
    item('Technical Ratings','/markets/technical-ratings','Compare trend and momentum readings across stocks, indexes, commodities and crypto.'),
    item('Edge Radar','/edge-radar/','Market regimes, positioning and strategy fits across 17 markets, with dated source evidence.','Daily research'),
    item('Quant Analyst','/quant-analyst.html','Backtest strategies on recorded market history, compare portfolios and run Monte Carlo simulations.','Historical research'),
    item('Research Desk','/tools/research-desk.html','Open the collection of market research tools.'),
    {...item('Market heatmap','/tools/research-heatmap.html','Compare attributed market changes in equal-size tiles, with quote dates and provider limits.'),keywords:'Cross-market strength heatmap'},
    item('Economic calendar','/tools/economic-calendar.html','Review upcoming releases and economic events.'),
    item('Market hours & holidays','/tools/market-hours.html','Check trading sessions and exchange schedules.'),
    item('Market data','/markets/stocks.html','Delayed prices for stocks, indexes, futures, bonds, currencies, commodities, sectors and ETFs.'),
    item('Symbol news','/tools/symbol-news.html','Find reporting related to a market symbol.'),
    item('Return correlation','/tools/correlation.html','Compare how return series move together.'),
  ]},
  {id:'tools',title:'Trading & finance tools',items:[
    item('All calculators & tools','/calculator.html','Browse the full collection of calculators and trading tools.'),
    item('Trading Journal','/journal.html','Record trades, realized results and review notes. A free account saves and syncs supported journal records.','Free account'),
    item('Position size','/tools/position-size.html','Calculate a position from your risk budget.'),
    item('Margin & leverage','/tools/margin.html','Estimate margin from your own contract inputs.'),
    item('Pip value','/tools/pip.html','Understand the value of a price movement.'),
    item('Risk / reward','/tools/risk-reward.html','Compare potential gains with planned risk.'),
    item('ATR stop distance','/tools/atr-stop.html','Plan stop distance using volatility assumptions.'),
    item('Crypto profit & loss','/tools/crypto.html','Estimate a crypto trade’s profit, loss and fees.'),
    {...item('Stock position size','/tools/stock.html','Plan share quantity and capital at risk.'),keywords:'Stock trade risk profit loss'},
    item('Options payoff','/tools/options.html','Explore option payoff assumptions.'),
    item('Compound growth','/tools/compound.html','Calculate growth over time using your assumptions.'),
    item('Currency conversion','/tools/currency.html','Check conversion arithmetic with a rate you enter. Fixed examples are not current executable quotes.'),
    item('Fibonacci levels','/tools/fibonacci.html','Calculate retracement and extension levels.'),
    item('Break-even price','/tools/breakeven.html','Estimate the price needed to cover costs.'),
    item('Debt payoff','/tools/debt-payoff.html','Compare repayment plans from your inputs.'),
  ]},
  {id:'intelligence',title:'Advanced workspaces',items:Object.entries(require('../assets/js/pro-catalog.js')).map(([key,[name,tier,description,href]])=>item(name,key==='valuation'?'/pro?tool=valuation#workbench':href,description,tier+' plan'))},
  {id:'media',title:'News & learning',items:[
    item('FYNX Newsroom','/news.html','Browse attributed reporting and market context.'),
    item('FYNX Originals','/originals.html','Research, briefs and studies made by FYNX.'),
    item('Events and Q&A','/events.html','Market events coming up, live coverage and how to ask a question.'),
    item('Your News','/news/your-news.html','Follow topics and return to your reading history.'),
    item('Learning center','/learn.html','Study markets with lessons, glossaries and quizzes.'),
    item('Risk management','/risk-management.html','Build a considered approach to trading risk.'),
    item('Trading psychology','/trading-psychology.html','Explore the habits behind trading decisions.'),
  ]},
  {id:'business',title:'Developers & business',items:[
    item('FYNX Widgets','/tools/widgets','Choose a theme and currency, then embed a compound growth or position size calculator on your website.'),
    item('Risk API','/api/risk.html','Forex position sizing and risk calculations using caller-supplied contract metadata.','Developer beta'),
    item('Indicators & Screening API','/api/indicators.html','Technical indicators and screens calculated from the price series you supply.','Developer beta'),
    item('Market Hours & Holidays API','/api/markets.html','Supported exchange schedules, holiday coverage and indicative forex sessions.','Developer beta'),
    item('Portfolio Analytics API','/api/portfolio.html','Performance, drawdown and exposure from your supplied trades, equity and positions.','Developer beta'),
    item('Prop Firm Rules API','/api/prop-firm.html','Versioned rule evaluation from submitted account events; not payout approval.','Developer beta'),
    item('API documentation','/api/docs.html','Read endpoint documentation and integration guidance.'),
    item('Advertising & partnerships','/contact.html?topic=partnerships','Contact FYNX about business, sponsorship and advertising inquiries.'),
  ]},
];

// Reuse the resource index so a new calculator cannot silently fall out of
// the product search. Retain the shorter, curated entries where available.
const existing = new Set(module.exports.flatMap(group=>group.items.map(x=>x.href.replace(/\.html$/, ''))));
const {nameFor} = require('../assets/js/public-sections.js');
// Where the page name alone would be unclear here, or repeats another entry.
const shortNames = {
  '/tools/interest-rates':'Central Bank Rates', '/tools/research-score':'FYNX Research Score',
  '/tools/financial-research-assistant':'Research Assistant', '/tools/recent-topics-discussed':'Research Topics',
  '/tools/calendar-alerts':'Event Reminders', '/tools/forex':'Forex Calculators', '/tools/trading-journal':'Sample Journal Entry',
  '/tools/economic-indicators-heatmap':'GDP, Inflation & Jobs', '/tools/retirement':'Retirement Calculator',
  '/tools/cme-professional-checker':'CME Data Checker', '/tools/performance-analytics':'Performance & Risk',
  '/tools/defi-calculator':'Impermanent Loss', '/tools/trade-finance-calculator':'Letters of Credit',
  '/tools/insurance-and-pension-math':'Insurance & Pension Math'
};
const additions = require('../assets/resource-index.json')
  .filter(row=>row.url.startsWith('/tools/') && !existing.has(row.url))
  // Search titles are whole sentences. The directory uses the site's short page names, and the full title still matches in search.
  .map(row=>({...item(shortNames[row.url]||nameFor(row.url),row.url,row.description),keywords:row.title}));
additions.push(
  item('Trade Coach','/trade-coach','Review decisions and practice with the coaching tools.'),
  item('Community vote','/home#heVoteTitle','Open the community poll in your workspace.'),
  item('Calendar','/calendar','Browse dated economic releases.'),
  item('FYNX TV','/video','Open the television desk and video search.'),
  item('Audio and podcasts','/audio','Explore audio reporting and podcasts.'),
  item('All news desks','/topics','Browse the topic directory.'),
  item('Finance Map','/finance-map','Explore the financial system by topic.'),
  item('Saved tools and lessons','/explore','Search the library and save frequent tools to your workspace.'),
  item('FYNX Intelligence','/intelligence/','Read dated market comparisons and check the original reports.')
);
module.exports.push({id:'more-tools',title:'More tools & desks',items:additions});
