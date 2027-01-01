'use strict';
/* Pages built on content/wiki-terms, content/wiki-comparisons.cjs and the formula library. */
const {esc,icon,categoryURL,catName,item} = require('./layout.cjs');
const {essentials} = require('./essentials.cjs');
const {book,plate} = require('./books.cjs');
const COMPARE = require('../../content/wiki-comparisons.cjs');
const lib = require('../../assets/js/wiki-formulas.js');
const {categories} = require('./articles.cjs');
const plain = t => t.replace(/ \([^)]*\)$/,'');
const key = s => s.toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');

let made;
function pairs(records) {
  if (made?.records===records) return made.list;
  const list = COMPARE.map(([a,b,nameA,nameB,line,rows,tip])=>{
    const slug = a+'-vs-'+b, A=records.get(a), B=records.get(b);
    if (!A || !B) throw Error('Comparison needs an entry: '+slug);
    return {key:slug,route:'/wiki/compare/'+slug,a:A,b:B,names:[nameA,nameB],title:nameA+' vs. '+nameB,line,rows,tip};
  });
  if (new Set(list.map(c=>[c.a.slug,c.b.slug].sort().join())).size!==list.length) throw Error('Comparison written twice');
  made={records,list};
  return list;
}
const pairsFor = (records,slug) => pairs(records).filter(c=>c.a.slug===slug || c.b.slug===slug);
const versus = c => `<a class="versus" href="${c.route}"><span><b>${esc(c.names[0])}</b><i>vs.</i><b>${esc(c.names[1])}</b></span><small>${esc(c.line)}</small></a>`;

function calculator(f,heading='h3',link) {
  return `<form class="calc" data-formula="${f.slug}" id="${link?f.slug:'formula'}">
    <${heading}>${link?`<a href="${esc(link.href)}">${esc(plain(link.title))}</a>`:'Work it out'}</${heading}>
    <p class="formula">${esc(f.text)}</p>
    <div class="calc-in">${f.inputs.map(i=>`<label>${esc(i.name)}${i.unit&&i.unit!=='x'&&i.name!=='Years'?` <small>${i.unit==='years'?'years':i.unit}</small>`:''}<input name="${i.key}" type="number" step="any" inputmode="decimal" value="${i.value}" disabled></label>`).join('')}</div>
    <p class="calc-out"><span>${esc(f.label)}</span><output>${esc(lib.show(f.run(lib.defaults(f)),f.unit))}</output><button type="button" hidden>Reset</button></p></form>`;
}

function termPage(t,records,linker) {
  const related=t.related.map(s=>records.get(s)).filter(Boolean), link=linker(related), f=lib.find(t.slug), versusList=pairsFor(records,t.slug), long=book(t.slug);
  const block=(id,h,text)=>`<section id="${id}"><h2>${h}</h2><p>${text}</p></section>`;
  const nav=[['how','How it works'],['why','Why it matters'],...(long?long.sections.map(s=>[s.id,s.title]):[]),['example','Example'],...(f?[['formula','Work it out']]:[]),['watch','What to watch out for'],...(versusList.length?[['versus','Often confused']]:[]),['related','Related']];
  // Once a signed long article owns the name, this page is the short version.
  const title=records.get(t.slug).href===t.href?t.title:t.title+' in short';
  return {route:t.href,title,description:t.definition,resource:true,keywords:t.aliases.join(' '),css:true,long:!!long,formulas:!!f,
    crumbs:[[catName(t.category),categoryURL(t.category)]],
    content:`<div class="wrap entry">
    <article class="prose">
      <small>${esc(catName(t.category))} · ${t.level}</small><h1>${esc(t.title)}</h1>
      <div class="entry-bar"><p class="alias">Also called ${t.aliases.map(esc).join(' · ')}</p><button id="copy">${icon('copy')} Copy link</button></div>
      <p class="definition">${esc(t.definition)}</p>
      ${long?`<div class="wb"><div class="wb-top">${plate(t.slug)}${long.facts}</div>${long.contents([['example','Example'],['watch','What to watch out for'],['related','Related topics']])}</div>`:''}
      ${block('how','How it works',link(t.how))}
      ${block('why','Why it matters',link(t.why))}${long?`\n      <div class="wb wb-body">${long.body}${long.jump}</div>`:''}
      <section id="example" class="case-note"><h2>Example</h2><p>${esc(t.example)}</p></section>
      ${f?calculator(f,'h2'):''}
      ${block('watch','What to watch out for',link(t.watch))}
      ${versusList.length?`<section id="versus"><h2>Often confused</h2><div class="versus-list">${versusList.map(versus).join('')}</div></section>`:''}
      <section id="related"><h2>Related topics</h2><div class="items">${related.map(item).join('')}</div></section>
      ${long?`<div class="wb">${long.sources}</div>`:''}
      <p class="edition">${long?'Written from the sources above, and not a reviewed long article. ':'Short reference, not a reviewed long article. '}Educational information, not investment, tax or legal advice. Examples use round numbers and rules differ by country. <a href="/wiki/suggest?article=${t.slug}">Suggest a correction</a> or read the <a href="/wiki/editorial-policy">editorial policy</a>.</p>
    </article>
    <aside><nav aria-label="On this page"><strong>On this page</strong>${nav.map(([id,n])=>`<a href="#${id}">${n}</a>`).join('')}</nav></aside></div>`};
}

function comparePages(records) {
  const list=pairs(records);
  const groups=Map.groupBy(list,c=>c.a.category);
  const order=Object.keys(categories).filter(id=>groups.has(id));
  const pages=[{route:'/wiki/compare',title:'Side-by-side comparisons',css:true,resource:true,keywords:'difference between versus vs compare',
    description:'See the difference between '+list.length+' pairs of finance terms people mix up, from ETFs and mutual funds to APR and APY.',
    content:`<div class="wrap"><h1>What’s the difference?</h1><p class="intro">${list.length} pairs of finance terms that people mix up, each with a table and a simple way to remember.</p>
    ${order.map(id=>`<section class="group"><h2>${esc(catName(id))}</h2><div class="versus-list">${groups.get(id).map(versus).join('')}</div></section>`).join('')}</div>`}];
  for (const c of list) {
    const more=list.filter(x=>x!==c && (x.a.category===c.a.category || x.a.slug===c.b.slug || x.b.slug===c.b.slug)).slice(0,4);
    pages.push({route:c.route,title:c.title,description:c.line,css:true,crumbs:[['Compare','/wiki/compare']],
      content:`<div class="wrap reading duel"><h1><span>${esc(c.names[0])}</span> <i>vs.</i> <span>${esc(c.names[1])}</span></h1>
      <p class="definition">${esc(c.line)}</p>
      <div class="scroll" role="region" aria-label="${esc(c.title)}" tabindex="0"><table><thead><tr><td></td>${c.names.map(n=>`<th scope="col">${esc(n)}</th>`).join('')}</tr></thead><tbody>${c.rows.map(([k,x,y])=>`<tr><th scope="row">${esc(k)}</th><td>${esc(x)}</td><td>${esc(y)}</td></tr>`).join('')}</tbody></table></div>
      <div class="case-note"><strong>A simple way to think about it</strong><p>${esc(c.tip)}</p></div>
      <div class="comparison">${[c.a,c.b].map((r,i)=>`<section><h2>${esc(c.names[i])}</h2><p>${esc(r.definition)}</p><a class="contrast" href="${esc(r.href)}">Read about ${esc(plain(r.title))} ${icon('arrow')}</a></section>`).join('')}</div>
      ${more.length?`<h2 class="more-title">More comparisons</h2><div class="versus-list">${more.map(versus).join('')}</div>`:''}
      <p class="edition">Educational information, not advice. Rules and products differ by country. <a href="/wiki/suggest?article=${c.key}">Suggest a correction</a>.</p></div>`});
  }
  return pages;
}

function formulaPage(records) {
  const groups=Map.groupBy(lib.formulas,f=>f.group);
  return {route:'/wiki/formulas',title:'Finance formulas',css:true,resource:true,formulas:true,keywords:'formula calculator equation ratio math',
    description:lib.formulas.length+' finance formulas in plain words, each with a worked example you can change, from compound interest to P/E and WACC.',
    content:`<div class="wrap"><h1>Finance formulas</h1><p class="intro">${lib.formulas.length} formulas in plain words. Change any number to see the answer move.</p>
    <nav class="topics" aria-label="Formula groups">${[...groups.keys()].map(g=>`<a href="#g-${key(g)}">${esc(g)}</a>`).join('')}</nav>
    ${[...groups].map(([g,list])=>`<section class="group" id="g-${key(g)}"><h2>${esc(g)}</h2><div class="calcs">${list.map(f=>calculator(f,'h3',records.get(f.slug))).join('')}</div></section>`).join('')}
    <p class="edition">The numbers shown are examples. Results are estimates for learning, before taxes and fees unless the formula includes them.</p></div>`};
}

function practicePage(groups) {
  return {route:'/wiki/practice',title:'Daily quiz and flashcards',css:true,resource:true,practice:true,keywords:'quiz flashcards test practice questions',
    description:'Five new finance questions every day, plus flashcards by subject. Free, no account needed.',
    content:`<div class="wrap practice"><h1>Practice</h1><p class="intro">Five new questions every day, and flashcards for every subject.</p>
    <div class="tabs" role="tablist" aria-label="Practice" hidden><button role="tab" id="tab-quiz" aria-controls="quiz" aria-selected="true">Quiz</button><button role="tab" id="tab-cards" aria-controls="cards" aria-selected="false" tabindex="-1">Flashcards</button></div>
    <noscript>The quiz and flashcards need JavaScript. Every word is also in the <a href="/wiki/a-z">A–Z Index</a>.</noscript>
    <section id="quiz" role="tabpanel" aria-labelledby="tab-quiz" hidden><div class="quiz" data-quiz></div></section>
    <section id="cards" role="tabpanel" aria-labelledby="tab-cards" hidden>
      <label class="deck">Subject<select id="deck"><option value="">Everyday words</option>${groups.map(([id])=>`<option value="${id}">${esc(catName(id))}</option>`).join('')}</select></label>
      <button type="button" class="flash" id="flash"></button>
      <div class="flash-go"><button type="button" id="flash-again">Show again later</button><span id="flash-count" role="status"></span><button type="button" id="flash-know">I know it</button></div></section></div>`};
}
function dictionary(records,groups) {
  const {linker}=require('./reference.cjs');
  return [...[...essentials().values()].map(t=>termPage(t,records,linker)),...comparePages(records),formulaPage(records),practicePage(groups)];
}
// Finance Map pages gain the same comparisons and formula without a second copy of the text.
function further(slug,records) {
  const links=[...pairsFor(records,slug).map(c=>[c.route,c.title]),...(lib.find(slug)?[['/wiki/formulas#'+slug,plain(records.get(slug).title)+' formula']]:[])];
  if (!links.length) return '';
  return `<section aria-labelledby="further" data-wiki-further><h2 id="further">Compare and calculate</h2><ul class="ft-related">${links.map(([h,n])=>`<li><a href="${h}">${esc(n)}</a></li>`).join('')}</ul></section>`;
}
module.exports={dictionary,pairs,pairsFor,versus,calculator,further,plain};
