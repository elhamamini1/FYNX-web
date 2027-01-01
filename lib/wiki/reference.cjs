'use strict';
const {relatedCoverage}=require('./coverage.cjs');
const {product} = require('../../content/topic-products.cjs');
const {esc,icon,categoryURL,catName,item,date} = require('./layout.cjs');

const {fields}=require('./subjects.cjs');
const articleDesks={'compound-interest':'personal-finance',inflation:'inflation-prices',ebitda:'earnings-news','enterprise-value':'earnings-news','profit-margin':'earnings-news','futures-margin':'commodities','brokerage-margin':'stocks','multiple-on-invested-capital':'private-equity'};
const tools = {
  'private-equity':['private-equity','fund'],
  'internal-rate-of-return':['internal-rate-of-return','fund'],
  'multiple-on-invested-capital':['fund','leveraged-buyout'],
  'compound-interest':['time-value-of-money'],
  'enterprise-value':['valuation-multiples'],
  ebitda:['valuation-multiples'],
  'profit-margin':['financial-analysis'],
  inflation:['price-stability'],
  'futures-margin':['futures-course']
};
const extra = {
  fund:{url:'/tools/private-fund-returns',action:'Calculate fund returns'},
  'futures-course':{url:'/learn/lessons/futures/futures-margin-and-leverage-101',action:'Study margin and leverage'}
};
function resources(article) {
  const desk=articleDesks[article.slug]||fields.find(f=>f.keys.includes(article.slug))?.desk;
  const links = (tools[article.slug] || [article.slug]).map(key=>extra[key]||product(key)).filter(Boolean);
  if (desk) links.push({url:'/news/'+desk,action:'Explore '+desk.replace(/-/g,' ')+' coverage'});
  return links.length?`<section class="tools"><h2>Apply this concept</h2>${links.map(({url,action})=>`<a href="${esc(url)}">${esc(action)} ${icon('arrow')}</a>`).join('')}</section>`:'';
}
function table({headers,rows},label) {
  return `<div class="scroll" role="region" aria-label="${esc(label)}" tabindex="0"><table><thead><tr>${headers.map(s=>`<th scope="col">${esc(s)}</th>`).join('')}</tr></thead><tbody>${rows.map(([key,...cells])=>`<tr><th scope="row">${esc(key)}</th>${cells.map(s=>`<td>${esc(s)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
// Link a whole phrase at most once. Never interpret article prose as HTML.
function linker(related) {
  const names=new Map();
  for (const r of related) {
    for (const term of [r.title.replace(/ \(.+\)$/,''),...r.aliases]) {
      if (term.length>=4 || /^[A-Z]{3}$/.test(term)) names.set(term.toLowerCase(),r.href);
    }
  }
  if (!names.size) return esc;
  const phrases=[...names.keys()].sort((a,b)=>b.length-a.length).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  const regex=new RegExp('\\b('+phrases.join('|')+')\\b','gi');
  const linked=new Set();
  return p=>p.split(regex).map((part,i)=>{
    const href=i%2 && names.get(part.toLowerCase());
    if (!href || linked.has(href)) return esc(part);
    linked.add(href);
    return `<a href="${esc(href)}">${esc(part)}</a>`;
  }).join('');
}

function reference({records,articles}) {
  const pages=[];
  const comparisons = [
    ['private-equity','venture-capital'],['brokerage-margin','futures-margin'],['internal-rate-of-return','multiple-on-invested-capital']
  ].map(pair=>pair.map(s=>articles.find(a=>a.slug===s))).filter(pair=>pair.every(Boolean)).map(pair=>{
    const key=pair.map(a=>a.slug).join('-vs-');
    const route='/wiki/compare/'+key;
    const title=pair.map(a=>a.title).join(' vs. ');
    const content=`<div class="wrap reading">${pair.some(a=>a.state.status!=='published')?'<small>Editorial preview · unpublished</small>':''}<h1>${esc(title)}</h1>
    <div class="comparison">${pair.map(a=>`<section><h2>${esc(a.title)}</h2><p>${esc(a.definition)}</p><p>${esc(a.summary)}</p><a class="contrast" href="/wiki/${a.slug}">Read the example and sources ${icon('arrow')}</a></section>`).join('')}</div></div>`;
    pages.push({route,title,content,noindex:true,description:'Compare '+title+' with definitions, applications and linked examples.'});
    return {pair,title,route};
  });
  for (const a of articles) {
    const {title,state,sections,sources}=a;
    const cat=a.categories[0];
    const related=a.related.map(edge=>records.get(edge.slug)).filter(Boolean);
    const prose=linker(related);
    const comparisonsHTML=comparisons.filter(c=>c.pair.includes(a)).map(c=>`<a class="contrast" href="${c.route}">Compare · ${esc(c.title)} ${icon('arrow')}</a>`).join('');
    const body=sections.map((s,i)=>`<section id="part-${i+1}">
      <h2>${esc(s.heading)}</h2>
      ${s.paragraphs.map((p,j)=>`<p>${prose(p)}${j===s.paragraphs.length-1?s.citations.map(n=>` <sup><a aria-label="Source ${n}" href="#source-${n}">[${n}]</a></sup>`).join(''):''}</p>`).join('')}
      ${s.formula?`<div class="formula">${esc(s.formula)}</div>`:''}
      ${s.table?table(s.table,s.heading):''}</section>`).join('');
    const status=state.status==='published'?`Published ${date(state.publishedAt)} · Reviewed by ${esc(state.reviewer)} on ${date(state.approvedAt)}`:`Editorial preview · ${esc(state.status)} · Unpublished`;
    const content=`<div class="wrap article-grid">
    <aside><nav aria-label="Table of contents"><strong>On this page</strong>
      ${sections.map((s,i)=>`<a href="#part-${i+1}">${esc(s.heading)}</a>`).join('')}
      <a href="#references">Sources</a>${related.length?'<a href="#related">Related topics</a>':''}
    </nav></aside>
    <article class="prose">
      <small>${esc(catName(cat))} · ${esc(a.level)}</small>
      <h1>${esc(title)}</h1>
      ${a.aliases.length?`<div class="alias">Also known as ${a.aliases.map(esc).join(' · ')}</div>`:''}
      <div class="byline"><div>${status}<br>Written by ${esc(a.author)} · Updated ${date(a.updatedAt)}</div><button id="copy">${icon('copy')} Copy link</button></div>
      <p class="definition">${esc(a.definition)}</p><p>${esc(a.summary)}</p>
      ${a.slug==='private-equity'?'<img class="deal" src="/assets/img/wiki/deal.webp" width="680" height="680" alt="">':''}
      ${body}
      <p class="scope">${esc(a.jurisdiction)} Educational information only. Examples are hypothetical.</p>
      ${resources(a)}${relatedCoverage(a.slug)}
      ${comparisonsHTML}
      ${a.links.length?`<p class="scope">Short definitions · ${a.links.map(r=>`<a href="${esc(r.href)}">${esc(r.source)}</a>`).join(' · ')}</p>`:''}
      <section id="references"><h2>Sources</h2>
      <p class="scope">Sources checked ${date(a.sourceCheckedAt)} · <a href="/wiki/editorial-policy">Editorial policy</a></p>
      <ol>${sources.map((s,i)=>`<li id="source-${i+1}">${esc(s.publisher)}. <a href="${esc(s.url)}" rel="noreferrer">${esc(s.title)}</a>${s.date?', '+esc(s.date):''}. <span>${esc(s.pinpoint)}</span></li>`).join('')}</ol></section>
      <details><summary>Version history · Revision ${a.revision}</summary>
      ${state.history.map(h=>`<p>Revision ${h.revision} · Published ${date(h.at)}<br>${esc(h.reason)}</p>`).join('')}
      ${state.status==='published'?`<p>Review due ${date(state.nextReviewAt)}</p>`:`<p>Revision ${a.revision} · ${esc(state.status)} · ${date(a.updatedAt)}</p>`}</details>
      <a class="correction" href="/wiki/suggest?article=${a.slug}">Report a correction ${icon('arrow')}</a>
      ${related.length?`<section id="related"><h2>Related topics</h2><div class="items">${related.map(item).join('')}</div></section>`:''}
    </article></div>`;
    pages.push({route:'/wiki/'+a.slug,title,description:a.definition,article:a,crumbs:[[catName(cat),categoryURL(cat)]],content});
  }
  return pages;
}
function policies(){
  return [
    {route:'/wiki/editorial-policy', title:'Editorial policy',description:'How FYNX Wiki handles sources, calculations, conflicts of interest, article approval and corrections.',
      content:`<article class="wrap reading prose"><h1>Editorial policy</h1>
      <p class="definition">A Wiki article should help you understand a financial idea, check its sources and reproduce its examples.</p>
      <h2>What the directory includes</h2><p>Finance Map and glossary links open the existing short references. Their inclusion in search does not certify them as reviewed Wiki articles. The topic books on the front page and the introductions to library volumes are long references with their sources listed. They were drafted with AI assistance and have not been through the signed review below. Editorial previews are unpublished drafts. Byline and revision details identify the writer, including software used as the author of a draft.</p>
      <h2>Evidence and review</h2><p>Start with original filings, rules, statistical agencies and standard setters. Use academic and professional references to explain methods. Link claims to the relevant section of a source, state the jurisdiction and disclose assumptions. Independently recompute worked examples and test calculators.</p>
      <p>An editor checks the sources. A separate reviewer checks the explanation, math and disclosures. Only a publisher can release a signed revision. Review dates are set at publication, with earlier checks for changing rules or high-impact topics. Only reviewed translations qualify for separate article URLs.</p>
      <h2>Editorial independence</h2><p>Contributors must disclose material financial interests to the reviewer and step aside where a conflict compromises independence. Disclose relevant interests on the article. Commercial partners cannot approve coverage. Links to FYNX tools illustrate a calculation and carry no endorsement of an investment.</p>
      <h2 id="corrections">Corrections</h2><p><a href="/wiki/suggest">Send a correction or request a topic</a> with the page, disputed wording and public evidence. We check the report against original sources. Material errors may require withdrawal during review. Corrected text goes through the same approval process and published revisions appear in the version history.</p><p>For education only. Consult a qualified professional about your circumstances.</p></article>`},
    {route:'/wiki/suggest',title:'Suggest a topic or correction',noindex:true,description:'Send FYNX a missing financial concept, correction or supporting reference for editorial review.',
      content:`<div class="wrap reading"><h1>Suggest a topic or correction</h1><p class="intro">Tell us which concept is missing or what needs a second look. Include a public source when possible.</p>
      <form id="suggest" action="mailto:fynxteam5@gmail.com" method="post" enctype="text/plain">
      <label>Request<select name="kind"><option>New topic</option><option>Correction</option></select></label>
      <label>Topic or article<input name="topic" required maxlength="100" pattern=".*\\S.*"></label>
      <label>What should we cover or change?<textarea name="details" required maxlength="900" rows="5"></textarea></label>
      <label>Supporting source (optional)<input name="source" type="url" pattern="https?://.+" placeholder="https://" maxlength="250"></label>
      <p>Leave out account numbers, private financial information and passwords. Your mail app will open a draft for you to review and send to <a href="mailto:fynxteam5@gmail.com">fynxteam5@gmail.com</a>.</p>
      <button class="button">Open email draft ${icon('arrow')}</button> <button type="button" id="copy-report">Copy report</button>
      <p role="status"></p></form></div>`}
  ];
}
module.exports={reference,policies,linker,table};
