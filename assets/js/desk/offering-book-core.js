/* Hypothetical primary equity demand. All monetary amounts are integer USD cents.
 * Quantities and prices are bounded so every gross proceeds value is an exact integer. */
(function (root) {
  'use strict';
  function quantity(raw, label) {
    const value = String(raw).trim();
    if (!/^\d+$/.test(value) || +value < 1 || +value > 1e9) {
      throw new Error(label + ' must be a whole number from 1 to 1,000,000,000.');
    }
    return Number(value);
  }

  function hundredths(raw, label, min, max) {
    const text = String(raw).trim();
    if (!/^(?:\d+|\d*\.\d{1,2})$/.test(text)) {
      throw new Error(label + ' needs a nonnegative number with up to two decimal places.');
    }
    const [whole, fraction = ''] = text.split('.');
    const units = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
    if (units < min || units > max) throw new Error(label + ' must be between ' + min / 100 + ' and ' + max / 100 + '.');
    return units;
  }

  function parse(raw) {
    const offered = quantity(raw.offered, 'Shares offered');
    const existing = quantity(raw.existing, 'Existing shares');
    const low = hundredths(raw.low, 'Range low', 1, 5000000);
    const high = hundredths(raw.high, 'Range high', 1, 5000000);
    if (high < low) throw new Error('Range high must be at least the range low.');
    const price = hundredths(raw.price, 'Test price', low, high);
    const bps = hundredths(raw.fee, 'Variable fee (%)', 0, 10000);
    const fixed = hundredths(raw.fixed, 'Fixed costs', 0, 1e14);
    const ids = new Set(), orders = [];
    const lines = String(raw.book || '').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      if (orders.length >= 300) throw new Error('Use up to 300 hypothetical orders.');
      const where = 'Line ' + (i + 1);
      const fields = line.split(line.includes(',') ? /\s*,\s*/ : /\s+/);
      const id = fields[0].toUpperCase();
      if (fields.length !== 3 || !/^[A-Z]{1,3}-?[0-9]{1,8}$/.test(id)) {
        throw new Error(where + ' needs an anonymous code like A01, a whole share quantity and a limit price. Omit currency signs and thousands separators.');
      }
      if (ids.has(id)) throw new Error(where + ' repeats an earlier ID. Give each order its own anonymous code.');
      ids.add(id);
      orders.push({id, shares: quantity(fields[1], where + ' quantity'), limit: hundredths(fields[2], where + ' limit', 1, 5000000)});
    }
    if (!orders.length) throw new Error('Add at least one hypothetical order.');
    return {offered, existing, low, high, price, bps, fixed, orders};
  }

  function scenario(book, price) {
    if (!Number.isInteger(price) || price < book.low || price > book.high) throw new Error('Choose a price within the indicative range.');
    let demand = 0, count = 0;
    for (const order of book.orders) {
      if (order.limit >= price) {
        demand += order.shares;
        count++;
      }
    }
    const sold = Math.min(book.offered, demand);
    const gross = sold * price;
    // Round the aggregate percentage fee once, half up to the nearest cent.
    const variable = Number((BigInt(gross) * BigInt(book.bps) + 5000n) / 10000n);
    return {price, count, demand, sold, coverage: demand / book.offered,
      excess: demand - sold, unsold: book.offered - sold, gross, variable, net: gross - variable - book.fixed,
      dilution: sold / (book.existing + sold) * 100};
  }

  function ladder(book) {
    const prices = new Set([book.low, book.price, book.high]);
    for (const {limit} of book.orders) {
      if (limit >= book.low && limit <= book.high) prices.add(limit);
    }
    return [...prices].sort((a, b) => a - b).map(price => scenario(book, price));
  }

  function allocate(book, price) {
    const {sold, demand} = scenario(book, price);
    const divisor = BigInt(demand || 1);
    let remaining = sold;
    const orders = book.orders.map((order, index) => {
      const eligible = order.limit >= price;
      const numerator = eligible ? BigInt(order.shares) * BigInt(sold) : 0n;
      const allocated = Number(numerator / divisor);
      remaining -= allocated;
      return {...order, index, eligible, allocated, remainder: Number(numerator % divisor)};
    });
    const priority = orders.filter(o => o.eligible).sort((a, b) => b.remainder - a.remainder || a.index - b.index);
    for (let i = 0; i < remaining; i++) priority[i].allocated++;
    return orders;
  }

  const api = {parse, scenario, ladder, allocate};
  root.FynxOfferingBook = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(globalThis);
