/* Hyperliquid perpetuals · public candles only. Share Terminal's candle parser and Wilder RSI.
 * Completed UTC days for statistics. Never fill a missing close or treat a gap as a daily return. */
(function (root) {
  'use strict';
  const DAY = 86400000;
  const intervals = {'1m':60000, '5m':300000, '15m':900000, '1h':3600000, '4h':14400000, '1d':DAY, '1w':7 * DAY};
  const ranges = {'1D':['15m',96], '1W':['1h',168], '1M':['4h',180], '3M':['1d',90], '1Y':['1d',365]};
  const finite = Number.isFinite, change = (a, b) => 100 * (b / a - 1);
  const avg = a => a.reduce((sum, v) => sum + v, 0) / a.length;
  const pxFormat = new Intl.NumberFormat('en-US', {maximumSignificantDigits:7});
  const compactFormat = new Intl.NumberFormat('en-US', {notation:'compact', maximumSignificantDigits:4});
  const price = v => finite(v) ? pxFormat.format(v) : '—', vol = v => finite(v) ? compactFormat.format(v) : '—';
  const pct = (v, d = 2, sign = true) => {
    if (!finite(v)) return '—';
    const text = v.toFixed(d);
    return Number(text) === 0 ? (0).toFixed(d) + '%' : (v > 0 && sign ? '+' : '') + text + '%';
  };
  const tone = v => v > 0 ? 'pp-up' : v < 0 ? 'pp-down' : '';
  const utc = (t, short = false) => new Date(t).toISOString().slice(0, short ? 10 : 16).replace('T', ' ');
  function bars(raw, coin, interval, now) {
    const byTime = new Map();
    for (const x of Array.isArray(raw) ? raw : [raw]) {
      if (x?.s !== coin || x.i !== interval) continue;
      const r = root.FynxLiveFeed.candle(x);
      if (r && Number.isSafeInteger(r.t) && r.t >= 0 && r.t <= now &&
          r.h >= Math.max(r.o, r.c) && r.l <= Math.min(r.o, r.c)) byTime.set(r.t, r);
    }
    return Array.from(byTime.values()).sort((a, b) => a.t - b.t);
  }
  function dayRange(rows, interval, now) {
    const width = intervals[interval], end = Math.floor(now / width) * width;
    if (width > DAY || !Number.isInteger(DAY / width)) return null;
    const lastDay = rows.filter(c => c.t >= end - DAY && c.t < end);
    if (lastDay.length !== DAY / width || lastDay.some((c,i) => c.t !== end - DAY + i * width)) return null;
    return {end,high:Math.max(...lastDay.map(c => c.h)),low:Math.min(...lastDay.map(c => c.l))};
  }
  function rolling(a, n, fn) {
    return a.map((_, i) => {
      if (i < n - 1) return null;
      const chunk = a.slice(i + 1 - n, i + 1);
      return chunk.every(finite) ? fn(chunk) : null;
    });
  }
  function deviation(a, sample) {
    const mean = avg(a);
    return Math.sqrt(a.reduce((sum, x) => sum + (x - mean) ** 2, 0) / (a.length - (sample ? 1 : 0)));
  }
  function volatility(rows, n) {
    const returns = rows.map((r, i) => i && r.t === rows[i - 1].t + DAY ? Math.log(r.c / rows[i - 1].c) : null);
    return rolling(returns, n, values => 100 * Math.sqrt(365) * deviation(values, true));
  }
  function fit(asset, benchmark) {
    const moves = a => {
      const d = new Map();
      a.forEach((r, i) => { if (i && r.t === a[i - 1].t + DAY) d.set(r.t, change(a[i - 1].c, r.c)); });
      return d;
    };
    const y = moves(asset), x = moves(benchmark), pairs = [];
    for (const [t, v] of y) if (x.has(t)) pairs.push({x:x.get(t), y:v, t});
    if (pairs.length < 3) return {pairs, beta:null, corr:null};
    const mx = avg(pairs.map(p => p.x)), my = avg(pairs.map(p => p.y));
    let xx = 0, yy = 0, xy = 0;
    for (const p of pairs) { xx += (p.x - mx) ** 2; yy += (p.y - my) ** 2; xy += (p.x - mx) * (p.y - my); }
    const beta = xx > 0 ? xy / xx : null;
    const corr = xx > 0 && yy > 0 ? Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy))) : null;
    return {pairs, beta, corr, intercept:finite(beta) ? my - beta * mx : null};
  }
  function seasons(rows) {
    const byTime = new Map(rows.map(r => [r.t, r.c]));
    const years = [...new Set(rows.map(r => new Date(r.t).getUTCFullYear()))].reverse();
    return years.map(y => {
      function period(start, end) {
        const a = byTime.get(start - DAY), b = byTime.get(end - DAY);
        return a && b ? change(a, b) : null;
      }
      return {year:y, values:[...Array.from({length:12}, (_, i) => period(Date.UTC(y, i), Date.UTC(y, i + 1))), period(Date.UTC(y, 0), Date.UTC(y + 1, 0))]};
    });
  }
  // Estimate traded notional from each bar's typical price and allocate it by overlap with the price bands.
  function profile(rows, n = 24) {
    const used = rows.filter(r => r.v > 0);
    if (!used.length) return null;
    const lo = Math.min(...used.map(r => r.l)), hi = Math.max(...used.map(r => r.h)), step = (hi - lo) / n;
    if (!step) return null;
    const bins = Array.from({length:n}, (_, i) => ({lo:lo + i * step, hi:lo + (i + 1) * step, value:0}));
    for (const c of used) {
      const value = c.v * (c.h + c.l + c.c) / 3;
      if (c.h === c.l) bins[Math.min(n - 1, Math.floor((c.c - lo) / step))].value += value;
      else for (const b of bins) b.value += value * Math.max(0, Math.min(b.hi, c.h) - Math.max(b.lo, c.l)) / (c.h - c.l);
    }
    const total = bins.reduce((s, b) => s + b.value, 0), max = Math.max(...bins.map(b => b.value)), peak = bins.findIndex(b => b.value === max);
    let left = peak, right = peak, acc = max;
    while (acc < .7 * total && (left > 0 || right < n - 1))
      acc += (bins[left - 1]?.value ?? -1) > (bins[right + 1]?.value ?? -1) ? bins[--left].value : bins[++right].value;
    return {bins, total, max, peak, left, right};
  }

  function mount(ctx) {
    const {host, T, state:s, coin, code} = ctx, {el, btn} = T;
    const tools = el('div','pp-tools ppc-tools'), body = el('div','ppc-content');
    host.replaceChildren(tools, body);
    // Match the Live desk. Comparison series need distinct colors even for the same direction.
    const theme = getComputedStyle(host);
    const ink = ['fg','accent','muted','up','down'].map(name => theme.getPropertyValue('--pp-' + name).trim());
    ink.push('#ef9abf');
    const combined = ['COMP','HVT','BETA'].includes(code);
    if (combined) body.classList.add('ppc-combined');
    const note = t => el('div', 'pp-note ppc-note', t);
    const row = (table, cells, header = false) => {
      const tr = el('tr');
      for (const cell of cells) {
        const td = el(header ? 'th' : 'td'); td.append(cell ?? '—'); tr.append(td);
      }
      table.append(tr); return tr;
    };
    function table(labels) {
      const a = el('table','pp-table ppc-table'), head = el('thead'), data = el('tbody');
      row(head, labels, true); a.append(head, data); const box = el('div', 'ppc-scroll');
      box.append(a); body.append(box); return data;
    }
    const metric = (text, color) => { const n = el('span', '', text); n.style.color = color; return n; };
    const move = v => el('span', tone(v), pct(v));
    const action = (label, click, active, title) => {
      const b = btn(label, active ? 'pp-on' : '', click, title);
      if (active !== undefined) b.setAttribute('aria-pressed', String(!!active));
      if (title) {
        b.title = title;
        if (['MA','BOLL','RSI'].includes(label)) b.setAttribute('aria-label',label + ' · ' + title);
      }
      tools.append(b); return b;
    };
    let serial = 0, observer, unsub, unquote, frame, painter, gpRows = [], cursor = null, streamed = 0, peers = [];
    function clear() {
      serial++; observer?.disconnect(); unsub?.(); unquote?.(); unsub = unquote = null; painter = null; cursor = null;
      cancelAnimationFrame(frame);
    }
    function redraw() { cancelAnimationFrame(frame); if (painter) frame = requestAnimationFrame(painter); }
    function choices(key, values, fallback, render = load) {
      if (!values.includes(s[key])) s[key] = fallback;
      for (const x of values) action(String(x), () => { if (s[key] !== x) { s[key] = x; ctx.save?.(); render(); } }, x === s[key]);
    }
    function controls() {
      tools.replaceChildren();
      if (code === 'GP') {
        choices('interval', Object.keys(intervals), '15m');
        const study = (id, name, tip) => action(name, () => { s[id] = !s[id]; ctx.save?.(); controls(); redraw(); }, !!s[id], tip);
        study('ma','MA','20 and 50 bar simple moving averages');
        study('boll','BOLL','Bollinger bands · 20 bars ± two standard deviations');
        study('rsi','RSI','Relative strength index · Wilder smoothing over 14 bars');
        choices('style',['Bars','Line'],'Bars', () => { controls(); redraw(); });
        for (const [step, text, hint] of [[1,'−','Show more bars'],[-1,'+','Show fewer bars']])
          action(text, () => { s.zoom = Math.max(-2, Math.min(2, (s.zoom || 0) + step)); cursor = null; redraw(); }, undefined, hint);
      }
      if (code === 'COMP') choices('range',Object.keys(ranges),'1M');
      if (['CORR','BETA','VAP'].includes(code)) choices(code === 'VAP' ? 'vap' : 'days', code === 'VAP' ? ['1D','7D','30D'] : ['30D','90D','180D','365D'], code === 'VAP' ? '7D' : '90D');
      if (['COMP','CORR','BETA'].includes(code)) {
        const limit = code === 'CORR' ? 9 : code === 'BETA' ? 1 : 5;
        const defaults = ctx.markets().filter(m => m.coin !== coin && (!s.sector || s.sector === 'ALL' || s.sector === m.sector))
          .sort((a,b) => b.volume - a.volume).map(m => m.coin);
        const initial = Array.isArray(s.peers) && s.peers.some(x => x !== coin) ? s.peers : code === 'BETA' ? [] : defaults;
        peers = [...new Set([...initial, ...(!initial.length ? ['BTC','ETH','SOL','HYPE'] : [])])].filter(x => x !== coin && typeof x === 'string').slice(0, code === 'COMP' && !s.peers ? 3 : limit);
        const field = el('input','ppc-peers');
        field.value = peers.join(' '); field.setAttribute('aria-label', code === 'BETA' ? 'Benchmark contract' : 'Other contracts, separated by spaces');
        field.title = code === 'BETA' ? 'Benchmark' : 'Compare up to ' + limit + ' other contracts';
        tools.append(field);
        function apply() {
          const names = field.value.trim().split(/[,\s]+/).map(x => ctx.resolve(x));
          if (names.length > limit || names.some(x => !x || x === coin) || names.length !== new Set(names).size) {
            field.setCustomValidity('Enter up to ' + limit + ' distinct listed contracts other than ' + coin + '.'); field.reportValidity(); return;
          }
          s.peers = names; ctx.save?.(); load();
        }
        field.oninput = () => field.setCustomValidity('');
        field.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); apply(); } };
        action('Apply',apply);
      }
      if (combined) {
        const toggle = action('Table', () => {
          const show = body.classList.toggle('ppc-show-table');
          toggle.textContent = show ? 'Chart' : 'Table';
        });
        toggle.classList.add('ppc-toggle');
        body.classList.remove('ppc-show-table');
      }
      action('↻',load,undefined,'Refresh candle history');
    }
    async function load() {
      clear(); body.classList.remove('ppc-plot'); controls();
      const id = serial, now = Date.now(), today = Math.floor(now / DAY) * DAY;
      const done = ['HVT','SEAG','BETA','CORR'].includes(code);
      const [interval, count] = code === 'GP' ? [s.interval, 600] : code === 'COMP' ? ranges[s.range] :
        code === 'VAP' ? ['1h', parseInt(s.vap,10) * 24] :
        ['1d', ({HVT:455, SEAG:3654, HP:367})[code] || parseInt(s.days,10) + 1];
      const endTime = done ? today - 1 : Math.floor(now / 1000) * 1000;
      const startTime = done ? today - count * DAY : (Math.floor(now / intervals[interval]) - count + (code === 'VAP' ? 1 : 0)) * intervals[interval];
      const names = [coin, ...peers], queue = [...names], results = new Map();
      body.replaceChildren(note('Loading ' + interval + ' bars from Hyperliquid…'));
      // Keep the matrix bounded and stop queuing requests as soon as this panel changes.
      async function worker() {
        while (queue.length && id === serial) {
          const symbol = queue.shift();
          try {
            const raw = await ctx.info({type:'candleSnapshot', req:{coin:symbol, interval, startTime, endTime}});
            const data = bars(raw, symbol, interval, now).filter(r => r.t <= endTime && r.t >= startTime);
            if (data.length) results.set(symbol, data);
          } catch { /* Surface missing contracts individually below. */ }
        }
      }
      await Promise.all([worker(), worker(), worker()]);
      if (id !== serial) return;
      body.replaceChildren();
      const missing = names.filter(name => !results.has(name)), available = names.filter(name => results.has(name));
      if (missing.length) body.append(note('No candle history available for ' + missing.join(', ') + '. Use ↻ to retry.'));
      const rows = results.get(coin);
      if (!rows || (names.length > 1 && available.length < 2)) return;
      if (code !== 'GP') body.append(note('Hyperliquid · ' + interval + ' · ' + utc(rows[0].t,true) + ' – ' + utc(rows.at(-1).t,interval === '1d') + ' UTC' + (done ? ' · completed days' : ' · last bar may be open')));
      if (code === 'GP') graph(rows, interval, id);
      if (code === 'HP') history(rows,now);
      if (code === 'COMP') compare(available, results);
      if (code === 'HVT') historicVol(rows);
      if (code === 'SEAG') calendar(rows);
      if (code === 'VAP') distribution(rows.slice(-count));
      if (code === 'BETA') scatter(fit(rows, results.get(available[1]) || []), available[1]);
      if (code === 'CORR') matrix(available, results);
    }

    // Canvas uses CSS pixel coordinates. Only this panel's resize, hover and candle updates request a frame.
    function surface(label, draw) {
      body.classList.add('ppc-plot');
      const area = el('div', 'ppc-area'), canvas = el('canvas','ppc-canvas'), readout = el('div','ppc-readout');
      canvas.setAttribute('role','img'); canvas.setAttribute('aria-label',label + '. Use left and right to inspect values.');
      canvas.tabIndex = 0; area.append(canvas); body.append(readout, area);
      let hover = null, selected = -1, total = 0;
      const point = e => { hover = e.clientX - canvas.getBoundingClientRect().left; cursor = null; redraw(); };
      canvas.onpointermove = canvas.onpointerdown = point;
      canvas.onpointerleave = canvas.onblur = () => { hover = cursor = null; redraw(); };
      canvas.onkeydown = e => {
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
        e.preventDefault(); e.stopPropagation(); hover = null;
        cursor = e.key === 'Home' ? 0 : e.key === 'End' ? total - 1 : selected + (e.key === 'ArrowRight' ? 1 : -1);
        redraw();
      };
      painter = () => {
        const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(3, devicePixelRatio || 1);
        if (w < 110 || h < 100 || !canvas.isConnected) return;
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        const g = canvas.getContext('2d'), css = getComputedStyle(canvas);
        g.setTransform(dpr,0,0,dpr,0,0); g.font = css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily; g.textBaseline = 'middle'; g.lineJoin = 'round';
        const color = name => css.getPropertyValue('--pp-' + name).trim();
        const muted = color('muted'), grid = color('line'), accent = color('accent'), up = color('up'), down = color('down');
        function line(x1,y1,x2,y2,c,dash = []) {
          g.strokeStyle = c; g.lineWidth = 1; g.setLineDash(dash); g.beginPath(); g.moveTo(x1,y1); g.lineTo(x2,y2); g.stroke(); g.setLineDash([]);
        }
        function text(value,x,y,c = muted,align = 'left') { g.fillStyle = c; g.textAlign = align; g.fillText(value,x,y); }
        function path(values, x, y, c, width = 1.4) {
          g.strokeStyle = c; g.lineWidth = width; g.beginPath(); let previous = false;
          values.forEach((v,i) => {
            if (finite(v)) { if (previous) g.lineTo(x(i),y(v)); else g.moveTo(x(i),y(v)); }
            previous = finite(v);
          });
          g.stroke();
        }
        function inspect(xs) {
          total = xs.length;
          selected = cursor ?? total - 1;
          if (hover !== null) selected = xs.reduce((i, value, j) => Math.abs(value - hover) < Math.abs(xs[i] - hover) ? j : i, 0);
          selected = Math.max(0, Math.min(total - 1, selected)); return selected;
        }
        draw({g,w,h,grid,muted,accent,up,down,line,text,path,inspect,readout});
      };
      observer = new ResizeObserver(redraw); observer.observe(area); redraw();
      // Static plots may finish before the Terminal's web font is available.
      document.fonts?.ready.then(() => { if (canvas.isConnected) redraw(); });
    }
    function graph(rows, interval, id) {
      const strip = el('div','ppc-strip');
      body.append(strip); gpRows = rows; streamed = 0;
      let cached = null, highLow, nextRange = 0;
      function updateRange(now) {
        // Use 24 hours of finished bars. A 1m or weekly chart does not contain
        // that exact window, so request only 24 hourly observations in those cases.
        const useChart = ['5m','15m','1h'].includes(interval);
        const width = useChart ? intervals[interval] : intervals['1h'];
        const end = Math.floor(now / width) * width;
        nextRange = end + width;
        highLow = useChart ? dayRange(gpRows, interval, now) : null;
        if (!useChart) ctx.info({type:'candleSnapshot',req:{coin,interval:'1h',startTime:end-DAY,endTime:end-1}})
          .then(raw => {
            if (serial !== id) return;
            highLow = dayRange(bars(raw,coin,'1h',now),'1h',now); quote();
          }).catch(() => {}); // A missing high/low window must not interrupt the chart.
      }
      function quote() {
        const q = ctx.markets().find(m => m.coin === coin);
        const c = gpRows.at(-1), now = Date.now();
        if (now >= nextRange) updateRange(now);
        const status = streamed && now - streamed < 30000 ? 'Bar updated ' + new Date(streamed).toISOString().slice(11,19) : 'Last bar ' + utc(c.t).slice(5);
        const summary = [coin, 'Mark ' + price(q?.price), pct(q?.change) + ' 24h'];
        if (highLow) summary.push('24h H/L ' + price(highLow.high) + ' / ' + price(highLow.low) + ' to ' + utc(highLow.end).slice(11));
        summary.push('Oracle ' + price(q?.oracle), 'Vol $' + vol(q?.volume), 'OI $' + vol(q?.oi), 'Fund ' + pct(q?.funding,4), status + ' UTC');
        if (cached !== summary.join('|')) {
          cached = summary.join('|');
          strip.replaceChildren(...summary.map((v,i) => el(i < 2 ? 'b' : 'span', i === 2 ? tone(q?.change) : '', v)));
        }
      }
      quote();
      unquote = ctx.onTick(() => { if (serial === id) quote(); });
      unsub = ctx.stream('candle', coin, data => {
        if (id !== serial) return;
        let changed = false;
        for (const r of bars(data, coin, interval, Date.now())) {
          const last = gpRows.at(-1);
          if (r.t < last.t || (r.t === last.t && r.v < last.v)) continue;
          if (r.t === last.t) gpRows[gpRows.length - 1] = r;
          else { gpRows.push(r); if (gpRows.length > 601) gpRows.shift(); }
          changed = true;
        }
        if (changed) { streamed = Date.now(); redraw(); }
      }, {interval});
      surface(coin + ' ' + interval + ' price and volume', ({g,w,h,grid,muted,accent,up,down,line,text,path,inspect,readout}) => {
        const width = w - 74, end = h - 21, showRsi = !!s.rsi;
        const rsiHeight = showRsi ? Math.max(33, Math.round(end * .21)) : 0, volumeHeight = Math.round(end * .16);
        const volumeFloor = end - rsiHeight, bottom = volumeFloor - volumeHeight - 3;
        const gap = intervals[interval];
        const count = Math.max(12, Math.min(420, Math.round(width / 5.5 * 1.6 ** (s.zoom || 0))));
        const shown = gpRows.slice(-count), n = shown.length, closes = gpRows.map(r => r.c), piece = (period, fn) => rolling(closes,period,fn).slice(-n);
        const ma20 = s.ma || s.boll ? piece(20,avg) : [], ma50 = s.ma ? piece(50,avg) : [];
        const sd = s.boll ? piece(20,deviation) : [];
        const bands = [-2,2].map(k => sd.map((v,i) => finite(v) ? ma20[i] + k * v : null));
        const values = [...shown.flatMap(r => [r.l,r.h]), ...ma20,...ma50,...bands.flat()].filter(finite);
        const hi = Math.max(...values), lo = Math.min(...values), span = hi - lo || hi * .01;
        const step = width / n, x = i => (i + .5) * step + 4, y = v => 10 + (bottom - 16) * (hi - v + span * .03) / (span * 1.06);
        const selected = inspect(shown.map((_,i) => x(i))), latest = shown.at(-1), selectedRow = shown[selected];
        const rsi = showRsi ? root.FynxProMath.rsi(closes).slice(-n) : [];
        const info = [utc(selectedRow.t, gap >= DAY) + ' UTC', 'O ' + price(selectedRow.o), 'H ' + price(selectedRow.h), 'L ' + price(selectedRow.l), 'C ' + price(selectedRow.c),
          move(change(selectedRow.o,selectedRow.c)), 'V ' + vol(selectedRow.v)];
        if (s.ma) info.push(metric('MA20 ' + price(ma20[selected]),ink[1]),metric('MA50 ' + price(ma50[selected]),ink[0]));
        if (s.boll) info.push(metric('±2σ ' + bands.map(a => price(a[selected])).join(' / '),ink[2]));
        if (showRsi) info.push(metric('RSI14 ' + (rsi[selected]?.toFixed(1) ?? '—'),ink[2]));
        if (shown.some((r,i) => i && r.t - shown[i - 1].t !== gap)) info.push('History has gaps');
        readout.replaceChildren(...info.map(v => typeof v === 'string' ? el('span','',v) : v));
        const lastY = y(latest.c);
        for (const value of root.FynxProMath.steps(lo,hi,Math.max(2,Math.floor(bottom / 34)))) {
          const yy = y(value);
          line(2,yy,width + 5,yy,grid,[2,3]);
          if (Math.abs(lastY - yy) > 14) text(price(value),width + 9,yy);
        }
        const axisCount = Math.max(1, Math.floor(width / 82));
        for (let i = 0; i < axisCount; i++) {
          const k = Math.floor(n * (i + .45) / axisCount), t = utc(shown[k].t);
          line(x(k),3,x(k),end,grid,[2,3]);
          text(gap >= DAY ? t.slice(2,10) : gap > 900000 ? t.slice(5,13) : t.slice(11),x(k),end + 12, muted,'center');
        }
        const peak = Math.max(1e-15,...shown.map(r => r.v)), barWidth = Math.max(1,step * .7);
        shown.forEach((r,i) => {
          const center = x(i), left = center - barWidth / 2, c = r.c >= r.o ? up : down;
          g.fillStyle = c;
          if (s.style === 'Bars') {
            line(center,y(r.h),center,y(r.l),c);
            g.fillRect(left, Math.min(y(r.o),y(r.c)), barWidth, Math.max(1,Math.abs(y(r.o) - y(r.c))));
          }
          g.globalAlpha = .7;
          const height = r.v / peak * volumeHeight;
          g.fillRect(left,volumeFloor - height,barWidth,height); g.globalAlpha = 1;
        });
        if (s.style === 'Line') path(shown.map(r => r.c),x,y,latest.c >= shown[0].o ? up : down,1.7);
        if (s.ma) { path(ma20,x,y,ink[1]); path(ma50,x,y,ink[0]); }
        if (s.boll) for (const band of bands) path(band,x,y,ink[2],1);
        if (showRsi) {
          const ry = v => end - v / 100 * (rsiHeight - 2);
          for (const v of [30,70]) { line(3,ry(v),width + 5,ry(v),grid,[4,2]); text(String(v),width + 9,ry(v)); }
          path(rsi,x,ry,ink[2]);
        }
        line(2,volumeFloor,width + 4,volumeFloor,grid); text('VOL',width + 9,volumeFloor - 9);
        line(x(selected),3,x(selected),end,muted,[2,3]);
        line(2,lastY,width + 6,lastY,accent,[4,3]);
        g.fillStyle = accent; g.fillRect(width + 5,lastY - 8,69,16);
        text(price(latest.c),width + 9,lastY,'#000');
      });
    }
    function lines(dates, series) {
      if (dates.length < 2 || !series.some(a => a.values.some(finite))) return;
      surface(series.map(a => a.label).join(', ') + ' percentages', ({w,h,grid,muted,line,text,path,inspect,readout}) => {
        const values = series.flatMap(a => a.values).filter(finite);
        const lo = Math.min(0,...values), hi = Math.max(0,...values), span = hi - lo || 1;
        const width = w - 63, x = i => 6 + i * width / (dates.length - 1), y = v => 10 + (hi - v) * (h - 38) / span;
        for (const v of root.FynxProMath.steps(lo,hi,Math.max(2, Math.floor(h / 32)))) {
          line(6,y(v),width+6,y(v),v ? grid : muted,[3,3]); text(pct(v,1,false),width+10,y(v));
        }
        const k = inspect(dates.map((_,i) => x(i)));
        for (const a of series) path(a.values,x,y,a.color,1.6);
        line(x(k),5,x(k),h-22,muted,[2,3]);
        text(utc(dates[0],true),6,h-10); text(utc(dates.at(-1),true),width+5,h-10,muted,'right');
        readout.replaceChildren(el('span','',utc(dates[k]) + ' UTC'), ...series.map(a => metric(a.label + ' ' + pct(a.values[k],2,false),a.color)));
      });
    }

    function history(rows,loadedAt) {
      const newest = rows.at(-1), byTime = new Map(rows.map(r => [r.t,r.c]));
      const year = Date.UTC(new Date(newest.t).getUTCFullYear(),0,1) - DAY;
      const periods = [['1D',1],['7D',7],['30D',30],['90D',90],['YTD',null],['365D',365]];
      const strip = el('div','ppc-strip');
      for (const [label, n] of periods) {
        const start = byTime.get(n ? newest.t - n * DAY : year);
        strip.append(el('span','',label),move(start ? change(start,newest.c) : null));
      }
      body.append(strip);
      action('Save CSV', () => {
        const csv = ['date_utc,open,high,low,close,volume_base,volume_usd_estimate,trades,bar_complete'];
        for (const r of rows) csv.push([utc(r.t,true), r.o,r.h,r.l,r.c,r.v,r.v*r.c,r.n,r.t + DAY <= loadedAt].join(','));
        const link = el('a'); link.href = URL.createObjectURL(new Blob([csv.join('\r\n') + '\r\n'], {type:'text/csv;charset=utf-8'}));
        link.download = 'fynx-' + coin.replace(/[^a-z0-9-]/gi,'-') + '-daily-' + utc(newest.t,true) + '.csv';
        document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href),30000);
      });
      const data = table(['UTC day','Open','High','Low','Close','Move','Volume','Est. USD','Trades']);
      for (const r of [...rows].reverse()) {
        const previous = byTime.get(r.t - DAY);
        row(data,[utc(r.t,true),price(r.o),price(r.h),price(r.l),price(r.c),move(previous ? change(previous,r.c) : null),vol(r.v),vol(r.v*r.c),vol(r.n)]);
      }
      body.append(note('Move uses the prior daily close. Estimated USD volume uses the closing price.'));
    }
    function compare(names, results) {
      const maps = names.map(name => new Map(results.get(name).map(r => [r.t,r.c])));
      const dates = [...maps[0].keys()].filter(t => maps.every(m => m.has(t)));
      if (dates.length < 2) { body.append(note('Choose contracts with at least two matching bars.')); return; }
      const data = table(['Contract','Last','Return','High','Low']);
      const series = names.map((name,i) => {
        const values = dates.map(t => change(maps[i].get(dates[0]),maps[i].get(t)));
        row(data,[metric(name,ink[i]),price(maps[i].get(dates.at(-1))),move(values.at(-1)),move(Math.max(...values)),move(Math.min(...values))]);
        return {label:name, color:ink[i], values};
      });
      body.append(note('Close returns from ' + utc(dates[0]) + ' UTC · ' + dates.length + ' shared bars'));
      lines(dates,series);
    }
    function historicVol(rows) {
      const data = table(['Window','Latest','High','Low','Days below','Samples']);
      const series = [10,30,90].map((n,i) => {
        const values = volatility(rows,n).slice(-365), a = values.filter(finite), last = values.at(-1);
        const digits = v => pct(v,1,false);
        row(data, [metric(n + 'D', ink[i]),digits(last),digits(Math.max(...a)),digits(Math.min(...a)),
          finite(last) && a.length ? digits(100 * a.filter(x => x < last).length / a.length) : '—',a.length]);
        return {label:n + 'D',color:ink[i],values};
      });
      body.append(note('Daily log returns · sample deviation × √365 · up to 365 rolling estimates per window.'));
      if (!series.some(a => a.values.some(finite))) body.append(note('Needs 11 consecutive daily closes for the shortest window.'));
      lines(rows.slice(-365).map(r => r.t),series);
    }
    function heat(value, range, decimals = 1) {
      const node = el('span','ppc-cell ' + tone(value), finite(value) ? range === 1 ? value.toFixed(2) : pct(value,decimals) : '—');
      if (finite(value)) node.style.backgroundColor = 'color-mix(in srgb, currentColor ' + Math.round(Math.min(1,Math.abs(value) / range) * 30) + '%, transparent)';
      return node;
    }
    function calendar(rows) {
      const values = seasons(rows).filter(a => a.values.some(finite));
      if (!values.length) { body.append(note('No completed month with both month-end closes.')); return; }
      const labels = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec Year'.split(' ');
      const data = table(['Year', ...labels]);
      for (const a of values) row(data,[a.year,...a.values.map(v => heat(v,25))]);
      row(data,['Mean',...labels.map((_,i) => {
        const a = values.map(y => y.values[i]).filter(finite);
        return heat(a.length ? avg(a) : null,25);
      })]);
      body.append(note('UTC close to close. Incomplete months, years and missing endpoints are omitted.'));
    }
    function distribution(rows) {
      const p = profile(rows);
      if (!p) { body.append(note('A price range and positive volume are required.')); return; }
      const {bins,peak,max,total,left,right} = p;
      const current = ctx.markets().find(m => m.coin === coin)?.price ?? rows.at(-1).c;
      body.append(note('Peak ' + price(bins[peak].lo) + ' – ' + price(bins[peak].hi) + ' · 70% area ' + price(bins[left].lo) + ' – ' + price(bins[right].hi)));
      const data = table(['From','To','Est. USD','Share','Profile']);
      for (let i = bins.length-1; i >= 0; i--) {
        const b = bins[i], bg = el('div','ppc-track'), fill = el('div','ppc-fill');
        fill.style.width = 100 * b.value / max + '%'; bg.append(fill);
        const hit = current >= b.lo && (current < b.hi || (i === bins.length - 1 && current <= b.hi));
        const tr = row(data,[(hit ? '▸ ' : '') + price(b.lo),price(b.hi),vol(b.value),pct(100*b.value/total,1,false),bg]);
        tr.classList.toggle('ppc-value',i >= left && i <= right); tr.classList.toggle('ppc-peak',i === peak);
      }
      body.append(note('▸ latest price · ' + rows.length + ' hourly bars · volume × typical price spread evenly over each range. Blue bands include at least 70% around the peak.'));
    }
    function matrix(names, results) {
      const data = table(['Contract', ...names]);
      for (const name of names) {
        row(data, [btn(name,'',() => ctx.pick(name)), ...names.map(other => {
          const stats = fit(results.get(name),results.get(other)), cell = heat(stats.corr,1);
          cell.title = name + ' / ' + other + ' · ' + stats.pairs.length + ' matching daily returns';
          cell.setAttribute('aria-label',cell.title + ' · ' + cell.textContent);
          return cell;
        })]);
      }
      body.append(note('Pearson correlation of matched daily returns. Hover a cell for sample size. Dashes indicate fewer than three pairs or constant returns.'));
    }
    function scatter(model, benchmark) {
      const {pairs,beta,corr,intercept} = model;
      const data = table(['Benchmark','Beta','Correlation','R²','Pairs']);
      const dec = v => finite(v) ? v.toFixed(3) : '—';
      row(data,[benchmark,dec(beta),dec(corr),finite(corr) ? dec(corr * corr) : '—',pairs.length]);
      if (!finite(beta)) { body.append(note('Needs three paired daily returns and variation in the benchmark.')); return; }
      body.append(note('β ' + dec(beta) + ' · r ' + dec(corr) + ' · ' + pairs.length + ' daily returns · ' + coin + ' (Y) vs ' + benchmark + ' (X) · OLS'));
      surface('Daily return scatter',({w,h,g,grid,muted,accent,up,down,line,text,inspect,readout}) => {
        const xmax = Math.max(.01,...pairs.map(p => Math.abs(p.x))) * 1.1;
        const ymax = Math.max(.01,...pairs.map(p => Math.abs(p.y)),Math.abs(intercept) + xmax * Math.abs(beta)) * 1.1;
        const x = v => 7 + (v / xmax + 1) / 2 * (w - 65), y = v => 7 + (1 - v / ymax) / 2 * (h - 30);
        for (const tick of root.FynxProMath.steps(-xmax,xmax,Math.max(2,Math.floor(w/75)))) {
          line(x(tick),6,x(tick),h-23,tick ? grid : muted); text(pct(tick,1,false),Math.max(19,x(tick)),h-10,muted,'center');
        }
        for (const tick of root.FynxProMath.steps(-ymax,ymax,Math.max(2,Math.floor(h/32)))) {
          line(7,y(tick),w-58,y(tick),tick ? grid : muted); text(pct(tick,1,false),w-53,y(tick));
        }
        line(x(-xmax),y(intercept-xmax*beta),x(xmax),y(intercept+xmax*beta),accent);
        const k = inspect(pairs.map(p => x(p.x)));
        pairs.forEach((p,i) => {
          g.beginPath(); g.arc(x(p.x),y(p.y),i === k ? 4 : 2.25,0,Math.PI*2); g.fillStyle = i === k ? accent : p.y >= 0 ? up : down; g.fill();
        });
        readout.replaceChildren(el('span','',utc(pairs[k].t,true) + ' UTC'),el('span','',benchmark),move(pairs[k].x),el('span','',coin),move(pairs[k].y));
      });
    }
    load();
    return clear;
  }
  root.FynxPerpCharts = mount;
  if (typeof module === 'object' && module.exports) module.exports = {bars,dayRange,rolling,deviation,volatility,fit,seasons,profile};
})(typeof window !== 'undefined' ? window : globalThis);
