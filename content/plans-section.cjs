'use strict';
// The plans section for a catalog with monthly and yearly prices. Used for the approval preview and, after approval, for
// /pro. Every claim in the table is checked against the server's own rules in scripts/test-plans-proposal.cjs.
const {PLANS} = require('../backend/consumer-core.cjs');
const usd = cents => '$' + (cents / 100).toFixed(2), esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function find(catalog, tier, interval) { return catalog.prices.find(p => p.tier === tier && p.interval === interval) || null; }
function saving(catalog, tier) { const m = find(catalog, tier, 'month'), y = find(catalog, tier, 'year'); return m && y ? m.cents * 12 - y.cents : 0; }
function price(catalog, tier) {
  const m = find(catalog, tier, 'month'), y = find(catalog, tier, 'year');
  return `<h3 data-price="month">${usd(m.cents)}<span>/ month</span></h3>` + (y ? `<h3 data-price="year" hidden>${usd(y.cents)}<span>/ year</span></h3><p class="fxm-saving" data-price="year" hidden>${usd(saving(catalog, tier))} less than 12 monthly payments</p>` : `<h3 data-price="year" hidden>${usd(m.cents)}<span>/ month</span></h3>`);
}
function button(catalog, tier, name, cls, preview) { return preview ? `<span class="fxm-btn ${cls}" aria-disabled="true">Subscribe to ${name}</span>` : `<button type="button" class="fxm-btn ${cls}" data-plan="${tier}" data-interval="month" data-yearly="${!!find(catalog, tier, 'year')}">Subscribe to ${name}</button>`; }
const row = (name, label, cells) => `<tr data-row="${name}"><th scope="row">${esc(label)}</th>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
function render(catalog, {preview = false, trialDays = 0} = {}) {
  const m = t => usd(find(catalog, t, 'month').cents), y = t => find(catalog, t, 'year') ? usd(find(catalog, t, 'year').cents) : '–', count = t => PLANS[t].products.length;
  const trial = trialDays ? `<p class="fxm-trial">New members can try Essential or Plus free for ${trialDays} days. A card is needed. You are charged when the trial ends unless you cancel before then.</p>` : '';
  return `<section id="plans" class="fxm fxm-3"><div class="fxm-head"><h2>Choose your plan</h2><p class="fxm-lead">Start free. Pay monthly, or pay once a year for less.</p>${trial}<div class="fxm-now" id="fxmNow" hidden></div></div>
<div class="fxm-period" role="group" aria-label="Billing period" data-period-choice><button type="button" data-period="month" aria-pressed="true">Monthly</button><button type="button" data-period="year" aria-pressed="false">Yearly</button></div>
<div class="fxm-plans">
<article class="fxm-plan"><p class="fxm-tier">FREE</p><h3>$0<span>forever</span></h3><p class="fxm-pitch">Follow the markets</p><ul><li>Headlines and source links</li><li>Market snapshots and calendar</li><li>Lessons, calculators and Journal with a free account</li>${demo}</ul>${preview ? '<span class="fxm-btn ghost" aria-disabled="true">Create free account</span>' : '<a id="freeAccount" class="fxm-btn ghost" href="/auth/signup?returnTo=%2Fhome">Create free account</a>'}</article>
<article class="fxm-plan"><p class="fxm-tier">ESSENTIAL</p>${price(catalog, 'starter')}<p class="fxm-pitch">Understand the news and your trades</p><ul><li>FYNX news briefs and Intelligence</li><li>Journal analytics and CSV export</li><li>Risk, scenarios, process review and watchlists</li><li>${PLANS.starter.saved} saved workspaces</li>${demo}</ul>${button(catalog, 'starter', 'Essential', 'ghost', preview)}</article>
<article class="fxm-plan hot"><span class="fxm-badge">TERMINAL MARKETS</span><p class="fxm-tier">PLUS</p>${price(catalog, 'plus')}<p class="fxm-pitch">Watch markets and test your portfolio</p><ul><li>Everything in Essential</li><li>${markets}</li><li>Portfolio stress tests</li><li>${PLANS.plus.saved} saved workspaces</li><li class="fxm-requires">Research labs need Professional</li></ul>${button(catalog, 'plus', 'Plus', '', preview)}</article>
</div>
${terminalGuide}
<section class="fxm-compare" aria-labelledby="fxmCompare"><h3 id="fxmCompare">Compare plans</h3><div class="fxm-scroll" role="region" tabindex="0" aria-labelledby="fxmCompare"><table>
<thead><tr><th scope="col">What you get</th><th scope="col">Free</th><th scope="col">Essential</th><th scope="col">Plus</th></tr></thead>
<tbody>
${[row('price', 'Monthly price', ['$0', m('starter'), m('plus')]), row('year', 'Yearly price', ['$0', y('starter'), y('plus')]),
  row('open', 'Headlines, calendar, lessons and calculators', ['Yes', 'Yes', 'Yes']), row('journal', 'Trading journal · Free sign-in required', ['Yes', 'Yes', 'Yes']),
  row('reading', 'FYNX briefs and Intelligence', ['No', 'Yes', 'Yes']), row('analytics', 'Journal analytics and CSV export', ['No', 'Yes', 'Yes']), row('tools', 'Pro tools', ['No', count('starter'), count('plus')]),
  row('portfolio', 'Portfolio stress test', ['No', 'No', 'Yes']), row('terminal', 'FYNX Terminal', [replay, replay, markets]), row('saved', 'Saved workspaces', ['No', PLANS.starter.saved, PLANS.plus.saved])].join('\n')}
</tbody></table></div></section>
${find(catalog, 'pro', 'month') ? `<aside class="fxm-pro-line"><div><h3>Need every Terminal desk?</h3><p>Professional adds the full Terminal, backtesting, AI labs, the drawdown simulator and ${PLANS.pro.saved} saved workspaces for ${m('pro')} a month.</p></div>${button(catalog, 'pro', 'Professional', 'ghost', preview)}</aside>` : ''}
<p class="fine">Prices in USD. Essential renews at ${m('starter')} each month or ${y('starter')} each year, and Plus at ${m('plus')} each month or ${y('plus')} each year, until canceled.${find(catalog, 'pro', 'month') ? ` Professional renews at ${m('pro')} each month.` : ''} Cancel renewal in Manage subscription and keep access through your paid period. Existing members keep the price they joined at. Apple subscriptions are managed separately. FYNX API, Funded and outside publisher subscriptions are separate.</p>`;
}

const replay = 'Historical market replay';
const demo = '<li>Terminal replay with historical prices</li>';
const markets = 'Markets desk · 4 panels for watchlist, charts, movers and headlines';
const terminalGuide = `<section class="ft-access" aria-labelledby="terminal-access-title">
  <h3 id="terminal-access-title">What can I do in Terminal?</h3>
  <p><strong>Available now</strong> · <a href="/terminal?demo=1">Try the free demo</a> with historical prices on one desk. Guests enter an email in this tab. No account or card required. Plus opens the Markets desk. Professional adds every desk, backtesting and AI research. Market data can be delayed.</p>
  <p><strong>What’s next</strong> · The <a href="https://roadmap.fynxnews.com/#fynx2">public roadmap</a> lists chart annotations and timeframe comparisons in development for FYNX Trade. It gives no release date for those features in Terminal.</p>
</section>`;

function comparison(catalog) {
  return Object.fromEntries(catalog.prices.map(({tier, cents, interval}) => {
    const count = {week: 52, month: 12}[interval];
    if (!count || !Number.isSafeInteger(cents) || cents < 0) throw Error('Unknown price or comparison period');
    return [tier, count * cents];
  }));
}

function yearlySummary(totals) {
  const difference = totals.starter - totals.plus;
  const saving = difference > 0 ? `<strong>${usd(difference)} less</strong> than ` : 'compared with ';
  return `Plus includes everything in Essential. Twelve months of Plus cost ${usd(totals.plus)}, ${saving}52 weeks of Essential (${usd(totals.starter)}). Totals are in USD before tax. There’s no upfront annual charge.`;
}

// Active weekly/monthly catalog only. After an approved change, render() owns
// the alternate catalog and its period selector.
function renderCurrent(catalog) {
  const {access} = require('../backend/web-access.cjs');
  const tiers = ['plus', 'pro', 'starter'];
  const totals = comparison(catalog);
  const amount = t => {
    const {interval, cents} = PLANS[t];
    if (find(catalog, t, interval)?.cents !== cents) throw Error('Inconsistent plan price for ' + t);
    return usd(cents);
  };
  const priceTag = t => {
    const weekly = PLANS[t].interval === 'week';
    return `<h3>${usd(totals[t])}<span>over a year</span></h3><p class="fine">Billed <strong>${amount(t)} ${weekly?'weekly':'monthly'}</strong> until canceled.</p>`;
  };
  const fields = (fn, free = 'No') => [free, ...tiers.map(t => fn(PLANS[t], t))];
  const tools = key => fields(p => p.products.includes(key) ? 'Yes' : 'No');
  const terminal = [null,...tiers].map(tier => ({full:'Every desk', markets}[access({tier}).terminal] || replay));
  return `<section id="plans" class="fxm"><div class="fxm-head"><h2>Compare yearly costs</h2><p class="fxm-lead">${yearlySummary(totals)}</p><div class="fxm-now" id="fxmNow" hidden></div></div>
<div class="fxm-plans">
<article class="fxm-plan"><p class="fxm-tier">FREE</p><h3>$0<span>forever</span></h3><p class="fine">No card needed.</p><p class="fxm-pitch">Stay up to date</p><ul><li>Headlines and source links</li><li>Market snapshots and calendar</li><li>Lessons, calculators and Journal with a free account</li><li>Replay historical prices in Terminal</li></ul><a id="freeAccount" class="fxm-btn ghost" href="/auth/signup?returnTo=%2Fhome">Create free account</a></article>
<article class="fxm-plan hot"><span class="fxm-badge">TERMINAL MARKETS</span><p class="fxm-tier">PLUS</p>${priceTag('plus')}<p class="fxm-pitch">Track markets in one place</p><ul><li>Everything in Essential, including <a href="/tools/journal-analytics#sample-report">Journal expectancy and profit factor</a></li><li>${markets}</li><li>Portfolio stress tests</li><li>${PLANS.plus.saved} saved workspaces</li><li class="fxm-requires">Advanced Terminal labs require Professional</li></ul><button type="button" class="fxm-btn" data-plan="plus">Subscribe to Plus</button></article>
<article class="fxm-plan pro"><p class="fxm-tier">PROFESSIONAL</p>${priceTag('pro')}<p class="fxm-pitch">Run your own research</p><ul><li>Everything in Plus</li><li>Full web Terminal and all desks</li><li>Quant, backtesting and AI labs</li><li>36-lesson video course with a certificate in your name</li><li>500-path drawdown simulator</li><li>${PLANS.pro.saved} saved workspaces</li></ul><button type="button" class="fxm-btn" data-plan="pro">Subscribe to Professional</button></article>
<article class="fxm-plan"><p class="fxm-tier">ESSENTIAL</p>${priceTag('starter')}<p class="fxm-pitch">Read beyond the headlines</p><ul><li>FYNX news briefs and Intelligence</li><li>Journal analytics and CSV export</li><li>Risk, scenarios, process review and watchlists</li><li>${PLANS.starter.saved} saved workspaces</li><li>Terminal replay with historical prices</li></ul><button type="button" class="fxm-btn ghost" data-plan="starter">Subscribe to Essential</button></article>
</div>
${terminalGuide}
<section class="fxm-compare" aria-labelledby="fxmCompare"><h3 id="fxmCompare">Compare plans</h3><div class="fxm-scroll" role="region" tabindex="0" aria-labelledby="fxmCompare"><table>
<thead><tr><th scope="col">What you get</th><th scope="col">Free</th><th scope="col">Plus</th><th scope="col">Professional</th><th scope="col">Essential</th></tr></thead>
<tbody>
${[row('cost-comparison','Yearly cost*',fields((p,t)=>usd(totals[t]),'$0')),
   row('price','Recurring charge',fields((p,t)=>amount(t)+' / '+p.interval,'$0')),
   row('open','Headlines, calendar, lessons and calculators',Array(4).fill('Yes')),
   row('journal','Trading journal · Free sign-in required',Array(4).fill('Yes')),
   row('reading','FYNX briefs and Intelligence',fields((p,t)=>access({tier:t}).reading?'Yes':'No')),
   row('tools','Pro tools',fields(p=>p.products.length)),
   row('portfolio','Portfolio stress test',tools('portfolio')),
   row('simulation','Drawdown simulator',tools('simulation')),
   row('valuation','Saved valuations and deal models',tools('valuation')),
   row('saved','Saved workspaces',fields(p=>p.saved)),
   row('terminal','FYNX Terminal',terminal),
   row('course','Terminal video course and certificate',['No','No','Yes','No'])].join('\n')}
</tbody></table></div></section>
<p class="fine">*Comparison only. Totals assume 52 weekly or 12 monthly payments at current prices, before taxes. There is no upfront annual charge.</p>
<p class="fine">Stripe asks you to confirm payment before a web subscription begins. Cancel renewal in Manage subscription and keep access through your paid period. Existing members keep their original terms. Apple subscriptions are managed separately. FYNX API, Funded and outside publisher subscriptions are separate. <a href="#billing-help">Receipts, cancellation and billing help</a></p>`;
}

function build(root) {
  const fs = require('node:fs'), path = require('node:path');
  const {active, CURRENT} = require('../backend/consumer-catalog.cjs');
  if (active.id !== CURRENT.id) return;
  const file = path.join(root,'pro.html'), page = fs.readFileSync(file,'utf8');
  const start = page.indexOf('<section id="plans"'), stop = page.indexOf('<section class="fxm-cert"');
  if (start < 0 || stop < start || !page.includes(`data-web-catalog="${active.id}"`)) throw Error('Missing or stale plan template');
  const next = page.slice(0,start) + renderCurrent(active) + '\n' + page.slice(stop);
  if (next !== page) fs.writeFileSync(file, next);
}
module.exports = {render, usd, find, saving, comparison, yearlySummary, terminalGuide, markets, renderCurrent, build};
