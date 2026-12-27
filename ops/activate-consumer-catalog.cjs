#!/usr/bin/env node
'use strict';
// Puts the approved monthly and yearly prices on sale. It edits files only; nothing changes for customers until the
// change is reviewed, merged and deployed. Run ops/create-consumer-prices.cjs first to get the price IDs.
//   node ops/activate-consumer-catalog.cjs --approved-by-owner starter.month=price_… starter.year=price_… plus.year=price_…
const fs = require('node:fs'), path = require('node:path');
function activate(root, ids, {version}) {
  const read = f => fs.readFileSync(path.join(root, f), 'utf8'), write = (f, s) => fs.writeFileSync(path.join(root, f), s), once = (s, a, b, what) => { if (s.split(a).length !== 2) throw Error('Expected exactly one ' + what); return s.replace(a, () => b); };
  const file = 'backend/consumer-catalog.cjs'; let code = read(file); const at = code.indexOf('const PROPOSED'), end = code.indexOf('const LEGACY'); let block = code.slice(at, end);
  if (block.includes('approved: true')) throw Error('These prices are already approved.');
  for (const [key, id] of Object.entries(ids)) { if (!/^price_[A-Za-z0-9]{8,}$/.test(id)) throw Error('Not a Stripe price ID: ' + key); const [tier, interval] = key.split('.'), slot = new RegExp(`(line\\('${tier}', '${interval}', \\d+, )null\\)`); if (!slot.test(block)) throw Error('No open price for ' + key); block = block.replace(slot, `$1'${id}')`); }
  if (/, null\)/.test(block)) throw Error('Every new price needs its Stripe ID.');
  write(file, code.slice(0, at) + block.replace('approved: false', 'approved: true') + code.slice(end));
  for (const m of ['backend/consumer-catalog.cjs', 'content/plans-section.cjs']) delete require.cache[require.resolve(path.join(root, m))];
  const {active} = require(path.join(root, file)), {find} = require(path.join(root, 'content/plans-section.cjs')); if (!active.prices.some(p => p.interval === 'year')) throw Error('The new prices did not become active.');
  // The plan definitions carry the default price of each plan.
  let core = read('backend/consumer-core.cjs'); for (const t of ['starter', 'plus', 'pro']) { const p = find(active, t, 'month'); if (p) core = core.replace(new RegExp(`(${t}:\\{name:'[A-Za-z]+',cents:)\\d+(,interval:)'[a-z]+'`), `$1${p.cents}$2'${p.interval}'`); } write('backend/consumer-core.cjs', core);
  putOnPage(root, active, {version});
  return active;
}
// Writes the plans section, the script prices and, only while an approved trial exists, the trial sentence.
function putOnPage(root, active, {version}) {
  const read = f => fs.readFileSync(path.join(root, f), 'utf8'), write = (f, s) => fs.writeFileSync(path.join(root, f), s), {render, find, usd} = require(path.join(root, 'content/plans-section.cjs')), {OFFERS, valid} = require(path.join(root, 'backend/consumer-offers.cjs')), trialDays = OFFERS.find(o => valid(o) && o.kind === 'trial')?.days || 0;
  let page = read('pro.html'); const start = page.indexOf('<section id="plans"'), stop = page.indexOf('<section class="fxm-cert"'); if (start < 0 || stop < start) throw Error('Plans section not found');
  page = page.slice(0, start) + render(active, {trialDays}) + '\n' + page.slice(stop); page = page.replace(/data-web-catalog="web-\d{6}"/, `data-web-catalog="${active.id}"`);
  if (!page.includes('/assets/js/plan-period.js')) page = page.replace(/<script src="\/assets\/js\/fynx-plan\.js/, m => `<script src="/assets/js/plan-period.js?v=${version}" defer></script>\n${m}`); write('pro.html', page);
  const home = path.join(root, 'index.html'), landing = path.join(root, 'scripts/build-landing-plans.cjs'); if (fs.existsSync(home) && fs.existsSync(landing)) write('index.html', require(landing).build(read('index.html'), active));
  const list = ['starter', 'plus', 'pro'].map(t => [t, find(active, t, 'month')]).filter(x => x[1]), js = read('assets/js/fynx-plan.js');
  write('assets/js/fynx-plan.js', js.replace(/(\/\* plan-prices:start[^\n]*\n)[\s\S]*?(\n  \/\* plan-prices:end \*\/)/, (_, a, b) => `${a}  const CATALOG = '${active.id}', PRICES = {${list.map(([t, p]) => `${t}: '${usd(p.cents)}'`).join(', ')}}, PERIODS = {${list.map(([t]) => `${t}: 'month'`).join(', ')}};${b}`));
  const dir = 'scripts/release-asset-overrides'; for (const f of fs.readdirSync(path.join(root, dir))) { const s = read(dir + '/' + f), n = s.replace(/("assets\/js\/fynx-plan\.js": )"[^"]+"/g, `$1"${version}"`); if (n !== s) write(dir + '/' + f, n); }
}
module.exports = {activate, putOnPage};
if (require.main === module) {
  const args = process.argv.slice(2), version = new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-prices-' + (Number(args.find(a => /^--build=\d+$/.test(a))?.slice(8)) || 1);
  // After switching a trial on or off in backend/consumer-offers.cjs: rewrite the page only.
  if (args.includes('--page-only')) { const {active} = require('../backend/consumer-catalog.cjs'); if (!active.prices.some(p => p.interval === 'year')) { console.error('The monthly and yearly prices are not on sale yet.'); process.exit(1); } putOnPage(path.resolve(__dirname, '..'), active, {version}); console.log('Plans page rewritten.'); process.exit(0); }
  if (!args.includes('--approved-by-owner')) { console.error('Stopped. The owner must approve the new prices first; then add --approved-by-owner.'); process.exit(1); }
  const ids = Object.fromEntries(args.filter(a => a.includes('=')).map(a => a.split('='))), active = activate(path.resolve(__dirname, '..'), ids, {version});
  console.log(`Prepared catalog ${active.id}. Next: run the tests, open a pull request, deploy the membership backend, then merge. See docs/growth/PRICING.md.`);
}
