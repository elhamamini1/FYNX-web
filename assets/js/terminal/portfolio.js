/* FYNX Terminal plugin: chart workstation (compare + drawing tools), portfolio risk analytics and new listings.
 * Uses real daily price history only; every number is arithmetic on those prices. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  if (!PG) return;
  const {S, el, btn, svg, signed, tone, fmt, day, finite, rowButton, kv, store, shortOf, nameOf, quoteFor, digitsOf} = T;
  let shared=null;
  // Browser storage and older synced records can contain non-array values. Do not let one damaged
  // saved preference take down the chart or Portfolio desk; keep the original stored value intact.
  const read = (k, d) => {
    if (shared?.sync.uid) {
      if (k === 'portfolio') {
        const rows = shared.accountData('portfolios', 'terminal-default')?.holdings;
        return Array.isArray(rows) ? rows.filter(h => h && typeof h === 'object').map(h => ({symbol: h.symbol, qty: h.units})) : d;
      }
      const rows = shared.accountData('preferences')?.terminalDrawings?.[k];
      return Array.isArray(rows) ? rows : d;
    }
    try { const rows = JSON.parse(store.get(k) || 'null'); return Array.isArray(rows) ? rows : d; }
    catch { return d; }
  };
  const validDrawing = d => d && typeof d === 'object' &&
    ((d.type === 'h' && Number.isFinite(d.price)) ||
      (d.type === 'trend' && typeof d.a?.date === 'string' && typeof d.b?.date === 'string' &&
        Number.isFinite(d.a?.price) && Number.isFinite(d.b?.price)));
  const drawingList = key => read(key, []).filter(validDrawing);
  const write = (k,v) => {
    if(shared?.sync.uid){if(!shared.sync.ready){T.say('Load your account before saving.');return;}const previous=shared.accountData('portfolios','terminal-default')||{};const work=k==='portfolio'?shared.save('portfolios','terminal-default',{kind:'manual',id:'terminal-default',name:previous.name||'Terminal portfolio',cash:previous.cash||0,currency:'USD',holdings:v.map(h=>{const old=(previous.holdings||[]).find(p=>p.symbol===h.symbol);return {...old,id:old?.id||crypto.randomUUID(),symbol:h.symbol,units:h.qty,averageCost:old?.averageCost??null,currency:old?.currency||'USD'};})}):shared.save('preferences','default',{terminalDrawings:{[k]:v}});work.then(()=>T.say('Saved to your account.')).catch(e=>T.say(e.message));return;}
    store.set(k,JSON.stringify(v));
  };
  import('/assets/js/account-sync.js?v=20261210-sync-quota-1').then(api=>{shared=api;api.subscribe(()=>{PG.rerender();});}).catch(()=>{});

  /* ===== CHART: candles, volume, compare, drawings ====================================== */
  const RANGES = [[21, '1M'], [63, '3M'], [126, '6M'], [252, '1Y'], [504, '2Y'], [1260, '5Y']];
  function priceChart(host, rows, sym, {drawKey, tool, onMeasure}) {
    // Phones get a narrower drawing box so the chart is about twice as tall (300x120 -> 300x206 on iPhone SE).
    const narrow = (host.clientWidth || innerWidth) < 700;
    const W = narrow ? 640 : 1100, H = 440, VH = 70, L = 8, R = 70, T0 = 10, B = 24, dg = digitsOf(sym);
    const hasOHLC = rows.every(r => finite(r.open) && finite(r.high) && finite(r.low));
    const hi = Math.max(...rows.map(r => hasOHLC ? r.high : r.close)), lo = Math.min(...rows.map(r => hasOHLC ? r.low : r.close)), pad = (hi - lo) * 0.06 || hi * 0.01;
    const pH = H - VH - B - T0, n = rows.length, step = (W - L - R) / n;
    const x = i => L + (i + 0.5) * step, y = v => T0 + (hi + pad - v) / (hi - lo + 2 * pad) * pH, inv = py => hi + pad - (py - T0) / pH * (hi - lo + 2 * pad), ix = px => Math.max(0, Math.min(n - 1, Math.round((px - L) / step - 0.5)));
    const c = svg('svg', {viewBox: `0 0 ${W} ${H}`, class: 'fx-chart pg-pchart', role: 'img', 'aria-label': `${nameOf(sym)} ${n} daily bars from ${fmt(rows[0].close, dg)} to ${fmt(rows.at(-1).close, dg)}`});
    for (let k = 0; k <= 5; k++) { const v = lo - pad + (hi - lo + 2 * pad) * k / 5; c.append(svg('line', {x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'g'})); const t = svg('text', {x: W - R + 6, y: y(v) + 4, class: 'a'}); t.textContent = fmt(v, dg); c.append(t); }
    const maxV = Math.max(...rows.map(r => r.volume || 0));
    rows.forEach((r, i) => {
      const up = r.close >= (hasOHLC ? r.open : rows[i - 1]?.close ?? r.close), col = up ? '#3ecf8e' : '#ff6b5f';
      if (maxV > 0 && r.volume) { const vh = r.volume / maxV * (VH - 8); c.append(svg('rect', {x: x(i) - step * 0.35, width: Math.max(1, step * 0.7), y: H - B - vh, height: vh, fill: col, 'fill-opacity': 0.35})); }
      if (hasOHLC && step >= 2.2) { c.append(svg('line', {x1: x(i), x2: x(i), y1: y(r.high), y2: y(r.low), stroke: col, 'stroke-width': 1})); const top = y(Math.max(r.open, r.close)), h = Math.max(1, Math.abs(y(r.open) - y(r.close))); c.append(svg('rect', {x: x(i) - step * 0.33, width: Math.max(1, step * 0.66), y: top, height: h, fill: col})); }
    });
    if (!hasOHLC || step < 2.2) c.append(svg('polyline', {points: rows.map((r, i) => `${x(i).toFixed(1)},${y(r.close).toFixed(1)}`).join(' '), fill: 'none', stroke: '#e7ece9', 'stroke-width': 1.5}));
    [0, Math.floor(n / 3), Math.floor(2 * n / 3), n - 1].forEach((i, k) => { const t = svg('text', {x: x(i), y: H - 6, class: 'a', 'text-anchor': k === 0 ? 'start' : k === 3 ? 'end' : 'middle'}); t.textContent = day(rows[i].date.slice(0, 10)); c.append(t); });
    // drawings
    const layer = svg('g'); c.append(layer);
    const idxOf = date => { const d = date.slice(0, 10); let j = rows.findIndex(r => r.date.slice(0, 10) >= d); return j < 0 ? n - 1 : j; };
    const draw = () => {
      layer.replaceChildren();
      for (const [k, d] of drawingList(drawKey).entries()) {
        if (d.type === 'h') { if (d.price < lo - pad || d.price > hi + pad) continue; layer.append(svg('line', {x1: L, x2: W - R, y1: y(d.price), y2: y(d.price), stroke: '#ffb000', 'stroke-width': 1.3, 'stroke-dasharray': '6 4'})); const t = svg('text', {x: W - R + 6, y: y(d.price) - 3, fill: '#ffb000', 'font-size': 10, 'font-family': 'IBM Plex Mono, monospace'}); t.textContent = fmt(d.price, dg); layer.append(t); }
        if (d.type === 'trend') { const i1 = idxOf(d.a.date), i2 = idxOf(d.b.date); if (i1 === i2) continue; const slope = (d.b.price - d.a.price) / (i2 - i1), ext = n - 1; layer.append(svg('line', {x1: x(i1), y1: y(d.a.price), x2: x(ext), y2: y(d.a.price + slope * (ext - i1)), stroke: '#5b8def', 'stroke-width': 1.6})); layer.append(svg('circle', {cx: x(i1), cy: y(d.a.price), r: 3, fill: '#5b8def'}), svg('circle', {cx: x(i2), cy: y(d.b.price), r: 3, fill: '#5b8def'})); }
        void k;
      }
    };
    draw();
    const cross = svg('line', {class: 'cx', y1: T0, y2: H - B, x1: -10, x2: -10}), hl = svg('line', {class: 'cx', x1: L, x2: W - R, y1: -10, y2: -10}), temp = svg('line', {stroke: '#c4a1ff', 'stroke-width': 1.5, 'stroke-dasharray': '4 3', x1: -10, x2: -10, y1: -10, y2: -10});
    c.append(cross, hl, temp);
    const touch = matchMedia('(pointer:coarse)').matches;
    const read0 = el('p', 'fx-readout', touch ? 'Tap or drag on the chart for values · pick a tool above to draw' : 'Hover for values · pick a tool above to draw');
    let start = null;
    const pt = e => {
      // The SVG can letterbox inside its CSS box at wide sizes; map through the actual viewBox transform.
      const matrix = c.getScreenCTM();
      if (!matrix) return null;
      const point = c.createSVGPoint();
      point.x = e.clientX; point.y = e.clientY;
      const {x: px, y: py} = point.matrixTransform(matrix.inverse());
      return Number.isFinite(px) && Number.isFinite(py) ? {px, py} : null;
    };
    // Volume, axis labels and captured pointers outside the plot do not
    // represent valid prices for drawing or measuring.
    const inPlot = p => p && p.px >= L && p.px <= W - R && p.py >= T0 && p.py <= T0 + pH;
    const reset = () => { start = null; ['x1', 'x2', 'y1', 'y2'].forEach(a => temp.setAttribute(a, -10)); };
    c.addEventListener('pointermove', e => {
      const p = pt(e); if (!p) return;
      const {px, py} = p, i = ix(px), r = rows[i];
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); hl.setAttribute('y1', py); hl.setAttribute('y2', py);
      read0.textContent = `${r.date.slice(0, 10)} · ${hasOHLC ? `O ${fmt(r.open, dg)} H ${fmt(r.high, dg)} L ${fmt(r.low, dg)} ` : ''}C ${fmt(r.close, dg)}${r.volume ? ` · Vol ${r.volume.toLocaleString()}` : ''} · cursor ${fmt(inv(py), dg)}`;
      if (start && e.pointerId === start.pointerId && inPlot(p)) { temp.setAttribute('x2', px); temp.setAttribute('y2', py); if (tool() === 'measure') { const p0 = start.price, p1 = inv(py); onMeasure(`${fmt(p0, dg)} → ${fmt(p1, dg)}: ${signed((p1 / p0 - 1) * 100, 2, '%')} over ${Math.abs(i - start.i)} sessions`); } }
    });
    c.addEventListener('pointerdown', e => {
      if (e.button !== 0 || e.isPrimary === false) return;
      const t = tool();
      // Pointer mode: a tap on a phone has no hover, so show that bar's values on press (and while dragging).
      if (t === 'none') { if (e.pointerType !== 'mouse') { c.dispatchEvent(new PointerEvent('pointermove', {clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType})); c.setPointerCapture?.(e.pointerId); } return; }
      const p = pt(e); if (!inPlot(p)) return;
      const {px, py} = p, i = ix(px), price = inv(py);
      if (t === 'h') { const list = drawingList(drawKey); list.push({type: 'h', price}); write(drawKey, list); draw(); return; }
      start = {i, price, date: rows[i].date, pointerId: e.pointerId}; temp.setAttribute('x1', x(i)); temp.setAttribute('y1', y(price)); temp.setAttribute('x2', x(i)); temp.setAttribute('y2', y(price)); c.setPointerCapture?.(e.pointerId);
    });
    c.addEventListener('pointerup', e => {
      if (!start || e.pointerId !== start.pointerId) return;
      const p = pt(e); if (!inPlot(p)) { reset(); return; }
      const {px, py} = p, i = ix(px), price = inv(py), t = tool();
      if (t === 'trend' && i !== start.i) { const list = drawingList(drawKey); list.push({type: 'trend', a: {date: start.date, price: start.price}, b: {date: rows[i].date, price}}); write(drawKey, list); draw(); }
      reset();
    });
    // iOS can cancel a touch (incoming call, system gesture); drop the half-drawn line instead of leaving it stuck.
    const cancel = e => { if (start?.pointerId === e.pointerId) reset(); };
    c.addEventListener('pointercancel', cancel);
    c.addEventListener('lostpointercapture', cancel);
    host.append(c, read0);
    return {redraw: draw};
  }
  PG.add('chart', 'Chart', async (host, sym, alive) => {
    sym = sym || S.sym?.symbol || S.focus;
    let range = 252, mode = 'price', tool = 'none';
    const cmpKey = 'cmp-list', drawKey = 'draw-' + sym;
    PG.setHead('GP', `${shortOf(sym)} · ${nameOf(sym)}`, 'Candles, volume, comparison and drawing tools · daily bars');
    const bar = el('div', 'pg-toolbar'), box = el('div', 'pg-chart'), info = el('p', 'pg-note'), msg = el('p', 'pg-measure', '');
    // Keep the current chart in the history stack. Closing it first queues a Back that would close the new chart.
    host.append(PG.chips([btn(`Load every box for ${shortOf(sym)} ▸`, 'fx-chip fx-chip-link pg-primary', () => T.setSymbol({symbol: sym})), PG.go('Security page', 'des', sym), btn('Change market ▸', 'fx-chip fx-chip-link', () => T.openFinder({title: 'Chart a market', onPick: m => T.openPage('chart', m.symbol)}))]), bar, msg, box, info);
    const updateSessions = T.chartResearch?.(host, alive, sym);
    const daily = T.dailyChartHistory || (ticker => T.symHistory(ticker, '5y'));
    const data = await daily(sym); if (!alive()) return;
    if (!data?.rows?.length) { box.append(el('p', 'fx-empty', 'Daily history is not available for this market.')); return; }
    const available = RANGES.filter(([n],i) => i === 0 || data.rows.length >= n);
    if (data.rows.length < range) range = available.at(-1)[0];
    const compareList = () => read(cmpKey, ['SPY']).filter(s => typeof s === 'string' && /^[A-Za-z0-9.\-=^&]{1,24}$/.test(s));
    const cmpList = () => compareList().filter(s => s !== sym).slice(0, 5);
    const chartControl = (control, key) => { control.dataset.chartControl = key; return control; };
    const chartTabs = (group, items, current, onPick) => {
      const tabs = PG.pageTabs(items, current, onPick);
      items.forEach(([key], i) => chartControl(tabs.children[i], group + ':' + key));
      return tabs;
    };
    const drawBar = () => {
      const active = bar.ownerDocument?.activeElement, key = active && bar.contains(active) ? active.dataset.chartControl : null;
      bar.replaceChildren(
        chartTabs('range', available, range, v => { range = v; drawBar(); render(); }),
        chartTabs('mode', [['price', 'Price'], ['compare', 'Compare %']], mode, v => { mode = v; drawBar(); render(); })
      );
      if (mode === 'price') {
        bar.append(chartTabs('tool', [['none', 'Pointer'], ['trend', 'Trend line'], ['h', 'Level'], ['measure', 'Measure']], tool, v => { tool = v; drawBar(); }),
          btn('Undo last', 'fx-chip', () => { const l = drawingList(drawKey); if (!l.length) { msg.textContent = 'No drawings to undo.'; return; } l.pop(); write(drawKey, l); render(); msg.textContent = 'Removed the last drawing.'; }),
          btn('Clear drawings', 'fx-chip', () => { write(drawKey, []); render(); }));
      } else {
        const c = el('div', 'fx-chips');
        cmpList().forEach(s => c.append(chartControl(btn(`${shortOf(s)} ✕`, 'fx-chip', () => { write(cmpKey, compareList().filter(x => x !== s)); drawBar(); render(); }, `Remove ${s}`), 'remove:' + s)));
        c.append(chartControl(btn('+ Add market', 'fx-chip fx-chip-link', () => T.openFinder({title: 'Compare with…', onPick: m => { const l = compareList(); if (!l.includes(m.symbol)) l.push(m.symbol); write(cmpKey, l.slice(-5)); drawBar(); render(); }})), 'add'));
        bar.append(c);
      }
      if (key) {
        const controls = [...bar.querySelectorAll('[data-chart-control]')];
        const next = controls.find(b => b.dataset.chartControl === key)
          || (key.startsWith('remove:') ? controls.find(b => b.dataset.chartControl === 'add') : null);
        next?.focus({preventScroll: true});
      }
    };
    let renderVersion = 0;
    const render = async () => {
      const version = ++renderVersion;
      box.replaceChildren(); msg.textContent = '';
      updateSessions?.(data.rows, range, mode);
      if (mode === 'price') {
        const rows = data.rows.slice(-range);
        priceChart(box, rows, sym, {drawKey, tool: () => tool, onMeasure: t => { msg.textContent = t; }});
        const first = rows[0].close, last = rows.at(-1).close, hi = Math.max(...rows.map(r => r.high ?? r.close)), lo = Math.min(...rows.map(r => r.low ?? r.close));
        info.textContent = `${data.source || 'Yahoo Finance'} · ${rows.length} sessions · ${rows[0].date} to ${rows.at(-1).date}${rows.length < range ? ' (partial history)' : ''} · change ${signed((last / first - 1) * 100, 2, '%')} · high ${fmt(hi, digitsOf(sym))} · low ${fmt(lo, digitsOf(sym))} · drawings follow your signed-in account`;
      } else {
        info.textContent = 'Loading comparison history…';
        const others = cmpList(), series = await Promise.all(others.map(daily));
        // A newer mode, range or comparison list owns this chart now.
        if (!alive() || version !== renderVersion) return;
        const omitted = [], lines = [{label: shortOf(sym), rows: data.rows.slice(-range)}];
        let sharedDates = new Set(lines[0].rows.map(r => r.date));
        series.forEach((d,i) => {
          const rows = d?.rows?.slice(-range) || [];
          const overlap = rows.map(r => r.date).filter(d => sharedDates.has(d));
          if (overlap.length < 3) { omitted.push(others[i]); return; }
          sharedDates = new Set(overlap);
          lines.push({label: shortOf(others[i]), rows});
        });
        if (sharedDates.size < 3) { info.textContent = 'Not enough daily prices to compare.'; return; }
        for (const line of lines) line.rows = line.rows.filter(r => sharedDates.has(r.date));
        box.append(T.compareChart(lines, (box.clientWidth || innerWidth) < 700 ? {W: 640, H: 440, sessions: range, scale: 2} : {W: 1100, H: 420, sessions: range}));
        info.textContent = 'Each line starts at 0% on the first common day. ' + sharedDates.size + ' shared sessions · ' +
          lines[0].rows[0].date + ' to ' + lines[0].rows.at(-1).date + ' · adjusted for dividends and splits where available.' +
          (omitted.length ? ' Insufficient matching dates for ' + omitted.join(', ') + '.' : '');
      }
    };
    drawBar(); render();
  });

  /* ===== PORTFOLIO ANALYTICS ================================================================ */
  const PKEY = 'portfolio';
  const holdings = () => read(PKEY, []).filter(h => h && typeof h === 'object' && typeof h.symbol === 'string' &&/^[A-Za-z0-9.\-=^&]{1,24}$/.test(h.symbol) && finite(h.qty) && h.qty > 0);
  // Edits go by symbol on the cleaned list, so a hidden (zero or invalid) entry can never shift rows.
  const editHoldings = fn => { const l = holdings(); fn(l); write(PKEY, l); };
  // Keep known quote units explicit; do not equate minor denominations such as GBp with GBP.
  const quoteUnit = value => typeof value === 'string' && value !== 'XXX' && (/^[A-Z]{3}$/.test(value) || value === 'GBp') ? value : null;
  const unavailable = 'Unavailable';
  const rounded = n => (Math.round(n) || 0).toLocaleString();
  const money = (n, unit) => finite(n) && unit ? (unit === 'USD' ? '$' : unit + ' ') + rounded(n) : unavailable;
  const dailyMoney = (n, unit) => finite(n) && unit ? signed(n, 0) + (unit === 'USD' ? '' : ' ' + unit) : unavailable;
  const usablePrice = q => finite(q?.price) && q.price > 0;
  function portfolioPreviousSession(symbol, q) {
    if (!usablePrice(q)) return null;
    const live = S.quotes?.[symbol] || S.quotes?.[T.EDGE_TO_FX?.[symbol]];
    if (!live) return finite(q.previousClose) && q.previousClose > 0 ? q.previousClose : null;
    // quoteFor() can combine a live price with a cached close. For the live feed
    // only use the reference implied by its own unrounded, previous-session change.
    if (live.price !== q.price || live.basis !== 'Previous session' || !finite(live.changePercent) || live.changePercent <= -100) return null;
    const reference = live.price / (1 + live.changePercent / 100);
    return finite(reference) && reference > 0 ? reference : null;
  }
  T.portfolioHoldings = holdings;
  // Replace every holding at once (Investor kit broker import). Same storage path as manual edits, so account sync applies.
  T.portfolioReplace = list => write(PKEY, list.filter(h => h && /^[A-Za-z0-9.\-=^&]{1,24}$/.test(h.symbol) && finite(h.qty) && h.qty > 0).map(h => ({symbol: h.symbol, qty: h.qty})));
  async function analyze() {
    const list = holdings(); if (!list.length) return null;
    const hist = await Promise.all(list.map(h => T.symHistory(h.symbol, '2y'))), bench = await T.symHistory('SPY', '2y');
    const histories = list.map((h, i) => ({...h, rows: hist[i]?.rows || [], currency: quoteUnit(hist[i]?.currency), name: hist[i]?.name || nameOf(h.symbol)}));
    const series = histories.filter(h => h.rows.length > 30);
    const excluded = histories.filter(h => h.rows.length <= 30).map(h => h.symbol);
    if (!series.length) return {empty: true, histories};
    const quotes = series.map(h => quoteFor(h.symbol));
    const currencies = [...new Set(series.map(h => h.currency).filter(Boolean))];
    const unknown = series.filter(h => !h.currency).map(h => h.symbol);
    const mismatches = series.filter((h, i) => h.currency && quotes[i]?.currency && quoteUnit(quotes[i].currency) !== h.currency).map(h => h.symbol);
    const issues = [];
    if (currencies.length > 1) issues.push(`Holdings use different quote currencies (${currencies.join(', ')}).`);
    if (unknown.length) issues.push(`Quote currency is unverified for ${unknown.join(', ')}.`);
    if (mismatches.length) issues.push(`Current quote and history currencies differ for ${mismatches.join(', ')}.`);
    const currencyIssue = issues.join(' '), currency = currencyIssue ? null : currencies[0];
    const common = {series, histories, excluded, currency, currencyIssue};
    if (!currency) return {...common, total: null, dayPL: null, weights: [], contrib: [], vols: [], hasRisk: false, days: 0};
    // Carry non-trading sessions forward only inside the date interval covered by every holding.
    // Never stretch an old history past its last observation just to make a portfolio series.
    const bounds = series.map(h => {
      const dates = h.rows.filter(r => finite(r.close) && r.close > 0).map(r => r.date.slice(0, 10)).sort();
      return [dates[0], dates.at(-1)];
    });
    const start = bounds.map(b => b[0]).sort().at(-1), end = bounds.map(b => b[1]).sort()[0];
    const dates = bounds.every(([lo, hi]) => lo && hi) && start <= end
      ? [...new Set(series.flatMap(h => h.rows.map(r => r.date.slice(0, 10))))].filter(d => d >= start && d <= end).sort().slice(-253)
      : [];
    const priceAt = series.map(h => {
      const valid = h.rows.filter(r => finite(r.close) && r.close > 0);
      const m = new Map(valid.map(r => [r.date.slice(0, 10), r.close]));
      let last = valid.findLast(r => r.date.slice(0, 10) < dates[0])?.close ?? null;
      return dates.map(d => (last = m.get(d) ?? last));
    });
    const idx = dates.map((_, j) => j).filter(j => priceAt.every(p => finite(p[j])));
    const value = idx.map(j => series.reduce((s, h, i) => s + h.qty * priceAt[i][j], 0));
    const pr = [], hr = series.map(() => []);
    for (let k = 1; k < idx.length; k++) { pr.push(value[k] / value[k - 1] - 1); series.forEach((h, i) => hr[i].push(priceAt[i][idx[k]] / priceAt[i][idx[k - 1]] - 1)); }
    const sharedObservations = series.every(h => new Set(h.rows.filter(r => {
      const d = r.date.slice(0, 10);
      return d >= dates[0] && d <= dates.at(-1) && finite(r.close) && r.close > 0;
    }).map(r => r.date.slice(0, 10))).size >= 31);
    const hasRisk = sharedObservations && pr.length >= 30 && pr.every(finite) && hr.every(r => r.every(finite));
    const mean = a => a.reduce((s, v) => s + v, 0) / a.length, cov = (a, b) => { const ma = mean(a), mb = mean(b); return a.reduce((s, v, i) => s + (v - ma) * (b[i] - mb), 0) / (a.length - 1); };
    const vp = hasRisk ? cov(pr, pr) : NaN, sdp = Math.sqrt(vp);
    const last = series.map((h, i) => usablePrice(quotes[i]) ? quotes[i].price : h.rows.findLast(r => finite(r.close) && r.close > 0)?.close);
    const total = series.reduce((s, h, i) => s + h.qty * last[i], 0), weights = series.map((h, i) => h.qty * last[i] / total);
    const dayLegs = quotes.map((q, i) => {
      const reference = portfolioPreviousSession(series[i].symbol, q);
      if (reference === null) return null;
      const value = series[i].qty * (q.price - reference);
      return finite(value) ? value : null;
    });
    const dayPL = dayLegs.every(finite) ? dayLegs.reduce((s, v) => s + v, 0) : null;
    const bmap = new Map((bench?.rows || []).map(r => [r.date.slice(0, 10), r.close])), br = [];
    for (let k = 1; k < idx.length; k++) { const a = bmap.get(dates[idx[k - 1]]), b = bmap.get(dates[idx[k]]); br.push(finite(a) && finite(b) ? b / a - 1 : null); }
    const pairs = pr.map((v, k) => [v, br[k]]).filter(p => finite(p[1])), beta = currency === 'USD' && hasRisk && pairs.length > 30 ? cov(pairs.map(p => p[0]), pairs.map(p => p[1])) / cov(pairs.map(p => p[1]), pairs.map(p => p[1])) : null;
    let peak = -Infinity, mdd = 0; value.forEach(v => { peak = Math.max(peak, v); mdd = Math.min(mdd, v / peak - 1); });
    const sorted = [...pr].sort((a, b) => a - b), var95 = -sorted[Math.floor(sorted.length * 0.05)];
    const vols = hr.map(r => hasRisk ? Math.sqrt(cov(r, r)) : NaN), divRatio = weights.reduce((s, w, i) => s + w * vols[i], 0) / sdp;
    // These are fixed quantities. Each day's return contribution uses the prior day's
    // portfolio value, so the contributions sum to that day's return even as weights drift.
    const contrib = series.map((holding, i) => {
      if (!(vp > 0)) return NaN;
      const daily = pr.map((_, k) => holding.qty * (priceAt[i][idx[k+1]] - priceAt[i][idx[k]]) / value[k]);
      return cov(daily, pr) / vp * 100;
    });
    const corr = hr.map((a, i) => hr.map((b, j) => vols[i] > 0 && vols[j] > 0 ? cov(a, b) / (vols[i] * vols[j]) : NaN));
    return {...common, weights, last, total, dayPL, hasRisk, vol: sdp * Math.sqrt(252) * 100, beta, mdd: mdd * 100, var95: var95 * 100, varAmount: var95 * total, divRatio, effN: 1 / weights.reduce((s, w) => s + w * w, 0), contrib, corr, vols: vols.map(v => v * Math.sqrt(252) * 100),
      ret: (value.at(-1) / value[0] - 1) * 100, curve: idx.map((j, k) => ({date: dates[j], close: value[k]})), bench: bench?.rows || [], days: pr.length,
      // Each holding's profit or loss as % of the portfolio's starting value (one shared deposit, so they add up).
      pl: {dates: idx.map(j => dates[j]), lines: series.map((h, i) => idx.map(j => h.qty * (priceAt[i][j] - priceAt[i][idx[0]]) / value[0] * 100))}};
  }
  /* Tick highlighting: portfolio value and today's P/L are recomputed from live prices, so they are observed when
     drawn (FynxTick.observe flashes them only right after a real price batch, never on a plain redraw). */
  const TK = window.FynxTick || null;
  const portValue = a => finite(a.total) ? Math.round(a.total) : null;
  let tickUnit;
  const portTicks = a => {
    if (!TK) return;
    const options = {digits: 0, silent: tickUnit !== a.currency};
    tickUnit = a.currency;
    if (finite(a.total)) TK.observe('port:value', portValue(a), options);
    if (finite(a.dayPL)) TK.observe('port:day', Math.round(a.dayPL), options);
  };
  const tickCard = (b, t) => TK && t ? TK.mark(b, t.key, t.value) : b;
  /* Coverage snapshot. Labels (VALUE vs COVERED VALUE), the coverage note, risk figures and amounts must all come from
     the same analysis. Each rendered view records which holdings it covers; a live tick may only patch amounts in a
     view whose coverage still matches, otherwise the whole view is redrawn (or marked out of date). */
  const coverageKey = a => !a || a.empty ? 'none' : a.series.map(h => `${h.symbol}:${h.qty}`).join('|') + '/' + a.excluded.join(',') + '/' + a.hasRisk + '/' + (a.currency || a.currencyIssue);
  const markView = (node, view, a) => { node.dataset.portView = view; node.dataset.portCoverage = coverageKey(a); };
  const unmarkView = node => { delete node.dataset.portView; delete node.dataset.portCoverage; };
  const coverageNote = a => a.excluded.length
    ? `Partial coverage: ${a.currencyIssue ? 'daily price history is available for' : 'risk and value use'} ${a.series.length} of ${a.series.length + a.excluded.length} holdings. Not included (insufficient daily history): ${a.excluded.join(', ')}.`
    : '';
  const dayNote = 'Day change needs a verified previous-session reference for every covered holding. Rolling 24-hour changes are not combined with session closes.';
  function dayNoteElement(a, make) {
    const note = make(dayNote);
    note.dataset.portDayNote = '';
    note.hidden = !a.currency || finite(a.dayPL);
    return note;
  }
  const historyNote = 'Not enough shared price history to measure risk (at least 31 price dates per holding in the shared period).';
  const metric = (n, digits, suffix = '') => finite(n) ? n.toFixed(digits) + suffix : unavailable;
  const portCards = a => [
    [a.excluded.length ? 'COVERED VALUE' : 'VALUE', money(a.total, a.currency), '', '', {key: 'port:value', value: portValue(a)}],
    [a.excluded.length ? 'COVERED TODAY' : 'TODAY', dailyMoney(a.dayPL, a.currency), finite(a.dayPL) ? tone(a.dayPL) : '', '', {key: 'port:day', value: finite(a.dayPL) ? Math.round(a.dayPL) : null}],
    [a.days >= 252 ? '1Y RETURN' : 'PERIOD RETURN', a.hasRisk && finite(a.ret) ? signed(a.ret, 1, '%') : unavailable, a.hasRisk && finite(a.ret) ? tone(a.ret) : ''],
    ['VOLATILITY', metric(a.vol, 1, '% / yr')], ['BETA vs SPY', metric(a.beta, 2)],
    ['MAX DRAWDOWN', a.hasRisk ? metric(a.mdd, 1, '%') : unavailable, a.hasRisk ? 'fx-down' : ''],
    ['1-DAY VaR 95%', a.hasRisk && finite(a.varAmount) ? `${money(a.varAmount, a.currency)} (${a.var95.toFixed(2)}%)` : unavailable],
    ['DIVERSIFICATION', finite(a.divRatio) && finite(a.effN) ? `${a.divRatio.toFixed(2)}× · ${a.effN.toFixed(1)} effective` : unavailable],
  ];
  /* --- Portfolio drawdown: holdings on one shared deposit ---------------------------------------------------------
   * Top: each holding's P/L as % of the starting portfolio value. Middle: the portfolio total (the sum). Bottom:
   * underwater — percentage points of the deposit each line sits below its own running peak. From real daily
   * closes over the last year at today's quantities; nothing is simulated. */
  const PAL = ['#7ee2a8', '#8fb5ff', '#ff8fab', '#ffd166', '#c4a1ff', '#5ce1e6', '#ff9f68', '#a3e635', '#f472b6', '#60a5fa', '#fca5a5', '#fde68a'];
  const underwater = line => { let peak = -Infinity; return line.map(v => { peak = Math.max(peak, v); return v - peak; }); };
  function ddChart(lines, dates, {W = 1200, H = 260, unit = '% of deposit', fill = false, zero = true, aria = ''} = {}) {
    const L = 8, R = 92, Tp = 10, B = 24, all = lines.flatMap(l => l.v).filter(finite), lo0 = Math.min(0, ...all), hi0 = Math.max(0, ...all), span = hi0 - lo0 || 1;
    const step = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 500].find(x => span / x <= 5) || 1000, lo = Math.floor(lo0 / step) * step, hi = Math.ceil(hi0 / step) * step;
    const x = i => L + i * (W - L - R) / Math.max(1, dates.length - 1), y = v => Tp + (hi - v) / (hi - lo || 1) * (H - Tp - B);
    const c = svg('svg', {viewBox: `0 0 ${W} ${H}`, class: 'fx-chart pf-dd', role: 'img', 'aria-label': aria});
    for (let v = lo; v <= hi + 1e-9; v += step) { c.append(svg('line', {x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'g'})); const t = svg('text', {x: W - R + 8, y: y(v) + 4, class: 'a'}); t.textContent = v.toFixed(2) + '%'; c.append(t); }
    const ut = svg('text', {x: W - 10, y: H / 2, class: 'a', transform: `rotate(90 ${W - 10} ${H / 2})`, 'text-anchor': 'middle'}); ut.textContent = unit; c.append(ut);
    if (zero) c.append(svg('line', {x1: L, x2: W - R, y1: y(0), y2: y(0), stroke: '#55605b', 'stroke-dasharray': '4 4'}));
    let lastM = ''; dates.forEach((d, i) => { const m = d.slice(0, 7); if (m !== lastM) { lastM = m; if (i > 3 && i < dates.length - 8 && Number(d.slice(5, 7)) % 2 === 1) { const t = svg('text', {x: x(i), y: H - 6, class: 'a', 'text-anchor': 'middle'}); t.textContent = new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', year: '2-digit', timeZone: 'UTC'}); c.append(t); } } });
    for (const l of lines) {
      const pts = l.v.map((v, i) => finite(v) ? `${x(i).toFixed(1)},${y(v).toFixed(1)}` : null).filter(Boolean).join(' ');
      if (fill) c.append(svg('polygon', {points: `${x(0)},${y(0)} ${pts} ${x(l.v.length - 1)},${y(0)}`, fill: 'rgba(255,255,255,.05)'}));
      c.append(svg('polyline', {points: pts, fill: 'none', stroke: l.color, 'stroke-width': l.width || 1.2, 'stroke-linejoin': 'round', opacity: l.width ? 1 : 0.9}));
    }
    return c;
  }
  function drawdownSection(a) {
    const sec = PG.section('Portfolio drawdown'), dates = a.pl.dates, n = a.series.length;
    const lines = a.series.map((h, i) => ({label: shortOf(h.symbol), color: PAL[i % PAL.length], v: a.pl.lines[i]}));
    const total = dates.map((_, k) => lines.reduce((s, l) => s + (finite(l.v[k]) ? l.v[k] : 0), 0)), uwTotal = underwater(total);
    const uw = lines.map(l => ({...l, v: underwater(l.v), worst: Math.min(...underwater(l.v))}));
    const worstLine = uw.reduce((w, l) => l.worst < w.worst ? l : w, uw[0]), worstTotal = Math.min(...uwTotal);
    const legend = el('div', 'pf-legend');
    lines.forEach((l, i) => { const s = el('span'), sw = el('i'); sw.style.background = l.color; s.append(sw, el('b', '', l.label), el('small', tone(l.v.at(-1)), `${signed(l.v.at(-1), 2, ' pp')} · worst ${uw[i].worst.toFixed(2)} pp`)); legend.append(s); });
    sec.append(el('p', 'pg-note', `${n} holding${n === 1 ? '' : 's'} on one shared deposit (the portfolio's value ${dates[0]}) · each line is that holding's profit or loss as % of the deposit · today's quantities held through the year.`), legend);
    sec.append(ddChart(lines, dates, {aria: 'Each holding: profit or loss as percent of the starting portfolio value'}));
    const t1 = el('div', 'pf-ddhead'); t1.append(el('b', '', a.excluded.length ? 'Covered holdings total' : 'Portfolio total'), el('span', tone(total.at(-1)), `${signed(total.at(-1), 2, '%')} of deposit`)); sec.append(t1, el('p', 'pg-note', 'additive on one shared deposit · own scale'));
    sec.append(ddChart([{label: 'Total', color: '#ffffff', width: 2, v: total}], dates, {H: 230, fill: true, aria: 'Portfolio total as percent of the starting value'}));
    const t2 = el('div', 'pf-ddhead'); t2.append(el('b', '', 'Underwater'), el('span', 'fx-down', `worst ${worstTotal.toFixed(1)} pp of deposit`)); sec.append(t2);
    sec.append(el('p', 'pg-note', `points of the deposit below the running peak · portfolio total in white · worst single holding ${worstLine.label} ${worstLine.worst.toFixed(1)} pp`));
    sec.append(ddChart([...uw, {label: 'Total', color: '#ffffff', width: 1.6, v: uwTotal}], dates, {H: 240, unit: 'pp below peak', aria: 'Underwater: percentage points below the running peak'}));
    return sec;
  }

  T.PANELS.port = ['PORT', 'Portfolio risk', 'port'];
  T.PANEL_DESC.port = 'Your holdings: value, P/L, volatility, beta, VaR';
  let panelRun = 0;
  T.RENDER.port = async () => {
    const run = ++panelRun, host = T.panel('port'); unmarkView(host);
    if (!holdings().length) { host.append(el('p', 'fx-empty', 'Add your holdings to see value, risk and diversification from real prices.')); host.append(btn('Set up portfolio ▸', 'fx-chip fx-chip-link pg-primary', () => T.openPage('port'))); return; }
    host.append(el('p', 'fx-empty', 'Analyzing…'));
    // An older, slower analysis must never replace a newer one (refreshes can resolve out of order).
    const a = await analyze(); if (!host.isConnected || run !== panelRun) return; host.replaceChildren();
    markView(host, 'panel', a);
    if (!a || a.empty) return host.append(el('p', 'fx-empty', 'Price history is not available for these holdings.'));
    portTicks(a);
    if (a.excluded.length) host.append(el('p', 'pg-note', coverageNote(a)));
    host.append(dayNoteElement(a, t => el('p', 'pg-note', t)));
    if (a.currencyIssue) host.append(el('p', 'pg-note', a.currencyIssue + ' Combined figures need one verified quote currency.'));
    else if (!a.hasRisk) host.append(el('p', 'pg-note', historyNote));
    const out = el('div', 'fx-calcout'); portCards(a).slice(0, 6).forEach(([k, v, cls, , t]) => { const d = el('div'); d.append(el('span', '', k), tickCard(el('b', cls || '', v), t)); out.append(d); }); host.append(out);
    a.series.map((h, i) => ({h, w: a.weights[i], c: a.contrib[i]})).sort((x, y) => y.w - x.w).slice(0, 6).forEach(({h, w, c}) => { const r = el('div', 'fx-row fx-c3'); r.append(el('b', '', shortOf(h.symbol)), el('span', 'fx-num', metric(w * 100, 1, '% wt')), el('span', 'fx-num fx-dim', metric(c, 0, '% risk'))); host.append(r); });
    host.append(btn('Full analysis ▸', 'fx-chip fx-chip-link', () => T.openPage('port')));
  };
  T.EXTRA_GROUPS.push(['Portfolio & charts', ['port', 'cmp']]);
  // New prices arrived: when coverage is unchanged, update the value and today's P/L in place (no redraw, no layout
  // change) and flash them by their own direction. If new prices changed which holdings are covered (or left none),
  // redraw that view instead so labels, coverage note, risk and amounts stay one snapshot. Runs only while a view is shown.
  let tickRun = 0;
  const updateHoldingQuotes = new WeakMap();
  const liveViews = () => [...document.querySelectorAll('[data-port-coverage]')].filter(v => v.isConnected !== false);
  if (TK && typeof window.addEventListener === 'function') window.addEventListener('fynx:ticks', async () => {
    if (!liveViews().length) return;
    const run = ++tickRun;
    const a = holdings().length ? await analyze() : null;
    // A newer price batch started its own analysis; only the latest one may touch the screen.
    if (run !== tickRun) return;
    const key = coverageKey(a), views = liveViews(), stale = views.filter(v => v.dataset.portCoverage !== key);
    const stalePanel = stale.some(v => v.dataset.portView === 'panel'), stalePage = stale.find(v => v.dataset.portView === 'page');
    stale.forEach(unmarkView);
    if (stalePanel) { try { const r = T.RENDER.port(); r?.catch?.(e => T.report?.('render-port', e)); } catch (e) { T.report?.('render-port', e); } }
    if (stalePage) {
      // Do not pull the page out from under someone editing a quantity: say the figures are out of date instead.
      const pageHost = stalePage.closest?.('#fx-page'), active = document.activeElement;
      if (pageHost && active && active !== document.body && pageHost.contains(active)) {
        stalePage.replaceChildren(el('p', 'pg-note', 'Holdings coverage changed with new prices. These figures are out of date.'), btn('Refresh analysis', 'fx-chip fx-chip-link pg-primary', () => PG.refresh?.('port')));
      } else PG.refresh?.('port');
    }
    const current = views.filter(v => !stale.includes(v));
    current.forEach(v => updateHoldingQuotes.get(v)?.(a?.histories || []));
    if (!a || a.empty) return;
    const amounts = [['port:value', portValue(a), money(a.total, a.currency), '']];
    const hasDay = finite(a.dayPL);
    amounts.push(['port:day', hasDay ? Math.round(a.dayPL) : null, dailyMoney(a.dayPL, a.currency), hasDay ? tone(a.dayPL) : '']);
    // Keep existing controls and the holdings editor in place when only previous-close availability changes.
    current.forEach(v => v.querySelectorAll('[data-port-day-note]').forEach(n => { n.hidden = !a.currency || hasDay; }));
    for (const [k, value, text, cls] of amounts) {
      const cells = current.flatMap(v => [...v.querySelectorAll(`[data-tick="${k}"]`)]);
      const dir = finite(value) ? TK.ingest(k, value, {digits: 0, silent: !cells.some(b => b.dataset.tickV !== undefined)}) : '';
      cells.forEach(b => {
        const hadValue = b.dataset.tickV !== undefined;
        if (b.textContent !== text) b.textContent = text;
        b.classList.remove('fx-up', 'fx-down', 'fx-flat');
        if (cls) b.classList.add(cls);
        if (finite(value)) b.dataset.tickV = String(value); else delete b.dataset.tickV;
        if (dir && hadValue) TK.flash(b, dir);
      });
    }
  });
  PG.add('port', 'Portfolio', async (host, arg, alive) => {
    PG.setHead('PORT', 'Portfolio analytics', 'Portfolio value and risk from available quotes and up to a year of daily prices · shared with your signed-in devices');
    const ed = PG.section('Holdings'), tb = el('table', 'fx-table pg-table'), h = el('tr'); ['SYMBOL', 'NAME', 'QUANTITY', 'PRICE', 'VALUE', 'DAY', ''].forEach(x => h.append(el('th', '', x))); tb.append(h);
    const quoteCells = [], positions = holdings();
    for (const x of positions) {
      const tr = el('tr'), qty = el('input'); qty.type = 'number'; qty.min = '0'; qty.step = 'any'; qty.value = x.qty; qty.className = 'pg-qty'; qty.setAttribute('aria-label', `Quantity of ${x.symbol}`);
      qty.addEventListener('change', () => { const n = Number(qty.value); if (!(qty.value !== '' && finite(n) && n > 0)) { qty.value = x.qty; T.say('Quantity must be above 0. Use ✕ to remove a holding.'); return; } editHoldings(l => { const h = l.find(y => y.symbol === x.symbol); if (h) h.qty = n; }); PG.rerender(); });
      const td = el('td'); td.append(qty);
      const px = el('td', 'fx-num'), val = el('td', 'fx-num'), change = el('td', 'fx-num');
      quoteCells.push(({currency} = {}) => {
        const q = quoteFor(x.symbol), unit = q?.currency ? quoteUnit(q.currency) : currency;
        const hasQuote = usablePrice(q), hasChange = finite(q?.changePercent);
        px.textContent = hasQuote ? fmt(q.price, digitsOf(x.symbol)) + (unit ? ' ' + unit : '') : unavailable;
        val.textContent = hasQuote ? money(q.price * x.qty, unit) : unavailable;
        change.textContent = hasChange ? signed(q.changePercent, 2, '%') : unavailable;
        change.classList?.remove('fx-up', 'fx-down', 'fx-flat');
        const cls = tone(q?.changePercent); if (cls) change.classList?.add(cls);
        if (hasQuote) tickCard(px, {key: 'px:' + x.symbol, value: q.price});
        else { delete px.dataset.tick; delete px.dataset.tickV; }
        if (hasQuote && unit) tickCard(val, {key: 'px:' + x.symbol});
        else { delete val.dataset.tick; delete val.dataset.tickV; }
        if (hasChange) tickCard(change, {key: 'chg:' + x.symbol, value: q.changePercent});
        else { delete change.dataset.tick; delete change.dataset.tickV; }
      });
      quoteCells.at(-1)();
      tr.append(el('th', '', x.symbol), el('td', 'pg-name', nameOf(x.symbol)), td, px, val, change);
      const rm = el('td'); rm.append(btn('✕', 'fx-chip', () => { editHoldings(l => { const k = l.findIndex(y => y.symbol === x.symbol); if (k >= 0) l.splice(k, 1); }); PG.rerender(); }, `Remove ${x.symbol}`)); tr.append(rm); tb.append(tr);
    }
    const w = el('div', 'pg-scroll'); w.append(tb); ed.append(w);
    let importing = false;
    const importMarkets = btn('Import journal markets', 'fx-chip fx-chip-link', async () => {
      if (importing) return;
      const tr = S.journal?.trades || [];
      const syms = [...new Set(tr.map(x => String(x.symbol || '').toUpperCase().replace('/', '')).filter(Boolean))].slice(0, 15);
      if (!syms.length) { T.say(S.journal?.status === 'ready' ? 'No journal markets found.' : 'Sign in to import your journal.'); return; }
      const uid = shared?.sync.uid;
      const l = holdings(), original = JSON.stringify(l), originalCount = l.length;
      // A price request can outlive the holdings editor or the current account.
      const current = () => alive() && host.isConnected && !host.closest('#fx-page')?.hidden && shared?.sync.uid === uid;
      importing = true;
      importMarkets.setAttribute('aria-disabled', 'true');
      try {
        for (const s of syms) {
          const id = T.resolve(s) || s, sym = T.EDGE_TO_FX?.[id] || id;
          if (l.some(x => x.symbol === sym)) continue;
          const d = await T.symHistory(sym, '1y');
          if (!current()) return;
          const px = d?.rows?.at(-1)?.close;
          if (!finite(px) || px <= 0) continue;
          const qty = Math.round(10000 / px * 10000) / 10000;
          if (finite(qty)) l.push({symbol: sym, qty: Math.max(0.0001, qty)});
        }
        if (!current() || JSON.stringify(holdings()) !== original) return;
        if (l.length === originalCount) { T.say('No new journal markets with usable prices to import.'); return; }
        write(PKEY, l);
        PG.rerender();
      } finally {
        importing = false;
        importMarkets.removeAttribute('aria-disabled');
      }
    });
    ed.append(PG.chips([btn('+ Add holding', 'fx-chip fx-chip-link pg-primary', () => T.openFinder({title: 'Add a holding', onPick: m => { editHoldings(l => { if (!l.some(x => x.symbol === m.symbol)) l.push({symbol: m.symbol, qty: 10}); }); T.openPage('port'); }})),
      importMarkets,
      holdings().length ? btn('Clear all', 'fx-chip', () => { write(PKEY, []); PG.rerender(); }) : null]));
    ed.append(PG.sourceNote('Journal import adds each market you traded with about 10,000 in that market’s quote units, without FX conversion. Edit the quantities to match your account.'));
    host.append(ed);
    if (!holdings().length) return host.append(el('p', 'pg-lead', 'Add the stocks, funds, coins or currencies you hold. The terminal uses available quotes and measures volatility, beta, drawdown, Value at Risk and diversification from their real daily history.'));
    const res = el('div'); res.append(el('p', 'fx-empty', 'Loading a year of prices…')); host.append(res);
    const a = await analyze(); if (!alive()) return; res.replaceChildren();
    const updateQuotes = histories => {
      const bySymbol = new Map(histories.map(h => [h.symbol, h]));
      positions.forEach(({symbol}, i) => quoteCells[i](bySymbol.get(symbol)));
    };
    updateQuotes(a?.histories || []);
    updateHoldingQuotes.set(res, updateQuotes);
    markView(res, 'page', a);
    if (!a || a.empty) return res.append(el('p', 'fx-empty', 'Price history is not available for these holdings.'));
    portTicks(a);
    if (a.excluded.length) res.append(PG.sourceNote(coverageNote(a)));
    res.append(dayNoteElement(a, PG.sourceNote));
    if (a.currencyIssue) res.append(PG.sourceNote(a.currencyIssue + ' Combined figures need one verified quote currency.'));
    else if (!a.hasRisk) res.append(PG.sourceNote(historyNote));
    res.append(PG.cards(portCards(a)));
    if (a.hasRisk && a.pl?.dates?.length > 5) res.append(drawdownSection(a));
    const g = PG.grid('pg-g2');
    if (a.hasRisk && a.currency === 'USD') {
      const c1 = PG.section('Portfolio vs S&P 500 (SPY) · up to 1 year');
      c1.append(T.compareChart([{label: 'Portfolio', rows: a.curve}, {label: 'SPY', rows: a.bench}], (host.clientWidth || innerWidth) < 700 ? {W: 640, H: 440, scale: 2} : {W: 620, H: 260}));
      g.append(c1);
    }
    const c2 = PG.section('Where the risk comes from'), t2 = el('table', 'fx-table pg-table'), head = el('thead'), h2 = el('tr'), riskRows = el('tbody');
    for (const text of ['HOLDING', 'WEIGHT', 'VOL / YR', 'SHARE OF RISK']) { const th = el('th', '', text); th.scope = 'col'; h2.append(th); }
    head.append(h2); t2.append(head, riskRows);
    const view = PG.pageState?.('port') || {};
    const options = {risk: 'Largest share of risk', weight: 'Largest weight', volatility: 'Highest volatility', symbol: 'Symbol A–Z'};
    const sort = el('select', 'fx-input'), label = el('label', '', 'Sort holdings ');
    sort.setAttribute('aria-label', 'Sort holdings in portfolio risk');
    sort.style.minHeight = '44px';
    for (const [key, text] of Object.entries(options)) { const option = el('option', '', text); option.value = key; sort.append(option); }
    sort.value = Object.hasOwn(options, view.riskSort) ? view.riskSort : 'risk';
    label.append(sort);
    const drawRiskRows = () => {
      const order = a.series.map((h, i) => ({h, i}));
      const sortKey = sort.value;
      const scores = sortKey === 'weight' ? a.weights : sortKey === 'volatility' ? a.vols : a.contrib;
      const rank = i => finite(scores[i]) ? scores[i] : -Infinity;
      order.sort(sortKey === 'symbol' ? (x, y) => shortOf(x.h.symbol).localeCompare(shortOf(y.h.symbol)) :
        (x, y) => rank(x.i) === rank(y.i) ? 0 : rank(y.i) - rank(x.i));
      const rows = order.map(({h, i}) => {
        const tr = el('tr', 'pg-click'), select = () => T.setSymbol({symbol: h.symbol});
        tr.addEventListener('click', select);
        const symbol = el('th'); symbol.scope = 'row';
        symbol.append(btn(shortOf(h.symbol), 'fx-chip fx-chip-link', e => { e.stopPropagation(); select(); }, `Select ${h.symbol} in Terminal`));
        tr.append(symbol, el('td', 'fx-num', metric(a.weights[i] * 100, 1, '%')), el('td', 'fx-num', metric(a.vols[i], 1, '%')), el('td', 'fx-num', metric(a.contrib[i], 1, '%')));
        return tr;
      });
      riskRows.replaceChildren(...rows);
    };
    sort.onchange = () => { if (alive()) { view.riskSort = sort.value; drawRiskRows(); } };
    drawRiskRows();
    if (a.series.length > 1) c2.append(label);
    c2.append(t2, PG.sourceNote('Share of risk measures how each holding’s daily gains and losses contributed to portfolio variance over the shared history. Contributions sum to 100% before rounding. A holding that offsets other moves can have a negative share.')); g.append(c2); res.append(g);
    if (a.hasRisk && a.series.length >= 2 && a.series.length <= 14) {
      const c3 = PG.section('Correlation of daily returns · up to 1 year'), grid = el('div', 'fx-corr pg-corr'); grid.style.gridTemplateColumns = `64px repeat(${a.series.length}, minmax(0,1fr))`;
      grid.append(el('span')); a.series.forEach(h => grid.append(el('span', 'fx-ch', shortOf(h.symbol))));
      a.corr.forEach((row, i) => { grid.append(el('span', 'fx-ch', shortOf(a.series[i].symbol))); row.forEach((v, j) => { const b = el('span', 'fx-cc', i === j ? '' : finite(v) ? v.toFixed(2) : '—'); b.style.background = i === j || !finite(v) ? 'transparent' : v >= 0 ? `rgba(91,141,239,${Math.abs(v) * 0.85})` : `rgba(244,162,97,${Math.abs(v) * 0.85})`; grid.append(b); }); });
      c3.append(grid, PG.sourceNote('Blue: move together. Orange: move opposite. Lower numbers mean better diversification. A dash means correlation could not be measured.')); res.append(c3);
    }
    const span = a.hasRisk ? ` from ${a.pl.dates[0]} to ${a.pl.dates.at(-1)}` : '';
    const m = PG.section('How these are measured'); kv(m, [['Volatility', 'Standard deviation of daily portfolio returns × √252, with your current quantities held through the year.'], ['Beta', 'Sensitivity of daily portfolio returns to SPY; shown for USD portfolios only.'], ['Max drawdown', 'Largest fall from a peak in portfolio value over the year.'], ['1-day VaR 95%', 'Historical: on 1 day in 20 the loss was at least this much.'], ['Diversification', 'Weighted average of holding volatilities divided by portfolio volatility (higher is more diversified); effective holdings = 1 / Σ weight².'], ['Data', a.currencyIssue ? 'No combined return series is calculated without a common quote currency.' : `${a.days} daily returns${span}. Yahoo Finance delayed closes, adjusted for splits and dividends. Where sessions differ, the previous close is carried forward inside the shared window.`]]); res.append(m);
  });

  /* ===== NEW LISTINGS ======================================================================= */
  PG.add('listings', 'New listings', async (host, arg, alive) => {
    PG.setHead('NEW', 'New listings', 'Every US-listed stock and ETF is scanned daily; these first appeared in the last 30 days');
    host.append(el('p', 'fx-empty', 'Loading the directory…'));
    const d = await (async () => { try { return await T.getJSON(T.WDATA + 'symbols.json', {bust: true, timeout: 30000}); } catch { return null; } })(); if (!alive()) return;
    host.replaceChildren();
    if (!d?.newListings) return host.append(el('p', 'fx-empty', 'The listings directory is not available yet.'));
    S.symbols = d;
    host.append(PG.cards([['DIRECTORY', d.count.toLocaleString() + ' markets'], ['NEW IN 30 DAYS', String(d.newListings.length)], ['LAST SCAN', new Date(d.generatedAt).toLocaleString()]]));
    const tb = el('table', 'fx-table pg-table'), h = el('tr'); ['FIRST SEEN', 'SYMBOL', 'NAME', 'TYPE', 'EXCHANGE'].forEach(x => h.append(el('th', '', x))); tb.append(h);
    if (!d.newListings.length) host.append(el('p', 'pg-lead', 'No new listings yet: the daily scan compares each day with the last, so new names appear here from the day after the first scan.'));
    for (const r of d.newListings) {
      const tr = el('tr', 'pg-click'), select = () => T.setSymbol({symbol: r.symbol, name: r.name, type: r.type, exchange: r.exchange});
      // Keep the native table row; the generic clickable-row fallback skips rows with tabindex.
      tr.tabIndex = -1;
      tr.addEventListener('click', select);
      const symbol = el('th'); symbol.scope = 'row';
      symbol.append(btn(r.symbol, 'fx-chip fx-chip-link', e => { e.stopPropagation(); select(); }, `Select ${r.symbol} in Terminal`));
      tr.append(el('td', '', r.firstSeen), symbol, el('td', 'pg-name', r.name), el('td', '', r.type), el('td', 'fx-dim', r.exchange));
      tb.append(tr);
    }
    const w = el('div', 'pg-scroll'); w.append(tb); host.append(w, PG.sourceNote(d.source + '. Exchanges outside the US are searchable with Find any market.'));
  });
  T.PAGE_NAMES.push('CHART', 'PORT', 'LISTINGS');
  void rowButton;
});
