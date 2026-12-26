/* FYNX desk modules: live reference panels under the stories on Earth & Science, Health and Lifestyle & Culture
 * pages. Data are published hourly by scripts/refresh-desk-data.cjs and scripts/refresh-world-data.cjs (hazards)
 * from public agencies and open collections; every panel shows its source and when it was retrieved. Nothing here
 * is medical, travel or investment advice. */
(function (root) {
  'use strict';
  const BASE = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/world-data/';
  const FINANCE = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/finance-data/us.json'; // scripts/refresh-finance-data.cjs, twice a day
  const DESKS = {
    earth: ['hazards', 'temperature', 'co2'], 'natural-disasters': ['hazards', 'storms'], oceans: ['storms', 'temperature'],
    climate: ['temperature', 'co2'], 'climate-solutions': ['co2', 'temperature'], 'environmental-research': ['co2', 'temperature'],
    'sustainable-business': ['co2'], 'green-living': ['co2'], space: ['launches', 'spaceWeather'], science: ['launches', 'temperature'],
    health: ['recalls', 'research:general'], 'medical-research': ['research:general'], 'public-health': ['recalls'],
    'healthcare-industry': ['recalls'], nutrition: ['research:nutrition', 'recalls:food'], fitness: ['research:fitness'],
    'mental-health': ['support', 'research:mental'], arts: ['art:arts'], architecture: ['art:architecture'], design: ['art:design'],
    fashion: ['art:textiles'], style: ['art:textiles'], books: ['books'], travel: ['travel'],
    basketball: ['teams:nba'], 'american-football': ['teams:nfl'], baseball: ['teams:mlb'], hockey: ['teams:nhl'],
    'teams-players': ['teams:nba', 'teams:nfl', 'teams:mlb', 'teams:nhl'],
    // Topic sections: official US series (id from scripts/refresh-finance-data.cjs).
    billionaires: ['series:WFRBSTP1300', 'series:WFRBSB50215'], 'wealth-management': ['series:WFRBST01134', 'series:BOGZ1LM654090000Q'],
    'white-house': ['series:MTSDS133FMS', 'series:GFDEGDQ188S'], etfs: ['series:BOGZ1FL564090005Q', 'series:BOGZ1LM654090000Q', 'series:MMMFFAQ027S'],
    'private-equity': ['series:BOGZ1FL624090005Q', 'series:LNFACBW027SBOG'], fintech: ['series:TERMCBCCALLNS', 'series:DRCCLACBS'],
    careers: ['series:UNRATE', 'series:JTSJOL', 'series:JTSQUR', 'series:CES0500000003'], 'future-of-work': ['series:JTSQUR', 'series:CES0500000003'],
    colleges: ['series:LNS14027662', 'series:UNRATE'], 'women-in-business': ['series:LNS11300002'], 'small-business': ['series:BABATOTALSAUS', 'series:DPRIME', 'series:BUSLOANS'],
    entrepreneurs: ['series:BABATOTALSAUS', 'series:BAHBATOTALSAUS'], retail: ['series:RSXFS', 'series:ECOMPCTSA'], manufacturing: ['series:IPMAN', 'series:MANEMP', 'series:TLMFGCONS'],
    'aerospace-defense': ['series:FDEFX', 'series:ADEFNO'], transportation: ['series:TSIFRGHT', 'series:CUSR0000SETG01', 'series:WPU3012', 'series:DJFUELUSGULF'],
    'food-business': ['series:CUSR0000SAF11', 'series:CUSR0000SEFV', 'series:RSFSDP', 'series:APU0000717311'], 'media-industry': ['series:USINFO'],
    'enterprise-tech': ['series:B985RC1Q027SBEA'], 'cloud-computing': ['series:APU000072610', 'series:B985RC1Q027SBEA'], law: ['series:CES6054110001'],
    employment: ['series:UNRATE', 'series:JTSJOL', 'series:CES0500000003'], 'government-spending': ['series:MTSDS133FMS', 'series:GFDEGDQ188S'],
    'product-recalls': ['recalls'], 'mutual-funds': ['series:BOGZ1LM654090000Q', 'series:MMMFFAQ027S'], airlines: ['travel'], hotels: ['travel'], cruises: ['travel'],
    'us-economy': ['series:UNRATE', 'series:CUSR0000SAF11', 'series:RSXFS', 'series:GFDEGDQ188S'], 'central-banks': ['series:FEDFUNDS', 'series:WALCL'], 'asset-management': ['series:BOGZ1LM654090000Q', 'series:BOGZ1FL564090005Q'],
    telecom: ['series:USINFO'], 'legal-industry': ['series:CES6054110001'], recruitment: ['series:JTSJOL', 'series:JTSQUR'],
    'energy-transition': ['series:APU000072610', 'series:DCOILBRENTEU'], 'iran-conflict': ['series:DCOILBRENTEU', 'series:GASREGW'], 'business-travel': ['series:CUSR0000SETG01'],
    'startup-hubs': ['series:BABATOTALSAUS'], 'skills-training': ['series:CES0500000003']
  };
  const FILE = {hazards: 'hazards', temperature: 'earth', co2: 'earth', storms: 'earth', launches: 'earth', spaceWeather: 'earth',
    recalls: 'health', research: 'health', art: 'culture', books: 'culture', travel: 'culture', teams: 'teams'};
  const doc = root.document;
  const el = (tag, cls, txt) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; };
  const link = (txt, href) => { const a = el('a', '', txt); a.href = href; a.rel = 'noopener'; return a; };
  const when = (t, opts = {dateStyle: 'medium', timeStyle: 'short'}) => { const d = new Date(t); return Number.isFinite(d.getTime()) ? d.toLocaleString('en-US', opts) : ''; };
  const dateOnly = t => when(t.length === 10 ? t + 'T12:00:00Z' : t, {month: 'short', day: 'numeric', year: 'numeric', timeZone: t.length === 10 ? 'UTC' : undefined});
  function panel(title, section, note) {
    const box = el('section', 'dm-panel');
    box.append(el('h2', 'dm-h', title));
    if (note) box.append(el('p', 'dm-note', note));
    return box;
  }
  function source(box, s) {
    const p = el('p', 'dm-src');
    p.append('Source: ', link(s.source, s.link), s.fetchedAt ? ` · retrieved ${when(s.fetchedAt)}` : '');
    if (s.stale) p.append(' · last saved values (latest update failed)');
    box.append(p);
  }
  function spark(points, label) {
    if (!points || points.length < 8) return null;
    const ys = points.map(p => p[1]), lo = Math.min(...ys), hi = Math.max(...ys), W = 320, H = 70, n = points.length;
    const d = points.map((p, i) => (i ? 'L' : 'M') + (4 + (W - 8) * i / (n - 1)).toFixed(1) + ' ' + (H - 4 - (H - 8) * (p[1] - lo) / (hi - lo || 1)).toFixed(1)).join('');
    const ns = 'http://www.w3.org/2000/svg', svg = doc.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'dm-spark'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', label);
    const path = doc.createElementNS(ns, 'path'); path.setAttribute('d', d); svg.append(path);
    return svg;
  }
  function axis(start, end) { const p = el('p', 'dm-axis'); p.append(el('span', '', start), el('span', '', end)); return p; }
  const R = {};
  R.hazards = (h) => {
    const box = panel('Earthquakes and disaster alerts now', null, 'Magnitude 4.5+ earthquakes in the past 7 days and open alerts for floods, cyclones, volcanoes, droughts and wildfires.');
    const quakes = (h.quakes || []).slice().sort((a, b) => b.mag - a.mag || Date.parse(b.time) - Date.parse(a.time)).slice(0, 6);
    if (quakes.length) {
      const ul = el('ul', 'dm-list');
      for (const q of quakes) { const li = el('li'); li.append(el('b', 'dm-num', 'M' + Number(q.mag).toFixed(1)), ' ', link(q.place, q.url), el('span', 'dm-meta', ` · ${when(q.time)} · depth ${Math.round(q.depth)} km${q.tsunami ? ' · tsunami flag' : ''}`)); ul.append(li); }
      box.append(el('h3', 'dm-sub', `Strongest earthquakes, past 7 days (${(h.quakes || []).length} M4.5+)`), ul);
    }
    const order = {high: 0, med: 1, low: 2};
    const seenAlert = new Set();
    const alerts = (h.alerts || []).filter(a => !seenAlert.has(a.title) && seenAlert.add(a.title)).sort((a, b) => (order[a.level] ?? 3) - (order[b.level] ?? 3) || Date.parse(b.from || 0) - Date.parse(a.from || 0)).slice(0, 6);
    if (alerts.length) {
      const ul = el('ul', 'dm-list');
      for (const a of alerts) { const li = el('li'); li.append(el('b', 'dm-tag', a.level === 'high' ? 'Red alert' : a.level === 'med' ? 'Orange alert' : 'Green alert'), ' ', link(a.title, a.url), el('span', 'dm-meta', ` · ${a.src}${a.from ? ' · since ' + dateOnly(a.from) : ''}`)); ul.append(li); }
      box.append(el('h3', 'dm-sub', 'Open disaster alerts'), ul);
    }
    const p = el('p', 'dm-src'); p.append('Sources: ', link('USGS Earthquake Hazards Program', 'https://earthquake.usgs.gov/earthquakes/map/'), ', ', link('GDACS', 'https://www.gdacs.org/'), ' and ', link('NASA EONET', 'https://eonet.gsfc.nasa.gov/'), h.generatedAt ? ` · retrieved ${when(h.generatedAt)}` : ''); box.append(p);
    return box;
  };
  R.temperature = (s) => {
    const d = s.data, last = d.annual[d.annual.length - 1];
    const box = panel('Global surface temperature', null, `Annual mean anomaly against the 1951–1980 average. ${last[0]}: ${last[1] >= 0 ? '+' : ''}${last[1].toFixed(2)} °C.`);
    const sign = v => (v >= 0 ? '+' : '') + v.toFixed(2) + ' °C';
    const g = spark(d.annual, `Global temperature anomaly ${d.annual[0][0]}–${last[0]}`); if (g) box.append(g, axis(`${d.annual[0][0]}: ${sign(d.annual[0][1])}`, `${last[0]}: ${sign(last[1])}`));
    if (d.latestMonth) box.append(el('p', 'dm-meta', `Latest month in the analysis (${d.latestMonth[0]}): ${d.latestMonth[1] >= 0 ? '+' : ''}${d.latestMonth[1].toFixed(2)} °C`));
    source(box, s); return box;
  };
  R.co2 = (s) => {
    const m = s.data.monthly, last = m[m.length - 1], yearAgo = m.find(p => p[0] === `${Number(last[0].slice(0, 4)) - 1}${last[0].slice(4)}`);
    const box = panel('Atmospheric carbon dioxide', null, `Monthly mean at Mauna Loa, ${last[0]}: ${last[1].toFixed(2)} ppm${yearAgo ? ` (${(last[1] - yearAgo[1] >= 0 ? '+' : '')}${(last[1] - yearAgo[1]).toFixed(2)} ppm on a year earlier)` : ''}.`);
    const g = spark(m, `CO2 at Mauna Loa ${m[0][0]} to ${last[0]}`); if (g) box.append(g, axis(`${m[0][0]}: ${m[0][1].toFixed(1)} ppm`, `${last[0]}: ${last[1].toFixed(1)} ppm`));
    source(box, s); return box;
  };
  R.storms = (s) => {
    const box = panel('Active tropical storms', null, null);
    if (!s.data.length) box.append(el('p', '', 'No active storms in the National Hurricane Center’s basins (Atlantic, eastern and central Pacific). Global cyclone alerts appear under disaster alerts on Earth pages.'));
    else { const ul = el('ul', 'dm-list'); for (const t of s.data) { const li = el('li'); li.append(el('b', 'dm-tag', t.classification), ' ', link(t.name, t.url), el('span', 'dm-meta', [t.intensityKt ? ` · ${t.intensityKt} kt` : '', t.pressureMb ? ` · ${t.pressureMb} mb` : '', t.movement ? ` · moving ${t.movement}` : '', t.updated ? ` · ${when(t.updated)}` : ''].join(''))); ul.append(li); } box.append(ul); }
    source(box, s); return box;
  };
  R.launches = (s) => {
    const box = panel('Upcoming rocket launches', null, 'Times are shown in your time zone; launch dates move often.');
    const items = s.data.filter(l => Date.parse(l.net) > Date.now() - 6 * 3600e3).slice(0, 8);
    if (!items.length) box.append(el('p', '', 'No launches scheduled in the current list.'));
    const ul = el('ul', 'dm-list');
    for (const l of items) {
      const li = el('li');
      const exact = /minute|second/i.test(l.precision || 'Minute');
      li.append(el('b', 'dm-num', when(l.net, exact ? {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short'} : {month: 'short', day: 'numeric', year: 'numeric'})), ' ',
        l.url ? link(l.name, l.url) : el('span', '', l.name), el('span', 'dm-meta', ` · ${l.provider}${l.location ? ' · ' + l.location : ''}${l.orbit ? ' · ' + l.orbit : ''} · ${l.status}${exact ? '' : ' (date not final)'}`));
      ul.append(li);
    }
    box.append(ul); source(box, s); return box;
  };
  R.spaceWeather = (s) => {
    const d = s.data, box = panel('Space weather', null, 'NOAA scales run from 0 (none) to 5 (extreme): G for geomagnetic storms, S for solar radiation storms, R for radio blackouts.');
    if (d.scales) { const row = el('div', 'dm-scales'); for (const [k, v] of [['G', d.scales.geomagnetic], ['S', d.scales.solar], ['R', d.scales.radio]]) { const c = el('div', 'dm-scale'); c.append(el('b', '', `${k}${v.scale}`), el('span', '', v.text)); row.append(c); } box.append(row); }
    const last = d.kp[d.kp.length - 1];
    if (last) box.append(el('p', 'dm-meta', `Planetary K-index ${last[1].toFixed(2)} at ${when(last[0])} (5 or more is a geomagnetic storm).`));
    const g = spark(d.kp, 'Planetary K-index, recent 3-hour values'); if (g) box.append(g);
    if (d.alerts.length) { const ul = el('ul', 'dm-list'); for (const a of d.alerts) { const li = el('li'); li.append(el('span', 'dm-meta', when(a.issued) + ' · '), a.headline); ul.append(li); } box.append(el('h3', 'dm-sub', 'Recent NOAA alerts and warnings'), ul); }
    source(box, s); return box;
  };
  R.recalls = (s, part) => {
    const cats = part ? [part] : ['drug', 'food', 'device'];
    const names = {drug: 'Drugs', food: 'Food', device: 'Medical devices'};
    const box = panel(part === 'food' ? 'Food recalls' : 'FDA recalls', null, 'Class I is the most serious: a reasonable chance of serious harm. Check the product, lot and dates against the FDA notice before acting.');
    for (const c of cats) {
      const list = (s.data[c] || []).slice(0, part ? 6 : 3);
      if (!list.length) continue;
      if (!part) box.append(el('h3', 'dm-sub', names[c]));
      const ul = el('ul', 'dm-list');
      for (const r of list) { const li = el('li'); li.append(el('b', 'dm-tag', r.classification || 'Recall'), ' ', el('strong', '', r.firm), el('span', '', ` · ${r.product.slice(0, 140)}`), el('span', 'dm-meta', ` · ${r.reason.slice(0, 160)} · reported ${dateOnly(r.date)} · ${r.status}`)); ul.append(li); }
      box.append(ul);
    }
    source(box, s); return box;
  };
  R.research = (s, topic = 'general') => {
    const t = s.data[topic] || {peerReviewed: [], preprints: []};
    const label = {general: 'New clinical research', nutrition: 'New nutrition research', fitness: 'New exercise research', mental: 'New mental health research'}[topic];
    const box = panel(label, null, 'Peer-reviewed trials and reviews from the past 60 days are listed apart from preprints, which have not been peer reviewed. A single study rarely settles a question; this is not medical advice.');
    for (const [list, heading] of [[t.peerReviewed, 'Peer-reviewed: trials, systematic reviews and meta-analyses'], [t.preprints, 'Preprints: not peer reviewed']]) {
      if (!list.length) continue;
      const ul = el('ul', 'dm-list');
      for (const r of list.slice(0, 5)) { const li = el('li'); li.append(el('b', 'dm-tag', r.type), ' ', link(r.title, r.url), el('span', 'dm-meta', ` · ${r.venue}${r.date ? ' · ' + dateOnly(r.date) : ''}`)); ul.append(li); }
      box.append(el('h3', 'dm-sub', heading), ul);
    }
    source(box, s); return box;
  };
  R.support = () => {
    const box = panel('If you need help now', null, null);
    const p = el('p'); p.append('In the US, call or text ', el('strong', '', '988'), ' (Suicide & Crisis Lifeline) or chat at ', link('988lifeline.org', 'https://988lifeline.org/'), '. Elsewhere, ', link('find a helpline', 'https://findahelpline.com/'), '. In an emergency, call your local emergency number.');
    box.append(p); return box;
  };
  R.art = (s, topic) => {
    const list = s.data[topic] || [];
    const box = panel('From a public-domain collection', null, 'Works from the Art Institute of Chicago that are in the public domain (CC0). The selection changes daily.');
    const grid = el('div', 'dm-grid');
    for (const a of list.slice(0, 6)) {
      const fig = el('figure', 'dm-card');
      const img = el('img'); img.src = a.image; img.alt = a.alt || a.title; img.loading = 'lazy'; img.decoding = 'async'; img.width = 400; img.height = a.width && a.height ? Math.round(400 * a.height / a.width) : 400;
      const cap = el('figcaption'); cap.append(link(a.title, a.url), el('span', 'dm-meta', [a.artist, a.date].filter(Boolean).join(' · ')));
      fig.append(img, cap); grid.append(fig);
    }
    box.append(grid); source(box, s); return box;
  };
  R.books = (s) => {
    const box = panel('Trending books today', null, 'What readers are borrowing and logging on Open Library, the Internet Archive’s open catalogue.');
    const grid = el('div', 'dm-grid dm-books');
    for (const b of s.data.slice(0, 8)) { const fig = el('figure', 'dm-card'); const img = el('img'); img.src = b.cover; img.alt = `Cover of ${b.title}`; img.loading = 'lazy'; img.width = 180; img.height = 270; const cap = el('figcaption'); cap.append(link(b.title, b.url), el('span', 'dm-meta', [b.author, b.year].filter(Boolean).join(' · '))); fig.append(img, cap); grid.append(fig); }
    box.append(grid); source(box, s); return box;
  };
  R.travel = (s) => {
    const box = panel('Latest U.S. travel advisory changes', null, 'Level 1: exercise normal precautions · 2: increased caution · 3: reconsider travel · 4: do not travel. Read the full advisory before you book.');
    const ul = el('ul', 'dm-list');
    for (const a of s.data.slice(0, 10)) { const li = el('li'); li.append(el('b', 'dm-tag dm-level-' + a.level, 'Level ' + a.level), ' ', link(a.country, a.url), el('span', 'dm-meta', ` · updated ${dateOnly(a.updated)}`)); ul.append(li); }
    box.append(ul); source(box, s); return box;
  };

  R.teams = (s, league) => {
    const list = s.data[league] || [];
    const name = {nba: 'NBA', nfl: 'NFL', mlb: 'MLB', nhl: 'NHL'}[league] || league.toUpperCase();
    const box = panel(`${name} teams`, null, `${list.length} current teams with city, home venue, founding year and head coach. From Wikidata, an open community database: details can lag recent changes, so check the team’s official site.`);
    const label = el('label', 'dm-filter'); const input = el('input'); input.type = 'search'; input.placeholder = `Find a ${name} team`; input.setAttribute('aria-label', `Find a ${name} team`); label.append(input);
    const ul = el('ul', 'dm-teams');
    for (const t of list) {
      const li = el('li'); li.dataset.name = (t.name + ' ' + (t.city || '')).toLowerCase();
      li.append(t.website ? link(t.name, t.website) : el('strong', '', t.name), el('span', 'dm-meta', [t.city, t.venue, t.founded ? 'founded ' + t.founded : '', t.coach ? 'head coach ' + t.coach : ''].filter(Boolean).join(' · ')));
      const more = el('span', 'dm-meta dm-links'); if (t.wikipedia) more.append(link('Wikipedia', t.wikipedia), ' · '); more.append(link('Wikidata', 'https://www.wikidata.org/wiki/' + t.id)); li.append(more);
      ul.append(li);
    }
    input.addEventListener('input', () => { const q = input.value.trim().toLowerCase(); for (const li of ul.children) li.hidden = !!q && !li.dataset.name.includes(q); });
    box.append(label, ul); source(box, s); return box;
  };
  // One official series: latest value, change on a year earlier and its history.
  const whole = n => Math.round(n).toLocaleString('en-US'), dollars = (n, tail = '') => { const a = Math.abs(n), [v, u] = a >= 1e12 ? [n / 1e12, ' trillion'] : a >= 1e9 ? [n / 1e9, ' billion'] : [n / 1e6, ' million']; return `${v < 0 ? '−' : ''}$${Math.abs(v).toFixed(Math.abs(v) >= 100 ? 0 : 1)}${u}${tail}`; };
  function amount(v, unit) {
    if (unit === '%') return v.toFixed(1) + '%';
    if (/^USD (millions|billions)/.test(unit)) return dollars(v * (unit.includes('millions') ? 1e6 : 1e9), unit.includes('a year') ? ' a year' : '');
    if (unit === 'thousands') return v >= 1000 ? (v / 1000).toFixed(1) + ' million' : whole(v * 1000);
    if (/^USD an? /.test(unit)) return '$' + v.toFixed(v < 1 ? 3 : 2) + unit.slice(3);
    if (unit === 'index') return 'Index ' + v.toFixed(1);
    return whole(v);
  }
  function period(d, every) {
    const t = new Date(d + 'T12:00:00Z');
    return every === 'Quarterly' ? `Q${Math.floor(t.getUTCMonth() / 3) + 1} ${t.getUTCFullYear()}` : every === 'Monthly' ? when(t, {month: 'long', year: 'numeric', timeZone: 'UTC'}) : every === 'Yearly' ? String(t.getUTCFullYear()) : dateOnly(d);
  }
  R.series = (s) => {
    const points = s.points.filter(p => Number.isFinite(p[1])), [d, v] = points[points.length - 1];
    const target = `${Number(d.slice(0, 4)) - 1}${d.slice(4)}`, before = points.filter(p => p[0] <= target).pop();
    const box = panel(s.name, null, null), line = el('p', 'dm-big'), signed = points.some(p => p[1] < 0);
    line.append(el('b', '', amount(v, s.unit)), el('span', 'dm-meta', ' ' + period(d, s.every))); box.append(line);
    if (before && before[1] && !signed && Date.parse(target) - Date.parse(before[0]) < 45 * 864e5) {
      const diff = s.unit === '%' ? v - before[1] : (v / before[1] - 1) * 100, text = Math.abs(diff).toFixed(1);
      box.append(el('p', 'dm-note', text === '0.0' ? 'Almost unchanged from a year earlier.' : `${diff > 0 ? 'Up' : 'Down'} ${text}${s.unit === '%' ? ' percentage points' : '%'} from a year earlier.`));
    }
    const g = spark(points, `${s.name}, ${period(points[0][0], s.every)} to ${period(d, s.every)}`);
    if (g) box.append(g, axis(period(points[0][0], s.every), period(d, s.every)));
    const p = el('p', 'dm-src'); p.append('Source: ', link(`${s.publisher}, via FRED`, s.url), ` · ${s.every.toLowerCase()} · retrieved ${when(s.retrieved)}`, s.stale ? ' · last saved values (latest update failed)' : ''); box.append(p);
    return box;
  };
  async function getJSON(url) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = setTimeout(() => ctl?.abort(), 9000);
    try { const r = await fetch(url, {cache: 'no-cache', signal: ctl?.signal}); return r.ok ? await r.json() : null; } catch (_) { return null; } finally { clearTimeout(t); }
  }
  async function mount(host) {
    const desk = host.dataset.deskModule, mods = DESKS[desk];
    if (!mods) return;
    const files = {};
    if (mods.some(m => m.startsWith('series:'))) files.finance = getJSON(FINANCE);
    for (const m of mods) { const f = FILE[m.split(':')[0]]; if (f && !(f in files)) files[f] = getJSON(BASE + f + '.json'); }
    const data = {};
    for (const [f, p] of Object.entries(files)) data[f] = await p;
    host.replaceChildren();
    for (const m of mods) {
      const [kind, part] = m.split(':');
      let box = null;
      try {
        if (kind === 'series') { const s = data.finance?.series?.[part]; if (!s && data.finance) continue; box = s ? R.series(s) : null; }
        else if (kind === 'support') box = R.support();
        else if (kind === 'hazards') box = data.hazards ? R.hazards(data.hazards) : null;
        else { const s = data[FILE[kind]]?.[{art: 'artworks', teams: 'leagues'}[kind] || kind]; box = s?.data ? R[kind](s, part) : null; }
      } catch (e) { box = null; }
      if (!box) { box = panel({launches: 'Upcoming rocket launches', spaceWeather: 'Space weather', co2: 'Atmospheric carbon dioxide', temperature: 'Global surface temperature', storms: 'Active tropical storms', hazards: 'Earthquakes and disaster alerts', recalls: 'FDA recalls', research: 'New research', art: 'From a public-domain collection', books: 'Trending books', travel: 'Travel advisories', teams: 'Teams', series: 'Official figures'}[kind] || 'Reference data'); box.append(el('p', 'dm-note', kind === 'series' ? 'This data is unavailable right now. It updates twice a day; please check again later.' : 'This data is unavailable right now. It updates hourly; please check again later.')); }
      host.append(box);
      if (kind === 'series' && !data.finance) break; // One message, not one for each series.
    }
  }
  const api = {DESKS, FILE, R, mount};
  root.FynxDeskModules = api;
  if (doc) for (const host of doc.querySelectorAll('[data-desk-module]')) mount(host);
})(typeof window === 'undefined' ? globalThis : window);
