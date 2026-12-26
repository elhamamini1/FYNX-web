/* /markets/ratios: one market priced in another, with its place in its own history. */
(function () {
  'use strict';
  const U = window.FynxSignalsUI; if (!U) return;
  const {S, D, el, finite} = U;
  /* key, title, top, bottom, scale, digits, long-history pair, meaning */
  const LIST = [
    ['gold-silver', 'Gold to silver', 'GC=F', 'SI=F', 1, 1, ['XAUUSD', 'XAGUSD'], 'Ounces of silver that buy one ounce of gold. It tends to rise in fear and slow growth, because silver also depends on industry.'],
    ['dow-gold', 'Dow to gold', '^DJI', 'GC=F', 1, 2, ['US30', 'XAUUSD'], 'Ounces of gold that buy the Dow. Falling means gold is beating large US companies.'],
    ['spx-gold', 'S&P 500 to gold', '^GSPC', 'GC=F', 1, 3, ['SPX500', 'XAUUSD'], 'US stocks priced in gold instead of dollars. It strips out part of the effect of a weaker dollar.'],
    ['btc-gold', 'Bitcoin to gold', 'BTC-USD', 'GC=F', 1, 1, ['BTCUSD', 'XAUUSD'], 'Ounces of gold that buy one Bitcoin. A direct comparison of two stores of value.'],
    ['eth-btc', 'Ether to Bitcoin', 'ETH-USD', 'BTC-USD', 1, 4, ['ETHUSD', 'BTCUSD'], 'The price of Ether in Bitcoin. Rising often comes with interest in smaller coins.'],
    ['nasdaq-spx', 'Nasdaq 100 to S&P 500', '^NDX', '^GSPC', 1, 3, ['NAS100', 'SPX500'], 'Rising means large technology companies are leading the wider market.'],
    ['copper-gold', 'Copper to gold', 'HG=F', 'GC=F', 1000, 2, null, 'Copper needs growth, gold does not. The ratio often moves with long-term interest rates. Shown × 1,000.'],
    ['gold-oil', 'Gold to oil', 'GC=F', 'CL=F', 1, 1, null, 'Barrels of US crude that buy one ounce of gold. Very high readings have come with weak demand for oil.'],
    ['small-large', 'Small companies to large', 'IWM', 'SPY', 1, 3, null, 'Rising means smaller US companies are keeping up, which points to a broader advance.'],
    ['equal-weight', 'Average stock to index', 'RSP', 'SPY', 1, 3, null, 'The S&P 500 with every company counted equally, against the usual index. Falling means a few giants carry the market.'],
    ['cyclical-staple', 'Wants to needs', 'XLY', 'XLP', 1, 2, null, 'Companies selling things people want, against things people need. Rising suggests investors expect confident shoppers.'],
    ['stocks-bonds', 'Stocks to long bonds', 'SPY', 'TLT', 1, 2, null, 'Rising means investors prefer company shares to long US government bonds.'],
    ['credit', 'Risky to safer company bonds', 'HYG', 'LQD', 1, 3, null, 'High-yield bonds against investment-grade ones. A fast fall can be an early sign of worry about company debt.'],
    ['chips', 'Chip makers to the market', 'SMH', 'SPY', 1, 3, null, 'Semiconductor companies against the S&P 500. They often turn before the rest of technology.'],
    ['curve', '10-year minus 3-month yield', '^TNX', '^IRX', 1, 2, null, 'The slope of the US yield curve in percentage points. Below zero has come before several US recessions, without a fixed delay.', 'spread'],
    ['brent-wti', 'Brent minus US crude', 'BZ=F', 'CL=F', 1, 2, null, 'The price gap between world and US oil in dollars a barrel. It widens when supply outside the US is tight.', 'spread']
  ].map(([key, title, top, bottom, scale, digits, long, text, mode = 'ratio']) => ({key, title, top, bottom, scale, digits, long, text, mode}));
  let quotes, picked = 'gold-silver', view = '1y', custom = {top: 'NVDA', bottom: 'SPY'}, turn = 0;
  const hist = s => (quotes[s]?.history || []).filter(r => finite(r[1])), name = s => quotes[s]?.name || s;
  const year = r => S.ratio(hist(r.top), hist(r.bottom), r.scale, r.mode), value = (v, r) => D.num(v, r.digits), moved = (v, r) => r.mode === 'spread' ? U.change(v, 2, r.key === 'curve' ? ' pts' : '') : U.change(v, 1);
  const place = p => p >= 90 ? 'Near the top of its year' : p <= 10 ? 'Near the bottom of its year' : p >= 60 ? 'Upper part of its year' : p <= 40 ? 'Lower part of its year' : 'Middle of its year';
  function cards() {
    U.$('sg-cards').replaceChildren(...LIST.map(r => { const v = year(r); return el('button', {type: 'button', class: 'sg-card', 'aria-pressed': String(picked === r.key), onclick: () => { picked = r.key; view = '1y'; cards(); detail(); U.$('sg-detail').scrollIntoView({block: 'nearest'}); }}, el('span', null, r.title), v ? [el('strong', null, value(v.now, r)), el('span', {class: 'sg-cardrow'}, moved(v.month, r), el('small', null, 'in a month')), el('i', {class: 'sg-place', 'aria-hidden': 'true'}, el('b', {style: `left:${v.percentile.toFixed(1)}%`})), el('small', null, place(v.percentile))] : el('small', null, 'No shared prices published')); }));
  }
  async function detail() {
    const mine = ++turn, r = picked === 'custom' ? {key: 'custom', title: `${name(custom.top)} to ${name(custom.bottom)}`, top: custom.top, bottom: custom.bottom, scale: 1, digits: 4, mode: 'ratio', text: `The price of ${name(custom.top)} divided by the price of ${name(custom.bottom)}. Rising means the first is doing better. Prices in different currencies are not converted.`} : LIST.find(x => x.key === picked), box = U.$('sg-detail');
    let v = null, source = 'Yahoo Finance daily closes';
    if (view === '10y' && r.long) {
      box.setAttribute('aria-busy', 'true');
      try { const [a, b] = await Promise.all(r.long.map(U.archive)); if (mine !== turn) return; const crypto = r.long.every(x => /^(BTC|ETH)/.test(x)), rows = f => (crypto ? f.bars : U.sessions('X', f.bars)).map(x => [x.time.slice(0, 10), x.close]); v = S.ratio(rows(a), rows(b), r.scale, r.mode); source = U.credit(a) + ' daily closes'; } catch { if (mine !== turn) return; box.removeAttribute('aria-busy'); box.replaceChildren(el('h2', null, r.title), el('p', {class: 'md-meta md-warn'}, 'The ten-year prices could not be loaded.'), el('button', {type: 'button', onclick: () => { view = '1y'; detail(); }}, 'Show one year')); return; }
    } else { view = '1y'; v = year(r); }
    if (mine !== turn) return; box.removeAttribute('aria-busy');
    if (!v) { box.replaceChildren(el('h2', null, r.title), el('p', {class: 'md-empty', role: 'status'}, 'These two markets share too few dates to compare. Choose another pair.')); return; }
    const span = view === '10y' ? `${v.from.slice(0, 4)} to ${v.to.slice(0, 4)}` : 'one year', old = Date.now() - Date.parse(v.to) > 6 * 864e5;
    box.replaceChildren(...[el('div', {class: 'md-between'}, el('h2', null, r.title), r.long ? U.tabs('History shown', [['1y', '1 year'], ['10y', '10 years']], view, k => { view = k; return detail(); }) : null), el('p', {class: 'sg-note'}, r.text),
      U.stats([['Now', value(v.now, r), U.date(v.to)], ['Average', value(v.average, r), span], ['Range', `${value(v.low, r)} to ${value(v.high, r)}`, span], ['Higher than', v.percentile.toFixed(0) + '% of days', `${Math.abs(v.z).toFixed(1)} standard deviations ${v.z >= 0 ? 'above' : 'below'} average`], ['One month', r.mode === 'spread' ? U.signed(v.month, 2, '') : U.signed(v.month, 1), 'Three months ' + (r.mode === 'spread' ? U.signed(v.quarter, 2, '') : U.signed(v.quarter, 1)), U.tone(v.month)]]),
      U.chart({title: `${r.title}, ${span}`, labels: v.data.map(x => U.date(x[0])), fmt: x => value(x, r), axis: x => x.toLocaleString('en-US', {maximumFractionDigits: 4}), zero: r.mode === 'spread', lines: [{name: r.title, color: U.PALETTE[0], values: v.data.map(x => x[1])}], marks: [{value: v.average, label: 'Average ' + value(v.average, r)}]}),
      el('p', {class: old ? 'md-meta md-warn' : 'md-meta'}, `${source}, shared dates only, through ${U.date(v.to)}${old ? ' (newer days not published yet)' : ''}. A ratio far from its average can stay there for years.`),
      el('div', {class: 'md-tools sg-bar'}, U.save(`fynx-ratio-${r.key}.csv`, () => [['Date', r.title], ...v.data]))].filter(Boolean));
  }
  U.boot(async () => {
    const m = await U.snapshot('markets.json'); if (!m.quotes) throw new Error('empty'); quotes = m.quotes; U.stamp(m.generatedAt);
    if (!U.$('sg-cards')) {
      const want = U.param('ratio'); if (LIST.some(r => r.key === want)) picked = want;
      const groups = {}; for (const q of Object.values(quotes)) if (q.group !== 'Yields') (groups[q.group] ||= []).push([q.symbol, q.name]);
      const set = k => v => { custom[k] = v; picked = 'custom'; view = '1y'; cards(); detail(); };
      U.show(el('div', {id: 'sg-cards', class: 'sg-cards', role: 'group', 'aria-label': 'Choose a ratio'}), el('section', {id: 'sg-detail', class: 'md-panel sg-detail'}), U.section('Make your own ratio', 'Divide any market on FYNX by any other.', el('div', {class: 'md-tools sg-bar'}, U.select('Price of', groups, custom.top, set('top')), U.select('Divided by', groups, custom.bottom, set('bottom')), el('button', {type: 'button', class: 'md-primary', onclick: () => { picked = 'custom'; view = '1y'; cards(); detail(); U.$('sg-detail').scrollIntoView({block: 'start'}); }}, 'Show this ratio'))));
    }
    cards(); await detail();
  });
})();
