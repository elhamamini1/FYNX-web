/* Terminal RATE page: the page and aliases register, terminal.html loads core → plugin before app.js, a company with
 * filings and prices renders a score with SEC links and the methodology, a company without enough data shows why the
 * score is withheld (never a number), history renders newest first, and data-source failures leave a clear message. */
'use strict';
const fs = require('fs'), path = require('path');
const {JSDOM} = require('jsdom');
const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {url: 'https://www.fynxfinanceworld.com/terminal'});
global.window = dom.window; global.document = dom.window.document; global.location = dom.window.location; global.Node = dom.window.Node; global.Blob = dom.window.Blob;
const root = path.join(__dirname, '..'), dir = path.join(root, 'assets/js/terminal');
let fail = 0; const ok = (c, m) => { if (!c || process.env.VERBOSE) console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (text, cls, on) => { const b = el('button', cls, text); b.type = 'button'; if (on) b.addEventListener('click', on); return b; };
const mem = {};
const NOW = Date.now(), day = n => new Date(NOW - n * 86400000).toISOString().slice(0, 10);
function mkFin(n, {cik = 320193, ageDays = 90} = {}) {
  const annual = {}, periods = [];
  for (let i = 0; i < n; i++) {
    const end = day(ageDays + 365 * i), start = day(ageDays + 365 * i + 364), filed = day(ageDays + 365 * i - 30), accession = `0000320193-2${i}-00000${i}`;
    const f = (value, tag, instant) => ({value, start: instant ? null : start, end, filed, accession, tag, unit: 'USD'});
    const g = 1 / (1.06 ** i);
    annual[end] = {revenue: f(400e9 * g, 'Revenues'), income: f(100e9 * g, 'NetIncomeLoss'), eps: {...f(6.5 * g, 'EarningsPerShareDiluted'), unit: 'USD/shares'},
      operatingCash: f(120e9 * g, 'NetCashProvidedByUsedInOperatingActivities'), capex: f(11e9 * g, 'PaymentsToAcquirePropertyPlantAndEquipment'),
      cash: f(30e9, 'CashAndCashEquivalentsAtCarryingValue', 1), assets: f(350e9, 'Assets', 1), equity: f(65e9, 'StockholdersEquity', 1), longTermDebt: f(90e9, 'LongTermDebtNoncurrent', 1), currentDebt: f(10e9, 'LongTermDebtCurrent', 1)};
    periods.push(end);
  }
  return {version: 1, cik, name: 'Example Corp', periods, annual, fetchedAt: new Date(NOW).toISOString(), source: 'SEC EDGAR'};
}
function closesMap(start, drift) { const m = new Map(); let p = start; for (let i = 540; i >= 1; i--) { const d = new Date(NOW - i * 86400000); if (d.getUTCDay() % 6 === 0) continue; p *= 1 + drift + 0.008 * Math.sin(i); m.set(d.toISOString().slice(0, 10), p); } return m; }

let finFor = () => mkFin(5), closes = () => ({series: new Map([['EXMP', closesMap(150, 0.0005)], ['SPY', closesMap(500, 0.0003)]])}), history = null;
const T = {el, btn, store: {get: k => mem[k] ?? null, set: (k, v) => { mem[k] = v; }}, finite: v => typeof v === 'number' && Number.isFinite(v), report() {}, PAGE_NAMES: [],
  loadFin: async () => finFor(), getJSON: async url => { if (url.includes('ratings.json') && history) return history; throw new Error('HTTP 404'); }, say() {},
  QuantLab: {kpis: (w, rows) => { const k = el('div', 'kpis'); rows.forEach(([l, v, s]) => k.append(el('div', 'kpi', `${l}|${v}|${s}`))); w.append(k); }, loadCloses: async () => closes()},
  QuantResearch: {ui: {card: (t, ...kids) => { const c = el('div', 'fx-ql-card'); c.append(el('h3', '', t), ...kids); return c; }, note: t => el('p', 'fx-ql-note', t), symbolBox: v => { const f = el('form'); const i = el('input'); i.value = v; f.append(i); return f; }}}};
const pages = {}; let head = null;
const PG = {add: (n, l, r) => { pages[n] = r; }, setHead: (...a) => { head = a; }, rerender() {}, chips: kids => { const r = el('div', 'chips'); r.append(...kids); return r; }, go: (label, page, arg) => btn(label, 'go', null)};
window.FynxTerminalPlugins = [];
window.FynxRatings = require(path.join(dir, 'ratings-core.js'));
eval(fs.readFileSync(path.join(dir, 'ratings.js'), 'utf8'));
window.FynxTerminalPlugins.forEach(f => f(T, PG));

const mount = () => { document.body.replaceChildren(); const h = el('div'); document.body.append(h); return h; };
(async () => {
  ok(['rate', 'rating', 'score', 'fynxscore'].every(n => typeof pages[n] === 'function'), 'RATE and its aliases register');
  ok(['RATE', 'RATING', 'SCORE', 'FYNXSCORE'].every(n => T.PAGE_NAMES.includes(n)), 'command bar knows RATE, RATING, SCORE, FYNXSCORE');
  const html = fs.readFileSync(path.join(root, 'terminal.html'), 'utf8'), iCore = html.indexOf('ratings-core.js'), iPlug = html.indexOf('terminal/ratings.js'), iApp = html.indexOf('terminal/app.js'), iQR = html.indexOf('quantlab-research.js');
  ok(iCore > 0 && iQR < iCore && iCore < iPlug && iPlug < iApp, 'terminal.html loads quantlab-research → ratings-core → ratings → app');
  ok(/RATE/.test(fs.readFileSync(path.join(dir, 'pages.js'), 'utf8')), 'HELP lists the RATE command');

  // 1. Full data: a score, every factor, SEC links, methodology, explore links, disclaimer.
  let host = mount(); await pages.rate(host, 'exmp');
  let text = host.textContent;
  ok(head && head[0] === 'RATE' && /EXMP/.test(head[1]), 'header names the ticker (normalised to upper case)');
  ok(/RESEARCH SCORE\|\d{1,3}\/100\|/.test(text), 'shows a 0–100 research score');
  ok(host.querySelectorAll('.fx-rate-f').length === 12, 'renders all twelve factors');
  ok(/Competitive position · no weight/.test(text) && /Not scored rather than estimated/.test(text), 'unmeasured factors say why they are not scored');
  const links = [...host.querySelectorAll('a[href^="https://www.sec.gov/Archives/edgar/data/320193/"]')];
  ok(links.length >= 8 && links.every(a => a.target === '_blank' && a.rel === 'noopener'), 'inputs link to the SEC filing they came from');
  ok(/Methodology v1\.0\.0/.test(text) && /→/.test(text), 'methodology with breakpoints is on the page');
  ok(['Financial statements', 'Valuation workbench', 'Investment committee', 'SEC filings'].every(t => text.includes(t)), 'links into FA, VALUE, COMMITTEE and FILINGS');
  ok(/not a recommendation/.test(text), 'disclaimer next to the score');
  ok(/No published history for EXMP yet|Score history is unavailable/.test(text), 'empty history state when nothing is recorded');
  ok(host.querySelectorAll('[role="img"][aria-label]').length >= 12, 'score bars carry text alternatives');
  ok(JSON.parse(mem['rate-state']).sym === 'EXMP', 'the chosen ticker is remembered');

  // 2. Not enough filings: withheld with reasons, never a number.
  finFor = () => mkFin(1); host = mount(); await pages.rate(host, 'NEWCO'); text = host.textContent;
  ok(/RESEARCH SCORE\|Withheld\|insufficient data/.test(text), 'withholds the score when data is insufficient');
  ok(/No overall score for/.test(text) && /required/.test(text), 'explains exactly why the score is withheld');

  // 3. Published history renders newest first.
  finFor = () => mkFin(5);
  history = {generatedAt: new Date(NOW).toISOString(), ratings: {EXMP: {history: [{date: day(20), overall: 70, band: 'Above average', fiscalYearEnd: day(400), changes: ['First rating on record.']}, {date: day(6), overall: 74, band: 'Above average', fiscalYearEnd: day(90), changes: ['New annual report: fiscal year ended …']}]}}};
  host = mount(); await pages.rate(host, 'EXMP');
  const rows = [...host.querySelectorAll('.fx-rate-hist tbody tr')];
  ok(rows.length === 2 && /74/.test(rows[0].textContent) && /New annual report/.test(rows[0].textContent), 'history table is newest first with reasons');
  ok(/Append-only/.test(host.textContent), 'history states it is append-only');

  // 4. Failures: not an SEC filer, and an unavailable source.
  finFor = () => ({missing: 'directory'}); host = mount(); await pages.rate(host, 'SPY');
  ok(/not a US-listed company with SEC filings/.test(host.textContent) && !/RESEARCH SCORE/.test(host.textContent), 'funds and non-filers get a clear message, no score');
  finFor = () => { throw new Error('boom'); }; host = mount(); await pages.rate(host, 'AAPL');
  ok(/unavailable right now/.test(host.textContent), 'source outage shows a retry message');
  // Prices down: fundamentals still shown, overall withheld because valuation is required.
  finFor = () => mkFin(5); closes = () => { throw new Error('market down'); }; host = mount(); await pages.rate(host, 'EXMP');
  ok(/RESEARCH SCORE\|Withheld/.test(host.textContent) && /valuation/.test(host.textContent) && /Profitability · weight 1/.test(host.textContent), 'price outage withholds the overall score but keeps fundamentals');

  if (fail) { console.error(`${fail} RATE page check(s) failed`); process.exit(1); }
  console.log('Terminal RATE page: all checks passed');
})().catch(e => { console.error(e); process.exit(1); });
