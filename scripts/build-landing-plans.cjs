'use strict';
// Writes the homepage plan summary into index.html from the catalog the checkout sells, so the two cannot disagree.
// Run `node scripts/build-landing-plans.cjs` after a price or plan change; `--check` only compares.
const fs = require('node:fs'), path = require('node:path');
const START = '<!-- landing-plans:start -->', END = '<!-- landing-plans:end -->';
const {usd, comparison, markets} = require('../content/plans-section.cjs');

function markup(active, PLANS) {
  const price = tier => active.prices.filter(p => p.tier === tier).sort((a, b) => ['week', 'month', 'year'].indexOf(a.interval) - ['week', 'month', 'year'].indexOf(b.interval));
  const cost = tier => { const [first, ...rest] = price(tier); return `<strong>${usd(first.cents)}</strong> <span>a ${first.interval}${rest.map(p => ` or ${usd(p.cents)} a ${p.interval}`).join('')}</span>`; };
  const count = tier => PLANS[tier].products.length, saved = tier => PLANS[tier].saved;
  const plan = (name, amount, items) => `<article class="ft-plan"><h3>${name}</h3><p class="ft-price">${amount}</p><ul>${items.map(i => `<li>${i}</li>`).join('')}</ul></article>`;
  const demo = 'Terminal · Demo only (historical data). Guests enter an email. <a href="/terminal?demo=1">Open free demo</a>';
  const plans = [
    plan('Free', '<strong>$0</strong> <span>no card needed</span>', ['Headlines, calendar and lessons', 'Standard calculators', 'Trading journal · Free sign-in required', demo]),
    price('plus').length && plan(PLANS.plus.name, cost('plus'), [`Expectancy and profit factor · <a href="/tools/journal-analytics#sample-report">Sample report</a>`, markets, `Portfolio stress test and ${saved('plus')} saved workspaces`]),
    price('pro').length && plan(PLANS.pro.name, cost('pro'), [`36-lesson video course and certificate`, 'Everything in Plus and every Terminal desk, with backtesting', `Drawdown simulator and ${saved('pro')} saved workspaces`]),
    price('starter').length && plan(PLANS.starter.name, cost('starter'), ['FYNX briefs and Intelligence', `${count('starter')} Pro tools, including Journal analytics`, `${saved('starter')} saved workspaces`, demo])
  ].filter(Boolean);
  // A weekly price looks small beside a monthly one, so say what each comes to over a year.
  const weekly = price('starter')[0], monthly = price('plus')[0];
  let yearly = '';
  if (weekly?.interval === 'week' && monthly?.interval === 'month') {
    const {starter, plus} = comparison(active);
    yearly = `Essential is the weekly option. Its 52 weekly payments total ${usd(starter)}. Twelve monthly Plus payments total ${usd(plus)}${starter > plus ? ', ' + usd(starter - plus) + ' less' : ''}. These are comparison totals before tax.`;
  }
  return START + '\n    <div class="ft-plans">' + plans.join('') + '</div>\n'
    + `    <p class="ft-note">Prices in USD, billed through Stripe. Paid plans renew until you cancel, and you keep access through the period you paid for. ${yearly} No plan includes personal advice or a promise of results. <a href="/pro#plans">Compare every feature</a> · <a href="/pro#billing-help">Billing and cancellation</a></p>\n    ` + END;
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
