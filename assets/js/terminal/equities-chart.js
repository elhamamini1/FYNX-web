/* Price charts use exchange bars, never the synthetic markets on the LIVE desk. */
(window.FynxTerminalPlugins ||= []).push((T) => {
  'use strict';
  const E = window.FynxEquityCore,
    {el, fmt, finite} = T;
  const palette = ['#ffc462', '#ac9bff', '#4ad3ed', '#ffa295', '#98de8a', '#f393db', '#a7c4ea'];
  const green = '#33d3a0',
    red = '#ff746f',
    muted = '#a0afba';
  const px = (n) => (finite(n) ? fmt(n, n < 1 ? 4 : 2) : '—');
  const compact = (n) => (finite(n) ? n.toLocaleString('en-US', {notation: 'compact', maximumFractionDigits: 2}) : '—');
  function plot(host, rows, p, extra, context) {
    const {sym, stamp, source, other, options, onCleanup} = context;
    const wrap = el('div', 'eq-plot'),
      canvas = el('canvas'),
      read = el('div', 'eq-read'),
      legend = el('div', 'eq-legend'),
      foot = el('small', 'eq-caption');
    const g = canvas.getContext('2d');
    const start = E.start(rows, p.range);
    let first = start,
      cursor = null,
      offset = 0,
      last = rows.length,
      key = '',
      lines,
      comp;
    const candles = rows.slice(start).every((r) => finite(r.open)),
      volume = rows.slice(start).some((r) => finite(r.volume));
    const type = candles ? p.style : p.style === 'Area' ? 'Area' : 'Line';
    const interval = {'1D': '5 min', '5D': '30 min', '5Y': 'weekly', '10Y': 'monthly'}[p.range] || 'daily';
    const intervalNote = context.fallback
      ? ' · fallback'
      : ['1D', '5D'].includes(p.range)
        ? ' · exchange time'
        : ' · adjusted';
    const op = options?.expiries?.find((x) => x.dte >= 0 && finite(x.straddle));
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute(
      'aria-label',
      sym + ' ' + p.range + ' ' + type + ' chart. Arrow keys inspect bars. Plus and minus zoom. Home resets.'
    );
    wrap.append(canvas);
    host.replaceChildren(read, legend, wrap, foot);
    function compute() {
      if (key === first + '-' + last) return;
      key = first + '-' + last;
      lines = window.FynxEquityStudies(rows, p.indicators, p.lower, first, p);
      comp = p.compare && other ? E.relative(rows.slice(first, last), other) : null;
      const add = (name, value) => {
        if (finite(value)) lines.top.push({name, values: rows.map(() => value), mode: 'level'});
      };
      if (p.indicators.includes('walls')) {
        add('Call wall', options?.flow?.callWall);
        add('Put wall', options?.flow?.putWall);
        add('Gamma flip', options?.flow?.flip);
      }
      if (p.indicators.includes('move') && op && finite(options.price)) {
        add('ATM +', options.price + op.straddle);
        add('ATM −', options.price - op.straddle);
      }
      const notes = [];
      if (p.indicators.includes('regime')) {
        const index = last - 1,
          ma = (n) => (index >= n - 1 ? rows.slice(last - n, last).reduce((s, r) => s + r.close / n, 0) : null);
        const a = ma(20),
          b = ma(50),
          v = rows[index].close;
        notes.push(
          !finite(b)
            ? 'MA trend needs 50 bars'
            : v > a && a > b
              ? 'Up · close > MA20 > MA50'
              : v < a && a < b
                ? 'Down · close < MA20 < MA50'
                : 'Mixed · close vs MA20 and MA50'
        );
      }
      if (p.indicators.includes('journal'))
        notes.push(T.S.journal?.status === 'ready' ? 'Journal dates · daily bars only' : 'Journal unavailable');
      if (comp)
        lines.top.push({
          name: p.compare + ' rebased',
          values: rows.map((_, i) => comp.values[i - first] ?? NaN),
          color: '#61c7ff'
        });
      if (p.compare) notes.push(comp ? p.compare + ' rebased on ' + comp.first : 'No aligned ' + p.compare + ' bars');
      if (!candles && p.style !== 'Line') notes.push('Close only');
      if (!volume && p.volume) notes.push('Volume unavailable');
      if (p.indicators.includes('walls') || p.indicators.includes('move')) {
        notes.push(
          options
            ? 'Cboe ' + stamp(options.asOf) + (op && p.indicators.includes('move') ? ' · expiry ' + op.date : '')
            : 'Options unavailable'
        );
        if (options && p.indicators.includes('move') && !op) notes.push('Straddle unavailable');
        if (options && p.indicators.includes('walls') && !finite(options.flow?.callWall)) notes.push('Walls unavailable');
      }
      if (p.indicators.includes('profile')) notes.push('Volume binned by close');
      if (p.indicators.includes('vwap')) notes.push('VWAP · ' + p.anchor + ' · typical price');
      if (p.indicators.includes('zig')) notes.push('Zig zag can repaint');
      if (lines.top.concat(lines.bottom).some((s) => !s.values.slice(first, last).some(finite)))
        notes.push('— insufficient bars or inputs');
      foot.textContent = [source, interval + intervalNote, ...notes].join(' · ');
      foot.title = foot.textContent;
    }
    function draw() {
      const w = wrap.clientWidth,
        H = wrap.clientHeight;
      if (w < 90 || H < 60) return;
      compute();
      const dpr = Math.min(3, devicePixelRatio || 1);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(H * dpr);
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, H);
      const W = w - 65,
        N = last - first,
        step = W / N,
        x = (i) => (i - first + 0.5) * step;
      const vs = p.volume && volume ? Math.max(14, H * 0.14) : 0,
        bs = lines.bottom.length ? Math.max(25, H * 0.22) : 0;
      const main = Math.max(26, H - 20 - vs - bs),
        slice = rows.slice(first, last);
      const vals = slice.flatMap((b) => (type === 'Candles' || type === 'OHLC' ? [b.high, b.low] : [b.close]));
      for (const line of lines.top) vals.push(...line.values.slice(first, last).filter(finite));
      const lo = Math.min(...vals),
        hi = Math.max(...vals),
        pad = (hi - lo || hi * 0.02) * 0.08;
      const y = (v) => 3 + ((hi + pad - v) / (hi - lo + 2 * pad)) * (main - 6);
      function stroke(a, b, c, d, color, width = 1, dash = false) {
        g.beginPath();
        g.setLineDash(dash ? [3, 3] : []);
        g.strokeStyle = color;
        g.lineWidth = width;
        g.moveTo(a, b);
        g.lineTo(c, d);
        g.stroke();
        g.setLineDash([]);
      }
      function text(t, a, b, color = muted, align = 'left') {
        g.fillStyle = color;
        g.font = '11px ui-monospace, monospace';
        g.textBaseline = 'middle';
        g.textAlign = align;
        g.fillText(t, a, b, a > W ? 58 : W);
      }
      const close = rows[last - 1].close,
        ink = close >= rows[first].close ? green : red;
      const tagY = E.clamp(y(close), 8, main - 8);
      const ticks = Math.max(2, Math.floor(main / 44));
      for (let i = 0; i <= ticks; i++) {
        const v = lo + ((hi - lo) * i) / ticks;
        stroke(0, y(v), W, y(v), '#202b30');
        if (Math.abs(y(v) - tagY) > 15) text(px(v), W + 6, y(v));
      }
      const xticks = Math.max(2, Math.floor(W / 85));
      for (let i = 0; i < xticks; i++) {
        const k = first + Math.round((i * (N - 1)) / (xticks - 1)),
          d = rows[k].date;
        stroke(x(k), 0, x(k), H - 17, '#162328');
        text(
          d.includes('T')
            ? p.range === '1D'
              ? d.slice(11)
              : d.slice(5, 10)
            : ['2Y', '5Y', '10Y'].includes(p.range)
              ? d.slice(0, 7)
              : d.slice(5),
          x(k),
          H - 7,
          muted,
          !i ? 'left' : i === xticks - 1 ? 'right' : 'center'
        );
      }
      if (p.indicators.includes('profile') && volume) {
        const bins = Array(24).fill(0);
        slice.forEach((r) => {
          if (finite(r.volume)) bins[Math.min(23, Math.floor(((r.close - lo) / (hi - lo || 1)) * 24))] += r.volume;
        });
        const peak = Math.max(...bins, 1);
        g.fillStyle = '#304b685f';
        bins.forEach((v, i) =>
          g.fillRect(0, y(lo + ((hi - lo) * (i + 1)) / 24), (W * 0.33 * v) / peak, Math.max(1, (y(lo) - y(hi)) / 24 - 1))
        );
      }
      const mv = Math.max(...slice.map((b) => b.volume || 0), 1);
      for (let i = first; i < last; i++) {
        const b = rows[i],
          up = b.close >= (b.open ?? rows[i - 1]?.close ?? b.close),
          color = up ? green : red;
        const body = Math.max(1, step * 0.68),
          cx = x(i);
        g.fillStyle = color;
        if (type === 'Candles' || type === 'OHLC') {
          stroke(cx, y(b.high), cx, y(b.low), color, Math.min(1.3, Math.max(0.6, step * 0.38)));
          if (type === 'Candles')
            g.fillRect(cx - body / 2, Math.min(y(b.open), y(b.close)), body, Math.max(1, Math.abs(y(b.open) - y(b.close))));
          else {
            stroke(cx - body / 2, y(b.open), cx, y(b.open), color);
            stroke(cx, y(b.close), cx + body / 2, y(b.close), color);
          }
        }
        if (vs && finite(b.volume)) {
          g.globalAlpha = 0.5;
          g.fillRect(cx - body / 2, main + vs, body, (-b.volume / mv) * (vs - 2));
          g.globalAlpha = 1;
        }
      }
      const plotLine = ({values, mode, color}, index, Y) => {
        const ink = color || palette[index % palette.length];
        g.strokeStyle = ink;
        g.fillStyle = ink;
        g.beginPath();
        let active = false;
        for (let i = first; i < last; i++) {
          const v = values[i];
          if (!finite(v)) {
            if (mode !== 'join') active = false;
            continue;
          }
          if (mode === 'dot') {
            g.fillRect(x(i) - 1, Y(v) - 1, 2, 2);
            continue;
          }
          if (mode === 'bar') {
            g.fillStyle = v >= 0 ? green : red;
            g.fillRect(x(i) - step * 0.35, Y(0), step * 0.7, Y(v) - Y(0));
            continue;
          }
          if (active) g.lineTo(x(i), Y(v));
          else g.moveTo(x(i), Y(v));
          active = true;
        }
        if (mode === 'level') g.setLineDash([4, 4]);
        g.lineWidth = mode === 'base' ? 1.8 : 1.2;
        g.stroke();
        g.setLineDash([]);
        if (mode === 'base' && type === 'Area') {
          g.lineTo(x(last - 1), main);
          g.lineTo(x(first), main);
          g.closePath();
          const fill = g.createLinearGradient(0, 0, 0, main);
          fill.addColorStop(0, ink + '50');
          fill.addColorStop(1, ink + '04');
          g.fillStyle = fill;
          g.fill();
        }
      };
      if (p.indicators.includes('journal') && interval === 'daily' && T.S.journal?.status === 'ready') {
        const days = new Set((T.S.journal.trades || []).filter((t) => E.ticker(t.symbol) === sym).map((t) => t.date));
        for (let i = first; i < last; i++) if (days.has(rows[i].date)) text('◆', x(i), main - 5, '#f6d87d', 'center');
      }
      if (type === 'Area' || type === 'Line') plotLine({values: rows.map((r) => r.close), mode: 'base', color: ink}, 0, y);
      lines.top.forEach((s, i) => plotLine(s, i, y));
      stroke(0, y(close), W, y(close), ink, 1, true);
      g.fillStyle = ink;
      g.fillRect(W + 1, tagY - 8, 63, 16);
      text(px(close), W + 5, tagY, '#071317');
      if (vs) text(compact(mv), W + 5, main + vs / 2);
      if (bs) {
        const all = lines.bottom.flatMap((s) => s.values.slice(first, last).filter(finite));
        const min = Math.min(0, ...all),
          max = Math.max(0, ...all);
        const Y = (v) => main + vs + 3 + ((max - v) / (max - min || 1)) * (bs - 7);
        stroke(0, main + vs + 1, W, main + vs + 1, '#354046');
        if (all.length) {
          text(compact(max), W + 5, main + vs + 6);
          text(compact(min), W + 5, main + vs + bs - 6);
        }
        lines.bottom.forEach((s, i) => plotLine(s, i, Y));
      }
      const i = cursor === null ? last - 1 : E.clamp(cursor, first, last - 1),
        b = rows[i];
      if (cursor !== null) {
        stroke(x(i), 0, x(i), H - 17, '#bcd1db', 1, true);
        stroke(0, y(b.close), W, y(b.close), '#7995a3', 1, true);
      }
      const line = [
        b.date.replace('T', ' '),
        ...[...(candles ? ['open', 'high', 'low'] : []), 'close'].map((k) => k[0].toUpperCase() + ' ' + px(b[k])),
        ...(vs ? ['V ' + compact(b.volume)] : [])
      ];
      read.textContent = line.join('   ');
      read.title = read.textContent;
      const items = [];
      const change = 100 * (close / rows[first].close - 1);
      const move = el('span', '', T.signed(change, 2, '%') + ' visible');
      move.style.color = ink;
      items.push(move);
      for (const series of [lines.top, lines.bottom])
        series.forEach((s, j) => {
          const label = el('span', '', s.name + ' ' + (finite(s.values[i]) ? compact(s.values[i]) : '—'));
          label.style.color = s.color || palette[j % palette.length];
          items.push(label);
        });
      legend.replaceChildren(...items);
      legend.hidden = !items.length;
    }
    const resize = new ResizeObserver(draw);
    resize.observe(wrap);
    onCleanup(() => resize.disconnect());
    function zoom(factor) {
      const n = E.clamp(Math.round((last - first) * factor), Math.min(10, rows.length), rows.length);
      const center = cursor ?? last - 1,
        ratio = (center - first) / (last - first);
      first = E.clamp(Math.round(center - ratio * n), 0, rows.length - n);
      last = first + n;
      cursor = null;
      draw();
    }
    const reset = () => {
      first = start;
      last = rows.length;
      cursor = null;
      draw();
    };
    extra.append(
      context.button('−', () => zoom(1.5), 'Zoom out'),
      context.button('+', () => zoom(0.7), 'Zoom in'),
      context.button('Fit', reset, 'Reset zoom')
    );
    let drag;
    canvas.onpointerdown = (e) => {
      if (e.pointerType !== 'touch') {
        canvas.setPointerCapture(e.pointerId);
        drag = {x: e.clientX, first, last};
      }
    };
    canvas.onpointerup = canvas.onpointercancel = () => {
      drag = null;
    };
    canvas.onpointerleave = () => {
      cursor = null;
      draw();
    };
    canvas.onpointermove = (e) => {
      const dx = (last - first) / (wrap.clientWidth - 65);
      if (drag) {
        offset = E.clamp(Math.round((drag.x - e.clientX) * dx), -drag.first, rows.length - drag.last);
        first = drag.first + offset;
        last = drag.last + offset;
      }
      cursor = E.clamp(first + Math.floor(e.offsetX * dx), first, last - 1);
      draw();
    };
    canvas.onwheel = (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        zoom(e.deltaY > 0 ? 1.25 : 0.8);
      }
    };
    canvas.onkeydown = (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', '+', '-', '='].includes(e.key)) return;
      e.preventDefault();
      if (e.key === 'Home') return reset();
      if (e.key.length === 1) return zoom(e.key === '-' ? 1.5 : 0.7);
      cursor =
        e.key === 'End' ? last - 1 : E.clamp((cursor ?? last - 1) + (e.key === 'ArrowLeft' ? -1 : 1), first, last - 1);
      draw();
    };
    draw();
  }
  T.equityChart = plot;
});
