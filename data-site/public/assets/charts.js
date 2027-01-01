// Charts of the public feed snapshots: Treasury and euro area yields, futures positioning, policy rates.
// Every chart states its source and date, and offers the same numbers as a table.
(() => {
  'use strict';
  const RAW = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/';
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs = {}, text) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const html = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const date = (d, year = true) => new Date(d.length === 7 ? d + '-15T12:00:00Z' : d + 'T12:00:00Z')
    .toLocaleDateString(undefined, d.length === 7 ? { month: 'long', year: 'numeric' } : { month: 'short', day: 'numeric', ...(year && { year: 'numeric' }) });
  const pct = (v, digits = 2) => (Math.abs(v) < .5 * 10 ** -digits ? 0 : v).toFixed(digits) + '%';
  const signed = v => (v > .049 ? '+' : v < -.049 ? '−' : '') + Math.abs(v).toFixed(1) + '%';
  const count = v => Math.abs(v).toLocaleString();
  const waiting = new Map();
  function read(path, json) {
    if (!waiting.has(path)) waiting.set(path, json(RAW + path).catch(e => { waiting.delete(path); throw e; }));
    return waiting.get(path);
  }
  function ticks(low, high, want = 4) {
    const raw = (high - low) / want, size = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(m => m * size).find(s => s >= raw);
    const list = [];
    for (let v = Math.floor(low / step) * step; v <= Math.ceil(high / step) * step + step / 1e6; v += step) list.push(+v.toFixed(6));
    return list;
  }
  function select(label, options, value, change) {
    const wrap = html('label', 'pick'), box = html('select');
    wrap.append(html('span', '', label), box);
    options.forEach(([id, name]) => { const o = html('option', '', name); o.value = id; box.append(o); });
    box.value = value;
    box.addEventListener('change', () => change(box.value));
    return wrap;
  }
  function table(head, rows) {
    const t = html('table'), top = html('tr');
    head.forEach(h => { const c = html('th', '', h); c.scope = 'col'; top.append(c); });
    const th = html('thead'), tb = html('tbody');
    th.append(top);
    rows.forEach(r => { const tr = html('tr'); r.forEach((v, i) => { const c = html(i ? 'td' : 'th', '', v); if (!i) c.scope = 'row'; tr.append(c); }); tb.append(tr); });
    t.append(th, tb);
    return t;
  }

  // Shared frame. `draw(width)` returns the plot; `values()` returns the table.
  function frame(root) {
    root.replaceChildren();
    const f = { title: html('h3'), sub: html('p', 'chart-sub'), controls: html('div', 'chart-controls'), legend: html('div', 'chart-legend'), plot: html('div', 'plot'), tip: html('div', 'tip'), foot: html('p', 'chart-foot'), table: html('details', 'chart-table') };
    f.tip.hidden = true;
    const summary = html('summary', '', 'View as a table'), body = html('div', 'scroll');
    body.tabIndex = 0; body.setAttribute('role', 'region'); body.setAttribute('aria-label', 'Chart data');
    f.table.append(summary, body);
    root.append(f.title, f.sub, f.controls, f.legend, f.plot, f.foot, f.table);
    let width = 0;
    f.render = () => {
      if (!width) return;
      f.plot.replaceChildren(f.draw(width), f.tip);
      f.tip.hidden = true;
      body.replaceChildren(f.values());
    };
    f.point = (x, y, rows, title) => {
      f.tip.replaceChildren(html('small', '', title), ...rows.map(([value, name, cls]) => { const r = html('div'); r.append(html('i', cls || ''), html('b', '', value), html('span', '', name)); return r; }));
      f.tip.hidden = false;
      f.tip.style.left = Math.max(0, Math.min(width - f.tip.offsetWidth, x > width / 2 ? x - f.tip.offsetWidth - 14 : x + 14)) + 'px';
      f.tip.style.top = Math.max(0, y) + 'px';
    };
    new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w && w !== width) requestAnimationFrame(() => { width = w; f.render(); }); }).observe(f.plot);
    return f;
  }
  function credit(f, text, url, name, updated, stale) {
    const a = html('a', '', name);
    a.href = url; a.rel = 'noopener'; a.target = '_blank';
    f.foot.replaceChildren(text + ' ', a, '. Snapshot published ' + new Date(updated).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) + '.');
    if (stale) f.foot.append(html('b', 'b-warn', ' The source has not answered since then, so newer values may be missing.'));
  }
  function key(f, items) {
    f.legend.replaceChildren(...items.map(([name, cls]) => { const s = html('span'); s.append(html('i', cls), name); return s; }));
  }
  // Line plot with a crosshair that snaps to the nearest position.
  function lines(f, width, { series, labels, low, high, unit, step, tick, name }) {
    const small = width < 560, h = small ? 260 : 330, pad = { l: 50, r: 16, t: 14, b: 30 }, axis = ticks(low, high), a0 = axis[0], a1 = axis.at(-1), last = labels.length - 1;
    const x = i => pad.l + (width - pad.l - pad.r) * i / last, y = v => pad.t + (h - pad.t - pad.b) * (1 - (v - a0) / (a1 - a0));
    const s = svg('svg', { width, height: h, viewBox: `0 0 ${width} ${h}`, role: 'img', 'aria-label': name });
    const digits = axis[1] - axis[0] < 1 ? (axis.every(v => Number.isInteger(+(v * 10).toFixed(4))) ? 1 : 2) : 0;
    axis.forEach(v => s.append(svg('line', { x1: pad.l, x2: width - pad.r, y1: y(v), y2: y(v), class: v === 0 && a0 < 0 ? 'zero' : 'rule' }), svg('text', { x: pad.l - 9, y: y(v) + 4, 'text-anchor': 'end' }, v.toFixed(digits) + unit)));
    labels.forEach((l, i) => { const t = tick(l, i, small); if (t) s.append(svg('text', { x: x(i), y: h - 8, 'text-anchor': 'middle' }, t)); });
    [...series].reverse().forEach(q => {
      const d = q.values.map((v, i) => v == null ? '' : (i && step ? `H${x(i).toFixed(1)}V${y(v).toFixed(1)}` : `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)).join('');
      s.append(svg('path', { d, class: 'line ' + q.cls }));
      if (!step && q.cls === 'now') q.values.forEach((v, i) => s.append(svg('circle', { cx: x(i), cy: y(v), r: 4, class: 'dot' })));
    });
    const hair = svg('line', { y1: pad.t, y2: h - pad.b, class: 'hair', visibility: 'hidden' }), hit = svg('rect', { x: 0, y: 0, width, height: h, fill: 'transparent' });
    s.append(hair, hit);
    const move = e => {
      const i = Math.max(0, Math.min(last, Math.round((e.clientX - s.getBoundingClientRect().left - pad.l) / (width - pad.l - pad.r) * last)));
      hair.setAttribute('x1', x(i)); hair.setAttribute('x2', x(i)); hair.setAttribute('visibility', 'visible');
      f.point(x(i), pad.t, series.map(q => [pct(q.values[i]), q.name, q.cls]), series[0].at(labels[i]));
    };
    const out = () => { hair.setAttribute('visibility', 'hidden'); f.tip.hidden = true; };
    hit.addEventListener('pointermove', move); hit.addEventListener('pointerdown', move); hit.addEventListener('pointerleave', out);
    return s;
  }

  // ---- Yields --------------------------------------------------------------------------
  const ORDER = ['1M', '3M', '6M', '1Y', '2Y', '3Y', '5Y', '7Y', '10Y', '20Y', '30Y'];
  const AREA = {
    US: { name: 'U.S. Treasury yield curve', short: 'United States', credit: 'Source: U.S. Treasury,', link: 'daily par yield curve rates' },
    EA: { name: 'Euro area yield curve', short: 'Euro area', credit: 'Source: ECB statistics,', link: 'yield curve, all government bonds' }
  };
  const words = t => t.replace(/^(\d+)M$/, (_, n) => n + (n === '1' ? ' month' : ' months')).replace(/^(\d+)Y$/, (_, n) => n + (n === '1' ? ' year' : ' years'));
  async function curve(root, json) {
    const desk = await read('macro-data/desk.json', json), f = frame(root), slider = html('input'), shown = html('output');
    let area = 'US', tenors, days, i;
    slider.type = 'range'; slider.min = 0;
    const wrap = html('label', 'pick range'), top = html('span', '', 'Date ');
    top.append(shown); wrap.append(top, slider);
    f.controls.append(select('Region', Object.entries(AREA).map(([k, v]) => [k, v.short]), area, v => { area = v; load(); }), wrap);
    function load() {
      const c = desk.curves[area];
      tenors = ORDER.filter(t => Number.isFinite(c.history.at(-1).values[t]));
      days = c.history.filter(d => tenors.every(t => Number.isFinite(d.values[t])));
      slider.max = days.length - 1; slider.value = i = days.length - 1;
      f.title.textContent = AREA[area].name;
      credit(f, AREA[area].credit, c.sourceURL, AREA[area].link, desk.generatedAt, false);
      update();
    }
    function update() {
      shown.textContent = date(days[i].date); slider.setAttribute('aria-valuetext', date(days[i].date));
      f.sub.textContent = 'Yield by maturity, in percent. Maturities are evenly spaced.';
      key(f, [[date(days[i].date), 'now'], [date(days[0].date), 'then']]);
      f.render();
    }
    f.draw = width => {
      const all = days.flatMap(d => tenors.map(t => d.values[t])), at = words;
      return lines(f, width, {
        labels: tenors, low: Math.min(...all), high: Math.max(...all), unit: '%', tick: t => t,
        name: `${AREA[area].name} on ${date(days[i].date)}: ${tenors.map(t => words(t) + ' ' + pct(days[i].values[t])).join(', ')}`,
        series: [{ name: date(days[i].date), cls: 'now', at, values: tenors.map(t => days[i].values[t]) }, { name: date(days[0].date), cls: 'then', at, values: tenors.map(t => days[0].values[t]) }]
      });
    };
    f.values = () => table(['Maturity', date(days[i].date), date(days[0].date)], tenors.map(t => [words(t), pct(days[i].values[t]), pct(days[0].values[t])]));
    slider.addEventListener('input', () => { i = +slider.value; update(); });
    load();
  }

  // ---- Futures positioning ----------------------------------------------------------------
  const GROUPS = {
    fx: ['Currencies', ['EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD', 'MXN', 'DXY']],
    rates: ['Stocks, bonds and volatility', ['ES', 'NQ', 'RTY', 'ZN', 'ZT', 'VX']],
    goods: ['Commodities', ['GC', 'SI', 'HG', 'CL', 'NG', 'ZC', 'ZW', 'ZS']],
    crypto: ['Crypto', ['BTC', 'ETH']]
  };
  const WHO = { leveraged: 'Leveraged funds', managedMoney: 'Managed money', nonCommercial: 'Non-commercial traders' };
  async function positioning(root, json) {
    const cot = await read('terminal-data/cot.json', json), f = frame(root);
    let group = 'fx';
    f.controls.append(select('Markets', Object.entries(GROUPS).map(([k, v]) => [k, v[0]]), group, v => { group = v; load(); }));
    let rows;
    function load() {
      rows = GROUPS[group][1].map(k => cot.markets[k]).filter(m => m?.history.at(-1)?.[m.spec]).map(m => {
        const [now, was] = [m.history.at(-1), m.history.at(-2)], [long, short] = now[m.spec], net = h => (h[m.spec][0] - h[m.spec][1]) / h.oi * 100;
        return { name: m.label, who: WHO[m.spec], long, short, net: long - short, share: net(now), change: was?.[m.spec] ? net(now) - net(was) : null, date: now.date };
      }).sort((a, b) => b.share - a.share);
      const who = [...new Set(rows.map(r => r.who))];
      f.title.textContent = 'Speculator positions in futures';
      f.sub.textContent = 'Net position as a share of open interest, ' + date(cot.latest) + '. ' + who.map((w, i) => i ? w.toLowerCase() : w).join(' and ') + '.';
      key(f, [['Net long', 'pos'], ['Net short', 'neg']]);
      credit(f, 'Source: CFTC,', cot.sourceURL, 'Commitments of Traders', cot.generatedAt, cot.stale);
      f.render();
    }
    f.draw = width => {
      const line = 36, h = rows.length * line + 8, label = width < 560 ? 124 : 170, end = 66, most = Math.max(...rows.map(r => Math.abs(r.share)), 1);
      const down = Math.max(0, ...rows.map(r => -r.share)), up = Math.max(0, ...rows.map(r => r.share)), room = width - label - end * ((down > 0) + (up > 0)), scale = room / Math.max(down + up, most);
      const zero = label + (down ? end + down * scale : 0), s = svg('svg', { width, height: h, viewBox: `0 0 ${width} ${h}`, role: 'img', 'aria-label': f.sub.textContent + ' ' + rows.map(r => r.name + ' ' + signed(r.share)).join(', ') });
      rows.forEach((r, i) => {
        const y = 4 + i * line, w = Math.max(1, Math.abs(r.share) * scale), g = svg('g', { class: 'bar-row' }), right = r.share >= 0, c = Math.min(4, w);
        const d = right ? `M${zero} ${y + 9}H${zero + w - c}q${c} 0 ${c} ${c}V${y + 27 - c}q0 ${c} ${-c} ${c}H${zero}Z` : `M${zero} ${y + 9}H${zero - w + c}q${-c} 0 ${-c} ${c}V${y + 27 - c}q0 ${c} ${c} ${c}H${zero}Z`;
        g.append(svg('text', { x: 0, y: y + 22, class: 'name' }, r.name), svg('path', { d, class: right ? 'pos' : 'neg' }),
          svg('text', { x: right ? zero + w + 7 : zero - w - 7, y: y + 22, 'text-anchor': right ? 'start' : 'end', class: 'value' }, signed(r.share)),
          svg('rect', { x: 0, y, width, height: line, fill: 'transparent' }));
        const show = () => f.point(zero, y + line, [[count(r.long), 'long contracts'], [count(r.short), 'short contracts'], ...(r.change == null ? [] : [[signed(r.change).replace('%', ' pts'), 'change on the week']])], r.name + ', ' + r.who.toLowerCase());
        g.addEventListener('pointerenter', show); g.addEventListener('pointerdown', show); g.addEventListener('pointerleave', () => { f.tip.hidden = true; });
        s.append(g);
      });
      s.append(svg('line', { x1: zero, x2: zero, y1: 0, y2: h, class: 'zero' }));
      return s;
    };
    f.values = () => table(['Market', 'Net, share of open interest', 'Change on the week', 'Long', 'Short'], rows.map(r => [r.name, signed(r.share), r.change == null ? 'n/a' : signed(r.change).replace('%', ' pts'), count(r.long), count(r.short)]));
    load();
  }

  // ---- Policy rates -------------------------------------------------------------------------
  async function policy(root, json) {
    const data = await read('terminal-data/policy.json', json), f = frame(root), areas = Object.values(data.areas).sort((a, b) => a.bank.localeCompare(b.bank));
    let bank = data.areas.US ? 'US' : areas[0].area;
    f.controls.append(select('Central bank', areas.map(a => [a.area, a.bank]), bank, v => { bank = v; load(); }));
    function load() {
      const a = data.areas[bank], [month, value] = a.history.at(-1);
      f.title.textContent = a.bank + ' policy rate';
      f.sub.textContent = pct(value) + ' at the end of ' + date(month) + '. Monthly, since ' + date(a.history[0][0]) + '.';
      credit(f, 'Source: Bank for International Settlements,', data.sourceURL, 'central bank policy rates', data.generatedAt, data.stale);
      f.render();
    }
    f.draw = width => {
      const { history, bank: name } = data.areas[bank], values = history.map(h => h[1]);
      return lines(f, width, {
        labels: history.map(h => h[0]), low: Math.min(0, ...values), high: Math.max(...values, 1), unit: '%', step: true, name: f.title.textContent + ', ' + f.sub.textContent,
        tick: (m, i, small) => m.endsWith('-01') && (+m.slice(0, 4) - 2015) % (small ? 4 : 2) === 0 && i < history.length - 8 ? m.slice(0, 4) : '',
        series: [{ name, cls: 'now', at: m => date(m), values }]
      });
    };
    f.values = () => table(['Month', 'Rate at month end'], [...data.areas[bank].history].reverse().map(([m, v]) => [date(m), pct(v)]));
    load();
  }

  const KINDS = { curve, positioning, policy };
  function mount(root, kind, json) {
    root.setAttribute('aria-busy', 'true');
    return KINDS[kind](root, json).catch(() => {
      const again = html('button', 'btn', 'Load the chart again');
      again.type = 'button';
      again.addEventListener('click', () => mount(root, kind, json));
      const p = html('p', 'empty', 'This feed did not answer. ');
      root.replaceChildren(p, again);
    }).finally(() => root.removeAttribute('aria-busy'));
  }
  window.FynxCharts = { mount };
})();
