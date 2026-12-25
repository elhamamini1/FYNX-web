/* FYNX research assistant: answers questions from one published report. It only repeats sentences and figures that passed the
 * report's fact check, shows their source and time, corrects a wrong premise and says when the report has no answer.
 * No outside AI is involved here. Runs in the browser and in the tests. */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxResearchAnswers = api; })(typeof globalThis === 'undefined' ? this : globalThis, function () {
  'use strict';
  const num = v => typeof v === 'number' && Number.isFinite(v), signed = (v, d = 1) => { const r = Number(v.toFixed(d)); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r).toFixed(d) + '%'; };
  const INTENTS = [
    ['advice', /\bshould i\b|\b(buy|sell|short|hold)\b.*\?|\bgood (time|investment)\b/i],
    ['why', /\bwhy\b.*\b(market|stocks?|s&p|nasdaq|dow|wall street|shares|index)\b|\bwhat(?:'s| is|’s)? (?:driving|moving)\b/i],
    ['yields', /\b(treasury|bond|10[- ]?year)\b.*\b(yield|rise|rising|fall|up|down)|\byields?\b/i],
    ['release', /\b(release|data|report|inflation|cpi|jobs|payroll|economic)\b.*\b(affect|impact|mean|matter)\b|\b(affect|impact)\b.*\b(portfolio|holdings|my)\b/i],
    ['portfolio', /\bmy (portfolio|holdings|positions|stocks|watchlist)\b/i],
    ['changed', /\bwhat(?:'s| has|’s)? changed\b|\bsince (yesterday|the morning|last)\b|\bdifferent (from|than)\b/i],
    ['sectors', /\bsectors?\b|\bindustr(y|ies)\b|\brotation\b|\boutperform/i],
    ['risks', /\brisks?\b|\bworr(y|ied)\b|\bdanger|\bgo wrong\b/i],
    ['events', /\b(tomorrow|next week|this week|upcoming|calendar|events?|monitor|watch|catalysts?|earnings date)\b/i],
    ['scenarios', /\b(scenario|bull|bear|base case|outlook|forecast|predict|where will)\b/i],
    ['levels', /\b(levels?|support|resistance|range|average)\b/i],
    ['fed', /\b(fed|fomc|rate (hike|cut|decision|increase)|interest rates?|central bank)\b/i],
    ['volatility', /\b(vix|volatil|fear|greed|sentiment)\b/i],
    ['positioning', /\b(institution|positioning|cot|cftc|hedge funds?|futures positions|insiders?|13[dfg]|form 4)\b/i],
    ['macro', /\b(inflation|cpi|unemployment|jobs|payrolls?|growth|economy)\b/i],
    ['cross', /\b(dollar|gold|oil|crude|bitcoin|crypto|euro|yen|commodit|currenc|forex|fx)\b/i],
    ['regime', /\b(regime|trend|correlation|liquidity|breadth|volume)\b/i]
  ];
  const PARTS = {yields: ['rates', 'fed'], sectors: ['sectors'], risks: ['risks'], scenarios: ['scenarios'], levels: ['levels'], fed: ['fed', 'banks'], volatility: ['sentiment', 'regime'], positioning: ['positioning', 'ownership'], macro: ['macro', 'surprises'], cross: ['cross-asset'], regime: ['regime', 'correlations', 'volume']};
  const EVENTS = ['today', 'tomorrow', 'week', 'ahead', 'afternoon', 'month'];
  const section = (r, id) => r.sections.find(s => s.id === id);
  const line = (b, label) => ({text: b.text, label: label || b.label || 'fact', refs: b.refs || []});
  function fromSection(r, id, max = 3) {
    const s = section(r, id); if (!s) return []; const out = [];
    for (const b of s.blocks) { if (b.k === 'p') out.push(line(b)); else if (b.items && b.k !== 'news') for (const i of b.items) out.push(line({...i, text: `${i.title || i.name}: ${i.text}`}, b.label)); }
    return out.slice(0, max);
  }
  function events(r, max = 5) {
    const out = []; for (const id of EVENTS) { const s = section(r, id); for (const b of s?.blocks || []) if (b.k === 'table') for (const row of b.rows) out.push({text: `${row[0].x}: ${row[1].x}${row[2].x !== '—' ? `, forecast ${row[2].x}` : ''}${row[3].x !== '—' ? `, previous ${row[3].x}` : ''}.`, label: 'fact', refs: row.map(c => c.r).filter(Boolean)}); }
    return out.slice(0, max);
  }
  function news(r) { const s = section(r, 'reported'); return (s?.blocks.find(b => b.k === 'news')?.items || []).slice(0, 3).map(n => ({text: `${n.publishers} reported: ${n.title}`, label: 'fact', refs: [], url: n.url})); }
  const topic = (q) => INTENTS.find(([, re]) => re.test(q))?.[0] || null;

  function portfolio(profile, data, q) {
    const held = (profile?.holdings || []).filter(h => data?.assets?.[h.symbol]); if (!held.length) return null;
    const rows = held.map(h => ({s: h.symbol, units: h.units, a: data.assets[h.symbol]})), out = [], src = [{src: 'fynx', at: data.session}], total = rows.reduce((n, x) => n + (num(x.units) ? x.units * x.a.p : 0), 0);
    if (total > 0) { const day = rows.reduce((n, x) => n + (num(x.units) && num(x.a.d) ? x.units * x.a.p * x.a.d / (100 + x.a.d) : 0), 0); out.push({text: `Your saved holdings with prices are worth about $${Math.round(total).toLocaleString('en-US')}. The last daily change in each adds up to ${day < 0 ? '−' : '+'}$${Math.abs(Math.round(day)).toLocaleString('en-US')}.`, label: 'analysis', refs: src}); }
    const rate = rows.filter(x => num(x.a.rate)).sort((a, b) => a.a.rate - b.a.rate), hurt = rate.filter(x => x.a.rate <= -.2), help = rate.filter(x => x.a.rate >= .2);
    if (/rate|yield|inflation|cpi|fed|release|economic|affect|impact/i.test(q)) {
      out.push({text: hurt.length ? `Over the past six months ${hurt.slice(0, 4).map(x => x.s).join(', ')} tended to fall on days when the 10-year yield rose. A release that lifts yields has gone against ${hurt.length === 1 ? 'it' : 'them'}.` : 'None of your holdings has shown a clear habit of falling when the 10-year yield rises.', label: 'analysis', refs: src});
      if (help.length) out.push({text: `${help.slice(0, 4).map(x => x.s).join(', ')} tended to rise on those days.`, label: 'analysis', refs: src});
    }
    const beta = rows.filter(x => num(x.a.beta)).sort((a, b) => b.a.beta - a.a.beta)[0]; if (beta && beta.a.beta >= 1.2) out.push({text: `${beta.s} has been your most market-sensitive holding. It moved about ${beta.a.beta.toFixed(1)}% for each 1% in the S&P 500.`, label: 'analysis', refs: src});
    const due = rows.filter(x => x.a.er).map(x => `${x.s} on ${x.a.er.date}`); if (due.length) out.push({text: `Scheduled earnings: ${due.join(', ')}.`, label: 'fact', refs: [{src: 'nasdaq'}]});
    return out;
  }
  function instrument(q, data) {
    if (!data?.assets) return null; const names = Object.entries(data.assets), upper = String(q);
    let hit = [...upper.matchAll(/\b[A-Z][A-Z.\-]{0,5}\b/g)].map(m => m[0]).find(s => data.assets[s] && !['A', 'I', 'AI', 'US', 'FED', 'ALL', 'ON', 'IT', 'NOW', 'SO', 'BE', 'ARE'].includes(s));
    if (!hit) { const low = ' ' + upper.toLowerCase().replace(/[^a-z0-9&. ]/g, ' ') + ' ', common = new Set(['target', 'gap', 'block', 'visa', 'snap', 'match', 'news', 'fox', 'ball', 'general', 'american', 'technology', 'energy', 'gold']); hit = names.find(([, a]) => { const n = a.n.toLowerCase().replace(/,? (inc\.?|corp\.?|corporation|company|plc|ltd\.?|\(class [a-c]\)|co\.)$/g, '').replace(/ (inc\.?|platforms)$/, '').trim(); return n.length > 3 && !common.has(n) && a.g !== 'Index' && low.includes(' ' + n + ' '); })?.[0]; }
    if (!hit) return null; const a = data.assets[hit], src = [{src: 'yahoo', at: a.at}], out = [];
    out.push({text: `${a.n} (${hit}) last closed at ${a.p.toLocaleString('en-US', {maximumFractionDigits: a.p < 10 ? 4 : 2})}${num(a.d) ? `, ${signed(a.d)} on the day` : ''}${num(a.m) ? ` and ${signed(a.m)} over one month` : ''}.`, label: 'fact', refs: src});
    if (num(a.a200)) out.push({text: `It is ${a.p >= a.a200 ? 'above' : 'below'} its 200-day average and ${a.p >= a.hi * .9995 ? 'at' : `${((1 - a.p / a.hi) * 100).toFixed(1)}% below`} its highest close in the past year.`, label: 'analysis', refs: src});
    if (num(a.beta)) out.push({text: `Over six months it moved about ${a.beta.toFixed(1)}% for each 1% in the S&P 500.`, label: 'analysis', refs: src});
    if (a.er) out.push({text: `Its next scheduled earnings date is ${a.er.date}.`, label: 'fact', refs: [{src: 'nasdaq'}]});
    if (a.f4) out.push({text: `${a.f4} Form 4 insider filings appeared in the past five filing days. The count does not show whether they were purchases or sales.`, label: 'fact', refs: [{src: 'sec'}]});
    return {symbol: hit, lines: out};
  }
  const WORDS = new Set('the and for with that this from what when where which why how are was were has have had will can could would does did about into over than then them they their there market markets today'.split(' '));
  function search(r, q) {
    const want = [...new Set(String(q).toLowerCase().match(/[a-z0-9&]{3,}/g) || [])].filter(w => !WORDS.has(w)); if (!want.length) return [];
    const all = []; for (const s of r.sections) for (const b of s.blocks) { const list = b.k === 'p' ? [line(b)] : (b.items || []).filter(i => i.text).map(i => line({...i, text: `${i.title || i.name}: ${i.text}`}, b.label)); for (const x of list) { const low = (s.title + ' ' + x.text).toLowerCase(), score = want.filter(w => low.includes(w)).length; if (score) all.push({...x, score}); } }
    return all.sort((a, b) => b.score - a.score).filter(x => x.score >= Math.max(1, Math.ceil(want.length / 2))).slice(0, 3);
  }
  function answer(question, {report: r, profile = null, data = null} = {}) {
    const q = String(question || '').trim(); if (!q) return null; const k = topic(q), out = {topic: k, lines: [], note: ''}, spx = r.metrics?.['^GSPC'], ten = r.metrics?.['^TNX'];
    const premise = (m, name, up, down) => { if (!m || !num(m.d)) return null; const flat = Math.abs(m.d) < (m.k === 'yield' ? .5 : .05), asksDown = down.test(q), asksUp = up.test(q); if (asksDown && !flat && m.d > 0) return `${name} rose in the session this report covers, so it did not fall.`; if (asksUp && !flat && m.d < 0) return `${name} fell in the session this report covers, so it did not rise.`; if ((asksDown || asksUp) && flat) return `${name} was little changed in the session this report covers.`; return null; };
    const UP = /\b(ris(?:e|ing)|rose|up|gain|rally|rallying|higher|climb)/i, DOWN = /\b(fall|falling|fell|down|drop|lower|sell(?:ing)?[- ]?off|crash|declin|red)\b/i;
    if (k === 'advice') { const own = instrument(q, data); out.lines = own ? own.lines : fromSection(r, 'risks', 3); out.note = 'FYNX does not tell you to buy, sell or hold. These are the facts to weigh. Consider a licensed adviser for a personal decision.'; return out; }
    const own = !['portfolio', 'release'].includes(k) && instrument(q, data);
    if (own && !['yields', 'sectors', 'fed'].includes(k)) { out.lines = own.lines; out.topic = 'instrument'; if (k === 'why') { out.lines.push(...news(r).slice(0, 2)); out.note = 'The report does not state a cause for this move.'; } return out; }
    if (k === 'why') {
      const p = premise(spx, 'The S&P 500', UP, DOWN); if (p) out.lines.push({text: p, label: 'fact', refs: [{src: 'yahoo', at: spx.at}]});
      out.lines.push(line(r.summary[0], 'fact'), ...fromSection(r, 'sectors', 1), ...fromSection(r, 'rates', 1), ...news(r)); out.note = 'These things moved at the same time. That does not prove one caused the other.';
    } else if (k === 'yields') { const p = premise(ten, 'The 10-year Treasury yield', UP, DOWN); if (p) out.lines.push({text: p, label: 'fact', refs: [{src: 'treasury', at: ten.at}]}); out.lines.push(...fromSection(r, 'rates', 2), ...fromSection(r, 'fed', 2), ...(section(r, 'rates') ? [] : [line(r.summary[1], 'fact')])); out.note = 'Yields reflect expected policy rates, inflation and demand for bonds. The report does not split a daily move into those parts.'; }
    else if (k === 'portfolio' || k === 'release') { const mine = portfolio(profile, data, q); if (mine) { out.lines = mine; if (k === 'release') out.lines.push(...events(r, 2)); } else { out.lines = k === 'release' ? [...events(r, 3), ...fromSection(r, 'macro', 2)] : []; out.need = 'holdings'; } out.note = 'Past sensitivity can change. This is not a forecast or advice.'; }
    else if (k === 'changed') { const s = section(r, 'changed'); out.lines = s ? [...fromSection(r, 'changed', 2), ...s.blocks.filter(b => b.k === 'table').flatMap(b => b.rows.slice(0, 6).map(x => ({text: `${x[0].x}: ${x[1].x} then, ${x[2].x} now (${x[3].x}).`, label: 'fact', refs: x.map(c => c.r).filter(Boolean)})))] : r.summary.slice(0, 3).map(x => line(x, 'fact')); if (!s) out.note = 'Changes are measured from the previous close.'; }
    else if (k === 'events') { out.lines = events(r); if (!out.lines.length) out.lines = EVENTS.flatMap(id => fromSection(r, id, 1)); }
    else if (k) out.lines = PARTS[k].flatMap(id => fromSection(r, id, k === 'risks' ? 5 : 3)).slice(0, 5);
    if (!out.lines.length) { out.lines = search(r, q); out.topic = out.lines.length ? 'search' : null; }
    if (!out.lines.length && !out.need) out.note = 'This report does not cover that. Try a question about the market, sectors, yields, risks or upcoming events.';
    if (k === 'scenarios') out.note = 'Scenarios are hypothetical. FYNX does not predict prices.';
    return out;
  }
  /* An AI-written answer is shown only if every number in it also appears in the facts it was given. */
  function checked(answer, facts) { const text = String(answer).replace(/\[\d+\]/g, ''), all = t => (t.match(/\d(?:[\d,]*\d)?(?:\.\d+)?/g) || []).map(n => Number(n.replace(/,/g, ''))), known = new Set(all(facts.join(' '))); return all(text).every(n => known.has(n)) && !/\b(guarantee|you should (?:buy|sell|hold)|certain to|risk-free)/i.test(text); }
  const context = (r, q) => { const found = answer(q, {report: r})?.lines || []; return [...new Set([...found.map(l => l.text), ...r.summary.map(s => s.text), ...search(r, q).map(l => l.text), ...fromSection(r, 'risks', 3).map(l => l.text)])].slice(0, 16); };
  return {answer, topic, checked, context, events, INTENTS};
});
