/* Paper trading engine: long-only, average cost, no fees. Pure functions; every call returns a new account.
 * A resting order is checked only against a snapshot newer than the order, and fills at that snapshot's price, so a
 * stop can fill worse than its trigger, as it can in a real market. */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxPaper = api; })(typeof globalThis === 'undefined' ? this : globalThis, function () {
  'use strict';
  const START = 100000, finite = v => typeof v === 'number' && Number.isFinite(v);
  const cents = v => Math.round((v + Number.EPSILON) * 100) / 100, units = v => Math.round(v * 1e8) / 1e8;
  const create = now => ({version: 1, cash: START, startedAt: now, seq: 0, positions: {}, orders: [], fills: [], closed: []});
  const valid = a => !!a && a.version === 1 && finite(a.cash) && a.positions && typeof a.positions === 'object' && ['orders', 'fills', 'closed'].every(k => Array.isArray(a[k]));
  const copy = a => JSON.parse(JSON.stringify(a));
  function check(a, o, price) {
    if (!['buy', 'sell'].includes(o.side) || !['market', 'limit', 'stop'].includes(o.type)) return 'Choose a side and an order type.';
    if (!finite(o.qty) || o.qty <= 0) return 'Enter a quantity above zero.';
    if (o.kind === 'crypto' && units(o.qty) !== o.qty) return 'Use at most eight decimal places for crypto.';
    if (o.kind !== 'crypto' && !Number.isInteger(o.qty)) return 'Stocks and funds trade in whole shares here.';
    if (o.type !== 'market' && !(finite(o.trigger) && o.trigger > 0)) return `Enter a ${o.type} price above zero.`;
    if (!finite(price) || price <= 0) return 'There is no price for this market right now.';
    if (o.qty * (o.type === 'market' ? price : o.trigger) < .01) return 'The order must be worth at least one cent.';
    if (o.side === 'sell') { const free = units((a.positions[o.key]?.qty || 0) - (o.type === 'market' ? 0 : a.orders.filter(x => x.key === o.key && x.side === 'sell' && x.type === o.type).reduce((s, x) => s + x.qty, 0))); if (o.qty > free) return free > 0 ? `You can sell up to ${free}.` : 'You can only sell what you hold. Short selling is not part of this simulator.'; }
    if (o.side === 'buy' && cents(o.qty * (o.type === 'market' ? price : o.trigger)) > a.cash) return 'Not enough cash for this order.';
    if (o.type === 'stop' && (o.side === 'sell' ? o.trigger >= price : o.trigger <= price)) return `A stop to ${o.side} must be ${o.side === 'sell' ? 'below' : 'above'} the current price.`;
    if (o.type === 'limit' && (o.side === 'buy' ? o.trigger >= price : o.trigger <= price)) return `A limit to ${o.side} would fill at once at this price. Use a market order, or set the limit ${o.side === 'buy' ? 'below' : 'above'} the current price.`;
    return null;
  }
  function fill(a, o, price, now) {
    const amount = cents(o.qty * price), pos = a.positions[o.key];
    if (!finite(amount) || amount <= 0) return 'Cancelled: invalid fill amount.';
    if (o.side === 'buy') {
      if (amount > a.cash) return 'Cancelled: not enough cash when it triggered.';
      a.cash = cents(a.cash - amount);
      a.positions[o.key] = pos ? {...pos, qty: units(pos.qty + o.qty), cost: cents(pos.cost + amount)} : {key: o.key, symbol: o.symbol, name: o.name, kind: o.kind, qty: units(o.qty), cost: amount, openedAt: now};
    } else {
      if (!pos || o.qty > pos.qty) return 'Cancelled: the position was already sold.';
      const all = units(pos.qty - o.qty) === 0, basis = all ? pos.cost : cents(pos.cost * o.qty / pos.qty);
      a.cash = cents(a.cash + amount);
      a.closed.push({id: 'P' + (a.closed.length + 1), symbol: o.symbol, name: o.name, qty: o.qty, openedAt: pos.openedAt, closedAt: now, entry: basis / o.qty, exit: price, profit: cents(amount - basis), via: o.type});
      if (all) { delete a.positions[o.key]; a.orders = a.orders.filter(x => !(x.key === o.key && x.side === 'sell')); } else a.positions[o.key] = {...pos, qty: units(pos.qty - o.qty), cost: cents(pos.cost - basis)};
    }
    a.fills.push({at: now, symbol: o.symbol, side: o.side, type: o.type, qty: o.qty, price, amount}); return null;
  }
  function place(account, order, price, now) {
    const error = check(account, order, price); if (error) return {account, error};
    const a = copy(account), o = {...order, id: 'O' + (++a.seq), placedAt: now};
    if (o.type === 'market') { const problem = fill(a, o, price, now); return problem ? {account, error: problem} : {account: achieve(a), filled: true}; }
    a.orders.push(o); return {account: achieve(a), filled: false};
  }
  const hit = (o, p) => o.type === 'limit' ? (o.side === 'buy' ? p <= o.trigger : p >= o.trigger) : (o.side === 'buy' ? p >= o.trigger : p <= o.trigger);
  // quotes: {key: {price, asOf}} with asOf in ms.
  function update(account, quotes, now) {
    const a = copy(account), events = [];
    for (const o of [...a.orders]) {
      const q = quotes[o.key]; if (!q || !finite(q.price) || q.price <= 0 || !(q.asOf > o.placedAt) || !hit(o, q.price) || !a.orders.some(x => x.id === o.id)) continue;
      a.orders = a.orders.filter(x => x.id !== o.id);
      const problem = fill(a, o, q.price, now); events.push(problem ? `${o.symbol}: ${problem}` : `${o.symbol}: ${o.type} order to ${o.side} ${o.qty} filled at ${q.price}.`);
    }
    return {account: achieve(a), events};
  }
  const cancel = (account, id) => { const a = copy(account); a.orders = a.orders.filter(o => o.id !== id); return a; };
  function summary(a, quotes) {
    let value = a.cash, missing = 0;
    const positions = Object.values(a.positions).map(p => { const price = quotes[p.key]?.price, ok = finite(price); if (ok) value += cents(p.qty * price); else { missing++; value += p.cost; } return {...p, avg: p.cost / p.qty, price: ok ? price : null, value: ok ? cents(p.qty * price) : null, profit: ok ? cents(p.qty * price - p.cost) : null, protected: a.orders.some(o => o.key === p.key && o.side === 'sell' && o.type === 'stop')}; });
    const wins = a.closed.filter(t => t.profit > 0).length;
    return {value: cents(value), profit: cents(value - START), cash: a.cash, positions, missing, trades: a.closed.length, winRate: a.closed.length ? wins / a.closed.length * 100 : null, realized: cents(a.closed.reduce((s, t) => s + t.profit, 0))};
  }
  const CHALLENGES = [
    ['first', 'Place your first trade', a => a.fills.length > 0],
    ['stop', 'Protect a position with a stop-loss', a => a.orders.some(o => o.type === 'stop' && o.side === 'sell') || a.fills.some(f => f.type === 'stop' && f.side === 'sell')],
    ['limit', 'Use a limit order', a => a.orders.some(o => o.type === 'limit') || a.fills.some(f => f.type === 'limit')],
    ['spread', 'Hold three different markets at once', a => Object.keys(a.positions).length >= 3],
    ['small', 'Close a losing trade that cost less than 1% of the account', a => a.closed.some(t => t.profit < 0 && t.profit > -START * .01)],
    ['ten', 'Complete ten trades', a => a.closed.length >= 10]];
  // A finished challenge stays finished, even after the order or position behind it is gone.
  const achieve = a => { a.done = CHALLENGES.filter(c => a.done?.includes(c[0]) || c[2](a)).map(c => c[0]); return a; };
  // Column names match the CSV import in the FYNX Journal.
  const time = ms => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
  const journalRows = a => [['Position', 'Symbol', 'Type', 'Volume', 'Open Time', 'Close Time', 'Open Price', 'Close Price', 'Commission', 'Swap', 'Profit'], ...a.closed.map(t => ['PAPER-' + t.id, t.symbol, 'buy', t.qty, time(t.openedAt), time(t.closedAt), Number(t.entry.toFixed(6)), t.exit, 0, 0, t.profit.toFixed(2)])];
  return {START, create, valid, check, place, update, cancel, summary, CHALLENGES, journalRows};
});
