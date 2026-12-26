/* Crypto Desk interface parts: loading, numbers, charts and small controls. Uses the shared desk helpers and the site's own figures and tables. */
(function () {
  'use strict';
  const D = window.FynxDesk, C = window.FynxCrypto, M = window.FynxCryptoMetrics, {el} = D, {num} = C;
  const svg = (tag, attrs, ...kids) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs || {})) if (v != null) n.setAttribute(k, v); n.append(...kids.filter(x => x != null)); return n; };
  const host = document.querySelector('[data-crypto]'), cache = new Map();
  const load = file => { if (!cache.has(file)) cache.set(file, D.snapshot('crypto-data', file).catch(e => { cache.delete(file); throw e; })); return cache.get(file); };

  // ---- Numbers. A minus sign is a real minus, and missing figures are a dash, never a zero.
  const minus = s => s.replace('-', '−'), group = (v, d) => minus(v.toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d}));
  const compact = (v, d = 2) => minus(new Intl.NumberFormat('en-US', {notation: 'compact', maximumFractionDigits: d}).format(v)), dollars = (v, f) => (v < 0 ? '−$' : '$') + f(Math.abs(v));
  const price = v => !num(v) ? '—' : dollars(v, a => group(a, a >= 1000 ? 0 : a >= 1 ? 2 : a >= .01 ? 4 : 8));
  const big = v => !num(v) ? '—' : dollars(v, a => compact(a)), coins = v => !num(v) ? '—' : (Math.abs(v) >= 1e6 ? compact(v) : group(v, Math.abs(v) < 100 ? 2 : 0)) + ' BTC';
  const pct = (v, d = 1) => !num(v) ? '—' : group(v, d) + '%', flat = v => Math.abs(v) < .05, signed = (v, d = 1) => !num(v) ? '—' : flat(v) ? '0%' : (v > 0 ? '+' : '') + pct(v, d), tone = v => !num(v) || flat(v) ? '' : v > 0 ? 'positive' : 'negative';
  const hash = v => !num(v) ? '—' : v >= 1e21 ? group(v / 1e21, 2) + ' ZH/s' : group(v / 1e18, 0) + ' EH/s';
  const FORMAT = {price, usd: big, btc: coins, x: v => num(v) ? group(v, Math.abs(v) >= 100 ? 0 : 2) : '—', pct: v => pct(v), count: v => num(v) ? Math.abs(v) >= 1e6 ? compact(v) : group(v, 0) : '—', hash, diff: v => num(v) ? group(v / 1e12, 1) + ' T' : '—', ratio: v => num(v) ? group(v, Math.abs(v) < .01 ? 5 : Math.abs(v) < 10 ? 3 : 0) : '—', days: v => num(v) ? group(v, 0) + ' days' : '—'};
  const AXIS = {price: v => dollars(v, a => a >= 1000 ? compact(a, 1) : String(+a.toPrecision(3))), usd: v => dollars(v, a => compact(a, 1)), btc: v => compact(v, 1), x: v => minus(String(+v.toPrecision(3))), pct: v => minus(String(+v.toPrecision(4))) + '%', count: v => compact(v, 1), hash: v => v >= 1e18 ? group(v / 1e18, v >= 1e19 ? 0 : 1) + ' EH' : compact(v / 1e15, 0) + ' PH', diff: v => v >= 1e12 ? group(v / 1e12, 0) + ' T' : compact(v / 1e9, 1) + ' G', ratio: v => minus(String(+v.toPrecision(3)))};
  const day = d => new Date(String(d).slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
  const ago = iso => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 6e4)); return !Number.isFinite(m) ? 'time not given' : m < 2 ? 'just now' : m < 90 ? `${m} minutes ago` : m < 2880 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`; };

  // ---- Parts, in the same style as the finance pages
  const button = (text, onclick, kind = 'secondary', attrs) => el('button', {type: 'button', class: kind, onclick, ...attrs}, text);
  const heading = (text, ...more) => el('div', {class: 'mn-head'}, el('h2', null, text), more);
  const block = (title, ...kids) => el('section', {class: 'mn-block'}, ...(title ? [Array.isArray(title) ? heading(title[0], ...title.slice(1)) : heading(title)] : []), ...kids.flat().filter(x => x != null));
  const note = (...text) => el('p', {class: 'mn-note'}, ...text), go = (text, href) => el('a', {class: 'inline-link', href}, text), out = (text, href) => el('a', {class: 'inline-link', href, target: '_blank', rel: 'noopener noreferrer'}, text + ' ↗︎');
  const figures = list => el('dl', {class: 'mn-figures'}, list.filter(Boolean).map(([label, value, foot, cls], i) => el('div', {class: i ? null : 'is-main'}, el('dt', null, label), el('dd', {class: cls || null}, value), foot ? el('dd', {class: 'mn-foot'}, foot) : null)));
  const table = (label, head, rows, wide) => { const t = D.table(label, head.map((h, i) => ({label: h[0], num: h[1], tone: h[2] ? r => tone(r.tones?.[i]) : null, cell: r => (r.cells || r)[i] ?? ''})), rows); if (wide) t.classList.add('dk-wide'); return t; };
  const select = (label, options, value, onchange) => { const s = el('select', {'aria-label': label}, options.map(([v, t]) => el('option', {value: v}, t))); s.value = value; s.addEventListener('change', () => onchange(s.value)); return el('div', {class: 'mn-field'}, el('label', null, label, s)); };
  const chips = (label, options, value, onpick) => { const box = el('div', {class: 'cd-chips', role: 'group', 'aria-label': label}, options.map(([v, t]) => el('button', {type: 'button', 'aria-pressed': String(v === value), 'data-value': v, onclick: () => { for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.value === v)); onpick(v); }}, t))); return box; };
  const stale = (...docs) => docs.some(d => d?.stale) ? el('p', {class: 'notice'}, 'A source did not answer at the last update. The last good figures are shown, with their own dates.') : null;
  const where = (text, ...more) => el('div', {class: 'mn-where'}, el('span', null, text), ...more);
  const replace = (box, ...nodes) => box.replaceChildren(...nodes.flat(2).filter(x => x != null));
  function track(value, label, marks = ['Low', 'High']) { return el('div', {class: 'cd-track', role: 'img', 'aria-label': label}, el('i', {style: `left:${C.clamp(value, 0, 100)}%`}), el('span', null, marks[0]), el('span', null, marks[1])); }
  function sparkline(values, label) { const at = values.map((v, i) => [i, v]).filter(p => num(p[1])); if (at.length < 2) return el('span'); const lo = Math.min(...at.map(p => p[1])), hi = Math.max(...at.map(p => p[1])), W = 120, H = 34, y = v => hi === lo ? H / 2 : 3 + (hi - v) / (hi - lo) * (H - 6), x = i => i / (values.length - 1) * (W - 6) + 3; return svg('svg', {class: 'cd-spark', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label}, svg('path', {class: 'mn-l0', d: at.map(([i, v], k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')}), svg('circle', {class: 'mn-s0', cx: x(at.at(-1)[0]), cy: y(at.at(-1)[1]), r: 2.6})); }

  // ---- Charts
  function ticks(lo, hi, want = 4) { const size = (hi - lo) / want || Math.abs(hi) || 1, mag = 10 ** Math.floor(Math.log10(size)), step = [1, 2, 2.5, 5, 10].map(n => n * mag).find(n => n >= size * .999), list = []; for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-6; v += step) list.push(Math.abs(v) < step / 1e6 ? 0 : v); return list; }
  function logTicks(lo, hi) { const list = []; for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) for (const m of [1, 2, 5]) { const v = m * 10 ** e; if (v >= lo * .999 && v <= hi * 1.001) list.push(v); } if (list.length > 6) { const only = list.filter(v => /^1(\.0+)?e/.test(v.toExponential())); return only.length >= 2 ? only.filter((_, i) => i % Math.ceil(only.length / 6) === 0) : list.filter((_, i) => i % Math.ceil(list.length / 6) === 0); } return list.length > 1 ? list : ticks(lo, hi); }
  function dateTicks(dates, room) {
    const n = dates.length, days = C.between(dates[0], dates[n - 1]), out = []; let prev = null;
    const key = days > 1300 ? d => d.slice(0, 4) : days > 100 ? d => d.slice(0, 7) : null, label = days > 1300 ? d => d.slice(0, 4) : d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', days > 100 ? {month: 'short', year: '2-digit', timeZone: 'UTC'} : {month: 'short', day: 'numeric', timeZone: 'UTC'});
    if (key) dates.forEach((d, i) => { const k = key(d); if (prev !== null && k !== prev) out.push([i, label(d)]); prev = k; }); else for (let i = 0; i < n; i += Math.max(1, Math.round(n / 6))) out.push([i, label(dates[i])]);
    const every = Math.ceil(out.length / Math.max(2, Math.floor(room / (days > 1300 ? 46 : 74)))); return out.filter((_, i) => i % every === 0);
  }
  /* Panels stacked on one time axis with one shared pointer. Two measures with different units get two panels, never two scales in one.
   * dates: one per value. panels: [{name, format, axis, log, height, type: 'line' | 'area' | 'columns', series: [{name, values, cls}], lines: [[v, text]], shade: [[from, to]], floor}]
   * An area panel stacks its series. `labels` replaces dates for charts that are not over time. */
  function chart({dates, labels, panels, summary, rows, inset, bare}) {
    const box = el('figure', {class: 'mn-chart cd-chart'}), plot = el('div', {class: 'mn-plot'}), tip = el('div', {class: 'mn-tip', hidden: true}), names = labels || dates, n = names.length; let at = n - 1;
    const keys = panels.flatMap((p, k) => p.series.length > 1 ? p.series.map((s, i) => el('li', null, el('i', {class: `${s.cls || 'cd-c' + i} ${p.type === 'area' || p.type === 'columns' ? '' : 'is-line'}`, 'aria-hidden': 'true'}), s.name)) : []);
    if (keys.length) box.append(el('ul', {class: 'mn-legend'}, keys));
    function draw() {
      const W = Math.max(280, plot.clientWidth), phone = W < 520, T = 22, GAP = 30, B = 24, R = (!phone && inset?.[1]) || 10, sized = panels.map(p => ({...p, h: (p.height || 200) * (phone ? .82 : 1)})), H = sized.reduce((s, p) => s + p.h + GAP, 0) - GAP + T + B;
      let top = T; const layers = sized.map(p => {
        const stack = p.type === 'area' ? names.map((_, i) => p.series.reduce((s, x) => s + (x.values[i] || 0), 0)) : null, all = (stack || p.series.flatMap(s => s.values)).filter(num), marks = (p.lines || []).map(l => l[0]); let lo = Math.min(...all), hi = Math.max(...all);
        if (p.type === 'area' || p.type === 'columns' || p.floor === 0) { lo = Math.min(0, lo); hi = Math.max(0, hi); } for (const v of marks) if (!p.log || v > 0) { const room = (hi - lo) * .35; if (v > lo - room && v < hi + room) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
        const log = p.log && lo > 0 && hi / lo > 1.6; if (!log && hi === lo) { hi += Math.abs(hi) * .1 || 1; lo -= Math.abs(lo) * .1 || 1; } if (!log && p.type !== 'area' && p.type !== 'columns') { const pad = (hi - lo) * .05; lo = p.floor === 0 && lo === 0 ? 0 : lo - pad; hi += pad; }
        const t0 = top, f = log ? Math.log : v => v, y = v => t0 + (f(hi) - f(v)) / (f(hi) - f(lo)) * p.h, layer = {...p, t0, y, lo, hi, ticks: log ? logTicks(lo, hi) : ticks(lo, hi, p.h < 130 ? 2 : 4), stack}; top += p.h + GAP; return layer; });
      const L = (!phone && inset?.[0]) || Math.max(...layers.flatMap(p => p.ticks.map(v => (AXIS[p.axis] || AXIS.x)(v).length))) * 7 + 14, slot = (W - L - R) / (panels.some(p => p.type === 'columns') ? n : Math.max(1, n - 1)), mid = panels.some(p => p.type === 'columns') ? .5 : 0, x = i => L + slot * (i + mid);
      const g = svg('svg', {viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': summary, tabindex: 0});
      for (const p of layers) {
        g.append(svg('text', {class: 'cd-panel', x: 0, y: p.t0 - 9}, p.name || ''));
        for (const [a, b] of p.shade || []) g.append(svg('rect', {class: 'cd-shade', x: x(a), width: Math.max(1, x(b) - x(a)), y: p.t0, height: p.h}));
        for (const v of p.ticks) g.append(svg('line', {x1: L, x2: W - R, y1: p.y(v), y2: p.y(v), class: v === 0 && p.lo < 0 ? 'mn-zero' : 'mn-grid'}), svg('text', {x: L - 7, y: p.y(v) + 4, 'text-anchor': 'end'}, (AXIS[p.axis] || AXIS.x)(v)));
        const most = Math.max(200, Math.round((W - L) * 1.2));
        if (p.type === 'area') { const base = Array(n).fill(0), pick = n > most ? C.sample(p.stack, most) : [...Array(n).keys()]; p.series.forEach((s, k) => { const under = base.slice(); s.values.forEach((v, i) => { base[i] += v || 0; }); g.append(svg('path', {class: `cd-area ${s.cls || 'cd-c' + k}`, d: `M${pick.map(i => `${x(i).toFixed(1)} ${p.y(base[i]).toFixed(1)}`).join('L')}L${pick.slice().reverse().map(i => `${x(i).toFixed(1)} ${p.y(under[i]).toFixed(1)}`).join('L')}Z`})); }); }
        else if (p.type === 'columns') { const w = Math.max(1, Math.min(26, slot - (slot > 6 ? 2 : .5))), y0 = p.y(0); p.series[0].values.forEach((v, i) => { if (!num(v) || !v) return; const y1 = p.y(v), h = Math.max(1, Math.abs(y1 - y0)); g.append(svg('rect', {class: p.colour ? p.colour(i, v) : 'mn-s0', x: x(i) - w / 2, width: w, y: Math.min(y0, y1), height: h, rx: Math.min(2, w / 3)})); }); }
        else p.series.forEach((s, k) => { const pick = C.sample(s.values, most); let d = '', before = -9; const wide = n > most ? n : 1; for (const i of pick) { let gap = false; if (i - before > 1) { if (wide === 1) gap = true; else for (let j = before + 1; j < i && !gap; j++) gap = !num(s.values[j]); } d += `${gap || before < 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${p.y(s.values[i]).toFixed(1)}`; before = i; } g.append(svg('path', {class: s.line || `mn-l${k}`, d})); const end = pick.at(-1); if (end != null) g.append(svg('circle', {class: `${s.dot || 'mn-s' + k} mn-dot`, cx: x(end), cy: p.y(s.values[end]), r: 4})); });
        const place = v => p.y(v) >= p.t0 - 1 && p.y(v) <= p.t0 + p.h + 1; for (const [v, text] of p.lines || []) if (v >= p.lo && v <= p.hi && place(v)) g.append(svg('line', {class: 'cd-level', x1: L, x2: W - R, y1: p.y(v), y2: p.y(v)}), svg('text', {class: 'cd-level-text', x: L + 6, y: p.y(v) - 5 < p.t0 + 8 ? p.y(v) + 13 : p.y(v) - 5}, text));
      }
      if (labels) { const every = Math.ceil(n / Math.max(2, Math.floor((W - L) / (Math.max(...labels.map(l => l.length)) * 7.5 + 20)))); labels.forEach((l, i) => { if (i % every === 0) g.append(svg('text', {x: C.clamp(x(i), l.length * 3.3 + 2, W - l.length * 3.3 - 2), y: H - 5, 'text-anchor': 'middle'}, l)); }); } else for (const [i, l] of dateTicks(dates, W - L)) if (x(i) > L + 14 && x(i) < W - 20) g.append(svg('text', {x: x(i), y: H - 5, 'text-anchor': 'middle'}, l));
      const hair = svg('line', {class: 'mn-hair', y1: T, y2: H - B, visibility: 'hidden'}); g.append(hair);
      const show = i => { at = C.clamp(i, 0, n - 1); const px = x(at); hair.setAttribute('x1', px); hair.setAttribute('x2', px); hair.setAttribute('visibility', 'visible'); tip.replaceChildren(el('strong', null, labels ? labels[at] : day(dates[at])), ...layers.flatMap(p => p.series.map((s, k) => el('span', null, el('i', {class: `${s.cls || 'cd-c' + k} ${p.type === 'area' || p.type === 'columns' ? '' : 'is-line'}`}), el('b', null, FORMAT[p.format || p.axis](s.values[at])), ' ' + s.name)))); tip.hidden = false; const w = tip.offsetWidth; tip.style.left = C.clamp(px + (px > W / 2 ? -w - 12 : 12), 0, Math.max(0, W - w)) + 'px'; }, hide = () => { tip.hidden = true; hair.setAttribute('visibility', 'hidden'); };
      const near = e => { const b = g.getBoundingClientRect(); show(Math.round(((e.clientX - b.left) * W / b.width - L) / slot - mid)); };
      g.addEventListener('pointermove', near); g.addEventListener('pointerdown', near); g.addEventListener('pointerleave', hide); g.addEventListener('focus', () => { if (g.matches(':focus-visible')) show(at); }); g.addEventListener('blur', hide); g.addEventListener('keydown', e => { const s = {ArrowRight: 1, ArrowLeft: -1, PageUp: -30, PageDown: 30}[e.key]; if (s) { e.preventDefault(); show(at + s); } });
      plot.replaceChildren(g, tip);
    }
    box.append(plot);
    // Thousands of rows would slow a phone, so the table holds up to 60 evenly spaced points. The download has them all.
    const most = rows || 60, step = Math.max(1, Math.ceil(n / most)), pick = []; for (let i = n - 1; i >= 0; i -= step) pick.push(i); const flat = panels.flatMap(p => p.series.map(s => [s, p])), details = el('details', {class: 'mn-data'}, el('summary', null, 'Show as a table')); details.addEventListener('toggle', () => { if (details.open && details.children.length === 1) details.append(table(summary, [[labels ? '' : 'Date'], ...flat.map(([s]) => [s.name, true])], pick.map(i => [labels ? labels[i] : day(dates[i]), ...flat.map(([s, p]) => FORMAT[p.format || p.axis](s.values[i]))]), flat.length > 4)); }); if (!bare) box.append(details);
    let width = 0; new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w && w !== width) { width = w; draw(); } }).observe(plot); return box;
  }
  const csv = (name, head, rows, source) => D.download(`fynx-${name}.csv`, D.csv([head, ...rows, [], ['Source', source]]));
  const daysOf = doc => doc.values.map((_, i) => C.addDays(doc.start, i));

  // ---- Pinned charts and personal levels, kept in this browser
  const KEY = 'fynx_crypto_board', board = {read: () => { const b = D.store.get(KEY, null), ok = Array.isArray(b?.items) ? b.items.filter(x => M.byId[x?.id]).map(x => ({id: x.id, above: num(x.above) ? x.above : null, below: num(x.below) ? x.below : null})) : null; return ok; }, write: items => D.store.set(KEY, {items: items.slice(0, 16)}), has: id => !!board.read()?.some(x => x.id === id), toggle: id => { const list = board.read() || []; return board.write(list.some(x => x.id === id) ? list.filter(x => x.id !== id) : [...list, {id, above: null, below: null}]); }};
  const BITVIEW = () => el('p', {class: 'mn-note'}, 'On-chain data: ', out('Bitview (bitview.space)', 'https://bitview.space/'), ', ', out('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'), '. Calculated by FYNX where noted.');

  /* Start a page: show what is loading, then the page or a plain message with a way to try again. */
  function start(run) { const nav = document.getElementById('desk-nav'), now = nav?.querySelector('[aria-current]'); if (now && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = now.offsetLeft - nav.offsetLeft - 24; const go = async () => { host.replaceChildren(D.loading('Opening…')); try { await run(host); } catch (e) { console.warn('Crypto Desk:', e.message); host.replaceChildren(D.failed('This data', go)); } }; go(); }
  window.FynxCryptoUI = {D, C, M, el, svg, host, load, num, price, big, coins, pct, signed, tone, hash, compact, group, FORMAT, day, ago, button, heading, block, note, go, out, figures, table, select, chips, stale, where, replace, track, sparkline, chart, csv, daysOf, board, BITVIEW, start};
})();
