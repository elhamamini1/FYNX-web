/* FYNX "A Beginner's Guide to Stock Market Structure" box (site-qa run 156).
 * The reader pastes a few levels of a made-up order book (asks and bids, "price size" per
 * line), chooses buy or sell, an order size and a market or limit order.
 * The box works out:
 *   The best bid and ask, the spread ($ and % of the mid price) and the mid price.
 *   How the order walks the book: a buy takes asks from the lowest price up, a sell takes bids
 *     from the highest price down. A limit order only takes levels at or better than its
 *     limit; the rest stays unfilled (it would rest on the book and may never fill).
 *   Average fill price, cost beyond the best quote (slippage: what the order paid above the
 *     best ask, or received below the best bid), cost against the mid price in $ and basis
 *     points, and the spread cost of buying and selling straight back at the touch.
 *   Shares the displayed book cannot fill (a market order would need prices beyond the last
 *     level shown).
 * Displayed size is not a promise: other orders, hidden size and other venues change real
 * fills. Fees are not included. Examples are made up. Inputs stay in this browser
 * (localStorage), never in the address.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FynxOrderBookFill = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const STORE = 'fynx-order-book-fill-v1';
  const MAX_LEVELS = 30;
  const LIMIT = 1e9;
  const clean = (v) => Math.round(v * 1e9) / 1e9 || 0;

  function parseNumber(text) {
    let s = String(text == null ? '' : text).replace(/−/g, '-').replace(/[\s$]+/g, '');
    while (/(\d),(\d{3})(?!\d)/.test(s)) s = s.replace(/(\d),(\d{3})(?!\d)/, '$1$2');
    if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(s)) return NaN;
    return Number(s);
  }

  // One level per line: "price size". Spaces, tabs, semicolons or "x" separate the two
  // numbers; a comma does too when there is no space ("50.02,300"); sizes may use thousands commas after a space ("50.02 1,000").
  function parseLevels(text, name) {
    const lines = String(text == null ? '' : text).split(/\r?\n/);
    const map = new Map();
    let count = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].replace(/\$/g, '').trim();
      if (!line) continue;
      let parts = line.split(/\s*[;\t]\s*|\s+x\s+|\s*×\s*|\s+/i).filter(Boolean);
      if (parts.length === 1 && parts[0].indexOf(',') !== -1) parts = parts[0].split(',');
      if (parts.length !== 2) return { error: `${name} line ${i + 1}: enter a price and a size, for example "50.02 300".` };
      const price = parseNumber(parts[0]);
      const size = parseNumber(parts[1]);
      if (!(price > 0) || price > LIMIT) return { error: `${name} line ${i + 1}: the price must be a positive number.` };
      if (!(size > 0) || size > LIMIT) return { error: `${name} line ${i + 1}: the size must be a positive number of shares.` };
      count++;
      if (count > MAX_LEVELS) return { error: `${name}: enter at most ${MAX_LEVELS} price levels.` };
      const key = clean(price);
      map.set(key, clean((map.get(key) || 0) + size));
    }
    if (!map.size) return { error: `${name}: enter at least one price level.` };
    return { levels: [...map.entries()].map(([price, size]) => ({ price, size })) };
  }

  function analyse(input) {
    const side = input.side === 'sell' ? 'sell' : 'buy';
    const asks = parseLevels(input.asks, 'Asks');
    if (asks.error) return { error: asks.error };
    const bids = parseLevels(input.bids, 'Bids');
    if (bids.error) return { error: bids.error };
    asks.levels.sort((a, b) => a.price - b.price);
    bids.levels.sort((a, b) => b.price - a.price);
    const bestAsk = asks.levels[0].price;
    const bestBid = bids.levels[0].price;
    if (bestBid >= bestAsk) return { error: 'The best bid must be below the best ask (a crossed book would already trade).' };
    const qty = parseNumber(input.qty);
    if (!(qty > 0) || qty > LIMIT) return { error: 'Enter the order size as a positive number of shares.' };
    const type = input.type === 'limit' ? 'limit' : 'market';
    let limit = null;
    if (type === 'limit') {
      limit = parseNumber(input.limit);
      if (!(limit > 0) || limit > LIMIT) return { error: 'Enter a positive limit price, or choose a market order.' };
    }
    const mid = (bestAsk + bestBid) / 2;
    const spread = clean(bestAsk - bestBid);
    const book = side === 'buy' ? asks.levels : bids.levels;
    const best = side === 'buy' ? bestAsk : bestBid;
    const sign = side === 'buy' ? 1 : -1;
    let left = qty;
    let filled = 0;
    let value = 0;
    let blocked = 0;
    const rows = [];
    for (const lv of book) {
      const allowed = limit == null || (side === 'buy' ? lv.price <= limit + 1e-12 : lv.price >= limit - 1e-12);
      const take = allowed ? Math.min(left, lv.size) : 0;
      if (!allowed && left > 0) blocked += lv.size;
      if (take > 0) {
        filled = clean(filled + take);
        value += take * lv.price;
        left = clean(left - take);
      }
      rows.push({ price: lv.price, size: lv.size, take: clean(take), cost: clean(take * lv.price), allowed, beyond: !allowed });
    }
    const avg = filled > 0 ? value / filled : null;
    const slipPerShare = avg == null ? 0 : clean(sign * (avg - best));
    const slipTotal = clean(sign * (value - filled * best));
    const vsMidTotal = clean(sign * (value - filled * mid));
    const vsMidBp = avg == null ? 0 : (sign * (avg - mid) / mid) * 10000;
    const spreadCost = clean(filled * spread);
    const levelsUsed = rows.filter((r) => r.take > 0).length;
    const last = rows.filter((r) => r.take > 0).pop();
    const unfilled = clean(qty - filled);
    // A limit order's unfilled shares rest on the book; a market order's run past the shown levels.
    const reason = unfilled <= 0 ? 'none' : type === 'limit' && blocked > 0 ? 'limit' : 'depth';
    return {
      side, type, qty, limit, mid, spread, spreadPct: (spread / mid) * 100, bestAsk, bestBid, best,
      filled, unfilled, reason, value: clean(value), avg, slipPerShare, slipTotal, vsMidTotal, vsMidBp,
      spreadCost, levelsUsed, lastPrice: last ? last.price : null, rows,
      shown: clean(book.reduce((s, r) => s + r.size, 0)),
    };
  }

  const dp = (v) => {
    const s = String(v);
    const i = s.indexOf('.');
    return i === -1 ? 0 : s.length - i - 1;
  };
  function fmt(v, d) {
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function priceDigits(r) {
    let d = 2;
    for (const row of r.rows) d = Math.max(d, Math.min(6, dp(row.price)));
    return d;
  }
  const money = (v, d) => `${v < 0 ? '−' : ''}$${fmt(Math.abs(v), d == null ? 2 : d)}`;
  // Show a price with the book's decimals, plus one more only when needed (a half-cent mid).
  const fine = (v, d) => (Math.abs(Math.round(v * 10 ** d) - v * 10 ** d) < 1e-6 ? d : d + 1);
  const shares = (v) => fmt(v, Number.isInteger(v) ? 0 : Math.min(4, dp(clean(v))));

  function explain(r) {
    const d = priceDigits(r);
    const verb = r.side === 'buy' ? 'buy' : 'sell';
    const touch = r.side === 'buy' ? 'ask' : 'bid';
    const parts = [];
    parts.push(`The spread is ${money(r.spread)} (${fmt(r.spreadPct, 2)}% of the $${fmt(r.mid, fine(r.mid, d))} mid price), so buying ${shares(r.filled || r.qty)} shares and selling them straight back at the quotes costs ${money((r.filled || r.qty) * r.spread)} before fees.`);
    if (r.filled <= 0) {
      parts.push(r.type === 'limit'
        ? `A ${verb} limit at $${fmt(r.limit, d)} is ${r.side === 'buy' ? 'below the best ask' : 'above the best bid'}, so nothing fills now: the order would wait on the book and may never fill.`
        : 'Nothing fills.');
      return parts.join(' ');
    }
    if (r.levelsUsed === 1 && r.slipTotal === 0) {
      parts.push(`All ${shares(r.filled)} shares fill at the best ${touch} of $${fmt(r.best, d)}: the size shown there covers the order.`);
    } else {
      parts.push(`The order uses ${r.levelsUsed} price levels: the average fill is $${fmt(r.avg, fine(r.avg, d) === d ? d : d + 2)} against a best ${touch} of $${fmt(r.best, d)}, so walking the book costs ${money(r.slipTotal)} more than the best quote (${money(r.slipPerShare, fine(r.slipPerShare, d))} a share). The last shares fill at $${fmt(r.lastPrice, d)}.`);
    }
    if (r.reason === 'limit') parts.push(`${shares(r.unfilled)} shares stay unfilled because the next price is past your $${fmt(r.limit, d)} limit; they would wait on the book.`);
    if (r.reason === 'depth') parts.push(`The levels shown hold only ${shares(r.shown)} shares, so ${shares(r.unfilled)} shares would need prices beyond the last level shown.`);
    parts.push(`Against the mid price the order costs ${money(r.vsMidTotal)} (${fmt(r.vsMidBp, 1)} basis points).`);
    return parts.join(' ');
  }

  const PRESETS = {
    lesson: { side: 'buy', qty: '100', type: 'market', limit: '', asks: '50.02 300\n50.03 500\n50.05 800', bids: '49.98 400\n49.97 600\n49.95 900' },
    thin: { side: 'buy', qty: '800', type: 'market', limit: '', asks: '12.40 200\n12.45 300\n12.55 500\n12.80 1000', bids: '12.30 300\n12.25 400\n12.10 800' },
    limit: { side: 'buy', qty: '800', type: 'limit', limit: '12.45', asks: '12.40 200\n12.45 300\n12.55 500\n12.80 1000', bids: '12.30 300\n12.25 400\n12.10 800' },
  };
  const FIELDS = { side: 'bkSide', qty: 'bkQty', type: 'bkType', limit: 'bkLimit', asks: 'bkAsks', bids: 'bkBids' };
  const CHOICES = { side: ['buy', 'sell'], type: ['market', 'limit'] };

  function mount(doc) {
    const box = doc.getElementById('bkBox');
    if (!box) return;
    const f = (id) => doc.getElementById(id);
    const status = f('bkStatus'), out = f('bkResult'), body = f('bkBody');
    let storage = null;
    try { storage = window.localStorage; } catch (e) { storage = null; }
    const read = () => Object.fromEntries(Object.entries(FIELDS).map(([k, id]) => [k, f(id).value]));
    function fill(state) {
      if (!state || typeof state !== 'object') return;
      for (const [k, id] of Object.entries(FIELDS)) {
        const v = state[k];
        if (typeof v !== 'string' || v.length > 1500) continue;
        if (CHOICES[k] && CHOICES[k].indexOf(v) === -1) continue;
        f(id).value = v;
      }
    }
    try { fill(storage && JSON.parse(storage.getItem(STORE) || 'null')); } catch (e) { /* ignore unreadable saved values */ }
    function save() {
      if (!storage) return;
      try { storage.setItem(STORE, JSON.stringify(read())); } catch (e) { /* storage full or blocked */ }
    }
    function cell(tr, text, head) {
      const td = doc.createElement(head ? 'th' : 'td');
      if (head) td.scope = 'row';
      td.textContent = text;
      tr.appendChild(td);
    }
    function syncLimit() {
      const on = f('bkType').value === 'limit';
      f('bkLimit').disabled = !on;
      f('bkLimitWrap').hidden = !on;
    }
    function render() {
      syncLimit();
      const r = analyse(read());
      body.textContent = '';
      if (r.error) {
        status.textContent = r.error;
        status.hidden = false;
        out.hidden = true;
        return;
      }
      status.hidden = true;
      out.hidden = false;
      const d = priceDigits(r);
      f('bkSpread').textContent = money(r.spread);
      f('bkSpreadSub').textContent = `${fmt(r.spreadPct, 2)}% of the mid`;
      f('bkAvg').textContent = r.avg == null ? '—' : `$${fmt(r.avg, fine(r.avg, d) === d ? d : d + 2)}`;
      f('bkAvgSub').textContent = r.avg == null ? 'no fill now' : `best ${r.side === 'buy' ? 'ask' : 'bid'} $${fmt(r.best, d)}`;
      f('bkFilled').textContent = `${shares(r.filled)} of ${shares(r.qty)}`;
      f('bkFilledSub').textContent = r.unfilled > 0 ? `${shares(r.unfilled)} unfilled` : `${r.levelsUsed} price level${r.levelsUsed === 1 ? '' : 's'}`;
      f('bkSlip').textContent = money(r.slipTotal);
      f('bkSlipSub').textContent = `${money(r.vsMidTotal)} vs the mid`;
      f('bkCaption').textContent = r.side === 'buy' ? 'Asks your buy order takes, lowest price first' : 'Bids your sell order takes, highest price first';
      for (const row of r.rows) {
        const tr = doc.createElement('tr');
        if (row.take > 0) tr.className = 'lesson-yours';
        else if (row.beyond) tr.className = 'bk-out';
        cell(tr, `$${fmt(row.price, d)}`, true);
        cell(tr, shares(row.size));
        cell(tr, row.take > 0 ? shares(row.take) : row.beyond ? 'past limit' : '—');
        cell(tr, row.take > 0 ? money(row.cost) : '—');
        body.appendChild(tr);
      }
      f('bkNote').textContent = explain(r);
    }
    function update() { render(); save(); }
    box.addEventListener('input', update);
    box.addEventListener('change', update);
    box.addEventListener('submit', (e) => { e.preventDefault(); update(); });
    box.querySelectorAll('[data-bk-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = PRESETS[btn.getAttribute('data-bk-preset')];
        if (!p) return;
        fill(p);
        update();
      });
    });
    render();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => mount(document));
    else mount(document);
  }

  return { PRESETS, parseNumber, parseLevels, analyse, explain };
});
