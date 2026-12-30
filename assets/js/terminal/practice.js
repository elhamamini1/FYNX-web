/* Isolated margin practice for the Terminal. The account-backed cash portfolio stays
 * on /paper-trading. These two ledgers live only in the current Terminal session.
 * Public GETs only. Never store a position, trade or user identity in a route. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const K = T.ProDesk;
  if (!K || !PG) return;
  const {el, btn, fmt, svg, tone, signed} = T;
  const FEE = 0.0005, MAX_AGE = 30000, SEED = 64;
  const COINS = ['BTC', 'ETH', 'SOL', 'XRP', 'ADA', 'DOGE', 'LINK', 'LTC', 'AVAX', 'BCH', 'XLM', 'DOT'];
  const STEPS = [[60, '1m'], [300, '5m'], [900, '15m'], [3600, '1h'], [21600, '6h'], [86400, '1d']];
  const EVENTS = [
    ['COVID sell-off', '2020-03-12T08:00'],
    ['China crackdown', '2021-05-19T09:00'],
    ['Terra depeg', '2022-05-09T12:00'],
    ['FTX crisis', '2022-11-08T08:00'],
    ['Spot ETF approval', '2024-01-10T16:00'],
    ['Yen carry unwind', '2024-08-05T00:00'],
    ['Bitcoin at $100k', '2024-12-05T00:00'],
    ['October sell-off', '2025-10-10T17:00']
  ];
  const iso = t => new Date(t).toISOString();
  const stamp = t => iso(t).slice(0, 16).replace('T', ' ');
  const usd = n => Number.isFinite(n) ? (n < 0 ? '−$' : '$') + fmt(Math.abs(n), 2) : '—';
  const px = n => Number.isFinite(n) ? '$' + fmt(n, n < 1 ? 5 : n < 10 ? 4 : 2) : '—';
  const pct = v => signed(v, 2, '%');
  const side = p => p.dir === 1 ? 'Long' : 'Short';
  const positive = n => Number.isFinite(n) && n > 0;
  const fresh = (q, now = Date.now()) => positive(q?.price) && q.t <= now + 5000 && now - q.t < MAX_AGE;
  const base = coin => 'https://api.exchange.coinbase.com/products/' + coin + '-USD/';

  // Coinbase buckets use start time, low, high, open, close, volume, newest first.
  // Never fill a missing interval, count an unfinished bar in replay or leak its high.
  function candles(rows, step, from, to) {
    const bars = new Map();
    if (!Array.isArray(rows)) return [];
    for (const row of rows) {
      if (!Array.isArray(row)) continue;
      const [sec, l, h, o, c, v] = row, t = sec * 1000;
      if (!Number.isSafeInteger(sec) || sec % step || t < from || t >= to ||
          ![o, l, h, c].every(positive) || l > Math.min(o, c) || h < Math.max(o, c) || !(v >= 0 && Number.isFinite(v))) continue;
      bars.set(t, {t, o, l, h, c, v});
    }
    return [...bars.values()].sort((a, b) => a.t - b.t);
  }
  async function series(coin, step, anchor) {
    if (!COINS.includes(coin) || !STEPS.some(([s]) => s === step) ||
        (anchor !== undefined && (!positive(anchor) || anchor > Date.now()))) throw Error('Unsupported market window');
    const ms = step * 1000, now = Math.floor(Date.now() / ms) * ms;
    const end = anchor ? Math.min(now, anchor + 180 * ms) : now + ms;
    const start = anchor ? anchor - SEED * ms : end - 144 * ms;
    const qs = new URLSearchParams({granularity: step, start: iso(start), end: iso(end)});
    const data = await T.getJSON(base(coin) + 'candles?' + qs, {timeout: 12000});
    const bars = candles(data, step, start, end);
    if (!bars.length) throw Error('No candles');
    if (anchor && (bars.length < SEED + 1 || bars.some((b, i) => b.t !== start + i * ms))) throw Error('Incomplete history');
    return bars;
  }

  // Opening fees debit free cash. An exit returns the remaining isolated margin,
  // with the closing fee included in the zero-equity threshold.
  const book = seed => ({seed, free: seed, open: [], history: []});
  const maxMargin = (b, lev) => Math.floor(b.free / (1 + FEE * lev) * 100) / 100;
  const threshold = (price, dir, lev) => price * (1 - dir / lev) / (1 - dir * FEE);
  const gross = (p, price) => p.dir * (price - p.entry) * p.qty;
  const net = (p, price) => Math.max(-p.margin, gross(p, price) - price * p.qty * FEE) - p.fee;
  function enter(b, coin, dir, q, margin, lev, stop = 0, target = 0) {
    if (!COINS.includes(coin) || ![1, -1].includes(dir) || !positive(q?.price) || !Number.isFinite(q.t) ||
        !Number.isInteger(lev) || lev < 1 || lev > 100 || !positive(margin) || margin > maxMargin(b, lev) ||
        ![stop, target].every(v => Number.isFinite(v) && v >= 0 && v < 100)) return false;
    const entry = q.price, qty = margin * lev / entry, fee = margin * lev * FEE;
    b.free = Math.max(0, b.free - margin - fee);
    b.open.push({coin, dir, entry, t: q.t, margin, lev, qty, fee, liq: threshold(entry, dir, lev),
      stop: stop ? entry * (1 - dir * stop / 100) : null, target: target ? entry * (1 + dir * target / 100) : null});
    return true;
  }
  function exit(b, p, q, why) {
    if (!b.open.includes(p) || !positive(q?.price) || !(q.t >= p.t)) return;
    const pnl = net(p, q.price);
    b.free += Math.max(0, p.margin + p.fee + pnl);
    b.open.splice(b.open.indexOf(p), 1);
    b.history.unshift({...p, price: q.price, end: q.t, why, pnl});
  }
  function mark(b, coin, q) {
    if (!positive(q?.price)) return;
    for (const p of [...b.open]) {
      if (p.coin !== coin) continue;
      // A decimal boundary such as 100 × 1.10 may round just above 110.
      const moved = v => Math.abs(q.price - v) <= 2 * Number.EPSILON * v ? 0 : p.dir * (q.price - v);
      if (moved(p.liq) <= 0) exit(b, p, q, 'Liquidation');
      else if (p.stop && moved(p.stop) <= 0) exit(b, p, q, 'Stop');
      else if (p.target && moved(p.target) >= 0) exit(b, p, q, 'Target');
    }
  }
  function summary(b, quotes) {
    const pnl = b.open.reduce((n, p) => n + net(p, quotes[p.coin]?.price), 0);
    const equity = b.free + b.open.reduce((n, p) => n + p.margin + p.fee, 0) + pnl;
    const trades = b.history.length, wins = b.history.filter(x => x.pnl > 0).length;
    return {pnl, equity, ret: (equity - b.seed) * 100 / b.seed, trades, winRate: trades ? wins / trades * 100 : null};
  }
  const visible = r => r.bars.slice(Math.max(0, r.index - 143), r.index + 1);
  const replayMark = r => ({price: r.bars[r.index].c, t: r.bars[r.index].t + r.step * 1000});
  function prediction(r) {
    if (!r.guess) return null;
    const {dir, index, price} = r.guess;
    if (r.index < index) return {dir, pending: index - r.index};
    const change = (r.bars[index].c / price - 1) * 100;
    return {dir, change, result: change === 0 ? 'Flat' : dir * change > 0 ? 'Correct' : 'Missed'};
  }
  function advance(r) {
    if (r.index >= r.bars.length - 1) return;
    const bar = r.bars[++r.index], q = replayMark(r);
    for (const p of [...r.book.open]) {
      if (p.dir === 1 ? bar.l <= p.liq : bar.h >= p.liq) {
        exit(r.book, p, {price: p.liq, t: q.t}, 'Liquidation');
      } else if (r.index === r.bars.length - 1) exit(r.book, p, q, 'End of replay');
    }
  }
  T.Practice = {book, candles, series, fresh, threshold, maxMargin, enter, exit, mark, summary, visible, replayMark, advance, prediction, EVENTS};

  const action = (label, on, cls = '') => btn(label, 'fx-ql-btn ' + cls, on);
  function field(label, input) {
    const l = el('label', 'pr-field', label);
    input.setAttribute('aria-label', label);
    l.append(input); return l;
  }
  function select(opts, value, on) {
    const n = el('select');
    for (const [v, label] of opts) { const o = el('option', '', label); o.value = v; n.append(o); }
    n.value = value;
    n.onchange = () => on(n.value);
    return n;
  }
  function group(...children) { const g = el('div', 'pr-group'); g.append(...children); return g; }
  function stats(host, items) {
    host.replaceChildren(...items.map(([label, display, cls]) => {
      const item = el('div'); item.append(el('span', '', label), el('b', cls || '', display)); return item;
    }));
  }
  function metricTable(host, items) {
    host.replaceChildren(...items.map(([label, value]) => {
      const row = el('div'); row.append(el('span', '', label), el('b', '', value)); return row;
    }));
  }

  // The plot receives only visible bars. Its scale, hover, OHLC values and volume
  // follow exactly the same window, including during 30× playback.
  function plot(host) {
    const readout = el('div', 'pr-read'), frame = el('div', 'pr-plot');
    frame.tabIndex = 0; frame.setAttribute('role', 'img');
    host.append(readout, frame);
    let last, cursor = -1, cross, width, unit, x;
    function inspect(i) {
      const {bars, mystery, step} = last;
      cursor = i < 0 ? -1 : Math.min(bars.length - 1, i);
      const row = bars.at(cursor);
      if (!row) return;
      const text = [mystery ? 'Mystery' : 'Bar opens ' + stamp(row.t) + ' UTC', 'O ' + px(row.o), 'H ' + px(row.h), 'L ' + px(row.l),
        'C ' + px(row.c), 'Vol ' + fmt(row.v, 2)].join('  ');
      readout.textContent = text;
      frame.setAttribute('aria-label', STEPS.find(([s]) => s === step)[1] + ' candlesticks. ' + text + '. Left and right arrows inspect bars.');
      cross.setAttribute('visibility', cursor < 0 ? 'hidden' : 'visible');
      cross.setAttribute('transform', 'translate(' + x(cursor) + ' 0)');
    }
    function draw() {
      if (!last || !frame.clientWidth) return;
      const {bars, step, mystery, entry, quote} = last;
      const W = frame.clientWidth, H = frame.clientHeight, floor = H - 27, bottom = floor * .8;
      width = W - 80; unit = (width - 6) / bars.length; x = i => 6 + (i + .5) * unit;
      const lo = Math.min(...bars.map(b => b.l), quote || Infinity), hi = Math.max(...bars.map(b => b.h), quote || 0);
      const pad = Math.max((hi - lo) * .08, lo * .0001), span = hi - lo + 2 * pad;
      const y = v => 6 + (hi + pad - v) / span * (bottom - 12);
      const graph = svg('svg', {viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': true});
      const label = (x, y, v, anchor = 'start', fill = 'var(--mu)') => {
        const node = svg('text', {x, y, fill, 'text-anchor': anchor}); node.textContent = v; graph.append(node);
      };
      const line = (x1, y1, x2, y2, stroke, dashed = '') => graph.append(svg('line', {x1, y1, x2, y2, stroke, 'stroke-dasharray': dashed}));
      for (const v of K.ticks(lo - pad, hi + pad, 5)) {
        line(0, y(v), width, y(v), 'var(--ln)');
        if (!quote || Math.abs(y(v) - y(quote)) > 14) label(width + 6, y(v) + 4, px(v));
      }
      const n = Math.max(2, Math.floor(width / 115));
      for (let i = 0; i < n; i++) {
        const k = Math.floor((bars.length - 1) * i / (n - 1)), date = stamp(bars[k].t);
        line(x(k), 6, x(k), floor, 'var(--ln)');
        label(x(k), H - 7, mystery ? String(k + 1 - bars.length) : step < 86400 ? date.slice(5) : date.slice(0, 10),
          i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle');
      }
      const vmax = Math.max(1, ...bars.map(b => b.v)), bodyWidth = Math.max(1, unit * .72);
      const paths = [{stem: '', body: '', vol: ''}, {stem: '', body: '', vol: ''}];
      bars.forEach((b, i) => {
        const path = paths[b.c >= b.o ? 0 : 1], m = 'M' + x(i).toFixed(1) + ' ';
        path.stem += m + y(b.h).toFixed(1) + 'V' + y(b.l).toFixed(1);
        path.body += m + y(Math.max(b.o, b.c)).toFixed(1) + 'v' + Math.max(1, Math.abs(y(b.o) - y(b.c))).toFixed(1);
        path.vol += m + floor + 'v-' + (b.v / vmax * (floor - bottom - 5)).toFixed(1);
      });
      paths.forEach((p, i) => {
        const ink = {stroke: i ? 'var(--dn)' : 'var(--up)', fill: 'none'};
        graph.append(svg('path', {...ink, d: p.stem}), svg('path', {...ink, d: p.body, 'stroke-width': bodyWidth}),
          svg('path', {...ink, d: p.vol, 'stroke-width': bodyWidth, opacity: .52}));
      });
      if (entry && entry >= lo && entry <= hi && (!quote || Math.abs(y(entry) - y(quote)) > 3)) {
        line(0, y(entry), width, y(entry), 'var(--bl)', '5 3');
        graph.append(svg('rect', {x: 0, y: y(entry) - 9, width: 47, height: 18, fill: 'var(--p2)'}));
        label(5, y(entry) + 3, 'Entry', 'start', 'var(--bl)');
      }
      if (quote) {
        line(0, y(quote), width, y(quote), 'var(--am)', '3 3'); label(width + 6, y(quote) + 4, px(quote), 'start', 'var(--am)');
      }
      cross = svg('line', {x1: 0, y1: 0, x2: 0, y2: floor, stroke: 'var(--tx)', opacity: .7});
      graph.append(cross); frame.replaceChildren(graph); inspect(cursor);
    }
    frame.onpointermove = e => { if (last) inspect(Math.max(0, Math.floor((e.clientX - frame.getBoundingClientRect().left - 6) / unit))); };
    frame.onpointerleave = () => { if (last) inspect(-1); };
    frame.onkeydown = e => {
      if (!last || !['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
      e.preventDefault(); inspect(Math.max(0, (cursor < 0 ? last.bars.length - 1 : cursor) + (e.key === 'ArrowLeft' ? -1 : 1)));
    };
    if (window.ResizeObserver) new ResizeObserver(draw).observe(frame);
    return (data, message) => {
      last = data;
      if (!last) {
        cursor = -1; readout.textContent = ''; frame.setAttribute('aria-label', message);
        frame.replaceChildren(el('p', 'pr-note', message)); return;
      }
      draw();
    };
  }

  function layout(host, mode, title, subtitle) {
    const w = K.page(host, mode.toUpperCase(), title, subtitle);
    w.classList.add('pr-work', 'pr-' + mode);
    const top = el('div', 'pr-top'), kpi = el('div', 'pr-stats'), grid = el('div', 'pr-grid');
    const controls = el('div', 'pr-controls'), main = el('div', 'pr-main'), chart = el('div', 'pr-chart');
    const message = el('div', 'pr-feedback'), positions = el('div', 'pr-positions'), history = el('div', 'pr-history');
    message.setAttribute('role', 'status');
    grid.append(controls, main); main.append(chart); w.append(top, kpi, grid, message, positions, history);
    return {w, top, kpi, controls, main, message, positions, history, display: plot(chart)};
  }
  function tradeLog(host, b, mystery = false) {
    const rows = b.history, title = el('h3', '', 'Closed trades · ' + rows.length);
    host.replaceChildren(title);
    if (!rows.length) { host.append(el('p', 'pr-note', 'Closed positions will appear here with both fees deducted.')); return; }
    if (!mystery) title.append(K.csvBtn('fynx-practice.csv', () => [
      ['Simulated pair', 'Side', 'Leverage', 'Opened UTC', 'Closed UTC', 'Margin USD', 'Entry USD', 'Exit USD', 'Net P&L USD', 'Exit reason'],
      ...rows.map(p => [p.coin + '-USD', side(p), p.lev, iso(p.t), iso(p.end), p.margin, p.entry, p.price, p.pnl, p.why])
    ], 'Export CSV'));
    host.append(K.table(['Position', 'Opened UTC', 'Closed UTC', 'Entry', 'Exit', 'Net P&L', 'On margin', 'Reason'],
      rows.map(p => [side(p) + ' ' + (mystery ? '•••' : p.coin) + ' ' + p.lev + '×', mystery ? '—' : stamp(p.t),
        mystery ? '—' : stamp(p.end), px(p.entry), px(p.price), {t: usd(p.pnl), cls: tone(p.pnl)}, pct(100 * p.pnl / p.margin), p.why]),
      {caption: 'Simulated closed positions with fees', stick: true}));
  }
  function ticker(arg) {
    const sym = String(arg || '').trim().toUpperCase().replace(/[-/]?USD$/, '');
    return COINS.includes(sym) ? sym : null;
  }
  const pairs = COINS.map(s => [s, s + '/USD']);
  // Kraken's scan list is broader than these practice markets. Never open a
  // different ticket or historical window when a specific pair was requested.
  function chooseMarket(host, mode, arg) {
    const raw = typeof arg === 'string' ? arg.trim().toUpperCase() : '';
    if (arg == null || (typeof arg === 'string' && (!raw || ticker(raw)))) return false;
    const label = /^[A-Z0-9]{1,12}([-/]USD)?$/.test(raw) ? raw : 'This market';
    const title = mode === 'paper' ? 'Margin practice' : 'Market replay';
    const w = K.page(host, mode.toUpperCase(), title, 'Choose a Coinbase Exchange USD market');
    w.classList.add('pr-work');
    const box = el('div', 'pr-main'), choices = el('div', 'pr-choices');
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', 'Available USD markets');
    for (const [coin, name] of pairs) choices.append(action(name, () => PG.replaceTopArg(coin)));
    box.append(el('h3', '', 'Choose a market'),
      el('p', 'pr-note', label + ' is outside the available practice pairs. Select a market to continue.'), choices);
    w.append(box);
    return true;
  }
  const paper = {book: book(100000), quotes: {}, coin: 'BTC', step: 3600, margin: '5000', lev: '1', stop: '0', target: '0'};
  function paperPage(host, arg, alive) {
    if (chooseMarket(host, 'paper', arg)) return;
    const p = paper, visit = PG.pageState('paper');
    const {w, top, kpi, controls, main, positions, history, message, display} =
      layout(host, 'paper', 'Margin practice', 'Simulated crypto positions · $100,000 virtual equity · no real orders');
    const notice = el('div', 'pr-source'), err = el('p', 'pr-warning'), estimate = el('div', 'pr-quote');
    visit.coin ||= ticker(arg) || p.coin;
    visit.step ||= p.step;
    p.coin = visit.coin; p.step = visit.step;
    let bars = [], chartKey = '', chartMessage = '', req = 0, lastChart = 0, pending = false, lastCount = -1, failed = false;
    const current = () => alive() && w.isConnected;
    const coin = select(pairs, p.coin, v => { p.coin = visit.coin = v; failed = false; loadChart(); quotes(); });
    const step = select(STEPS, p.step, v => { p.step = visit.step = +v; loadChart(); });
    const retry = action('Refresh', () => { loadChart(); quotes(); });
    top.append(el('strong', 'pr-badge', 'Simulation'), field('Market', coin), field('Interval', step), notice, retry);
    const order = dir => {
      if (!valid() || !enter(p.book, p.coin, dir, p.quotes[p.coin], +p.margin, +p.lev, +p.stop, +p.target)) {
        paint(); message.textContent = 'Order paused. Check the quote, size and available cash.'; return;
      }
      message.textContent = 'Opened a simulated ' + (dir === 1 ? 'long' : 'short') + ' in ' + p.coin + ' at ' + px(p.quotes[p.coin].price) + '.';
      paint();
    };
    const long = action('Long', () => order(1), 'pr-buy'), short = action('Short', () => order(-1), 'pr-sell');
    function number(key, label, min, max, interval = 'any') {
      const i = el('input');
      Object.assign(i, {type: 'number', min, max, step: interval, value: p[key], inputMode: 'decimal'});
      i.oninput = () => { p[key] = i.value; if (key === 'lev') slider.value = i.value; preview(); };
      return field(label, i);
    }
    const margin = number('margin', 'Margin · USD', .01, 1e12, .01);
    const lev = number('lev', 'Leverage', 1, 100, 1), slider = el('input');
    Object.assign(slider, {type: 'range', min: 1, max: 100, value: p.lev});
    slider.setAttribute('aria-label', 'Adjust leverage');
    slider.oninput = () => { p.lev = lev.lastChild.value = slider.value; preview(); };
    const sizeButtons = group(...[10, 25, 50, 100].map(f => action(f + '%', () => {
      const value = maxMargin(p.book, +p.lev);
      if (positive(value)) p.margin = margin.lastChild.value = (f === 100 ? value : Math.floor(value * f) / 100).toFixed(2);
      preview();
    })));
    controls.append(el('h3', '', 'New position'), margin, sizeButtons, lev, slider,
      number('target', 'Take profit · %', 0, 99.99), number('stop', 'Stop loss · %', 0, 99.99),
      estimate, err, group(long, short), el('p', 'pr-note', 'Targets and stops use price moves. Set 0 to disable either exit.'));
    const reset = action('Reset account', () => {
      if (!window.confirm('Clear all open and closed simulated positions and restore $100,000?')) return;
      p.book = book(100000); lastCount = -1; paint(); message.textContent = 'Practice balance reset.';
    });
    controls.append(reset);
    const source = el('p', 'pr-note');
    main.append(source);
    w.append(el('p', 'pr-note', 'This session resets on reload. Orders use the latest observed trade within 30 seconds. Stops, targets and liquidations check sampled trades only while visible and can miss crossings. Each position risks its margin plus opening fee. Fees are 0.05% per side. Funding and slippage are excluded.'),
      T.link('Open saved paper portfolio ↗', '/paper-trading', 'pd-link'));
    function valid() {
      return fresh(p.quotes[p.coin]) && !document.hidden && p.book.open.length < 12 &&
        [...controls.querySelectorAll('input[type=number]')].every(i => i.value && i.validity.valid) &&
        +p.margin <= maxMargin(p.book, +p.lev);
    }
    function preview() {
      const q = p.quotes[p.coin], price = fresh(q) ? q.price : NaN;
      const lev = +p.lev, amount = +p.margin * lev, ok = valid();
      err.textContent = ok ? '' : !fresh(q) ? 'Waiting for a recent trade.' : p.book.open.length >= 12 ?
        'Close one of 12 open positions first.' : +p.margin > maxMargin(p.book, lev) ?
        'Reduce margin to cover the opening fee.' : 'Check the amount, leverage and exit levels.';
      long.disabled = short.disabled = !ok;
      metricTable(estimate, [['Exposure', usd(amount)], ['Opening fee', usd(amount * FEE)],
        ['Long liquidation', lev === 1 ? '—' : px(threshold(price, 1, lev))], ['Short liquidation', px(threshold(price, -1, lev))]]);
    }
    function paint() {
      if (!current()) return;
      w.dataset.marketCoin = p.coin;
      const b = p.book, q = p.quotes[p.coin], recent = fresh(q), s = summary(b, p.quotes);
      const marked = b.open.every(pos => fresh(p.quotes[pos.coin]));
      notice.textContent = recent ? px(q.price) + ' · ' + iso(q.t).slice(11, 19) + ' UTC' :
        q ? 'Stale · last trade ' + stamp(q.t) + ' UTC' : failed ? 'Quote unavailable · retrying' : 'Awaiting Coinbase quote';
      notice.classList.toggle('pr-warning', !recent);
      stats(kpi, [['Equity', marked ? usd(s.equity) : 'Stale'], ['Return', marked ? pct(s.ret) : '—', marked ? tone(s.ret) : ''],
        ['Available', usd(b.free)], ['Open P&L', marked ? usd(s.pnl) : '—', marked ? tone(s.pnl) : ''],
        ['Win rate', s.trades ? fmt(s.winRate, 1) + '%' : '—'], ['Closed', s.trades],
        ['Best trade', b.history.length ? usd(b.history.reduce((v, x) => Math.max(v, x.pnl), -Infinity)) : '—']]);
      const partial = bars.some((bar, i) => i && bar.t !== bars[i - 1].t + p.step * 1000);
      source.textContent = 'Coinbase Exchange · USD spot. ' + (partial ? 'Gaps in history. ' : '') +
        (bars.length && bars.at(-1).t + p.step * 1000 > Date.now() ? 'The last bar is forming. ' : '') +
        'The amber line tracks sampled trades. Quotes refresh every 5 seconds while visible.';
      display(bars.length ? {bars, step: p.step, quote: recent ? q.price : null, entry: b.open.find(x => x.coin === p.coin)?.entry} : null, chartMessage);
      preview();
      const wrap = positions.querySelector('.pd-scroll'), offset = wrap?.scrollLeft || 0;
      const focused = [...positions.querySelectorAll('button')].indexOf(document.activeElement);
      positions.replaceChildren(el('h3', '', 'Open positions · ' + b.open.length));
      if (b.open.length) {
        const table = K.table(['Position', 'Close', 'Margin', 'Entry', 'Last', 'Net P&L', 'Target', 'Stop', 'Liquidation'],
          b.open.map((pos, i) => {
            const quote = p.quotes[pos.coin], ready = fresh(quote), pnl = ready ? net(pos, quote.price) : NaN;
            const close = action('Close', () => {
              if (!fresh(quote) || document.hidden) return paint();
              exit(b, pos, quote, 'Manual'); paint(); message.textContent = 'Closed ' + pos.coin + ' at ' + px(quote.price) + '.';
            });
            close.disabled = !ready;
            close.setAttribute('aria-label', 'Close ' + side(pos) + ' ' + pos.coin + ' position ' + (i + 1));
            return [side(pos) + ' ' + pos.coin + ' ' + pos.lev + '×', close, usd(pos.margin), px(pos.entry), ready ? px(quote.price) : 'Stale',
              {t: usd(pnl), cls: tone(pnl)}, px(pos.target), px(pos.stop), pos.liq ? px(pos.liq) : '—'];
          }), {caption: 'Open simulated positions', stick: true});
        positions.append(table);
        table.scrollLeft = offset;
        if (focused >= 0) positions.querySelectorAll('button')[focused]?.focus({preventScroll: true});
      } else positions.append(el('p', 'pr-note', 'Choose a margin and direction to open your first position.'));
      if (lastCount !== b.history.length) { lastCount = b.history.length; tradeLog(history, b); }
    }
    async function loadChart() {
      const id = ++req;
      const key = p.coin + ':' + p.step;
      if (!bars.length || chartKey !== key) {
        bars = []; chartMessage = 'Loading Coinbase candles…'; paint();
      }
      lastChart = Date.now();
      try {
        const rows = await series(p.coin, p.step);
        if (!current() || id !== req) return;
        bars = rows; chartKey = key;
      } catch {
        if (!current() || id !== req) return;
        bars = []; chartMessage = 'No Coinbase candles available. Select Refresh to try again.';
      }
      paint();
    }
    async function quotes() {
      if (pending || !current() || document.hidden) return;
      pending = true;
      const selected = p.coin, symbols = [...new Set([selected, ...p.book.open.map(x => x.coin)])];
      await Promise.all(symbols.map(async symbol => {
        try {
          const data = await T.getJSON(base(symbol) + 'ticker', {timeout: 6000});
          const q = {price: +data.price, t: Date.parse(data.time)};
          if (!current() || document.hidden) return;
          if (symbol === p.coin) failed = !fresh(q);
          if (!fresh(q) || q.t < p.quotes[symbol]?.t) return;
          p.quotes[symbol] = q; mark(p.book, symbol, q);
        } catch {
          if (symbol === p.coin) failed = true; // Keep the last valid observation's timestamp.
        }
      }));
      pending = false; paint();
      if (selected !== p.coin) quotes();
    }
    loadChart(); quotes();
    const timer = setInterval(() => {
      if (!current()) { clearInterval(timer); return; }
      if (document.hidden) return;
      if (Date.now() - lastChart > 60000) loadChart();
      if (!fresh(p.quotes[p.coin])) paint();
      quotes();
    }, 5000);
  }

  function replayPage(host, arg, alive) {
    if (chooseMarket(host, 'replay', arg)) return;
    const visit = PG.pageState('replay');
    const {w, top, kpi, controls, main, positions, history, message, display} =
      layout(host, 'replay', 'Market replay', 'Trade closed candles one at a time · $10,000 virtual equity · no real orders');
    const title = el('strong'), status = el('div', 'pr-source'), progress = el('progress');
    const current = () => alive() && w.isConnected;
    let request = 0, timer, running = false, r = visit.run, lastCount = -1;
    const selected = ticker(arg) || 'BTC';
    const defaults = {coin: selected, step: 900, date: EVENTS[4][1], name: EVENTS[4][0]};
    visit.leverage ||= 1; visit.speed ||= 1;
    const mystery = () => r?.mystery && !r.revealed;
    const loaded = () => !!r?.bars.length;
    const ended = () => loaded() && r.index === r.bars.length - 1;
    const done = action('Reveal', () => { r.revealed = true; lastCount = -1; paint(); });
    top.append(el('span', 'pr-badge', 'Historical'), title, status, done);
    const play = action('Play', () => {
      if (running) return stop();
      if (!loaded() || ended()) return;
      play.textContent = 'Pause'; running = true; schedule();
    }, 'pri');
    const next = action('Step', () => { stop(); tick(); });
    const restart = action('Restart', () => {
      if (!loaded() || !replaceOK()) return;
      stop(); r.book = book(10000); r.guess = null; r.index = SEED - 1; lastCount = -1; message.textContent = ''; paint();
    });
    const speed = select([1, 3, 10, 30].map(n => [n, n + '×']), visit.speed, value => {
      visit.speed = +value; if (running) schedule();
    });
    const leverage = select([1, 5, 10, 20].map(n => [n, n + '×']), visit.leverage, value => { visit.leverage = +value; });
    const order = dir => {
      if (!loaded() || ended() || r.book.open.length) return;
      if (!enter(r.book, r.coin, dir, replayMark(r), maxMargin(r.book, visit.leverage), visit.leverage)) return;
      message.textContent = 'Simulated position opened at the visible close.'; paint();
    };
    const long = action('Long', () => order(1), 'pr-buy'), short = action('Short', () => order(-1), 'pr-sell');
    const close = action('Close', () => {
      if (!r?.book.open.length) return;
      exit(r.book, r.book.open[0], replayMark(r), 'Manual');
      message.textContent = 'Simulated position closed.'; paint();
    });
    progress.setAttribute('aria-label', 'Replay progress');
    const buttons = el('div', 'pr-transport');
    const guess = dir => {
      if (!mystery() || r.guess || r.index + 20 >= r.bars.length) return;
      r.guess = {dir, price: replayMark(r).price, index: r.index + 20}; paint();
    };
    const choices = group(action('Higher', () => guess(1)), action('Lower', () => guess(-1)));
    const prompt = el('span'), challenge = group(prompt, choices);
    challenge.classList.add('pr-challenge');
    buttons.append(group(play, next, restart, field('Speed', speed)), group(field('Leverage', leverage), long, short, close));
    main.append(progress, buttons, challenge, el('p', 'pr-note', 'One position uses available cash after the opening fee. Trade at the displayed close. The hold comparison starts there at step zero and excludes fees.'));
    const event = select([['', 'Custom date'], ...EVENTS.map(([name, date]) => [date, name]), ['random', 'Mystery chart']],
      '', value => {
        if (!value) return;
        if (value === 'random') {
          const day = Date.UTC(2021, 0, 1) + Math.floor(Math.random() * 1700) * 86400000;
          load({name: 'Mystery chart', coin: Math.random() < .5 ? 'ETH' : 'BTC', step: 900, date: iso(day).slice(0, 16), mystery: true});
        } else load({name: EVENTS.find(([, date]) => value === date)[0], date: value, coin: 'BTC', step: 900});
      });
    const coin = select(pairs, selected, () => { event.value = ''; });
    const step = select(STEPS, defaults.step, () => { event.value = ''; });
    const date = el('input'); date.type = 'datetime-local'; date.min = '2015-01-01T00:00'; date.max = iso(Date.now()).slice(0, 16);
    const start = action('Load window', () => {
      if (!date.value || !date.validity.valid) { date.reportValidity(); return; }
      load({name: 'Custom date', coin: coin.value, step: +step.value, date: date.value});
    });
    date.required = true; date.onchange = () => { event.value = ''; };
    controls.append(el('h3', '', 'Pick a moment'), field('Bitcoin events', event),
      el('p', 'pr-note', 'Or try a mystery chart. Take a position before revealing the market and date.'),
      el('h3', '', 'Custom window'), field('Market', coin), field('Interval', step), field('Start · UTC', date), start,
      el('p', 'pr-note', 'Starts on the preceding interval boundary. Each window requires 64 prior bars and at least one more closed candle.'));
    w.append(el('p', 'pr-note', 'Coinbase Exchange · historical USD candles. Fees are 0.05% per side. Liquidation occurs when a subsequent bar touches the isolated margin threshold. Any position still open at the last close is settled there. Funding, slippage and maintenance margin are excluded. This replay resets on reload.'));
    function setControls(cfg) {
      event.value = cfg.mystery ? 'random' : cfg.name === 'Custom date' ? '' : cfg.date;
      coin.value = cfg.mystery ? defaults.coin : cfg.coin;
      date.value = cfg.mystery ? defaults.date : cfg.date;
      step.value = cfg.step;
    }
    function stop() { clearTimeout(timer); running = false; play.textContent = 'Play'; }
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!current() || document.hidden) return stop();
        tick(); if (running) schedule();
      }, 1000 / visit.speed);
    }
    function tick() {
      if (!loaded() || ended()) return;
      const prev = r.book.history.length;
      advance(r);
      if (r.book.history.length > prev) message.textContent = r.book.history[0].why + ' · position settled.';
      if (ended()) {
        stop(); r.revealed = true; lastCount = -1;
        message.textContent = 'Replay complete. Compare your return with holding the market.';
      }
      paint();
    }
    function paint() {
      if (!current()) return;
      const ready = loaded(), pos = r?.book.open[0];
      w.dataset.marketCoin = ready && !mystery() ? r.coin : '';
      play.disabled = next.disabled = !ready || ended(); restart.disabled = !ready;
      long.disabled = short.disabled = leverage.disabled = play.disabled || !!pos || r.book.free < .02;
      close.disabled = !pos;
      done.hidden = !mystery(); progress.hidden = !ready;
      challenge.hidden = !ready || (!r.guess && (!mystery() || r.index + 20 >= r.bars.length));
      if (!challenge.hidden) {
        const outcome = prediction(r);
        choices.hidden = !!outcome;
        const direction = outcome?.dir === 1 ? 'Higher' : 'Lower';
        prompt.textContent = !outcome ? 'Where will the close be in 20 bars?' :
          outcome.pending ? direction + ' · ' + outcome.pending + ' bars to go' :
          outcome.result + ' · You chose ' + direction.toLowerCase() + '. The price moved ' + pct(outcome.change) + ' over 20 bars.';
      }
      if (!ready) { display(null, status.textContent); return; }
      const q = replayMark(r), b = r.book, s = summary(b, {[r.coin]: q}), hold = (q.price / r.bars[SEED - 1].c - 1) * 100;
      const granularity = STEPS.find(([s]) => s === r.step)[1];
      title.textContent = mystery() ? 'Mystery · ' + granularity : r.name + ' · ' + r.coin + '/USD · ' + granularity;
      progress.max = r.bars.length - SEED;
      // Set the maximum first, otherwise browsers clamp values to the previous run's length.
      progress.value = r.index + 1 - SEED;
      status.textContent = (mystery() ? '' : stamp(q.t) + ' UTC · ') + progress.value + ' / ' + progress.max + ' steps';
      stats(kpi, [['Close', px(q.price)], ['Equity', usd(s.equity)], ['Return', pct(s.ret), tone(s.ret)], ['Buy & hold', pct(hold), tone(hold)],
        ['Position', pos ? side(pos) + ' ' + pos.lev + '×' : 'Flat'], ['Open P&L', pos ? usd(s.pnl) : '—', tone(s.pnl)]]);
      display({bars: visible(r), step: r.step, quote: q.price, entry: pos?.entry, mystery: mystery()});
      positions.hidden = !pos;
      if (pos) positions.textContent = side(pos) + ' · Entry ' + px(pos.entry) + ' · Margin ' + usd(pos.margin) + ' · Liquidation ' + (pos.liq ? px(pos.liq) : '—');
      if (lastCount !== b.history.length) { lastCount = b.history.length; tradeLog(history, b, mystery()); }
    }
    function replaceOK() {
      if (!r || (!r.book.history.length && !r.book.open.length)) return true;
      stop(); return window.confirm('Replace this simulated account and its replay history?');
    }
    async function load(cfg) {
      if (!replaceOK()) { setControls(r); return; }
      stop(); setControls(cfg);
      const id = ++request;
      r = visit.run = null; lastCount = -1;
      title.textContent = cfg.name; status.textContent = 'Loading Coinbase history…'; message.textContent = '';
      kpi.replaceChildren(); history.replaceChildren(); positions.replaceChildren(); paint();
      const ms = cfg.step * 1000, anchor = Math.floor(Date.parse(cfg.date + 'Z') / ms) * ms;
      try {
        const bars = await series(cfg.coin, cfg.step, anchor);
        if (!current() || id !== request) return;
        r = visit.run = {...cfg, bars, index: SEED - 1, book: book(10000)};
        paint();
      } catch {
        if (!current() || id !== request) return;
        status.textContent = 'Incomplete or unavailable history. Try a different market, interval or date.';
        message.replaceChildren(action('Retry history', () => load(cfg))); paint();
      }
    }
    if (r) { setControls(r); paint(); }
    else load(selected === 'BTC' ? defaults : {...defaults, name: 'Custom date'});
  }
  PG.add('paper', 'Margin practice', paperPage);
  PG.add('replay', 'Market replay', replayPage);
  T.PAGE_NAMES.push('PAPER', 'REPLAY');
});
