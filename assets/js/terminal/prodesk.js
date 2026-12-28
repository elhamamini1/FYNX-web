/* FYNX Terminal plugin: Pro Desk, company research. Calculations live in prodesk-core.js.
 *
 * STMT <T>      Income statement, balance sheet and cash flow by year, quarter or trailing twelve months, straight from SEC
 *               filings. Every figure links to the filing it came from; quarters FYNX derives are marked.
 * FCHART <T…>   Chart any of 33 measures for up to six companies, side by side.
 * BANDS <T>     How today's P/E, P/S, P/FCF, P/B and EV/EBITDA compare with the company's own ten years.
 * DVD <T>       Dividend record: yield, raises, payout, yield history and an income projection.
 * CREDIT <T>    Balance-sheet strength and accounting quality: Altman Z, Piotroski F, Beneish M, interest cover.
 * REPORT <T>    All of it on one page, ready to print or save.
 * The chart and table kit here is shared with prodesk-market.js through T.ProDesk. Not advice. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const P = window.FynxProDesk, QL = T.QuantLab, QR = T.QuantResearch;
  if (!P || !QL || !QR || !PG) return;
  const {el, btn, svg, store, finite, report} = T, {kpis} = QL, {card, note} = QR.ui;
  const COLORS = ['#cf8f00', '#4f86ea', '#1fa971', '#a07bf0', '#e0567f', '#2ba6b5'], UP = '#3ecf8e', DOWN = '#ff6b5f', AMBER = '#ffb000', GREY = '#7d8a83';
  const SYM_RE = /^[A-Z][A-Z.\-]{0,9}$/, MINUS = '−';

  /* ---------------------------------------- formatting ---------------------------------------- */
  const sgn = v => v < 0 ? MINUS : '';
  const usd = v => { if (!finite(v)) return '—'; const a = Math.abs(v); return sgn(v) + '$' + (a >= 1e12 ? (a / 1e12).toFixed(2) + 'T' : a >= 1e9 ? (a / 1e9).toFixed(a >= 1e11 ? 0 : 1) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(a >= 1e8 ? 0 : 1) + 'M' : Math.round(a).toLocaleString('en-US')); };
  const num = v => { if (!finite(v)) return '—'; const a = Math.abs(v); return sgn(v) + (a >= 1e9 ? (a / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(0) + 'M' : a.toLocaleString('en-US', {maximumFractionDigits: 0})); };
  const pct = (v, d = 1) => finite(v) ? sgn(v) + Math.abs(v * 100).toFixed(d) + '%' : '—';
  const spct = (v, d = 1) => finite(v) ? (v >= 0 ? '+' : MINUS) + Math.abs(v * 100).toFixed(d) + '%' : '—';
  const mult = v => finite(v) ? sgn(v) + Math.abs(v).toFixed(Math.abs(v) >= 100 ? 0 : 1) + '×' : '—';
  const px = v => finite(v) ? sgn(v) + '$' + Math.abs(v).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2}) : '—';
  const FMT = {usd, pct, x: mult, ps: px, n: num};
  // “Net margin” → “net margin” inside a sentence, but P/E, R&D and EPS keep their capitals.
  const low = t => t.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase());
  const day = d => d ? new Date(d.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'}) : '—';
  const mon = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', year: 'numeric', timeZone: 'UTC'});
  const tint = v => !finite(v) || v === 0 ? null : v > 0 ? UP : DOWN;

  /* ---------------------------------------- data ---------------------------------------- */
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const RES = local ? ['/api/research'] : [/(^|\.)vercel\.app$/.test(location.hostname) ? '/fn/research.js' : 'https://fynxfinanceworld.vercel.app/fn/research.js', 'https://us-central1-fynx-c7a28.cloudfunctions.net/webResearchData'];
  async function research(params, ok, timeout = 45000) {
    const qs = new URLSearchParams(params); let first = null;
    for (const base of RES) { try { const d = await T.getJSON(`${base}?${qs}`, {timeout}); if (ok(d)) return d; throw new Error('Unexpected response'); } catch (e) { first ||= e; report('prodesk-' + params.action, e); } }
    throw first;
  }
  const memo = new Map();
  const once = (key, fn, ttl = 1800000) => { const hit = memo.get(key); if (hit && Date.now() - hit.at < ttl) return hit.p; const p = fn(); memo.set(key, {p, at: Date.now()}); p.catch(() => memo.delete(key)); return p; };
  // A snapshot from one of the site's data branches, with the CDN copy as fallback.
  const branch = (name, file) => once('b:' + name + '/' + file, async () => { let last; for (const u of [T.TDATA.replace('/terminal-data/', `/${name}/`) + file, `https://cdn.jsdelivr.net/gh/elhamamini1/FYNX-web@${name}/${file}`]) { try { return await T.getJSON(u, {bust: true, timeout: 30000}); } catch (e) { last = e; } } throw last; }, 600000);
  class Known extends Error {}
  async function company(sym) {
    const dir = await T.loadDirectory(); if (!dir?.length) throw new Known('The SEC company directory is unavailable right now. Try again in a minute.');
    const c = T.findCompany(dir, sym); if (!c) throw new Known(`${sym} is not a US-listed company with SEC filings. Funds, indexes and most foreign listings are not covered.`);
    return c;
  }
  const loadStatements = sym => once('st:' + sym, async () => { const c = await company(sym); try { return await research({action: 'statements', cik: c.cik}, d => d?.version === 1 && d.annual?.ends); } catch (e) { throw new Known(/HTTP 400/.test(e.message) ? `${sym} does not file US-GAAP statements with the SEC, so its figures cannot be read here.` : `SEC filings for ${sym} are unavailable right now. Try again in a minute.`); } });
  const loadActions = sym => once('ac:' + sym, () => T.fnMarket({op: 'actions', symbol: sym}, 30000).then(d => { if (!Array.isArray(d?.dates) || !d.dates.length) throw new Error('No history'); return d; }));
  const why = e => e instanceof Known ? e.message : 'This data is unavailable right now. Try again in a minute.';

  /* ---------------------------------------- page kit ---------------------------------------- */
  const stateOf = (k, d) => { try { return {...d, ...(JSON.parse(store.get('pd-' + k) || '{}') || {})}; } catch (_) { return {...d}; } };
  const saveState = (k, v) => store.set('pd-' + k, JSON.stringify(v));
  function page(host, code, title, sub) { PG.setHead(code, title, sub); const w = el('div', 'fx-ql fx-ql-page pd-page'); host.append(w); return w; }
  const status = (w, text) => { const p = note(text); p.setAttribute('role', 'status'); w.append(p); return p; };
  const verdict = (w, text, color = AMBER) => { const v = el('div', 'fx-ql-verdict', text); v.style.borderColor = color; w.append(v); return v; };
  const ext = (text, url, label) => { const a = el('a', 'pd-link', text + ' ↗︎'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; if (label) a.setAttribute('aria-label', label); return a; };
  const goLink = (text, name, arg, label) => { const b = btn(text, 'pd-link', () => PG.open(name, arg)); if (label) b.setAttribute('aria-label', label); return b; };
  const download = (name, text, type = 'text/csv;charset=utf-8') => { const a = el('a'); a.href = URL.createObjectURL(new Blob([text], {type})); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
  const csvCell = v => { if (v === null || v === undefined) return ''; if (typeof v === 'number') return Number.isFinite(v) ? String(v) : ''; let t = String(v).replace(/[\r\n]+/g, ' '); if (/^\s*[=+@\-\t]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
  const csv = rows => rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  const csvBtn = (name, rows, label = 'Download CSV') => btn(label, 'fx-ql-btn', () => download(name, csv(rows())));
  function select(label, options, value, on) {
    const l = el('label', '', label), s = el('select'); let group = null, host = s;
    for (const [v, t, g] of options) { if (g && g !== group) { host = el('optgroup'); host.label = g; s.append(host); group = g; } const o = el('option', '', t); o.value = v; host.append(o); }
    s.value = value; s.addEventListener('change', () => on(s.value)); l.append(s); return l;
  }
  // Table. A cell is text, a Node, or {t, c: colour, cls, n: Node, title}.
  function table(cols, rows, {stick = false, caption, left = []} = {}) {
    const wrap = el('div', 'pd-scroll'), t = el('table', 'pd-tbl' + (stick ? ' stick' : '')), hr = el('tr'), th = el('thead'), tb = el('tbody'); wrap.tabIndex = 0; wrap.setAttribute('role', 'region'); wrap.setAttribute('aria-label', caption || cols.map(c => c || '').join(', ').slice(0, 80));
    cols.forEach((c, i) => { const h = el('th', left.includes(i) ? 'l' : '', c); h.scope = 'col'; hr.append(h); }); th.append(hr);
    for (const r of rows) { const tr = el('tr', r.em ? 'em' : ''); (r.cells || r).forEach((c, i) => { const td = el(i === 0 ? 'th' : 'td', left.includes(i) ? 'l' : ''); if (i === 0) td.scope = 'row'; if (c instanceof Node) td.append(c); else if (c && typeof c === 'object') { if (c.n) td.append(c.n); if (c.t !== undefined) td.append(document.createTextNode(c.t)); if (c.small) td.append(el('small', '', c.small)); if (c.c) td.style.color = c.c; if (c.cls) td.className += ' ' + c.cls; if (c.title) td.title = c.title; } else td.textContent = c ?? '—'; tr.append(td); }); tb.append(tr); }
    t.append(th, tb); wrap.append(t); return wrap;
  }
  function symbolForm(value, on, {placeholder = 'US stock: AAPL, KO, JPM', many = false, button = 'Load'} = {}) {
    const f = el('form', 'pd-bar'), i = el('input', 'sym grow'); i.value = value; i.placeholder = placeholder; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('aria-label', many ? 'Companies' : 'Company ticker');
    const b = btn(button, 'fx-ql-btn pri'); b.type = 'submit'; f.append(i, b);
    f.addEventListener('submit', e => { e.preventDefault(); const l = [...new Set(i.value.toUpperCase().split(/[\s,+&]+/).filter(Boolean).map(s => s.replace(/\./g, '-')))]; if (!l.length || !l.every(s => SYM_RE.test(s))) return T.say('Enter a US ticker, for example KO.'); on(many ? l.slice(0, 6) : l[0]); });
    return f;
  }
  const related = sym => PG.chips([['Statements', 'stmt'], ['Chart a measure', 'fchart'], ['Valuation history', 'bands'], ['Dividends', 'dvd'], ['Credit and quality', 'credit'], ['Against its sector', 'relval'], ['One-page report', 'report'], ['DCF and comparables', 'value'], ['FYNX score', 'rate']].map(([l, n]) => PG.go(l, n, sym)));

  /* ---------------------------------------- charts ---------------------------------------- */
  const ticks = (lo, hi, n = 4) => { const span = hi - lo || 1, raw = span / n, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(s => span / s <= n + 0.5) || raw, out = []; for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v); return out; };
  // Round numbers on a log axis: 1, 2, 5, 10, 20… thinned to about n of them.
  const logTicks = (lo, hi, n = 4) => { const all = []; for (let e = Math.floor(Math.log10(lo)) - 1; e <= Math.ceil(Math.log10(hi)); e++) for (const k of [1, 2, 5]) { const v = k * 10 ** e; if (v >= lo && v <= hi) all.push(v); } if (all.length < 2) return ticks(lo, hi, n).filter(v => v > 0); const step = Math.ceil(all.length / (n + 1)); return all.filter((_, i) => i % step === 0); };
  const axis = f => v => f(v).replace(/\.0+(?=[×%TBM]|$)/, '');
  const legend = list => { const l = el('div', 'pd-legend'); for (const s of list) { const x = el('span'), i = el('i', s.dash ? 'dash' : ''); i.style.background = s.color; i.style.setProperty('--c', s.color); x.append(i, document.createTextNode(s.name)); l.append(x); } return l; };
  // Draws once laid out and again when its width changes. draw(width) returns the svg; hover wiring happens inside.
  function responsive(host, draw) {
    let w = 0; const go = () => { const n = Math.round(host.clientWidth); if (!n || Math.abs(n - w) < 2) return; w = n; draw(n); };
    if (window.ResizeObserver) new ResizeObserver(go).observe(host); requestAnimationFrame(go); return host;
  }
  function tipBox(host) { const t = el('div', 'pd-tip'); t.hidden = true; host.append(t); return {hide() { t.hidden = true; }, show(x, y, head, rows, w) { t.replaceChildren(el('p', 'h', head)); for (const [c, v, n] of rows) { const p = el('p'); if (c) { const i = el('i'); i.style.background = c; p.append(i); } p.append(el('b', '', v), document.createTextNode(n)); t.append(p); } t.hidden = false; const tw = t.offsetWidth; t.style.transform = `translate(${Math.max(0, Math.min(w - tw, x + 14 + tw > w ? x - tw - 14 : x + 14))}px,${Math.max(0, y)}px)`; }}; }
  const time = d => Date.parse(d + 'T12:00:00Z');
  /* Lines on a time axis. series: [{name, color, pts: [[date, value]], dash, dots}]. band: {lo, hi} shaded; refs: [{v, name, color}]. */
  function timeChart({series, fmt, height = 280, log = false, zero = false, band = null, refs = [], aria, label = day}) {
    const host = el('div', 'pd-plot'); host.style.minHeight = height + 'px'; host.tabIndex = 0; host.setAttribute('role', 'img'); host.setAttribute('aria-label', aria + '. Use the left and right arrow keys to read values.');
    const live = series.filter(s => s.pts.length); if (!live.length) { host.append(note('No data to chart.')); return host; }
    const all = live.flatMap(s => s.pts.map(p => p[1])).concat(refs.map(r => r.v), band ? [band.lo, band.hi] : []).filter(v => finite(v) && (!log || v > 0)), dates = [...new Set(live.flatMap(s => s.pts.map(p => p[0])))].sort();
    let lo = Math.min(...all), hi = Math.max(...all); if (zero) { lo = Math.min(0, lo); hi = Math.max(0, hi); } if (lo === hi) { lo -= Math.abs(lo) * 0.1 || 1; hi += Math.abs(hi) * 0.1 || 1; }
    const f = v => log ? Math.log(v) : v, pad = (f(hi) - f(lo)) * 0.05, y0 = zero && lo === 0 ? 0 : f(lo) - pad, y1 = f(hi) + pad, t0 = time(dates[0]), t1 = time(dates.at(-1)) || t0 + 1, tip = tipBox(host); let at = -1, move = () => {};
    responsive(host, W => {
      const H = height, L = 8, R = 62, Tp = 10, B = 22, X = d => L + (time(d) - t0) / (t1 - t0 || 1) * (W - L - R), Y = v => Tp + (y1 - f(v)) / (y1 - y0) * (H - Tp - B), s = svg('svg', {viewBox: `0 0 ${W} ${H}`, height: H, 'aria-hidden': 'true'});
      if (band) s.append(svg('rect', {x: L, width: W - L - R, y: Y(band.hi), height: Math.max(1, Y(band.lo) - Y(band.hi)), fill: 'rgba(79,134,234,.13)'}));
      for (const v of log ? logTicks(lo, hi) : ticks(lo, hi)) { s.append(svg('line', {x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: '#1b2421'})); const t = svg('text', {x: W - R + 6, y: Y(v) + 4}); t.textContent = axis(fmt)(v); s.append(t); }
      if (zero && lo < 0) s.append(svg('line', {x1: L, x2: W - R, y1: Y(0), y2: Y(0), stroke: '#4b5953'}));
      const first = new Date(t0).getUTCFullYear(), last = new Date(t1).getUTCFullYear(), step = Math.max(1, Math.ceil((last - first) / Math.max(2, Math.floor((W - L - R) / 62))));
      for (let y = first + 1; y <= last; y += step) { const x = X(`${y}-01-01`); if (x < L + 12 || x > W - R - 8) continue; const t = svg('text', {x, y: H - 5, 'text-anchor': 'middle'}); t.textContent = y; s.append(t); }
      for (const r of refs) { if (!finite(r.v)) continue; s.append(svg('line', {x1: L, x2: W - R, y1: Y(r.v), y2: Y(r.v), stroke: r.color || '#8e9b94', 'stroke-dasharray': '4 4'})); }
      for (const x of live) { let d = '', pen = false; for (const [k, v] of x.pts) { if (!finite(v) || (log && v <= 0)) { pen = false; continue; } d += (pen ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(v).toFixed(1); pen = true; } s.append(svg('path', {d, fill: 'none', stroke: x.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-dasharray': x.dash ? '5 4' : ''})); if (x.dots) for (const [k, v] of x.pts) if (finite(v)) s.append(svg('circle', {cx: X(k), cy: Y(v), r: 4, fill: x.color, stroke: '#0d1110', 'stroke-width': 2})); }
      const hair = svg('line', {y1: Tp, y2: H - B, stroke: '#8e9b94', visibility: 'hidden'}), marks = live.map(x => svg('circle', {r: 4.5, fill: x.color, stroke: '#000', 'stroke-width': 2, visibility: 'hidden'})); s.append(hair, ...marks);
      host.querySelector('svg')?.remove(); host.prepend(s);
      move = i => {
        at = Math.max(0, Math.min(dates.length - 1, i)); const d = dates[at], x = X(d); hair.setAttribute('x1', x); hair.setAttribute('x2', x); hair.setAttribute('visibility', 'visible');
        const rows = []; live.forEach((sr, k) => { let near = null; for (const p of sr.pts) if (finite(p[1]) && (!near || Math.abs(time(p[0]) - time(d)) < Math.abs(time(near[0]) - time(d)))) near = p; if (!near || Math.abs(time(near[0]) - time(d)) > 86400000 * (sr.dots ? 60 : 12)) return marks[k].setAttribute('visibility', 'hidden'); marks[k].setAttribute('cx', X(near[0])); marks[k].setAttribute('cy', Y(near[1])); marks[k].setAttribute('visibility', 'visible'); rows.push([sr.color, fmt(near[1]), sr.name]); });
        tip.show(x, 8, label(d), rows, W);
      };
      const out = () => { at = -1; tip.hide(); hair.setAttribute('visibility', 'hidden'); marks.forEach(m => m.setAttribute('visibility', 'hidden')); };
      s.addEventListener('pointermove', e => { const r = s.getBoundingClientRect(), t = t0 + ((e.clientX - r.left) * W / r.width - L) / (W - L - R) * (t1 - t0); let b = 0, bd = Infinity; dates.forEach((d, i) => { const q = Math.abs(time(d) - t); if (q < bd) { bd = q; b = i; } }); move(b); });
      s.addEventListener('pointerleave', out); host.onblur = out;
    });
    host.addEventListener('keydown', e => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); move(at < 0 ? dates.length - 1 : at + (e.key === 'ArrowRight' ? 1 : -1)); });
    return host;
  }
  // Columns, one or several per category. groups: [{name, color, values}] over cats. Rounded at the data end.
  function columnChart({cats, groups, fmt, height = 240, aria, muted = () => false}) {
    const host = el('div', 'pd-plot'); host.style.minHeight = height + 'px'; host.setAttribute('role', 'img'); host.setAttribute('aria-label', aria);
    const all = groups.flatMap(g => g.values).filter(finite); if (!all.length) { host.append(note('No data to chart.')); return host; }
    const lo = Math.min(0, ...all), hi = Math.max(0, ...all), pad = (hi - lo) * 0.06 || 1, tip = tipBox(host);
    return responsive(host, W => {
      const H = height, L = 8, R = 62, Tp = 10, B = 22, y1 = hi > 0 ? hi + pad : 0, y0 = lo < 0 ? lo - pad : 0, Y = v => Tp + (y1 - v) / (y1 - y0 || 1) * (H - Tp - B), slot = (W - L - R) / cats.length, bw = Math.min(26, Math.max(2, (slot * 0.74 - 2 * (groups.length - 1)) / groups.length)), s = svg('svg', {viewBox: `0 0 ${W} ${H}`, height: H, 'aria-hidden': 'true'});
      for (const v of ticks(lo, hi)) { s.append(svg('line', {x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: v === 0 ? '#4b5953' : '#1b2421'})); const t = svg('text', {x: W - R + 6, y: Y(v) + 4}); t.textContent = axis(fmt)(v); s.append(t); }
      const every = Math.max(1, Math.ceil(cats.length / Math.floor((W - L - R) / 46)));
      cats.forEach((c, i) => {
        const x0 = L + slot * (i + 0.5) - (bw * groups.length + 2 * (groups.length - 1)) / 2;
        groups.forEach((g, k) => { const v = g.values[i]; if (!finite(v)) return; const x = x0 + k * (bw + 2), a = Y(0), b = Y(v), h = Math.abs(a - b), r = Math.min(4, bw / 2, h), d = v >= 0 ? `M${x} ${a}V${b + r}Q${x} ${b} ${x + r} ${b}H${x + bw - r}Q${x + bw} ${b} ${x + bw} ${b + r}V${a}Z` : `M${x} ${a}V${b - r}Q${x} ${b} ${x + r} ${b}H${x + bw - r}Q${x + bw} ${b} ${x + bw} ${b - r}V${a}Z`; s.append(svg('path', {d, fill: g.color, opacity: muted(i) ? 0.45 : 1})); });
        if ((cats.length - 1 - i) % every === 0) { const t = svg('text', {x: L + slot * (i + 0.5), y: H - 5, 'text-anchor': 'middle'}); t.textContent = c; s.append(t); }
        const hit = svg('rect', {x: L + slot * i, y: Tp, width: slot, height: H - Tp - B, fill: 'transparent'}); hit.addEventListener('pointerenter', () => { hit.setAttribute('fill', 'rgba(255,255,255,.05)'); tip.show(L + slot * (i + 0.5), 8, String(c), groups.filter(g => finite(g.values[i])).map(g => [g.color, fmt(g.values[i]), g.name]), W); }); hit.addEventListener('pointerleave', () => { hit.setAttribute('fill', 'transparent'); tip.hide(); }); s.append(hit);
      });
      host.querySelector('svg')?.remove(); host.prepend(s);
    });
  }

  /* ================================================ STMT ================================================ */
  const TABS = [['is', 'Income statement'], ['bs', 'Balance sheet'], ['cf', 'Cash flow'], ['ratios', 'Ratios']], BASIS = [['annual', 'Annual'], ['quarterly', 'Quarterly'], ['ttm', 'Trailing 12 months']];
  const EM = new Set(['revenue', 'grossProfit', 'operatingIncome', 'netIncome', 'assets', 'liabilities', 'equity', 'operatingCash', 'fcf']);
  const readSym = (S, arg) => { if (typeof arg === 'string' && SYM_RE.test(arg.toUpperCase().replace('.', '-'))) S.sym = arg.toUpperCase().replace('.', '-'); return S.sym; };
  function accessionOf(tbl, id, end) { const x = tbl.cells[id]?.[tbl.ends.indexOf(end)]; return x ? {accn: x[3], filed: x[1]} : null; }
  async function renderStmt(host, arg, alive) {
    const S = stateOf('stmt', {sym: 'AAPL', tab: 'is', basis: 'annual', view: 'value'}); readSym(S, arg); saveState('stmt', S);
    const w = page(host, 'STMT', `${S.sym} financial statements`, 'Annual, quarterly and trailing figures as filed with the SEC');
    w.append(card('COMPANY', symbolForm(S.sym, s => PG.replaceTopArg(s)), btn('Value '+S.sym, 'fx-ql-btn', () => PG.open('value',S.sym))));
    const st = status(w, `Reading ${S.sym}’s filings from SEC EDGAR…`); let d, ac;
    try { [d, ac] = await Promise.all([loadStatements(S.sym), loadActions(S.sym).catch(() => null)]); } catch (e) { st.textContent = why(e); return; }
    if (!alive()) return; st.remove(); PG.setHead('STMT', `${S.sym} · ${d.name}`, 'Annual, quarterly and trailing figures as filed with the SEC');
    const splits = ac?.splits || [], A = P.columns(d.annual, splits), Q = P.columns(d.quarterly, splits), TT = Q.map((_, i) => P.trailing(Q, i)), head = TT.filter(Boolean).at(-1) || A.at(-1), prior = TT.find(c => c && head && Math.abs(P.days(c.end, head.end) - 365) < 40) || A.at(-2);
    const kp = el('div'), gr = id => prior?.[id] > 0 && finite(head?.[id]) ? spct(head[id] / prior[id] - 1) + ' on a year earlier' : ''; w.append(kp);
    if (head) kpis(kp, [['REVENUE', usd(head.revenue), gr('revenue')], ['NET INCOME', usd(head.netIncome), gr('netIncome'), head.netIncome < 0 ? DOWN : null], ['FREE CASH FLOW', usd(head.fcf), gr('fcf'), head.fcf < 0 ? DOWN : null], ['OPERATING MARGIN', pct(P.div(head.operatingIncome, head.revenue)), 'of revenue'], ['NET DEBT', usd(head.netDebt), head.netDebt < 0 ? 'more cash than debt' : 'debt less cash'], [head.ttm ? '12 MONTHS TO' : 'FISCAL YEAR TO', mon(head.end), 'filed ' + day(head.known)]]);
    const bar = el('div', 'pd-bar'), out = el('div'), c = card('STATEMENTS', bar, out); w.append(c);
    const draw = () => {
      saveState('stmt', S);
      const views = S.tab === 'ratios' ? [] : [['value', 'Figures'], ['share', S.tab === 'bs' ? '% of assets' : '% of revenue'], ['growth', 'Growth y/y']];
      bar.replaceChildren(PG.pageTabs(TABS, S.tab, v => { S.tab = v; draw(); }), PG.pageTabs(BASIS, S.basis, v => { S.basis = v; draw(); }), ...(views.length ? [PG.pageTabs(views, S.view, v => { S.view = v; draw(); })] : []));
      const cols = S.basis === 'annual' ? A : S.basis === 'ttm' ? TT : Q, back = S.basis === 'annual' ? 1 : 4, idx = cols.map((x, i) => x ? i : -1).filter(i => i >= 0).slice(S.basis === 'annual' ? -10 : -12).reverse(), src = S.basis === 'annual' ? d.annual : d.quarterly;
      if (!idx.length) { out.replaceChildren(note(S.basis === 'annual' ? 'No annual figures on file.' : 'This company’s quarterly filings do not cover this period completely.')); return; }
      const defs = S.tab === 'ratios' ? P.METRICS.filter(m => !['Size', 'Balance sheet', 'Shareholder returns'].includes(m.group) || ['currentRatio', 'debtEquity', 'interestCover', 'payout'].includes(m.id)).map(m => ({id: m.id, label: m.label, m})) : [...d.items.filter(i => i.statement === S.tab), ...(S.tab === 'cf' ? [{id: 'fcf', label: 'Free cash flow', unit: 'USD'}] : S.tab === 'is' ? [{id: 'ebitda', label: 'EBITDA', unit: 'USD'}] : [{id: 'netDebt', label: 'Net debt', unit: 'USD'}])];
      const raw = [], rows = [];
      for (const it of defs) {
        const vals = idx.map(i => { const x = cols[i], p = cols[i - back], near = p && Math.abs(P.days(p.end, x.end) - 365) < 40 ? p : null; if (it.m) return it.m.f(x, near, S.basis !== 'quarterly'); const v = x[it.id]; if (!finite(v)) return null; if (S.view === 'share') return it.unit === 'USD' ? P.div(v, S.tab === 'bs' ? x.assets : x.revenue) : null; if (S.view === 'growth') return near?.[it.id] > 0 ? v / near[it.id] - 1 : null; return v; });
        if (!vals.some(finite)) continue;
        const f = it.m ? FMT[it.m.kind] : S.view !== 'value' ? (S.view === 'growth' ? spct : pct) : it.unit === 'USD' ? usd : it.unit === 'shares' ? num : px, chartable = P.METRIC[it.id];
        raw.push([it.label, ...vals]);
        rows.push({em: EM.has(it.id), cells: [chartable ? goChart(it.label, it.id, S.sym) : it.label, ...vals.map((v, k) => { const x = cols[idx[k]], a = accessionOf(src, it.id, x.end), der = S.basis === 'quarterly' && x.derived[it.id]; return {t: f(v), cls: der ? 'der' : '', c: S.view === 'growth' && !it.m ? tint(v) : v < 0 ? DOWN : null, title: a ? `Period to ${day(x.end)}, filed ${day(a.filed)}${der ? '. Derived: year-to-date less the earlier quarters.' : ''}` : ''}; })]});
      }
      // The filing behind each column, from whichever anchor figure that period has.
      const links = idx.map(i => { const e = cols[i].end, a = ['revenue', 'netIncome', 'assets'].map(k => accessionOf(src, k, e)).find(Boolean); return a ? ext('Filing', P.filingURL(d.cik, a.accn), `Open the filing for ${mon(e)}`) : '—'; });
      rows.push(['Source', ...links]);
      const heads = idx.map(i => S.basis === 'annual' ? 'FY ' + mon(cols[i].end) : mon(cols[i].end));
      const tools = el('div', 'pd-bar'); tools.style.margin = '8px 0 0'; tools.append(csvBtn(`fynx-${S.sym}-${S.tab}-${S.basis}.csv`, () => [['', ...idx.map(i => cols[i].end)], ...raw]));
      out.replaceChildren(table(['US dollars', ...heads], rows, {stick: true, caption: `${S.sym} ${TABS.find(t => t[0] === S.tab)[1]}`}), tools, note(`Newest first. Select a line’s name to chart it.${S.basis === 'quarterly' ? ' Italic figures are derived: companies report cash flow year-to-date and file no separate fourth quarter, so FYNX subtracts the earlier quarters.' : S.basis === 'ttm' ? ' Trailing figures add the last four quarters.' : ''}`));
    };
    draw();
    w.append(card('NEXT', related(S.sym)), note(`Source: ${d.source}, read ${day(d.fetchedAt)}. The latest filing wins when a company restates a period.${splits.length ? ' Shares and per-share figures are restated for later stock splits.' : ''} Missing lines are not reported under a standard tag; they are not zero.`));
  }
  function goChart(label, id, sym) { return btn(label, 'pd-link', () => { const S = stateOf('fchart', {syms: [sym], metric: id, basis: 'ttm', mode: 'value'}); S.syms = [sym]; S.metric = id; saveState('fchart', S); PG.open('fchart', sym); }); }

  /* ================================================ FCHART ================================================ */
  async function renderFchart(host, arg, alive) {
    const S = stateOf('fchart', {syms: ['AAPL', 'MSFT'], metric: 'revenue', basis: 'ttm', mode: 'value'});
    if (typeof arg === 'string' && arg) { const l = arg.toUpperCase().split(/[\s,+]+/).filter(s => SYM_RE.test(s)); if (l.length) S.syms = l.slice(0, 6); }
    if (!P.METRIC[S.metric]) S.metric = 'revenue'; saveState('fchart', S);
    const w = page(host, 'FCHART', 'Chart company fundamentals', 'Up to six companies, 33 measures, from SEC filings');
    const out = el('div'), ctl = el('div', 'pd-bar'); ctl.style.marginTop = '8px';
    w.append(card('COMPANIES', symbolForm(S.syms.join(' '), l => PG.replaceTopArg(l.join(' ')), {many: true, placeholder: 'AAPL MSFT NVDA', button: 'Compare'}), ctl), out);
    const st = status(w, 'Reading SEC filings…'), res = await Promise.all(S.syms.map(async sym => { try { const [d, ac] = await Promise.all([loadStatements(sym), loadActions(sym).catch(() => null)]); return {sym, d, splits: ac?.splits || []}; } catch (e) { return {sym, err: why(e)}; } }));
    if (!alive()) return; const ok = res.filter(r => r.d), bad = res.filter(r => r.err); if (bad.length) st.textContent = bad.map(r => r.err).join(' '); else st.remove(); if (!ok.length) return;
    const draw = () => {
      saveState('fchart', S); const m = P.METRIC[S.metric], money = ['usd', 'ps', 'n'].includes(m.kind); if (!money && S.mode !== 'value') S.mode = 'value';
      ctl.replaceChildren(select('Measure', P.METRICS.map(x => [x.id, x.label, x.group]), S.metric, v => { S.metric = v; draw(); }), PG.pageTabs(BASIS, S.basis, v => { S.basis = v; draw(); }), ...(money ? [PG.pageTabs([['value', 'Actual'], ['index', 'Start = 100']], S.mode, v => { S.mode = v; draw(); })] : []));
      const list = ok.map(r => ({...r, color: COLORS[S.syms.indexOf(r.sym)], pts: P.metricSeries(r.d, r.splits, S.metric, S.basis)})), have = list.filter(r => r.pts.length), f = S.mode === 'index' ? v => v.toFixed(0) : FMT[m.kind];
      // Index from the first period every charted company has reported, so the lines start together.
      const start = have.map(r => r.pts[0].end).sort().at(-1), idx = r => { const b = r.pts.find(p => p.end >= start && p.value > 0); return b ? r.pts.filter(p => p.end >= b.end).map(p => [p.end, p.value / b.value * 100]) : []; };
      const series = have.map(r => ({name: r.sym, color: r.color, dots: S.basis === 'annual', pts: S.mode === 'index' ? idx(r) : r.pts.map(p => [p.end, p.value])})), title = `${m.label.toUpperCase()} · ${BASIS.find(b => b[0] === S.basis)[1].toUpperCase()}`;
      const chart = have.length === 1 && S.mode === 'value' && S.basis !== 'ttm' ? columnChart({cats: have[0].pts.map(p => S.basis === 'annual' ? p.end.slice(0, 4) : mon(p.end).replace(' 20', ' ’')), groups: [{name: have[0].sym, color: have[0].color, values: have[0].pts.map(p => p.value)}], fmt: f, height: 320, aria: `${m.label} for ${have[0].sym}`}) : timeChart({series, fmt: f, height: 320, zero: S.mode === 'value' && series.some(s => s.pts.some(p => p[1] < 0)) || m.kind === 'usd' && S.mode === 'value', aria: `${m.label} for ${have.map(r => r.sym).join(', ')}`, label: mon});
      const span = r => { const a = r.pts[0], b = r.pts.at(-1), y = P.days(a.end, b.end) / 365.25; return money && y >= 2 ? P.cagr(a.value, b.value, y) : null; };
      const miss = list.filter(r => !r.pts.length).map(r => r.sym);
      const ends = [...new Set(have.flatMap(r => r.pts.map(p => p.end)))].sort().reverse(), cell = (r, e) => r.pts.find(p => p.end === e);
      const c = card(title, ...(have.length > 1 ? [legend(series)] : []), have.length ? chart : note('None of these companies report this measure.')), sumTable = have.length ? table(['Company', 'Latest', 'Period', 'A year earlier', 'Change', money ? 'Growth per year' : 'Ten-year median', 'First period'], have.map(r => { const b = r.pts.at(-1), p = r.pts.find(x => Math.abs(P.days(x.end, b.end) - 365) < 40), g = p ? (money ? (p.value > 0 ? b.value / p.value - 1 : null) : b.value - p.value) : null; return [goLink(r.sym, 'stmt', r.sym), FMT[m.kind](b.value), mon(b.end), p ? FMT[m.kind](p.value) : '—', {t: money || m.kind === 'x' ? (m.kind === 'x' ? (finite(g) ? (g >= 0 ? '+' : MINUS) + Math.abs(g).toFixed(1) : '—') : spct(g)) : finite(g) ? (g >= 0 ? '+' : MINUS) + Math.abs(g * 100).toFixed(1) + ' pts' : '—', c: tint(g)}, money ? spct(span(r)) : FMT[m.kind](P.median(r.pts.map(x => x.value))), mon(r.pts[0].end)]; })) : null;
      const det = el('details'); det.append(el('summary', '', 'Every value')); det.firstChild.style.cssText = 'cursor:pointer;min-height:44px;display:flex;align-items:center;color:var(--mu);font-size:12px'; if (have.length) det.append(table(['Period end', ...have.map(r => r.sym)], ends.map(e => [day(e), ...have.map(r => { const x = cell(r, e); return x ? {t: FMT[m.kind](x.value), cls: x.derived ? 'der' : ''} : ''; })]))); 
      if (sumTable) c.append(sumTable, det); const tools = el('div', 'pd-bar'); tools.style.marginTop = '8px'; tools.append(csvBtn(`fynx-${S.metric}-${have.map(r => r.sym).join('-')}.csv`, () => [['Period end', ...have.map(r => r.sym)], ...ends.map(e => [e, ...have.map(r => cell(r, e)?.value ?? null)])])); if (have.length) c.append(tools);
      out.replaceChildren(c, note(`${miss.length ? `${miss.join(', ')} ${miss.length > 1 ? 'do' : 'does'} not report this measure. ` : ''}Fiscal years end in different months, so each point sits on its own period-end date. Returns use trailing or annual profit only. Source: SEC EDGAR XBRL.`));
    };
    draw();
  }

  /* ================================================ BANDS ================================================ */
  async function valuation(sym) { const [d, ac] = await Promise.all([loadStatements(sym), loadActions(sym)]); return {d, ac, h: P.valuationHistory({stmt: d, dates: ac.dates, closes: ac.closes, splits: ac.splits})}; }
  async function renderBands(host, arg, alive) {
    const S = stateOf('bands', {sym: 'AAPL', m: 'pe'}); readSym(S, arg); saveState('bands', S);
    const w = page(host, 'BANDS', `${S.sym} valuation through time`, 'Is it cheap or expensive compared with its own history?');
    w.append(card('COMPANY', symbolForm(S.sym, s => PG.replaceTopArg(s)), btn('Value '+S.sym, 'fx-ql-btn', () => PG.open('value',S.sym)))); const st = status(w, `Matching ten years of ${S.sym} prices with the figures filed at the time…`); let v;
    try { v = await valuation(S.sym); } catch (e) { st.textContent = why(e); return; } if (!alive()) return;
    const stats = Object.fromEntries(P.MULTIPLES.map(([k]) => [k, P.bandStats(v.h[k])])), usable = P.MULTIPLES.filter(([k]) => stats[k]?.current); if (!usable.length) { st.textContent = `${S.sym} does not have enough profitable history for a valuation band.`; return; } st.remove(); if (!usable.some(([k]) => k === S.m)) S.m = usable[0][0];
    const body = el('div'); body.style.cssText = 'display:flex;flex-direction:column;gap:8px'; w.append(body);
    const word = p => p >= 0.8 ? 'expensive' : p >= 0.6 ? 'above its usual range' : p > 0.4 ? 'close to its usual level' : p > 0.2 ? 'below its usual range' : 'cheap';
    const draw = () => {
      saveState('bands', S); const b = stats[S.m], [, short, long] = P.MULTIPLES.find(x => x[0] === S.m), yrs = Math.round(P.days(v.h.dates[0], v.h.dates.at(-1)) / 365.25), k = el('div');
      kpis(k, [[short + ' NOW', mult(b.now), `price ${px(v.ac.price)}`], ['USUAL (MEDIAN)', mult(b.median), `last ${yrs} years`], ['HIGHER THAN', Math.round(b.percentile * 100) + '%', 'of its own history'], ['MIDDLE HALF', `${b.p25.toFixed(1)}–${b.p75.toFixed(1)}×`, '25th to 75th percentile'], ['PRICE AT MEDIAN', px(v.ac.price * b.median / b.now), spct(b.median / b.now - 1) + ' from here']]);
      const t = el('div', 'fx-ql-verdict', `On ${long.toLowerCase()}, ${S.sym} looks ${word(b.percentile)} against its own ${yrs}-year history: ${mult(b.now)} now, ${mult(b.median)} usually. A multiple can stay high for years when growth is fast, and look low because profit is about to fall.`); t.style.borderColor = AMBER;
      const c = card(`${long.toUpperCase()} · SHADED = MIDDLE HALF · DASHED = MEDIAN`, PG.pageTabs(usable.map(x => [x[0], x[1]]), S.m, m => { S.m = m; draw(); }), timeChart({series: [{name: short, color: COLORS[0], pts: v.h.dates.map((d, i) => [d, v.h[S.m][i]]).filter(p => finite(p[1]) && p[1] <= b.median * 8)}], fmt: mult, height: 300, band: {lo: b.p25, hi: b.p75}, refs: [{v: b.median, color: COLORS[1]}], aria: `${S.sym} ${short} over ${yrs} years`}));
      body.replaceChildren(k, t, c, card('SHARE PRICE', timeChart({series: [{name: S.sym, color: COLORS[1], pts: v.h.dates.map((d, i) => [d, v.h.price[i]])}], fmt: px, height: 170, log: true, aria: `${S.sym} share price`})),
        card('ALL MULTIPLES', table(['Multiple', 'Now', 'Median', 'Lowest', 'Highest', 'Percentile', 'Price at median'], P.MULTIPLES.map(([q, a, l]) => { const s = stats[q]; return s ? [{t: a, small: l}, s.current ? mult(s.now) : 'n/m', mult(s.median), mult(s.lo), mult(s.hi), s.current ? Math.round(s.percentile * 100) + '%' : '—', s.current ? px(v.ac.price * s.median / s.now) : '—'] : [{t: a, small: l}, 'n/m', '—', '—', '—', '—', '—']; }))));
    }; draw();
    w.append(card('NEXT', related(S.sym)), note('How it works: each week’s price is matched only with results that had already been filed on that date, so the line shows what investors could have known. Market value uses diluted shares, restated for splits. n/m = not meaningful, usually because profit or cash flow was negative. “Price at median” is arithmetic, not a target. Sources: SEC EDGAR, Yahoo Finance (delayed).'));
  }

  /* ================================================ DVD ================================================ */
  async function renderDvd(host, arg, alive) {
    const S = stateOf('dvd', {sym: 'KO', amount: 10000, growth: null, years: 10}); const was = S.sym; readSym(S, arg); if (S.sym !== was) S.growth = null; saveState('dvd', S);
    const w = page(host, 'DVD', `${S.sym} dividends`, 'Yield, raises, safety and the income it could pay');
    w.append(card('STOCK OR FUND', symbolForm(S.sym, s => PG.replaceTopArg(s), {placeholder: 'KO, JNJ, SCHD'}))); const st = status(w, `Loading ${S.sym}’s dividend record…`); let ac, d = null;
    try { ac = await loadActions(S.sym); } catch (e) { st.textContent = why(e); return; } try { d = await loadStatements(S.sym); } catch (_) { /* funds have no statements: the payout section says so */ } if (!alive()) return;
    const r = P.dividendProfile({dividends: ac.dividends, dates: ac.dates, closes: ac.closes, price: ac.price}); if (!r) { st.textContent = `${S.sym} has never paid a cash dividend in the available history.`; return; } st.remove();
    const q = d ? P.columns(d.quarterly, ac.splits) : [], tt = q.map((_, i) => P.trailing(q, i)).filter(Boolean).at(-1) || (d ? P.columns(d.annual, ac.splits).at(-1) : null), eps = tt?.netIncome > 0 ? P.div(tt.dividends, tt.netIncome) : null, fcf = tt?.fcf > 0 ? P.div(tt.dividends, tt.fcf) : null, ys = P.bandStats(r.yields), top = Math.max(eps ?? 0, fcf ?? 0);
    kpis(w, [['YIELD', pct(r.yield, 2), `${px(r.ttm)} a share, last 12 months`], ['NEXT 12 MONTHS', r.forward ? pct(r.forwardYield, 2) : '—', r.forward ? `if the last ${px(r.last.amount)} repeats` : 'no recent payment'], ['RAISES IN A ROW', r.streak ? `${r.streak} yr${r.streak > 1 ? 's' : ''}` : 'None', `${r.uncut} without a cut`, r.streak >= 10 ? UP : null], ['GROWTH PER YEAR', spct(r.growth[5]), `5 years · ${spct(r.growth[10])} over 10`, tint(r.growth[5])], ['PAID FROM PROFIT', pct(eps, 0), 'share of net income', eps > 1 ? DOWN : null], ['PAID FROM CASH', pct(fcf, 0), 'share of free cash flow', fcf > 1 ? DOWN : null]]);
    if (!r.active) verdict(w, `${S.sym} last paid a dividend on ${day(r.last.date)}. It is not paying one now.`, DOWN); else verdict(w, `${S.sym} pays ${({12: 'monthly', 4: 'quarterly', 2: 'twice a year', 1: 'once a year'})[r.perYear] || 'regularly'}. ${ys ? `Its ${pct(r.yield, 1)} yield is ${r.yield > ys.p75 ? 'high' : r.yield < ys.p25 ? 'low' : 'normal'} for this stock, which has usually yielded ${pct(ys.median, 1)}. ` : ''}${top ? top > 1 ? 'The payout is larger than what the business earned or generated in cash over the last year, which cannot last indefinitely.' : top > 0.75 ? 'The payout uses most of what the business earns, leaving little room if profit falls.' : 'The payout is covered by profit and cash flow with room to spare.' : 'Payout cover needs SEC statements, which funds and foreign companies do not file.'}`, top > 1 ? DOWN : AMBER);
    const Y = r.years.slice(-20);
    w.append(card('DIVIDENDS PER SHARE BY YEAR', columnChart({cats: Y.map(y => y.year), groups: [{name: 'Dividends', color: COLORS[2], values: Y.map(y => y.total)}], fmt: px, height: 230, muted: i => !Y[i].complete, aria: `${S.sym} dividends per share by year`}), note('The faded column is the current year, not finished yet. Amounts are adjusted for stock splits.')));
    if (ys) w.append(card('DIVIDEND YIELD · SHADED = MIDDLE HALF OF ITS HISTORY', timeChart({series: [{name: 'Yield', color: COLORS[0], pts: ac.dates.map((x, i) => [x, r.yields[i]]).filter(p => finite(p[1]))}], fmt: v => pct(v, 1), height: 230, band: {lo: ys.p25, hi: ys.p75}, refs: [{v: ys.median, color: COLORS[1]}], aria: `${S.sym} dividend yield`})));
    // Income projection: plain compounding on inputs the reader controls.
    if (r.active) {
      const f = el('form', 'pd-form'), res = el('div'), g0 = Math.max(0, Math.min(0.12, r.growth[5] ?? 0.03)), inp = (label, val, attrs, hint) => { const l = el('label', '', label), i = el('input'); i.type = 'number'; i.inputMode = 'decimal'; i.value = val; Object.assign(i, attrs); l.append(i); if (hint) l.append(el('small', '', hint)); f.append(l); return i; };
      const a = inp('Amount invested ($)', S.amount, {min: 1, max: 1e9, step: 'any'}), g = inp('Dividend growth per year (%)', S.growth ?? (g0 * 100).toFixed(1), {min: -50, max: 30, step: 'any'}, 'starts at its 5-year rate'), n = inp('Years', S.years, {min: 1, max: 40, step: 1}); f.addEventListener('submit', e => e.preventDefault());
      const calc = () => { const A = +a.value, G = +g.value / 100, N = Math.round(+n.value), base = A * (r.forwardYield || r.yield); if (!(A > 0) || !(N >= 1 && N <= 40) || !finite(G) || G <= -1) { res.replaceChildren(note('Enter an amount, a growth rate and 1 to 40 years.')); return; } Object.assign(S, {amount: A, growth: +g.value, years: N}); saveState('dvd', S); const ys2 = Array.from({length: N}, (_, i) => base * (1 + G) ** i), box = el('div'); kpis(box, [['INCOME, YEAR 1', px(ys2[0]), pct(ys2[0] / A, 2) + ' of the amount'], [`INCOME, YEAR ${N}`, px(ys2.at(-1)), pct(ys2.at(-1) / A, 2) + ' of the amount'], ['TOTAL RECEIVED', px(P.sum(ys2)), `over ${N} year${N > 1 ? 's' : ''}, before tax`]]); res.replaceChildren(box); };
      f.addEventListener('input', calc); calc(); res.style.marginTop = '10px'; w.append(card('WHAT IT COULD PAY YOU', f, res, note('Assumes you spend each payment instead of reinvesting, and that growth holds steady. Companies can cut or stop dividends at any time.')));
    }
    const recent = ac.dividends.slice(-24).reverse(); w.append(card('PAYMENTS', table(['Ex-dividend date', 'Per share', 'Change'], recent.map((x, i) => { const p = recent[i + 1], ch = p ? x.amount / p.amount - 1 : null; return [day(x.date), '$' + x.amount.toFixed(4).replace(/0{1,2}$/, ''), {t: finite(ch) && Math.abs(ch) > 0.0005 ? spct(ch) : 'same', c: Math.abs(ch || 0) > 0.0005 ? tint(ch) : null}]; })), csvBtn(`fynx-${S.sym}-dividends.csv`, () => [['Ex-dividend date', 'Amount per share'], ...ac.dividends.map(x => [x.date, x.amount])], 'Download every payment (CSV)'), note(`${r.nextEstimate ? `Going by past spacing, the next ex-dividend date would fall around ${day(r.nextEstimate)}. The company sets the real one. ` : ''}Source: Yahoo Finance.`)));
    if (d) w.append(card('NEXT', related(S.sym)));
  }

  /* ================================================ CREDIT ================================================ */
  async function marketCap(sym, head, ac) { await T.Equities?.load?.().catch?.(() => null); const c = T.Equities?.quote?.(sym)?.cap; return finite(c) && c > 0 ? c : finite(ac?.price) && finite(head?.shares) ? ac.price * head.shares : null; }
  async function creditData(sym) {
    const [d, ac] = await Promise.all([loadStatements(sym), loadActions(sym).catch(() => null)]), A = P.columns(d.annual, ac?.splits || []), head = A.at(-1); if (!head) throw new Known(`${sym} has no annual report on file yet.`);
    const cap = await marketCap(sym, head, ac), m = T.Equities?.member?.(sym), sector = m?.sector || T.Equities?.quote?.(sym)?.sector || '', financial = /financ/i.test(sector);
    return {d, ac, A, head, cap, sector, financial, z: P.altman(head, cap), f: P.piotroski(A.at(-1), A.at(-2), A.at(-3)), m: P.beneish(A.at(-1), A.at(-2) || {}), r: P.syntheticRating(head, cap)};
  }
  const TONE = {'Safe zone': UP, 'Grey zone': AMBER, 'Distress zone': DOWN};
  const meter = (v, lo, a, b, hi) => { const m = el('div', 'pd-meter'), p = x => Math.max(0, Math.min(100, (x - lo) / (hi - lo) * 100)); m.style.setProperty('--a', p(a) + '%'); m.style.setProperty('--b', p(b) + '%'); const i = el('i'); i.style.left = p(v) + '%'; m.append(i); for (const x of [a, b]) { const s = el('span', '', String(x).replace('-', MINUS)); s.style.left = p(x) + '%'; m.append(s); } m.setAttribute('aria-hidden', 'true'); return m; };
  const LABEL = {currentAssets: 'current assets', currentLiabilities: 'current liabilities', assets: 'total assets', retainedEarnings: 'retained earnings', operatingIncome: 'operating income', liabilities: 'total liabilities', revenue: 'revenue', receivables: 'receivables', grossProfit: 'gross profit', ppe: 'property and equipment', depreciation: 'depreciation', sga: 'overheads', netIncome: 'net income', operatingCash: 'operating cash flow'};
  const missing = l => `Not calculated: the filing does not report ${l.map(k => LABEL[k] || k).join(', ')} under a standard tag.`;
  async function renderCredit(host, arg, alive) {
    const S = stateOf('credit', {sym: 'AAPL'}); readSym(S, arg); saveState('credit', S);
    const w = page(host, 'CREDIT', `${S.sym} financial strength`, 'Bankruptcy risk, balance-sheet trend and accounting quality from the latest annual report');
    w.append(card('COMPANY', symbolForm(S.sym, s => PG.replaceTopArg(s)), btn('Value '+S.sym, 'fx-ql-btn', () => PG.open('value',S.sym)))); const st = status(w, `Reading ${S.sym}’s annual reports…`); let x; try { x = await creditData(S.sym); } catch (e) { st.textContent = why(e); return; } if (!alive()) return; st.remove();
    const {head, z, f, m, r, A, financial} = x, fin = 'Banks and insurers run on borrowed money by design, so this measure does not apply to them.';
    kpis(w, [['ESTIMATED RATING', financial ? 'n/a' : r.rating || '—', financial ? 'not for financials' : r.cover ? `covers interest ${mult(r.cover)}` : r.reason || 'needs interest expense'], ['ALTMAN Z', financial ? 'n/a' : finite(z.score) ? z.score.toFixed(2) : '—', financial ? 'not for financials' : z.zone || 'not enough data', TONE[z.zone]], ['PIOTROSKI F', f ? `${f.score} of ${f.of}` : '—', 'tests passed', f && f.of === 9 ? f.score >= 7 ? UP : f.score <= 3 ? DOWN : AMBER : null], ['BENEISH M', financial ? 'n/a' : finite(m.score) ? m.score.toFixed(2).replace('-', MINUS) : '—', financial ? 'not for financials' : finite(m.score) ? m.flag ? 'above the flag line' : 'below the flag line' : 'not enough data', finite(m.score) && !financial ? m.flag ? DOWN : UP : null], ['NET DEBT ÷ EBITDA', head.ebitda > 0 && finite(head.netDebt) ? head.netDebt <= 0 ? 'Net cash' : mult(head.netDebt / head.ebitda) : '—', usd(head.netDebt) + ' net debt'], ['REPORT', 'FY ' + mon(head.end), 'filed ' + day(head.known)]]);
    const parts = []; if (!financial && z.zone) parts.push(`Altman’s score puts ${S.sym} in the ${z.zone.toLowerCase()}`); if (!financial && r.rating) parts.push(`operating profit covers interest ${mult(r.cover)}, in line with ${/^[AEFHILMNORSX]/.test(r.rating) ? 'an' : 'a'} ${r.rating} rating band`); if (f) parts.push(`it passes ${f.score} of ${f.of} tests on whether the business got stronger over the year`); if (!financial && m.flag) parts.push('its accounting ratios cross the line that calls for a closer read of the filing');
    if (parts.length) { const s = parts.join('; ') + '.'; verdict(w, s[0].toUpperCase() + s.slice(1), z.zone === 'Distress zone' || m.flag ? DOWN : AMBER); }
    const two = el('div', 'pd-two');
    const zc = card('ALTMAN Z · RISK OF FINANCIAL DISTRESS'); if (financial) zc.append(note(fin)); else if (!finite(z.z2)) zc.append(note(missing(z.missing))); else { if (finite(z.score)) { const h = el('div', 'pd-score'), b = el('b', '', z.score.toFixed(2)); b.style.color = TONE[z.zone]; h.append(b, el('span', '', z.zone)); zc.append(h, meter(z.score, 0, 1.81, 2.99, 6)); } zc.append(table(['Ingredient', 'Ratio', 'Weight', 'Points'], z.parts.map(([n, v, k]) => [{t: n, cls: 'wrap'}, finite(v) ? v.toFixed(2) : '—', '× ' + k, finite(v) ? (v * k).toFixed(2) : '—'])), note(`Above 2.99 is Altman’s safe zone, below 1.81 his distress zone. He fitted it on manufacturers. His version for other businesses gives ${z.z2.toFixed(2)} (${z.zone2.toLowerCase()}; safe above 2.6).`)); }
    const rc = card('INTEREST COVER · ESTIMATED RATING'); if (financial) rc.append(note(fin)); else if (!r.rating) rc.append(note(r.reason || missing(['operatingIncome']))); else { const h = el('div', 'pd-score'); h.append(el('b', '', r.rating), el('span', '', `operating income covers interest ${mult(r.cover)}`)); rc.append(h, table(['Year', 'Operating income', 'Interest', 'Cover'], A.slice(-6).reverse().map(c => [mon(c.end), usd(c.operatingIncome), usd(c.interestExpense), c.interestExpense > 0 ? mult(P.div(c.operatingIncome, c.interestExpense)) : '—'])), note(`A FYNX estimate from the interest-cover table for ${r.large ? 'large' : 'smaller'} companies published by Aswath Damodaran (NYU Stern). It is not a rating from S&P, Moody’s or Fitch.`)); }
    two.append(zc, rc); w.append(two);
    if (f) { const c = card('PIOTROSKI F · DID THE BUSINESS GET STRONGER?'); for (const g of ['Profitability', 'Balance sheet', 'Efficiency']) { const ul = el('ul', 'pd-tests'); f.tests.filter(t => t.group === g).forEach(t => { const li = el('li'), e = el('em', '', t.pass === null ? 'N/A' : t.pass ? '✓ PASS' : '✕ FAIL'); e.style.color = t.pass === null ? GREY : t.pass ? UP : DOWN; li.append(e, el('span', '', t.name), el('small', '', t.detail)); ul.append(li); }); c.append(el('p', 'fx-ql-note', g), ul); } c.append(note('Seven or more is strong, three or fewer is weak. Joseph Piotroski designed it in 2000 to sort cheap stocks. Ratios use assets at the start of each year.')); w.append(c); }
    const mc = card('BENEISH M · ACCOUNTING WARNING SIGNS'); if (financial) mc.append(note(fin)); else if (!finite(m.score)) mc.append(note(missing(m.missing))); else { const h = el('div', 'pd-score'), b = el('b', '', m.score.toFixed(2).replace('-', MINUS)); b.style.color = m.flag ? DOWN : UP; h.append(b, el('span', '', m.flag ? `above the ${MINUS}1.78 flag line` : `below the ${MINUS}1.78 flag line`)); mc.append(h, table(['Signal', 'Reading', 'Points'], m.parts.map(([n, v, k]) => [{t: n, cls: 'wrap'}, v.toFixed(2).replace('-', MINUS), (v * k).toFixed(2).replace('-', MINUS)])), note('A reading of 1.00 means no change on the year before. A flag is a reason to read the notes to the accounts. It is not evidence of wrongdoing: fast growth and acquisitions trigger it too.')); } w.append(mc);
    w.append(card('TREND', table(['Year', 'Altman Z″', 'Piotroski F', 'Interest cover', 'Net debt', 'Current ratio', 'Debt to equity'], A.map((c, i) => ({c, i})).slice(-6).reverse().map(({c, i}) => { const a = financial ? null : P.altman(c), q = P.piotroski(c, A[i - 1], A[i - 2]); return [mon(c.end), a && finite(a.z2) ? {t: a.z2.toFixed(2), c: TONE[a.zone2]} : '—', q && q.of >= 7 ? `${q.score} of ${q.of}` : '—', c.interestExpense > 0 ? mult(P.div(c.operatingIncome, c.interestExpense)) : '—', usd(c.netDebt), finite(P.div(c.currentAssets, c.currentLiabilities)) ? mult(P.div(c.currentAssets, c.currentLiabilities)) : '—', c.equity > 0 && finite(c.debt) ? mult(c.debt / c.equity) : '—']; })), note('Z″ is used here because it needs no share price, so every year is comparable.')), card('NEXT', related(S.sym)), note(`Source: ${x.d.source}. These models summarise past reports. They are not a credit rating or advice.`));
  }

  /* ================================================ REPORT ================================================ */
  // Charts for paper: static, dark ink on white, no hover.
  function paperLine(pts, fmt, color, ref) { const W = 760, H = 170, v = pts.map(p => p[1]).filter(finite), lo = Math.min(...v, ...(finite(ref) ? [ref] : [])), hi = Math.max(...v, ...(finite(ref) ? [ref] : [])), t0 = time(pts[0][0]), t1 = time(pts.at(-1)[0]), X = d => 4 + (time(d) - t0) / (t1 - t0 || 1) * (W - 64), Y = y => 8 + (hi - y) / (hi - lo || 1) * (H - 34), s = svg('svg', {viewBox: `0 0 ${W} ${H}`, role: 'img'}); for (const y of ticks(lo, hi, 3)) { s.append(svg('line', {x1: 4, x2: W - 60, y1: Y(y), y2: Y(y), stroke: '#e4e9e6'})); const t = svg('text', {x: W - 54, y: Y(y) + 3}); t.textContent = fmt(y); s.append(t); } if (finite(ref)) s.append(svg('line', {x1: 4, x2: W - 60, y1: Y(ref), y2: Y(ref), stroke: '#5b6661', 'stroke-dasharray': '4 4'})); let d = '', pen = false; for (const [k, y] of pts) { if (!finite(y)) { pen = false; continue; } d += (pen ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(y).toFixed(1); pen = true; } s.append(svg('path', {d, fill: 'none', stroke: color, 'stroke-width': 1.8})); for (let y = new Date(t0).getUTCFullYear() + 1; y <= new Date(t1).getUTCFullYear(); y += 2) { if (X(y + '-01-01') < 16) continue; const t = svg('text', {x: X(y + '-01-01'), y: H - 6, 'text-anchor': 'middle'}); t.textContent = y; s.append(t); } return s; }
  const PAPER_CSS = 'html,body{margin:0;background:#fff!important}@page{margin:14mm}@media print{html body.fx-terminal .pd-paper{padding:0;max-width:none}}article{margin:0 auto}h2{break-after:avoid}table,svg,dl{break-inside:avoid}';
  async function renderReport(host, arg, alive) {
    const S = stateOf('report', {sym: 'AAPL'}); readSym(S, arg); saveState('report', S);
    const w = page(host, 'REPORT', `${S.sym} one-page report`, 'Business, valuation, strength and dividends on one page, to print or save');
    w.append(card('COMPANY', symbolForm(S.sym, s => PG.replaceTopArg(s), {button: 'Write report'}), btn('Value '+S.sym, 'fx-ql-btn', () => PG.open('value',S.sym)))); const st = status(w, `Putting together ${S.sym}…`); let x, v;
    try { x = await creditData(S.sym); v = await valuation(S.sym).catch(() => null); } catch (e) { st.textContent = why(e); return; }
    const eq = await crossRows().catch(() => null), rank = eq && P.rankAgainst(eq, S.sym); if (!alive()) return; st.remove();
    const {d, A, head, cap, z, f, m, r, financial, ac} = x, Q = P.columns(d.quarterly, ac?.splits || []), now = Q.map((_, i) => P.trailing(Q, i)).filter(Boolean).at(-1) || head, pe = v && P.bandStats(v.h.pe), ps = v && P.bandStats(v.h.ps), band = pe?.current ? ['pe', 'P/E', pe] : ps?.current ? ['ps', 'P/S', ps] : null, dv = ac && P.dividendProfile({dividends: ac.dividends, dates: ac.dates, closes: ac.closes, price: ac.price});
    const a = el('article', 'pd-paper'), h2 = t => a.append(el('h2', '', t)), para = t => a.append(el('p', '', t)), dl = list => { const q = el('dl'); for (const [k, val, sub] of list) { const g = el('div'); g.append(el('dt', '', k)); const dd = el('dd', '', val); if (sub) dd.append(el('small', '', sub)); g.append(dd); q.append(g); } a.append(q); }, tbl = (cols, rows) => { const t = el('table'), th = el('tr'); cols.forEach(c => th.append(el('th', '', c))); t.append(th); rows.forEach(q => { const tr = el('tr'); q.forEach(c => tr.append(el('td', '', c))); t.append(tr); }); const b = el('div', 'x'); b.append(t); a.append(b); };
    const today = new Date().toISOString().slice(0, 10), nm = rank?.me.name || d.name, first = A.at(-6) || A[0], yrs = first && P.days(first.end, head.end) / 365.25, g = yrs >= 2 ? P.cagr(first.revenue, head.revenue, yrs) : null;
    a.append(el('p', 'sub', `FYNX Finance World · Company report · ${day(today)}`), el('h1', '', `${nm} (${S.sym})`), el('p', 'sub', [rank?.me.sector, rank?.me.industry, `Fiscal year to ${mon(head.end)}`].filter(Boolean).join(' · ')));
    dl([['Share price', px(ac?.price), ac?.asOf ? day(ac.asOf) : ''], ['Market value', usd(cap), ''], ['Revenue', usd(now.revenue), now.ttm ? '12 months to ' + mon(now.end) : 'fiscal year'], ['Net income', usd(now.netIncome), pct(P.div(now.netIncome, now.revenue)) + ' of revenue']]);
    h2('Summary'); const lines = [];
    if (finite(g)) lines.push(`Revenue has ${g >= 0 ? 'grown' : 'shrunk'} ${pct(Math.abs(g))} a year over ${Math.round(yrs)} years to ${usd(head.revenue)}.`); if (finite(now.fcf)) lines.push(`The business ${now.fcf >= 0 ? 'produced' : 'used'} ${usd(Math.abs(now.fcf))} of free cash flow over the latest twelve months${finite(now.netDebt) ? now.netDebt < 0 ? ` and holds ${usd(-now.netDebt)} more cash than debt` : ` and carries ${usd(now.netDebt)} of net debt` : ''}.`);
    if (band) lines.push(`At ${mult(band[2].now)} ${band[1] === 'P/E' ? 'earnings' : 'sales'}, the shares are priced higher than ${Math.round(band[2].percentile * 100)}% of their own history (median ${mult(band[2].median)}).`); if (rank) { const best = rank.metrics.filter(q => finite(q.score)).sort((p, q) => q.score - p.score); if (best.length > 3) lines.push(`Against ${rank.peers.length} ${rank.me.sector.toLowerCase()} companies it ranks best on ${low(best[0].label)} and weakest on ${low(best.at(-1).label)}.`); } para(lines.join(' '));
    h2('Results by fiscal year'); const yr = A.slice(-6); tbl(['', ...yr.map(c => mon(c.end))], [['Revenue', ...yr.map(c => usd(c.revenue))], ['Operating income', ...yr.map(c => usd(c.operatingIncome))], ['Net income', ...yr.map(c => usd(c.netIncome))], ['Diluted EPS', ...yr.map(c => px(c.eps))], ['Free cash flow', ...yr.map(c => usd(c.fcf))], ['Operating margin', ...yr.map(c => pct(P.div(c.operatingIncome, c.revenue)))], ['Return on equity', ...yr.map(c => pct(c.equity > 0 ? P.div(c.netIncome, c.equity) : null))]].filter(q => q.slice(1).some(c => c !== '—')));
    if (band) { h2(`Valuation: ${band[1]} over time (dashed line = median)`); a.append(paperLine(v.h.dates.map((t, i) => [t, v.h[band[0]][i]]).filter(p => !finite(p[1]) || p[1] <= band[2].median * 6), mult, '#1d5fd1', band[2].median)); tbl(['Multiple', 'Now', 'Median', '25th to 75th percentile', 'Percentile'], P.MULTIPLES.map(([k, s]) => [s, P.bandStats(v.h[k])]).filter(q => q[1]?.current).map(([s, b]) => [s, mult(b.now), mult(b.median), `${b.p25.toFixed(1)}–${b.p75.toFixed(1)}×`, Math.round(b.percentile * 100) + '%'])); }
    h2('Financial strength'); tbl(['Measure', 'Result', 'Reading'], [['Altman Z', financial ? 'n/a' : finite(z.score) ? z.score.toFixed(2) : '—', financial ? 'Not designed for financial companies' : z.zone || 'Not enough data'], ['Piotroski F', f ? `${f.score} of ${f.of}` : '—', 'Tests of year-on-year improvement'], ['Beneish M', financial ? 'n/a' : finite(m.score) ? m.score.toFixed(2).replace('-', MINUS) : '—', financial ? 'Not designed for financial companies' : finite(m.score) ? m.flag ? 'Above the flag line: read the notes' : 'Below the flag line' : 'Not enough data'], ['Interest cover', !financial && r.cover ? mult(r.cover) : '—', !financial && r.rating ? `In line with the ${r.rating} band (FYNX estimate)` : r.reason || '']]);
    if (dv?.active) { h2('Dividend'); para(`${pct(dv.yield, 2)} yield on ${px(dv.ttm)} a share over the last twelve months. ${dv.streak ? `Raised ${dv.streak} year${dv.streak > 1 ? 's' : ''} in a row` : 'No current run of raises'}; ${finite(dv.growth[5]) ? `${spct(dv.growth[5])} a year over five years.` : 'less than five full years of history.'}`); }
    if (rank) { h2(`Compared with ${rank.me.sector}`); tbl(['Measure', S.sym, 'Sector median', 'Higher than'], rank.metrics.filter(q => ['pe', 'ps', 'netMargin', 'roe', 'growth', 'debtEquity', 'ytd'].includes(q.id) && finite(q.value)).map(q => [q.label, FMT[q.kind](q.value), FMT[q.kind](q.median), q.rank === null ? '—' : Math.round(q.rank * 100) + '% of peers'])); }
    a.append(el('p', 'foot', `Sources: SEC EDGAR filings (latest annual report filed ${day(head.known)}), Yahoo Finance and Nasdaq prices (delayed). Written by fixed rules from reported figures; no part is a forecast, a recommendation or investment advice. fynxfinanceworld.com`));
    const css = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch (_) { return []; } }).flatMap(q => q.media && q.cssRules ? [...q.cssRules].map(c => ({t: c.cssText, m: q.media.mediaText})) : [{t: q.cssText || '', m: ''}]).filter(q => q.t.includes('.pd-paper') && !/max-width/.test(q.m)).map(q => q.t).join('\n');
    const doc = () => { const t = el('div', '', `${nm} (${S.sym}) · FYNX report`); return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t.innerHTML}</title><style>${css}\n${PAPER_CSS}</style></head><body class="fx-terminal">${a.outerHTML}</body></html>`; };
    const tools = el('div', 'pd-bar'); tools.append(btn('Print or save as PDF', 'fx-ql-btn pri', () => { const i = el('iframe'); i.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; i.title = 'Print'; i.srcdoc = doc(); i.onload = () => { try { i.contentWindow.focus(); i.contentWindow.print(); } catch (_) { T.say('Printing is blocked here. Download the page instead.'); } setTimeout(() => i.remove(), 60000); }; document.body.append(i); }), btn('Download as a web page', 'fx-ql-btn', () => download(`fynx-report-${S.sym}-${today}.html`, doc(), 'text/html')));
    w.append(tools, a, card('GO DEEPER', related(S.sym)));
  }

  /* ---------------------------------------- shared rows, registration ---------------------------------------- */
  const crossRows = () => once('cross', async () => { const [scanner, fundamentals, equities] = await Promise.all([T.loadScanner ? T.loadScanner() : T.getJSON(T.TDATA + 'scanner.json', {timeout: 30000}), branch('fundamentals-data', 'fundamentals.json').catch(() => null), T.getJSON(T.TDATA + 'equities.json', {bust: true, timeout: 30000}).catch(() => null)]); if (!scanner?.stocks?.rows?.length) throw new Error('No screener'); const rows = P.crossSection({scanner, fundamentals, equities}); rows.asOf = scanner.stocks.asOf; rows.year = fundamentals?.year; return rows; }, 600000);
  T.ProDesk = {COLORS, UP, DOWN, AMBER, GREY, usd, num, pct, spct, mult, px, FMT, low, day, mon, tint, research, once, branch, why, Known, company, loadStatements, loadActions, stateOf, saveState, page, status, verdict, ext, goLink, csvBtn, download, select, table, symbolForm, related, legend, timeChart, columnChart, responsive, tipBox, ticks, logTicks, axis, crossRows, SYM_RE, MINUS};
  const REG = [['stmt', 'Statements', renderStmt, ['fs', 'statements']], ['fchart', 'Fundamental chart', renderFchart, []], ['bands', 'Valuation history', renderBands, ['valuebands']], ['dvd', 'Dividends', renderDvd, ['dividends']], ['credit', 'Financial strength', renderCredit, ['altman']], ['report', 'Company report', renderReport, ['tearsheet']]];
  for (const [name, label, render, alias] of REG) for (const n of [name, ...alias]) PG.add(n, label, render);
  T.PAGE_NAMES.push(...REG.flatMap(([n, , , a]) => [n, ...a].map(s => s.toUpperCase())));
  // Security page: one row of links for any US stock.
  (T.DES_SECTIONS ||= []).push((host, id, {inf}) => { if (inf?.group !== 'Stocks' && T.symClass?.(id) !== 'stock') return; if (!SYM_RE.test(id)) return; const s = PG.section('Research this company'); s.append(related(id)); host.append(s); });
});
