'use strict';
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const {live}=require('../../content/topic-products.cjs');
const institutions=require('../../content/institutions.cjs');
const {PATHS}=require('../../assets/js/desk/learn-paths-data.js');
const {subjectPaths}=require('./subjects.cjs');
const {esc,catName}=require('./layout.cjs');
const formulas=require('../../assets/js/wiki-formulas.js');
const {pairs}=require('./dictionary.cjs');

const alternateNames={
  diversification:['portfolio diversification'], cryptocurrency:['crypto'],
  'discounted-cash-flow':['DCF valuation'], 'risk-management':['managing risk'],
  'time-value-of-money':['TVM'], 'asset-allocation':['portfolio allocation'],
  'price-stability':['inflation and price stability']
};
const kinds={
  resource:'Research & reference',term:'Terms',comparison:'Side by side',formula:'Formulas',subject:'Subject paths',institution:'Institutions',book:'Books',country:'Countries',
  tool:'Tools & calculators',lesson:'Courses',video:'Video lessons',news:'News desks'
};
const extras=[
  ['/tools/economic-calendar#economic-calendar-feed','Economic calendar',['macroeconomic releases','economic events','scheduled releases']],
  ['/corporate-finance/dividends-and-buybacks','Dividends, buybacks and stock splits',['stock split','reverse split','share split','stock split calculator']],
  ['/tools/compound','Compound interest calculator',['compound interest','investment growth','compound growth']],
  ['/tools/options','Options payoff calculator',['options','option profit and loss']],
  ['/markets/dividends#income-form','Dividend income calculator',['dividend yield','dividend reinvestment']],
  ['/compare','Compare financial products',['banks','fees','financial products']],
  ['/tools/performance-analytics#returns','Portfolio performance analytics',['portfolio risk','annualized returns','Sharpe ratio','Sortino ratio']],
  ['/corporate-finance/company-valuation','Discounted cash flow valuation',['DCF','business valuation']],
  ['/corporate-finance/cost-of-capital','Weighted average cost of capital calculator',['WACC','cost of debt','cost of equity']]
];

function searchRows({records,articles:published=[]},books) {
  const rows=[],bySlug=new Map();
  const {terms}=require('../../scripts/finance-terms.cjs').load();
  const articles=new Map(published.map(a=>[a.slug,a]));
  for (const {slug,title,aliases,categories,category,definition,href,related,source,level,body} of records.values()) {
    const org=institutions[slug];
    const row={slug,title,aliases:[...new Set([...aliases,...(alternateNames[slug]||[])])],categories,label:catName(category),definition,href,related:[...related],source,level,body,language:'en',kind:org?'institution':'term'};
    if (source==='Finance Map') {
      const original=terms.get(slug);
      row.example=original?.example;
      if (original?.how?.startsWith('The formula is ')) row.formula=original.how;
    }
    if (source==='Wiki Dictionary') { row.example=records.get(slug).example; row.formula=formulas.find(slug)?.text; }
    const article=articles.get(slug);
    if (article) row.formula=article.sections.find(section=>section.formula)?.formula;
    if(org) {
      row.label=org[0]+' · '+org[1];
      row.aliases.push(org[0]+' '+org[1]);
    }
    rows.push(row);
    bySlug.set(slug,row);
  }
  for (const row of books.rows) rows.push({...row,kind:row.source==='Finance library'?'book':'country'});
  function add(kind,slug,title,href,definition,aliases=[],categories=[],related=[],level) {
    rows.push({kind,slug:kind+'-'+slug,title,aliases,categories,definition,href,related,level,source:kinds[kind],language:'en'});
  }
  add('resource','history','Financial history','/wiki/history','Trace financial crises, banking laws and changes in monetary systems.', ['Great Recession','Bretton Woods','Wall Street crash','Glass-Steagall'],['economics']);
  add('resource','growth','Real GDP growth in 2025','/wiki/growth-2025','Reproduce an economic study of growth across world regions.', ['macroeconomics','economic research'],['economics']);
  add('resource','professional','Professional resources','/wiki/professional','Practice worksheets, interview preparation, qualification guides and an editable valuation workbook.', ['investment policy statement','due diligence','client discussion','advisor resources','CFA','SIE'],['investing','corporate']);
  add('resource','practice','Daily quiz and flashcards','/wiki/practice','Test yourself on finance words with five new questions a day, or flip through flashcards by subject.',['quiz','flashcards','test yourself','practice questions'],['personal','investing']);
  for(const c of pairs(records)) add('comparison',c.key,c.title,c.route,c.line,[c.names.join(' versus '),c.names.join(' or '),'difference between '+c.names.join(' and ')],c.a.categories,[c.a.slug,c.b.slug]);
  for(const f of formulas.formulas) add('formula',f.slug,f.label+' formula','/wiki/formulas#'+f.slug,f.text,[records.get(f.slug).title+' formula',f.label+' calculator'],records.get(f.slug).categories,[f.slug]);
  const desks=new Map();
  for(const {title,slug,steps,keys,category,desk,href} of subjectPaths(records)) {
    add('subject',slug,title+' · reading order',href,steps.map(r=>r.title).join(' → '),[],[category],keys);
    if(!desks.has(desk)) desks.set(desk,[]);
    desks.get(desk).push({category,title});
    for(let i=1;i<keys.length;i++) {
      const prior=bySlug.get(keys[i-1]);
      if(!prior.related.includes(keys[i])) prior.related.push(keys[i]);
    }
  }
  for(const [desk,fields] of desks) {
    const name=desk.replace(/-/g,' ').replace(/^./,c=>c.toUpperCase());
    add('news',desk,name.endsWith(' news')?name:name+' news','/news/'+desk,
      'FYNX coverage related to '+fields.map(x=>x.title.toLowerCase()).join(', ')+'. Check each report’s date and source.',[],fields.map(x=>x.category));
  }
  // Collapse actions that land in the same product view. A section with a
  // distinct fragment (e.g. an amortization table) retains its deep link.
  const tools=new Map();
  for(const {url,action,terms} of live) {
    if(url.startsWith('/explore')) continue;
    if(!tools.has(url)) tools.set(url,{title:action,aliases:[],keys:new Set()});
    const group=tools.get(url);
    group.aliases.push(action);
    for(const key of terms) if(records.has(key)) group.keys.add(key);
  }
  // Derive shortcuts from the actual calculator directory. Merging a new
  // calculator release adds its links without inventing unavailable sections.
  const directory=JSDOM.fragment(fs.readFileSync(require.resolve('../../calculator.html'),'utf8'));
  for(const a of directory.querySelectorAll('#financeShortcuts a[href]')) {
    const url=a.getAttribute('href');
    if(!/^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*(?:#[a-zA-Z0-9-]+)?$/.test(url)) throw Error('Invalid calculator link');
    const group=tools.get(url)||{title:a.textContent.trim(),keys:new Set(),aliases:[]};
    group.aliases.push(a.textContent.trim());
    if(a.dataset.terms) group.keywords=a.dataset.terms;
    tools.set(url,group);
  }
  for(const [url,title,aliases] of extras) {
    const group=tools.get(url)||{keys:new Set(),aliases:[]};
    group.title=title;
    group.aliases.push(...aliases);
    tools.set(url,group);
  }
  for(const [url,{title,aliases,keys,keywords}] of tools) {
    const linked=[...keys].map(k=>records.get(k));
    const names=[...new Set([...aliases,...(keywords?[keywords]:[]),...linked.flatMap(r=>[r.title,...r.aliases])])];
    const labels=linked.map(r=>r.title).slice(0,5);
    add('tool',url.slice(1).replace(/[^a-z0-9]+/g,'-'),title,url,
      labels.length?'Apply concepts from '+labels.join(' · '):'Open '+url.split('/')[1].replace(/-/g,' ')+' · '+title,
      names.filter(a=>a!==title),[...new Set(linked.flatMap(r=>r.categories))],[...keys]);
  }
  for(const course of PATHS) {
    const {id,title,about,level}=course;
    const video=['corporate','valuation','philosophies'].includes(id);
    add(video?'video':'lesson',id,title,'/learn/paths#'+id,about+(video?' Includes a captioned video and transcript.':''),
      [title+' course',...(video?[title+' video']:[])],[],[],level);
  }
  return rows;
}

// The static fallback and client both use published references only. Reader
// questions, account data and market requests never enter this rotation.
function daily(records) {
  const day=[...records.values()].filter(r=>r.source==='Finance Map').sort((a,b)=>a.slug.localeCompare(b.slug,'en'));
  const first=day[0];
  if(!first) return '';
  return `<aside class="daily" aria-label="Term of the day"><div><small id="daily-label">Featured definition</small>
    <h2><a id="daily-term" href="${esc(first.href)}">${esc(first.title)}</a></h2>
    <p id="daily-definition">${esc(first.definition)}</p></div>
    <a class="button" href="/wiki/subjects">Explore 47 subjects</a></aside>`;
}
module.exports={searchRows,kinds,daily};
