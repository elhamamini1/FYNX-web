'use strict';
/* Sentences that carry their evidence. Every number in a report is written by one of these functions, which keeps the raw
 * value, how it was formatted, the source and the observation time beside the words. verify.cjs then checks each one. */
const minus = s => s.replace(/^-/, '−');
const comma = (v, d) => v.toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});
const signed = (v, d, unit = '') => { const r = Number(v.toFixed(d)); return (r > 0 ? '+' : r < 0 ? '−' : '') + comma(Math.abs(r), d) + unit; };
const FORMAT = {
  price: v => comma(v, Math.abs(v) >= 10000 ? 0 : Math.abs(v) >= 20 ? 2 : Math.abs(v) >= 1 ? 3 : 4), fx: v => comma(v, Math.abs(v) >= 20 ? 2 : 4), yield: v => comma(v, 2) + '%', level: v => comma(v, 2), rate: v => comma(v, 2) + '%',
  pct: v => signed(v, 1, '%'), pct2: v => signed(v, 2, '%'), bp: v => signed(v, 0, ' bp'), points: v => signed(v, 1), pp: v => signed(v, 1, ' pp'),
  apct: v => comma(Math.abs(v), 1) + '%', apct2: v => comma(Math.abs(v), 2) + '%', abp: v => { const n = Math.abs(Number(v.toFixed(0))); return comma(n, 0) + (n === 1 ? ' basis point' : ' basis points'); }, apoints: v => comma(Math.abs(v), 1) + ' points',
  share: v => comma(v, 0) + '%', share1: v => comma(v, 1) + '%', int: v => comma(v, 0), sint: v => signed(v, 0), corr: v => signed(v, 2), ratio: v => comma(v, 2), times: v => comma(v, 1) + ' times', one: v => comma(v, 1), one_pct: v => minus(comma(v, 1)) + '%',
  usdb: v => '$' + comma(Math.abs(v), 0) + ' billion', usdt: v => '$' + comma(v / 1000, 2) + ' trillion'
};
const fact = (v, kind, src, at = null) => { if (!Number.isFinite(v)) throw Error(`A sentence asked for a missing ${kind} value from ${src}`); return {s: FORMAT[kind](v), v, k: kind, src, at}; };
/* Text published by a source as text: a forecast, a date or a name that contains digits. */
const given = (s, src, at = null) => ({s: String(s), k: 'given', src, at});
function join(parts) { const out = {text: '', refs: []}; for (const p of parts) { if (p === null || p === undefined || p === false) continue; if (typeof p === 'string' || typeof p === 'number') out.text += p; else if (Array.isArray(p)) { const j = join(p); out.text += j.text; out.refs.push(...j.refs); } else if ('text' in p) { out.text += p.text; out.refs.push(...p.refs); } else { out.text += p.s; out.refs.push(p); } } return out; }
const t = (strings, ...values) => { const j = join(strings.flatMap((s, i) => i < values.length ? [s, values[i]] : [s])); return {text: j.text.replace(/\s+/g, ' '), refs: j.refs}; };
const tidy = x => ({...x, text: x.text.trim()});
function listed(items, word = 'and') { if (items.length < 2) return items[0] || ''; const out = []; items.forEach((x, i) => { if (i) out.push(i === items.length - 1 ? (items.length > 2 ? ',' : '') + ` ${word} ` : ', '); out.push(x); }); return join(out); }
/* "rose 0.7%", "fell 4 basis points", "was little changed". */
const VERBS = {past: ['rose', 'fell', 'was little changed'], present: ['are up', 'are down', 'are little changed'], single: ['is up', 'is down', 'is little changed']};
const flat = (kind, v) => kind === 'yield' ? Math.abs(v) < .5 : kind === 'points' ? Math.abs(v) < .05 : Math.abs(v) < .05;
function moved(q, key = 'change', tense = 'past') {
  const v = q[key], [up, down, same] = VERBS[tense]; if (!Number.isFinite(v)) throw Error('No change for ' + q.name);
  const tail = key === 'change' && q.since ? t` since the ${given(shortDay(q.since), q.src)} close` : '';
  if (flat(q.kind, v)) return t`${same}${tail}`;
  return t`${v > 0 ? up : down} ${fact(v, q.kind === 'yield' ? 'abp' : q.kind === 'points' ? 'apoints' : 'apct', q.src, q.at)}${tail}`;
}
const shortDay = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
const priceKind = q => q.kind === 'yield' ? 'yield' : q.kind === 'points' ? 'level' : /^FX/.test(q.group || '') ? 'fx' : 'price';
/* "rose 0.7% to 7,430.93" or "was little changed at 7,430.93". */
const movedTo = (q, key = 'change', unit = '', between = '') => t`${moved(q, key)}${between} ${Number.isFinite(q[key]) && flat(q.kind, q[key]) ? 'at' : 'to'} ${unit}${last(q)}`;
const count = (n, src = 'fynx', at) => n === 0 ? 'none' : fact(n, 'int', src, at);
const last = q => fact(q.price, priceKind(q), q.src, q.at);
const change = (q, key = 'change') => Number.isFinite(q[key]) ? fact(q[key], q.kind === 'yield' ? 'bp' : q.kind === 'points' ? 'points' : key === 'change' ? 'pct2' : 'pct', q.src, q.at) : null;
module.exports = {FORMAT, fact, given, join, t, tidy, listed, moved, movedTo, count, last, change, priceKind, shortDay, comma, signed};
