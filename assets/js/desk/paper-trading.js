(function () {
  'use strict';
  const D = window.FynxDesk, P = window.FynxPaper, {el, $, finite} = D, KEY = 'fynx.desk.paper.v1', form = $('#paper-form');
  if (!form) return;
  const status = $('#paper-status'), view = $('#paper-account'), pick = $('#paper-picks'), quoteBox = $('#paper-quote');
  const config = $('#paper-config'), reset = $('#paper-reset'), model = $('#paper-model'), size = $('#paper-size');
  let markets = new Map(), quotes = {}, chosen = null, persistent = true, priceStatus = 'Loading prices…';
  const compact = window.matchMedia('(max-width: 620px)');
  let account = P.create(Date.now());
  const say = t => { status.textContent = t; };
  const params = new URLSearchParams(location.search), panel = $('#paper-sync');
  const submit = form.querySelector('button[type=submit]');
  let session = null, revision = 0, epoch = 0, busy = false, blocked = true, loading = false, identityReady = false;
  const local = () => {const a = D.store.get(KEY,null);return P.valid(a) ? a : P.create(Date.now());};
  const lock = () => {
    form.inert = busy || blocked || loading;
    reset.inert = form.inert;
    submit.disabled = busy || blocked || loading || !markets.size;
    view.querySelectorAll('button').forEach(b => { if (b.textContent !== 'Download closed trades for the Journal') b.disabled = busy || blocked || loading; });
  };
  function settings() {
    const r = P.rules(account);
    for (const k of ['initial', 'spread', 'fee']) reset.elements[k].value = r[k];
    reset.elements.window.value = r.regular ? 'regular' : 'any';
    config.open = false;
    config.hidden = blocked;
    model.textContent = blocked ? '' : `Simulated · ${D.money(r.initial,0)} start · ${r.spread} bp spread · ${r.fee} bp fee per fill · ${r.regular ? 'regular US hours, crypto 24/7' : 'any hour'}`;
  }
  reset.addEventListener('submit', async event => {
    event.preventDefault();
    if (blocked || busy || loading) return;
    const fields = reset.elements;
    const r = {initial: fields.initial.valueAsNumber, spread: fields.spread.valueAsNumber, fee: fields.fee.valueAsNumber, regular: fields.window.value === 'regular'};
    if (!P.validRules(r)) return say('Check your starting cash and costs.');
    if (!confirm(`Start again with ${D.money(r.initial,0)}? This erases your practice trades ${session ? 'on all your devices.' : 'in this browser.'}`)) return;
    if (!await change(P.create(Date.now(), r), 'Practice account reset.')) return;
    settings();
    form.elements.qty.value = '';
    form.elements.trigger.value = '';
    estimate();
    status.focus();
  });
  function scope(message) {
    const list = [el('strong',null,message)];
    if (!session) {
      const target = '/paper-trading' + location.search;
      list.push(D.link('Sign in to sync', '/auth/login?returnTo='+encodeURIComponent(target)));
    } else list.push(el('button',{type:'button',class:'secondary',disabled:busy,onclick:()=>switchBook(session)},'Reload saved account'));
    list.push(D.link('FYNX Practice Trading','https://www.fynxfunded.com/trade/demo'), D.link('Replay game','/trade#games'));
    panel.replaceChildren(...list);
    lock();
  }
  async function switchBook(user) {
    identityReady = true;
    const id = ++epoch;
    session = user; revision = 0; busy = false; blocked = !!user;
    account = user ? P.create(Date.now()) : local();
    settings();
    form.elements.qty.value=''; form.elements.trigger.value=''; estimate();
    view.replaceChildren(); say(priceStatus);
    if (!user) { draw(); scope('Guest · this browser only'); if (!loading && markets.size) await checkOrders(); return; }
    scope('Checking saved paper portfolio…');
    try {
      const saved = await user.load();
      if (id !== epoch || !user.active()) return;
      if (saved && !P.valid(saved.account)) throw Error();
      if (saved) { account = saved.account; revision = saved.revision; }
      blocked = false; settings(); draw(); estimate();
      scope(saved ? 'Private · saved to your FYNX account' : 'Private · first order creates a synced portfolio');
      if (!loading && markets.size) await checkOrders();
    } catch {
      if (id === epoch) scope('Could not load your private portfolio. Orders paused.');
    }
  }
  async function change(next, message) {
    if (busy || blocked) return false;
    const id = epoch;
    if (session) {
      busy = true; scope('Saving practice order…');
      try {
        await session.commit(next,revision);
        if (id !== epoch) return false;
        revision++;
      } catch (error) {
        if (id !== epoch) return false;
        busy = false; blocked = true;
        scope('Save not confirmed. Reload before trading again.');
        say(error.message?.includes('another device') ? error.message : 'Check your connection and storage. Your last confirmed portfolio is shown.');
        return false;
      }
      busy = false;
      scope('Private · saved to your FYNX account');
    } else persistent = D.store.set(KEY,next);
    account = next; draw(); estimate(); say(message); return true;
  }
  const recent = (kind,date) => {
    const age = Date.now() - date;
    return Number.isFinite(age) && age >= 0 && age <= (kind === 'crypto' ? 12 : 120)*3600000;
  };
  const actionable = m => !loading && m && recent(m.kind, Date.parse(m.asOf));
  async function checkOrders() {
    if (blocked || busy) return;
    const valid = Object.fromEntries(Object.entries(quotes).filter(([k,q]) => recent(markets.get(k)?.kind,q.asOf)));
    const u = P.update(account, valid, Date.now(), window.FynxSessions);
    if (u.events.length) await change(u.account,u.events.join(' '));
  }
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
    const qty = Number(form.elements.qty.value), trigger = Number(form.elements.trigger.value), side = form.elements.side.value;
    const out = $('#paper-estimate');
    const problem = chosen && P.sessionError(account, chosen.kind, Date.now(), Date.parse(chosen.asOf), window.FynxSessions);
    size.hidden = !!problem || !chosen || side !== 'buy' || t !== 'market';
    if (problem || !chosen || !(qty > 0) || (t !== 'market' && !(trigger > 0))) { out.textContent = problem || ''; return; }
    const result = P.estimate(account, {type:t, side, qty, trigger}, chosen.price);
    const share = D.num(result.amount / P.summary(account, quotes).value * 100, 1);
    out.textContent = `${side === 'buy' ? 'Cost' : 'Proceeds'} about ${D.money(result.amount)} including ${D.money(result.fee)} fee · ${share}% of account. ${t === 'stop' ? 'Estimate at trigger. A gap can change the fill.' : t === 'limit' ? 'Estimate at limit. Execution is uncertain.' : 'Based on the delayed price.'}`;
  }
  size.addEventListener('click', () => {
    if (blocked || busy) return;
    if (!actionable(chosen)) return say('Wait for a recent price before sizing.');
    const problem = P.sessionError(account, chosen.kind, Date.now(), Date.parse(chosen.asOf), window.FynxSessions);
    if (problem) return say(problem);
    const qty = P.buyingPower(account, chosen.kind, chosen.price);
    $('#paper-estimate').textContent = `Buying power at this delayed price is approximately ${qty} ${chosen.symbol} after fees. Pending orders do not reserve cash.`;
  });
  // Keep the action and all column labels visible on narrow screens.
  function table(title, columns, rows) {
    if (!compact.matches) return D.table(title, columns, rows);
    return el('ul', {class:'dk-news','aria-label':title}, rows.map(row => {
      const entry = el('li', null, el('strong', null, columns[0].cell(row)));
      for (const col of columns.slice(1)) {
        const value = col.cell(row);
        if (typeof value === 'string') entry.append(el('div', {class:col.tone?.(row)}, col.label + ' · ' + value));
        else entry.append(value);
      }
      return entry;
    }));
  }
  compact.addEventListener('change', () => { if (!blocked) draw(); });
  function chart({curve, peak, trough}) {
    const span = Math.max(peak - trough, curve[0] * .01);
    const mid = (peak + trough) / 2;
    const x = i => (4 + 512 * i / (curve.length - 1)).toFixed(2);
    const y = v => 48 - 80 * (v - mid) / span;
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 520 96');
    svg.setAttribute('role','img');
    svg.setAttribute('aria-label', `Realized balance over ${curve.length-1} sales, from ${D.money(curve[0])} to ${D.money(curve.at(-1))}. Low ${D.money(trough)}, high ${D.money(peak)}.`);
    function line(points, dashed) {
      const path = document.createElementNS(svg.namespaceURI, 'polyline');
      path.setAttribute('points', points);
      path.setAttribute('stroke', dashed ? 'currentColor' : '#ac842f');
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke-width', dashed ? '1' : '2.5');
      path.setAttribute('stroke-linejoin', 'round');
      path.setAttribute('vector-effect','non-scaling-stroke');
      if (dashed) path.setAttribute('stroke-dasharray', '4 6');
      svg.append(path);
    }
    line(`4,${y(curve[0])} 516,${y(curve[0])}`, true);
    line(curve.map((v, i) => x(i) + ',' + y(v).toFixed(2)).join(' '));
    for (const index of [0,curve.length - 1]) {
      const marker = document.createElementNS(svg.namespaceURI,'circle');
      marker.setAttribute('cx', x(index));
      marker.setAttribute('cy', y(curve[index]));
      marker.setAttribute('r', '3');
      marker.setAttribute('fill', '#ac842f');
      svg.append(marker);
    }
    return el('div', {class:'dk-chart'}, svg,
      el('p', {class:'method-note'}, `Starting cash (dashed) plus net results after each sale, in order. Low ${D.money(trough)} · High ${D.money(peak)} · Latest ${D.money(curve.at(-1))}. Open gains and losses are excluded.`));
  }
  function report(s) {
    const allocation = P.allocation(s), stats = P.performance(account);
    const heading = title => el('div', {class:'table-caption'}, el('h3', null, title));
    const result = el('div', null, heading('Allocation at delayed prices'));
    if (!allocation) result.append(el('p', {class:'method-note'}, 'Weights need positive portfolio value and prices for every holding.'));
    else {
      result.append(D.metrics(allocation.map(row => [row.name, D.num(row.weight,1) + '%', D.money(row.value)])));
      const largest = s.positions.reduce((top,p) => !top || p.value > top.value ? p : top, null);
      const dates = s.positions.map(p => quotes[p.key].asOf);
      if (largest) result.append(el('p', {class:'method-note'}, `Largest holding · ${largest.symbol} (${D.num(100 * largest.value / s.value,1)}%). Oldest retrieval · ${D.stamp(new Date(Math.min(...dates)).toISOString())}. ETF weights count entire funds.`));
    }
    const drop = stats.drawdown > 0 && stats.drawdown < .01 ? '<0.01%' : D.num(stats.drawdown,2)+'%';
    result.append(heading('Realized performance'),
      D.metrics([['Net realized', D.money(s.realized)], ['Open gain or loss', s.missing ? '—' : D.money(s.profit-s.realized)], ['Realized drawdown', s.trades ? drop : '—','Largest peak-to-trough drop'], ['Total fees', D.money(stats.fees),'All fills']]),
      s.trades ? chart(stats) : el('p', {class:'method-note'}, 'Sell some or all of a holding to see your realized balance chart.'));
    if (account.fills.length) result.append(heading('Recent simulated fills'), table('Last 20 simulated fills', [
      {label:'Market', cell:f => el('span',null,f.symbol,el('small',null,D.stamp(new Date(f.at).toISOString())))},
      {label:'Order', cell:f => f.type+' '+f.side},
      {label:'Quantity', num:true,cell:f => String(f.qty)},
      {label:'Fill', num:true,cell:f => D.price(f.price)},
      {label:'Fee', num:true,cell:f => D.money(f.fee||0)},
      {label:'Cash change', num:true,cell:f => D.money((f.side==='buy'?-1:1)*f.amount)}
    ], account.fills.slice(-20).reverse()));
    return result;
  }
  function draw() {
    const s = P.summary(account, quotes), done = (account.done || []).length;
    const act = (text, fn, name) => el('button', {type: 'button', 'aria-label': name, onclick: fn}, text);
    view.replaceChildren(
      D.metrics([['Account value', D.money(s.value), s.missing ? `${s.missing} position${s.missing > 1 ? 's' : ''} valued at cost: no price` : 'Simulated money'], ['Total profit or loss', D.money(s.profit), D.pct(s.profit / P.rules(account).initial * 100), D.tone(s.profit)], ['Cash', D.money(s.cash)], ['Closed trades', String(s.trades), s.trades ? `${D.num(s.winRate, 0)}% closed in profit` : 'None yet']]),
      el('div', {class: 'table-caption'}, el('h3', null, 'Open positions')),
      s.positions.length ? table('Open positions', [
        {label: 'Market', cell: p => el('span', null, p.symbol, el('small', null, p.protected ? 'Stop-loss set' : 'No stop-loss'))}, {label: 'Quantity', num: true, cell: p => String(p.qty)}, {label: 'Average cost', num: true, cell: p => D.price(p.avg)}, {label: 'Price', num: true, cell: p => D.price(p.price)},
        {label: 'Profit or loss', num: true, cell: p => D.money(p.profit), tone: p => D.tone(p.profit)},
        {label: 'Action', cell: p => act('Sell all', async () => { const m = markets.get(p.key); if (!actionable(m)) return say('Wait for a recent price before selling.'); const r = P.place(account, {key: p.key, symbol: p.symbol, name: p.name, kind: p.kind, side: 'sell', type: 'market', qty: p.qty}, m.price, Date.now(), Date.parse(m.asOf), window.FynxSessions); if (r.error) return say(r.error); await change(r.account, `Sold ${p.qty} ${p.symbol} at ${D.price(r.account.fills.at(-1).price)}.`); status.focus(); }, 'Sell all ' + p.symbol)}], s.positions) : D.empty('No open positions', 'Search for a market above and place a practice order.'),
      ...(account.orders.length ? [el('div', {class: 'table-caption'}, el('h3', null, 'Waiting orders')), table('Waiting orders', [{label: 'Market', cell: o => o.symbol}, {label: 'Order', cell: o => `${o.type} ${o.side}`}, {label: 'Quantity', num: true, cell: o => String(o.qty)}, {label: 'Trigger', num: true, cell: o => D.price(o.trigger)}, {label: 'Action', cell: o => act('Cancel', async () => { await change(P.cancel(account,o.id), `Cancelled the ${o.symbol} order.`); status.focus(); }, `Cancel ${o.type} ${o.side} order for ${o.symbol}`)}], account.orders)] : []),
      ...(account.closed.length ? [el('div', {class: 'table-caption'}, el('h3', null, 'Closed trades')), table('Closed trades', [{label: 'Market', cell: t => t.symbol}, {label: 'Closed', cell: t => D.stamp(new Date(t.closedAt).toISOString())}, {label: 'Bought', num: true, cell: t => D.price(t.entry)}, {label: 'Sold', num: true, cell: t => D.price(t.exit)}, {label: 'Result', num: true, cell: t => D.money(t.profit), tone: t => D.tone(t.profit)}], [...account.closed].reverse().slice(0, 50))] : []),
      ...(account.fills.length ? [report(s)] : []),
      el('div', {class: 'table-caption'}, el('h3', null, `Beginner challenges · ${done} of ${P.CHALLENGES.length}`)),
      el('ul', {class: 'dk-news'}, P.CHALLENGES.map(([id, text]) => el('li', null, (account.done?.includes(id) ? '✓ ' : '○ ') + text, el('small', null, account.done?.includes(id) ? 'Done' : 'Not done yet')))),
      el('div', {class: 'actions'}, el('button', {type: 'button', class: 'secondary', disabled: !account.closed.length, onclick: () => D.download('fynx-paper-trades.csv', D.csv(P.journalRows(account)))}, 'Download closed trades for the Journal'), el('button', {type:'button', class:'secondary', onclick:() => {config.open=true; reset.elements.initial.focus();}}, 'Change balance or reset')),
      el('p', {class: 'method-note'}, session ? 'Your verified FYNX account keeps these practice trades separate from guest trades. Reload to see trades from another device.' : persistent ? 'Saved in this browser only. Clearing browser data erases it.' : 'This browser is blocking storage, so the account will be lost when you close the page.'));
    lock();
  }
  let preselect = true;
  async function refresh(first) {
    if (loading) return;
    loading = true; lock();
    try {
      const d = await D.snapshot('terminal-data', 'scanner.json'), next = new Map();
      const add = (kind, block, row) => {
        const at = block?.asOf, date = Date.parse(at);
        // A delayed close can span a long stock-market weekend. Never accept undated data.
        if (!recent(kind,date)) return;
        if (!Array.isArray(block?.rows)) return;
        for (const r of block.rows) {
          if (!Array.isArray(r)) continue;
          const m = row(r);
          if (typeof m.id !== 'string' || !m.id.trim() || typeof m.symbol !== 'string' || !m.symbol.trim()) continue;
          if (typeof m.name !== 'string' || !m.name.trim()) m.name = m.symbol;
          if (finite(m.price) && m.price > 0) {
            const key = kind + ':' + m.id;
            if (!next.has(key)) next.set(key, {...m, key, kind, asOf: at});
          }
        }
      };
      add('stock', d.stocks, r => ({id:r[0], symbol:r[0], name:r[1], price:r[2], change:r[3], cap:r[5]}));
      add('etf', d.etfs, r => ({id:r[0], symbol:r[0], name:r[1], price:r[2], change:r[3]}));
      add('crypto', d.crypto, r => ({id:r[0], symbol:r[1], name:r[2], price:r[3], change:r[5], cap:r[7]}));
      if (!next.size) throw Error('No current prices');
      markets = next;
      quotes = Object.fromEntries([...next.values()].map(m=>[m.key,{price:m.price,asOf:Date.parse(m.asOf)}]));
      const recovered = status.textContent === priceStatus;
      priceStatus = next.size.toLocaleString('en-US')+' delayed prices available. Check the retrieval date before trading.';
      if (first || recovered) say(priceStatus);
      if (chosen && next.has(chosen.key)) setMarket(next.get(chosen.key));
      else if (chosen) { chosen=null; quoteBox.replaceChildren(); estimate(); say('This quote is no longer available.'); }
      if (preselect && !form.elements.search.value && params.has('symbol')) {
        const code = params.get('symbol').toUpperCase(), kind = params.get('kind');
        const m = [...markets.values()].find(x=>x.symbol===code && (!kind || kind===x.kind));
        if (m) setMarket(m); else say('The requested market has no recent price. Search for another symbol.');
      }
      preselect = false;
      if (!chosen && form.elements.search.value) find();
      await checkOrders();
    } catch (_) {
      markets.clear(); quotes = {}; chosen = null; pick.replaceChildren(); quoteBox.replaceChildren(); estimate();
      priceStatus = 'Recent prices are unavailable. Orders are paused. Your practice account is unchanged.';
      say(priceStatus);
    } finally { loading = false; if (!blocked) draw(); lock(); }
  }
  form.elements.search.addEventListener('input', find); form.addEventListener('input', estimate); form.addEventListener('change', estimate);
  form.addEventListener('submit', async e => {
    e.preventDefault(); if (blocked || busy || loading || !markets.size) return; if (chosen && !markets.has(chosen.key)) return say('Price unavailable.'); if (chosen) chosen=markets.get(chosen.key); if (!chosen) { const q = form.elements.search.value.trim().toLowerCase(), m = [...markets.values()].find(x => x.symbol.toLowerCase() === q); if (!m) { say('Choose a market from the list first.'); form.elements.search.focus(); return; } setMarket(m); }
    if (!actionable(chosen)) return say('Wait for a recent price before submitting.');
    const o = {key: chosen.key, symbol: chosen.symbol, name: chosen.name, kind: chosen.kind, side: form.elements.side.value, type: form.elements.type.value, qty: Number(form.elements.qty.value)}; if (o.type !== 'market') o.trigger = Number(form.elements.trigger.value);
    const r = P.place(account, o, chosen.price, Date.now(), Date.parse(chosen.asOf), window.FynxSessions); if (r.error) return say(r.error);
    if (!await change(r.account,r.filled ? `Practice order filled: ${o.side === 'buy' ? 'bought' : 'sold'} ${o.qty} ${o.symbol} at ${D.price(r.account.fills.at(-1).price)}.` : `Your ${o.type} order is waiting. It is checked against each new price while this page is open.`)) return; form.elements.qty.value = ''; estimate();
  });
  // Another tab may have traded: never overwrite it with this tab's older copy.
  window.addEventListener('storage', e => { if (identityReady && !session && e.key === KEY) { account = local(); settings(); draw(); estimate(); } });
  estimate(); lock(); panel.textContent = 'Checking account…';
  let guestOverride = false;
  function offerGuest() {
    if (identityReady) return;
    panel.replaceChildren(el('strong',null,'Account connection unavailable.'),
      el('button',{type:'button',class:'secondary',onclick:()=>{guestOverride=true;switchBook(null);}},'Continue as a guest'));
  }
  setTimeout(offerGuest,8000);
  import('../trade-account.js?v=20261229-trade-2').then(({observe})=>observe(user=>{
    if (!guestOverride) switchBook(user);
  })).catch(offerGuest);
  window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  refresh(true);
  setInterval(() => { if (!document.hidden) refresh(); }, 5 * 60000);
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) refresh(); });
})();
