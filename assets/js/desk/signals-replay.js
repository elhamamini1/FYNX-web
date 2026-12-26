/* /markets/chart-replay: practise on past daily charts, one bar at a time. Nothing after the current bar is ever drawn. */
(function () {
  'use strict';
  const U = window.FynxSignalsUI; if (!U) return;
  const {S, D, el, finite} = U, KEY = 'fynx.chart-replay.1', LENGTH = 100, SHOWN = 90, SPEEDS = [['1200', 'Slow'], ['600', 'Normal'], ['220', 'Fast']];
  let choice = 'any', blind = true, speed = '600', run = null, symbol = '', bars = [], timer = 0, width = 0, turn = 0;
  const past = () => { const v = D.store.get(KEY, []); return Array.isArray(v) ? v.filter(r => r && finite(r.result) && finite(r.hold)).slice(0, 100) : []; };
  const hidden = () => blind && !run.done, scale = () => hidden() ? 100 / bars[run.start].close : 1;
  const show = v => hidden() ? D.num(v * scale(), 1) : U.price(v);
  const stop = () => { clearInterval(timer); timer = 0; };
  function candles() {
    const box = U.$('sg-candles'), w = width = Math.max(280, box.clientWidth), h = w < 560 ? 280 : 400, list = run.visible(SHOWN), first = run.index - list.length + 1, k = scale(), all = bars.slice(0, run.index + 1).map(b => b.close), averages = [[20, U.PALETTE[1]], [50, U.PALETTE[2]]].map(([n, color]) => ({color, v: S.smaSeries(all, n).slice(first)}));
    let lo = Math.min(...list.map(b => b.low)) * k, hi = Math.max(...list.map(b => b.high)) * k; for (const a of averages) for (const v of a.v) if (finite(v)) { lo = Math.min(lo, v * k); hi = Math.max(hi, v * k); } const pad = (hi - lo) * .06 || 1; lo -= pad; hi += pad;
    const marks = S.ticks(lo, hi, 5), text = v => hidden() ? D.num(v, v < 10 ? 2 : 0) : v >= 10000 ? D.compact(v, 1) : v.toLocaleString('en-US', {maximumSignificantDigits: 5}), left = 8, right = w - Math.max(...marks.map(v => text(v).length)) * 6.6 - 16, slot = (right - left) / (SHOWN + 6), X = i => left + slot * (i + .5 + SHOWN - list.length), Y = v => 8 + (hi - v * k) / (hi - lo) * (h - 34);
    const pic = U.svg('svg', {viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': `${hidden() ? 'A hidden market' : U.MARKETS[symbol]}, last ${list.length} daily bars. Latest close ${show(bars[run.index].close)}.`});
    for (const v of marks) pic.append(U.svg('line', {x1: left, x2: right, y1: Y(v / k), y2: Y(v / k), class: 'md-gridline', stroke: 'var(--line)'}), U.svg('text', {x: right + 7, y: Y(v / k) + 4}, text(v)));
    list.forEach((b, i) => { const c = b.close >= b.open ? 'up' : 'down', x = X(i), top = Y(Math.max(b.open, b.close)), tall = Math.max(1, Math.abs(Y(b.open) - Y(b.close))); pic.append(U.svg('line', {x1: x, x2: x, y1: Y(b.high), y2: Y(b.low), class: c, 'stroke-width': 1}), U.svg('rect', {x: x - slot * .34, y: top, width: slot * .68, height: tall, class: c, 'stroke-width': 0})); });
    for (const a of averages) { let d = '', pen = false; a.v.forEach((v, i) => { if (!finite(v)) { pen = false; return; } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); pen = true; }); if (d) pic.append(U.svg('path', {d, fill: 'none', stroke: a.color, 'stroke-width': 1.6})); }
    if (run.entry && run.entry * k > lo && run.entry * k < hi) pic.append(U.svg('line', {x1: left, x2: right, y1: Y(run.entry), y2: Y(run.entry), class: 'entry'}), U.svg('text', {x: left + 4, y: Y(run.entry) - 5, class: 'entrytext'}, (run.side > 0 ? 'Bought at ' : 'Sold short at ') + show(run.entry)));
    const step = Math.max(1, Math.round(list.length / (w < 560 ? 2 : 5))); for (let i = Math.floor(step / 2); i < list.length; i += step) pic.append(U.svg('text', {x: X(i), y: h - 6, 'text-anchor': 'middle'}, hidden() ? 'Bar ' + String(first + i - run.start).replace('-', '−') : U.date(list[i].time)));
    box.replaceChildren(pic);
  }
  function record() { const s = run.summary(); D.store.set(KEY, [{at: new Date().toISOString(), symbol, from: bars[run.start].time.slice(0, 10), result: +s.result.toFixed(2), hold: +s.hold.toFixed(2), trades: s.trades}, ...past()].slice(0, 100)); }
  const act = f => { if (!run || run.done) return; f(); paint(); };
  function next() { if (!run || run.done) return stop(); run.step(); if (run.done) { stop(); record(); } paint(); if (run.done) U.$('sg-result').focus({preventScroll: true}); }
  function toggle() { if (timer) stop(); else if (run && !run.done) timer = setInterval(next, +speed); controls(); }
  function controls() {
    const b = (text, cls, f, on, off) => el('button', {type: 'button', class: cls + (on ? ' on' : ''), 'aria-pressed': on == null ? null : String(on), disabled: off, 'data-do': text, onclick: () => { f(); if (!U.host.contains(document.activeElement)) U.host.querySelector(`[data-do="${text}"]`)?.focus(); }}, text), over = run.done;
    U.$('sg-controls').replaceChildren(b('Next bar', 'md-primary', next, null, over), b(timer ? 'Pause' : 'Play', '', toggle, null, over), b('Buy', 'buy', () => act(() => run.open(1)), run.side > 0, over), b('Sell short', 'sell', () => act(() => run.open(-1)), run.side < 0, over), b('Close', '', () => act(() => run.close()), null, over || !run.side), b('New chart', '', deal, null, false));
  }
  function paint() {
    const s = run.summary(); candles(); controls();
    U.$('sg-score').replaceChildren(U.stats([['Balance', D.money(run.value), U.signed(s.result) + ' since the start', U.tone(+s.result.toFixed(2))], ['Position', run.side > 0 ? 'Long' : run.side < 0 ? 'Short' : 'None', run.entry ? U.signed(run.side * S.pctChange(bars[run.index].close, run.entry)) + ' on this trade' : 'Waiting'], ['Holding instead', U.signed(s.hold), 'Bought at the first bar', U.tone(+s.hold.toFixed(2))], ['Bars left', String(run.left), `of ${LENGTH}`]]));
    const out = U.$('sg-result'); if (!run.done) { out.replaceChildren(); return; }
    const gap = s.result - s.hold;
    out.replaceChildren(el('div', {class: 'md-panel sg-answer'}, el('p', null, `It was ${U.MARKETS[symbol]}, ${U.date(bars[run.start].time)} to ${U.date(bars[run.end].time)}`), el('strong', {class: U.tone(s.result)}, U.signed(s.result)), el('p', null, `Holding made ${U.signed(s.hold)}. You finished ${D.num(Math.abs(gap))} points ${gap >= 0 ? 'ahead' : 'behind'}.`), el('p', null, s.trades ? `${s.trades} ${s.trades === 1 ? 'trade' : 'trades'}, ${s.wins} with a gain. The deepest fall from a high was ${U.signed(s.fall)}.` : 'You made no trades.')),
      run.trades.length ? U.table('Trades in this run', [{label: 'Trade', cell: t => t.side > 0 ? 'Long' : 'Short'}, {label: 'Opened', cell: t => U.date(bars[t.from].time)}, {label: 'Closed', cell: t => U.date(bars[t.to].time)}, {label: 'In', num: true, cell: t => U.price(t.entry)}, {label: 'Out', num: true, cell: t => U.price(t.exit)}, {label: 'Result', num: true, cell: t => U.change(t.result)}], run.trades) : ''); history();
  }
  function history() {
    const list = past(), box = U.$('sg-history'); if (!list.length) { box.replaceChildren(el('p', {class: 'sg-note'}, 'Finish a chart and it appears here. Results stay in this browser.')); return; }
    const you = S.mean(list.map(r => r.result)), hold = S.mean(list.map(r => r.hold)), ahead = list.filter(r => r.result > r.hold).length;
    box.replaceChildren(U.stats([['Charts finished', String(list.length), list.length < 20 ? `${20 - list.length} more before the average means much` : 'Up to 100 are kept'], ['Your average', U.signed(you), 'per chart', U.tone(you)], ['Holding average', U.signed(hold), 'on the same charts', U.tone(hold)], ['Beat holding', `${ahead} of ${list.length}`, 'charts']]),
      U.table('Finished charts', [{label: 'Market', cell: r => U.MARKETS[r.symbol] || r.symbol}, {label: 'Starts', cell: r => U.date(r.from)}, {label: 'You', num: true, cell: r => U.change(r.result)}, {label: 'Holding', num: true, cell: r => U.change(r.hold)}, {label: 'Trades', num: true, cell: r => String(r.trades)}], list.slice(0, 10)),
      el('div', {class: 'md-tools sg-bar'}, U.save('fynx-chart-replay.csv', () => [['Finished', 'Market', 'Chart starts', 'Result %', 'Holding %', 'Trades'], ...past().map(r => [r.at, U.MARKETS[r.symbol] || r.symbol, r.from, r.result, r.hold, r.trades])]), el('button', {type: 'button', onclick: e => { if (e.target.dataset.sure) { D.store.set(KEY, []); history(); } else { e.target.dataset.sure = '1'; e.target.textContent = 'Press again to clear results'; } }}, 'Clear results')));
  }
  async function deal() {
    stop(); const mine = ++turn, keys = Object.keys(U.MARKETS), id = choice === 'any' ? keys[Math.floor(Math.random() * keys.length)] : choice, status = U.$('sg-status'); status.textContent = 'Loading a chart…'; status.className = 'md-meta';
    let f; try { f = await U.archive(id); } catch (e) { if (mine !== turn) return; if (!run) throw e; status.textContent = 'That chart could not be loaded. Press New chart to try again.'; status.className = 'md-meta md-warn'; return; }
    if (mine !== turn) return; const list = U.sessions(id, f.bars).filter(b => [b.open, b.high, b.low, b.close].every(v => finite(v) && v > 0)); if (list.length < 400) throw new Error('short history');
    symbol = id; bars = list; run = S.replay(list, 140 + Math.floor(Math.random() * (list.length - LENGTH - 142)), LENGTH); status.textContent = `${LENGTH} daily bars to play. The blue line is the 20-day average and the orange line the 50-day.${blind ? ' Prices are rescaled to 100 at the start.' : ''}`; paint();
  }
  U.boot(async () => {
    if (U.$('sg-candles')) return; const want = U.param('symbol')?.toUpperCase(); if (U.MARKETS[want]) choice = want;
    U.show(el('div', {class: 'md-tools sg-bar'}, U.select('Market', [['any', 'Surprise me'], ...Object.entries(U.MARKETS)], choice, v => { choice = v; deal().catch(() => {}); }), U.select('Play speed', SPEEDS, speed, v => { speed = v; if (timer) { stop(); toggle(); } }), el('label', {class: 'sg-check'}, el('input', {type: 'checkbox', checked: true, onchange: e => { blind = e.target.checked; if (run) paint(); }}), 'Hide market and dates')),
      el('div', {id: 'sg-candles', class: 'sg-candles'}), el('div', {id: 'sg-controls', class: 'sg-controls', role: 'group', 'aria-label': 'Replay controls'}), el('p', {class: 'md-meta'}, 'Keys: → next bar, B buy, S sell short, C close, P play or pause.'), el('div', {id: 'sg-score'}), el('div', {id: 'sg-result', tabindex: '-1', 'aria-live': 'polite'}), U.section('Your record', null, el('div', {id: 'sg-history'})));
    history(); await deal();
    new ResizeObserver(() => { if (run && Math.abs(U.$('sg-candles').clientWidth - width) > 1) requestAnimationFrame(candles); }).observe(U.$('sg-candles'));
    document.addEventListener('keydown', e => { if (e.altKey || e.ctrlKey || e.metaKey || e.repeat && e.key !== 'ArrowRight' || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || !U.host.contains(e.target) && e.target !== document.body) return; const f = {ArrowRight: next, b: () => act(() => run.open(1)), s: () => act(() => run.open(-1)), c: () => act(() => run.close()), p: toggle}[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (f && run) { e.preventDefault(); f(); } });
    document.addEventListener('visibilitychange', () => { if (document.hidden && timer) { stop(); controls(); } });
  });
})();
