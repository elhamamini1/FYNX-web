/* Draws a market board: groups of delayed quotes with the day's move, longer changes, the 52-week range and a 30-day line.
 * Data: terminal-data/boards.json (every 15 minutes). Until that file exists, the full markets.json is read instead. */
(function () {
  'use strict';
  const C = window.FynxBoardCore, host = document.querySelector('[data-market-board]');
  if (!host || !C) return;
  const key = host.dataset.marketBoard, BASE = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/terminal-data/';
  const status = document.getElementById('mb-status'), refresh = document.getElementById('mb-refresh'), search = document.getElementById('mb-filter'), sorting = {};
  let rows = [], filter = '', busy = false, retrieved;
  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) if (v != null && v !== false) k === 'class' ? n.className = v : k.startsWith('on') ? n.addEventListener(k.slice(2), v) : n.setAttribute(k, v === true ? '' : v);
    n.append(...kids.flat().filter(k => k != null)); return n;
  }
  const finite = C.finite;
  function price(row, v = row.price) {
    if (!finite(v)) return '—';
    if (C.isYield(row)) return v.toFixed(3) + '%';
    const d = /^FX/.test(row.group) ? (v >= 20 ? 3 : 5) : v < 1 ? 4 : /^Rate/.test(row.group) ? 3 : 2;
    return v.toLocaleString('en-US', {minimumFractionDigits: Math.min(2, d), maximumFractionDigits: d});
  }
  const tone = v => finite(v) && v !== 0 ? v > 0 ? 'md-up' : 'md-down' : '';
  const signed = (v, d, unit) => !finite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d) + unit;
  const pct = v => el('span', {class: tone(v)}, signed(v, 2, '%'));
  const day = row => { const m = C.move(row); return el('span', {class: tone(m.value)}, m.unit === 'bp' ? signed(m.value, 1, ' bp') : signed(m.value, 2, '%')); };
  const stamp = iso => { const t = Date.parse(iso); return Number.isFinite(t) ? new Date(t).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) : 'time not given'; };
  function spark(row) {
    const v = row.spark; if (!v || v.length < 5) return '—';
    const lo = Math.min(...v), span = Math.max(...v) - lo || 1, NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), line = document.createElementNS(NS, 'polyline');
    svg.setAttribute('viewBox', '0 0 104 32'); svg.setAttribute('class', 'md-spark'); svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Last ' + v.length + ' closes, from ' + price(row, v[0]) + ' to ' + price(row, v.at(-1)));
    line.setAttribute('points', v.map((x, i) => (i / (v.length - 1) * 102 + 1).toFixed(1) + ',' + (30 - (x - lo) / span * 28).toFixed(1)).join(' '));
    line.setAttribute('fill', 'none'); line.setAttribute('stroke-width', '1.6'); line.setAttribute('stroke', v.at(-1) >= v[0] ? 'var(--green)' : 'var(--red)'); svg.append(line); return svg;
  }
  function range(row) {
    const at = C.position(row); if (at == null) return '—';
    return el('span', {class: 'mb-range', title: 'Low ' + price(row, row.low52) + ' · High ' + price(row, row.high52)}, el('small', null, price(row, row.low52)), el('i', {'aria-hidden': 'true'}, el('b', {style: 'left:' + at.toFixed(1) + '%'})), el('small', null, price(row, row.high52)));
  }
  const COLUMNS = [['name', 'Name'], ['price', 'Last'], ['move', 'Day'], ['week', '1 week'], ['month', '1 month'], ['ytd', 'This year'], [null, '30 days'], [null, '52-week range'], ['asOf', 'Time']];
  function table(section) {
    const sorted = sorting[section.title], list = sorted ? C.sort(section.rows, sorted.key, sorted.dir) : section.rows;
    const head = COLUMNS.map(([k, label], i) => { const on = sorted?.key === k && k; return el('th', {scope: 'col', class: i > 0 && i < 6 ? 'md-num' : null, 'aria-sort': on ? sorted.dir > 0 ? 'ascending' : 'descending' : null},
      k ? el('button', {type: 'button', 'data-sort': k, onclick: () => { sorting[section.title] = {key: k, dir: on ? -sorted.dir : k === 'name' ? 1 : -1}; draw(); document.getElementById(id(section)).querySelector(`[data-sort="${k}"]`)?.focus(); }}, label + (on ? sorted.dir > 0 ? ' ↑' : ' ↓' : '')) : label); });
    const body = list.map(row => el('tr', null,
      el('th', {scope: 'row'}, el('a', {href: '/terminal?sym=' + encodeURIComponent(row.symbol), title: 'Open ' + row.name + ' in FYNX Terminal'}, row.name), el('small', null, row.symbol.replace(/^\^/, '').replace(/=[FX]$/, ''))),
      el('td', {class: 'md-num'}, price(row)), el('td', {class: 'md-num'}, day(row)),
      // A percent change of a yield is easy to misread, so yields show every change in basis points.
      ...['week', 'month', 'ytd'].map(k => el('td', {class: 'md-num'}, C.isYield(row) ? el('span', {class: tone(row[k])}, signed(row[k], 1, ' bp')) : pct(row[k]))), el('td', null, spark(row)), el('td', null, range(row)), el('td', null, el('small', {class: row.stale ? 'md-warn' : null}, stamp(row.asOf) + (row.stale ? ' · older' : '')))));
    return el('div', {class: 'md-scroll', tabindex: '0', role: 'region', 'aria-label': section.title}, el('table', null, el('thead', null, el('tr', null, head)), el('tbody', null, body)));
  }
  const id = section => 'mb-' + section.title.toLowerCase().replace(/[^a-z]+/g, '-');
  function strip(all) {
    const top = all.flatMap(x => x.rows).slice(0, 6);
    return el('div', {class: 'md-strip', role: 'group', 'aria-label': 'At a glance'}, top.map(row => el('a', {href: '/terminal?sym=' + encodeURIComponent(row.symbol)}, el('b', null, row.name), el('span', {class: 'md-striprow'}, el('strong', null, price(row)), day(row)))));
  }
  function curve() {
    const points = [['^IRX', '3 months'], ['^FVX', '5 years'], ['^TNX', '10 years'], ['^TYX', '30 years']].map(([s, label]) => [label, rows.find(r => r.symbol === s)?.price]).filter(p => finite(p[1]));
    if (key !== 'rates-bonds' || points.length < 3) return null;
    const max = Math.max(...points.map(p => p[1])), min = Math.min(...points.map(p => p[1]));
    // Never substitute an intermediate maturity for a missing end of the curve.
    const short = points.find(p => p[0] === '3 months'), long = points.find(p => p[0] === '30 years');
    const spread = short && long ? (long[1] - short[1]) * 100 : null;
    const comparison = spread == null ? 'The 30-year to 3-month spread is unavailable.' :
      spread === 0 ? 'The 30-year and 3-month yields are equal.' :
      `The 30-year yield is ${Math.abs(spread).toFixed(1)} bp ${spread > 0 ? 'above' : 'below'} the 3-month yield.`;
    return el('section', {class: 'mb-curve', 'aria-labelledby': 'mb-curve'}, el('h2', {id: 'mb-curve'}, 'US yield curve'),
      el('div', {class: 'mb-bars'}, points.map(([label, v]) => el('div', null, el('strong', null, v.toFixed(2) + '%'), el('i', {'aria-hidden': 'true', style: 'height:' + (30 + (v - min) / (max - min || 1) * 70).toFixed(0) + '%'}), el('span', null, label)))),
      el('p', {class: 'md-meta'}, comparison + ' The bars start above zero. Compare the yields shown above each bar.'));
  }
  function draw() {
    const q = filter.toLowerCase(), all = C.sections(key, rows).map(x => ({...x, rows: q ? x.rows.filter(r => (r.name + ' ' + r.symbol).toLowerCase().includes(q)) : x.rows})).filter(x => x.rows.length);
    const out = document.getElementById('mb-tables');
    out.replaceChildren(...(q ? [] : [strip(all), curve()].filter(Boolean)), ...all.map(x => el('section', {id: id(x), class: 'mb-section'}, el('h2', null, x.title), table(x))));
    if (!all.length) out.append(el('p', {class: 'md-empty', role: 'status'}, q ? 'Nothing on this page matches “' + filter + '”.' : 'These quotes are not available right now.'));
  }
  async function read(file) {
    const r = await fetch(BASE + file, {credentials: 'omit', signal: AbortSignal.timeout(15000)});
    if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
  }
  async function quotes(file) {
    const data = await read(file);
    const items = (Array.isArray(data.items) ? data.items : C.snapshot(data.quotes))
      .filter(r => typeof r?.symbol === 'string' && typeof r.name === 'string' && finite(r.price) && r.price > 0);
    if (!C.sections(key, items).length) throw new Error('No quotes for this board');
    return {items, generatedAt:data.generatedAt, stale:data.stale};
  }
  async function load() {
    if (busy) return; busy = true;
    refresh.disabled = true;
    if (!rows.length) status.textContent = 'Loading quotes…';
    try {
      const data = await quotes('boards.json').catch(() => quotes('markets.json'));
      // A CDN fallback can be older than the successful response already on screen.
      if (retrieved && Number.isFinite(Date.parse(retrieved)) &&
          !(Date.parse(data.generatedAt) >= Date.parse(retrieved))) throw Error('Older data');
      retrieved = data.generatedAt;
      rows = data.items.map(r => ({...r,stale:!!(data.stale || r.stale || r.status === 'stale')}));
      search.disabled = false;
      const age = Date.now() - Date.parse(data.generatedAt), old = !!data.stale || !(age >= -300000 && age < 90 * 60000);
      status.textContent = 'Delayed quotes · collected ' + stamp(data.generatedAt) + (old ? ' · older snapshot' : '') + ' · see each row for quote time';
      status.className = old ? 'md-meta md-warn' : 'md-meta'; draw();
    } catch {
      status.textContent = rows.length ? 'Could not update. Showing the last quotes collected ' + stamp(retrieved) + '.' : 'Quotes unavailable. Showing the instruments covered. Select Refresh to retry.';
      status.className = 'md-meta md-warn';
    } finally { busy = false; refresh.disabled = false; }
  }
  async function movers() {
    const box = document.getElementById('mb-movers'); if (!box) return;
    try {
      const d = await read('movers.json'), lists = [['Biggest gains', d.gainers], ['Biggest falls', d.losers], ['Most traded', d.active]].filter(x => Array.isArray(x[1]) && x[1].length);
      if (!lists.length) { box.hidden = true; return; }
      const age = Date.now() - Date.parse(d.stocksAsOf);
      const older = d.stale || d.stocksStale || !(age >= -300000 && age <= 90 * 60000);
      box.replaceChildren(el('h2', null, 'US stock movers'), el('div', {class: 'mb-movers'}, lists.map(([title, list]) => el('div', null, el('h3', null, title), el('ul', null, list.filter(r => finite(r.price) && finite(r.changePct)).slice(0, 6).map(r => el('li', null, el('a', {href: '/terminal?sym=' + encodeURIComponent(r.symbol)}, el('b', null, r.symbol), el('small', null, r.name)), el('span', null, '$' + r.price.toFixed(2)), pct(r.changePct))))))),
        el('p', {class: 'md-meta'}, 'Gains and falls cover US companies worth at least $10 billion. Nasdaq screener, ' + stamp(d.stocksAsOf) + (older ? ' · older snapshot. ' : '. '), el('a', {href: '/markets/trending'}, 'All trending stocks')));
      box.hidden = false;
    } catch { box.hidden = true; }
  }
  async function news() {
    const box = document.getElementById('mb-news'), desk = box?.dataset.desk; if (!desk || !window.FynxCoverage) return;
    try {
      const {items} = await window.FynxCoverage.archive(desk, window.FynxEdition?.get() || 'us').first(false);
      const list = items.slice(0, 6); if (!list.length) return;
      box.querySelector('ul').replaceChildren(...list.map(n => el('li', null, el('a', {href: window.FynxCoverage.href(n) || '/news/' + desk}, n.title), el('small', null, n.source + ' · ' + stamp(n.publishedAt))))); box.hidden = false;
    } catch { box.hidden = true; }
  }
  const tabs = document.querySelector('.md-nav'), here = tabs?.querySelector('[aria-current]');
  if (here) tabs.scrollLeft = here.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - here.offsetWidth) / 2;
  search.addEventListener('input', e => { filter = e.target.value.trim().slice(0, 60); draw(); });
  refresh.addEventListener('click', () => { load(); movers(); });
  // The site's shared 15-minute schedule presses Refresh (assets/js/auto-refresh.js), so there is no second timer here.
  load(); movers(); news();
})();
