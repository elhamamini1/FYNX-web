/* Single directory for the masthead, publication build and public section feeds.
   Only bare slugs are built by build-sections. Existing links may be absolute after the domain rewrite. */
(function (root) {
  'use strict';
  if (root.FynxSections) return;
  // Alternative search terms point to the same page. Keep one link for each destination.
  const keywords = {
    '/learn/business-schools':'business school rankings degree programs MBA debt graduate earnings College Scorecard tuition cost',
    '/news/region-mena':'MENA Maghreb North African economies',
    '/news/region-asia-pacific':'APAC Oceania markets',
    '/news/asia-tech':'technology in Asia',
    '/news/sustainable-finance':'ethical investing ESG climate finance',
    '/learn/paths':'finance academy online courses',
    '/news/conferences':'industry forums',
    '/events':'live events audience questions webinars',
    '/learn/paths#philosophies':'portfolio management course',
    '/research/credit-monitor':'credit memo builder credit analysis issuer debt risk probability default exposure recovery liquidity screening',
    '/research/market-intelligence':'industry explorer sector profile banking insurance industrial energy analytics financial data AI hub',
    '/research/index-lab':'custom index portfolio performance attribution benchmark backtest turnover',
    '/research/trade-flows':'supply chain imports exports tariffs shipping risk global markets economics Census',
    '/research/identifiers':'reference data CIK cross reference entity matching ticker mapping bulk SEC EDGAR exchange',
    '/research/document-compare':'filings document search transcripts text redline comparison disclosure research',
    '/research/offering-book':'IPO bookbuilding primary share demand pricing allocation capital markets',
    '/research/private-capital':'private equity capital NAV monitoring investments leverage debt covenants valuation MOIC',
    '/research/reconciliation':'operations reconciliation ledger exceptions settlement transaction matching tolerance',
    '/research/power-economics':'energy transition LCOE power generation capacity PUE cost carbon sustainability electricity',
    '/macro-desk#md-cb-title':'monetary policy radar central banks Fed decisions interest rates',
    '/markets/compare':'multiple quotes tool quote comparison',
    '/markets/ipos':'initial public offerings IPO calendar',
    '/screener':'stock screener market screener industry themes',
    '/markets/big-investors':'stocks funds are buying institutional ownership',
    '/markets/filings?group=ownership':'13D filings 13G 13F activist investing',
    '/markets/stock-ideas#graham':'value investing',
    '/markets/stock-ideas#fast':'growth investing',
    '/markets/stock-ideas#covered':'high yield dividend stocks',
    '/screener?theme=cannabis':'marijuana stocks',
    '/finance-map/annuity':'annuity income retirement',
    '/finance-map/robo-advisor':'automated investing robo advisers',
    '/markets/stock-lists':'stock list updates daily screens stock leaders top 50',
    '/markets/stock-lists?list=near':'stocks near buy zone resistance',
    '/markets/stock-lists?list=relative':'RS line at new high',
    '/markets/stock-lists?list=spotlight':'stock of the day',
    '/markets/stock-lists?list=short':'most shorted stocks short interest',
    '/markets/stock-lists?list=revisions':'rising profit estimates',
    '/markets/stock-lists?list=changes':'stock lists update',
    '/markets/stock-lists?list=pre':'pre market movers premarket screener',
    '/markets/stock-lists?list=post':'after hours movers after hours trades',
    '/markets/funds':'fund finder mutual funds',
    '/markets/funds#strategies':'ETF strategy index funds ETF indexes',
    '/markets/options-calendar':'options expiration calendar expiry dates',
    '/tools/fund-comparison':'fund comparison',
    'https://www.fynxfunded.com/trade/demo':'Trade register demo virtual money stocks crypto forex simulator',
    '/trade':'Practice tools portfolio replay quiz',
    '/compare':'bank CD savings interest rate mortgage loan card broker insurance reviews',
    '/briefings':'personal newsletter audio research investor sentiment',
    '/advisor':'financial advisor client meeting practice management guide',
    '/paper-trading':'virtual stock exchange simulator',
    '/research/weekly-outlook':'market outlook big picture',
    '/research/morning-note':'stock market today daily action plan',
    '/news/sentiment':'psychological indicators fear greed',
    '/news/analyst-calls':'analyst upgrades downgrades',
    '/news/financial-advisors':'financial adviser center advisor finder',
    '/billionaires/':'richest people world billionaire rankings list index net worth wealth companies founders business profiles',
    '/news/billionaires':'billionaires headlines',
    '/news/ceos':'CEOs thought leaders management executives',
    '/news/internet':'internet online services',
    '/news/saving':'spending and saving',
    '/news/policy':'washington policy regulation',
    '/news/economics':'economic reports economy economic news',
    '/news/automotive':'autos',
    '/news/weekly-edition':'magazine',
    '/news/real-estate#calculators':'mortgage calculator home loan payment',
    '/earnings':'earnings preview results',
    '/markets/watchlist':'my stock lists',
    '/tools/research-score':'stock checkup stock analysis',
    '/learn/paths#stock-practice':'12 days of learning stock investing keys action plan',
    '/personal-finance/insurance#compare-car':'compare car insurance quotes cheapest auto policy comparison',
    '/personal-finance/insurance#compare-pet':'compare pet insurance quotes cheapest',
    '/personal-finance/insurance#compare-home':'compare home insurance quotes cheapest',
    '/personal-finance/retirement-accounts#locations':'where should I retire cost of living',
    '/news/press-releases#newswires':'AFP news agency wires',
    '/news/magnificent-seven':'mag 7 stocks',
    '/news/ai-stocks':'artificial intelligence stocks'
  };
  const groups = [
    ['Top stories', [
      ['Home','/'], ['Latest Headlines','/news'], ['Breaking News','breaking'],
      ['Live Coverage','live-coverage'], ['World','/news/world'],
      ['United States','united-states'], ['White House','white-house'], ['Politics & Policy','/news/politics'],
      ['Business','business'], ['Economics','/news/economics'],
      ['Markets & Finance','/news/markets'], ['Finance','/news/finance'],
      ['Industries','/news/industries'], ['Technology','/news/technology'],
      ['Artificial Intelligence','artificial-intelligence'], ['Energy','/news/energy'],
      ['Automotive','automotive'], ['Education','education'],
      ['Opinion','/opinion'], ['Free Expression','free-expression']
    ]],
    ['Markets', [
      ["Inflation & Prices","inflation-prices"],
      ['Deals','deals'], ['Fixed Income','fixed-income'], ['FX','forex'], ['Stocks','stocks'], ['Commodities','commodities'],
      ['Stock prices','/markets/stocks'], ['World indexes','/markets/indexes'], ['Futures prices','/markets/futures'],
      ['Rates & Bonds','/markets/rates-bonds'], ['Exchange rates','/markets/exchange-rates'], ['Commodity futures','/markets/commodities'],
      ['Energy prices','/markets/energy'], ['Sector performance','/markets/sectors'], ['ETF prices','/markets/etfs'],
      ['Economic Calendar','/calendar'], ['Earnings Calendar','/earnings'],
      ['Wall Street','wall-street'], ['Earnings News','earnings-news'], ['Central Banks','central-banks'],
      ['Asian Markets','asian-markets'], ['European Markets','european-markets'], ['Emerging Markets','emerging-markets'],
      ['Carbon Markets','carbon-markets'], ['Canada markets','/markets/rankings?market=canada'],
      ['Middle East markets','/lists#middle-east'], ['Latin American markets','/lists#latin-america']
    ]],
    ['Market intelligence', [
      ['Market intelligence','/research/market-intelligence'],
      ['Corporate credit monitor','/research/credit-monitor'],
      ['Custom index lab','/research/index-lab'],
      ['Trade flows & tariffs','/research/trade-flows'],
      ['Company identifiers','/research/identifiers'],
      ['Compare documents','/research/document-compare'],
      ['Private portfolio monitor','/research/private-capital'],
      ['Offering demand book','/research/offering-book'],
      ['Transaction reconciliation','/research/reconciliation'],
      ['Power & data centers','/research/power-economics'],
      ['Monetary policy monitor','/macro-desk#md-cb-title']
    ]],
    ['Stock lists & movers', [
      ['Stock lists','/markets/stock-lists'], ['Screen of the day','/markets/stock-ideas#daily'], ['Sector leaders','/markets/stock-lists?list=sector'],
      ['Large-cap leaders','/markets/stock-lists?list=large'], ['Long-term leaders','/markets/stock-lists?list=long'],
      ['IPO leaders','/markets/stock-lists?list=ipo'], ['List changes','/markets/stock-lists?list=changes'],
      ['Trending tickers by volume','/markets/trending?by=volume'], ['New closing highs','/markets/breadth?by=high'],
      ['Stock spotlight','/markets/stock-lists?list=spotlight'], ['Breakouts','/markets/stock-lists?list=breakouts'],
      ['Near a breakout','/markets/stock-lists?list=near'], ['Relative strength highs','/markets/stock-lists?list=relative'],
      ['Profit estimate revisions','/markets/stock-lists?list=revisions'], ['Weekly review','/markets/stock-lists?list=weekly'],
      ['Premarket movers','/markets/stock-lists?list=pre'], ['After-hours movers','/markets/stock-lists?list=post'],
      ['Most shorted stocks','/markets/stock-lists?list=short'], ['Swing trading research','/markets/stock-lists?list=swings'],
      ['Magnificent Seven performance','/markets/stock-lists?list=seven'], ['AI stock screener','/screener?theme=ai'],
      ['Small-cap stocks','/screener?cap=small'], ['Software & cloud stocks','/screener?theme=software'],
      ['Mining stocks','/screener?theme=miners'], ['Company research score','/tools/research-score']
    ]],
    ['Funds & options', [
      ['Mutual fund screener','/markets/funds'], ['Top 25 mutual funds','/markets/funds#mutual-top'],
      ['Top 25 ETFs','/markets/funds#etf-top'], ['ETF strategies & indexes','/markets/funds#strategies'],
      ['Options expiration calendar','/markets/options-calendar']
    ]],
    ['Bonds & commodities', [
      ['Treasury bills','/finance-map/treasury-bills'], ['Corporate bonds','/finance-map/corporate-bonds'],
      ['Municipal bonds','/finance-map/municipal-bonds'], ['Precious metals','/finance-map/precious-metals'],
      ['Base metals','/finance-map/base-metals'], ['Agricultural commodities','/finance-map/agricultural-commodities'],
      ['Soft commodities','/finance-map/soft-commodities']
    ]],
    ['Politics & Government', [
      ['Congress','congress'], ['Policy & Regulation','policy'], ['Economic Opportunity','opportunity'],
      ['Elections','elections'], ['Polls','polls'], ['Fact Checks','fact-check'], ['Immigration','immigration'],
      ['Crime & Justice','crime-justice'], ['Government Spending','government-spending'],
      ['Military & Defense','military']
    ]],
    ['World Affairs', [
      ["Southeast Asia Business","asean-business"],
      ['World Economy','world-economy'], ['US Economy','us-economy'], ['Geopolitics','geopolitics'], ['War in Ukraine','ukraine-war'],
      ['Middle East Conflict','middle-east-war'], ['Iran Conflict','iran-conflict'], ['The Year Ahead','year-ahead']
    ]],
    ['Business & Industries', [
      ["Corporate Finance & CFO News","cfo-briefing"],
      ['US Companies','us-companies'], ['Small Business','small-business'], ['Entrepreneurs','entrepreneurs'], ['Retail','retail'],
      ['Manufacturing','manufacturing'], ['Aerospace & Defense','aerospace-defense'], ['Transportation','transportation'],
      ['Food & Drink Business','food-business'], ['Media Industry','media-industry'], ['Advertising & Marketing','advertising'],
      ['Telecoms','telecom'], ['Professional Services','professional-services'], ['Jobs & Employment','employment'], ['Bankruptcy','bankruptcy'],
      ['Airlines & Aviation','airlines'], ['Electric Vehicles','electric-vehicles'], ['Biotech & Pharma','biotech'],
      ['Casinos & Betting','casinos'], ['Hotels & Stays','hotels'], ['Cruises','cruises'],
      ['Summits & Conferences','conferences'], ['Press Releases','press-releases'], ['Business Travel','business-travel'], ['Newswires','/news/press-releases#newswires'],
      ['Consumer staples stocks','/markets/rankings?sector=Consumer%20Staples'], ['Industrial stocks','/markets/rankings?sector=Industrials'],
      ['Utility stocks','/markets/rankings?sector=Utilities'], ['Materials stocks','/markets/rankings?sector=Basic%20Materials'],
      ['Cannabis stocks','/screener?theme=cannabis']
    ]],
    ['Law', [
      ['Law & Courts','law'], ['US Supreme Court','supreme-court'], ['Litigation','litigation'],
      ['Legal Industry','legal-industry'], ['Deals & Antitrust Law','deal-law']
    ]],
    ['Sustainability', [
      ['Energy Transition','energy-transition'], ['Sustainable Finance','sustainable-finance'],
      ['Corporate Governance','corporate-governance'], ['Land & Biodiversity','land-biodiversity'], ['Climate Summits','climate-summits']
    ]],
    ['Tech & Innovation', [
      ['Software','software'], ['Cybersecurity','cybersecurity'], ['Cloud & Data Centers','cloud-computing'], ['Enterprise Tech','enterprise-tech'],
      ['Consumer Tech','consumer-tech'], ['Gaming','gaming'], ['Social Media','social-media'],
      ['Creator Economy','creator-economy'], ['Venture Capital & IPOs','venture-capital'],
      ['Internet','internet'], ['Mobile','mobile'], ['Future Tech','future-tech'], ['Health Tech','health-tech'],
      ['Asia Tech','asia-tech'], ['Tech Regulation','tech-regulation'],
      ['Semiconductors','semiconductors'], ['Startup Hubs','startup-hubs'], ['European startup hubs','/news/startup-hubs#europe']
    ]],
    ['Leadership & Careers', [
      ['Leadership','leadership'], ['CEOs & Boardrooms','ceos'], ['Women in Business','women-in-business'],
      ['Careers & Jobs','careers'], ['Future of Work','future-of-work'], ['Colleges & Universities','colleges'],
      ['Success','success'], ['Workplace Culture','workplace-culture'],
      ['People Moves','people-moves'], ['Recruitment & Hiring','recruitment'], ['Business Schools','business-schools'], ['Compare business schools','/learn/business-schools'],
      ['Skills & Training','skills-training'], ['Business Books','business-books'], ['Lists & Rankings','/lists']
    ]],
    ['Wealth & Investing', [
      ['Billionaires','/billionaires/'], ['Billionaire News','billionaires'], ['Wealth Management','wealth-management'], ['Money & Politics','money-politics'],
      ['Asset Management','asset-management'], ['ETFs & Funds','etfs'], ['Hedge Funds & Private Equity','private-equity'], ['Fintech','fintech'], ['Crypto News','crypto-news'],
      ['Pre-Markets','pre-markets'], ['After-Hours','after-hours'], ['Mutual Funds','mutual-funds'], ['Prediction Markets','prediction-markets'], ['Options','options'], ['Analyst Calls','analyst-calls'],
      ['AI Stocks','ai-stocks'], ['Magnificent Seven Stocks','magnificent-seven'],
      ['Stock Picks','stock-picks'], ['Income Investing','income-investing'],
      ['Factor investing','/finance-map/factor-investing'], ['Alternative investments','/finance-map/alternative-investments'],
      ['Annuities','/finance-map/annuity'], ['Robo-advisors','/finance-map/robo-advisor'],
      ['Federal Reserve','federal-reserve'], ['Warren Buffett','buffett']
    ]],
    ['Banking & Credit', [
      ["Credit Unions","credit-unions"], ["Bank Regulation & Risk","bank-regulation"], ["Payments Industry","payments-industry"], ["Mortgage Origination","mortgage-origination"], ["Mortgage Servicing","mortgage-servicing"], ["Financial Fraud & Scams","financial-fraud"]
    ]],
    ['Opinion & Letters', [
      ['Columns','columns'], ['Editorials','editorials'], ['Letters to the Editor','letters']
    ]],
    // US states (assets/js/places.js). City pages stay out of the open list; menu search still finds them.
    ['Local News', [
      ['All states','local-news'],
      ['Alabama','state-alabama'], ['Alaska','state-alaska'], ['Arizona','state-arizona'], ['Arkansas','state-arkansas'],
      ['California','state-california'], ['Colorado','state-colorado'], ['Connecticut','state-connecticut'],
      ['Delaware','state-delaware'], ['Florida','state-florida'], ['Georgia','state-georgia'], ['Hawaii','state-hawaii'],
      ['Idaho','state-idaho'], ['Illinois','state-illinois'], ['Indiana','state-indiana'], ['Iowa','state-iowa'],
      ['Kansas','state-kansas'], ['Kentucky','state-kentucky'], ['Louisiana','state-louisiana'], ['Maine','state-maine'],
      ['Maryland','state-maryland'], ['Massachusetts','state-massachusetts'], ['Michigan','state-michigan'],
      ['Minnesota','state-minnesota'], ['Mississippi','state-mississippi'], ['Missouri','state-missouri'],
      ['Montana','state-montana'], ['Nebraska','state-nebraska'], ['Nevada','state-nevada'],
      ['New Hampshire','state-new-hampshire'], ['New Jersey','state-new-jersey'], ['New Mexico','state-new-mexico'],
      ['New York','state-new-york'], ['North Carolina','state-north-carolina'], ['North Dakota','state-north-dakota'],
      ['Ohio','state-ohio'], ['Oklahoma','state-oklahoma'], ['Oregon','state-oregon'], ['Pennsylvania','state-pennsylvania'],
      ['Rhode Island','state-rhode-island'], ['South Carolina','state-south-carolina'], ['South Dakota','state-south-dakota'],
      ['Tennessee','state-tennessee'], ['Texas','state-texas'], ['Utah','state-utah'], ['Vermont','state-vermont'],
      ['Virginia','state-virginia'], ['Washington','state-washington'], ['West Virginia','state-west-virginia'],
      ['Wisconsin','state-wisconsin'], ['Wyoming','state-wyoming'],
      ['San Francisco','local-san-francisco','search'], ['Philadelphia','local-philadelphia','search'],
      ['Chicago','local-chicago','search'], ['Fresno','local-fresno','search'], ['Houston','local-houston','search'],
      ['Los Angeles','local-los-angeles','search'], ['New York City','local-new-york','search'],
      ['Raleigh','local-raleigh','search'], ['Boise','local-boise','search']
    ]],
    // The site's news editions first, then the other countries A to Z (assets/js/places.js).
    ['Country News', [
      ['All countries','country-news'],
      ['United States','country-united-states'], ['United Kingdom','country-united-kingdom'], ['Canada','country-canada'],
      ['Europe','region-europe'], ['Asia','region-asia'], ['India','country-india'], ['Middle East','region-middle-east'],
      ['Africa','region-africa'], ['Latin America','region-latin-america'], ['Japan','country-japan'],
      ['Australia','country-australia'], ['Americas','region-americas'],
      ['Asia Pacific','region-asia-pacific'], ['Middle East and North Africa','region-mena'],
      ['Afghanistan','country-afghanistan'], ['Algeria','country-algeria'], ['Argentina','country-argentina'],
      ['Austria','country-austria'], ['Bahrain','country-bahrain'], ['Bangladesh','country-bangladesh'],
      ['Belgium','country-belgium'], ['Bolivia','country-bolivia'], ['Brazil','country-brazil'],
      ['Bulgaria','country-bulgaria'], ['Cambodia','country-cambodia'], ['Chile','country-chile'], ['China','country-china'],
      ['Colombia','country-colombia'], ['Costa Rica','country-costa-rica'], ['Croatia','country-croatia'],
      ['Cuba','country-cuba'], ['Czechia','country-czechia'], ['DR Congo','country-dr-congo'], ['Denmark','country-denmark'],
      ['Dominican Republic','country-dominican-republic'], ['Ecuador','country-ecuador'], ['Egypt','country-egypt'],
      ['El Salvador','country-el-salvador'], ['Ethiopia','country-ethiopia'], ['Finland','country-finland'],
      ['France','country-france'], ['Germany','country-germany'], ['Ghana','country-ghana'], ['Greece','country-greece'],
      ['Guatemala','country-guatemala'], ['Haiti','country-haiti'], ['Honduras','country-honduras'],
      ['Hong Kong','country-hong-kong'], ['Hungary','country-hungary'], ['Iceland','country-iceland'],
      ['Indonesia','country-indonesia'], ['Iran','country-iran'], ['Iraq','country-iraq'], ['Ireland','country-ireland'],
      ['Israel','country-israel'], ['Italy','country-italy'], ['Jamaica','country-jamaica'], ['Jordan','country-jordan'],
      ['Kazakhstan','country-kazakhstan'], ['Kenya','country-kenya'], ['Kuwait','country-kuwait'],
      ['Lebanon','country-lebanon'], ['Malaysia','country-malaysia'], ['Mexico','country-mexico'],
      ['Morocco','country-morocco'], ['Myanmar','country-myanmar'], ['Nepal','country-nepal'],
      ['Netherlands','country-netherlands'], ['New Zealand','country-new-zealand'], ['Nigeria','country-nigeria'],
      ['North Korea','country-north-korea'], ['Norway','country-norway'], ['Oman','country-oman'],
      ['Pakistan','country-pakistan'], ['Palestinian Territories','country-palestinian-territories'],
      ['Panama','country-panama'], ['Peru','country-peru'], ['Philippines','country-philippines'], ['Poland','country-poland'],
      ['Portugal','country-portugal'], ['Qatar','country-qatar'], ['Romania','country-romania'], ['Russia','country-russia'],
      ['Rwanda','country-rwanda'], ['Saudi Arabia','country-saudi-arabia'], ['Senegal','country-senegal'],
      ['Serbia','country-serbia'], ['Singapore','country-singapore'], ['South Africa','country-south-africa'],
      ['South Korea','country-south-korea'], ['Spain','country-spain'], ['Sri Lanka','country-sri-lanka'],
      ['Sudan','country-sudan'], ['Sweden','country-sweden'], ['Switzerland','country-switzerland'], ['Syria','country-syria'],
      ['Taiwan','country-taiwan'], ['Tanzania','country-tanzania'], ['Thailand','country-thailand'],
      ['Tunisia','country-tunisia'], ['Turkey','country-turkey'], ['Uganda','country-uganda'], ['Ukraine','country-ukraine'],
      ['United Arab Emirates','country-united-arab-emirates'], ['Uruguay','country-uruguay'],
      ['Venezuela','country-venezuela'], ['Vietnam','country-vietnam'], ['Yemen','country-yemen'],
      ['Zimbabwe','country-zimbabwe']
    ]],
    ['Watch & listen', [
      ['FYNX TV','/video#tv'], ['Live TV','/video#live'], ['Video','/video'], ['Audio','/audio'],
      ['Podcasts','/audio#podcasts'], ['Documentaries','/video#documentaries'], ['Interviews','/video#interviews'],
      ['Recorded broadcasts','/video#broadcasts'], ['Pictures','pictures']
    ]],
    ['Sports', [
      ['Sports Home','sports'], ['Soccer','soccer'],
      ['American Football','american-football'], ['Basketball','basketball'],
      ['Baseball','baseball'], ['Tennis','tennis'], ['Golf','golf'],
      ['Hockey','hockey'], ['Boxing','boxing'], ['UFC & MMA','mma'],
      ['Formula 1','formula-1'], ['Motorsport','motorsport'], ['WNBA','wnba'], ['Cricket','cricket'],
      ['Athletics','athletics'], ['Cycling','cycling'],
      ['Olympics','olympics'], ['College Sports','college-sports'],
      ['International Sports','international-sports'],
      ['Sports Business','sports-business'],
      ['Transfers','transfers'], ['Teams & players','teams-players'],
      ['Ownership & investment','sports-investment']
    ]],
    ['Real Estate', [
      ['Real Estate Home','real-estate'], ['Housing Market','housing-market'],
      ['Residential Properties','residential'], ['Commercial Real Estate','commercial-real-estate'],
      ['Luxury Real Estate','luxury-real-estate'],
      ['International Real Estate','international-real-estate'],
      ['Mortgage Rates','mortgage-rates'], ['Renting','renting'], ['Property Investment','property-investment'],
      ['Construction','construction'], ['Real Estate Companies','real-estate-companies'],
      ['REITs','reits'], ['Housing Market Analysis','housing-analysis'],
      ['Real estate listings','/news/residential#listings'], ['Property calculators','/news/real-estate#calculators'], ['Rates & prices','/news/real-estate#housing-data']
    ]],
    ['Earth & Science', [
      ['Weather','/weather'], ['Earth','earth'], ['Science','science'],
      ['Climate & Environment','climate'], ['Natural Wonders','natural-wonders'],
      ['Climate Solutions','climate-solutions'], ['Sustainable Business','sustainable-business'],
      ['Green Living','green-living'], ['Space','space'],
      ['Oceans','oceans'], ['Wildlife','wildlife'], ['Natural Disasters','natural-disasters'],
      ['Environmental Research','environmental-research'], ['Earth Documentaries','earth-documentaries'],
      ['Archaeology','archaeology']
    ]],
    ['Health', [
      ['Health','health'], ['Medical Research','medical-research'],
      ['Nutrition','nutrition'], ['Fitness','fitness'], ['Mental Health','mental-health'],
      ['Healthcare Industry','healthcare-industry'], ['Public Health','public-health'],
      ['Medical Devices','medical-devices'], ['Sleep','sleep'], ['Mindfulness','mindfulness'],
      ['Relationships','relationships']
    ]],
    ['Lifestyle & Culture', [
      ['Travel','travel'], ['City Guides','city-guides'], ['Culture','culture'], ['Arts','arts'],
      ['Lifestyle','lifestyle'], ['Style','style'], ['Life & Arts','life-arts'],
      ['Entertainment','entertainment'], ['Fashion','fashion'], ['Luxury','luxury'],
      ['Food and Dining','food'], ['Books','books'],
      ['Movies','movies'], ['Music','music'], ['Architecture','architecture'],
      ['Design','design'], ['Beauty','beauty'], ['Watches & Jewelry','watches'],
      ['Wine & Spirits','spirits'], ['Yachts & Private Jets','yachts-jets'],
      ['Celebrity','celebrity'], ['Television','television'], ['Streaming','streaming'], ['Home & Garden','home-garden'],
      ['Outdoors','outdoors'], ['Pets','pets'], ['History','history'], ['Shopping & Deals','shopping'],
      ['Product Reviews','product-reviews']
    ]],
    ['Work & Life', [
      ['Cities','cities'], ['Equality','equality'], ['Investigations','investigations'], ['Weekend','weekend'],
      ['Obituaries','obituaries']
    ]],
    ['Personal Finance', [
      ["Medicare Policy & Costs","medicare"],
      ['My Money dashboard','/personal-finance'], ['Budget planner','/personal-finance/budgeting'], ['Income and spending','/personal-finance/income-and-expenses'],
      ['Net worth tracker','/personal-finance/net-worth'], ['Debt planner','/personal-finance/debt-planner'], ['Savings goals','/personal-finance/savings-goals'],
      ['Loan calculator','/personal-finance/loan-calculator'], ['Deposit calculator','/personal-finance/deposit-calculator'], ['Insurance manager','/personal-finance/insurance'],
      ['Investment allocation','/personal-finance/investment-allocation'], ['Credit score planner','/personal-finance/credit-score'], ['Fraud checkup','/personal-finance/security-checkup'],
      ['Risk profile','/personal-finance/risk-profile'], ['401(k), IRA and pension','/personal-finance/retirement-accounts'], ['Estate records','/personal-finance/estate-planner'],
      ['Personal Finance','personal-finance'], ['Saving Money','saving'],
      ['Banking','banking'], ['Credit Cards','credit-cards'], ['Credit Scores','credit-scores'],
      ['Taxes','taxes'], ['Retirement','retirement'],
      ['Insurance','insurance'], ['Investing','investing'], ['Debt Management','debt'], ['Student Loans','student-loans'],
      ['Financial Advisors','financial-advisors'], ['Loans','loans'], ['Rebuilding Credit','rebuilding-credit'],
      ['401(k) & IRA News','401k-ira'], ['Social Security','social-security'], ['Estate Planning','estate-planning'],
      ['Product Recalls','product-recalls'], ['Financial Planning','financial-planning'],
      ['Financial Education','financial-education'], ['Money questions','/news/personal-finance#money-questions'],
      ['Advisor careers','/news/financial-advisors#advisor-careers'], ['Where to retire','/personal-finance/retirement-accounts#locations']
    ]],
    ['Insurance & warranties', [
      ['Car insurance','/personal-finance/insurance#compare-car'], ['Pet insurance','/personal-finance/insurance#compare-pet'],
      ['Life insurance','/personal-finance/insurance#compare-life'], ['Travel insurance','/personal-finance/insurance#compare-travel'],
      ['Home insurance','/personal-finance/insurance#compare-home'], ['Renters insurance','/personal-finance/insurance#compare-renters'],
      ['Home warranties','/personal-finance/insurance#compare-warranty']
    ]],
    ['Finance courses', [
      ['Seminars and workshops','/events#seminars'],
      ['Corporate finance','/learn/paths#corporate'],
      ['Financial modeling and valuation','/learn/paths#valuation'],
      ['Portfolio management and investment philosophies','/learn/paths#philosophies'],
      ['Corporate decisions in five steps','/learn/paths#capital-decisions'],
      ['Valuation for decision-makers','/learn/paths#price-decisions']
    ]],
    ['Stock investing lessons', [
      ['12-step stock course','/learn/paths#stock-practice'], ['How to buy stocks','/learn/paths#stock-practice/buy'],
      ['Reading stock charts','/learn/paths#stock-practice/charts'], ['Tracking market trends','/learn/paths#stock-practice/trend'],
      ['Market timing','/learn/paths#stock-practice/timing'], ['Swing trading','/learn/paths#stock-practice/swing'],
      ['Short selling','/learn/paths#stock-practice/short'], ['When to sell stocks','/learn/paths#stock-practice/sell'],
      ['Investing action plan','/learn/paths#stock-practice/plan']
    ]],
    ['Business & investing tools', [
      ['Corporate finance models','/corporate-finance'], ['Company valuation','/corporate-finance/company-valuation'], ['NPV and IRR','/corporate-finance/investment-appraisal'],
      ['Business budget','/corporate-finance/business-budget'], ['Startup cap table','/corporate-finance/startup-funding'], ['Bond calculator','/tools/bond-calculator'],
      ['Performance and risk','/tools/performance-analytics'], ['Compare funds','/tools/fund-comparison'], ['Option pricing','/tools/option-pricing'], ['Raising capital','/corporate-finance/raising-capital'], ['Risk register','/corporate-finance/risk-and-governance'],
      ['Trading costs','/tools/trading-costs'], ['Market history lab','/tools/market-history-lab'], ['Company emissions','/tools/carbon-and-esg'],
      ['Money transfer cost','/tools/money-transfer-cost'], ['Islamic finance','/tools/islamic-finance']
    ]],
    ['Governments & financial system', [
      ['Compare governments','/public-finance'], ['US debt and deficit','/public-finance/us-government'], ['Banking indicators','/financial-system/banking-indicators'],
      ['Money and rates','/financial-system/money-and-rates'], ['Capital flows','/financial-system/capital-flows'], ['Commodity prices','/financial-system/commodity-prices'],
      ['Compare banks','/financial-system/bank-comparison'], ['Hedge funds and private credit','/financial-system/hedge-funds-and-private-credit'],
      ['Property tax and budgets','/public-finance/budget-tracker'], ['Regulators and central banks','/financial-system']
    ]],
    ['Stocks & economic data', [
      ['Market research','/research'], ['Morning Note','/research/morning-note'], ['Weekly outlook','/research/weekly-outlook'],
      ['Midday Brief','/research/midday-brief'], ['Closing Note','/research/closing-note'], ['My Note','/research/my-note'],
      ['Monthly strategy','/research/monthly-strategy'], ['Special Reports','/research/special-reports'],
      ['Trending stocks','/markets/trending'], ['Company rankings','/markets/rankings'], ['Market breadth','/markets/breadth'],
      ['Compare investments','/markets/compare'], ['My market watchlist','/markets/watchlist'],
      ['Economic data explorer','/markets/economic-data'], ['SEC filings','/markets/filings'], ['Ownership filings','/markets/filings?group=ownership']
    ]],
    ['Investing tools', [
      ['Company Intelligence','/company'], ['Portfolio Notebook','/research/notebook'], ['Global Risk','/research/global-risk'],
      ['Stock Ideas','/markets/stock-ideas'], ['Value stocks','/markets/stock-ideas#graham'],
      ['Fast growers','/markets/stock-ideas#fast'], ['High-yield dividend screen','/markets/stock-ideas#covered'],
      ['Fair Value','/tools/fair-value'], ['Dividends','/markets/dividends'],
      ['Big Investors','/markets/big-investors'], ['IPO Watch','/markets/ipos'], ['Market Valuation','/markets/market-valuation'],
      ['Portfolio Checkup','/tools/portfolio-checkup'], ['Social Security Calculator','/tools/social-security'], ['Required Withdrawals (RMD)','/tools/required-withdrawals']
    ]],
    ['Crypto Desk', [
      ['Crypto Desk overview','/crypto'], ['What is crypto?','/finance-map/cryptocurrency'], ['Blockchain','/finance-map/blockchain'], ['Bitcoin on-chain charts','/crypto/on-chain'], ['Bitcoin cycle heatmap','/crypto/cycle'],
      ['Holders and whales','/crypto/holders'], ['Cost basis map','/crypto/cost-basis'], ['Futures and funding rates','/crypto/futures'],
      ['Liquidation map','/crypto/liquidation-map'], ['Company crypto treasuries','/crypto/treasuries'], ['Crypto ETFs','/crypto/funds'],
      ['Bitcoin mining calculator','/crypto/mining'], ['Coin prices and converter','/crypto/coins'], ['My crypto board','/crypto/my-board']
    ]],
    ['Market signals', [
      ['Technical analysis','/finance-map/technical-analysis'], ['Technical ratings','/markets/technical-ratings'], ['Support and resistance','/markets/technical-levels'], ['Options activity','/markets/options-activity'],
      ['Seasonality','/markets/seasonality'], ['Chart replay','/markets/chart-replay'], ['Market ratios','/markets/ratios'], ['Currency strength','/markets/currency-strength'],
      ['Crypto sectors','/markets/crypto-sectors'], ['Crypto what if','/markets/crypto-what-if']
    ]],
    ['Trader tools', [
      ['FYNX Practice Trading','https://www.fynxfunded.com/trade/demo'], ['Practice tools','/trade'], ['Trading games','/trade#games'], ['Compare financial products','/compare'],
      ['My briefing','/briefings'], ['Advisor guides','/advisor'],
      ['Plan risk','/tools/position-size'], ['Review trades','/journal'],
      ['Event Lab','/event-lab'], ['Rule Guard','/rule-guard'], ['Trade Coach','/trade-coach']
    ]],
    ['Free market tools', [
      ['Finance Map','/finance-map'], ['Screener','/screener'], ['Insider trades','/insiders'],
      ['World Monitor','/world'], ['Overnight Desk','/markets/overnight'], ['Paper Trading','/paper-trading'],
      ['Learn Paths','/learn/paths'], ['Retirement Planner','/tools/retirement'], ['Prop Firm Rules','/prop-index'],
      ['CME Data Checker','/tools/cme-professional-checker'], ['Ask FYNX AI','/tools/financial-research-assistant'], ['My FYNX','/workspace'],
      ['Market directory','/markets'], ['Currencies','/markets/currencies'], ['Cryptocurrency prices','/markets/crypto'], ['Market heatmap','/news/heatmap'],
      ['Chart analysis','/market-analysis'], ['Portfolio tracker','/tools/portfolio-tracker'], ['Price alerts','/tools/price-alerts'],
      ['Market sentiment','/news/sentiment'], ['Market hours','/tools/market-hours'], ['Market holidays','/tools/market-holidays'],
      ['Trading glossary','/trading-glossary'], ['Trading quizzes','/trading-quizzes']
    ]],
    ['Explore & help', [
      ['All topics A to Z','/topics'], ['Our apps','/apps'], ['FYNX Originals','/originals'], ['Explainers','/explainers'], ['Graphics','/graphics'], ['Chart of the Week','/chart-of-the-week'], ['FYNX for Schools','/schools'], ['Events and Q&A','/events'],
      ['Submit a tip','/submit-a-tip'], ['Help Center','/help'], ['What’s new','/updates'], ['Press','/press'], ['Work at FYNX','/careers']
    ]],
    ['Editions & more', [
      ['Daily Edition','daily-edition'], ['Weekly Edition','weekly-edition'],
      ['Digital Print Edition','/news/daily-edition#print'], ['FYNX Business Review','/business-review'],
      ['Newsletters','/news/newsletters'], ['Puzzles & Games','/news/puzzles'], ['Annual forecast quiz','/news/puzzles#forecast'], ['Crossword','/news/puzzles#crossword'], ['Sudoku','/news/puzzles#sudoku'], ['Word Search','/news/puzzles#word-search'], ['Finance Cipher','/news/puzzles#cipher'], ['Explore FYNX Products','/products'],
      ['Advertise with us','/partnerships']
    ]],
    ['My Account', [
      ['Your News','/news/your-news'], ['Saved Articles','/news/your-news#saved'], ['Reading History','/news/your-news#history'],
      ['My Account','/profile'], ['Notifications','/notifications'], ['Plans & pricing','/pro'],
      ['Compare plans','/pro#fxmCompare'], ['Member benefits','/member-benefits'], ['FYNX for teams','/enterprise/']
    ]]
  ].map(([title, entries]) => ({title, entries: entries.map(([label, route, mode]) => {
    const build = /^[a-z0-9-]+$/.test(route);
    const path = build ? '/news/' + route : route;
    return {label, path, build, slug:path.split('/').pop(), ...(keywords[path] ? {keywords:keywords[path]} : {}), ...(mode === 'search' ? {searchOnly:true} : {})};
  })}));
  const desks = Object.fromEntries(groups.flatMap(g => g.entries).filter(e => e.build || /^\/(?:opinion|business-review|news\/(?:world|politics|economics|markets|finance|industries|technology|energy))$/.test(e.path)).map(e => [e.path === '/business-review' ? 'businessweek' : e.slug,e])); // The story archive keeps its first name for this section.
  // The name shown beside FYNX at the top of a page ("FYNX Business"). Menu labels come first, then the
  // address itself, then the area of the site when the address is too long to read in a phone header.
  const NAMES = {
    '/':'', '/home':'Home', '/dashboard':'Home', '/news':'News', '/news/news':'Market Headlines', '/profile':'Account', '/workspace':'Workspace',
    '/products':'Products', '/pro':'Pro', '/partnerships':'Advertising', '/partners':'Partners', '/calendar':'Calendar', '/markets':'Markets',
    '/research':'Research', '/public-finance':'Public Finance', '/financial-system':'Financial System',
    '/corporate-finance':'Corporate Finance', '/personal-finance':'My Money', '/news/buffett':'Warren Buffett', '/topics':'All Topics', '/schools':'Schools', '/apps':'Apps',
    '/tools/financial-research-assistant':'AI Assistant', '/tools/cme-professional-checker':'CME Checker',
    '/crypto':'Crypto Desk', '/crypto/on-chain':'On-Chain Charts', '/crypto/cycle':'Bitcoin Cycle', '/crypto/holders':'Bitcoin Holders', '/crypto/futures':'Crypto Futures', '/crypto/treasuries':'Crypto Treasuries', '/crypto/mining':'Bitcoin Mining', '/crypto/coins':'Coins', '/crypto/my-board':'My Crypto Board',
    '/tools/retirement':'Retirement', '/financial-system/hedge-funds-and-private-credit':'Private Credit',
    '/personal-finance/retirement-accounts':'Retirement', '/world':'World Monitor', '/market-memory':'Market Memory',
    '/tools/pip':'Pip Value', '/tools/stock':'Stock Position Size', '/tools/forex':'Forex Calculator', '/tools/crypto':'Crypto Calculator',
    '/tools/currency':'Currency Converter', '/tools/options':'Options Calculator', '/tools/pivot':'Pivot Points',
    '/tools/breakeven':'Break-even', '/tools/compound':'Compound Growth', '/tools/margin':'Margin & Leverage',
    '/tools/atr-stop':'ATR Stop', '/tools/risk-reward':'Risk / Reward', '/tools/profit-loss':'Profit & Loss',
    '/tools/economic-indicators-heatmap':'Economic Heatmap', '/tools/insurance-and-pension-math':'Insurance Math',
    '/tools/trading-account-analytics':'Account Analytics', '/tools/saved-research-workspace':'Saved Research',
    '/tools/recent-topics-discussed':'Recent Topics', '/tools/securitization-calculator':'Securitization',
    '/tools/trade-finance-calculator':'Trade Finance', '/tools/company-financials':'Company Financials',
    '/markets/cot':'COT Report', '/accessibility':'Accessibility', '/prop-index':'Prop Firm Rules', '/open-app':'App',
    '/news/article':'News', '/home/hub':'Home', '/learn/topic':'Learn', '/businessweek':'Business Review', '/views':'Saved Views',
    '/finance-map/robo-advisor':'Robo-Advisor',
    '/markets/options-calendar':'Options Calendar', '/markets/funds':'Fund Screener',
    '/markets/watchlist':'Watchlist', '/markets/crypto':'Crypto Markets', '/news/private-equity':'Private Equity', '/news/venture-capital':'Venture Capital', '/research/archive':'Research Archive', '/research/studies':'Market Studies', '/app-return':'Account',
    '/account-settings':'Settings', '/tools/defi-calculator':'DeFi Calculator', '/news/personalized-financial-news':'Your News', '/404':''
  };
  const AREAS = {billionaires:'Billionaires', tools:'Tools', markets:'Markets', news:'News', learn:'Learn', research:'Research', intelligence:'Intelligence',
    'finance-map':'Finance Map', 'edge-radar':'Edge Radar', resources:'Resources', profile:'Account', auth:'Account', api:'API',
    'personal-finance':'Personal Finance', 'corporate-finance':'Corporate Finance', 'public-finance':'Public Finance',
    'financial-system':'Financial System', crypto:'Crypto Desk', wallet:'Wallet', enterprise:'Enterprise'};
  const LIMIT = 26;
  const labels = Object.fromEntries(groups.flatMap(g => g.entries).map(e => [e.path, e.label.replace(/^(?:Explore )?FYNX /, '')]));
  const small = /^(?:and|of|the|to|in|for|with|by|or|a|an|on|from|at|as)$/;
  const titled = label => label.split(' ').map((w, i) => i && small.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  const words = slug => slug.replace(/-howto$/, '-guide').split('-').map((w, i) => /^(?:ai|api|atr|cot|etfs?|esg|fx|gdp|ira|ipo|irr|npv|reits?|us|uk|cme|vix|wacc|lbo|fed)$/.test(w) ? w.toUpperCase().replace(/S$/, w.length > 3 ? 's' : 'S')
    : i && small.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  labels['/trade'] = 'Practice';
  function nameFor(pathname) {
    const path = String(pathname || '/').replace(/(?:\/index)?(?:\.html)?\/?$/, '') || '/';
    if (path in NAMES) return NAMES[path];
    const label = labels[path];
    if (label && label.length <= LIMIT) return titled(label);
    const parts = path.split('/').filter(Boolean), area = AREAS[parts[0]];
    // Article addresses and research on one symbol or date carry the name of their section.
    if (/^(?:billionaires|intelligence|edge-radar|auth|profile)$/.test(parts[0]) || parts.length > 2) return area || '';
    const own = words(parts.at(-1));
    return own.length <= LIMIT ? own : area || '';
  }
  const directory = {groups, desks, nameFor};
  if (typeof module === 'object') module.exports = directory;
  else root.FynxSections = directory;
})(globalThis);
