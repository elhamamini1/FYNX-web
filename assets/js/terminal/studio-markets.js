/* FYNX Terminal plugin: Studio market panels.
 *  CHARTS  multi-chart grid: any markets, with year-open and month-open lines; the page shows up to fifteen
 *  TILES   index tiles: last, change and today's intraday line (daily line when no intraday data)
 *  BRDTH   market breadth: advancers/decliners for all US stocks, S&P 500, Nasdaq-100 and Dow 30; % above the
 *          20-day average, 4-week and 52-week highs/lows, sector breadth and the advance/decline line
 *  SEAS    seasonality: monthly returns by year with the average and how often each month rose
 *  CLOCK   world exchange clocks: local time, open/closed (holidays, lunch breaks) and countdowns
 *  COTG    positioning grid: CFTC hedge fund / speculator net as % of open interest, 3 years, per market
 * Data: the markets snapshot and live quotes, FYNX's market function (intraday bars, daily history), the index
 * members snapshot (equities.json), the US stock screener snapshot and the CFTC snapshot. Nothing is estimated. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const X = T.Studio; if (!X) return;
  const {S, el, btn, svg, signed, tone, finite, fmt} = T;
  const $ = id => document.getElementById(id);
  const pct = (n, d) => d ? n / d * 100 : null;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pick = (title, onPick) => T.openFinder({title, onPick});

  /* ==================================================================================================== TILES */
  const TILE_DEF = ['^DJI', '^GSPC', '^IXIC', '^RUT', '^GSPTSE', '^VIX'];
  const tileSet = () => { const v = X.read('tiles', null); return Array.isArray(v?.syms) && v.syms.length ? v.syms.slice(0, 12) : [...TILE_DEF]; };
  function tile(sym, {compact = false, onRemove = null} = {}) {
    const q = X.quote(sym), a = X.chgAbs(q), up = (q?.changePercent ?? 0) >= 0;
    const card = el('div', 'st-tile' + (q && finite(q.changePercent) ? (up ? ' up' : ' dn') : '') + (compact ? ' compact' : ''));
    const open = btn('', 'st-tile-b', () => T.openPage('des', sym), `${X.label(sym)}: open the full page`);
    const head = el('div', 'st-tile-h'); head.append(el('b', '', X.label(sym)));
    if (q) { const c = el('span', 'fx-num ' + tone(q.changePercent)); if (finite(a)) c.append(el('i', '', signed(a, X.dp(sym)) + ' ')); c.append(signed(q.changePercent, 2, '%')); head.append(c); }
    const px = el('div', 'st-tile-p fx-num', q ? X.fmtPx(sym, q.price) : '—');
    const sp = el('div', 'st-tile-s');
    open.append(head, px, sp); card.append(open);
    if (onRemove) card.append(btn('✕', 'st-tile-x', onRemove, `Remove ${X.label(sym)}`));
    X.intraday(sym).then(async b => {
      const pts = X.sessionPoints(b);
      if (pts.length > 4) { sp.replaceChildren(X.spark(pts.map(p => p[1]), {W: 140, H: compact ? 26 : 34, base: b.previousClose})); sp.title = 'Today'; return; }
      const d = await X.daily(sym, '3mo'); const rows = (d?.rows || []).slice(-22);
      if (rows.length > 4) { sp.replaceChildren(X.spark(rows.map(r => r.close), {W: 140, H: compact ? 26 : 34})); sp.title = 'Last month (daily)'; }
    });
    return card;
  }
  X.tile = tile; X.tileSyms = tileSet;
  let tilesEdit = false;
  function renderTiles() {
    const host = T.panel('tiles'), syms = tileSet();
    // Markets outside the Terminal's snapshot get one batched quote request; redraw when it answers.
    X.wantQuotes(syms).then(got => { if (got && host.isConnected) T.R('tiles'); });
    const grid = el('div', 'st-tiles');
    syms.forEach(s => grid.append(tile(s, {onRemove: tilesEdit ? () => { const v = tileSet().filter(x => x !== s); X.write('tiles', {syms: v}); T.R('tiles'); } : null})));
    if (tilesEdit && syms.length < 12) grid.append(btn('+ Add market', 'st-tile st-add', () => pick('Add a tile', m => { const v = tileSet(); if (!v.includes(m.symbol)) v.push(m.symbol); X.write('tiles', {syms: v.slice(0, 12)}); T.R('tiles'); }), 'Add a market tile'));
    host.append(grid);
    const foot = el('div', 'st-foot'); foot.append(btn(tilesEdit ? 'Done' : '✎ Edit tiles', 'st-lnk', () => { tilesEdit = !tilesEdit; T.R('tiles'); }), tilesEdit ? btn('Reset', 'st-lnk', () => { X.write('tiles', {syms: [...TILE_DEF]}); T.R('tiles'); }) : '', X.saveChip());
    host.append(foot);
    T.setText('n-tiles', 'Intraday · delayed');
  }

  /* =================================================================================================== CHARTS */
  const MC_DEF = ['^GSPC', '^IXIC', 'BTC-USD', 'GC=F', 'EURUSD=X', 'CL=F', '^TNX', 'DX-Y.NYB', 'NVDA', '^N225', '^FTSE', 'ETH-USD', 'SI=F', '^VIX', 'JPY=X'], MC_LAYOUTS = [[4, '2 × 2'], [6, '3 × 2'], [9, '3 × 3'], [12, '4 × 3'], [15, '5 × 3']];
  const RANGES = [['1M', 22], ['3M', 63], ['6M', 126], ['1Y', 252], ['2Y', 504]];
  const mcSet = () => { const v = X.read('mchart', {}); const saved = Array.isArray(v.syms) && v.syms.length >= 9 ? v.syms.slice(0, 15) : [], syms = [...saved, ...MC_DEF.slice(saved.length)]; return {syms, range: RANGES.some(r => r[0] === v.range) ? v.range : '6M', layout: MC_LAYOUTS.some(l => l[0] === v.layout) ? v.layout : 9}; };
  const mcSave = patch => X.write('mchart', {...mcSet(), ...patch});
  function refLines(rows) {
    const last = rows.at(-1)?.date || '', y = last.slice(0, 4), m = last.slice(0, 7), refs = [];
    const yo = rows.find(r => r.date.startsWith(y)), mo = rows.find(r => r.date.startsWith(m));
    if (yo) refs.push({v: yo.close, label: 'Year open', color: '#8e9b94'});
    if (mo && mo !== yo) refs.push({v: mo.close, label: 'Month open', color: '#ffb000'});
    return refs;
  }
  function chartTile(sym, i, {big = false, onSwap}) {
    const card = el('div', 'st-ct'), q = X.quote(sym);
    const head = el('div', 'st-ct-h');
    const name = btn('', 'st-ct-n', () => T.openPage('des', sym), `${X.label(sym)}: open the full page`); name.append(el('b', '', X.label(sym)), el('small', '', T.shortOf(sym)));
    head.append(name);
    if (q) head.append(el('span', 'fx-num st-ct-p', X.fmtPx(sym, q.price)), el('span', 'fx-num ' + tone(q.changePercent), signed(q.changePercent, 2, '%')));
    head.append(btn('⇄', 'st-ct-sw', onSwap, `Change chart ${i + 1} (${X.label(sym)})`));
    const body = el('div', 'st-ct-c'); body.append(el('p', 'fx-empty', 'Loading…'));
    card.append(head, body);
    return {card, body};
  }
  // The line ends at the price in the header: today's quote replaces, or follows, the last daily close.
  function withLast(sym, rows) {
    const q = X.quote(sym), last = rows.at(-1), day = q?.asOf && Number.isFinite(Date.parse(q.asOf)) ? new Date(q.asOf).toLocaleDateString('en-CA', {timeZone: /-USD$/.test(sym) ? 'UTC' : 'America/New_York'}) : '';
    if (!last || !finite(q?.price) || !day || day < last.date) return rows;
    return [...(day === last.date ? rows.slice(0, -1) : rows), {date: day, close: q.price}];
  }
  // A grid of cached histories can resolve in the same turn. Measure all
  // connected tiles before writing any SVGs to avoid a layout per chart.
  const chartQueue = new Map();
  function paintCharts() {
    const ready = [];
    for (const [body, draw] of chartQueue) {
      if (body.isConnected) ready.push([draw, Math.max(240, Math.round(body.clientWidth || 320)), Math.max(110, Math.round(body.clientHeight || 160))]);
    }
    chartQueue.clear();
    for (const [draw, width, height] of ready) draw(width, height);
  }
  async function drawChart(sym, body, n, {big = false} = {}) {
    const d = await X.daily(sym, '2y'); if (!body.isConnected) return;
    const rows = withLast(sym, d?.rows || []).slice(-n);
    if (rows.length < 5) { body.replaceChildren(el('p', 'fx-empty', 'No price history for this market.')); return; }
    if (!chartQueue.size) requestAnimationFrame(paintCharts);
    chartQueue.set(body, (W, H) => {
      const first = rows[0].close, last = rows.at(-1).close;
      body.replaceChildren();
      const color = last >= first ? '#3ecf8e' : '#ff6b5f';
      body.append(X.area(rows.map(r => [Date.parse(r.date + 'T12:00:00Z'), r.close]), {W, H, color, refs: refLines(rows), fmtV: v => T.fmt(v, X.dp(sym) > 2 && Math.abs(v) < 100 ? X.dp(sym) : Math.abs(v) >= 1000 ? 0 : 2), aria: `${X.label(sym)} price, ${rows.length} sessions`, compact: !big}));
      const chg = (last / first - 1) * 100; body.append(el('span', 'st-ct-r fx-num ' + tone(chg), `${signed(chg, 1, '%')} · ${RANGES.find(r => r[1] === n)?.[0] || ''}`));
    });
  }
  function renderCharts() {
    const host = T.panel('mchart'), cfg = mcSet(), n = RANGES.find(r => r[0] === cfg.range)[1];
    T.tabs('mchart-tabs', RANGES.map(r => [r[0], r[0]]), cfg.range, v => { mcSave({range: v}); T.R('mchart'); });
    const grid = el('div', 'st-cgrid'); host.append(grid);
    const draws = cfg.syms.slice(0, 4).map((sym, i) => {
      const {card, body} = chartTile(sym, i, {onSwap: () => pick(`Chart ${i + 1}: choose a market`, m => { const v = mcSet().syms; v[i] = m.symbol; mcSave({syms: v}); T.R('mchart'); })});
      grid.append(card); return () => drawChart(sym, body, n);
    });
    X.wantQuotes(cfg.syms.slice(0, 4)).then(got => { if (got && host.isConnected) T.R('mchart'); });
    draws.forEach(f => f());
    T.setText('n-mchart', 'Year & month open lines');
  }
  PG?.add('charts', 'Charts', (host, arg, alive) => {
    if (T.indexCharts && /^(?:(?:index:)?(?:ndx|dow|sp500|all)|list:[0-4])$/i.test(arg)) return T.indexCharts(host, arg, alive, 'charts');
    const cfg = mcSet(), n = RANGES.find(r => r[0] === cfg.range)[1];
    PG.setHead('CHARTS', 'Multi-chart', 'Daily closes with year-open and month-open lines · ⇄ changes a chart · saved to your terminal');
    const bar = el('div', 'st-pbar');
    bar.append(PG.pageTabs(RANGES.map(r => [r[0], r[0]]), cfg.range, v => { mcSave({range: v}); PG.rerender(); }), PG.pageTabs(MC_LAYOUTS, cfg.layout, v => { mcSave({layout: v}); PG.rerender(); }), X.saveChip());
    if (T.indexCharts) bar.prepend(btn('Browse index charts →', 'st-btn on', () => T.openPage('browse')));
    host.append(bar);
    const grid = el('div', 'st-cgrid big n' + cfg.layout); host.append(grid);
    const draws = cfg.syms.slice(0, cfg.layout).map((sym, i) => {
      const {card, body} = chartTile(sym, i, {big: true, onSwap: () => pick(`Chart ${i + 1}: choose a market`, m => { const v = mcSet().syms; v[i] = m.symbol; mcSave({syms: v}); PG.rerender(); T.R('mchart'); })});
      grid.append(card); return () => alive() && drawChart(sym, body, n, {big: true});
    });
    X.wantQuotes(cfg.syms.slice(0, cfg.layout)).then(got => { if (got && alive()) PG.rerender(); });
    draws.forEach(f => f());
    T.chartResearch?.(host, alive);
    host.append(PG.sourceNote('Daily closes from Yahoo Finance via FYNX (delayed). Year open = first close of the calendar year; month open = first close of the month. Click a market’s name for its full page.'));
  });

  /* ================================================================================================== BREADTH */
  async function breadthData() {
    const [eq, sc] = await Promise.all([T.Equities?.load?.().catch(() => null), T.loadScanner?.().catch(() => null)]);
    if (!eq?.closes) return null;
    const scan = new Map(); const st = sc?.stocks;
    if (st?.rows) { const f = Object.fromEntries(st.fields.map((k, i) => [k, i])); for (const r of st.rows) scan.set(String(r[f.symbol]).replace(/[./]/g, '-'), {chg: r[f.changePct], price: r[f.price], sector: r[f.sector]}); }
    const ts = Object.values(eq.closes).map(c => c.t).filter(Boolean), mode = ts.sort().at(-1);
    function stats(list) {
      const o = {n: 0, adv: 0, dec: 0, unch: 0, above20: 0, n20: 0, hi4: 0, lo4: 0, hi52: 0, lo52: 0, n52: 0, sumChg: 0};
      for (const s of list) {
        const c = eq.closes[s]; if (!c) continue;
        const sx = scan.get(s), chg = finite(sx?.chg) ? sx.chg : c.c, p = finite(sx?.price) && sx.price > 0 ? sx.price : c.p;
        if (!finite(chg)) continue;
        o.n++; o.sumChg += chg; if (chg > 0.005) o.adv++; else if (chg < -0.005) o.dec++; else o.unch++;
        if (Array.isArray(c.d) && c.d.length >= 20 && finite(p)) { const last20 = c.d.slice(-20), avg = last20.reduce((a, b) => a + b, 0) / 20; o.n20++; if (p > avg) o.above20++; if (p >= Math.max(...last20)) o.hi4++; if (p <= Math.min(...last20)) o.lo4++; }
        if (Array.isArray(c.w) && c.w.length >= 50 && finite(p)) { o.n52++; if (p >= Math.max(...c.w)) o.hi52++; if (p <= Math.min(...c.w)) o.lo52++; }
      }
      o.avg = o.n ? o.sumChg / o.n : null; return o;
    }
    let all = null;
    if (st?.rows) { all = {n: 0, adv: 0, dec: 0, unch: 0}; for (const v of scan.values()) { if (!finite(v.chg)) continue; all.n++; if (v.chg > 0.005) all.adv++; else if (v.chg < -0.005) all.dec++; else all.unch++; } }
    const idx = eq.indices || {};
    // Advance/decline line: daily closes of S&P 500 members (same last date), session by session.
    const members = (idx.sp500 || []).map(s => eq.closes[s]).filter(c => c && c.t === mode && Array.isArray(c.d) && c.d.length >= 10);
    const len = Math.min(...members.map(c => c.d.length)), line = [];
    if (members.length > 100 && finite(len)) { let cum = 0; for (let i = 1; i < len; i++) { let a = 0, d = 0; for (const c of members) { const x = c.d.at(i - len), y = c.d.at(i - len - 1); if (x > y) a++; else if (x < y) d++; } cum += a - d; line.push({net: a - d, cum, adv: a, dec: d, pct: a / (a + d || 1) * 100}); } }
    const sectors = new Map();
    for (const s of idx.sp500 || []) { const sec = eq.info?.[s]?.sec; if (!sec) continue; if (!sectors.has(sec)) sectors.set(sec, []); sectors.get(sec).push(s); }
    return {all, sp: stats(idx.sp500 || []), ndx: stats(idx.ndx || []), dow: stats(idx.dow || []), line, lineDate: mode, sectors: [...sectors].map(([name, list]) => ({name, ...stats(list)})).sort((a, b) => (b.avg ?? -99) - (a.avg ?? -99)),
      asOf: sc?.generatedAt || eq.generatedAt, eqAt: eq.generatedAt};
  }
  function adBar(label, o, sub) {
    const row = el('div', 'st-ad');
    const n = (o.adv + o.dec + o.unch) || 1, bar = el('div', 'st-ad-bar');
    const g = el('i', 'a'), r = el('i', 'd'), u = el('i', 'u'); g.style.width = (o.adv / n * 100).toFixed(1) + '%'; u.style.width = (o.unch / n * 100).toFixed(1) + '%'; r.style.width = (o.dec / n * 100).toFixed(1) + '%';
    bar.append(g, u, r);
    const head = el('div', 'st-ad-h'); head.append(el('b', '', label), el('span', 'fx-num fx-up', `${o.adv} ▲`), el('span', 'fx-num fx-down', `${o.dec} ▼`), el('span', 'fx-num fx-dim', sub || `${(o.adv / (o.dec || 1)).toFixed(2)} A/D`));
    row.append(head, bar); return row;
  }
  const kpi = (k, v, cls, s) => { const d = el('div', 'st-kpi'); d.append(el('small', '', k), el('b', 'fx-num ' + (cls || ''), v), s ? el('span', '', s) : ''); return d; };
  let brdTab = X.read('brd', {}).tab || 'today';
  async function renderBreadth() {
    const host = T.panel('brd');
    T.tabs('brd-tabs', [['today', 'TODAY'], ['sect', 'SECTORS'], ['trend', 'A/D LINE']], brdTab, v => { brdTab = v; X.write('brd', {tab: v}); T.R('brd'); });
    if (!host.childNodes.length) host.append(el('p', 'fx-empty', 'Loading breadth…'));
    const d = await breadthData(); if (!host.isConnected) return; host.replaceChildren();
    if (!d) { host.append(el('p', 'fx-empty', 'Breadth data is refreshing; check back shortly.')); return; }
    const old = lag(d); if (old) { const t = document.querySelector('#brd-tabs button'); if (t) { t.textContent = old.toUpperCase(); t.title = 'The latest session this data covers. The next one appears when the screener updates.'; } }
    if (brdTab === 'today') {
      if (d.all) host.append(adBar(`ALL US · ${d.all.n.toLocaleString()}`, d.all));
      host.append(adBar('S&P 500', d.sp), adBar('NASDAQ 100', d.ndx), adBar('DOW 30', d.dow));
      const k = el('div', 'st-kpis');
      k.append(kpi('S&P > 20D AVG', finite(pct(d.sp.above20, d.sp.n20)) ? pct(d.sp.above20, d.sp.n20).toFixed(0) + '%' : '—', pct(d.sp.above20, d.sp.n20) >= 50 ? 'fx-up' : 'fx-down'),
        kpi('4-WK HI / LO', `${d.sp.hi4} / ${d.sp.lo4}`, d.sp.hi4 >= d.sp.lo4 ? 'fx-up' : 'fx-down'), kpi('52-WK HI / LO', `${d.sp.hi52} / ${d.sp.lo52}`, d.sp.hi52 >= d.sp.lo52 ? 'fx-up' : 'fx-down'));
      host.append(k);
    } else if (brdTab === 'sect') {
      const t = el('div', 'st-sect');
      for (const s of d.sectors) {
        const r = T.rowButton('st-sect-r', () => T.openPage('breadth'), `${s.name}: ${s.adv} up, ${s.dec} down`), bar = el('span', 'st-mini'), g = el('i'); g.style.width = (pct(s.adv, s.adv + s.dec) ?? 0).toFixed(0) + '%'; bar.append(g);
        r.append(el('span', '', s.name.replace('Information Technology', 'Technology').replace('Communication Services', 'Communication').replace('Consumer Discretionary', 'Cons. Discretionary')), bar, el('span', 'fx-num', `${s.adv}/${s.n}`), el('span', 'fx-num ' + tone(s.avg), signed(s.avg, 2, '%'))); t.append(r);
      }
      host.append(t);
    } else host.append(adLine(d, {W: Math.max(300, host.clientWidth || 360), H: Math.max(140, (host.clientHeight || 200) - 30)}));
    T.setText('n-brd', d.all ? `${(pct(d.all.adv, d.all.adv + d.all.dec) ?? 0).toFixed(0)}% of US stocks up` : '');
  }
  /* The stock screener behind breadth can run one session behind the index quotes. Name the session it counts instead of
   * calling it today: returns 'Dec 21 close' when the S&P 500 quote is from a later day, else ''. */
  function lag(d) {
    const q = X.quote('^GSPC'), day = q?.asOf && Number.isFinite(Date.parse(q.asOf)) ? new Date(q.asOf).toLocaleDateString('en-CA', {timeZone: 'America/New_York'}) : '';
    return d?.lineDate && day > d.lineDate ? new Date(d.lineDate + 'T12:00:00Z').toLocaleDateString(undefined, {month: 'short', day: 'numeric', timeZone: 'UTC'}) + ' close' : '';
  }
  function adLine(d, {W = 600, H = 220} = {}) {
    const wrap = el('div', 'st-adl');
    if (d.line.length < 3) { wrap.append(el('p', 'fx-empty', 'Not enough sessions for the advance/decline line yet.')); return wrap; }
    const L = 6, R = 50, T0 = 8, B = 18, n = d.line.length, bw = (W - L - R) / n;
    const nets = d.line.map(x => x.net), cums = d.line.map(x => x.cum), m = Math.max(1, ...nets.map(Math.abs)), lo = Math.min(0, ...cums), hi = Math.max(0, ...cums);
    const s = svg('svg', {viewBox: `0 0 ${W} ${H}`, class: 'st-area', role: 'img', 'aria-label': `S&P 500 advance/decline line over ${n} sessions`});
    const yb = v => T0 + (H - T0 - B) / 2 - v / m * (H - T0 - B) / 2, yc = v => T0 + (hi - v) / (hi - lo || 1) * (H - T0 - B);
    s.append(svg('line', {x1: L, x2: W - R, y1: yb(0), y2: yb(0), class: 'st-grid'}));
    d.line.forEach((x, i) => s.append(svg('rect', {x: L + i * bw + bw * .15, width: Math.max(1, bw * .7), y: Math.min(yb(x.net), yb(0)), height: Math.max(1, Math.abs(yb(x.net) - yb(0))), fill: x.net >= 0 ? '#3ecf8e' : '#ff6b5f', opacity: .55})));
    s.append(svg('polyline', {points: d.line.map((x, i) => `${(L + (i + .5) * bw).toFixed(1)},${yc(x.cum).toFixed(1)}`).join(' '), fill: 'none', stroke: '#ffb000', 'stroke-width': 1.8}));
    [[hi, yc(hi)], [lo, yc(lo)]].forEach(([v, y]) => { const t = svg('text', {x: W - R + 5, y: y + 4, class: 'st-ax'}); t.textContent = (v > 0 ? '+' : '') + v; s.append(t); });
    [[0, `${n} sessions ago`, 'start'], [n - 1, d.lineDate ? new Date(d.lineDate + 'T12:00:00Z').toLocaleDateString(undefined, {month: 'short', day: 'numeric'}) : 'latest', 'end']].forEach(([i, txt, a]) => { const t = svg('text', {x: L + (i + .5) * bw, y: H - 4, class: 'st-ax', 'text-anchor': a}); t.textContent = txt; s.append(t); });
    wrap.append(s, el('p', 'st-cap', 'Bars: S&P 500 advancers minus decliners each session. Gold line: cumulative (advance/decline line).'));
    return wrap;
  }
  PG?.add('breadth', 'Market breadth', async (host, arg, alive) => {
    PG.setHead('BRDTH', 'Market breadth', 'How many stocks are rising, and how broad the trend is');
    host.append(el('p', 'fx-empty', 'Loading breadth…'));
    const d = await breadthData(); if (!alive()) return; host.replaceChildren();
    if (T.mountSignals) host.append(PG.chips([PG.go('Technical signals', 'signals'), PG.go('Index charts', 'browse')]));
    if (!d) { host.append(el('p', 'fx-empty', 'Breadth data is refreshing; check back shortly.')); return; }
    if (lag(d)) host.append(el('p', 'st-msg', `These counts are from the ${lag(d)}. The latest session appears when the stock screener updates.`));
    const cards = [];
    if (d.all) cards.push([`ALL US STOCKS · ${d.all.n.toLocaleString()}`, `${d.all.adv.toLocaleString()} ▲ ${d.all.dec.toLocaleString()} ▼`, d.all.adv >= d.all.dec ? 'up' : 'dn', `${(pct(d.all.adv, d.all.adv + d.all.dec)).toFixed(0)}% advancing`]);
    for (const [k, o] of [['S&P 500', d.sp], ['NASDAQ 100', d.ndx], ['DOW 30', d.dow]]) cards.push([k, `${o.adv} ▲ ${o.dec} ▼`, o.adv >= o.dec ? 'up' : 'dn', `avg ${signed(o.avg, 2, '%')} · ${pct(o.above20, o.n20)?.toFixed(0) ?? '—'}% above 20-day avg`]);
    host.append(PG.cards(cards));
    const g = PG.grid('pg-g2');
    const s1 = PG.section('Advance/decline · S&P 500'); s1.append(adLine(d, {W: 640, H: 240})); g.append(s1);
    const s2 = PG.section('Highs & lows'), t = el('table', 'fx-table pg-table'), h = el('tr'); ['INDEX', '> 20D AVG', '4-WK HIGHS', '4-WK LOWS', '52-WK HIGHS', '52-WK LOWS'].forEach(x => h.append(el('th', '', x))); t.append(h);
    for (const [k, o] of [['S&P 500', d.sp], ['Nasdaq-100', d.ndx], ['Dow 30', d.dow]]) { const tr = el('tr'); tr.append(el('th', '', k), el('td', 'fx-num', `${pct(o.above20, o.n20)?.toFixed(0) ?? '—'}%`), el('td', 'fx-num fx-up', o.hi4), el('td', 'fx-num fx-down', o.lo4), el('td', 'fx-num fx-up', o.hi52), el('td', 'fx-num fx-down', o.lo52)); t.append(tr); }
    s2.append(t); g.append(s2); host.append(g);
    const s3 = PG.section('S&P 500 sectors'), t3 = el('table', 'fx-table pg-table'), h3 = el('tr'); ['SECTOR', 'STOCKS', 'UP', 'DOWN', '% UP', 'AVG CHG', '> 20D AVG', '4-WK HI/LO'].forEach(x => h3.append(el('th', '', x))); t3.append(h3);
    for (const s of d.sectors) { const tr = el('tr'); tr.append(el('th', '', s.name), el('td', 'fx-num', s.n), el('td', 'fx-num fx-up', s.adv), el('td', 'fx-num fx-down', s.dec), el('td', 'fx-num', `${pct(s.adv, s.adv + s.dec)?.toFixed(0) ?? '—'}%`), el('td', 'fx-num ' + tone(s.avg), signed(s.avg, 2, '%')), el('td', 'fx-num', `${pct(s.above20, s.n20)?.toFixed(0) ?? '—'}%`), el('td', 'fx-num', `${s.hi4} / ${s.lo4}`)); t3.append(tr); }
    const w = el('div', 'pg-scroll'); w.append(t3); s3.append(w); host.append(s3);
    host.append(PG.sourceNote(`Day changes: Nasdaq US stock screener (${d.all ? d.all.n.toLocaleString() + ' stocks' : 'when available'}), else the latest Yahoo Finance daily close. Index members: S&P Dow Jones Indices and Nasdaq lists. 20-day average and 4-week highs/lows from each member’s last 20 daily closes; 52-week from weekly closes. Delayed data · ${d.asOf ? new Date(d.asOf).toLocaleString() : ''}.`));
  });

  /* ============================================================================================== SEASONALITY */
  const SEAS_SYMS = ['^GSPC', '^IXIC', '^DJI', '^RUT', '^FTSE', '^GDAXI', '^N225', '^NSEI', 'GC=F', 'CL=F', 'BTC-USD', 'EURUSD=X'];
  const seasSym = () => { const s = X.read('seas', {}).sym; return typeof s === 'string' && s ? s : '^GSPC'; };
  // Month-end closes → monthly returns {YYYY: {0..11: %}}. Works with monthly, weekly or daily rows.
  function monthly(rows) {
    const end = new Map(); for (const r of rows) end.set(r.date.slice(0, 7), r.close);
    const keys = [...end.keys()].sort(), out = {};
    for (let i = 1; i < keys.length; i++) { const [y, m] = keys[i].split('-'); (out[y] ||= {})[+m - 1] = (end.get(keys[i]) / end.get(keys[i - 1]) - 1) * 100; }
    return {table: out, lastKey: keys.at(-1)};
  }
  async function seasonData(sym) {
    let d = await X.daily(sym, '10y'), rows = d?.rows || [], src = d?.source;
    const months = new Set(rows.map(r => r.date.slice(0, 7))).size;
    if (months < 30 && sym === '^GSPC') { const eq = await T.Equities?.load?.().catch(() => null); const m = eq?.macro; if (m?.dates?.length) { rows = m.dates.map((date, i) => ({date, close: m.spx[i]})).filter(r => finite(r.close)); src = 'Yahoo Finance weekly closes (FYNX snapshot)'; } }
    if (rows.length < 3) return null;
    return {...monthly(rows), source: src};
  }
  // The same colours as the Terminal's HEAT panel (T.heatColor), stronger for bigger moves.
  function heat(v) { if (!finite(v)) return ''; const a = 0.18 + Math.min(1, Math.abs(v) / 6) * 0.62; return T.heatColor ? T.heatColor(v, a.toFixed(2)) : ''; }
  function seasonTable(sd, {years = 5} = {}) {
    const ys = Object.keys(sd.table).sort(), show = ys.slice(-years), t = el('table', 'st-seas');
    const h = el('tr'); h.append(el('th', '', '')); show.forEach(y => h.append(el('th', '', "'" + y.slice(2)))); h.append(el('th', 'avg', 'Avg'), el('th', 'avg', 'Up')); t.append(h);
    const [ly, lm] = (sd.lastKey || '').split('-');
    for (let m = 0; m < 12; m++) {
      const tr = el('tr'); tr.append(el('th', '', MONTHS[m]));
      for (const y of show) { const v = sd.table[y]?.[m], td = el('td', 'fx-num', finite(v) ? v.toFixed(2) : ''); if (finite(v)) td.style.background = heat(v); if (y === ly && m === +lm - 1) { td.classList.add('mtd'); td.title = 'Month to date'; } tr.append(td); }
      const vals = ys.map(y => sd.table[y]?.[m]).filter((v, i) => finite(v) && !(ys[i] === ly && m === +lm - 1)), avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
      const ta = el('td', 'fx-num avg', finite(avg) ? avg.toFixed(2) : ''); if (finite(avg)) ta.className += ' ' + tone(avg);
      tr.append(ta, el('td', 'fx-num avg', vals.length ? `${vals.filter(v => v > 0).length}/${vals.length}` : '')); t.append(tr);
    }
    const yr = el('tr', 'yr'); yr.append(el('th', '', 'Year'));
    for (const y of show) { const ms = Object.values(sd.table[y] || {}), v = ms.length ? (ms.reduce((a, r) => a * (1 + r / 100), 1) - 1) * 100 : null, td = el('td', 'fx-num', finite(v) ? v.toFixed(1) : ''); if (finite(v)) td.style.background = heat(v / 3); if (y === ly) td.title = 'Year to date'; yr.append(td); }
    yr.append(el('td', 'avg'), el('td', 'avg')); t.append(yr);
    return t;
  }
  async function renderSeas() {
    const host = T.panel('seas'), sym = seasSym();
    T.tabs('seas-tabs', [['^GSPC', 'SPX'], ['^IXIC', 'NDX'], ['^GDAXI', 'DAX'], ['^N225', 'NKY'], ['GC=F', 'GOLD'], ['BTC-USD', 'BTC']], sym, v => { X.write('seas', {sym: v}); T.R('seas'); });
    host.append(el('p', 'fx-empty', 'Loading monthly history…'));
    const sd = await seasonData(sym); if (!host.isConnected || seasSym() !== sym) return; host.replaceChildren();
    if (!sd) { host.append(el('p', 'fx-empty', 'No monthly history for this market right now.')); return; }
    const w = host.clientWidth || 400, wrap = el('div', 'st-seas-w'); wrap.append(seasonTable(sd, {years: w < 340 ? 3 : w < 430 ? 4 : 5})); host.append(wrap);
    T.setText('n-seas', `${X.label(sym)} · monthly %`);
  }
  // Section for the TV wall and the SEAS page.
  X.seasonSection = (sym0, alive, {years = 5, title = true} = {}) => {
    const sec = PG.section(title ? 'Seasonality · monthly returns by year' : ''), chips = el('div', 'fx-chips'), body = el('div', 'st-seas-w');
    let sym = SEAS_SYMS.includes(sym0) ? sym0 : seasSym();
    const draw = async () => {
      chips.replaceChildren(...SEAS_SYMS.map(s => { const b = btn(X.label(s), 'fx-chip' + (s === sym ? ' on' : ''), () => { sym = s; X.write('seas', {sym: s}); draw(); }); b.setAttribute('aria-pressed', String(s === sym)); return b; }));
      body.replaceChildren(el('p', 'fx-empty', 'Loading monthly history…'));
      const sd = await seasonData(sym); if (!alive() || !body.isConnected) return; body.replaceChildren();
      if (!sd) { body.append(el('p', 'fx-empty', 'No monthly history for this market right now.')); return; }
      body.append(seasonTable(sd, {years}), PG.sourceNote(`${X.label(sym)}: % change from one month-end close to the next. Avg and Up count every complete month in the history shown (${Object.keys(sd.table).length} years; the current month is month to date and left out). Source: ${sd.source || 'Yahoo Finance (delayed)'}. Past seasonality does not predict returns.`));
    };
    sec.append(chips, body); draw(); return sec;
  };
  PG?.add('seas', 'Seasonality', (host, arg, alive) => {
    PG.setHead('SEAS', 'Seasonality', 'Monthly returns by year, the average month and how often it rose');
    host.append(X.seasonSection(arg && SEAS_SYMS.includes(arg) ? arg : seasSym(), alive, {years: 10, title: false}));
  });

  /* =================================================================================================== CLOCKS */
  const CITY = {NYSE: 'New York', TSX: 'Toronto', B3: 'São Paulo', LSE: 'London', XETRA: 'Frankfurt', EPA: 'Paris', TSE: 'Tokyo', HKEX: 'Hong Kong', SSE: 'Shanghai', ASX: 'Sydney', KRX: 'Seoul', NSE: 'Mumbai'};
  const LUNCH = {TSE: [11.5, 12.5], HKEX: [12, 13], SSE: [11.5, 13]};
  const HOL = {NYSE: 'NYSE', TSX: 'TSX', LSE: 'LSE', HKEX: 'HKEX', TSE: 'TSE'};
  const CLOCK_DEF = ['NYSE', 'LSE', 'XETRA', 'HKEX', 'TSE', 'ASX'];
  const clockSet = () => { const v = X.read('wclk', {}).ids; return Array.isArray(v) && v.length ? v.filter(id => CITY[id]) : [...CLOCK_DEF]; };
  function local(tz, t = Date.now()) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short'}).formatToParts(new Date(t)).map(x => [x.type, x.value]));
    return {date: `${p.year}-${p.month}-${p.day}`, wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), mins: (+p.hour % 24) * 60 + +p.minute + +p.second / 60, hms: `${String(+p.hour % 24).padStart(2, '0')}:${p.minute}:${p.second}`, wday: p.weekday, md: `${p.month}/${p.day}`};
  }
  const addDay = (date, n) => { const [y, m, d] = date.split('-').map(Number), t = new Date(Date.UTC(y, m - 1, d + n)); return t.toISOString().slice(0, 10); };
  // Trading window on a local date: {open, close} in minutes, or {closed: reason}.
  function sessionOn(code, date, wd, open, close) {
    if (wd === 0 || wd === 6) return {closed: 'Weekend'};
    if (code === 'NYSE' && T.MarketStatus) { const s = T.MarketStatus.session(date); if (!s) return {closed: T.MarketStatus.nyse(+date.slice(0, 4)).closed.get(date) || 'Holiday'}; return {open: s.open, close: s.close, early: s.early}; }
    const h = window.FynxExchangeHolidays?.[HOL[code]]?.[+date.slice(0, 4)];
    if (h?.closed?.includes(date.slice(5))) return {closed: 'Exchange holiday'};
    return {open: open * 60, close: close * 60};
  }
  const span = m => { m = Math.max(0, Math.round(m)); const h = Math.floor(m / 60); return h ? `${h}h ${m % 60}m` : `${m}m`; };
  function exState(ex) {
    const [code, , tz, open, close] = ex, L = local(tz), today = sessionOn(code, L.date, L.wd, open, close), lunch = LUNCH[code];
    if (!today.closed && L.mins >= today.open && L.mins < today.close) {
      if (lunch && L.mins >= lunch[0] * 60 && L.mins < lunch[1] * 60) return {state: 'lunch', label: 'LUNCH', text: `Resumes in ${span(lunch[1] * 60 - L.mins)}`, L, today};
      return {state: 'open', label: 'OPEN', text: `Closes in ${span(today.close - L.mins)}${today.early ? ' · early close' : ''}`, L, today};
    }
    if (!today.closed && L.mins < today.open) return {state: 'closed', label: 'CLOSED', text: `Opens in ${span(today.open - L.mins)}`, L, today};
    let wait = 1440 - L.mins;
    for (let k = 1; k <= 10; k++) { const date = addDay(L.date, k), s = sessionOn(code, date, (L.wd + k) % 7, open, close); if (!s.closed) { wait += s.open; break; } wait += 1440; }
    return {state: 'closed', label: today.closed && today.closed !== 'Weekend' ? 'HOLIDAY' : 'CLOSED', text: `${today.closed && today.closed !== 'Weekend' ? today.closed + ' · ' : ''}Opens in ${span(wait)}`, L, today};
  }
  let clockEdit = false;
  function renderClocks() {
    const host = T.panel('wclk'), ids = clockSet(), EX = Object.fromEntries((T.EXCHANGES || []).map(e => [e[0], e]));
    const grid = el('div', 'st-clocks');
    for (const id of ids) {
      const ex = EX[id]; if (!ex) continue;
      const st = exState(ex), q = X.quote(ex[5]);
      const card = el('div', 'st-clock ' + st.state); card.dataset.ex = id;
      const top = el('div', 'st-clk-h'); top.append(el('b', '', CITY[id].toUpperCase()), el('span', 'st-pill', st.label));
      const time = el('div', 'st-clk-t fx-num', st.L.hms);
      const sub = el('div', 'st-clk-s'); sub.append(el('span', '', `${st.L.wday} ${st.L.md} · ${id}`), el('span', 'st-clk-c', st.text));
      const bar = el('div', 'st-clk-bar'); if (!st.today.closed) { const w = el('i'); w.style.left = (st.today.open / 14.4).toFixed(2) + '%'; w.style.width = ((st.today.close - st.today.open) / 14.4).toFixed(2) + '%'; bar.append(w); }
      const now = el('b'); now.style.left = (st.L.mins / 14.4).toFixed(2) + '%'; bar.append(now);
      const ix = el('div', 'st-clk-ix'); if (q) ix.append(el('span', '', X.label(ex[5])), el('span', 'fx-num ' + tone(q.changePercent), signed(q.changePercent, 2, '%')));
      card.append(top, time, sub, bar, ix); grid.append(card);
    }
    host.append(grid);
    if (clockEdit) {
      const pickRow = el('div', 'st-clk-edit'); pickRow.append(el('small', '', 'Choose up to 8 exchanges:'));
      for (const e of T.EXCHANGES || []) { const on = ids.includes(e[0]), b = btn(`${CITY[e[0]]} · ${e[0]}`, 'fx-chip' + (on ? ' on' : ''), () => { let v = clockSet(); v = on ? v.filter(x => x !== e[0]) : [...v, e[0]].slice(0, 8); if (v.length) X.write('wclk', {ids: v}); T.R('wclk'); }); b.setAttribute('aria-pressed', String(on)); pickRow.append(b); }
      host.append(pickRow);
    }
    const foot = el('div', 'st-foot'); foot.append(btn(clockEdit ? 'Done' : '✎ Cities', 'st-lnk', () => { clockEdit = !clockEdit; T.R('wclk'); }), el('span', 'st-dim', 'Local exchange hours · holidays from published calendars')); host.append(foot);
    const open = ids.filter(id => EX[id] && exState(EX[id]).state === 'open').length;
    T.setText('n-wclk', `${open} of ${ids.length} open`);
  }
  // Tick the seconds without rebuilding the panel; rebuild each minute (status, countdowns, index moves).
  let clockMin = -1;
  setInterval(() => {
    const host = $('b-wclk'); if (!host || document.hidden) return;
    const m = new Date().getMinutes(); if (m !== clockMin) { clockMin = m; if (!clockEdit) { T.R('wclk'); return; } }
    const EX = Object.fromEntries((T.EXCHANGES || []).map(e => [e[0], e]));
    host.querySelectorAll('.st-clock').forEach(c => { const ex = EX[c.dataset.ex]; if (ex) { const t = c.querySelector('.st-clk-t'); if (t) t.textContent = local(ex[2]).hms; } });
  }, 1000);

  /* ================================================================================================= COT GRID */
  const COT_SETS = {FX: ['DXY', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD', 'MXN'], INDICES: ['ES', 'NQ', 'RTY', 'VX', 'ZN', 'ZT'], CMDTY: ['GC', 'SI', 'HG', 'CL', 'NG', 'ZC', 'ZW', 'ZS'], CRYPTO: ['BTC', 'ETH']};
  const cotSet = () => { const v = X.read('cotg', {}).set; return COT_SETS[v] ? v : 'FX'; };
  const loadCot = () => (T.loadCot ? T.loadCot() : T.getJSON(T.TDATA + 'cot.json', {bust: true, timeout: 20000})).catch(() => null);
  const GROUP_NAME = {leveraged: 'Leveraged funds', managedMoney: 'Managed money', nonCommercial: 'Speculators'};
  function netPct(m) {
    const h = m.history.filter(r => r[m.spec] && r.oi > 0);
    return h.map(r => ({date: r.date, v: (r[m.spec][0] - r[m.spec][1]) / r.oi * 100}));
  }
  function histo(series, {W = 300, H = 70, axis = false} = {}) {
    // Panel minis stretch to their box; the page version keeps its proportions so the % axis text stays legible.
    const s = svg('svg', {viewBox: `0 0 ${W} ${H}`, class: 'st-histo', ...(axis ? {} : {preserveAspectRatio: 'none'}), 'aria-hidden': 'true'});
    if (!series.length) return s;
    const R = axis ? 34 : 0, m = Math.max(5, ...series.map(x => Math.abs(x.v))), y = v => H / 2 - v / m * (H / 2 - 2), bw = (W - R) / series.length;
    s.append(svg('line', {x1: 0, x2: W - R, y1: H / 2, y2: H / 2, stroke: '#2a3530', 'vector-effect': 'non-scaling-stroke'}));
    series.forEach((x, i) => s.append(svg('rect', {x: (i * bw).toFixed(2), width: Math.max(0.6, bw * 0.82).toFixed(2), y: Math.min(y(x.v), H / 2).toFixed(2), height: Math.max(0.6, Math.abs(y(x.v) - H / 2)).toFixed(2), fill: x.v >= 0 ? '#3ecf8e' : '#ff6b5f'})));
    if (axis) [m, m / 2, -m / 2, -m].forEach(v => { const t = svg('text', {x: W - R + 4, y: y(v) + 3, class: 'st-ax'}); t.textContent = Math.round(v) + '%'; s.append(t); });
    return s;
  }
  async function renderCotg() {
    const host = T.panel('cotg'), set = cotSet();
    T.tabs('cotg-tabs', Object.keys(COT_SETS).map(k => [k, k]), set, v => { X.write('cotg', {set: v}); T.R('cotg'); });
    host.append(el('p', 'fx-empty', 'Loading CFTC positioning…'));
    const d = await loadCot(); if (!host.isConnected || cotSet() !== set) return; host.replaceChildren();
    if (!d?.markets) { host.append(el('p', 'fx-empty', 'CFTC positioning is being published; check back after the next data refresh.')); return; }
    const grid = el('div', 'st-cotg n' + COT_SETS[set].length);
    for (const key of COT_SETS[set]) {
      const m = d.markets[key]; if (!m) continue;
      const ser = netPct(m), last = ser.at(-1), prev = ser.at(-2);
      const b = T.rowButton('st-cot', () => T.openPage('cotgrid', set), `${m.label}: ${GROUP_NAME[m.spec] || ''} net ${last ? last.v.toFixed(1) : '—'}% of open interest`);
      const h = el('div', 'st-cot-h'); h.append(el('b', '', key), el('span', 'fx-num ' + tone(last?.v), last ? signed(last.v, 1, '%') : '—'), el('small', 'fx-num ' + tone(last && prev ? last.v - prev.v : null), last && prev ? signed(last.v - prev.v, 1, 'pp') : ''));
      b.append(h, histo(ser.slice(-156), {W: 300, H: 46})); grid.append(b);
    }
    host.append(grid);
    T.setText('n-cotg', `Net % OI · ${new Date(d.latest + 'T12:00:00Z').toLocaleDateString(undefined, {month: 'short', day: 'numeric'})}`);
  }
  PG?.add('cotgrid', 'Positioning grid', async (host, arg, alive) => {
    const set = COT_SETS[arg] ? arg : cotSet(); if (set !== cotSet()) X.write('cotg', {set});
    PG.setHead('FXCOT', 'Positioning grid', 'CFTC Commitments of Traders · hedge fund net as % of open interest, 3 years, under each market’s price');
    host.append(PG.pageTabs(Object.keys(COT_SETS).map(k => [k, k]), set, v => PG.replaceTopArg(v)));
    const status = el('p', 'fx-empty', 'Loading CFTC positioning…'); host.append(status);
    const d = await loadCot(); if (!alive()) return; status.remove();
    if (!d?.markets) { host.append(el('p', 'fx-empty', 'CFTC positioning is being published; check back after the next data refresh.')); return; }
    const grid = el('div', 'st-cotp'); host.append(grid);
    for (const key of COT_SETS[set]) {
      const m = d.markets[key]; if (!m) continue;
      const ser = netPct(m).slice(-156), last = ser.at(-1), card = el('div', 'st-cotp-c');
      const head = el('div', 'st-cotp-h'), name = btn('', 'st-ct-n', () => T.openPage('cot', key), `${m.label}: full COT page`); name.append(el('b', '', m.label), el('small', '', `${key} · ${GROUP_NAME[m.spec] || m.spec} · net % OI`));
      head.append(name, el('span', 'fx-num st-cotp-v ' + tone(last?.v), last ? signed(last.v, 1, '%') : '—')); card.append(head);
      const priceBox = el('div', 'st-cotp-p'); priceBox.append(el('p', 'fx-empty', 'Loading price…')); card.append(priceBox, histo(ser, {W: 560, H: 120, axis: true}));
      const from = ser[0]?.date, to = ser.at(-1)?.date;
      card.append(el('div', 'st-cotp-x', `${from ? new Date(from + 'T12:00:00Z').toLocaleDateString(undefined, {month: 'short', year: 'numeric'}) : ''} → ${to ? new Date(to + 'T12:00:00Z').toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric'}) : ''}`));
      grid.append(card);
      X.daily(m.price, '5y').then(h => {
        if (!alive() || !priceBox.isConnected) return; priceBox.replaceChildren();
        const rows = (h?.rows || []).filter(r => !from || r.date >= from);
        if (rows.length < 5) { priceBox.append(el('p', 'fx-empty', 'No price history.')); return; }
        priceBox.append(X.area(rows.map(r => [Date.parse(r.date + 'T12:00:00Z'), r.close]), {W: 560, H: 150, color: '#ffb000', refs: refLines(rows), fmtV: v => T.fmt(v, X.dp(m.price)), aria: `${T.nameOf(m.price)} price`, compact: true}));
        priceBox.append(el('span', 'st-cotp-sym', `${X.label(m.price)}${m.inverse ? ' · USD per unit, moves opposite to the future' : ''}`));
      });
    }
    host.append(PG.sourceNote(`${d.source}. Net = long minus short of the market’s speculative group (${Object.values(GROUP_NAME).join(', ').toLowerCase()}) divided by total open interest. Green above zero = net long. Price: daily closes, Yahoo Finance via FYNX (delayed). Positioning describes crowding, not a forecast.`));
  });

  Object.assign(X, {monthly, exState, breadthData, netPct}); // shared with tests and other plugins

  /* ================================================================================================= register */
  const reg = (k, code, title, page, desc, render, {tabbed = false, link} = {}) => {
    T.PANELS[k] = [code, title, page]; T.PANEL_DESC[k] = desc; T.RENDER[k] = render; if (tabbed) T.TABBED.add(k); if (page && link) T.LINK_LABEL[page] = link; X.group(k);
  };
  reg('mchart', 'CHARTS', 'Multi-chart', 'charts', 'Four markets of your choice with year-open and month-open lines · up to fifteen on the full page', renderCharts, {tabbed: true, link: 'All charts'});
  reg('tiles', 'TILES', 'Index tiles', null, 'Your markets as tiles: last, change and today’s line', renderTiles);
  reg('brd', 'BRDTH', 'Market breadth', 'breadth', 'Advancers vs decliners for all US stocks, S&P 500, Nasdaq-100, Dow; highs/lows; sectors; A/D line', renderBreadth, {tabbed: true, link: 'Breadth'});
  reg('seas', 'SEAS', 'Seasonality', 'seas', 'Monthly returns by year with the average month and how often it rose', renderSeas, {tabbed: true, link: 'Full'});
  reg('wclk', 'CLOCK', 'World exchange clocks', null, 'Local time at the world’s exchanges, open/closed with holidays, lunch breaks and countdowns', renderClocks);
  reg('cotg', 'FXCOT', 'Positioning grid', 'cotgrid', 'CFTC hedge fund net % of open interest, 3 years, for FX, indices, commodities, crypto', renderCotg, {tabbed: true, link: 'Grid'});
  if (PG) T.PAGE_NAMES.push('CHARTS', 'MCHART', 'BREADTH', 'BRDTH', 'SEAS', 'SEASONALITY', 'COTGRID', 'FXCOT');

  // Refresh: quotes move tiles and charts' headers; equity snapshots every 10 minutes.
  window.addEventListener('fynx:ticks', () => { if ($('b-tiles') && !tilesEdit) T.R('tiles'); });
  X.every(120000, () => T.R('tiles'), () => X.on('b-tiles') && !tilesEdit);
  X.every(600000, () => T.R('brd'), () => X.on('b-brd'));
  let resizeT = 0; addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => T.R('mchart', 'brd'), 300); });
});
