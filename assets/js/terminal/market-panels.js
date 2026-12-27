/* Shared Terminal market views. The host supplies the permitted
   market universe, navigation and actions. No lab or full-page routes live here. */
'use strict';
window.FynxMarketPanels = function ({
    S, D, el, btn, finite, fmt, day, signed, tone, tk, panel, setText, tabs, rowButton, empty,
    shortOf, nameOf, digitsOf, quoteFor, universe, setSymbol, focusOn, FX_TO_EDGE, EDGE_TO_FX, EDGE, svg, focusActions, pending, hhmm, deskSymbols, marketFooter, ranges, pinned, chartSize
  }) {
  function quoteRow(id, extra, onPick) {
    // Every market row opens that market's FOCUS workspace: one selection behaviour everywhere.
    const q = quoteFor(id), r = rowButton('fx-r3' + (S.focus === id || S.focus === FX_TO_EDGE[id] ? ' sel' : ''), onPick || (() => setSymbol({symbol: id})), `Open ${nameOf(id)}`);
    const n = el('span', 'fx-sym'); n.append(el('b', '', (pinned?.has(id) ? '★ ' : '') + shortOf(id)), el('small', '', extra || nameOf(id)));
    r.append(n, tk(el('span', 'fx-num', q ? fmt(q.price, digitsOf(id)) : '—'), 'px:' + id, q?.price), tk(el('span', 'fx-num ' + tone(q?.changePercent), q ? signed(q.changePercent, 2, '%') : '—'), 'chg:' + id, q?.changePercent));
    return r;
  }
  function renderMkts() {
    // Tabs backed by a live list (★ followed markets) are shown only when the list has markets.
    const d = D(), groups = d.mkts.filter(t => Array.isArray(t[1]) || t[1].syms.length), all = groups.length > 1 ? [['ALL', {syms: [...new Set(groups.flatMap(g => universe(g[1])))]}], ...groups] : groups;
    if (!all.some(t => t[0] === S.mktTab)) S.mktTab = all[0][0];
    setText('t-mkts', S.sym && !S.cmp ? `${shortOf(S.sym.symbol)} and related markets` : d.noun);
    tabs('mkts-tabs', all.map(t => [t[0], t[0]]), S.mktTab, v => { S.mktTab = v; renderMkts(); });
    const host = panel('mkts');
    let list = universe(all.find(t => t[0] === S.mktTab)[1]);
    if (S.sym && !list.includes(S.sym.symbol) && !list.includes(EDGE_TO_FX[S.sym.symbol])) list = [S.sym.symbol, ...list];
    if (S.mktSort) list = [...list].sort((a, b) => (quoteFor(b)?.changePercent ?? -999) * S.mktSort - (quoteFor(a)?.changePercent ?? -999) * S.mktSort);
    const head = el('div', 'fx-th'); head.append(el('span', '', 'SYMBOL'), el('span', '', 'LAST'), btn(S.mktSort === 1 ? 'CHG ▼' : S.mktSort === -1 ? 'CHG ▲' : 'CHG ↕', 'fx-sort', () => { S.mktSort = S.mktSort === 1 ? -1 : S.mktSort === -1 ? null : 1; renderMkts(); }, 'Sort by change')); host.append(head);
    if (!list.length) return pending(host, ['quotes', 'markets'], 'Loading quotes…', 'Quotes are unavailable right now. FYNX retries automatically.');
    for (const id of list) host.append(quoteRow(id, null, () => setSymbol({symbol: id})));
    if (marketFooter) return marketFooter(host);
    const src = list.some(id => S.quotes[id]) ? 'Delayed quotes refresh every 30 s; others' : 'Delayed quotes';
    host.append(el('p', 'fx-foot', `${src} from the ${S.mk ? hhmm(S.mk.generatedAt) : ''} market snapshot (Yahoo Finance, exchange delays apply).`));
  }
  function renderMovers() {
    const host = panel('movers'), ids = (D().movers ? universe(D().movers) : deskSymbols()).filter(id => finite(quoteFor(id)?.changePercent));
    if (!ids.length) { setText('n-movers',''); return empty(host, S.moveStatus || 'Waiting for quotes…'); }
    const sorted = [...ids].sort((a, b) => quoteFor(b).changePercent - quoteFor(a).changePercent);
    const up = ids.filter(id => quoteFor(id).changePercent > 0).length;
    const down = ids.filter(id => quoteFor(id).changePercent < 0).length;
    setText('n-movers', up + ' up · ' + down + ' down');
    const cols = el('div', 'fx-movers');
    const gainers = sorted.filter(id => quoteFor(id).changePercent > 0), losers = sorted.filter(id => quoteFor(id).changePercent < 0).reverse();
    const groups = [['GAINERS', marketFooter ? gainers : gainers.slice(0, 6)], ['LOSERS', marketFooter ? losers : losers.slice(0, 6)]];
    for (const [label, list] of groups) {
      const col = el('div'); col.append(el('div', 'fx-th1', label));
      if (!list.length) col.append(el('span','fx-empty','None'));
      list.forEach(id => { const q = quoteFor(id), z = finite(q.vol20) && q.vol20 > 0 ? Math.abs(q.changePercent) / q.vol20 : null; const r = rowButton('fx-mv', () => focusOn(id), `${nameOf(id)} ${signed(q.changePercent, 2, '%')}`); r.append(el('b', '', shortOf(id)), tk(el('span', 'fx-num ' + tone(q.changePercent), signed(q.changePercent, 2, '%')), 'chg:' + id, q.changePercent), el('small', 'fx-dim', z ? z.toFixed(1) + 'σ' : '')); col.append(r); });
      cols.append(col);
    }
    host.append(cols);
    if (!marketFooter) host.append(el('p', 'fx-foot', 'σ = today’s move vs its own 20-day typical daily move.'));
  }
  /* Line chart with crosshair readout; rows: [{date, close, open?, high?, low?}]. */
  function lineChart(rows, {digits = 2, W = 640, H = 230, label = '', source = '', last = null} = {}) {
    const phone = document.documentElement.classList.contains('fi-ready') || (marketFooter && window.innerWidth <= 760);
    if (phone) { W = 350; H = 184; }
    const wrap = el('div', 'fx-chartwrap');
    const closes = rows.map(r => r.close), endV = finite(last) ? last : closes.at(-1), first = closes[0];
    const L = 6, R = phone ? 78 : 58, T = 10, B = 22, min = Math.min(...closes, endV), max = Math.max(...closes, endV), pad = (max - min) * 0.08 || Math.abs(max) * 0.01 || 1;
    const x = i => L + i * (W - L - R) / Math.max(1, rows.length - 1), y = v => T + (max + pad - v) / (max - min + 2 * pad) * (H - T - B);
    const chart = svg('svg', {viewBox: `0 0 ${W} ${H}`, class: 'fx-chart', role: 'img', 'aria-label': `${label} daily closes over ${rows.length} sessions, from ${fmt(first, digits)} to ${fmt(closes.at(-1), digits)}`});
    for (let k = 0; k <= 4; k++) { const v = min - pad + (max - min + 2 * pad) * k / 4; chart.append(svg('line', {x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'g'})); const t = svg('text', {x: W - R + 6, y: y(v) + 4, class: 'a'}); t.textContent = fmt(v, digits); chart.append(t); }
    const pts = closes.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' '), upTrend = endV >= first;
    chart.append(svg('polygon', {points: `${L},${H - B} ${pts} ${x(rows.length - 1)},${H - B}`, class: upTrend ? 'fa-up' : 'fa-dn'}), svg('polyline', {points: pts, class: upTrend ? 'ln-up' : 'ln-dn', fill: 'none'}));
    [0, Math.floor(rows.length / 2), rows.length - 1].forEach((i, k) => { const t = svg('text', {x: x(i), y: H - 6, class: 'a', 'text-anchor': k === 0 ? 'start' : k === 2 ? 'end' : 'middle'}); t.textContent = day(rows[i].date); chart.append(t); });
    const cross = svg('line', {class: 'cx', y1: T, y2: H - B, x1: -10, x2: -10}), dot = svg('circle', {r: 3.5, class: 'cd', cx: -10, cy: -10}); chart.append(cross, dot);
    const ohlc = rows.some(r => finite(r.open) && finite(r.high));
    const read = el('p', 'fx-readout', `${phone ? 'Tap' : 'Hover'} the chart for values · ${source}`);
    let at=rows.length-1, displayed;
    function show(index) {
      const i=at=Math.max(0,Math.min(rows.length-1,index));
      if (displayed === i) return;
      displayed = i;
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(closes[i]));
      const r = rows[i]; read.textContent = `${r.date} · ${ohlc ? `O ${fmt(r.open, digits)} H ${fmt(r.high, digits)} L ${fmt(r.low, digits)} ` : ''}C ${fmt(r.close, digits)} · ${signed((r.close / first - 1) * 100, 2, '%')} vs start`;
      if (marketFooter) {
        chart.setAttribute('aria-valuenow',String(i+1));
        chart.setAttribute('aria-valuetext',read.textContent);
      }
    }
    function readAt(e) {
      const box=chart.getBoundingClientRect();
      if (!box.width) return;
      const px=(e.clientX-box.left)/box.width*W;
      show(Math.round((px-L)/(W-L-R)*(rows.length-1)));
    }
    let pendingMove, frame;
    chart.addEventListener('pointermove', e => {
      pendingMove = e;
      if (!frame) frame = requestAnimationFrame(() => {
        frame = null;
        if (pendingMove && chart.isConnected) readAt(pendingMove);
        pendingMove = null;
      });
    });
    chart.addEventListener('pointerdown', e => { pendingMove = null; readAt(e); });
    if (marketFooter) {
      chart.setAttribute('tabindex','0');
      chart.setAttribute('role','slider');
      chart.setAttribute('aria-valuemin','1');
      chart.setAttribute('aria-valuemax',String(rows.length));
      chart.setAttribute('aria-valuenow',String(rows.length));
      chart.setAttribute('aria-valuetext',rows[at].date+' · '+fmt(rows[at].close,digits));
      chart.addEventListener('keydown', e=>{
        pendingMove = null;
        const target={Home:0,End:rows.length-1,ArrowLeft:at-1,ArrowRight:at+1,ArrowUp:at+1,ArrowDown:at-1}[e.key];
        if (Number.isInteger(target)) { e.preventDefault(); show(target); }
      });
    }
    wrap.append(chart, read);
    return wrap;
  }
  function renderFocus() {
    const id = S.focus, series = EDGE[id] ? S.bars[id] : S.history[id], digits = digitsOf(id);
    setText('t-focus', `${shortOf(id)} · ${nameOf(id)}`);
    tabs('focus-tabs', ranges || [[21, '1M'], [63, '3M'], [126, '6M'], [252, '1Y'], [504, '2Y']], S.range, v => { S.range = v; renderFocus(); });
    const host = panel('focus');
    if (!series?.rows?.length) {
      empty(host, S.historyStatus || 'Loading daily history…');
      if (marketFooter) focusActions(host,id,quoteFor(id));
      return;
    }
    const rows = series.rows.slice(-S.range), closes = rows.map(r => r.close), q = quoteFor(id);
    const last = q?.price ?? closes.at(-1), first = closes[0], hi = Math.max(...rows.map(r => r.high ?? r.close)), lo = Math.min(...rows.map(r => r.low ?? r.close));
    const yr = series.rows.slice(-252), hi52 = q?.high52 ?? Math.max(...yr.map(r => r.high ?? r.close)), lo52 = q?.low52 ?? Math.min(...yr.map(r => r.low ?? r.close));
    const stats = el('div', 'fx-stats');
    const st = (k, v, cls, key, raw) => { const s = el('div'); s.append(el('span', '', k), key ? tk(el('b', cls || '', v), key, raw) : el('b', cls || '', v)); stats.append(s); };
    st('LAST', fmt(last, digits), '', q ? 'px:' + id : null, last); st('DAY', q ? signed(q.changePercent, 2, '%') : '—', tone(q?.changePercent), q ? 'chg:' + id : null, q?.changePercent); st('PERIOD', signed((last / first - 1) * 100, 2, '%'), tone(last - first));
    st('RANGE HI', fmt(hi, digits)); st('RANGE LO', fmt(lo, digits));
    if (!marketFooter || series.rows.length >= 250) { st('52W HI', fmt(hi52, digits)); st('52W LO', fmt(lo52, digits)); }
    if (finite(q?.vol20)) st('20D VOL', q.vol20.toFixed(2) + '%/d');
    host.append(stats, lineChart(rows, {...chartSize?.(host), digits, label: nameOf(id), last, source: `${series.source} daily ${EDGE[id] ? 'bid candles' : series.closeOnly ? 'closes' : 'adjusted closes'}`}));
    focusActions(host, id, q);
  }
  return {quoteRow, renderMkts, renderMovers, lineChart, renderFocus};
};
