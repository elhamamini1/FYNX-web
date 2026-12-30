/* FYNX Terminal plugin: Pro Desk, markets, deals and portfolios. Loads after prodesk.js, which owns the shared kit.
 *
 * SCATTER       Plot any two measures for the S&P 500, Nasdaq-100 or every US company above $2B, with the best-fit line.
 * RELVAL <T>    Where a company ranks in its sector on sixteen measures, and its closest peers.
 * DEALS         Mergers and tender offers from the last five days of SEC filings, new agreements, and a deal-spread calculator.
 * IPOCAL        New listings: priced, expected and filed, plus this year's class.
 * PRIVATE       Private funding rounds from SEC Form D notices.
 * FSEARCH       Full-text search inside every SEC filing since 2001.
 * STRESS        What past crises and your own shocks would do to a portfolio.
 * ATTRIB        Why a portfolio beat or trailed the S&P 500: sector choice versus stock choice.
 * Panels: DEAL, IPO, PRIV, MAP. Desk: DEAL FLOW. Calculations live in prodesk-core.js. Not advice. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const P = window.FynxProDesk, K = T.ProDesk, QL = T.QuantLab, QR = T.QuantResearch;
  if (!P || !K || !PG) return;
  const {el, btn, svg, finite} = T, {kpis, loadCloses} = QL, {card, note} = QR.ui;
  const {COLORS, UP, DOWN, AMBER, GREY, usd, pct, spct, mult, px, FMT, low, day, tint, research, once, branch, why, stateOf, saveState, page, status, verdict, ext, goLink, csvBtn, select, table, symbolForm, crossRows, responsive, tipBox, ticks, logTicks, axis, legend, SYM_RE, MINUS} = K;
  const XK = {usd, pct, x: mult}, xm = Object.fromEntries(P.XM.map(m => [m.id, m]));
  const link = (sym, name) => goLink(sym, 'des', sym, `Open ${name || sym}`);
  const num = v => v === null || v === undefined ? '—' : v.toLocaleString('en-US');
  const plural = (n, s, p = s + 's') => `${num(n)} ${n === 1 ? s : p}`;

  /* ================================================ SCATTER ================================================ */
  const LOGS = new Set(['cap', 'pe', 'ps', 'pb', 'revenue']), UNIV = [['sp500', 'S&P 500'], ['ndx', 'Nasdaq-100'], ['all', 'All above $2B']];
  const inUniverse = (rows, u) => rows.filter(r => u === 'all' ? r.cap >= 2e9 : r[u]);
  function scatterChart(rows, {x, y, sector, find, height = 460, compact = false}) {
    const host = el('div', 'pd-plot'), mx = xm[x], my = xm[y], fx = XK[mx.kind], fy = XK[my.kind], lx = LOGS.has(x), ly = LOGS.has(y); host.style.minHeight = height + 'px'; host.setAttribute('role', 'img'); host.setAttribute('aria-label', `${my.label} against ${mx.label} for ${rows.length} companies. The table below lists the values.`);
    const pts = rows.filter(r => finite(r[x]) && finite(r[y]) && (!lx || r[x] > 0) && (!ly || r[y] > 0)); if (pts.length < 8) { host.append(note('Too few companies report both measures.')); return {host, n: pts.length}; }
    const f = (v, l) => l ? Math.log(v) : v, range = (k, l) => { const v = pts.map(r => f(r[k], l)); let a = P.quantile(v, 0.01), b = P.quantile(v, 0.99); if (a === b) { a -= 1; b += 1; } const p = (b - a) * 0.05; return [a - p, b + p]; }, [x0, x1] = range(x, lx), [y0, y1] = range(y, ly);
    const shown = pts.filter(r => { const a = f(r[x], lx), b = f(r[y], ly); return a >= x0 && a <= x1 && b >= y0 && b <= y1; }), fit = P.regression(shown.map(r => f(r[x], lx)), shown.map(r => f(r[y], ly))), tip = tipBox(host), want = new Set((find || '').toUpperCase().split(/[\s,]+/).filter(Boolean));
    responsive(host, W => {
      const H = height, L = 10, R = 58, Tp = 10, B = 26, X = v => L + (f(v, lx) - x0) / (x1 - x0) * (W - L - R), Y = v => Tp + (y1 - f(v, ly)) / (y1 - y0) * (H - Tp - B), s = svg('svg', {viewBox: `0 0 ${W} ${H}`, height: H, 'aria-hidden': 'true'});
      const tk = (a, b, l, n) => l ? logTicks(Math.exp(a), Math.exp(b), n) : ticks(a, b, n);
      for (const v of tk(y0, y1, ly, 4)) { const q = Y(v); if (q < Tp || q > H - B) continue; s.append(svg('line', {x1: L, x2: W - R, y1: q, y2: q, stroke: !ly && v === 0 ? '#4b5953' : '#1b2421'})); const t = svg('text', {x: W - R + 6, y: q + 4}); t.textContent = axis(fy)(v); s.append(t); }
      for (const v of tk(x0, x1, lx, W < 520 ? 3 : 6)) { const q = X(v); if (q < L + 14 || q > W - R - 6) continue; const t = svg('text', {x: q, y: H - 7, 'text-anchor': 'middle'}); t.textContent = axis(fx)(v); s.append(t); }
      if (fit) { const at = u => Tp + (y1 - (fit.intercept + fit.slope * u)) / (y1 - y0) * (H - Tp - B), cid = 'pdc' + Math.random().toString(36).slice(2), cp = svg('clipPath', {id: cid}); cp.append(svg('rect', {x: L, y: Tp, width: W - L - R, height: H - Tp - B})); s.append(cp, svg('line', {x1: L, x2: W - R, y1: at(x0), y2: at(x1), stroke: '#8e9b94', 'stroke-dasharray': '5 4', 'clip-path': `url(#${cid})`})); }
      const hot = r => want.has(r.sym), on = r => !sector || r.sector === sector, r0 = compact ? 3 : 4;
      for (const r of [...shown].sort((a, b) => Number(hot(a)) - Number(hot(b)) || Number(on(a)) - Number(on(b)))) s.append(svg('circle', {cx: X(r[x]), cy: Y(r[y]), r: hot(r) ? 6 : r0, fill: hot(r) ? '#fff' : on(r) ? (sector ? COLORS[0] : COLORS[1]) : '#39443f', 'fill-opacity': hot(r) ? 1 : on(r) ? 0.8 : 0.55, stroke: '#000', 'stroke-width': 1}));
      // Direct labels: searched companies always, then the largest ones where there is room.
      const placed = [], label = (r, must) => { const cx = X(r[x]), cy = Y(r[y]) - 8, w = r.sym.length * 7 + 4, bx = Math.max(L, Math.min(W - R - w, cx - w / 2)), box = [bx, cy - 10, bx + w, cy + 3]; if (!must && (cy < Tp + 8 || placed.some(b => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]))) return; placed.push(box); const t = svg('text', {x: bx + w / 2, y: Math.max(Tp + 9, cy), 'text-anchor': 'middle', class: 'pd-lab', stroke: '#000', 'stroke-width': 3, 'paint-order': 'stroke'}); t.textContent = r.sym; s.append(t); };
      shown.filter(hot).forEach(r => label(r, true)); shown.filter(r => on(r) && !hot(r)).sort((a, b) => b.cap - a.cap).slice(0, compact ? 8 : W < 520 ? 10 : 26).forEach(r => label(r));
      const ring = svg('circle', {r: 8, fill: 'none', stroke: '#fff', 'stroke-width': 1.5, visibility: 'hidden'}); s.append(ring);
      const nearest = e => { const b = s.getBoundingClientRect(), mxp = (e.clientX - b.left) * W / b.width, myp = (e.clientY - b.top) * H / b.height; let best = null, bd = 1600; for (const r of shown) { const d = (X(r[x]) - mxp) ** 2 + (Y(r[y]) - myp) ** 2; if (d < bd) { bd = d; best = r; } } return best; };
      s.addEventListener('pointermove', e => { const r = nearest(e); s.style.cursor = r ? 'pointer' : ''; if (!r) { ring.setAttribute('visibility', 'hidden'); return tip.hide(); } ring.setAttribute('cx', X(r[x])); ring.setAttribute('cy', Y(r[y])); ring.setAttribute('visibility', 'visible'); tip.show(X(r[x]), Math.min(Y(r[y]), H - 110), `${r.sym} · ${r.name.slice(0, 26)}`, [[null, fy(r[y]), my.label], [null, fx(r[x]), mx.label], [null, usd(r.cap), 'market value']], W); });
      s.addEventListener('pointerleave', () => { ring.setAttribute('visibility', 'hidden'); tip.hide(); }); s.addEventListener('click', e => { const r = nearest(e); if (r) PG.open('des', r.sym); });
      host.querySelector('svg')?.remove(); host.prepend(s);
    });
    return {host, n: shown.length, cut: pts.length - shown.length, fit};
  }
  async function renderScatter(host, arg, alive) {
    const S = stateOf('scatter', {u: 'sp500', x: 'growth', y: 'ps', sector: '', find: ''}), w = page(host, 'SCATTER', 'Compare companies on any two measures', 'Find what stands out from the crowd'); const st = status(w, 'Loading company figures…');
    let rows; try { rows = await crossRows(); } catch (e) { st.textContent = why(e); return; } if (!alive()) return; st.remove();
    const bar = el('div', 'pd-bar'), out = el('div'); out.style.cssText = 'display:flex;flex-direction:column;gap:8px'; w.append(card('CHOOSE', bar), out); const opts = P.XM.map(m => [m.id, m.label]);
    const draw = () => {
      saveState('scatter', S); if (!xm[S.x]) S.x = 'growth'; if (!xm[S.y]) S.y = 'ps'; const uni = inUniverse(rows, S.u), sectors = [...new Set(uni.map(r => r.sector))].sort(); if (S.sector && !sectors.includes(S.sector)) S.sector = '';
      const find = el('input', 'sym'); find.value = S.find; find.placeholder = 'NVDA KO'; find.setAttribute('aria-label', 'Highlight tickers'); find.style.width = '120px'; find.addEventListener('change', () => { S.find = find.value.toUpperCase(); draw(); }); const fl = el('label', '', 'Highlight'); fl.append(find);
      bar.replaceChildren(PG.pageTabs(UNIV, S.u, v => { S.u = v; draw(); }), select('Up', opts, S.y, v => { S.y = v; draw(); }), select('Across', opts, S.x, v => { S.x = v; draw(); }), btn('Swap', 'fx-ql-btn', () => { [S.x, S.y] = [S.y, S.x]; draw(); }), select('Sector', [['', 'All sectors'], ...sectors.map(s => [s, s])], S.sector, v => { S.sector = v; draw(); }), fl);
      const c = scatterChart(uni, S), mx = xm[S.x], my = xm[S.y], r2 = c.fit?.r2, list = uni.filter(r => finite(r[S.x]) && finite(r[S.y]) && (!S.sector || r.sector === S.sector)).sort((a, b) => b[S.y] - a[S.y]);
      out.replaceChildren(card(`${my.label.toUpperCase()} (UP) AGAINST ${mx.label.toUpperCase()} (ACROSS)`, c.host, note(`${plural(c.n, 'company', 'companies')} shown${c.cut ? `, ${c.cut} extreme values left off the chart but kept in the table` : ''}. ${c.fit ? `The dashed line is the best fit: ${low(mx.label)} explains ${Math.round(r2 * 100)}% of the differences in ${low(my.label)}${r2 < 0.1 ? ', which is almost nothing' : ''}.` : ''} Select a dot to open the company.`)),
        card('TABLE', table(['Ticker', 'Company', 'Sector', my.label, mx.label, 'Market value'], list.slice(0, 100).map(r => [link(r.sym, r.name), {t: r.name.slice(0, 40)}, r.sector, XK[my.kind](r[S.y]), XK[mx.kind](r[S.x]), usd(r.cap)]), {left: [1, 2]}), csvBtn(`fynx-${S.y}-vs-${S.x}.csv`, () => [['Ticker', 'Company', 'Sector', 'Industry', my.label, mx.label, 'Market value'], ...list.map(r => [r.sym, r.name, r.sector, r.industry, r[S.y], r[S.x], r.cap])], `Download all ${list.length} (CSV)`)));
    }; draw();
    w.append(note(`Company figures: SEC EDGAR, fiscal ${rows.year || 'year'}. Prices and market values: Nasdaq, ${day(rows.asOf)}, delayed. Returns cover S&P 500 and Nasdaq-100 members. Figures that companies filed in the wrong unit are left out.`));
  }

  /* ================================================ RELVAL ================================================ */
  async function renderRelval(host, arg, alive) {
    const S = stateOf('relval', {sym: 'AAPL'}); if (typeof arg === 'string' && SYM_RE.test(arg.toUpperCase().replace('.', '-'))) S.sym = arg.toUpperCase().replace('.', '-'); saveState('relval', S);
    const w = page(host, 'RELVAL', `${S.sym} against its sector`, 'Sixteen measures, ranked against comparable companies'); w.append(card('COMPANY', symbolForm(S.sym, s => PG.replaceTopArg(s)))); const st = status(w, 'Ranking…');
    let rows; try { rows = await crossRows(); } catch (e) { st.textContent = why(e); return; } if (!alive()) return; const R = P.rankAgainst(rows, S.sym);
    if (!R || R.peers.length < 5) { st.textContent = `${S.sym} is not in the US company list with enough peers to rank. Try a US-listed stock worth more than $300M.`; return; } st.remove();
    const {me, metrics, peers} = R, scored = metrics.filter(m => finite(m.score)).sort((a, b) => b.score - a.score), grp = ids => P.mean(metrics.filter(m => ids.includes(m.id) && finite(m.score)).map(m => m.score)), val = grp(['pe', 'ps', 'pb']), qual = grp(['netMargin', 'roe', 'growth']), mom = grp(['r3m', 'r6m', 'r1y']), sc = v => finite(v) ? Math.round(v * 100) + ' of 100' : '—', col = v => !finite(v) ? null : v >= 0.6 ? UP : v <= 0.4 ? DOWN : null;
    kpis(w, [['VALUE', sc(val), 'cheaper is higher', col(val)], ['QUALITY AND GROWTH', sc(qual), 'margins, returns, growth', col(qual)], ['MOMENTUM', sc(mom), '3, 6 and 12-month returns', col(mom)], ['SIZE RANK', `${peers.filter(p => p.cap > me.cap).length + 1} of ${peers.length + 1}`, usd(me.cap)], ['SECTOR', me.sector, `${peers.length} peers`]]);
    if (scored.length > 3) verdict(w, `${me.name} stands out most on ${low(scored[0].label)} (${XK[scored[0].kind](scored[0].value)} against a sector median of ${XK[scored[0].kind](scored[0].median)}) and looks weakest on ${low(scored.at(-1).label)} (${XK[scored.at(-1).kind](scored.at(-1).value)} against ${XK[scored.at(-1).kind](scored.at(-1).median)}).`);
    const g = el('div', 'pd-rank'); for (const h of ['Measure', S.sym, 'Lowest in sector to highest', 'Median']) g.append(el('span', 'hd' + (h === S.sym ? ' v' : h === 'Median' ? ' m' : ''), h));
    for (const m of metrics) { if (!finite(m.value)) continue; const tr = el('div', 'pd-track'), i = el('i'); tr.setAttribute('role', 'img'); if (m.rank === null) tr.setAttribute('aria-label', 'Not ranked'); else { i.style.left = m.rank * 100 + '%'; i.style.background = m.score === null ? '#8e9b94' : m.score >= 0.6 ? UP : m.score <= 0.4 ? DOWN : AMBER; tr.append(i); tr.setAttribute('aria-label', `Higher than ${Math.round(m.rank * 100)}% of the sector`); tr.title = tr.getAttribute('aria-label'); } g.append(el('span', '', m.label), el('span', 'v', XK[m.kind](m.value)), tr, el('span', 'm', XK[m.kind](m.median))); }
    w.append(card('POSITION IN THE SECTOR', g, note('Green dots are on the favourable side for that measure, red on the unfavourable side. For P/E, P/S, P/B and debt, lower counts as favourable. Grey has no good or bad side. The tick in the middle is the halfway point.')));
    const cols = ['pe', 'ps', 'netMargin', 'roe', 'growth', 'r1y']; w.append(card(R.sameIndustry ? `CLOSEST IN ${me.industry.toUpperCase()}` : 'CLOSEST BY SIZE IN THE SECTOR', table(['Ticker', 'Company', 'Market value', ...cols.map(c => xm[c].label)], [me, ...R.closest].map(r => ({em: r === me, cells: [link(r.sym, r.name), {t: r.name.slice(0, 34)}, usd(r.cap), ...cols.map(c => XK[xm[c].kind](r[c]))]})), {left: [1]}), PG.chips([PG.go('Plot them', 'scatter'), PG.go('Chart fundamentals', 'fchart', [S.sym, ...R.closest.slice(0, 3).map(r => r.sym)].join(' ')), PG.go('Every rival', 'rivals', S.sym)])));
    w.append(card('NEXT', K.related(S.sym)), note(`Peers: ${me.gics ? 'S&P 500 and Nasdaq-100 members in the same GICS sector' : 'US-listed companies above $300M in the same Nasdaq sector'}. Company figures are from the latest fiscal year on SEC EDGAR, so growth can lag the news. Prices are delayed.`));
  }

  /* ================================================ DEALS ================================================ */
  const loadFilings = () => branch('market-discovery-data', 'filings.json').then(d => { if (!d?.days) throw new Error('No filings'); return d; });
  const span = f => { const k = Object.keys(f.days).sort(); return `${day(k[0])} to ${day(k.at(-1))}`; };
  const dealTitle = d => d.parties.slice(0, 3).map(p => p.name).join(' · ') + (d.parties.length > 3 ? ` and ${d.parties.length - 3} more` : '');
  const cikOf = value => /^(?:cik\s*)?\d{1,10}$/i.test(value) ? Number(String(value).replace(/^cik\s*/i, '')) : 0;
  const issuerLink = (pageName, cik, text, label) => goLink(text, pageName, 'cik' + cik, label);
  const noticeKey = (cik, accession) => 'cik' + cik + '-' + accession;
  function issuerLookup(pageName, hint, value, filter) {
    const wrap = el('div'), form = el('form', 'pd-bar'), q = el('input', 'grow'), result = el('div');
    const isPrivate = pageName === 'private', submit = btn(isPrivate ? 'Search SEC' : 'Search', 'fx-ql-btn pri');
    q.type = 'search'; q.placeholder = isPrivate ? 'Issuer, sector or CIK' : 'Issuer, ticker or CIK';
    q.value = value; q.maxLength = 120; q.setAttribute('aria-label', hint);
    submit.type = 'submit'; form.append(q, submit); wrap.append(form, result);
    let turn = 0;
    q.addEventListener('input', () => { turn++; result.replaceChildren(); filter(q.value.trim()); });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const query = q.value.trim(), cik = cikOf(query), my = ++turn;
      if (cik) return PG.open(pageName, 'cik' + cik);
      if (!isPrivate) return filter(query);
      if (query.length < 2) return result.replaceChildren(note('Enter at least two characters of an issuer name or its SEC CIK.'));
      result.replaceChildren(note('Searching SEC Form D filings…'));
      try {
        const d = await research({action: 'fulltext', q: '"' + query.replace(/"/g, '') + '"', forms: 'D,D/A'}, x => Array.isArray(x?.hits));
        if (my !== turn || !wrap.isConnected) return;
        const matches = new Map();
        for (const h of d.hits) {
          if (/^D(\/A)?$/.test(h.form) && h.name && h.cik) matches.set(h.cik, h.name);
        }
        const links = el('div', 'pd-bar');
        for (const [id, name] of matches) links.append(issuerLink('private', id, name + ' · CIK ' + id));
        result.replaceChildren(note(matches.size ? `Issuers in the first ${plural(d.hits.length, 'SEC result')} · Select one to review its full recent history.`
          : 'No issuers found in the SEC text search. Try a different name or CIK.'), links);
      } catch (error) { if (my === turn) result.replaceChildren(note(why(error))); }
    });
    return wrap;
  }
  // Both drill-downs use the existing submissions service. Notice details are
  // fetched one at a time because amendments can repeat the original sale.
  async function issuerHistory(host, cik, privateOffers, alive, accession) {
    const pageName = privateOffers ? 'private' : 'deals';
    const w = page(host, pageName.toUpperCase(), privateOffers ? 'Private offering history' : 'M&A filing history', 'SEC EDGAR · CIK ' + cik);
    w.classList.add('pd-transactions');
    w.append(PG.chips([PG.go(privateOffers ? 'All private rounds' : 'Recent deals', pageName, 'browse'),
      PG.go('All company filings', 'filings', String(cik)), ext('SEC profile', 'https://www.sec.gov/edgar/browse/?CIK=' + cik)]));
    const st = status(w, 'Loading issuer history…');
    let sub;
    try {
      sub = await once('issuer:' + cik, () => research({action: 'filings', cik}, d => d?.cik === cik && Array.isArray(d.filings)));
    } catch (e) { if (alive()) st.textContent = 'No verified issuer history available for CIK ' + cik + '. Check the SEC profile or try again later.'; return; }
    if (!alive()) return;
    st.remove();
    const rows = P.issuerTimeline(sub, privateOffers);
    const facts = [sub.industry, [sub.city, sub.state].filter(Boolean).join(', '), sub.incorporated && 'Incorporated in ' + sub.incorporated, ...(sub.tickers || [])];
    w.append(card(sub.name || 'CIK ' + cik, note([...facts.filter(Boolean), 'CIK ' + cik].join(' · ')),
      note(`SEC EDGAR submissions · ${plural(rows.length, 'match', 'matches')} in ${plural(sub.filings.length, 'recent filing')} · Retrieved ${day(sub.fetchedAt)}. Older records may be available on the SEC profile.`)));
    if (!rows.length) return w.append(note(privateOffers ? 'No Form D notices or amendments in these filings.' : 'No merger-related forms or acquisition, disposition or control items in these filings.'));
    const terms = el('div'); let request = 0;
    const inspect = async f => {
      const turn = ++request;
      terms.replaceChildren(note('Reading the notice…'));
      let data;
      try {
        data = await once('notice:' + cik + ':' + f.accession, () => research({action: 'formd', cik, accession: f.accession},
          d => d?.round?.cik === cik && d.round.amendment === (f.form === 'D/A') && d.url?.endsWith('/' + f.accession.replace(/-/g, '') + '/primary_doc.xml')));
      } catch (_) {
        if (alive() && turn === request) terms.replaceChildren(note('No verified terms available for this notice. Open the filing to review it.'), ext('SEC notice', f.link));
        return;
      }
      if (!alive() || turn !== request) return;
      const r = data.round, values = el('div');
      const amount = value => finite(value) ? '$' + num(value) : '—';
      kpis(values, [['SOLD', amount(r.sold), 'as filed'], ['OFFERED', r.indefinite ? 'Open-ended' : amount(r.offered), 'USD'],
        ['INVESTORS', num(r.investors), 'as filed'], ['FIRST SALE', day(r.firstSale), r.security.join(', ')]]);
      terms.replaceChildren(card(`${f.label} · ${day(f.filed)}`, values,
        note([r.entity, r.fundType, r.industry, r.revenue && 'Revenue range · ' + r.revenue, r.merger && 'Business combination'].filter(Boolean).join(' · ')),
        ext('Form ' + f.form + ' · ' + f.accession, f.link)));
    };
    if (privateOffers) {
      w.append(terms, note('Select a notice to inspect its terms. Amendments can restate earlier sales. Amounts sold do not measure company valuation.'));
      const initial = accession ? rows.find(f => f.accession === accession) : rows[0];
      if (initial) inspect(initial);
      else terms.append(note('This notice is outside the returned history. Open it on SEC EDGAR.'), ext('Selected notice', P.filingURL(cik, accession)));
    } else w.append(note('Each row is an issuer filing. These can cover different transactions, including exchanges and asset sales. Open the document for terms and closing status.'));
    const cells = rows.map(f => [privateOffers ? btn(day(f.filed), 'pd-link', () => {
      inspect(f); terms.scrollIntoView({block: 'nearest'});
    }, 'Inspect ' + f.accession) : day(f.filed), f.label, ext(f.form, f.link), f.accession]);
    w.append(card('FILING HISTORY', table(['Filed', 'Event', 'SEC filing', 'Accession'], cells, {left: [1]}),
      csvBtn('fynx-' + pageName + '-' + cik + '.csv', () => [['CIK', 'Company', 'Filed', 'Event', 'Form', 'Accession', 'Link'],
        ...rows.map(f => [cik, sub.name, f.filed, f.label, f.form, f.accession, f.link])])));
  }
  function dealItem(d) {
    const a = el('div', 'pd-item'), l = el('div'), p = el('p');
    p.append(el('span', 'pd-tag', d.label), ext(d.form, d.url));
    for (const t of d.tickers.slice(0, 3)) p.append(document.createTextNode('  ·  '), goLink(t, 'des', t));
    const det = el('details'), summary = el('summary', '', plural(d.count, 'filing') + ' · View timeline');
    det.append(summary);
    det.addEventListener('toggle', () => {
      if (!det.open || det.childElementCount > 1) return;
      const issuers = el('div', 'pd-bar');
      for (const party of d.parties) issuers.append(issuerLink('deals', party.cik, party.name + ' · History'));
      det.append(issuers, table(['Filed', 'Event', 'SEC filing'], d.filings.map(f => [day(f.day), P.STAGES[f.stage][1], ext(f.form, f.url)]), {left: [1]}));
    });
    l.append(el('h4', '', dealTitle(d)), p, det);
    a.append(l, el('div', 'r', day(d.day))); return a;
  }
  const list = (items, make, step = 25) => { const box = el('div'), l = el('div', 'pd-list'); let n = 0; const more = btn('Show more', 'fx-ql-btn', () => add()); more.style.marginTop = '8px'; const add = () => { items.slice(n, n + step).forEach(i => l.append(make(i))); n += step; more.hidden = n >= items.length; more.textContent = `Show more (${Math.max(0, items.length - n)} left)`; }; add(); box.append(l, more); return box; };
  function spreadCard() {
    const S = stateOf('spread', {price: '', cash: '', ratio: '', acquirer: '', brk: '', days: 120}), c = card('DEAL SPREAD CALCULATOR'), f = el('form', 'pd-form'), out = el('div'); out.style.marginTop = '10px'; f.addEventListener('submit', e => e.preventDefault()); const I = {};
    for (const [k, l, h] of [['price', 'Target’s share price now', ''], ['cash', 'Cash offered per share', 'leave empty for an all-share deal'], ['ratio', 'Buyer’s shares per target share', 'for example 0.45'], ['acquirer', 'Buyer’s share price', 'needed with a share ratio'], ['brk', 'Price if the deal fails', 'often the price before the news'], ['days', 'Days until it closes', '']]) { const b = el('label', '', l), i = el('input'); i.type = 'number'; i.min = 0; i.step = 'any'; i.inputMode = 'decimal'; i.value = S[k]; b.append(i); if (h) b.append(el('small', '', h)); f.append(b); I[k] = i; }
    const calc = () => { const v = k => I[k].value === '' ? 0 : +I[k].value; for (const k in I) S[k] = I[k].value; saveState('spread', S); const r = P.mergerSpread({price: v('price'), cash: v('cash'), ratio: v('ratio'), acquirer: v('acquirer'), breakPrice: v('brk') || undefined, days: v('days')}); if (!r) { out.replaceChildren(note('Enter the target’s price and the offer to see the spread.')); return; } const b = el('div'); kpis(b, [['OFFER VALUE', px(r.offer), 'per target share'], ['SPREAD', spct(r.gross, 2), px(r.dollars) + ' a share', tint(r.gross)], ['PER YEAR', spct(r.annual), finite(r.annual) ? `if it closes in ${v('days')} days` : 'enter the days left', tint(r.annual)], ['MARKET-IMPLIED ODDS', finite(r.probability) ? Math.round(r.probability * 100) + '%' : '—', finite(r.probability) ? 'that the deal closes' : 'needs the failure price'], ['LOSS IF IT FAILS', spct(r.downside), finite(r.ratio) ? `${r.ratio.toFixed(1)}× the possible gain` : '', finite(r.downside) ? DOWN : null]]); out.replaceChildren(b, note(r.gross < 0 ? 'The target trades above the offer. The market may expect a higher bid.' : 'The implied odds treat today’s price as a mix of the offer and the failure price. They ignore interest, dividends and changes in the buyer’s share price.')); };
    f.addEventListener('input', calc); calc(); c.append(f, out); return c;
  }
  // A document hit can be an exhibit of the same 8-K. Collapse by SEC accession
  // and identify the item(s) reported, never infer which agreement closed.
  async function mergerUpdates(out, alive) {
    const to = new Date().toISOString().slice(0, 10), from = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const filters = el('div', 'pd-bar'), box = el('div'), info = note(''), actions = el('div', 'pd-bar');
    const items = [['1.01', 'Material agreement'], ['1.02', 'Agreement terminated'], ['2.01', 'Acquisition or disposition'],
      ['5.01', 'Change in control'], ['5.07', 'Vote results']];
    let choice = '1.01', q = '', offset = 0;
    const docs = new Map();
    const matches = () => [...docs.values()].filter(h => (!choice || h.items.includes(choice)) &&
      (!q || h.name.toLowerCase().includes(q) || h.tickers.some(t => t.toLowerCase() === q) || h.cik === cikOf(q)))
      .sort((a, b) => b.date.localeCompare(a.date));
    const labels = h => items.filter(([k]) => h.items.includes(k)).map(([, name]) => name).join(' · ');
    const show = () => {
      const hits = matches();
      box.replaceChildren(hits.length ? list(hits, h => {
        const a = el('div', 'pd-item'), l = el('div'), p = el('p');
        const heading = el('h4');
        heading.append(issuerLink('deals', h.cik, h.name));
        l.append(heading, el('p', '', labels(h)));
        p.append(ext(h.form + ' · ' + h.accession, P.filingURL(h.cik, h.accession)));
        h.tickers.slice(0, 2).forEach(t => p.append(document.createTextNode('  ·  '), goLink(t, 'des', t)));
        l.append(p); a.append(l, el('div', 'r', day(h.date))); return a;
      }) : note('No matching filings in the documents loaded so far.'));
      download.disabled = !hits.length;
    };
    const download = csvBtn('fynx-merger-updates.csv', () => [['Filed', 'Issuer', 'CIK', 'Event', 'Accession', 'Link'],
      ...matches().map(h => [h.date, h.name, h.cik, labels(h), h.accession, P.filingURL(h.cik, h.accession)])]);
    const more = btn('Load more SEC documents', 'fx-ql-btn', load);
    const search = issuerLookup('deals', 'Filter loaded filings by issuer, ticker or CIK', '', v => { q = v.toLowerCase(); show(); });
    filters.append(select('Reported item', [['', 'All selected items'], ...items], choice, v => { choice = v; show(); }));
    async function load() {
      more.disabled = true;
      info.textContent = 'Searching SEC EDGAR…';
      try {
        const d = await once('mna-new:' + to + ':' + offset, () => research({action: 'fulltext', q: '"Agreement and Plan of Merger"',
          forms: '8-K', from, to, offset}, x => Array.isArray(x?.hits) && finite(x.total)));
        if (!alive()) return;
        for (const h of d.hits) {
          if (h.form === '8-K' && labels(h) && /^\d{10}-\d{2}-\d{6}$/.test(h.accession)) docs.set(h.accession, h);
        }
        offset += 100;
        more.hidden = offset >= d.total || offset > 900;
        info.textContent = `SEC EDGAR · Searched ${num(Math.min(offset, d.total))} of ${num(d.total)}${d.capped ? '+' : ''} matching documents in relevance order. Showing one record per matching filing.` +
          (offset > 900 && d.total > 1000 ? ' Limited to the first 1,000 documents.' : '');
        show();
      } catch (e) { if (alive()) info.textContent = why(e); }
      finally { more.disabled = false; }
    }
    download.disabled = true; actions.append(more, download);
    out.append(card('8-K MERGER UPDATES', note(`Filed ${day(from)} to ${day(to)}. These filings mention “Agreement and Plan of Merger”. A reported item could concern a different agreement. Check the original filing for terms and outcome.`),
      filters, search, info, actions, box));
    await load();
  }
  async function renderDeals(host, arg, alive) {
    if (cikOf(arg)) return issuerHistory(host, cikOf(arg), false, alive);
    const S = stateOf('deals', {tab: 'open'});
    if (arg) S.tab = ['new', 'spread'].includes(arg) ? arg : 'open';
    const w = page(host, 'DEALS', 'Mergers and takeovers', 'SEC filings, issuer timelines and spread analysis'), tabs = el('div'), out = el('div'); out.style.cssText = 'display:flex;flex-direction:column;gap:8px'; w.classList.add('pd-transactions'); w.append(tabs, out); let turn = 0;
    const draw = async () => {
      const my = ++turn, ok = () => alive() && my === turn; saveState('deals', S); tabs.replaceChildren(PG.pageTabs([['open', 'Recent filings'], ['new', '8-K updates'], ['spread', 'Spread calculator']], S.tab, v => { S.tab = v; draw(); })); out.replaceChildren();
      if (S.tab === 'spread') return out.append(spreadCard());
      if (S.tab === 'new') return mergerUpdates(out, ok);
      const st = status(out, 'Reading the SEC filing index…'); let f; try { f = await loadFilings(); } catch (e) { if (ok()) st.textContent = why(e); return; } if (!ok()) return; st.remove();
      const deals = P.dealFilings(f), stages = [...new Set(deals.map(d => d.label))];
      const cnt = label => deals.filter(d => d.label === label).length, box = el('div'), sel = el('div', 'pd-bar');
      kpis(out, [['GROUPS', num(deals.length), 'with recent filings'], ['TENDER OFFERS', num(cnt('Tender offer')), 'latest filing'],
        ['VOTES SET', num(cnt('Shareholder vote set')), 'final proxy'], ['DRAFT PROXIES', num(cnt('Draft merger proxy')), 'preliminary proxy']]);
      let stage = '', q = arg && !['open', 'browse', 'new', 'spread'].includes(arg) ? String(arg).slice(0, 120) : '';
      const matching = () => deals.filter(d => (!stage || d.label === stage) && (!q || d.parties.some(p => p.cik === cikOf(q) ||
        p.name.toLowerCase().includes(q.toLowerCase()) || p.tickers.some(t => t.toUpperCase() === q.toUpperCase()))));
      const show = () => {
        const rows = matching();
        box.replaceChildren(rows.length ? list(rows, dealItem) : note('No matches in this window. Search by SEC CIK to check older filings.'));
      };
      sel.append(select('Latest filing', [['', `All (${deals.length})`], ...stages.map(s => [s, `${s} (${cnt(s)})`])], stage, v => { stage = v; show(); }));
      const search = issuerLookup('deals', 'Company, ticker or SEC CIK', q, v => { q = v; show(); });
      show();
      out.append(card('M&A FILINGS', note(`${f.stale ? 'Cached · ' : ''}SEC EDGAR · ${span(f)}. Grouped by issuer and shared filing. A group can include several deals or a bond exchange. The latest form does not establish closing status.`),
        search, sel, box, csvBtn('fynx-deals.csv', () => [['Date', 'Filing type', 'Parties', 'Tickers', 'Form', 'Accession', 'Link'],
          ...matching().flatMap(d => d.filings.map(x => [x.day, P.STAGES[x.stage][1], d.parties.map(p => p.name).join(' / '), d.tickers.join(' '), x.form, x.acc, x.url]))])));
    }; draw();
  }

  /* ================================================ IPOCAL ================================================ */
  const loadIpos = () => branch('private-markets-data', 'ipos.json').then(d => d?.version === 1 ? d : null).catch(() => null);
  const ipoClass = rows => { const y = new Date().getUTCFullYear(), f = Object.fromEntries(rows.stocks.fields.map((k, i) => [k, i])); return rows.stocks.rows.filter(r => r[f.ipoYear] === y && r[f.marketCap] > 3e8).map(r => ({sym: String(r[f.symbol]).replace(/[./]/g, '-'), name: String(r[f.name]), cap: r[f.marketCap], price: r[f.price], chg: r[f.changePct], sector: r[f.sector]})).sort((a, b) => b.cap - a.cap); };
  async function renderIpo(host, arg, alive) {
    const w = page(host, 'IPOCAL', 'New listings', 'Priced, expected and newly filed, plus this year’s class'), st = status(w, 'Loading…'), [cal, f, sc] = await Promise.all([loadIpos(), loadFilings().catch(() => null), T.loadScanner ? T.loadScanner().catch(() => null) : null]); if (!alive()) return; if (!cal && !f && !sc) { st.textContent = why({}); return; } st.remove();
    if (cal) { const pr = cal.priced || [], total = P.sum(pr.map(x => x.amount || 0)), real = pr.filter(x => !P.shell(x.name)); kpis(w, [['PRICED', String(pr.length), `since ${day(cal.from)}`], ['RAISED', usd(total), `${real.length} operating companies`], ['EXPECTED', String((cal.upcoming || []).length), 'with a date'], ['FILED', String((cal.filed || []).length), 'waiting to price']]);
      const row = (x, d) => [{t: x.name, cls: 'wrap', small: P.shell(x.name) ? 'Blank-check company' : ''}, x.symbol || '—', day(d), x.price ? '$' + x.price : '—', usd(x.amount)]; if (cal.upcoming?.length) w.append(card('EXPECTED', table(['Company', 'Ticker', 'Expected', 'Price', 'Offer size'], cal.upcoming.map(x => row(x, x.date))))); w.append(card('PRICED', table(['Company', 'Ticker', 'Priced', 'Price', 'Offer size'], pr.map(x => row(x, x.date)))), card('FILED', table(['Company', 'Ticker', 'Filed', 'Price', 'Offer size'], (cal.filed || []).map(x => row(x, x.date))))); }
    if (f) { const l = P.ipoFilings(f); let spac = false; const box = el('div'), b = el('div', 'pd-bar'); const draw = () => { const rows = l.filter(x => spac || !x.spac); b.replaceChildren(PG.pageTabs([['n', `Operating companies (${l.filter(x => !x.spac).length})`], ['y', `With blank-check companies (${l.length})`]], spac ? 'y' : 'n', v => { spac = v === 'y'; draw(); })); box.replaceChildren(list(rows, x => { const a = el('div', 'pd-item'), d = el('div'), p = el('p'); d.append(el('h4', '', x.name)); p.append(el('span', 'pd-tag', x.label), ext(`${x.form} on SEC.gov`, x.url)); if (x.tickers[0]) p.append(document.createTextNode('  ·  already trades as '), goLink(x.tickers[0], 'des', x.tickers[0])); d.append(p); const r = el('div', 'r'); r.append(el('b', '', day(x.day)), document.createTextNode(plural(x.steps.length, 'filing'))); a.append(d, r); return a; }, 15)); }; draw(); w.append(card('SHARE REGISTRATIONS FILED WITH THE SEC', b, box, note(`Filed ${span(f)}. S-1 and F-1 forms also cover share sales by companies that already trade; those show their ticker.`))); }
    if (sc) { const l = ipoClass(sc), y = new Date().getUTCFullYear(); w.append(card(`CLASS OF ${y} BY MARKET VALUE`, table(['Ticker', 'Company', 'Sector', 'Market value', 'Price', 'Day'], l.slice(0, 60).map(r => [link(r.sym, r.name), {t: r.name.slice(0, 42)}, r.sector || '—', usd(r.cap), px(r.price), {t: finite(r.chg) ? spct(r.chg / 100) : '—', c: tint(r.chg)}]), {left: [1, 2]}), note(`${plural(l.length, 'company', 'companies')} above $300M that Nasdaq lists with a ${y} first-trade year, spin-offs and re-listings included. Prices are delayed.`))); }
    w.append(PG.chips([PG.go('Recently listed', 'listings'), PG.go('Private rounds', 'private'), PG.go('Deals', 'deals')]), note(`Sources: ${cal ? 'Nasdaq IPO calendar, ' : ''}SEC EDGAR filing index, Nasdaq screener.`));
  }

  /* ================================================ PRIVATE ================================================ */
  const loadRounds = () => branch('private-markets-data', 'private.json').then(d => {
    const rounds = P.privateRounds(d);
    return rounds.length ? {...d, rounds} : null;
  }).catch(() => null);
  function hbars(rows, fmt) { const g = el('div', 'pd-hbar'), hi = Math.max(...rows.map(r => r[1])); rows.forEach(([n, v]) => { const i = el('i'); i.style.width = v / hi * 100 + '%'; i.style.background = COLORS[2]; const b = el('div'); b.append(i); g.append(el('span', '', n), b, el('b', '', fmt(v))); }); return g; }
  async function renderPrivate(host, arg, alive) {
    const chosen = /^cik(\d{1,10})-(\d{10}-\d{2}-\d{6})$/i.exec(arg);
    if (chosen && +chosen[1]) return issuerHistory(host, +chosen[1], true, alive, chosen[2]);
    if (cikOf(arg)) return issuerHistory(host, cikOf(arg), true, alive);
    const S = stateOf('private', {kind: 'co', sort: 'sold', q: ''}), w = page(host, 'PRIVATE', 'Private funding rounds', 'Issuer profiles and disclosed sales from SEC Form D notices'), st = status(w, 'Loading Form D notices…'), d = await loadRounds(); if (!alive()) return;
    w.classList.add('pd-transactions');
    const what = 'Form D covers exempt offerings by private and public issuers. This view shows initial notices, excluding business combinations where identified. Amounts are reported sales, not valuations.';
    if (d) {
      st.remove();
      const all = d.rounds, bar = el('div', 'pd-bar'), out = el('div');
      const benchmarkState = {};
      out.style.cssText = 'display:flex;flex-direction:column;gap:8px';
      if (arg === 'browse') { S.q = ''; S.kind = 'all'; }
      let limit = 100;
      const draw = () => {
        const q = S.q.toLowerCase(), pool = all.filter(r => S.kind === 'all' || (S.kind === 'fund') === Boolean(r.fund));
        const rows = pool.filter(r => !q || r.cik === cikOf(q) || [r.name, r.industry, r.state].join(' ').toLowerCase().includes(q))
          .sort((a, b) => S.sort === 'date' ? b.filed.localeCompare(a.filed) : (b[S.sort] ?? -1) - (a[S.sort] ?? -1));
        const sold = rows.filter(r => r.sold > 0), by = new Map();
        sold.forEach(r => by.set(r.industry || 'Not stated', (by.get(r.industry || 'Not stated') || 0) + r.sold));
        const ind = [...by].sort((a, b) => b[1] - a[1]).slice(0, 10), box = el('div');
        const reported = rows.filter(r => finite(r.sold));
        kpis(box, [['ISSUERS', num(new Set(rows.map(r => r.cik)).size), plural(rows.length, 'notice')],
          ['SOLD', usd(reported.length ? P.sum(reported.map(r => r.sold)) : null), plural(reported.length, 'reported amount')],
          ['MEDIAN SALE', usd(P.median(sold.map(r => r.sold))), 'positive amounts'],
          ['LARGEST', usd(sold.length ? Math.max(...sold.map(r => r.sold)) : null), sold.length ? sold.reduce((a, b) => b.sold > a.sold ? b : a).name.slice(0, 28) : '']]);
        const summary = rows.length ? table(['Issuer · View history', 'Industry', 'Sold', 'Offered', 'Investors', 'First sale', 'Filed'],
          rows.slice(0, limit).map(r => [{n: goLink(r.name, 'private', noticeKey(r.cik, r.accession)), cls: 'wrap',
            small: [r.state, r.founded && 'Incorporated ' + r.founded, r.security].filter(Boolean).join(' · ')},
          r.industry || '—', usd(r.sold), r.indefinite ? 'Open-ended' : usd(r.offered), num(r.investors), day(r.firstSale),
          ext(day(r.filed), P.filingURL(r.cik, r.accession), 'Form D for ' + r.name)]), {left: [1]})
          : note('No matches in this window. Search by SEC CIK to check older filings.');
        const actions = el('div', 'pd-bar');
        if (rows.length > limit) actions.append(btn('Show more (' + num(rows.length - limit) + ' left)', 'fx-ql-btn', () => { limit += 100; draw(); }));
        if (rows.length) actions.append(csvBtn('fynx-private-rounds.csv', () => [d.fields, ...rows.map(r => d.fields.map(k => r[k]))]));
        const bench = rows.length && window.FynxCapital?.rounds(T, all, rows, benchmarkState);
        out.replaceChildren(box, ...(bench ? [bench] : []), card('ROUNDS', summary, actions), ...(ind.length > 1 ? [card('MONEY RAISED BY INDUSTRY', hbars(ind, usd))] : []));
      };
      const change = () => { limit = 100; saveState('private', S); draw(); };
      const controls = () => bar.replaceChildren(PG.pageTabs([['co', 'Companies'], ['fund', 'Funds'], ['all', 'Both']], S.kind, v => {
        S.kind = v; controls(); change();
      }), select('Sort by', [['sold', 'Amount raised'], ['offered', 'Round size'], ['investors', 'Investors'], ['date', 'Newest']], S.sort, v => { S.sort = v; change(); }));
      const search = issuerLookup('private', 'Company, industry, state or SEC CIK', S.q, v => { S.q = v; change(); });
      controls();
      w.append(card('FIND AN ISSUER', note(`${d.stale ? 'Partial or cached · ' : ''}SEC EDGAR Form D · Filed ${day(d.from)} to ${day(all[0].filed)}. Select an issuer for earlier notices and amendments.`),
        bar, search), out, note(`${what} Snapshot prepared ${day(d.generatedAt)}.`));
      draw(); return;
    }
    // Without a usable snapshot, leave the SEC archive search available.
    let f;
    try { f = await loadFilings(); } catch (_) { /* The archive uses an independent source. */ }
    if (!alive()) return;
    st.remove();
    const l = P.privateFilings(f), co = l.filter(x => !P.fundLike(x.name));
    let kind = 'co', q = '';
    const bar = el('div', 'pd-bar'), box = el('div');
    if (l.length) kpis(w, [['NOTICES', num(l.length), span(f)], ['COMPANIES', num(co.length), 'judged by name'], ['FUNDS', num(l.length - co.length), 'and other pooled vehicles']]);
    const item = x => {
      const a = el('div', 'pd-item'), c = el('div'), p = el('p', '', `Filed ${day(x.day)}. `), r = el('div', 'r'), h = el('h4');
      const b = btn('Show amount', 'fx-ql-btn', async () => {
        b.disabled = true; b.textContent = 'Reading…';
        try {
          const {round: z} = await research({action: 'formd', cik: x.cik, accession: x.acc}, v => v?.round?.cik &&
            v.url?.endsWith('/' + x.acc.replace(/-/g, '') + '/primary_doc.xml'));
          // The index can list a co-issuer first. Attribute amounts only to the primary issuer named on Form D.
          h.replaceChildren(goLink(z.name, 'private', noticeKey(z.cik, x.acc)));
          r.replaceChildren(el('b', '', usd(z.sold) + ' sold'), document.createTextNode(`${z.indefinite ? 'open-ended round' : 'of ' + usd(z.offered)} · ${finite(z.investors) ? plural(z.investors, 'investor') : 'Investor count unavailable'}`));
          p.textContent = [z.industry, z.state, z.security.join(', '), z.firstSale ? 'first sale ' + day(z.firstSale) : 'first sale not reported'].filter(Boolean).join(' · ') + '  ';
          p.append(ext('Form D', P.filingURL(z.cik, x.acc)));
        } catch (_) { b.disabled = false; b.textContent = 'Try again'; }
      });
      h.append(goLink(x.name, 'private', noticeKey(x.cik, x.acc)));
      c.append(h, p); p.append(ext('Form D', x.url)); r.append(b); a.append(c, r); return a;
    };
    const draw = () => {
      const rows = l.filter(x => (kind === 'all' || (kind === 'fund') === P.fundLike(x.name)) && (!q || x.cik === cikOf(q) || x.name.toLowerCase().includes(q)));
      if (l.length) bar.replaceChildren(PG.pageTabs([['co', 'Companies'], ['fund', 'Funds'], ['all', 'Both']], kind, v => { kind = v; draw(); }));
      box.replaceChildren(rows.length ? list(rows, item) : note(l.length ? 'Nothing matches that filter.' : 'Recent notices are unavailable. Search SEC by issuer name or CIK.'));
    };
    w.append(card('LATEST NOTICES', bar, issuerLookup('private', 'Company name or SEC CIK', '', v => { q = v.toLowerCase(); draw(); }), box),
      note(`${what} Source · SEC EDGAR filing index.`));
    draw();
  }

  /* ================================================ FSEARCH ================================================ */
  const FORMS = [['', 'Every filing'], ['10-K,20-F,40-F', 'Annual reports'], ['10-Q', 'Quarterly reports'], ['8-K,6-K', 'News filings (8-K, 6-K)'], ['DEF 14A,DEFA14A', 'Proxy statements'], ['S-1,F-1,424B4', 'IPO documents'], ['DEFM14A,PREM14A,S-4,SC TO-T,425', 'Merger documents'], ['SC 13D,SC 13G,SCHEDULE 13D,SCHEDULE 13G', 'Large holders']], SPANS = [['30', 'Last 30 days'], ['365', 'Last year'], ['1825', 'Last 5 years'], ['0', 'Since 2001']];
  const ITEM = {'1.01': 'Material agreement', '1.02': 'Agreement ended', '1.03': 'Bankruptcy', '1.05': 'Cyber incident', '2.01': 'Acquisition or disposition', '2.02': 'Results', '2.03': 'New debt', '2.05': 'Restructuring', '2.06': 'Impairment', '3.01': 'Delisting notice', '3.02': 'Shares sold privately', '4.01': 'Auditor change', '4.02': 'Past results unreliable', '5.02': 'Executive change', '5.07': 'Vote results', '7.01': 'Investor disclosure', '8.01': 'Other event'};
  const IDEAS = ['"substantial doubt" "going concern"', '"material weakness"', '"tariffs" "price increases"', '"artificial intelligence" "capital expenditures"', '"customer concentration"', '"cybersecurity incident"', '"strategic alternatives"', '"share repurchase program"'];
  async function renderFsearch(host, arg, alive) {
    const S = stateOf('fsearch', {q: '', forms: '', span: '365', sym: ''}); if (typeof arg === 'string' && arg.trim()) S.q = arg.trim(); const w = page(host, 'FSEARCH', 'Search inside SEC filings', 'Every word of every filing since 2001, not just the titles'), f = el('form', 'pd-bar'), q = el('input', 'grow'), sym = el('input', 'sym'), out = el('div'); out.style.cssText = 'display:flex;flex-direction:column;gap:8px';
    q.type = 'search'; q.value = S.q; q.maxLength = 160; q.placeholder = 'Words, or an exact phrase in "quotes"'; q.setAttribute('aria-label', 'Search text'); sym.value = S.sym; sym.placeholder = 'Any company'; sym.setAttribute('aria-label', 'Company ticker (optional)'); sym.style.width = '120px'; const go = btn('Search', 'fx-ql-btn pri'); go.type = 'submit'; f.append(q, sym, select('In', FORMS, S.forms, v => { S.forms = v; }), select('From', SPANS, S.span, v => { S.span = v; }), go);
    const ideas = el('div', 'fx-ql-row'); ideas.style.marginTop = '8px'; IDEAS.forEach(t => ideas.append(btn(t.replace(/"/g, ''), 'fx-ql-btn', () => { q.value = t; run(); }))); w.append(card('SEARCH', f, ideas), out); let turn = 0;
    async function run() {
      const my = ++turn, ok = () => alive() && my === turn; S.q = q.value.trim(); S.sym = sym.value.trim().toUpperCase().replace('.', '-'); if (S.q.length < 2) { T.say('Type at least two characters.'); return q.focus(); } saveState('fsearch', S); out.replaceChildren(); const st = status(out, 'Searching SEC EDGAR…'); let cik = ''; if (S.sym) { try { cik = (await K.company(S.sym)).cik; } catch (e) { if (ok()) st.textContent = why(e); return; } }
      const to = new Date().toISOString().slice(0, 10), base = {action: 'fulltext', q: S.q, forms: S.forms, cik, ...(S.span !== '0' ? {from: new Date(Date.now() - S.span * 86400000).toISOString().slice(0, 10), to} : {})}, fetch1 = offset => once('fts:' + JSON.stringify([base, offset]), () => research({...base, offset}, x => Array.isArray(x?.hits))); let d; try { d = await fetch1(0); } catch (e) { if (ok()) st.textContent = /HTTP 400/.test(e.message) ? 'SEC could not run that search. Try fewer words, or close the quotes.' : why(e); return; } if (!ok()) return; st.remove();
      if (!d.hits.length) return out.append(note('No filing contains that. Check the spelling, remove the quotes, or widen the dates.'));
      const l = el('div', 'pd-list'), add = hits => hits.forEach(h => { const a = el('div', 'pd-item'), c = el('div'), p = el('p'), r = el('div', 'r'); c.append(el('h4', '', h.name + (h.tickers[0] ? ` (${h.tickers[0]})` : ''))); p.append(el('span', 'pd-tag', h.form + (h.doc && h.doc !== h.form ? ' · ' + h.doc : ''))); if (h.items.length) p.append(document.createTextNode(h.items.map(i => ITEM[i]).filter(Boolean).slice(0, 3).join(', ') + '  ')); p.append(ext('Open the document', h.url, `Open the ${h.form} from ${h.name}`)); if (h.tickers[0]) p.append(document.createTextNode('  ·  '), goLink(h.tickers[0], 'des', h.tickers[0])); c.append(p); r.append(el('b', '', day(h.date)), document.createTextNode(h.period ? 'period ' + K.mon(h.period) : '')); a.append(c, r); l.append(a); }); let shown = d.hits.length; add(d.hits); const more = btn('Load 100 more', 'fx-ql-btn', async () => { more.disabled = true; try { const n = await fetch1(shown); add(n.hits); shown += 100; more.hidden = !n.hits.length || shown >= d.total || shown > 900; } catch (_) { T.say('Could not load more results.'); } more.disabled = false; }); more.hidden = shown >= d.total || shown < 90; shown = 100; more.style.marginTop = '8px';
      const top = d.companies.slice(0, 8); out.append(card(`${d.capped ? 'MORE THAN ' : ''}${plural(d.total, 'MATCHING DOCUMENT')}`, l, more)); if (top.length > 1 && !cik) out.append(card('COMPANIES THAT MENTION IT MOST', hbars(top.map(([c, n]) => [c.name.slice(0, 40), n]), v => plural(v, 'document')))); out.append(note('Results are in SEC’s own relevance order. A phrase in quotes must match exactly. Source: SEC EDGAR full-text search.'));
    }
    f.addEventListener('submit', e => { e.preventDefault(); run(); }); if (typeof arg === 'string' && arg.trim()) run(); else q.focus({preventScroll: true});
  }

  /* ================================================ portfolios ================================================ */
  const EXAMPLE = 'AAPL 20, MSFT 20, JPM 15, XOM 10, KO 10, UNH 10, CAT 15';
  const parsePositions = t => { const out = []; for (const part of t.toUpperCase().split(/[,;\n]+/)) { const m = /^\s*([A-Z0-9^][A-Z0-9.\-=^]{0,14})\s*[:=\s]\s*(\d+(?:\.\d+)?)\s*%?\s*$/.exec(part); if (!m) { if (part.trim()) return null; continue; } out.push({sym: m[1].replace(/^([A-Z]{1,5})\.([A-Z])$/, '$1-$2'), weight: +m[2]}); } const by = new Map(); out.forEach(p => by.set(p.sym, (by.get(p.sym) || 0) + p.weight)); const l = [...by].map(([sym, weight]) => ({sym, weight})).filter(p => p.weight > 0); return l.length && l.length <= 40 ? l : null; };
  // Weights: the saved PORT holdings at today's prices, or a list typed as "AAPL 40, KO 30".
  async function positions(S) {
    const held = T.portfolioHoldings?.() || []; if (S.src === 'port' && held.length) { const need = held.map(h => h.symbol), d = await loadCloses(need, '1y'), l = held.map(h => { const m = d.series.get(h.symbol), last = m ? [...m.values()].at(-1) : null; return {sym: h.symbol, weight: finite(last) ? last * h.qty : 0}; }); return {list: l.filter(p => p.weight > 0), label: 'your PORT holdings at the latest close', missing: l.filter(p => !p.weight).map(p => p.sym)}; }
    return {list: parsePositions(S.text || EXAMPLE) || parsePositions(EXAMPLE), label: !S.text || S.text === EXAMPLE ? 'an example portfolio, not yours' : 'the weights you typed', missing: []};
  }
  function positionCard(S, key, redraw) { const held = T.portfolioHoldings?.() || [], bar = el('form', 'pd-bar'), i = el('input', 'grow'); if (!held.length) S.src = 'text'; else S.src ||= 'port'; const c = card('PORTFOLIO'); if (held.length) c.append(PG.pageTabs([['port', `My holdings (${held.length})`], ['text', 'Type weights']], S.src, v => { S.src = v; saveState(key, S); redraw(); })); if (S.src === 'text') { i.value = S.text || EXAMPLE; i.setAttribute('aria-label', 'Tickers and weights'); i.placeholder = EXAMPLE; const b = btn('Run', 'fx-ql-btn pri'); b.type = 'submit'; bar.append(i, b); bar.addEventListener('submit', e => { e.preventDefault(); if (!parsePositions(i.value)) return T.say('Write each holding as a ticker and a weight, for example AAPL 40, KO 60.'); S.text = i.value.toUpperCase(); saveState(key, S); redraw(); }); c.append(bar, note('Ticker then weight, separated by commas. Weights are scaled to 100%.')); } if (!held.length) c.append(PG.chips([PG.go('Set up my holdings', 'port'), PG.go('Import from a broker', 'import')])); return c; }

  /* ================================================ STRESS ================================================ */
  const FACTORS = [['SPY', 'US stocks (S&P 500)', -20], ['TLT', 'Long Treasury bonds', 0], ['CL=F', 'Crude oil', 0], ['DX-Y.NYB', 'US dollar index', 0]];
  async function renderStress(host, arg, alive) {
    const S = stateOf('stress', {src: '', text: '', shock: Object.fromEntries(FACTORS.map(f => [f[0], f[2]]))}), w = page(host, 'STRESS', 'Stress test', 'What past crises and your own scenario would do to a portfolio'); w.append(positionCard(S, 'stress', () => PG.rerender())); const st = status(w, 'Loading ten years of prices…'); let pos, d; try { pos = await positions(S); d = await loadCloses([...new Set([...pos.list.map(p => p.sym), ...FACTORS.map(f => f[0])])], '10y'); } catch (e) { st.textContent = why(e); return; } if (!alive()) return;
    const L = pos.list.filter(p => d.series.get(p.sym)?.size > 60), gone = [...pos.missing, ...pos.list.filter(p => !L.includes(p)).map(p => p.sym)], spy = d.series.get('SPY'); if (!L.length || !spy) { st.textContent = 'Prices for these holdings are unavailable right now.'; return; } st.remove(); const W = P.sum(L.map(p => p.weight)); L.forEach(p => { p.weight /= W; });
    // Two years of weekly returns on the four factors, for betas and the custom scenario.
    const keys = FACTORS.map(f => f[0]).filter(k => d.series.get(k)?.size > 300), dates = [...spy.keys()].filter(x => keys.every(k => d.series.get(k).has(x))).slice(-505).filter((_, i) => i % 5 === 0), wk = k => dates.slice(1).map((x, i) => { const m = d.series.get(k), a = m.get(dates[i]), b = m.get(x); return a > 0 && b > 0 ? b / a - 1 : null; }), FX = Object.fromEntries(keys.map(k => [k, wk(k)])), betas = {}, multi = {};
    for (const p of L) { const y = wk(p.sym), ok = y.map((v, i) => finite(v) ? i : -1).filter(i => i >= 0), one = P.regression(ok.map(i => FX.SPY[i]), ok.map(i => y[i])); if (one) betas[p.sym] = one.slope; if (ok.length > 40) { const r = QR.ols(ok.map(i => y[i]), keys.map(k => ok.map(i => FX[k][i])), 2); if (r) multi[p.sym] = Object.fromEntries(keys.map((k, i) => [k, r.beta[i + 1]])); } }
    const runs = P.EPISODES.map(e => P.replay(L, d.series, e, {betas})).filter(Boolean), beta = P.sum(L.map(p => p.weight * (betas[p.sym] ?? 1))), worst = P.worstWindow(L, d.series, 63), low = runs.length ? runs.reduce((a, b) => b.ret < a.ret ? b : a) : null;
    kpis(w, [['WORST REPLAY', low ? spct(low.ret) : '—', low?.ep.name || '', DOWN], ['S&P 500 THEN', low ? spct(low.bench) : '—', 'same days'], ['BETA', beta.toFixed(2), 'moves per 1% in stocks'], ['WORST 3 MONTHS', worst ? spct(worst.ret) : '—', worst ? `${day(worst.from)} to ${day(worst.to)}` : 'needs a shared history', worst?.ret < 0 ? DOWN : null]]); w.append(note(`Based on ${pos.label}${gone.length ? `. Left out, no prices: ${gone.join(', ')}` : ''}.`));
    if (runs.length) { const lo = Math.max(...runs.map(r => Math.max(-r.ret, -r.bench, 0))), hi = Math.max(...runs.map(r => Math.max(r.ret, r.bench, 0))) || lo, m = Math.max(lo, hi), g = el('div', 'pd-hbar neg'); for (const r of runs) for (const [v, c, n] of [[r.ret, COLORS[0], r.ep.name], [r.bench, COLORS[1], '']]) { const a = el('div', 'n'), b = el('div'), i = el('i'); i.style.cssText = `width:${Math.abs(v) / m * 100}%;background:${c}`; (v < 0 ? a : b).append(i); g.append(el('span', '', n), a, b, el('b', '', spct(v))); }
      w.append(card('IF IT HAPPENED AGAIN', legend([{name: 'This portfolio', color: COLORS[0]}, {name: 'S&P 500', color: COLORS[1]}]), g), card('WHAT DROVE EACH RESULT', table(['Episode', 'Portfolio', 'Lowest point', 'Hurt most', 'Held up best'], runs.map(r => { const a = r.rows[0], b = r.rows.at(-1); return [{t: r.ep.name, cls: 'wrap', small: `${day(r.ep.from)} to ${day(r.ep.to)}. ${r.ep.why}.`}, {t: spct(r.ret), c: tint(r.ret)}, r.worst < 0 ? spct(r.worst) : '—', `${a.sym} ${spct(a.ret)}`, `${b.sym} ${spct(b.ret)}`]; })), note(`Today’s weights carried through each period with dividends included.${runs.some(r => r.proxied.length) ? ` Some holdings did not trade yet, so their beta to the S&P 500 stands in: ${[...new Set(runs.flatMap(r => r.proxied))].join(', ')}.` : ''}`))); }
    const f = el('form', 'pd-form'), res = el('div'); res.style.marginTop = '10px'; f.addEventListener('submit', e => e.preventDefault()); for (const [k, n] of FACTORS.filter(x => keys.includes(x[0]))) { const l = el('label', '', n + ' (%)'), i = el('input'); i.type = 'number'; i.step = 'any'; i.min = -95; i.max = 200; i.inputMode = 'text'; i.value = S.shock[k] ?? 0; i.addEventListener('input', () => { S.shock[k] = +i.value || 0; saveState('stress', S); calc(); }); l.append(i); f.append(l); }
    const calc = () => { const rows = L.map(p => { const b = multi[p.sym], r = b ? Math.max(-1, P.sum(keys.map(k => b[k] * (S.shock[k] || 0) / 100))) : Math.max(-1, (betas[p.sym] ?? 1) * (S.shock.SPY || 0) / 100); return {...p, r, c: r * p.weight, b}; }).sort((a, b) => a.c - b.c), tot = P.sum(rows.map(r => r.c)), box = el('div'); kpis(box, [['ESTIMATED CHANGE', spct(tot), 'whole portfolio', tint(tot)], ['PER $10,000', (tot < 0 ? MINUS : '+') + '$' + Math.abs(tot * 10000).toLocaleString('en-US', {maximumFractionDigits: 0}), '']]); res.replaceChildren(box, table(['Holding', 'Weight', 'Estimated change', 'Effect on portfolio'], rows.map(r => [r.sym, pct(r.weight), {t: spct(r.r), c: tint(r.r)}, spct(r.c, 2)]))); }; calc();
    w.append(card('YOUR OWN SCENARIO', f, res, note('Each holding’s sensitivity to the four markets comes from its last two years of weekly returns. In a real crisis those links often tighten, so treat this as a first estimate. For yields up one point, long Treasuries have typically fallen about 15%.')), PG.chips([PG.go('Portfolio analytics', 'port'), PG.go('Simulate 10,000 futures', 'mcvar'), PG.go('Attribution', 'attrib')]), note('Source: Yahoo Finance adjusted daily closes. History does not repeat exactly; this is not a forecast or advice.'));
  }

  /* ================================================ ATTRIB ================================================ */
  const SPANS2 = [['r1m', '1 month', 'over the last month'], ['r3m', '3 months', 'over three months'], ['r6m', '6 months', 'over six months'], ['ytd', 'Year to date', 'so far this year'], ['r1y', '1 year', 'over the last year']];
  async function renderAttrib(host, arg, alive) {
    const S = stateOf('attrib', {src: '', text: '', span: 'ytd'}), w = page(host, 'ATTRIB', 'Performance attribution', 'Did sector choice or stock choice make the difference?'); w.append(positionCard(S, 'attrib', () => PG.rerender()), PG.pageTabs(SPANS2, S.span, v => { S.span = v; saveState('attrib', S); PG.rerender(); })); const st = status(w, 'Comparing with the S&P 500…'); let pos, rows, px1; try { [pos, rows] = await Promise.all([positions(S), crossRows()]); const out = pos.list.filter(p => !finite(rows.find(r => r.sym === p.sym)?.[S.span])).map(p => p.sym); px1 = out.length ? await loadCloses(out, '1y') : null; } catch (e) { st.textContent = why(e); return; } if (!alive()) return;
    const back = {r1m: 22, r3m: 64, r6m: 127, r1y: 252}, late = sym => { const m = px1?.series.get(sym); if (!m) return null; const k = [...m.keys()].sort(), y = new Date().getUTCFullYear(), a = S.span === 'ytd' ? k.filter(x => x < `${y}-01-01`).at(-1) : k.at(-Math.min(k.length, back[S.span])); return a ? m.get(k.at(-1)) / m.get(a) - 1 : null; }, find = Object.fromEntries(rows.map(r => [r.sym, r])), hold = [], gone = [...pos.missing];
    for (const p of pos.list) { const r = find[p.sym], ret = finite(r?.[S.span]) ? r[S.span] : late(p.sym); if (!finite(ret) || ret <= -1) { gone.push(p.sym); continue; } hold.push({sym: p.sym, name: r?.name || p.sym, sector: r?.gics ? r.sector : 'Outside the index', now: p.weight, ret}); }
    // Weights are today's, so wind each back to the start of the period.
    const s0 = P.sum(hold.map(h => h.now / (1 + h.ret))); hold.forEach(h => { h.weight = h.now / (1 + h.ret) / s0; }); const bench = P.indexWeights(rows, 'sp500', S.span), A = hold.length && bench.length > 400 ? P.attribution(hold, bench) : null; if (!A) { st.textContent = 'Prices for this comparison are unavailable right now.'; return; } st.remove();
    kpis(w, [['PORTFOLIO', spct(A.Rp), 'price change', tint(A.Rp)], ['S&P 500', spct(A.Rb), 'same period', tint(A.Rb)], ['DIFFERENCE', spct(A.active), A.active >= 0 ? 'ahead' : 'behind', tint(A.active)], ['SECTOR CHOICE', spct(A.allocation, 2), 'where you invested', tint(A.allocation)], ['STOCK CHOICE', spct(A.selection + A.interaction, 2), 'what you picked', tint(A.selection + A.interaction)]]);
    const pick = A.selection + A.interaction, big = Math.abs(pick) > Math.abs(A.allocation) ? 'the stocks chosen inside each sector' : 'the sectors it was invested in', top = A.rows[0]; verdict(w, `The portfolio is ${pct(Math.abs(A.active))} ${A.active >= 0 ? 'ahead of' : 'behind'} the S&P 500 ${SPANS2.find(x => x[0] === S.span)[2]}, mostly because of ${big}. The largest single effect came from ${top.sector === 'Outside the index' ? 'holdings outside the index' : top.sector.toLowerCase()} (${spct(top.total, 2)}).`, A.active >= 0 ? UP : DOWN);
    w.append(note(`Based on ${pos.label}${gone.length ? `. Left out, no prices: ${gone.join(', ')}` : ''}.`)); const m = Math.max(...A.rows.map(r => Math.abs(r.total))), g = el('div', 'pd-hbar neg'); for (const r of A.rows) { const a = el('div', 'n'), b = el('div'), i = el('i'); i.style.cssText = `width:${Math.abs(r.total) / m * 100}%;background:${r.total < 0 ? DOWN : UP}`; (r.total < 0 ? a : b).append(i); g.append(el('span', '', r.sector), a, b, el('b', '', spct(r.total, 2))); }
    w.append(card('EFFECT OF EACH SECTOR ON THE DIFFERENCE', g), card('SECTOR BY SECTOR', table(['Sector', 'Your weight', 'Index weight', 'Your return', 'Index return', 'Sector choice', 'Stock choice', 'Total'], [...A.rows.map(r => [{t: r.sector, cls: 'wrap'}, pct(r.wp), pct(r.wb), spct(r.rp), spct(r.rb), spct(r.allocation, 2), spct(r.selection + r.interaction, 2), {t: spct(r.total, 2), c: tint(r.total)}]), {em: true, cells: ['Total', '100%', '100%', spct(A.Rp), spct(A.Rb), spct(A.allocation, 2), spct(pick, 2), {t: spct(A.active, 2), c: tint(A.active)}]}])), card('YOUR HOLDINGS', table(['Holding', 'Sector', 'Starting weight', 'Return', 'Added'], hold.map(h => ({...h, add: h.weight * h.ret})).sort((a, b) => b.add - a.add).map(h => [link(h.sym, h.name), h.sector, pct(h.weight), {t: spct(h.ret), c: tint(h.ret)}, spct(h.add, 2)]), {left: [1]}), csvBtn('fynx-attribution.csv', () => [['Sector', 'Portfolio weight', 'Index weight', 'Portfolio return', 'Index return', 'Allocation', 'Selection', 'Interaction', 'Total'], ...A.rows.map(r => [r.sector, r.wp, r.wb, r.rp, r.rb, r.allocation, r.selection, r.interaction, r.total])])));
    w.append(PG.chips([PG.go('Stress test', 'stress'), PG.go('Portfolio analytics', 'port')]), note(`Method: Brinson–Fachler. Stock choice includes the interaction term. The index side is rebuilt from ${bench.length} current S&P 500 members weighted by market value, so it differs a little from the published index. Returns are price only and assume no trades during the period.`));
  }

  /* ================================================ panels and desk ================================================ */
  const panel = (id, code, title, pageName, desc, draw) => { T.PANELS[id] = [code, title, pageName]; T.PANEL_DESC[id] = desc; T.LINK_LABEL[pageName] ||= 'Open'; T.RENDER[id] = async () => { const h = T.panel(id); h.append(el('p', 'fx-empty', 'Loading…')); try { const n = await draw(); if (!h.isConnected) return; h.replaceChildren(...[].concat(n)); } catch (e) { if (h.isConnected) h.replaceChildren(el('p', 'fx-empty', 'Unavailable right now.')); T.report(id, e); } }; };
  const rowOf = (a, b, c, on) => { const r = T.rowButton('fx-hl', on, a); r.style.cssText = 'display:grid;grid-template-columns:minmax(0,1fr) auto;gap:1px 10px;width:100%;text-align:left;padding:5px 8px;border-bottom:1px solid var(--ln)'; const t = el('span', '', a); t.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap'; const v = el('span', 'fx-dim', c), s = el('small', 'fx-dim', b); r.append(t, v, s); return r; };
  const short = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
  panel('pddeal', 'DEAL', 'Mergers and takeovers', 'deals', 'Deals with new SEC filings: offers, votes and merger documents', async () => P.dealFilings(await loadFilings()).slice(0, 14).map(d => rowOf(d.parties.slice(0, 2).map(p => p.name).join(' · '), d.label, short(d.day), () => PG.open('deals', 'cik' + d.parties[0].cik))));
  panel('pdipo', 'IPO', 'New listings', 'ipocal', 'Companies registering shares with the SEC', async () => { const l = P.ipoFilings(await loadFilings()).filter(x => !x.spac); return l.slice(0, 14).map(x => rowOf(x.name, x.label, short(x.day), () => PG.open('ipocal'))); });
  panel('pdpriv', 'PRIV', 'Private rounds', 'private', 'Companies raising private money, from SEC Form D', async () => { const d = await loadRounds(); if (d) return d.rounds.filter(r => !r.fund && r.sold > 0).sort((a, b) => b.sold - a.sold).slice(0, 14).map(r => rowOf(r.name, r.industry || 'Industry not stated', usd(r.sold), () => PG.open('private', noticeKey(r.cik, r.accession)))); return P.privateFilings(await loadFilings()).filter(x => !P.fundLike(x.name)).slice(0, 14).map(x => rowOf(x.name, 'Form D filed', short(x.day), () => PG.open('private', noticeKey(x.cik, x.acc)))); });
  panel('pdmap', 'MAP', 'Growth against price', 'scatter', 'S&P 500 companies: revenue growth against price to sales', async () => { const rows = await crossRows(), box = document.getElementById('b-pdmap'), c = scatterChart(inUniverse(rows, 'sp500'), {x: 'growth', y: 'ps', height: Math.max(230, Math.min(620, (box?.clientHeight || 0) - 44)), compact: true}); c.host.style.margin = '6px 8px 0'; return [c.host, el('p', 'fx-foot', 'Up: price to sales · Across: revenue growth · S&P 500')]; });
  T.EXTRA_GROUPS.push(['Pro Desk', ['pddeal', 'pdipo', 'pdpriv', 'pdmap']]);
  if (T.DESK_DEFS && !T.DESK_DEFS.dealflow) { T.DESK_DEFS.dealflow = {...T.DESK_DEFS.stocks, label: 'DEAL FLOW', noun: 'Deals and private markets', who: 'deal and growth investors', storyKind: null, slots: ['pdmap', 'pddeal', 'pdpriv', 'pdipo', 'intel', 'top', 'movers'], grid: {cols: '1fr 1fr 1fr 1fr 1fr 1fr', areas: ['s1 s1 s1 s2 s2 s2', 's1 s1 s1 s2 s2 s2', 's3 s3 s4 s4 s5 s5', 's6 s6 s6 s7 s7 s7']}}; const at = T.DESK_ORDER.indexOf('stocks'); T.DESK_ORDER.splice(at >= 0 ? at + 1 : 1, 0, 'dealflow'); }

  const REG = [['scatter', 'Scatter plot', renderScatter, []], ['relval', 'Sector ranking', renderRelval, ['relative']], ['deals', 'Deals', renderDeals, ['mergers']], ['ipocal', 'New listings', renderIpo, []], ['private', 'Private rounds', renderPrivate, ['rounds', 'formd']], ['fsearch', 'Filing search', renderFsearch, ['fulltext']], ['stress', 'Stress test', renderStress, []], ['attrib', 'Attribution', renderAttrib, ['attribution']]];
  for (const [name, label, render, alias] of REG) for (const n of [name, ...alias]) PG.add(n, label, render);
  T.PAGE_NAMES.push(...REG.flatMap(([n, , , a]) => [n, ...a].map(s => s.toUpperCase())));
  Object.assign(K, {parsePositions, scatterChart, ipoClass});
});
