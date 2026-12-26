/* Event Lab page. Reads the same published event history and daily bars as Market Memory. When a file cannot be read the page says so. */
(function () {
  'use strict';
  const D = window.FynxDesk, E = window.FynxEventLab, box = D && document.getElementById('el-output'); if (!box || !E) return;
  const {el} = D, $ = id => document.getElementById(id), form = $('el-form'), status = $('el-status'), LOCAL = '/assets/data/research/';
  const NAMES = Object.fromEntries([...form.elements.market.options].map(o => [o.value, o.dataset.name || o.textContent]));
  const signed = (v, d = 2) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d) + '%', plain = (v, d = 2) => Math.abs(v).toFixed(d) + '%';
  const day = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC'});
  const WINDOW = {'1d': ['by the end of the day', 'an ordinary day'], '7d': ['over the next 7 days', 'an ordinary 7 days'], '30d': ['over the next 30 days', 'an ordinary 30 days']};
  const cache = new Map(), load = file => {
    if (!cache.has(file)) { const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname), get = () => D.snapshot('research-data', 'assets/data/research/' + file), own = () => D.getJSON(LOCAL + file); const p = (local ? own().catch(get) : get().catch(own)); cache.set(file, p); p.catch(() => cache.delete(file)); }
    return cache.get(file);
  };
  let sets = [], eventId = 'fed', horizon = '1d', at = -1, run = 0, result = null, bars = null;
  const params = new URLSearchParams(location.search); if (NAMES[params.get('market')]) form.elements.market.value = params.get('market'); if (params.get('event')) eventId = params.get('event');
  const press = (group, value) => group.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.value === value)));
  function chips() {
    $('el-events').replaceChildren(...sets.map(s => el('button', {type: 'button', 'data-value': s.id, onclick: () => { eventId = s.id; press($('el-events'), eventId); draw(); }}, s.label)));
    press($('el-events'), eventId);
  }
  const NS = 'http://www.w3.org/2000/svg', svg = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  function chart(rows) {
    const W = Math.max(300, box.clientWidth || 720), H = W < 520 ? 230 : 300, L = 40, T = 12, B = 24, max = Math.max(...rows.map(r => Math.abs(r.pct))) * 1.06 || 1, up = rows.some(r => r.pct > 0), down = rows.some(r => r.pct < 0);
    const hi = up ? max : max * .15, lo = down ? -max : -max * .15, y = v => T + (hi - v) / (hi - lo) * (H - T - B), step = (W - L) / rows.length, w = Math.max(1.5, step - Math.min(4, step * .28));
    const root = svg('svg', {viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'tt-bars', 'aria-hidden': 'true'});
    const tick = [5, 2, 1, .5, .2, .1].find(t => max / t >= 1.6) || .05; for (let k = Math.ceil(lo / tick); k * tick <= hi; k++) { const v = k * tick; if (Math.abs(k) > 8) continue; root.append(svg('line', {x1: L, x2: W, y1: y(v), y2: y(v), class: k ? 'grid' : 'zero'})); const t = svg('text', {x: L - 7, y: y(v) + 4, 'text-anchor': 'end'}); t.textContent = (v > 0 ? '+' : v < 0 ? '−' : '') + +Math.abs(v).toFixed(2) + '%'; root.append(t); }
    const nodes = rows.map((r, i) => { const n = svg('rect', {x: L + i * step + (step - w) / 2, width: w, y: Math.min(y(0), y(r.pct)), height: Math.max(1, Math.abs(y(r.pct) - y(0))), class: r.pct >= 0 ? 'up' : 'dn'}); root.append(n); return n; });
    const years = rows.map((r, i) => [r.date.slice(0, 4), L + i * step]).filter(([year], i, a) => !i || a[i - 1][0] !== year), labels = []; for (const [year, x] of years) { if (labels.length === 1 && x - labels[0][1] <= 38) labels.pop(); if ((!labels.length || x - labels.at(-1)[1] > 38) && x < W - 28) labels.push([year, x]); }
    for (const [year, x] of labels) { const t = svg('text', {x, y: H - 6}); t.textContent = year; root.append(t); }
    const wrap = el('div', {class: 'tt-chart', tabindex: '0', role: 'slider', 'aria-label': 'Past events, oldest to newest', 'aria-valuemin': '1', 'aria-valuemax': String(rows.length)}), note = el('p', {class: 'tt-pick', 'aria-live': 'off'});
    const show = i => {
      at = Math.max(0, Math.min(rows.length - 1, i)); nodes.forEach((n, k) => n.toggleAttribute('data-on', k === at)); const r = rows[at], url = D.safeURL?.(r.statementURL || r.sourceURL) || (/^https:\/\//.test(r.statementURL || r.sourceURL || '') ? r.statementURL || r.sourceURL : null);
      const what = r.decision ? {cut: 'Rate cut', hike: 'Rate hike', hold: 'No change'}[r.decision] || 'Fed decision' : 'Jobless claims'; wrap.setAttribute('aria-valuenow', String(at + 1)); wrap.setAttribute('aria-valuetext', `${day(r.date)}: ${what}, ${signed(r.pct)}`);
      note.replaceChildren(el('strong', {}, day(r.date)), el('span', {}, what), el('b', {class: r.pct >= 0 ? 'tt-up' : 'tt-dn'}, signed(r.pct)), ...(url ? [el('a', {href: url, target: '_blank', rel: 'noopener noreferrer'}, 'Official release ↗︎')] : []));
    };
    const pointer = e => { const b = root.getBoundingClientRect(); show(Math.floor(((e.clientX - b.left) / b.width * W - L) / step)); };
    root.addEventListener('pointermove', pointer); root.addEventListener('pointerdown', pointer);
    wrap.addEventListener('keydown', e => { const d = {ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, Home: -1e6, End: 1e6}[e.key]; if (d) { e.preventDefault(); show(at + d); } });
    wrap.append(root); show(rows.length - 1); return [wrap, note];
  }
  const stat = (label, value, foot) => el('div', {class: 'metric'}, el('span', {class: 'metric-label'}, label), el('div', {class: 'metric-value'}, value), el('span', {class: 'metric-foot'}, foot));
  function stop() {
    const out = $('el-stop-output'), pct = form.elements.stop.valueAsNumber, side = form.elements.side.value, set = sets.find(s => s.id === eventId);
    if (!result?.days || !set) return out.replaceChildren(); const t = E.stopTest(result.days, pct, side); if (!t) return out.replaceChildren(el('p', {class: 'notice subtle'}, 'Enter a stop distance above 0.'));
    const last = bars?.at(-1)?.close, dp = last > 1000 ? 0 : last > 20 ? 2 : 4;
    out.replaceChildren(el('p', {class: 'tt-answer'}, el('strong', {}, `${t.hit} of ${t.n}`), ` ${set.many} moved far enough to reach that stop (${Math.round(t.share * 100)}%).`), el('div', {class: 'tt-meter', 'aria-hidden': 'true'}, el('i', {style: `width:${(t.share * 100).toFixed(1)}%`})),
      el('p', {class: 'muted small'}, `Counted for a ${side === 'sell' ? 'sell' : 'buy'} opened at the close before the event.${last ? ` At the latest price in this history, ${plain(pct)} is about ${(last * pct / 100).toLocaleString('en-US', {minimumFractionDigits: dp, maximumFractionDigits: dp})}.` : ''} Spread and slippage are not included.`));
  }
  async function draw() {
    const id = ++run, market = form.elements.market.value, name = NAMES[market], set = sets.find(s => s.id === eventId) || sets[0]; if (!set) return; eventId = set.id;
    status.textContent = `Reading ${name} prices…`; box.setAttribute('aria-busy', 'true');
    try { const file = await load(`bars/${market}-D1.json`); if (id !== run) return; bars = file.bars; result = E.analyze(bars, set.events, horizon); }
    catch { if (id !== run) return; box.removeAttribute('aria-busy'); result = null; status.textContent = ''; box.replaceChildren(failure(draw)); stop(); return; }
    box.removeAttribute('aria-busy');
    if (!result.event?.n) { status.textContent = ''; box.replaceChildren(el('p', {class: 'notice'}, `There is no ${name} price history for these events.`)); stop(); return; }
    const e = result.event, big = result.rows.reduce((a, b) => Math.abs(b.pct) > Math.abs(a.pct) ? b : a), small = result.status === 'small-sample';
    status.textContent = `${name}: ${e.n} ${e.n === 1 ? set.one : set.many} from ${day(result.rows[0].date)} to ${day(result.rows.at(-1).date)}.`;
    box.replaceChildren(
      el('p', {class: 'tt-headline'}, `After ${set.many}, ${name} moved ${plain(e.meanAbs)} on average ${WINDOW[horizon][0]}. `, el('strong', {}, `That is ${result.ratio.toFixed(1)} times ${WINDOW[horizon][1]}.`)),
      ...chart(result.rows),
      el('div', {class: 'metric-grid'}, stat('Average size of move', plain(e.meanAbs), `Ordinary: ${plain(result.baseline.meanAbs)}`), stat('Biggest move', signed(big.pct), day(big.date)), stat('Closed higher', `${e.up} of ${e.n}`, `${Math.round(e.upShare * 100)}%. Likely range ${Math.round(e.upLo * 100)}% to ${Math.round(e.upHi * 100)}%`), stat('Middle result', signed(e.median), 'Half were above, half below')),
      el('p', {class: 'notice subtle'}, small ? 'This is a very small sample. Do not read much into it.' : result.p != null && result.p < .05 ? 'The average direction differs from ordinary periods in this sample. That describes the past and may not repeat.' : 'The average direction is not clearly different from ordinary periods. The size of the move is the useful part.'));
    stop();
  }
  const failure = retry => el('div', {class: 'notice tt-fail'}, el('span', {}, 'The price or event history could not be loaded. No numbers are estimated.'), el('button', {type: 'button', class: 'secondary', onclick: retry}, 'Try again'));
  async function next() {
    const list = $('el-next');
    try {
      const c = await load('calendar.json'), now = Date.now(), all = [...(c.all || []), ...(Array.isArray(c.nextWeek) ? c.nextWeek : [])].filter(e => e.impact === 'high' && Date.parse(e.time) > now).sort((a, b) => Date.parse(a.time) - Date.parse(b.time)).slice(0, 4);
      if (!all.length) return list.replaceChildren(el('p', {class: 'muted'}, 'No more high-impact releases are listed in the current weekly calendar.'));
      list.replaceChildren(el('ul', {class: 'tt-next'}, all.map(e => el('li', {}, el('b', {}, e.currency), el('span', {}, e.title), el('time', {datetime: e.time}, new Date(e.time).toLocaleString('en-US', {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}))))));
    } catch { list.replaceChildren(el('p', {class: 'muted'}, 'The weekly calendar could not be loaded.')); }
  }
  async function start() {
    status.textContent = 'Loading the event history…'; next();
    try { sets = E.sets(await load('events.json')); if (!sets.length) throw Error('empty'); } catch { status.textContent = ''; box.replaceChildren(failure(start)); return; }
    if (!sets.some(s => s.id === eventId)) eventId = sets[0].id; chips(); draw();
  }
  form.addEventListener('submit', e => e.preventDefault()); form.elements.market.addEventListener('change', draw);
  $('el-window').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { horizon = b.dataset.value; press($('el-window'), horizon); draw(); } });
  for (const n of ['stop', 'side']) form.elements[n].addEventListener('input', stop);
  let width = innerWidth, wait; addEventListener('resize', () => { if (innerWidth === width) return; width = innerWidth; clearTimeout(wait); wait = setTimeout(draw, 200); });
  start();
})();
