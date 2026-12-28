/* FYNX research score: public page (/tools/research-score). Same engine as the Terminal RATE page
 * (assets/js/terminal/ratings-core.js), the same SEC EDGAR facts and adjusted closes, the same published methodology.
 * Reads ?symbol= from links but never writes the ticker into the address bar or history. Educational research, not advice. */
(function () {
  'use strict';
  const R = window.FynxRatings, $ = s => document.querySelector(s);
  const form = $('#score-form'), input = $('#score-symbol'), status = $('#score-status'), out = $('#score-output');
  if (!R || !form || !out) return;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname), vercel = /(^|\.)vercel\.app$/.test(location.hostname);
  const RESEARCH = local ? ['/api/research'] : [vercel ? '/fn/research.js' : 'https://fynxfinanceworld.vercel.app/fn/research.js', 'https://us-central1-fynx-c7a28.cloudfunctions.net/webResearchData'];
  const MARKET = ['/fn/market.js', 'https://fynxfinanceworld.vercel.app/fn/market.js'];
  const HISTORY_URL = '/assets/data/research/ratings.json';
  const SYM_RE = /^[A-Z][A-Z.\-]{0,9}$/;
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const fmtDay = d => d ? new Date(String(d).slice(0, 10) + 'T12:00:00Z').toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'}) : '—';
  const fmtVal = (v, f) => !finite(v) ? '—' : f === 'pct' || f === 'share' ? (v * 100).toFixed(1) + '%' : f === 'yrs' ? v.toFixed(1) + ' yrs' : v.toFixed(2) + '×';
  const tone = s => !finite(s) ? 'na' : s >= 65 ? 'good' : s >= 50 ? 'mid' : 'low';
  const secLink = (cik, e) => `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${e.accession.replace(/-/g, '')}/${e.accession}-index.html`;

  async function getJSON(bases, qs, timeout) {
    let last;
    for (const base of bases) {
      try {
        const r = await fetch(base + qs, {signal: AbortSignal.timeout(timeout), credentials: 'omit', referrerPolicy: 'no-referrer', headers: {Accept: 'application/json'}});
        if (!/json/.test(r.headers.get('content-type') || '')) throw new Error('Not JSON');
        const d = await r.json(); if (!r.ok) throw Object.assign(new Error(d?.error || 'HTTP ' + r.status), {status: r.status});
        return d;
      } catch (e) { last = e; }
    }
    throw last || new Error('Unavailable');
  }
  let dirP = null, histP = null;
  const directory = () => dirP || (dirP = getJSON(RESEARCH, '?action=directory', 30000).then(d => d.companies || []).catch(e => { dirP = null; throw e; }));
  const history = () => histP || (histP = fetch(HISTORY_URL, {credentials: 'omit'}).then(r => r.ok ? r.json() : null).catch(() => null));
  const findCompany = (dir, sym) => { const alt = [sym, sym.replace('-', '.'), sym.replace('.', '-')]; return dir.find(c => String(c.symbol || '').toUpperCase().split(/\s*,\s*/).some(x => alt.includes(x))) || null; };
  const seriesOf = (d, sym) => { const v = d?.series?.[sym]; return Array.isArray(v) && Array.isArray(d.dates) ? d.dates.map((date, i) => ({date, close: v[i]})).filter(r => finite(r.close) && r.close > 0) : []; };

  function bar(score) {
    const b = el('span', 'rs-bar ' + tone(score)), i = el('i'); i.style.width = (finite(score) ? Math.max(2, score) : 0) + '%'; b.append(i);
    b.setAttribute('role', 'img'); b.setAttribute('aria-label', finite(score) ? `${Math.round(score)} out of 100` : 'Not scored'); return b;
  }
  function factorSection(f, cik) {
    const s = el('section', 'rs-factor'), h = el('h3'), num = el('strong', 'rs-num ' + tone(f.score), finite(f.score) ? f.score.toFixed(0) : 'n/s');
    h.append(el('span', '', f.name), el('small', '', f.weight ? `weight ${f.weight}` : 'no weight'), bar(f.score), num); s.append(h);
    if (f.metrics.length) {
      const t = el('table', 'rs-inputs'), cap = el('caption', 'rs-sr', `${f.name} inputs`), thead = el('thead'), hr = el('tr'), tb = el('tbody');
      ['Input', 'Value', 'Score', 'Period and source'].forEach(x => { const th = el('th', '', x); th.scope = 'col'; hr.append(th); }); thead.append(hr); t.append(cap, thead, tb);
      for (const m of f.metrics) {
        const tr = el('tr'), src = el('td', 'rs-src', m.detail || ''), ev = (m.evidence || []).find(e => e.accession);
        if (ev && cik) { const a = el('a', '', `10-K filed ${fmtDay(ev.filed)} ↗︎`); a.href = secLink(cik, ev); a.target = '_blank'; a.rel = 'noopener'; src.append(document.createTextNode(' · '), a); }
        const th = el('th', '', m.label); th.scope = 'row';
        tr.append(th, el('td', '', fmtVal(m.value, m.fmt)), el('td', 'rs-num ' + tone(m.score), finite(m.score) ? m.score.toFixed(0) : 'n/a'), src); tb.append(tr);
      }
      const wrap = el('div', 'rs-scroll'); wrap.append(t); s.append(wrap);
    }
    if (f.reason) s.append(el('p', 'rs-why', f.reason));
    return s;
  }
  function historySection(h, sym) {
    const s = el('section', 'rs-card'); s.append(el('h3', '', 'Score history'));
    const list = h?.ratings?.[sym]?.history;
    if (!list?.length) { s.append(el('p', 'rs-muted', h ? `No published history for ${sym} yet. FYNX records history each weekday for its tracked list (${Object.keys(h.ratings || {}).length} companies) when a score or filing changes, and at least weekly. The score above is computed now with the same rules.` : 'Score history is unavailable right now. The score above is unaffected.')); return s; }
    const t = el('table', 'rs-history'), thead = el('thead'), hr = el('tr'), tb = el('tbody');
    ['Date', 'Score', 'Fiscal year', 'Why it changed'].forEach(x => { const th = el('th', '', x); th.scope = 'col'; hr.append(th); }); thead.append(hr); t.append(thead, tb);
    for (const e of [...list].reverse()) {
      const tr = el('tr'), ul = el('ul'), why = el('td'); (e.changes || []).forEach(x => ul.append(el('li', '', x))); why.append(ul);
      tr.append(el('td', '', fmtDay(e.date)), el('td', 'rs-num ' + tone(e.overall), finite(e.overall) ? `${e.overall} · ${e.band}` : 'Withheld'), el('td', '', e.fiscalYearEnd || '—'), why); tb.append(tr);
    }
    const wrap = el('div', 'rs-scroll'); wrap.append(t); s.append(wrap, el('p', 'rs-muted', 'Append-only: entries are never edited or removed.'));
    return s;
  }

  let run = 0;
  async function rate(sym) {
    const id = ++run; out.replaceChildren(); out.setAttribute('aria-busy', 'true');
    status.textContent = `Reading ${sym}’s annual reports from SEC EDGAR and two years of prices…`;
    try {
      const co = findCompany(await directory(), sym);
      if (id !== run) return;
      if (!co) { status.textContent = `${sym} is not a US-listed company with SEC filings. Funds, indexes and most foreign listings cannot be rated.`; return; }
      const [fin, px, h] = await Promise.all([getJSON(RESEARCH, `?action=financials&cik=${co.cik}`, 30000), getJSON(MARKET, `?op=closes&symbols=${encodeURIComponent(sym)},SPY&range=2y`, 45000).catch(() => null), history()]);
      if (id !== run) return;
      const r = R.rate({fin, closes: seriesOf(px, sym), spy: seriesOf(px, 'SPY'), symbol: sym, now: Date.now()});
      status.textContent = finite(r.overall) ? `${r.name || sym}: ${r.overall} out of 100, ${r.band.toLowerCase()}.` : `${r.name || sym}: no overall score. ${r.blockers.join(' ')}`;
      render(r, sym, h);
    } catch (e) {
      if (id === run) status.textContent = e?.status === 400 ? `${sym} could not be read from SEC EDGAR.` : 'The data sources are unavailable right now. Please try again shortly.';
    } finally { if (id === run) out.removeAttribute('aria-busy'); }
  }

  function render(r, sym, h) {
    const head = el('section', 'rs-summary');
    const big = el('div', 'rs-score ' + tone(r.overall)); big.append(el('strong', '', finite(r.overall) ? String(r.overall) : '—'), el('span', '', finite(r.overall) ? `/100 · ${r.band}` : 'Withheld'));
    const facts = el('dl', 'rs-facts');
    for (const [k, v] of [['Company', `${r.name || sym} (${sym})`], ['Factors scored', `${r.coverage.factors} of ${r.coverage.of} · ${Math.round(r.coverage.weight * 100)}% of weight`],
      ['Latest 10-K', r.freshness.fiscalYearEnd ? `FY ended ${fmtDay(r.freshness.fiscalYearEnd)}, filed ${fmtDay(r.freshness.latestFiled)}` : 'None available'],
      ['Price used', finite(r.freshness.price) ? `$${r.freshness.price.toFixed(2)}, close ${fmtDay(r.freshness.priceDate)} (delayed)` : 'No recent close']]) { facts.append(el('dt', '', k), el('dd', '', v)); }
    head.append(big, facts);
    const ranked = r.factors.filter(f => finite(f.score) && f.weight).sort((a, b) => b.score - a.score);
    const verdict = el('p', 'rs-verdict ' + tone(r.overall), finite(r.overall)
      ? `Strongest: ${ranked.slice(0, 2).map(f => `${f.name.toLowerCase()} (${f.score.toFixed(0)})`).join(', ')}. Weakest: ${ranked.slice(-2).reverse().map(f => `${f.name.toLowerCase()} (${f.score.toFixed(0)})`).join(', ')}.`
      : `No overall score: ${r.blockers.join(' ')} The factor scores that could be computed are shown below.`);
    const factors = el('section', 'rs-card'); factors.append(el('h3', '', 'Factor scores, inputs and sources'));
    r.factors.forEach(f => factors.append(factorSection(f, r.cik)));
    const next = el('section', 'rs-card'); next.append(el('h3', '', 'Go deeper'));
    const links = el('p', 'rs-links');
    for (const [label, href] of [[`Open ${sym} in FYNX Terminal`, `/terminal?page=rate&arg=${encodeURIComponent(sym)}`], ['Company financial statements', '/tools/company-financials'], ['Company screener', '/tools/company-screener'], ['SEC filings ↗︎', `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${String(r.cik).padStart(10, '0')}`]]) {
      const a = el('a', 'rs-link', label); a.href = href; if (/^https:/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; } links.append(a);
    }
    const dl = el('button', 'rs-link', 'Download this rating (JSON)'); dl.type = 'button';
    dl.addEventListener('click', () => { const a = el('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], {type: 'application/json'})); a.download = `fynx-rating-${sym}-${r.ratedAt.slice(0, 10)}.json`; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); });
    links.append(dl); next.append(links, el('p', 'rs-muted', r.disclaimer));
    out.replaceChildren(head, verdict, factors, historySection(h, sym), next);
  }

  function clearScore() {
    ++run; // Discard any pending response to a different ticker.
    out.replaceChildren();
    out.removeAttribute('aria-busy');
    status.textContent = 'Enter a US stock ticker to calculate its score.';
  }
  input.addEventListener('input', clearScore);
  form.addEventListener('submit', e => {
    e.preventDefault(); const v = input.value.trim().toUpperCase();
    if (!SYM_RE.test(v)) { clearScore(); status.textContent = 'Enter a US stock ticker, for example AAPL.'; input.focus(); return; }
    rate(v);
  });
  for (const b of document.querySelectorAll('[data-score-example]')) b.addEventListener('click', () => { input.value = b.dataset.scoreExample; rate(b.dataset.scoreExample); });
  const q = new URLSearchParams(location.search).get('symbol');
  if (q && SYM_RE.test(q.toUpperCase())) { input.value = q.toUpperCase(); rate(q.toUpperCase()); }
  window.FynxResearchScore = {rate};
})();
