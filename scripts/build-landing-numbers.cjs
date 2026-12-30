'use strict';
// Writes the featured market studies into index.html from the research archive.
// Run `node scripts/build-landing-numbers.cjs` after the archive or the studies change; `--check` only compares.
const fs = require('node:fs'), path = require('node:path');
const study = require('../assets/js/research/studies-core.js');
const {series} = require('../assets/js/market-memory-core.js');
const {card} = require('../assets/js/landing-numbers.js');
const root = path.resolve(__dirname, '..'), page = path.join(root, 'index.html');
const START = '<!-- landing-numbers:start -->', END = '<!-- landing-numbers:end -->';
const round = (n, d = 2) => Number(n.toFixed(d));

function data() {
  const calendar = require('../assets/data/decision-dates.json');
  const prices = study.matched(study.keys.map(key => series(require('../assets/data/research/bars/' + key + '-D1.json').bars)), Date.UTC(2026, 11, 1));
  const markets = [['Gold', 'Gold', 'XAUUSD'], ['US 500', 'The US 500 CFD', 'SPX500'], ['EUR/USD', 'EUR/USD', 'EURUSD']];
  const event = (group, start, kicker) => {
    const {stats} = study.compare(prices, calendar, group);
    return {kicker, choose: 'Market', start, views: markets.map(([tab, label, key], i) => {
      const {hits, total, otherHits, otherTotal, rate, baseline, range, otherRange} = stats[i];
      return {tab, label, hits, total, otherHits, otherTotal, rate: round(rate), baseline: round(baseline), range: range.map(n => round(n, 1)), otherRange: otherRange.map(n => round(n, 1)), href: '/research/studies?event=' + group + '&market=' + key + '#events'};
    })};
  };
  const year = prices.filter(row => row.d >= '2020-01-01' && row.d <= '2020-12-31');
  const mixes = [['Balanced', [40, 40, 20]], ['More stocks', [20, 70, 10]], ['More gold', [70, 20, 10]]];
  return {
    fed: event('fed', 0, 'Fed decisions · 2017–2025'),
    claims: event('claims', 2, 'US jobless claims · Jan 2023–Oct 2026'),
    lab: {kicker: 'Portfolio recovery · 2020', choose: 'Portfolio', start: 0, days: year.map(row => row.d), views: mixes.map(([tab, w]) => {
      const result = study.stress(year, w, 0, 5);
      let peak = 0;
      const path = result.curve.map(value => { peak = Math.max(peak, value); return round((value / peak - 1) * 100, 1); });
      if (result.recovery < 0) throw Error('This mix did not recover within the period');
      return {tab, path, drawdown: round(result.drawdown), low: year[result.bottom].d, lowAt: result.bottom, back: year[result.recovery].d, sessions: result.recovery - result.bottom,
        mix: w[0] + '% gold, ' + w[1] + '% US 500 CFD, ' + w[2] + '% EUR/USD', href: '/research/studies#lab'};
    })}
  };
}
function markup() {
  const values = data();
  return START + '\n    <div class="fw-headline-grid fn-grid">\n' + ['fed', 'claims'].map(kind => '      ' + card(kind, values[kind])).join('\n')
    + '\n    </div>\n    <p class="fw-headline-status">Moves are measured from one daily close to the next, in either direction. Past results do not predict future moves.</p>\n'
    + '    <details class="fn-portfolio"><summary>How long did a portfolio take to recover in 2020?</summary>' + card('lab', values.lab) + '</details>\n'
    + '    <script type="application/json" id="landing-numbers-data">' + JSON.stringify(values).replace(/</g, '\\u003c') + '</script>\n    ' + END;
}
function build(html) {
  const from = html.indexOf(START), to = html.indexOf(END);
  if (from < 0 || to < from) throw Error('The landing-numbers markers are missing from index.html');
  return html.slice(0, from) + markup() + html.slice(to + END.length);
}
module.exports = {build, data};
if (require.main === module) {
  const html = fs.readFileSync(page, 'utf8'), next = build(html);
  if (process.argv.includes('--check')) { if (next !== html) { console.error('Run node scripts/build-landing-numbers.cjs'); process.exitCode = 1; } }
  else if (next !== html) fs.writeFileSync(page, next);
}
