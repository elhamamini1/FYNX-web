/* Shared pieces of the market signals pages: loading, number formats, tables, tabs and the line chart.
 * Text always goes in as text nodes (FynxDesk.el), so a name from a data file cannot add markup. */
(function () {
  'use strict';
  const D = window.FynxDesk, S = window.FynxSignals, host = document.querySelector('[data-signals]');
  if (!D || !S || !host) return;
  const {el} = D, finite = S.finite, $ = id => document.getElementById(id);
  const PALETTE = ['#008d6a', '#4777e5', '#c16b00', '#a75ada'];
  const RAW = ['elhamamini1', 'EA-LA'].map(o => `https://raw.githubusercontent.com/${o}/FYNX-web/`), cache = new Map();
  const once = (key, urls) => { if (!cache.has(key)) cache.set(key, D.getJSON(urls, 30000).catch(e => { cache.delete(key); throw e; })); return cache.get(key); };
  const snapshot = file => once(file, RAW.map(b => b + 'terminal-data/' + file));
  // Ten years of daily prices for 17 markets. The copy shipped with the site is the fallback.
  const archive = symbol => once('bars-' + symbol, [...RAW.map(b => b + 'research-data/assets/data/research/bars/' + symbol + '-D1.json'), '/assets/data/research/bars/' + symbol + '-D1.json']);
  const ARCHIVE = {'EURUSD=X': 'EURUSD', 'GBPUSD=X': 'GBPUSD', 'JPY=X': 'USDJPY', 'AUDUSD=X': 'AUDUSD', 'CAD=X': 'USDCAD', 'CHF=X': 'USDCHF', 'NZDUSD=X': 'NZDUSD', 'EURGBP=X': 'EURGBP', 'EURJPY=X': 'EURJPY', 'GBPJPY=X': 'GBPJPY', 'GC=F': 'XAUUSD', 'SI=F': 'XAGUSD', '^GSPC': 'SPX500', '^NDX': 'NAS100', '^DJI': 'US30', 'BTC-USD': 'BTCUSD', 'ETH-USD': 'ETHUSD'};
  const MARKETS = {SPX500: 'S&P 500', NAS100: 'Nasdaq 100', US30: 'Dow Jones', XAUUSD: 'Gold', XAGUSD: 'Silver', BTCUSD: 'Bitcoin', ETHUSD: 'Ether', EURUSD: 'EUR/USD', GBPUSD: 'GBP/USD', USDJPY: 'USD/JPY', AUDUSD: 'AUD/USD', USDCAD: 'USD/CAD', USDCHF: 'USD/CHF', NZDUSD: 'NZD/USD', EURGBP: 'EUR/GBP', EURJPY: 'EUR/JPY', GBPJPY: 'GBP/JPY'};
  // Weekend quotes in currencies and indexes cover a few thin hours, so they are left out. Crypto trades every day.
  const sessions = (symbol, bars) => /^(BTC|ETH)/.test(symbol) ? bars : bars.filter(b => { const d = new Date(b.time).getUTCDay(); return d !== 0 && d !== 6; });

  const signed = (v, d = 2, unit = '%') => !finite(v) ? '—' : (+v.toFixed(d) > 0 ? '+' : +v.toFixed(d) < 0 ? '−' : '') + D.num(Math.abs(v), d) + unit;
  const tone = v => finite(v) && v !== 0 ? v > 0 ? 'md-up' : 'md-down' : '';
  const change = (v, d = 2, unit = '%') => el('span', {class: tone(finite(v) ? +v.toFixed(d) : v)}, signed(v, d, unit));
  function price(v, group = '') {
    if (!finite(v)) return '—'; if (group === 'Yields') return v.toFixed(3) + '%';
    if (/^FX/.test(group)) return D.num(v, v >= 20 ? 3 : 5);
    if (v < 1) return v.toLocaleString('en-US', {maximumSignificantDigits: 4}); return D.num(v, 2);
  }
  const usd = (v, d = 1) => !finite(v) ? '—' : (v < 0 ? '−$' : '$') + D.compact(Math.abs(v), d);
  const date = d => { const t = Date.parse(String(d).slice(0, 10) + 'T12:00:00Z'); return Number.isFinite(t) ? new Date(t).toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'}) : '—'; };
  function stamp(iso, minutes = 90) {
    const s = $('sg-status'), old = !(Date.now() - Date.parse(iso) < minutes * 60000);
    if (s) { s.textContent = 'Updated ' + D.stamp(iso) + (old ? ' · older snapshot' : ''); s.className = old ? 'md-meta md-warn' : 'md-meta'; }
  }
  const credit = file => String(file.source || 'Publisher').replace(' + ', ' and ');
  const stat = (label, value, detail, cls) => el('div', {class: 'md-stat'}, el('span', null, label), el('strong', {class: cls || null}, value), detail ? el('small', null, detail) : null);
  const stats = list => el('div', {class: 'md-stats sg-stats'}, list.filter(Boolean).map(s => stat(...s)));
  const section = (title, note, ...kids) => el('section', {class: 'sg-section'}, el('h2', null, title), note ? el('p', {class: 'sg-note'}, note) : null, ...kids);

  /* columns: [{label, num, cell, sort}] · state keeps the chosen order between redraws */
  function table(label, columns, rows, state, redraw) {
    let list = rows;
    if (state?.key != null) { const c = columns.find(x => x.key === state.key); if (c?.sort) list = [...rows].sort((a, b) => { const x = c.sort(a), y = c.sort(b); if (x == null || y == null) return (x == null) - (y == null); return (x < y ? -1 : x > y ? 1 : 0) * state.dir; }); }
    const shown = state?.limit ? list.slice(0, state.limit) : list;
    const head = columns.map(c => { const on = state && state.key === c.key && c.sort; return el('th', {scope: 'col', class: c.num ? 'md-num' : null, 'aria-sort': on ? state.dir > 0 ? 'ascending' : 'descending' : null},
      c.sort && state ? el('button', {type: 'button', 'data-sort': c.key, onclick: () => { state.dir = on ? -state.dir : c.first || -1; state.key = c.key; redraw(); host.querySelector(`[aria-label="${label}"] [data-sort="${c.key}"]`)?.focus(); }}, c.label + (on ? state.dir > 0 ? ' ↑' : ' ↓' : '')) : c.label); });
    const body = shown.map(r => el('tr', null, columns.map((c, i) => el(i ? 'td' : 'th', {scope: i ? null : 'row', class: c.num ? 'md-num' : null}, c.cell(r)))));
    const box = el('div', {class: 'md-scroll sg-table', tabindex: '0', role: 'region', 'aria-label': label}, el('table', null, el('thead', null, el('tr', null, head)), el('tbody', null, body)));
    if (state?.limit && list.length > state.limit) return el('div', null, box, el('div', {class: 'md-pager'}, el('p', {class: 'md-meta'}, `Showing ${shown.length} of ${list.length}`), el('button', {type: 'button', onclick: () => { state.limit += state.step || 50; redraw(); }}, 'Show more')));
    return box;
  }
  /* One choice from a short list. */
  function tabs(label, options, value, pick) {
    return el('div', {class: 'md-tabs', role: 'group', 'aria-label': label}, options.map(([k, text]) => el('button', {type: 'button', 'aria-pressed': String(k === value), 'data-pick': k, onclick: async () => { await pick(k); if (!host.contains(document.activeElement)) host.querySelector(`[aria-label="${label}"] [data-pick="${k}"]`)?.focus(); }}, text)));
  }
  function select(label, options, value, pick) {
    const s = el('select', {onchange: e => pick(e.target.value)});
    const put = (box, list) => list.forEach(([v, t]) => box.append(el('option', {value: v, selected: v === value}, t)));
    if (Array.isArray(options)) put(s, options); else for (const [group, list] of Object.entries(options)) { const g = el('optgroup', {label: group}); put(g, list); s.append(g); }
    return el('label', null, el('span', null, label), s);
  }
  const search = (label, placeholder, input) => el('label', null, el('span', null, label), el('input', {type: 'search', placeholder, autocomplete: 'off', maxlength: '60', oninput: e => input(e.target.value.trim())}));
  // Bars from the middle: right of centre is up, left is down. The number always stands beside it.
  const meter = v => el('i', {class: 'sg-meter', 'aria-hidden': 'true'}, finite(v) ? el('b', {class: v >= 0 ? 'up' : 'down', style: `${v >= 0 ? 'left' : 'right'}:50%;width:${Math.min(50, Math.abs(v) / 2).toFixed(1)}%`}) : null);
  const heat = (v, full) => finite(v) ? `background:color-mix(in srgb,var(${v >= 0 ? '--green' : '--red'}) ${Math.round(Math.min(1, Math.abs(v) / full) * 38)}%,transparent)` : null;

  const NS = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs, text) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v); if (text != null) n.textContent = text; return n; };
  /* lines: [{name, color, muted, dash, values}] over the same labels. xs gives numeric positions, otherwise points are evenly spaced.
   * marks: [{value, label}] draws level lines. bands: [{low, high, strong}] shades price zones. */
  function chart({title, labels, xs, lines, fmt = v => D.num(v), axis = fmt, marks = [], bands = [], zero = false, vertical = [], height = 300, from = null}) {
    const known = lines.flatMap(l => l.values).filter(finite); if (known.length < 2) return el('p', {class: 'md-meta'}, 'There are too few prices for this chart.');
    let min = Math.min(...known, ...marks.map(m => m.value)), max = Math.max(...known, ...marks.map(m => m.value)); if (zero) { min = Math.min(min, 0); max = Math.max(max, 0); }
    const pad = (max - min) * .07 || Math.abs(max) * .01 || 1; min -= pad; max += pad;
    const n = labels.length, box = el('div', {class: 'md-chart sg-chart'}), pic = svg('svg', {role: 'img', 'aria-label': title}), when = el('strong'), legend = el('div', {class: 'md-legend'});
    const start = from ?? (() => { const only = lines.filter(l => !l.muted).slice(0, 1); for (let i = n - 1; i >= 0; i--) if (only.some(l => finite(l.values[i]))) return i; for (let i = n - 1; i >= 0; i--) if (lines.some(l => finite(l.values[i]))) return i; return n - 1; })();
    const out = lines.map(l => { if (l.muted) return null; const name = el('span', null, l.name), v = el('b'); name.style.setProperty('--series', l.color); legend.append(el('div', {class: 'md-key'}, name, v)); return v; });
    const range = el('input', {type: 'range', min: 0, max: n - 1, value: start, 'aria-label': 'Move along ' + title}); let w = 0, X, Y, cursor, dots;
    function inspect(i) {
      i = S.clamp(Math.round(i), 0, n - 1); range.value = i; when.textContent = labels[i]; const said = [];
      lines.forEach((l, k) => { if (out[k]) { out[k].textContent = finite(l.values[i]) ? fmt(l.values[i]) : '—'; said.push(l.name + ' ' + out[k].textContent); } }); range.setAttribute('aria-valuetext', labels[i] + '. ' + said.join(', '));
      if (cursor) { cursor.setAttribute('x1', X(i)); cursor.setAttribute('x2', X(i)); dots.forEach(([l, d]) => { const v = l.values[i]; d.setAttribute('visibility', finite(v) ? 'visible' : 'hidden'); if (finite(v)) { d.setAttribute('cx', X(i)); d.setAttribute('cy', Y(v)); } }); }
    }
    function draw() {
      const width = Math.max(260, Math.floor(box.clientWidth) - 2); if (width === w) return; w = width;
      const small = w < 560, h = small ? Math.min(240, height) : height, ticks = S.ticks(min, max, small ? 4 : 5), left = Math.max(38, Math.max(...ticks.map(v => axis(v).length)) * 6.6 + 12), right = w - (marks.length && !small ? 118 : 12), a = xs ? xs[0] : 0, b = xs ? xs.at(-1) : n - 1;
      X = i => left + ((xs ? xs[i] : i) - a) / (b - a || 1) * (right - left); Y = v => 10 + (max - v) / (max - min) * (h - 42);
      pic.setAttribute('viewBox', `0 0 ${w} ${h}`); pic.replaceChildren();
      for (const v of ticks) pic.append(svg('line', {x1: left, x2: right, y1: Y(v), y2: Y(v), class: 'md-gridline'}), svg('text', {x: left - 7, y: Y(v) + 4, 'text-anchor': 'end'}, axis(v)));
      for (const z of bands) { const y = Y(z.high), t = Math.max(3, Y(z.low) - y); pic.append(svg('rect', {x: left, width: right - left, y: y - (t === 3 ? 1.5 : 0), height: t, class: 'sg-zone ' + (z.up ? 'up' : 'down'), opacity: (.14 + .4 * z.strong).toFixed(2)})); }
      if (zero && min < 0 && max > 0) pic.append(svg('line', {x1: left, x2: right, y1: Y(0), y2: Y(0), class: 'md-zero'}));
      const count = Math.max(2, Math.min(7, n, Math.floor((right - left) / 112)));
      for (let k = 0; k < count; k++) { const j = Math.round(k * (n - 1) / (count - 1)); pic.append(svg('text', {x: X(j), y: h - 7, 'text-anchor': k === 0 ? 'start' : k === count - 1 ? 'end' : 'middle'}, labels[j])); }
      for (const v of vertical) { const px = left + (v.x - a) / (b - a || 1) * (right - left); if (px >= left && px <= right) pic.append(svg('line', {x1: px, x2: px, y1: 8, y2: h - 32, class: 'sg-mark'}), svg('text', {x: px + (px > right - 90 ? -6 : 6), y: 19 + (v.row || 0) * 14, 'text-anchor': px > right - 90 ? 'end' : 'start', class: 'sg-marktext'}, v.label)); }
      for (const l of [...lines].sort((p, q) => (q.muted ? 1 : 0) - (p.muted ? 1 : 0))) {
        let d = '', pen = false; l.values.forEach((v, i) => { if (!finite(v)) { pen = false; return; } d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); pen = true; });
        pic.append(svg('path', {d, fill: 'none', stroke: l.muted ? 'var(--line)' : l.color, 'stroke-width': l.muted ? 1.4 : 2, 'stroke-linejoin': 'round', 'stroke-dasharray': l.dash ? '5 4' : null}));
      }
      let above = Infinity; for (const m of [...marks].sort((p, q) => p.value - q.value)) { const y = Y(m.value); pic.append(svg('line', {x1: left, x2: right, y1: y, y2: y, class: 'sg-mark'})); if (!small) { const at = Math.min(y + 4, above - 13); above = at; pic.append(svg('text', {x: right + 6, y: at, class: 'sg-marktext'}, m.label)); } }
      cursor = svg('line', {y1: 8, y2: h - 32, class: 'md-cursor'}); dots = lines.filter(l => !l.muted).map(l => [l, svg('circle', {r: 4, fill: l.color, stroke: 'var(--paper)', 'stroke-width': 2})]); pic.append(cursor, ...dots.map(x => x[1])); inspect(+range.value);
    }
    range.addEventListener('input', () => inspect(+range.value));
    pic.addEventListener('pointermove', e => { if (!X) return; const r = pic.getBoundingClientRect(), p = (e.clientX - r.left) * w / r.width; let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (X(m) < p) lo = m + 1; else hi = m; } inspect(lo && X(lo) - p > p - X(lo - 1) ? lo - 1 : lo); });
    box.append(el('div', {class: 'md-charthead'}, when, legend), pic, range); inspect(start);
    const watch = new ResizeObserver(() => { if (!box.isConnected) watch.disconnect(); else requestAnimationFrame(() => box.isConnected && draw()); }); watch.observe(box); return box;
  }
  /* Every page: load, draw, and offer a retry instead of an empty screen. Refresh asks the source again. */
  function boot(load) {
    const out = $('sg-out'), run = async first => {
      try { await load(); } catch (e) {
        console.warn('Market signals:', e.message); const s = $('sg-status'); if (s) { s.textContent = first ? '' : 'Could not update. Showing the last figures.'; s.className = 'md-meta md-warn'; }
        if (first) out.replaceChildren(el('div', {class: 'md-empty'}, el('p', {role: 'status'}, 'The figures could not be loaded. No substitute numbers are shown.'), el('button', {type: 'button', onclick: () => run(true)}, 'Try again')));
      }
    };
    $('sg-refresh')?.addEventListener('click', () => { cache.clear(); run(!out.querySelector('.sg-ready')); }); run(true);
    const nav = host.querySelector('.md-nav'), here = nav?.querySelector('[aria-current]'); if (here) nav.scrollLeft = here.offsetLeft - nav.offsetLeft - (nav.clientWidth - here.offsetWidth) / 2;
  }
  const show = (...kids) => $('sg-out').replaceChildren(el('div', {class: 'sg-ready'}, kids.flat().filter(Boolean)));
  const param = k => new URLSearchParams(location.search).get(k);
  const save = (name, rows) => el('button', {type: 'button', onclick: () => D.download(name, D.csv(rows()))}, 'Download CSV');
  window.FynxSignalsUI = {D, S, el, $, host, finite, PALETTE, ARCHIVE, MARKETS, sessions, snapshot, archive, signed, tone, change, price, usd, date, stamp, credit, stats, section, table, tabs, select, search, meter, heat, svg, chart, boot, show, param, save};
})();
