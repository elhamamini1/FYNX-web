/* FYNX investing tools: the pure maths behind Stock Ideas, Fair Value, Dividends, Portfolio Checkup, Market Valuation,
 * Social Security and required withdrawals. The free pages and the Terminal share this one file, so their numbers agree.
 * Figures come from scanner.json (delayed prices) and quality.json (annual SEC figures, thousands of dollars).
 * A missing figure stays missing: it never counts as zero, and a company never passes a test that needs it. */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxInvesting = api; })(typeof globalThis === 'undefined' ? this : globalThis, function () {
  'use strict';
  const finite = v => typeof v === 'number' && Number.isFinite(v), known = (...v) => v.every(finite), div = (a, b) => known(a, b) && b > 0 ? a / b : null, pc = v => v === null ? null : v * 100;
  const median = list => { const s = list.filter(finite).sort((a, b) => a - b); return s.length ? s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2 : null; };
  const FINANCIAL = new Set(['Finance', 'Real Estate']), ASSET_HEAVY = new Set(['Finance', 'Real Estate', 'Utilities']);

  /* ------------------------------------------------ one company */
  // Yearly growth between the newest figure and one up to five years older. Both ends must be positive.
  function growth(list, most = 5, least = 3) { if (!list || !(list[0] > 0)) return null; for (let n = Math.min(most, list.length - 1); n >= least; n--) if (list[n] > 0) return {rate: (Math.pow(list[0] / list[n], 1 / n) - 1) * 100, years: n}; return null; }
  function piotroski(f) {
    const g = (k, i = 0) => f[k]?.[i] ?? null, ratio = (a, b) => div(a, b), up = (a, b) => known(a, b) ? a > b : null;
    const roa = ratio(g('netIncome'), g('assets')), roa1 = ratio(g('netIncome', 1), g('assets', 1)), cfo = g('cashFlow');
    const tests = [
      ['Made a profit', finite(g('netIncome')) ? g('netIncome') > 0 : null], ['Brought in cash from the business', finite(cfo) ? cfo > 0 : null],
      ['Earned more on its assets than last year', up(roa, roa1)], ['Cash earned is more than profit', known(cfo, g('netIncome')) ? cfo > g('netIncome') : null],
      ['Less long-term debt for its size', known(g('assets'), g('assets', 1)) && (g('debt') === null) === (g('debt', 1) === null) ? (g('debt') === null ? null : g('debt') / g('assets') <= g('debt', 1) / g('assets', 1)) : null],
      ['Easier to pay short-term bills', up(ratio(g('current'), g('currentDebts')), ratio(g('current', 1), g('currentDebts', 1)))], ['Did not add shares', known(g('shares'), g('shares', 1)) ? g('shares') <= g('shares', 1) * 1.002 : null],
      ['Higher gross margin', up(ratio(g('gross'), g('revenue')), ratio(g('gross', 1), g('revenue', 1)))], ['More sales from its assets', up(ratio(g('revenue'), g('assets')), ratio(g('revenue', 1), g('assets', 1)))]];
    return {tests, score: tests.filter(t => t[1] === true).length, known: tests.filter(t => t[1] !== null).length};
  }
  /* r: a scanner row. f: a quality.json company. */
  function company(r, f, dps) {
    const cap = r[5] > 0 ? r[5] : null, price = r[2], base = {symbol: r[0], name: String(r[1]).replace(/^(.*) \(The\)$/, 'The $1').replace(/ (Common|Ordinary) (Stock|Shares)\b.*$/, ''), price, change: r[3], volume: r[4], cap, sector: r[6] || 'Not classified', industry: r[7] || '', country: r[8] || '', facts: f || null, dps: dps || null};
    if (!f || !cap || !(price > 0)) return {...base, usable: false, streak: streak(dps?.slice(1))};
    const g = (k, i = 0) => finite(f[k]?.[i]) ? f[k][i] * 1000 : null, fin = FINANCIAL.has(base.sector), assets = g('assets'), equity = g('equity'), liabilities = g('liabilities') ?? (known(assets, equity) ? assets - equity : null);
    const ni = g('netIncome'), sales = g('revenue'), revenue = fin && sales > 0 && Math.abs(ni) > sales * .8 ? null : sales, ebit = g('operating'), cfo = g('cashFlow'), capex = g('capex'), long = g('debt'), debtNow = g('debtNow'), debt = long === null && debtNow === null ? null : (long || 0) + (debtNow || 0), cash = g('cash'), ca = g('current'), cl = g('currentDebts'), shares = g('shares');
    // Company size from the price list and from the filing should agree. A whole-number gap is a share split since the report,
    // or foreign shares that trade in bundles, and the price list is right. Any other gap would make every ratio misleading.
    const agree = finite(shares) ? price * shares / cap : null, times = agree ? agree < 1 ? 1 / agree : agree : 1, bundle = times > 1.7 && [2, 3, 4, 5, 6, 7, 8, 10, 15, 20, 25, 30, 40, 50].some(n => Math.abs(times / n - 1) < (n < 6 ? .05 : .025)), usable = agree === null ? !!(f.revenue || f.netIncome) : agree > .6 && agree < 1.7 || bundle;
    // Some companies report debt only under their own labels. Then everything owed beyond a year stands in for it.
    const owed = debt ?? (known(liabilities, cl) ? liabilities - cl : liabilities), fcf = known(cfo, capex) ? cfo - capex : null, ev = !fin && known(debt,cash) ? cap + debt - cash : null, wc = known(ca, cl) ? ca - cl : null, plant = g('plant'), tied = known(wc, plant) ? Math.max(0, wc - (cash || 0)) + plant : null;
    const z = !ASSET_HEAVY.has(base.sector) && known(wc, assets, ebit, liabilities) && finite(g('retained')) && assets > 0 && liabilities > 0 ? 1.2 * wc / assets + 1.4 * g('retained') / assets + 3.3 * ebit / assets + .6 * cap / liabilities + (revenue || 0) / assets : null;
    const profit5 = growth(f.netIncome), sales5 = growth(f.revenue), paid = g('dividends'), bought = g('buybacks'), pio = piotroski(f);
    const count = shares && usable && !bundle ? shares : cap / price, per = dps?.[1], cashYield = finite(paid) && paid >= 0 ? paid / cap * 100 : null, yieldNow = cashYield ?? (per > 0 && !(times > 1.7) ? per / price * 100 : null), out = cashYield === null && yieldNow !== null ? yieldNow / 100 * cap : paid;
    return {...base, usable, agree, count, year: f.year, owed, guess: debt === null && finite(owed), ni, ebitWas: g('operating', 1), revenue, ebit, fcf, cfo, debt, cash, equity, assets, liabilities, wc, ca, paid: out, bought, ev,
      pe: ni > 0 ? cap / ni : null, pb: equity > 0 ? cap / equity : null, ps: revenue > 0 ? cap / revenue : null, eps: finite(ni) ? ni / count : null, book: finite(equity) ? equity / count : null,
      earningsYield: ev > 0 && finite(ebit) ? ebit / ev * 100 : null, roc: tied > 0 && finite(ebit) ? ebit / tied * 100 : null, roe: pc(div(ni, equity)), margin: pc(div(ni, revenue)), gross: pc(div(g('gross'), revenue)), grossWas: pc(div(g('gross', 1), g('revenue', 1))),
      fcfYield: finite(fcf) ? fcf / cap * 100 : null, currentRatio: div(ca, cl), debtEquity: div(debt, equity), debtYears: finite(debt) && fcf > 0 ? debt / fcf : null, sales1: revenue > 0 && g('revenue', 1) > 0 ? (revenue / g('revenue', 1) - 1) * 100 : null,
      profit5, sales5, peg: ni > 0 && profit5?.rate > 0 ? cap / ni / profit5.rate : null, shareChange: known(shares, g('shares', 1)) ? (shares / g('shares', 1) - 1) * 100 : null,
      yield: yieldNow, payout: finite(out) && ni > 0 ? out / ni * 100 : null, cashPayout: finite(out) && fcf > 0 ? out / fcf * 100 : null, returned: finite(out) || finite(bought) ? ((out || 0) + (bought || 0)) / cap * 100 : null,
      // Extreme ratios usually mean the company changed after its report: a spin-off, a sale or a price collapse.
      odd: usable && (ni > 0 && cap / ni < 4 || fcf > 0 && fcf / cap > .3 || yieldNow > 14),
      profitable5: f.netIncome?.length >= 5 ? f.netIncome.slice(0, 5).every(v => v > 0) : null, z, pio, streak: streak(dps?.slice(1))};
  }
  /* One line per company: when a company has several share classes, the most traded one is kept. */
  function universe(scan, quality, dividends) {
    const best = new Map();
    for (const r of scan?.stocks?.rows || []) { const f = quality?.companies?.[r[0]], key = f ? f.cik : r[0], old = best.get(key); if (!old || (r[4] || 0) > (old[4] || 0)) best.set(key, r); }
    return [...best.values()].map(r => company(r, quality?.companies?.[r[0]], dividends?.companies?.[r[0]]));
  }
  const lookup = (scan, quality, dividends, symbol) => { const s = String(symbol || '').toUpperCase().trim().replace(/[\/-]/, '.'), r = (scan?.stocks?.rows || []).find(x => x[0].replace(/[\/-]/, '.') === s); return r ? company(r, quality?.companies?.[r[0]] || quality?.companies?.[s], dividends?.companies?.[r[0]] || dividends?.companies?.[s]) : null; };

  /* ------------------------------------------------ dividends */
  // How many years in a row the yearly dividend per share rose, newest first. A year with no rise ends the count.
  function streak(d) { if (!d?.length) return null; let raised = 0; while (raised + 1 < d.length && d[raised] > d[raised + 1] * 1.0005) raised++; let kept = 0; while (kept + 1 < d.length && d[kept] >= d[kept + 1] * .9995) kept++; const n = Math.min(5, d.length - 1); return {raised, kept, paid: d.length, rate: n >= 3 && d[n] > 0 && !d.slice(0, n).some((v, i) => v < d[i + 1] * .55) ? (Math.pow(d[0] / d[n], 1 / n) - 1) * 100 : null, capped: raised === d.length - 1}; }
  // Income plan. Dividends arrive yearly, taxed, then buy more shares when reinvested. Price and dividend grow at their own rates.
  const INCOME = {amount: ['Money invested', 0, 1e12], monthly: ['Added each month', 0, 1e9], yield: ['Dividend yield', 0, 30], growth: ['Dividend growth a year', -50, 50], price: ['Share price growth a year', -50, 50], tax: ['Tax on dividends', 0, 60], years: ['Years', 1, 60]};
  function check(fields, i) { for (const [k, [label, min, max]] of Object.entries(fields)) { if (!finite(i[k])) return `${label}: enter a number.`; if (i[k] < min || i[k] > max) return `${label}: use a value from ${min.toLocaleString('en-US')} to ${max.toLocaleString('en-US')}.`; } return null; }
  function income(i) {
    const error = check(INCOME, i) || (Number.isInteger(i.years) ? null : 'Years: use a whole number.'); if (error) return {error};
    let price = 100, dps = i.yield, held = i.amount / price, cash = 0, put = i.amount; const rows = [];
    for (let y = 1; y <= i.years; y++) {
      const end = price * (1 + i.price / 100), bought = i.monthly * 12 / ((price + end) / 2 || 1), gross = (held + bought / 2) * dps, net = gross * (1 - i.tax / 100); put += i.monthly * 12; held += bought; price = end;
      if (i.reinvest) held += price > 0 ? net / price : 0; else cash += net;
      rows.push({year: y, income: gross, net, value: held * price, cash, put}); dps *= 1 + i.growth / 100;
    }
    const last = rows.at(-1), first = rows[0]; return {rows, total: last.value + last.cash, put, last, first, onCost: put > 0 ? last.income / put * 100 : null, received: rows.reduce((a, r) => a + r.net, 0)};
  }

  /* ------------------------------------------------ Stock Ideas */
  const big = c => c.usable && c.cap >= 3e8, low = (a, b) => finite(a) && a <= b, high = (a, b) => finite(a) && a >= b;
  // Two rankings added together: cheap against operating profit, and a high return on the money the business uses.
  function goodAndCheap(list) { const pool = list.filter(c => big(c) && !ASSET_HEAVY.has(c.sector) && c.earningsYield > 0 && c.roc > 0 && c.ebitWas > 0 && !c.odd), at = key => { let place = 0, last = null; return new Map([...pool].sort((a, b) => b[key] - a[key]).map((c, i) => { if (c[key] !== last) { place = i + 1; last = c[key]; } return [c.symbol, place]; })); }, a = at('earningsYield'), b = at('roc'); return pool.map(c => ({...c, rank: a.get(c.symbol) + b.get(c.symbol)})).sort((x, y) => x.rank - y.rank).slice(0, 50); }
  const COL = {rank: ['Rank total', 0, ''], earningsYield: ['Operating profit / price', 1, '%'], roc: ['Return on capital', 0, '%'], pe: ['P/E', 1, ''], pb: ['Price / book', 1, ''], currentRatio: ['Current ratio', 1, ''], fcfYield: ['Free cash flow yield', 1, '%'], roe: ['Return on equity', 0, '%'], margin: ['Net margin', 1, '%'], debtEquity: ['Debt / equity', 2, ''], peg: ['P/E to growth', 2, ''], profitRate: ['Profit growth a year', 0, '%'], salesRate: ['Sales growth a year', 0, '%'], score: ['Health score of 9', 0, ''], returned: ['Paid to owners', 1, '%'], shareChange: ['Change in shares', 1, '%'], yield: ['Dividend yield', 1, '%'], raised: ['Years of rises', 0, ''], payout: ['Share of profit paid', 0, '%'], z: ['Z-score', 1, ''], cushion: ['Price / net current assets', 2, ''], marginDrop: ['Gross margin change', 1, ' pts'], fromLow: ['Above one-year low', 0, '%'], sales1: ['Sales growth', 1, '%']};
  const IDEAS = [
    {id: 'good-cheap', group: 'Value', name: 'Good and cheap', line: 'Strong businesses at a low price for their operating profit', cols: ['rank', 'earningsYield', 'roc'], pick: goodAndCheap, rule: 'Ranks every company twice: operating profit against company value including debt, and operating profit against the working capital and equipment it uses. The two ranks are added and the lowest totals come first. Operating profit must be positive in both of the last two years. Joel Greenblatt described this method in 2005. Banks, property and utilities are left out, because debt is part of how they work.'},
    {id: 'graham', group: 'Value', name: 'Careful value', line: 'Low price, little debt, five years of profit', cols: ['pe', 'pb', 'currentRatio', 'yield'], sort: ['pe', 1], rule: 'P/E of 15 or less, P/E times price to book of 22.5 or less, short-term assets at least twice short-term bills, long-term debt smaller than working capital, and a profit in each of the last five years. Based on Benjamin Graham’s rules for a careful investor.', test: c => big(c) && low(c.pe, 15) && finite(c.pb) && c.pe * c.pb <= 22.5 && high(c.currentRatio, 2) && c.wc > (c.debt || 0) && c.profitable5 === true},
    {id: 'net-net', group: 'Value', name: 'Below net current assets', line: 'Priced under cash, stock and bills owed, minus all debts', cols: ['cushion', 'pb', 'currentRatio'], sort: ['cushion', 1], rule: 'Company value is below its short-term assets minus everything it owes. These are usually small, troubled or thinly traded companies, and many keep losing money. Company value is at least $20 million here.', test: c => c.usable && c.cap >= 2e7 && !FINANCIAL.has(c.sector) && c.cushion > 0 && c.cushion < 1},
    {id: 'cash', group: 'Value', name: 'Cash machines', line: 'A lot of spare cash for the price', cols: ['fcfYield', 'pe', 'debtEquity'], sort: ['fcfYield', -1], rule: 'Free cash flow is at least 8% of company value, and the company made a profit. Free cash flow is cash from the business minus spending on equipment and buildings.', test: c => big(c) && !FINANCIAL.has(c.sector) && high(c.fcfYield, 8) && c.ni > 0},
    {id: 'near-low', group: 'Value', name: 'Profitable, near a one-year low', line: 'S&P 500, Nasdaq 100 and Dow members that have fallen', cols: ['fromLow', 'pe', 'roe'], sort: ['fromLow', 1], needs: 'lows', rule: 'Within 8% of the lowest weekly close of the past year, with a profit in each of the last five years and a return on equity above 10%. A falling price often has a reason, so read the news first.', test: c => big(c) && low(c.fromLow, 8) && c.profitable5 === true && high(c.roe, 10)},
    {id: 'quality', group: 'Quality', name: 'High quality', line: 'High returns, good margins, manageable debt', cols: ['roe', 'gross', 'fcfYield', 'debtEquity'], sort: ['cap', -1], rule: 'Return on equity above 15%, gross margin above 40%, positive free cash flow, debt that three years of free cash flow could repay, and five straight years of profit.', test: c => big(c) && high(c.roe, 15) && high(c.gross, 40) && c.fcf > 0 && (c.debt === null || low(c.debtYears, 3)) && c.profitable5 === true},
    {id: 'improving', group: 'Quality', name: 'Improving finances', line: 'Pass at least 8 of 9 year-over-year health tests', cols: ['score', 'pe', 'pb', 'sales1'], sort: ['score', -1], rule: 'Nine yes-or-no tests of profit, debt and efficiency against the year before, published by accounting professor Joseph Piotroski in 2000. All nine figures must be known.', test: c => big(c) && !FINANCIAL.has(c.sector) && c.pio?.known === 9 && c.pio.score >= 8},
    {id: 'growth-price', group: 'Growth', name: 'Growth at a fair price', line: 'Profit growing 10% to 40% a year, P/E no higher than growth', cols: ['peg', 'pe', 'profitRate', 'salesRate'], sort: ['peg', 1], rule: 'Profit grew 10% to 40% a year over three to five years, sales grew too, and P/E divided by that growth is 1 or less. Peter Lynch made this comparison popular. Past growth may not continue, and a year of unusually low profit can make growth look better than it is.', test: c => big(c) && c.profitRate >= 10 && c.profitRate <= 40 && low(c.peg, 1) && c.salesRate > 3 && c.profitable5 === true},
    {id: 'fast', group: 'Growth', name: 'Fast growers', line: 'Sales up 25% or more, and already profitable', cols: ['sales1', 'salesRate', 'margin', 'ps'], sort: ['sales1', -1], rule: 'Sales rose at least 25% in the latest year and at least 15% a year over three to five years, and the company made a profit. Company value is at least $1 billion.', test: c => c.usable && c.cap >= 1e9 && !FINANCIAL.has(c.sector) && high(c.sales1, 25) && high(c.salesRate, 15) && c.ni > 0},
    {id: 'raisers', group: 'Income', name: 'Dividend raisers', line: 'Raised the yearly dividend 10 or more years in a row', cols: ['raised', 'yield', 'payout'], sort: ['raised', -1], needs: 'dividends', rule: 'Dividends per share rose in at least ten straight annual reports. A share split can shorten the count, so some long records are missing.', test: c => c.usable && c.cap >= 1e9 && c.streak?.raised >= 10},
    {id: 'covered', group: 'Income', name: 'High yield, well covered', line: 'Pays 4% or more, with cash to spare', cols: ['yield', 'payout', 'cashPayout', 'debtEquity'], sort: ['yield', -1], rule: 'Dividend yield of 4% to 12%, with less than 75% of both profit and free cash flow paid out.', test: c => big(c) && c.yield >= 4 && c.yield <= 12 && low(c.payout, 75) && low(c.cashPayout, 75)},
    {id: 'owners', group: 'Income', name: 'Pays its owners', line: 'Dividends plus buybacks above 6% of company value', cols: ['returned', 'yield', 'shareChange', 'fcfYield'], sort: ['returned', -1], rule: 'Dividends and share buybacks together are worth at least 6% of company value, free cash flow covered them, and the number of shares fell.', test: c => big(c) && high(c.returned, 6) && c.shareChange < 0 && c.fcf >= (c.paid || 0) + (c.bought || 0)},
    {id: 'strain', group: 'Warning signs', name: 'Under strain', line: 'Weak balance sheets, by a well-known warning score', cols: ['z', 'debtEquity', 'fcfYield', 'margin'], sort: ['z', 1], warn: true, rule: 'Altman Z-score below 1.8 and negative free cash flow. Edward Altman built the score in 1968 to flag a higher risk of bankruptcy at manufacturers. It is a prompt to look closer, not a prediction.', test: c => c.usable && c.cap >= 1e9 && c.z !== null && c.z < 1.8 && c.fcf < 0},
    {id: 'squeeze', group: 'Warning signs', name: 'Shrinking margins', line: 'Gross margin fell by 5 points or more', cols: ['marginDrop', 'gross', 'sales1', 'pe'], sort: ['marginDrop', 1], warn: true, rule: 'Gross margin fell at least 5 percentage points from the year before. Rising costs, price cuts or a change in what the company sells can all cause it.', test: c => c.usable && c.cap >= 1e9 && low(c.marginDrop, -5) && c.marginDrop > -60}
  ];
  COL.gross = ['Gross margin', 0, '%']; COL.ps = ['Price / sales', 1, '']; COL.cashPayout = ['Share of free cash paid', 0, '%'];
  const extend = (c, low52) => ({...c, profitRate: c.profit5?.rate ?? null, salesRate: c.sales5?.rate ?? null, score: c.pio?.score ?? null, raised: c.streak?.raised ?? null, cushion: known(c.ca, c.liabilities) && c.ca > c.liabilities ? c.cap / (c.ca - c.liabilities) : null, marginDrop: known(c.gross, c.grossWas) ? c.gross - c.grossWas : null, fromLow: low52?.[c.symbol] > 0 ? (c.price / low52[c.symbol] - 1) * 100 : null});
  // Lowest weekly close of the past year for index members, from equities.json.
  const lows = equities => Object.fromEntries(Object.entries(equities?.closes || {}).map(([s, c]) => { const w = [...(c.w || []), ...(c.d || [])].filter(finite); return [s.replace('-', '.'), w.length >= 40 ? Math.min(...w) : null]; }).filter(x => x[1] > 0));
  function idea(id, list) { const s = IDEAS.find(x => x.id === id); if (!s) return null; const hits = s.pick ? s.pick(list) : list.filter(s.test); if (s.sort) { const [k, d] = s.sort; hits.sort((a, b) => !s.warn && a.odd - b.odd || !finite(a[k]) || !finite(b[k]) ? finite(b[k]) - finite(a[k]) : d * (a[k] - b[k]) || b.cap - a.cap); } return hits; }
  const matches = (c, list) => IDEAS.filter(s => s.pick ? s.pick(list).some(x => x.symbol === c.symbol) : s.test(c));
  const show = (key, v) => { const [, digits, unit] = COL[key]; return finite(v) ? v.toLocaleString('en-US', {minimumFractionDigits: digits, maximumFractionDigits: digits}).replace('-', '−') + unit : '—'; };

  /* ------------------------------------------------ Fair Value */
  // Ten years of cash growing at g, fading evenly to the long-run rate over years 6 to 10, then growing at that rate for good.
  function cashValue({cash, growth: g, discount, forever}) { if (discount <= forever) return null; let flow = cash, total = 0; for (let y = 1; y <= 10; y++) { const rate = y <= 5 ? g : g + (forever - g) * (y - 5) / 5; flow *= 1 + rate / 100; total += flow / Math.pow(1 + discount / 100, y); } return total + flow * (1 + forever / 100) / ((discount - forever) / 100) / Math.pow(1 + discount / 100, 10); }
  // The growth rate that makes today's price come out exactly.
  function impliedGrowth(a, target) { let lo = -30, hi = 60; const at = g => cashValue({...a, growth: g}); if (!(a.cash > 0) || !(target > 0) || at(lo) > target || at(hi) < target) return null; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (at(m) < target) lo = m; else hi = m; } return (lo + hi) / 2; }
  const ASSUME = {growth: ['Growth for the next five years', -20, 40], discount: ['Return you want each year', 4, 25], forever: ['Growth after ten years', -2, 5], bond: ['Yield on safe company bonds', 1, 15], tax: ['Tax rate', 0, 50]};
  const suggestGrowth = c => { const g = [c.profit5?.rate, c.sales5?.rate].filter(finite); return g.length ? Math.round(Math.max(0, Math.min(18, g.reduce((a, b) => a + b, 0) / g.length)) * 2) / 2 : 4; };
  function fairValue(c, a, peers) {
    const error = check(ASSUME, a) || (a.discount <= a.forever ? 'The return you want must be higher than the long-run growth rate.' : null); if (error) return {error};
    const per = v => finite(v) && v > 0 ? v / c.count : null, net = known(c.cash,c.debt) ? c.cash - c.debt : null, fin = FINANCIAL.has(c.sector), out = [];
    const add = (id, name, value, how, missing, floor = false) => out.push({id, name, floor, value: value > 0 ? value : null, gap: value > 0 ? (value / c.price - 1) * 100 : null, how, missing});
    const cash = !fin && c.fcf > 0 ? cashValue({cash: c.fcf, ...a}) : null;
    add('cash', 'Future cash', finite(cash) ? per(cash) : null, `Free cash flow grows ${a.growth}% a year for five years, slows to ${a.forever}%, and is counted at the ${a.discount}% return you want. This is an equity cash-flow proxy after interest, assuming no net borrowing. Debt is not deducted again.`, fin ? 'Free cash flow does not describe banks, insurers or property companies.' : 'Needs positive free cash flow.');
    add('peers', 'Similar companies', c.eps > 0 && peers?.pe > 0 ? c.eps * peers.pe : null, peers ? `Earnings per share times ${peers.pe?.toFixed(1)}, the middle P/E of ${peers.count} profitable ${peers.label} companies.` : '', 'Needs a profit and enough similar companies.');
    const g = c.profit5?.rate; add('growth', 'Growth multiple', c.eps > 0 && g > 0 ? c.eps * Math.max(8, Math.min(25, g + (c.yield || 0))) : null, `Earnings per share times past profit growth${finite(g) ? ` of ${g.toFixed(0)}% a year` : ''}${c.yield > 0 ? ' plus the dividend yield' : ''}, kept between 8 and 25. This follows Peter Lynch’s idea that a fair P/E is close to the growth rate.`, 'Needs a profit that has grown over three to five years.');
    const gn = c.eps > 0 && c.book > 0 ? Math.sqrt(22.5 * c.eps * c.book) : null; add('graham', 'Graham number', gn, 'The square root of 22.5 × earnings per share × book value per share. A strict limit for companies with real assets. It reads too low for software and brand companies.', 'Needs a profit and positive book value.', true);
    const nopat = c.ebit > 0 && !fin ? c.ebit * (1 - a.tax / 100) : null; add('today', 'Today’s earnings, no growth', nopat && finite(net) ? per(nopat / (a.discount / 100) + net) : null, `Operating profit after ${a.tax}% tax, held flat for good and counted at ${a.discount}%. Anything the market pays above this is a bet on growth.`, fin ? 'Not used for banks, insurers or property companies.' : 'Needs operating profit, cash and reported debt. Check whether both debt components are filed.', true);
    // The two strict limits are floors by design. They are shown, but kept out of the middle, and one estimate alone is no middle.
    const vals = out.filter(m => !m.floor).map(m => m.value).filter(finite), mid = vals.length === 3 ? median(vals) : null, implied = cash === null ? null : impliedGrowth({cash: c.fcf, discount: a.discount, forever: a.forever}, c.price * c.count);
    return {methods: out, low: vals.length ? Math.min(...vals) : null, high: vals.length ? Math.max(...vals) : null, mid, gap: finite(mid) ? (mid / c.price - 1) * 100 : null, implied, used: vals.length, floors: out.filter(m => m.floor && finite(m.value)).length};
  }
  function peersOf(c, list) { for (const key of ['industry', 'sector']) { const p = c[key] ? list.filter(x => x.usable && x.symbol !== c.symbol && (!c.facts?.cik || c.facts.cik !== x.facts?.cik) && x[key] === c[key] && x.cap >= 3e8 && x.pe > 0 && x.pe < 100) : []; if (p.length >= 8) return {pe: median(p.map(x => x.pe)), count: p.length, label: key === 'industry' ? c.industry.toLowerCase() : c.sector.toLowerCase()}; } return null; }
  /* Twenty plain yes-or-no checks in five groups. */
  function checks(c, sectorPE) {
    const t = (v, f) => finite(v) ? f(v) : null, fin = FINANCIAL.has(c.sector);
    return [
      ['Price', [['P/E below 20', finite(c.ni) && c.ni <= 0 ? false : t(c.pe, v => v < 20)], [`P/E below the middle of its sector${finite(sectorPE) ? ` (${sectorPE.toFixed(0)})` : ''}`, finite(c.ni) && c.ni <= 0 ? false : finite(sectorPE) ? t(c.pe, v => v < sectorPE) : null], ['Free cash flow yield above 5%', fin ? null : t(c.fcfYield, v => v > 5)], ['P/E no higher than profit growth', t(c.peg, v => v <= 1)]]],
      ['Growth', [['Sales grew last year', t(c.sales1, v => v > 0)], ['Sales grew 8% or more a year', t(c.sales5?.rate, v => v >= 8)], ['Profit grew 8% or more a year', t(c.profit5?.rate, v => v >= 8)], ['Gross margin held or rose', known(c.gross, c.grossWas) ? c.gross >= c.grossWas : null]]],
      ['Profit', [['Made a profit', t(c.ni, v => v > 0)], ['Five straight years of profit', c.profitable5], ['Return on equity above 15%', t(c.roe, v => v > 15)], ['Cash earned is more than profit', known(c.cfo, c.ni) ? c.cfo > c.ni : null]]],
      ['Financial health', [['Can cover short-term bills', t(c.currentRatio, v => v > 1)], ['Debt smaller than equity', c.debt === null ? null : t(c.debtEquity, v => v < 1) ?? false], ['Could repay debt from four years of free cash', c.debt === null || fin ? null : c.fcf > 0 ? c.debtYears <= 4 : false], ['Bankruptcy score in the safe zone', t(c.z, v => v > 3)]]],
      ['Paying owners', [['Pays a dividend', c.streak || c.paid > 0 ? true : c.paid === null ? null : false], ['Raised it five years in a row', c.streak ? c.streak.raised >= 5 : null], ['Pays out less than 75% of profit', c.paid > 0 ? t(c.payout, v => v < 75) ?? false : null], ['Number of shares is not rising', t(c.shareChange, v => v <= .2)]]]
    ].map(([name, tests]) => ({name, tests, yes: tests.filter(x => x[1] === true).length, known: tests.filter(x => x[1] !== null).length}));
  }

  /* ------------------------------------------------ Portfolio Checkup */
  function parseHoldings(text) {
    const rows = [], bad = [], seen = new Map();
    for (const raw of String(text || '').split(/[\n;]+/)) { const line = raw.trim(); if (!line) continue;
      const m = line.match(/^([A-Za-z][A-Za-z.\-\/]{0,9})[\s,:\t]+(\$)?\s*([\d,]*\.?\d+)\s*$/); const n = m && Number(m[3].replace(/,/g, '')); if (!m || !(n > 0) || n > 1e12) { bad.push(line.slice(0, 40)); continue; }
      const symbol = m[1].toUpperCase().replace(/[\/-]/, '.'), key = symbol + (m[2] || ''); if (seen.has(key)) seen.get(key).amount += n; else { const r = {symbol, amount: n, dollars: !!m[2]}; seen.set(key, r); rows.push(r); } }
    return {rows: rows.slice(0, 100), bad};
  }
  function portfolio(input, stocks, funds, sectorPE = {}) {
    const by = new Map(stocks.map(c => [c.symbol.replace(/[\/-]/, '.'), c])), fund = new Map((funds || []).map(r => [r[0].replace(/[\/-]/, '.'), {symbol: r[0], name: r[1], price: r[2], fund: true}])), found = new Map(), missing = [];
    for (const h of input) { const c = by.get(h.symbol) || fund.get(h.symbol); if (!c || !(c.price > 0)) { missing.push(h.symbol); continue; } const value = h.dollars ? h.amount : h.amount * c.price, old = found.get(h.symbol); if (old) old.value += value; else found.set(h.symbol, {...c, value}); }
    const rows = [...found.values()].sort((a, b) => b.value - a.value), total = rows.reduce((a, r) => a + r.value, 0); if (!total) return {rows: [], missing, total: 0};
    for (const r of rows) r.weight = r.value / total * 100;
    const list = rows.filter(r => !r.fund), listed = list.reduce((a, r) => a + r.value, 0), sectors = new Map(); for (const r of rows) sectors.set(r.fund ? 'Funds' : r.sector, (sectors.get(r.fund ? 'Funds' : r.sector) || 0) + r.weight);
    const ok = list.filter(r => r.usable), part = (rs, f) => rs.reduce((a, r) => a + r.value * f(r), 0), earning = ok.filter(r => finite(r.ni)), earned = part(earning, r => r.ni / r.cap), paying = ok.filter(r => r.yield > 0), income = part(paying, r => r.yield / 100), base = earning.reduce((a, r) => a + r.value, 0);
    // One number for spread: how many equal holdings would be this concentrated.
    const effective = 1 / rows.reduce((a, r) => a + (r.weight / 100) ** 2, 0), flags = [];
    const say = (level, title, text) => flags.push({level, title, text}), names = rs => rs.slice(0, 6).map(r => r.symbol).join(', ') + (rs.length > 6 ? ` and ${rs.length - 6} more` : '');
    if (rows[0].weight > 20 && !rows[0].fund) say('watch', `${rows[0].symbol} is ${rows[0].weight.toFixed(0)}% of the total`, `If it fell by half, the whole portfolio would lose about ${(rows[0].weight / 2).toFixed(0)}%.`);
    const topSector = [...sectors].filter(s => s[0] !== 'Funds').sort((a, b) => b[1] - a[1])[0]; if (topSector?.[1] > 40) say('watch', `${topSector[1].toFixed(0)}% sits in ${topSector[0].toLowerCase()}`, 'Companies in one sector tend to fall together.');
    if (effective < 5 && rows.length > 1 && !rows.some(r => r.fund && r.weight > 40)) say('watch', `Moves like ${effective.toFixed(1)} equal holdings`, `You hold ${rows.length}, but the largest ones carry most of the weight.`);
    const lose = ok.filter(r => r.ni < 0), strain = ok.filter(r => r.z !== null && r.z < 1.8 && !(r.fcf > 0)), rich = ok.filter(r => r.pe > 0 && sectorPE[r.sector] && r.pe > 2.5 * sectorPE[r.sector]), thin = ok.filter(r => r.yield > 0 && (r.payout > 100 || finite(r.ni) && r.ni <= 0));
    const share = rs => rs.reduce((a, r) => a + r.weight, 0).toFixed(0) + '% of the total';
    if (lose.length) say('watch', `${lose.length} lost money in the last annual report`, `${names(lose)} (${share(lose)}).`);
    if (strain.length) say('risk', `${strain.length} ${strain.length === 1 ? 'shows' : 'show'} balance-sheet strain`, `${names(strain)}: a low Altman Z-score and no free cash flow. Read the latest filing.`);
    if (rich.length) say('watch', `${rich.length} priced far above ${rich.length === 1 ? 'its' : 'their'} sector`, `${names(rich)}: P/E more than 2.5 times the sector’s middle.`);
    if (thin.length) say('watch', `${thin.length} ${thin.length === 1 ? 'pays' : 'pay'} more in dividends than ${thin.length === 1 ? 'it earns' : 'they earn'}`, `${names(thin)}: a dividend like this is easier to cut.`);
    if (!ok.length) say('watch', 'Company checks unavailable', 'No listed stock in this calculation has usable company figures. Fund holdings are excluded from company checks.');
    if (!flags.length) say('good', 'No warning signs in these checks', 'That does not mean there is no risk. Every stock can fall.');
    return {rows, missing, total, listed, sectors: [...sectors].sort((a, b) => b[1] - a[1]), effective, income, yield: income / total * 100, pe: earned > 0 ? base / earned : null, covered: base / total * 100, flags, noFacts: list.filter(r => !r.usable).map(r => r.symbol)};
  }
  const sectorPE = list => { const g = {}; for (const c of list) if (c.usable && c.cap >= 3e8 && c.pe > 0 && c.pe < 200) (g[c.sector] ||= []).push(c.pe); return Object.fromEntries(Object.entries(g).filter(x => x[1].length >= 8).map(([k, v]) => [k, median(v)])); };

  /* ------------------------------------------------ Market Valuation */
  const rankOf = (rows, v) => { const s = rows.map(r => r[1]); return s.length ? s.filter(x => x <= v).length / s.length * 100 : null; };
  const quarterOf = d => d.slice(0, 4) + 'Q' + Math.ceil(+d.slice(5, 7) / 3), quarters = rows => new Map(rows.map(([d, v]) => [quarterOf(d), v]));
  // The latest value of b known on each date of a.
  const asOf = (a, b, f) => { let i = 0; return a.map(([d, v]) => { while (i + 1 < b.length && b[i + 1][0] <= d) i++; return b[i] && b[i][0] <= d ? [d, f(v, b[i][1])] : null; }).filter(Boolean); };
  function gauges(g, us) {
    const S = k => g?.series?.[k]?.rows || [], U = id => { const s = us?.series, x = Array.isArray(s) ? s.find(y => y.id === id) : s?.[id]; return x?.rows || x?.data || x?.points || []; }, out = [];
    const add = (id, name, rows, o) => { if (rows.length < 12) return; const last = rows.at(-1); out.push({id, name, rows, last: last[1], date: last[0], rank: rankOf(rows, last[1]), since: rows[0][0].slice(0, 4), ...o}); };
    const gdp = quarters(S('gdp')), join = (rows, f) => rows.map(([d, v]) => gdp.has(quarterOf(d)) ? [d, f(v, gdp.get(quarterOf(d)))] : null).filter(Boolean);
    add('value', 'Stock market value to the economy', join(S('equities'), (v, y) => v / 1000 / y * 100), {unit: '%', digits: 0, high: 'expensive', text: 'The value of US non-financial company shares divided by yearly economic output. Warren Buffett once called this kind of ratio the best single measure of where valuations stand. It has drifted higher for decades, partly because US companies now earn more abroad, so the past average is not a target.'});
    add('profits', 'Company profits to the economy', join(S('profits'), (v, y) => v / y * 100), {unit: '%', digits: 1, high: 'high', text: 'After-tax company profits as a share of the economy. Prices look cheaper when profits are unusually high, so read this beside the first gauge.'});
    add('real', 'Yield on 10-year inflation-protected Treasuries', S('real10'), {unit: '%', digits: 2, high: 'high', text: 'What the US government pays above inflation. When this is high, safe bonds compete harder with stocks.'});
    add('credit', 'Extra yield on company bonds', S('credit'), {unit: '%', digits: 2, high: 'fearful', text: 'How much more than 10-year Treasuries medium-grade (Baa) companies pay to borrow. A low number means lenders are relaxed. It jumps in a crisis.'});
    add('conditions', 'Financial conditions', S('nfci'), {unit: '', digits: 2, high: 'tight', text: 'The Chicago Fed’s index of how easy it is to borrow and trade. Zero is average, below zero is easier than average.'});
    add('mood', 'Consumer sentiment', S('sentiment'), {unit: '', digits: 0, high: 'cheerful', text: 'The University of Michigan survey of how people feel about their money and the economy.'});
    // Millions, millions and billions of dollars, shown in trillions.
    const fed = U('WALCL'), tga = U('WTREGEN'), rrp = U('RRPONTSYD'); if (fed.length && tga.length && rrp.length) add('liquidity', 'Fed net liquidity', asOf(asOf(fed, tga, (a, b) => a - b), rrp, (a, b) => (a - b * 1000) / 1e6).filter(r => r[0] >= rrp[0][0]), {unit: 'T', prefix: '$', digits: 2, high: 'plentiful', text: 'Federal Reserve assets, minus the Treasury’s cash account and money parked overnight at the Fed. Traders watch it as a rough guide to how much cash is in markets. The link to stock prices is loose.'});
    add('debt', 'Government debt to the economy', U('GFDEGDQ188S'), {unit: '%', digits: 0, high: 'high', text: 'All US federal debt as a share of the economy. Higher debt makes the budget more sensitive to interest rates.'});
    return out;
  }
  function wholeMarket(list) { const c = list.filter(x => x.usable && finite(x.ni) && x.country === 'United States'), cap = c.reduce((a, x) => a + x.cap, 0), ni = c.reduce((a, x) => a + x.ni, 0), pays = c.filter(x => x.paid > 0); return c.length ? {pe: ni > 0 ? cap / ni : null, earningsYield: ni / cap * 100, yield: pays.reduce((a, x) => a + x.paid, 0) / cap * 100, count: c.length, median: median(c.filter(x => x.cap >= 3e8).map(x => x.pe)), losing: c.filter(x => x.ni < 0).length / c.length * 100} : null; }
  const TERM = ['After the election', 'Midterm year', 'Before the election', 'Election year'];
  const cycle = years => TERM.map((name, i) => { const r = (years || []).filter(y => y[2] === i + 1), v = r.map(y => y[1]); return {name, term: i + 1, count: r.length, average: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null, median: median(v), up: v.length ? v.filter(x => x > 0).length / v.length * 100 : null, worst: v.length ? Math.min(...v) : null, best: v.length ? Math.max(...v) : null}; });

  /* ------------------------------------------------ Social Security */
  // Full retirement age in months, by year of birth (Social Security Administration).
  const fullAge = y => y <= 1954 ? 792 : y >= 1960 ? 804 : 792 + (y - 1954) * 2;
  // Share of the full benefit when starting at a given age in months. 5/9 of 1% a month for 36 months early, 5/12 beyond; 2/3 of 1% a month late, to 70.
  function claimFactor(birthYear, months) { const early = fullAge(birthYear) - months; if (early > 0) return 1 - Math.min(36, early) * 5 / 900 - Math.max(0, early - 36) * 5 / 1200; return 1 + Math.min(840 - fullAge(birthYear), -early) * 2 / 300; }
  function socialSecurity({birthYear, benefit, live, growth: real = 0}) {
    if (!Number.isInteger(birthYear) || birthYear < 1943 || birthYear > 2010) return {error: 'Year of birth: use a year from 1943 to 2010.'};
    if (!finite(benefit) || benefit <= 0 || benefit > 20000) return {error: 'Monthly benefit: use an amount from $1 to $20,000.'};
    if (!finite(live) || live < 63 || live > 110) return {error: 'Plan until age: use an age from 63 to 110.'}; if (!finite(real) || real < 0 || real > 10) return {error: 'Return: use a value from 0 to 10.'};
    const fra = fullAge(birthYear), m = Math.pow(1 + real / 100, 1 / 12) - 1;
    const worth = (start, until, pay) => { let t = 0; for (let k = start; k < until; k++) t += pay / Math.pow(1 + m, k - 744); return t; };
    const rows = [...new Set([744, 756, 768, 780, 792, fra, 804, 816, 828, 840])].sort((a, b) => a - b).map(age => { const f = claimFactor(birthYear, age), pay = Math.floor(benefit * f * 100 / 100); return {age, factor: f * 100, pay, total: Math.max(0, worth(age, live * 12, pay)), full: age === fra}; });
    // The age when a later, larger benefit has paid out more in total than an earlier one.
    const breakEven = (a, b) => { let x = 0, y = 0; for (let k = 744; k < 1320; k++) { const w = Math.pow(1 + m, 744 - k); if (k >= a.age) x += a.pay * w; if (k >= b.age) y += b.pay * w; if (k >= b.age && y >= x) return k + 1; } return null; }, at = age => rows.find(r => r.age === age), full = rows.find(r => r.full);
    return {fra, rows, best: rows.reduce((a, b) => b.total > a.total ? b : a), breaks: [[at(744), full], [full, at(840)], [at(744), at(840)]].map(([a, b]) => ({from: a.age, to: b.age, age: breakEven(a, b)}))};
  }
  const ageText = months => `${Math.floor(months / 12)}${months % 12 ? ` and ${months % 12} month${months % 12 === 1 ? '' : 's'}` : ''}`;

  /* ------------------------------------------------ required withdrawals (RMD) */
  // IRS Uniform Lifetime Table, in force since 2022: 26 CFR 1.401(a)(9)-9(c). Index 0 is age 72.
  const LIFE = [27.4, 26.5, 25.5, 24.6, 23.7, 22.9, 22, 21.1, 20.2, 19.4, 18.5, 17.7, 16.8, 16, 15.2, 14.4, 13.7, 12.9, 12.2, 11.5, 10.8, 10.1, 9.5, 8.9, 8.4, 7.8, 7.3, 6.8, 6.4, 6, 5.6, 5.2, 4.9, 4.6, 4.3, 4.1, 3.9, 3.7, 3.5, 3.4, 3.3, 3.1, 3, 2.9, 2.8, 2.7, 2.5, 2.3, 2];
  const lifeFactor = age => age < 72 ? null : LIFE[Math.min(age - 72, LIFE.length - 1)], startAge = y => y >= 1960 ? 75 : 73;
  function withdrawals({birthYear, balance, growth: rate, year}) {
    if (!Number.isInteger(birthYear) || birthYear < 1920 || birthYear > 2010) return {error: 'Year of birth: use a year from 1920 to 2010.'}; if (!finite(balance) || balance < 0 || balance > 1e11) return {error: 'Balance: enter the amount in the account.'}; if (!finite(rate) || rate < -20 || rate > 20) return {error: 'Growth: use a value from −20 to 20.'};
    // People born before 1951 started under older rules, so the first year shown is simply this year.
    const first = birthYear >= 1951 ? birthYear + startAge(birthYear) : year, rows = []; let b = balance;
    for (let y = year; y < first; y++) b *= 1 + rate / 100;
    const from = Math.max(first, year); for (let y = from; y < from + 25 && y - birthYear <= 105; y++) { const age = y - birthYear, factor = lifeFactor(age); if (!factor) continue; const take = b / factor, end = (b - take) * (1 + rate / 100); rows.push({year: y, age, start: b, factor, take, share: 100 / factor, end}); b = end; }
    return {first, startAge: birthYear >= 1951 ? startAge(birthYear) : null, begun: first <= year, deadline: birthYear >= 1951 ? `April 1, ${first + 1}` : null, rows};
  }
  // Stock collection and ETF observations can be several sessions apart.
  function snapshotStamp(iso, stale, hours, now = Date.now()) {
    const t = Date.parse(iso);
    if (!finite(t)) return 'time unavailable';
    if (t > now + 300000) return 'timestamp ahead of clock';
    const stamp = new Date(t).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
    return stamp + (stale || now - t > hours * 3600000 ? ' (older snapshot)' : '');
  }
  function sources(scan, q, dividends, holdings) {
    const labels = [];
    if (!holdings || holdings.some(r=>!r.fund)) {
      labels.push('Delayed Nasdaq stocks retrieved ' + snapshotStamp(scan.stocks?.asOf,scan.stale || scan.stocks?.stale,1.5));
      labels.push('SEC financials retrieved ' + snapshotStamp(q.generatedAt,q.stale,72));
      if (dividends) labels.push('Dividend history retrieved ' + snapshotStamp(dividends.generatedAt,dividends.stale,72));
    }
    if (holdings?.some(r=>r.fund)) labels.push('Delayed Nasdaq ETFs as of ' + snapshotStamp(scan.etfs?.asOf,scan.stale || scan.etfs?.stale,36));
    return labels.map(x=>x+'.').join(' ');
  }
  return {sources, snapshotStamp, finite, median, growth, piotroski, company, universe, lookup, streak, INCOME, income, IDEAS, COL, idea, matches, extend, lows, show, ASSUME, suggestGrowth, cashValue, impliedGrowth, fairValue, peersOf, checks, parseHoldings, portfolio, sectorPE, gauges, wholeMarket, cycle, rankOf, fullAge, claimFactor, socialSecurity, ageText, lifeFactor, startAge, withdrawals, FINANCIAL};
});
