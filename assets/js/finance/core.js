/* Finance workspaces: calculations only. No network, no storage, no page code. Rates and shares are percentages unless a name says otherwise.
 * Tested against published references in tests/desk/finance.test.cjs. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const sum = (a, f = x => x) => a.reduce((s, x, i) => s + f(x, i), 0), num = v => typeof v === 'number' && Number.isFinite(v), mean = a => sum(a) / a.length;
  /* Root of a function that changes sign between lo and hi. */
  function solve(f, lo, hi, steps = 200) { let a = f(lo), b = f(hi); if (!num(a) || !num(b) || a * b > 0) return null; if (a === 0) return lo; if (b === 0) return hi; for (let i = 0; i < steps; i++) { const m = (lo + hi) / 2, v = f(m); if (v === 0) return m; if (a * v < 0) hi = m; else { lo = m; a = v; } } return (lo + hi) / 2; }
  const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 : null; };

  // ==== Projects ====================================================================================================
  const npv = (rate, flows) => sum(flows, (c, t) => c / Math.pow(1 + rate / 100, t));
  const signChanges = flows => { const s = flows.filter(Boolean).map(Math.sign); return s.slice(1).filter((x, i) => x !== s[i]).length; };
  /* Every rate between -99% and 1,000% a year that makes the value zero. More than one sign change can give more than one answer. */
  function irr(flows) { if (!signChanges(flows)) return []; const f = r => npv(r, flows), grid = [-99, -95, -90, ...Array.from({length: 80}, (_, i) => -80 + i * 2.5), ...Array.from({length: 90}, (_, i) => 120 + i * 10)], out = []; for (let i = 1; i < grid.length; i++) { const r = solve(f, grid[i - 1], grid[i]); if (r !== null && !out.some(x => Math.abs(x - r) < 1e-6)) out.push(r); } return out; }
  function mirr(flows, finance, reinvest) { const n = flows.length - 1, out = -sum(flows, (c, t) => c < 0 ? c / Math.pow(1 + finance / 100, t) : 0), into = sum(flows, (c, t) => c > 0 ? c * Math.pow(1 + reinvest / 100, n - t) : 0); return out > 0 && into > 0 ? (Math.pow(into / out, 1 / n) - 1) * 100 : null; }
  function payback(flows, rate = 0) { let total = 0; for (let t = 0; t < flows.length; t++) { const c = flows[t] / Math.pow(1 + rate / 100, t); if (total < 0 && total + c >= 0) return t - 1 + -total / c; total += c; } return null; }
  function appraise(flows, rate) { const value = npv(rate, flows), start = -Math.min(0, flows[0]), n = flows.length - 1, r = rate / 100; return {npv: value, irr: irr(flows), mirr: mirr(flows, rate, rate), payback: payback(flows), discounted: payback(flows, rate), index: start ? (value + start) / start : null, annual: r ? value * r / (1 - Math.pow(1 + r, -n)) : value / n, conventional: signChanges(flows) === 1}; }

  // ==== Cost of capital and leverage ================================================================================
  const capm = (free, beta, premium) => free + beta * premium;
  const unlever = (beta, debt, equity, tax) => beta / (1 + (1 - tax / 100) * debt / equity), relever = (asset, debt, equity, tax) => asset * (1 + (1 - tax / 100) * debt / equity);
  function wacc({equity, debt, preferred = 0, costEquity, costDebt, costPreferred = 0, tax}) { const v = equity + debt + preferred, after = costDebt * (1 - tax / 100); return {wacc: (equity * costEquity + debt * after + preferred * costPreferred) / v, weightEquity: equity / v * 100, weightDebt: debt / v * 100, weightPreferred: preferred / v * 100, afterTax: after}; }
  /* WACC at each debt share, with beta adjusted for the extra debt (Hamada). The cost of debt at each share is the reader's own assumption. */
  const waccCurve = (rows, {assetBeta, free, premium, tax}) => rows.map(({share, cost}) => { const d = share / 100, beta = relever(assetBeta, d, 1 - d, tax), ke = capm(free, beta, premium); return {share, beta, costEquity: ke, wacc: wacc({equity: 1 - d, debt: d, costEquity: ke, costDebt: cost, tax}).wacc}; });
  function leverage({units, price, variable, fixed, interest, tax, shares}) { const at = q => { const margin = q * (price - variable), ebit = margin - fixed, net = (ebit - interest) * (1 - (ebit > interest ? tax / 100 : 0)); return {revenue: q * price, margin, ebit, net, eps: net / shares}; }, now = at(units), unit = price - variable; return {...now, at, operating: now.ebit ? now.margin / now.ebit : null, financial: now.ebit - interest ? now.ebit / (now.ebit - interest) : null, total: now.ebit - interest ? now.margin / (now.ebit - interest) : null, coverage: interest ? now.ebit / interest : null, breakeven: unit > 0 ? (fixed + interest) / unit : null, operatingBreakeven: unit > 0 ? fixed / unit : null, safety: unit > 0 ? (1 - fixed / unit / units) * 100 : null}; }
  /* Raise the same money with debt or shares: earnings per share each way, and the operating profit where they are equal. */
  function financing({ebit, interest, shares, tax, raise, rate, price}) { const k = 1 - tax / 100, extra = raise * rate / 100, more = raise / price, debt = e => (e - interest - extra) * k / shares, equity = e => (e - interest) * k / (shares + more); return {debt: debt(ebit), equity: equity(ebit), newShares: more, newInterest: extra, equal: interest + extra * (shares + more) / more, at: e => [debt(e), equity(e)]}; }
  /* Pay creditors in order from what the business is worth. Claims with the same rank share in proportion. */
  function waterfall(value, claims) { let left = value; const ranks = [...new Set(claims.map(c => c.rank))].sort((a, b) => a - b), paid = new Map(); for (const r of ranks) { const group = claims.filter(c => c.rank === r), owed = sum(group, c => c.amount), pay = Math.min(left, owed); for (const c of group) paid.set(c, owed ? pay * c.amount / owed : 0); left -= pay; } return {rows: claims.map(c => ({...c, paid: paid.get(c), recovery: c.amount ? paid.get(c) / c.amount * 100 : null})), left}; }

  // ==== Working capital =============================================================================================
  function cycle({revenue, costs, receivable, inventory, payable}) { const dso = receivable / revenue * 365, dio = inventory / costs * 365, dpo = payable / costs * 365; return {dso, dio, dpo, days: dso + dio - dpo, tied: receivable + inventory - payable}; }
  const freed = (now, target, {revenue, costs}) => ({receivable: (now.dso - target.dso) * revenue / 365, inventory: (now.dio - target.dio) * costs / 365, payable: (target.dpo - now.dpo) * costs / 365});
  function orderSize({demand, order, holding, lead, safety}) { const q = Math.sqrt(2 * demand * order / holding); return {quantity: q, orders: demand / q, cost: demand / q * order + (q / 2 + safety) * holding, reorder: demand / 365 * lead + safety, at: x => demand / x * order + (x / 2 + safety) * holding}; }
  /* 2/10 net 30: skipping the discount costs this much a year. */
  const discountCost = (pct, early, net) => (Math.pow(1 + pct / (100 - pct), 365 / (net - early)) - 1) * 100;
  function factoring({amount, advance, fee, rate, days}) { const cash = amount * advance / 100, cost = amount * fee / 100 + cash * rate / 100 * days / 365; return {cash, cost, rest: amount - cash - cost, yearly: (Math.pow(1 + cost / cash, 365 / days) - 1) * 100}; }
  const BUCKETS = [['Not due', -Infinity, 0], ['1 to 30 days late', 1, 30], ['31 to 60 days late', 31, 60], ['61 to 90 days late', 61, 90], ['Over 90 days late', 91, Infinity]];
  const aging = rows => BUCKETS.map(([name, lo, hi]) => { const list = rows.filter(r => r.late >= lo && r.late <= hi); return {name, count: list.length, amount: sum(list, r => r.amount)}; });

  // Keep ratios with intentionally undefined denominators distinct from
  // arithmetic overflows, including saved scenarios containing very small values.
  const checked = result => Object.values(result).every(v => v === null || num(v))
    ? result : {error: 'This result is outside the display range. Check the amounts and units.'};

  // The amount, rate and time are known. Solve for the other end of one cash flow.
  function lumpSum({amount, rate, years, known}) {
    if (![amount, rate, years].every(num) || amount <= 0 || rate <= -100 || years < 0 ||
        years > 100 || !Number.isInteger(years) || !['present', 'future'].includes(known))
      return {error: 'Check the amount, rate, full years and payment date.'};
    const factor = (1 + rate / 100) ** years;
    const present = known === 'present' ? amount : amount / factor;
    const future = known === 'future' ? amount : amount * factor;
    if (![present, future].every(x => num(x) && x >= 0.005 && x < 1e15))
      return {error: 'The result is too small or large to display. Shorten the term or change the rate.'};
    return {present, future, difference: future - present};
  }

  // One initial investment. Any distributions are retained as cash through the end.
  function holdingGrowth({cost, ending, distributions, years}) {
    if (![cost, ending, distributions, years].every(num) || cost <= 0 || ending < 0 || distributions < 0 || years <= 0)
      return {error: 'Enter a positive cost and holding period, with nonnegative closing value and income.'};
    const proceeds = ending + distributions, gain = proceeds - cost;
    const roi = gain / cost * 100, cagr = ((proceeds / cost) ** (1 / years) - 1) * 100;
    if (![roi, cagr].every(x => num(x) && Math.abs(x) < 1e12))
      return {error: 'This change is too large to annualize. Check the holding period and amounts.'};
    return {proceeds, gain, roi, cagr};
  }

  // Each purchase is made at the supplied execution price. The fee comes out of the budget.
  function averageCost({budget, fee, prices}) {
    if (!num(budget) || !num(fee) || fee < 0 || budget <= fee)
      return {error: 'The amount per purchase must exceed the transaction fee.'};
    if (!Array.isArray(prices) || prices.length < 2 || prices.length > 60 ||
        prices.some(row => !num(row?.price) || row.price <= 0))
      return {error: 'Supply 2 to 60 positive purchase prices in order.'};
    let shares = 0;
    const rows = prices.map(({price}, i) => {
      const bought = (budget - fee) / price;
      shares += bought;
      const paid = (i + 1) * budget;
      return {price, bought, shares, paid, cost: paid / shares, value: shares * price};
    });
    if (rows.some(r => ![r.shares, r.value, r.cost].every(x => num(x) && x < 1e15)))
      return {error: 'The position is too large to display. Check the units and purchase prices.'};
    const last = rows.at(-1);
    return {rows, ...last, fees: prices.length * fee, gain: last.value - last.paid};
  }

  function salary({basis, amount, hours, weeks}) {
    if (![amount, hours, weeks].every(num) || amount < 0 || hours <= 0 || hours > 168 ||
        weeks <= 0 || weeks > 52 || !['hour', 'week', 'month', 'year'].includes(basis))
      return {error: 'Check your pay, hours per paid week and paid weeks per year.'};
    const annual = amount * {hour: hours * weeks, week: weeks, month: 12, year: 1}[basis];
    return checked({annual, monthly: annual / 12, weekly: annual / weeks, hourly: annual / weeks / hours});
  }

  function liquidity({assets, liabilities}) {
    if (![assets, liabilities].every(num) || assets < 0 || liabilities < 0)
      return {error: 'Use current assets and liabilities as positive balances or zero.'};
    return checked({working: assets - liabilities, current: liabilities ? assets / liabilities : null});
  }

  // Estimate after-tax operating profit without assuming an immediate tax benefit on a loss.
  function profitability({sales, ebit, da, net, tax, assets, invested}) {
    if (![sales, ebit, da, net, tax, assets, invested].every(num) || sales <= 0 || da < 0 ||
        tax < 0 || tax > 100 || assets <= 0)
      return {error: 'Use positive sales and average assets, nonnegative D&A and a tax rate from 0 to 100%.'};
    const nopat = ebit - Math.max(0, ebit) * tax / 100;
    return checked({nopat, ebitda: ebit + da, operating: ebit / sales * 100, margin: net / sales * 100,
      roa: net / assets * 100, roic: invested > 0 ? nopat / invested * 100 : null});
  }

  function enterprise({common, preferred, minority, debt, cash, assets, equity}) {
    if (![common, preferred, minority, debt, cash, assets, equity].every(num) ||
        Math.min(common, preferred, minority, debt, cash) < 0 || assets <= 0 || cash > assets)
      return {error: 'Use nonnegative market values, debt and cash. Cash cannot exceed total assets.'};
    const netDebt = debt - cash;
    return checked({netDebt, ev: common + preferred + minority + netDebt, debtRatio: debt / assets * 100,
      leverage: equity > 0 ? debt / equity : null});
  }

  // ==== Company value ===============================================================================================
  /* Free cash flow to the firm. Growth moves in a straight line from the first year to the long-run rate. Cash arrives at year end. */
  function dcf({revenue, growth, terminal, margin, tax, reinvest, wacc: k, years, debt, cash, shares}) {
    if (k <= terminal) return {error: 'The discount rate must be higher than long-run growth.'};
    const rows = []; let sales = revenue, pv = 0;
    for (let y = 1; y <= years; y++) { const g = years === 1 ? growth : growth + (terminal - growth) * (y - 1) / (years - 1), before = sales; sales *= 1 + g / 100; const profit = sales * margin / 100 * (1 - tax / 100), invest = Math.max(0, sales - before) * reinvest / 100, flow = profit - invest, value = flow / Math.pow(1 + k / 100, y); pv += value; rows.push({year: y, growth: g, sales, profit, invest, flow, value}); }
    const next = sales * (1 + terminal / 100), last = next * margin / 100 * (1 - tax / 100) - Math.max(0, next - sales) * reinvest / 100, end = last / (k - terminal) * 100, endValue = end / Math.pow(1 + k / 100, years), firm = pv + endValue, equity = firm - debt + cash;
    return {rows, end, endValue, firm, equity, share: equity / shares, endShare: firm ? endValue / firm * 100 : null};
  }
  const impliedGrowth = (input, price) => solve(g => { const r = dcf({...input, growth: g}); return r.error ? NaN : r.share - price; }, -50, 100);
  function multiples(peers, own) { const mid = k => median(peers.map(p => p[k]).filter(v => num(v) && v > 0)), ev = {sales: mid('sales'), ebitda: mid('ebitda')}, pe = mid('earnings'), equity = v => v === null ? null : (v - own.debt + own.cash) / own.shares; return [['EV / sales', ev.sales, ev.sales === null ? null : equity(ev.sales * own.sales)], ['EV / EBITDA', ev.ebitda, ev.ebitda === null || own.ebitda <= 0 ? null : equity(ev.ebitda * own.ebitda)], ['Price / earnings', pe, pe === null || own.earnings <= 0 ? null : pe * own.earnings / own.shares]]; }

  // ==== Payouts =====================================================================================================
  function payout({earnings, dividends, buybacks, freeCash, equity, shares, price}) { const eps = earnings / shares, dps = dividends / shares, roe = earnings / equity * 100, ratio = dividends / earnings * 100; return {eps, dps, yield: dps / price * 100, ratio, total: (dividends + buybacks) / earnings * 100, cashCover: dividends ? freeCash / dividends : null, roe, growth: roe * (1 - ratio / 100)}; }
  const gordon = (dividend, growth, required) => required > growth ? dividend * (1 + growth / 100) / (required - growth) * 100 : null;
  function buyback({earnings, shares, price, spend, premium, funding, rate, tax}) { const retired = spend / (price * (1 + premium / 100)), cost = spend * rate / 100 * (1 - tax / 100), before = earnings / shares, after = (earnings - cost) / (shares - retired); return {retired, before, after, change: (after / before - 1) * 100, cost, breakeven: 100 * before / (price * (1 + premium / 100)), special: spend / shares}; }

  // ==== Deals =======================================================================================================
  function merger({aEarnings, aShares, aPrice, tEarnings, tShares, tPrice, premium, stock, rate, synergies, fees, tax}) { const offer = tPrice * (1 + premium / 100), cost = offer * tShares, issued = cost * stock / 100 / aPrice, borrowed = cost * (1 - stock / 100) + fees, k = 1 - tax / 100, shares = aShares + issued, earnings = s => aEarnings + tEarnings + (s - borrowed * rate / 100) * k, before = aEarnings / aShares, after = earnings(synergies) / shares; return {offer, cost, issued, borrowed, before, after, change: (after / before - 1) * 100, owned: issued / shares * 100, needed: Math.max(0, (before * shares - earnings(0)) / k), at: s => earnings(s) / shares}; }
  /* All free cash repays debt each year. The sale at the end uses the exit multiple. */
  function lbo({ebitda, entry, debt, rate, growth, capex, tax, years, exit, fees}) { const price = ebitda * entry, borrowed = ebitda * debt, equity = price * (1 + fees / 100) - borrowed; if (equity <= 0) return {error: 'The debt covers the whole price. Lower the debt multiple.'}; let e = ebitda, owed = borrowed, cash = 0; const rows = []; for (let y = 1; y <= years; y++) { e *= 1 + growth / 100; const interest = owed * rate / 100, spend = e * capex / 100, taxes = Math.max(0, (e - spend - interest) * tax / 100), free = e - interest - spend - taxes, pay = Math.min(owed, free); owed -= pay; cash += free - pay; rows.push({year: y, ebitda: e, interest, taxes, free, owed, ratio: owed / e}); } const sale = e * exit, out = sale - owed + cash, multiple = out / equity; return {price, borrowed, equity, rows, sale, out, multiple, irr: out > 0 ? (Math.pow(multiple, 1 / years) - 1) * 100 : -100, short: rows.some(r => r.free < 0), parts: {growth: (e - ebitda) * entry, rerating: (exit - entry) * e, debt: borrowed - owed + cash, fees: -price * fees / 100}}; }

  // ==== Startup funding =============================================================================================
  /* Post-money SAFEs: each converts at the better of its cap and its discount. The option pool is a share of the company after the round,
   * and existing holders bear it. New shares and price are found together. */
  function round({holders, safes, pre, invest, pool}) {
    const base = sum(holders, h => h.shares), post = pre + invest;
    if (!(base > 0) || !(post > 0)) return {error: 'Add at least one holder with shares.'};
    let price = pre / base, conv = [], total = base, poolShares = 0;
    for (let i = 0; i < 500; i++) {
      // Ownership from a post-money cap is measured before the new investment.
      const capShare = safes.map(s => s.cap > 0 ? s.amount / s.cap : 0), before = base + sum(conv);
      conv = safes.map((s, k) => Math.max(s.cap > 0 ? capShare[k] * before : 0, s.amount / (price * (1 - s.discount / 100))));
      const existing = base + sum(conv); total = existing / (1 - invest / post - pool / 100); if (!(total > 0) || invest / post + pool / 100 >= 1) return {error: 'The investment and option pool take the whole company.'};
      poolShares = total * pool / 100; const next = post / total; if (Math.abs(next - price) < price * 1e-13) { price = next; break; } price = next;
    }
    const row = (name, shares, was, put) => ({name, shares, was, now: shares / total * 100, value: shares * price, put});
    return {price, total, post, rows: [...holders.map(h => row(h.name, h.shares, h.shares / base * 100, null)), ...safes.map((s, i) => row(s.name, conv[i], null, s.amount)), row('New investors', invest / price, null, invest), ...(pool ? [row('Option pool', poolShares, null, null)] : [])]};
  }
  /* 1x non-participating preferred: each investor takes its money back or converts, whichever pays more. */
  function exit(rows, value) { const pref = rows.filter(r => r.put), all = sum(rows, r => r.shares); let convert = new Set(); for (let i = 0; i <= pref.length; i++) { const cash = sum(pref.filter(r => !convert.has(r)), r => r.put), shares = all - sum(pref.filter(r => !convert.has(r)), r => r.shares), each = Math.max(0, value - cash) / shares, more = pref.filter(r => !convert.has(r) && r.shares * Math.max(0, value - cash + r.put) / (shares + r.shares) > r.put); if (!more.length) { const owed = cash, scale = value < owed ? value / owed : 1; return rows.map(r => ({...r, gets: r.put && !convert.has(r) ? r.put * scale : r.shares * each})); } convert.add(more.sort((a, b) => a.put / a.shares - b.put / b.shares)[0]); } return []; }

  // ==== Business budget =============================================================================================
  function forecast({cash, months}, lines) { const rows = []; let balance = cash; for (let m = 0; m < months; m++) { let into = 0, out = 0; for (const l of lines) { if (m < l.start - 1 || (l.every === 'once' && m !== l.start - 1) || (l.every === 'quarter' && (m - l.start + 1) % 3)) continue; const v = l.amount * Math.pow(1 + l.growth / 100, l.every === 'once' ? 0 : m - l.start + 1); if (l.type === 'in') into += v; else out += v; } balance += into - out; rows.push({month: m + 1, into, out, net: into - out, balance}); } const low = rows.reduce((a, b) => b.balance < a.balance ? b : a, rows[0]), run = rows.find(r => r.balance < 0); return {rows, low, out: run ? run.month : null, first: rows.find(r => r.net >= 0)?.month || null, into: sum(rows, r => r.into), spent: sum(rows, r => r.out)}; }
  function hedge({amount, spot, forward, ratio, receive}) { const h = ratio / 100, s = receive ? 1 : -1; return {at: rate => s * amount * (h * forward + (1 - h) * rate), open: rate => s * amount * rate, locked: s * amount * h * forward}; }

  // ==== Bonds =======================================================================================================
  const ymd = s => s.split('-').map(Number), pad = n => String(n).padStart(2, '0'), last = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const shift = (s, n) => { const [y, m, d] = ymd(s), i = y * 12 + m - 1 + n, yy = Math.floor(i / 12), mm = i % 12 + 1; return `${yy}-${pad(mm)}-${pad(Math.min(d, last(yy, mm)))}`; };
  /* US 30/360 day count. */
  function days360(a, b) { let [y1, m1, d1] = ymd(a), [y2, m2, d2] = ymd(b); if (d1 === 31) d1 = 30; if (d2 === 31 && d1 === 30) d2 = 30; return (y2 - y1) * 360 + (m2 - m1) * 30 + d2 - d1; }
  function schedule({settle, maturity, coupon, frequency, face = 100, redeem = 100}) { const step = frequency ? 12 / frequency : 12, dates = []; let n = 0; for (let d = maturity; d > settle && n < 1200; n++, d = shift(maturity, -step * n)) dates.unshift(d); const f = frequency || 1, prev = shift(maturity, -step * dates.length), elapsed = days360(prev, settle) / (360 / f), pay = frequency ? coupon / f * face / 100 : 0; return {f, accrued: pay * elapsed, flows: dates.map((date, i) => ({date, t: i + 1 - elapsed, amount: pay + (i === dates.length - 1 ? redeem * face / 100 : 0), coupon: pay}))}; }
  const discount = (y, f, t) => 1 / Math.pow(1 + y / 100 / f, t);
  /* Clean price for each 100 of face value, from a yearly yield compounded as often as the coupon. */
  function bondPrice(bond, y) { const s = schedule(bond), dirty = sum(s.flows, c => c.amount * discount(y, s.f, c.t)); return {clean: dirty - s.accrued, dirty, accrued: s.accrued}; }
  const bondYield = (bond, clean) => solve(y => bondPrice(bond, y).clean - clean, -50, 400);
  function bondRisk(bond, y) { const s = schedule(bond), pv = s.flows.map(c => c.amount * discount(y, s.f, c.t)), dirty = sum(pv), mac = sum(pv, (v, i) => v * s.flows[i].t) / dirty / s.f, mod = mac / (1 + y / 100 / s.f), convexity = sum(pv, (v, i) => v * s.flows[i].t * (s.flows[i].t + 1)) / dirty / Math.pow(1 + y / 100 / s.f, 2) / s.f / s.f; return {macaulay: mac, modified: mod, convexity, dv01: mod * dirty / 10000, flows: s.flows.map((c, i) => ({...c, value: pv[i]}))}; }

  // ==== Options, forwards and swaps =================================================================================
  const pdf = x => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
  /* Normal distribution, accurate to about 1e-15 (Marsaglia series near zero, continued fraction in the tails). */
  function cdf(x) { if (x === 0) return .5; if (Math.abs(x) > 38) return x > 0 ? 1 : 0; if (Math.abs(x) < 5) { let s = x, t = x; for (let i = 3; i < 400; i += 2) { t *= x * x / i; if (s + t === s) break; s += t; } return .5 + s * pdf(x); } let c = 0; for (let k = 60; k; k--) c = k / (Math.abs(x) + c); const tail = pdf(x) / (Math.abs(x) + c); return x > 0 ? 1 - tail : tail; }
  function blackScholes({spot, strike, years, rate, yield: q = 0, vol, type}) { const r = rate / 100, d = q / 100, v = vol / 100, rt = Math.sqrt(years), d1 = (Math.log(spot / strike) + (r - d + v * v / 2) * years) / (v * rt), d2 = d1 - v * rt, s = type === 'call' ? 1 : -1, a = Math.exp(-d * years), b = Math.exp(-r * years); return {price: s * (spot * a * cdf(s * d1) - strike * b * cdf(s * d2)), delta: s * a * cdf(s * d1), gamma: a * pdf(d1) / (spot * v * rt), vega: spot * a * pdf(d1) * rt / 100, theta: (-spot * a * pdf(d1) * v / (2 * rt) - s * r * strike * b * cdf(s * d2) + s * d * spot * a * cdf(s * d1)) / 365, rho: s * strike * years * b * cdf(s * d2) / 100, chance: cdf(s * d2) * 100, d1, d2}; }
  const impliedVol = (o, price) => solve(v => blackScholes({...o, vol: v}).price - price, .01, 500);
  function binomial({spot, strike, years, rate, yield: q = 0, vol, type}, steps = 400, american = true) { const dt = years / steps, u = Math.exp(vol / 100 * Math.sqrt(dt)), d = 1 / u, g = Math.exp((rate - q) / 100 * dt), p = (g - d) / (u - d), disc = Math.exp(-rate / 100 * dt), s = type === 'call' ? 1 : -1; if (p <= 0 || p >= 1) return null; const v = Array.from({length: steps + 1}, (_, i) => Math.max(0, s * (spot * Math.pow(u, 2 * i - steps) - strike))); for (let n = steps - 1; n >= 0; n--) for (let i = 0; i <= n; i++) { v[i] = disc * (p * v[i + 1] + (1 - p) * v[i]); if (american) v[i] = Math.max(v[i], s * (spot * Math.pow(u, 2 * i - n) - strike)); } return v[0]; }
  /* Repeatable random numbers, so the same inputs always give the same answer. */
  function random(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const gauss = r => { let u; do u = r(); while (!u); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
  function monteCarlo(o, {kind = 'european', barrier = 0, paths = 20000, steps = 50, seed = 7} = {}) {
    const {spot, strike, years, rate, yield: q = 0, vol, type} = o, dt = years / steps, v = vol / 100, drift = ((rate - q) / 100 - v * v / 2) * dt, wave = v * Math.sqrt(dt), s = type === 'call' ? 1 : -1, disc = Math.exp(-rate / 100 * years), r = random(seed), ends = [], samples = []; let total = 0, square = 0;
    for (let i = 0; i < paths / 2; i++) { const z = Array.from({length: steps}, () => gauss(r)); let pair = 0; for (const sign of [1, -1]) { let x = spot, avg = 0, hit = false; const keep = i < 12 && sign === 1 ? [spot] : null; for (const g of z) { x *= Math.exp(drift + sign * wave * g); avg += x; if (barrier && (barrier > spot ? x >= barrier : x <= barrier)) hit = true; keep?.push(x); } if (keep) samples.push(keep); ends.push(x); const end = kind === 'asian' ? avg / steps : x; pair += kind === 'barrier' && hit ? 0 : Math.max(0, s * (end - strike)); } pair = pair / 2 * disc; total += pair; square += pair * pair; }
    const n = paths / 2, price = total / n; return {price, margin: Math.sqrt((square / n - price * price) / n) * 1.96, ends: ends.sort((a, b) => a - b), samples};
  }
  const forward = ({spot, rate, income, storage, years}) => spot * Math.exp((rate - income + storage) / 100 * years);
  const currencyForward = ({spot, home, abroad, days}) => spot * (1 + home / 100 * days / 360) / (1 + abroad / 100 * days / 360);
  /* Discount factors from yearly par swap rates. */
  function curve(par) { const df = []; par.forEach((p, i) => df.push((1 - p / 100 * sum(df)) / (1 + p / 100))); return df; }
  function swap({notional, fixed, years, receive}, par) { const df = curve(par).slice(0, years), annuity = sum(df), rate = (1 - df.at(-1)) / annuity * 100; return {rate, value: (receive ? 1 : -1) * notional * (fixed - rate) / 100 * annuity, point: notional * annuity / 10000, df}; }
  const fra = ({notional, contract, short, long, shortDays, longDays}) => { const span = longDays - shortDays, f = ((1 + long / 100 * longDays / 360) / (1 + short / 100 * shortDays / 360) - 1) * 360 / span * 100; return {forward: f, value: notional * (f - contract) / 100 * span / 360 / (1 + long / 100 * longDays / 360)}; };
  const black76 = ({forward: f, strike, years, vol, type}) => { const v = vol / 100 * Math.sqrt(years), d1 = Math.log(f / strike) / v + v / 2, s = type === 'call' ? 1 : -1; return s * (f * cdf(s * d1) - strike * cdf(s * (d1 - v))); };
  const creditSwap = ({notional, spread, recovery, years}) => { const h = spread / 10000 / (1 - recovery / 100); return {yearly: notional * spread / 10000, chance: (1 - Math.exp(-h * years)) * 100, loss: notional * (1 - recovery / 100)}; };

  // ==== Performance and risk ========================================================================================
  const spread = a => { const m = mean(a); return Math.sqrt(sum(a, x => (x - m) ** 2) / (a.length - 1)); };
  const cov = (a, b) => { const m = mean(a), n = mean(b); return sum(a, (x, i) => (x - m) * (b[i] - n)) / (a.length - 1); };
  const quantile = (sorted, p) => { const i = (sorted.length - 1) * p, l = Math.floor(i); return sorted[l] + (sorted[Math.min(l + 1, sorted.length - 1)] - sorted[l]) * (i - l); };
  /* returns: decimals for each period. free: yearly %. Sortino compares only shortfalls below the risk-free rate. */
  function performance(returns, {periods, free = 0, market = null}) {
    const rf = Math.pow(1 + free / 100, 1 / periods) - 1, over = returns.map(r => r - rf), sd = spread(returns), down = Math.sqrt(sum(over, x => Math.min(0, x) ** 2) / over.length), growth = returns.reduce((v, r) => v * (1 + r), 1), sorted = [...returns].sort((a, b) => a - b); let peak = 1, v = 1, worst = 0, peakAt = 0, from = 0, to = 0; const path = [1], falls = [0];
    returns.forEach((r, i) => { v *= 1 + r; path.push(v); if (v > peak) { peak = v; peakAt = i + 1; } const f = v / peak - 1; falls.push(f * 100); if (f < worst) { worst = f; from = peakAt; to = i + 1; } });
    const cut = p => { const q = quantile(sorted, 1 - p), tail = sorted.filter(x => x <= q); return {value: Math.max(0, -q * 100), beyond: Math.max(0, -mean(tail) * 100)}; }, out = {total: (growth - 1) * 100, yearly: (Math.pow(growth, periods / returns.length) - 1) * 100, vol: sd * Math.sqrt(periods) * 100, sharpe: sd ? mean(over) / sd * Math.sqrt(periods) : null, sortino: down ? mean(over) / down * Math.sqrt(periods) : null, worst: worst * 100, from, to, path, falls, var95: cut(.95), var99: cut(.99), normal95: Math.max(0, (1.6448536269514722 * sd - mean(returns)) * 100), best: sorted.at(-1) * 100, bad: sorted[0] * 100, up: returns.filter(r => r > 0).length / returns.length * 100};
    if (market) { const beta = cov(returns, market) / cov(market, market), diff = returns.map((r, i) => r - market[i]), te = spread(diff); Object.assign(out, {beta, alpha: (mean(over) - beta * (mean(market) - rf)) * periods * 100, correlation: cov(returns, market) / sd / spread(market), info: te ? mean(diff) / te * Math.sqrt(periods) : null}); }
    return out;
  }
  /* Returns on dates every series has. */
  function align(series) { const maps = series.map(s => new Map(s.map(b => [b.date, b.close]))), dates = [...maps[0].keys()].filter(d => maps.every(m => m.get(d) > 0)).sort(); return {dates: dates.slice(1), returns: maps.map(m => dates.slice(1).map((d, i) => m.get(d) / m.get(dates[i]) - 1))}; }
  const mix = (returns, weights) => returns[0].map((_, i) => sum(returns, (r, k) => r[i] * weights[k]));
  /* Share of total volatility that comes from each holding. */
  function riskShare(returns, weights) { const all = mix(returns, weights), v = cov(all, all); return returns.map((r, i) => v ? weights[i] * cov(r, all) / v * 100 : 0); }

  // ==== Specialized =================================================================================================
  const poolLoss = ratio => (2 * Math.sqrt(ratio) / (1 + ratio) - 1) * 100;
  const effective = (rate, times) => (Math.pow(1 + rate / 100 / times, times) - 1) * 100;
  function transfer({amount, fee, percent, rate, market}) { const charged = fee + amount * percent / 100, sent = Math.max(0, amount - charged), got = sent * rate, best = amount * market; return {got, fees: charged, markup: sent * (1 - rate / market), cost: best ? (1 - got / best) * 100 : null}; }
  /* Debt share of GDP next year = this year x (1 + interest) / (1 + nominal growth) - primary balance. */
  function debtPath({debt, interest, growth, balance, years}) { const out = [debt]; for (let i = 0; i < years; i++) out.push(out[i] * (1 + interest / 100) / (1 + growth / 100) - balance); return {path: out, steady: debt * ((1 + interest / 100) / (1 + growth / 100) - 1)}; }
  /* Flat-rate loan: interest is charged on the first balance for the whole term. */
  function flatLoan({amount, rate, months, fees = 0}) { const pay = amount * (1 + rate / 100 * months / 12) / months, got = amount - fees, f = r => { const m = r / 1200; return (m ? pay * (1 - Math.pow(1 + m, -months)) / m : pay * months) - got; }; return {payment: pay, interest: pay * months - amount, real: solve(f, 0, 2000)}; }

  // ==== Personal ====================================================================================================
  const LIMITS = {2026: {plan: 24500, over50: 8000, over60: 11250, ira: 7500, iraOver50: 1100}, 2027: {plan: 25500, over50: 8500, over60: 11750, ira: 7500, iraOver50: 1100}};
  const planLimit = (year, age) => { const l = LIMITS[year]; return {plan: l.plan + (age >= 60 && age <= 63 ? l.over60 : age >= 50 ? l.over50 : 0), ira: l.ira + (age >= 50 ? l.iraOver50 : 0)}; };
  /* Matches by tier: 100% of the first 3% of pay and 50% of the next 2%, for example. */
  const match = (pay, percent, tiers) => { let left = percent, out = 0; for (const [upTo, rate] of tiers) { const used = Math.min(left, upTo); out += pay * used / 100 * rate / 100; left -= used; } return out; };
  const annuityValue = (payment, rate, months, due) => { const r = rate / 1200; return (r ? payment * (1 - Math.pow(1 + r, -months)) / r : payment * months) * (due ? 1 + r : 1); };
  const annuityRate = (price, payment, months) => payment * months <= price ? 0 : solve(r => annuityValue(payment, r, months) - price, 0, 1000);
  function utilization(cards) { const list = cards.filter(c => c.limit > 0), owed = sum(list, c => c.balance), limit = sum(list, c => c.limit); return {all: limit ? owed / limit * 100 : null, owed, limit, rows: list.map(c => ({...c, use: c.balance / c.limit * 100}))}; }

  const api = {lumpSum, holdingGrowth, averageCost, salary, liquidity, profitability, enterprise,
    sum, mean, median, solve, npv, irr, mirr, payback, appraise, capm, unlever, relever, wacc, waccCurve, leverage, financing, waterfall, cycle, freed, orderSize, discountCost, factoring, aging, dcf, impliedGrowth, multiples, payout, gordon, buyback, merger, lbo, round, exit, forecast, hedge, days360, shift, schedule, bondPrice, bondYield, bondRisk, cdf, blackScholes, impliedVol, binomial, random, monteCarlo, forward, currencyForward, curve, swap, fra, black76, creditSwap, performance, align, mix, riskShare, quantile, poolLoss, effective, transfer, debtPath, flatLoan, LIMITS, planLimit, match, annuityValue, annuityRate, utilization};
  root.FynxFinance = api; if (node) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
