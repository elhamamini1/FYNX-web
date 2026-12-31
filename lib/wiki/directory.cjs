'use strict';
const {categories} = require('./articles.cjs');
const {esc,icon,search,catName,categoryURL,item,date} = require('./layout.cjs');

const {history}=require('./history.cjs');
const {study}=require('./study.cjs');
const {professional}=require('./professional.cjs');
const {subjects} = require('./subjects.cjs');
const {kinds,daily} = require('./discovery.cjs');
const {library} = require('./library.cjs');

function directory({records,articles},preview,books=library()) {
  const pages=[subjects(records),history(records),study(),professional()];
  const sorted = [...records.values()].sort((a,b)=>a.title.localeCompare(b.title,'en'));
  const letters = Map.groupBy(sorted, r=>r.title[0].toUpperCase());
  const groups = Object.keys(categories).map(id=>[id, sorted.filter(r=>r.categories.includes(id))]).filter(([,rows])=>rows.length);
  const az = `<nav aria-label="Browse by letter" class="wrap alphabet"><a href="/wiki/a-z">A–Z Index</a><div>${[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c=>letters.has(c)?`<a href="/wiki/a-z#${c}">${c}</a>`:`<span aria-label="No entries for ${c}">${c}</span>`).join('')}</div></nav>`;
  const ribbon = (title,link,label)=>`<div class="section-title"><h2>${title}</h2>${link?`<a href="${link}">${label} ${icon('arrow')}</a>`:''}</div>`;
  const discipline = ([id,rows],full)=>`<a href="${categoryURL(id)}" class="discipline">
    ${icon(categories[id][2])}<div><strong>${esc(catName(id))}</strong>${full?`<span>${esc(categories[id][1])}</span><small>${rows.length} topics</small>`:''}</div>${icon('arrow')}</a>`;
  const recent = articles.slice().sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)).slice(0,5);
  const pe = records.get('private-equity');
  const picks = ['compound-interest','inflation','ebitda','wacc','venture-capital','bonds','diversification'].map(s=>records.get(s)).filter(Boolean).slice(0,4);
  const feature = articles.find(a=>a.slug===pe.slug);
  const pathways = [
    ['Beginner','Saving and investing','Start with a cash reserve, then see what happens when interest earns interest.',['emergency-fund','compound-interest','diversification']],
    ['Intermediate','Valuing a business','Move from operating earnings to the value of an entire company.',['ebitda','valuation-multiples','enterprise-value','discounted-cash-flow']],
    ['Professional','Deal analysis','Follow funding choices through a leveraged buyout and measure returns.',['capital-structure','leveraged-buyout','internal-rate-of-return']]
  ];
  pages.push({route:'/wiki',title:'FYNX Wiki',description:'Search FYNX Wiki, the financial encyclopedia. Browse finance, investing, business and economics by topic, discipline or learning level.',
    content:`<section class="hero">
    <div class="ornament">${icon('book')}</div><h1>The Financial Encyclopedia</h1>
    <p>Explore finance, markets, and economics in plain language.</p>
    ${search()}
    <div class="picks"><span>Explore</span>${picks.map(r=>`<a href="${esc(r.href)}">${esc(r.slug==='wacc'?'WACC':r.title)}</a>`).join('')}</div>
    </section>
    <div class="az">${az}</div>
    <div class="wrap landing">
    ${books.shelf}
    ${daily(records)}
    ${preview?'':`<details hidden class="wiki-shelf" id="reading-list">
      <summary>My reading list</summary>
      <p>Save a term from Finance Map or a guide from the Wiki. This list uses the same bookmarks as <a href="/home">Home</a>.</p>
      <div class="pair"><section><h2>Saved</h2><div data-workspace-saved></div></section>
      <section><h2>Recently opened</h2><div data-workspace-recent></div>
      <a href="/cookie-policy#cookie-settings">Personalization settings</a></section></div>
    </details>` }
    <nav class="topics wiki-desks" aria-label="Study and practice"><a href="/wiki/history">Financial history</a><a href="/wiki/growth-2025">Economic research</a><a href="/wiki/professional">Professional resources</a><a href="/compare">Compare products</a><a href="/paper-trading">Practice trading</a></nav>
    <div class="pair">
    <section>${ribbon(feature?'Featured article':'Featured topic')}
      <a class="feature" href="${pe.href}"><img src="/assets/img/wiki/deal.webp" width="680" height="680" alt="">
      <div><small>Private markets</small><h3>Private Equity</h3>
      <p>${esc(pe.definition)}</p><strong>${feature?feature.state.status==='published'?'Read article':'Read draft':'Open Finance Map'} ${icon('arrow')}</strong></div></a>
    </section>
    <section>${ribbon('Browse by category','/wiki/categories','View all')}
      <div class="disciplines">${groups.slice(0,8).map(g=>discipline(g,false)).join('')}</div>
    </section></div>
    <section>${ribbon('Learning pathways','/learn/paths','All courses')}
    <div class="paths">${pathways.map(([level,name,about,slugs],i)=>`<div><small>0${i+1} &nbsp; / &nbsp; ${level}</small><h3>${name}</h3><p>${i===0&&!records.has('compound-interest')?'Build an emergency fund and explore how to spread risk.':about}</p>
      ${slugs.map(s=>records.get(s)).filter(Boolean).map(r=>`<a href="${esc(r.href)}">${esc(r.title)} ${icon('arrow')}</a>`).join('')}</div>`).join('')}</div></section>
    ${recent.length?`<section>${ribbon(preview?'Recently updated · editorial preview':'Recently updated')}
      ${recent.map(a=>`<a class="recent" href="/wiki/${a.slug}"><strong>${esc(a.title)}</strong><span>${esc(catName(a.categories[0]))}</span>${date(a.updatedAt)}${icon('arrow')}</a>`).join('')}</section>`:''}
    <section class="missing"><h2>What should we cover next?</h2><a href="/wiki/suggest">Suggest a topic ${icon('arrow')}</a></section>
    </div>`});
  const heading=(title,lead)=>`<h1>${esc(title)}</h1><p class="intro">${esc(lead)}</p>`;
  const compact=rows=>`<ul class="compact">${rows.map(r=>`<li><a href="${esc(r.href)}">${esc(r.title)}<small>${esc(r.source)}</small></a></li>`).join('')}</ul>`;
  pages.push({route:'/wiki/a-z',title:'A–Z Index',description:'Find a financial concept by name across the FYNX Wiki, Finance Map and glossaries.',
    content:`<div class="wrap">${heading('A–Z Index','Browse by title. Search also finds alternative names and abbreviations.')}</div>
    <div class="az anchor">${az}</div><div class="wrap">${[...letters].map(([c,rows])=>`<section class="group letter" id="${esc(c)}"><h2>${esc(c)}<small>${rows.length} ${rows.length===1?'entry':'entries'}</small></h2>${compact(rows)}</section>`).join('')}</div>`});
  pages.push({route:'/wiki/categories',title:'Categories',description:'Explore the disciplines of finance and their subtopics, from household saving to global markets.',
    content:`<div class="wrap">${heading('Categories','Explore a discipline to find its subtopics and definitions. Some concepts span more than one field.')}<p class="intro"><a class="contrast" href="/wiki/subjects">Follow 47 reading sequences ${icon('arrow')}</a></p><div class="disciplines full">${groups.map(g=>discipline(g,true)).join('')}</div></div>`});
  for (const [id,rows] of groups) {
    const name=catName(id), description=categories[id][1]+'. Browse '+name.toLowerCase()+' topics in FYNX Wiki.';
    const blocks=[...Map.groupBy(rows,r=>r.subcategory)].sort(([a],[b])=>a==='In depth'?-1:b==='In depth'?1:a.localeCompare(b));
    pages.push({route:categoryURL(id),title:name,description,crumbs:[['Categories','/wiki/categories']],
      content:`<div class="wrap">${heading(name,categories[id][1]+'.')}
      <nav aria-label="Subtopics" class="topics">${blocks.map(([s],i)=>`<a href="#group-${i}">${esc(s)}</a>`).join('')}</nav>
      ${blocks.map(([s,list],i)=>`<section id="group-${i}" class="group"><h2>${esc(s)}</h2>${list.length>12?compact(list):`<div class="items">${list.map(item).join('')}</div>`}</section>`).join('')}</div>`});
  }
  pages.push({route:'/wiki/search',title:'Search',noindex:true,description:'Search definitions, aliases, worked examples and connected topics in FYNX Wiki.',
    content:`<div class="wrap results"><h1>Search FYNX Wiki</h1>${search()}
    <div class="filters"><label>Category<select id="category"><option value="">All categories</option>${groups.map(([id])=>`<option value="${id}">${esc(catName(id))}</option>`).join('')}</select></label>
    <label>Reading level<select id="level"><option value="">All levels &amp; references</option>${['Beginner','Intermediate','Advanced','Professional'].map(l=>`<option>${l}</option>`).join('')}</select></label>
    <label>Result type<select id="kind"><option value="">All resources</option>${Object.entries(kinds).map(([id,title])=>`<option value="${id}">${esc(title)}</option>`).join('')}</select></label>
    <span lang="en">English edition</span>
    <a href="/wiki/search">Reset</a></div>
    <aside id="wiki-answer" class="wiki-answer" hidden aria-label="FYNX Assistant reference answer"></aside>
    <h2 id="count" role="status">Browse all topics</h2>
    <noscript>Search requires JavaScript. The complete <a href="/wiki/a-z">A–Z Index</a> and <a href="/wiki/categories">categories</a> work without it.</noscript>
    <p hidden id="margin-help">Looking for profit margin? <a href="/tools/company-financials#net-margin-example">See the net margin example in Company Financials</a>.</p>
    <div id="results"></div><button id="more" class="button" hidden>Show more results</button>
    <p>Can’t find a term? <a id="request" href="/wiki/suggest">Suggest a topic</a> or <a href="/wiki/a-z">browse A–Z</a>.</p></div>`});
  return pages.concat(books.pages);
}
module.exports = {directory};
