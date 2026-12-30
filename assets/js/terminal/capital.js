/* In-page extensions for BIGMONEY and PRIVATE. Use the snapshot already
   displayed on the page. No extra feed, saved holdings or outbound requests. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(() => require('./prodesk-core.js'));
  else root.FynxCapital = factory(() => root.FynxProDesk);
})(globalThis, function (proDesk) {
  'use strict';
  const validDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s && Date.parse(s) <= Date.now();
  const positive = n => Number.isFinite(n) && n > 0;

  // Each published tuple is [ticker, shares, USD value, rounded weight, change].
  // Recompute from the full denominator. Never normalize a partial book to 100%.
  function manager(f) {
    if (!Array.isArray(f?.positions) || !positive(f.value) || !Number.isSafeInteger(f.id) ||
      !validDate(f.period) || !validDate(f.filed) || f.period > f.filed ||
      !/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d{18}\/\d{10}-\d\d-\d{6}-index\.htm$/.test(f.url)) return null;
    const weights = new Map(), seen = new Set();
    for (const row of f.positions) {
      if (!Array.isArray(row)) continue;
      const [symbol, shares, amount] = row;
      if (typeof symbol !== 'string' || !/^[A-Z][A-Z0-9.-]{0,14}$/.test(symbol)) continue;
      if (seen.has(symbol)) { weights.delete(symbol); continue; }
      seen.add(symbol);
      if (positive(shares) && positive(amount) && amount <= f.value) weights.set(symbol, amount / f.value);
    }
    const coverage = [...weights.values()].reduce((n, w) => n + w, 0);
    return !weights.size || coverage > 1 + 1e-8 ? null : {f, weights, coverage};
  }
  function overlap(a, b) {
    if (!a || !b || a.f.period !== b.f.period || a.f.id === b.f.id || a.f.url === b.f.url) return null;
    const rows = [];
    let total = 0;
    for (const [symbol, first] of a.weights) {
      const second = b.weights.get(symbol);
      if (!second) continue;
      const shared = Math.min(first, second);
      rows.push({symbol, first, second, shared});
      total += shared;
    }
    rows.sort((x, y) => y.shared - x.shared || x.symbol.localeCompare(y.symbol));
    return {a, b, rows, total};
  }

  // Benchmark a single initial notice against other issuers of the same type.
  // Exclude all related filings of the target issuer, even on a different day.
  const metrics = [
    ['Amount sold', r => positive(r.sold) ? r.sold : null],
    ['Investors', r => Number.isSafeInteger(r.investors) && r.investors > 0 ? r.investors : null],
    ['Sold / offered', r => !r.indefinite && positive(r.offered) && Number.isFinite(r.sold) &&
      r.sold >= 0 && r.sold <= r.offered ? r.sold / r.offered : null]
  ];
  function benchmark(all, target, match) {
    const P = proDesk();
    const peers = all.filter(r => r.cik !== target.cik && Boolean(r.fund) === Boolean(target.fund) &&
      (match === 'type' || (target[match] && r[match] === target[match])));
    const stats = metrics.map(([label, read]) => {
      const values = peers.map(read).filter(Number.isFinite), value = read(target);
      return {label, value, n: values.length, q1: P.quantile(values, .25), median: P.median(values),
        q3: P.quantile(values, .75), rank: P.percentileRank(values, value)};
    });
    const nearest = positive(target.sold) ? peers.filter(r => positive(r.sold))
      .sort((x, y) => Math.abs(x.sold - target.sold) - Math.abs(y.sold - target.sold)).slice(0, 5) : [];
    return {peers, stats, nearest};
  }

  function section(T, title, subtitle) {
    const box = T.el('details', 'fx-cap'), summary = T.el('summary', '', title);
    summary.append(T.el('span', '', subtitle));
    box.append(summary);
    return box;
  }
  function meter(T, value, label, max = 1) {
    const wrap = T.el('span', 'cap-meter'), fill = T.el('i');
    fill.style.width = Math.min(100, value / max * 100) + '%';
    wrap.append(fill, T.el('b', '', label));
    return wrap;
  }
  function managers(T, funds, selected) {
    const {el} = T, K = T.ProDesk;
    if (!K) return null;
    const choices = funds.map(manager).filter(Boolean);
    const box = section(T, 'Compare manager holdings', 'SEC 13F · shared tickers and weights');
    const link = K.ext('Analyze my own funds', '/tools/portfolio-tracker');
    let first = choices.find(m => m.f.id === selected?.id) || choices[0];
    if (choices.length < 2 || (selected && first.f.id !== selected.id)) {
      box.append(el('p', '', 'Matched holdings are unavailable for this selection.'), link);
      return box;
    }
    const bar = el('div', 'pd-bar'), results = el('div'), peer = el('div');
    const left = K.select('Manager', choices.map(m => [m.f.id, m.f.name]), first.f.id, id => {
      first = choices.find(m => String(m.f.id) === id);
      compare();
    });
    if (!selected) bar.append(left);
    bar.append(peer, K.ext('Find funds by holding', '/markets/funds#holdings'), link);
    box.append(bar, results);
    function compare() {
      const pairs = choices.map(b => overlap(first, b)).filter(Boolean).sort((a, b) => b.total - a.total);
      peer.replaceChildren();
      if (!pairs.length) {
        results.replaceChildren(el('p', '', 'No second manager with matched holdings for ' + first.f.period + '.'));
        return;
      }
      const options = pairs.map(({b, total}) => [b.f.id, b.f.name + ' · ' + K.pct(total, 2)]);
      peer.append(K.select('Compare with', options, pairs[0].b.f.id, id => draw(pairs.find(p => String(p.b.f.id) === id))));
      draw(pairs[0]);
    }
    function draw({a, b, rows, total}) {
      const stats = el('div', 'cap-stats'), sources = el('div', 'pd-bar');
      const item = (label, text, sub) => {
        const tile = el('div');
        tile.append(el('span', '', label), el('strong', '', text), el('small', '', sub));
        stats.append(tile);
      };
      item('Shared weight', K.pct(total, 2), rows.length + ' shared tickers');
      for (const {f, weights, coverage} of [a, b]) {
        item(f.name, K.pct(coverage, 2), weights.size + ' tickers mapped');
        sources.append(K.ext(f.name + ' · filed ' + f.filed + (f.kept ? ' · cached' : ''), f.url));
      }
      const table = el('div');
      let limit = 15;
      function more() {
        const visible = rows.slice(0, limit);
        table.replaceChildren(K.table(['Ticker', a.f.name, b.f.name, 'Shared weight'], visible.map(r => [
          K.goLink(r.symbol, 'des', r.symbol.replace('.', '-')), K.pct(r.first, 3), K.pct(r.second, 3),
          meter(T, r.shared, K.pct(r.shared, 3), rows[0].shared)
        ]), {caption: 'Shared positions, ranked by smaller weight', stick: true}));
        if (rows.length > limit) table.append(T.btn('Show more positions', 'fx-chip', () => { limit += 25; more(); }));
      }
      if (rows.length) {
        more();
        sources.append(K.csvBtn('fynx-manager-overlap.csv', () => [
          ['Quarter end', 'Symbol', a.f.name + ' (%)', b.f.name + ' (%)', 'Shared weight (%)', 'First filing', 'Second filing'],
          ...rows.map(r => [a.f.period, r.symbol, 100 * r.first, 100 * r.second, 100 * r.shared, a.f.url, b.f.url])
        ]));
      } else table.append(el('p', '', 'No common tickers among the matched positions.'));
      results.replaceChildren(stats, el('p', '', 'Quarter ended ' + a.f.period +
        '. Shared weight sums the smaller reported weight for each matched ticker. Unmatched positions are excluded, so this is a minimum. Weights use reported long positions only.'),
        table, sources);
    }
    box.addEventListener('toggle', () => { if (box.open && !results.childNodes.length) compare(); });
    return box;
  }

  function rounds(T, all, rows, state) {
    const {el} = T, K = T.ProDesk, P = proDesk();
    const box = section(T, 'Benchmark a private offering', 'SEC Form D · size, participation and progress');
    const bar = el('div', 'pd-bar'), filters = el('div'), results = el('div');
    let target = rows.find(r => r.accession === state.chosen) || rows[0];
    function controls() {
      const options = [['type', target.fund ? 'All funds' : 'All companies']];
      for (const [key, label] of [['industry', 'Industry'], ['security', 'Security'], ['state', 'State']]) {
        if (target[key]) options.push([key, label + ' · ' + target[key]]);
      }
      state.match = options.some(([id]) => id === state.match) ? state.match : (target.industry ? 'industry' : 'type');
      filters.replaceChildren(K.select('Peers', options, state.match, v => { state.match = v; draw(); }));
      draw();
    }
    function draw() {
      const {peers, stats, nearest} = benchmark(all, target, state.match);
      const formats = [K.usd, n => Number.isFinite(n) ? n.toLocaleString('en-US') : '—', n => K.pct(n)];
      const label = target.fund ? 'fund' : 'company';
      results.replaceChildren(el('p', '', target.name + ' · filed ' + target.filed + ' · ' + peers.length +
        ' other ' + label + ' notices from this snapshot. Search above narrows the target list only.'),
        K.table(['Metric', 'Target', 'Peers', '25th', 'Median', '75th', 'Percentile'], stats.map((s, i) => {
          const fmt = formats[i];
          return [s.label, fmt(s.value), s.n, fmt(s.q1), fmt(s.median), fmt(s.q3),
            s.rank === null ? '—' : meter(T, s.rank, K.pct(s.rank, 0))];
        }), {caption: 'Form D peer quartiles', stick: true}),
        el('p', '', 'Positive sales and investor counts only. Progress requires a fixed offering and a valid reported sale. Percentiles need five peer observations and give ties half weight. Sales do not measure valuation or fund returns.'));
      if (nearest.length) results.append(el('h4', '', 'Closest reported sales'),
        K.table(['Issuer', 'Amount sold', 'Industry', 'State', 'Filed'], nearest.map(r => [
          {n: K.goLink(r.name, 'private', 'cik' + r.cik + '-' + r.accession), cls: 'wrap'},
          K.usd(r.sold), r.industry, r.state, K.ext(r.filed, P.filingURL(r.cik, r.accession))
        ]), {left: [2], caption: 'Peers by absolute difference in reported sales'}));
      const actions = el('div', 'pd-bar');
      actions.append(K.ext('Target filing', P.filingURL(target.cik, target.accession)),
        K.ext('Private fund returns calculator', '/tools/private-fund-returns'));
      if (peers.length) actions.append(K.csvBtn('fynx-offering-peers.csv', () => [
        ['Role', 'Issuer', 'Industry', 'State', 'Security', 'Sold USD', 'Investors', 'Sold / offered (%)', 'Filed', 'SEC'],
        ...[target, ...peers].map(r => [r === target ? 'Target' : 'Peer', r.name, r.industry, r.state, r.security,
          r.sold, r.investors, metrics[2][1](r) === null ? null : 100 * metrics[2][1](r), r.filed, P.filingURL(r.cik, r.accession)])
      ], 'Download peer group'));
      results.append(actions);
    }
    box.append(bar, results);
    function setup() {
      if (bar.childNodes.length) return;
      const options = rows.map(r => [r.accession, r.name + ' · ' + r.filed + ' · ' + K.usd(r.sold)]);
      bar.append(K.select('Offering', options, target.accession, v => {
        target = rows.find(r => r.accession === v);
        state.chosen = v;
        controls();
      }), filters);
      controls();
    }
    box.addEventListener('toggle', () => { state.expanded = box.open; if (box.open) setup(); });
    if (state.expanded) { box.open = true; setup(); }
    return box;
  }
  return {manager, overlap, benchmark, managers, rounds};
});
