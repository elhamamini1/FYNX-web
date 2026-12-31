/* Long-only, average cost. A new simulation can specify spread, proportional fees and
 * regular-session fills. Existing accounts retain their original zero-cost assumptions. */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxPaper = api; })(typeof globalThis === 'undefined' ? this : globalThis, function () {
  'use strict';
  const START = 100000, finite = v => typeof v === 'number' && Number.isFinite(v);
  const cents = v => Math.round((v + Number.EPSILON) * 100) / 100, units = v => Math.round(v * 1e8) / 1e8;
  const defaults = Object.freeze({initial: START, spread: 0, fee: 0, regular: false});
  const rules = a => a.rules ?? defaults;
  const validRules = r => !!r && Number.isInteger(r.initial) && r.initial >= 1 && r.initial <= 10000000 &&
    [r.spread, r.fee].every(b => Number.isInteger(b) && b >= 0 && b <= 500) && typeof r.regular === 'boolean';
  function create(now, settings = defaults) {
    if (!validRules(settings)) throw new RangeError('Invalid practice settings.');
    return {version: 1, rules: {...settings}, cash: settings.initial, startedAt: now, seq: 0, positions: {}, orders: [], fills: [], closed: []};
  }
  const valid = a => !!a && a.version === 1 && validRules(rules(a)) && finite(a.cash) && a.positions && typeof a.positions === 'object' && ['orders', 'fills', 'closed'].every(k => Array.isArray(a[k]));
  const copy = a => JSON.parse(JSON.stringify(a));
  // A scenario assumption, never presented as a broker bid or ask. The limit
  // constrains the execution price before commission. Stops trigger on the reference.
  const execution = (a, side, reference) => reference * (1 + (side === 'buy' ? 1 : -1) * rules(a).spread / 20000);
  function cost(a, side, qty, price) {
    const gross = cents(qty * price), fee = cents(gross * rules(a).fee / 10000);
    return {price, fee, amount: cents(gross + (side === 'buy' ? fee : -fee))};
  }
  function estimate(a, o, reference) {
    const price = o.type === 'limit' ? o.trigger : execution(a, o.side, o.type === 'stop' ? o.trigger : reference);
    return cost(a, o.side, o.qty, price);
  }
  // Find the largest representable quantity without assuming rounded fees are linear.
  function buyingPower(a, kind, reference) {
    if (!finite(reference) || reference <= 0 || a.cash < .01) return 0;
    const scale = kind === 'crypto' ? 1e8 : 1;
    const price = execution(a, 'buy', reference);
    let low = 0, high = Math.min(Number.MAX_SAFE_INTEGER, Math.ceil(a.cash / price * scale));
    while (low < high) {
      const mid = low + Math.ceil((high - low) / 2), qty = mid / scale;
      if (qty * price <= a.cash && cost(a, 'buy', qty, price).amount <= a.cash) low = mid;
      else high = mid - 1;
    }
    return low / scale * reference >= .01 ? low / scale : 0;
  }
  function sessionError(a, kind, now, asOf, calendar) {
    if (!rules(a).regular) return asOf !== undefined && (!finite(asOf) || asOf > now)
      ? 'Wait for a dated snapshot that is not in the future.' : null;
    if (!finite(asOf) || asOf > now || now - asOf > 3600000) return 'This model needs a snapshot retrieved within the past hour.';
    if (kind === 'crypto') return null;
    if (!calendar || calendar.now(now).session !== 'regular' || calendar.now(asOf).session !== 'regular')
      return 'This model needs a regular US session and a snapshot retrieved during that session. Check the market calendar.';
    return null;
  }
  function check(a, o, price) {
    if (!['buy', 'sell'].includes(o.side) || !['market', 'limit', 'stop'].includes(o.type)) return 'Choose a side and an order type.';
    if (!finite(o.qty) || o.qty <= 0) return 'Enter a quantity above zero.';
    if (!['stock','etf','crypto'].includes(o.kind)) return 'Choose a supported practice market.';
    if (!Number.isSafeInteger(Math.round(o.qty * (o.kind === 'crypto' ? 1e8 : 1)))) return 'Quantity exceeds the precision of this simulator.';
    if (o.kind === 'crypto' && units(o.qty) !== o.qty) return 'Use at most eight decimal places for crypto.';
    if (o.kind !== 'crypto' && !Number.isInteger(o.qty)) return 'Stocks and funds trade in whole shares here.';
    if (o.type !== 'market' && !(finite(o.trigger) && o.trigger > 0)) return `Enter a ${o.type} price above zero.`;
    if (!finite(price) || price <= 0) return 'There is no price for this market right now.';
    if (o.qty * (o.type === 'market' ? price : o.trigger) < .01) return 'The order must be worth at least one cent.';
    if (o.side === 'sell') { const free = units((a.positions[o.key]?.qty || 0) - (o.type === 'market' ? 0 : a.orders.filter(x => x.key === o.key && x.side === 'sell' && x.type === o.type).reduce((s, x) => s + x.qty, 0))); if (o.qty > free) return free > 0 ? `You can sell up to ${free}.` : 'You can only sell what you hold. Short selling is not part of this simulator.'; }
    if (o.side === 'buy' && estimate(a, o, price).amount > a.cash) return 'Not enough cash for this order.';
    if (o.type === 'stop' && (o.side === 'sell' ? o.trigger >= price : o.trigger <= price)) return `A stop to ${o.side} must be ${o.side === 'sell' ? 'below' : 'above'} the current price.`;
    const executable = execution(a, o.side, price);
    if (o.type === 'limit' && (o.side === 'buy' ? o.trigger >= executable : o.trigger <= executable)) return `A limit to ${o.side} would fill at once at this price. Use a market order, or set the limit ${o.side === 'buy' ? 'below' : 'above'} the simulated execution price.`;
    return null;
  }
  function fill(a, o, price, now) {
    const {amount, fee} = cost(a, o.side, o.qty, price), pos = a.positions[o.key];
    if (!finite(amount) || amount <= 0) return 'Cancelled: invalid fill amount.';
    if (o.side === 'buy') {
      if (amount > a.cash) return 'Cancelled: not enough cash when it triggered.';
      if (pos && !Number.isSafeInteger(Math.round((pos.qty + o.qty) * (o.kind === 'crypto' ? 1e8 : 1))))
        return 'Cancelled: the combined quantity exceeds the precision of this simulator.';
      a.cash = cents(a.cash - amount);
      a.positions[o.key] = pos ? {...pos, qty: units(pos.qty + o.qty), cost: cents(pos.cost + amount)} : {key: o.key, symbol: o.symbol, name: o.name, kind: o.kind, qty: units(o.qty), cost: amount, openedAt: now};
      a.positions[o.key].fees = cents((pos?.fees || 0) + fee);
    } else {
      if (!pos || o.qty > pos.qty) return 'Cancelled: the position was already sold.';
      const all = units(pos.qty - o.qty) === 0, basis = all ? pos.cost : cents(pos.cost * o.qty / pos.qty);
      const fees = pos.fees || 0, entryFee = all ? fees : cents(fees * o.qty / pos.qty);
      a.cash = cents(a.cash + amount);
      a.closed.push({id: 'P' + (a.closed.length + 1), symbol: o.symbol, name: o.name, qty: o.qty, openedAt: pos.openedAt, closedAt: now, entry: cents(basis - entryFee) / o.qty, exit: price, fees: cents(entryFee + fee), profit: cents(amount - basis), via: o.type});
      if (all) { delete a.positions[o.key]; a.orders = a.orders.filter(x => !(x.key === o.key && x.side === 'sell')); } else a.positions[o.key] = {...pos, qty: units(pos.qty - o.qty), cost: cents(pos.cost - basis), fees: cents(fees - entryFee)};
    }
    a.fills.push({at: now, symbol: o.symbol, side: o.side, type: o.type, qty: o.qty, price, amount, fee}); return null;
  }
  function place(account, order, price, now, asOf, calendar) {
    const error = check(account, order, price) || sessionError(account, order.kind, now, asOf, calendar);
    if (error) return {account, error};
    const a = copy(account), o = {...order, id: 'O' + (++a.seq), placedAt: now};
    if (o.type === 'market') { const problem = fill(a, o, execution(a, o.side, price), now); return problem ? {account, error: problem} : {account: achieve(a), filled: true}; }
    a.orders.push(o); return {account: achieve(a), filled: false};
  }
  const hit = (o, p) => o.type === 'limit' ? (o.side === 'buy' ? p <= o.trigger : p >= o.trigger) : (o.side === 'buy' ? p >= o.trigger : p <= o.trigger);
  // quotes: {key: {price, asOf}} with asOf in ms.
  function update(account, quotes, now, calendar) {
    const a = copy(account), events = [];
    for (const o of [...a.orders]) {
      const q = quotes[o.key];
      if (!q || !finite(q.price) || q.price <= 0 || !(q.asOf > o.placedAt && q.asOf <= now) || !a.orders.some(x => x.id === o.id)) continue;
      const price = execution(a, o.side, q.price);
      if (!hit(o, o.type === 'limit' ? price : q.price) || sessionError(a, o.kind, now, q.asOf, calendar)) continue;
      a.orders = a.orders.filter(x => x.id !== o.id);
      const problem = fill(a, o, price, now); events.push(problem ? `${o.symbol}: ${problem}` : `${o.symbol}: ${o.type} order to ${o.side} ${o.qty} filled at ${Number(price.toPrecision(10))}.`);
    }
    return {account: achieve(a), events};
  }
  const cancel = (account, id) => { const a = copy(account); a.orders = a.orders.filter(o => o.id !== id); return a; };
  function summary(a, quotes) {
    let value = a.cash, missing = 0;
    const positions = Object.values(a.positions).map(p => {
      const price = quotes[p.key]?.price;
      const mark = finite(price) && price > 0 ? cents(p.qty * price) : null;
      if (mark === null) missing++;
      value += mark ?? p.cost;
      return {...p, avg: p.cost / p.qty, price: mark === null ? null : price, value: mark,
        profit: mark === null ? null : cents(mark - p.cost),
        protected: a.orders.some(o => o.key === p.key && o.side === 'sell' && o.type === 'stop')};
    });
    const wins = a.closed.filter(t => t.profit > 0).length;
    return {value: cents(value), profit: cents(value - rules(a).initial), cash: a.cash, positions, missing, trades: a.closed.length, winRate: a.closed.length ? wins / a.closed.length * 100 : null, realized: cents(a.closed.reduce((s, t) => s + t.profit, 0))};
  }
  // Trade-by-trade realized series. No attempt to infer unobserved marks between sales.
  function performance(a) {
    let balance = rules(a).initial, peak = balance, trough = balance, drawdown = 0;
    const curve = [balance];
    for (const trade of a.closed) {
      balance = cents(balance + trade.profit);
      curve.push(balance);
      peak = Math.max(peak, balance);
      trough = Math.min(trough, balance);
      drawdown = Math.max(drawdown, 100 * (peak - balance) / peak);
    }
    return {curve, peak, trough, drawdown, fees: cents(a.fills.reduce((sum, f) => sum + (f.fee || 0), 0))};
  }
  function allocation(s) {
    if (s.missing || !(s.value > 0)) return null;
    const amounts = {Cash:s.cash, Stocks:0, ETFs:0, Crypto:0};
    for (const p of s.positions) {
      const group = {stock:'Stocks', etf:'ETFs', crypto:'Crypto'}[p.kind];
      if (!group || !finite(p.value)) return null;
      amounts[group] = cents(amounts[group] + p.value);
    }
    return Object.entries(amounts).map(([name, value]) => ({name, value, weight:100 * value / s.value}));
  }
  const CHALLENGES = [
    ['first', 'Place your first trade', a => a.fills.length > 0],
    ['stop', 'Protect a position with a stop-loss', a => a.orders.some(o => o.type === 'stop' && o.side === 'sell') || a.fills.some(f => f.type === 'stop' && f.side === 'sell')],
    ['limit', 'Use a limit order', a => a.orders.some(o => o.type === 'limit') || a.fills.some(f => f.type === 'limit')],
    ['spread', 'Hold three different markets at once', a => Object.keys(a.positions).length >= 3],
    ['small', 'Close a loss smaller than 1% of starting cash', a => a.closed.some(t => t.profit < 0 && t.profit > -rules(a).initial * .01)],
    ['ten', 'Complete ten trades', a => a.closed.length >= 10]];
  // A finished challenge stays finished, even after the order or position behind it is gone.
  const achieve = a => { a.done = CHALLENGES.filter(c => a.done?.includes(c[0]) || c[2](a)).map(c => c[0]); return a; };
  // Column names match the CSV import in the FYNX Journal.
  const time = ms => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
  // The Journal adds signed commissions to gross P&L. Scope new position IDs
  // to each reset while retaining the import keys of existing portfolios.
  const journalRows = a => [['Position', 'Symbol', 'Type', 'Volume', 'Open Time', 'Close Time', 'Open Price', 'Close Price', 'Commission', 'Swap', 'Profit'],
    ...a.closed.map(t => ['PAPER-' + (a.rules ? a.startedAt + '-' : '') + t.id, t.symbol, 'buy', t.qty, time(t.openedAt), time(t.closedAt), Number(t.entry.toFixed(8)), t.exit, -(t.fees || 0), 0, cents(t.profit + (t.fees || 0)).toFixed(2)])];
  return {START, create, valid, rules, validRules, estimate, buyingPower, sessionError, check, place, update, cancel, summary, allocation, performance, CHALLENGES, journalRows};
});
