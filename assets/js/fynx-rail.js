/* FYNX side rail: live panels that fill the right-hand column of the Newsroom and the Calendar so the page
 * never ends in empty space. Every panel uses data FYNX already publishes and links only to FYNX pages:
 *   snapshot  – delayed market snapshot (terminal-data/pulse.json, the same file as the top market strip)
 *   releases  – next high/medium-impact releases (FynxCalendar.load, the same feed as the Economic Calendar)
 *   week      – high-impact releases per day this week (same calendar feed)
 *   sessions  – which global trading sessions are open now, worked out from each city's local clock
 *   trending  – most-mentioned topics in the headlines loaded on this page (Newsroom only)
 *   headlines – latest macro headlines, opened as FYNX briefs (FYNXMarketIntelligenceData)
 *   tv        – newest FYNX TV videos, played in FYNX's own player (FynxTV)
 * Mount: <div data-fynx-rail="snapshot releases tv"></div>, or FynxRail.mount(host, ['snapshot', ...]).
 * A panel whose data has not arrived yet shows a quiet loading state and fills itself in when it does. */
(function () {
  'use strict';
  if (window.FynxRail) return;
  const PULSE = 'https://raw.githubusercontent.com/EA-LA/FYNX-web/terminal-data/pulse.json';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const num = v => typeof v === 'number' && isFinite(v);
  const CCY = {USD: 'US', EUR: 'Euro area', GBP: 'UK', JPY: 'Japan', CNY: 'China', AUD: 'Australia', NZD: 'New Zealand', CAD: 'Canada', CHF: 'Switzerland', All: 'Global'};

  function panel(title, body, extra) {
    return '<section class="fr-panel"' + (extra || '') + '><h3 class="fr-title">' + esc(title) + '</h3>' + body + '</section>';
  }
  const waiting = text => '<p class="fr-wait">' + esc(text) + '</p>';
  function until(ms) {
    const m = Math.max(0, Math.round(ms / 60000));
    if (m < 1) return 'now';
    if (m < 60) return 'in ' + m + 'm';
    const h = Math.floor(m / 60);
    return h < 24 ? 'in ' + h + 'h ' + (m % 60) + 'm' : 'in ' + Math.floor(h / 24) + 'd ' + (h % 24) + 'h';
  }
  const dur = ms => until(ms).replace(/^in /, '');

  /* ---- Market snapshot ---- */
  let pulse = null, pulseAt = 0, pulseLoad = null;
  function loadPulse() {
    if (pulse && Date.now() - pulseAt < 5 * 60000) return Promise.resolve(pulse);
    if (pulseLoad) return pulseLoad;
    pulseLoad = fetch(PULSE + '?t=' + Math.floor(Date.now() / 300000), {cache: 'no-store'}).then(r => r.ok ? r.json() : null).then(d => {
      if (d && Array.isArray(d.items)) { pulse = d; pulseAt = Date.now(); }
      return pulse;
    }).catch(() => pulse).finally(() => { pulseLoad = null; });
    return pulseLoad;
  }
  function fmt(sym, v) {
    const d = /=X$/.test(sym) ? (v < 20 ? 4 : 2) : v >= 1000 ? 0 : 2;
    return v.toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d}) + (sym === '^TNX' ? '%' : '');
  }
  function spark(values, up) {
    if (!Array.isArray(values) || values.length < 2 || values.length > 365 || !values.every(num)) return '';
    const min = Math.min(...values), span = Math.max(...values) - min || 1, n = values.length - 1;
    const pts = values.map((v, i) => (i / n * 48).toFixed(1) + ',' + (16 - (v - min) / span * 14).toFixed(1)).join(' ');
    return '<svg class="fr-spark" viewBox="0 0 48 18" preserveAspectRatio="none" aria-hidden="true"><polyline points="' + pts + '" class="' + (up ? 'fr-up' : 'fr-down') + '"/></svg>';
  }
  function snapshot() {
    const items = (pulse?.items || []).filter(i => i && num(i.price) && typeof i.symbol === 'string' && typeof i.label === 'string').slice(0, 8);
    if (!items.length) return panel('Market snapshot', waiting('Loading the latest market snapshot…'));
    const at = Date.parse(pulse.generatedAt);
    const rows = items.map(i => {
      const ch = i.changePercent, cls = num(ch) ? (ch >= 0 ? 'fr-pos' : 'fr-neg') : '';
      const s = Array.isArray(i.spark) ? i.spark : [];
      return '<a class="fr-row fr-quote" href="/terminal?sym=' + encodeURIComponent(i.symbol) + '"><span class="fr-name">' + esc(i.label) + '</span>'
        + spark(s, s.length > 1 ? s[s.length - 1] >= s[0] : (ch || 0) >= 0)
        + '<span class="fr-px">' + esc(fmt(i.symbol, i.price)) + '</span><span class="fr-ch ' + cls + '">' + (num(ch) ? (ch >= 0 ? '+' : '') + ch.toFixed(2) + '%' : '—') + '</span></a>';
    }).join('');
    return panel('Market snapshot', rows + '<p class="fr-note">Delayed quotes' + (Number.isFinite(at) ? ' · ' + esc(new Date(at).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})) : '') + ' · 30-day trend. Open any market in FYNX Terminal.</p>');
  }

  /* ---- Economic calendar ---- */
  let cal = null, calLoad = null;
  function loadCal() {
    if (!window.FynxCalendar?.load) return Promise.resolve(null);
    if (calLoad) return calLoad;
    calLoad = window.FynxCalendar.load().then(d => { if (d && Array.isArray(d.list)) cal = d; return cal; }).catch(() => cal).finally(() => { calLoad = null; });
    return calLoad;
  }
  function eventHref(e) {
    const id = /^[a-f0-9]{64}$/.test(String(e.stableEventID || '')) ? e.stableEventID : '';
    return '/tools/economic-calendar' + (id ? '?event=' + id : '');
  }
  function releases() {
    if (!cal) return panel('Next key releases', waiting('Loading the economic calendar…'));
    const now = Date.now();
    const next = cal.list.filter(e => e.currency !== 'All' && ['high', 'medium'].includes(e.impact) && Date.parse(e.time) > now).slice(0, 6);
    if (!next.length) return panel('Next key releases', '<p class="fr-wait">The rest of this week’s high-impact releases are out. Next week’s schedule appears here as soon as it is published.</p><a class="fr-link" href="/calendar">Open the economic calendar →</a>');
    const rows = next.map(e => '<a class="fr-row fr-event' + (e.impact === 'high' ? ' is-high' : '') + '" href="' + esc(eventHref(e)) + '">'
      + '<span class="fr-when">' + esc(until(Date.parse(e.time) - now)) + '<small>' + esc(new Date(e.time).toLocaleString([], {weekday: 'short', hour: 'numeric', minute: '2-digit'})) + '</small></span>'
      + '<span class="fr-what"><b>' + esc(e.currency) + '</b> ' + esc(e.title) + (e.forecast ? '<small>Forecast ' + esc(e.forecast) + (e.previous ? ' · Previous ' + esc(e.previous) : '') + '</small>' : e.previous ? '<small>Previous ' + esc(e.previous) + '</small>' : '') + '</span></a>').join('');
    return panel('Next key releases', rows + '<a class="fr-link" href="/calendar">Full economic calendar →</a>');
  }
  function week() {
    if (!cal) return panel('This week at a glance', waiting('Loading the economic calendar…'));
    // On a weekend the useful week is the one ahead, not the one that just ended.
    const now = new Date(), start = new Date(now); start.setHours(0, 0, 0, 0);
    const weekend = start.getDay() === 6 || start.getDay() === 0;
    if (weekend) start.setDate(start.getDate() + (start.getDay() === 6 ? 2 : 1));
    else start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const days = Array.from({length: 5}, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
    const counts = days.map(d => {
      const end = d.getTime() + 864e5;
      const list = cal.list.filter(e => e.impact === 'high' && e.currency !== 'All' && Date.parse(e.time) >= d.getTime() && Date.parse(e.time) < end);
      return {d, n: list.length, top: list.map(e => e.currency).filter((c, i, a) => a.indexOf(c) === i).slice(0, 3)};
    });
    const max = Math.max(1, ...counts.map(c => c.n)), today = now.toDateString();
    const bars = counts.map(c => '<div class="fr-day' + (c.d.toDateString() === today ? ' is-today' : '') + '"><span class="fr-day-n">' + c.n + '</span><span class="fr-bar"><i style="height:' + Math.round(c.n / max * 100) + '%"></i></span><span class="fr-day-l">' + esc(c.d.toLocaleDateString([], {weekday: 'short'})) + '</span><small>' + esc(c.top.join(' ')) + '</small></div>').join('');
    const total = counts.reduce((a, c) => a + c.n, 0);
    return panel(weekend ? 'Next week at a glance' : 'This week at a glance', '<div class="fr-week" role="img" aria-label="' + esc(total + ' high-impact releases ' + (weekend ? 'next week' : 'this week') + ': ' + counts.map(c => c.d.toLocaleDateString([], {weekday: 'long'}) + ' ' + c.n).join(', ')) + '">' + bars + '</div><p class="fr-note">High-impact releases per day, with the currencies they move.</p>');
  }

  /* ---- Trading sessions (computed locally; no network) ---- */
  const SESSIONS = [['Sydney', 'Australia/Sydney', 7, 16], ['Tokyo', 'Asia/Tokyo', 9, 18], ['London', 'Europe/London', 8, 17], ['New York', 'America/New_York', 8, 17]];
  const fmts = {};
  function local(zone, t) {
    const f = fmts[zone] || (fmts[zone] = new Intl.DateTimeFormat('en-US', {timeZone: zone, weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23'}));
    const p = Object.fromEntries(f.formatToParts(new Date(t)).map(x => [x.type, x.value]));
    return {day: p.weekday, mins: Number(p.hour) * 60 + Number(p.minute)};
  }
  const isOpen = (s, t) => { const l = local(s[1], t); return !['Sat', 'Sun'].includes(l.day) && l.mins >= s[2] * 60 && l.mins < s[3] * 60; };
  function nextChange(s, t, open) {
    // Step in 5-minute increments (up to 4 days) to the next open/close boundary of this city's session.
    const start = Math.ceil(t / 300000) * 300000;
    for (let x = start; x < t + 4 * 864e5; x += 300000) if (isOpen(s, x) !== open) return x;
    return null;
  }
  function sessions() {
    const t = Date.now();
    const rows = SESSIONS.map(s => {
      const open = isOpen(s, t), change = nextChange(s, t, open), l = local(s[1], t);
      const clock = String(Math.floor(l.mins / 60)).padStart(2, '0') + ':' + String(l.mins % 60).padStart(2, '0');
      return '<div class="fr-row fr-session' + (open ? ' is-open' : '') + '"><span class="fr-dot" aria-hidden="true"></span><span class="fr-name">' + esc(s[0]) + '<small>' + esc(clock) + ' local</small></span><span class="fr-state">' + (open ? 'Open' : 'Closed') + (change ? '<small>' + (open ? 'closes in ' : 'opens in ') + esc(dur(change - t)) + '</small>' : '') + '</span></div>';
    }).join('');
    const overlap = isOpen(SESSIONS[2], t) && isOpen(SESSIONS[3], t);
    return panel('Trading sessions now', rows + '<p class="fr-note">' + (overlap ? 'London and New York overlap now: usually the most active hours for USD, EUR and GBP pairs.' : 'Forex trades around the clock on weekdays; activity is highest when two sessions overlap.') + '</p><a class="fr-link" href="/tools/market-hours">Market hours →</a>');
  }

  /* ---- Headlines ---- */
  let heads = {}, headLoad = {};
  const D = () => window.FYNXMarketIntelligenceData;
  function loadHeads(category) {
    const d = D(); if (!d) return Promise.resolve(null);
    const cached = d.getCachedHeadlines?.(category, {edition: window.FynxEdition?.get?.() || 'us'});
    if (cached?.items?.length && !heads[category]) heads[category] = cached.items;
    if (headLoad[category]) return headLoad[category];
    headLoad[category] = Promise.resolve(d.loadHeadlines(category, {edition: window.FynxEdition?.get?.() || 'us', timeoutMs: 8000})).then(r => { if (r?.items?.length) heads[category] = r.items; return heads[category]; }).catch(() => heads[category]).finally(() => { headLoad[category] = null; });
    return headLoad[category];
  }
  const fresh = items => (items || []).filter(i => i && i.title && i.kind !== 'official-release');
  const href = item => window.FYNXNewsReaderData?.href?.(item) || '/news#headlines';
  function headlines(m) {
    const items = fresh(heads.macro || heads.all).slice(0, 5 + Math.min(7, m?.extra || 0));
    if (!items.length) return panel('Macro headlines', waiting('Loading the latest macro coverage…'));
    return panel('Macro headlines', items.map(i => '<a class="fr-row fr-head" href="' + esc(href(i)) + '"><span>' + esc(i.title) + '<small>' + esc(i.source || '') + (Number.isFinite(Date.parse(i.publishedAt)) ? ' · ' + esc(new Date(i.publishedAt).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})) : '') + '</small></span></a>').join('') + '<a class="fr-link" href="/news">All headlines →</a>');
  }
  const TOPICS = [['Fed & rates', /\b(fed|fomc|powell|rate cuts?|rate hikes?|interest rates?|treasur(y|ies)|yields?)\b/i], ['Jobs', /\b(jobs?|payrolls?|unemployment|labor market|hiring)\b/i], ['Inflation', /\b(inflation|cpi|pce|prices)\b/i],
    ['AI & chips', /\b(ai|nvidia|chips?|semiconductor\w*|openai|tsmc|data cent(er|re)s?)\b/i], ['Bitcoin & crypto', /\b(bitcoin|crypto\w*|ether(eum)?|stablecoins?|btc)\b/i], ['Oil & energy', /\b(oil|crude|opec|brent|natural gas|energy)\b/i],
    ['Gold', /\b(gold|silver|precious metals?)\b/i], ['Tariffs & trade', /\b(tariffs?|trade war|trade deal|exports?|imports?)\b/i], ['Earnings', /\b(earnings|revenue|profit|guidance|quarterly results?)\b/i],
    ['China', /\b(china|chinese|beijing|yuan)\b/i], ['Dollar & FX', /\b(dollar|euro|yen|sterling|currenc\w+|forex)\b/i], ['Stocks', /\b(stocks?|s&p|nasdaq|dow|equit\w+|wall street)\b/i], ['Geopolitics', /\b(war|nato|russia|ukraine|middle east|iran|israel|sanctions?)\b/i]];
  function trending() {
    const items = fresh(heads.all);
    if (!items.length) return panel('Trending in the briefing', waiting('Reading today’s headlines…'));
    const ranked = TOPICS.map(([label, re]) => [label, items.filter(i => re.test(i.title)).length, re]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 8);
    if (!ranked.length) return '';
    const max = ranked[0][1];
    return panel('Trending in the briefing', ranked.map(([label, n]) => '<button type="button" class="fr-row fr-topic" data-fr-topic="' + esc(label) + '"><span class="fr-name">' + esc(label) + '</span><span class="fr-meter"><i style="width:' + Math.round(n / max * 100) + '%"></i></span><span class="fr-count">' + n + '</span></button>').join('') + '<p class="fr-note">Share of the latest ' + items.length + ' headlines that mention each topic. Select one to filter the briefing.</p>');
  }

  /* ---- FYNX TV ---- */
  const mins = s => { const n = Number(s); if (!Number.isFinite(n) || n <= 0) return ''; const m = Math.round(n / 60); return m >= 60 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' min' : Math.max(1, m) + ' min'; };
  const videoRow = (x, label) => '<button type="button" class="fr-row fr-video" data-ftv-play="videos:' + esc(x.id) + '"><span class="fr-thumb"><img src="https://i.ytimg.com/vi/' + esc(x.id) + '/mqdefault.jpg" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></span><span>' + (label ? '<em class="fr-tag">' + esc(label) + '</em>' : '') + esc(x.title) + '<small>' + esc(x.show || x.publisher) + (Number.isFinite(Date.parse(x.publishedAt)) ? ' · ' + esc(new Date(x.publishedAt).toLocaleDateString([], {month: 'short', day: 'numeric'})) : '') + (mins(x.duration) ? ' · ' + esc(mins(x.duration)) : '') + '</small></span></button>';
  const shownVideos = new Set();
  function tv(m) {
    const t = window.FynxTV; if (!t) return '';
    const v = t.cached('videos'); t.load('videos');
    const hours = document.querySelector('#calendar-panel-hours.active');
    const list = (v?.items || []).filter(x => !shownVideos.has(x.id)).slice(0, (hours ? 10 : 4) + (m?.extra || 0));
    if (!list.length) return panel('On FYNX TV', waiting('Loading the latest programmes…'));
    return panel('On FYNX TV', list.map(x => videoRow(x)).join('') + '<a class="fr-link" href="/news#watch-listen">More videos, live coverage and podcasts →</a>');
  }
  /* ---- Coverage matched to this week's calendar ---- */
  const THEMES = [
    ['Fed', /\b(fomc|fed(?:eral reserve)?|powell|fed chair|fed funds)\b/i, /\b(fed|fomc|powell|federal reserve|rate (?:cut|hike|decision))\b/i, '/learn/lessons/economy/policy-cycle-mapping', 'Map the central bank policy cycle'],
    ['ECB', /\b(ecb|lagarde|main refinancing|deposit facility)\b/i, /\b(ecb|lagarde|european central bank|euro ?zone rates?)\b/i, '/learn/lessons/bonds/rates-cross-asset-impact', 'How rate decisions move other markets'],
    ['BoE', /\b(boe|bank of england|bailey|mpc|official bank rate)\b/i, /\b(bank of england|boe|bailey)\b/i, '/learn/lessons/bonds/rates-cross-asset-impact', 'How rate decisions move other markets'],
    ['BoJ', /\b(boj|bank of japan|ueda)\b/i, /\b(bank of japan|boj|ueda|yen)\b/i, '/learn/lessons/bonds/yield-curve-signals', 'Reading yield-curve signals'],
    ['Inflation', /\b(cpi|pce|ppi|inflation|price index)\b/i, /\b(inflation|cpi|pce|prices?)\b/i, '/learn/lessons/bonds/trading-around-inflation-data', 'Trading around inflation data'],
    ['Jobs', /\b(payrolls?|nfp|employment|unemployment|jobless|jolts|labou?r)\b/i, /\b(jobs?|payrolls?|unemployment|labou?r market|hiring)\b/i, '/learn/lessons/economy/how-markets-react-to-data-surprises', 'How markets react to data surprises'],
    ['Growth', /\b(gdp|retail sales|pmi|ism|industrial production|consumer confidence|sentiment)\b/i, /\b(gdp|economy|recession|growth|consumer|retail|spending)\b/i, '/learn/lessons/economy/macro-dashboard-for-traders', 'Build a macro dashboard'],
    ['Housing', /\b(home sales|housing starts|building permits|pending home|case-shiller|house price)\b/i, /\b(housing|home sales|mortgage|real estate)\b/i, '/news/housing-market', 'Housing market coverage']
  ];
  function weekThemes() {
    if (!cal) return [];
    const now = Date.now(), soon = now + 8 * 864e5;
    const events = cal.list.filter(e => e && typeof e.title === 'string' && ['high', 'medium'].includes(e.impact) && Date.parse(e.time) > now - 864e5 && Date.parse(e.time) < soon);
    return THEMES.map(([label, eventRe, videoRe, link, linkText]) => {
      const hits = events.filter(e => eventRe.test(e.title));
      return hits.length ? {label, videoRe, link, linkText, first: hits.sort((a, b) => Date.parse(a.time) - Date.parse(b.time))[0], count: hits.length} : null;
    }).filter(Boolean);
  }
  function eventtv(m) {
    const t = window.FynxTV; if (!t) return '';
    const v = t.cached('videos'); t.load('videos');
    const themes = weekThemes();
    if (!cal) return panel('Coverage for this week’s events', waiting('Matching programmes to the calendar…'));
    if (!themes.length) return '';
    const picked = [], used = new Set();
    // Up to two programmes per theme, newest first, never repeating a video shown in "On FYNX TV".
    for (const th of themes) for (const x of (v?.items || []).filter(x => th.videoRe.test(x.title || '') && !used.has(x.id) && !shownVideos.has(x.id)).slice(0, 2)) { picked.push([x, th.label]); used.add(x.id); }
    const list = picked.slice(0, 6 + (m?.extra || 0));
    list.forEach(([x]) => shownVideos.add(x.id));
    const events = themes.slice(0, 4).map(th => '<a class="fr-row fr-event" href="' + esc(eventHref(th.first)) + '"><span class="fr-what"><b>' + esc(th.label) + '</b> ' + esc(th.first.title) + '<small>' + esc(new Date(th.first.time).toLocaleString([], {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'})) + (th.count > 1 ? ' · ' + th.count + ' related releases this week' : '') + '</small></span></a>').join('');
    return panel('Coverage for this week’s events', events + (list.length ? list.map(([x, label]) => videoRow(x, label)).join('') : '<p class="fr-wait">No recent programme matches these releases yet.</p>'));
  }
  /* ---- Central bank decisions ahead (official calendars) ---- */
  let banks = null, bankLoad = null;
  function loadBanks() {
    if (banks || bankLoad) return bankLoad || Promise.resolve(banks);
    bankLoad = fetch('/assets/data/macro/central-banks.json', {credentials: 'omit'}).then(r => r.ok ? r.json() : null).then(d => { if (Array.isArray(d?.banks)) banks = d; return banks; }).catch(() => null).finally(() => { bankLoad = null; });
    return bankLoad;
  }
  function policy() {
    if (!banks) return panel('Central bank decisions ahead', waiting('Loading official meeting calendars…'));
    const today = new Date().toISOString().slice(0, 10);
    const next = banks.banks.map(b => ({b, d: (b.decisions || []).find(d => d > today)})).filter(x => x.d).sort((a, b) => a.d.localeCompare(b.d)).slice(0, 6);
    if (!next.length) return '';
    const rows = next.map(({b, d}) => '<a class="fr-row fr-event" href="' + esc(b.calendarURL) + '" target="_blank" rel="noopener noreferrer"><span class="fr-when">' + esc(until(Date.parse(d + 'T12:00:00Z') - Date.now()).replace(/ \d+h$/, '')) + '<small>' + esc(new Date(d + 'T12:00:00Z').toLocaleDateString([], {weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC'})) + '</small></span><span class="fr-what"><b>' + esc(b.short) + '</b> ' + esc(b.name) + '<small>' + esc(b.instrument || 'Policy decision') + (b.time ? ' · ' + esc(b.time) + ' ' + esc((b.timeZone || '').split('/').pop().replace('_', ' ')) : '') + '</small></span></a>').join('');
    return panel('Central bank decisions ahead', rows + '<p class="fr-note">Scheduled dates from each bank’s official calendar' + (banks.verifiedAt ? ', checked ' + esc(new Date(banks.verifiedAt + 'T12:00:00Z').toLocaleDateString([], {month: 'short', day: 'numeric', timeZone: 'UTC'})) : '') + '. Opens the bank’s calendar.</p><a class="fr-link" href="/news#official-sources">Rates, outcomes and targets →</a>');
  }
  /* ---- Explainers matched to the week ---- */
  function explain() {
    const themes = weekThemes();
    const links = (themes.length ? themes : THEMES.slice(4, 7).map(([label, , , link, linkText]) => ({label, link, linkText}))).filter((th, i, a) => a.findIndex(x => x.link === th.link) === i).slice(0, 5);
    const rows = links.map(th => '<a class="fr-row fr-head" href="' + esc(th.link) + '"><span>' + esc(th.linkText) + '<small>' + esc(th.label) + (th.count ? ' · on this week’s calendar' : '') + '</small></span></a>').join('');
    return panel('Understand the releases', rows + '<a class="fr-row fr-head" href="/learn/economy-glossary"><span>Economy glossary<small>Terms used in release headlines</small></span></a><a class="fr-row fr-head" href="/learn/lessons/economy/scenario-planning-before-releases"><span>Plan scenarios before a release<small>Lesson with a worked example</small></span></a>');
  }

  const PANELS = {snapshot, releases, week, sessions, trending, headlines, tv, eventtv, policy, explain};
  const mounts = [];
  function draw(m) {
    shownVideos.clear();
    // Matched coverage claims its videos first, so "On FYNX TV" never repeats them.
    const order = m.kinds.includes('eventtv') ? ['eventtv', ...m.kinds.filter(k => k !== 'eventtv')] : m.kinds;
    const parts = Object.fromEntries(order.map(k => [k, PANELS[k] ? PANELS[k](m) : '']));
    const html = m.kinds.map(k => parts[k]).join('');
    if (html !== m.html) { m.html = html; m.host.innerHTML = html; }
    fit(m);
  }
  /* A rail beside a long main column (the Calendar) adds programmes until it reaches the column's end,
   * instead of leaving empty space below "On FYNX TV". */
  function fit(m) {
    if (!m.column || typeof ResizeObserver !== 'function') return;
    if (!m.watch) {
      m.watch = new ResizeObserver(() => { cancelAnimationFrame(m.frame); m.frame = requestAnimationFrame(() => fit(m)); });
      m.watch.observe(m.column);
    }
    const gap = m.column.getBoundingClientRect().bottom - m.host.getBoundingClientRect().bottom;
    const want = Math.max(0, Math.min(24, (m.extra || 0) + Math.floor(gap / 70)));
    // Only grow while there is something left to show (videos or headlines), and shrink when the column shrinks.
    const have = Math.max((window.FynxTV?.cached('videos')?.items || []).length - 4, Math.min(7, fresh(heads.macro || heads.all).length - 5), 0);
    const capped = Math.min(want, have);
    if (capped !== (m.extra || 0) && Math.abs(gap) > 70) { m.extra = capped; m.html = ''; draw(m); }
  }
  function refresh() {
    if (document.hidden || !mounts.length) return;
    const need = new Set(mounts.flatMap(m => m.kinds));
    const jobs = [];
    if (need.has('snapshot')) jobs.push(loadPulse());
    if (need.has('releases') || need.has('week')) jobs.push(loadCal());
    if (need.has('trending')) jobs.push(loadHeads('all'));
    if (need.has('headlines')) jobs.push(loadHeads('macro'));
    if (need.has('policy')) jobs.push(loadBanks());
    if (need.has('eventtv') || need.has('explain')) jobs.push(loadCal());
    mounts.forEach(draw);
    jobs.forEach(j => j.then(() => mounts.forEach(draw)));
  }
  function mount(host, kinds, column) {
    if (!host || host.dataset.frMounted) return;
    host.dataset.frMounted = '1'; host.classList.add('fr-rail');
    const m = {host, kinds: kinds.filter(k => PANELS[k]), html: '', column: column || null, extra: 0};
    mounts.push(m); draw(m);
    host.addEventListener('click', e => {
      const b = e.target.closest('[data-fr-topic]'); if (!b) return;
      const re = TOPICS.find(x => x[0] === b.dataset.frTopic)?.[1], search = document.querySelector('[data-news-search]');
      if (!search) { location.href = '/news#headlines'; return; }
      // Use the topic's most frequent word in the headlines as the search phrase.
      const hit = fresh(heads.all).map(i => (i.title.match(re) || [])[0]).filter(Boolean);
      const word = hit.sort((a, c) => hit.filter(x => x === c).length - hit.filter(x => x === a).length)[0] || b.dataset.frTopic;
      search.value = word; search.dispatchEvent(new Event('input', {bubbles: true}));
      document.getElementById('headlines')?.scrollIntoView({behavior: 'smooth', block: 'start'});
    });
    if (mounts.length === 1) {
      refresh(); setInterval(refresh, 15 * 60000);
      document.addEventListener('visibilitychange', refresh);
      document.addEventListener('fynx:tv-update', () => mounts.forEach(draw));
    } else refresh();
  }
  function auto() {
    document.querySelectorAll('[data-fynx-rail]').forEach(h => mount(h, h.dataset.fynxRail.split(/\s+/)));
    // Newsroom: continue the right-hand column under "Put it in context".
    const side = document.querySelector('.fn-news-page .fn-sidebar, [data-news-intelligence] .fn-sidebar');
    if (side && !side.querySelector('.fr-rail')) { const h = document.createElement('div'); side.append(h); mount(h, ['snapshot', 'releases', 'trending', 'tv']); }
    // Calendar: the Terminal layout moves "Calendar resources" into a right rail; continue it with live panels.
    const calWrap = document.querySelector('.calendar-wrap');
    if (calWrap) {
      let tries = 0;
      const place = () => {
        const rail = calWrap.querySelector('.terminal-calendar-rail') || (tries > 20 ? calWrap.querySelector('.hub-directory')?.parentElement : null);
        if (!rail) { tries++; return setTimeout(place, 150); }
        if (rail.querySelector('.fr-rail')) return;
        const h = document.createElement('div'); rail.append(h);
        mount(h, ['sessions', 'releases', 'week', 'eventtv', 'policy', 'snapshot', 'headlines', 'explain', 'tv'], calWrap.querySelector('.terminal-calendar-main'));
        const hours = calWrap.querySelector('#calendar-panel-hours');
        if(hours && typeof MutationObserver==='function'){
          new MutationObserver(()=>{const target=mounts.find(m=>m.host===h);if(target)draw(target);})
            .observe(hours,{attributes:true,attributeFilter:['class']});
        }
      };
      place();
    }
  }
  window.FynxRail = {mount};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto, {once: true}); else auto();
})();
