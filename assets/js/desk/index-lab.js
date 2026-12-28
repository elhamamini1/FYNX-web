/* Public, local-only index research. Only published snapshots are requested. */
(() => {
  'use strict';
  const D = window.FynxDesk, C = window.FynxIndexLab, S = window.FynxScreener;
  if (!document.getElementById('il-form') || !D || !C || !S) return;
  const {el, num, finite} = D, $ = id => document.getElementById('il-' + id);
  const div = (cls, ...nodes) => el('div', {class: cls}, ...nodes), note = text => el('p', {class: 'md-meta'}, text);
  const pct = n => finite(n) ? num(n * 100) + '%' : '—';
  const points = n => (n > 0.00005 ? '+' : '') + num(n, 3) + ' pp';
  const tone = n => n < 0 ? 'md-down' : n > 0 ? 'md-up' : '';
  const metric = (label, value, context, cls) => div('md-stat', el('span', null, label), el('strong', {class: cls}, value), el('small', null, context));
  const benchmarkName = result => result.benchmark === 'equal' ? 'Equal weight' : result.benchmark;
  const holding = $('weights'), form = $('form'), results = $('results'), breakdown = $('breakdown');
  const numCol = (label, key, format, color) => ({label, num: true, cell: r => format(r[key]), tone: color ? r => tone(r[key]) : null});
  let assets, loading = false, observer;

  function svg(tag, attrs, label) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    if (label !== undefined) node.textContent = label;
    return node;
  }
  function chart(result) {
    const {path} = result, last = path.length - 1;
    const slider = el('input', {type: 'range', min: 0, max: last, value: last, 'aria-label': 'Inspect index and benchmark by date'});
    const stamp = el('strong'), level = el('b'), ref = el('b');
    const plot = svg('svg', {role: 'img', 'aria-label': `Price performance from ${result.first} through ${result.last}. Both lines start at 100. Use the date slider for exact levels.`});
    const box = div('md-chart', div('md-charthead', stamp, div('il-key', 'Index ', level), div('il-key il-bench', benchmarkName(result) + ' ', ref)), plot, slider);
    const times = path.map(p => Date.parse(p.day));
    const values = path.flatMap(p => [p.index, p.benchmark]), high = Math.max(...values), low = Math.min(...values);
    const pad = (high - low) * 0.08 || 1, y = v => 10 + 196 * (high + pad - v) / (high - low + pad * 2);
    const cursor = svg('line', {class: 'md-cursor', y1: 8, y2: 210});
    const dots = ['index', 'benchmark'].map(key => svg('circle', {r: 3.7, class: 'il-' + key}));
    let width, x;
    function inspect(i) {
      const day = path[i];
      stamp.textContent = day.day;
      level.textContent = num(day.index);
      ref.textContent = num(day.benchmark);
      slider.value = i;
      slider.setAttribute('aria-valuetext', `${day.day}, index ${level.textContent}, ${benchmarkName(result)} ${ref.textContent}`);
      cursor.setAttribute('x1', x(i)); cursor.setAttribute('x2', x(i));
      dots.forEach((dot, j) => { dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(j ? day.benchmark : day.index)); });
    }
    const layout = () => {
      width = Math.max(270, box.clientWidth);
      x = i => 52 + (width - 62) * (times[i] - times[0]) / (times[last] - times[0]);
      plot.setAttribute('viewBox', `0 0 ${width} 236`);
      plot.replaceChildren();
      for (let k = 0; k <= 4; k++) {
        const v = low - pad + (high - low + 2 * pad) * k / 4;
        plot.append(svg('line', {x1: 52, x2: width - 10, y1: y(v), y2: y(v), class: 'md-gridline'}),
          svg('text', {x: 45, y: y(v) + 4, 'text-anchor': 'end'}, D.compact(v, 1)));
      }
      plot.append(svg('line', {x1: 52, x2: width - 10, y1: y(100), y2: y(100), class: 'md-zero'}),
        svg('text', {x: 52, y: 230}, result.first), svg('text', {x: width - 10, y: 230, 'text-anchor': 'end'}, result.last));
      for (const field of ['index', 'benchmark']) {
        const d = path.map((p, j) => (j ? 'L' : 'M') + x(j).toFixed(2) + ',' + y(p[field]).toFixed(2)).join(' ');
        plot.append(svg('path', {d, class: 'il-' + field, 'stroke-width': 2, 'stroke-linejoin': 'round'}));
      }
      plot.append(cursor, ...dots);
      inspect(+slider.value);
    };
    slider.oninput = () => inspect(+slider.value);
    plot.onpointermove = e => {
      const rect = plot.getBoundingClientRect(), pos = (e.clientX - rect.left) * width / rect.width;
      let nearest = 0;
      for (let i = 1; i <= last; i++) if (Math.abs(pos - x(i)) < Math.abs(pos - x(nearest))) nearest = i;
      inspect(nearest);
    };
    layout();
    if (window.ResizeObserver) {
      // Geometry writes can change the observed height in WebKit. Render only
      // after a width change, outside the observer notification cycle.
      let pending = false;
      observer = new ResizeObserver(() => {
        if (pending || Math.max(270,box.clientWidth) === width) return;
        pending = true;
        requestAnimationFrame(() => {
          pending = false;
          if (box.isConnected && Math.max(270,box.clientWidth) !== width) layout();
        });
      });
      observer.observe(box);
    }
    return box;
  }

  function exportCSV(r) {
    const rows = [
      ['FYNX Index Lab', 'Hypothetical USD price returns', 'Yahoo Finance delayed', 'Nasdaq sectors'],
      ['From', r.first, 'Through', r.last, 'Benchmark', benchmarkName(r), 'Schedule', r.cycle, 'Cost bps', r.bps],
      ['Index return %', r.end.index - 100, 'Benchmark %', r.end.benchmark - 100, 'Active pp', r.end.index - r.end.benchmark, 'Paid pp', r.cost],
      ['Effective holdings', r.effective, 'Drawdown %', r.risk.drawdown * 100, 'Annualized volatility %', finite(r.risk.volatility) ? r.risk.volatility * 100 : '', 'Tracking error %', finite(r.risk.tracking) ? r.risk.tracking * 100 : '', 'Beta', r.risk.beta],
      [], ['Symbol', 'Name', 'Sector or fund group', 'Start %', 'End %', 'Price return %', 'Contribution pp', 'FYNX snapshot'],
      ...r.rows.map(a => [a.symbol, a.name, a.sector, a.target * 100, a.final * 100, a.change * 100, a.points, a.source]),
      [], ['Sector or fund group', 'Holdings', 'Start %', 'End %', 'Contribution pp'],
      ...r.sectors.map(a => [a.sector, a.count, a.target * 100, a.final * 100, a.points]),
      [], ['Date', 'Index after costs', benchmarkName(r), 'Original holdings without trading', 'One-way turnover %', 'Cost pp'],
      ...r.path.map(p => [p.day, p.index, p.benchmark, p.hold, p.turnover * 100, p.cost])
    ];
    D.download('fynx-index-' + r.last + '.csv', D.csv(rows));
  }
  function render(r) {
    const {end, risk, first, last} = r, active = end.index - end.benchmark;
    const download = el('button', {type: 'button', onclick: () => exportCSV(r)}, 'Download CSV');
    const summary = `${first} to ${last} · ${r.path.length} shared price dates · Base 100`;
    const caveats = [r.stale || Date.now() - Date.parse(last + 'T23:59:59Z') > 4 * 864e5 ? 'Older prices are in use.' : '',
      r.newer ? 'Some symbols have newer prices outside the shared range.' : '',
      r.short ? 'Shared history is shorter than the requested period.' : '',
      r.omitted ? `Skipped ${r.omitted} dates with incomplete prices.` : '',
      r.gap ? 'Gaps in the history prevent daily risk estimates.' : ''].filter(Boolean);
    results.replaceChildren(div('md-between', el('h2', null, 'Price performance'), download), note(summary),
      div('md-stats', metric('Index return', D.pct(end.index - 100), 'After trading costs', tone(end.index - 100)),
        metric(benchmarkName(r), D.pct(end.benchmark - 100), 'Benchmark return', tone(end.benchmark - 100)),
        metric('Difference', points(active), 'Index less benchmark', tone(active)), metric('Max drawdown', pct(risk.drawdown), 'From prior peak')),
      chart(r), note(caveats.join(' ')), el('h3', null, 'Risk and concentration'),
      div('md-stats', metric('Volatility', pct(risk.volatility), 'Annualized'),
        metric('Tracking error', pct(risk.tracking), 'Annualized'),
        metric('Beta', num(risk.beta), 'Versus benchmark'),
        metric('Effective holdings', num(r.effective, 1), 'Of ' + r.rows.length + ' names')),
      note(r.path.length < 21 ? 'Daily risk estimates require at least 20 returns.' : 'Beta measures sensitivity to daily benchmark returns. A constant benchmark has no defined beta.'));
    const cols = [numCol('Target', 'target', pct), numCol('End weight', 'final', pct)];
    const effect = numCol('Contribution', 'points', points, true);
    const total = r.rows.reduce((v, a) => v + a.points, 0);
    const tick = row => el('span', {class: 'md-name'}, D.link(row.symbol, '/markets/trending?symbol=' + encodeURIComponent(row.symbol)), el('small', null, row.name));
    breakdown.replaceChildren(el('h2', null, 'Return attribution'),
      note(`Price contribution ${points(total)} · Trading costs ${num(r.cost, 3)} pp · Net return ${D.pct(end.index - 100, 3)}. Values in pp are percentage points.`),
      D.table('Holding contributions', [{label: 'Holding', cell: tick}, effect, ...cols, numCol('Price change', 'change', pct, true), {label: 'Sector or fund group', cell: row => row.sector}], r.rows),
      div('il-pair', div('', el('h3', null, 'Sector and fund contributions'),
        D.table('Sector and fund contributions', [{label: 'Group', cell: row => row.sector}, effect, ...cols], r.sectors)),
      div('', el('h3', null, 'Rebalance impact'),
        note(`${r.events.length} resets · ${pct(r.turnover)} cumulative one-way turnover · ${points(end.index - end.hold)} versus holding the original mix without trading.`),
        r.events.length ? D.table('Rebalance history', [{label: 'Date', cell: a => a.day}, numCol('Turnover', 'turnover', pct), numCol('Cost (pp)', 'cost', v => num(v, 4)), numCol('Index', 'index', v => num(v))], r.events) :
          note('No resets fall inside this window under the selected rule.'))));
  }
  function resetOutput() {
    observer?.disconnect(); results.replaceChildren(); breakdown.replaceChildren(); $('warning').textContent = '';
  }
  function run() {
    resetOutput();
    if (!assets || loading) return;
    try {
      render(C.simulate(assets, {text: holding.value, benchmark: $('benchmark').value, cycle: $('cycle').value,
        bps: $('cost').valueAsNumber, window: $('window').value}));
    } catch (e) { $('warning').textContent = e.message; }
  }
  const find = $('find');
  function add() {
    const symbol = C.ticker(find.value);
    if (loading || !assets?.has(symbol)) { $('warning').textContent = 'Select an available ticker from the search list.'; return; }
    const text = [holding.value.trim(), symbol].filter(Boolean).join('\n');
    try { C.parse(text); } catch (e) { $('warning').textContent = e.message; return; }
    holding.value = text; find.value = ''; run(); holding.focus();
  }
  find.oninput = () => {
    if (!assets) return;
    const term = find.value.trim().toUpperCase();
    $('list').replaceChildren(...[...assets.values()].filter(s => s.symbol.startsWith(C.ticker(term)) || s.name.toUpperCase().includes(term))
      .slice(0, 30).map(s => el('option', {value: s.symbol, label: s.name})));
  };
  find.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); add(); } };
  $('add').onclick = add;
  $('equal').onclick = () => {
    try { holding.value = C.parse(holding.value).map(r => r.symbol + ' 1').join('\n'); run(); }
    catch (e) { $('warning').textContent = e.message; }
  };
  $('clear').onclick = () => { holding.value = ''; find.value = ''; resetOutput(); find.focus(); };
  $('example').onclick = () => { form.reset(); run(); };
  form.oninput = e => {
    if (e.target === find || e.target.tagName === 'SELECT') return;
    resetOutput(); results.append(note('Run analysis to update the results for your edits.'));
  };
  form.onchange = e => { if (e.target.tagName === 'SELECT') run(); };
  form.onsubmit = e => { e.preventDefault(); run(); if (!$('warning').textContent && window.matchMedia?.('(max-width: 860px)').matches) results.scrollIntoView({block: 'start'}); };

  async function load() {
    if (loading) return;
    loading = true; resetOutput();
    $('refresh').disabled = $('add').disabled = $('run').disabled = true; results.setAttribute('aria-busy', 'true');
    $('status').textContent = 'Loading dated US price history…';
    try {
      const [h, m, s] = await Promise.all([
        D.getJSON(['https://raw.githubusercontent.com/elhamamini1/FYNX-web/market-discovery-data/history.json',
          'https://cdn.jsdelivr.net/gh/elhamamini1/FYNX-web@market-discovery-data/history.json'], 15000).catch(() => null),
        D.snapshot('terminal-data', 'markets.json').catch(() => null),
        D.snapshot('terminal-data', 'scanner.json').catch(() => null)
      ]);
      assets = C.catalog(h, m, Array.isArray(s?.stocks?.rows) ? S.stocks(s) : []);
      if (!assets.size) throw Error('No history');
      const stamp = (name, data) => name + (data ? ' · ' + D.stamp(data.generatedAt) : ' unavailable');
      $('status').textContent = [num(assets.size, 0) + ' symbols · Delayed USD prices from Yahoo Finance', stamp('History', h), stamp('Markets', m), stamp('Nasdaq sectors', s)].join('   /   ');
      find.oninput();
    } catch (_) {
      assets = null; $('status').textContent = 'Price history is unavailable. Your entries are unchanged. Refresh data to try again.';
    } finally {
      loading = false; $('refresh').disabled = false; $('add').disabled = $('run').disabled = !assets; results.setAttribute('aria-busy', 'false');
      if (assets) run();
    }
  }
  $('refresh').onclick = load;
  load();
})();
