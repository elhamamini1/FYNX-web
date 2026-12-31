'use strict';
const {esc}=require('./layout.cjs');
const fed='https://www.federalreservehistory.org/essays/';
const events=[
  [1694,'Banking','Bank of England opens','The bank received a royal charter in July and opened in London the following month. Compare those early operations with its responsibilities today.','bank-of-england','gb','central-banks','https://www.bankofengland.co.uk/about/history','Bank of England'],
  [1913,'Banking','US Federal Reserve Act','The law signed on December 23 established a new central banking system. Look for the distinction between the central board and the regional Reserve Banks.','federal-reserve','us','federal-reserve',fed+'federal-reserve-act-signed'],
  [1929,'Markets','Wall Street crash','The Dow lost nearly 13% on October 28. The large daily drop and the longer economic contraction measure different things. Check the time span when comparing losses.','market-crashes','us','stocks',fed+'stock-market-crash-of-1929'],
  [1933,'Banking','US Banking Act','Congress created the FDIC and separated much commercial and investment banking activity. This historical law alone cannot tell a depositor what is covered today.','fdic','us','bank-regulation',fed+'glass-steagall-act'],
  [1944,'Currencies','Bretton Woods conference','Delegations from 44 nations met in New Hampshire and agreed on the institutions that became the IMF and the International Bank for Reconstruction and Development. Compare the roles of exchange-rate oversight and reconstruction lending.','imf','us','forex',fed+'bretton-woods-created'],
  [1971,'Currencies','Dollar convertibility changes','The United States suspended official conversion of dollars into gold. Follow the consequences for a currency system built around fixed parities.','fixed-exchange-rate','us','forex',fed+'gold-convertibility-ends'],
  [1999,'Currencies','The euro enters use','The euro began as a currency for accounting and electronic transactions. Notes and coins followed in 2002. Germany is one of the first participants.','european-central-bank','de','forex','https://www.ecb.europa.eu/euro/intro/html/index.en.html','European Central Bank'],
  [2007,'Markets','Great Recession begins in the US','The US recession ran from December 2007 to June 2009. Trace how a housing downturn and financial stress affected lending and the wider economy.','financial-stability','us','economics',fed+'great-recession-of-200709']
];
function history(records) {
  const content=`<div class="wrap reading"><h1>Financial history</h1>
    <p class="intro">Eight turning points in banking, markets and money across the US and Europe. Open an institution’s account, trace a concept or compare a country’s current data with its past.</p>
    <nav class="topics" aria-label="Timeline dates">${events.map(([y])=>`<a href="#year-${y}">${y}</a>`).join('')}</nav>
    <div class="filters" hidden id="era-filter"><label>Show events<select id="era"><option value="">All themes</option>${[...new Set(events.map(e=>e[1]))].map(name=>`<option>${name}</option>`).join('')}</select></label>
    <span id="era-count" role="status"></span></div>
    <div class="chronology">${events.map(([year,theme,title,note,slug,code,desk,url,publisher='Federal Reserve History'])=>{
      const row=records.get(slug);
      return `<section class="group" id="year-${year}" data-era="${theme}"><small>${year} · ${theme}</small><h2>${esc(title)}</h2>
        <p>${esc(note)}</p><a href="${esc(url)}" rel="noreferrer">${esc(publisher)} · source ↗</a>
        <div class="field-actions"><a href="${esc(row.href)}">${esc(row.title)}</a><a href="/wiki/country/${code}">Atlas · ${code.toUpperCase()}</a>
        <a href="/news/${desk}">${desk.replace(/-/g,' ')} news</a></div></section>`;
    }).join('')}</div>
    <p class="intro">Sources checked December 31, 2026. Atlas observations are dated separately. <a href="/wiki/suggest?article=history">Suggest a correction</a></p></div>`;
  return {route:'/wiki/history',resource:true,title:'Financial history',description:'An interactive timeline of central banking, market crises and currency changes from 1694 to 2009, with institutional sources and country maps.',content};
}
module.exports={events,history};
