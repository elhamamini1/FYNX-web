/* Small helpers for the help, tip, events and graphics pages. Nothing typed here is sent to FYNX by this script. */
(function () {
  'use strict';
  const page = document.querySelector('[data-company-page]')?.dataset.companyPage, $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const read = async url => { const r = await fetch(url, {credentials: 'omit', signal: AbortSignal.timeout(12000)}); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
  const RAW = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/';

  // Match punctuation and accents the same way as the site search (401(k), São Paulo).
  const normalize = text => text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[()]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  function help() {
    const input = $('cp-help'), count = $('cp-help-count'), all = [...document.querySelectorAll('#cp-help-list .cp-faq')];
    input.addEventListener('input', () => {
      const terms = normalize(input.value).split(' ').filter(Boolean); let n = 0;
      for (const d of all) { const hit = terms.every(t => normalize(d.textContent).includes(t)); d.hidden = !hit; d.open = hit && terms.length > 0; if (hit) n++; }
      for (const s of document.querySelectorAll('#cp-help-list .cp-section')) s.hidden = !s.querySelector('.cp-faq:not([hidden])');
      for (const link of document.querySelectorAll('.cp-jump a[href^="#"]')) link.hidden = !!$(link.hash.slice(1))?.hidden;
      count.textContent = !terms.length ? '' : n ? n + (n === 1 ? ' answer' : ' answers') : 'No answer matches. Try another word, or write to us below.';
    });
  }

  function topics() {
    const input = $('cp-topic'), count = $('cp-topic-count'), all = [...document.querySelectorAll('#cp-topic-list li')], letters = document.querySelector('.cp-letters');
    // Slugs also cover common search spellings, e.g. “structured notes”
    // for the singular “Structured Note Calculator” label.
    const labels = new Map(all.map(row => [row, normalize([row.textContent, row.dataset.keywords, row.querySelector('a').getAttribute('href')].join(' '))]));
    input.addEventListener('input', () => {
      const terms = normalize(input.value).split(' ').filter(Boolean); let n = 0;
      for (const row of all) { const hit = terms.every(t => labels.get(row).includes(t)); row.hidden = !hit; if (hit) n++; }
      for (const s of document.querySelectorAll('#cp-topic-list .cp-section')) s.hidden = !s.querySelector('li:not([hidden])');
      letters.hidden = terms.length > 0;
      count.textContent = !terms.length ? '' : n ? n + (n === 1 ? ' result' : ' results') : 'Nothing matches. Try another word, or use the search at the top of the page.';
    });
  }

  function tip() {
    const form = $('cp-tip'), text = $('tip-text'), link = $('tip-link'), error = $('tip-error'), status = $('tip-status');
    const compose = () => [text.value.trim(), link.value.trim() && 'Link: ' + link.value.trim()].filter(Boolean).join('\n\n');
    function valid() {
      const problem = text.value.trim().length < 20 ? [text, 'Write a sentence or two about what happened.'] : link.value.trim() && !/^https?:\/\/\S+\.\S+/i.test(link.value.trim()) ? [link, 'Check the link. It should start with https://'] : null;
      error.textContent = problem ? problem[1] : ''; for (const f of [text, link]) f.toggleAttribute('aria-invalid', problem?.[0] === f); problem?.[0].focus(); return !problem;
    }
    form.addEventListener('submit', e => {
      e.preventDefault(); if (!valid()) return;
      location.href = 'mailto:fynxteam5@gmail.com?subject=' + encodeURIComponent('Tip: ' + $('tip-topic').value) + '&body=' + encodeURIComponent(compose());
      status.textContent = 'Your email app should open now. If it does not, copy the text and send it to fynxteam5@gmail.com.';
    });
    $('tip-copy').addEventListener('click', async () => {
      if (!valid()) return;
      try { await navigator.clipboard.writeText(compose()); status.textContent = 'Copied. Paste it into an email to fynxteam5@gmail.com.'; } catch { text.select(); status.textContent = 'Select the text and copy it, then send it to fynxteam5@gmail.com.'; }
    });
  }

  async function events() {
    const list = $('cp-events'), status = $('cp-events-status'), now = Date.now(), rows = [];
    const calendar = read(RAW + 'research-data/assets/data/research/calendar.json').catch(() => read('/assets/data/research/calendar.json'));
    const [c, r] = await Promise.allSettled([calendar, read(RAW + 'terminal-data/earnings.json')]);
    if (c.status === 'fulfilled') for (const e of [...(c.value.all || []), ...(c.value.nextWeek || [])]) { const at = Date.parse(e.time); if (at > now && e.impact !== 'low' && e.title) rows.push({at, day: false, tag: String(e.currency || ''), title: e.title, note: [e.forecast && 'Forecast ' + e.forecast, e.previous && 'Previous ' + e.previous].filter(Boolean).join(' · ')}); }
    const today = new Date().toISOString().slice(0, 10);
    if (r.status === 'fulfilled') for (const e of (r.value.events || []).filter(x => x.date >= today).slice(0, 40)) rows.push({at: Date.parse(e.date + 'T12:00:00Z'), day: true, tag: e.symbol, title: e.name + ' reports results', note: e.time === 'Not set' ? '' : e.time});
    const seen = new Set(), next = rows.sort((a, b) => a.at - b.at).filter(x => { const k = x.at + x.tag + x.title; return !seen.has(k) && seen.add(k); }).slice(0, 14);
    const failed = c.status === 'rejected' && r.status === 'rejected';
    status.textContent = failed ? 'The calendar could not be loaded. Open the full calendar below.' : next.length ? 'Times are in your time zone. Dates can change.' : 'Nothing important is listed for the rest of this week. Next week’s dates appear when the sources publish them.';
    list.replaceChildren(...next.map(x => { const li = el('li'), t = el('time', '', new Date(x.at).toLocaleString([], x.day ? {weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC'} : {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'})); t.dateTime = x.day ? new Date(x.at).toISOString().slice(0, 10) : new Date(x.at).toISOString(); li.append(t, el('b', '', x.tag), el('span', '', x.title), el('small', '', x.note)); return li; }));
  }

  function bars(host, rows) {
    if (!rows.length) { host.replaceChildren(el('p', '', 'These figures are not available right now.')); return; }
    const low = Math.min(0, ...rows.map(r => r.value)), high = Math.max(0, ...rows.map(r => r.value)), span = high - low || 1, zero = -low / span * 100;
    host.replaceChildren(...rows.map(r => {
      const row = el('div'), track = el('i'), bar = el('b', r.value < 0 ? 'down' : ''), size = Math.abs(r.value) / span * 100;
      track.setAttribute('aria-hidden', 'true'); track.style.setProperty('--zero', zero + '%'); bar.style.left = (r.value < 0 ? zero - size : zero) + '%'; bar.style.width = size + '%'; track.append(bar);
      row.append(el('span', '', r.name), track, el('strong', r.value > 0 ? 'md-up' : r.value < 0 ? 'md-down' : '', (r.value > 0 ? '+' : r.value < 0 ? '−' : '') + Math.abs(r.value).toFixed(2) + '%')); return row;
    }));
  }
  async function graphics() {
    const C = window.FynxBoardCore, sectors = $('cp-sectors'), year = $('cp-year');
    try {
      const d = await read(RAW + 'terminal-data/boards.json').catch(() => read(RAW + 'terminal-data/markets.json')), rows = Array.isArray(d.items) ? d.items : C.snapshot(d.quotes);
      const pick = (list, key) => list.filter(r => C.finite(r[key])).map(r => ({name: r.name, value: r[key]})).sort((a, b) => b.value - a.value);
      bars(sectors, pick(rows.filter(r => r.group === 'Sector funds'), 'changePercent'));
      bars(year, pick(['^GSPC', '^IXIC', '^FTSE', '^GDAXI', '^N225', '^HSI', 'GC=F', 'CL=F', 'BTC-USD', 'DX-Y.NYB'].map(s => rows.find(r => r.symbol === s)).filter(Boolean), 'ytd'));
    } catch { for (const h of [sectors, year]) h.replaceChildren(el('p', '', 'The figures could not be loaded. Reload the page to try again.')); }
  }
  /* Chart of the Week: one official US series, a new one each Monday (UTC). [series, question, what it shows, page to continue on] */
  const CHARTS = [
    ['CUSR0000SAF11', 'How fast have grocery prices risen?', 'The index follows the price of a fixed basket of food bought in stores. 100 is the average of 1982 to 1984.', '/news/food-business', 'Food & Drink Business'],
    ['UNRATE', 'How many people cannot find work?', 'The share of people in the labor force who have no job and are looking for one. People who stopped looking are not counted.', '/news/employment', 'Jobs & Employment'],
    ['GFDEGDQ188S', 'How large is the US debt next to the economy?', 'Federal debt divided by a year of economic output. Above 100% means the debt is larger than everything produced in a year.', '/public-finance/us-government', 'US debt and deficit'],
    ['DCOILBRENTEU', 'What does a barrel of oil cost?', 'The price of Brent crude, which much of the world uses as its reference.', '/markets/energy', 'Energy prices'],
    ['TERMCBCCALLNS', 'What do credit cards charge?', 'The average interest rate on credit card plans at US commercial banks.', '/personal-finance/debt-planner', 'Debt planner'],
    ['ECOMPCTSA', 'How much shopping moved online?', 'Online sales as a share of all US retail sales, adjusted for the season.', '/news/retail', 'Retail'],
    ['FEDFUNDS', 'Where are interest rates?', 'The rate banks charge each other overnight. The Federal Reserve steers it, and other rates follow.', '/news/central-banks', 'Central Banks'],
    ['APU0000717311', 'Why does coffee cost more or less?', 'The average price of a pound of ground coffee in US stores. Harvests, shipping and currencies all move it.', '/markets/commodities', 'Commodity futures'],
    ['JTSJOL', 'How many jobs are open?', 'Unfilled positions on the last business day of the month, in thousands.', '/news/recruitment', 'Recruitment & Hiring'],
    ['GASREGW', 'What does a gallon of gasoline cost?', 'The average price of regular gasoline at US stations.', '/markets/energy', 'Energy prices'],
    ['WFRBST01134', 'Who holds the wealth?', 'The share of US household wealth held by the richest 1% of households.', '/news/wealth-management', 'Wealth Management'],
    ['CES0500000003', 'How much does an hour of work pay?', 'Average hourly pay in US private companies, before taxes and before taking inflation away.', '/news/careers', 'Careers & Jobs'],
    ['WALCL', 'How big is the Federal Reserve’s balance sheet?', 'Everything the Federal Reserve owns, mostly government bonds and mortgage securities.', '/financial-system/money-and-rates', 'Money and rates'],
    ['APU000072610', 'What does electricity cost at home?', 'The average price of one kilowatt-hour for households in US cities.', '/news/energy-transition', 'Energy Transition'],
    ['DRCCLACBS', 'Are people paying their cards on time?', 'Credit card balances at least 30 days late, as a share of all balances.', '/news/credit-cards', 'Credit Cards'],
    ['BABATOTALSAUS', 'Are more people starting businesses?', 'Applications for an employer number in a month. Many never become a business with staff.', '/news/entrepreneurs', 'Entrepreneurs'],
    ['DEXJPUS', 'How many yen does a dollar buy?', 'A rising line means a stronger dollar and a weaker yen.', '/news/asian-markets', 'Asian Markets'],
    ['MANEMP', 'How many people work in factories?', 'US manufacturing jobs, in thousands. Factories can produce more with fewer people.', '/news/manufacturing', 'Manufacturing'],
    ['BOGZ1FL564090005Q', 'How much money is in ETFs?', 'The total value of exchange-traded funds in the United States.', '/markets/etfs', 'ETF prices'],
    ['CUSR0000SETG01', 'Are flights getting cheaper?', 'The index follows airline fares. 100 is the average of 1982 to 1984.', '/news/business-travel', 'Business Travel'],
    ['A091RC1Q027SBEA', 'What does the government pay in interest?', 'Federal interest payments at a yearly rate. They rise with the debt and with interest rates.', '/news/government-spending', 'Government Spending'],
    ['DEXUSEU', 'What is a euro worth?', 'US dollars for one euro. A rising line means a stronger euro.', '/news/european-markets', 'European Markets']
  ];
  const dollars = n => { const a = Math.abs(n), d = a >= 1e12 ? 1e12 : a >= 1e9 ? 1e9 : a >= 1e6 ? 1e6 : 1; return '$' + (a / d).toLocaleString('en-US', {maximumFractionDigits: d === 1 ? 0 : a / d < 10 ? 2 : 1}); };
  const unitOf = s => /^USD millions/.test(s.unit) ? 1e6 : /^USD billions/.test(s.unit) ? 1e9 : s.unit === 'thousands' ? 1e3 : 1;
  /** A value in words a reader can say. short is for the axis. */
  function say(v, s, short) {
    const n = v * unitOf(s), a = Math.abs(n), word = a >= 1e12 ? ' trillion' : a >= 1e9 ? ' billion' : a >= 1e6 ? ' million' : '';
    if (s.unit === '%') return v.toFixed(short && Number.isInteger(v) ? 0 : 1) + '%';
    if (/^USD (?:millions|billions)/.test(s.unit)) return (n < 0 ? '−' : '') + dollars(n) + word;
    if (s.unit === 'thousands' || s.unit === 'applications') return word ? (n / (a >= 1e9 ? 1e9 : 1e6)).toLocaleString('en-US', {maximumFractionDigits: 2}) + word : Math.round(n).toLocaleString('en-US');
    if (s.unit === 'per USD') return v.toLocaleString('en-US', {maximumFractionDigits: short ? 1 : 2});
    if (/^USD/.test(s.unit)) return '$' + v.toFixed(short && (v >= 10 || v === 0) ? 0 : 2) + (short ? '' : s.unit.slice(3));
    return v.toLocaleString('en-US', {maximumFractionDigits: short ? 0 : 1});
  }
  async function chartOfTheWeek() {
    const host = $('cp-chart'), list = $('cp-chart-list'), asked = new URLSearchParams(location.search).get('chart');
    let all;
    try {
      const data = await read(RAW + 'finance-data/us.json').catch(() => read('https://cdn.jsdelivr.net/gh/elhamamini1/FYNX-web@finance-data/us.json'));
      if (!data?.series) throw Error('No series');
      all = data.series;
    } catch {
      const retry = el('button', '', 'Try again'); retry.type = 'button';
      retry.addEventListener('click', () => { retry.disabled = true; chartOfTheWeek(); }, {once: true});
      host.replaceChildren(el('p', '', 'The figures could not be loaded. You can still read the chart guide below.'), retry);
      return;
    }
    const charts = CHARTS.filter(c => all[c[0]]?.points?.length > 12), week = Math.floor((Date.now() / 864e5 + 3) / 7), current = charts[week % charts.length];
    if (!current) { host.replaceChildren(el('p', '', 'The figures are not available right now.')); return; }
    const day = (d, every) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', every === 'Yearly' ? {year: 'numeric', timeZone: 'UTC'} : every === 'Quarterly' || every === 'Monthly' ? {month: 'long', year: 'numeric', timeZone: 'UTC'} : {dateStyle: 'medium', timeZone: 'UTC'});
    const label = (d, every) => every === 'Quarterly' ? 'Quarter from ' + day(d, every) : day(d, every);
    for (const c of charts) { const a = el('a', '', c[1]); a.href = '?chart=' + c[0]; a.dataset.id = c[0]; a.addEventListener('click', e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); history.pushState(null, '', a.href); show(c); host.scrollIntoView({block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); }); list.append(a); }
    addEventListener('popstate', () => show(charts.find(c => c[0] === new URLSearchParams(location.search).get('chart')) || current));
    let years = 10, redraw = () => {};
    new ResizeObserver(() => redraw()).observe(host);
    show(charts.find(c => c[0] === asked) || current);

    function show([id, title, note, href, more]) {
      const s = all[id], last = s.points.at(-1), back = new Date(last[0] + 'T12:00:00Z'); back.setUTCFullYear(back.getUTCFullYear() - 1);
      const before = s.points.filter(p => Date.parse(p[0] + 'T12:00:00Z') <= +back + 864e5 * 3).at(-1);
      for (const a of list.children) { if (a.dataset.id === id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }
      const change = before && last[1] - before[1], same = before && say(last[1], s) === say(before[1], s);
      const line = el('p', 'cp-chart-now'); line.append(el('strong', '', say(last[1], s)), el('span', '', label(last[0], s.every)));
      const then = el('p', '', !before ? '' : same ? 'Almost the same as a year earlier.' : (change > 0 ? 'Up from ' : 'Down from ') + say(before[1], s) + ' a year earlier.');
      const ranges = el('div', 'cp-chart-range'); ranges.setAttribute('role', 'group'); ranges.setAttribute('aria-label', 'Period');
      const plot = el('div', 'cp-chart-plot'), first = Date.parse(s.points[0][0]);
      for (const [n, t] of [[5, '5 years'], [10, '10 years'], [0, 'All']]) { const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-pressed', String(n === years)); b.addEventListener('click', () => { years = n; for (const x of ranges.children) x.setAttribute('aria-pressed', String(x === b)); draw(); }); ranges.append(b); }
      const src = el('p', 'md-meta'), a = el('a', '', s.publisher + ', via FRED'); a.href = s.url; a.target = '_blank'; a.rel = 'noopener';
      src.append('Source: ', a, ' · ' + s.every.toLowerCase() + ' · retrieved ' + new Date(s.retrieved).toLocaleDateString('en-US', {dateStyle: 'medium'}) + (s.stale ? ' · the latest update failed, so this is the last saved copy' : ''));
      const table = el('details', 'cp-chart-table'), t = el('table'), head = el('tr'); table.append(el('summary', '', 'See the numbers'));
      for (const h of ['Date', s.name]) { const th = el('th', '', h); th.scope = 'col'; head.append(th); }
      const thead = el('thead'), tbody = el('tbody'); thead.append(head); t.append(thead, tbody);
      /* One row a year, the last published value, newest first. */
      const yearly = new Map(s.points.map(p => [p[0].slice(0, 4), p]));
      for (const p of [...yearly.values()].reverse()) { const r = el('tr'); r.append(el('td', '', label(p[0], s.every)), el('td', '', say(p[1], s))); tbody.append(r); }
      const save = el('button', '', 'Download every value (CSV)'); save.type = 'button';
      save.addEventListener('click', () => { const u = URL.createObjectURL(new Blob(['date,' + JSON.stringify(s.name + ' (' + s.unit + ')') + '\n' + s.points.map(p => p.join(',')).join('\n') + '\n'], {type: 'text/csv'})), d = el('a'); d.href = u; d.download = id + '.csv'; d.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); });
      const scroll = el('div', 'cp-chart-scroll'); scroll.tabIndex = 0; scroll.setAttribute('role', 'region'); scroll.setAttribute('aria-label', 'Last value of each year'); scroll.append(t); table.append(scroll, save);
      const next = el('p'), go = el('a', '', more); go.href = href; next.append('Continue with ', go, '.');
      host.replaceChildren(el('p', 'md-meta', id === current[0] ? 'This week' : 'From the collection'), el('h2', '', title), line, then, ranges, plot, el('p', '', note), next, src, table);
      redraw = draw; draw();

      function draw() {
        const W = Math.round(plot.clientWidth), H = W < 520 ? 240 : 340; if (!W) return;
        const from = years ? Math.max(first, Date.parse(last[0]) - years * 365.25 * 864e5) : first, pts = s.points.filter(p => Date.parse(p[0]) >= from).map(p => [Date.parse(p[0]), p[1], p[0]]);
        const min = Math.min(...pts.map(p => p[1])), max = Math.max(...pts.map(p => p[1])), raw = ((max - min) || Math.abs(max) || 1) / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(x => x >= raw), lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step || step;
        const ticks = []; for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toPrecision(12));
        const left = Math.max(...ticks.map(v => say(v, s, true).length)) * 7.2 + 12, right = 14, top = 12, bottom = 28, x0 = pts[0][0], x1 = pts.at(-1)[0];
        const x = v => left + (W - left - right) * (v - x0) / (x1 - x0 || 1), y = v => top + (H - top - bottom) * (1 - (v - lo) / (hi - lo || 1));
        const NS = 'http://www.w3.org/2000/svg', add = (parent, tag, attrs, text) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); if (text != null) n.textContent = text; parent.append(n); return n; };
        const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('role', 'img'); svg.tabIndex = 0;
        svg.setAttribute('aria-label', `${s.name}, ${label(pts[0][2], s.every)} to ${label(last[0], s.every)}. Lowest ${say(min, s)}, highest ${say(max, s)}, latest ${say(last[1], s)}. Use the left and right arrow keys to read values.`);
        for (const v of ticks) { add(svg, 'line', {x1: left, x2: W - right, y1: y(v), y2: y(v), class: 'grid'}); add(svg, 'text', {x: left - 8, y: y(v) + 4, 'text-anchor': 'end'}, say(v, s, true)); }
        const a = new Date(x0).getUTCFullYear(), b = new Date(x1).getUTCFullYear(), gap = [1, 2, 5, 10, 20].find(g => (b - a) / g <= (W < 520 ? 4 : 8)) || 20;
        for (let yr = Math.ceil(a / gap) * gap; yr <= b; yr += gap) { const at = x(Date.UTC(yr, 0, 1)); if (at >= left && at <= W - right - 12) add(svg, 'text', {x: at, y: H - 8, 'text-anchor': at < left + 16 ? 'start' : 'middle'}, yr); }
        add(svg, 'path', {d: pts.map((p, i) => (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1)).join(''), class: 'line'});
        const cross = add(svg, 'line', {y1: top, y2: H - bottom, class: 'cross', visibility: 'hidden'}), dot = add(svg, 'circle', {r: 4.5, cx: x(x1), cy: y(last[1]), class: 'dot'}), tip = el('div', 'cp-chart-tip'); tip.hidden = true;
        let at = pts.length - 1;
        const point = i => { at = Math.max(0, Math.min(pts.length - 1, i)); const p = pts[at], px = x(p[0]); cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible'); dot.setAttribute('cx', px); dot.setAttribute('cy', y(p[1])); tip.replaceChildren(el('strong', '', say(p[1], s)), el('span', '', label(p[2], s.every))); tip.hidden = false; const w = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(W - w, px - w / 2)) + 'px'; };
        const leave = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); dot.setAttribute('cx', x(x1)); dot.setAttribute('cy', y(last[1])); };
        const near = e => { const v = x0 + (e.clientX - svg.getBoundingClientRect().left - left) / (W - left - right) * (x1 - x0); let l = 0, h = pts.length - 1; while (h - l > 1) { const m = (l + h) >> 1; if (pts[m][0] < v) l = m; else h = m; } point(v - pts[l][0] < pts[h][0] - v ? l : h); };
        svg.addEventListener('pointermove', near); svg.addEventListener('pointerdown', near); svg.addEventListener('pointerleave', leave); svg.addEventListener('blur', leave);
        svg.addEventListener('keydown', e => { const k = {ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: pts.length - 1}[e.key]; if (k == null) return; e.preventDefault(); point(k); });
        plot.replaceChildren(svg, tip);
      }
    }
  }
  const tabs = document.querySelector('.md-nav'), here = tabs?.querySelector('[aria-current]');
  if (here) tabs.scrollLeft = here.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - here.offsetWidth) / 2;
  ({help, topics, 'submit-a-tip': tip, events, graphics, 'chart-of-the-week': chartOfTheWeek})[page]?.();
})();
