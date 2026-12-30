'use strict';
// Writes the homepage plan summary into index.html from the catalog the checkout sells, so the two cannot disagree.
// Run `node scripts/build-landing-plans.cjs` after a price or plan change; `--check` only compares.
const fs = require('node:fs'), path = require('node:path');
const START = '<!-- landing-plans:start -->', END = '<!-- landing-plans:end -->';
const {usd, comparison, yearlySummary, terminalGuide, markets} = require('../content/plans-section.cjs');

function markup(active, PLANS) {
  const price = tier => active.prices.filter(p => p.tier === tier).sort((a, b) => ['week', 'month', 'year'].indexOf(a.interval) - ['week', 'month', 'year'].indexOf(b.interval));
  const totals = price('starter')[0]?.interval === 'week' && price('plus')[0]?.interval === 'month' ? comparison(active) : null;
  const cost = tier => {
    const [first, ...rest] = price(tier);
    if (totals) return `<strong>${usd(totals[tier])}</strong> <span>over a year</span><b>Billed ${usd(first.cents)} ${first.interval === 'week' ? 'weekly' : 'monthly'}</b>`;
    return `<strong>${usd(first.cents)}</strong> <span>a ${first.interval}${rest.map(p => ` or ${usd(p.cents)} a ${p.interval}`).join('')}</span>`;
  };
  const count = tier => PLANS[tier].products.length, saved = tier => PLANS[tier].saved;
  const plan = (name, amount, items) => `<article class="ft-plan"><h3>${name}</h3><p class="ft-price">${amount}</p><ul>${items.map(i => `<li>${i}</li>`).join('')}</ul></article>`;
  const plans = [
    plan('Free', '<strong>$0</strong> <span>forever</span><b>No card needed</b>', ['Headlines, calendar and lessons', 'Standard calculators', 'Trading journal · Free sign-in required', 'Replay historical prices in Terminal']),
    price('starter').length && plan(PLANS.starter.name, cost('starter'), ['FYNX briefs and Intelligence', `${count('starter')} Pro tools, including Journal analytics`, `${saved('starter')} saved workspaces`, 'Terminal replay with historical prices']),
    price('plus').length && plan(PLANS.plus.name, cost('plus'), [`Everything in ${PLANS.starter.name}`, markets, `Portfolio stress test and ${saved('plus')} saved workspaces`]),
    price('pro').length && plan(PLANS.pro.name, cost('pro'), [`Everything in ${PLANS.plus.name}`, 'Every Terminal desk, with backtesting', `Drawdown simulator and ${saved('pro')} saved workspaces`])
  ].filter(Boolean);
  const lead = totals ? `<p class="ft-compare">${yearlySummary(totals)}</p>` : '';
  return START + '\n    ' + lead + '\n    <div class="ft-plans">' + plans.join('') + '</div>\n'
    + `    ${terminalGuide}\n    <p class="ft-note">Prices in USD, billed through Stripe. Paid plans renew until you cancel, and you keep access through the period you paid for. No plan includes personal advice or a promise of results. <a href="/pro#plans">Compare every feature</a> · <a href="/pro#billing-help">Billing and cancellation</a></p>\n    ` + END;
}
function build(html, catalog = require('../backend/consumer-catalog.cjs').active, plans = require('../backend/consumer-core.cjs').PLANS) {
  const from = html.indexOf(START), to = html.indexOf(END);
  if (from < 0 || to < from) throw Error('The landing-plans markers are missing from index.html');
  return html.slice(0, from) + markup(catalog, plans) + html.slice(to + END.length);
}
module.exports = {build, usd};
if (require.main === module) {
  const page = path.resolve(__dirname, '..', 'index.html'), html = fs.readFileSync(page, 'utf8'), next = build(html);
  if (process.argv.includes('--check')) { if (next !== html) { console.error('Run node scripts/build-landing-plans.cjs'); process.exitCode = 1; } }
  else if (next !== html) fs.writeFileSync(page, next);
}
