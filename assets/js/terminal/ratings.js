/* FYNX Terminal plugin: FYNX Ratings Engine.
 *
 * RATE <TICKER>   Overall research score (0–100) and twelve factor scores from SEC 10-K facts and adjusted closes, with
 *                 every input, its reporting period, filing date and a link to the filing, the data freshness, the reason
 *                 any factor or the overall score was withheld, the published score history and the full methodology.
 * Aliases: RATING, SCORE, FYNXSCORE. Calculations live in ratings-core.js (browser + Node tests + snapshot script).
 * Educational research, not advice; the page says so next to every score. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const R = window.FynxRatings, QL = T.QuantLab, QR = T.QuantResearch;
  if (!R || !QL || !QR || !PG) return;
  const {el, btn, store, finite, report} = T;
  const {kpis, loadCloses} = QL;
  const {card, note, symbolBox} = QR.ui;
  const GREEN = '#3ecf8e', RED = '#ff5a4f', AMBER = '#ffb000', GREY = '#7d8a83';
  const SYM_RE = /^[A-Z][A-Z.\-]{0,9}$/;
  const HISTORY_URL = '/assets/data/research/ratings.json';
  const colour = s => !finite(s) ? GREY : s >= 65 ? GREEN : s >= 50 ? AMBER : RED;
  const fmtDay = d => d ? new Date(d.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'}) : '—';
  const fmtVal = (v, f) => !finite(v) ? '—' : f === 'pct' || f === 'share' ? (v * 100).toFixed(1) + '%' : f === 'yrs' ? v.toFixed(1) + ' yrs' : v.toFixed(2) + '×';
  const secLink = (cik, e) => `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${e.accession.replace(/-/g, '')}/${e.accession}-index.html`;
  const state = () => { try { return {sym: 'AAPL', ...(JSON.parse(store.get('rate-state') || '{}') || {})}; } catch (_) { return {sym: 'AAPL'}; } };
  const save = s => store.set('rate-state', JSON.stringify(s));

  const st = el('style'); st.id = 'fx-rate-style';
  st.textContent = `.fx-rate-bar{position:relative;height:8px;border-radius:4px;background:rgba(125,138,131,.22);min-width:80px;overflow:hidden}
.fx-rate-bar>i{position:absolute;inset:0 auto 0 0;border-radius:4px}
.fx-rate-big{font:700 44px/1 var(--fx-mono,monospace);letter-spacing:-1px}
.fx-rate-f{border-top:1px solid rgba(125,138,131,.25);padding:10px 0}
.fx-rate-f h4{display:flex;gap:12px;align-items:center;justify-content:space-between;margin:0 0 6px;font-size:13px}
.fx-rate-f h4 span{flex:1}.fx-rate-f h4 b{min-width:44px;text-align:right;font-family:var(--fx-mono,monospace)}
.fx-rate-m{display:grid;grid-template-columns:minmax(0,1.6fr) 90px 70px minmax(0,1.4fr);gap:4px 10px;font-size:12px;margin:2px 0 0 12px}
.fx-rate-m small{opacity:.75;overflow-wrap:anywhere}.fx-rate-m a{color:inherit}
@media(max-width:700px){.fx-rate-m{grid-template-columns:minmax(0,1fr) auto auto;margin-left:0}.fx-rate-m small{grid-column:1/-1;margin-bottom:6px}}
.fx-rate-why{margin:4px 0 0 12px;font-size:12px;opacity:.8}
.fx-rate-hist td{vertical-align:top}.fx-rate-hist ul{margin:0;padding-left:16px}
.fx-ql .fx-rate-left th,.fx-ql .fx-rate-left td{text-align:left;white-space:normal}
.fx-rate-method summary{cursor:pointer;min-height:44px;display:flex;align-items:center}
@media(pointer:coarse){.fx-ql.fx-rate-page .fx-ql-btn,.fx-ql.fx-rate-page input:not([type=range]){min-height:44px;font-size:16px}}`;
  if (!document.getElementById(st.id)) document.head.append(st);

  const bar = s => { const b = el('div', 'fx-rate-bar'), i = el('i'); i.style.width = (finite(s) ? Math.max(2, s) : 0) + '%'; i.style.background = colour(s); b.append(i); b.setAttribute('role', 'img'); b.setAttribute('aria-label', finite(s) ? `${Math.round(s)} out of 100` : 'Not scored'); return b; };
  let historyP = null;
  const loadHistory = () => historyP || (historyP = T.getJSON(HISTORY_URL, {timeout: 15000}).catch(e => { historyP = null; report('rate-history', e); return null; }));
  const seriesOf = (data, sym) => { const m = data?.series?.get?.(sym); return m ? [...m.entries()].map(([date, close]) => ({date, close})) : []; };

  function factorBlock(f, cik) {
    const box = el('div', 'fx-rate-f'), h = el('h4');
    const num = el('b', '', finite(f.score) ? f.score.toFixed(0) : 'n/s'); num.style.color = colour(f.score);
    h.append(el('span', '', f.name + (f.weight ? ` · weight ${f.weight}` : ' · no weight')), bar(f.score), num); box.append(h);
    if (f.metrics.length) {
      const g = el('div', 'fx-rate-m');
      for (const m of f.metrics) {
        const src = el('small', '', m.detail || '');
        const ev = (m.evidence || []).filter(e => e.accession);
        if (ev.length && cik) { const a = el('a', '', ` · 10-K filed ${fmtDay(ev[0].filed)} ↗︎`); a.href = secLink(cik, ev[0]); a.target = '_blank'; a.rel = 'noopener'; src.append(a); }
        const sc = el('span', '', finite(m.score) ? m.score.toFixed(0) + '/100' : 'n/a'); sc.style.color = colour(m.score);
        g.append(el('span', '', m.label), el('span', '', fmtVal(m.value, m.fmt)), sc, src);
      }
      box.append(g);
    }
    if (f.reason) box.append(el('p', 'fx-rate-why', f.reason));
    return box;
  }

  function methodCard() {
    const d = el('details', 'fx-rate-method'); d.append(el('summary', '', `Methodology v${R.METHOD.version}: how every score is calculated`));
    for (const s of R.METHOD.steps) d.append(note(s));
    const t = el('table', 'fx-ql-tbl fx-rate-left'), hr = el('tr'); ['Factor', 'Weight', 'Input', 'Breakpoints (input → score)'].forEach(c => { const th = el('th', '', c); th.scope = 'col'; hr.append(th); });
    const thead = el('thead'), tb = el('tbody'); thead.append(hr); t.append(thead, tb);
    for (const f of R.METHOD.factors) {
      if (!f.metrics.length) { const tr = el('tr'); tr.append(el('td', '', f.name), el('td', '', '0'), el('td', '', '—'), el('td', '', f.structural)); tb.append(tr); continue; }
      f.metrics.forEach((m, i) => { const tr = el('tr'); tr.append(el('td', '', i ? '' : f.name), el('td', '', i ? '' : String(f.weight)), el('td', '', m.label), el('td', '', m.breakpoints)); tb.append(tr); });
    }
    const wrap = el('div'); wrap.style.overflow = 'auto'; wrap.append(t); d.append(wrap);
    d.append(note(`Bands: ${R.METHOD.bands.map(([lo, n]) => `${n} ${lo}+`).join(' · ')}. Bands describe reported fundamentals, not an expected return.`));
    return card('METHODOLOGY', d);
  }

  async function historyCard(w, sym) {
    const c = card('SCORE HISTORY'), body = el('div'); c.append(body); w.append(c);
    const s = note('Loading published score history…'); s.setAttribute('role', 'status'); body.append(s);
    const h = await loadHistory(); if (!w.isConnected) return;
    const list = h?.ratings?.[sym]?.history;
    if (!list?.length) { s.textContent = h ? `No published history for ${sym} yet. FYNX records history for the companies in its tracked list (${Object.keys(h.ratings || {}).length} today) each week and whenever a filing or score changes. The live score above is computed now from the same rules.` : 'Score history is unavailable right now. The live score above is unaffected.'; return; }
    s.remove();
    const t = el('table', 'fx-ql-tbl fx-rate-hist fx-rate-left'), hr = el('tr'); ['Date', 'Score', 'Fiscal year', 'Why it changed'].forEach(x => { const th = el('th', '', x); th.scope = 'col'; hr.append(th); });
    const thead = el('thead'), tb = el('tbody'); thead.append(hr); t.append(thead, tb);
    for (const e of [...list].reverse()) {
      const tr = el('tr'), ul = el('ul'); (e.changes || []).forEach(x => ul.append(el('li', '', x)));
      const sc = el('td', '', finite(e.overall) ? `${e.overall} · ${e.band}` : 'Withheld'); sc.style.color = colour(e.overall);
      const why = el('td'); why.append(ul); tr.append(el('td', '', fmtDay(e.date)), sc, el('td', '', e.fiscalYearEnd || '—'), why); tb.append(tr);
    }
    const wrap = el('div'); wrap.style.cssText = 'overflow:auto;max-height:380px'; wrap.append(t); body.append(wrap);
    body.append(note(`Append-only: entries are never edited or removed. Recorded ${fmtDay(h.generatedAt)} from the same methodology; a methodology change is listed as a reason.`));
  }

  async function renderRate(host, arg) {
    const S = state(); if (typeof arg === 'string' && SYM_RE.test(arg.toUpperCase())) { S.sym = arg.toUpperCase(); save(S); }
    PG.setHead('RATE', `FYNX research score · ${S.sym}`, 'Twelve factors from SEC filings and prices, scored with fixed published rules. Educational research, not advice');
    const w = el('div', 'fx-ql fx-ql-page fx-rate-page'); host.append(w);
    w.append(card('COMPANY', symbolBox(S.sym, s => { S.sym = s; save(S); PG.rerender(); }, 'US stock: AAPL, MSFT, JPM')));
    const st = note(`Reading ${S.sym}’s annual reports from SEC EDGAR and two years of prices…`); st.setAttribute('role', 'status'); w.append(st);
    let fin, px;
    try {
      [fin, px] = await Promise.all([T.loadFin(S.sym), loadCloses([S.sym, 'SPY'], '2y').catch(e => { report('rate-closes', e); return null; })]);
    } catch (e) { st.textContent = 'The data sources are unavailable right now. Try again shortly.'; report('rate', e); return; }
    if (!w.isConnected) return;
    if (!fin || fin.missing) { st.textContent = fin?.missing === 'directory' || !fin ? `${S.sym} is not a US-listed company with SEC filings. Funds, indexes and most foreign listings cannot be rated.` : `SEC financials for ${S.sym} are unavailable right now. ${fin.message || ''}`; return; }
    st.remove();
    const r = R.rate({fin, closes: seriesOf(px, S.sym), spy: seriesOf(px, 'SPY'), symbol: S.sym, now: Date.now()});
    kpis(w, [['RESEARCH SCORE', finite(r.overall) ? `${r.overall}/100` : 'Withheld', r.band || 'insufficient data', colour(r.overall)],
      ['FACTORS SCORED', `${r.coverage.factors} of ${r.coverage.of}`, `${Math.round(r.coverage.weight * 100)}% of weight`],
      ['LATEST 10-K', r.freshness.fiscalYearEnd ? `FY ${fmtDay(r.freshness.fiscalYearEnd)}` : '—', r.freshness.latestFiled ? `filed ${fmtDay(r.freshness.latestFiled)}` : 'no filing'],
      ['PRICE', finite(r.freshness.price) ? '$' + r.freshness.price.toFixed(2) : '—', r.freshness.priceDate ? `close ${fmtDay(r.freshness.priceDate)}` : 'no recent close']]);
    const v = el('div', 'fx-ql-verdict'); v.style.borderColor = colour(r.overall);
    const ranked = r.factors.filter(f => finite(f.score) && f.weight).sort((a, b) => b.score - a.score);
    v.textContent = finite(r.overall)
      ? `${r.name || S.sym} scores ${r.overall}/100 (${r.band.toLowerCase()}) on FYNX’s published rules. Strongest: ${ranked.slice(0, 2).map(f => `${f.name.toLowerCase()} ${f.score.toFixed(0)}`).join(', ')}. Weakest: ${ranked.slice(-2).reverse().map(f => `${f.name.toLowerCase()} ${f.score.toFixed(0)}`).join(', ')}.`
      : `No overall score for ${r.name || S.sym}: ${r.blockers.join(' ')} Factor scores that could be computed are shown below.`;
    w.append(v);
    const fc = card('FACTOR SCORES · INPUTS · SOURCES'); r.factors.forEach(f => fc.append(factorBlock(f, r.cik))); w.append(fc);
    w.append(card('EXPLORE IN THE TERMINAL', PG.chips([PG.go('Financial statements', 'fa', S.sym), PG.go('Valuation workbench', 'value', S.sym), PG.go('Investment committee', 'committee', S.sym), PG.go('Risk factor changes', 'risks', S.sym), PG.go('SEC filings', 'filings', S.sym), PG.go('Industry rivals', 'rivals', S.sym)])));
    await historyCard(w, S.sym); if (!w.isConnected) return;
    w.append(methodCard());
    const dl = btn('Download this rating (JSON)', 'fx-ql-btn', () => { const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], {type: 'application/json'})); a.download = `fynx-rating-${S.sym}-${r.ratedAt.slice(0, 10)}.json`; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); });
    w.append(card('SOURCES AND LIMITS', note(r.sources.join(' · ') + `. Financials retrieved ${fmtDay(r.freshness.financialsFetchedAt)}. Prices are delayed.`), note(r.disclaimer), dl));
  }

  for (const n of ['rate', 'rating', 'score', 'fynxscore']) PG.add(n, 'FYNX research score', renderRate);
  T.PAGE_NAMES.push('RATE', 'RATING', 'SCORE', 'FYNXSCORE');
  T.Ratings = {renderRate};
});
