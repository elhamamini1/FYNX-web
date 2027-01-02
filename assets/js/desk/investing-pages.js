/* Behaviour of the investing pages. Maths: investing-core.js. Helpers: common.js. */
(function () {
  'use strict';
  const host = document.querySelector('[data-invest]'), D = window.FynxDesk, C = window.FynxInvesting; if (!host || !D || !C) return;
  const {el, $, finite} = D;
  const plain = (v, d = 1) => finite(v) ? D.num(v, d).replace('-', '−') : '—', share = (v, d = 1) => finite(v) ? plain(v, d) + '%' : '—', dollars = v => finite(v) ? (v < 0 ? '−$' : '$') + D.compact(Math.abs(v)) : '—', S = s => s === 1 ? '' : 's';
  const date = d => { const t = Date.parse(String(d).slice(0, 10) + 'T12:00:00Z'); return Number.isFinite(t) ? new Date(t).toLocaleDateString(undefined, {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'}) : '—'; }, quarter = d => `Q${Math.ceil(+d.slice(5, 7) / 3)} ${d.slice(0, 4)}`;
  const files = {}, load = (branch, file) => files[file] ||= D.snapshot(branch, file).catch(e => { delete files[file]; throw e; }), invest = f => load('investing-data', f), scanner = async (allowFunds = false) => {
    const scan = await load('terminal-data','scanner.json');
    if (scan?.stocks?.rows?.length || (allowFunds && scan?.etfs?.rows?.length)) return scan;
    delete files['scanner.json'];
    throw Error('No Nasdaq stock rows returned');
  };
  const stock = (symbol, name, odd) => el('span', null, el('a', {href: '/tools/fair-value?symbol=' + encodeURIComponent(symbol)}, symbol), el('small', null, name), odd ? el('small', {class: 'iv-odd', title: 'Extreme ratios usually mean the company changed after its last annual report'}, 'Unusual figures, check first') : null), old = (iso, days) => Date.now() - Date.parse(iso) > days * 864e5;
  const read = form => Object.fromEntries([...form.elements].filter(e => e.name).map(e => [e.name, e.type === 'number' ? (e.value.trim() === '' ? NaN : Number(e.value)) : e.type === 'checkbox' ? e.checked : e.value]));
  const NS = 'http://www.w3.org/2000/svg', svg = (w, h, label) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', `0 0 ${w} ${h}`); s.setAttribute('role', 'img'); s.setAttribute('aria-label', label); s.add = (n, a, t) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); if (t != null) e.textContent = t; s.append(e); return e; }; return s; };
  const pager = (rows, size, draw) => { const box = el('div'); let shown = size; const go = () => box.replaceChildren(draw(rows.slice(0, shown)), ...(rows.length > shown ? [el('div', {class: 'actions'}, el('button', {type: 'button', class: 'secondary', onclick: () => { shown += size; go(); }}, `Show ${Math.min(size, rows.length - shown)} more`))] : [])); go(); return box; };
  const wide = t => { t.classList.add('dk-wide'); return t; };
  const segments = (box, key, pick) => box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; for (const x of box.querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b)); pick(b.dataset[key]); });
  const asOf = C.sources;
  const need = async (box, what, job) => { box.replaceChildren(D.loading('Loading…')); try { await job(); } catch (e) { console.warn('[investing]', e.message); box.replaceChildren(D.failed(what, () => need(box, what, job))); } };
  const line = (values, label, {w = 220, h = 44} = {}) => { const s = svg(w, h, label), lo = Math.min(...values), hi = Math.max(...values), x = i => i / (values.length - 1) * (w - 8) + 4, y = v => h - 5 - (v - lo) / (hi - lo || 1) * (h - 10); s.add('polyline', {points: values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' '), fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke'}); s.add('circle', {cx: x(values.length - 1), cy: y(values.at(-1)), r: 3, fill: 'currentColor'}); return s; };

  // Verify scope before reading any financial inputs or building a downloadable table.
  function scopeEstimate(form, out, status, allowed, guidance, calculate) {
    const select = form.elements.scope, fields = form.querySelector('[data-estimate]');
    const update = () => {
      out.replaceChildren();
      status.replaceChildren();
      fields.hidden = select.value !== allowed;
      for (const control of fields.querySelectorAll('input, button')) control.disabled = fields.hidden;
      if (!fields.hidden) return calculate();
      if (!select.value) return;
      const [message, href, link] = guidance[select.value] || guidance.other;
      status.append(message + ' ', el('a', {href, target: '_blank', rel: 'noopener noreferrer'}, link));
    };
    select.addEventListener('change', update);
    fields.addEventListener('input', () => {
      out.replaceChildren();
      status.textContent = 'Submit the updated figures to see a new estimate.';
    });
    form.addEventListener('submit', event => { event.preventDefault(); update(); });
    window.addEventListener('pageshow', event => { if (event.persisted) update(); });
    update();
  }
  const PAGES = {
    async ideas() {
      const preset=window.FynxValuation?.preset||{};
      const ideas = window.FynxValuation ? [...C.IDEAS,preset] : C.IDEAS;
      const screen = (key,rows) => key===preset.id ? rows.filter(preset.test).sort((a,b)=>b.gap-a.gap) : C.idea(key,rows);
      Object.assign(C.COL,window.FynxValuation?.screenColumns);
      const menu = $('#ideas-menu'), out = $('#ideas-output'), status = $('#ideas-status'), sector = $('#ideas-sector'), size = $('#ideas-size'); let all = [], scan, q, dividends, current = 'good-cheap', hits = [];
      const count = {}, available = {};
      let daily, snapshotDay;
      function rotate() {
        // Only the dated price snapshot sets the rotation, never the viewer's clock or filters.
        const day = String(scan.stocks?.asOf || '').slice(0, 10);
        const time = Date.parse(day + 'T00:00:00Z');
        snapshotDay = finite(time) && new Date(time).toISOString().slice(0, 10) === day ? day : null;
        const screens = ideas.filter(i => count[i.id] > 0 && (!i.needs || available[i.needs]));
        daily = snapshotDay && screens.length ? screens[Math.floor(time / 864e5) % screens.length] : null;
      }
      function fromHash() {
        const id = location.hash.slice(1);
        return id === 'daily' || ideas.some(i => i.id === id) ? id : null;
      }
      function reveal() {
        const panel = $('#ideas-panel');
        panel.scrollIntoView({block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
        panel.focus({preventScroll: true});
      }
      function choose(id, updateURL) {
        if (id === 'daily' && current !== id) { sector.value = ''; size.value = '0'; }
        current = id;
        if (updateURL) { try { history.replaceState(null, '', '#' + id); } catch (_) {} }
        buttons(); draw(); reveal();
      }
      function buttons() {
        const card = (id, name, description, note) => el('button', {
          type: 'button', class: 'iv-card', [id === 'daily' ? 'data-daily-screen' : 'data-idea']: id,
          'aria-label': id === 'daily' ? `Daily screen · ${name} · ${note}` : null,
          'aria-pressed': String(id === current), onclick: () => choose(id, true)
        }, el('strong', null, name), el('span', null, description), el('em', null, note));
        const group = (label, cards) => el('div', {class: 'iv-group', style: '--n:' + cards.length}, el('h3', null, label), el('div', {class: 'iv-cards'}, cards));
        menu.replaceChildren(...['Value', 'Quality', 'Growth', 'Daily screen', 'Income', 'Warning signs'].map(label => {
          if (label === 'Daily screen') return group(label, [card('daily', daily?.name || 'Screen of the day',
            'Rotates with each new snapshot date', daily ? date(snapshotDay) : scan ? 'Unavailable' : 'Loading…')]);
          return group(label, ideas.filter(i => i.group === label).map(i => card(i.id, i.name, i.line,
            available[i.needs] === false ? 'Data unavailable' : i.id in count ? `${count[i.id]} compan${count[i.id] === 1 ? 'y' : 'ies'}` : '\u00a0')));
        }));
      }
      function draw() {
        const rotating = current === 'daily', i = rotating ? daily : ideas.find(x => x.id === current);
        $('#ideas-group').textContent = rotating ? 'DAILY SCREEN' + (snapshotDay ? ' · ' + date(snapshotDay) : '') : i.group.toUpperCase();
        $('#ideas-title').textContent = i?.name || 'Screen of the day';
        $('#ideas-line').textContent = i ? i.line + '.' : '';
        $('#ideas-rule').textContent = i?.rule || 'Only screens with available data and matching companies enter the rotation.';
        // The list is selectable even while the feeds load. Keep the loading or retry UI until the inputs arrive.
        if (!scan || !q) return;
        if (!i) {
          status.textContent = snapshotDay ? 'No screens have matches for this snapshot.' : 'The price snapshot has no valid date.';
          out.replaceChildren(D.empty('Daily screen unavailable', 'Choose a named screen above to review its rules and available data.'));
          return;
        }
        if (rotating) $('#ideas-line').append(' The snapshot date selects one screen with matches. ', D.link('Open this screen directly', '#' + i.id));
        if (available[i.needs] === false) {
          status.textContent = 'This screen needs ' + (i.needs === 'lows' ? 'historical prices' : 'dividend history') + '.';
          out.replaceChildren(D.failed('The required data', () => {
            // An HTTP success with an empty data set is cached too.
            delete files[i.needs === 'lows' ? 'equities.json' : 'dividends.json'];
            fetchIdeas();
          }));
          return;
        }
        hits = screen(i.id, all).filter(c => (!sector.value || c.sector === sector.value) && c.cap >= +size.value);
        const cols = [{label: 'Company', cell: c => {const label=stock(c.symbol,c.name,c.odd);if(i.id===preset.id)label.querySelector('a').href+='&asof='+encodeURIComponent(scan.stocks.asOf)+'#model';return label;}}, {label: 'Price', num: true, cell: c => D.price(c.price)}, ...i.cols.map(k => ({label: C.COL[k][0], num: true, cell: c => k==='year'?String(c.year):C.show(k, c[k])})), {label: 'Company value', num: true, cell: c => dollars(c.cap)}, {label: 'Sector', cell: c => c.sector}];
        if (i.id===preset.id) {
          const eligible=all.filter(x=>x.estimate>0).length;
          $('#ideas-rule').textContent += ' '+eligible+' eligible out of '+all.length+' issuers. '+(all.length-eligible)+' excluded.';
        }
        status.textContent = `${hits.length} compan${hits.length === 1 ? 'y' : 'ies'}. ${asOf(scan, q, dividends)}`;
        out.replaceChildren(...(hits.length ? [pager(hits, 25, rows => wide(D.table(i.name, cols, rows))), el('div', {class: 'actions'}, el('button', {type: 'button', class: 'secondary', onclick: () => D.download(`fynx-${i.id}.csv`, D.csv([['Ticker', 'Company', 'Price', ...i.cols.map(k => C.COL[k][0]), 'Company value (USD)', 'Sector'], ...hits.map(c => [c.symbol, c.name, c.price, ...i.cols.map(k => finite(c[k]) ? +c[k].toFixed(3) : ''), Math.round(c.cap), c.sector])]))}, 'Download this list (CSV)'))] : [D.empty('No matches', 'Choose a larger group of sectors or sizes. Some rules are strict, and an empty list is a real answer.')]));
      }
      current = fromHash() || current;
      buttons(); draw();
      window.addEventListener('hashchange', () => {
        const id = fromHash();
        if (id || !location.hash) choose(id || 'good-cheap', false);
      });
      const fetchIdeas = () => need(out, 'The company figures', async () => {
        const [s, f, d, e] = await Promise.all([scanner(), invest('quality.json'), invest('dividends.json').catch(() => null), load('terminal-data', 'equities.json').catch(() => null)]); scan = s; q = f; dividends = d; const low = C.lows(e); all = C.universe(s, f, d).map(c => C.extend(c, low));
        available.lows = Object.keys(low).length > 0;
        available.dividends = Object.keys(d?.companies || {}).length > 0;
        if (window.FynxValuation) for(const item of all) Object.assign(item,window.FynxValuation.screen(item,s.stocks?.asOf));
        for (const i of ideas) count[i.id] = screen(i.id, all).length;
        rotate();
        const previous = sector.value;
        while (sector.options.length > 1) sector.remove(1);
        sector.append(...[...new Set(all.filter(c => c.usable).map(c => c.sector))].sort().map(x => el('option', {value: x}, x)));
        if (previous && [...sector.options].some(o => o.value === previous)) sector.value = previous;
        buttons(); draw();
      });
      await fetchIdeas();
      if (fromHash()) reveal();
      for (const s of [sector, size]) s.addEventListener('change', () => all.length && draw());
    },

    async value() {
      const form = $('#value-form'), out = $('#value-output'), more = $('#value-more'), status = $('#value-status'), assume = $('#value-assume'); let base = null, c = null, run = 0, snapshotNote = '';
      const gather = async () => { if (base) return base; const [scan, q, d] = await Promise.all([scanner(), invest('quality.json'), invest('dividends.json').catch(() => null)]), list = C.universe(scan, q, d); return base = {scan, q, d, list, pe: C.sectorPE(list)}; };
      const setAssume = a => { for (const [k, v] of Object.entries(a)) assume.elements[k].value = v; };
      const suggested = () => ({growth: C.suggestGrowth(c), discount: 9, forever: 2.5, tax: 21});
      function bars(r) {
        const m = r.methods.filter(x => finite(x.value)), top = Math.max(c.price, ...m.map(x => x.value)) * 1.08, cap = Math.min(top, c.price * 4), at = v => Math.min(100, v / cap * 100);
        return el('div', {class: 'iv-bars', role: 'group', 'aria-label': 'Each estimate compared with the price'}, r.methods.map(x => el('details', {class: 'iv-bar'}, el('summary', null, el('span', {class: 'iv-bar-name'}, x.name), el('span', {class: 'iv-track', 'aria-hidden': 'true'}, finite(x.value) ? el('i', {class: x.value >= c.price ? 'up' : 'down', style: `width:${at(x.value).toFixed(1)}%`}) : null, el('b', {style: `left:${at(c.price).toFixed(1)}%`})), el('span', {class: 'iv-bar-value'}, finite(x.value) ? D.money(x.value) : 'Not possible', finite(x.gap) ? el('small', {class: D.tone(x.gap)}, D.pct(x.gap, 0)) : null)), el('p', null, finite(x.value) ? x.how : x.missing))));
      }
      function draw() {
        if(!c)return;
        const a = {...read(assume), bond: 5}, r = C.fairValue(c, a, C.peersOf(c, base.list)); if (r.error) { status.textContent = snapshotNote + r.error; out.replaceChildren(); more.replaceChildren(); return; }
        status.textContent = `${snapshotNote}${c.name}. ${asOf(base.scan, base.q, base.d)}`;
        const word = !finite(r.gap) ? 'Not enough figures' : Math.abs(r.gap) < 10 ? 'Close to the middle estimate' : r.gap > 0 ? 'Below the middle estimate' : 'Above the middle estimate';
        out.replaceChildren(...[el('div', {class: 'iv-company'}, el('div', null, el('p', {class: 'eyebrow'}, [c.sector, c.industry].filter(Boolean).join(' · ')), el('h2', null, `${c.name} (${c.symbol})`))),
          D.metrics([['Delayed price', D.money(c.price), word], ['Middle estimate', finite(r.mid) ? D.money(r.mid) : '—', finite(r.gap) ? `${share(Math.abs(r.gap), 0)} ${r.gap >= 0 ? 'above' : 'below'} the price` : 'Requires all three estimates', D.tone(r.gap)], ['Range', r.used > 1 ? `${D.money(r.low, 0)} to ${D.money(r.high, 0)}` : '—', `${r.used} of 3 estimates worked`], ['Growth the price assumes', finite(r.implied) ? share(r.implied, 1) : '—', finite(r.implied) ? `a year for five years. Past sales growth: ${share(c.sales5?.rate, 1)}` : 'Needs positive free cash flow']]),
          c.odd ? el('p', {class: 'notice'}, 'These figures look extreme. That usually means the company changed after its last annual report: a spin-off, a sale or a price collapse. Read the latest filing first.') : null, el('p', {class: 'muted small iv-key'}, 'The thin line marks the delayed price. Press a row to see how it is worked out. The middle is the median of future cash, peer earnings and the growth multiple only when all three are available. The two limits and the FCFF scenarios above are separate.'), bars(r)].filter(Boolean));
        const checks = C.checks(c, base.pe[c.sector]), hit = C.matches(C.extend(c), base.list.map(x => C.extend(x)));
        const mark = v => v === null ? ['–', 'No data', 'na'] : v ? ['✓', 'Yes', 'yes'] : ['✕', 'No', 'no'];
        more.replaceChildren(el('section', {class: 'iv-checks'}, el('h3', null, 'Twenty quick checks'), el('div', {class: 'iv-check-grid'}, checks.map(g => el('div', {class: 'iv-check'}, el('h4', null, g.name, el('span', null, g.known ? `${g.yes} of ${g.known}` : 'No data')), el('div', {class: 'iv-pips', 'aria-hidden': 'true'}, g.tests.map(t => el('i', {class: mark(t[1])[2]}))), el('ul', null, g.tests.map(t => { const m = mark(t[1]); return el('li', {class: m[2]}, el('b', {'aria-hidden': 'true'}, m[0]), el('span', {class: 'dk-sr'}, m[1] + ': '), t[0]); })))))),
          history(), el('div', {class: 'actions'}, hit.length ? el('p', {class: 'muted small'}, 'On these lists: ', hit.flatMap((h, i) => [i ? ', ' : '', el('a', {class: 'inline-link', href: '/markets/stock-ideas#' + h.id}, h.name)])) : null), el('div', {class: 'actions'}, el('a', {class: 'inline-link', href: '/tools/research-score?symbol=' + encodeURIComponent(c.symbol)}, 'Research score'), el('a', {class: 'inline-link', href: '/tools/company-financials?symbol=' + encodeURIComponent(c.symbol)}, 'Full financial statements'), el('a', {class: 'inline-link', href: '/insiders?symbol=' + encodeURIComponent(c.symbol)}, 'Insider trades'), el('a', {class: 'inline-link', href: '/tools/symbol-news?symbol=' + encodeURIComponent(c.symbol)}, 'News')));
      }
      function history() {
        const f = c.facts, years = Math.max(f.revenue?.length || 0, f.netIncome?.length || 0); if (years < 2) return ''; const Y = f.year, rows = Array.from({length: years}, (_, i) => ({y: Y - i, r: f.revenue?.[i], n: f.netIncome?.[i], c: finite(f.cashFlow?.[i]) && finite(f.capex?.[i]) ? f.cashFlow[i] - f.capex[i] : null}));
        const m = v => dollars(finite(v) ? v * 1000 : null); return el('div', null, el('div', {class: 'table-caption'}, el('h3', null, 'The record behind the numbers')), D.table('Sales, profit and free cash flow by year', [{label: 'Fiscal year', cell: r => String(r.y)}, {label: 'Sales', num: true, cell: r => m(r.r)}, {label: 'Profit', num: true, cell: r => m(r.n), tone: r => r.n < 0 ? 'negative' : ''}, {label: 'Free cash flow', num: true, cell: r => m(r.c), tone: r => r.c < 0 ? 'negative' : ''}], rows));
      }
      async function open(symbol, requested = null) {
        const s = String(symbol || '').trim().toUpperCase(), mine = ++run;
        form.elements.symbol.value = s;
        try { window.history.replaceState(null,'',location.pathname); }catch{}
        // Clear the previous ticker immediately. A manual model can stay intact
        // until a lookup actually succeeds, including retries after a failure.
        if (c) window.FynxModel?.($('#model'));
        c = null;
        snapshotNote = '';
        assume.reset(); assume.hidden = true; more.replaceChildren(); out.replaceChildren();
        if (!s) { status.textContent = 'Enter a US ticker, such as AAPL.'; form.elements.symbol.focus(); return; }
        // Keep lookup feedback next to the search box, above the long model form.
        status.textContent = `Reading the figures for ${s}…`;
        try { await gather(); } catch {
          if (mine === run) status.replaceChildren(`Company figures for ${s} are unavailable. `,
            el('button', {type:'button', class:'secondary', onclick:() => open(s, requested)}, 'Try again'));
          return;
        }
        if (mine !== run) return;
        const company = C.lookup(base.scan, base.q, base.d, s);
        if (!company) {
          status.textContent = `${s} was not found. Use a US stock listed on Nasdaq, NYSE or NYSE American. Funds and foreign listings are not covered.`;
          return;
        }
        if (!company.usable) {
          status.textContent = `${company.name} cannot be valued here. ` + (company.facts
            ? 'Its reported share count does not match its market value. This can happen with several share classes, foreign share units or a recent split.'
            : 'It has no standard annual figures with the SEC yet. New listings, funds and many foreign companies are in this group.');
          return;
        }
        c = company;
        if (requested && requested !== base.scan.stocks?.asOf) {
          snapshotNote = Number.isFinite(Date.parse(base.scan.stocks?.asOf))
            ? 'This result uses a different price snapshot from the linked screen. '
            : 'The price snapshot date could not be matched to the linked screen. ';
        }
        window.FynxModel?.($('#model'),c,base);
        setAssume(suggested());
        assume.hidden = false;
        try { window.history.replaceState(null, '', '?symbol=' + encodeURIComponent(c.symbol)); } catch (_) {}
        draw();
      }
      window.FynxModel?.($('#model'));
      form.addEventListener('submit', e => { e.preventDefault(); open(form.elements.symbol.value); }); assume.addEventListener('submit', e => { e.preventDefault(); draw(); }); $('#value-reset').addEventListener('click', () => { setAssume(suggested()); draw(); });
      host.addEventListener('click', e => { const b = e.target.closest('[data-example]'); if (b) open(b.dataset.example); });
      const params = new URLSearchParams(location.search), q = params.get('symbol');
      if (/^[A-Za-z][A-Za-z.\-]{0,9}$/.test(q || '')) await open(q, params.get('asof'));
    },

    async dividends() {
      const form = $('#income-form'), io = $('#income-output'), is = $('#income-status'), out = $('#div-output'), status = $('#div-status');
      function plan() {
        const v = read(form), r = C.income({...v, reinvest: v.reinvest === 'yes'}); if (r.error) { is.textContent = r.error; io.replaceChildren(); return; } const n = r.rows.length;
        is.textContent = `After ${n} year${S(n)}, this pays about ${D.money(r.last.income / 12, 0)} a month before tax.`;
        const W = Math.max(300, Math.min(1160, io.clientWidth || 760)), H = 240, L = 62, B = 28, top = Math.max(...r.rows.map(x => x.income)) || 1, bw = (W - L - 8) / n, g = svg(W, H, 'Dividend income by year. The table below has the same figures.'); for (const f of [0, .5, 1]) { const y = 10 + (1 - f) * (H - B - 10); g.add('line', {x1: L, x2: W - 8, y1: y, y2: y, stroke: 'var(--fynx-line)'}); g.add('text', {x: L - 8, y: y + 4, 'text-anchor': 'end'}, '$' + D.compact(top * f)); }
        r.rows.forEach((x, i) => { const h = x.income / top * (H - B - 10); g.add('rect', {x: (L + i * bw + bw * .15).toFixed(1), y: (H - B - h).toFixed(1), width: (bw * .7).toFixed(1), height: Math.max(h, 0).toFixed(1), fill: 'var(--desk-positive)'}); }); for (const i of [...new Set([0, Math.floor((n - 1) / 2), n - 1])]) g.add('text', {x: L + i * bw + bw / 2, y: H - 8, 'text-anchor': 'middle'}, 'Year ' + (i + 1));
        io.replaceChildren(D.metrics([[`Income in year ${n}`, D.money(r.last.income, 0), `${D.money(r.first.income, 0)} in year 1, before tax`], ['Total value', D.money(r.total, 0), `You put in ${D.money(r.put, 0)}`], ['Yield on what you put in', share(r.onCost), 'Year-end income divided by your own money'], ['Dividends received', D.money(r.received, 0), 'After tax, all years']]), el('div', {class: 'equity-chart dk-chart'}, el('p', {class: 'chart-title'}, 'Dividend income each year, before tax'), g),
          el('details', {class: 'method-details'}, el('summary', null, 'Year-by-year table'), D.table('Dividend plan by year', [{label: 'Year', cell: x => String(x.year)}, {label: 'Dividends', num: true, cell: x => D.money(x.income, 0)}, {label: 'Shares worth', num: true, cell: x => D.money(x.value, 0)}, {label: 'You put in', num: true, cell: x => D.money(x.put, 0)}], r.rows)), el('p', {class: 'method-note'}, 'Assumes the same rates every year. Real dividends and prices move up and down, and a dividend can be cut.'));
      }
      form.addEventListener('submit', e => { e.preventDefault(); plan(); }); plan();
      await need(out, 'The dividend records', async () => {
        const [scan, q, d] = await Promise.all([scanner(), invest('quality.json'), invest('dividends.json')]), all = C.universe(scan, q, d).filter(c => c.streak && c.usable && c.cap >= 3e8 && c.yield > 0), KEY = {raised: c => -c.streak.raised, yield: c => -c.yield, rate: c => -(c.streak.rate ?? -999), payout: c => c.payout ?? 9999};
        const draw = () => {
          const f = $('#div-find').value.trim().toLowerCase(), min = +$('#div-raised').value, y = +$('#div-yield').value, key = KEY[$('#div-sort').value], rows = all.filter(c => (!f || c.symbol.toLowerCase().startsWith(f) || c.name.toLowerCase().includes(f)) && c.streak.raised >= min && c.yield >= y).sort((a, b) => key(a) - key(b) || b.cap - a.cap);
          status.textContent = `${rows.length} compan${rows.length === 1 ? 'y' : 'ies'} worth more than $300 million. ${asOf(scan, q, d)}`;
          out.replaceChildren(rows.length ? pager(rows, 25, list => wide(D.table('Dividend records', [{label: 'Company', cell: c => stock(c.symbol, c.name, c.odd)}, {label: 'Years of rises', num: true, cell: c => c.streak.raised + (c.streak.capped ? '+' : '')}, {label: 'Yield', num: true, cell: c => share(c.yield)}, {label: 'Growth a year', num: true, cell: c => share(c.streak.rate)}, {label: 'Share of profit paid', num: true, cell: c => c.payout === null ? 'Loss' : share(c.payout, 0), tone: c => c.payout === null || c.payout > 100 ? 'negative' : ''}, {label: 'Income plan', cell: c => el('button', {type: 'button', class: 'secondary', 'aria-label': `Use ${c.symbol} in the income plan`, onclick: () => { form.elements.yield.value = c.yield.toFixed(2); form.elements.growth.value = Math.max(-10, Math.min(12, c.streak.rate ?? 0)).toFixed(1); plan(); is.textContent = `Using ${c.symbol}: yield ${share(c.yield)}, dividend growth capped at 12% a year. ` + is.textContent; form.scrollIntoView({block: 'center'}); }}, 'Use')}], list))) : D.empty('No matches', 'Lower the number of years or the yield.'));
        };
        for (const id of ['div-raised', 'div-yield', 'div-sort']) $('#' + id).addEventListener('change', draw); $('#div-find').addEventListener('input', draw); draw();
      });
    },

    async investors() {
      const shared = $('#inv-shared'), pick = $('#inv-pick'), box = $('#inv-fund'), status = $('#inv-status');
      await need(shared, 'The 13F reports', async () => {
        const d = await invest('investors.json'), label = r => r.t ? stock(r.t, r.n) : el('span', null, r.n);
        const view = v => shared.replaceChildren(wide(D.table({bought: 'Most bought', sold: 'Most sold', popular: 'Most owned'}[v], [{label: 'Company', cell: label}, ...(v === 'popular' ? [{label: 'Owned by', num: true, cell: r => String(r.held)}, {label: 'Worth in total', num: true, cell: r => dollars(r.v)}] : [{label: 'Bought', num: true, cell: r => String(r.bought), tone: r => r.bought ? 'positive' : ''}, {label: 'Sold', num: true, cell: r => String(r.sold), tone: r => r.sold ? 'negative' : ''}, {label: 'Owned by', num: true, cell: r => String(r.held)}]), {label: 'Largest for', cell: r => r.by.slice(0, 3).map(b => `${b[0]} ${b[1].toFixed(0)}%`).join(', ') || 'Sold out'}], d[v].slice(0, 15))), el('p', {class: 'method-note'}, `${d.funds.length} investors. “Bought” is a new position or at least 5% more shares than the quarter before. The percentage is the share of that investor’s reported portfolio.`));
        segments($('#inv-views'), 'view', view); view('bought');
        pick.append(...d.funds.map(f => el('option', {value: String(f.id)}, `${f.name}, ${f.person}`)));
        const change = r => r.c === null ? 'New' : Math.abs(r.c) < 1 ? 'Same' : D.pct(r.c, Math.abs(r.c) < 10 ? 1 : 0), tone = r => r.c === null || r.c >= 1 ? 'positive' : r.c <= -1 ? 'negative' : '';
        const list = (title, rows, sold) => el('div', {class: 'card'}, el('h3', null, title), rows.length ? pager(rows, 10, x => D.table(title, [{label: 'Company', cell: label}, {label: sold ? 'Was worth' : 'Worth', num: true, cell: r => dollars(r.v)}, ...(sold ? [] : [{label: 'Shares', num: true, cell: change, tone}])], x)) : el('p', {class: 'muted small'}, 'None this quarter.'));
        const open = id => {
          const f = d.funds.find(x => String(x.id) === String(id)) || d.funds[0]; pick.value = String(f.id);
          status.textContent = `${quarter(f.period)} report, filed ${date(f.filed)}.${f.kept || d.stale ? ' The newest report could not be read, so this is the last good copy.' : ''}`;
          const top = f.top.slice(0, 10), ten = top.reduce((a, r) => a + r.w, 0);
          box.replaceChildren(el('div', {class: 'iv-company'}, el('div', null, el('p', {class: 'eyebrow'}, f.person), el('h2', null, f.name))), D.metrics([['Reported US stocks', dollars(f.value), f.was ? `${dollars(f.was)} the quarter before` : ''], ['Holdings', String(f.count), f.options ? `plus ${f.options} option line${S(f.options)}, not shown` : 'Long stock positions'], ['Ten largest', share(ten, 0), 'of the reported total'], ['New and sold out', `${f.opened.length}${f.opened.length === 25 ? '+' : ''} / ${f.sold.length}${f.sold.length === 25 ? '+' : ''}`, 'positions opened / closed']]),
            el('div', {class: 'iv-weights'}, top.map(r => el('div', null, el('span', null, r.t || r.n), el('i', {'aria-hidden': 'true'}, el('b', {style: `width:${Math.min(100, r.w / top[0].w * 100).toFixed(1)}%`})), el('em', null, share(r.w))))), el('div', {class: 'iv-two'}, list('New positions', f.opened), list('Added to', f.added), list('Cut back', f.cut), list('Sold out', f.sold, true)), el('details', {class: 'method-details'}, el('summary', null, `Largest ${f.top.length} holdings`), D.table('Largest holdings', [{label: 'Company', cell: label}, {label: 'Weight', num: true, cell: r => share(r.w)}, {label: 'Worth', num: true, cell: r => dollars(r.v)}, {label: 'Shares', num: true, cell: change, tone}], f.top)), el('p', null, D.link('Open the report at the SEC', f.url, true)));
        };
        pick.addEventListener('change', () => { open(pick.value); try { history.replaceState(null, '', '#' + pick.value); } catch (_) {} }); open(location.hash.slice(1));
      });
      if (!pick.options.length) $('#inv-panel').hidden = true; new MutationObserver(() => { if (pick.options.length) $('#inv-panel').hidden = false; }).observe(pick, {childList: true});
    },

    async ipos() {
      const out = $('#ipo-output'), status = $('#ipo-status'), find = $('#ipo-find'), kind = $('#ipo-kind'); let stage = 'open';
      await need(out, 'The IPO list', async () => {
        const d = await invest('ipos.json'), draw = () => {
          const q = find.value.trim().toLowerCase(), rows = d.rows.filter(r => (stage === 'open' ? r.status === 'Filed' || r.status === 'Updated' : r.status === stage) && (!kind.value || r.kind === kind.value) && (!q || `${r.name} ${r.ticker || ''} ${r.industry}`.toLowerCase().includes(q)));
          status.textContent = `${rows.length} registration${S(rows.length)}, filings through ${date(d.asOf)}${d.stale || old(d.generatedAt, 5) || old(d.asOf, 7) ? ' (not updated recently)' : ''}.`;
          out.replaceChildren(rows.length ? pager(rows, 30, list => wide(D.table('Registrations', [{label: 'Company', cell: r => el('span', null, el('a', {href: r.url, target: '_blank', rel: 'noopener noreferrer'}, r.name + ' ↗︎'), el('small', null, [r.ticker, r.exchange, r.place].filter(Boolean).join(' · ') || r.form))}, {label: 'Business', cell: r => r.industry ? r.industry.charAt(0) + r.industry.slice(1).toLowerCase() : '—'}, {label: 'First filed', num: true, cell: r => date(r.filed)}, stage === 'Priced' ? {label: 'Final prospectus', num: true, cell: r => date(r.priced)} : {label: 'Last filing', num: true, cell: r => date(r.updated)}, {label: 'Updates', num: true, cell: r => String(r.updates)}], list))) : D.empty('No matches', 'Try another type or stage.'));
        };
        segments($('#ipo-stage'), 'stage', s => { stage = s; draw(); }); find.addEventListener('input', draw); kind.addEventListener('change', draw); draw();
      });
    },

    async gauges() {
      const now = $('#gauge-now'), box = $('#gauge-list'), cyc = $('#gauge-cycle');
      await need(box, 'The market gauges', async () => {
        const [g, us, scan, q] = await Promise.all([invest('gauges.json'), load('finance-data', 'us.json').catch(() => null), scanner().catch(() => null), invest('quality.json').catch(() => null)]), list = C.gauges(g, us), m = scan && q ? C.wholeMarket(C.universe(scan, q, null)) : null, value = list.find(x => x.id === 'value');
        now.replaceChildren(D.metrics([...(value ? [['Market value to the economy', share(value.last, 0), value.rank >= 99.95 ? `The highest since ${value.since}` : `Higher than ${Math.min(99, Math.round(value.rank))}% of readings since ${value.since}`]] : []), ...(m ? [['P/E of all US companies', plain(m.pe), `${m.count.toLocaleString('en-US')} companies added together`], ['Profit yield', share(m.earningsYield), 'Yearly profit for each $100 of stock'], ['Companies losing money', share(m.losing, 0), 'by number, in the last annual report']] : [])]));
        now.append(el('p',{class:'method-note'},'Market gauges retrieved ' + C.snapshotStamp(g.generatedAt,g.stale,120) + '. ' + (m ? asOf(scan,q) : '')));
        const place = x => x.rank >= 99.95 ? 'the highest on record' : `above ${Math.min(99, Math.round(x.rank))}% of the past`, text = x => `${x.prefix || ''}${plain(x.last, x.digits)}${x.unit}`;
        box.replaceChildren(...list.map(x => el('details', {class: 'iv-gauge'}, el('summary', null, el('span', {class: 'iv-gauge-name'}, x.name, el('small', null, `${date(x.date)}`)), el('span', {class: 'iv-scale', 'aria-hidden': 'true'}, el('i', {style: `left:${Math.min(98, Math.max(2, x.rank)).toFixed(0)}%`})), el('span', {class: 'iv-gauge-value'}, text(x), el('small', null, place(x)))), el('div', {class: 'iv-gauge-more'}, chart(x), el('p', null, x.text), el('p', {class: 'method-note'}, `History since ${x.since}.${g.series[{value: 'equities', profits: 'profits', real: 'real10', credit: 'credit', conditions: 'nfci', mood: 'sentiment'}[x.id]] ? ' FRED series ' + g.series[{value: 'equities', profits: 'profits', real: 'real10', credit: 'credit', conditions: 'nfci', mood: 'sentiment'}[x.id]].id + '.' : x.id === 'debt' ? ' FRED series GFDEGDQ188S.' : ' FRED series WALCL, WTREGEN and RRPONTSYD.'}`))))); box.querySelector('details')?.setAttribute('open', '');
        function chart(x) { const W = Math.max(300, Math.min(1160, box.clientWidth || 760)), H = W < 500 ? 180 : 230, L = 58, B = 26, v = x.rows.map(r => r[1]), lo = Math.min(...v), hi = Math.max(...v), t = x.rows.map(r => Date.parse(r[0])), X = i => L + (t[i] - t[0]) / (t.at(-1) - t[0]) * (W - L - 12), Y = n => 10 + (hi - n) / (hi - lo || 1) * (H - B - 14), s = svg(W, H, `${x.name} since ${x.since}`), mid = C.median(v); for (const n of [lo, hi]) { s.add('line', {x1: L, x2: W - 12, y1: Y(n), y2: Y(n), stroke: 'var(--fynx-line)'}); s.add('text', {x: L - 8, y: Y(n) + 4, 'text-anchor': 'end'}, (x.prefix || '') + plain(n, x.digits) + x.unit); } s.add('line', {x1: L, x2: W - 12, y1: Y(mid), y2: Y(mid), stroke: 'var(--fynx-muted)', 'stroke-dasharray': '4 4'}); s.add('text', {x: W - 14, y: Y(mid) - 5, 'text-anchor': 'end'}, 'Middle of its history'); s.add('polyline', {points: v.map((n, i) => `${X(i).toFixed(1)},${Y(n).toFixed(1)}`).join(' '), fill: 'none', stroke: 'var(--fynx-text)', 'stroke-width': 1.8}); s.add('circle', {cx: X(v.length - 1), cy: Y(v.at(-1)), r: 4, fill: 'var(--fynx-text)'}); for (const i of [0, Math.floor(v.length / 2), v.length - 1]) s.add('text', {x: X(i), y: H - 6, 'text-anchor': i === 0 ? 'start' : i === v.length - 1 ? 'end' : 'middle'}, x.rows[i][0].slice(0, 4)); return el('div', {class: 'dk-chart'}, s); }
        const rows = C.cycle(g.cycle), here = (new Date().getFullYear() - 1) % 4 + 1;
        cyc.replaceChildren(...(g.cycle?.length ? [wide(D.table('S&P 500 by year of the presidential term', [{label: 'Year of the term', cell: r => r.name + (r.term === here ? ' (this year)' : '')}, {label: 'Middle result', num: true, cell: r => D.pct(r.median, 1), tone: r => D.tone(r.median)}, {label: 'Average', num: true, cell: r => D.pct(r.average, 1), tone: r => D.tone(r.average)}, {label: 'Years that rose', num: true, cell: r => share(r.up, 0)}, {label: 'Worst', num: true, cell: r => D.pct(r.worst, 0), tone: r => D.tone(r.worst)}, {label: 'Best', num: true, cell: r => D.pct(r.best, 0), tone: r => D.tone(r.best)}, {label: 'Years counted', num: true, cell: r => String(r.count)}], rows)), el('p', {class: 'method-note'}, `Full calendar years, ${g.cycle[0][0]} to ${g.cycle.at(-1)[0]}. About ${rows[0].count} terms is a small sample, and results inside each group differ far more than the groups do.`)] : [D.failed('The index history', () => location.reload())]));
      });
    },

    async checkup() {
      const KEY = 'fynx.desk.checkup.v1', form = $('#check-form'), out = $('#check-output'), status = $('#check-status'), area = form.elements.holdings, saved = D.store.get(KEY, ''); if (typeof saved === 'string' && saved) { area.value = saved.slice(0, 5000); form.elements.keep.checked = true; }
      const keep = () => { if (form.elements.keep.checked) D.store.set(KEY, area.value.slice(0, 5000)); else try { localStorage.removeItem(KEY); } catch (_) {} };
      let revision=0;
      const watch=el('button',{type:'button',id:'watchlist',class:'secondary'},'Check saved watchlist positions');
      form.querySelector('.actions').append(watch);
      watch.addEventListener('click',()=>{
        const positions=D.store.get('fynx.market.positions.1',{});
        const entries=positions&&typeof positions==='object'&&!Array.isArray(positions)?Object.entries(positions):[];
        const rows=[],bad=[];
        for(const [symbol,p] of entries){
          if(!/^[A-Z][A-Z0-9.-]{0,15}$/.test(symbol)||!finite(p?.units)||p.units<=0||p.units>1e12)bad.push(symbol);
          else rows.push({symbol:symbol.replace('-','.'),amount:p.units,dollars:false});
        }
        run({rows,bad});
      });
      area.addEventListener('input',()=>{revision++;out.replaceChildren();status.textContent='';});
      async function run(readOnly) {
        const request=++revision;
        const {rows, bad} = readOnly||C.parseHoldings(area.value);
        if(!readOnly)keep();
        if(readOnly&&!rows.length){out.replaceChildren();status.textContent='No valid positions in this browser. Add shares in My market watchlist. Stars and price targets alone have no position weight.';return;}
        if (!rows.length) { out.replaceChildren(); status.textContent = 'Add at least one line, for example: AAPL 20'; area.focus(); return; }
        status.textContent = ''; out.replaceChildren(D.loading('Checking your holdings…'));
        try {
          const [scan, q, d] = await Promise.all([scanner(true), invest('quality.json'), invest('dividends.json').catch(() => null)]), list = C.universe(scan, q, d), all = (scan.stocks?.rows || []).map(r => C.company(r, q.companies[r[0]], d?.companies?.[r[0]])), r = C.portfolio(rows, all, scan.etfs?.rows, C.sectorPE(list));
          if(request!==revision)return;
          const skipped = [...bad.map(b => `“${b}” could not be read`), ...(r.missing.length ? [`${r.missing.join(', ')} unavailable in the retrieved prices`] : [])]; status.textContent = (readOnly?'Watchlist · read-only · positions with shares only. ':'')+`${r.rows.length} holding${S(r.rows.length)} checked. ${skipped.length ? 'Left out: ' + skipped.join('; ') + '. ' : ''}${asOf(scan, q, d, r.rows)}`; if (!r.total) { out.replaceChildren(D.empty('Nothing to check yet', 'None of these tickers were found.')); return; }
          const hasYield = r.rows.some(x=>x.usable && finite(x.yield));
          const icon = {risk: ['!', 'Risk: '], watch: ['•', 'Watch: '], good: ['✓', 'Good: ']};
          if (window.FynxValuation) for(const x of r.rows)Object.assign(x,window.FynxValuation.screen(x,scan.stocks?.asOf));
          const scenario=el('select',{'aria-label':'Holding scenario'},['Bear','Base','Bull'].map((name,i)=>el('option',{value:i,selected:i===1},name)));
          const summary=el('p',{'aria-live':'polite',class:'muted small'});
          const exposure=()=>{
            const a=window.FynxValuation.exposure(r.rows,scenario.selectedIndex);
            summary.textContent=share(a.coverage)+' of priced USD holdings covered. '+(a.covered?D.money(a.covered)+' market value vs '+D.money(a.modeled)+' modeled ('+share(a.gap)+') for those holdings only. ':'No eligible values. ')+(a.excluded.length?'Uncovered · '+a.excluded.join(', ')+'. ':'')+'Uses Stock Ideas assumptions. Unpriced holdings are excluded.';
          };
          if(window.FynxValuation?.exposure){scenario.onchange=exposure;exposure();}
          out.replaceChildren(D.metrics([['Total value', D.money(r.total, 0), `${r.rows.length} holding${S(r.rows.length)}`], ['Acts like', `${plain(r.effective)} holdings`, 'if they were all the same size'], ['Combined P/E', plain(r.pe), `covers ${share(r.covered, 0)} of the total`], ['Dividends a year', hasYield ? D.money(r.income, 0) : '—', hasYield ? `${share(r.yield)} of the total, stocks only` : 'No available stock yields']]),
            el('div', {class: 'iv-flags'}, el('h3', null, 'What stands out'), r.flags.map(f => el('div', {class: 'iv-flag ' + f.level}, el('b', {'aria-hidden': 'true'}, icon[f.level][0]), el('div', null, el('strong', null, el('span', {class: 'dk-sr'}, icon[f.level][1]), f.title), el('p', null, f.text))))),
            el('h3', null, 'Where the money sits'), el('div', {class: 'iv-weights'}, r.sectors.map(([n, w]) => el('div', null, el('span', null, n), el('i', {'aria-hidden': 'true'}, el('b', {style: `width:${(w / r.sectors[0][1] * 100).toFixed(1)}%`})), el('em', null, share(w))))),
            el('div', {class: 'table-caption'}, el('h3', null, 'Each holding')),window.FynxValuation?.exposure?el('div',null,el('label',null,'FCFF coverage by scenario',scenario),summary):null, wide(D.table('Holdings', [{label: 'Holding', cell: x => x.fund ? el('span', null, x.symbol, el('small', null, x.name)) : stock(x.symbol, x.name)}, {label:'Price · USD',num:true,cell:x=>D.money(x.price)},{label:'FCFF range / share',num:true,cell:x=>x.estimate>0?x.range:'Uncovered'},{label:'Base gap',num:true,cell:x=>share(x.gap)},{label: 'Weight', num: true, cell: x => share(x.weight)}, {label: 'Value', num: true, cell: x => D.money(x.value, 0)}, {label: 'P/E', num: true, cell: x => x.fund ? 'Fund' : x.ni < 0 && x.usable ? 'Loss' : plain(x.pe)}, {label: 'Sales growth', num: true, cell: x => D.pct(x.sales1, 0), tone: x => D.tone(x.sales1)}, {label: 'Dividend yield', num: true, cell: x => share(x.yield)}, {label: 'Health score', num: true, cell: x => x.pio?.known >= 7 ? `${x.pio.score} of ${x.pio.known}` : '—'}], r.rows)), r.noFacts.length ? el('p', {class: 'method-note'}, `No usable annual figures for ${r.noFacts.join(', ')}. They count in the weights but not in the ratios.`) : '');
        } catch (e) { console.warn('[investing]', e.message); if(request===revision)out.replaceChildren(D.failed('The company figures',()=>run(readOnly))); }
      }
      form.addEventListener('submit', e => { e.preventDefault(); run(); }); form.elements.keep.addEventListener('change', keep); $('#check-example').addEventListener('click', () => { form.elements.keep.checked = false; area.value = 'AAPL 20\nMSFT 12\nNVDA 40\nJPM 15\nKO 35\nPFE 60\nF 100\nVOO $5000'; run(); }); $('#check-clear').addEventListener('click', () => { revision++;area.value = ''; form.elements.keep.checked = false; keep(); out.replaceChildren(); status.textContent = 'Cleared.'; area.focus(); });
    },

    social() {
      const form = $('#social-form'), out = $('#social-output'), status = $('#social-status');
      const run = () => {
        const v = read(form), r = C.socialSecurity(v); if (r.error) { status.textContent = r.error; out.replaceChildren(); return; } const at = a => r.rows.find(x => x.age === a), full = r.rows.find(x => x.full);
        status.textContent = `Your full retirement age is ${C.ageText(r.fra)}. If you live to ${v.live}, starting at ${C.ageText(r.best.age)} pays the most in total.`;
        const top = Math.max(...r.rows.map(x => x.total)) || 1, gap = b => b.age === null ? 'Not before 110' : C.ageText(b.age);
        out.replaceChildren(D.metrics([['At 62', D.money(at(744).pay, 0), `a month, ${share(at(744).factor, 0)} of the full benefit`], ['At full age', D.money(full.pay, 0), `a month, from ${C.ageText(r.fra)}`], ['At 70', D.money(at(840).pay, 0), `a month, ${share(at(840).factor, 0)} of the full benefit`], ['Waiting to 70 wins after', r.breaks[2].age === null ? 'Not before 110' : `Age ${Math.floor(r.breaks[2].age / 12)}${r.breaks[2].age % 12 ? `, ${r.breaks[2].age % 12} mo` : ''}`, 'compared with starting at 62']]),
          el('h3', null, `Total by age ${v.live}`), el('div', {class: 'iv-weights'}, r.rows.map(x => el('div', {class: x === r.best ? 'best' : null}, el('span', null, C.ageText(x.age) + (x.full ? ' (full)' : '')), el('i', {'aria-hidden': 'true'}, el('b', {style: `width:${(x.total / top * 100).toFixed(1)}%`})), el('em', null, D.money(x.total, 0))))),
          D.table('Every starting age', [{label: 'Start at', cell: x => C.ageText(x.age) + (x.full ? ' (full retirement age)' : '')}, {label: 'A month', num: true, cell: x => D.money(x.pay, 0)}, {label: 'Share of full benefit', num: true, cell: x => share(x.factor)}, {label: `Total by ${v.live}`, num: true, cell: x => D.money(x.total, 0)}], r.rows),
          el('div', {class: 'table-caption'}, el('h3', null, 'When waiting catches up')), D.table('Break-even ages', [{label: 'Wait from', cell: b => C.ageText(b.from)}, {label: 'Until', cell: b => C.ageText(b.to)}, {label: 'Ahead in total from age', num: true, cell: gap}], r.breaks), el('p', {class: 'method-note'}, `In today’s dollars, before tax.${v.growth ? ` Money received earlier is assumed to earn ${v.growth}% a year above inflation, and totals are shown as a value at age 62.` : ''}`));
      };
      scopeEstimate(form, out, status, 'retirement', {
        family: ['Family benefits depend on another person’s record and your eligibility.', 'https://www.ssa.gov/family', 'SSA family benefits'],
        survivor: ['Survivor benefits use the deceased worker’s record and separate claiming rules.', 'https://www.ssa.gov/survivor', 'SSA survivor benefits'],
        disability: ['Disability benefits have separate eligibility rules.', 'https://www.ssa.gov/disability', 'SSA disability benefits'],
        other: ['This tool estimates only retirement benefits on your own work record.', 'https://www.ssa.gov/retirement', 'SSA retirement benefits']
      }, run);
    },

    rmd() {
      const form = $('#rmd-form'), out = $('#rmd-output'), status = $('#rmd-status');
      const run = () => {
        const r = C.withdrawals({...read(form), year: new Date().getFullYear()}); if (r.error || !r.rows.length) { status.textContent = r.error || 'No withdrawals to show for this year of birth.'; out.replaceChildren(); return; } const a = r.rows[0], sum = r.rows.reduce((t, x) => t + x.take, 0);
        status.textContent = r.begun ? `For ${a.year}, the minimum is about ${D.money(a.take, 0)}.` : `Your first required withdrawal is for ${a.year}, the year you turn ${a.age}.`;
        out.replaceChildren(D.metrics([[r.begun ? `Minimum for ${a.year}` : `First minimum, ${a.year}`, D.money(a.take, 0), `${share(a.share)} of the balance`], r.deadline && a.year === r.first ? ['First due by', r.deadline, 'After that, December 31 each year'] : ['Due by', `December 31, ${a.year}`, r.deadline && a.year === r.first + 1 ? `Your first one, for ${r.first}, is due by ${r.deadline}` : 'The same date every year'], ['Table number', a.factor.toFixed(1), `for age ${a.age}`], [`Total to age ${r.rows.at(-1).age}`, D.money(sum, 0), 'if the account grows as entered']]), D.table('Required withdrawals by year', [{label: 'Year', cell: x => String(x.year)}, {label: 'Age', num: true, cell: x => String(x.age)}, {label: 'Balance', num: true, cell: x => D.money(x.start, 0)}, {label: 'Divide by', num: true, cell: x => x.factor.toFixed(1)}, {label: 'You must take', num: true, cell: x => D.money(x.take, 0)}], r.rows),
          el('div', {class: 'actions'}, el('button', {type: 'button', class: 'secondary', onclick: () => D.download('fynx-required-withdrawals.csv', D.csv([['Year', 'Age', 'Balance', 'Divide by', 'Minimum withdrawal'], ...r.rows.map(x => [x.year, x.age, x.start.toFixed(2), x.factor, x.take.toFixed(2)])]))}, 'Download table (CSV)')), ...(r.deadline && a.year === r.first + 1 ? [el('p', {class: 'method-note'}, `You turned ${r.startAge} in ${r.first}. If you have not taken the withdrawal for ${r.first} yet, you must take two in ${a.year}: that one by ${r.deadline} and this one by December 31. Both count as income in ${a.year}. The ${r.first} amount uses your balance at the end of ${r.first - 1}.`)] : []), el('p', {class: 'method-note'}, 'Taking less than the minimum can cost a tax of 25% of the missing amount, or 10% if you correct it in time. Ask a tax adviser about your own accounts.'));
      };
      const irs = 'https://www.irs.gov/retirement-plans/plan-participant-employee/retirement-topics-required-minimum-distributions-rmds';
      scopeEstimate(form, out, status, 'owner', {
        inherited: ['Inherited accounts use beneficiary rules, even for a Roth account. Confirm the deadlines with the custodian.', irs, 'IRS beneficiary rules'],
        roth: ['Roth IRAs and designated Roth accounts have no required withdrawals during the owner’s lifetime.', irs, 'IRS Roth rules'],
        spouse: ['This situation uses the Joint Life and Last Survivor Expectancy table instead.', 'https://www.irs.gov/publications/p590b', 'IRS Table II guidance'],
        plan: ['Your retirement date and plan terms may affect the first deadline. Check with the plan administrator.', irs, 'IRS plan rules'],
        other: ['Check which distribution rules and table apply before estimating.', irs, 'IRS withdrawal guidance']
      }, run);
    }
  };
  Promise.resolve(PAGES[host.dataset.invest]?.()).catch(e => console.error('[investing]', e));
})();
