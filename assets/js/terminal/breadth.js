/* SIGNALS · Drill into the daily snapshot behind Market Discovery and combine technical events.
 * Use the same aligned prices, Wilder RSI and breadth rules as /markets/breadth. A separate
 * screener snapshot supplies names and classifications only, never a different closing price. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  if (!PG) return;
  const {el, btn, tone, signed} = T, C = window.FynxDiscoveryCore;
  const finite = Number.isFinite, positive = x => finite(x) && x > 0;
  const indices = [['sp500', 'S&P 500'], ['ndx', 'Nasdaq-100'], ['dow', 'Dow 30'], ['all', 'All covered']];
  const groups = [['', 'Stocks'], ['sector', 'Sector'], ['industry', 'Industry'], ['country', 'Country'], ['size', 'Market cap']];
  const symbolOK = s => typeof s === 'string' && /^[A-Z][A-Z0-9-]{0,7}$/.test(s);
  const isoDay = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && finite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
  const url = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/market-discovery-data/history.json';
  let cache, pending, expires = 0;

  // Also used by CHARTS. No fetch on Terminal boot. Reject rewinds, broken axes and empty snapshots.
  T.loadDiscoveryHistory = function () {
    if (pending) return pending;
    if (cache && Date.now() < expires) return Promise.resolve(cache);
    pending = T.getJSON(url, {timeout: 20000, bust: true}).then(h => {
      const dates = h?.dates, generated = typeof h?.generatedAt === 'string' ? Date.parse(h.generatedAt) : NaN;
      if (h?.version !== 1 || !finite(generated) || generated > Date.now() + 300000 ||
          !Array.isArray(dates) || dates.length < 2 || dates.length > 400 ||
          !dates.every((d, i) => isoDay(d) && (!i || d > dates[i - 1])) || Date.parse(dates.at(-1)) > generated ||
          (cache && (dates.at(-1) < cache.dates.at(-1) || generated < Date.parse(cache.generatedAt)))) throw Error('Invalid or older price history');
      const prices = Object.fromEntries(Object.entries(h.prices || {}).filter(([s, v]) => symbolOK(s) &&
        Array.isArray(v) && v.length === dates.length && v.every(x => x === null || positive(x))));
      if (!Object.values(prices).some(v => positive(v.at(-1)))) throw Error('No prices on latest date');
      const members = {};
      for (const [k] of indices) if (k !== 'all') members[k] = Array.isArray(h.indices?.[k]) ? [...new Set(h.indices[k].filter(symbolOK))] : [];
      cache = {...h, prices, indices: members};
      expires = Date.now() + 600000;
      return cache;
    }).catch(e => {
      T.report('daily-history', e);
      if (!cache) return null;
      expires = Date.now() + 60000;
      return (cache = {...cache, stale: true});
    }).finally(() => { pending = null; });
    return pending;
  };

  const eventLabels = [
    ['high', 'New 20-day high'], ['low', 'New 20-day low'], ['yearHigh', 'New 250-day high'], ['yearLow', 'New 250-day low'],
    ['over', 'Overbought · RSI ≥ 70'], ['under', 'Oversold · RSI ≤ 30'],
    ['up50', 'Crossed above SMA 50'], ['dn50', 'Crossed below SMA 50'],
    ['up200', 'Crossed above SMA 200'], ['dn200', 'Crossed below SMA 200'],
    ['gold', 'Golden cross'], ['death', 'Death cross'], ['jump', 'Upside surprise ≥ 2σ'], ['drop', 'Downside surprise ≥ 2σ'],
    ['resistance', 'Resistance retest'], ['support', 'Support retest']
  ];
  const screens = [['events', 'Any signal'], ...eventLabels, ['volatile', 'Most volatile · 20 days'],
    ['above50', 'Above SMA 50'], ['below50', 'Below SMA 50'], ['above200', 'Above SMA 200'], ['below200', 'Below SMA 200'],
    ['up', 'Advancing'], ['down', 'Declining'], ['all', 'All stocks']];
  const titles = new Map(screens);
  const mean = a => a.reduce((acc, x) => acc + x, 0) / a.length;
  const pct = v => signed(v, 2, '%');
  const complete = (a, n) => a.length >= n && a.slice(-n).every(positive);
  function eventRow(sym, prices) {
    const row = {sym, ...C.technical(prices)}, {last, day, ma50, ma200, rsi} = row;
    const prev = prices.slice(0, -1), prior = C.technical(prev);
    // Summing a window of identical decimal quotes can leave a residual at machine precision.
    const canonical = n => finite(n) && Math.abs(n) < 1e-9 ? 0 : n;
    const cross = (a, b) => finite(a) && finite(b) ? canonical(a) > 0 && canonical(b) <= 0 ? 1 : canonical(a) < 0 && canonical(b) >= 0 ? -1 : 0 : null;
    const relation = r => finite(r.ma50) && finite(r.ma200) ? r.ma200 - r.ma50 : null;
    // last/SMA200 - last/SMA50 has the same sign as SMA50 - SMA200 for positive prices.
    const c50 = cross(ma50, prior.ma50), c200 = cross(ma200, prior.ma200), trend = cross(relation(row), relation(prior));
    const extreme = n => {
      if (!complete(prices, n)) return null;
      const past = prev.slice(1 - n);
      return last > Math.max(...past) ? 1 : last < Math.min(...past) ? -1 : 0;
    };
    const month = extreme(20), year = extreme(250);
    let z = null, vol = null;
    if (complete(prices, 21)) {
      const returns = prices.slice(-21).map((p, i, all) => i ? C.move(p, all[i - 1]) : null).slice(1);
      const sd = (xs, avg) => Math.sqrt(xs.reduce((s, x) => s + (x - avg) ** 2, 0) / (xs.length - 1));
      vol = sd(returns, mean(returns)) * Math.sqrt(252);
      if (positive(prices.at(-22))) {
        const past = [C.move(prices.at(-21), prices.at(-22)), ...returns.slice(0, -1)];
        const avg = mean(past), sigma = sd(past, avg);
        if (sigma > 1e-9) z = (day - avg) / sigma;
      }
    }
    // Retest of a previous closing extreme after a meaningful excursion. No forward-looking confirmation.
    const retest = direction => {
      if (!complete(prices, 41)) return null;
      const past = prev.slice(-40), ref = (direction > 0 ? Math.max : Math.min)(...past), pos = past.lastIndexOf(ref);
      if (pos > 35 || Math.abs(last / ref - 1) > .01) return false;
      return past.slice(pos + 1).some(p => direction * (p / ref - 1) <= -.03);
    };
    const rule = (available, match) => available ? match : null;
    const flags = {
      all: true, volatile: rule(finite(vol), true), up: rule(finite(day), day > 0), down: rule(finite(day), day < 0),
      above50: rule(finite(ma50), canonical(ma50) > 0), below50: rule(finite(ma50), canonical(ma50) < 0),
      above200: rule(finite(ma200), canonical(ma200) > 0), below200: rule(finite(ma200), canonical(ma200) < 0),
      high: rule(finite(month), month === 1), low: rule(finite(month), month === -1),
      yearHigh: rule(finite(year), year === 1), yearLow: rule(finite(year), year === -1),
      over: rule(finite(rsi), rsi >= 70), under: rule(finite(rsi), rsi <= 30),
      up50: rule(finite(c50), c50 === 1), dn50: rule(finite(c50), c50 === -1),
      up200: rule(finite(c200), c200 === 1), dn200: rule(finite(c200), c200 === -1),
      gold: rule(finite(trend), trend === 1), death: rule(finite(trend), trend === -1),
      jump: rule(finite(z), z >= 2), drop: rule(finite(z), z <= -2), resistance: retest(1), support: retest(-1)
    };
    const events = eventLabels.filter(([id]) => flags[id]).map(([, label]) => label);
    flags.events = rule(eventLabels.some(([id]) => flags[id] != null), !!events.length);
    return {...row, ma50: canonical(ma50), ma200: canonical(ma200), vol, z, flags, events, magnitude: finite(day) ? Math.abs(day) : null};
  }

  function metadata(sc) {
    const list = new Map(), rows = sc?.stocks?.rows, fields = sc?.stocks?.fields;
    if (!Array.isArray(rows) || !Array.isArray(fields)) return list;
    const f = Object.fromEntries(fields.map((k, i) => [k, i]));
    const text = x => typeof x === 'string' ? x.trim().slice(0, 150) : '';
    for (const r of rows) {
      if (!Array.isArray(r)) continue;
      const sym = text(r[f.symbol]).replace(/[./]/g, '-'), cap = r[f.marketCap];
      if (!symbolOK(sym)) continue;
      const size = !positive(cap) ? '' : cap >= 2e11 ? 'Mega · $200B+' : cap >= 1e10 ? 'Large · $10–200B'
        : cap >= 2e9 ? 'Mid · $2–10B' : cap >= 3e8 ? 'Small · $300M–2B' : 'Under $300M';
      list.set(sym, {name: text(r[f.name]), sector: text(r[f.sector]), industry: text(r[f.industry]), country: text(r[f.country]), size});
    }
    return list;
  }

  const holder = (cls, ...children) => { const group = el('div', 'tsg-' + cls); group.append(...children); return group; };
  const chip = (label, act) => btn(label, 'fx-chip', act);
  function select(title, opts, value, action) {
    const label = el('label'), input = el('select');
    for (const [v, text] of opts) { const opt = el('option', '', text); opt.value = v; input.append(opt); }
    input.value = value;
    input.addEventListener('change', () => action(input.value));
    label.append(el('span', '', title), input);
    return label;
  }
  const bandList = [
    ['1 DAY', 'up', 'down', 'Up', 'Down'], ['20 DAYS', 'high', 'low', 'High', 'Low'],
    ['SMA 50', 'above50', 'below50', 'Above', 'Below'], ['SMA 200', 'above200', 'below200', 'Above', 'Below']
  ];
  function bands(rows, active, pick) {
    const box = holder('bands');
    for (const [name, up, down, labelUp, labelDown] of bandList) {
      const n = rows.filter(r => r.flags[up] != null).length;
      const count = key => rows.filter(r => r.flags[key]).length;
      const a = count(up), b = count(down);
      const caption = holder('pair', el('b', '', name), el('span', 'fx-dim', n ? n.toLocaleString() + ' measured' : 'No history'));
      const bar = holder('rail');
      const side = (key, title, value, style) => {
        const band = el('i'); band.style.width = (n ? value / n * 100 : 0) + '%'; bar.append(band);
        const share = n ? (value / n * 100).toFixed(1) + '%' : '—';
        const b = btn('', style, () => pick(key), titles.get(key) + ' · ' + (n ? value + ' of ' + n : 'unavailable'));
        b.append(el('b', '', n ? value.toLocaleString() : '—'), el('span', '', title + ' ' + share));
        b.disabled = !n; b.setAttribute('aria-pressed', String(active === key)); return b;
      };
      const sides = holder('pair', side(up, labelUp, a, 'fx-up'), side(down, labelDown, b, 'fx-down'));
      box.append(holder('band', caption, bar, sides));
    }
    return box;
  }

  const stockCols = [['sym', 'Ticker'], ['events', 'Signals'], ['last', 'USD'], ['day', '1D'], ['rsi', 'RSI 14'],
    ['ma50', 'vs SMA 50'], ['ma200', 'vs SMA 200'], ['vol', 'Vol 20'], ['z', 'Move σ'], ['week', '5D'], ['month', '21D']];
  const exportCols = [['date', 'Session'], ['name', 'Name'], ...stockCols.map(([k, l]) => [k, ['day','ma50','ma200','week','month','vol'].includes(k) ? l + ' %' : l]),
    ['sector', 'Sector'], ['industry', 'Industry'], ['country', 'Country'], ['size', 'Market cap group'], ['rule', 'Screen'], ['source', 'Source']];
  function sorted(rows, key, dir) {
    return [...rows].sort((a, b) => {
      const x = a[key], y = b[key];
      if (x == null || y == null) return (x == null) - (y == null);
      const d = typeof x === 'number' ? x - y : String(x).localeCompare(String(y));
      return dir * d || a.sym.localeCompare(b.sym);
    });
  }
  function grouped(rows, key, matches) {
    const map = new Map();
    for (const r of rows) {
      const name = r[key] || 'Unclassified';
      if (!map.has(name)) map.set(name, []);
      map.get(name).push(r);
    }
    const median = a => {
      const v = a.filter(finite).sort((x, y) => x - y);
      return v.length ? (v[Math.floor((v.length - 1) / 2)] + v[Math.floor(v.length / 2)]) / 2 : null;
    };
    return [...map].map(([sym, list]) => {
      const hits = list.filter(matches);
      return {sym, hits, n: hits.length, total: list.length, share: 100 * hits.length / list.length,
        day: median(hits.map(r => r.day)), week: median(hits.map(r => r.week)), month: median(hits.map(r => r.month)), rsi: median(hits.map(r => r.rsi))};
    }).filter(g => g.n);
  }
  function table(rows, columns, [sortKey, dir], sort, pick, isGroup) {
    const t = el('table', 'tsg-table'), head = el('thead'), line = el('tr'), body = el('tbody');
    t.setAttribute('aria-label', isGroup ? 'Signal matches by group' : 'Stocks matching the selected conditions');
    for (const [k, label] of columns) {
      const th = el('th'); th.scope = 'col';
      const active = sortKey === k, b = btn(label + (active ? dir > 0 ? ' ↑' : ' ↓' : ''), '', () => sort(k), 'Sort by ' + label);
      if (active) th.setAttribute('aria-sort', dir > 0 ? 'ascending' : 'descending');
      th.append(b); line.append(th);
    }
    head.append(line);
    for (const r of rows) {
      const tr = el('tr');
      for (const [k] of columns) {
        const cell = el(k === 'sym' ? 'th' : 'td', 'fx-num');
        if (k === 'sym') {
          cell.scope = 'row';
          const name = btn(r.sym, 'tsg-name', () => pick(r), isGroup ? 'Filter to ' + r.sym : 'Open ' + r.sym + ' ' + (r.name || ''));
          if (r.name) name.title = r.name;
          cell.append(name);
        } else if (k === 'events') {
          const flags = holder('flags');
          for (const event of r.events) flags.append(el('span', '', event));
          if (!r.events.length) flags.append(el('span', 'fx-dim', '—'));
          cell.append(flags);
        } else if (k === 'share') {
          const i = el('i'); i.style.width = r.share + '%';
          cell.append(holder('share', i), el('span', '', r.share.toFixed(1) + '%'));
        } else if (k === 'last') cell.textContent = r.last.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: r.last < 1 ? 5 : 2});
        else if (k === 'n' || k === 'total') cell.textContent = r[k].toLocaleString();
        else if (k === 'rsi' || k === 'vol') cell.textContent = finite(r[k]) ? r[k].toFixed(1) + (k === 'vol' ? '%' : '') : '—';
        else { cell.textContent = k === 'z' ? signed(r[k], 2, 'σ') : pct(r[k]); cell.classList.add(tone(r[k])); }
        tr.append(cell);
      }
      body.append(tr);
    }
    t.append(head, body);
    const wrap = holder('scroll', t); wrap.tabIndex = 0; wrap.setAttribute('role', 'region'); wrap.setAttribute('aria-label', 'Scrollable results');
    return wrap;
  }

  // Volume is absent from the price matrix. Read daily bars only on request and only
  // for the first twelve matches in the displayed order. Three lanes are shared across
  // visits, so changing filters or reopening the page cannot multiply outstanding reads.
  const volumeCache = new Map(), lanes = Array.from({length: 3}, () => Promise.resolve());
  async function relativeVolume(sym) {
    const known = volumeCache.get(sym);
    if (known && Date.now() - known.at < 180000) return known;
    const data = await T.fnMarket({op: 'chart', symbol: sym, range: '3mo'});
    if (data?.symbol !== sym || data.range !== '3mo' || !Array.isArray(data.rows)) return null;
    const sample = data.rows.slice(-21);
    if (sample.length !== 21 || !sample.every((r, i) => isoDay(r?.date) && (!i || r.date > sample[i - 1].date) &&
        Date.parse(r.date) <= Date.now() && finite(r.volume) && r.volume >= 0)) return null;
    const avg = mean(sample.slice(0, 20).map(r => r.volume)), latest = sample.at(-1);
    if (!positive(avg) || !finite(latest.volume / avg)) return null;
    const result = {sym, date: latest.date, volume: latest.volume, avg, ratio: latest.volume / avg,
      start: sample[0].date, end: sample[19].date, at: Date.now()};
    volumeCache.set(sym, result);
    return result;
  }
  function volumeScan(actions, area, rows, date, alive) {
    const sample = rows.slice(0, 12), run = chip('Unusual volume · first ' + sample.length, begin);
    actions.append(run);
    let generation = 0;
    function begin() {
      const id = ++generation, valid = () => generation === id && alive() && area.isConnected;
      const readings = [], status = el('span'), body = el('div'), stop = chip('Stop', () => {
        generation++; area.replaceChildren(); run.disabled = false; run.focus({preventScroll: true});
      });
      let cursor = 0, done = 0, min = 0, sortKey = 'ratio';
      run.disabled = true;
      const threshold = select('Relative volume', [['0','All readings'],['1.5','At least 1.5×'],['2','At least 2×'],['3','At least 3×'],['5','At least 5×']], '0', v => { min = +v; paint(); });
      const order = select('Order', [['ratio','Highest ratio'],['volume','Highest volume'],['sym','Ticker A–Z']], 'ratio', v => { sortKey = v; paint(); });
      const bar = holder('controls', threshold, order, stop);
      const note = el('p', 'tsg-source', 'Yahoo Finance · delayed. First ' + sample.length + ' stocks in the current order. Each latest daily share volume is divided by the preceding 20 reported daily volumes. A partial day is not projected. Volume dates can differ from the price screen.');
      status.setAttribute('role', 'status');
      area.replaceChildren(bar, status, body, note);
      stop.focus({preventScroll: true});
      function paint() {
        if (!valid()) return;
        const list = sorted(readings.filter(r => r.ratio >= min), sortKey, sortKey === 'sym' ? 1 : -1);
        status.textContent = done + '/' + sample.length + ' checked · ' + list.length + ' shown · ' +
          readings.filter(r => r.ratio >= 2).length + ' at 2× or higher' + (done > readings.length ? ' · ' + (done - readings.length) + ' unavailable' : '');
        body.replaceChildren();
        if (!list.length && done === sample.length) {
          body.append(el('p', 'fx-empty', readings.length ? 'No measured stocks passed this threshold.' : 'No comparable 21-day volume series. Try again or change the stock list.'));
        }
        for (const r of list) {
          const open = btn(r.sym + ' ↗', 'tsg-name', () => T.openPage('chart', r.sym), 'Open chart for ' + r.sym);
          const ratio = el('b', r.ratio >= 2 ? 'fx-warn' : '', r.ratio.toFixed(2) + '×');
          const count = v => v.toLocaleString('en-US', {maximumFractionDigits: 1});
          const values = el('span', '', count(r.volume) + ' shares / ' + count(r.avg) + ' avg');
          const dates = el('span', 'fx-dim', 'Avg ' + r.start + ' – ' + r.end);
          body.append(holder('volume-row', open, ratio, el('time', '', r.date), values, dates));
        }
      }
      async function worker() {
        while (valid() && cursor < sample.length) {
          const sym = sample[cursor++].sym;
          let reading;
          try { reading = await relativeVolume(sym); }
          catch (e) { T.report('signal-volume', e); }
          if (!valid()) return;
          // Exclude an older saved session rather than ranking it with the current screen.
          if (reading && reading.date >= date) readings.push(reading);
          done++;
          if (done === sample.length) { stop.textContent = 'Close'; run.disabled = false; }
          paint();
        }
      }
      paint();
      lanes.forEach((p, i) => { lanes[i] = p.then(worker).catch(e => T.report('signal-volume', e)); });
    }
  }

  const newState = (arg = '') => {
    const [query, other, key, name] = String(arg).split('|', 4);
    const words = query.toLowerCase().split(/[ :]+/);
    const index = indices.find(([k]) => words[0] === k)?.[0] || 'sp500';
    const rule = screens.find(([k]) => k !== 'all' && words.includes(k.toLowerCase()))?.[0] || (words[1] === 'all' ? 'all' : 'events');
    const extra = screens.find(([k]) => k === other && !['events', 'all', 'volatile', rule].includes(k))?.[0] || '';
    const filter = key && groups.some(([k]) => k === key) && name && name.length <= 150 ? {key, name} : null;
    return {index, rule, extra, q: '', group: '', filter, limit: 30, order: null};
  };
  const orderFor = s => {
    if (s.group) return ['n', -1];
    if (s.rule === 'volatile') return ['vol', -1];
    if (s.rule === 'under' || s.rule === 'over') return ['rsi', s.rule === 'under' ? 1 : -1];
    if (s.rule === 'drop' || s.rule === 'jump') return ['z', s.rule === 'drop' ? 1 : -1];
    return ['magnitude', -1];
  };
  const indexed = (data, index) => index === 'all' ? Object.keys(data.prices) : data.indices[index];
  const unknown = 'Unclassified';
  function board(root, h, scan, state, compact, alive) {
    const meta = metadata(scan), date = h.dates.at(-1);
    const outdated = h.stale || Date.now() - Date.parse(date) > 4 * 86400000;
    const all = new Map();
    const controls = holder('controls'), overview = holder('overview'), out = holder('out');
    const info = el('p', 'tsg-status'); info.setAttribute('role', 'status');
    const source = el('p', 'tsg-source');
    root.replaceChildren(overview);
    if (!compact) root.append(controls, info, out, source);
    const choose = (patch, keepControls = false) => {
      Object.assign(state, {order: null, limit: 30}, patch);
      draw(keepControls);
    };
    const pick = rule => {
      if (compact) return T.openPage('signals', state.index + ':' + rule);
      choose({rule: state.rule === rule ? 'events' : rule, extra: ''});
    };
    let previousIndex, universe, ids;
    function draw(keepControls = false) {
      if (state.index !== previousIndex) {
        previousIndex = state.index;
        ids = indexed(h, state.index);
        universe = [];
        for (const sym of ids) {
          const a = h.prices[sym];
          if (!positive(a?.at(-1))) continue;
          if (!all.has(sym)) all.set(sym, {...eventRow(sym, a), ...meta.get(sym)});
          universe.push(all.get(sym));
        }
      }
      const label = indices.find(([k]) => k === state.index)[1];
      const stamp = el('span', outdated ? 'fx-warn' : 'fx-dim', (outdated ? 'Saved · ' : 'Delayed · ') + date + ' · ' + universe.length.toLocaleString() + ' of ' + ids.length.toLocaleString() + ' priced');
      const title = holder('heading', el('strong', '', label + ' · Technical signals'), stamp);
      if (compact) title.append(PG.go('All signals', 'signals', state.index));
      else {
        title.append(PG.go('Index charts', 'browse', state.index));
        title.append(PG.go('Breadth', 'breadth'), PG.go('Scanner', 'scan'));
      }
      if (!meta.size && !compact) state.group = '';
      const q = state.q.trim().toUpperCase();
      const subset = universe.filter(r => (!state.filter || (meta.size && (r[state.filter.key] || unknown) === state.filter.name)) &&
        (!q || [r.sym, r.name, r.sector, r.industry, r.country].some(v => v && v.toUpperCase().includes(q))));
      overview.replaceChildren(title, bands(subset, compact ? '' : state.rule, pick));
      if (compact) { overview.append(el('p', 'tsg-source', 'Yahoo Finance daily prices · Select either side to see matching stocks.')); return; }
      if (!keepControls) {
        const search = el('input');
        search.type = 'search'; search.placeholder = 'Ticker, company or sector'; search.value = state.q; search.maxLength = 80;
        search.setAttribute('aria-label', 'Find stocks in this universe');
        search.addEventListener('input', () => choose({q: search.value}, true));
        const view = meta.size ? groups : groups.slice(0, 1);
        const second = [['', 'No second rule'], ...screens.filter(([k]) => !['all', 'events', 'volatile', state.rule].includes(k))];
        controls.replaceChildren(
          select('Universe', indices, state.index, index => choose({index, filter: null})),
          select('Signal', screens, state.rule, rule => choose({rule, extra: rule === state.extra ? '' : state.extra})),
          select('And', second, state.extra, extra => choose({extra})),
          select('Group by', view, state.group, group => choose({group, filter: null})),
          search, chip('Reset', () => choose(newState(state.index))));
        if (state.filter) controls.append(chip(state.filter.name + ' ×', () => choose({group: meta.size ? state.filter.key : '', filter: null})));
      }
      const eligible = subset.filter(r => r.flags[state.rule] != null && (!state.extra || r.flags[state.extra] != null));
      const matches = r => r.flags[state.rule] && (!state.extra || r.flags[state.extra]);
      const stocks = eligible.filter(matches);
      const order = state.order || orderFor(state);
      const rows = sorted(state.group ? grouped(eligible, state.group, matches) : stocks, ...order);
      const rule = titles.get(state.rule) + (state.extra ? ' and ' + titles.get(state.extra) : '');
      info.textContent = stocks.length.toLocaleString() + ' matches · ' + eligible.length.toLocaleString() + ' of ' + subset.length.toLocaleString() +
        ' with enough history' + (state.group ? ' · ' + rows.length + ' matching groups · Returns and RSI are medians of matching stocks.' : ' · Select a ticker to inspect it.');
      out.replaceChildren();
      if (!rows.length) {
        out.append(el('p', 'fx-empty', !universe.length ? 'No dated prices for this index. Try All covered.' :
          state.filter && !meta.size ? 'Group data is unavailable. Clear the group filter to see other stocks.' : !subset.length ? 'No stocks match this search or group.' : !eligible.length ? 'No stocks have enough observations for these rules.' : 'No stocks match both the current filters and the signal.'));
      } else {
        const cols = state.group ? [['sym', groups.find(([key]) => key === state.group)[1]], ['n', 'Matches'], ['total', 'Measured'], ['share', 'Share'], ['day', '1D'], ['week', '5D'], ['month', '21D'], ['rsi', 'RSI 14']] : stockCols;
        const sort = key => {
          state.order = [key, order[0] === key ? -order[1] : ['sym','events'].includes(key) ? 1 : -1];
          const x = out.querySelector('.tsg-scroll').scrollLeft; draw(true);
          out.querySelector('.tsg-scroll').scrollLeft = x;
          out.querySelector('[aria-sort] button')?.focus({preventScroll: true});
        };
        const drill = r => {
          if (!state.group) return T.openPage('des', r.sym);
          // A public group can be opened as its own history entry. Never serialize the search field.
          if (!q && !r.sym.includes('|')) return T.openPage('signals', [state.index + ':' + state.rule, state.extra, state.group, r.sym].join('|'));
          choose({filter: {key: state.group, name: r.sym}, group: ''});
        };
        const actions = holder('actions', el('span', 'fx-dim', 'Showing ' + Math.min(rows.length, state.limit) + ' of ' + rows.length.toLocaleString()));
        if (T.chartMatches) actions.append(chip('Chart matches', () => {
          const list = state.group ? rows.flatMap(r => r.hits) : rows;
          T.chartMatches(list.map(r => r.sym), 'Signal');
        }));
        if (T.exportSignalRows) actions.append(chip('Export matches CSV', () => {
          const list = state.group ? rows.flatMap(r => r.hits) : rows;
          T.exportSignalRows(list.map(r => ({...r, events: r.events.join(' / '), rule, date, source: 'Yahoo Finance daily prices · FYNX'})), exportCols);
        }));
        const volume = holder('volume');
        if (!state.group && T.fnMarket) volumeScan(actions, volume, rows, date, alive);
        out.append(actions, volume, table(rows.slice(0, state.limit), cols, order, sort, drill, !!state.group));
        if (rows.length > state.limit) out.append(chip('Show ' + Math.min(50, rows.length - state.limit) + ' more', () => {
          state.limit += 50; draw(true);
        }));
      }
      const at = Date.parse(scan?.stocks?.asOf);
      source.textContent = 'Yahoo Finance daily prices in USD through ' + date + ' · Delayed, latest day may be partial. ' +
        (meta.size ? 'Nasdaq screener classifications' + (finite(at) ? ' as of ' + new Date(at).toISOString().slice(0, 10) : '') +
          (scan.stocks.stale ? ' (saved copy).' : '.') : 'Company and group data unavailable. Ticker signals still use daily prices.');
    }
    draw();
    if (!compact) {
      const notes = el('details', 'tsg-help');
      notes.append(el('summary', '', 'How these signals are measured'),
        el('p', '', 'All covered combines available index members with selected US listings by market value and volume. Counts use the latest dated prices in the selected universe, group and search before the signal filters. Grey includes unchanged stocks and those between extremes.'),
        el('p', '', 'A high or low must strictly exceed every other close in the 20 or 250 session window. An SMA is the simple average including the latest price. A cross requires a change of side since the previous session. The golden and death crosses compare the 50-day and 200-day averages.'),
        el('p', '', 'RSI uses Wilder smoothing over 14 changes. Vol 20 is the standard deviation of 20 daily percentage returns scaled by √252. Move σ compares the day’s return with the mean and sample deviation of the preceding 20 returns.'),
        el('p', '', 'Support and resistance retests are within 1% of the previous 40-session low or high after a move of at least 3% away. The extreme must be at least five sessions old. These screens describe price behavior and cannot confirm a reversal. Missing prices are excluded from calculations that require them.'));
      root.append(notes);
    }
  }

  async function mount(host, alive, options = {}) {
    const compact = !!options.compact, state = options.state || newState(options.index);
    const root = holder('root', el('p', 'fx-empty', 'Loading daily signals…'));
    host.append(root);
    const [data, scan] = await Promise.all([T.loadDiscoveryHistory(), compact ? null : T.loadScanner?.().catch(() => null)]);
    if (!alive()) return;
    if (!data || !C) {
      root.replaceChildren(el('p', 'fx-empty', 'The daily price history is unavailable.'), chip('Retry signals', () => {
        root.remove(); mount(host, alive, options);
      }));
      return;
    }
    board(root, data, scan, state, compact, alive);
  }
  T.mountSignals = mount;
  PG.add('signals', 'Technical signals', (host, arg, alive) => {
    PG.setHead('SIGNALS', 'Technical signals', 'Crossovers, closing extremes and group comparisons');
    const view = PG.pageState?.('signals') || {};
    return mount(host, alive, {state: view.signals ||= newState(arg)});
  });
  T.PAGE_NAMES.push('SIGNALS');
});
