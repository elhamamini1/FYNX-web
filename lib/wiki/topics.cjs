'use strict';
/* The topic shelf: one cloth-bound book per popular subject. Covers are original engravings in assets/img/wiki/covers. */
const {esc,icon} = require('./layout.cjs');
// slug | name on the cover | cloth | paper cloth (dark ink)
const TOPICS = [
  ['stocks','Stocks','#174a36'],['inflation','Inflation','#7a2a2a'],['gold','Gold','#c9a24d',1],['federal-reserve','The Federal Reserve','#1f3358'],
  ['compound-interest','Compound Interest','#4a2f59'],['bonds','Bonds','#8a4a1f'],['cryptocurrency','Cryptocurrency','#2b2d33'],['mortgage','Mortgage','#23586a'],
  ['credit-score','Credit Score','#5a2338'],['budgeting','Budgeting','#e8dcc0',1],['interest-rate','Interest Rate','#173f4a'],['retirement','Retirement','#1d5570'],
  ['diversification','Diversification','#6a5a1e'],['dividends','Dividends','#34502a'],['real-estate','Real Estate','#7b3b22'],['insurance','Insurance','#31406e'],
  ['options','Options','#d9d2c4',1],['forex-market','Forex Market','#0f4d4d'],['initial-public-offering','IPO','#6d2431'],['venture-capital','Venture Capital','#33306a'],
  ['mergers-and-acquisitions','Mergers','#46484e'],['leverage','Leverage','#7d5a17'],['risk-management','Risk Management','#24473f'],['crude-oil','Crude Oil','#1d1f24'],
  ['financial-bubbles','Bubbles','#52386f'],['banking','Banking','#2a4a78']
].map(([slug,name,cloth,light],i) => ({slug,name,cloth,light:!!light,number:i+1,art:'/assets/img/wiki/covers/'+slug+'.webp'}));
const bySlug = new Map(TOPICS.map(t => [t.slug,t]));
const num = n => String(n).padStart(2,'0');
const FW = '<i class="fw">FW</i>';
const look = t => `--cloth:${t.cloth}${t.light?';--thread:#3a2a12;--foil:#5b4318':''}`;
// Six faces of a real box. Decorative only: the surrounding link carries the name.
function solid(t,{lazy=true}={}) {
  return `<span class="solid${t.light?' pale':''}" aria-hidden="true">
    <span class="face f-back">${FW}</span><span class="face f-top"></span><span class="face f-foot"></span><span class="face f-edge"></span>
    <span class="face f-spine"><b>${esc(t.name)}</b>${FW}</span>
    <span class="face f-front"><small>FYNX WIKI</small><img src="${t.art}" width="448" height="448" alt=""${lazy?' loading="lazy"':''} decoding="async"><b>${esc(t.name)}</b></span></span>`;
}
function stage(records) {
  const first = TOPICS[0], r = records.get(first.slug);
  return `<section class="stage" id="stage" aria-label="Featured topic">
    <a class="turntable" href="${esc(r.href)}" style="${look(first)}" tabindex="-1" aria-hidden="true">${solid(first,{lazy:false})}<span class="shade"></span></a>
    <div class="stage-text"><small>Featured</small><h2><a id="stage-title" href="${esc(r.href)}">${esc(r.title)}</a></h2>
      <p id="stage-line">${esc(r.definition)}</p>
      <div class="stage-go"><a id="stage-read" class="go" href="${esc(r.href)}">Read ${icon('arrow')}</a>
      <span class="stage-keys" hidden><button type="button" id="stage-back" aria-label="Previous topic">${icon('arrow')}</button><button type="button" id="stage-pause" aria-pressed="false">Pause</button><button type="button" id="stage-next" aria-label="Next topic">${icon('arrow')}</button></span></div>
    </div>
    <ol class="shortlist" aria-label="Good places to start">${['inflation','compound-interest','credit-score','interest-rate','diversification'].map(s=>records.get(s)).map((x,i)=>`<li><a href="${esc(x.href)}"><span aria-hidden="true">${num(i+1)}</span>${esc(x.title)}</a></li>`).join('')}</ol>
  </section>`;
}
function topicShelf(records) {
  return `<section class="stacks" id="topics" aria-labelledby="topics-title">
    <div class="stacks-head"><div><h2 id="topics-title">Take one off the shelf</h2><p>${TOPICS.length} subjects people ask about, in no special order.</p></div>
      <div class="stacks-keys" hidden><button type="button" aria-label="Scroll shelf left">${icon('arrow')}</button><button type="button" aria-label="Scroll shelf right">${icon('arrow')}</button></div></div>
    <div class="stacks-row" tabindex="-1"><ul>${TOPICS.map(t=>{const r=records.get(t.slug);return `<li style="${look(t)}"><a href="${esc(r.href)}" data-name="${esc(r.title)}" data-line="${esc(r.definition)}"><span class="sr">${esc(r.title)}</span>${solid(t)}</a></li>`;}).join('')}</ul></div>
    <div class="stacks-note" id="stacks-note" aria-live="polite"><p class="hint">Tap a spine to pull the book out.</p></div>
  </section>`;
}
module.exports = {TOPICS,bySlug,solid,look,stage,topicShelf,num};
