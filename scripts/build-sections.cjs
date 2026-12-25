'use strict';
const fs=require('node:fs');
const path=require('node:path');
const sports=require('../assets/js/sports-data.js').desks;
const {groups}=require('../assets/js/public-sections.js');
const esc=value=>value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
const guides={
  'Earth & Science':'Explore discoveries and field reporting. Check where evidence was gathered and whether the findings have been replicated.',
  'Real Estate':'Follow listings, financing and development. Compare local prices and financing costs over the same period.',
  'Personal Finance':'Explore changes that affect household budgets. Check fees, eligibility and the rules in your country.',
  'Health':'Research, policy and public health reporting. Check study design, population and limitations with the original source.',
  'Lifestyle & Culture':'Discover new releases, reviews and the people shaping culture around the world.',
  'Top stories':'Track the latest developments and compare coverage across publishers.',
  'Editions & more':'Read a selection of reporting with dated sources and links to the full coverage.',
  'Local News':'Reporting from your city and its metro area, with National Weather Service forecasts and alerts.',
  'Markets':'News on what moves prices, beside the prices themselves.',
  'Work & Life':'How people work, live and are treated, and what it costs.',
  'Country News':'Headlines, videos, weather and key facts for the country or region you choose.'
};
// Sections with their own introduction and a short list of matching FYNX tools and prices beside the stories.
const DESK_DETAILS={
  deals:['Mergers, takeovers, share sales and spin-offs. Check whether a deal is agreed or only proposed, and who still has to approve it.',[['Raising capital','/corporate-finance/raising-capital'],['Company valuation','/corporate-finance/company-valuation'],['SEC filings','/markets/filings']]],
  'fixed-income':['Government and company bonds, yields and credit. When yields rise, the prices of existing bonds fall.',[['Rates and bonds today','/markets/rates-bonds'],['Bond calculator','/tools/bond-calculator'],['Money and rates','/financial-system/money-and-rates']]],
  etfs:['Exchange-traded funds: launches, flows, costs and results. Compare what a fund holds, not only its name.',[['ETF prices today','/markets/etfs'],['Compare funds','/tools/fund-comparison'],['Compare investments','/markets/compare']]],
  forex:['The dollar, the euro, the yen and other currencies, and the policies that move them.',[['Exchange rates today','/markets/exchange-rates'],['Currency converter','/markets/currencies'],['Central bank rates','/tools/interest-rates']]],
  crypto:['Bitcoin, ether, stablecoins and the rules around them. Prices can move sharply at any hour.',[['Crypto overview','/markets/crypto'],['Crypto profit and loss','/tools/crypto'],['Crypto basics','/learn/crypto-howto']]],
  stocks:['Share prices, company results and the mood of the market. Compare a move with the whole sector before drawing a conclusion.',[['Stock prices today','/markets/stocks'],['Screener','/screener'],['Earnings Calendar','/earnings']]],
  commodities:['Oil, gas, gold, metals and crops, from supply and weather to storage and shipping.',[['Commodity prices today','/markets/commodities'],['Official price series','/financial-system/commodity-prices'],['Trader positions','/markets/cot']]],
  'private-markets':['Private equity, venture capital and private credit. Private values are estimates, updated less often than market prices.',[['Hedge funds and private credit','/financial-system/hedge-funds-and-private-credit'],['Private fund returns','/tools/private-fund-returns'],['Startup cap table','/corporate-finance/startup-funding']]],
  wealth:['How large fortunes are made, managed, taxed and passed on, and what that means for everyone else.',[['Net worth tracker','/personal-finance/net-worth'],['Estate records','/personal-finance/estate-planner'],['Investment allocation','/personal-finance/investment-allocation']]],
  'management-work':['Jobs, pay, offices and the people who run companies.',[['Income and spending','/personal-finance/income-and-expenses'],['Business budget','/corporate-finance/business-budget'],['US jobs data','/markets/economic-data']]],
  cities:['Housing, transport and planning in the places where people live and work.',[['Local News','/news/local-news'],['Housing Market','/news/housing-market'],['Property tax and budgets','/public-finance/budget-tracker']]],
  equality:['Pay, rights and access to opportunity. Check who was counted and what was compared.',[['Compare governments','/public-finance'],['US economic data','/markets/economic-data'],['Financial Education','/news/financial-education']]],
  law:['Court rulings, new rules and settlements that affect companies and consumers. A lawsuit is a claim until a court decides.',[['Regulators and central banks','/financial-system'],['SEC filings','/markets/filings'],['Politics & Policy','/news/politics']]],
  investigations:['Inquiries, whistleblowers and court cases. An investigation is not a finding of guilt.',[['Submit a tip','/submit-a-tip'],['SEC filings','/markets/filings'],['Fraud checkup','/personal-finance/security-checkup']]],
  weekend:['Slower reading for days off: travel, food, books, film, music and art.',[['Weekly Edition','/news/weekly-edition'],['Puzzles & Games','/news/puzzles'],['Podcasts','/audio#podcasts']]]
};
const services=[
  ['weather','Weather','Explore a city on the globe, compare forecasts and check local conditions.'],
  ['news/newsletters','Newsletters','Create a personal briefing from the sections you follow and read it here each morning.'],
  ['news/puzzles','Puzzles & Games','A daily finance challenge, word clues, trivia, market math and sudoku, with scores and streaks saved in your browser.']
];
const PUZZLES_VERSION='20261221-puzzles-1';
const PUZZLES_HEAD='<link rel="stylesheet" href="/assets/css/puzzles.css?v='+PUZZLES_VERSION+'">\n<script defer src="/assets/js/puzzles.js?v='+PUZZLES_VERSION+'"></script>\n';
// Destinations with their own pre-rendered knowledge content (content/sections/<slug>.html), rendered into the
// page at build time so it is crawlable without JavaScript, plus the scripts and styles that power it.
const SECTION_CONTENT={
  taxes:{title:'Tax Center: 2026 Tax Brackets, How to File & Tax Calculators',
    description:'Tax year 2026 brackets, standard deduction and capital gains rates from the IRS, a 20-step filing guide, where to file free, key dates, common forms and federal tax, capital gains, self-employment, paycheck and quarterly estimate calculators.',
    scripts:['tax-engine','tax-center'],css:'tax-center',version:'20261220-tax-center-1',
    faq:[['When can I file my 2026 return?','The IRS normally starts accepting returns in late January and announces the exact date in January. The deadline is April 15, 2027.'],
      ['Does a raise push all my income into a higher bracket?','No. Only the dollars above a bracket threshold are taxed at the higher rate.'],
      ['Can FYNX file my taxes?','No. FYNX explains the rules and estimates your tax; file through IRS Free File, VITA or TCE, tax software or a paid preparer.']]}
};
function sectionContent(root,slug){
  const meta=SECTION_CONTENT[slug];
  const file=path.join(root,'content/sections/'+slug+'.html');
  if(!meta||!fs.existsSync(file))return null;
  const v='?v='+meta.version;
  const head=(meta.css?'<link rel="stylesheet" href="/assets/css/'+meta.css+'.css'+v+'">\n':'')+
    meta.scripts.map(s=>'<script defer src="/assets/js/'+s+'.js'+v+'"></script>').join('\n')+'\n'+
    (meta.faq?'<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@type':'FAQPage',mainEntity:meta.faq.map(([q,a])=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))})+'</script>\n':'');
  return {...meta,head,html:fs.readFileSync(file,'utf8')};
}
const LOCAL_VERSION='20261225-places-1';
const isPlacePage=slug=>/^(?:local|state|country|region)-/.test(slug);
function localContent(root,slug){
  if(!isPlacePage(slug))return null;
  const {CITIES,STATES,COUNTRIES,REGIONS,find}=require(path.join(root,'assets/js/local-news.js'));
  const head='<link rel="stylesheet" href="/assets/css/local-news.css?v='+LOCAL_VERSION+'">\n<script defer src="/assets/js/places.js?v='+LOCAL_VERSION+'"></script>\n<script defer src="/assets/js/local-news.js?v='+LOCAL_VERSION+'"></script>\n';
  const card=(p,note)=>'<li><a href="/news/'+(p.key||'local-'+p.id)+'"><strong>'+esc(p.name)+'</strong><span>'+esc(note)+'</span></a></li>';
  const group=(title,cards)=>'<section data-local-group><h3>'+esc(title)+'</h3><ul class="ln-cities">'+cards.join('')+'</ul></section>';
  if(slug==='local-news'){
    return {title:'Local News for All 50 US States: Headlines, Weather and Alerts',
      description:'Choose your state for local news, videos, National Weather Service forecasts and alerts, and state facts. All 50 US states, plus pages for '+CITIES.map(c=>c.name).join(', ')+'.',
      heading:'Local News',related:CITIES.map(c=>'local-'+c.id),
      deck:'Choose the state where you live for its news, videos, weather and information.',
      head,html:'<section class="ln-hub" data-local-hub="us" aria-labelledby="lnHubTitle"><h2 id="lnHubTitle">Choose your state</h2>'+
        group('States',STATES.map(p=>card(p,p.capital)))+group('City pages',CITIES.map(c=>card(c,c.state)))+
        '<p class="ln-note">A story appears on a state page when its headline names the state or one of its main cities, or when a local newsroom reports on the state. Weather and alerts come from the National Weather Service.</p></section>'};
  }
  if(slug==='country-news'){
    const inRegion=r=>COUNTRIES.filter(c=>c.regions[0]===r.id).map(c=>card(c,c.capital));
    const rest=ids=>ids.map(id=>find('country-'+id)).map(c=>card(c,c.capital));
    return {title:'Country News: Headlines, Videos and Weather by Country and Region',
      description:'Choose a country or region for its latest headlines, videos, city forecasts and economic facts: '+COUNTRIES.length+' countries and territories, plus Europe, Asia, the Middle East, Africa and Latin America.',
      heading:'Country News',related:REGIONS.map(r=>'region-'+r.id),
      head,html:'<section class="ln-hub" data-local-hub="world" aria-labelledby="lnHubTitle"><h2 id="lnHubTitle">Choose a country or region</h2>'+
        group('Regions',REGIONS.map(r=>card(r,r.members.length+' countries and territories')))+group('North America',rest(['united-states','canada']))+
        REGIONS.map(r=>group(r.name,inRegion(r))).join('')+group('Oceania',rest(['australia','new-zealand']))+
        '<p class="ln-note">A story appears on a page when its headline names the country, its people or one of its main cities. A region page collects the stories of its countries. Forecasts come from MET Norway and country facts from the World Bank.</p></section>'};
  }
  const place=find(slug);
  if(place){
    const state=place.kind==='state', the=/^(?:United|Netherlands|Philippines|Middle|Palestinian|Dominican)/.test(place.name)?'the '+place.name:place.name;
    return {title:state?place.name+' State News, Weather & Alerts':place.name+' News, Videos & Weather',
      description:state?place.name+' news from across the state: politics, business, public safety, schools, housing, sports and events, with videos, National Weather Service forecasts for '+place.cities.map(c=>c[0]).join(', ')+', statewide alerts and state facts.'
        :'Latest news about '+the+': headlines, videos, weather in '+place.cities.map(c=>c[0]).join(', ')+' and '+(place.kind==='region'?'facts for each country in the region.':'key economic facts.'),
      deck:state?'Reporting from across '+place.name+', with videos, National Weather Service forecasts and statewide alerts.':'Headlines about '+the+', with videos, city forecasts and key facts.',
      about:{'@type':state?'State':place.kind==='country'?'Country':'Place',name:place.name},
      related:state?CITIES.filter(c=>c.state===place.state).map(c=>'local-'+c.id):place.kind==='country'?place.regions.map(r=>'region-'+r):place.members,
      head,html:'<div class="ln-app" data-local-news="'+slug+'"><noscript><p>Weather, videos and facts need JavaScript. Stories are listed below.</p></noscript></div>'};
  }
  const c=CITIES.find(x=>'local-'+x.id===slug); if(!c)return null;
  return {title:c.name+' Local News, Weather & Alerts',
    description:c.name+', '+c.state+' local news: politics, business, public safety, transportation, schools, housing, sports and events, with National Weather Service forecasts and alerts.',
    about:{'@type':'City',name:c.name},
    related:['state-'+STATES.find(s=>s.state===c.state).id,...CITIES.filter(x=>x!==c).map(x=>'local-'+x.id)],
    head,html:'<div class="ln-app" data-local-news="'+c.id+'"><noscript><p>Weather and city tools need JavaScript. Local stories are listed below.</p></noscript></div>'};
}
// Real Estate pages: property calculators (formulas and UI) and FRED housing indicators.
const EDITION_VERSION='20261221-editions-1';
const EDITION_HEAD='<link rel="stylesheet" href="/assets/css/editions.css?v='+EDITION_VERSION+'">\n'+
  '<script defer src="/assets/js/editions.js?v='+EDITION_VERSION+'"></script>\n';
const PROPERTY_VERSION='20261221-property-tools-2';
const PROPERTY_HEAD='<link rel="stylesheet" href="/assets/css/property-tools.css?v='+PROPERTY_VERSION+'">\n'+
  '<script defer src="/assets/js/property-calc.js?v='+PROPERTY_VERSION+'"></script>\n<script defer src="/assets/js/property-tools.js?v='+PROPERTY_VERSION+'"></script>\n';
// Earth & Science, Health and Lifestyle & Culture desks with reference panels (assets/js/desk-modules.js), placed under
// the stories so they never move the page while loading.
const DESK_MODULES=new Set(['earth','natural-disasters','oceans','climate','climate-solutions','environmental-research','sustainable-business',
  'green-living','space','science','health','medical-research','public-health','healthcare-industry','nutrition','fitness','mental-health',
  'arts','architecture','design','fashion','style','books','travel','basketball','american-football','baseball','hockey','teams-players']);
const DESK_VERSION='20261221-desk-modules-1';
const DESK_HEAD='<link rel="stylesheet" href="/assets/css/desk-modules.css?v='+DESK_VERSION+'">\n<script defer src="/assets/js/desk-modules.js?v='+DESK_VERSION+'"></script>\n';
function build(root) {
  // Lightweight public resources retain their original links, controls and themes.
  // Use a single compact masthead for pages without the full newsroom shell.
  for (const file of require('./public-site-files.cjs').publicSiteFiles(root)) {
    if (/^(?:api\/|profile\/|auth\/|terminal|pro(?:[.-]|\/)|funded|intelligence\/)/.test(file)) continue;
    const target=path.join(root,file);
    const html=fs.readFileSync(target,'utf8');
    if (html.includes('terminal-header.js') || html.includes('fw-compact') ||
      !/<header(?: class="(?:discovery-header|company-header|site-resource-header|product-guide-header|fp-directory-header)")?>/.test(html)) continue;
    if (!/<(?:a|div)[^>]+(?:class="(?:logo|brand|company-wordmark|site-wordmark|discovery-brand)"|aria-label="FYNX Finance World home")/.test(html)) continue;
    const compact='<div class="fw-compact" role="banner"><a class="terminal-brand" href="/" aria-label="FYNX Finance World home">FYNX</a><a class="terminal-account-profile" href="/profile">My Account</a></div>';
    fs.writeFileSync(target,html.replace('</head>','<link rel="stylesheet" href="/assets/css/public-menu.css"><script type="module">import { mount } from "/assets/js/public-menu.js";mount();</script></head>').replace(/<header(?=[ >])/,compact+'<header'));
  }
  const template=fs.readFileSync(path.join(root,'news/economics.html'),'utf8');
  function line(prefix) {
    const found=template.split('\n').find(s=>s.startsWith(prefix));
    if(!found)throw Error('Newsroom shell missing '+prefix);
    return found;
  }
  const head=template.slice(0,template.indexOf('<script type="application/ld+json">'));
  function write(file,title,description,content,script,extraHead='') {
    if(content.includes('<div data-world-feature="edition">'))extraHead+=EDITION_HEAD;
    const out=head.replace(/<script src="\/assets\/js\/newsroom-page\.js[^>]+><\/script>/,'')+
      '<title>'+esc(title)+' | FYNX Finance World</title>\n<meta name="description" content="'+esc(description)+'">\n'+extraHead+
      '<link rel="canonical" href="https://www.fynxfinanceworld.com/'+file+'">\n'+
      '<link rel="stylesheet" href="/assets/css/sections.css">\n'+
      line('<!-- company-products:assets:start -->')+'\n'+
      '<script defer src="/assets/js/public-sections.js"></script>\n'+
      (script==='sports'?'<link rel="stylesheet" href="/assets/css/sports.css"><script defer src="/assets/js/sports-data.js"></script><script defer src="/assets/js/sports-photos.js"></script>\n':'')+
      (script?'<script defer src="/assets/js/'+script+'.js"></script>\n':'')+
      '</head>\n'+line('<body ')+'\n'+line('<!-- company-products:launch:start -->')+'\n'+
      '<a class="newsroom-skip" href="#newsroom-main">Skip to content</a>\n'+
      line('<header class="discovery-header"')+'\n'+line('<nav class="terminal-navigation"')+'\n'+
      content+'\n'+template.slice(template.indexOf('<footer class="newsroom-footer"'));
    fs.writeFileSync(path.join(root,file+'.html'),out);
  }
  function links(entries) {
    return entries.map(e=>'<a href="'+e.path+'">'+esc(e.label)+'</a>').join('');
  }
  for(const group of groups)for(const e of group.entries.filter(row=>row.build)){
    const {slug,label}=e;
    const extra=sectionContent(root,slug)||localContent(root,slug);
    // A place page links its hub and the places around it; the full list is on the hub and in the menu.
    const name=extra?.heading||label, title=esc(name), siblings=group.entries.filter(row=>row!==e&&(!extra?.related||row===group.entries[0]||extra.related.includes(row.slug)));
    const isSport=group.title==='Sports';
    const details=DESK_DETAILS[slug], guide=isSport?sports[slug][0]:details?details[0]:guides[group.title];
    const description=extra?.description||label+' news and analysis from FYNX Finance World. '+guide;
    const feature=isSport?'sports':group.title==='Real Estate'?'property':
      /-edition$/.test(slug)?'edition':slug==='earth-documentaries'?'films':'';
    const titlebar='<nav class="newsroom-breadcrumb" aria-label="Breadcrumb"><a href="/news">News</a> / <span>'+esc(group.title)+'</span></nav>'+
      '<header class="newsroom-heading"><div><p class="newsroom-kicker">FYNX / '+esc(group.title)+'</p><h1>'+title+'</h1><p class="newsroom-deck">'+esc(extra?.deck||guide)+'</p></div>'+
      '<div class="newsroom-edition-context"><span data-newsroom-edition></span></div></header>';
    const content=[
      '<main class="newsroom-main" id="newsroom-main" data-newsroom-page="'+slug+'">',
      titlebar,
      '<details class="world-topics"><summary>Explore '+esc(group.title)+'</summary><nav>'+links(siblings)+'</nav></details>',
      extra?extra.html:'',
      extra?'<h2 class="newsroom-section-label" id="latest-'+slug+'-news">Latest '+esc(extra.heading?extra.heading.toLowerCase().replace(/ news$/,''):extra.about?.name||label.toLowerCase())+' news</h2>':'',
      feature?'<div data-world-feature="'+feature+'"></div>':'',
      line('<div class="newsroom-toolbar">').replace(/<button[^>]+data-newsroom-follow[^>]*>.*?<\/button>/,'').replace('economics reporting','reporting'),
      '<div class="newsroom-layout"><div class="newsroom-reporting" data-newsroom-stories aria-busy="true">',
      '<section class="newsroom-featured" aria-label="Featured coverage"><div data-newsroom-lead></div><div class="newsroom-secondary" data-newsroom-secondary hidden></div></section>',
      line('<section class="newsroom-latest"'),'</div>',
      '<aside class="newsroom-rail">'+(details?'<section><div class="newsroom-section-rule"><h2>Tools and prices</h2></div><nav class="world-rail">'+links(details[1].map(([label,path])=>({label,path})))+'</nav></section>':'')+'<section><div class="newsroom-section-rule"><h2>More in '+esc(group.title)+'</h2></div><nav class="world-rail">'+links(siblings)+'</nav></section>',
      '<section><div class="newsroom-section-rule"><h2>About this coverage</h2></div><p class="newsroom-rail-intro">Publisher headlines come from a global index. Check each source and publication date. Earlier reports may describe conditions that have changed.</p></section></aside></div>',
      DESK_MODULES.has(slug)?'<div class="dm" data-desk-module="'+slug+'" aria-label="'+esc(label)+' reference data"></div>':'',
      '<script type="application/json" id="newsroom-config">'+JSON.stringify({id:slug,category:slug,title:name,section:true})+'</script>',
      // Structured data: where the page sits (BreadcrumbList) and what it is (a collection of reporting on one subject).
      '<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@graph':[
        {'@type':'BreadcrumbList',itemListElement:[
          {'@type':'ListItem',position:1,name:'News',item:'https://fynxnews.com/news'},
          {'@type':'ListItem',position:2,name:group.title,item:'https://fynxnews.com/news/'+(group.entries.find(row=>row.build)?.slug||slug)},
          {'@type':'ListItem',position:3,name:label,item:'https://fynxnews.com/news/'+slug}]},
        {'@type':'CollectionPage',name:extra?.title||label,description,url:'https://fynxnews.com/news/'+slug,inLanguage:'en',
          isPartOf:{'@type':'WebSite',name:'FYNX',url:'https://fynxnews.com/'},
          ...(extra?.about?{about:extra.about}:{})}]}).replace(/</g,'\\u003c')+'</script>',
      '<script src="/assets/js/newsroom-page.js" defer></script>','</main>'
    ].join('\n');
    write('news/'+slug,extra?.title||label,description,content,isSport?'sports':feature?'world-features':'',(extra?.head||'')+(feature==='property'?PROPERTY_HEAD:'')+(DESK_MODULES.has(slug)?DESK_HEAD:''));
  }
  for(const [file,title,description] of services){
    write(file,title,description,'<main class="newsroom-main" id="newsroom-main"><header class="newsroom-heading"><div><p class="newsroom-kicker">FYNX / Finance World</p><h1>'+title+'</h1><p class="newsroom-deck">'+description+'</p></div></header><div data-world-feature="'+file.split('/').pop()+'"></div><noscript>Enable JavaScript to use this interactive page.</noscript></main>',file==='weather'?'world-weather':'world-features',file==='news/puzzles'?PUZZLES_HEAD:'');
  }
}
module.exports={build};
if(require.main===module) build(path.resolve(__dirname,'..'));
