(function () {
  'use strict';
  const D = window.FynxDesk, P = window.FynxPaper, {el, $, finite} = D, KEY = 'fynx.desk.paper.v1', form = $('#paper-form');
  if (!form) return;
  const status = $('#paper-status'), view = $('#paper-account'), pick = $('#paper-picks'), quoteBox = $('#paper-quote');
  let markets = new Map(), quotes = {}, chosen = null, asOf = {}, persistent = true;
  let account = P.create(Date.now());
  const say = t => { status.textContent = t; };
  const params = new URLSearchParams(location.search), panel = $('#paper-sync');
  const submit = form.querySelector('button[type=submit]');
  let session = null, revision = 0, epoch = 0, busy = false, blocked = true, loading = false, identityReady = false;
  const local = () => {const a = D.store.get(KEY,null);return P.valid(a) ? a : P.create(Date.now());};
  const lock = () => {
    form.inert = busy || blocked || loading;
    submit.disabled = busy || blocked || loading || !markets.size;
    view.querySelectorAll('button').forEach(b => { if (b.textContent !== 'Download closed trades for the Journal') b.disabled = busy || blocked || loading; });
  };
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
    form.elements.qty.value=''; form.elements.trigger.value=''; estimate();
    view.replaceChildren(); say('');
    if (!user) { draw(); scope('Guest · this browser only'); if (!loading && markets.size) await checkOrders(); return; }
    scope('Checking saved paper portfolio…');
    try {
      const saved = await user.load();
      if (id !== epoch || !user.active()) return;
      if (saved && !P.valid(saved.account)) throw Error();
      if (saved) { account = saved.account; revision = saved.revision; }
      blocked = false; draw();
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
    account = next; draw(); say(message); return true;
  }
  const recent = (kind,date) => {
    const age = Date.now() - date;
    return Number.isFinite(age) && age >= -300000 && age <= (kind === 'crypto' ? 12 : 120)*3600000;
  };
  const actionable = m => !loading && m && recent(m.kind, Date.parse(m.asOf));
  async function checkOrders() {
    if (blocked || busy) return;
    const valid = Object.fromEntries(Object.entries(quotes).filter(([k,q]) => recent(markets.get(k)?.kind,q.asOf)));
    const u = P.update(account, valid, Date.now());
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
        {label: 'Action', cell: p => act('Sell all', async () => { const m = markets.get(p.key); if (!actionable(m)) return say('Wait for a recent price before selling.'); const r = P.place(account, {key: p.key, symbol: p.symbol, name: p.name, kind: p.kind, side: 'sell', type: 'market', qty: p.qty}, m?.price, Date.now()); if (r.error) return say(r.error); await change(r.account, `Sold ${p.qty} ${p.symbol} at ${D.price(m.price)}.`); status.focus(); }, 'Sell all ' + p.symbol)}], s.positions) : D.empty('No open positions', 'Search for a market above and place a practice order.'),
      ...(account.orders.length ? [el('div', {class: 'table-caption'}, el('h3', null, 'Waiting orders')), D.table('Waiting orders', [{label: 'Market', cell: o => o.symbol}, {label: 'Order', cell: o => `${o.type} ${o.side}`}, {label: 'Quantity', num: true, cell: o => String(o.qty)}, {label: 'Trigger', num: true, cell: o => D.price(o.trigger)}, {label: 'Action', cell: o => act('Cancel', async () => { await change(P.cancel(account,o.id), `Cancelled the ${o.symbol} order.`); status.focus(); }, `Cancel ${o.type} ${o.side} order for ${o.symbol}`)}], account.orders)] : []),
      ...(account.closed.length ? [el('div', {class: 'table-caption'}, el('h3', null, 'Closed trades')), D.table('Closed trades', [{label: 'Market', cell: t => t.symbol}, {label: 'Closed', cell: t => D.stamp(new Date(t.closedAt).toISOString())}, {label: 'Bought', num: true, cell: t => D.price(t.entry)}, {label: 'Sold', num: true, cell: t => D.price(t.exit)}, {label: 'Result', num: true, cell: t => D.money(t.profit), tone: t => D.tone(t.profit)}], [...account.closed].reverse().slice(0, 50))] : []),
      el('div', {class: 'table-caption'}, el('h3', null, `Beginner challenges · ${done} of ${P.CHALLENGES.length}`)),
      el('ul', {class: 'dk-news'}, P.CHALLENGES.map(([id, text]) => el('li', null, (account.done?.includes(id) ? '✓ ' : '○ ') + text, el('small', null, account.done?.includes(id) ? 'Done' : 'Not done yet')))),
      el('div', {class: 'actions'}, el('button', {type: 'button', class: 'secondary', disabled: !account.closed.length, onclick: () => D.download('fynx-paper-trades.csv', D.csv(P.journalRows(account)))}, 'Download closed trades for the Journal'), el('button', {type: 'button', class: 'secondary', onclick: () => { if (!confirm('Start again with $100,000? This erases your practice trades '+(session ? 'on all your devices.' : 'in this browser.'))) return; change(P.create(Date.now()),'Practice account reset.'); }}, 'Reset practice account')),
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
        asOf[kind] = at;
        for (const r of block?.rows || []) {
          const m = row(r);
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
      if (first) say(next.size.toLocaleString('en-US')+' delayed prices available. Check the retrieval date before trading.');
      if (chosen && next.has(chosen.key)) setMarket(next.get(chosen.key));
      else if (chosen) { chosen=null; quoteBox.replaceChildren(); say('This quote is no longer available.'); }
      if (preselect && !form.elements.search.value && params.has('symbol')) {
        const code = params.get('symbol').toUpperCase(), kind = params.get('kind');
        const m = [...markets.values()].find(x=>x.symbol===code && (!kind || kind===x.kind));
        if (m) setMarket(m); else say('The requested market has no recent price. Search for another symbol.');
      }
      preselect = false;
      await checkOrders();
    } catch (_) {
      markets.clear(); quotes = {}; chosen = null; pick.replaceChildren(); quoteBox.replaceChildren(); estimate();
      say('Recent prices are unavailable. Orders are paused. Your practice account is unchanged.');
    } finally { loading = false; if (!blocked) draw(); lock(); }
  }
  form.elements.search.addEventListener('input', find); form.addEventListener('input', estimate); form.addEventListener('change', estimate);
  form.addEventListener('submit', async e => {
    e.preventDefault(); if (blocked || busy || loading || !markets.size) return; if (chosen && !markets.has(chosen.key)) return say('Price unavailable.'); if (chosen) chosen=markets.get(chosen.key); if (!chosen) { const q = form.elements.search.value.trim().toLowerCase(), m = [...markets.values()].find(x => x.symbol.toLowerCase() === q); if (!m) { say('Choose a market from the list first.'); form.elements.search.focus(); return; } setMarket(m); }
    if (!actionable(chosen)) return say('Wait for a recent price before submitting.');
    const o = {key: chosen.key, symbol: chosen.symbol, name: chosen.name, kind: chosen.kind, side: form.elements.side.value, type: form.elements.type.value, qty: Number(form.elements.qty.value)}; if (o.type !== 'market') o.trigger = Number(form.elements.trigger.value);
    const r = P.place(account, o, chosen.price, Date.now()); if (r.error) return say(r.error);
    if (!await change(r.account,r.filled ? `Practice order filled: ${o.side === 'buy' ? 'bought' : 'sold'} ${o.qty} ${o.symbol} at ${D.price(chosen.price)}.` : `Your ${o.type} order is waiting. It is checked against each new price while this page is open.`)) return; form.elements.qty.value = ''; estimate();
  });
  // Another tab may have traded: never overwrite it with this tab's older copy.
  window.addEventListener('storage', e => { if (identityReady && !session && e.key === KEY) { account = local(); draw(); } });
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
