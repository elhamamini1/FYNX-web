/* /markets/crypto-sectors and /markets/crypto-what-if, from the 500 largest coins in terminal-data/scanner.json (CoinGecko). */
(function () {
  'use strict';
  const U = window.FynxSignalsUI; if (!U) return;
  const {S, D, el, finite} = U, page = U.host.dataset.signals, coinPrice = v => !finite(v) ? '—' : v >= 1 ? '$' + D.num(v, 2) : '$' + v.toLocaleString('en-US', {maximumSignificantDigits: 4, maximumFractionDigits: 12});

  function sectorsPage() {
    const PERIODS = [['change1h', '1 hour'], ['change24h', '24 hours'], ['change7d', '7 days']], order = {key: 'cap', dir: -1}, inside = {key: 'marketCap', dir: -1, limit: 25, step: 50}; let info, mood, period = 'change24h', sector = 'l1', query = '';
    // Bitcoin alone would fill the map, so the map compares sectors and the tiles above give Bitcoin's share.
    function map() {
      const tile = info.rows.filter(r => r.id !== 'stable').map(r => ({...r, value: r.id === 'l1' ? r.cap - (info.bitcoin?.marketCap || 0) : r.cap})).sort((a, b) => b.value - a.value), full = period === 'change1h' ? 1 : period === 'change24h' ? 5 : 12;
      const short = {ai: 'AI', depin: 'DePIN', defi: 'DeFi', rwa: 'Real assets', l1: 'Layer 1', l2: 'Layer 2', meme: 'Memes', solana: 'Solana'}, color = v => !finite(v) || Math.abs(v) < full * .02 ? '#5b6663' : v > 0 ? ['#2c7a5d', '#0c6b4b', '#075a3d'][Math.min(2, Math.floor(v / full * 3))] : ['#a04a52', '#a5323f', '#8f2230'][Math.min(2, Math.floor(-v / full * 3))];
      return el('div', {class: 'md-map sg-map', role: 'group', 'aria-label': 'Sector map'}, S.treemap(tile.map(t => ({...t, value: Math.sqrt(t.value)})), 260, 100).map(t => el('button', {type: 'button', style: `left:${t.x / 2.6}%;top:${t.y}%;width:${t.w / 2.6}%;height:${t.h}%;background:${color(t[period])}`, title: `${t.label}: ${U.usd(t.cap)}, ${U.signed(t[period])}`, onclick: () => { sector = t.id; members(true); }}, el('b', null, short[t.id] || t.label), el('small', null, U.signed(t[period])))));
    }
    function overview() {
      const share = c => c ? (c.marketCap / info.total * 100).toFixed(1) + '%' : '—';
      U.$('sg-top').replaceChildren(U.stats([['Covered value', U.usd(info.total, 2), '500 largest coins'], ['Bitcoin share', share(info.bitcoin), 'of covered value'], ['Ether share', share(info.ethereum), 'of covered value'], ['Stablecoins', (info.stableCap / info.total * 100).toFixed(1) + '%', U.usd(info.stableCap)], ['Rising in 24 hours', info.market.up == null ? '—' : info.market.up.toFixed(0) + '%', 'of coins, without stablecoins'], mood?.fng ? ['Fear and greed', String(mood.fng.score), mood.fng.label] : null, mood?.season ? ['Altcoin season', mood.season.value.toFixed(0) + ' of 100', mood.season.value >= 75 ? 'Altcoins lead' : mood.season.value <= 25 ? 'Bitcoin leads' : 'Neither leads'] : null]));
    }
    function board() {
      const col = ([key, label]) => ({key, label, num: true, sort: r => r[key], cell: r => U.change(r[key])});
      U.$('sg-board').replaceChildren(U.tabs('Map period', PERIODS, period, k => { period = k; board(); }), map(), el('p', {class: 'md-meta'}, 'Bigger tiles are bigger sectors. Sizes are softened so that small sectors stay readable, and Bitcoin is left out of its tile. The numbers in the table are exact.'),
        U.table('Crypto sectors', [{key: 'label', label: 'Sector', first: 1, sort: r => r.label, cell: r => [el('button', {type: 'button', class: 'md-ticker', onclick: () => { sector = r.id; members(true); }}, r.label), el('small', null, r.coins + ' coins')]}, {key: 'cap', label: 'Value', num: true, sort: r => r.cap, cell: r => U.usd(r.cap)}, ...PERIODS.map(col), {key: 'up', label: 'Rising (24h)', num: true, sort: r => r.up, cell: r => finite(r.up) ? r.up.toFixed(0) + '%' : '—'}, {key: 'volume', label: 'Traded (24h)', num: true, sort: r => r.volume, cell: r => U.usd(r.volume)}, {key: 'lead', label: 'Largest', cell: r => r.largest ? `${r.largest.symbol} · ${(r.largest.marketCap / r.cap * 100).toFixed(0)}%` : '—'}, {key: 'best', label: 'Best (24h)', cell: r => r.leader ? [r.leader.symbol + ' ', U.change(r.leader.change24h, 1)] : '—'}], info.rows, order, board));
    }
    function members(jump) {
      const r = info.rows.find(x => x.id === sector) || info.rows[0], q = query.toLowerCase(), list = r.members.filter(c => !q || (c.name + ' ' + c.symbol).toLowerCase().includes(q)); U.$('sg-members-title').textContent = r.label;
      U.$('sg-members').replaceChildren(list.length ? U.table('Coins in this sector', [{key: 'name', label: 'Coin', first: 1, sort: c => c.name.toLowerCase(), cell: c => [el('b', null, c.name), el('small', null, `${c.symbol} · no. ${c.rank}`)]}, {key: 'price', label: 'Price', num: true, sort: c => c.price, cell: c => coinPrice(c.price)}, ...PERIODS.map(([key, label]) => ({key, label, num: true, sort: c => c[key], cell: c => U.change(c[key])})), {key: 'marketCap', label: 'Value', num: true, sort: c => c.marketCap, cell: c => U.usd(c.marketCap)}, {key: 'fromATH', label: 'From its high', num: true, sort: c => c.fromATH, cell: c => U.signed(c.fromATH, c.fromATH < -99 ? 1 : 0)}, {key: 'what', label: '', cell: c => el('a', {href: '/markets/crypto-what-if?coin=' + encodeURIComponent(c.id)}, 'What if?')}], list, inside, () => members()) : el('p', {class: 'md-empty', role: 'status'}, 'No coin in this sector matches.')); const s = U.host.querySelector('#sg-members-pick select'); if (s) s.value = r.id; if (jump) U.$('sg-members-title').scrollIntoView({block: 'start'});
    }
    U.boot(async () => {
      const [a, b] = await Promise.allSettled([U.snapshot('scanner.json'), U.snapshot('sentiment.json')]); if (a.status !== 'fulfilled') throw a.reason; const list = S.coins(a.value.crypto); if (!list.length) throw new Error('empty'); info = S.sectors(list); mood = b.status === 'fulfilled' ? b.value.crypto : null; U.stamp(a.value.crypto.asOf || a.value.generatedAt);
      if (!U.$('sg-board')) U.show(el('div', {id: 'sg-top'}), U.section('Sectors', 'Changes are weighted by value: large coins count more. A coin can belong to several sectors, so the sectors add up to more than the market.', el('div', {id: 'sg-board'})), el('section', {class: 'sg-section'}, el('h2', {id: 'sg-members-title', tabindex: '-1'}), el('div', {class: 'md-tools sg-bar'}, el('div', {id: 'sg-members-pick', class: 'sg-pick'}, U.select('Sector', info.rows.map(r => [r.id, r.label]), sector, v => { sector = v; inside.limit = 25; members(); })), U.search('Find a coin', 'Name or symbol', v => { query = v; members(); })), el('div', {id: 'sg-members'})), el('p', {class: 'md-meta'}, 'Prices and values from CoinGecko. Sector tags follow CoinGecko’s categories. Stablecoins are kept out of every other sector.'));
      overview(); board(); members();
    });
  }

  function whatIfPage() {
    let list, coin = 'ethereum', target = 'bitcoin', amount = '1', own = '';
    const label = c => `${c.name} (${c.symbol})`, find = id => list.find(c => c.id === id);
    const big = m => m >= 100 ? D.num(m, 0) : D.num(m, 2), number = s => { const t = String(s).replace(/,/g, '').trim(); return /^\d*\.?\d+$|^\d+\.$/.test(t) ? Number(t) : NaN; };
    function draw() {
      const a = find(coin), b = find(target), cap = target === 'own' ? number(own) * 1e9 : b?.marketCap, n = number(amount), out = U.$('sg-result'), r = S.whatIf(a, cap, n);
      if (!r) { out.replaceChildren(el('p', {class: 'md-empty', role: 'status'}, target === 'own' ? 'Enter a market value above zero, in billions of dollars.' : 'Choose two coins.')); return; }
      const high = finite(a.fromATH) && a.fromATH > -100 ? a.price / (1 + a.fromATH / 100) : null, need = high ? a.marketCap * high / a.price : null, passed = need ? list.filter(c => c.id !== a.id && c.marketCap > a.marketCap && c.marketCap < need).length : 0;
      out.replaceChildren(el('div', {class: 'md-panel sg-answer'}, el('p', null, `${label(a)} with ${target === 'own' ? 'a market value of ' + U.usd(cap) : 'the market value of ' + label(b)}`), el('strong', null, coinPrice(r.price)), el('p', {class: r.multiple >= 1 ? 'md-up' : 'md-down'}, `${big(r.multiple)}× today’s price of ${coinPrice(a.price)}`), finite(n) && n >= 0 ? el('p', null, `${D.num(n, n % 1 ? 4 : 0)} ${a.symbol} would go from ${D.money(r.holding)} to ${D.money(r.value)}.`) : el('p', {class: 'md-warn'}, 'Enter the amount as a number to see what a holding would be worth.')),
        U.section('What that would take', null, el('ul', {class: 'sg-list'}, el('li', null, `${U.usd(Math.abs(cap - a.marketCap), 2)} ${cap >= a.marketCap ? 'more' : 'less'} in market value than today, with the same number of coins.`), high ? el('li', null, `Its record price was about ${coinPrice(high)}. Getting back there takes ${U.usd(need, 2)} of market value${passed ? `, past ${passed} larger ${passed === 1 ? 'coin' : 'coins'}` : ''}.`) : null, el('li', null, `The sum uses ${D.compact(r.supply, 2)} coins in circulation. New coins would lower the price at the same market value.`))),
        U.section(`${a.name} at other sizes`, null, U.table('Price at other market values', [{label: 'With the value of', cell: x => el('span', null, x.name, el('small', null, U.usd(x.marketCap)))}, {label: a.symbol + ' price', num: true, cell: x => coinPrice(S.whatIf(a, x.marketCap).price)}, {label: 'Against today', num: true, cell: x => big(x.marketCap / a.marketCap) + '×'}], list.filter(c => c.id !== a.id && !c.categories?.includes('stable')).slice(0, 12))),
        el('p', {class: 'md-meta'}, 'This is arithmetic, not a forecast. Market value is price times coins in circulation, not money that could be taken out. Prices and values from CoinGecko.'));
    }
    U.boot(async () => {
      const s = await U.snapshot('scanner.json'); list = S.coins(s.crypto).sort((a, b) => b.marketCap - a.marketCap); if (!list.length) throw new Error('empty'); U.stamp(s.crypto.asOf || s.generatedAt);
      if (!U.$('sg-result')) {
        const want = U.param('coin'); if (want && find(want)) coin = want; if (coin === target) target = 'ethereum'; const options = list.map(c => [c.id, label(c)]);
        const pickCoin = U.select('Coin', options, coin, v => { coin = v; draw(); }), pickTarget = U.select('With the market value of', [...options.slice(0, 200), ['own', 'A value I enter']], target, v => { target = v; ownField.hidden = v !== 'own'; draw(); });
        const ownField = el('label', {hidden: true}, el('span', null, 'Market value, billions of dollars'), el('input', {type: 'text', inputmode: 'decimal', autocomplete: 'off', maxlength: '12', placeholder: '1000', oninput: e => { own = e.target.value; draw(); }}));
        const swap = el('button', {type: 'button', onclick: () => { if (target === 'own') return; [coin, target] = [target, coin]; pickCoin.querySelector('select').value = coin; const t = pickTarget.querySelector('select'); if (![...t.options].some(o => o.value === target)) t.append(el('option', {value: target}, label(find(target)))); t.value = target; draw(); }}, 'Swap');
        U.show(el('div', {class: 'md-tools sg-bar sg-form'}, pickCoin, pickTarget, ownField, el('label', null, el('span', null, 'Amount you hold'), el('input', {type: 'text', inputmode: 'decimal', autocomplete: 'off', maxlength: '18', value: amount, oninput: e => { amount = e.target.value; draw(); }})), swap), el('div', {id: 'sg-result', 'aria-live': 'polite'}));
      } draw();
    });
  }
  if (page === 'crypto-what-if') whatIfPage(); else sectorsPage();
})();
