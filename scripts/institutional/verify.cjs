'use strict';
/* The last gate before publication. A report that fails any of these checks is not published. */
const C = require('./calendar.cjs');
const {FORMAT} = require('./text.cjs');
const {SOURCES} = require('./facts.cjs');
const PRODUCTS = require('../../content/institutional/products.cjs');
// Numbers that are part of a name, not a measurement.
const NAMES = /S&P 500|Nasdaq 100|Russell 2000|Nikkei 225|FTSE 100|CAC 40|(?:Euro )?Stoxx 50|ASX 200|Nifty 50|\b(?:2|5|10|30)-year\b|\b3-month\b|\b(?:20|50|52|200)-(?:day|week)\b|VIX (?:9-day|30-day|3-month|6-month)|13[DG](?:\/A)?|Form 4|8-K/g;
const BANNED = [/\bguarantee/i, /\brisk[- ]free\b/i, /\bcertain to\b/i, /\bwill (?:rise|fall|rally|crash|surge|jump|drop)\b/i, /\b(?:you|investors|traders) should (?:buy|sell|hold|short)\b/i, /\b(?:strong )?buy (?:now|rating|signal)\b/i, /\bsell (?:now|rating|signal)\b/i, /\bprice target\b/i, /\bNaN\b|\bundefined\b|\bnull\b|Infinity/];
const numbers = text => (text.replace(NAMES, ' ').match(/\d(?:[\d,]*\d)?(?:\.\d+)?/g) || []);
function* texts(report) {
  yield ['headline', report.headline]; for (const [i, x] of report.summary.entries()) yield ['summary ' + (i + 1), x];
  for (const s of report.sections) for (const b of s.blocks) { if (b.k === 'p') yield [s.id, b]; for (const i of b.items || []) if (i.text) yield [s.id, i]; }
}
function* cells(report) { for (const s of report.sections) for (const b of s.blocks) if (b.k === 'table') for (const row of b.rows) for (const c of row) yield [s.id + '/' + b.id, c, row]; }

function verify(report, {product, date = null, facts: f, now, previous = null}) {
  const errors = [], warnings = [], cross = []; let checked = 0;
  const bad = (where, why) => errors.push(`${where}: ${why}`);
  const ref = (where, r) => {
    checked++;
    if (!SOURCES[r.src]) bad(where, `unknown source ${r.src}`);
    if (r.k !== 'given') { if (!FORMAT[r.k]) bad(where, `unknown format ${r.k}`); else if (!Number.isFinite(r.v) || FORMAT[r.k](r.v) !== r.s) bad(where, `"${r.s}" does not match its value`); }
    if (typeof r.at === 'string' && /T/.test(r.at) && Date.parse(r.at) > now + 6e5) bad(where, `observation is in the future: ${r.at}`);
  };
  for (const [where, x] of texts(report)) {
    x.refs.forEach(r => ref(where, r));
    // Every number in a sentence has to come from a recorded value or a source's own text.
    const known = x.refs.flatMap(r => r.s.match(/\d(?:[\d,]*\d)?(?:\.\d+)?/g) || []);
    for (const n of numbers(x.text)) { const i = known.indexOf(n); if (i < 0) bad(where, `the number ${n} has no source in "${x.text}"`); else known.splice(i, 1); }
    for (const rule of BANNED) if (rule.test(x.text)) bad(where, `wording not allowed: ${x.text.match(rule)[0]}`);
    if (/ {2}|\.\.|,,| [.,;]|\w\.[A-Z]/.test(x.text)) warnings.push(`${where}: check spacing in "${x.text}"`);
  }
  for (const [where, c, row] of cells(report)) { if (c.r) ref(where, c.r); else if (numbers(c.x).length && !/^—$/.test(c.x) && c !== row[0]) bad(where, `table cell "${c.x}" has no source`); for (const rule of BANNED) if (rule.test(c.x)) bad(where, `wording not allowed: ${c.x}`); }
  // Independent sources have to agree before their figures are published.
  const compare = (name, a, b, limit) => { if (!Number.isFinite(a) || !Number.isFinite(b)) return; const ok = Math.abs(a - b) <= limit; cross.push({name, a: Number(a.toFixed(3)), b: Number(b.toFixed(3)), limit, ok}); if (!ok) bad('cross-check', `${name}: ${a.toFixed(3)} against ${b.toFixed(3)}`); };
  const q = s => f.quotes[s] && !f.quotes[s].stale ? f.quotes[s] : null, spx = q('^GSPC'), spy = q('SPY'), ndx = q('^NDX'), qqq = q('QQQ');
  if (spx && spy && spx.date === spy.date) compare('S&P 500 against the SPY fund, daily change', spx.change, spy.change, .6);
  if (ndx && qqq && ndx.date === qqq.date) compare('Nasdaq 100 against the QQQ fund, daily change', ndx.change, qqq.change, .6);
  const tnx = q('^TNX'), curve = f.curves.US; if (tnx && curve && tnx.date === curve.date) compare('10-year yield in two sources', tnx.price, curve.values['10Y'], .12);
  if (f.weekly && spx) compare('S&P 500 level in two snapshots, percent', f.weekly.spx.at(-1) / spx.price * 100, 100, 3);
  if (f.members.length >= 400 && spy && Math.abs(spy.change) >= 1.2) { const up = f.members.filter(m => m.change > 0).length / f.members.length; if (spy.change > 0 ? up < .3 : up > .7) bad('cross-check', 'the index and its members disagree on direction'); }
  // The prices must belong to the session the report is about.
  if (date) {
    const spot = f.quotes['^GSPC'], es = f.quotes['ES=F'], shut = C.isTradingDay(date) ? C.at(date, C.isEarlyClose(date) ? '13:00' : '16:00') : null;
    if (product === 'morning-note') { if (f.session !== C.previousTradingDay(date)) bad('freshness', `the last close is from ${f.session}`); if (!es || now - Date.parse(es.at) > 4 * 36e5) bad('freshness', 'index futures are more than four hours old'); }
    if (product === 'midday-brief' && (f.session !== date || now - Date.parse(spot.at) > 9e5 * 4)) bad('freshness', 'no US stock prices from this session within the past hour');
    if (product === 'closing-note' && (f.session !== date || Date.parse(spot.at) < shut - 12e4 || now < shut)) bad('freshness', 'the S&P 500 close for this session is not available yet');
    if (['weekly-outlook', 'monthly-strategy'].includes(product) && f.session < C.previousTradingDay(C.eastern(now).date)) bad('freshness', `the last close is from ${f.session}`);
  }
  // Shape.
  const need = {'morning-note': ['snapshot', 'today', 'rates', 'scenarios', 'risks'], 'midday-brief': ['snapshot', 'sectors', 'risks'], 'closing-note': ['snapshot', 'sectors', 'movers', 'risks'], 'weekly-outlook': ['snapshot', 'week', 'macro', 'fed'], 'monthly-strategy': ['snapshot', 'macro', 'fed', 'rates'], 'special-reports': ['snapshot']}[product];
  for (const id of need) if (!report.sections.some(s => s.id === id)) bad('structure', `the ${id} section is missing`);
  if (new Set(report.sections.map(s => s.id)).size !== report.sections.length) bad('structure', 'a section appears twice');
  if (report.summary.length < 3) bad('structure', 'the summary has fewer than three points');
  if (report.headline.text.length < 25 || report.headline.text.length > 130) bad('structure', 'the headline is too short or too long');
  if (!report.sections.some(s => s.tier === 'free')) bad('structure', 'nothing is free to read');
  if (!PRODUCTS[product]) bad('structure', 'unknown product');
  // A Midday or Closing report that repeats an earlier session would be a duplicate.
  if (previous && ['midday-brief', 'closing-note'].includes(product) && previous.session === report.session) bad('duplicate', `the prices are from ${report.session}, which the previous edition already covered`);
  if (previous && previous.headline === report.headline.text && previous.session === report.session) bad('duplicate', 'the headline and session match the previous edition');
  return {ok: !errors.length, errors, warnings, checked, cross};
}
module.exports = {verify, numbers, BANNED, NAMES};
