/* /markets/options-activity: gamma by strike, busy contracts and the move priced into each expiry, for 18 US stocks and funds. */
(function () {
  'use strict';
  const U = window.FynxSignalsUI; if (!U) return;
  const {S, D, el, finite} = U, busy = {key: 'premium', dir: -1, limit: 25, step: 50}; let data, symbol = 'SPY', scope = 'all', type = 'both';
  // Keep the separate tab-only practice book reachable even during a feed outage.
  const practice = el('details', {id:'practice'}, el('summary', null, 'FYNX Practice Trading · Practice calls and puts'));
  const ticket = el('div', null, 'Preparing practice ticket…');
  practice.append(ticket);
  U.$('sg-out').before(practice);
  document.head.append(el('link', {rel:'stylesheet', href:'/assets/css/options-practice.css?v=20261229-trade-2'}));
  function reveal() {
    if (location.hash !== '#practice') return;
    practice.open = true;
    requestAnimationFrame(() => practice.scrollIntoView({block:'start'}));
  }
  reveal();
  window.addEventListener('hashchange', reveal);
  let trainer, failed = false;
  const updatePractice = () => trainer?.update(failed ? null : data, symbol);
  import('/assets/js/desk/options-practice.js?v=20261229-trade-2').then(() => {
    trainer = window.FynxOptionPractice.mount(ticket, U, pick);
    updatePractice();
  }).catch(() => { ticket.textContent = 'Practice could not load. Reload this page to try again.'; });
  const strike = v => '$' + v.toLocaleString('en-US', {maximumFractionDigits: 2});
  // The data job publishes `flow` from the whole chain. Until it does, the published near-the-money strikes are used and the page says so.
  function flowOf(u) {
    if (u.flow) return {...u.flow, strikes: u.flow.strikes.map(([s, call, put]) => ({strike: s, call, put}))};
    const e = S.exposure(S.flatten(u), u.price); return e && {...e, basis: 'near'};
  }
  function buckets(f, spot) {
    const near = f.strikes.filter(s => Math.abs(s.strike / spot - 1) <= .12); let list = near;
    for (const step of [1, 2, 2.5, 5, 10, 20, 25, 50]) { if (list.length <= 27) break; const by = new Map(); for (const s of near) { const k = Math.round(s.strike / step) * step, r = by.get(k) || {strike: k, call: 0, put: 0, step}; r.call += s.call; r.put += s.put; by.set(k, r); } list = [...by.values()]; }
    return list.sort((a, b) => b.strike - a.strike);
  }
  function ladder(f, u) {
    const list = buckets(f, u.price), top = Math.max(...list.flatMap(s => [s.call, -s.put]), 1), step = list[0]?.step; let placed = false;
    const line = () => el('div', {class: 'sg-price', role: 'row'}, el('span', {role: 'cell'}, `${u.symbol} ${strike(u.price)}`));
    const body = []; for (const s of list) { if (!placed && s.strike < u.price) { body.push(line()); placed = true; } const tag = [s.strike === f.callWall && 'Call wall', s.strike === f.putWall && 'Put wall'].filter(Boolean).join(', ');
      body.push(el('div', {class: 'sg-strike', role: 'row', title: `${strike(s.strike)}: calls ${U.usd(s.call)}, puts ${U.usd(s.put)}`}, el('span', {role: 'cell', class: 'sg-side put'}, el('small', null, U.usd(-s.put)), el('i', {style: `width:${(-s.put / top * 100).toFixed(1)}%`})), el('b', {role: 'cell'}, strike(s.strike), tag ? el('small', null, tag) : null), el('span', {role: 'cell', class: 'sg-side call'}, el('i', {style: `width:${(s.call / top * 100).toFixed(1)}%`}), el('small', null, U.usd(s.call))))); }
    if (!placed) body.push(line());
    return el('div', {class: 'sg-ladder', role: 'table', 'aria-label': `${u.symbol} gamma by strike`}, el('div', {class: 'sg-strike head', role: 'row'}, el('span', {role: 'columnheader'}, 'Puts'), el('b', {role: 'columnheader'}, step ? `Strike (${strike(step)} steps)` : 'Strike'), el('span', {role: 'columnheader'}, 'Calls')), body);
  }
  function detail() {
    updatePractice();
    const u = data.underlyings[symbol], f = flowOf(u), out = U.$('sg-gamma'); if (!f) { out.replaceChildren(el('p', {class: 'md-empty'}, 'No usable open interest was published for ' + symbol + '.')); return; }
    const full = f.basis === 'full', state = f.total >= 0 ? 'positive' : 'negative';
    out.replaceChildren(...[
      U.stats([[symbol, '$' + D.num(u.price), U.signed(u.changePercent) + ' on the day', U.tone(u.changePercent)], ['Net gamma', U.usd(f.total), 'per 1% move', U.tone(f.total)], ['Flip point', finite(f.flip) ? '$' + D.num(f.flip) : 'None near', finite(f.flip) ? U.signed((f.flip / u.price - 1) * 100) + ' from the price' : 'Within 12% of the price'], ['Call wall', f.callWall ? strike(f.callWall) : '—', 'Most call gamma'], ['Put wall', f.putWall ? strike(f.putWall) : '—', 'Most put gamma'], ['30-day volatility', finite(u.iv30) ? u.iv30.toFixed(1) + '%' : '—', 'Implied by options'], ['Puts per call', finite(u.putCallVolume) ? u.putCallVolume.toFixed(2) : '—', 'Traded in the session']]),
      el('p', {class: 'sg-lead'}, `Net gamma is ${state}. If dealers hold the other side of these options, their hedging ${state === 'positive' ? 'leans against price moves and can calm them.' : 'follows price moves and can make them larger.'}`),
      el('p', {class: full ? 'md-meta' : 'md-meta md-warn'}, full ? `Worked out from ${D.num(f.contracts, 0)} contracts across every listed expiry.` : `Worked out from the 21 strikes nearest the price in ten expiries (${D.num(f.contracts, 0)} contracts), not the whole chain. Treat the walls as local.`),
      el('div', {class: 'sg-pair'}, el('div', null, el('h3', null, 'Gamma by strike'), ladder(f, u)),
        el('div', null, el('h3', null, 'Net gamma if the price moved'), U.chart({title: `${symbol} net gamma at other prices`, labels: f.profile.map(p => '$' + D.num(p[0])), xs: f.profile.map(p => p[0]), zero: true, lines: [{name: 'Net gamma per 1%', color: U.PALETTE[0], values: f.profile.map(p => p[1])}], fmt: v => U.usd(v), axis: v => U.usd(v, 1), from: f.profile.reduce((b, p, i) => Math.abs(p[0] - u.price) < Math.abs(f.profile[b][0] - u.price) ? i : b, 0), vertical: [{x: u.price, label: 'Price now'}, ...(finite(f.flip) ? [{x: f.flip, label: 'Flip point', row: 1}] : [])]}), el('p', {class: 'sg-note'}, 'Each point reprices today’s contracts at another price, keeping their volatility and open interest the same.'))),
      el('h3', {class: 'sg-sub'}, 'The move priced into each expiry'),
      U.table('Expected move by expiry', [{label: 'Expiry', cell: e => el('span', null, U.date(e.date), el('small', null, e.dte + (e.dte === 1 ? ' day' : ' days')))}, {label: 'Expected move', num: true, cell: e => finite(e.movePercent) ? '±' + e.movePercent.toFixed(2) + '%' : '—'}, {label: 'Price range', num: true, cell: e => finite(e.straddle) ? `${D.num(u.price - e.straddle)} to ${D.num(u.price + e.straddle)}` : '—'}, {label: 'Volatility at the money', num: true, cell: e => finite(e.atmIV) ? (e.atmIV * 100).toFixed(1) + '%' : '—'}, {label: 'Put minus call volatility', num: true, cell: e => finite(e.skew25) ? U.signed(e.skew25 * 100, 1, ' pts') : '—'}, {label: 'Max pain', num: true, cell: e => finite(e.maxPain) && e.callOI > 0 && e.putOI > 0 && e.callOI + e.putOI >= 500 ? strike(e.maxPain) : '—'}, {label: 'Puts per call (open)', num: true, cell: e => e.callOI ? (e.putOI / e.callOI).toFixed(2) : '—'}], u.expiries),
      el('p', {class: 'md-meta'}, `Cboe delayed quotes, ${D.stamp(u.asOf)}${u.status === 'stale' ? ' · older snapshot' : ''}. The expected move is the price of buying the nearest call and put together.`)
    ]);
  }
  function contracts() {
    const all = []; for (const u of Object.values(data.underlyings)) { if (scope === 'one' && u.symbol !== symbol) continue; const source = u.flow?.unusual?.length ? S.unusual(u.flow.unusual, 999) : S.unusual(S.flatten(u), 999); for (const c of source) if (type === 'both' || c.type === type) all.push({...c, symbol: u.symbol, spot: u.price}); }
    return all;
  }
  function activity() {
    const list = contracts(), calls = list.filter(c => c.type === 'C').reduce((s, c) => s + (c.premium || 0), 0), puts = list.filter(c => c.type === 'P').reduce((s, c) => s + (c.premium || 0), 0), part = calls + puts ? calls / (calls + puts) * 100 : 50;
    U.$('sg-busy').replaceChildren(
      el('div', {class: 'md-tools sg-bar'}, U.tabs('Which names', [['all', 'All 18 names'], ['one', symbol + ' only']], scope, k => { scope = k; activity(); }), U.tabs('Calls or puts', [['both', 'Calls and puts'], ['C', 'Calls'], ['P', 'Puts']], type, k => { type = k; activity(); }),
        U.save('fynx-options-activity.csv', () => [['Symbol', 'Type', 'Strike', 'Expiry', 'Days', 'Volume', 'Open interest', 'Volume / open interest', 'Last', 'Value traded', 'Implied volatility', 'Delta'], ...contracts().map(c => [c.symbol, c.type === 'C' ? 'Call' : 'Put', c.strike, c.expiry, c.days, c.volume, c.oi, c.ratio.toFixed(2), c.last, c.premium, c.iv, c.delta])])),
      type === 'both' && list.length ? el('div', {class: 'sg-split'}, el('span', null, 'Calls ' + U.usd(calls)), el('i', {'aria-hidden': 'true'}, el('b', {style: `width:${part.toFixed(1)}%`})), el('span', null, 'Puts ' + U.usd(puts))) : '',
      list.length ? U.table('Contracts trading above their open interest', [
        {key: 'symbol', label: 'Contract', first: 1, sort: c => c.symbol, cell: c => [el('button', {type: 'button', class: 'md-ticker', onclick: () => pick(c.symbol, true)}, `${c.symbol} ${strike(c.strike)} ${c.type === 'C' ? 'call' : 'put'}`), el('small', null, `${U.date(c.expiry)} · ${c.days} ${c.days === 1 ? 'day' : 'days'}`)]},
        {key: 'premium', label: 'Value traded', num: true, sort: c => c.premium, cell: c => U.usd(c.premium)}, {key: 'ratio', label: 'Volume ÷ open', num: true, sort: c => c.ratio, cell: c => c.ratio.toFixed(1) + '×'}, {key: 'volume', label: 'Volume', num: true, sort: c => c.volume, cell: c => D.num(c.volume, 0)}, {key: 'oi', label: 'Open interest', num: true, sort: c => c.oi, cell: c => D.num(c.oi, 0)},
        {key: 'away', label: 'Strike from price', num: true, sort: c => c.strike / c.spot, cell: c => U.signed((c.strike / c.spot - 1) * 100, 1)}, {key: 'last', label: 'Last', num: true, cell: c => finite(c.last) ? '$' + D.num(c.last) : '—'}, {key: 'iv', label: 'Volatility', num: true, sort: c => c.iv, cell: c => finite(c.iv) ? (c.iv * 100).toFixed(0) + '%' : '—'}
      ], list, busy, activity) : el('p', {class: 'md-empty', role: 'status'}, 'No contract traded more than its open interest in this view.'));
  }
  function pick(s, jump) { if (!data.underlyings[s]) return; symbol = s; const sel = U.host.querySelector('#sg-pick select'); if (sel) sel.value = s; detail(); if (scope === 'one' || jump) activity(); else { const b = U.host.querySelector('[data-pick="one"]'); if (b) b.textContent = s + ' only'; } if (jump) U.$('sg-top').scrollIntoView({block: 'start'}); }
  U.boot(async () => {
    try {
      const next = await U.snapshot('options.json');
      if (!next.underlyings || !Object.keys(next.underlyings).length) throw new Error('empty');
      data = next;
      failed = false;
    } catch (error) {
      failed = true;
      updatePractice();
      throw error;
    }
    U.stamp(data.generatedAt);
    const names = Object.keys(data.underlyings), want = U.param('symbol')?.toUpperCase(); if (!U.$('sg-gamma') && names.includes(want)) symbol = want; if (!names.includes(symbol)) symbol = names[0];
    if (!U.$('sg-gamma')) U.show(el('div', {id: 'sg-top', class: 'md-tools sg-bar'}, el('div', {id: 'sg-pick', class: 'sg-pick'}, U.select('Stock or fund', names.map(n => [n, n]), symbol, s => pick(s)))), el('div', {id: 'sg-gamma'}), U.section('Busy contracts', 'At least 500 traded and more than were open that morning, so some of the trading must be new positions. The list does not show who traded or whether they bought or sold.', el('div', {id: 'sg-busy'})));
    detail(); activity();
  });
})();
