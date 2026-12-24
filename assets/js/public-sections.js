/* Single directory for the masthead, publication build and public section feeds.
   A slash denotes an existing destination. Other routes are built by build-sections. */
(function (root) {
  'use strict';
  if (root.FynxSections) return;
  const groups = [
    ['Top stories', [
      ['Home','/'], ['Latest Headlines','/news'], ['Breaking News','breaking'],
      ['Live Coverage','live-coverage'], ['World','/news/world'],
      ['United States','united-states'], ['Politics & Policy','/news/politics'],
      ['Business','business'], ['Economics','/news/economics'],
      ['Markets & Finance','/news/markets'], ['Finance','/news/finance'],
      ['Industries','/news/industries'], ['Technology','/news/technology'],
      ['Artificial Intelligence','artificial-intelligence'], ['Energy','/news/energy'],
      ['Automotive','automotive'], ['Education','education'],
      ['Opinion','/opinion'], ['Free Expression','free-expression']
    ]],
    ['Local News', [
      ['All cities','local-news'], ['San Francisco','local-san-francisco'], ['Philadelphia','local-philadelphia'],
      ['Chicago','local-chicago'], ['Fresno','local-fresno'], ['Houston','local-houston'],
      ['Los Angeles','local-los-angeles'], ['New York','local-new-york'], ['Raleigh','local-raleigh'], ['Boise','local-boise']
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
      ['Healthcare Industry','healthcare-industry'], ['Public Health','public-health']
    ]],
    ['Lifestyle & Culture', [
      ['Travel','travel'], ['Culture','culture'], ['Arts','arts'],
      ['Lifestyle','lifestyle'], ['Style','style'], ['Life & Arts','life-arts'],
      ['Entertainment','entertainment'], ['Fashion','fashion'], ['Luxury','luxury'],
      ['Food and Dining','food'], ['Books','books'],
      ['Movies','movies'], ['Music','music'], ['Architecture','architecture'],
      ['Design','design']
    ]],
    ['Personal Finance', [
      ['My Money dashboard','/personal-finance'], ['Budget planner','/personal-finance/budgeting'], ['Income and spending','/personal-finance/income-and-expenses'],
      ['Net worth tracker','/personal-finance/net-worth'], ['Debt planner','/personal-finance/debt-planner'], ['Savings goals','/personal-finance/savings-goals'],
      ['Loan calculator','/personal-finance/loan-calculator'], ['Deposit calculator','/personal-finance/deposit-calculator'], ['Insurance manager','/personal-finance/insurance'],
      ['Investment allocation','/personal-finance/investment-allocation'],
      ['Personal Finance','personal-finance'], ['Saving Money','saving'],
      ['Banking','banking'], ['Credit Cards','credit-cards'], ['Credit Scores','credit-scores'],
      ['Taxes','taxes'], ['Retirement','retirement'],
      ['Insurance','insurance'], ['Investing','investing'], ['Debt Management','debt'],
      ['Financial Education','financial-education']
    ]],
    ['Stocks & economic data', [
      ['Trending stocks','/markets/trending'], ['Company rankings','/markets/rankings'], ['Market breadth','/markets/breadth'],
      ['Compare investments','/markets/compare'], ['My market watchlist','/markets/watchlist'],
      ['Economic data explorer','/markets/economic-data'], ['SEC filings','/markets/filings']
    ]],
    ['Free market tools', [
      ['Finance Map','/finance-map'], ['Screener','/screener'], ['Earnings','/earnings'], ['Insider trades','/insiders'],
      ['World Monitor','/world'], ['Overnight Desk','/markets/overnight'], ['Paper Trading','/paper-trading'],
      ['Learn Paths','/learn/paths'], ['Retirement Planner','/tools/retirement'], ['Prop Firm Rules','/prop-index'],
      ['CME Data Checker','/tools/cme-professional-checker'], ['Ask FYNX AI','/tools/financial-research-assistant'], ['My FYNX','/workspace']
    ]],
    ['Editions & more', [
      ['Daily Edition','daily-edition'], ['Weekly Edition','weekly-edition'],
      ['Digital Print Edition','/news/daily-edition#print'], ['FYNX Businessweek','/businessweek'],
      ['Newsletters','/news/newsletters'], ['Puzzles & Games','/news/puzzles'], ['Explore FYNX Products','/products']
    ]],
    ['My Account', [
      ['Your News','/news/your-news'], ['Saved Articles','/news/your-news#saved'], ['Reading History','/news/your-news#history'],
      ['My Account','/profile'], ['Notifications','/notifications'], ['Plans & pricing','/pro']
    ]]
  ].map(([title, entries]) => ({title, entries: entries.map(([label, route]) => {
    const build = !route.startsWith('/');
    const path = build ? '/news/' + route : route;
    return {label, path, build, slug:path.split('/').pop()};
  })}));
  const desks = Object.fromEntries(groups.flatMap(g => g.entries).filter(e => e.build || /^\/(?:opinion|businessweek|news\/(?:world|politics|economics|markets|finance|industries|technology|energy))$/.test(e.path)).map(e => [e.slug,e]));
  const directory = {groups, desks};
  if (typeof module === 'object') module.exports = directory;
  else root.FynxSections = directory;
})(globalThis);
