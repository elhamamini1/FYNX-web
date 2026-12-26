/* /markets/technical-ratings: one score for about 670 markets, every check behind it, and what followed the same rating before. */
(function () {
  'use strict';
  const U = window.FynxSignalsUI; if (!U) return;
  const {S, D, el, finite} = U, EVIDENCE = [['5', '5 sessions'], ['20', '20 sessions'], ['60', '60 sessions']];
  const KEY = ['^GSPC', '^NDX', '^DJI', '^RUT', '^FTSE', '^GDAXI', '^N225', '^HSI', 'GC=F', 'SI=F', 'CL=F', 'HG=F', 'DX-Y.NYB', 'EURUSD=X', 'GBPUSD=X', 'JPY=X', 'AUDUSD=X', 'BTC-USD', 'ETH-USD', '^TNX', 'AAPL', 'MSFT', 'NVDA', 'TSLA'];
  const GROUPS = {key: 'Main markets', all: 'All markets', stock: 'US stocks', index: 'Indexes and volatility', fund: 'Funds', fx: 'Currencies', commodity: 'Commodities', rate: 'Rates', crypto: 'Crypto'};
  const groupOf = g => /^FX|Dollar/.test(g) ? 'fx' : /Crypto/.test(g) ? 'crypto' : /fund/i.test(g) ? 'fund' : /Energy|Metals|Agriculture/.test(g) ? 'commodity' : /Rate|Yield/.test(g) ? 'rate' : g === 'Stocks' ? 'stock' : 'index';
  const order = {key: null, dir: -1, limit: 50, step: 100}; let rows = [], group = 'key', pickBand = '', query = '', open = null, horizon = '20', evidenceFor = 0;
  const arrow = v => !finite(v) ? el('span', {class: 'sg-muted'}, '—') : el('span', {class: 'sg-term ' + (v > 15 ? 'md-up' : v < -15 ? 'md-down' : '')}, v > 15 ? '▲ Up' : v < -15 ? '▼ Down' : '■ Mixed');
  const rating = r => el('span', {class: 'sg-rating'}, el('b', {class: r.score >= 20 ? 'md-up' : r.score <= -20 ? 'md-down' : ''}, S.bandLabel(r.band)), U.meter(r.score), el('small', null, U.signed(r.score, 0, '')));
  const stretched = r => r.stretch ? el('small', {class: 'sg-flag'}, r.stretch === 'high' ? 'Stretched up' : 'Stretched down') : null;
  const columns = [
    {key: 'name', label: 'Market', first: 1, sort: r => r.name.toLowerCase(), cell: r => [el('button', {type: 'button', class: 'md-ticker', onclick: () => choose(r)}, r.name), el('small', null, r.symbol.replace(/^\^/, '').replace(/=[FX]$/, ''))]},
    {key: 'score', label: 'Rating', sort: r => r.score, cell: rating},
    {key: 'price', label: 'Last', num: true, cell: r => U.price(r.price, r.group)},
    {key: 'day', label: 'Day', num: true, sort: r => r.day, cell: r => U.change(r.day)},
    {key: 'short', label: 'Short', sort: r => r.terms.short, cell: r => arrow(r.terms.short)}, {key: 'medium', label: 'Medium', sort: r => r.terms.medium, cell: r => arrow(r.terms.medium)}, {key: 'long', label: 'Long', sort: r => r.terms.long, cell: r => arrow(r.terms.long)}, {key: 'momentum', label: 'Momentum', sort: r => r.terms.momentum, cell: r => arrow(r.terms.momentum)},
    {key: 'rsi', label: 'RSI', num: true, sort: r => r.rsi, cell: r => [finite(r.rsi) ? r.rsi.toFixed(0) : '—', stretched(r)]},
    {key: 'change', label: 'Against a week ago', num: true, sort: r => r.change, cell: r => finite(r.change) ? U.change(r.change, 0, '') : el('span', {class: 'sg-muted'}, '—')}
  ];
  // The rating tiles always count every market. The short list opens first; a search or a rating looks through all of them.
  const inGroup = () => rows.filter(r => group === 'all' || group === 'key' || r.kind === group), main = () => KEY.map(s => rows.find(r => r.symbol === s)).filter(Boolean);
  const chosen = () => (group === 'key' && !query && !pickBand ? main() : inGroup()).filter(r => (!pickBand || r.band === pickBand) && (!query || (r.name + ' ' + r.symbol).toLowerCase().includes(query)));
  function spread() {
    const list = inGroup(), total = list.length || 1;
    return el('div', {class: 'sg-bands', role: 'group', 'aria-label': 'Filter by rating'}, S.BANDS.map(([id, label]) => { const n = list.filter(r => r.band === id).length; return el('button', {type: 'button', class: 'sg-band ' + id, 'aria-pressed': String(pickBand === id), onclick: () => { pickBand = pickBand === id ? '' : id; order.limit = 50; draw(); }}, el('span', null, label), el('strong', null, String(n)), el('i', {'aria-hidden': 'true'}, el('b', {style: `width:${(n / total * 100).toFixed(1)}%`})), el('small', null, (n / total * 100).toFixed(0) + (group === 'key' || group === 'all' ? '% of all markets' : '% of this group'))); }));
  }
  function choose(r) { open = r; drawDetail(); const box = U.$('sg-detail'); box.focus({preventScroll: true}); box.scrollIntoView({block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); }
  function checks(r) {
    return el('div', {class: 'sg-checks'}, S.TERMS.map(([t, label]) => { const v = r.votes.filter(x => x.term === t); return !v.length ? null : el('div', null, el('h3', null, label), el('ul', null, v.map(x => el('li', null, el('span', null, x.label), el('span', {class: 'sg-value'}, /Relative/.test(x.label) ? x.value.toFixed(0) : /Change/.test(x.label) ? U.signed(x.value) : /MACD/.test(x.label) ? U.signed(x.value, Math.abs(x.value) < .1 ? 4 : 2, '') : U.price(x.value, r.group)), el('b', {class: U.tone(x.vote)}, x.vote > 0 ? '▲ Up' : x.vote < 0 ? '▼ Down' : '■ Level'))))); }));
  }
  async function history(r, box) {
    const id = U.ARCHIVE[r.symbol], run = ++evidenceFor;
    if (!id) { box.replaceChildren(el('p', {class: 'sg-note'}, 'FYNX holds one year of prices for this market. That is too short to say what usually follows a rating, so no figure is given. Ten-year results are available for 17 markets, including the S&P 500, gold, Bitcoin and the main currency pairs.')); return; }
    box.replaceChildren(D.loading('Reading ten years of prices…'));
    try {
      const file = await U.archive(id); if (run !== evidenceFor) return;
      const bars = U.sessions(id, file.bars), e = S.evidence(bars.map(b => b.close), +horizon), now = e.rows[r.band];
      const say = now?.clear ? `In this history, “${S.bandLabel(r.band)}” was followed by a ${now.edge > 0 ? 'higher' : 'lower'} average change than usual.` : `In this history, “${S.bandLabel(r.band)}” was not followed by a clearly different change than any other day.`;
      box.replaceChildren(U.tabs('Time after the rating', EVIDENCE, horizon, k => { horizon = k; return history(r, box); }), el('p', {class: 'sg-lead'}, say),
        U.table('What followed each rating', [
          {label: 'Rating on the day', cell: x => el('span', null, x.label, x.id === r.band ? el('small', null, 'Rating now') : null)}, {label: 'Days', num: true, cell: x => D.num(x.days, 0)},
          {label: 'Average change', num: true, cell: x => U.change(x.average)}, {label: 'Ended higher', num: true, cell: x => finite(x.up) ? x.up.toFixed(0) + '%' : '—'}, {label: 'Against any day', num: true, cell: x => x.id === 'base' ? '—' : U.change(x.edge, 2, ' pts')}, {label: 'Clear difference?', cell: x => x.id === 'base' ? '—' : !x.days ? 'No cases' : x.clear ? 'Yes' : 'No'}
        ], [...S.BANDS.map(([bid, label]) => ({id: bid, label, ...e.rows[bid]})), {id: 'base', label: 'Any day', ...e.base}]),
        el('p', {class: 'md-meta'}, `${U.MARKETS[id]}, ${U.date(bars[0].time)} to ${U.date(bars.at(-1).time)}, ${U.credit(file)} daily prices. Neighboring days share most of the same ${horizon} sessions, so “clear” needs a gap twice the likely error after allowing for that overlap. Costs are not included.`));
    } catch { if (run === evidenceFor) box.replaceChildren(el('p', {class: 'md-meta md-warn'}, 'The ten-year prices could not be loaded. The rating above is not affected.')); }
  }
  function drawDetail() {
    const box = U.$('sg-detail'), r = open; if (!r) { box.hidden = true; return; } box.hidden = false;
    const kids = [el('div', {class: 'md-between'}, el('h2', null, r.name), el('div', {class: 'md-tools'}, el('a', {href: '/terminal?sym=' + encodeURIComponent(r.symbol)}, 'Open in Terminal'), el('a', {href: '/markets/technical-levels?symbol=' + encodeURIComponent(r.symbol)}, r.history ? 'See its levels' : ''))),
      U.stats([['Rating', S.bandLabel(r.band), 'Score ' + U.signed(r.score, 0, '') + ' from −100 to +100', r.score >= 20 ? 'md-up' : r.score <= -20 ? 'md-down' : ''], ['Checks', `${r.counts.up} up · ${r.counts.down} down`, r.counts.flat ? r.counts.flat + ' level' : 'None level'], ['Last price', U.price(r.price, r.group), U.signed(r.day) + ' on the day'], ['RSI (14)', finite(r.rsi) ? r.rsi.toFixed(0) : '—', r.stretch === 'high' ? 'Stretched up: far above its recent range' : r.stretch === 'low' ? 'Stretched down: far below its recent range' : 'Inside its recent range']])];
    if (r.history) { const h = r.history, c = h.map(x => x[1]); kids.push(U.chart({title: r.name + ' with its 50-day and 200-day averages', labels: h.map(x => U.date(x[0])), fmt: v => U.price(v, r.group), axis: v => v >= 1000 ? D.compact(v, 1) : v.toLocaleString('en-US', {maximumSignificantDigits: 4}), lines: [{name: 'Close', color: U.PALETTE[0], values: c}, {name: '50-day average', color: U.PALETTE[1], values: S.smaSeries(c, 50)}, {name: '200-day average', color: U.PALETTE[2], values: S.smaSeries(c, 200)}]})); }
    const ev = el('div'); kids.push(el('h3', {class: 'sg-sub'}, 'The checks'), checks(r), el('h3', {class: 'sg-sub'}, 'What followed this rating before'), ev); box.replaceChildren(...kids); history(r, ev);
  }
  function drawTable() {
    const list = chosen(); U.$('sg-table').replaceChildren(list.length ? U.table('Technical ratings', columns, list, order, drawTable) : el('p', {class: 'md-empty', role: 'status'}, 'No market matches. Clear the search or choose another rating.'));
  }
  function draw() { U.$('sg-spread').replaceChildren(spread()); drawTable(); }
  function layout() {
    U.show(el('div', {class: 'md-tools sg-bar'}, U.search('Find a market', 'Name or symbol', v => { query = v.toLowerCase(); order.limit = 50; drawTable(); }), U.select('Show', Object.entries(GROUPS), group, v => { group = v; order.limit = 50; draw(); }),
      U.save('fynx-technical-ratings.csv', () => [['Symbol', 'Name', 'Group', 'Last', 'Day %', 'Rating', 'Score', 'Short', 'Medium', 'Long', 'Momentum', 'RSI', 'Score change in 5 sessions', 'As of'], ...chosen().map(r => [r.symbol, r.name, GROUPS[r.kind] || r.kind, r.price, r.day, S.bandLabel(r.band), r.score?.toFixed(0), ...['short', 'medium', 'long', 'momentum'].map(t => r.terms[t]?.toFixed(0)), r.rsi?.toFixed(1), r.change?.toFixed(0), r.asOf])])),
      el('div', {id: 'sg-spread'}), el('section', {id: 'sg-detail', class: 'md-panel sg-detail', tabindex: '-1', hidden: true, 'aria-label': 'Selected market'}), el('div', {id: 'sg-table'}));
  }
  U.boot(async () => {
    const [m, e] = await Promise.allSettled([U.snapshot('markets.json'), U.snapshot('equities.json')]); if (m.status !== 'fulfilled') throw m.reason;
    const next = [], seen = new Set();
    for (const q of Object.values(m.value.quotes)) { const h = (q.history || []).filter(r => finite(r[1]) && r[1] > 0), r = S.rate(h.map(x => x[1])); if (!r || !finite(r.score)) continue; seen.add(q.symbol); next.push({...r, symbol: q.symbol, name: q.name, group: q.group, kind: groupOf(q.group), price: q.price, day: q.changePercent, asOf: q.asOf, history: h}); }
    if (e.status === 'fulfilled') for (const [symbol, c] of Object.entries(e.value.closes || {})) { if (seen.has(symbol.replace('.', '-'))) continue; const r = S.rateStock(c.d, c.w); if (r && finite(r.score)) next.push({...r, symbol, name: e.value.info?.[symbol]?.n || symbol, group: 'Stocks', kind: 'stock', price: c.p, day: c.c, asOf: c.t}); }
    if (!next.length) throw new Error('empty'); rows = next; U.stamp(m.value.generatedAt);
    if (!U.$('sg-table')) layout(); draw();
    const want = open?.symbol || U.param('symbol'), hit = want && rows.find(r => r.symbol === want); if (hit) { open = hit; drawDetail(); }
  });
})();
