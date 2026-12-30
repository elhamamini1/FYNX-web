/* Company and Explore pages: Help Center, tips, events, graphics, explainers, originals, careers, press, updates,
 * lists, all topics, apps and member benefits.
 * Facts only. Do not add an event, a job, a phone number, an office or a social account that does not exist.
 * Built by scripts/build-company-pages.cjs. */
'use strict';
const MAIL = 'fynxteam5@gmail.com';
const mail = (subject, label = MAIL) => `<a href="mailto:${MAIL}?subject=${encodeURIComponent(subject)}">${label}</a>`;
const card = ([title, href, text, tag]) => `<li><a href="${href}"${/^https:/.test(href) ? ' target="_blank" rel="noopener"' : ''}><strong>${title}</strong>${tag ? `<em>${tag}</em>` : ''}<span>${text}</span></a></li>`;
const cards = list => `<ul class="cp-cards">${list.map(card).join('')}</ul>`;
const section = (title, body, id) => `<section class="cp-section"${id ? ` id="${id}"` : ''}><h2>${title}</h2>${body}</section>`;
const faq = list => list.map(([q, a]) => `<details class="cp-faq"><summary>${q}</summary><p>${a}</p></details>`).join('');

const classroom = `<section class="cp-section" id="classroom" aria-labelledby="school-assignment">
  <h2 id="school-assignment">What happens to a $10,000 portfolio?</h2>
  <div class="cp-two">
    <div>
      <p>Start with two fictional stocks and $2,000 in cash. Calculate each stock’s new value, then add the unchanged cash. Ignore fees, dividends and interest.</p>
      <form id="class-portfolio" class="cp-form" autocomplete="off" hidden>
        <label for="class-mix">Starting positions</label>
        <select id="class-mix">
          <option value="4000">A $4,000 · B $4,000</option>
          <option value="6000">A $6,000 · B $2,000</option>
          <option value="2000">A $2,000 · B $6,000</option>
        </select>
        <label for="class-move">One-day price changes</label>
        <select id="class-move">
          <option value="10,-5">A rises 10% · B falls 5%</option>
          <option value="-15,5">A falls 15% · B rises 5%</option>
          <option value="-10,-10">Both fall 10%</option>
          <option value="5,-5">A rises 5% · B falls 5%</option>
        </select>
        <label for="class-first">Ending value of stock A (USD)</label>
        <input id="class-first" type="number" min="0" step="1" required inputmode="numeric">
        <label for="class-total">Ending portfolio including cash (USD)</label>
        <input id="class-total" type="number" min="0" step="1" required inputmode="numeric">
        <button type="submit" class="md-primary">Check answers</button>
        <button type="reset">Reset</button>
        <p id="class-feedback" role="status" aria-live="polite" aria-atomic="true"></p>
        <small>Practice only. This exercise checks answers in your browser without saving or sending them.</small>
      </form>
      <noscript>Try this on paper. Start with $4,000 in A and $4,000 in B. A rises 10% while B falls 5%. What is A worth now? What is the portfolio worth including cash?</noscript>
    </div>
    <div>
      <h3>Class assignment · 20 minutes</h3>
      <ol class="cp-list">
        <li>Keep the price changes fixed. Try two different starting positions and explain why the results differ or stay the same.</li>
        <li>Choose two US stocks in <a href="/paper-trading">Paper Trading</a>. Use only $10,000 of the simulator’s $100,000. Record the quantity and delayed price of each simulated purchase.</li>
        <li>Enter the same positions in the <a href="/research/notebook#classroom">Portfolio Notebook</a>. Note any unspent cash separately. Test a rate increase and a cut of 50 basis points each.</li>
        <li>Give one reason for each choice using a <a href="/company">company filing</a>. Explain what evidence would change your mind. Download the notebook before leaving.</li>
      </ol>
      <details class="cp-faq"><summary>Teacher rubric · 5 points</summary>
        <p>Give one point each for the calculation for A, the total including cash, the comparison between allocations, a simulated purchase record within budget, and a filing-backed explanation of the two rate scenarios. Grade reasoning independently of gains or losses.</p>
      </details>
    </div>
  </div>
</section>
<script src="/assets/js/school-portfolio.js?v=20261226-classroom-1" defer></script>
`;

const HELP = [
  ['Account and sign-in', 'account', [
    ['Do I need an account?', 'No. News, calculators, market pages and lessons work without one. A free account keeps your journal, saved tools and watchlists in sync across devices.'],
    ['I forgot my password', 'Open <a href="/auth/forgot">Reset your password</a> and enter your email. If nothing arrives in a few minutes, check the spam folder. If you joined with Google or Apple, use that button instead: there is no FYNX password to reset.'],
    ['How do I see where I am signed in?', 'Open <a href="/security">Security</a>. It lists your active sessions and sign-in options.'],
    ['How do I change my name, photo or email settings?', 'Open <a href="/account-settings">Account settings</a> for your details and <a href="/preferences">Preferences</a> for emails and display.'],
    ['How do I delete my account?', 'Open your <a href="/profile">profile</a> and choose to delete the account, or email us from the address you signed up with. Export your journal first if you want to keep it.']]],
  ['Plans and billing', 'billing', [
    ['What is free and what is paid?', 'Most tools are free. Some advanced tools have a daily allowance. The <a href="/pro">plans page</a> lists every limit and price.'],
    ['How do I cancel?', 'If you paid on the website, open Manage subscription in your <a href="/profile">profile</a>. Paid access continues until the end of the period you paid for.'],
    ['I subscribed in the iPhone app', 'Apple bills app subscriptions. Cancel or ask for a refund in your Apple ID settings. A website membership and an app subscription are separate purchases.'],
    ['Can I get a refund?', `Refunds are decided case by case. Write to ${mail('Refund request')} with your account email and the reason. Your legal rights are not affected.`]]],
  ['News', 'news', [
    ['Where do the stories come from?', 'FYNX lists headlines from publishers and links to them. Each story names its source and date. <a href="/intelligence/method">How FYNX Intelligence is made</a> explains the briefs.'],
    ['How do I follow a subject?', 'Open <a href="/news/your-news">Your News</a> and choose topics. You can also press Follow on a section page.'],
    ['How do I search?', 'Use the search box at the top of any page. Type a subject, a company or a tool, then choose a result or press Enter.'],
    ['I found a mistake', `Tell us which page and what is wrong: ${mail('Correction')}. <a href="/intelligence/method#m5">How corrections work</a>.`]]],
  ['Market data', 'data', [
    ['Are the prices live?', 'Most are delayed. Every page shows the source and the time of its quotes. Do not use them to place a trade.'],
    ['Why is a price missing or old?', 'Markets close for nights, weekends and holidays, and a source can fail. FYNX shows the last checked price with its time instead of guessing. See <a href="/tools/market-hours">market hours</a> and <a href="/tools/market-holidays">holidays</a>.'],
    ['Where does the data come from?', '<a href="/data-sources">Data sources</a> lists every provider and its limits.']]],
  ['Tools, journal and Terminal', 'tools', [
    ['Where is my saved work?', 'Without an account it stays in this browser. Clearing the browser deletes it. Signed in, supported records sync to your account.'],
    ['How do I add a trade?', 'Open the <a href="/journal">Trading Journal</a> and choose Quick Add.'],
    ['Can FYNX place trades for me?', 'No. Connected accounts are read-only. Never give FYNX, or anyone, your master trading password.'],
    ['How do I try FYNX Terminal?', 'Open the <a href="/terminal?demo=1">free historical demo</a>. Guests enter an email for this tab. Free and Essential include the demo only. Plus includes the Markets desk with four panels. Professional unlocks all desks and the 36-lesson certificate course. <a href="/pro#plans">Compare access</a>.']]],
  ['Privacy and problems', 'privacy', [
    ['How do I change my cookie choices?', 'Open <a href="/cookie-policy#cookie-settings">Cookie settings</a>. The link is also at the bottom of every page.'],
    ['Do you sell my personal information?', 'No. <a href="/privacy#do-not-sell">Read how to limit its use</a>.'],
    ['A page does not load', 'Reload it, then try another browser or network. School and work networks can block market feeds. <a href="/accessibility">Connection help</a> has a version that needs less.']]]
];

const EXPLAIN = [
  ['The economy', [
    ['What is inflation?', 'The rate at which prices rise overall. If inflation is 3%, a basket of goods that cost $100 a year ago costs about $103 now. Falling inflation means prices rise more slowly, not that they fall.', '/markets/economic-data', 'US price data'],
    ['What does a central bank do?', 'It sets the short-term interest rate, watches prices and jobs, and supports the banking system. In the United States it is the Federal Reserve.', '/finance-map/central-banks', 'Central banks'],
    ['What is GDP?', 'The value of everything a country produces in a period. It is usually reported after removing inflation, so growth means more output, not only higher prices.', '/finance-map/economic-growth', 'Economic growth'],
    ['Why does the jobs report move markets?', 'More jobs and higher pay can mean stronger spending and higher inflation, so investors change what they expect from interest rates.', '/finance-map/employment', 'Employment']]],
  ['Markets', [
    ['What is a bond?', 'A loan you can buy and sell. The borrower pays interest and returns the money on a set date. When market rates rise, the price of an existing bond falls.', '/finance-map/bonds', 'Bonds'],
    ['What is an ETF?', 'A fund that holds many investments and trades like a share. It charges a small yearly fee.', '/finance-map/etf', 'ETFs'],
    ['What is short selling?', 'Borrowing shares, selling them and hoping to buy them back for less. If the price rises instead, the loss has no fixed limit.', '/finance-map/long-short', 'Long and short positions'],
    ['What are derivatives?', 'Contracts whose value depends on something else, such as a stock, a rate or a barrel of oil. Futures and options are the best known.', '/finance-map/derivatives', 'Derivatives']]],
  ['Companies and deals', [
    ['What is an IPO?', 'The first sale of a company’s shares to the public. The company raises money, and early owners get a market where they can sell.', '/finance-map/equity-capital-markets', 'Raising money from shares'],
    ['What is private equity?', 'Funds that buy whole companies, often with borrowed money, change them and sell them years later. Investors’ money is locked in for a long time.', '/finance-map/private-equity', 'Private equity'],
    ['What is a merger?', 'Two companies becoming one. In an acquisition, one buys the other. Shareholders and often regulators must agree.', '/finance-map/mergers-and-acquisitions', 'Mergers and acquisitions'],
    ['What is cash flow?', 'Money that really came in and went out. A company can report a profit and still run out of cash if customers have not paid yet.', '/finance-map/cash-flow-analysis', 'Cash flow']]],
  ['Your money', [
    ['How does compound interest work?', 'You earn interest on earlier interest. At 5% a year, $1,000 becomes about $1,629 after ten years without adding anything. Debt grows the same way.', '/tools/compound', 'Compound growth calculator'],
    ['What is a credit score?', 'A number lenders use to guess how likely you are to repay. Paying on time and using a small part of your limits help most.', '/finance-map/credit-score', 'Credit score'],
    ['What is diversification?', 'Spreading money over things that do not all fall together. It lowers the damage from one bad choice. It does not remove the risk of a falling market.', '/finance-map/diversification', 'Diversification'],
    ['How big should an emergency fund be?', 'Many planners suggest three to six months of essential costs, kept where you can reach it quickly.', '/finance-map/emergency-fund', 'Emergency fund']]]
];

const UPDATES = [
  ['December 26, 2026', 'Nine new investing tools', 'Ready-made stock screens, fair value for any US stock, dividend records, what famous funds bought, an IPO watch, market valuation gauges, a portfolio checkup, and Social Security and required withdrawal calculators.', '/markets/stock-ideas', 'Open Stock Ideas'],
  ['December 26, 2026', 'Crypto Desk', 'Bitcoin on-chain charts, a cycle heatmap, large holders, funding rates, a liquidation map, company treasuries, crypto ETFs, a mining calculator and your own board.', '/crypto', 'Open the Crypto Desk'],
  ['December 26, 2026', 'Market signals: ratings, levels, options activity and more', 'Nine new pages: technical ratings for about 670 markets, support and resistance zones, chart replay, options activity and gamma, seasonality, market ratios, currency strength, crypto sectors and a crypto what-if calculator.', '/markets/technical-ratings', 'See the technical ratings'],
  ['December 25, 2026', 'World markets, law, sustainability and more', 'New news sections for Asian, European and emerging markets, law, energy, chips, careers and sport, plus a Chart of the Week and a page for schools.', '/chart-of-the-week', 'See the Chart of the Week'],
  ['December 25, 2026', 'More sections, lists and a daily crossword', 'New news sections, company lists by size and country, every topic from A to Z, and a crossword about money.', '/topics', 'See all topics'],
  ['December 25, 2026', 'New sections, market pages and search', 'Nine market data pages, new Markets and Work &amp; Life sections, this page, a Help Center, topic buttons in search and a clearer cookie notice.', '/markets/stocks', 'See market prices'],
  ['December 25, 2026', 'Local and country news', 'A page for every US state and for countries and regions around the world, with headlines, videos and weather.', '/news/local-news', 'Choose your state'],
  ['December 25, 2026', 'FYNX Trade in every menu', 'The free practice account for forex, stocks, gold and crypto is listed on every FYNX platform. Demo money has no value.', 'https://www.fynxfunded.com/trade/demo', 'Open FYNX Practice Trading'],
  ['December 24, 2026', 'FYNX Institutional Research', 'Six regular reports, from the Morning Note to the Monthly Global Strategy, with a source for every number.', '/research', 'Open research'],
  ['December 24, 2026', 'Personal, corporate and public finance tools', 'Budgets, net worth, debt plans, company valuation, bank comparison and more. Most tables download as a spreadsheet file.', '/personal-finance', 'Open the money tools'],
  ['December 24, 2026', 'FYNX Finance Map', 'All of finance on one page, with a page for each of 691 subjects.', '/finance-map', 'Open the map'],
  ['December 23, 2026', 'Terminal: LIVE and FLOOR desks', 'Two new desks in FYNX Terminal, and a faster, steadier screen.', '/terminal', 'Open FYNX Terminal'],
  ['December 23, 2026', 'Google and Apple sign-in', 'Signing in with Google or Apple stays in the same window.', '/auth/login', 'Sign in'],
  ['December 17, 2026', 'FYNX Enterprise', 'Organizations, roles, quotas and an audit log for teams.', '/enterprise/', 'About FYNX Enterprise']
];

/* Company lists: every link opens the live ranking with that view already chosen (assets/js/desk/equities.js). */
const rank = (title, query, text) => [title, '/markets/rankings?' + query, text];
const LISTS = [
  ['Stock lists and funds', 'screens', 'Compare like periods and check the date and sample behind each list.', [
    ['Stock lists', '/markets/stock-lists', 'Compare leaders, new listings and changes in momentum.'],
    ['Top 25 mutual funds', '/markets/funds#mutual-top', 'Rank funds by reported net assets.'],
    ['Top 25 ETFs', '/markets/funds#etf-top', 'See which covered ETFs moved most.'],
    ['Magnificent Seven', '/markets/stock-lists?list=seven', 'Check performance across the seven companies.'],
    ['AI stocks', '/screener?theme=ai', 'Look at the companies in the AI screen.'],
    ['Options expirations', '/markets/options-calendar', 'Check dates before comparing contracts.']]],
  ['The largest companies', 'largest', 'US-listed companies, including foreign ones that trade in New York. Each company counts once.', [
    rank('Largest by market value', 'by=cap', 'What investors say the company is worth today.'), rank('Largest by revenue', 'by=revenue', 'Yearly sales, from company filings.'),
    rank('Most profitable', 'by=income', 'Yearly net income, from company filings.'), rank('Most debt', 'by=debt', 'Long-term borrowing. Banks are high by nature.'),
    rank('Most owners’ equity', 'by=equity', 'What is left after debts are taken from assets.'), ['Search with your own rules', '/screener', 'Filter by size, growth, margin, yield and more.']]],
  ['By industry', 'industry', 'The same ranking, one industry at a time.', [
    rank('Technology', 'by=cap&sector=Technology', 'Software, chips and hardware.'), rank('Finance', 'by=cap&sector=Finance', 'Banks, insurers and investment firms.'), rank('Health care', 'by=cap&sector=Health%20Care', 'Drug makers, devices and insurers.'),
    rank('Energy', 'by=cap&sector=Energy', 'Oil, gas and equipment.'), rank('Industrials', 'by=cap&sector=Industrials', 'Machines, aircraft and transport.'), rank('Every industry', 'by=cap&group=sector', 'Totals and the leader of each.')]],
  ['By country', 'country', 'Foreign companies that also trade in the United States.', [
    rank('China', 'by=cap&country=China', 'Chinese companies listed in New York.'), rank('Canada', 'by=cap&country=Canada', 'Banks, energy, mining and technology.'), rank('United Kingdom', 'by=cap&country=United%20Kingdom', 'British companies listed in New York.'),
    rank('Singapore', 'by=cap&country=Singapore', 'Including large online platforms in Southeast Asia.'), rank('Japan', 'by=cap&country=Japan', 'Japanese companies listed in New York.'), rank('Every country', 'by=cap&group=country', 'Totals and the leader of each.')]],
  ['On their home exchanges', 'home', 'Companies on their local stock exchange, in local currency. Prices come from TradingView.', [
    rank('Germany', 'market=germany', 'Listed in euros.'), rank('Italy', 'market=italy', 'Listed in euros.'), rank('Switzerland', 'market=switzerland', 'Listed in Swiss francs.'), rank('China', 'market=china', 'Listed in yuan.'),
    rank('India', 'market=india', 'Listed in rupees.'), rank('Indonesia', 'market=indonesia', 'Listed in rupiah.'), rank('Vietnam', 'market=vietnam', 'Listed in dong.'), rank('Taiwan', 'market=taiwan', 'Listed in Taiwan dollars.'), rank('Canada', 'market=canada', 'Listed in Canadian dollars.')]],
  ['Latin American markets', 'latin-america', 'Local share prices use different currencies. Compare changes over matching sessions and check the exchange rate separately.', [
    rank('Brazil', 'market=brazil', 'Brazilian real'), rank('Mexico', 'market=mexico', 'Mexican peso'),
    rank('Chile', 'market=chile', 'Chilean peso'), rank('Colombia', 'market=colombia', 'Colombian peso'),
    rank('Argentina', 'market=argentina', 'Argentine peso'), ['Regional news', '/news/region-latin-america', 'Reporting from across Latin America.']]],
  ['Middle East markets', 'middle-east', 'Explore available exchange listings alongside energy prices and regional news. The two markets below cover only part of the region.', [
    rank('United Arab Emirates', 'market=uae', 'UAE dirham'), rank('Türkiye', 'market=turkey', 'Turkish lira'),
    ['Regional news', '/news/region-middle-east', 'Reporting from across the Middle East.'],
    ['Energy prices', '/markets/energy', 'Check oil and gas benchmarks.'],
    ['Exchange rates', '/markets/exchange-rates', 'Compare available currency pairs.']]],
  ['Markets, funds and banks', 'more', 'Other lists on FYNX.', [
    ['Trending stocks', '/markets/trending', 'The most traded shares, gainers and losers.'], ['ETFs', '/markets/etfs', 'Large funds and how they moved.'], ['Compare banks', '/financial-system/bank-comparison', 'Size, capital and profit of US banks.'],
    ['Compare governments', '/public-finance', 'Debt, revenue and deficits by country.'], ['Insider trades', '/insiders', 'Purchases and sales by company insiders.'],
    ['Billionaires', '/billionaires/', 'Compare net worth estimates and the businesses behind large fortunes.'], ['Billionaire news', '/news/billionaires', 'News about the largest fortunes.']]]
];

/* The menu is deliberately shorter than the full library. Keep the menu labels for
 * shared entries and include public tools that have no slot in the masthead. */
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function topics() {
  const {groups} = require('../assets/js/public-sections.js'), destinations = new Map(), letters = new Map(), clean = t => t.replace(/^(?:FYNX|The) /, '');
  // Curated names for workspaces outside the tool folders. Use the public
  // resource index as the allowlist, never the signed-in parts of Products.
  const hubs = new Map([
    ['/edge-radar/', 'Edge Radar'], ['/quant-analyst', 'Quant Analyst'], ['/calculator', 'Calculators & tools'],
    ['/terminal', 'FYNX Terminal'], ['/macro-desk', 'Macro Desk'], ['/markets/', 'Markets directory'],
    ['/learn', 'Learning center'], ['/trading-psychology', 'Trading psychology'], ['/risk-management', 'Risk management'],
    ['/api/', 'FYNX API'], ['/explore', 'Explore tools & lessons']
  ]);
  const tools = require('../assets/resource-index.json')
    .filter(e => hubs.has(e.url) || (/^\/(?:tools|personal-finance|corporate-finance|public-finance|financial-system|crypto|markets|research)\/[a-z0-9-]+$/.test(e.url) && e.url !== '/research/my-note'))
    .map(e => [hubs.get(e.url) || e.title, e.url, e.category, hubs.has(e.url) ? [e.title, e.keywords].join(' ').trim() : e.keywords]);
  // The menu and resource index may spell the same directory with and without
  // a trailing slash. Keep the menu link and retain the hub's search aliases.
  const menu = groups.flatMap(g => g.entries.map(e => [e.label, e.path, g.title, e.keywords]));
  for (const row of menu.concat(tools)) {
    const path = row[1].replace(/(.)\/$/, '$1');
    if (path === '/' || path === '/topics') continue;
    const prior = destinations.get(path);
    if (!prior) destinations.set(path, row);
    else if (hubs.has(row[1])) prior[3] = [prior[3], row[0], row[3]].filter(Boolean).join(' ');
  }
  const rows = [...destinations.values()].sort((a, b) => clean(a[0]).localeCompare(clean(b[0]), 'en'));
  for (const row of rows) { const c = clean(row[0])[0].toUpperCase(), key = /[A-Z]/.test(c) ? c : '0–9'; if (!letters.has(key)) letters.set(key, []); letters.get(key).push(row); }
  const id = k => 'az-' + (k === '0–9' ? 'number' : k.toLowerCase());
  return `<div class="cp-search"><label for="cp-topic">Find a topic, place or tool</label><input id="cp-topic" type="search" placeholder="Try “crypto”, “Texas” or “debt”" autocomplete="off"><p id="cp-topic-count" role="status"></p></div><nav class="cp-jump cp-letters" aria-label="Letters">${[...letters.keys()].map(k => `<a href="#${id(k)}">${k}</a>`).join('')}</nav><div id="cp-topic-list">${[...letters].map(([k, list]) => section(k, `<ul class="cp-az">${list.map(([t, p, g, terms]) => `<li${terms ? ` data-keywords="${esc(terms).replace(/"/g, '&quot;')}"` : ''}><a href="${p}">${esc(t)}</a> <small>${esc(g)}</small></li>`).join('')}</ul>`, id(k))).join('')}</div>`;
}

/* The list of charts lives in assets/js/company-pages.js. Print it, so the page says what it covers before the figures load. */
function chartGuide() {
  const code = require('node:fs').readFileSync(require('node:path').join(__dirname, '../assets/js/company-pages.js'), 'utf8').split('const CHARTS = [')[1].split('\n  ];')[0];
  const charts = [...code.matchAll(/\['([A-Z0-9]+)', '([^']+)', '([^']+)', '([^']+)', '([^']+)'\]/g)]; if (charts.length < 20) throw Error('Chart list not found');
  return `<div class="cp-chart-guide">${charts.map(([, id, title, text, href, label]) => `<h3><a href="/chart-of-the-week?chart=${id}">${esc(title)}</a></h3><p>${esc(text)} <a href="${href}">${esc(label)}</a></p>`).join('')}</div>`;
}

const contact = section('Contact', `<p>Write to us by email.</p><ul class="cp-list"><li><strong>Help and accounts:</strong> ${mail('Help')}</li><li><strong>Press:</strong> ${mail('Press request')}</li><li><strong>Partnerships and advertising:</strong> ${mail('Partnership')}</li></ul><p>Never send passwords, card numbers or trading credentials.</p>`, 'contact');

module.exports = [
  {key: 'help', h1: 'Help Center', name: 'Help Center for Accounts, Billing and Market Data', description: 'Answers about FYNX accounts, plans, cancelling, news sources, market data, saved work and privacy, and how to reach us.', keywords: 'help support customer service faq contact cancel refund password',
    lead: 'Find an answer, or write to us.', body: `${section('Official FYNX destinations', '<p>FYNX Finance World is operated by Elham Amini in Idaho, USA. <a href="/terms">Website terms</a> · <a href="/home">Back to the workspace</a>.</p>'+cards([
      ['News and research','/news','fynxnews.com · Source-linked reporting and research.'],
      ['iPhone and web','/apps#iphone','Check availability and get help for existing installations.'],
      ['Plans and billing','/help#billing','Manage web renewals through your profile. Apple handles purchases made in the app.'],
      ['FYNX Funded','https://www.fynxfunded.com/','Separate evaluation site. Simulated accounts. Purchases paused.'],
      ['Developer docs','https://www.fynxfinanceworld.com/api/docs','Opens the business site. Check each endpoint and required scope.'],
      ['Enterprise','https://www.fynxfinanceworld.com/enterprise/','Organization tools on the business site.'],
      ['FYNX Data','https://data.fynxfinanceworld.com/','Separate dataset catalog with source and licensing details.'],
      ['Product journal','https://blog.fynxnews.com/','Company blog on a separate site.'],
      ['Roadmap','https://roadmap.fynxnews.com/','Separate site with milestones and long-term plans.']
    ])+'<p><a href="/contact">Contact support</a> · <a href="/intelligence/method#m5">Correction process</a> · '+mail('Correction','Submit a correction')+' · '+mail('Possible impersonation','Report suspected impersonation')+'. Include the public URL and date. Leave out passwords, codes and payment details.</p>', 'official')}<div class="cp-search"><label for="cp-help">Search help</label><input id="cp-help" type="search" placeholder="Try “cancel” or “password”" autocomplete="off"><p id="cp-help-count" role="status"></p></div><nav class="cp-jump" aria-label="Help subjects">${HELP.map(([t, id]) => `<a href="#${id}">${t}</a>`).join('')}</nav><div id="cp-help-list">${HELP.map(([t, id, list]) => section(t, faq(list), id)).join('')}</div>${contact}`},
  {key: 'submit-a-tip', h1: 'Submit a tip', name: 'Submit a News Tip or Correction', description: 'Send FYNX a news tip, a document reference or a correction by email. Read what to include and what to leave out.', keywords: 'news tip correction report whistleblower contact newsroom',
    lead: 'Do you know something our readers should know? Tell us what happened and how you know.', body: `<div class="cp-two"><form id="cp-tip" class="cp-form" novalidate><label for="tip-topic">What is it about?</label><select id="tip-topic"><option>Companies and deals</option><option>Markets</option><option>Banks and finance</option><option>Government and policy</option><option>Technology</option><option>A mistake on FYNX</option><option>Something else</option></select><label for="tip-text">What happened, and how do you know?</label><textarea id="tip-text" rows="8" maxlength="4000" required aria-describedby="tip-error"></textarea><p id="tip-error" role="alert"></p><label for="tip-link">A link, if there is one</label><input id="tip-link" type="url" maxlength="500" placeholder="https://"><button type="submit" class="md-primary">Open in my email app</button> <button type="button" id="tip-copy">Copy the text</button><p id="tip-status" role="status"></p><p class="md-meta">This page sends nothing by itself. Your email app opens with the text, and you decide whether to send it to ${MAIL}.</p></form>
<div><h2>Before you write</h2><ul class="cp-list"><li><strong>Be exact.</strong> Give names, dates, places and where the information comes from.</li><li><strong>Email is not anonymous.</strong> Your address and your provider can identify you. If you could be harmed, do not use a work device or a work account, and get legal advice first.</li><li><strong>Leave out</strong> passwords, account numbers and other people’s private details.</li><li><strong>No tips about trades.</strong> Do not send inside information. Using it, or passing it on, can be illegal.</li></ul><h2>What happens next</h2><p>We may write back to check details. Not every tip becomes a story, and we cannot answer all of them.</p></div></div>`},
  {key: 'events', h1: 'Events and Q&amp;A', name: 'Market events this week, live coverage and questions', description: 'Economic releases, central bank decisions and company reports coming up, live finance video, and how to send FYNX a question.', keywords: 'live events q&a questions subscriber events calendar live tv this week',
    lead: 'What happens next in the markets, where to watch it, and how to ask us about it.', body: `<section class="cp-section" id="seminars"><h2>Educational sessions</h2><label>Schedule <select id="seminar-filter"><option value="future">Upcoming</option><option value="past">Archive</option></select></label><div id="seminar-list" role="status"></div><p><a href="/learn/paths#modeling">On-demand modeling sessions</a></p><script defer src="/assets/js/teaching.js"></script></section>${section('Coming up', '<p class="md-meta" id="cp-events-status" role="status">Loading the calendar…</p><ol id="cp-events" class="cp-events"></ol><p><a href="/calendar">Full economic calendar</a> · <a href="/earnings">Earnings calendar</a> · <a href="/tools/calendar-alerts">Set a reminder</a></p>', 'coming-up')}${section('Watch live', cards([['Live TV', '/video#live', 'Live finance channels from their own YouTube streams.'], ['Recorded broadcasts', '/video#broadcasts', 'Watch earlier programs again.'], ['Interviews', '/video#interviews', 'Conversations with people who run companies and markets.'], ['Podcasts', '/audio#podcasts', 'Listen to finance shows, with their dates and lengths.']]), 'watch')}${section('Questions and answers', `<p>FYNX has no live Q&amp;A session or members’ event planned right now. When there is one, it will be listed here with its date and time.</p><p>You can ask at any time. Send your question to ${mail('Question for FYNX')}, or put it to <a href="/tools/financial-research-assistant">FYNX AI</a> for an answer from public market data. Neither gives personal investment advice.</p>`, 'questions')}`},
  {key: 'graphics', h1: 'Graphics', name: 'Market graphics: charts, maps and heat maps', description: 'See markets and the economy as pictures: sector bars, heat maps, a world monitor, the yield curve, correlations and the Finance Map.', keywords: 'graphics charts maps heatmap visual data visualization',
    lead: 'Markets and the economy, drawn from dated data.', body: `${section('Sectors on the latest trading day', '<div id="cp-sectors" class="cp-bars"><p role="status">Loading…</p></div><p class="md-meta">Change in the 11 S&amp;P 500 sector funds. <a href="/markets/sectors">Prices and longer periods</a></p>')}${section('This year so far', '<div id="cp-year" class="cp-bars"><p role="status">Loading…</p></div><p class="md-meta">Price change since the last close of the previous year, in each market’s own currency. Dividends are not included.</p>')}${section('More to explore', cards([['Chart of the Week', '/chart-of-the-week', 'One chart about the economy, explained.'], ['World Monitor', '/world', 'Growth, prices and rates by country.'], ['Finance Map', '/finance-map', 'All of finance on one page, from banks to derivatives.'], ['Sector heat map', '/markets/breadth', 'Which large companies rose or fell, by sector.'], ['Economic heat map', '/tools/economic-indicators-heatmap', 'Indicators side by side.'], ['Yield curve', '/markets/rates-bonds', 'US Treasury yields from three months to 30 years.'], ['Correlation', '/tools/correlation', 'Which markets move together.'], ['Trader positions', '/markets/cot', 'How large traders are positioned in futures.'], ['Fear and greed', '/news/sentiment', 'The mood of the market in one number.']]))}`},
  {key: 'explainers', h1: 'Explainers', name: 'Finance explained: short answers to common questions', description: 'Plain answers about inflation, bonds, ETFs, IPOs, credit scores and more, each with a page that goes deeper.', keywords: 'explainers what is explained basics definitions beginners',
    lead: 'Short answers first. Follow the link when you want more.', body: EXPLAIN.map(([t, list]) => section(t, list.map(([q, a, href, label]) => `<details class="cp-faq"><summary>${q}</summary><p>${a} <a href="${href}">${label}</a></p></details>`).join(''))).join('') + section('Look up anything', cards([['Finance Map', '/finance-map', 'A page for each of 691 subjects.'], ['Trading glossary', '/trading-glossary', 'Words traders use.'], ['Learn paths', '/learn/paths', 'Step-by-step courses.'], ['Quizzes', '/trading-quizzes', 'Check what you know.']]))},
  {key: 'originals', h1: 'FYNX Originals', name: 'FYNX Originals: our own research, briefs and studies', description: 'Work made by FYNX: market notes, intelligence briefs, long-term studies, daily regime research and puzzles.', keywords: 'originals big reads deep dives magazine research studies',
    lead: 'Work made by FYNX, as opposed to headlines from other publishers.', body: `<section class="cp-section" id="authors"><h2>Who prepares FYNX reporting?</h2>
<p>Each brief identifies the FYNX service that prepared it and links to the original reporting. <a href="/about">About FYNX</a></p>
<h3 id="newsroom">FYNX Newsroom</h3><p>The publisher named on each story did the original reporting. The automated reader selects short attributed excerpts from accessible text or the publisher’s summary. When only a headline is available, the source panel says so. Open the publisher link to check the full context.</p>
<h3 id="intelligence">FYNX Intelligence</h3><p>Software matches reported headlines with dated market observations and calculates changes. The scheduled publisher creates data briefs without generating an AI narrative. AI-assisted analysis is labeled separately. Automated translations can miss context. <a href="/intelligence/method#authorship">Read the editorial method</a>.</p>
<h3 id="corrections">Request a correction</h3><p>Send the page URL, the specific claim, its date and a supporting source to <a href="mailto:fynxteam5@gmail.com?subject=FYNX%20correction">the corrections inbox</a>. Include the language for a translation issue. Corrections to Intelligence briefs appear beside the brief with the date and an explanation. <a href="/intelligence/method#m5">How updates work</a>.</p></section>
${section('Every trading day', cards([['Morning Note', '/research/morning-note', 'What changed overnight and what is due today.'], ['Midday Market Brief', '/research/midday-brief', 'The session so far.'], ['Closing Note', '/research/closing-note', 'What moved and what it was next to.'], ['Edge Radar', '/edge-radar/', 'Market regimes and positioning for 17 markets.']]))}${section('Longer reads', cards([['Weekly Global Outlook', '/research/weekly-outlook', 'The week ahead across regions and assets.'], ['Monthly Global Strategy', '/research/monthly-strategy', 'The bigger picture, once a month.'], ['Special reports', '/research/special-reports', 'One subject in depth.'], ['Market studies', '/research/studies', 'What markets did around past events.'], ['Business Review', '/business-review', 'Long reads on companies and industries.']]))}${section('Read, print and play', cards([['FYNX Intelligence', '/intelligence/', 'Briefs that connect reports from several publishers.'], ['Weekly Edition', '/news/weekly-edition', 'The week in one page.'], ['Print edition', '/news/daily-edition#print', 'Today’s edition, ready for paper.'], ['Puzzles and games', '/news/puzzles', 'A daily challenge, crossword, word clues, trivia and sudoku.'], ['FYNX Blog', 'https://blog.fynxfinanceworld.com/', 'Company stories and trading routines.']]))}<p class="md-meta">Many reports are written from rules and checked number by number. <a href="/research/methodology">Research method</a> · <a href="/intelligence/method">How Intelligence is made</a></p>`},
  {key: 'careers', h1: 'Careers', name: 'Careers and Open Positions', description: 'FYNX has no open positions right now. Read how the company works and how to introduce yourself.', keywords: 'careers jobs hiring work at fynx',
    lead: 'There are no open positions right now.', body: `${section('How FYNX works today', '<p>FYNX was founded by Elham Amini and is run from Idaho, USA. Roles will be listed on this page when they open.</p><p><a href="/founder">Meet the founder</a> · <a href="/about">Our story</a> · <a href="https://roadmap.fynxfinanceworld.com/" target="_blank" rel="noopener">Public roadmap</a></p>')}${section('Introduce yourself', `<p>If you would like to be remembered for a future role, write to ${mail('Careers')}. Tell us what you do well and link to one or two examples. Please leave out your date of birth, photo and ID numbers.</p>`)}${section('Watch out for false offers', '<p>Do not send money, card details or trading credentials to anyone who offers you a job at FYNX. If you get such a message, forward it to the address above.</p>')}`},
  {key: 'press', h1: 'Press', name: 'Press Information and Media Contact', description: 'Facts about FYNX for journalists, recent announcements, the media contact and rules for using the FYNX name.', keywords: 'press media contact announcements company facts logo',
    lead: 'Facts, announcements and a contact for journalists.', body: `${section('About FYNX', '<dl class="cp-facts"><div><dt>Name</dt><dd>FYNX Finance World</dd></div><div><dt>Founder and operator</dt><dd>Elham Amini</dd></div><div><dt>Based in</dt><dd>Idaho, USA</dd></div><div><dt>What it does</dt><dd>Financial news, research, tools and education, on the web and iPhone</dd></div><div><dt>What it does not do</dt><dd>FYNX is not a broker, an exchange or a registered investment adviser</dd></div></dl>')}${section('Recent announcements', `<ul class="cp-list">${UPDATES.filter((x, i) => [8, 10, 13].includes(i)).map(([d, t, s, h]) => `<li><strong><a href="${h}">${t}</a></strong><br>${s}<br><small>${d}</small></li>`).join('')}</ul><p><a href="/updates">All updates</a></p>`)}${section('Media contact', `<p>${mail('Press request')}. Please include your publication, your question and your deadline.</p>`, 'media-contact')}${section('Follow', '<ul class="cp-list"><li><a href="https://www.linkedin.com/in/elham-amini-745560302/" target="_blank" rel="noopener">Elham Amini on LinkedIn</a></li><li><a href="https://www.instagram.com/___elham_amini___/" target="_blank" rel="noopener">Elham Amini on Instagram</a></li><li><a href="https://blog.fynxfinanceworld.com/" target="_blank" rel="noopener">FYNX Blog</a></li></ul>', 'follow')}${section('Using the FYNX name', '<p>You may use the name to report on FYNX. Do not suggest that FYNX supports or works with you unless it does. <a href="/terms#trademarks">Trademarks</a></p>')}`},
  {key: 'updates', h1: 'What’s new', name: 'What’s new in FYNX: product updates', description: 'See what changed on FYNX: new market tools, calculators, news sections and fixes, listed by date with the newest first.', keywords: 'updates release notes changelog what is new software updates',
    lead: 'New pages, tools and changes, newest first.', body: `<section class="cp-section" id="status"><h2>Product availability</h2>
<p>Reviewed December 30, 2026. This list describes access to each product. For feed interruptions, see <a href="/data-sources">data sources</a> or <a href="/api/status">API status</a>.</p>
<ul class="cp-list">
<li><strong>Available free</strong> · <a href="/learn">Lessons and quizzes</a>, standard calculators and the basic <a href="/journal">Journal</a>. Sign in to keep your records.</li>
<li><strong>Demo and subscription</strong> · <a href="/terminal?demo=1">Terminal</a> has a free historical demo. Plus adds four Markets panels. Professional opens all desks.</li>
<li><strong>Developer access</strong> · <a href="/api/docs">API documentation</a> is public. Check each endpoint for access and preview limits.</li>
<li><strong>Waitlist</strong> · <a href="https://www.fynxfinanceworld.com/wallet/#waitlist">Wallet</a> has educational tools. Real transfers are unavailable.</li>
<li><strong>Paused</strong> · FYNX Funded evaluation purchases are closed. <a href="https://www.fynxfunded.com/trade/demo">Practice Trading</a> uses virtual funds.</li>
<li><strong>Web edition available</strong> · <a href="/briefings">Daily Brief</a>. Check the <a href="/briefings#daily-brief">email signup</a> for delivery status.</li></ul></section><h2>Recent changes</h2>
<ol class="cp-updates">${UPDATES.map(([d, t, s, h, l]) => `<li><time>${d}</time><div><h2>${t}</h2><p>${s}</p><a href="${h}"${/^https:/.test(h) ? ' target="_blank" rel="noopener"' : ''}>${l}</a></div></li>`).join('')}</ol><p>Next: <a href="https://roadmap.fynxfinanceworld.com/" target="_blank" rel="noopener">the public roadmap</a>.</p>`},
  {key: 'lists', h1: 'Lists &amp; Rankings', name: 'Largest companies by market value, profit and country', description: 'Rank companies by market value, sales, profit or debt, by industry and by country, with live lists you can sort and download.', keywords: 'lists rankings largest companies top 500 revenue profit by country china europe asia best',
    lead: 'The largest companies and the most profitable ones. The company lists are live, and you can sort it, filter it and download it.', body: `<nav class="cp-jump" aria-label="Kinds of list">${LISTS.map(([t, id]) => `<a href="#${id}">${t}</a>`).join('')}</nav>${LISTS.map(([t, id, intro, list]) => section(t, `<p>${intro}</p>${cards(list)}`, id)).join('')}<p class="md-meta">FYNX orders companies by published figures. It does not sell places on a list and does not give awards.</p>`},
  {key: 'topics', h1: 'All topics A to Z', name: 'All FYNX topics, places and tools from A to Z', description: 'Every FYNX news section, state, country, market page and tool in one alphabetical list you can search.', keywords: 'all topics a to z site map sitemap index sections list',
    lead: 'Every news section, state, country, market page and tool in one list.', body: topics()},
  {key: 'apps', h1: 'Our apps', name: 'Finance Apps for iPhone, Web and Desktop', description: 'Check US iPhone availability, add the website to your Home Screen, or open FYNX Terminal on a computer.', keywords: 'apps iphone app store download home screen android terminal mobile',
    lead: 'Use FYNX on your phone, tablet or computer.', body: `${require('./iphone.cjs').panel()}${section('Get FYNX', cards([['iPhone help', '/help#billing', 'Manage an existing subscription.'], ['FYNX on the web', '/home', 'Everything on this site, in any modern browser.'], ['FYNX Terminal', '/terminal', 'Charts, desks and research on one screen. Best on a computer.'], ['FYNX Practice Trading', 'https://www.fynxfunded.com/trade/demo', 'A free practice account. Demo money has no value.']]))}${section('Put the website on your Home Screen', '<div class="cp-two"><div><h3>iPhone and iPad</h3><ol class="cp-list"><li>Open FYNX in Safari.</li><li>Tap the Share button.</li><li>Choose <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li></ol></div><div><h3>Android</h3><ol class="cp-list"><li>Open FYNX in Chrome.</li><li>Open the menu with three dots.</li><li>Choose <strong>Add to Home screen</strong>.</li></ol><p>The website works the same way on Android.</p></div></div>')}${section('One account everywhere', '<p>Sign in with the same account on each device. Your journal and other supported records stay in step. A plan bought on the website and one bought in the iPhone app are separate purchases. <a href="/help#billing">More about billing</a></p>')}`},
  {key: 'chart-of-the-week', h1: 'Chart of the Week', name: 'Chart of the Week and Economic Data Explorer', description: 'A new chart about prices, jobs, debt or energy each Monday, drawn from official US data, with a short explanation and the numbers behind it.', keywords: 'chart of the week graph economy data visual inflation jobs oil debt',
    lead: 'One chart about the economy, with a short explanation. It changes every Monday.', body: `<section class="cp-section cp-chart" id="cp-chart" aria-live="polite"><p role="status">Loading the chart…</p></section>${section('Pick another chart', '<nav class="cp-jump" id="cp-chart-list" aria-label="Charts"></nav>')}${section('What the charts show', chartGuide())}<p class="md-meta">The figures come from US government agencies and the Federal Reserve, through FRED. FYNX draws them as published and does not fill gaps.</p>`},
  {key: 'schools', h1: 'FYNX for Schools', name: 'Free finance lessons for teachers and students', description: 'Free lessons, quizzes, a glossary, practice trading and class activities about money and markets. No account is needed to read them.', keywords: 'schools teachers students classroom education lessons financial literacy free',
    lead: 'Free material for teaching money and markets. Students can read it without an account.', body: `<section class="cp-section" id="teacher-guide"><h2>Teacher guide · A 20-minute portfolio lesson</h2>
<p>Students will calculate a weighted return and explain why the same two stocks can give different results. Use the <a href="#classroom">classroom calculator</a> below in pairs or put the numbers on the board. No sign-in or personal financial information is needed.</p>
<ol class="cp-list"><li><strong>Predict · 3 minutes.</strong> Start with $4,000 in A, $4,000 in B and $2,000 in cash. A rises 10% and B falls 5%. Ask which holding contributes more to the change.</li>
<li><strong>Calculate · 7 minutes.</strong> One partner works in dollars, the other in percentages. Compare the results before checking the calculator.</li>
<li><strong>Change the weights · 6 minutes.</strong> Put $6,000 in A and $2,000 in B. Keep the cash and price changes fixed. Explain the difference to another pair.</li>
<li><strong>Exit ticket · 4 minutes.</strong> What happens to the whole portfolio if both stocks fall 10%? Explain the effect of cash.</li></ol>
<details><summary>Answer key and marking guide</summary><p>The first mix ends at $4,400 + $3,800 + $2,000 = $10,200, a 2% gain. The second ends at $6,600 + $1,900 + $2,000 = $10,500, a 5% gain. Either mix loses $800, or 8%, if both stocks fall 10%. Give one point per correct return and one for explaining the unchanged cash.</p></details></section>
${classroom}<section class="cp-section" id="modeling"><h2>What would justify the price?</h2>
<p>45 minutes · Teams of two · All figures are fictional. Start with the <a href="/learn/paths#valuation">valuation course</a> and open the worked example in <a href="/tools/fair-value">Fair Value</a>.</p>
<ol><li>Spend 10 minutes reconciling Harbor Tools’ $1,000m sales to operating profit and cash. Explain why debt is subtracted only once.</li><li>Spend 15 minutes testing 9%, 10% and 11% WACC with no growth. Record the enterprise value and price per share in each case.</li><li>Spend 10 minutes swapping worksheets. Identify an assumption that could invalidate the range. Use the last 10 minutes to defend a decision at $15.</li></ol>
<p>Rubric · 4 points for the cash bridge, 3 for reproducible sensitivities, 2 for a justified decision and 1 for a material limitation.</p>
<details><summary>Worked solution for discussion</summary><p>EBIT is $200m. After $50m tax and $50m reinvestment, $100m remains. Divide by each rate, subtract $100m net debt and divide by 50m shares. The three values are $20.22, $18.00 and $16.18. At $15 the business must sustain $85m of annual cash at 10%. A reinvestment increase above $15m would reverse the base conclusion.</p></details>
<p><button type="button" id="teach-slides">Download editable teaching slides</button> · <a href="/learn/paths#modeling">Practice workbook</a></p><button type="button" id="print-modeling">Print assignment</button><script defer src="/assets/js/teaching.js"></script></section>${section('Learn', cards([['Learn Paths', '/learn/paths', 'Courses that go from the basics to harder subjects.'], ['Explainers', '/explainers', 'Short answers to common questions.'], ['Trading glossary', '/trading-glossary', 'Plain meanings of finance words.'], ['Finance Map', '/finance-map', 'All of finance on one page, with a page for each of 691 subjects.']]))}${section('Practice', cards([['Quizzes', '/trading-quizzes', 'Check what the class remembers.'], ['Paper Trading', '/paper-trading', 'Practice with pretend money and delayed prices.'], ['Crossword and puzzles', '/news/puzzles', 'A new set about money every day.'], ['Compound growth calculator', '/tools/compound', 'See what time does to savings and debt.']]))}${section('Three activities for one lesson', '<ol class="cp-list"><li><strong>Read one headline two ways.</strong> Choose a story in <a href="/news/economics">Economics</a>. One group lists the facts, the other lists the opinions. Compare the lists.</li><li><strong>Plan a month.</strong> Give each group an invented income. Use the <a href="/personal-finance/budgeting">budget planner</a> to cover rent, food and travel, then add a surprise bill.</li><li><strong>Explain a chart.</strong> Open the <a href="/chart-of-the-week">Chart of the Week</a>. Ask what rose, over what period, and what the chart leaves out.</li></ol>', 'activities')}${section('Before you use it in class', `<ul class="cp-list"><li>Pages show headlines from other publishers. Open them first and check that they suit the age of your students.</li><li>Students should not enter real bank details or other private information in any tool.</li><li>FYNX teaches how markets work. It does not give investment advice.</li></ul><p>Questions from a school? Write to ${mail('FYNX for Schools')}.</p>`)}`},
  {key: 'member-benefits', h1: 'Member benefits', name: 'Membership Benefits and Plan Comparison', description: 'What you get with a free FYNX account, Essential, Plus and Professional, with a link to each benefit.', keywords: 'member benefits subscriber perks plans essential plus professional subscription',
    lead: 'What each plan adds, with a link to try it.', body: `${section('With a free account', cards([['Trading journal', '/journal', 'Record trades and review your results on every device.'], ['Your News', '/news/your-news', 'Follow topics, save stories and keep your reading history.'], ['Calculators and lessons', '/calculator', 'Open to everyone, with or without an account.']]))}${section('Essential adds', cards([['FYNX Intelligence', '/intelligence/', 'Briefs that connect reports from several publishers.'], ['Six Pro tools', '/pro#products', 'Risk, scenarios, process review, watchlists and more.'], ['25 saved workspaces', '/tools/saved-research-workspace', 'Keep your research and come back to it.']]))}${section('Plus adds', cards([['Terminal Markets desk', '/terminal', 'Watchlist, charts, movers and headlines.'], ['Portfolio stress test', '/tools/portfolio-stress-test', 'See what a market drop could do to what you hold.'], ['100 saved workspaces', '/tools/saved-research-workspace', 'More room for research.']]))}${section('Professional adds', cards([['The full Terminal', '/terminal', 'Every desk, with Quant, Strategy and AI labs.'], ['Drawdown simulator', '/tools/drawdown-simulator', '500 paths from your win rate, payoff and risk.'], ['500 saved workspaces', '/tools/saved-research-workspace', 'For large projects.']]))}${section('Choose or change a plan', '<p><a href="/pro#plans">Compare prices and plans</a> · <a href="/pro">Manage subscription</a> · <a href="/help#billing">Billing questions</a></p><p>For a company, school or team, see <a href="/enterprise/">FYNX Enterprise</a>.</p>')}`}
].map(p => ({...p, file: p.key + '.html', category: 'Resources', image: 'company', scripts: [], sources: [], how: ''}));
module.exports.HELP = HELP;
