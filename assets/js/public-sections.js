/* Single directory for the masthead, publication build and public section feeds.
   A slash denotes an existing destination. Other routes are built by build-sections. */
(function (root) {
  'use strict';
  if (root.FynxSections) return;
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
      ['Deals','deals'], ['Fixed Income','fixed-income'], ['FX','forex'], ['Stocks','stocks'], ['Commodities','commodities'],
      ['Stock prices','/markets/stocks'], ['World indexes','/markets/indexes'], ['Futures prices','/markets/futures'],
      ['Rates & Bonds','/markets/rates-bonds'], ['Exchange rates','/markets/exchange-rates'], ['Commodity futures','/markets/commodities'],
      ['Energy prices','/markets/energy'], ['Sector performance','/markets/sectors'], ['ETF prices','/markets/etfs'],
      ['Economic Calendar','/calendar'], ['Earnings Calendar','/earnings']
    ]],
    // Topic sections with their own reference material (content/topic-sections.cjs).
    ['Business & Industries', [
      ['Small Business','small-business'], ['Entrepreneurs','entrepreneurs'], ['Retail','retail'],
      ['Manufacturing','manufacturing'], ['Aerospace & Defense','aerospace-defense'], ['Transportation','transportation'],
      ['Food & Drink Business','food-business'], ['Media Industry','media-industry'], ['Advertising & Marketing','advertising'],
      ['Law & Courts','law']
    ]],
    ['Tech & Innovation', [
      ['Cybersecurity','cybersecurity'], ['Cloud & Data Centers','cloud-computing'], ['Enterprise Tech','enterprise-tech'],
      ['Consumer Tech','consumer-tech'], ['Gaming','gaming'], ['Social Media','social-media'],
      ['Creator Economy','creator-economy'], ['Venture Capital & IPOs','venture-capital']
    ]],
    ['Leadership & Careers', [
      ['Leadership','leadership'], ['CEOs & Boardrooms','ceos'], ['Women in Business','women-in-business'],
      ['Careers & Jobs','careers'], ['Future of Work','future-of-work'], ['Colleges & Universities','colleges']
    ]],
    ['Wealth & Investing', [
      ['Billionaires','billionaires'], ['Wealth Management','wealth-management'], ['Money & Politics','money-politics'],
      ['ETFs & Funds','etfs'], ['Hedge Funds & Private Equity','private-equity'], ['Fintech','fintech'], ['Crypto News','crypto-news']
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
      ['Australia','country-australia'],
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
      ['Recorded broadcasts','/video#broadcasts']
    ]],
    ['Sports', [
      ['Sports Home','sports'], ['Soccer','soccer'],
      ['American Football','american-football'], ['Basketball','basketball'],
      ['Baseball','baseball'], ['Tennis','tennis'], ['Golf','golf'],
      ['Hockey','hockey'], ['Boxing','boxing'], ['UFC & MMA','mma'],
      ['Formula 1','formula-1'], ['Cricket','cricket'],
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
      ['Property calculators','/news/real-estate#calculators'], ['Rates & prices','/news/real-estate#housing-data']
    ]],
    ['Earth & Science', [
      ['Weather','/weather'], ['Earth','earth'], ['Science','science'],
      ['Climate & Environment','climate'], ['Natural Wonders','natural-wonders'],
      ['Climate Solutions','climate-solutions'], ['Sustainable Business','sustainable-business'],
      ['Green Living','green-living'], ['Space','space'],
      ['Oceans','oceans'], ['Wildlife','wildlife'], ['Natural Disasters','natural-disasters'],
      ['Environmental Research','environmental-research'], ['Earth Documentaries','earth-documentaries']
    ]],
    ['Health', [
      ['Health','health'], ['Medical Research','medical-research'],
      ['Nutrition','nutrition'], ['Fitness','fitness'], ['Mental Health','mental-health'],
      ['Healthcare Industry','healthcare-industry'], ['Public Health','public-health'],
      ['Medical Devices','medical-devices']
    ]],
    ['Lifestyle & Culture', [
      ['Travel','travel'], ['Culture','culture'], ['Arts','arts'],
      ['Lifestyle','lifestyle'], ['Style','style'], ['Life & Arts','life-arts'],
      ['Entertainment','entertainment'], ['Fashion','fashion'], ['Luxury','luxury'],
      ['Food and Dining','food'], ['Books','books'],
      ['Movies','movies'], ['Music','music'], ['Architecture','architecture'],
      ['Design','design'], ['Beauty','beauty'], ['Watches & Jewelry','watches'],
      ['Wine & Spirits','spirits'], ['Yachts & Private Jets','yachts-jets']
    ]],
    ['Work & Life', [
      ['Cities','cities'], ['Equality','equality'], ['Investigations','investigations'], ['Weekend','weekend']
    ]],
    ['Personal Finance', [
      ['My Money dashboard','/personal-finance'], ['Budget planner','/personal-finance/budgeting'], ['Income and spending','/personal-finance/income-and-expenses'],
      ['Net worth tracker','/personal-finance/net-worth'], ['Debt planner','/personal-finance/debt-planner'], ['Savings goals','/personal-finance/savings-goals'],
      ['Loan calculator','/personal-finance/loan-calculator'], ['Deposit calculator','/personal-finance/deposit-calculator'], ['Insurance manager','/personal-finance/insurance'],
      ['Investment allocation','/personal-finance/investment-allocation'], ['Credit score planner','/personal-finance/credit-score'], ['Fraud checkup','/personal-finance/security-checkup'],
      ['Risk profile','/personal-finance/risk-profile'], ['401(k), IRA and pension','/personal-finance/retirement-accounts'], ['Estate records','/personal-finance/estate-planner'],
      ['Personal Finance','personal-finance'], ['Saving Money','saving'],
      ['Banking','banking'], ['Credit Cards','credit-cards'], ['Credit Scores','credit-scores'],
      ['Taxes','taxes'], ['Retirement','retirement'],
      ['Insurance','insurance'], ['Investing','investing'], ['Debt Management','debt'], ['Student Loans','student-loans'],
      ['Financial Education','financial-education']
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
      ['Trending stocks','/markets/trending'], ['Company rankings','/markets/rankings'], ['Market breadth','/markets/breadth'],
      ['Compare investments','/markets/compare'], ['My market watchlist','/markets/watchlist'],
      ['Economic data explorer','/markets/economic-data'], ['SEC filings','/markets/filings']
    ]],
    ['Free market tools', [
      ['Finance Map','/finance-map'], ['Screener','/screener'], ['Insider trades','/insiders'],
      ['World Monitor','/world'], ['Overnight Desk','/markets/overnight'], ['Paper Trading','/paper-trading'],
      ['Learn Paths','/learn/paths'], ['Retirement Planner','/tools/retirement'], ['Prop Firm Rules','/prop-index'],
      ['CME Data Checker','/tools/cme-professional-checker'], ['Ask FYNX AI','/tools/financial-research-assistant'], ['My FYNX','/workspace']
    ]],
    ['Explore & help', [
      ['FYNX Originals','/originals'], ['Explainers','/explainers'], ['Graphics','/graphics'], ['Events and Q&A','/events'],
      ['Submit a tip','/submit-a-tip'], ['Help Center','/help'], ['What’s new','/updates'], ['Press','/press'], ['Work at FYNX','/careers']
    ]],
    ['Editions & more', [
      ['Daily Edition','daily-edition'], ['Weekly Edition','weekly-edition'],
      ['Digital Print Edition','/news/daily-edition#print'], ['FYNX Business Review','/business-review'],
      ['Newsletters','/news/newsletters'], ['Puzzles & Games','/news/puzzles'], ['Explore FYNX Products','/products']
    ]],
    ['My Account', [
      ['Your News','/news/your-news'], ['Saved Articles','/news/your-news#saved'], ['Reading History','/news/your-news#history'],
      ['My Account','/profile'], ['Notifications','/notifications'], ['Plans & pricing','/pro']
    ]]
  ].map(([title, entries]) => ({title, entries: entries.map(([label, route, mode]) => {
    const build = !route.startsWith('/');
    const path = build ? '/news/' + route : route;
    return {label, path, build, slug:path.split('/').pop(), ...(mode === 'search' ? {searchOnly:true} : {})};
  })}));
  const desks = Object.fromEntries(groups.flatMap(g => g.entries).filter(e => e.build || /^\/(?:opinion|business-review|news\/(?:world|politics|economics|markets|finance|industries|technology|energy))$/.test(e.path)).map(e => [e.path === '/business-review' ? 'businessweek' : e.slug,e])); // The story archive keeps its first name for this section.
  const directory = {groups, desks};
  if (typeof module === 'object') module.exports = directory;
  else root.FynxSections = directory;
})(globalThis);
