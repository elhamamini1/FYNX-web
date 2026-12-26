/* FYNX Terminal plugin: IDEAS, FAIR, DIVS, BIGMONEY, IPOS and GAUGES.
 * The maths is assets/js/desk/investing-core.js, shared with the free pages, so both always show the same numbers.
 * Data: the investing-data branch (scripts/refresh-investing.cjs, daily) and the Terminal's market snapshot. */
(function (root) {
  'use strict';
  if (!root.document) return;
  (root.FynxTerminalPlugins = root.FynxTerminalPlugins || []).push((T, PG) => {
    const C = root.FynxInvesting; if (!C || !PG) return;
    const {el, btn, report} = T, finite = C.finite, OWNERS = ['elhamamini1', 'EA-LA'], files = {};
    const num = (v, d = 1) => finite(v) ? v.toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d}).replace('-', '−') : '—', pct = (v, d = 1) => finite(v) ? num(v, d) + '%' : '—', signed = (v, d = 1) => finite(v) ? (v > 0 ? '+' : '') + pct(v, d) : '—';
    const big = v => !finite(v) ? '—' : (v < 0 ? '−$' : '$') + new Intl.NumberFormat('en-US', {notation: 'compact', maximumFractionDigits: 1}).format(Math.abs(v)), usd = v => finite(v) ? '$' + num(v, 2) : '—', tone = v => v > 0 ? 'fx-up' : v < 0 ? 'fx-down' : 'fx-dim';
    const date = d => { const t = Date.parse(String(d).slice(0, 10) + 'T12:00:00Z'); return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'}) : '—'; }, quarter = d => `Q${Math.ceil(+d.slice(5, 7) / 3)} ${d.slice(0, 4)}`;
    async function load(branch, file, maxAge = 30 * 60000) {
      const hit = files[file]; if (hit && Date.now() - hit.at < maxAge) return hit.job;
      const job = (async () => { let last; for (const o of OWNERS) try { return await T.getJSON(`https://raw.githubusercontent.com/${o}/FYNX-web/${branch}/${file}`, {timeout: 30000}); } catch (e) { last = e; } throw last; })();
      files[file] = {at: Date.now(), job}; job.catch(e => { delete files[file]; report('investing-' + file, e); }); return job;
    }
    const inv = f => load('investing-data', f); let book = null;
    async function universe() {
      const [scan, q, d, e] = await Promise.all([load('terminal-data', 'scanner.json'), inv('quality.json'), inv('dividends.json').catch(() => null), load('terminal-data', 'equities.json').catch(() => null)]);
      if (book?.scan === scan && book.q === q) return book; const low = C.lows(e), list = C.universe(scan, q, d).map(c => C.extend(c, low)); return book = {scan, q, d, list, pe: C.sectorPE(list)};
    }
    const none = text => el('p', 'fx-empty', text), sym = (t, name, odd) => { const box = el('th', 'iv-co'); box.scope = 'row'; if (t) box.append(btn(t, 'iv-tk', () => PG.open('des', t.replace('.', '-')), 'Open ' + t)); box.append(el('small', '', name)); if (odd) box.append(el('small', 'fx-warn', 'Unusual figures, check first')); return box; };
    const ext = (label, url, name) => { const a = el('a', 'fx-chip fx-chip-link', label + ' ↗︎'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.setAttribute('aria-label', name || label); return a; };
    /* cols: [label, row → text, row → class]. The first cell comes from `first`. */
    function table(first, cols, rows, size = 30) {
      const wrap = el('div'); let shown = size;
      const draw = () => { const t = el('table', 'fx-table pg-table iv-table'), h = el('tr'); [['COMPANY'], ...cols].forEach(c => { const th = el('th', c[2] && c[2]({}) === 'iv-text' ? 'iv-text' : '', c[0]); th.scope = 'col'; h.append(th); }); t.append(h); for (const r of rows.slice(0, shown)) { const tr = el('tr'); tr.append(first(r)); for (const [, f, cls] of cols) { const v = f(r), td = el('td', 'fx-num ' + (cls ? cls(r) : '')); td.append(v instanceof Node ? v : String(v)); tr.append(td); } t.append(tr); } const s = el('div', 'pg-scroll'); s.tabIndex = 0; s.append(t); wrap.replaceChildren(s); if (rows.length > shown) wrap.append(btn(`Show ${Math.min(size, rows.length - shown)} more of ${rows.length - shown}`, 'fx-chip', () => { shown += size; draw(); })); }; draw(); return wrap;
    }
    const page = (name, title, sub, what, job) => async (host, arg, alive) => {
      PG.setHead(name, title, sub); const box = el('div', 'iv-page'); box.append(none('Loading…')); host.append(box);
      try { await job(box, String(arg || '').trim(), alive); } catch (e) { report('investing-' + name.toLowerCase(), e); if (alive()) box.replaceChildren(none(`${what} not available right now. Try again in a minute.`)); }
    };
    const stamp = b => `Delayed Nasdaq prices. Figures from each company’s newest annual report with the SEC, collected ${date(b.q.generatedAt)}.`;

    /* --- IDEAS --- */
    const ideas = page('IDEAS', 'Stock ideas', 'Fourteen ready-made screens. Every rule is written out', 'The company figures are', async (box, arg, alive) => {
      const b = await universe(); if (!alive()) return; const hits = Object.fromEntries(C.IDEAS.map(i => [i.id, C.idea(i.id, b.list)])); let cur = C.IDEAS.find(i => i.id === arg.toLowerCase())?.id || 'good-cheap';
      const draw = focus => {
        const i = C.IDEAS.find(x => x.id === cur), rows = hits[cur], tabs = PG.pageTabs(C.IDEAS.map(x => [x.id, `${x.name} ${hits[x.id].length}`]), cur, v => { cur = v; draw(true); }), more = el('details', 'iv-rule'); more.append(el('summary', '', 'How a company gets on this list'), el('p', 'pg-p', i.rule));
        box.replaceChildren(tabs, el('p', 'iv-line' + (i.warn ? ' fx-warn' : ''), i.line + '.'), more, rows.length ? table(c => sym(c.symbol, c.name, c.odd), [['PRICE', c => usd(c.price)], ['DAY', c => signed(c.change, 2), c => tone(c.change)], ...i.cols.map(k => [C.COL[k][0].toUpperCase(), c => C.show(k, c[k])]), ['VALUE', c => big(c.cap)], ['SECTOR', c => c.sector, () => 'iv-text'], ['', c => btn('FAIR', 'fx-chip', () => PG.open('fair', c.symbol), 'Fair value of ' + c.symbol)]], rows) : none('No company passes every rule today.'), PG.sourceNote(stamp(b) + ' A list is a place to start reading, not a recommendation.'));
        if (focus) box.querySelector('.pg-tabs .on')?.focus();
      }; draw();
    });

    /* --- FAIR --- */
    const fair = page('FAIR', 'Fair value', 'Five methods, the growth the price assumes and twenty checks', 'The company figures are', async (box, arg, alive) => {
      const b = await universe(); if (!alive()) return; let c = null, a = null;
      const form = el('form', 'pg-search'), input = el('input'); input.type = 'search'; input.placeholder = 'US ticker, for example KO'; input.setAttribute('aria-label', 'US stock ticker'); input.autocomplete = 'off'; form.append(input, el('button', '', 'Value')); const out = el('div'); box.replaceChildren(form, out);
      const open = s => {
        input.value = s; c = C.lookup(b.scan, b.q, b.d, s); if (!c) return out.replaceChildren(none(`${s} was not found among US-listed stocks. Funds are not covered.`));
        if (!c.usable) return out.replaceChildren(none(`${c.name} cannot be valued here: ${c.facts ? 'its reported share count does not match its market value, so the ratios would be wrong.' : 'it has no standard annual figures with the SEC yet.'}`)); a = {growth: C.suggestGrowth(c), discount: 9, forever: 2.5, tax: 21, bond: 5}; draw();
      };
      form.addEventListener('submit', e => { e.preventDefault(); const s = input.value.trim().toUpperCase(); if (s) open(s); });
      function draw() {
        const r = C.fairValue(c, a, C.peersOf(c, b.list)), host = el('div'); if (r.error) { let n = out.querySelector('.iv-err'); if (!n) out.prepend(n = el('p', 'iv-err fx-warn')); n.setAttribute('role', 'alert'); n.textContent = r.error; return; }
        host.append(el('h2', 'pg-h2', `${c.name} · ${c.symbol}`), PG.cards([['PRICE', usd(c.price), '', signed(c.change, 2) + ' today'], ['MIDDLE ESTIMATE', usd(r.mid), tone(r.gap), finite(r.gap) ? `${signed(r.gap, 0)} against the price` : 'needs at least two estimates'], ['RANGE', r.used > 1 ? `$${num(r.low, 0)} to $${num(r.high, 0)}` : '—', '', `${r.used} of 3 estimates worked`], ['GROWTH THE PRICE ASSUMES', pct(r.implied), 'fx-warn', finite(r.implied) ? 'a year for five years' : 'needs positive free cash flow']]));
        if (c.odd) host.append(el('p', 'pg-p fx-warn', 'These figures look extreme. The company may have changed after its last annual report: a spin-off, a sale or a price collapse.'));
        const top = Math.min(c.price * 4, Math.max(c.price, ...r.methods.map(m => m.value || 0)) * 1.08), bars = el('div', 'iv-meth'); for (const m of r.methods) { const d = el('details'), s = el('summary'), track = el('span', 'iv-tr'); if (finite(m.value)) { const i = el('i', m.value >= c.price ? 'up' : 'dn'); i.style.width = Math.min(100, m.value / top * 100) + '%'; track.append(i); } const mark = el('b'); mark.style.left = c.price / top * 100 + '%'; track.append(mark); s.append(el('span', '', m.name + (m.floor ? ' (strict limit)' : '')), track, el('em', finite(m.gap) ? tone(m.gap) : 'fx-dim', finite(m.value) ? `${usd(m.value)}  ${signed(m.gap, 0)}` : 'not possible')); d.append(s, el('p', 'pg-p', finite(m.value) ? m.how : m.missing)); bars.append(d); } host.append(bars);
        const f = el('form', 'iv-as'); for (const [k, label] of [['growth', 'Growth, 5 years %'], ['discount', 'Return you want %'], ['forever', 'Long-run growth %'], ['tax', 'Tax rate %']]) { const l = el('label', '', label), n = el('input'); n.type = 'number'; n.step = 'any'; n.name = k; n.value = a[k]; l.append(n); f.append(l); } const go = el('button', '', 'Update'); go.type = 'submit'; f.append(go); f.addEventListener('submit', e => { e.preventDefault(); for (const n of f.querySelectorAll('input')) a[n.name] = n.value === '' ? NaN : Number(n.value); draw(); }); host.append(f);
        const grid = el('div', 'iv-ck'); for (const g of C.checks(c, b.pe[c.sector])) { const s = el('section'); s.append(el('h3', '', `${g.name.toUpperCase()}  ${g.known ? `${g.yes}/${g.known}` : '—'}`)); for (const [label, v] of g.tests) { const p = el('p', v === null ? 'fx-dim' : v ? 'fx-up' : 'fx-down', v === null ? '– ' : v ? '✓ ' : '✕ '); p.append(el('span', '', label + (v === null ? ' (no data)' : ''))); s.append(p); } grid.append(s); } const sec = PG.section('TWENTY CHECKS'); sec.append(grid); host.append(sec);
        const on = C.matches(c, b.list); host.append(PG.chips([PG.go('Security page', 'des', c.symbol.replace('.', '-')), PG.go('Financial statements', 'fa', c.symbol.replace('.', '-')), ...on.map(i => PG.go('List: ' + i.name, 'ideas', i.id))]), PG.sourceNote(`${stamp(b)} Fiscal ${c.year || ''}. Estimates depend on the assumptions above. Not investment advice.`)); out.replaceChildren(host);
      }
      if (arg) open(arg.toUpperCase()); else { out.append(none('Enter a ticker to compare its price with five estimates.'), PG.chips(['AAPL', 'KO', 'NVDA', 'JPM', 'CAT'].map(s => btn(s, 'fx-chip', () => open(s))))); }
    });

    /* --- DIVS --- */
    const divs = page('DIVS', 'Dividend records', 'Years of increases, yield and how well profit covers the payment', 'The dividend records are', async (box, arg, alive) => {
      const b = await universe(); if (!alive()) return; const all = b.list.filter(c => c.streak && c.usable && c.cap >= 3e8 && c.yield > 0), SORT = {raised: ['Longest record', c => -c.streak.raised], yield: ['Highest yield', c => -c.yield], rate: ['Fastest growth', c => -(c.streak.rate ?? -999)], payout: ['Lowest payout', c => c.payout ?? 9999]}; let min = 10, by = 'raised';
      const draw = () => { const rows = all.filter(c => c.streak.raised >= min).sort((x, y) => SORT[by][1](x) - SORT[by][1](y) || y.cap - x.cap); box.replaceChildren(PG.pageTabs([[0, 'Any record'], [5, '5+ years'], [10, '10+ years'], [15, '15+ years']], min, v => { min = v; draw(); }), PG.pageTabs(Object.entries(SORT).map(([k, v]) => [k, v[0]]), by, v => { by = v; draw(); }), rows.length ? table(c => sym(c.symbol, c.name, c.odd), [['PRICE', c => usd(c.price)], ['YEARS OF RISES', c => c.streak.raised + (c.streak.capped ? '+' : '')], ['YIELD', c => pct(c.yield)], ['GROWTH A YEAR', c => pct(c.streak.rate)], ['PROFIT PAID', c => c.payout === null ? 'Loss' : pct(c.payout, 0), c => c.payout === null || c.payout > 100 ? 'fx-down' : ''], ['VALUE', c => big(c.cap)], ['SECTOR', c => c.sector, () => 'iv-text']], rows) : none('No matches.'), PG.sourceNote(stamp(b) + ' Counted from yearly dividends per share. A special dividend or a split can cut a long record short.')); }; draw();
    });

    /* --- BIGMONEY --- */
    const money = page('BIGMONEY', 'Big investors', 'What well-known funds held, bought and sold last quarter', 'The 13F reports are', async (box, arg, alive) => {
      const d = await inv('investors.json'); if (!alive()) return; const first = r => sym(r.t, r.n), change = r => r.c === null ? 'NEW' : Math.abs(r.c) < 1 ? 'SAME' : signed(r.c, Math.abs(r.c) < 10 ? 1 : 0), ct = r => r.c === null || r.c >= 1 ? 'fx-up' : r.c <= -1 ? 'fx-down' : 'fx-dim', q = arg.toLowerCase(); let cur = q ? d.funds.find(f => `${f.name} ${f.person}`.toLowerCase().includes(q))?.id || 'all' : 'all', view = 'bought';
      const draw = () => {
        const pick = el('select', 'iv-sel'); pick.setAttribute('aria-label', 'Investor'); for (const [v, l] of [['all', 'All investors together'], ...d.funds.map(f => [f.id, `${f.name}, ${f.person}`])]) { const o = el('option', '', l); o.value = v; o.selected = String(v) === String(cur); pick.append(o); } pick.addEventListener('change', () => { cur = pick.value; draw(); box.querySelector('.iv-sel')?.focus(); }); box.replaceChildren(pick);
        const f = d.funds.find(x => String(x.id) === String(cur));
        if (!f) { box.append(PG.pageTabs([['bought', 'Most bought'], ['sold', 'Most sold'], ['popular', 'Most owned']], view, v => { view = v; draw(); }), table(first, view === 'popular' ? [['OWNED BY', r => r.held], ['TOTAL', r => big(r.v)], ['LARGEST FOR', r => r.by.slice(0, 3).map(x => `${x[0]} ${x[1].toFixed(0)}%`).join(', '), () => 'iv-text']] : [['BOUGHT', r => r.bought, r => r.bought ? 'fx-up' : ''], ['SOLD', r => r.sold, r => r.sold ? 'fx-down' : ''], ['OWNED BY', r => r.held], ['LARGEST FOR', r => r.by.slice(0, 3).map(x => `${x[0]} ${x[1].toFixed(0)}%`).join(', '), () => 'iv-text']], d[view]), PG.sourceNote(`${d.funds.length} investors, SEC Form 13F. Holdings of at least 0.5% of a fund. Bought means a new position or at least 5% more shares.`)); return; }
        const g = el('div', 'pg-grid pg-g2'); for (const [title, rows, sold] of [['LARGEST HOLDINGS', f.top], ['NEW POSITIONS', f.opened], ['ADDED TO', f.added], ['CUT BACK', f.cut], ['SOLD OUT', f.sold, true]]) { const s = PG.section(title); s.append(rows.length ? table(first, sold ? [['WAS WORTH', r => big(r.v)]] : [['WORTH', r => big(r.v)], ['WEIGHT', r => pct(r.w)], ['SHARES', change, ct]], rows, 12) : none('None this quarter.')); g.append(s); }
        box.append(PG.cards([['QUARTER', quarter(f.period), '', 'filed ' + date(f.filed)], ['REPORTED VALUE', big(f.value), '', f.was ? 'was ' + big(f.was) : ''], ['HOLDINGS', String(f.count), '', 'US long stock positions']]), PG.chips([ext('Form 13F', f.url, `Open the ${f.name} 13F report`)]), g, PG.sourceNote('Filed up to 45 days after the quarter ends. Leaves out cash, short positions, options, bonds and most foreign shares. A ticker appears only when the name matches one SEC registrant.'));
      }; draw();
    });

    /* --- IPOS --- */
    const ipos = page('IPOS', 'IPO watch', 'Companies registering shares for the first time', 'The IPO list is', async (box, arg, alive) => {
      const d = await inv('ipos.json'); if (!alive()) return; let stage = 'open', kind = 'Company';
      const draw = () => { const rows = d.rows.filter(r => (stage === 'open' ? ['Filed', 'Updated'].includes(r.status) : r.status === stage) && (kind === 'all' || r.kind === kind)); box.replaceChildren(PG.pageTabs([['open', 'In progress'], ['Priced', 'Final prospectus'], ['Withdrawn', 'Withdrawn']], stage, v => { stage = v; draw(); }), PG.pageTabs([['Company', 'Operating companies'], ['Blank check', 'SPACs'], ['all', 'All']], kind, v => { kind = v; draw(); }), rows.length ? table(r => sym(null, [r.name, [r.ticker, r.exchange, r.place].filter(Boolean).join(' · ')].filter(Boolean).join(' · ')), [['BUSINESS', r => r.industry || '—', () => 'iv-text'], ['FIRST FILED', r => date(r.filed)], [stage === 'Priced' ? 'PROSPECTUS' : 'LAST FILING', r => date(stage === 'Priced' ? r.priced : r.updated)], ['UPDATES', r => r.updates], ['FILING', r => ext(r.form, r.url, `Open the filing of ${r.name}`)]], rows, 40) : none('No matches.'), PG.sourceNote(`SEC EDGAR, filings through ${date(d.asOf)}. A first filing is a request to sell shares, not a promise. Private drafts are not public.`)); }; draw();
    });

    /* --- GAUGES --- */
    const gauges = page('GAUGES', 'Market valuation', 'The whole US market against its own history', 'The market gauges are', async (box, arg, alive) => {
      const [g, us, b] = await Promise.all([inv('gauges.json'), load('finance-data', 'us.json').catch(() => null), universe().catch(() => null)]); if (!alive()) return; const list = C.gauges(g, us), m = b && C.wholeMarket(b.list), text = x => `${x.prefix || ''}${num(x.last, x.digits)}${x.unit}`; box.replaceChildren();
      if (m) box.append(PG.cards([['P/E, ALL US COMPANIES', num(m.pe), '', `${m.count.toLocaleString('en-US')} added together`], ['PROFIT YIELD', pct(m.earningsYield), '', 'profit for each $100 of stock'], ['LOSING MONEY', pct(m.losing, 0), 'fx-down', 'of companies, by number']]));
      const grid = el('div', 'pg-grid pg-g2'); for (const x of list) { const s = PG.section(x.name.toUpperCase()); s.append(el('p', 'iv-big', text(x)), el('p', 'fx-dim', `${date(x.date)} · ${x.rank >= 99.95 ? 'the highest' : `higher than ${Math.min(99, Math.round(x.rank))}% of readings`} since ${x.since}`), T.lineChart(x.rows.map(r => ({date: r[0], close: r[1]})), {digits: x.digits, W: 640, H: 190, label: x.name, source: `FRED, ${x.since} to ${x.date.slice(0, 4)}`}), el('p', 'pg-p', x.text)); grid.append(s); } box.append(grid);
      const rows = C.cycle(g.cycle); if (g.cycle?.length) { const s = PG.section('S&P 500 BY YEAR OF THE PRESIDENTIAL TERM'); s.append(table(r => sym(null, r.name), [['MIDDLE', r => signed(r.median), r => tone(r.median)], ['AVERAGE', r => signed(r.average), r => tone(r.average)], ['YEARS UP', r => pct(r.up, 0)], ['WORST', r => signed(r.worst, 0), r => tone(r.worst)], ['BEST', r => signed(r.best, 0), r => tone(r.best)], ['YEARS', r => r.count]], rows)); box.append(s); }
      box.append(PG.sourceNote(`Federal Reserve Bank of St. Louis (FRED), SEC and Nasdaq. S&P 500 calendar years${g.cycle?.length ? ` ${g.cycle[0][0]} to ${g.cycle.at(-1)[0]}` : ''}, without dividends. These gauges say little about the next few months.`));
    });

    for (const [names, label, render] of [[['ideas'], 'Stock ideas', ideas], [['fair'], 'Fair value', fair], [['divs'], 'Dividend records', divs], [['bigmoney'], 'Big investors', money], [['ipos'], 'IPO watch', ipos], [['gauges'], 'Market valuation', gauges]]) for (const n of names) { PG.add(n, label, render); T.PAGE_NAMES.push(n.toUpperCase()); }

    // Panel for any desk: Edit → + → IDEAS.
    T.PANELS.ideas = ['IDEAS', 'Stock ideas', 'ideas']; T.PANEL_DESC.ideas = 'Good companies at low prices, from a ready-made screen'; T.LINK_LABEL.ideas = 'All 14 lists';
    T.RENDER.ideas = async () => { const host = T.panel('ideas'); host.append(none('Loading…')); let b; try { b = await universe(); } catch (_) {} if (!host.isConnected) return; host.replaceChildren(); if (!b) return host.append(none('The company figures are not available right now.')); host.append(table(c => sym(c.symbol, c.name), [['PRICE', c => usd(c.price)], ['P/E', c => num(c.pe)], ['RETURN ON CAPITAL', c => pct(c.roc, 0)]], C.idea('good-cheap', b.list).slice(0, 14), 14), el('p', 'fx-foot', 'Good and cheap · SEC annual figures, delayed prices')); };
    T.EXTRA_GROUPS.push(['Investing', ['ideas']]);
  });
})(typeof window !== 'undefined' ? window : globalThis);
