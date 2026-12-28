/* Annual US goods by Census partner and end use. Each direction has its own codebook. */
(function (root) {
  'use strict';

  // Reconcile against the independently published World Total for every end use.
  function valid(data) {
    if (!data || data.currency !== 'USD' || !/^\d{4}-\d\d-\d\d$/.test(data.snapshot)) return false;
    return ['imports', 'exports'].every(key => {
      const series = data[key];
      if (!series?.partners || !series.products || !Object.keys(series.products).length ||
          !Array.isArray(series.years) || series.years.length !== 2 || !Number.isInteger(series.years[0]) ||
          series.years[0] + 1 !== series.years[1] || series.years[1] !== data.imports.years[1]) return false;
      return Object.entries(series.products).every(([end, product]) => {
        if (!/^\d{5}$/.test(end) || !product?.name || !Array.isArray(product.rows)) return false;
        const seen = new Set();
        let prior = 0, current = 0;
        for (const row of product.rows) {
          if (!Array.isArray(row)) return false;
          const [code, a, b] = row;
          if (seen.has(code) || !/^\d{4}$/.test(code) || code === '0000' || !series.partners[code] ||
              !Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < 0 || b < 0) return false;
          seen.add(code);
          prior += a;
          current += b;
        }
        return prior === product.world?.[0] && current === product.world[1] && current > 0;
      });
    });
  }

  const growth = (a, b) => a > 0 ? (b - a) / a * 100 : null;

  function profile(series, end = '') {
    const byPartner = new Map();
    let prior = 0, total = 0;
    for (const [code, product] of Object.entries(series.products)) {
      if (!code.startsWith(end)) continue;
      prior += product.world[0];
      total += product.world[1];
      for (const [id, a, b] of product.rows) {
        const partner = byPartner.get(id) || {id, name: series.partners[id], previous: 0, value: 0, mix: []};
        partner.previous += a;
        partner.value += b;
        if (b > 0) partner.mix.push({name: product.name, code, value: b});
        byPartner.set(id, partner);
      }
    }
    if (!total) return null;
    const rows = [...byPartner.values()].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
    let hhi = 0, priorHHI = 0, topThree = 0;
    rows.forEach((row, i) => {
      row.rank = i + 1;
      row.share = row.value / total * 100;
      row.change = growth(row.previous, row.value);
      row.shift = prior ? row.share - row.previous / prior * 100 : null;
      hhi += row.share ** 2;
      if (prior) priorHHI += (row.previous / prior * 100) ** 2;
      if (i < 3) topThree += row.share;
      row.mix.sort((a, b) => b.value - a.value);
    });
    return {rows, total, prior, change: growth(prior, total), hhi, priorHHI: prior ? priorHHI : null, topThree};
  }

  function filter(rows, query, order) {
    const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
    const hits = rows.filter(row => words.every(q => row.name.toLowerCase().includes(q) || row.id.includes(q)));
    if (order === 'gain') hits.sort((a, b) => (b.value - b.previous) - (a.value - a.previous));
    if (order === 'loss') hits.sort((a, b) => (a.value - a.previous) - (b.value - b.previous));
    if (order === 'name') hits.sort((a, b) => a.name.localeCompare(b.name));
    return hits;
  }

  function disruption(row, reduction) {
    if (!Number.isFinite(reduction) || reduction < 0 || reduction > 100) return null;
    return {exposed: row.value * reduction / 100, share: row.share * reduction / 100};
  }

  function tariff({customs, logistics, units, before, after}) {
    if (![customs, logistics, units, before, after].every(n => Number.isFinite(n) && n >= 0)
        || customs < .01 || customs > 1e12 || logistics > 1e12 || !Number.isSafeInteger(units) ||
        units < 1 || units > 1e9 || before > 1000 || after > 1000) return null;
    function costs(rate) {
      const duty = customs * rate / 100;
      const total = customs + logistics + duty;
      return {duty, total, unit: total / units};
    }
    const base = costs(before);
    const scenario = costs(after);
    const delta = customs * (after - before) / 100;
    return {base, scenario, delta, perUnit: delta / units, change: delta / base.total * 100};
  }

  const api = {valid, profile, filter, disruption, tariff};
  root.FynxTradeFlows = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(globalThis);
