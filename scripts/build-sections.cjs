'use strict';
const fs=require('node:fs');
const path=require('node:path');
const sports=require('../assets/js/sports-data.js').desks;
const {groups}=require('../assets/js/public-sections.js');
const {SITE}=require('./build-site-metadata.cjs');
const esc=value=>value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
const guides={
  'Earth & Science':'Explore discoveries and field reporting. Check where evidence was gathered and whether the findings have been replicated.',
  'Real Estate':'Follow listings, financing and development. Compare local prices and financing costs over the same period.',
  'Personal Finance':'Explore changes that affect household budgets. Check fees, eligibility and the rules in your country.',
  'Health':'Research, policy and public health reporting. Check study design, population and limitations with the original source.',
  'Lifestyle & Culture':'Discover new releases, reviews and the people shaping culture around the world.',
  'Top stories':'Track the latest developments and compare coverage across publishers.',
  'Editions & more':'Read a selection of reporting with dated sources and links to the full coverage.',
  'Politics & Government':'Decisions in Washington and what they change. Compare coverage and read the official record.',
  'World Affairs':'Economies, alliances and conflicts between countries. Compare what each side says with independent reporting.',
  'Business & Industries':'Companies, owners and the industries they work in. Compare the headline with filings and official figures.',
  'Tech & Innovation':'Products, platforms and the money behind them. Check what has shipped and what is only planned.',
  'Leadership & Careers':'Work, pay and the people who run organizations. Check who was studied and when.',
  'Wealth & Investing':'Fortunes, funds and financial firms. Check fees, dates and who is paying for the advice.',
  'Law':'Courts, cases and the lawyers who argue them. Check whether a ruling is final.',
  'Sustainability':'Energy, land and climate money. Compare the promise with what was built or paid.',
  'Opinion & Letters':'Arguments from writers, papers and readers. Check the facts behind the view.',
  'Markets':'News on what moves prices, beside the prices themselves.',
  'Work & Life':'How people live and are treated, and what it costs.',
  'Local News':'Reporting from your city and its metro area, with National Weather Service forecasts and alerts.',
  'Country News':'Headlines, videos, weather and key facts for the country or region you choose.'
};
// file, heading, search title, description, and what the page says before its script runs
// Space for each interactive part on desktop and phone, so the text under it does not move when it opens.
const SPACE={weather:[595,824],'news/newsletters':[262,941],'news/puzzles':[523,627]};
const services=[
  ['weather','Weather','World Weather Map: City Forecasts, Wind & Alerts','Search any city for its forecast, hourly temperature, rain and wind. See conditions on a world map, and open the weather page of any US state or country.',()=>weatherLinks()],
  ['news/newsletters','Newsletters','Build Your Own News Briefing','Choose the news sections you follow and read one briefing each morning, with the top stories of each section. No email address needed.',()=>note('How the briefing works',[
    ['Choose your sections','Tick the desks you care about, from finance and technology to health and sports. Your choice stays in this browser.'],
    ['Read it here','Each desk shows its three latest stories, with the publisher and the time. A story that fits two desks appears once.'],
    ['No email needed','Nothing is sent to your inbox and no address is asked for. Come back to this page when you want the next briefing.']],
    [['Your News','Follow topics and save stories.','/news/your-news'],['Daily Edition','One short selection for today.','/news/daily-edition'],['Morning Note','What changed overnight in the markets.','/research/morning-note']])],
  ['news/puzzles','Puzzles & Games','Daily Crossword, Sudoku & Finance Trivia Games','Play a free daily crossword, sudoku, finance trivia, word search, finance cipher, word clues and market math. New every day, with scores and streaks saved in your browser.',()=>note('How to play',[
    ['Daily challenge','Five questions on money and markets, one try each. Your score counts toward a streak that grows when you come back tomorrow.'],
    ['Crossword','A small grid with finance words, new every day. Tap a square to choose a word and type the answer.'],
    ['Sudoku','Fill each row, column and box with the numbers 1 to 9, once each. Choose a level, or play the daily grid.'],
    ['Word search and finance cipher','Find hidden finance words in a letter grid, or decode an original finance term.'],
    ['Trivia, word clues and market math','Pick a level and answer at your own speed. Each answer comes with a short explanation, so a wrong one teaches you something.']],
    [['Finance quizzes','Longer tests by subject.','/trading-quizzes'],['Glossary','Plain meanings for the words in the puzzles.','/trading-glossary'],['Lessons','Learn the ideas behind the questions.','/learn']])]
];
const ACTIONS=require('../content/section-actions.cjs');
const ACTION_HEAD='<link rel="stylesheet" href="/assets/css/section-actions.css?v=20261228-1">\n<script defer src="/assets/js/section-actions.js?v=20261228-1"></script>\n';
const PUZZLES_VERSION='20261228-forecast-1';
const PUZZLES_HEAD='<link rel="stylesheet" href="/assets/css/puzzles.css?v='+PUZZLES_VERSION+'">\n<script defer src="/assets/js/crossword.js?v='+PUZZLES_VERSION+'"></script>\n<script defer src="/assets/js/puzzles.js?v='+PUZZLES_VERSION+'"></script>\n';
// Destinations with their own pre-rendered knowledge content (content/sections/<slug>.html), rendered into the
// page at build time so it is crawlable without JavaScript, plus the scripts and styles that power it.
const SECTION_CONTENT={
  taxes:{title:'Tax Center: 2026 Tax Brackets, How to File & Tax Calculators',
    description:'Check 2026 federal tax brackets, deductions and filing dates. Estimate income tax, capital gains, self-employment and quarterly tax.',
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
const LOCAL_VERSION='20261225-world-1', LOCAL_CSS='/assets/css/local-news.css?v=20261226-profile-1';
// Topic sections: a reading guide, key terms, official sources and FYNX tools under the stories (content/topic-sections.cjs).
const TOPICS={...require('../content/topic-guides-more.cjs'),...require('../content/topic-sections.cjs'),...require('../content/market-sections.cjs')};
function topicGuide(slug,label){
  const topic=Object.hasOwn(TOPICS,slug)&&TOPICS[slug]; if(!topic)return '';
  const list=(rows,outside)=>rows.filter(row=>row[2]!=='/news/'+slug).map(([name,detail,url])=>'<a href="'+url+'"'+(outside?' rel="noopener"':'')+'><strong>'+esc(name)+' <span aria-hidden="true">'+(outside?'↗︎':'→')+'</span></strong><span>'+esc(detail)+'</span></a>').join('');
  return '<section class="newsroom-guide" aria-labelledby="topic-guide-title"><div class="newsroom-guide-intro"><p class="newsroom-kicker">FYNX READING GUIDE</p><h2 id="topic-guide-title">Before you act on a headline</h2><p>Three checks for '+esc(label.replace(/ Home$/,''))+' stories.</p></div><div class="newsroom-guide-points">'+
    topic.points.map(([title,text],i)=>'<article><span class="newsroom-guide-number">0'+(i+1)+'</span><h3>'+esc(title)+'</h3><p>'+esc(text)+'</p></article>').join('')+'</div></section>'+
    '<div class="dm dm-guide"><section class="dm-panel"><h2 class="dm-h">Key terms</h2><dl class="dm-terms">'+topic.terms.map(([term,text])=>'<div><dt>'+esc(term)+'</dt><dd>'+esc(text)+'</dd></div>').join('')+'</dl></section>'+
    '<section class="dm-panel"><h2 class="dm-h">Go to the source</h2><div class="newsroom-source-list">'+list(topic.sources,true)+'</div></section>'+
    '<section class="dm-panel"><h2 class="dm-h">FYNX tools for this topic</h2><div class="newsroom-source-list">'+list(topic.tools)+'</div></section></div>';
}
const {placeSummary,weatherLinks}=require('./place-summary.cjs');
const note=(title,rows,links)=>'<div class="dm dm-guide"><section class="dm-panel"><h2 class="dm-h">'+esc(title)+'</h2><dl class="dm-terms">'+rows.map(([t,d])=>'<div><dt>'+esc(t)+'</dt><dd>'+esc(d)+'</dd></div>').join('')+'</dl></section><section class="dm-panel"><h2 class="dm-h">Keep going</h2><div class="newsroom-source-list">'+links.map(([t,d,u])=>'<a href="'+u+'"><strong>'+esc(t)+' <span aria-hidden="true">→</span></strong><span>'+esc(d)+'</span></a>').join('')+'</div></section></div>';
const isPlacePage=slug=>/^(?:local|state|country|region)-/.test(slug);
function localContent(root,slug){
  if(!isPlacePage(slug))return null;
  const {CITIES,STATES,COUNTRIES,REGIONS,find}=require(path.join(root,'assets/js/local-news.js'));
  const head='<link rel="stylesheet" href="'+LOCAL_CSS+'">\n<script defer src="/assets/js/places.js?v='+LOCAL_VERSION+'"></script>\n<script defer src="/assets/js/local-news.js?v='+LOCAL_VERSION+'"></script>\n';
  const card=(p,note)=>'<li><a href="/news/'+(p.key||'local-'+p.id)+'"><strong>'+esc(p.name)+'</strong><span>'+esc(note)+'</span></a></li>';
  const group=(title,cards)=>'<section data-local-group><h3>'+esc(title)+'</h3><ul class="ln-cities">'+cards.join('')+'</ul></section>';
  if(slug==='local-news'){
    return {title:'Local News for All 50 US States: Headlines, Weather and Alerts',
      description:'Choose your state for local news, videos, weather forecasts and alerts: all 50 US states, plus '+CITIES.length+' city pages from New York to Los Angeles.',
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
      description:'Latest headlines, videos, city forecasts and economic facts for '+COUNTRIES.length+' countries and territories, from Europe and Asia to Africa and Latin America.',
      heading:'Country News',related:REGIONS.map(r=>'region-'+r.id),
      deck:'Choose a country or region for headlines, videos, local forecasts and economic data.',
      head,html:'<section class="ln-hub" data-local-hub="world" aria-labelledby="lnHubTitle"><h2 id="lnHubTitle">Choose a country or region</h2>'+
        group('Regions',REGIONS.map(r=>card(r,r.members.length+' countries and territories')))+group('North America',rest(['united-states','canada']))+
        REGIONS.filter(r=>r.id!=='americas'&&!r.combined).map(r=>group(r.name,inRegion(r))).join('')+group('Oceania',rest(['australia','new-zealand']))+
        '<p class="ln-note">A story appears on a page when its headline names the country, its people or one of its main cities. A region page collects the stories of its countries. Forecasts come from MET Norway and country facts from the World Bank.</p></section>'};
  }
  const place=find(slug);
  if(place){
    const state=place.kind==='state', the=/^(?:United|Netherlands|Philippines|Middle|Palestinian|Dominican|Americas)/.test(place.name)?'the '+place.name:place.name;
    return {title:state?place.name+' News Today: Headlines, Weather & Alerts':place.name+(place.name.length<20?' News Today: Headlines, Videos & Weather':' News Today, Videos & Weather'),
      description:state?place.name+' news today from local newsrooms: politics, business, safety, schools and sports, with statewide weather alerts and the latest jobs figures.'
        :'Latest news about '+the+': headlines, videos and weather in '+place.cities.slice(0,2).map(c=>c[0]).join(' and ')+', with '+(place.kind==='region'?'the size and growth of each economy.':'population, GDP, inflation and jobs figures.'),
      deck:state?'Reporting from across '+place.name+', with videos, National Weather Service forecasts and statewide alerts.':slug==='region-americas'?'Headlines from Canada, Mexico, the Caribbean and Central and South America. The United States has its own page.':'Headlines about '+the+', with videos, city forecasts and key facts.',
      about:{'@type':state?'State':place.kind==='country'?'Country':'Place',name:place.name},
      related:state?CITIES.filter(c=>c.state===place.state).map(c=>'local-'+c.id):place.kind==='country'?place.regions.map(r=>'region-'+r):place.members,
      profile:placeSummary(slug),head:head+DM_CSS,html:'<div class="ln-app" data-local-news="'+slug+'"></div>'};
  }
  const c=CITIES.find(x=>'local-'+x.id===slug); if(!c)return null;
  return {title:c.name+' News Today: Local Headlines & Weather',
    description:c.name+', '+c.state+' local news today: politics, business, safety, traffic, schools, housing and sports, with weather forecasts and alerts.',
    deck:'Local reporting from '+c.name+', '+c.state+', with National Weather Service forecasts and alerts.',
    about:{'@type':'City',name:c.name},
    related:['state-'+STATES.find(s=>s.state===c.state).id,...CITIES.filter(x=>x!==c).map(x=>'local-'+x.id)],
    profile:placeSummary(slug),head:head+DM_CSS,html:'<div class="ln-app" data-local-news="'+c.id+'"></div>'};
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
  'arts','architecture','design','fashion','style','books','travel','basketball','american-football','baseball','hockey','teams-players',
  'billionaires','wealth-management','white-house','etfs','private-equity','fintech','careers','future-of-work','colleges','women-in-business',
  'small-business','entrepreneurs','retail','manufacturing','aerospace-defense','transportation','food-business','media-industry','enterprise-tech','cloud-computing','law',
  'employment','government-spending','product-recalls','mutual-funds','airlines','hotels','cruises',
  'us-economy','central-banks','asset-management','telecom','legal-industry','recruitment','energy-transition','iran-conflict','business-travel','startup-hubs','skills-training']);
const DESK_VERSION='20261225-world-1';
const DESK_HEAD='<link rel="stylesheet" href="/assets/css/desk-modules.css?v='+DESK_VERSION+'">\n<script defer src="/assets/js/desk-modules.js?v='+DESK_VERSION+'"></script>\n';
// "Watches & Jewelry" alone does not say what the page is. Search results show this title.
const newsTitle=label=>/\b(?:news|edition|coverage|fact checks|letters|obituaries|press releases|documentaries|pictures|home|year ahead)\b/i.test(label)?label.replace(/ Home$/,' News'):label+' News';
const SECTION_TITLES={
  'united-states':'US National News, Politics & Economy',
  forex:'Forex News & Currency Markets',
  'live-coverage':'Live News Coverage & Breaking Updates',
  'year-ahead':'The Year Ahead in Business & Markets',
  pictures:'World News in Pictures & Photo Essays',
  'daily-edition':'Daily News Edition',
  'weekly-edition':'Weekly News Edition',
  'home-garden':'Home & Garden News',
  law:'Law News: Courts, Lawsuits & Regulation',
  'real-estate':'Real Estate News, Mortgage Rates & Calculators'
};
function sectionDescription(guide,topic){
  if(guide.length>=80||!topic?.terms?.length)return guide;
  const terms=topic.terms.slice(0,2).map(([term])=>'“'+term+'”').join(' and ');
  const description=guide+' Find definitions for '+terms+'.';
  return description.length<=160?description:guide;
}
// Menu groups mix tools, sibling desks and hubs. Only use an actual parent in the trail.
const SECTION_HUBS={
  'Banking & Credit':['Banking','banking'],
  Markets:['Markets','markets'], 'Politics & Government':['Politics & Policy','politics'],
  'World Affairs':['World','world'], 'Business & Industries':['Business','business'],
  Law:['Law & Courts','law'], 'Tech & Innovation':['Technology','technology'],
  'Wealth & Investing':['Finance','finance'], 'Local News':['Local News','local-news'],
  'Country News':['Country News','country-news'], Sports:['Sports','sports'],
  'Real Estate':['Real Estate','real-estate'], Health:['Health','health'],
  'Personal Finance':['Personal Finance','personal-finance']
};
function sectionTrail(group,slug,name){
  const hub=SECTION_HUBS[group];
  const trail=[['News','/news']];
  if(hub&&hub[1]!==slug)trail.push([hub[0],'/news/'+hub[1]]);
  trail.push([name,'/news/'+slug]);
  return trail;
}
function sectionSchema(trail,title,description,about){
  const graph=[
    {'@type':'BreadcrumbList',itemListElement:trail.map(([name,url],i)=>({'@type':'ListItem',position:i+1,name,item:SITE+url}))},
    {'@type':'CollectionPage',name:title,description,url:SITE+trail.at(-1)[1],inLanguage:'en',
      isPartOf:{'@type':'WebSite',name:'FYNX',url:SITE+'/'},...(about?{about}:{})}
  ];
  // The metadata pass reads the head, so it can keep this graph in sync with the canonical and social tags.
  return '<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@graph':graph}).replace(/</g,'\\u003c')+'</script>\n';
}
const DM_CSS=DESK_HEAD.split('\n')[0]+'\n';
function build(root) {
  // Pages with an older header, or none, get the same masthead as the other tools.
  const LEGACY=new Set(['tools/breakeven.html','tools/interest-rates.html','tools/economic-indicators-heatmap.html','tools/market-hours.html','risk-management.html','trading-psychology.html']);
  // Lightweight public resources retain their original links, controls and themes.
  // Use a single compact masthead for pages without the full newsroom shell.
  for (const file of require('./public-site-files.cjs').publicSiteFiles(root)) {
    if (/^(?:api\/|profile\/|auth\/|terminal|pro(?:[.-]|\/)|funded|intelligence\/)/.test(file)) continue;
    const target=path.join(root,file);
    const html=fs.readFileSync(target,'utf8');
    if (html.includes('terminal-header.js') || html.includes('fw-compact')) continue;
    const legacy=LEGACY.has(file);
    if (!legacy && !/<header(?: class="(?:discovery-header|company-header|site-resource-header|product-guide-header|fp-directory-header)")?>/.test(html)) continue;
    if (!legacy && !/<(?:a|div)[^>]+(?:class="(?:logo|brand|company-wordmark|site-wordmark|discovery-brand)"|aria-label="FYNX Finance World home")/.test(html)) continue;
    const compact='<div class="fw-compact" role="banner"><a class="terminal-brand" href="/" aria-label="FYNX Finance World home">FYNX</a><a class="terminal-account-profile" href="/profile">My Account</a></div>';
    fs.writeFileSync(target,html.replace('</head>','<link rel="stylesheet" href="/assets/css/public-menu.css"><script type="module">import { mount } from "/assets/js/public-menu.js";mount();</script></head>').replace(legacy?/(<!-- company-products:launch:end -->)/:/(?=<header[ >])/,'$1'+compact));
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
      '<link rel="canonical" href="'+SITE+'/'+file+'">\n'+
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
    const name=extra?.heading||(slug==='united-states'?'US National News':label.replace(/ Home$/,'')), title=esc(name), siblings=group.entries.filter(row=>row!==e&&(!extra?.related||row===group.entries[0]||extra.related.includes(row.slug)));
    const isSport=group.title==='Sports';
    const topic=Object.hasOwn(TOPICS,slug)&&TOPICS[slug];
    const guide=isSport?sports[slug][0]:topic?topic.deck:guides[group.title];
    // Keep the editorial copy intact, including proper names and acronyms such as UN and MBA.
    const description=extra?.description||sectionDescription(guide,topic);
    const searchTitle=extra?.title||SECTION_TITLES[slug]||newsTitle(label);
    const trail=sectionTrail(group.title,slug,name);
    const breadcrumb=trail.map(([text,url],i)=>i===trail.length-1?'<span aria-current="page">'+esc(text)+'</span>':'<a href="'+url+'">'+esc(text)+'</a>').join(' / ');
    const feature=isSport?'sports':group.title==='Real Estate'?'property':
      /-edition$/.test(slug)?'edition':slug==='earth-documentaries'?'films':'';
    const titlebar='<nav class="newsroom-breadcrumb" aria-label="Breadcrumb">'+breadcrumb+'</nav>'+
      '<header class="newsroom-heading"><div><p class="newsroom-kicker">FYNX / '+esc(group.title)+'</p><h1>'+title+'</h1><p class="newsroom-deck">'+esc(extra?.deck||guide)+'</p></div>'+
      '<div class="newsroom-edition-context"><span data-newsroom-edition></span></div></header>';
    const content=[
      '<main class="newsroom-main" id="newsroom-main" data-newsroom-page="'+slug+'">',
      titlebar,
      '<details class="world-topics"><summary>Explore '+esc(group.title)+'</summary><nav>'+links(siblings)+'</nav></details>',
      ACTIONS[slug]||'',
      extra?extra.html:'',
      extra?'<h2 class="newsroom-section-label" id="latest-'+slug+'-news">Latest '+esc(extra.heading?extra.heading.toLowerCase().replace(/ news$/,''):extra.about?.name||label.toLowerCase())+' news</h2>':'',
      feature?'<div data-world-feature="'+feature+'"></div>':'',
      '<noscript><p class="newsroom-rail-intro">Enable JavaScript for live coverage and interactive tools. You can still <a href="/topics">browse all topics</a> or <a href="/intelligence/">read published market briefs</a>.</p></noscript>',
      line('<div class="newsroom-toolbar">').replace(/<button[^>]+data-newsroom-follow[^>]*>.*?<\/button>/,'').replace('economics reporting','reporting'),
      '<div class="newsroom-layout"><div class="newsroom-reporting" data-newsroom-stories aria-busy="true">',
      '<section class="newsroom-featured" aria-label="Featured coverage"><div data-newsroom-lead></div><div class="newsroom-secondary" data-newsroom-secondary hidden></div></section>',
      line('<section class="newsroom-latest"'),'</div>',
      '<aside class="newsroom-rail"><section><div class="newsroom-section-rule"><h2>More in '+esc(group.title)+'</h2></div><nav class="world-rail">'+links(siblings)+'</nav></section>',
      '<section><div class="newsroom-section-rule"><h2>About this coverage</h2></div><p class="newsroom-rail-intro">Publisher headlines come from a global index. Check each source and publication date. Earlier reports may describe conditions that have changed.</p></section></aside></div>',
      DESK_MODULES.has(slug)?'<div class="dm" data-desk-module="'+slug+'" aria-label="'+esc(label)+' reference data"></div>':'',
      extra?.profile||'',
      topicGuide(slug,label),
      '<script type="application/json" id="newsroom-config">'+JSON.stringify({id:slug,category:slug,title:name,section:true})+'</script>',
      '<script src="/assets/js/newsroom-page.js" defer></script>','</main>'
    ].join('\n');
    const sectionHead=sectionSchema(trail,searchTitle,description,extra?.about)+
      '<noscript><style>.newsroom-toolbar,[data-newsroom-stories]:not(:has([data-saved-leads])){display:none!important}.newsroom-layout{display:block}</style></noscript>\n';
    write('news/'+slug,searchTitle,description,content,isSport?'sports':feature?'world-features':'',sectionHead+(ACTIONS[slug]?ACTION_HEAD:'')+(extra?.head||'')+(feature==='property'?PROPERTY_HEAD:'')+(DESK_MODULES.has(slug)?DESK_HEAD:topic?DM_CSS:''));
  }
  for(const [file,title,name,description,after] of services){
    write(file,name,description,'<main class="newsroom-main" id="newsroom-main"><header class="newsroom-heading"><div><p class="newsroom-kicker">FYNX / Explore</p><h1>'+esc(title)+'</h1><p class="newsroom-deck">'+esc(description)+'</p></div></header><div data-world-feature="'+file.split('/').pop()+'"></div><noscript>Enable JavaScript to use this interactive page.</noscript>'+after()+'</main>',file==='weather'?'world-weather':'world-features',(file==='news/puzzles'?PUZZLES_HEAD:'')+DM_CSS+'<style>[data-world-feature]{min-height:'+SPACE[file][0]+'px}@media(max-width:767px){[data-world-feature]{min-height:'+SPACE[file][1]+'px}}</style>\n'+(file==='weather'?'<link rel="stylesheet" href="'+LOCAL_CSS+'">\n':''));
  }
}
module.exports={build};
if(require.main===module) build(path.resolve(__dirname,'..'));
