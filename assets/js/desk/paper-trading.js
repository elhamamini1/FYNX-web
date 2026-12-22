(function () {
  'use strict';
  const D = window.FynxDesk, P = window.FynxPaper, {el, $, finite} = D, KEY = 'fynx.desk.paper.v1', form = $('#paper-form');
  if (!form) return;
  const status = $('#paper-status'), view = $('#paper-account'), pick = $('#paper-picks'), quoteBox = $('#paper-quote');
  let markets = new Map(), quotes = {}, chosen = null, asOf = {}, persistent = true;
  const saved = D.store.get(KEY, null); let account = P.valid(saved) ? saved : P.create(Date.now());
  const say = t => { status.textContent = t; };
  const save = () => { persistent = D.store.set(KEY, account); };
  const label = m => ({stock: 'Stock', etf: 'Fund', crypto: 'Crypto'})[m.kind];
  function setMarket(m) {
    chosen = m; form.elements.search.value = m.symbol; pick.replaceChildren();
    quoteBox.replaceChildren(D.metrics([[`${m.symbol} · ${label(m)}`, D.price(m.price), m.name], [m.kind === 'crypto' ? '24 hours' : 'Day', D.pct(m.change), '', D.tone(m.change)], ['Price retrieved', D.stamp(m.asOf), 'Delayed. ' + (m.kind === 'crypto' ? 'CoinGecko' : 'Nasdaq')]])); estimate();
  }
  function find() {
    const q = form.elements.search.value.trim().toLowerCase(); chosen = null; quoteBox.replaceChildren(); $('#paper-estimate').textContent = '';
    if (!q) return pick.replaceChildren();
    const list = [...markets.values()].filter(m => m.symbol.toLowerCase().startsWith(q) || m.name.toLowerCase().includes(q)).sort((a, b) => (b.symbol.toLowerCase() === q) - (a.symbol.toLowerCase() === q) || (b.cap || 0) - (a.cap || 0)).slice(0, 6);
    pick.replaceChildren(...(list.length ? list.map(m => el('button', {type: 'button', class: 'company-result', onclick: () => { setMarket(m); form.elements.qty.focus(); }}, el('span', null, el('strong', null, m.symbol), el('small', null, m.name)), el('span', null, D.price(m.price)))) : [el('p', {class: 'muted small'}, 'No market matches that search.')]));
  }
  function estimate() {
    const t = form.elements.type.value, trig = $('#paper-trigger'); trig.hidden = t === 'market'; trig.querySelector('span').textContent = t === 'stop' ? 'Stop price ($)' : 'Limit price ($)';
    const qty = Number(form.elements.qty.value), price = t === 'market' ? chosen?.price : Number(form.elements.trigger.value);
    $('#paper-estimate').textContent = chosen && qty > 0 && price > 0 ? `${form.elements.side.value === 'buy' ? 'Cost' : 'Proceeds'}: about ${D.money(qty * price)}, ${D.num(qty * price / P.summary(account, quotes).value * 100, 1)}% of the account.` : '';
  }
  function draw() {
    const s = P.summary(account, quotes), done = (account.done || []).length;
    const act = (text, fn, name) => el('button', {type: 'button', 'aria-label': name, onclick: fn}, text);
    view.replaceChildren(
      D.metrics([['Account value', D.money(s.value), s.missing ? `${s.missing} position${s.missing > 1 ? 's' : ''} valued at cost: no price` : 'Simulated money'], ['Total profit or loss', D.money(s.profit), D.pct(s.profit / P.START * 100), D.tone(s.profit)], ['Cash', D.money(s.cash)], ['Closed trades', String(s.trades), s.trades ? `${D.num(s.winRate, 0)}% closed in profit` : 'None yet']]),
      el('div', {class: 'table-caption'}, el('h3', null, 'Open positions')),
      s.positions.length ? D.table('Open positions', [
        {label: 'Market', cell: p => el('span', null, p.symbol, el('small', null, p.protected ? 'Stop-loss set' : 'No stop-loss'))}, {label: 'Quantity', num: true, cell: p => String(p.qty)}, {label: 'Average cost', num: true, cell: p => D.price(p.avg)}, {label: 'Price', num: true, cell: p => D.price(p.price)},
        {label: 'Profit or loss', num: true, cell: p => D.money(p.profit), tone: p => D.tone(p.profit)},
        {label: 'Action', cell: p => act('Sell all', () => { const m = markets.get(p.key); const r = P.place(account, {key: p.key, symbol: p.symbol, name: p.name, kind: p.kind, side: 'sell', type: 'market', qty: p.qty}, m?.price, Date.now()); if (r.error) return say(r.error); account = r.account; save(); draw(); say(`Sold ${p.qty} ${p.symbol} at ${D.price(m.price)}.`); status.focus(); }, 'Sell all ' + p.symbol)}], s.positions) : D.empty('No open positions', 'Search for a market above and place a practice order.'),
      ...(account.orders.length ? [el('div', {class: 'table-caption'}, el('h3', null, 'Waiting orders')), D.table('Waiting orders', [{label: 'Market', cell: o => o.symbol}, {label: 'Order', cell: o => `${o.type} ${o.side}`}, {label: 'Quantity', num: true, cell: o => String(o.qty)}, {label: 'Trigger', num: true, cell: o => D.price(o.trigger)}, {label: 'Action', cell: o => act('Cancel', () => { account = P.cancel(account, o.id); save(); draw(); say(`Cancelled the ${o.symbol} order.`); status.focus(); }, `Cancel ${o.type} ${o.side} order for ${o.symbol}`)}], account.orders)] : []),
      ...(account.closed.length ? [el('div', {class: 'table-caption'}, el('h3', null, 'Closed trades')), D.table('Closed trades', [{label: 'Market', cell: t => t.symbol}, {label: 'Closed', cell: t => D.stamp(new Date(t.closedAt).toISOString())}, {label: 'Bought', num: true, cell: t => D.price(t.entry)}, {label: 'Sold', num: true, cell: t => D.price(t.exit)}, {label: 'Result', num: true, cell: t => D.money(t.profit), tone: t => D.tone(t.profit)}], [...account.closed].reverse().slice(0, 50))] : []),
      el('div', {class: 'table-caption'}, el('h3', null, `Beginner challenges · ${done} of ${P.CHALLENGES.length}`)),
      el('ul', {class: 'dk-news'}, P.CHALLENGES.map(([id, text]) => el('li', null, (account.done?.includes(id) ? '✓ ' : '○ ') + text, el('small', null, account.done?.includes(id) ? 'Done' : 'Not done yet')))),
      el('div', {class: 'actions'}, el('button', {type: 'button', class: 'secondary', disabled: !account.closed.length, onclick: () => D.download('fynx-paper-trades.csv', D.csv(P.journalRows(account)))}, 'Download closed trades for the Journal'), el('button', {type: 'button', class: 'secondary', onclick: () => { if (!confirm('Start again with $100,000? This erases your practice trades in this browser.')) return; account = P.create(Date.now()); save(); draw(); say('Practice account reset.'); }}, 'Reset practice account')),
      el('p', {class: 'method-note'}, persistent ? 'Saved in this browser only. Clearing browser data erases it.' : 'This browser is blocking storage, so the account will be lost when you close the page.'));
  }
  async function refresh(first) {
    try {
      const d = await D.snapshot('terminal-data', 'scanner.json'), next = new Map();
      const add = (kind, block, row) => { const at = block?.asOf; asOf[kind] = at; for (const r of block?.rows || []) { const m = row(r); if (finite(m.price) && m.price > 0) { const key = kind + ':' + m.id; if (!next.has(key)) next.set(key, {...m, key, kind, asOf: at}); } } };
      add('stock', d.stocks, r => ({id: r[0], symbol: r[0], name: r[1], price: r[2], change: r[3], cap: r[5]})); add('etf', d.etfs, r => ({id: r[0], symbol: r[0], name: r[1], price: r[2], change: r[3]}));
      add('crypto', d.crypto, r => ({id: r[0], symbol: r[1], name: r[2], price: r[3], change: r[5], cap: r[7]}));
      if (!next.size) throw new Error('No prices');
      markets = next; quotes = Object.fromEntries([...next.values()].map(m => [m.key, {price: m.price, asOf: Date.parse(m.asOf)}]));
      const u = P.update(account, quotes, Date.now()); account = u.account; if (u.events.length) { save(); say(u.events.join(' ')); } else if (first) say(`${next.size.toLocaleString('en-US')} markets ready. Prices are delayed snapshots, refreshed about every 15 minutes.`);
      if (chosen && next.has(chosen.key)) setMarket(next.get(chosen.key)); form.querySelector('button[type=submit]').disabled = false;
    } catch (_) { say('Prices are unavailable right now, so orders are paused. Your practice account is unchanged.'); form.querySelector('button[type=submit]').disabled = !markets.size; }
    draw();
  }
  form.elements.search.addEventListener('input', find); form.addEventListener('input', estimate); form.addEventListener('change', estimate);
  form.addEventListener('submit', e => {
    e.preventDefault(); if (!chosen) { const q = form.elements.search.value.trim().toLowerCase(), m = [...markets.values()].find(x => x.symbol.toLowerCase() === q); if (!m) { say('Choose a market from the list first.'); form.elements.search.focus(); return; } setMarket(m); }
    const o = {key: chosen.key, symbol: chosen.symbol, name: chosen.name, kind: chosen.kind, side: form.elements.side.value, type: form.elements.type.value, qty: Number(form.elements.qty.value)}; if (o.type !== 'market') o.trigger = Number(form.elements.trigger.value);
    const r = P.place(account, o, chosen.price, Date.now()); if (r.error) return say(r.error);
    account = r.account; save(); draw(); say(r.filled ? `Practice order filled: ${o.side === 'buy' ? 'bought' : 'sold'} ${o.qty} ${o.symbol} at ${D.price(chosen.price)}.` : `Your ${o.type} order is waiting. It is checked against each new price while this page is open.`); form.elements.qty.value = ''; estimate();
  });
  // Another tab may have traded: never overwrite it with this tab's older copy.
  window.addEventListener('storage', e => { if (e.key === KEY) { const a = D.store.get(KEY, null); account = P.valid(a) ? a : P.create(Date.now()); draw(); } });
  draw(); estimate(); refresh(true); setInterval(() => { if (!document.hidden) refresh(); }, 5 * 60000);
})();
