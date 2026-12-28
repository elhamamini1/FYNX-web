(function () {
  'use strict';
  const D = window.FynxDesk, S = window.FynxSessions, {el, $} = D, clock = $('#night-clock'), week = $('#night-week'), movers = $('#night-movers');
  if (!clock) return;
  const span = m => m >= 1440 ? `${Math.floor(m / 1440)}d ${Math.floor(m % 1440 / 60)}h` : m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
  const hhmm = m => new Date(Date.UTC(2000, 0, 1, 0, m)).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit', timeZone: 'UTC'});
  const LIQ = {night: ['Thin', 'Expect wider spreads, fewer buyers and sellers, and sharper jumps.'], pre: ['Light', 'Spreads narrow as the open gets closer. Company news often lands here.'], regular: ['Deepest', 'Most trading happens now, and the official opening and closing prices are set.'], post: ['Light', 'Earnings reports can move prices a long way on few trades.'], closed: ['None', 'US exchanges are not matching stock orders.'], unknown: ['—', 'The calendar here covers December 6, 2026 to the end of 2028.']};
  function tick() {
    const n = S.now(Date.now());
    clock.replaceChildren(D.metrics([['US stock market now', S.LABEL[n.session], `${hhmm(n.minutes)} in New York`], ['Next', n.next ? S.LABEL[n.next] : '—', n.minutesLeft ? 'in ' + span(n.minutesLeft) : ''], ['Trading activity', LIQ[n.session][0], LIQ[n.session][1]], ['Trades now are dated', n.tradeDate ? D.day(n.tradeDate) : '—', n.session === 'night' ? 'Night trades count for the next trading day' : '']]));
    if (n.early) clock.append(el('p', {class: 'notice'}, 'Early close today: the regular session ends at 1:00 PM New York time.'));
  }
  function drawWeek() {
    const start = S.eastern(Date.now()), cls = {night: 'night', pre: 'extended', regular: 'regular', post: 'extended', closed: 'closed'};
    week.replaceChildren(...Array.from({length: 7}, (_, i) => S.addDays(start.date, i)).map((d, i) => {
      const parts = []; let from = 0; for (let m = 1; m <= 1440; m++) if (m === 1440 || S.sessionAt(d, m) !== S.sessionAt(d, from)) { parts.push([S.sessionAt(d, from), from, m]); from = m; }
      const words = parts.filter(p => p[0] !== 'closed').map(p => `${S.LABEL[p[0]]} ${hhmm(p[1])} to ${p[2] === 1440 ? 'midnight' : hhmm(p[2])}`).join(', ') || 'Closed all day';
      return el('div', null, el('div', {class: 'table-caption'}, el('h3', null, D.day(d))), el('div', {class: 'dk-session', role: 'img', 'aria-label': `${D.day(d)}: ${words}`}, Array.from({length: 24}, (_, h) => el('i', {class: cls[S.sessionAt(d, h * 60 + (h === 9 ? 30 : 0))] + (i === 0 && Math.floor(start.minutes / 60) === h ? ' now' : '')}))), el('p', {class: 'method-note', style: 'margin:0 0 10px'}, words));
    }));
  }
  async function loadMovers() {
    movers.replaceChildren(D.loading('Loading the latest movers…'));
    try {
      const d = await D.snapshot('terminal-data', 'movers.json');
      const t = (title, rows, foot, coin) => el('section', null, el('div', {class: 'table-caption'}, el('h3', null, title)), rows?.length ? D.table(title, [{label: 'Name', cell: r => el('span', null, r.symbol, el('small', null, r.name))}, {label: 'Price', num: true, cell: r => D.price(r.price)}, {label: coin ? '24 hours' : 'Last session', num: true, cell: r => D.pct(r.changePct), tone: r => D.tone(r.changePct)}], rows) : D.empty('Not available', 'The source returned no rows.'), el('p', {class: 'method-note'}, foot));
      const source = (name, iso, stale, hours) => {
        const age = Date.now() - Date.parse(iso);
        return name + ' · ' + D.stamp(iso) + (stale || !Number.isFinite(age) || age < -300000 || age > hours * 3600000 ? ' · Older snapshot.' : '.');
      };
      const crypto = source(d.sources?.crypto || 'CoinGecko',d.cryptoAsOf,d.stale || d.cryptoStale,2);
      const stocks = source(d.sources?.stocks || 'Nasdaq',d.stocksAsOf,d.stale || d.stocksStale,1.5);
      movers.replaceChildren(el('div', {class:'two-column'},
        t('Crypto movers',d.crypto,crypto + ' Change covers the 24 hours before collection.',true),
        t('Stocks to watch: biggest gains',d.gainers,stocks),
        t('Stocks to watch: biggest falls',d.losers,stocks)));
    } catch (_) { movers.replaceChildren(D.failed('The movers list', loadMovers)); }
  }
  tick(); drawWeek(); setInterval(() => { if (!document.hidden) tick(); }, 30000); loadMovers();
  const g = $('#gap-form');
  g.addEventListener('submit', e => { e.preventDefault(); const c = Number(g.elements.close.value), n = Number(g.elements.night.value), q = Number(g.elements.shares.value || 0), bid = Number(g.elements.bid.value), ask = Number(g.elements.ask.value), res = $('#gap-result');
    if (!(c > 0) || !(n > 0) || q < 0) { res.textContent = 'Enter the last regular close and the overnight price, both above zero.'; return; }
    const out = [`The overnight price is ${D.pct((n / c - 1) * 100)} from the regular close (${D.money(n - c)} a share).`]; if (q) out.push(`On ${D.num(q, 0)} shares that is ${D.money((n - c) * q)}.`);
    if (g.elements.bid.value || g.elements.ask.value) { if (!(bid > 0 && ask > bid)) out.push('The ask must be above the bid to measure the spread.'); else out.push(`The spread is ${D.num((ask - bid) / ((ask + bid) / 2) * 100, 2)}% of the price${q ? `, about ${D.money((ask - bid) * q)} to buy and sell straight back` : ''}.`); }
    res.textContent = out.join(' '); });
})();
