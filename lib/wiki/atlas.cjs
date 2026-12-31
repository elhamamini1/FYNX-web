'use strict';

const {esc,icon,date} = require('./layout.cjs');
const {indicators,license,retrieved,metadata} = require('./atlas-data.cjs');
const {notes} = require('./atlas-notes.cjs');
const {locator} = require('./atlas-map.cjs');

const places = new Map(require('../../assets/js/places.js').COUNTRIES.map(c=>[c.iso2,c.key]));
const atlasURL = '/wiki/book/countries';
const profileURL = c => '/wiki/country/'+c.code.toLowerCase();
const synonyms = {GB:['UK','Britain','Great Britain'], US:['America','United States of America'], AE:['UAE'],
  KR:['Republic of Korea'], TR:['Turkey'], CI:['Ivory Coast'], CZ:['Czech Republic'], MM:['Burma'],
  CD:['Democratic Republic of the Congo'], MO:['Macau'], PS:['Palestine'], TL:['East Timor']};
const aliases = c => [c.code,c.iso3,...(synonyms[c.code]||[])];
const currencyName = new Intl.DisplayNames('en',{type:'currency'});
const currency = c => ({ZWG:'Zimbabwe Gold',XCG:'Caribbean Guilder'}[c.currency] || currencyName.of(c.currency))+' ('+c.currency+')';
const keys = Object.keys(indicators);
const withArticle = new Set('AE BS CD CG CF DO GB GM KY MH MV MP NL PH PS SB TC US VG VI'.split(' '));
function placeName(c) {
  return esc((withArticle.has(c.code)?'the ':'')+c.name.replace(/^The /,''));
}
const photos = {
  US:['politics0','The US Capitol in Washington, DC','Architect of the Capitol · Public domain'],
  GB:['finance0','Canary Wharf, London','King of Hearts · CC BY-SA 4.0'],
  DE:['finance1','The European Central Bank in Frankfurt','Daniel Vorndran · CC BY-SA 4.0']
};

function countryRows(profiles) {
  return profiles.map(c=>({
    slug:'country-'+c.code.toLowerCase(),title:c.name,aliases:aliases(c),categories:['economics'],
    label:'Economy',source:'Country finance atlas',href:profileURL(c),language:'en',
    definition:[currency(c),c.region,c.income].filter(Boolean).join(' · '),
    body:['Finance',c.capital,...Object.keys(c.indicators).map(k=>indicators[k].label),...(notes[c.code]||[]).map(n=>n.title+' '+n.text)].join(' ')
  }));
}

function format(key,value) {
  if (key==='gdp') return 'US$'+value.toLocaleString('en',{notation:'compact',maximumFractionDigits:2});
  if (key==='population') return value.toLocaleString('en');
  if (key==='gdpPerCapita') return 'US$'+Math.round(value).toLocaleString('en');
  return value.toLocaleString('en',{maximumFractionDigits:3})+'%';
}

// The reader downloads this shared file only when they ask for a comparison.
// Preserve each year's observation separately, including genuine zeroes.
function comparisonIndex(profiles) {
  return profiles.filter(c=>Object.keys(c.indicators).length).map(c=>({
    name:c.name, code:c.code, values:Object.fromEntries(Object.entries(c.indicators).map(([k,m])=>[k,[m.year,format(k,m.value)]]))
  }));
}

function credits() {
  return `<p class="edition">Data from the <a href="${metadata.bank}">World Bank, World Development Indicators</a> via FYNX World. Snapshot from ${date(retrieved)}. Additional map points adapted from <a href="${metadata.geonames}">GeoNames</a>. Values rounded and labels adapted under <a href="${license}">CC BY 4.0</a>. Map outlines from Natural Earth. A reference currency may be one of several in use.</p>`;
}

function directory(profiles,book,jacket) {
  const regions = [...new Set(profiles.map(c=>c.region))].sort();
  const featured = ['US','GB','JP','IN','BR','ZA'].map(code=>profiles.find(c=>c.code===code));
  return {
    route:atlasURL,title:book.title,description:book.intro,book:true,crumbs:[['Library','/wiki#library']],
    content:`<div class="wrap atlas">
      <div class="atlas-head">
        <div><small>Book VII · ${book.stat}</small><h1>${book.title}</h1>
        <p class="lede">${esc(book.intro)}</p>
        <nav class="topics" aria-label="Featured profiles">${featured.map(c=>`<a href="${profileURL(c)}">${esc(c.name)}</a>`).join('')}</nav></div>
        <div class="miniature">${jacket}</div>
      </div>
      <div class="filters" id="atlas-filters" hidden>
        <label>Find a country or economy<input type="search" id="country" placeholder="Name, code, capital or currency" maxlength="80" autocomplete="off"></label>
        <label>Region<select id="region"><option value="">All regions</option>${regions.map(r=>`<option>${esc(r)}</option>`).join('')}</select></label>
        <button type="button" id="clear-atlas">Reset</button>
      </div>
      <h2 role="status" id="found">${profiles.length} economies</h2>
      <nav class="economies" aria-label="Country and economy profiles">
        ${profiles.map(c=>`<a href="${profileURL(c)}" data-region="${esc(c.region)}" data-codes="${esc([c.code,c.iso3,c.currency,...(synonyms[c.code]||[])].join('|'))}" data-names="${esc([...aliases(c),c.capital,currency(c)].join(' '))}"><small>${esc(c.code)}</small><strong>${esc(c.name)}</strong><span>${esc(c.currency)}</span>${icon('arrow')}</a>`).join('')}
      </nav>${credits()}</div>`
  };
}

function scoreboard(c) {
  return `<section id="indicators"><h2>Economic indicators</h2>
    <p>Each row links to its World Bank series. Reporting years vary by indicator.</p>
    <div class="compare" data-code="${c.code}" hidden>
      <button type="button" class="ref-link">Compare with another economy ${icon('arrow')}</button>
      <label hidden>Compare with<select><option value="">Choose an economy</option></select></label>
      <div role="status"></div>
    </div>
    <table class="measures">
      <thead><tr><th scope="col">Indicator</th><th scope="col">${esc(c.name)}</th><th scope="col" hidden></th></tr></thead>
      <tbody>${keys.map(k=>{
        const {url,label,unit} = indicators[k];
        const m = c.indicators[k];
        return `<tr data-measure="${k}" data-year="${m?.year||''}">
          <th scope="row"><a href="${url}?locations=${c.code}">${esc(label)}</a><small>${esc(unit)}</small></th>
          <td>${m?`${format(k,m.value)}<small>${m.year}</small>`:'<span class="sr">Not available</span>—'}</td>
          <td hidden></td></tr>`;
      }).join('')}</tbody>
    </table>
    <p class="edition">A dash indicates a missing value or a different reporting year. GDP and GDP per capita use current US dollars. T, B and M stand for trillion, billion and million.</p>
  </section>`;
}

function sections(c) {
  const parts = [];
  const add = (id,title,body) => parts.push({id,title,html:`<section id="${id}"><h2>${title}</h2>${body}</section>`});
  const context = notes[c.code]||[];
  if (context.length) add('institutions','Financial institutions',context.map(n=>
    `<h3>${esc(n.title)}</h3><p>${esc(n.text)}</p><a class="ref-link" href="${esc(n.url)}">${esc(n.publisher)} ${icon('external')}</a>`).join(''));
  const m = c.indicators;
  const value = k=>`<a href="#indicators">${format(k,m[k].value)} in ${m[k].year}</a>`;
  const output = [
    m.gdp && `The value of final goods and services produced in ${placeName(c)} was ${value('gdp')}.`,
    m.gdpPerCapita && `Output per person was ${value('gdpPerCapita')}. This average can differ substantially from a household’s disposable income.`,
    m.growth && `After adjusting for price changes, the annual rate of <a href="/finance-map/economic-growth">economic growth</a> was ${value('growth')}.`
  ].filter(Boolean);
  if (output.length) add('output','Output and growth',`<p>${output.join(' ')}</p>`);
  const domestic = [
    m.inflation && `Consumer prices changed by ${value('inflation')}. A household’s own rate depends on how much of its budget goes to items such as rent, food and transport.`,
    m.unemployment && `The estimated unemployment rate was ${value('unemployment')}. The denominator is the labor force, which excludes people outside the labor market.`
  ].filter(Boolean);
  if (domestic.length) add('households','Prices and jobs',domestic.map(s=>`<p>${s}</p>`).join(''));
  const external = [
    m.debt && `Central government debt as a share of GDP stood at ${value('debt')}. Broader measures of <a href="/finance-map/public-debt">public debt</a> can include borrowing by other levels of government.`,
    m.exports && `Exports of goods and services as a share of GDP reached ${value('exports')}. Exports count the gross value shipped, so this ratio can exceed 100% in economies that re-export goods.`,
    m.currentAccount && `The current account balance relative to GDP was ${value('currentAccount')}. ${m.currentAccount.value===0?'The recorded balance was zero.':m.currentAccount.value<0?'The deficit means payments abroad exceeded receipts':'The surplus means receipts from abroad exceeded payments'}${m.currentAccount.value===0?'':' across trade, income and current transfers.'}`
  ].filter(Boolean);
  if (external.length) add('balances',m.debt?'Public debt and external accounts':'External accounts',external.map(s=>`<p>${s}</p>`).join(''));
  if (Object.keys(m).length) parts.push({id:'indicators',title:'Economic indicators',html:scoreboard(c)});
  return parts;
}

function facts(c) {
  const photo = photos[c.code];
  const pop = c.indicators.population;
  const info = [['Reference currency',currency(c)],['Capital',c.capital],['Region',c.region],['Income group',c.income],
    [pop&&'Population ('+pop.year+')',pop&&format('population',pop.value)],['Economy code',c.iso3]];
  return `<aside class="facts${photo?'':' map-first'}" aria-label="Economy at a glance">
    ${photo?`<figure><img src="/assets/img/context/${photo[0]}.jpg" width="320" height="200" alt="${esc(photo[1])}"><figcaption>${esc(photo[1])}<br><a href="/data-sources#photo-${photo[0]}">${esc(photo[2])}</a></figcaption></figure>`:''}
    <dl>${info.filter(([,v])=>v).map(([key,v])=>`<div><dt>${key}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${locator(c)}
  </aside>`;
}

function profile(c) {
  const parts = sections(c);
  const description = [c.name,c.region,currency(c),c.income].filter(Boolean).join(' · ');
  const {gdp,growth} = c.indicators;
  const intro = `The reference currency for ${placeName(c)} is the ${esc(currency(c))}.`+
    (gdp?` In ${gdp.year}, gross domestic product was <a href="#indicators">${format('gdp',gdp.value)}</a> at current prices.`:'')+
    (growth && gdp?.year===growth.year?` Real output ${growth.value===0?'was unchanged':(growth.value>0?'grew':'fell')+' by '+format('growth',Math.abs(growth.value))} that year.`:'');
  const desk = places.get(c.code);
  return {
    route:profileURL(c),title:c.name+' · Finance',description,noindex:true,
    crumbs:[['Library','/wiki#library'],['Country finance atlas',atlasURL]],
    content:`<div class="wrap reader profile">
      <aside class="contents"><details open><summary>${icon('book')} Contents</summary>
        <nav aria-label="On this page">${parts.map(p=>`<a href="#${p.id}">${p.title}</a>`).join('')}<a href="#sources">Sources and notes</a></nav>
      </details></aside>
      <article class="leaf">
        <div class="folio"><small>Book VII · ${esc(c.iso3)}</small><button id="copy">${icon('copy')} Copy link</button></div>
        <h1>${esc(c.name)}</h1>
        <p class="lede">${intro}</p>
        ${!Object.keys(c.indicators).length?'<p>No recent indicators are available in this World Bank snapshot.</p>':''}
        ${parts.map(p=>p.html).join('')}
        <section id="sources"><h2>Sources and notes</h2>${credits()}
        <p class="edition">Country names and codes follow FYNX Places and the <a href="${esc(metadata.url)}">World Bank economy directory</a>. Geographic markers are approximate. <a href="/wiki/suggest?article=${encodeURIComponent(c.name)}">Suggest a correction</a>.</p></section>
        <div class="reading-links"><a class="ref-link" href="${atlasURL}">Browse all economies ${icon('arrow')}</a>
        ${desk?`<a class="ref-link" href="/news/${esc(desk)}">${esc(c.name)} news ${icon('external')}</a>`:''}</div>
      </article>
      ${facts(c)}
    </div>`
  };
}

function atlas(profiles,book,jacket) {
  return [directory(profiles,book,jacket),...profiles.map(profile)];
}
module.exports = {atlas,countryRows,comparisonIndex};
