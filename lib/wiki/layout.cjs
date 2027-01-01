'use strict';
const {SITE} = require('../../scripts/intelligence/publication.cjs');
const {categories} = require('./articles.cjs');
const esc = s => String(s).replace(/[&<>"']/g, x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const date = iso => `<time datetime="${esc(iso)}">${new Date(iso).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})}</time>`;
const paths = {
  book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  wallet:'M20 9V7H5a2 2 0 0 1 0-4h13v4M3 5v13q0 2 2 2h15v-5m1-5h-5a2.5 2.5 0 0 0 0 5h5z',
  chart:'M3 4v16h18M6 15l5-6 4 3 6-8m-5 0h5v5',
  building:'M2 21h20M4 21V4l10-2v19m0-13h6v13M8 7h2M8 11h2m-2 4h2m7-3h.1m0 4h.1',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  pie:'M10 3a9 9 0 1 0 11 11H10zM14 2v8h8q-1-7-8-8z',
  bank:'M2 8l10-6 10 6H2m3 3v7m5-7v7m4-7v7m5-7v7M2 21h20',
  case:'M3 7h18v13H3zM9 7V4h6v3M3 11q9 5 18 0m-9 1v3',
  shield:'M12 2q-3 3-9 3v5q0 8 9 12 9-4 9-12V5q-6 0-9-3M8 12l3 3 5-6',
  search:'M18 10.5a7.5 7.5 0 1 0-15 0 7.5 7.5 0 1 0 15 0M16 16l5 5',
  arrow:'M3 12h17m-6-6 6 6-6 6', external:'M5 19 19 5M6 5h13v13',
  moon:'M20.5 14A9 9 0 0 1 10 3a9.2 9.2 0 1 0 10.5 11z',
  sun:'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  menu:'M3 6h18M3 12h18M3 18h18',
  copy:'M8 8h13v13H8zM4 16H3V3h13v1',
  grid:'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
  star:'M12 2l3 6.5L22 10l-5 5 1 7-6-3.5L6 22l1-7-5-5 7-1.5z'
};
const icon = key=>`<svg class="icon ${key}" aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`;
const search = () => `<form class="finder" role="search" action="/wiki/search">
  ${icon('search')}<input type="search" aria-label="Search FYNX Wiki" id="query" role="combobox" aria-autocomplete="list" aria-controls="matches" aria-expanded="false" name="q" maxlength="100" autocomplete="off" spellcheck="false" placeholder="Search terms, books or countries…">
  <kbd>/</kbd><button>Search ${icon('arrow')}</button>
  <div class="suggestions" id="matches" role="listbox" aria-label="Search suggestions" hidden></div>
  <span role="status" class="sr" id="announce"></span>
</form>`;
const brand = `<a class="brand" href="/wiki"><b>FYNX</b> <i>Wiki</i></a>`;
function page({route,title,description,content,crumbs=[],article,noindex,resource,book,formulas,practice,long},assets,preview) {
  const save=assets.discovery && !preview && (article || resource || book);
  const home = route==='/wiki';
  const trail = [['FYNX Wiki','/wiki'],...crumbs];
  const url = SITE+route;
  const name = home ? 'Financial Encyclopedia: Finance Terms Explained | FYNX Wiki' : title+' | FYNX Wiki';
  const meta = esc(description);
  const image = SITE+'/assets/social/fynx-learn.png';
  const nodes = [{'@type':article ? 'Article':'WebPage',url,name,description,inLanguage:'en'}];
  if (article) {
    const {state,updatedAt,author,sources} = article;
    Object.assign(nodes[0],{headline:title,dateModified:updatedAt,citation:sources.map(s=>s.url),image});
    if (state.publishedAt) nodes[0].datePublished=state.publishedAt;
    if (author !== 'OpenAI Codex') nodes[0].author={'@type':'Person',name:author};
  }
  if (!home) nodes.push({'@type':'BreadcrumbList',itemListElement:[...trail,[title,route]].map(([name,path],i)=>({
    '@type':'ListItem',position:i+1,name,item:SITE+path
  }))});
  const nav=[['Library','/wiki#library'],['A–Z Index','/wiki/a-z'],['Categories','/wiki/categories'],['Compare','/wiki/compare'],['Formulas','/wiki/formulas'],['Practice','/wiki/practice'],['Finance Map','/finance-map']];
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<script src="${assets.theme}"></script>
<title>${esc(name)}</title><meta name="description" content="${meta}">
<link rel="canonical" href="${url}"><link rel="icon" href="/favicon.svg">
${preview||noindex?'<meta name="robots" content="noindex,follow">':''}
<meta property="og:title" content="${esc(name)}"><meta property="og:description" content="${meta}">
<meta property="og:url" content="${url}"><meta property="og:type" content="${article?'article':'website'}">
<meta property="og:site_name" content="FYNX Wiki"><meta property="og:image" content="${image}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(name)}">
<meta name="twitter:description" content="${meta}"><meta name="twitter:image" content="${image}">
<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@graph':nodes}).replace(/</g,'\\u003c')}</script>
<link rel="preload" href="/assets/fonts/wiki/source-serif-4.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${assets.css}">${assets.shelf?`<link rel="stylesheet" href="${assets.shelf}">`:''}${long&&assets.books?`<link rel="stylesheet" href="${assets.books}">`:''}
${save||(home&&!preview&&assets.discovery)?`<script defer src="${assets.discovery}"></script>`:''}
${route==='/wiki/search'&&assets.assistant?`<script defer src="${assets.assistant}"></script>`:''}
<script defer src="${assets.search}"></script><script defer src="${assets.ui}"></script>${home&&assets.home?`<script defer src="${assets.home}"></script>`:''}${formulas&&assets.formulas?`<script defer src="${assets.formulas}"></script>`:''}${(practice||home)&&assets.practice?`<script defer src="${assets.practice}"></script>`:''}
</head><body${home?' class="wiki-home"':''} data-no-assistant data-index="${assets.index}"${route.startsWith('/wiki/country/')?' data-atlas="'+assets.atlas+'"':''}>
<a class="skip" href="#main">Skip to content</a>
<header><div class="wrap bar">${brand}
<nav id="nav" aria-label="Wiki">${nav.map(([label,href])=>`<a href="${href}"${route===href?' aria-current="page"':''}>${label}</a>`).join('')}</nav>
<div class="actions">
${home||route==='/wiki/search'?'':`<a aria-label="Search Wiki" href="/wiki/search">${icon('search')}</a>`}
<button id="theme" aria-label="Toggle dark mode">${icon('moon')}${icon('sun')}</button>
<a class="back" href="/">FYNX News ${icon('external')}</a>
<button id="toggle" aria-label="Navigation menu" aria-controls="nav" aria-expanded="false">${icon('menu')}</button></div>
</div></header>
<main id="main" tabindex="-1">
${home?'':`<div class="wrap"><nav class="crumbs" aria-label="Breadcrumb">${trail.map(([label,path])=>`<a href="${path}">${esc(label)}</a><span aria-hidden="true">/</span>`).join('')}<span aria-current="page">${esc(title)}</span></nav></div>`}
${content}
${save?`<div class="wrap wiki-save"><button hidden type="button" class="button" data-save-resource>Save resource</button><a href="/wiki#reading-list">Reading list</a></div>`:''}
</main>
<footer><div class="wrap">
  <div>${brand}<small>Financial education from FYNX Finance World.</small></div>
  <nav aria-label="Read"><strong>Read</strong><a href="/wiki/subjects">Finance by subject</a><a href="/wiki#library">The finance library</a><a href="/wiki/book/countries">Country finance atlas</a><a href="/wiki/a-z">A–Z Index</a></nav>
  <nav aria-label="Explore"><strong>Explore</strong><a href="/wiki/compare">Side-by-side comparisons</a><a href="/wiki/formulas">Finance formulas</a><a href="/wiki/practice">Quiz and flashcards</a><a href="/finance-map">Finance Map</a><a href="/trading-glossary">Trading Glossary</a><a href="/learn">Learn</a></nav>
  <nav aria-label="Contribute"><strong>Contribute</strong><a href="/wiki/editorial-policy">Editorial policy</a><a href="/wiki/suggest">Suggest a topic or correction</a></nav>
  <div class="legal"><small>Educational information only.</small><a href="/privacy">Privacy</a><a href="/risk-disclosure">Risk disclosure</a></div>
  <i class="fw" aria-hidden="true"></i>
</div></footer>
</body></html>`;
}
const categoryURL=id=>'/wiki/category/'+id;
const catName=id=>categories[id][0];
const item = r=>`<a class="item" href="${esc(r.href)}"><strong>${esc(r.title)}</strong><span>${esc(r.definition)}</span><small>${esc(r.source)} · ${esc(catName(r.category))}${r.level?' · '+r.level:''}</small></a>`;
module.exports={page,search,esc,icon,categoryURL,catName,item,date};
