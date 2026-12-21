/* FYNX Ratings Engine: pure calculations, no DOM and no network. Shared by the Terminal RATE page, the scheduled
 * snapshot script (scripts/refresh-ratings.cjs) and the Node tests.
 *
 * Inputs   A company's annual SEC 10-K facts in the shape returned by the research service (`action=financials`,
 *          backend/research-core.cjs parseFinancials) and adjusted daily closes for the stock and, optionally, SPY.
 * Output   Twelve factor scores (0–100 or null), an overall research score (0–100 or null), every input with its
 *          reporting period, filing date and SEC accession, the data freshness, and the reason any factor was left out.
 *
 * Rules kept
 * - A metric that cannot be computed is null, never zero or neutral. A factor with no computable metric is null.
 * - The overall score needs the REQUIRED core factors, at least MIN_FACTORS scored factors covering MIN_WEIGHT of the
 *   scoreable weight, and a
 *   latest 10-K that ends no more than MAX_FILING_AGE_DAYS before the rating date. Otherwise it is null with a reason.
 * - Breakpoints are fixed, absolute and documented in METHOD (no peer ranking, no model, no opinion), so anyone can
 *   recompute a score from the inputs shown next to it.
 * - Scores describe reported fundamentals and recent price behaviour. They are not forecasts, price targets,
 *   recommendations or a guarantee of any investment outcome. */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FynxRatings = api;
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const VERSION = '1.0.0';
  const DAY = 86400000;
  const MIN_FACTORS = 7, MIN_WEIGHT = 0.7, MIN_YEARS = 3, REQUIRED = ['financialStrength', 'profitability', 'valuation'], MAX_FILING_AGE_DAYS = 550, MIN_PRICE_DAYS = 200, MAX_PRICE_AGE_DAYS = 7;
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const round = (v, d = 1) => finite(v) ? Math.round(v * 10 ** d) / 10 ** d : null;
  const median = a => { const s = a.filter(finite).sort((p, q) => p - q); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
  const mean = a => { const s = a.filter(finite); return s.length ? s.reduce((p, q) => p + q, 0) / s.length : null; };

  /* Piecewise-linear map from a metric to 0–100. `points` are [metric, score] pairs in ascending metric order;
   * values outside the range take the end score. Every breakpoint is published in METHOD. */
  function scale(v, points) {
    if (!finite(v)) return null;
    if (v <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      const [x1, y1] = points[i], [x0, y0] = points[i - 1];
      if (v <= x1) return y0 + (y1 - y0) * (v - x0) / (x1 - x0);
    }
    return points[points.length - 1][1];
  }

  /* Metric definitions. `pts` are the published breakpoints; `fmt` is how the input is shown (pct | x | yrs | n). */
  const M = {
    equityRatio: {label: 'Equity / total assets', fmt: 'pct', pts: [[0, 0], [0.1, 25], [0.3, 60], [0.5, 85], [0.7, 100]]},
    cashToDebt: {label: 'Cash / total debt', fmt: 'x', pts: [[0, 0], [0.25, 30], [0.75, 65], [1.5, 90], [3, 100]]},
    revenueCagr3: {label: 'Revenue growth, 3-year annual rate', fmt: 'pct', pts: [[-0.1, 0], [0, 30], [0.05, 55], [0.1, 75], [0.2, 95], [0.3, 100]]},
    revenueYoY: {label: 'Revenue growth, latest year', fmt: 'pct', pts: [[-0.15, 0], [0, 30], [0.05, 55], [0.12, 80], [0.25, 100]]},
    netMargin: {label: 'Net margin, latest year', fmt: 'pct', pts: [[-0.1, 0], [0, 25], [0.05, 50], [0.12, 75], [0.25, 100]]},
    netMarginMedian: {label: 'Net margin, median of up to 5 years', fmt: 'pct', pts: [[-0.1, 0], [0, 25], [0.05, 50], [0.12, 75], [0.25, 100]]},
    earningsYield: {label: 'Earnings yield (EPS / price, inverse of P/E)', fmt: 'pct', pts: [[0, 0], [0.02, 25], [0.04, 50], [0.07, 80], [0.1, 100]]},
    fcfYield: {label: 'Free-cash-flow yield (FCF / market value)', fmt: 'pct', pts: [[-0.02, 0], [0, 15], [0.02, 40], [0.05, 75], [0.08, 100]]},
    debtToEquity: {label: 'Total debt / equity', fmt: 'x', invert: true, pts: [[0, 100], [0.3, 90], [0.8, 65], [1.5, 35], [3, 0]]},
    debtToOcf: {label: 'Years of operating cash flow to repay debt', fmt: 'yrs', invert: true, pts: [[0, 100], [1, 90], [3, 60], [5, 30], [8, 0]]},
    fcfMargin: {label: 'Free-cash-flow margin, latest year', fmt: 'pct', pts: [[-0.05, 0], [0, 25], [0.05, 50], [0.12, 75], [0.25, 100]]},
    fcfPositiveShare: {label: 'Years with positive free cash flow (of up to 5)', fmt: 'share', pts: [[0, 0], [0.4, 30], [0.8, 75], [1, 100]]},
    roe: {label: 'Return on average equity', fmt: 'pct', pts: [[-0.05, 0], [0, 20], [0.08, 50], [0.15, 75], [0.25, 100]]},
    roa: {label: 'Return on average assets', fmt: 'pct', pts: [[-0.02, 0], [0, 20], [0.03, 45], [0.07, 75], [0.12, 100]]},
    momentum12_1: {label: 'Price return, 12 months excluding the latest month', fmt: 'pct', pts: [[-0.4, 0], [-0.1, 30], [0, 45], [0.15, 70], [0.4, 100]]},
    relativeToSpy: {label: 'Return relative to SPY over the same window', fmt: 'pct', pts: [[-0.3, 0], [-0.1, 30], [0, 50], [0.1, 70], [0.3, 100]]},
    profitableShare: {label: 'Years with positive net income (of up to 5)', fmt: 'share', pts: [[0, 0], [0.4, 25], [0.8, 70], [1, 100]]},
    epsDeclineShare: {label: 'Share of years diluted EPS fell (of up to 4 changes)', fmt: 'share', invert: true, pts: [[0, 100], [0.25, 75], [0.5, 45], [0.75, 20], [1, 0]]},
    volatility: {label: 'Annualized volatility of daily returns, 1 year', fmt: 'pct', invert: true, pts: [[0.12, 100], [0.2, 80], [0.3, 55], [0.45, 25], [0.7, 0]]},
    maxDrawdown: {label: 'Largest peak-to-trough fall, 1 year', fmt: 'pct', invert: true, pts: [[0.05, 100], [0.15, 75], [0.3, 45], [0.5, 15], [0.7, 0]]}
  };

  /* Factors. `metrics` lists the metric ids averaged into the factor. `structural` factors have no measurable public
   * input in this release and are always reported as not scored, with the reason, rather than guessed. */
  const FACTORS = [
    {id: 'financialStrength', name: 'Financial strength', weight: 1, metrics: ['equityRatio', 'cashToDebt']},
    {id: 'revenueGrowth', name: 'Revenue growth', weight: 1, metrics: ['revenueCagr3', 'revenueYoY']},
    {id: 'profitability', name: 'Profitability', weight: 1, metrics: ['netMargin', 'netMarginMedian']},
    {id: 'valuation', name: 'Valuation', weight: 1, metrics: ['earningsYield', 'fcfYield']},
    {id: 'debtManagement', name: 'Debt management', weight: 0.8, metrics: ['debtToEquity', 'debtToOcf']},
    {id: 'cashFlow', name: 'Cash-flow generation', weight: 1, metrics: ['fcfMargin', 'fcfPositiveShare']},
    {id: 'capitalEfficiency', name: 'Capital efficiency', weight: 0.8, metrics: ['roe', 'roa']},
    {id: 'competitivePosition', name: 'Competitive position', weight: 0, structural: 'Needs market-share, pricing-power or peer-relative data that FYNX does not yet hold for every company. Not scored rather than estimated.'},
    {id: 'management', name: 'Management and governance', weight: 0, structural: 'Board, ownership and pay data (proxy statements) are not yet parsed into measurable inputs. Not scored rather than estimated.'},
    {id: 'momentum', name: 'Market momentum', weight: 0.6, metrics: ['momentum12_1', 'relativeToSpy']},
    {id: 'earningsConsistency', name: 'Earnings consistency', weight: 0.8, metrics: ['profitableShare', 'epsDeclineShare']},
    {id: 'businessRisk', name: 'Business risk (higher = lower risk)', weight: 0.8, metrics: ['volatility', 'maxDrawdown']}
  ];
  const SCOREABLE_WEIGHT = FACTORS.reduce((s, f) => s + f.weight, 0);
  const BANDS = [[80, 'Strong'], [65, 'Above average'], [50, 'Mixed'], [35, 'Weak'], [0, 'Very weak']];
  const band = s => finite(s) ? BANDS.find(([lo]) => s >= lo)[1] : null;

  /* ---------------------------------------- inputs from SEC facts ---------------------------------------- */
  const fact = (fin, end, id) => fin?.annual?.[end]?.[id] || null;
  const val = (fin, end, id) => { const f = fact(fin, end, id); return f && finite(f.value) ? f.value : null; };
  const evidence = (fin, end, ids) => ids.map(id => fact(fin, end, id)).filter(Boolean).map(f => ({tag: f.tag, end: f.end, filed: f.filed, accession: f.accession}));
  const totalDebt = (fin, end) => { const a = val(fin, end, 'longTermDebt'), b = val(fin, end, 'currentDebt'); return a === null && b === null ? null : (a || 0) + (b || 0); };
  const fcf = (fin, end) => { const o = val(fin, end, 'operatingCash'), c = val(fin, end, 'capex'); return o === null || c === null ? null : o - c; };

  function fundamentals(fin) {
    const periods = (fin?.periods || []).filter(p => fin.annual?.[p]).slice(0, 6), p0 = periods[0], p1 = periods[1];
    const out = {}, put = (id, value, detail, ev) => { out[id] = {value: finite(value) ? value : null, detail: detail || null, evidence: ev || []}; };
    if (!p0) return {periods, metrics: out};
    const rev = periods.map(p => val(fin, p, 'revenue')), inc = periods.map(p => val(fin, p, 'income')), eps = periods.map(p => val(fin, p, 'eps'));
    const assets0 = val(fin, p0, 'assets'), equity0 = val(fin, p0, 'equity'), cash0 = val(fin, p0, 'cash'), debt0 = totalDebt(fin, p0), ocf0 = val(fin, p0, 'operatingCash');
    put('equityRatio', assets0 > 0 && finite(equity0) ? equity0 / assets0 : null, `${p0} balance sheet`, evidence(fin, p0, ['equity', 'assets']));
    // No reported debt tags is unknown, not debt-free. A reported zero debt with cash scores at the top of the scale.
    put('cashToDebt', finite(cash0) && finite(debt0) ? (debt0 > 0 ? cash0 / debt0 : cash0 > 0 ? 3 : null) : null, `${p0} balance sheet`, evidence(fin, p0, ['cash', 'longTermDebt', 'currentDebt']));
    if (finite(rev[0]) && finite(rev[3]) && rev[3] > 0 && rev[0] > 0) put('revenueCagr3', (rev[0] / rev[3]) ** (1 / 3) - 1, `${periods[3]} to ${p0}`, [...evidence(fin, p0, ['revenue']), ...evidence(fin, periods[3], ['revenue'])]);
    else put('revenueCagr3', null, 'Needs four comparable annual revenue figures');
    put('revenueYoY', finite(rev[0]) && finite(rev[1]) && rev[1] > 0 ? rev[0] / rev[1] - 1 : null, p1 ? `${p1} to ${p0}` : null, [...evidence(fin, p0, ['revenue']), ...(p1 ? evidence(fin, p1, ['revenue']) : [])]);
    const margins = periods.slice(0, 5).map((p, i) => finite(rev[i]) && rev[i] > 0 && finite(inc[i]) ? inc[i] / rev[i] : null);
    put('netMargin', margins[0], `Year ended ${p0}`, evidence(fin, p0, ['income', 'revenue']));
    put('netMarginMedian', margins.filter(finite).length >= 3 ? median(margins) : null, `${margins.filter(finite).length} fiscal years`);
    // Debt against zero/negative equity or negative operating cash flow takes the bottom of the scale (documented in METHOD).
    const negEq = finite(debt0) && debt0 > 0 && finite(equity0) && equity0 <= 0, negOcf = finite(debt0) && debt0 > 0 && finite(ocf0) && ocf0 <= 0;
    put('debtToEquity', negEq ? M.debtToEquity.pts.at(-1)[0] : finite(debt0) && equity0 > 0 ? debt0 / equity0 : null, `${p0} balance sheet${negEq ? '; equity is zero or negative, scored at the bottom of the scale' : ''}`, evidence(fin, p0, ['longTermDebt', 'currentDebt', 'equity']));
    put('debtToOcf', negOcf ? M.debtToOcf.pts.at(-1)[0] : finite(debt0) && ocf0 > 0 ? debt0 / ocf0 : finite(debt0) && debt0 === 0 ? 0 : null, `Year ended ${p0}${negOcf ? '; operating cash flow was negative, scored at the bottom of the scale' : ''}`, evidence(fin, p0, ['longTermDebt', 'currentDebt', 'operatingCash']));
    const fcfs = periods.slice(0, 5).map(p => fcf(fin, p));
    put('fcfMargin', finite(fcfs[0]) && rev[0] > 0 ? fcfs[0] / rev[0] : null, `Operating cash flow minus capital spending, year ended ${p0}`, evidence(fin, p0, ['operatingCash', 'capex', 'revenue']));
    const fcfKnown = fcfs.filter(finite); put('fcfPositiveShare', fcfKnown.length >= 3 ? fcfKnown.filter(v => v > 0).length / fcfKnown.length : null, `${fcfKnown.filter(v => v > 0).length} of ${fcfKnown.length} years`);
    const equity1 = p1 ? val(fin, p1, 'equity') : null, assets1 = p1 ? val(fin, p1, 'assets') : null;
    const avgEq = finite(equity1) ? (equity0 + equity1) / 2 : equity0, avgAs = finite(assets1) ? (assets0 + assets1) / 2 : assets0;
    put('roe', finite(inc[0]) && avgEq > 0 ? inc[0] / avgEq : null, avgEq <= 0 ? 'Average equity is zero or negative' : `Year ended ${p0}`, evidence(fin, p0, ['income', 'equity']));
    put('roa', finite(inc[0]) && avgAs > 0 ? inc[0] / avgAs : null, `Year ended ${p0}`, evidence(fin, p0, ['income', 'assets']));
    const incKnown = inc.slice(0, 5).filter(finite); put('profitableShare', incKnown.length >= 3 ? incKnown.filter(v => v > 0).length / incKnown.length : null, `${incKnown.filter(v => v > 0).length} of ${incKnown.length} years`);
    const epsK = eps.slice(0, 5), changes = []; for (let i = 0; i < epsK.length - 1; i++) if (finite(epsK[i]) && finite(epsK[i + 1])) changes.push(epsK[i] < epsK[i + 1]);
    put('epsDeclineShare', changes.length >= 3 ? changes.filter(Boolean).length / changes.length : null, `${changes.filter(Boolean).length} declines in ${changes.length} year-to-year changes`);
    // Diluted shares are derived as net income / diluted EPS (the same derivation the VALUE page uses).
    const shares = finite(inc[0]) && finite(eps[0]) && Math.abs(eps[0]) > 0.01 && inc[0] / eps[0] > 0 ? inc[0] / eps[0] : null;
    return {periods, metrics: out, eps0: eps[0], fcf0: fcfs[0], shares, p0};
  }

  /* ---------------------------------------- inputs from prices ---------------------------------------- */
  // closes: [{date:'YYYY-MM-DD', close:number}] ascending, split- and dividend-adjusted.
  function cleanCloses(rows) { return (rows || []).filter(r => r && /^\d{4}-\d\d-\d\d$/.test(r.date) && finite(r.close) && r.close > 0).sort((a, b) => a.date < b.date ? -1 : 1); }
  const closeOnOrBefore = (rows, date) => { for (let i = rows.length - 1; i >= 0; i--) if (rows[i].date <= date) return rows[i]; return null; };
  const shift = (date, days) => new Date(Date.parse(date + 'T00:00:00Z') + days * DAY).toISOString().slice(0, 10);
  function marketInputs(closes, spy, nowMs) {
    const rows = cleanCloses(closes), out = {}, put = (id, value, detail) => { out[id] = {value: finite(value) ? value : null, detail: detail || null, evidence: []}; };
    const last = rows[rows.length - 1];
    const fresh = last && (nowMs - Date.parse(last.date + 'T00:00:00Z')) / DAY <= MAX_PRICE_AGE_DAYS;
    if (!last || !fresh) { ['momentum12_1', 'relativeToSpy', 'volatility', 'maxDrawdown'].forEach(id => put(id, null, last ? `Latest close ${last.date} is older than ${MAX_PRICE_AGE_DAYS} days` : 'No price history')); return {metrics: out, price: null, priceDate: last?.date || null}; }
    const yearAgo = shift(last.date, -365), monthAgo = shift(last.date, -30);
    const year = rows.filter(r => r.date > yearAgo);
    const a = closeOnOrBefore(rows, yearAgo), b = closeOnOrBefore(rows, monthAgo);
    const mom = a && b && a.date >= shift(yearAgo, -10) ? b.close / a.close - 1 : null;
    put('momentum12_1', mom, a && b ? `${a.date} to ${b.date}` : 'Needs 12 months of closes');
    const s = cleanCloses(spy), sa = s.length ? closeOnOrBefore(s, a?.date || yearAgo) : null, sb = s.length ? closeOnOrBefore(s, b?.date || monthAgo) : null;
    put('relativeToSpy', finite(mom) && sa && sb && sa.date >= shift(yearAgo, -10) ? (1 + mom) / (sb.close / sa.close) - 1 : null, 'Same window as the 12-1 return');
    if (year.length >= MIN_PRICE_DAYS) {
      const r = []; for (let i = 1; i < year.length; i++) r.push(Math.log(year[i].close / year[i - 1].close));
      const m = mean(r), sd = Math.sqrt(r.reduce((t, x) => t + (x - m) ** 2, 0) / (r.length - 1));
      put('volatility', sd * Math.sqrt(252), `${year.length} trading days to ${last.date}`);
      let peak = year[0].close, dd = 0; for (const x of year) { peak = Math.max(peak, x.close); dd = Math.max(dd, 1 - x.close / peak); }
      put('maxDrawdown', dd, `${year[0].date} to ${last.date}`);
    } else { put('volatility', null, `Needs ${MIN_PRICE_DAYS} trading days in the last year`); put('maxDrawdown', null, `Needs ${MIN_PRICE_DAYS} trading days in the last year`); }
    return {metrics: out, price: last.close, priceDate: last.date};
  }

  /* ---------------------------------------- rating ---------------------------------------- */
  function rate({fin, closes, spy, symbol, now = Date.now()} = {}) {
    const nowMs = typeof now === 'number' ? now : Date.parse(now);
    const F = fundamentals(fin), P = marketInputs(closes, spy, nowMs), metrics = {};
    for (const id of Object.keys(M)) metrics[id] = F.metrics[id] || P.metrics[id] || {value: null, detail: 'No annual filing data', evidence: []};
    // Valuation combines the latest filing with the latest close.
    const mcap = finite(F.shares) && finite(P.price) ? F.shares * P.price : null;
    metrics.earningsYield = {value: finite(F.eps0) && finite(P.price) ? F.eps0 / P.price : null,
      detail: !P.priceDate ? 'Needs a recent close' : `Diluted EPS for ${F.p0} / close on ${P.priceDate}${finite(F.eps0) && F.eps0 <= 0 ? ' (a loss, so P/E is not meaningful and the yield scores 0)' : ''}`, evidence: F.p0 ? evidence(fin, F.p0, ['eps']) : []};
    metrics.fcfYield = {value: finite(F.fcf0) && mcap > 0 ? F.fcf0 / mcap : null, detail: mcap > 0 ? `FCF for ${F.p0} / derived market value on ${P.priceDate}` : 'Needs FCF, a share count derived from EPS and a recent close', evidence: F.p0 ? evidence(fin, F.p0, ['operatingCash', 'capex', 'income', 'eps']) : []};
    for (const [id, m] of Object.entries(metrics)) { m.score = scale(m.value, M[id].pts); m.id = id; m.label = M[id].label; m.fmt = M[id].fmt; }
    const factors = FACTORS.map(f => {
      if (f.structural) return {id: f.id, name: f.name, weight: f.weight, score: null, metrics: [], reason: f.structural};
      const ms = f.metrics.map(id => metrics[id]), scored = ms.filter(m => finite(m.score));
      const score = scored.length ? mean(scored.map(m => m.score)) : null;
      return {id: f.id, name: f.name, weight: f.weight, score: round(score, 1), metrics: ms.map(m => ({id: m.id, label: m.label, fmt: m.fmt, value: m.value, score: round(m.score, 1), detail: m.detail, evidence: m.evidence})),
        reason: scored.length ? (scored.length < ms.length ? `Scored on ${scored.length} of ${ms.length} inputs; the rest were unavailable.` : null) : 'No input for this factor could be computed from the available filings and prices.'};
    });
    const scored = factors.filter(f => finite(f.score) && f.weight > 0), wScored = scored.reduce((s, f) => s + f.weight, 0);
    const filingAge = F.p0 ? Math.round((nowMs - Date.parse(F.p0 + 'T00:00:00Z')) / DAY) : null;
    const blockers = [];
    if (!F.p0) blockers.push('No annual US-GAAP 10-K facts were available for this company.');
    else if (filingAge > MAX_FILING_AGE_DAYS) blockers.push(`The latest 10-K period (${F.p0}) is ${filingAge} days old, more than the ${MAX_FILING_AGE_DAYS}-day limit.`);
    else if (F.periods.length < MIN_YEARS) blockers.push(`Only ${F.periods.length} annual report${F.periods.length === 1 ? '' : 's'} on file; at least ${MIN_YEARS} are needed to judge growth and consistency.`);
    if (scored.length < MIN_FACTORS) blockers.push(`Only ${scored.length} of ${FACTORS.filter(f => f.weight > 0).length} scoreable factors had data; at least ${MIN_FACTORS} are required.`);
    const missingCore = REQUIRED.filter(id => !finite(factors.find(f => f.id === id).score));
    if (missingCore.length) blockers.push(`Required factor${missingCore.length > 1 ? 's' : ''} not scored: ${missingCore.map(id => FACTORS.find(f => f.id === id).name.toLowerCase()).join(', ')}.`);
    if (wScored / SCOREABLE_WEIGHT < MIN_WEIGHT) blockers.push(`Scored factors cover ${Math.round(wScored / SCOREABLE_WEIGHT * 100)}% of the factor weight; at least ${MIN_WEIGHT * 100}% is required.`);
    const overall = blockers.length ? null : round(scored.reduce((s, f) => s + f.score * f.weight, 0) / wScored, 0);
    const filed = [...new Set(Object.values(metrics).flatMap(m => m.evidence.map(e => e.filed)))].sort().pop() || null;
    return {
      version: VERSION, symbol: symbol || null, cik: fin?.cik ?? null, name: fin?.name || null, ratedAt: new Date(nowMs).toISOString(),
      overall, band: band(overall), blockers, coverage: {factors: scored.length, of: FACTORS.length, weight: round(wScored / SCOREABLE_WEIGHT, 3)},
      factors,
      freshness: {fiscalYearEnd: F.p0 || null, latestFiled: filed, filingAgeDays: filingAge, priceDate: P.priceDate, price: P.price, financialsFetchedAt: fin?.fetchedAt || null},
      sources: ['SEC EDGAR XBRL company facts (annual 10-K)', 'Adjusted daily closes (Yahoo Finance via FYNX market data)'],
      disclaimer: DISCLAIMER
    };
  }
  const DISCLAIMER = 'The FYNX research score summarises reported fundamentals and recent price behaviour with fixed, published rules. It is educational research, not a recommendation to buy, sell or hold, not a price target and not a guarantee of any future return. Scores can change when new filings or prices arrive.';

  /* ---------------------------------------- history ---------------------------------------- */
  // Compact form kept in the public snapshot history (assets/data/research/ratings.json).
  function snapshot(r) {
    return {date: r.ratedAt.slice(0, 10), version: r.version, overall: r.overall, band: r.band, fiscalYearEnd: r.freshness.fiscalYearEnd, latestFiled: r.freshness.latestFiled, priceDate: r.freshness.priceDate, price: round(r.freshness.price, 4),
      factors: Object.fromEntries(r.factors.filter(f => f.weight > 0).map(f => [f.id, f.score])), blockers: r.blockers.length ? r.blockers : undefined};
  }
  // Explain the difference between two snapshots in plain words: which factors moved and what changed underneath.
  function explainChange(prev, next, threshold = 5) {
    if (!prev) return ['First rating on record.'];
    const out = [];
    if (prev.version !== next.version) out.push(`Methodology changed from ${prev.version} to ${next.version}.`);
    if (prev.fiscalYearEnd !== next.fiscalYearEnd) out.push(`New annual report: fiscal year ended ${next.fiscalYearEnd} (filed ${next.latestFiled || 'date unknown'}) replaced ${prev.fiscalYearEnd || 'no prior report'}.`);
    else if (prev.latestFiled !== next.latestFiled) out.push(`An amended or later filing (${next.latestFiled}) updated reported figures.`);
    if (finite(prev.price) && finite(next.price) && prev.price > 0 && Math.abs(next.price / prev.price - 1) >= 0.05) out.push(`Share price moved ${next.price > prev.price ? 'up' : 'down'} ${Math.abs((next.price / prev.price - 1) * 100).toFixed(1)}% (${prev.priceDate} to ${next.priceDate}), which affects valuation, momentum and risk.`);
    const name = Object.fromEntries(FACTORS.map(f => [f.id, f.name]));
    for (const id of Object.keys(next.factors || {})) {
      const a = prev.factors?.[id], b = next.factors[id];
      if (finite(a) && finite(b) && Math.abs(b - a) >= threshold) out.push(`${name[id]} ${b > a ? 'rose' : 'fell'} from ${a.toFixed(0)} to ${b.toFixed(0)}.`);
      else if (finite(a) !== finite(b)) out.push(`${name[id]} ${finite(b) ? 'is now scored' : 'could no longer be scored'}.`);
    }
    if (finite(prev.overall) !== finite(next.overall)) out.push(finite(next.overall) ? 'An overall score is available again.' : 'The overall score was withheld: ' + (next.blockers || []).join(' '));
    if (!out.length) out.push('No material change.');
    return out;
  }
  // Append-only: a new snapshot is added when the score, a factor (by >= 1 point) or the underlying report changes,
  // or at least weekly. Old entries are never edited or removed.
  function appendHistory(list, snap, minDays = 7) {
    const h = Array.isArray(list) ? list.slice() : [], last = h[h.length - 1];
    if (last && last.date >= snap.date) return {history: h, added: false};
    const changed = !last || last.overall !== snap.overall || last.fiscalYearEnd !== snap.fiscalYearEnd || last.latestFiled !== snap.latestFiled || last.version !== snap.version ||
      Object.keys(snap.factors).some(k => finite(last.factors?.[k]) !== finite(snap.factors[k]) || Math.abs((last.factors?.[k] ?? 0) - (snap.factors[k] ?? 0)) >= 1) ||
      (Date.parse(snap.date) - Date.parse(last.date)) / DAY >= minDays;
    if (!changed) return {history: h, added: false};
    h.push({...snap, changes: explainChange(last, snap)});
    return {history: h, added: true};
  }

  /* ---------------------------------------- published methodology ---------------------------------------- */
  const fmtPt = (v, fmt) => fmt === 'pct' ? (v * 100).toFixed(0) + '%' : fmt === 'share' ? (v * 100).toFixed(0) + '%' : fmt === 'yrs' ? v + ' yrs' : v + '×';
  const METHOD = {
    version: VERSION, required: REQUIRED, minYears: MIN_YEARS, minFactors: MIN_FACTORS, minWeight: MIN_WEIGHT, maxFilingAgeDays: MAX_FILING_AGE_DAYS, minPriceDays: MIN_PRICE_DAYS, maxPriceAgeDays: MAX_PRICE_AGE_DAYS, bands: BANDS,
    factors: FACTORS.map(f => ({id: f.id, name: f.name, weight: f.weight, structural: f.structural || null,
      metrics: (f.metrics || []).map(id => ({id, label: M[id].label, breakpoints: M[id].pts.map(([x, y]) => `${fmtPt(x, M[id].fmt)} → ${y}`).join(', ')}))})),
    steps: [
      'Each input is mapped to 0–100 by straight-line interpolation between the published breakpoints. Values beyond the ends take the end score.',
      'A factor is the average of its inputs that could be computed. An input that cannot be computed is left out, never counted as zero or as 50.',
      'The overall score is the weight-averaged mean of the scored factors (weights shown). Competitive position and management are listed but carry no weight until measurable public inputs exist.',
      `No overall score is published when fewer than ${MIN_YEARS} annual reports are on file, when financial strength, profitability or valuation cannot be scored, when fewer than ${MIN_FACTORS} factors are scored, when the scored factors cover less than ${MIN_WEIGHT * 100}% of the weight, or when the latest 10-K period ended more than ${MAX_FILING_AGE_DAYS} days ago.`,
      'Debt against zero or negative equity, or against negative operating cash flow, takes the bottom of that scale. A loss gives a zero or negative earnings yield, which scores 0.',
      'Diluted share count is derived as net income ÷ diluted EPS from the same 10-K. Debt is long-term debt plus its current portion; leases and other borrowings may be missing. Free cash flow is operating cash flow minus purchases of property and equipment.',
      'Financial companies (banks, insurers) report differently; several inputs may be unavailable or less comparable for them.',
      'Breakpoints are absolute, not ranked against peers, so a score means the same thing across companies and over time. They are fixed per methodology version and any change is recorded in the score history.'
    ]
  };

  return {VERSION, METHOD, FACTORS, METRICS: M, DISCLAIMER, scale, band, fundamentals, marketInputs, rate, snapshot, explainChange, appendHistory};
});
