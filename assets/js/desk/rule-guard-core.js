/* Rule Guard calculations: how much an account can still lose before a loss limit is reached.
 * Pure functions, no DOM, no network. Firms treat equity at or below the floor as a breach, so the floor itself counts as reached. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxRuleGuard = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const EPS = 1e-9;
  /* Loss for one lot when the stop is hit = stop distance x value of one unit of distance. Common contract sizes. */
  const MARKETS = {
    fx: {label: 'Forex pair quoted in USD (EUR/USD, GBP/USD)', unit: 'pips', perUnit: 10, stop: 20},
    gold: {label: 'Gold (100 oz per lot)', unit: 'dollars', perUnit: 100, stop: 8},
    index: {label: 'Index CFD ($1 per point)', unit: 'points', perUnit: 1, stop: 50},
    custom: {label: 'Another market', unit: 'points', perUnit: 1, stop: 10}
  };
  const LIMITS = {size: [1, 1e9], dayStart: [0, 1e9], equity: [0, 1e9], peak: [0, 1e9], dailyPct: [0.1, 100], maxPct: [0.1, 100], targetPct: [0, 1000], riskPct: [0.01, 100], stop: [0.0001, 1e6], perUnit: [0.0001, 1e6], reservePct: [0, 95], reward: [0.1, 50]};
  function validate(input) {
    const bad = [];
    for (const [k, [lo, hi]] of Object.entries(LIMITS)) {
      if (k === 'peak' && !input.trailing) continue;
      const v = input[k]; if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) bad.push(k);
    }
    if (!bad.length && input.trailing && input.peak < Math.max(input.size, input.equity) - EPS) bad.push('peak');
    return bad;
  }
  function evaluate(input) {
    const invalid = validate(input); if (invalid.length) return {invalid};
    const {size, dayStart, equity, dailyPct, maxPct, trailing, peak, targetPct, riskPct, stop, perUnit, reservePct, reward} = input;
    const dailyLimit = size * dailyPct / 100, maxLimit = size * maxPct / 100;
    const dayFloor = dayStart - dailyLimit, maxFloor = (trailing ? peak : size) - maxLimit;
    const roomDay = Math.max(0, equity - dayFloor), roomMax = Math.max(0, equity - maxFloor), room = Math.min(roomDay, roomMax);
    const binding = roomMax < roomDay - EPS ? 'max' : 'day', used = (r, limit) => Math.min(1, Math.max(0, 1 - r / limit));
    const usedDay = used(roomDay, dailyLimit), usedMax = used(roomMax, maxLimit);
    const risk = size * riskPct / 100, lossPerLot = stop * perUnit;
    // Losing trades that still leave equity above the nearest floor.
    const losses = room > EPS ? Math.max(0, Math.ceil(room / risk - EPS) - 1) : 0;
    const allowed = Math.min(risk, room * (1 - reservePct / 100)), lots = Math.floor(allowed / lossPerLot * 100 + 1e-7) / 100;
    const target = size * (1 + targetPct / 100), toTarget = Math.max(0, target - equity);
    const status = room <= EPS ? 'reached' : losses < 1 ? 'stop' : Math.max(usedDay, usedMax) >= 0.5 ? 'careful' : 'ok';
    return {invalid: [], dailyLimit, maxLimit, dayFloor, maxFloor, roomDay, roomMax, room, binding, usedDay, usedMax, risk, lossPerLot, losses, allowed, lots, lotLoss: lots * lossPerLot,
      target, toTarget, wins: toTarget > EPS ? Math.ceil(toTarget / (risk * reward) - EPS) : 0, afterLoss: Math.max(0, room - risk), status, capped: allowed < risk - EPS};
  }
  /* "8%, then 5%" -> [8, 5]; "5% of starting balance, ..." -> [5] */
  const percents = text => [...String(text || '').matchAll(/(\d+(?:\.\d+)?)%/g)].map(m => Number(m[1]));
  return {MARKETS, LIMITS, evaluate, validate, percents};
});
