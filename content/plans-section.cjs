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
<article class="fxm-plan"><p class="fxm-tier">FREE</p><h3>$0<span>forever</span></h3><p class="fxm-pitch">Follow the markets</p><ul><li>Headlines and source links</li><li>Market snapshots and calendar</li><li>Lessons, calculators and Journal</li><li>No Terminal access</li></ul>${preview ? '<span class="fxm-btn ghost" aria-disabled="true">Create free account</span>' : '<a id="freeAccount" class="fxm-btn ghost" href="/auth/signup?returnTo=%2Fhome">Create free account</a>'}</article>
<article class="fxm-plan"><p class="fxm-tier">ESSENTIAL</p>${price(catalog, 'starter')}<p class="fxm-pitch">Understand the news and your trades</p><ul><li>FYNX news briefs and Intelligence</li><li>Journal analytics and CSV export</li><li>Risk, scenarios, process review and watchlists</li><li>${PLANS.starter.saved} saved workspaces</li><li>No Terminal access</li></ul>${button(catalog, 'starter', 'Essential', 'ghost', preview)}</article>
<article class="fxm-plan hot"><span class="fxm-badge">TERMINAL MARKETS</span><p class="fxm-tier">PLUS</p>${price(catalog, 'plus')}<p class="fxm-pitch">Watch markets and test your portfolio</p><ul><li>Everything in Essential</li><li>Terminal watchlist, charts, movers and headlines</li><li>Portfolio stress tests</li><li>${PLANS.plus.saved} saved workspaces</li><li>Research labs need Professional</li></ul>${button(catalog, 'plus', 'Plus', '', preview)}</article>
</div>
<section class="fxm-compare" aria-labelledby="fxmCompare"><h3 id="fxmCompare">Compare plans</h3><div class="fxm-scroll" role="region" tabindex="0" aria-labelledby="fxmCompare"><table>
<thead><tr><th scope="col">What you get</th><th scope="col">Free</th><th scope="col">Essential</th><th scope="col">Plus</th></tr></thead>
<tbody>
${[row('price', 'Monthly price', ['$0', m('starter'), m('plus')]), row('year', 'Yearly price', ['$0', y('starter'), y('plus')]),
  row('open', 'Headlines, calendar, lessons and calculators', ['Yes', 'Yes', 'Yes']), row('journal', 'Trading journal', ['Yes', 'Yes', 'Yes']),
  row('reading', 'FYNX briefs and Intelligence', ['No', 'Yes', 'Yes']), row('analytics', 'Journal analytics and CSV export', ['No', 'Yes', 'Yes']), row('tools', 'Pro tools', ['No', count('starter'), count('plus')]),
  row('portfolio', 'Portfolio stress test', ['No', 'No', 'Yes']), row('terminal', 'FYNX Terminal', ['Preview', 'Preview', 'Markets desk: watchlist, charts, movers, headlines']), row('saved', 'Saved workspaces', ['No', PLANS.starter.saved, PLANS.plus.saved])].join('\n')}
</tbody></table></div></section>
${find(catalog, 'pro', 'month') ? `<aside class="fxm-pro-line"><div><h3>Need every Terminal desk?</h3><p>Professional adds the full Terminal, backtesting, AI labs, the drawdown simulator and ${PLANS.pro.saved} saved workspaces for ${m('pro')} a month.</p></div>${button(catalog, 'pro', 'Professional', 'ghost', preview)}</aside>` : ''}
<p class="fine">Prices in USD. Essential renews at ${m('starter')} each month or ${y('starter')} each year, and Plus at ${m('plus')} each month or ${y('plus')} each year, until canceled.${find(catalog, 'pro', 'month') ? ` Professional renews at ${m('pro')} each month.` : ''} Cancel renewal in Manage subscription and keep access through your paid period. Existing members keep the price they joined at. Apple subscriptions are managed separately. FYNX API, Funded and outside publisher subscriptions are separate.</p>`;
}
module.exports = {render, usd, find, saving};
