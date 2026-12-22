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
  'Local News':'Reporting from your city and its metro area, with National Weather Service forecasts and alerts.'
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
const LOCAL_VERSION='20261221-local-cls-1';
function localContent(root,slug){
  if(!slug.startsWith('local-'))return null;
  const {CITIES}=require(path.join(root,'assets/js/local-news.js'));
  const head='<link rel="stylesheet" href="/assets/css/local-news.css?v='+LOCAL_VERSION+'">\n<script defer src="/assets/js/local-news.js?v='+LOCAL_VERSION+'"></script>\n';
  if(slug==='local-news'){
    const cards=CITIES.map(c=>'<li><a href="/news/local-'+c.id+'"><strong>'+esc(c.name)+'</strong><span>'+esc(c.state)+' · local news, weather and alerts</span></a></li>').join('');
    return {title:'Local News: San Francisco, Philadelphia, Chicago, Houston, Los Angeles, New York and more',
      description:'Local news, National Weather Service forecasts and alerts for '+CITIES.map(c=>c.name).join(', ')+'. Save your cities and set a default.',
      head,html:'<section class="ln-hub" data-local-hub aria-labelledby="lnHubTitle"><h2 id="lnHubTitle">Choose a city</h2><ul class="ln-cities">'+cards+'</ul><p class="ln-note">Stories appear here when the headline names the city or a place in its metro area, or when a local newsroom reports on its state. Weather and alerts come from the National Weather Service. More cities are being added.</p></section>'};
  }
  const c=CITIES.find(x=>'local-'+x.id===slug); if(!c)return null;
  return {title:c.name+' Local News, Weather & Alerts',
    description:c.name+', '+c.state+' local news: politics, business, public safety, transportation, schools, housing, sports and events, with National Weather Service forecasts and alerts.',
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
    const title=esc(label), siblings=group.entries.filter(row=>row!==e);
    const extra=sectionContent(root,slug)||localContent(root,slug);
    const isSport=group.title==='Sports';
    const guide=isSport?sports[slug][0]:guides[group.title];
    const description=extra?.description||label+' news and analysis from FYNX Finance World. '+guide;
    const feature=isSport?'sports':group.title==='Real Estate'?'property':
      /-edition$/.test(slug)?'edition':slug==='earth-documentaries'?'films':'';
    const titlebar='<nav class="newsroom-breadcrumb" aria-label="Breadcrumb"><a href="/news">News</a> / <span>'+esc(group.title)+'</span></nav>'+
      '<header class="newsroom-heading"><div><p class="newsroom-kicker">FYNX / '+esc(group.title)+'</p><h1>'+title+'</h1><p class="newsroom-deck">'+esc(guide)+'</p></div>'+
      '<div class="newsroom-edition-context"><span data-newsroom-edition></span></div></header>';
    const content=[
      '<main class="newsroom-main" id="newsroom-main" data-newsroom-page="'+slug+'">',
      titlebar,
      '<details class="world-topics"><summary>Explore '+esc(group.title)+'</summary><nav>'+links(siblings)+'</nav></details>',
      extra?extra.html:'',
      extra?'<h2 class="newsroom-section-label" id="latest-'+slug+'-news">Latest '+esc(label.toLowerCase())+' news</h2>':'',
      feature?'<div data-world-feature="'+feature+'"></div>':'',
      line('<div class="newsroom-toolbar">').replace(/<button[^>]+data-newsroom-follow[^>]*>.*?<\/button>/,'').replace('economics reporting','reporting'),
      '<div class="newsroom-layout"><div class="newsroom-reporting" data-newsroom-stories aria-busy="true">',
      '<section class="newsroom-featured" aria-label="Featured coverage"><div data-newsroom-lead></div><div class="newsroom-secondary" data-newsroom-secondary hidden></div></section>',
      line('<section class="newsroom-latest"'),'</div>',
      '<aside class="newsroom-rail"><section><div class="newsroom-section-rule"><h2>More in '+esc(group.title)+'</h2></div><nav class="world-rail">'+links(siblings)+'</nav></section>',
      '<section><div class="newsroom-section-rule"><h2>About this coverage</h2></div><p class="newsroom-rail-intro">Publisher headlines come from a global index. Check each source and publication date. Earlier reports may describe conditions that have changed.</p></section></aside></div>',
      DESK_MODULES.has(slug)?'<div class="dm" data-desk-module="'+slug+'" aria-label="'+esc(label)+' reference data"></div>':'',
      '<script type="application/json" id="newsroom-config">'+JSON.stringify({id:slug,category:slug,title:label,section:true})+'</script>',
      // Structured data: where the page sits (BreadcrumbList) and what it is (a collection of reporting on one subject).
      '<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@graph':[
        {'@type':'BreadcrumbList',itemListElement:[
          {'@type':'ListItem',position:1,name:'News',item:'https://fynxnews.com/news'},
          {'@type':'ListItem',position:2,name:group.title,item:'https://fynxnews.com/news/'+(group.entries.find(row=>row.build)?.slug||slug)},
          {'@type':'ListItem',position:3,name:label,item:'https://fynxnews.com/news/'+slug}]},
        {'@type':'CollectionPage',name:extra?.title||label,description,url:'https://fynxnews.com/news/'+slug,inLanguage:'en',
          isPartOf:{'@type':'WebSite',name:'FYNX',url:'https://fynxnews.com/'},
          ...(slug.startsWith('local-')&&slug!=='local-news'?{about:{'@type':'City',name:label}}:{})}]}).replace(/</g,'\\u003c')+'</script>',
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
