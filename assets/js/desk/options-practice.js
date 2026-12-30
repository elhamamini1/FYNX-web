/* A stand-alone, long-only options exercise. No broker calls, user IDs, funding or account writes. */
(function (root) {
  'use strict';
  const key = 'fynx.guest.options.tab.v1';
  const day = now => new Intl.DateTimeFormat('en-CA', {timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
  const validDate = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
  const premium = val => Number.isFinite(val) && val > 0 && val <= 100000 && Math.abs(val * 1000 - Math.round(val * 1000)) < 1e-6;
  const contract = p => p && typeof p.symbol === 'string' && /^[A-Z][A-Z.]{0,8}$/.test(p.symbol) &&
    ['call','put'].includes(p.type) && validDate(p.expiry) && premium(p.strike);
  const count = n => Number.isInteger(n) && n > 0 && n <= 1000;
  const value = (qty, price) => Math.round(price * 1000) * qty * 10; // cents, assuming 100 shares
  const pnl = (p, price) => (value(p.qty, price) - value(p.qty, p.price)) / 100;

  function quote(data, p, now) {
    if (!contract(p) || p.expiry <= day(now)) return null;
    const u = data?.underlyings?.[p.symbol], at = Date.parse(u?.asOf);
    if (!u || u.symbol !== p.symbol || data.stale || u.status !== 'fresh' || !Number.isFinite(at) ||
        at > now || now - at > 86400000 || (p.asOf && at < Date.parse(p.asOf))) return null;
    const exp = u.expiries?.find(e => e.date === p.expiry);
    const q = exp?.chain?.find(row => row.strike === p.strike)?.[p.type];
    if (!q || !premium(q.ask) || !premium(q.bid) || q.bid > q.ask) return null;
    return {bid:q.bid, ask:q.ask, asOf:u.asOf};
  }

  function open(p, qty, data, override, now) {
    if (!contract(p) || p.expiry <= day(now) || !count(qty)) return null;
    const q = override == null ? quote(data, p, now) : null;
    const price = override ?? q?.ask;
    if (!premium(price)) return null;
    return {...p, qty, price, asOf:q?.asOf || null, opened:now};
  }

  function close(p, data, override, now) {
    if (!valid(p) || p.exit != null || now < p.opened) return null;
    const q = override == null ? quote(data, p, now) : null;
    const exit = override ?? q?.bid;
    if (exit !== 0 && !premium(exit)) return null;
    return {...p, exit, exitAsOf:q?.asOf || null, closed:now};
  }

  function valid(p) {
    return contract(p) && count(p.qty) && premium(p.price) && Number.isSafeInteger(p.opened) && p.opened > 0 && p.opened < 8640000000000000 &&
      (p.asOf === null || typeof p.asOf === 'string' && Date.parse(p.asOf) <= p.opened) &&
      (p.exit == null || ((p.exit === 0 || premium(p.exit)) && Number.isSafeInteger(p.closed) && p.closed >= p.opened && p.closed < 8640000000000000 &&
        (p.exitAsOf === null || typeof p.exitAsOf === 'string' && Date.parse(p.exitAsOf) <= p.closed)));
  }

  function mount(host, U, pick) {
    const {el, D} = U;
    const button = (text, onclick, primary = false) => el('button', {type:'button', onclick, class:primary ? 'op-primary' : ''}, text);
    const label = (text, child, cls) => el('label', {class:cls}, text, child);
    const note = text => el('p', {class:'op-note'}, text);
    const usd = v => D.money(v, Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 ? 2 : 3);
    const amount = v => D.money(v);
    const select = (id, change) => el('select', {id:'op-' + id, onchange:change});
    const fill = (target, values, chosen) => {
      target.replaceChildren(...values.map(v => new Option(String(v), String(v))));
      if (values.includes(chosen)) target.value = String(chosen);
    };
    const decimal = id => el('input', {type:'number',id,min:'0',step:'.001',max:'100000',inputmode:'decimal',autocomplete:'off'});
    const manualValue = input => input.value.trim() === '' || !input.validity.valid ? NaN : input.valueAsNumber;
    const summary = p => p.symbol + ' · ' + p.qty + ' × ' + usd(p.strike) + ' ' + p.type + ' · ' + p.expiry;
    let entries = [], persisted = true, snapshot, symbol, manual = false;
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) || '[]');
      if (Array.isArray(saved)) entries = saved.slice(0,100).filter(valid);
    } catch { persisted = false; }
    const overrides = new WeakMap();
    const book = el('div', {id:'op-book'}), status = el('div', {role:'status'}), scope = note('');
    const fields = el('div', {class:'op-fields'}), preview = el('div', {class:'op-line'}), source = note('');
    const mode = button('Enter a scenario instead', () => { manual = !manual; renderFields(); });
    const ticker = select('symbol', () => pick(ticker.value));
    const kind = select('type', () => strikes(false));
    fill(kind, ['Call','Put'], 'Call');
    const expiry = select('expiry', () => strikes(false)), strike = select('strike', show);
    const quantity = el('input', {id:'op-qty',type:'number',min:'1',max:'1000',step:'1',inputmode:'numeric',value:'1'});
    const customTicker = el('input', {id:'op-underlying',maxlength:'9',autocomplete:'off',autocapitalize:'characters'});
    const customExpiry = el('input', {id:'op-date',type:'date'});
    const customStrike = decimal('op-manual-strike'), customPrice = decimal('op-premium');
    const useManual = () => manual || !snapshot;
    function read() {
      const custom = useManual();
      const proposal = {
        symbol:custom ? customTicker.value.trim().toUpperCase() : symbol,
        type:kind.value.toLowerCase(), expiry:custom ? customExpiry.value : expiry.value,
        strike:custom ? manualValue(customStrike) : Number(strike.value)
      };
      return open(proposal, quantity.valueAsNumber, snapshot, custom ? manualValue(customPrice) : null, Date.now());
    }
    function strikes(keep) {
      if (!useManual()) {
        const u = snapshot.underlyings[symbol];
        const list = (u?.expiries?.find(e => e.date === expiry.value)?.chain || [])
          .filter(r => premium(r.strike) && r[kind.value.toLowerCase()]).map(r => r.strike);
        const nearest = list.reduce((best, s) => Math.abs(s - u.price) < Math.abs(best - u.price) ? s : best, list[0]);
        fill(strike, list, keep && list.includes(Number(strike.value)) ? Number(strike.value) : nearest);
      }
      show();
    }
    function renderFields(keep = false) {
      const custom = useManual();
      mode.textContent = !custom ? 'Enter a manual scenario' : 'Use delayed chain';
      mode.hidden = !snapshot;
      if (!custom) {
        const u = snapshot.underlyings[symbol];
        fill(ticker, Object.keys(snapshot.underlyings), symbol);
        fill(expiry, (u.expiries || []).map(e => e.date).filter(d => validDate(d) && d > day(Date.now())), keep ? expiry.value : null);
        customTicker.value = symbol;
      } else if (!customTicker.value) customTicker.value = symbol || '';
      fields.replaceChildren(label('Stock or fund', custom ? customTicker : ticker), label('Buy to open', kind),
        label('Expiry', custom ? customExpiry : expiry, 'op-date'), label('Strike ($)', custom ? customStrike : strike),
        ...(custom ? [label('Premium ($/share)',customPrice)] : []), label('Contracts', quantity));
      strikes(keep);
    }
    function persist(message) {
      try {
        sessionStorage.setItem(key, JSON.stringify(entries));
        persisted = true;
      } catch { persisted = false; }
      status.textContent = message;
      renderBook();
      show();
    }
    function show() {
      const p = read(), q = p?.asOf && quote(snapshot, p, Date.now());
      source.textContent = useManual() ? (snapshot === undefined ? 'Checking the chain. ' : !snapshot ? 'Chain unavailable. ' : '') +
        'Manual scenario · enter a symbol, future expiry, strike and premium per share.' :
        'Cboe delayed snapshot · ' + D.stamp(snapshot.underlyings[symbol].asOf) +
        (q ? ' · Bid ' + usd(q.bid) + ' · Ask ' + usd(q.ask) : '');
      if (!p || entries.length >= 100) {
        const invalid = !count(quantity.valueAsNumber) ? 'Choose 1 to 1,000 whole contracts.' : useManual() ?
          'Enter positive prices up to $100,000 with at most three decimals. Use an expiry after today in New York.' :
          'No eligible two-sided quote. Try another strike, refresh the chain or enter a manual scenario.';
        preview.replaceChildren(el('p', null, entries.length >= 100 ? 'This tab has 100 exercises. Download and clear the book to start over.' : invalid));
        return;
      }
      const cost = amount(value(p.qty, p.price) / 100);
      const submit = button('Practice buy · ' + cost, () => {
        const current = read();
        if (!current || current.price !== p.price || current.asOf !== p.asOf || summary(current) !== summary(p)) {
          status.textContent = 'Ticket changed. Check the preview again.';
          show();
          return;
        }
        entries.unshift(current);
        persist('Practice position opened. ' + summary(current));
      }, true);
      preview.replaceChildren(el('p', null, el('strong', null, summary(p)),
        (p.asOf ? 'Delayed ask ' : 'Manual premium ') + usd(p.price) + ' × 100 × ' + p.qty + ' · Total debit ' + cost), submit);
    }
    function position(p) {
      const row = el('div', {class:'op-line'});
      const title = el('p', null, el('strong', null, summary(p)),
        'Entry ' + usd(p.price) + ' · ' + (p.asOf ? 'Cboe ask ' + D.stamp(p.asOf) : 'manual') + ' · Paid ' + amount(value(p.qty, p.price)/100));
      row.append(title);
      if (p.exit != null) {
        row.append(el('p', null, 'Exit ' + usd(p.exit) + ' · ' + (p.exitAsOf ? 'Cboe bid ' + D.stamp(p.exitAsOf) : 'manual'),
          el('strong', null, 'Practice P/L ' + amount(pnl(p,p.exit)))));
        return row;
      }
      const override = overrides.get(p) || decimal(), quoteState = el('p', null);
      const exit = button('Practice close', () => {
        const current = candidate();
        if (!current || current.exit !== last?.exit || current.exitAsOf !== last?.exitAsOf) { update(); return; }
        entries[entries.indexOf(p)] = current;
        persist('Practice position closed. P/L ' + amount(pnl(p,current.exit)));
      });
      let last;
      function candidate() {
        if (override.validity.badInput) return null;
        return close(p, snapshot, override.value === '' ? null : manualValue(override), Date.now());
      }
      function update() {
        last = candidate();
        exit.disabled = !last;
        quoteState.textContent = last ? (last.exitAsOf ? 'Cboe bid ' + D.stamp(last.exitAsOf) : 'Manual exit') + ' · ' + usd(last.exit) + ' · P/L ' + amount(pnl(p,last.exit)) :
          (p.expiry <= day(Date.now()) ? 'Expiry reached. ' : 'No eligible bid. ') + 'Enter a hypothetical exit of $0 or more.';
      }
      overrides.set(p, override);
      override.oninput = update;
      update();
      row.append(label('Manual exit ($/share)', override), quoteState, exit);
      return row;
    }
    function renderBook() {
      scope.textContent = 'Separate guest exercise · ' + (persisted ? 'This tab only, including reloads. Anyone using this tab can see the book.' : 'Storage unavailable. Your latest changes last for this page visit.') + ' No account sync or real orders.';
      const active = entries.filter(p => p.exit == null), closed = entries.filter(p => p.exit != null);
      book.replaceChildren(el('h3', null, 'Open positions · ' + active.length), ...active.map(position));
      if (closed.length) book.append(el('h3',null,'Closed positions · ' + closed.length), ...closed.map(position));
      if (!entries.length) return;
      book.append(el('div', {class:'op-line'}, button('Download CSV', () => {
        D.download('fynx-options-practice.csv', D.csv([
          ['Symbol','Type','Expiry','Strike','Contracts','Entry','Entry source','Opened UTC','Exit','Exit source','Closed UTC','Practice P/L'],
          ...entries.map(p => [p.symbol,p.type,p.expiry,p.strike,p.qty,p.price,p.asOf || 'manual',new Date(p.opened).toISOString(),
            p.exit ?? '',p.exit == null ? '' : p.exitAsOf || 'manual',p.closed ? new Date(p.closed).toISOString() : '',p.exit == null ? '' : pnl(p,p.exit)])
        ]));
      }), button('Clear practice book', () => {
        if (confirm('Clear all open and closed option exercises for this tab?')) { entries = []; persist('Practice book cleared.'); }
      })));
    }
    host.replaceChildren(scope,fields,source,preview,mode, status,book,
      note('Long options only. Assumes 100 shares per contract and no fees, slippage, exercise or assignment. Snapshot prices can be up to 24 hours old. Expiry day and older contracts require a manual exit.'),
      el('div', {class:'op-line'}, el('a',{href:'https://www.fynxfunded.com/trade/demo'},'FYNX Practice Trading →'), el('a',{href:'/tools/options'},'Explore payoff →'),
        el('a',{href:'https://www.optionseducation.org/optionsoverview/options-basics'},'OIC · Options basics ↗')));
    fields.addEventListener('input', event => {
      if (event.target.tagName === 'INPUT') { if (!snapshot) manual = true; show(); }
    });
    return {update(data, selected) {
      const keep = selected === symbol;
      snapshot = data;
      symbol = selected;
      if (!keep && snapshot && !manual) customTicker.value = selected;
      renderFields(keep);
      renderBook();
    }};
  }
  const api = {mount, open, close, quote, valid, pnl, value};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FynxOptionPractice = api;
})(globalThis);
