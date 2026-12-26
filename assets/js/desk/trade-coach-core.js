/* Trade Coach calculations: which habits line up with lost money in a list of closed trades.
 * Every group is counted from the trades supplied. Groups overlap, so their costs must not be added together. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxTradeCoach = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const MIN = 5, STRONG = 20, DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const ms = v => { if (!v) return null; const t = v instanceof Date ? v.getTime() : typeof v === 'number' ? v : Date.parse(v); return Number.isFinite(t) ? t : null; };
  const weekday = t => /^\d{4}-\d\d-\d\d/.test(t.date || '') ? new Date(t.date.slice(0, 10) + 'T12:00:00Z').getUTCDay() : null;
  const sum = list => list.reduce((a, t) => a + t.pl, 0);
  function stats(list) {
    const n = list.length, won = list.filter(t => t.pl > 0), lost = list.filter(t => t.pl < 0), gain = sum(won), loss = -sum(lost);
    return {n, net: gain - loss, avg: n ? (gain - loss) / n : 0, winRate: n ? won.length / n : 0, avgWin: won.length ? gain / won.length : 0, avgLoss: lost.length ? loss / lost.length : 0, factor: loss > 0 ? gain / loss : null};
  }
  function prepare(raw) {
    const rows = (Array.isArray(raw) ? raw : []).filter(t => t && t.pl !== null && t.pl !== '' && Number.isFinite(Number(t.pl))).map(t => {
      const open = ms(t.openTime), close = ms(t.closeTime), date = String(t.date || (close ? new Date(close).toISOString() : '')).slice(0, 10);
      return {pl: Number(t.pl), open, close, date, symbol: String(t.symbol || '').toUpperCase().trim(), session: String(t.session || '').trim(), volume: Number(t.volume) > 0 ? Number(t.volume) : null, stop: Number(t.sl) > 0, sort: close ?? ms(date + 'T12:00:00Z') ?? 0};
    }).filter(t => t.date);
    rows.sort((a, b) => a.sort - b.sort);
    // For each trade, the results already known at the moment it was opened.
    const timed = rows.filter(t => t.open != null && t.close != null && t.close >= t.open), closed = [...timed].sort((a, b) => a.close - b.close), perDay = new Map(); let c = 0;
    for (const t of [...timed].sort((a, b) => a.open - b.open)) {
      while (c < closed.length && closed[c].close <= t.open && closed[c] !== t) c++;
      const last = closed[c - 1], before = closed[c - 2], day = new Date(t.open).toISOString().slice(0, 10), sameDay = x => x && new Date(x.close).toISOString().slice(0, 10) === day;
      t.last = last || null; t.after2 = !!(sameDay(last) && sameDay(before) && last.pl < 0 && before.pl < 0);
      t.quick = !!(last && last.pl < 0 && t.open - last.close <= 15 * 60000);
      t.bigger = !!(last && last.pl < 0 && t.volume && last.volume && last.symbol === t.symbol && t.volume > last.volume * 1.2);
      t.nth = (perDay.get(day) || 0) + 1; perDay.set(day, t.nth);
    }
    return rows;
  }
  function analyze(raw) {
    const trades = prepare(raw), all = stats(trades), leaks = [], dated = trades.filter(t => t.open != null && t.close != null).length;
    const byDay = DAYS.map((name, i) => ({name, ...stats(trades.filter(t => weekday(t) === i))})).filter(d => d.n);
    const out = {trades, all, leaks, byDay, timed: dated, min: MIN};
    if (trades.length < MIN * 2) return out;
    const add = (id, title, test, rule) => {
      const list = trades.filter(test); if (list.length < MIN || list.length === trades.length) return;
      const s = stats(list), rest = stats(trades.filter(t => !test(t)));
      if (s.net < 0 && s.avg < rest.avg) leaks.push({id, title, rule, ...s, cost: -s.net, rest, strong: s.n >= STRONG, test});
    };
    add('after2', 'Trades opened after 2 losses in a row', t => t.after2, 'Stop for the day after 2 losses in a row.');
    add('quick', 'Trades opened within 15 minutes of a loss', t => t.quick, 'Wait at least 15 minutes after a loss before the next trade.');
    add('bigger', 'Trades with a bigger size right after a loss', t => t.bigger, 'Keep the same size after a loss.');
    add('fourth', 'Your 4th and later trades in a day', t => t.nth >= 4, 'Take no more than 3 trades a day.');
    if (trades.some(t => t.stop)) add('nostop', 'Trades without a stop loss', t => !t.stop, 'Place a stop on every trade when you open it.');
    byDay.forEach(d => { const i = DAYS.indexOf(d.name); add('day-' + i, `${d.name} trades`, t => weekday(t) === i, `Skip ${d.name}s, or trade half size on them.`); });
    for (const s of new Set(trades.map(t => t.symbol).filter(Boolean))) add('sym-' + s, `${s} trades`, t => t.symbol === s, `Pause ${s}, or trade it at half size.`);
    for (const s of new Set(trades.map(t => t.session).filter(Boolean))) add('ses-' + s, `Trades in the ${s} session`, t => t.session === s, `Stay out of the ${s} session.`);
    leaks.sort((a, b) => b.cost - a.cost);
    return out;
  }
  /* Running total with every trade, and with one group left out. */
  function curves(trades, test) { let a = 0, b = 0; return trades.map(t => { a += t.pl; if (!test || !test(t)) b += t.pl; return {date: t.date, actual: a, without: b}; }); }
  /* A made-up journal so visitors can see the page work. Fixed seed: always the same 90 trades. */
  function sample() {
    let seed = 808; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const out = [], markets = ['EURUSD', 'XAUUSD', 'GBPUSD'], day = Date.UTC(2026, 8, 7); let row = 0;
    for (let d = 0; out.length < 90; d++) {
      const date = new Date(day + d * 86400000), w = date.getUTCDay(); if (w === 0 || w === 6) continue;
      let hour = 7 + Math.floor(rnd() * 3), losses = 0; const count = 1 + Math.floor(rnd() * 3) + (rnd() < 0.3 ? 2 : 0);
      for (let k = 0; k < count && out.length < 90; k++) {
        const tilt = losses >= 2, win = rnd() < (tilt ? 0.24 : w === 5 ? 0.42 : 0.56), pl = Math.round((win ? 55 + rnd() * 95 : -(45 + rnd() * 50)) * (tilt && !win ? 1.4 : 1) * 100) / 100;
        const open = new Date(+date + hour * 3600000 + Math.floor(rnd() * 40) * 60000), close = new Date(+open + (15 + Math.floor(rnd() * 60)) * 60000), h = open.getUTCHours();
        out.push({id: 'sample-' + ++row, symbol: markets[Math.floor(rnd() * 3)], date: date.toISOString().slice(0, 10), openTime: open.toISOString(), closeTime: close.toISOString(), session: h < 12 ? 'London' : h < 16 ? 'Overlap' : 'New York', side: rnd() < 0.5 ? 'buy' : 'sell', volume: tilt ? 0.8 : 0.5, sl: '1', pl});
        losses = pl < 0 ? losses + 1 : 0; hour += 2;
      }
    }
    return out;
  }
  return {MIN, STRONG, analyze, curves, sample, stats};
});
