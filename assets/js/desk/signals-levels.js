/* /markets/technical-levels: price zones where several methods agree, and how often a move that size has happened within a week. */
(function () {
  'use strict';
  const U = window.FynxSignalsUI; if (!U) return;
  const {S, D, el, finite} = U; let quotes, symbol = '^GSPC';
  const list = z => [...new Set(z.items.map(i => i.label))].join(', ');
  const word = s => s >= 6 ? 'Strong' : s >= 3 ? 'Medium' : 'Light';
  function row(z, q, up) {
    const wide = (z.high - z.low) / z.price > .0004;
    return el('li', {class: 'sg-zonerow ' + (up ? 'up' : 'down')}, el('div', null, el('strong', null, wide ? `${U.price(z.low, q.group)} – ${U.price(z.high, q.group)}` : U.price(z.price, q.group)), el('small', null, `${U.signed(z.distance)} · ${z.days < .1 ? 'under a tenth of a' : z.days.toFixed(1)} typical day${z.days >= .95 && z.days < 1.05 || z.days < .1 ? '' : 's'}`)),
      el('div', null, el('span', {class: 'sg-strength'}, el('i', {'aria-hidden': 'true'}, el('b', {style: `width:${Math.min(100, z.strength / 9 * 100).toFixed(0)}%`})), word(z.strength)), el('small', null, list(z))), el('div', {class: 'sg-reach'}, el('strong', null, !finite(z.reach) ? '—' : z.reach < 1 ? 'Under 1%' : z.reach.toFixed(0) + '%'), el('small', null, 'reached in a week')));
  }
  function draw() {
    const q = quotes[symbol], h = (q.history || []).filter(r => finite(r[1]) && r[1] > 0), L = S.levels(h.map(r => r[1]), q), out = U.$('sg-body');
    if (!L) { out.replaceChildren(el('p', {class: 'md-empty', role: 'status'}, 'There is not enough price history for ' + q.name + '.')); return; }
    const close = a => a.filter((z, i) => i < 2 || z.days <= 8).slice(0, 6), above = close(L.above), below = close(L.below), best = a => a.filter(z => z.days <= 5).sort((x, y) => y.strength - x.strength)[0], up = best(above), down = best(below), tail = h.slice(-120), seen = tail.map(r => r[1]), lo = Math.min(...seen, L.price), hi = Math.max(...seen, L.price), pad = (hi - lo) * .06;
    out.replaceChildren(
      U.stats([['Price', U.price(L.price, q.group), U.signed(q.changePercent) + ' on the day', U.tone(q.changePercent)], ['Strongest above', up ? U.price(up.price, q.group) : '—', up ? U.signed(up.distance) + ' away' : 'None within five typical days'], ['Strongest below', down ? U.price(down.price, q.group) : '—', down ? U.signed(down.distance) + ' away' : 'None within five typical days'], ['A typical day', '±' + L.typical.toFixed(2) + '%', 'Average move over 60 sessions']]),
      el('div', {class: 'sg-pair wide'}, el('div', null, el('h3', null, 'Zones around the price'), el('ol', {class: 'sg-zones'}, [...above].reverse().map(z => row(z, q, true)), el('li', {class: 'sg-pricerow'}, el('strong', null, U.price(L.price, q.group)), el('span', null, 'Price now')), below.map(z => row(z, q, false)))),
        el('div', null, el('h3', null, 'The last 120 sessions'), U.chart({title: q.name + ' with its nearest zones', height: 420, labels: tail.map(r => U.date(r[0])), fmt: v => U.price(v, q.group), axis: v => v >= 10000 ? D.compact(v, 1) : v.toLocaleString('en-US', {maximumSignificantDigits: 5}), lines: [{name: q.name, color: U.PALETTE[0], values: seen}], bands: [...above, ...below].filter(z => z.price > lo - pad && z.price < hi + pad).map(z => ({low: z.low, high: z.high, up: z.price > L.price, strong: Math.min(1, z.strength / 8)}))}), el('p', {class: 'sg-note'}, 'Darker bands have more methods behind them. Red is above the price and green is below. Bands outside the chart are listed but not drawn.'))),
      el('p', {class: 'md-meta'}, `Yahoo Finance delayed quotes, ${D.stamp(q.asOf)}. “Reached in a week” is the share of the past year’s days after which the closing price moved at least that far, that way, within five sessions. It describes past moves and ignores the zone itself.`),
      el('div', {class: 'md-tools sg-bar'}, el('a', {href: '/markets/technical-ratings?symbol=' + encodeURIComponent(symbol)}, 'See its technical rating'), el('a', {href: '/terminal?sym=' + encodeURIComponent(symbol)}, 'Open in Terminal'), U.save('fynx-levels.csv', () => [['Side', 'Low', 'High', 'Distance %', 'Strength', 'Reached within 5 sessions %', 'Methods'], ...L.above.map(z => ['Above', z.low, z.high, z.distance.toFixed(2), z.strength, z.reach?.toFixed(0), list(z)]), ...L.below.map(z => ['Below', z.low, z.high, z.distance.toFixed(2), z.strength, z.reach?.toFixed(0), list(z)])])));
  }
  U.boot(async () => {
    const m = await U.snapshot('markets.json'); if (!m.quotes) throw new Error('empty'); quotes = m.quotes; U.stamp(m.generatedAt);
    if (!U.$('sg-body')) { const want = U.param('symbol'); if (want && quotes[want]) symbol = want; if (!quotes[symbol]) symbol = Object.keys(quotes)[0]; const groups = {}; for (const q of Object.values(quotes)) (groups[q.group] ||= []).push([q.symbol, q.name]); const first = ['Americas', 'FX majors', 'Metals', 'Energy', 'Crypto', 'Stocks'], sorted = Object.fromEntries([...first.filter(g => groups[g]), ...Object.keys(groups).filter(g => !first.includes(g))].map(g => [g, groups[g]])); U.show(el('div', {class: 'md-tools sg-bar'}, U.select('Market', sorted, symbol, v => { symbol = v; draw(); })), el('div', {id: 'sg-body'})); }
    draw();
  });
})();
