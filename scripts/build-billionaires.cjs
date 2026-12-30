'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {esc,number,dollars,date,movement,portrait,row,link,plainName,graph} = require('../assets/js/billionaires-core.js');
const {SITE, transformPage} = require('./build-site-metadata.cjs');
const base = '/billionaires/';
const pageSize = 25;
const note = (title, description) => `<div><dt>${esc(title)}</dt><dd>${description}</dd></div>`;
function spotlight(p,heading,change=false) {
  return `<a class="focus-card" href="${link(p)}">${portrait(p,true)}<span><small>${heading}</small><strong>${esc(p.name)}</strong>
    <span class="focus-money">${change?movement(p):dollars(p.netWorthB)} <span>${change?movement(p,true):esc(p.business)}</span></span></span></a>`;
}
function stamp(d) {
  return `<span class="stamp"><time datetime="${d.asOf.slice(0,10)}">${date(d.asOf)}</time> <span>·</span> <span data-fresh>Weekly estimates</span></span>`;
}
function methodology(d) {
  return `<section class="method" id="method"><h2>How the ranking works</h2>
    <p>FYNX checks the <a href="${d.sourceUrl}">dated list from Paul Köhler’s RTB API</a> weekly. It aggregates <a href="https://www.forbes.com/real-time-billionaires/">Forbes wealth estimates</a>. We include entries at or above US$1 billion before rounding and keep the source’s world ranks. An entry marked “&amp; family” combines family interests. Country or territory follows the source’s classification.</p>
    <p>Net worth estimates include the value of assets less liabilities. Private holdings can be hard to price. Changes reflect new estimates and can include revisions. ${d.previousAsOf?`We compare ${date(d.previousAsOf)} with ${date(d.asOf)} by matching the same name and identifier. A dash means no comparable figure was available.`:'The source has no matching list from seven days earlier. Weekly changes are unavailable.'} Top 10 totals use the ten highest estimates on each date. Dotted lines span missing weeks.</p>
    <p>Dollar figures are in US dollars. B means billion, M means million and T means trillion. Profiles combine public sources and FYNX analysis. <a href="/assets/data/billionaires-LICENSE.txt">Data license</a> · <a href="/news/billionaires">Billionaire news</a> · <a href="/contact">Report a correction</a></p></section>`;
}
function directory(d) {
  const {people,trend} = d;
  const total = trend.at(-1).netWorthB;
  const previous = trend.find(t=>t.date===d.previousAsOf?.slice(0,10));
  const mover = people.reduce((a,p)=>p.changeB>0 && (!a || p.changeB>a.changeB) ? p : a,null);
  const woman = people.find(p=>p.gender==='f');
  const options = key => [...new Set(people.map(p=>p[key]))].sort().map(v=>`<option>${esc(v)}</option>`).join('');
  const chips = {all:'All',top:'Top 10',women:'Women',young:'Under 40',nontech:'Non-tech',profiles:'Profiles',gains:'Gainers',losses:'Losers'};
  return `<section class="hero"><div class="wrap hero-grid"><div><div class="eyebrow">Wealth rankings</div>
    <h1>World Billionaires</h1><p>Track the fortunes and businesses of the world’s richest people across ${new Set(people.map(p=>p.country)).size} countries and territories.</p>
    <div class="meta">${stamp(d)}<a href="#method">Methodology</a></div></div>
    <div class="aggregate"><div><span>Top 10 net worth</span><strong>${dollars(total)}</strong>${previous?`<small>${movement({changeB:total-previous.netWorthB})} this week</small>`:''}</div>
    ${graph(trend,'Total wealth of the top 10')}</div></div></section>
    <div class="wrap"><section class="spotlights" aria-label="Ranking highlights">${spotlight(people[0],'World No. 1')}${mover?spotlight(mover,'Biggest weekly gain',true):''}${woman?spotlight(woman,'Wealthiest woman'):''}</section>
    <section id="ranking"><div class="rank-title"><h2>Global ranking</h2><a href="/news/billionaires">Billionaire news ↗</a></div>
    <div id="filters" hidden>
    <div class="filter-bar"><label class="finder"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg><input id="query" type="search" placeholder="Search people or businesses" aria-label="Search people or businesses" maxlength="100"></label>
    <select id="country" aria-label="Country or territory"><option value="">Country</option>${options('country')}</select>
    <select id="industry" aria-label="Industry"><option value="">Industry</option>${options('industry')}</select>
    <select id="sort" aria-label="Sort by"><option value="rank">Net worth</option><option value="gain">Biggest gain ($)</option><option value="loss">Biggest loss ($)</option><option value="percent">Biggest gain (%)</option><option value="name">Name A–Z</option></select></div>
    <div class="chips" role="group" aria-label="Ranking groups">${Object.entries(chips).map(([key,label])=>`<button data-group="${key}" aria-pressed="${key==='all'}">${label}</button>`).join('')}</div></div>
    <div class="info"><span id="summary" role="status">Top ${pageSize} of ${number(people.length)} entries</span><button id="reset" hidden>Clear filters</button></div>
    <p id="load-state" role="status" hidden></p><noscript>Enable JavaScript to filter and browse all entries. The leading ranks and business profiles are available below.</noscript>
    <div class="labels"><span>Rank</span><span>Name &amp; business</span><span>Net worth</span><span>7 days</span><span class="sector">Industry</span><span class="nation">Country / region</span></div>
    <div id="entries">${people.slice(0,pageSize).map(p=>row(p,people[0].netWorthB)).join('')}</div>
    <nav id="paging" aria-label="Ranking pages" hidden><button id="prev">← Previous</button><span id="page"></span><button id="next">Next →</button></nav>
    </section>
    <section class="library"><h2>Business profiles</h2><div>${people.filter(p=>p.bio).map(p=>`<a href="${link(p)}">${esc(plainName(p))}</a>`).join('')}</div></section>
    <details class="credits"><summary>Photo credits and licenses</summary>
    <ul>${people.filter(p=>p.photo).map(({name,photo})=>`<li>${esc(name)} · <a href="${esc(photo.sourceUrl)}">${esc(photo.credit)}</a> · <a href="${esc(photo.licenseUrl)}">${esc(photo.license)}</a></li>`).join('')}</ul></details>
    ${methodology(d)}</div>
    <dialog id="details" aria-labelledby="detail-name"><button class="close" aria-label="Close details">×</button><div id="detail-body"></div></dialog>`;
}
function profile(d,p) {
  const same = key => d.people.filter(x=>x[key]===p[key]);
  const inGroup = key => '#'+number(same(key).findIndex(x=>x===p)+1)+' of '+number(same(key).length);
  const related = d.people.filter(x=>x!==p && x.bio).sort((a,b)=>Number(b.industry===p.industry)-Number(a.industry===p.industry)).slice(0,3);
  const photo=p.photo;
  return `<section class="hero profile"><div class="wrap"><div class="crumb"><a href="${base}">← World Billionaires</a>${stamp(d)}</div><div class="subject">
    ${portrait(p,true)}<div><div class="eyebrow">World rank #${p.rank}</div><h1>${esc(plainName(p))}</h1><p>${esc(p.company)} · ${esc(p.country)}</p></div>
    <div class="value"><span>${p.name===plainName(p)?'Estimated net worth':'Estimated family net worth'}</span><strong>${dollars(p.netWorthB)}</strong>
    <small>${p.changeB==null?'No weekly comparison':movement(p)+' '+movement(p,true)+' this week'}</small></div></div></div></section>
    <div class="wrap"><div class="brief"><article><h2>How the fortune was built</h2><p>${esc(p.bio)}</p>
    <h2>Inside the business</h2><p>${esc(p.analysis)}</p>
    <div class="links"><a href="${esc(p.sourceUrl)}">Business background ↗</a><a href="${d.sourceUrl}">Wealth data ↗</a><a href="/news/search?q=${encodeURIComponent(plainName(p))}">News about ${esc(plainName(p))} →</a></div>
    ${photo?`<p class="credit">Photo by <a href="${esc(photo.sourceUrl)}">${esc(photo.credit)}</a> · <a href="${esc(photo.licenseUrl)}">${esc(photo.license)}</a></p>`:''}</article>
    <aside class="facts"><h2>Wealth history</h2>${graph(p.history,p.name+' net worth')}
    <details><summary>View dated estimates</summary><dl>${p.history.slice().reverse().map(h=>note(date(h.date),dollars(h.netWorthB))).join('')}</dl></details>
    <dl>${note('Source of wealth',esc(p.business))}${note(p.country,inGroup('country'))}${note(p.industry,inGroup('industry'))}${note('Rank last week',p.previousRank?'#'+p.previousRank:'—')}${p.age?note('Age at snapshot',String(p.age)):''}</dl></aside></div>
    <h2>More business profiles</h2><div class="spotlights">${related.map(person=>spotlight(person,'Rank #'+person.rank)).join('')}</div>
    ${methodology(d)}</div>`;
}
function render(d,p) {
  const route = p?link(p):base;
  const file = route.slice(1)+'index.html';
  const title = p ? plainName(p)+' Net Worth, Business and Global Rank' : 'World Billionaires List and Net Worth Rankings';
  const description = p ? `${p.name} ranks #${p.rank} with an estimated net worth of ${dollars(p.netWorthB)} on ${date(d.asOf)}. Explore ${p.company}, wealth history and the business behind the fortune.`
    : `Explore ${number(d.people.length)} billionaire fortunes worldwide. Compare estimated net worth, weekly gains and losses, countries, industries and founder profiles.`;
  const entity = p ? {'@type':'Person',name:plainName(p),url:SITE+route,description:p.bio,...(p.photo?{image:SITE+p.photo.url}:{})} :
    {'@type':'ItemList',name:'Top 10 billionaires by estimated net worth',numberOfItems:10,
      itemListElement:d.people.slice(0,10).map(person=>({'@type':'ListItem',position:person.rank,name:person.name,url:SITE+link(person)}))};
  const schema = {'@context':'https://schema.org','@type':p?'ProfilePage':'CollectionPage',url:SITE+route,name:title,description,
    isAccessibleForFree:true, dateModified:d.asOf.slice(0,10), mainEntity:entity, citation:d.sourceUrl};
  const html = `<!doctype html>
<html lang="en" class="fynx-public"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | FYNX</title>
<meta name="description" content="${esc(description)}"><script type="application/ld+json">${JSON.stringify(schema).replace(/</g,'\\u003c')}</script>
<link rel="stylesheet" href="/assets/css/public-menu.css"><link rel="stylesheet" href="/assets/css/billionaires.css?v=1">
<script type="module">import { mount } from "/assets/js/public-menu.js";mount();</script>
<script defer src="/assets/js/billionaires-core.js?v=1"></script><script defer src="/assets/js/billionaires.js?v=1"></script></head>
<body class="wealth"><div class="fw-compact" role="banner"><a class="terminal-brand" href="/" aria-label="FYNX home">FYNX</a><a class="terminal-account-profile" href="/profile">My Account</a></div>
<main data-date="${d.asOf}" data-size="${pageSize}">${p?profile(d,p):directory(d)}</main>
<footer><div class="wrap"><a href="/">FYNX</a><a href="/lists">Lists &amp; rankings</a><a href="/explore">Explore</a><a href="/data-sources">Sources</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></div></footer></body></html>\n`;
  return {file,html:transformPage(file,html).html};
}
function build(root=path.resolve(__dirname,'..')) {
  const d = JSON.parse(fs.readFileSync(path.join(root,'assets/data/billionaires.json'),'utf8'));
  // Shared header search has no need for full biographies, charts or wealth data.
  const people = d.people.map(({slug,name,business,company,bio})=>({slug,name,business,company,bio:!!bio}));
  fs.writeFileSync(path.join(root,'assets/data/billionaires-search.json'),JSON.stringify({people})+'\n');
  const pages = [null,...d.people.filter(p=>p.bio)].map(p=>render(d,p));
  // Remove only expired generated profiles. Keep unrelated source files intact.
  const dir = path.join(root,'billionaires');
  const wanted = new Set(pages.map(p=>p.file));
  if (fs.existsSync(dir)) for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
    const file = 'billionaires/'+entry.name+'/index.html';
    if (!entry.isDirectory() || wanted.has(file)) continue;
    const target = path.join(root,file);
    if (fs.existsSync(target) && fs.readFileSync(target,'utf8').includes('/assets/js/billionaires-core.js')) fs.unlinkSync(target);
  }
  for (const {file,html} of pages) {
    const target = path.join(root,file);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target,html);
  }
  console.log('World Billionaires:',d.people.length,'ranked entries and',pages.length-1,'business profiles');
}
module.exports = {build,render};
if (require.main===module) build();
