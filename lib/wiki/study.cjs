'use strict';
const {esc,date}=require('./layout.cjs');
// Preserve the input to this edition when the rolling atlas advances.
const {source:series,retrieved,license,rows}=require('../../assets/docs/wiki-growth-2025.json');
const snapshot=rows.map(([code,name,region,year,value])=>({code,name,region,indicators:{growth:{year,value}}}));
function distribution(rows,key,year) {
  const included=rows.filter(r=>r.indicators[key]?.year===year&&Number.isFinite(r.indicators[key].value))
    .sort((a,b)=>a.indicators[key].value-b.indicators[key].value);
  const n=included.length;
  const middle=n ? (included[Math.floor((n-1)/2)].indicators[key].value+included[Math.floor(n/2)].indicators[key].value)/2 : null;
  return {included,excluded:rows.length-n,median:middle};
}
function study(profiles=snapshot) {
  const year=2025,key='growth';
  const {included,excluded,median}=distribution(profiles,key,year);
  if(!included.length) throw Error('No same-year growth observations. Review the atlas research window.');
  const fmt=n=>n.toFixed(2)+'%';
  const regionRows=[...Map.groupBy(profiles,c=>c.region)].sort(([a],[b])=>a.localeCompare(b));
  const content=`<article class="wrap reading prose"><h1>Growth across economies in 2025</h1>
    <p class="intro">What did the middle economy look like? Among the ${included.length} atlas economies with a 2025 observation, the median annual change in real GDP was <strong>${fmt(median)}</strong>.</p>
    <p>FYNX Wiki · Calculation from World Bank data retrieved ${date(retrieved)}. This is a historical snapshot.</p>
    <section class="group"><h2>Regional medians</h2>
    <p>Each economy counts once. A small economy has the same weight as a large one. This measures the middle observation, not the growth of combined regional output.</p>
    <div class="scroll" tabindex="0" role="region" aria-label="Annual growth statistics by region"><table><thead><tr><th scope="col">World Bank region</th><th scope="col">Included</th><th scope="col">Missing</th><th scope="col">Median</th></tr></thead><tbody>
    ${regionRows.map(([name,rows])=>{
      const result=distribution(rows,key,year);
      return `<tr><th scope="row">${esc(name)}</th><td>${result.included.length}</td><td>${result.excluded}</td><td>${result.median===null?'—':fmt(result.median)}</td></tr>`;
    }).join('')}</tbody></table></div></section>
    <section class="group"><h2>Reproduce the result</h2>
    <p>Use <a href="${series.url}">World Bank · ${series.code}</a> from the <a href="/assets/docs/wiki-growth-2025.json" download>downloadable atlas snapshot (JSON)</a>. Country pages can contain later revisions. Keep only finite values labeled 2025. This excludes ${excluded} profiles with missing or different-year observations. Sort by growth and take the middle value, averaging the middle two for an even count. Round only for display.</p>
    <details><summary>Inspect all ${included.length} observations in order</summary>
    <ol>${included.map(r=>`<li><a href="/wiki/country/${r.code.toLowerCase()}#indicators">${esc(r.name)}</a> · ${r.indicators[key].value}%</li>`).join('')}</ol></details>
    <p>Coverage differs across regions and the estimates can be revised. A regional median cannot explain why growth changed, measure household welfare or predict investment returns. This comparison uses only the atlas snapshot, which stores the latest available year per series and economy.</p>
    <p>World Development Indicators · <a href="${license}">CC BY 4.0</a>. FYNX grouped the data and calculated the medians. <a href="/research/studies">More studies</a> · <a href="/wiki/suggest?article=growth-2025">Report a correction</a></p></section></article>`;
  return {route:'/wiki/growth-2025',resource:true,title:'Growth across economies in 2025',description:'Compare median annual real GDP growth by region in 2025. Inspect included World Bank observations, exclusions and a reproducible calculation.',content};
}
module.exports={distribution,study};
