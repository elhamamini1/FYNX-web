/* Crypto Desk pages built from on-chain data: overview, charts, cycle, holders, cost basis and the reader's own board. */
(function () {
  'use strict';
  const U = window.FynxCryptoUI, {C, D, M, el, load, num, price, big, coins, pct, signed, tone, FORMAT, day, ago, button, block, note, go, figures, table, select, chips, stale, where, replace, track, sparkline, chart, csv, daysOf, board, BITVIEW} = U;
  const RANGES = [['1', '1 year'], ['4', '4 years'], ['8', '8 years'], ['0', 'All']], cut = (n, years) => years === '0' ? 0 : Math.max(0, n - Math.round(Number(years) * 365.25));
  const SOURCE = 'Bitview (bitview.space), CC BY 4.0';
  const SMOOTHING = [['1', 'None'], ['7', '7 days'], ['30', '30 days'], ['90', '90 days']];
  function chartLink(chart, other, years, smooth) {
    const url = new URL(location.href);
    const values = {chart: chart.id === 'mvrv' ? null : chart.id, with: other === 'price' ? null : other,
      years: years === '4' ? null : years, smooth: smooth === (chart.smooth || 1) ? null : smooth};
    for (const [key, value] of Object.entries(values)) {
      if (value == null) url.searchParams.delete(key);
      else url.searchParams.set(key, value);
    }
    // Browser privacy settings can block history changes. The chart still works in that case.
    if (url.href !== location.href) try { history.replaceState(history.state, '', url); } catch (_) {}
  }
  const place = r => !num(r) ? 'No history to compare' : r >= 97 ? 'Among the highest of the last four years' : r <= 3 ? 'Among the lowest of the last four years' : `Higher than ${Math.round(r)}% of days in the last four years`;

  // ==== Overview =====================================================================================================
  async function overview(host) {
    const s = await load('summary.json'), later = f => load(f).catch(() => null), S = s.score, m = s.metrics, word = C.band(S.now), move = S.now - S.month;
    // The score uses daily Bitview observations. Substituting the ticker's
    // intraday quote here would change the comparison and the interpretation.
    const observed = Date.parse(s.asOf);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.asOf) || !Number.isFinite(observed) ||
        observed > Date.now() || new Date(observed).toISOString().slice(0, 10) !== s.asOf) {
      throw new Error('The daily observation date could not be verified.');
    }
    const published = Date.parse(s.generatedAt);
    const updated = Number.isFinite(published) && published <= Date.now() + 300000 && published >= observed
      ? 'Snapshot generated ' + new Date(published).toLocaleString([], {month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short'})
      : 'Snapshot time unavailable';
    const lens = Object.entries(C.LENSES).map(([k, l]) => { const v = S.lenses[k]; return el('li', null, el('div', null, el('strong', null, l.name), el('b', null, Math.round(v.score))), track(v.score, `${l.name}: ${Math.round(v.score)} out of 100`, ['Defensive', 'Strong']), el('p', null, l.text), el('details', {class: 'mn-data'}, el('summary', null, 'What goes in'), el('ul', null, Object.entries(l.inputs).map(([p, name]) => el('li', null, `${name}: `, el('b', null, v.parts[p] ? `rank ${Math.round(v.parts[p].rank)} of 100` : 'not available')))))); });
    const context = el('div'), market = el('div'), chartBox = el('div');
    const draw = years => { const from = Math.max(0, S.history.length - years * 365); replace(chartBox, chart({dates: S.history.slice(from).map(h => h[0]), summary: 'FYNX Crypto Score over time', panels: [{name: 'Score, 0 to 100', axis: 'x', format: 'x', height: 200, floor: 0, lines: [[50, 'Middle']], series: [{name: 'Score', values: S.history.slice(from).map(h => h[1])}]}]})); };
    draw(1);
    const strongest = Object.entries(S.lenses).sort((a, b) => b[1].score - a[1].score), nameOf = k => C.LENSES[k].name.toLowerCase();
    replace(host, where(`Bitview daily data · ${day(s.asOf)} · ${updated}`, go('My board', '/crypto/my-board')), stale(s),
      block('Daily market read', figures([['FYNX Crypto Score', `${Math.round(S.now)} · ${word}`, `0 is defensive, 100 is strong. ${Math.abs(move) < 1 ? 'Little changed from' : `${move > 0 ? 'Up' : 'Down'} ${Math.round(Math.abs(move))} from`} a month ago.`], ['Bitcoin · historical reference', price(m.price.now), day(s.asOf) + ' · ' + signed(C.change(m.price.month, m.price.now)) + ' in 30 days', ''], ['Average holder', signed((m.mvrv.now - 1) * 100), 'paper gain or loss (MVRV)', tone(m.mvrv.now - 1)], ['Supply in profit', pct(m['in-profit'].now), `${pct(m['in-profit'].year)} a year ago`]]),
        note('The score uses the Bitcoin price for the observation date above. The ticker uses a separate intraday feed and can show a different price.'),
        el('p', null, `The score is helped most by ${nameOf(strongest[0][0])} (${Math.round(strongest[0][1].score)}) and held back most by ${nameOf(strongest.at(-1)[0])} (${Math.round(strongest.at(-1)[1].score)}). `, m.mvrv.now < 1 ? 'The average bitcoin holder is at a loss, which has been rare outside deep bear markets.' : `The average bitcoin holder is ${pct((m.mvrv.now - 1) * 100, 0)} in profit.`, ` The price is ${pct(Math.abs(m.drawdown.now), 0)} below its record of ${price(m.price.high[0])}.`),
        el('ul', {class: 'cd-lenses'}, lens), note('Each input is ranked against its own last four years. A lens is the average of its inputs, and the score is the average of the four lenses. It describes conditions; it does not forecast the price.')),
      block(['Score over time', chips('Period', [['1', '1 year'], ['2', '2 years'], ['4', '4 years']], '1', v => draw(Number(v)))], chartBox), context, market,
      block('Where to look next', el('ul', {class: 'cd-links'}, [['/crypto/on-chain', 'On-chain charts', `${M.LIST.length} measures with plain explanations`], ['/crypto/cycle', 'Cycle heatmap', 'Twelve indicators and every halving'], ['/crypto/holders', 'Holders and whales', 'Who is adding and who is selling'], ['/crypto/cost-basis', 'Cost basis map', 'The prices where coins were bought'], ['/crypto/futures', 'Futures and funding', 'Leverage across markets'], ['/crypto/liquidation-map', 'Liquidation map', 'Where forced selling could start'], ['/crypto/treasuries', 'Company treasuries', 'Crypto on balance sheets, from SEC filings'], ['/crypto/funds', 'Crypto ETFs', 'Prices, one-year results and assets'], ['/crypto/mining', 'Mining', 'Profit calculator and pools'], ['/crypto/coins', 'Coins', 'Rank, compare and convert 500 coins']].map(([u, a, b]) => el('li', null, el('a', {href: u}, el('strong', null, a), el('span', null, b)))))), BITVIEW());
    // These load after the main answer, so a slow file never holds up the page.
    const [f, c] = await Promise.all([later('futures.json'), later('coins.json')]);
    if (f || c) { const t = f && C.futuresTotals(f.rows); replace(context, block('Shown for context, not counted in the score', table('Context', [['Measure'], ['Now', true], ['How to read it']], [
      ['Cycle position', `MVRV Z-score ${FORMAT.ratio(m['mvrv-z'].now)}`, place(m['mvrv-z'].rank)], f ? ['Leverage', `Funding ${signed(t.funding)} a year`, t.funding > 20 ? 'Well above the resting rate of about 11%. Buyers pay a lot to stay in, so falls can be sharper.' : t.funding < 0 ? 'Sellers pay buyers. Many are positioned for a fall.' : 'Near or below the resting rate of about 11%. Leverage is not stretched.'] : null,
      c?.season ? ['Rotation', `Altcoin season ${Math.round(c.season.now)} of 100`, c.season.now >= 75 ? 'Most large coins beat bitcoin over 90 days.' : c.season.now <= 25 ? 'Bitcoin beats most large coins over 90 days.' : 'Neither bitcoin nor other coins clearly lead.'] : null, c?.fear ? ['Mood', `Fear and greed ${Math.round(c.fear.now)} of 100`, `${c.fear.label}. It was ${Math.round(c.fear.month)} a month ago. Index by Alternative.me.`] : null].filter(Boolean)))); }
    if (c) replace(market, block('The market', figures([['All coins', big(c.totals.total), `Updated ${ago(c.asOf)}`], ['Traded in 24 hours', big(c.totals.volume)], ['Bitcoin share', pct(c.totals.btc)], ['Stablecoins', big(c.totals.stable), 'coins that follow the dollar']]), note('Coin data provided by ', U.out('CoinGecko', 'https://www.coingecko.com/'), '.')));
  }

  // ==== Charts =======================================================================================================
  async function charts(host) {
    const s = await load('summary.json').catch(() => null), params = new URLSearchParams(location.search);
    const metric = key => Object.hasOwn(M.byId, params.get(key)) ? params.get(key) : null;
    let id = metric('chart') || 'mvrv', other = params.get('with') === 'none' ? 'none' : metric('with') || 'price';
    let years = RANGES.some(r => r[0] === params.get('years')) ? params.get('years') : '4';
    let smooth = SMOOTHING.some(r => r[0] === params.get('smooth')) ? Number(params.get('smooth')) : null, turn = 0, query = '';
    const list = el('div', {class: 'cd-list'}), view = el('div', {class: 'cd-view', tabindex: '-1'}), search = el('input', {type: 'search', placeholder: 'MVRV, whales, fees…', autocomplete: 'off', 'aria-label': 'Find a chart', maxlength: 40});
    search.addEventListener('input', () => { query = search.value.trim().toLowerCase(); menu(); });
    function menu() {
      const hit = x => !query || `${x.name} ${x.text} ${x.id} ${M.GROUPS[x.group]}`.toLowerCase().includes(query), groups = Object.entries(M.GROUPS).map(([g, name]) => [name, M.LIST.filter(x => x.group === g && hit(x))]).filter(g => g[1].length);
      replace(list, groups.map(([name, items]) => el('section', null, el('h3', null, name), items.map(x => { const v = s?.metrics[x.id]; return el('button', {type: 'button', 'aria-pressed': String(x.id === id), onclick: () => { id = x.id; smooth = null; if (other === id) other = 'price'; menu(); draw().then(() => { if (innerWidth < 900) view.scrollIntoView({block: 'start'}); }); }}, el('span', null, x.name), el('b', null, v ? FORMAT[x.unit](v.now) : '')); }))), groups.length ? null : note('No chart matches. Try a shorter word.'));
    }
    async function draw() {
      const mine = ++turn, x = M.byId[id]; chartLink(x, other, years, smooth); if (!view.children.length) replace(view, D.loading('Loading the chart…')); view.setAttribute('aria-busy', 'true');
      let doc, second; try { [doc, second] = await Promise.all([load(`onchain/${id}.json`), other === 'none' || id === other ? null : load(`onchain/${other}.json`)]); } catch (e) { if (mine === turn) { view.removeAttribute('aria-busy'); replace(view, D.failed('This chart', draw)); } return; } if (mine !== turn) return; view.removeAttribute('aria-busy');
      const days = smooth ?? (x.smooth || 1), y = M.byId[other], dates = daysOf(doc), from = cut(dates.length, years), prep = (d, n) => C.average(d.values, n).slice(from), main = prep(doc, days), both = second ? (() => { const byDay = new Map(daysOf(second).map((d, i) => [d, i])), v = C.average(second.values, y.smooth || 1); return dates.slice(from).map(d => v[byDay.get(d)] ?? null); })() : null, v = s?.metrics[id];
      const together = x.withPrice && other === 'price' && both, panel = {name: x.name + (days > 1 ? `, ${days}-day average` : ''), axis: x.unit, log: x.log, lines: x.lines, height: together ? 340 : 250, series: [{name: x.name, values: main}, ...(together ? [{name: 'Bitcoin price', values: both}] : [])]}, panels = together || !both ? [panel] : [{name: y.name, axis: y.unit, log: y.log, height: 140, series: [{name: y.name, values: both, cls: 'cd-grey', line: 'cd-line-grey', dot: 'cd-dot-grey'}]}, panel];
      const feedback = el('p', {class: 'mn-note', role: 'status', hidden: true});
      const pinned = board.has(x.id), pin = button(pinned ? 'On my board' : 'Add to my board', () => {
        feedback.hidden = false;
        if (!board.has(x.id) && board.read()?.length >= 16) {
          replace(feedback, 'Your board holds 16 charts. Remove a chart from ', go('My board', '/crypto/my-board'), ' to add another.');
          return;
        }
        if (!board.toggle(x.id)) {
          feedback.textContent = 'This browser could not save your board. Check your storage settings and try again.';
          return;
        }
        const on = board.has(x.id);
        feedback.textContent = on ? 'Chart added.' : 'Chart removed.';
        pin.textContent = on ? 'On my board' : 'Add to my board';
        pin.setAttribute('aria-pressed', String(on));
      }, 'secondary', {'aria-pressed': String(pinned)});
      replace(view, U.heading(x.name, pin), feedback, el('p', null, x.text), v ? figures([['Latest', FORMAT[x.unit](v.now), `${day(doc.asOf)}. ${place(v.rank)}.`], ['A month ago', FORMAT[x.unit](v.month)], ['A year ago', FORMAT[x.unit](v.year)], ['Highest since 2013', FORMAT[x.unit](v.high[0]), day(v.high[1])]]) : null,
        el('div', {class: 'mn-fields cd-controls'}, select('Compare with', [['none', 'Nothing'], ...M.LIST.filter(q => q.id !== id).map(q => [q.id, q.name])], other === id ? 'none' : other, q => { other = q; draw(); }), select('Smoothing', SMOOTHING, String(days), q => { smooth = Number(q); draw(); })), chips('Period', RANGES, years, q => { years = q; draw(); }),
        chart({dates: dates.slice(from), panels, summary: x.name}), el('h3', null, 'How to read it'), el('p', null, x.read), stale(doc), el('div', {class: 'actions'}, button('Download the data (CSV)', () => csv(id, ['Date', x.name], dates.map((d, i) => [d, doc.values[i]]), `${SOURCE}, series ${x.series}`))), BITVIEW());
    }
    replace(host, where(s ? `${M.LIST.length} charts. Figures for ${day(s.asOf)}.` : `${M.LIST.length} charts.`, go('My board', '/crypto/my-board')), el('div', {class: 'cd-split'}, el('div', {class: 'cd-pick'}, search, list), view)); menu(); await draw();
  }

  // ==== Cycle ========================================================================================================
  async function cycle(host) {
    const [c, p, s] = await Promise.all([load('cycle.json'), load('onchain/price.json'), load('summary.json')]), ids = Object.keys(c.rows), heat = el('div'), halving = el('div'), hot = v => v == null ? 'cd-h-none' : 'cd-h' + Math.min(9, Math.floor(v / 10)), latest = ids.map(id => [id, c.rows[id].at(-1)]).sort((a, b) => b[1] - a[1]), high = latest.filter(x => x[1] >= 80).length, low = latest.filter(x => x[1] <= 20).length;
    function grid(years) {
      const from = Math.max(0, c.dates.length - Math.round(years * 52.2)), dates = c.dates.slice(from), n = dates.length, step = Math.max(1, Math.ceil(n / (innerWidth < 700 ? 52 : 130))), cols = []; for (let i = n - 1; i >= 0; i -= step) cols.unshift(i);
      const read = el('p', {class: 'mn-note', role: 'status'}, 'Point at or tap a cell to read it.'), say = (id, i) => { read.textContent = `${M.byId[id].name}, week to ${day(dates[i])}: ${c.rows[id][from + i] == null ? 'no figure' : `rank ${c.rows[id][from + i]} of 100`}. Bitcoin ${price(c.price[from + i])}.`; };
      const rows = ids.map(id => el('div', {class: 'cd-heat-row', role: 'img', 'aria-label': `${M.byId[id].name}: now rank ${c.rows[id].at(-1)} of 100`}, el('a', {href: '/crypto/on-chain?chart=' + id}, M.byId[id].name), el('div', {class: 'cd-cells'}, cols.map(i => el('i', {class: hot(c.rows[id][from + i]), 'data-i': i}))), el('b', null, c.rows[id].at(-1) ?? '—')));
      rows.forEach((r, k) => { const on = e => { const t = document.elementFromPoint(e.clientX, e.clientY); if (t?.dataset?.i && r.contains(t)) say(ids[k], Number(t.dataset.i)); }; r.children[1].addEventListener('pointermove', on); r.children[1].addEventListener('pointerdown', on); });
      const marks = []; let prev = ''; cols.forEach((i, k) => { const y = dates[i].slice(0, 4); if (prev && y !== prev && k / cols.length < .94) marks.push(el('span', {style: `left:${k / cols.length * 100}%`}, y)); prev = y; });
      const thin = innerWidth < 700 && marks.length > 5 ? marks.filter((_, i) => i % 2 === (marks.length - 1) % 2) : marks;
      replace(heat, chart({dates, summary: 'Bitcoin price', inset: [184, 46], bare: true, panels: [{name: 'Bitcoin price', axis: 'price', log: true, height: 130, series: [{name: 'Bitcoin price', values: c.price.slice(from), cls: 'cd-grey', line: 'cd-line-grey', dot: 'cd-dot-grey'}]}]}), el('div', {class: 'cd-heat'}, rows, el('div', {class: 'cd-heat-row cd-heat-axis', 'aria-hidden': 'true'}, el('span'), el('div', null, thin), el('b', null, 'Now'))), read, el('div', {class: 'cd-scale', 'aria-hidden': 'true'}, 'Low for its time', Array.from({length: 10}, (_, i) => el('i', {class: 'cd-h' + i})), 'High for its time'));
    }
    const runs = C.cycles(p.start, p.values), longest = Math.max(...runs.map(r => r.values.length)), now = runs.at(-1), same = now.values.length - 1;
    function cyclesChart(log) { replace(halving, chart({labels: Array.from({length: longest}, (_, i) => `Day ${i}`), summary: 'Bitcoin after each halving', panels: [{name: 'Price as a multiple of the halving-day price', axis: 'x', log, height: 300, lines: [[1, 'Halving-day price']], series: runs.map((r, i) => ({name: r.date.slice(0, 4), values: Array.from({length: longest}, (_, k) => r.values[k] ?? null), cls: 'cd-y' + i, line: 'cd-line cd-y' + i, dot: 'cd-dot-y' + i}))}]})); }
    grid(8); cyclesChart(true);
    replace(host, where(`Figures for ${day(c.asOf)}. Updated ${ago(c.generatedAt)}.`, go('On-chain charts', '/crypto/on-chain')), stale(c),
      block(['Cycle heatmap', chips('Period', [['4', '4 years'], ['8', '8 years'], ['12', 'All']], '8', v => grid(Number(v)))], figures([['Indicators near a four-year high', `${high} of ${ids.length}`, 'ranked in the top fifth of the last four years'], ['Near a four-year low', `${low} of ${ids.length}`], ['Highest now', M.byId[latest[0][0]].name, `rank ${latest[0][1]}`], ['Lowest now', M.byId[latest.at(-1)[0]].name, `rank ${latest.at(-1)[1]}`]]), heat, note('Each week is ranked against the four years before it, so no cell uses later information. Past market tops had most rows strong orange, and past lows had most rows strong blue. Only a few cycles exist, so treat the pattern with care.')),
      block(['After each halving', chips('Scale', [['log', 'Equal percentages'], ['linear', 'Equal amounts']], 'log', v => cyclesChart(v === 'log'))], el('p', null, `It is day ${same.toLocaleString('en-US')} of the cycle that began on ${day(now.date)}. The price is ${FORMAT.x(now.values[same])} times the halving-day price.`), halving,
        table('Halving cycles', [['Halving'], ['Price that day', true], ['Highest multiple', true], ['Days to the high', true], [`On day ${same}`, true]], runs.map(r => [day(r.date), price(r.price), FORMAT.x(r.high) + '×', String(r.top), num(r.values[same]) ? FORMAT.x(r.values[same]) + '×' : '—'])), note('Four cycles are too few to prove a rule. Each one has gained less than the one before.')), BITVIEW());
  }

  // ==== Holders ======================================================================================================
  async function holders(host) {
    const [h, s] = await Promise.all([load('holders.json'), load('summary.json')]), m = s.metrics, whales = h.balances.filter(b => /1k_to|10k_to|over_100k/.test(b.id)), sum = (list, k) => C.sum(list.map(b => b[k] || 0)), wide = sum(whales, 'now'), delta = wide - sum(whales, 'month'); let span = 'month', group = h.balances[4]?.id || h.balances[0].id, years = 4;
    const moves = el('div'), line = el('div'), ages = el('div'), SPANS = [['week', '7 days'], ['month', '30 days'], ['quarter', '3 months'], ['year', '1 year']];
    function drawMoves() { const list = h.balances.map(b => b.now - b[span]), t = SPANS.find(x => x[0] === span)[1]; replace(moves, chart({labels: h.balances.map(b => b.name.replace(' BTC', '').replace('More than ', 'Over ').replace(/,000/g, 'k')), summary: `Change in bitcoin held over ${t}, by address size`, panels: [{name: `Bitcoin added or removed in ${t}`, axis: 'btc', type: 'columns', height: 210, colour: (_, v) => v < 0 ? 'mn-s1' : 'mn-s0', series: [{name: 'Change', values: list}]}]}),
      table('Address groups', [['Balance of the address'], ['Addresses', true], ['Bitcoin held', true], ['Share', true], ['Change', true, true]], h.balances.map((b, i) => ({cells: [b.name, FORMAT.count(b.count), coins(b.now), pct(b.now / h.supply * 100), (list[i] > 0 ? '+' : '') + coins(list[i])], tones: [0, 0, 0, 0, list[i]]})), true)); }
    function drawLine() { const b = h.balances.find(x => x.id === group), from = Math.max(0, h.dates.length - Math.round(years * 52.2)); replace(line, chart({dates: h.dates.slice(from), summary: `Bitcoin held by addresses with ${b.name}`, panels: [{name: 'Bitcoin price', axis: 'price', log: true, height: 120, series: [{name: 'Bitcoin price', values: h.price.slice(from), cls: 'cd-grey', line: 'cd-line-grey', dot: 'cd-dot-grey'}]}, {name: `Held by addresses with ${b.name}`, axis: 'btc', height: 220, series: [{name: 'Bitcoin held', values: b.history.slice(from)}]}]})); }
    function drawAges() { const from = Math.max(0, h.dates.length - 418), a = Object.fromEntries(h.ages.map(x => [x.id.slice(4), x.history.slice(from)])), all = h.supplyHistory.slice(from), less = (x, y) => x.map((v, i) => Math.max(0, v - y[i]) / all[i] * 100); const bands = [['10y', a['10y'].map((v, i) => v / all[i] * 100), 'Over 10 years'], ['5y', less(a['5y'], a['10y']), '5 to 10 years'], ['3y', less(a['3y'], a['5y']), '3 to 5 years'], ['1y', less(a['1y'], a['3y']), '1 to 3 years'], ['0', less(all, a['1y']), 'Under 1 year']]; replace(ages, chart({dates: h.dates.slice(from), summary: 'Bitcoin by time since it last moved', panels: [{name: 'Share of all bitcoin', axis: 'pct', type: 'area', height: 280, series: bands.map((b, i) => ({name: b[2], values: b[1], cls: 'cd-a' + i}))}]})); }
    drawMoves(); drawLine(); drawAges(); const lth = m['lth-supply'], sth = m['sth-supply'], shift = lth.now - lth.month;
    replace(host, where(`Figures for ${day(h.asOf)}. Updated ${ago(h.generatedAt)}.`, go('Holder charts', '/crypto/on-chain?chart=lth-supply')), stale(h),
      block('Large addresses', figures([['Held by addresses with 1,000 BTC or more', coins(wide), `${delta >= 0 ? '+' : ''}${coins(delta)} in 30 days`], ['Share of supply', pct(wide / h.supply * 100)], ['Such addresses', FORMAT.count(sum(whales, 'count'))], ['Change in a year', `${wide - sum(whales, 'year') >= 0 ? '+' : ''}${coins(wide - sum(whales, 'year'))}`]]), el('p', {class: 'notice'}, 'An address is not a person. Exchanges, funds and custodians hold coins for many people, and moving coins between their own addresses changes these figures.')),
      block(['Who added, who reduced', chips('Period', SPANS, span, v => { span = v; drawMoves(); })], moves), block('One group over time', el('div', {class: 'mn-fields cd-controls'}, select('Address size', h.balances.map(b => [b.id, b.name]), group, v => { group = v; drawLine(); }), select('Period', [['1', '1 year'], ['4', '4 years'], ['10', '10 years']], String(years), v => { years = Number(v); drawLine(); })), line),
      block('Patient and recent holders', figures([['Long-term holders', coins(lth.now), `${shift >= 0 ? '+' : ''}${coins(shift)} in 30 days`], ['Their average cost', price(m['lth-realized-price'].now), `${signed((m['lth-mvrv'].now - 1) * 100)} on paper`], ['Recent holders', coins(sth.now), 'moved in about five months'], ['Their average cost', price(m['sth-realized-price'].now), `${signed((m['sth-mvrv'].now - 1) * 100)} on paper`]]), el('p', null, shift > 0 ? 'Long-term holders own more than a month ago. Coins are being kept, not sold.' : 'Long-term holders own less than a month ago. Some old coins are being sold or moved.')), block('How long coins have rested', ages, note('Lost coins count as resting, so the oldest group can only shrink when someone finds or spends old coins.')), BITVIEW());
  }

  // ==== Cost basis ===================================================================================================
  async function cost(host) {
    const [d, s] = await Promise.all([load('cost-basis.json'), load('summary.json').catch(() => null)]); let who = 'all', compare = 'none', move = -10; const W = d.width, P = d.price, map = el('div'), answer = el('div');
    const label = p => `$${Math.round(p / 1000)}k`, range = r => `${price(r[0])} to ${price(r[0] + W)}`;
    function draw() {
      const rows = d[who].rows, k = C.costSummary(rows, W, P), hi = rows.at(-1)[0], old = compare === 'none' ? null : new Map(d[compare].rows), step = innerWidth < 700 ? 3 : 1, bins = []; for (let i = 0; i < rows.length; i += step) bins.push([rows[i][0], C.sum(rows.slice(i, i + step).map(r => r[1])), old ? C.sum(rows.slice(i, i + step).map(r => old.get(r[0]) || 0)) : 0]);
      const first = bins.findIndex(b => b[0] >= 1000), show = bins.slice(Math.max(0, first)), values = show.map(b => old ? b[1] - b[2] : b[1]);
      replace(map, figures([['Coins bought below today’s price', pct(k.profit), `Bitcoin at ${price(P)}, block ${d.height.toLocaleString('en-US')}`], ['Half of all coins cost less than', price(k.median)], ['Largest group above the price', k.above ? range(k.above) : '—', k.above ? `${coins(k.above[1])}, holders waiting to break even` : ''], ['Largest group below the price', k.below ? range(k.below) : '—', k.below ? `${coins(k.below[1])}, in profit` : '']]),
        chart({labels: show.map(b => label(b[0])), summary: old ? 'Change in coins at each price' : 'Coins by the price when they last moved', panels: [{name: old ? `Change in bitcoin at each price since ${day(d[compare].date)}` : 'Bitcoin that last moved at each price', axis: 'btc', type: 'columns', height: 300, colour: (i, v) => old ? v < 0 ? 'mn-s1' : 'mn-s0' : show[i][0] + W * step <= P ? 'mn-s0' : show[i][0] > P ? 'mn-s1' : 'cd-now', series: [{name: old ? 'Change' : 'Bitcoin', values}]}]}),
        old ? note('Blue means coins arrived at that price. Orange means coins left it.') : el('ul', {class: 'mn-legend'}, el('li', null, el('i', {class: 'mn-k0'}), 'Bought below today’s price'), el('li', null, el('i', {class: 'cd-key-now'}), 'At today’s price'), el('li', null, el('i', {class: 'mn-k1'}), 'Bought above today’s price')), note(`Coins that last moved under $1,000 are left out of the picture (${coins(rows[0]?.[0] === 0 ? rows[0][1] : 0)}, many of them lost). The highest price paid is about ${price(hi)}.`)); ask();
    }
    function ask() { const rows = d[who].rows, to = P * (1 + move / 100), a = C.costSummary(rows, W, P), b = C.costSummary(rows, W, to), cross = Math.abs(b.profit - a.profit); replace(answer, figures([[`If bitcoin ${move < 0 ? 'fell' : 'rose'} ${Math.abs(move)}% to ${price(to)}`, pct(cross) + ' of coins', move < 0 ? 'would go from profit to loss' : 'would go from loss to profit'], ['In profit then', pct(b.profit)], ['In profit now', pct(a.profit)], ['Coins that change side', coins(cross / 100 * a.total)]])); }
    draw();
    const slider = el('input', {type: 'range', min: -50, max: 50, step: 5, value: move, 'aria-label': 'Price change in percent'}), shown = el('output', null, signed(move, 0)); slider.addEventListener('input', () => { move = Number(slider.value) || (move < 0 ? 5 : -5); shown.textContent = signed(move, 0); ask(); });
    replace(host, where(`Figures for ${day(d.asOf)}. Updated ${ago(d.generatedAt)}.`, go('Realized price', '/crypto/on-chain?chart=realized-price')), stale(d), block('Where coins were bought', el('div', {class: 'mn-fields cd-controls'}, select('Whose coins', [['all', 'Everyone'], ['sth', 'Recent holders (under 5 months)'], ['lth', 'Long-term holders']], who, v => { who = v; if (v !== 'all') compare = 'none'; draw(); }), select('Show', [['none', 'Coins now'], ...(d.month ? [['month', 'Change in 30 days']] : []), ...(d.year ? [['year', 'Change in a year']] : [])], compare, v => { compare = v; if (v !== 'none') who = 'all'; host.querySelectorAll('.cd-controls select')[0].value = who; draw(); })), map),
      block('Try a price change', el('div', {class: 'cd-slider'}, slider, shown), answer), el('p', null, 'Large groups of coins can matter because many holders decide at the price they paid: some sell to break even, others buy more. It is a tendency, not a rule.'), BITVIEW());
  }

  // ==== My board =====================================================================================================
  async function mine(host) {
    const s = await load('summary.json'), START = ['price', 'mvrv', 'sopr', 'lth-supply', 'active', 'hashprice'], body = el('div'); let items = board.read() || START.map(id => ({id, above: null, below: null}));
    const storage = el('p', {class: 'notice', role: 'status', hidden: true}, 'This browser could not save your changes. They will be lost when you leave the page.');
    const save = () => { storage.hidden = board.write(items); draw(); }, near = (x, v) => x.above != null && v >= x.above ? 'above' : x.below != null && v <= x.below ? 'below' : null, parse = t => { const v = Number(String(t).replace(/[,\s$%]/g, '')); return String(t).trim() === '' ? null : Number.isFinite(v) ? v : undefined; };
    function card(x, i) {
      const def = M.byId[x.id], v = s.metrics[x.id]; if (!v) return null; const hit = near(x, v.now), value = FORMAT[def.unit], scale = {hash: 1e18, diff: 1e12}[def.unit] || 1, unit = {hash: ' (EH/s)', diff: ' (T)'}[def.unit] || '';
      const level = (key, text) => { const input = el('input', {type: 'text', inputmode: 'text', maxlength: 20, value: x[key] == null ? '' : String(x[key] / scale), 'aria-label': `${def.name}: ${text}${unit}`, placeholder: 'none'}); input.addEventListener('change', () => { const n = parse(input.value); if (n === undefined) { input.setAttribute('aria-invalid', 'true'); return; } input.removeAttribute('aria-invalid'); items[i] = {...x, [key]: n === null ? null : n * scale}; save(); }); return el('label', null, text + unit, input); };
      const shift = d => { const j = i + d; if (j < 0 || j >= items.length) return; [items[i], items[j]] = [items[j], items[i]]; save(); };
      return el('li', {class: hit ? 'is-hit' : null}, el('div', {class: 'cd-card-head'}, el('a', {href: '/crypto/on-chain?chart=' + x.id}, def.name), sparkline(v.spark, `${def.name} over the last year`)), el('strong', null, value(v.now)), el('p', null, `${signed(C.change(v.month, v.now))} in 30 days · rank ${Math.round(v.rank)} of 100`), hit ? el('p', {class: 'cd-hit'}, `● Your level was reached: ${hit} ${value(x[hit])}`) : null, el('details', {class: 'mn-data'}, el('summary', null, 'Levels and order'), el('div', {class: 'cd-levels'}, level('above', 'Tell me at or above'), level('below', 'Tell me at or below')), el('div', {class: 'actions'}, button('Move up', () => shift(-1)), button('Move down', () => shift(1)), button('Remove', () => { items.splice(i, 1); save(); }))));
    }
    function draw() {
      const hits = items.filter(x => s.metrics[x.id] && near(x, s.metrics[x.id].now)), left = M.LIST.filter(m => s.metrics[m.id] && !items.some(x => x.id === m.id)), add = items.length < 16 && left.length ? select('Add a chart', [['', 'Choose…'], ...left.map(m => [m.id, m.name])], '', v => { if (v) { items.push({id: v, above: null, below: null}); save(); } }) : null;
      replace(body, hits.length ? el('p', {class: 'notice', role: 'status'}, `${hits.length === 1 ? 'One of your levels has' : hits.length + ' of your levels have'} been reached: ${hits.map(x => M.byId[x.id].name).join(', ')}.`) : null, items.length ? el('ul', {class: 'cd-board'}, items.map(card)) : note('Your board is empty. Add a chart to begin.'), el('div', {class: 'mn-fields cd-controls'}, add), el('div', {class: 'actions'}, button('Download (CSV)', () => csv('my-crypto-board', ['Measure', 'Latest', '30 days ago', 'A year ago', 'Four-year rank', 'Date'], items.map(x => { const v = s.metrics[x.id]; return [M.byId[x.id].name, v?.now, v?.month, v?.year, v?.rank, s.asOf]; }), SOURCE)), button('Reset the board', () => { items = START.map(id => ({id, above: null, below: null})); save(); })));
    }
    draw(); replace(host, where(`Figures for ${day(s.asOf)}. Updated ${ago(s.generatedAt)}.`, go('All charts', '/crypto/on-chain')), stale(s), storage, body, note('Levels are checked each time you open this page. For price levels that are watched while a page is open, use ', go('Price Alerts', '/tools/price-alerts'), '. Your board stays in this browser.'), BITVIEW());
  }
  const run = {overview, 'on-chain': charts, cycle, holders, 'cost-basis': cost, 'my-board': mine}[U.host?.dataset.crypto]; if (run) U.start(run);
})();
