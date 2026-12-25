/* FYNX Institutional Research pages: chart read-outs, sortable tables, dashboard refresh, archive filter, follow and the
 * research assistant. Pages are complete without this file; it adds interaction and newer data. */
(() => {
  'use strict';
  if (window.FynxResearch) return;
  const doc = document, NOTE = doc.currentScript?.dataset.note || '/assets/js/institutional/my-note.js', $ = (s, r = doc) => r.querySelector(s), $$ = (s, r = doc) => [...r.querySelectorAll(s)];
  const el = (tag, text, cls) => { const n = doc.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const LIVE = 'https://raw.githubusercontent.com/EA-LA/FYNX-web/institutional-data/', local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const store = {get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* Private browsing keeps nothing. */ } }};
  const day = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'}), full = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
  const month = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', year: 'numeric', timeZone: 'UTC'});
  const clock = t => new Date(t).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York'}) + ' ET', stamp = t => new Date(t).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York'}) + ', ' + clock(t);

  /* Charts: pointer, touch and arrow keys read the nearest point. */
  function charts(root = doc) {
    for (const fig of $$('[data-ir-chart]:not([data-on])', root)) {
      fig.dataset.on = ''; let d; try { d = JSON.parse(fig.dataset.irChart); } catch { continue; }
      const box = $('.ir-plot', fig), svg = $('svg', box), tip = $('.ir-tip', box), cross = $('.ir-cross', svg), dot = $('.ir-dot', svg), n = d.p.length; let at = n - 1; svg.tabIndex = 0;
      const fmt = v => v.toLocaleString('en-US', {minimumFractionDigits: d.d ?? 2, maximumFractionDigits: d.d ?? 2}) + (d.u ?? '');
      const show = i => { at = Math.max(0, Math.min(n - 1, i)); const p = d.p[at], x = d.x0 + at / (n - 1) * (d.x1 - d.x0); cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.removeAttribute('hidden'); cross.style.display = ''; tip.hidden = false;
        if (d.t === 'line') { const y = d.top + (d.y1 - p[1]) / (d.y1 - d.y0) * (d.bottom - d.top); dot.setAttribute('cx', x); dot.setAttribute('cy', y); dot.removeAttribute('hidden'); dot.style.display = ''; tip.textContent = `${d.mo ? month(p[0]) : full(p[0])}: ${fmt(p[1])}`; } else tip.textContent = `${p[0]}: ${d.names[0]} ${p[1].toFixed(2)}%${p[2] == null ? '' : `, ${d.names[1].toLowerCase()} ${p[2].toFixed(2)}%`}`;
        const w = box.clientWidth, half = tip.offsetWidth / 2; tip.style.left = Math.max(half, Math.min(w - half, x / d.w * w)) + 'px'; };
      const hide = () => { tip.hidden = true; cross.style.display = 'none'; if (dot) dot.style.display = 'none'; }, from = e => { const r = svg.getBoundingClientRect(); show(Math.round(((e.clientX - r.left) / r.width * d.w - d.x0) / (d.x1 - d.x0) * (n - 1))); };
      hide(); svg.addEventListener('pointermove', from); svg.addEventListener('pointerdown', from); svg.addEventListener('pointerleave', hide); svg.addEventListener('blur', hide); svg.addEventListener('focus', () => show(at));
      svg.addEventListener('keydown', e => { const s = {ArrowLeft: -1, ArrowRight: 1, PageUp: -10, PageDown: 10}[e.key]; if (s) { e.preventDefault(); show(at + s); } });
    }
  }
  /* Tables: a heading button sorts by the recorded value, then restores the original order. */
  function tables(root = doc) {
    for (const table of $$('table[data-ir-sort]:not([data-on])', root)) {
      table.dataset.on = ''; const body = table.tBodies[0], rows = [...body.rows]; if (rows.length < 4) continue;
      [...table.tHead.rows[0].cells].forEach((th, i) => {
        const key = r => { const c = r.cells[i]; return i === 0 || c.dataset.words !== undefined ? c.textContent.trim().toLowerCase() : c.dataset.v !== undefined ? Number(c.dataset.v) : parseFloat(c.textContent.replace(/[−]/g, '-').replace(/[^\d.-]/g, '')); };
        const b = el('button', th.textContent); b.type = 'button'; th.replaceChildren(b);
        b.addEventListener('click', () => { const was = th.getAttribute('aria-sort'), next = !was ? (i ? 'descending' : 'ascending') : was === (i ? 'descending' : 'ascending') ? (i ? 'ascending' : 'descending') : null; for (const o of table.tHead.rows[0].cells) o.removeAttribute('aria-sort'); if (!next) { body.append(...rows); return; } th.setAttribute('aria-sort', next); const s = next === 'ascending' ? 1 : -1;
          body.append(...[...rows].sort((a, z) => { const x = key(a), y = key(z), ex = x !== x || x === '—', ey = y !== y || y === '—'; return ex || ey ? ex - ey : x < y ? -s : x > y ? s : 0; })); });
      });
    }
  }

  /* Follow: which publications a reader wants to hear about on FYNX. Email and browser alerts are chosen in My Note. */
  const FOLLOW = 'fynx.research.follow.v1', SEEN = 'fynx.research.seen.v1', followed = () => store.get(FOLLOW, []);
  for (const b of $$('[data-ir-follow]')) { const id = b.dataset.irFollow, paint = () => { const on = followed().includes(id); b.setAttribute('aria-pressed', on); b.textContent = on ? 'Following' : 'Follow'; }; paint(); b.addEventListener('click', () => { const set = new Set(followed()); set.has(id) ? set.delete(id) : set.add(id); store.set(FOLLOW, [...set]); paint(); }); }
  const article = $('[data-research-id]'); if (article && window.FynxConsent?.allows('personalization')) { // Optional storage (consent.js).
    const seen = store.get(SEEN, []); store.set(SEEN, [...new Set([article.dataset.researchId, ...seen])].slice(0, 200)); }
  const getIndex = (() => { let p; return () => p ||= fetch('/research/data/index.json', {credentials: 'omit', signal: AbortSignal.timeout?.(9000)}).then(r => r.ok ? r.json() : Promise.reject()).catch(() => { p = null; return null; }); })();
  const NAMES = {'morning-note': 'Morning Note', 'midday-brief': 'Midday Market Brief', 'closing-note': 'Closing Note', 'weekly-outlook': 'Weekly Global Outlook', 'monthly-strategy': 'Monthly Global Strategy', 'special-reports': 'Special Research Reports'};
  function item(r, why) { const li = el('li', null, 'ir-item'), a = el('a'), m = el('small', `${NAMES[r.product]} · ${full(r.date)}${r.open ? ' · Free in full' : ''}${r.corrections ? ' · Corrected' : ''}${why ? ' · ' + why : ''}`); a.href = '/research/' + r.id; a.append(m, el('b', r.headline), el('span', r.summary)); li.append(a); return li; }

  /* Archive search */
  const form = $('[data-ir-archive]');
  if (form) {
    const list = $('[data-ir-results]'), count = $('[data-ir-count]'), none = $('[data-ir-none]'), f = form.elements, q0 = new URLSearchParams(location.search); for (const k of ['q', 'product', 'from', 'to']) if (q0.has(k)) f[k].value = q0.get(k);
    const words = r => [r.headline, r.summary, ...r.points, NAMES[r.product], ...r.symbols, ...r.sectors, ...r.topics, ...(r.events || [])].join(' ').toLowerCase();
    const run = async (push = true) => { const data = await getIndex(); if (!data) { count.textContent = 'Search could not load. The latest reports are listed below. Reload to try again.'; return; } const q = f.q.value.trim().toLowerCase().split(/\s+/).filter(Boolean), hits = data.reports.filter(r => r.status === 'published' && (!f.product.value || r.product === f.product.value) && (!f.from.value || r.date >= f.from.value) && (!f.to.value || r.date <= f.to.value) && (!q.length || q.every(w => words(r).includes(w))));
      list.replaceChildren(...hits.slice(0, 300).map(r => item(r))); none.hidden = hits.length > 0; count.textContent = `${hits.length} ${hits.length === 1 ? 'report' : 'reports'}`; if (push) { const p = new URLSearchParams(); for (const k of ['q', 'product', 'from', 'to']) if (f[k].value) p.set(k, f[k].value); history.replaceState(null, '', location.pathname + (p.size ? '?' + p : '')); } };
    let wait; form.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(run, 160); }); form.addEventListener('submit', e => { e.preventDefault(); run(); }); form.addEventListener('reset', () => setTimeout(run)); if ([...q0.keys()].length) run(false);
  }

  /* Dashboard */
  const seed = $('#ir-live');
  if (seed) {
    let live = JSON.parse(seed.textContent); const period = {sectors: 'd', cross: 'd'};
    const val = (v, k) => v == null ? '—' : (Math.abs(v) < (k === 'yield' ? .5 : .005) ? '' : v > 0 ? '+' : '−') + (k === 'yield' ? Math.abs(v).toFixed(0) + ' bp' : k === 'points' ? Math.abs(v).toFixed(1) : Math.abs(v).toFixed(2) + '%'), dir = v => v > 0 ? 'ir-up' : v < 0 ? 'ir-down' : '';
    const price = r => { const fx = /^FX/.test(r.g) && r.p < 20, d = fx ? 4 : r.p >= 10000 ? 0 : 2; return r.k === 'yield' ? r.p.toFixed(2) + '%' : r.p.toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d}); };
    const step = (v, s) => Math.abs(v) < .05 ? 'z' : (v > 0 ? 'u' : 'd') + Math.min(3, Math.ceil(Math.abs(v) / s * 3));
    const sectors = () => { const k = period.sectors, rows = live.sectors.filter(x => x[k] != null).sort((a, b) => b[k] - a[k]), s = Math.max(1, ...rows.map(x => Math.abs(x[k]))); $('[data-ir-sectors]').replaceChildren(...rows.map(x => { const li = el('li', null, 'ir-h-' + step(x[k], s)); li.append(el('span', x.n), el('b', val(x[k])), el('small', x.state)); return li; })); };
    const cross = () => { const k = period.cross, rows = live.cross.filter(x => x[k] != null), m = Math.max(.5, ...rows.map(x => Math.abs(x[k]))); $('[data-ir-cross]').replaceChildren(...rows.map(x => { const li = el('li'), i = el('i', null, x[k] >= 0 ? 'u' : 'd'); i.style.setProperty('--w', (Math.abs(x[k]) / m * 50).toFixed(1) + '%'); const nm = el('span', x.n); if (k === 'd' && x.since) nm.append(el('small', 'since ' + day(x.since))); li.append(nm, i, el('b', val(x[k], x.k), dir(x[k]))); return li; })); };
    const markets = () => { for (const panel of $$('[data-ir-market]')) { const rows = live.markets[panel.dataset.irMarket], body = $('tbody', panel); if (!rows?.length || !body) continue; const table = $('table', panel); for (const c of table.tHead.rows[0].cells) { const b = $('button', c); if (b) c.replaceChildren(b.textContent); c.removeAttribute('aria-sort'); } delete table.dataset.on;
      body.replaceChildren(...rows.map(r => { const tr = el('tr'), th = el('th', r.n); th.scope = 'row'; if (r.since) th.append(el('small', '1 day is since ' + day(r.since))); if (r.stale) th.append(el('small', 'Out of date')); const p = el('td', price(r)); p.dataset.v = r.p; tr.append(th, p, ...['d', 'w', 'm', 'y'].map(k => { const c = el('td', val(r[k], r.k), dir(r[k])); if (r[k] != null) c.dataset.v = r[k]; return c; })); return tr; })); } tables(); };
    const rest = () => { const s = live.sentiment, host = $('[data-ir-sentiment]'), g = $('.ir-gauge', host); if (s && g) { $('.ir-score b', host).textContent = s.score; $('.ir-score span', host).firstChild.textContent = s.label; g.setAttribute('aria-label', s.score + ' out of 100'); $('i', g).style.left = s.score + '%'; $('.ir-note', host).textContent = `A week ago ${s.week}. A month ago ${s.month}. As of ${day(s.asOf)}.`; }
      const r = live.regime, h = $('[data-ir-regime]'); if (r && $('.ir-regime', h)) { $('.ir-regime', h).textContent = r.label; const dd = $$('dd', h); if (dd[0]) dd[0].textContent = r.score + ' of 4'; if (dd[1]) dd[1].textContent = r.vix.toFixed(2); if (dd[2] && r.breadth != null) dd[2].textContent = r.breadth.toFixed(0) + '%'; if (dd[3] && live.breadth) dd[3].textContent = `${live.breadth.up} of ${live.breadth.of}`; }
      $('[data-ir-catalysts]').replaceChildren(...(live.catalysts.length ? live.catalysts.filter(e => (e.t || Date.parse(e.day + 'T23:59:00Z') + 5 * 36e5) > Date.now()).slice(0, 9).map(e => { const li = el('li'), t = el('time', day(e.day)), s2 = el('span', e.title); t.dateTime = e.day; if (e.t) t.append(el('small', clock(e.t))); s2.append(el('small', e.kind + (e.forecast ? '. Forecast ' + e.forecast : ''))); li.append(t, s2); return li; }) : [el('li', 'No tracked event in the next three weeks.')])); };
    const asof = $('[data-ir-asof]'), age = () => { const h = (Date.now() - Date.parse(live.collectedAt)) / 36e5, t = el('time', stamp(live.collectedAt)); t.dateTime = live.collectedAt; asof.replaceChildren(h > 30 ? 'Not updated recently. Prices are from ' : 'Delayed prices, collected ', t); };
    for (const seg of $$('[data-ir-period]')) seg.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; period[seg.dataset.irPeriod] = b.dataset.k; for (const x of $$('button', seg)) x.setAttribute('aria-pressed', x === b); ({sectors, cross})[seg.dataset.irPeriod](); });
    const tabs = $$('[role=tab]'), pick = t => { for (const x of tabs) { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; doc.getElementById(x.getAttribute('aria-controls')).hidden = !on; } };
    tabs.forEach((t, i) => { t.addEventListener('click', () => pick(t)); t.addEventListener('keydown', e => { const n = {ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1}[e.key]; if (n === undefined) return; e.preventDefault(); const x = tabs[(n + tabs.length) % tabs.length]; pick(x); x.focus(); }); });
    age(); const past = $$('[data-ir-schedule] li').filter(li => Date.parse($('time', li).dateTime) < Date.now() - 36e5); past.forEach(li => { li.hidden = true; });
    fetch((local ? '/research/data/' : LIVE) + (local ? 'live.json' : 'dashboard.json') + '?t=' + Math.floor(Date.now() / 3e5), {credentials: 'omit', signal: AbortSignal.timeout?.(9000)}).then(r => r.ok ? r.json() : null).then(d => { if (d?.version === 1 && d.markets && Date.parse(d.generatedAt) > Date.parse(live.generatedAt)) { live = d; markets(); sectors(); cross(); rest(); age(); } }).catch(() => { /* The published snapshot stays, with its own time. */ });
    getIndex().then(d => { if (!d) return; const prefs = store.get('fynx.research.prefs.v1', null), seen = new Set(store.get(SEEN, [])), mine = followed(), P = window.FynxPersonalNote, fresh = d.reports.filter(r => mine.includes(r.product) && !seen.has(r.id) && Date.now() - Date.parse(r.publishedAt) < 8 * 864e5), host = $('[data-ir-picks]'), list = prefs && P ? P.recommend(d.reports, {symbols: prefs.symbols || [], sectors: prefs.sectors || [], horizon: prefs.horizon}, 4) : [];
      if (list.length || fresh.length) { const used = new Set(); host.replaceChildren(...[...fresh.slice(0, 3).map(r => [r, 'New in a publication you follow']), ...list.map(x => [x.r, x.why])].filter(([r]) => !used.has(r.id) && used.add(r.id)).slice(0, 5).map(([r, why]) => item(r, why))); host.hidden = false; } });
  }

  /* Report actions */
  $('[data-ir-print]')?.addEventListener('click', () => { $$('details').forEach(d => { d.open = true; }); print(); });
  $('[data-ir-share]')?.addEventListener('click', async e => { const url = location.origin + location.pathname, b = e.currentTarget; try { if (navigator.share) await navigator.share({title: doc.title, url}); else { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; setTimeout(() => { b.textContent = 'Share'; }, 2500); } } catch (error) { if (error?.name !== 'AbortError') { b.textContent = 'Copy failed'; setTimeout(() => { b.textContent = 'Share'; }, 2500); } } });
  if (matchMedia('(max-width:980px)').matches) $$('.ir-toc details').forEach(d => { d.open = false; });

  /* Assistant. It appears once the full report is on the page. */
  const QUESTIONS = {'closing-note': ['Why did the stock market move today?', 'Which sectors are outperforming?', 'What are the biggest market risks?', 'What events should I monitor tomorrow?'], 'morning-note': ['What are today’s biggest market risks?', 'What events should I watch today?', 'Why are Treasury yields moving?', 'How could this affect my portfolio?'], 'midday-brief': ['What changed since the Morning Note?', 'Which sectors are outperforming?', 'What is driving the market?', 'What are the risks this afternoon?']}, COMMON = ['What are the biggest market risks?', 'What is priced in for the Fed?', 'Which sectors are outperforming?', 'How could this affect my portfolio?'];
  const LABELS = {fact: 'Reported', analysis: 'FYNX analysis', scenario: 'Hypothetical'}, SRC = {yahoo: 'Yahoo Finance (delayed)', treasury: 'US Treasury', nyfed: 'New York Fed', bls: 'BLS', fred: 'FRED', cftc: 'CFTC', sec: 'SEC EDGAR', cboe: 'Cboe (delayed)', nasdaq: 'Nasdaq', forexfactory: 'Forex Factory', centralbanks: 'Central bank calendars', bis: 'BIS', nyse: 'NYSE calendar', ecb: 'ECB', mof: 'Japan Ministry of Finance', boe: 'Bank of England', fynx: 'FYNX calculation', 'fynx-news': 'FYNX Intelligence'};
  let personalData = null, profile = null, aiOn = null;
  function lines(list) { const ul = el('ul'); let was = null; for (const l of list) { const li = el('li'); if (l.label !== was) { li.append(el('span', LABELS[l.label], 'ir-tag ir-tag-' + l.label)); was = l.label; } if (l.url) { const a = el('a', l.text); a.href = l.url; li.append(a); } else li.append(l.text); const ids = [...new Set((l.refs || []).map(r => r.src))].filter(Boolean), at = (l.refs || []).map(r => r.at).filter(Boolean).at(-1); if (ids.length) li.append(el('small', ` ${ids.map(i => SRC[i] || i).join(', ')}${at ? ', ' + (String(at).length > 10 ? stamp(at) : ids[0] === 'bls' && at.endsWith('-01') ? month(at) : full(at.length === 7 ? at + '-01' : at)) : ''}`)); ul.append(li); } return ul; }
  async function ask(host, report, q) {
    const A = window.FynxResearchAnswers, out = $('[data-ir-answers]', host), box = el('div', null, 'ir-reply'); box.append(el('h3', q)); out.prepend(box);
    if (/\bmy (portfolio|holdings|positions|stocks|watchlist)\b/i.test(q) || !personalData) await window.FynxResearch.personal?.().then(x => { if (x) ({data: personalData, profile} = x); }).catch(() => {});
    const a = A.answer(q, {report, profile, data: personalData}); if (!a) { box.remove(); return; }
    if (a.lines.length) box.append(lines(a.lines)); if (a.need === 'holdings') { const p = el('p', 'Add your holdings to see how this relates to them. '), l = el('a', 'Open My Note'); l.href = '/research/my-note'; p.append(l); box.append(p); } if (a.note) box.append(el('p', a.note, 'ir-note'));
    const src = el('p', null, 'ir-note'); src.append(`From the ${report.name} for ${full(report.date)}. Prices are delayed.`); box.append(src);
    if (aiOn && a.lines.length && a.topic !== 'advice') { const b = el('button', 'Put this in plain words'); b.type = 'button'; b.className = 'ir-follow'; box.append(b); b.addEventListener('click', async () => { b.disabled = true; b.textContent = 'Writing…'; const facts = [...a.lines.map(l => l.text), ...A.context(report, q)].slice(0, 16);
      try { if (window.FYNXPlan && !await window.FYNXPlan.charge('ai', 'research:' + report.id + ':' + q.slice(0, 80))) { b.remove(); return; } const r = await fetch(aiOn, {method: 'POST', credentials: 'omit', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({mode: 'research', question: q.slice(0, 400), context: {facts}}), signal: AbortSignal.timeout?.(25000)}), d = await r.json(); if (!r.ok || !d.text) throw Error(); if (!A.checked(d.text, facts)) { b.replaceWith(el('p', 'The AI wording added a figure that is not in the report, so it is not shown.', 'ir-note')); return; } const p = el('div'); p.append(el('span', 'AI wording', 'ir-tag'), ...d.text.replace(/\*\*/g, '').replace(/ ?\[\d+\]/g, '').split(/\n+/).filter(Boolean).map(t => el('p', t.replace(/^- /, '')))); b.replaceWith(p, el('p', 'Reworded by an AI model. Every number was checked against the report.', 'ir-note')); } catch { b.replaceWith(el('p', 'AI wording is not available right now. The answer above is complete.', 'ir-note')); } }); }
  }
  async function assistant() {
    const data = $('#ir-report'), host = $('[data-ir-ask]'); if (!host) return; if (!data) { host.hidden = true; host.replaceChildren(); return; } if (!host.hidden) return;
    const report = JSON.parse(data.textContent); host.hidden = false; const h = el('h2', 'Ask about this report'), p = el('p', 'Answers use only this report and your saved assets. Each one shows its source.'), chips = el('div', null, 'ir-chips'), f = el('form'), input = el('input'), b = el('button', 'Ask', 'ir-btn'), out = el('div'); h.id = 'ask-h'; input.type = 'text'; input.maxLength = 300; input.setAttribute('aria-label', 'Your question'); input.placeholder = 'Ask about a market, sector or company'; b.type = 'submit'; out.dataset.irAnswers = ''; out.setAttribute('aria-live', 'polite');
    for (const q of QUESTIONS[report.product] || COMMON) { const c = el('button', q); c.type = 'button'; c.addEventListener('click', () => ask(host, report, q)); chips.append(c); } f.append(input, b); f.addEventListener('submit', e => { e.preventDefault(); const q = input.value.trim(); if (q) { ask(host, report, q); input.value = ''; } }); host.append(h, p, chips, f, out);
    for (const u of ['/fn/assistant.js', 'https://fynxfinanceworld.vercel.app/fn/assistant.js']) { try { const r = await fetch(u, {credentials: 'omit', signal: AbortSignal.timeout?.(5000)}), d = /json/.test(r.headers.get('content-type') || '') && await r.json(); if (d) { if (d.enabled && d.research) aiOn = u; break; } } catch { /* Next address. */ } }
  }
  function ready() { charts(); tables(); assistant(); $$('[data-ir-preview]').forEach(p => { p.hidden = !!$('#ir-report') && !$('.ir-open'); }); }
  doc.addEventListener('fynx:reading-ready', ready); window.addEventListener('pagehide', () => { const h = $('[data-ir-ask]'); if (h && !$('.ir-open')) { h.hidden = true; h.replaceChildren(); } });
  window.FynxResearch = {charts, tables, lines, store, item, getIndex, LIVE, local, full, stamp, FOLLOW, SRC};
  ready();
  // Personal data loads only when a member asks about their own assets.
  window.FynxResearch.personal = () => import(NOTE).then(m => m.personal());
})();
