/* FYNX Terminal plugin: FACTORLOOP. An automated factor-research loop in the spirit of RD-Agent(Q): each round
 * proposes factor hypotheses, implements them as formulas on 50 large US stocks, evaluates them on the research
 * period, and feeds the results back into the next round (keep the best, mutate it, combine winners, try new ideas).
 * The winner is then tested once on the later years it never saw, and judged against the number of factors tried.
 * Transparent formulas, no language model. Delayed Yahoo Finance closes. Not advice. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const {el, btn, svg, $, panel, setText, store, empty, finite, report} = T;
  const QL = T.QuantLab, QR = T.QuantResearch;
  if (!QL || !QR) return;
  const {loadCloses, alignedReturns, kpis, UNIVERSE} = QL;
  const {frame, label, lineChart, card, chartBox, note, chips} = QR.ui;
  const GREEN = '#3ecf8e', RED = '#ff5a4f', AMBER = '#ffb000', BLUE = '#5b8def', GREY = '#7d8a83';
  const pct = (v, d = 1) => finite(v) ? (v * 100).toFixed(d) + '%' : '—';
  const spct = (v, d = 1) => finite(v) ? (v >= 0 ? '+' : '−') + Math.abs(v * 100).toFixed(d) + '%' : '—';
  const num = (v, d = 2) => finite(v) ? (v < 0 ? '−' : '') + Math.abs(v).toFixed(d) : '—';
  const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN;
  const sd = a => { const m = mean(a); return a.length > 1 ? Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)) : NaN; };
  const ncdf = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), d = 0.3989422804 * Math.exp(-x * x / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x >= 0 ? 1 - p : p; };
  const rng = seed => { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  /* ------------------------------------------- factor grammar ------------------------------------------- */
  // Each family: parameter choices, a plain-English hypothesis and a formula computed from returns up to day t.
  const FAM = {
    mom: {P: [[63, 126, 252], [0, 5, 21]], say: ([L, k]) => `Stocks that rose most over ${L} days${k ? `, skipping the last ${k}` : ''}, keep rising`, f: (R, i, t, [L, k]) => sum(R[i], t - L + 1, t - k)},
    rev: {P: [[5, 10, 21]], say: ([L]) => `Last ${L} days’ losers bounce back (short-term reversal)`, f: (R, i, t, [L]) => -sum(R[i], t - L + 1, t)},
    lowvol: {P: [[21, 63, 126]], say: ([L]) => `Calmer stocks (low ${L}-day volatility) earn more per unit of risk`, f: (R, i, t, [L]) => -std(R[i], t - L + 1, t)},
    lottery: {P: [[21, 63]], say: ([L]) => `Stocks with a recent lottery-like jump (highest day in ${L}) disappoint`, f: (R, i, t, [L]) => -max(R[i], t - L + 1, t)},
    high: {P: [[126, 252]], say: ([L]) => `Stocks near their ${L}-day high keep going (anchoring)`, f: (R, i, t, [L], Pr) => Math.log(Pr[i][t] / maxP(Pr[i], t - L + 1, t))},
    lowbeta: {P: [[63, 126, 252]], say: ([L]) => `Low-beta stocks beat high-beta ones (betting against beta, ${L} days)`, f: (R, i, t, [L], Pr, M) => -beta(R[i], M, t - L + 1, t)},
    idio: {P: [[63, 126]], say: ([L]) => `Low idiosyncratic volatility (${L} days) outperforms`, f: (R, i, t, [L], Pr, M) => -idio(R[i], M, t - L + 1, t)},
    skew: {P: [[63, 126]], say: ([L]) => `Positively skewed stocks (${L} days) are overpriced`, f: (R, i, t, [L]) => -skew(R[i], t - L + 1, t)},
    steady: {P: [[63, 126]], say: ([L]) => `Steady climbers (share of up days over ${L}) keep climbing`, f: (R, i, t, [L]) => { let u = 0; for (let k = t - L + 1; k <= t; k++) u += R[i][k] > 0; return u / L; }}
  };
  function sum(a, s, e) { let v = 0; for (let k = Math.max(1, s); k <= e; k++) v += a[k]; return v; }
  function std(a, s, e) { let m = 0, n = 0; for (let k = s; k <= e; k++) { m += a[k]; n++; } m /= n; let q = 0; for (let k = s; k <= e; k++) q += (a[k] - m) ** 2; return Math.sqrt(q / (n - 1)); }
  function max(a, s, e) { let v = -Infinity; for (let k = s; k <= e; k++) v = Math.max(v, a[k]); return v; }
  function maxP(a, s, e) { let v = 0; for (let k = s; k <= e; k++) v = Math.max(v, a[k]); return v; }
  function beta(a, m, s, e) { let ma = 0, mm = 0, n = e - s + 1; for (let k = s; k <= e; k++) { ma += a[k]; mm += m[k]; } ma /= n; mm /= n; let c = 0, v = 0; for (let k = s; k <= e; k++) { c += (a[k] - ma) * (m[k] - mm); v += (m[k] - mm) ** 2; } return v ? c / v : 0; }
  function idio(a, m, s, e) { const b = beta(a, m, s, e); let q = 0, n = 0, mu = 0; for (let k = s; k <= e; k++) mu += a[k] - b * m[k]; mu /= e - s + 1; for (let k = s; k <= e; k++) { q += (a[k] - b * m[k] - mu) ** 2; n++; } return Math.sqrt(q / (n - 1)); }
  function skew(a, s, e) { const n = e - s + 1; let m = 0; for (let k = s; k <= e; k++) m += a[k]; m /= n; let m2 = 0, m3 = 0; for (let k = s; k <= e; k++) { const d = a[k] - m; m2 += d * d; m3 += d * d * d; } m2 /= n; m3 /= n; return m2 > 0 ? m3 / Math.pow(m2, 1.5) : 0; }
  const keyOf = c => c.parts.map(p => ((p.s || 1) < 0 ? '−' : '') + p.fam + '(' + p.p.join(',') + ')').join(' + ');
  const sayOf = c => c.parts.length === 1 ? FAM[c.parts[0].fam].say(c.parts[0].p) : 'Combine: ' + c.parts.map(p => ((p.s || 1) < 0 ? 'the opposite of: ' : '') + FAM[p.fam].say(p.p).replace(/^./, s => s.toLowerCase())).join(' AND ');
  const rank = a => { const o = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]), r = new Array(a.length); let i = 0; while (i < o.length) { let j = i; while (j + 1 < o.length && o[j + 1][0] === o[i][0]) j++; for (let k = i; k <= j; k++) r[o[k][1]] = (i + j) / 2; i = j + 1; } return r; };
  function spearman(x, y) { const rx = rank(x), ry = rank(y), mx = mean(rx), my = mean(ry); let c = 0, a = 0, b = 0; for (let i = 0; i < x.length; i++) { c += (rx[i] - mx) * (ry[i] - my); a += (rx[i] - mx) ** 2; b += (ry[i] - my) ** 2; } return a && b ? c / Math.sqrt(a * b) : 0; }

  /* --------------------------------------------- evaluation --------------------------------------------- */
  // Monthly cross-sectional test: at each rebalance day, rank stocks by the factor and compare with the next 21 days.
  function evaluate(D, cand, dates, windows) {
    const ics = [], ls = [];
    for (const t of dates) {
      const vals = [], fwd = [];
      for (let i = 0; i < D.N; i++) {
        let v = 0, ok = true;
        for (const p of cand.parts) { const z = D.cache(p, t)[i]; if (!finite(z)) { ok = false; break; } v += (p.s || 1) * z; }
        if (ok && finite(D.fwd[t][i])) { vals.push(v); fwd.push(D.fwd[t][i]); }
      }
      if (vals.length < 20) continue;
      ics.push(spearman(vals, fwd));
      const o = vals.map((v, i) => [v, fwd[i]]).sort((a, b) => a[0] - b[0]), q = Math.max(1, Math.floor(o.length / 5));
      const spread = mean(o.slice(-q).map(x => x[1])) - mean(o.slice(0, q).map(x => x[1]));
      ls.push(spread);
      if (windows) windows.push({from: D.dates[t], through: D.dates[t + D.step], n: vals.length, ic: ics[ics.length - 1], spread});
    }
    const m = mean(ics), s = sd(ics), n = ics.length;
    return {ic: m, t: s > 0 ? m / s * Math.sqrt(n) : 0, n, ls: mean(ls), lsSeries: ls, hit: ics.filter(v => v > 0).length / Math.max(1, n)};
  }
  function prepare(A) {
    const N = A.symbols.length, Tn = A.prices[0].length, Pr = A.prices, R = A.prices.map(p => { const r = new Float64Array(Tn); for (let k = 1; k < Tn; k++) r[k] = Math.log(p[k] / p[k - 1]); return r; });
    const M = new Float64Array(Tn); for (let k = 1; k < Tn; k++) { let s = 0; for (let i = 0; i < N; i++) s += R[i][k]; M[k] = s / N; }
    const start = 260, step = 21, days = []; for (let t = start; t + step < Tn; t += step) days.push(t);
    const fwd = {}; days.forEach(t => { fwd[t] = Pr.map(p => Math.log(p[t + step] / p[t])); });
    const memo = new Map();
    // cross-sectional z-scores of one factor on one day, so factors can be added together
    const cache = (part, t) => { const k = part.fam + part.p.join(',') + '@' + t; if (memo.has(k)) return memo.get(k); const raw = Array.from({length: N}, (_, i) => { try { return FAM[part.fam].f(R, i, t, part.p, Pr, M); } catch (_) { return NaN; } }); const ok = raw.filter(finite), m = mean(ok), s = sd(ok) || 1, z = raw.map(v => finite(v) ? Math.max(-3, Math.min(3, (v - m) / s)) : NaN); memo.set(k, z); return z; };
    const cut = Math.floor(days.length * 0.6);
    return {N, Tn, R, M, Pr, days, step, fwd, cache, isDays: days.slice(0, cut), oosDays: days.slice(cut), symbols: A.symbols, dates: A.dates};
  }
  function randomPart(rand, fam) { const f = fam || Object.keys(FAM)[Math.floor(rand() * Object.keys(FAM).length)]; return {fam: f, p: FAM[f].P.map(ch => ch[Math.floor(rand() * ch.length)])}; }
  function mutate(rand, c) { const parts = c.parts.map(p => ({fam: p.fam, p: [...p.p], s: p.s || 1})), j = Math.floor(rand() * parts.length), P = FAM[parts[j].fam].P, k = Math.floor(rand() * P.length), opts = P[k].filter(v => v !== parts[j].p[k]); if (opts.length) parts[j].p[k] = opts[Math.floor(rand() * opts.length)]; return {parts}; }
  async function loop(D, seed, rounds = 5) {
    const rand = rng(seed), log = [], tried = new Map(); let pool = [];
    const test = (cand, round, origin) => { const k = keyOf(cand); if (tried.has(k)) return null; const r = {cand, key: k, say: sayOf(cand), round, origin, is: evaluate(D, cand, D.isDays)}; tried.set(k, r); log.push(r); return r; };
    for (let round = 1; round <= rounds; round++) {
      const props = [];
      if (round === 1) { const fams = Object.keys(FAM).sort(() => rand() - 0.5).slice(0, 6); fams.forEach(f => props.push([{parts: [randomPart(rand, f)]}, 'new idea'])); }
      else {
        const best = pool.slice(0, 2);
        best.forEach(b => { props.push([mutate(rand, b.cand), `tweak of ${b.key}`]); props.push([mutate(rand, b.cand), `tweak of ${b.key}`]); });
        // combine the leaders, each pointing the way it worked
        if (best.length === 2) {
          const seen = new Set(), parts = best.flatMap(b => b.cand.parts.map(p => ({fam: p.fam, p: [...p.p], s: (p.s || 1) * (b.is.ic < 0 ? -1 : 1)}))).filter(p => { const k = p.fam + p.p.join(','); if (seen.has(k)) return false; seen.add(k); return true; });
          if (parts.length > 1 && parts.length <= 3) props.push([{parts}, 'combine the two leaders']);
        }
        props.push([{parts: [randomPart(rand)]}, 'new idea'], [{parts: [randomPart(rand)]}, 'new idea']);
      }
      for (const [c, o] of props) test(c, round, o);
      pool = [...tried.values()].sort((a, b) => Math.abs(b.is.t) - Math.abs(a.is.t));
      log.filter(l => l.round === round).forEach(l => { l.kept = pool.slice(0, 2).includes(l); });
      await new Promise(r => setTimeout(r, 0));
    }
    const best = pool[0], sign = best.is.ic < 0 ? -1 : 1, windows = [], oos = evaluate(D, best.cand, D.oosDays, windows);
    const evidence = windows.map(w => ({...w, ic: sign * w.ic, spread: sign * w.spread}));
    const all = [...tried.values()].map(l => ({...l, oos: evaluate(D, l.cand, D.oosDays)}));
    const bonf = Math.min(1, 2 * (1 - ncdf(Math.abs(best.is.t))) * all.length);
    const corr = spearman(all.map(a => a.is.ic), all.map(a => a.oos.ic));
    return {seed, rounds, log, best, sign, evidence, oos: {...oos, ic: sign * oos.ic, t: sign * oos.t, ls: sign * oos.ls, lsSeries: oos.lsSeries.map(v => sign * v), hit: sign > 0 ? oos.hit : 1 - oos.hit}, isS: {...best.is, ic: sign * best.is.ic, t: sign * best.is.t, ls: sign * best.is.ls, lsSeries: best.is.lsSeries.map(v => sign * v)}, all, bonf, corr, tried: all.length};
  }

  /* ------------------------------------------------- page ------------------------------------------------- */
  const FV = (() => { let s = {}; try { s = JSON.parse(store.get('factorloop') || '{}') || {}; } catch (_) {} return {seed: Number.isInteger(s.seed) && s.seed > 0 && s.seed < 1e6 ? s.seed : 1, rounds: [3, 5, 8].includes(s.rounds) ? s.rounds : 5}; })();
  const save = () => store.set('factorloop', JSON.stringify(FV));
  const memo = new Map();
  let dataP = null;
  const data = () => dataP || (dataP = loadCloses(UNIVERSE, '5y').then(d => { const A = alignedReturns(d.series, UNIVERSE);
    if (!A || A.symbols.length < 30 || A.dates.length < 700) throw new Error('Not enough stock history right now.');
    // alignedReturns labels its returns from index 1 but keeps the first close. Restore the offset for price-indexed dates.
    return prepare({...A, dates: [null, ...A.dates]}); }).catch(e => { dataP = null; throw e; }));
  const get = () => { const {seed, rounds} = FV, k = seed + '|' + rounds; if (!memo.has(k)) memo.set(k, data().then(D => loop(D, seed, rounds).then(r => ({...r, D}))).catch(e => { memo.delete(k); throw e; })); return memo.get(k); };
  const cum = rs => { let e = 1; return rs.map(v => (e *= Math.exp(v))); };
  function scatter(box, pts, {xl, yl, aria}) {
    const {w, h, s} = frame(box, aria), padL = 46, padR = 10, padT = 10, padB = 28, iw = w - padL - padR, ih = h - padT - padB;
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x0 = Math.min(0, ...xs), x1 = Math.max(0, ...xs), y0 = Math.min(0, ...ys), y1 = Math.max(0, ...ys), X = v => padL + (v - x0) / ((x1 - x0) || 1) * iw, Y = v => padT + (y1 - v) / ((y1 - y0) || 1) * ih;
    s.append(svg('line', {x1: X(0), x2: X(0), y1: padT, y2: padT + ih, stroke: '#2a3530'}), svg('line', {x1: padL, x2: padL + iw, y1: Y(0), y2: Y(0), stroke: '#2a3530'}));
    [...pts].sort((a, b) => (a.big ? 1 : 0) - (b.big ? 1 : 0)).forEach(p => { const c = svg('circle', {cx: X(p.x), cy: Y(p.y), r: p.big ? 6 : 3.5, fill: p.color, 'fill-opacity': 0.85, stroke: p.big ? '#fff' : 'none'}); const t = svg('title'); t.textContent = p.title; c.append(t); s.append(c); });
    label(s, padL + iw, padT + ih + 22, xl, {'text-anchor': 'end'}); label(s, padL + 2, padT + 8, yl);
    [y0, y1].forEach(v => label(s, padL - 4, Y(v) + 3, v.toFixed(2), {'text-anchor': 'end'})); [x0, x1].forEach((v, j) => label(s, X(v), padT + ih + 12, v.toFixed(2), {'text-anchor': j ? 'end' : 'start'}));
    box.replaceChildren(s);
  }
  async function renderPanel() {
    const host = panel('factorloop'); empty(host, 'Running the factor research loop…');
    let r; try { r = await get(); } catch (e) { report('factorloop', e); return empty(host, e.message); }
    if (!$('tp-factorloop')) return; host.replaceChildren(); setText('n-factorloop', `${r.tried} factors tried`);
    const w = el('div', 'fx-ql'), good = r.oos.t > 2 && r.bonf < 0.05; host.append(w);
    kpis(w, [['WINNER', r.best.key.length > 22 ? r.best.key.slice(0, 22) + '…' : r.best.key, `research IC ${num(r.isS.ic, 3)}`], ['OUT OF SAMPLE', `IC ${num(r.oos.ic, 3)}`, `t ${num(r.oos.t)}`, r.oos.t > 2 ? GREEN : r.oos.t > 0 ? AMBER : RED], ['VERDICT', good ? 'SURVIVED' : r.oos.t > 0 ? 'WEAKER' : 'FAILED', `${r.tried} tried`, good ? GREEN : r.oos.t > 0 ? AMBER : RED]]);
    const cb = el('div', 'fx-ql-chart'); w.append(cb);
    requestAnimationFrame(() => lineChart(cb, {series: [{v: [...cum(r.isS.lsSeries), ...r.oos.lsSeries.map(() => NaN)], color: BLUE, width: 1.5, name: 'Research'}, {v: [...r.isS.lsSeries.map((_, i, a) => i === a.length - 1 ? cum(r.isS.lsSeries)[i] : NaN), ...cum(r.oos.lsSeries).map(v => v * cum(r.isS.lsSeries).slice(-1)[0])], color: AMBER, width: 1.5, name: 'Unseen'}], xs: [...r.D.isDays, ...r.D.oosDays].map(t => r.D.dates[t]), log: true, yfmt: v => v.toFixed(2) + '×', aria: 'Long-short growth of the winning factor'}));
  }
  function csvCell(v) {
    if (typeof v === 'number') return finite(v) ? String(v) : '';
    const value = String(v ?? ''), safe = /^[\s]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
    return /[",\r\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
  }
  function validationCsv(r, windows = r.evidence) {
    const fields = ['loop_seed', 'rounds', 'winner_formula', 'winner_direction', 'rank_date', 'return_through',
      'stocks', 'rank_ic', 'long_short_log_spread'];
    const rows = windows.map(w => [r.seed, r.rounds, r.best.key, r.sign < 0 ? 'reversed' : 'original',
      w.from, w.through, w.n, w.ic, w.spread]);
    return [fields, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }
  function researchLogCsv(r, ordered) {
    const fields = ['loop_seed', 'rounds', 'round', 'hypothesis', 'formula', 'origin',
      'research_rank_ic', 'research_t_stat', 'unseen_rank_ic', 'selection'];
    const rows = ordered.map(f => [r.seed, r.rounds, f.round, f.say, f.key, f.origin,
      f.is?.ic, f.is?.t, f.oos?.ic, f.key === r.best.key ? 'winner' : f.kept ? 'kept' : 'not kept']);
    return [fields, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }
  function researchLogExport(r, ordered) {
    const actions = el('div', 'fx-ql-row'), status = note('');
    status.setAttribute('role', 'status');
    const download = btn('Download research log (CSV)', 'fx-ql-btn', () => {
      if (!actions.isConnected || !ordered.length) return;
      let url, link;
      try {
        url = URL.createObjectURL(new Blob([researchLogCsv(r, ordered)], {type: 'text/csv;charset=utf-8'}));
        link = el('a'); link.href = url; link.download = `fynx-factor-research-loop-${r.seed}-${r.rounds}r.csv`;
        document.body.append(link); link.click();
        status.textContent = 'CSV download requested.';
      } catch (_) {
        status.textContent = 'The browser could not start the CSV download.';
      } finally {
        link?.remove();
        if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    });
    download.type = 'button'; download.disabled = !ordered.length; download.style.minHeight = '44px';
    actions.append(download, status); return actions;
  }
  function validationExport(r, getWindows = null) {
    const row = el('div', 'fx-ql-row'), status = note('');
    status.setAttribute('role', 'status');
    const download = btn(getWindows ? 'Download shown windows (CSV)' : 'Download validation windows (CSV)', 'fx-ql-btn', () => {
      const windows = getWindows ? getWindows() : r.evidence;
      if (!windows.length) return;
      let url, link;
      try {
        url = URL.createObjectURL(new Blob([validationCsv(r, windows)], {type: 'text/csv;charset=utf-8'}));
        link = el('a'); link.href = url; link.download = `fynx-factor-validation-loop-${r.seed}-${r.rounds}r${getWindows ? '-shown' : ''}.csv`;
        document.body.append(link); link.click();
        status.textContent = 'CSV download requested.';
      } catch (_) {
        status.textContent = 'The browser could not start the CSV download.';
      } finally {
        link?.remove();
        if (url) setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    });
    download.style.minHeight = '44px'; row.append(download, status);
    return {row, download, status};
  }
  function validationEndingYear(through) {
    if (typeof through !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(through)) return null;
    const end = new Date(through + 'T00:00:00Z');
    return finite(end.getTime()) && end.toISOString().slice(0, 10) === through ? through.slice(0, 4) : null;
  }
  function validationByYear(windows) {
    const groups = new Map();
    for (const {through, ic} of windows) {
      const year = validationEndingYear(through);
      if (!year || !finite(ic) || Math.abs(ic) > 1) continue;
      if (!groups.has(year)) groups.set(year, {year, count: 0, positive: 0, zero: 0, negative: 0, sum: 0});
      const row = groups.get(year);
      row.count++; row.sum += ic;
      row[ic > 0 ? 'positive' : ic < 0 ? 'negative' : 'zero']++;
    }
    return [...groups.values()].sort((a, b) => b.year.localeCompare(a.year))
      .map(({sum, ...row}) => ({...row, meanIc: sum / row.count}));
  }
  function annualValidation(windows) {
    const details = el('details'), summary = el('summary', '', 'Compare validation by year');
    summary.style.cssText = 'min-height:44px;align-content:center;cursor:pointer';
    details.append(summary, note('Held-out windows are grouped by their ending year, even if they started in December. Mean rank IC gives every window equal weight. Partial years may have fewer windows; IC measures ranking, not profit.'));
    const rows = validationByYear(windows);
    if (!rows.length) {
      details.append(note('No held-out windows had both a verified end date and a finite rank IC.'));
      return details;
    }
    const scroller = el('div');
    scroller.style.cssText = 'min-width:0;max-width:100%;overflow:auto';
    scroller.tabIndex = 0; scroller.setAttribute('role', 'region');
    scroller.setAttribute('aria-label', 'Scroll validation years');
    const table = el('table', 'fx-ql-tbl'), head = el('thead'), headings = el('tr'), body = el('tbody');
    table.setAttribute('aria-label', 'Winning factor validation by end year');
    for (const label of ['End year', 'Windows', 'Positive IC', 'Zero IC', 'Negative IC', 'Mean rank IC']) {
      const th = el('th', '', label); th.scope = 'col'; headings.append(th);
    }
    for (const row of rows) {
      const tr = el('tr'), year = el('th', '', row.year); year.scope = 'row';
      tr.append(year, ...[row.count, row.positive, row.zero, row.negative, num(row.meanIc, 3)].map(value => el('td', '', String(value))));
      body.append(tr);
    }
    head.append(headings); table.append(head, body); scroller.append(table); details.append(scroller);
    const skipped = windows.length - rows.reduce((n, row) => n + row.count, 0);
    if (skipped) details.append(note(`${skipped} window${skipped === 1 ? '' : 's'} without a valid end date or rank IC not counted.`));
    return details;
  }
  function validationDirectionCounts(windows) {
    const sign = n => n > 0 ? 0 : n < 0 ? 2 : 1;
    const counts = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    let unavailable = 0;
    for (const w of windows) {
      if (!finite(w?.ic) || Math.abs(w.ic) > 1 || !finite(w?.spread)) { unavailable++; continue; }
      counts[sign(w.ic)][sign(w.spread)]++;
    }
    return {counts, unavailable};
  }
  function validationDirections(windows) {
    const details = el('details'), summary = el('summary', '', 'Compare rank IC and spread direction');
    summary.style.cssText = 'min-height:44px;align-content:center;cursor:pointer';
    const {counts, unavailable} = validationDirectionCounts(windows);
    details.append(summary, note('Counts use all held-out windows and unrounded values. Rank IC measures how well the factor ordered stocks. The spread compares the top and bottom groups’ average log returns before costs. A positive IC does not guarantee a positive spread.'));
    if (unavailable === windows.length) {
      details.append(note('No held-out windows had both a valid rank IC and a finite spread.'));
      return details;
    }
    const scroller = el('div'), table = el('table', 'fx-ql-tbl'), head = el('thead'), headings = el('tr'), body = el('tbody');
    scroller.style.cssText = 'min-width:0;max-width:100%;overflow:auto';
    scroller.tabIndex = 0; scroller.setAttribute('role', 'region');
    scroller.setAttribute('aria-label', 'Scroll rank and spread directions');
    table.setAttribute('aria-label', 'Held-out rank and spread direction counts');
    for (const label of ['Rank IC', 'Positive spread', 'Zero spread', 'Negative spread']) {
      const th = el('th', '', label); th.scope = 'col'; headings.append(th);
    }
    for (const [i, label] of ['Positive IC', 'Zero IC', 'Negative IC'].entries()) {
      const row = el('tr'), th = el('th', '', label); th.scope = 'row';
      row.append(th, ...counts[i].map(n => el('td', '', String(n)))); body.append(row);
    }
    head.append(headings); table.append(head, body); scroller.append(table); details.append(scroller);
    if (unavailable) details.append(note(`${unavailable} window${unavailable === 1 ? '' : 's'} without both values not counted.`));
    return details;
  }
  function recentValidationWindows(windows) {
    const size = 6;
    const dateOK = value => {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const day = new Date(value + 'T00:00:00Z');
      return finite(day.getTime()) && day.toISOString().slice(0, 10) === value;
    };
    const usable = windows.filter(w => dateOK(w?.from) && dateOK(w.through) && w.from < w.through &&
      finite(w.ic) && Math.abs(w.ic) <= 1 && finite(w.spread));
    const last = usable.sort((a, b) => a.through.localeCompare(b.through)).slice(-2 * size);
    const omitted = windows.length - usable.length;
    if (last.length !== 2 * size) return {status: 'insufficient', omitted};
    if (last.some((w, i) => i > 0 && (last[i - 1].through > w.from || last[i - 1].through === w.through))) {
      return {status: 'overlapping', omitted};
    }
    const describe = rows => ({
      from: rows[0].from, through: rows.at(-1).through, size,
      meanIC: mean(rows.map(w => w.ic)), positiveIC: rows.filter(w => w.ic > 0).length,
      meanSpread: mean(rows.map(w => w.spread)), positiveSpread: rows.filter(w => w.spread > 0).length
    });
    return {status: 'ready', omitted, previous: describe(last.slice(0, size)), recent: describe(last.slice(size))};
  }
  function validationRecency(windows) {
    const details = el('details'), heading = el('summary', '', 'Compare recent and previous validation windows');
    heading.style.cssText = 'min-height:44px;align-content:center;cursor:pointer';
    const r = recentValidationWindows(windows);
    details.append(heading, note('Compares the latest 6 usable held-out windows with the preceding 6, regardless of table filters. Each window has equal weight. Rank IC measures ordering; the long–short spread is before costs. Neither is a forecast.'));
    if (r.omitted) details.append(note(`${r.omitted} window${r.omitted === 1 ? '' : 's'} with missing or invalid dates or measures excluded.`));
    if (r.status !== 'ready') {
      details.append(note(r.status === 'overlapping' ? 'Recent and previous windows cannot be verified as separate.' : 'At least 12 usable held-out windows are needed.'));
      return details;
    }
    const scroller = el('div'), table = el('table', 'fx-ql-tbl'), head = el('thead'), headings = el('tr'), body = el('tbody');
    scroller.style.cssText = 'min-width:0;max-width:100%;overflow:auto';
    scroller.tabIndex = 0; scroller.setAttribute('role', 'region');
    scroller.setAttribute('aria-label', 'Scroll recent and previous validation');
    table.setAttribute('aria-label', 'Held-out validation comparison');
    for (const label of ['Group', 'Date span', 'Mean rank IC', 'Positive IC', 'Mean log spread', 'Positive spread']) {
      const th = el('th', '', label); th.scope = 'col'; headings.append(th);
    }
    for (const [label, row] of [['Recent', r.recent], ['Previous', r.previous]]) {
      const tr = el('tr'), first = el('th', '', label); first.scope = 'row';
      tr.append(first, ...[`${row.from} to ${row.through}`, num(row.meanIC, 3), `${row.positiveIC}/${row.size}`,
        spct(row.meanSpread, 2), `${row.positiveSpread}/${row.size}`].map(x => el('td', '', x)));
      body.append(tr);
    }
    head.append(headings); table.append(head, body); scroller.append(table); details.append(scroller);
    return details;
  }
  function matchesDirection(value, direction, limit = Infinity) {
    if (direction === 'all') return true;
    if (!finite(value) || Math.abs(value) > limit) return false;
    return direction === 'negative' ? value < 0 : direction === 'positive' ? value > 0 : direction === 'zero' && value === 0;
  }
  function validationWindowMatches(window, icDirection, spreadDirection = 'all') {
    return matchesDirection(window?.ic, icDirection, 1) && matchesDirection(window?.spread, spreadDirection);
  }
  function stockCountThresholds(windows) {
    const counts = [...new Set(windows.map(w => w?.n).filter(n => Number.isSafeInteger(n) && n >= 20))].sort((a, b) => a - b);
    return counts.slice(1); // The smallest valid count is already represented by All sample sizes.
  }
  function shownValidationWindows(windows, icDirection, spreadDirection, endingYear, minimumStocks = null) {
    return [...windows].reverse().filter(w => validationWindowMatches(w, icDirection, spreadDirection) &&
      (endingYear === 'all' || validationEndingYear(w?.through) === endingYear) &&
      (minimumStocks === null || (Number.isSafeInteger(minimumStocks) && minimumStocks >= 20 &&
        Number.isSafeInteger(w?.n) && w.n >= minimumStocks)));
  }
  // The filtered list is already newest first. Stable sorting keeps that order for ties.
  function orderValidationWindows(windows, order) {
    const rows = [...windows];
    const byStocks = order === 'stocks-most' || order === 'stocks-fewest';
    if (!byStocks && order !== 'rank-ic' && order !== 'spread') return rows;
    const metric = byStocks ? 'n' : order === 'rank-ic' ? 'ic' : 'spread';
    const value = w => {
      const v = w?.[metric];
      if (byStocks) return Number.isSafeInteger(v) && v >= 20 ? v : null;
      return finite(v) && (metric === 'ic' ? Math.abs(v) <= 1 : finite(v * 100)) ? v : null;
    };
    return rows.sort((a, b) => {
      const x = value(a), y = value(b);
      if (x === null) return y === null ? 0 : 1;
      if (y === null) return -1;
      const direction = order === 'stocks-most' ? -1 : 1;
      return x < y ? -direction : x > y ? direction : 0;
    });
  }
  function shownValidationMedians(windows) {
    const paired = windows.filter(w => finite(w?.ic) && Math.abs(w.ic) <= 1 &&
      finite(w?.spread) && finite(w.spread * 100));
    if (!paired.length) return {count: 0, ic: null, spread: null};
    function median(metric) {
      const sorted = paired.map(w => w[metric]).sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    }
    return {count: paired.length, ic: median('ic'), spread: median('spread')};
  }
  function evidenceSortHeader(order) {
    switch (order) {
      case 'rank-ic': return [3, 'ascending'];
      case 'spread': return [4, 'ascending'];
      case 'stocks-most': return [2, 'descending'];
      case 'stocks-fewest': return [2, 'ascending'];
      default: return [0, 'descending'];
    }
  }
  function evidenceCard(r) {
    const details = el('details', 'fx-factor-evidence'), summary = el('summary', '', `Show ${r.evidence.length} validation windows`);
    summary.style.cssText = 'min-height:44px;align-content:center;cursor:pointer';
    const controls = el('div', 'fx-ql-row');
    controls.style.flexWrap = 'wrap';
    function directionPicker(label, metric) {
      const field = el('label', '', label + ' '), select = el('select');
      select.style.minHeight = '44px'; select.setAttribute('aria-label', label);
      for (const [value, text] of [['all','All windows'], ['negative','Negative ' + metric], ['zero','Zero ' + metric], ['positive','Positive ' + metric]]) {
        const option = el('option', '', text); option.value = value; select.append(option);
      }
      field.append(select); controls.append(field);
      return select;
    }
    const filter = directionPicker('Filter by rank IC', 'IC');
    const spreadFilter = directionPicker('Filter by long–short spread', 'spread');
    const field = el('label', '', 'Filter by ending year '), year = el('select');
    year.style.minHeight = '44px'; year.setAttribute('aria-label', 'Filter by ending year');
    const years = [...new Set(r.evidence.map(w => validationEndingYear(w?.through)).filter(Boolean))].sort().reverse();
    for (const [value, text] of [['all', 'All years'], ...years.map(y => [y, y])]) {
      const option = el('option', '', text); option.value = value; year.append(option);
    }
    field.append(year); controls.append(field);
    const thresholds = stockCountThresholds(r.evidence);
    const stockFilter = thresholds.length ? el('select') : null;
    if (stockFilter) {
      const label = el('label', '', 'Minimum stocks ranked ');
      stockFilter.style.minHeight = '44px';
      stockFilter.setAttribute('aria-label', 'Minimum stocks ranked');
      for (const n of [null, ...thresholds]) {
        const option = el('option', '', n === null ? 'All sample sizes' : n + ' or more');
        option.value = n === null ? '' : String(n);
        stockFilter.append(option);
      }
      label.append(stockFilter); controls.append(label);
    }
    const orderField = el('label', '', 'Sort shown windows ');
    const order = el('select');
    order.style.minHeight = '44px';
    order.setAttribute('aria-label', 'Sort shown windows');
    for (const [value, label] of [['newest', 'Newest first'], ['rank-ic', 'Lowest rank IC first'], ['spread', 'Lowest long–short spread first'],
      ['stocks-most', 'Most stocks ranked first'], ['stocks-fewest', 'Fewest stocks ranked first']]) {
      const option = el('option', '', label); option.value = value; order.append(option);
    }
    orderField.append(order); controls.append(orderField);
    const status = note(''); status.setAttribute('role', 'status');
    controls.append(status);
    const medians = note(''); medians.classList.add('fx-factor-shown-medians');
    medians.setAttribute('role', 'status');
    const scroller = el('div'); scroller.style.cssText = 'min-width:0;max-width:100%;overflow-x:auto';
    scroller.tabIndex = 0; scroller.setAttribute('role', 'region');
    scroller.setAttribute('aria-label', 'Validation windows table scroll area');
    const table = el('table', 'fx-ql-tbl'), head = el('thead'), row = el('tr'), body = el('tbody');
    table.setAttribute('aria-label', 'Winning factor validation windows');
    for (const label of ['Rank date', 'Return through', 'Stocks', 'Rank IC', 'Long–short log spread']) {
      const th = el('th', '', label); th.scope = 'col'; row.append(th);
    }
    head.append(row); table.append(head, body); scroller.append(table);
    let chosen = [];
    const shownExport = validationExport(r, () => chosen);
    function updateEvidence() {
      chosen = orderValidationWindows(shownValidationWindows(r.evidence, filter.value, spreadFilter.value, year.value,
        stockFilter?.value ? Number(stockFilter.value) : null), order.value);
      const [sortColumn, direction] = evidenceSortHeader(order.value);
      for (const [index, heading] of Array.from(row.cells).entries()) {
        if (index === sortColumn) heading.setAttribute('aria-sort', direction);
        else heading.removeAttribute('aria-sort');
      }
      const typical = shownValidationMedians(chosen);
      medians.hidden = chosen.length === 0;
      medians.textContent = !chosen.length ? '' : typical.count
        ? `Shown windows · median rank IC ${num(typical.ic, 3)} · median long–short log spread ${spct(typical.spread, 2)} before costs (${typical.count} of ${chosen.length} with both values).`
        : 'Shown-window medians unavailable: no displayed windows have both usable values.';
      shownExport.download.disabled = chosen.length === 0;
      shownExport.status.textContent = '';
      body.replaceChildren();
      for (const w of chosen) {
        const tr = el('tr'), first = el('th', '', w.from || '—'); first.scope = 'row';
        tr.append(first, el('td', '', w.through || '—'), el('td', '', String(w.n)), el('td', '', num(w.ic, 3)), el('td', '', spct(w.spread, 2)));
        body.append(tr);
      }
      scroller.hidden = chosen.length === 0;
      status.textContent = `Showing ${chosen.length} of ${r.evidence.length} validation windows.` +
        (chosen.length ? '' : ' No windows match this filter.');
    }
    filter.addEventListener('change', updateEvidence);
    spreadFilter.addEventListener('change', updateEvidence);
    year.addEventListener('change', updateEvidence);
    stockFilter?.addEventListener('change', updateEvidence);
    order.addEventListener('change', updateEvidence);
    updateEvidence();
    details.append(summary, controls, medians, scroller, shownExport.row, note('Filters use the ending (“Return through”) year and unrounded rank IC and long–short log spread before costs. Minimum stocks uses the recorded count for each window. Sorting uses unrounded values and puts unavailable values last. Download shown windows keeps the table order; the separate full CSV and summaries still use all applicable windows.'));
    return card('WINNER · VALIDATION BY WINDOW',
      note('Later data only. Each row compares the factor ranking on one date with returns over the next 21 trading days. The spread is the difference in average log return between the two groups, before costs.'),
      ...(r.evidence.length ? [validationExport(r).row, details, annualValidation(r.evidence), validationDirections(r.evidence), validationRecency(r.evidence), note('CSV includes this loop’s seed, rounds and winning formula. Long–short log spreads are decimal values before costs (0.01 = 1 log percentage point).')] : [note('No validation windows had enough stocks.')]));
  }
  async function renderPage(host) {
    PG.setHead('FACTORLOOP', 'Automated factor research loop', 'Propose, implement, evaluate, feed back: a research loop in the spirit of RD-Agent(Q) on 50 US stocks, then one honest test on unseen years');
    const wrap = el('div', 'fx-ql fx-ql-page'); host.append(wrap); const rerun = () => { if (wrap.isConnected) PG.rerender(); };
    const ic = el('div', 'fx-ql-card'); ic.append(el('h3', '', 'LOOP SETTINGS'));
    ic.append(chips([[3, '3 rounds'], [5, '5 rounds'], [8, '8 rounds']].map(([v, t]) => [String(v), t]), String(FV.rounds), v => { FV.rounds = +v; save(); rerun(); }));
    const row = el('div', 'fx-ql-row'); row.style.marginTop = '8px';
    row.append(btn('↻ Run a new loop (new ideas)', 'fx-ql-btn pri', () => { FV.seed = 1 + Math.floor(Math.random() * 99998); save(); rerun(); }), el('span', 'fx-ql-sub', `Loop #${FV.seed}. Each loop explores different ideas; the test on unseen years is always the same.`));
    ic.append(row); wrap.append(ic);
    const out = el('div'); out.style.cssText = 'display:flex;flex-direction:column;gap:12px'; wrap.append(out); out.append(note('Loading 5 years of prices for 50 stocks and running the research loop…'));
    let r; try { r = await get(); } catch (e) { report('factorloop', e); return out.replaceChildren(el('div', 'fx-sl-err', e.message || 'Data unavailable.')); }
    if (!out.isConnected) return; out.replaceChildren();
    const D = r.D, survived = r.oos.t > 2, strong = survived && r.bonf < 0.05, col = strong ? GREEN : r.oos.t > 0 ? AMBER : RED;
    const hd = el('div', 'fx-ql-head'), s0 = el('span', 'fx-ql-state', strong ? 'WINNER SURVIVED' : survived ? 'SURVIVED, BUT MANY TRIED' : r.oos.t > 0 ? 'WINNER WEAKENED' : 'WINNER FAILED'); s0.style.color = col;
    hd.append(s0, el('span', 'fx-ql-sub', `After ${r.tried} factors over ${r.rounds} rounds, the loop picked “${r.best.say}${r.sign < 0 ? ' (reversed: the opposite worked)' : ''}”.`)); out.append(hd);
    kpis(out, [['FACTORS TRIED', String(r.tried), `Loop #${r.seed} · ${r.rounds} rounds`], ['RESEARCH IC', num(r.isS.ic, 3), `t ${num(r.isS.t)} · ${D.isDays.length} months`, BLUE], ['UNSEEN-YEARS IC', num(r.oos.ic, 3), `t ${num(r.oos.t)} · ${D.oosDays.length} months`, col], ['LONG–SHORT / MONTH', spct(r.oos.ls, 2), 'top minus bottom fifth, unseen', r.oos.ls > 0 ? GREEN : RED], ['MULTIPLE-TESTING p', r.bonf < 0.001 ? '< 0.001' : r.bonf.toFixed(3), `Bonferroni over ${r.tried}`, r.bonf < 0.05 ? GREEN : AMBER], ['RESEARCH → UNSEEN', num(r.corr), 'rank correlation of all ICs', r.corr > 0.3 ? GREEN : RED]]);
    const v = el('div', 'fx-ql-verdict'); v.style.borderColor = col;
    v.textContent = `On the research years the winner had an information coefficient of ${num(r.isS.ic, 3)} (t = ${num(r.isS.t)}). On the ${D.oosDays.length} later months it never saw, the IC was ${num(r.oos.ic, 3)} (t = ${num(r.oos.t)}) and a long–short portfolio made ${spct(r.oos.ls, 2)} a month. ${strong ? 'It held up, and stays significant after accounting for every factor tried.' : survived ? `It held up, but with ${r.tried} factors tried the research result is not significant after a Bonferroni correction, so part of it may be luck.` : 'It did not hold up: the classic fate of a factor found by searching.'} Across all candidates, research and unseen ICs had a rank correlation of ${num(r.corr)}${r.corr < 0.3 ? ', so ranking factors on past data told you little about the future' : ''}.`;
    out.append(v, evidenceCard(r));
    const two = el('div', 'fx-ml-grid'); two.style.cssText = 'display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px'; out.append(two);
    const gc = chartBox(260), sc = chartBox(260);
    two.append(card('WINNER · GROWTH OF A MONTHLY LONG–SHORT PORTFOLIO (BLUE RESEARCH, AMBER UNSEEN)', gc), card('EVERY FACTOR: RESEARCH IC (ACROSS) VS UNSEEN IC (UP)', sc, note('If research performance predicted the future, the dots would line up from bottom-left to top-right. White ring = the winner.')));
    const t = el('table', 'fx-ml-tbl'), hr = el('tr'); ['Round', 'Hypothesis', 'Formula', 'Origin', 'Research IC', 't', 'Unseen IC', 'Kept'].forEach(x => hr.append(el('th', '', x))); t.append(hr);
    t.style.cssText = 'width:100%;border-collapse:collapse;font:500 11.5px "IBM Plex Mono",monospace';
    const ordered = [...r.all].sort((a, b) => a.round - b.round || Math.abs(b.is.t) - Math.abs(a.is.t));
    ordered.forEach(l => {
      const tr = el('tr'), cells = [String(l.round), l.say, l.key, l.origin, num(l.is.ic, 3), num(l.is.t), num(l.oos.ic, 3), l.key === r.best.key ? 'WINNER' : l.kept ? 'kept' : '—'];
      cells.forEach((c, j) => { const td = el('td', '', c); td.style.cssText = `padding:3px 6px;border-bottom:1px solid #141b19;text-align:${j === 1 || j === 2 || j === 3 ? 'left' : 'right'};${j === 1 ? 'white-space:normal;min-width:260px' : 'white-space:nowrap'}`; if (j === 7 && l.key === r.best.key) td.style.color = AMBER; if (j === 6) td.style.color = Math.sign(l.oos.ic) === Math.sign(l.is.ic) ? GREEN : RED; tr.append(td); });
      t.append(tr);
    });
    const sw = el('div'); sw.style.cssText = 'max-height:380px;overflow:auto'; sw.append(t);
    out.append(card(`RESEARCH LOG · ${r.tried} HYPOTHESES (GREEN UNSEEN IC = SAME SIGN AS IN RESEARCH)`, researchLogExport(r, ordered), sw,
      note('The research log CSV contains summary scores for all tried hypotheses, not individual stock prices or trades. Scores follow the original formulas in this table, even if the winner was reversed. Unseen scores are historical comparisons, not forecasts.')));
    out.append(card('HOW THE LOOP WORKS', ...[`Data: daily closes of ${D.N} large US stocks over 5 years. Every 21 trading days each factor ranks the stocks; the information coefficient (IC) is the rank correlation between the factor and the next 21 days’ returns. The first 60% of months are for research, the last 40% are held back.`, 'Round 1 proposes six ideas from different families (momentum, reversal, low volatility, lottery, 52-week high, low beta, idiosyncratic volatility, skewness, steady climbers). Each later round keeps the two leaders, tweaks their parameters, combines them and tries two new ideas, like the propose → implement → evaluate → feedback cycle of RD-Agent(Q). A factor that works in reverse is flipped.', 'Only the final winner’s unseen result matters. The Bonferroni p multiplies its research p-value by the number of factors tried, the simplest guard against data snooping. Delayed Yahoo Finance data. Not advice.'].map(note)));
    requestAnimationFrame(() => {
      const isC = cum(r.isS.lsSeries), last = isC[isC.length - 1], oC = cum(r.oos.lsSeries).map(v => v * last);
      lineChart(gc, {series: [{v: [...isC, ...r.oos.lsSeries.map(() => NaN)], color: BLUE, width: 1.7, name: 'Research'}, {v: [...isC.map((v, i) => i === isC.length - 1 ? v : NaN), ...oC], color: AMBER, width: 1.7, name: 'Unseen years'}], xs: [...D.isDays, ...D.oosDays].map(tt => D.dates[tt]), log: true, yfmt: x => x.toFixed(2) + '×', aria: 'Winner long-short growth'});
      scatter(sc, ordered.map(a => ({x: a.is.ic, y: a.oos.ic, color: a.key === r.best.key ? AMBER : Math.sign(a.oos.ic) === Math.sign(a.is.ic) ? GREEN : RED, big: a.key === r.best.key, title: `${a.key}: research ${a.is.ic.toFixed(3)}, unseen ${a.oos.ic.toFixed(3)}`})), {xl: 'research IC', yl: 'unseen IC', aria: 'Research vs unseen IC'});
    });
  }

  T.PANELS.factorloop = ['FACTORLOOP', 'Factor research loop', 'factorloop']; T.PANEL_DESC.factorloop = 'RD-Agent-style propose → test → feedback, then unseen years'; T.LINK_LABEL.factorloop = 'Full'; T.RENDER.factorloop = renderPanel;
  if (PG) { for (const n of ['factorloop', 'rdagent', 'factorlab']) { T.premium?.(n, 'ai', 'Factor research loop', ['factorloop']); PG.add(n, 'Factor research loop', renderPage); } T.PAGE_NAMES.push('FACTORLOOP', 'RDAGENT', 'FACTORLAB'); }
  const grp = T.EXTRA_GROUPS.find(g => g[0] === 'AI lab'); if (grp) grp[1].push('factorloop'); else T.EXTRA_GROUPS.push(['AI lab', ['factorloop']]);
  T.FactorLoop = {FAM, prepare, evaluate, loop, spearman, rank, keyOf, sayOf, researchLogCsv, validationCsv, validationByYear, validationWindowMatches, validationDirectionCounts, recentValidationWindows, shownValidationWindows, stockCountThresholds, shownValidationMedians, orderValidationWindows, evidenceSortHeader};
});
