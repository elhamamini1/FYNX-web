/* Public SEC frames in USD thousands. Balance-sheet ratios stay within each
 * frame. Never splice current-only debt into a two-year leverage comparison. */
(function (root, make) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = make(require('./screener-core.js'));
  else root.FynxCreditMonitor = make(root.FynxScreener);
})(globalThis, function (S) {
  'use strict';
  const finite = Number.isFinite;
  const nonnegative = n => finite(n) && n >= 0;
  const ratio = (n,d) => nonnegative(n) && finite(d) && d > 0 ? n / d : null;
  const change = (v,u) => finite(v) && finite(u) ? v - u : null;
  const share = (n,d) => {
    const r = ratio(n,d);
    return finite(r) ? 100 * r : null;
  };
  function universe(scan, data) {
    if (!scan?.stocks?.rows?.length || data?.unit !== 'USD thousands' || !data.companies) return [];
    const seen = new Map();
    for (const line of S.stocks(scan)) {
      const {symbol, name, sector, volume} = line, f = data.companies[symbol];
      if (!f || !Number.isSafeInteger(f.cik) || f.cik < 1 || !Number.isInteger(f.year) ||
          ['Finance','Real Estate','Not classified'].includes(sector)) continue;
      const issuer = seen.get(f.cik);
      if (issuer) {
        // A listed note or preferred share can sort before the common stock. The most traded listing names the issuer.
        if (finite(volume) && !(issuer.volume >= volume)) { Object.assign(issuer, {symbol, name, volume}); issuer.tickers.unshift(symbol); }
        else issuer.tickers.push(symbol);
        continue;
      }
      const get = (k,i = 0) => finite(f[k]?.[i]) ? f[k][i] : null;
      const assets = get('assets'), ca = get('current'), cl = get('currentDebts');
      if (!(assets > 0)) continue;
      const current = ratio(ca,cl), prior = ratio(get('current',1),get('currentDebts',1));
      const leverage = share(get('debt'), assets), previous = share(get('debt',1),get('assets',1));
      if (current === null && leverage === null) continue;
      const cash = get('cashFlow'), priorCash = get('cashFlow',1);
      const currentChange = change(current, prior), leverageChange = change(leverage, previous);
      const signals = {
        rising: leverageChange > 0, falling: currentChange < 0,
        both: leverageChange > 0 && currentChange < 0,
        shortfall: current !== null && current < 1,
        negative: cash < 0 && finite(priorCash) && priorCash >= 0
      };
      seen.set(f.cik, {symbol,name,sector,volume,cik:f.cik,tickers:[symbol],year:f.year,
        assets,ca,cl,current,prior,currentChange,leverage,previous,leverageChange,cash,priorCash,signals});
    }
    return [...seen.values()];
  }

  function screen(rows, {search = '', sector, year, signal, order = 'assets'} = {}) {
    const q = search.trim().toUpperCase();
    const matched = rows.filter(r => (!q || r.tickers.some(t => t.includes(q)) || r.name.toUpperCase().includes(q)) &&
      (!year || r.year === Number(year)) && (!sector || r.sector === sector) && (!signal || r.signals[signal]));
    return S.sort(matched, order, ['current','currentChange','symbol'].includes(order) ? 1 : -1);
  }
  function stress(r, cut, rise) {
    if (!nonnegative(cut) || cut > 100 || !nonnegative(rise) || rise > 1000 ||
        !nonnegative(r.ca) || !finite(r.cl) || r.cl <= 0) return null;
    const ca = r.ca * (1 - cut / 100), cl = r.cl * (1 + rise / 100);
    return {ratio:ca / cl, before:r.ca - r.cl, after:ca - cl};
  }
  function portfolio(rows, shock) {
    if (!rows.length || !nonnegative(shock) || shock > 100) return null;
    const result = {exposure:0, base:0, stressed:0, items:[]};
    for (const {symbol, exposure, pd, lgd} of rows) {
      if (!nonnegative(exposure) || exposure > 1e15 || !nonnegative(pd) || pd > 100 ||
          !nonnegative(lgd) || lgd > 100) return null;
      const adjusted = Math.min(pd + shock, 100);
      const loss = rate => exposure * (rate / 100) * (lgd / 100);
      const base = loss(pd), stressed = loss(adjusted);
      result.items.push({symbol, exposure, pd, lgd, adjusted, base, stressed});
      result.exposure += exposure;
      result.base += base;
      result.stressed += stressed;
    }
    return result;
  }
  function observations(r, scenario) {
    const lines = [];
    if (r.signals.shortfall) lines.push('Current liabilities exceed current assets.');
    if (r.signals.falling) lines.push('The current ratio fell year over year.');
    if (r.signals.rising) lines.push('Long-term debt rose as a share of assets.');
    if (r.cash < 0) lines.push(r.signals.negative ? 'Annual operating cash flow turned negative.' : 'Annual operating cash flow is negative.');
    if (scenario?.before >= 0 && scenario.after < 0) lines.push('Working capital turns negative under this shock.');
    if (!lines.length) lines.push('No deterioration flags in the available measures.');
    const gaps = [[r.currentChange,'current ratio'],[r.leverageChange,'debt share'],[change(r.cash,r.priorCash),'operating cash flow']]
      .filter(([v]) => !finite(v)).map(([,label]) => label);
    if (gaps.length) lines.push('Year-over-year comparison unavailable for ' + gaps.join(', ') + '.');
    return lines.join(' ');
  }
  // Keep the issuer's SEC frame separate from snapshot and memo creation dates.
  // No personal exposure or default assumptions enter the research memo.
  function memo(rows, {cut, rise, stamps, notes, created}) {
    if (!rows.length || !nonnegative(cut) || cut > 100 || !nonnegative(rise) || rise > 1000) return '';
    const number = (n,suffix='') => finite(n) ?
      n.toLocaleString('en-US',{maximumFractionDigits:4}) + suffix : 'unavailable';
    const date = iso => finite(Date.parse(iso)) ? new Date(iso).toISOString() : 'unavailable';
    const lines = ['FYNX  /  ISSUER CREDIT MEMO', 'Prepared ' + date(created),
      'SEC frames retrieved ' + date(stamps[0]),'Nasdaq listings retrieved ' + date(stamps[1]),'',
      'Amounts in USD thousands. Annual operating cash flow and the latest available',
      'balance sheet in each frame can have different period ends. Changes compare',
      'matching periods one year apart. Confirm exact dates in each issuer’s filings.',
      'Scenario reduces current assets by ' + cut + '% and increases current liabilities by ' + rise + '%.'];
    for (const [i,r] of rows.entries()) {
      const s = stress(r,cut,rise);
      lines.push('', '─'.repeat(60), (i+1) + '. ' + r.name + ' (' + r.tickers.join(' / ') + ')',
        r.sector + '  ·  CIK ' + r.cik + '  ·  SEC frame ' + r.year + ' compared with ' + (r.year-1),
        'Filings  https://www.sec.gov/edgar/browse/?CIK=' + r.cik, '',
        'REPORTED FIGURES AND RATIOS',
        'Total assets  ' + number(r.assets),
        'Current assets  ' + number(r.ca) + '  |  Current liabilities  ' + number(r.cl),
        'Current ratio  ' + number(r.current,'×') + '  |  Prior  ' + number(r.prior,'×'),
        'Long-term debt / assets  ' + number(r.leverage,'%') + '  |  Prior  ' + number(r.previous,'%'),
        'Annual operating cash flow  ' + number(r.cash) + '  |  Prior  ' + number(r.priorCash), '',
        'LIQUIDITY SCENARIO',
        s ? 'Working capital  ' + number(s.before) + '  |  After shock  ' + number(s.after) +
          '  |  Stressed ratio  ' + number(s.ratio,'×') : 'Insufficient current assets or liability data for the scenario.',
        '', 'OBSERVATIONS', observations(r,s), '', 'ANALYST NOTES',
        ...((notes.get(r.cik) || '').trim() || 'None entered.').split(/\r?\n/).map(line => '  ' + line));
    }
    lines.push('', '─'.repeat(60), 'SOURCES AND LIMITS',
      'FYNX matches Nasdaq listings with SEC XBRL frames by ticker and groups issuers by CIK.',
      'https://www.nasdaq.com/market-activity/stocks/screener',
      'https://www.sec.gov/search-filings/edgar-application-programming-interfaces',
      'Current ratio divides current assets by current liabilities. Debt share uses',
      'reported long-term debt, which can include leases or individual notes.',
      'Only liquidity is stressed. Flags use available data and do not establish credit quality.',
      'Educational research only. No rating, default forecast or investment recommendation.', '');
    return lines.join('\n');
  }
  return {universe,screen,stress,portfolio,observations,memo};
});
