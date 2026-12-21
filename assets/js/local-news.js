/* FYNX Local News: city registry, local relevance rules and the city page app.
 * Add a city by adding one entry to CITIES; the build creates /news/local-<id>, the news collector builds its
 * desk from the same rules (assets/data/local-cities.json), and the Sections menu lists it.
 * A story belongs to a city when its headline names the city or a place in its metro area (and no veto matches),
 * or when a local publisher's headline names the city's state or region. Weather and alerts come from the
 * US National Weather Service (api.weather.gov); location is used only after the reader asks for it. */
(function (root) {
  'use strict';
  const CITIES = [
    {id: 'san-francisco', name: 'San Francisco', state: 'CA', lat: 37.7749, lon: -122.4194, tz: 'America/Los_Angeles',
      strong: 'san francisco|bay area|oakland|berkeley|san jose|silicon valley|palo alto|marin county|alameda county|daly city|south san francisco|sausalito|BART|SFO airport|Muni (?:bus|metro|riders|service)|Golden Gate|Tenderloin|SoMa',
      regional: 'california|calif\\.|newsom|sacramento|49ers|warriors|giants|sharks|valkyries|east bay|south bay|peninsula|contra costa|san mateo|santa clara|fremont|hayward|walnut creek|santa rosa|napa|sonoma|richmond,? calif', veto: 'bart de wever',
      publishers: ['sfchronicle.com', 'sfgate.com', 'sfstandard.com', 'sfexaminer.com', 'kqed.org', 'abc7news.com', 'nbcbayarea.com', 'kron4.com', 'ktvu.com', 'missionlocal.org', 'sfist.com', 'mercurynews.com']},
    {id: 'philadelphia', name: 'Philadelphia', state: 'PA', lat: 39.9526, lon: -75.1652, tz: 'America/New_York',
      strong: 'philadelphia|philly|SEPTA|delaware county|montgomery county,? pa|bucks county|chester county|camden,? n\\.?j|south jersey',
      regional: 'pennsylvania|harrisburg|shapiro|sixers|76ers|phillies|flyers|eagles|villanova|temple university|delco|norristown|cherry hill|wilmington|new jersey|parker', veto: 'philadelphia experiment|cream cheese',
      publishers: ['inquirer.com', 'phillyvoice.com', '6abc.com', 'nbcphiladelphia.com', 'whyy.org', 'billypenn.com', 'phillymag.com', 'philadelphiaweekly.com']},
    {id: 'chicago', name: 'Chicago', state: 'IL', lat: 41.8781, lon: -87.6298, tz: 'America/Chicago',
      strong: 'chicago|cook county|evanston|naperville|aurora,? ill|joliet|CTA (?:bus|train|riders|service)|O.Hare|Midway airport|Lake Michigan',
      regional: 'illinois|springfield,? ill|pritzker|bears|bulls|cubs|white sox|blackhawks|chicago sky|elgin|aurora|kankakee|schaumburg|oak park|cicero|skokie|waukegan|northwest indiana|CPS|brandon johnson', veto: 'chicago (?:fire|med|p\\.?d\\.?) (?:season|episode|star|cast)',
      publishers: ['chicagotribune.com', 'suntimes.com', 'wttw.com', 'abc7chicago.com', 'nbcchicago.com', 'blockclubchicago.org', 'wgntv.com', 'chicagobusiness.com', 'wbez.org']},
    {id: 'fresno', name: 'Fresno', state: 'CA', lat: 36.7378, lon: -119.7871, tz: 'America/Los_Angeles',
      strong: 'fresno|clovis|madera|visalia|tulare|central valley|san joaquin valley|kings county|sanger|selma,? calif',
      regional: 'california|calif\\.|sacramento|newsom|merced|hanford|porterville|kerman|reedley|sierra|yosemite|kings river|bulldogs', veto: '',
      publishers: ['fresnobee.com', 'abc30.com', 'kmph.com', 'yourcentralvalley.com', 'gvwire.com', 'kvpr.org', 'fresnoland.org']},
    {id: 'houston', name: 'Houston', state: 'TX', lat: 29.7604, lon: -95.3698, tz: 'America/Chicago',
      strong: 'houston|harris county|fort bend|sugar land|pasadena,? texas|the woodlands|katy,? (?:texas|tx)|katy ISD|galveston|pearland|HISD|METRO (?:bus|rail)|Hobby airport|Bush (?:airport|intercontinental)',
      regional: 'texas|austin|abbott|texans|astros|rockets|dynamo|cougars|baytown|conroe|humble|kingwood|league city|friendswood|whitmire', veto: 'whitney houston|houston,? we have a problem',
      publishers: ['houstonchronicle.com', 'chron.com', 'houstonpublicmedia.org', 'abc13.com', 'click2houston.com', 'khou.com', 'fox26houston.com', 'houstonlanding.org']},
    {id: 'los-angeles', name: 'Los Angeles', state: 'CA', lat: 34.0522, lon: -118.2437, tz: 'America/Los_Angeles',
      strong: 'los angeles|L\\.A\\.|LAPD|LAUSD|LAX|hollywood hills|west hollywood|north hollywood|hollywood (?:boulevard|blvd)|long beach|santa monica|pasadena|burbank|inglewood|san fernando valley|orange county|anaheim|malibu|compton',
      regional: 'california|calif\\.|newsom|sacramento|lakers|dodgers|rams|chargers|clippers|kings|galaxy|LAFC|angels|ducks|sparks|USC|UCLA|ventura|riverside|san bernardino|inland empire|torrance|el monte|whittier|altadena|eaton fire|palisades|bass', veto: '',
      publishers: ['latimes.com', 'laist.com', 'abc7.com', 'nbclosangeles.com', 'ktla.com', 'dailynews.com', 'kcrw.com', 'dailybreeze.com', 'pasadenastarnews.com']},
    {id: 'new-york', name: 'New York', state: 'NY', lat: 40.7128, lon: -74.006, tz: 'America/New_York',
      strong: 'new york city|NYC|manhattan|brooklyn|queens|the bronx|bronx|staten island|NYPD|MTA|subway (?:station|line|train|riders?|car)s?|harlem|long island|westchester|jersey city|hoboken|new york(?! times| post| magazine| stock exchange| fed)',
      regional: 'new york state|albany|hochul|new jersey|knicks|nets|yankees|mets|rangers|islanders|giants|jets|ny liberty|mamdani|yonkers|newark|nassau|suffolk', veto: 'new york times|new york post|new york magazine',
      publishers: ['nydailynews.com', 'ny1.com', 'gothamist.com', 'thecity.nyc', 'abc7ny.com', 'nbcnewyork.com', 'silive.com', 'amny.com', 'pix11.com', 'brooklynpaper.com', 'qns.com']},
    {id: 'raleigh', name: 'Raleigh', state: 'NC', lat: 35.7796, lon: -78.6382, tz: 'America/New_York',
      strong: 'raleigh|durham,? (?:n\\.?c|north carolina)|durham (?:county|police|city council|public schools)|chapel hill|cary,? (?:n\\.?c|north carolina)|town of cary|wake county|research triangle|RDU|apex,? n\\.?c',
      regional: 'north carolina|n\\.c\\.|hurricanes|canes|wolfpack|n\\.?c\\.? state|duke|tar heels|UNC|durham|wake forest|fayetteville|greensboro|stein', veto: 'sir walter raleigh|raleigh (?:bike|bicycle)s?|durham university',
      publishers: ['newsobserver.com', 'wral.com', 'abc11.com', 'wunc.org', 'cbs17.com', 'indyweek.com', 'heraldsun.com', 'triangle.news']},
    {id: 'boise', name: 'Boise', state: 'ID', lat: 43.615, lon: -116.2023, tz: 'America/Boise',
      strong: 'boise|treasure valley|meridian,? idaho|nampa|caldwell,? idaho|eagle,? idaho|ada county|canyon county|garden city,? idaho|boise state',
      regional: 'idaho|gov\\.? (?:brad )?little|broncos|steelheads|twin falls|pocatello|idaho falls|coeur d.alene|mountain home|kuna', veto: '',
      publishers: ['idahostatesman.com', 'boisedev.com', 'ktvb.com', 'kivitv.com', 'idahopress.com', 'boisestatepublicradio.org', 'idahocapitalsun.com', 'kboi.com']}
  ];
  // On a city's own newsroom, a headline about weather, traffic or city services is about that city.
  const LOCAL_TOPICS = 'weather|forecast|storm|snow(?:fall)?|rain(?:fall)?|heat wave|freeze warning|wildfire|smoke|air quality|traffic|road closures?|power outages?|school district|school board|city council|county board|mayor';
  const TOPICS = [
    ['politics', 'Politics', /\b(mayor|city council|council member|governor|legislat\w*|election|ballot|supervisor|commission(?:er)?|lawmakers?|budget vote)\b/i],
    ['economy', 'Economy & business', /\b(business|jobs?|layoffs?|economy|companies|startup|restaurants? (?:open|clos)\w*|retail|downtown|tourism|port)\b/i],
    ['safety', 'Crime & safety', /\b(police|shooting|arrest\w*|crime|charged|suspect|fire(?:fighters)?|homicide|stabbing|robbery|sheriff|court|jail)\b/i],
    ['transport', 'Transportation & traffic', /\b(traffic|freeway|highway|interstate|I-\d+|crash|transit|bus|rail|subway|airport|flights?|road closure|bridge)\b/i],
    ['weather', 'Weather', /\b(weather|storm|rain|snow|heat|wildfire|flood\w*|wind|forecast|smoke|air quality)\b/i],
    ['education', 'Education', /\b(schools?|students?|teachers?|universit\w*|college|district|campus)\b/i],
    ['housing', 'Real estate & housing', /\b(housing|rent|homes?|apartments?|real estate|homeless\w*|development|zoning)\b/i],
    ['sports', 'Local sports', /\b(game|season|coach|playoffs?|49ers|warriors|giants|sixers|eagles|phillies|flyers|bears|bulls|cubs|white sox|blackhawks|texans|astros|rockets|lakers|dodgers|rams|chargers|clippers|kings|knicks|yankees|mets|giants|jets|nets|rangers|islanders|hurricanes|broncos|steelheads)\b/i],
    ['culture', 'Entertainment & events', /\b(festival|concert|museum|theat(?:er|re)|exhibit\w*|parade|holiday (?:market|lights)|events?|opening night|film)\b/i]
  ];
  const cache = new Map();
  const rx = (source, cs) => {
    if (!source) return null;
    const key = (cs ? 'c:' : 'i:') + source;
    if (!cache.has(key)) cache.set(key, new RegExp('(?:^|[^\\p{L}\\p{N}])(?:' + source + ')(?=$|[^\\p{L}\\p{N}])', cs ? 'u' : 'iu'));
    return cache.get(key);
  };
  // Acronyms (BART, MTA, LAX…) only count in capitals, so "Bart" or "lax rules" do not.
  function topLevel(source) {
    const out = []; let depth = 0, start = 0;
    for (let i = 0; i < source.length; i++) {
      const ch = source[i];
      if (ch === '\\') { i++; continue; }
      if (ch === '(') depth++; else if (ch === ')') depth--; else if (ch === '|' && depth === 0) { out.push(source.slice(start, i)); start = i + 1; }
    }
    out.push(source.slice(start));
    return out;
  }
  function splitTerms(source) {
    const terms = topLevel(source), upper = terms.filter(t => /^[A-Z][A-Z.\-' ]+(?:\s\(|$)/.test(t) || /^[A-Z]{2,}/.test(t)), lower = terms.filter(t => !upper.includes(t));
    return {upper: upper.join('|'), lower: lower.join('|')};
  }
  // Aggregated headlines often end with the publisher ("… – NBC Bay Area", "… | Orange County Register"); a
  // publisher's name is not a place in the story, so a short title-case tail after a separator is dropped first.
  const SMALL = /^(?:of|the|and|&|de|la|el|on|at|for|in|a)$/i;
  function headline(title) {
    let text = String(title || '').replace(/\s+/g, ' ').trim();
    for (let n = 0; n < 2; n++) {
      const m = /^(.{12,}?)\s+[–—|-]\s+([^–—|]{1,60})$/.exec(text);
      if (!m) break;
      const words = m[2].trim().split(' ');
      if (words.length > 6 || /[?!.:,]$/.test(m[2].trim()) || !words.every(w => /^[\p{Lu}\d&'’.(]/u.test(w) || SMALL.test(w))) break;
      text = m[1].trim();
    }
    return text;
  }
  const city = id => CITIES.find(c => c.id === id) || null;
  const hostOf = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (_) { return ''; } };
  /** Does a story belong on a city's page? item: {title, url} or a title string. */
  function evaluate(item, id) {
    const c = city(id); if (!c) return {accepted: false, reason: 'unknown-city'};
    const title = headline(typeof item === 'string' ? item : item?.title);
    const host = typeof item === 'string' ? '' : hostOf(item?.url);
    if (c.veto && rx(c.veto).test(title)) return {accepted: false, reason: 'veto'};
    const terms = splitTerms(c.strong);
    if ((terms.lower && rx(terms.lower).test(title)) || (terms.upper && rx(terms.upper, true).test(title))) return {accepted: true, reason: 'place'};
    const local = c.publishers.some(p => host === p || host.endsWith('.' + p));
    if (local && c.regional && rx(c.regional).test(title)) return {accepted: true, reason: 'local-publisher-region'};
    if (local && rx(LOCAL_TOPICS).test(title)) return {accepted: true, reason: 'local-publisher-topic'};
    return {accepted: false, reason: local ? 'local-publisher-no-place' : 'no-place'};
  }
  const accepts = (item, id) => evaluate(item, id).accepted;
  const topicOf = title => TOPICS.filter(([, , re]) => re.test(title)).map(([k]) => k);
  const api = {CITIES, TOPICS, evaluate, accepts, topicOf, city, headline, rules: () => ({version: 1, localTopics: LOCAL_TOPICS, cities: CITIES.map(({id, name, state, strong, regional, veto, publishers}) => ({id, name, state, strong, regional, veto, publishers}))})};
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.FynxLocal = api;
  api.go = url => { root.location.href = url; };

  /* ---------------- City page app ---------------- */
  const doc = root.document;
  if (!doc) return;
  const KEY = 'fynx.localNews.v1';
  const load = () => { try { const v = JSON.parse(root.localStorage.getItem(KEY) || 'null'); return v && Array.isArray(v.saved) ? {saved: v.saved.filter(city), home: city(v.home) ? v.home : null} : {saved: [], home: null}; } catch (_) { return {saved: [], home: null}; } };
  const save = v => { try { root.localStorage.setItem(KEY, JSON.stringify(v)); } catch (_) {} };
  const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const pageFor = c => '/news/local-' + c.id;
  // Hub: point to the reader's default and saved cities (never redirects on its own).
  const hub = doc.querySelector('[data-local-hub]');
  if (hub) {
    const p = load(), mine = p.saved.map(city).filter(Boolean);
    if (p.home || mine.length) {
      const line = el('p', 'ln-mine');
      const home = city(p.home);
      if (home) line.append('Your default city: ', Object.assign(el('a', '', home.name), {href: pageFor(home)}));
      const others = mine.filter(c => c !== home);
      if (others.length) { if (home) line.append(' · '); line.append('Saved: '); others.forEach((c, i) => { if (i) line.append(', '); line.append(Object.assign(el('a', '', c.name), {href: pageFor(c)})); }); }
      hub.querySelector('h2')?.after(line);
    }
  }
  const host = doc.querySelector('[data-local-news]');
  if (!host) return;
  const current = city(host.dataset.localNews);
  if (!current) return;
  let prefs = load();
  function toolbar() {
    const bar = el('div', 'ln-bar');
    const form = el('form', 'ln-search'); form.setAttribute('role', 'search');
    const label = el('label', 'ln-sr', 'Find a city'); label.htmlFor = 'lnCity';
    const input = el('input'); input.id = 'lnCity'; input.type = 'search'; input.placeholder = 'Search a city'; input.autocomplete = 'off'; input.setAttribute('list', 'lnCities');
    const list = el('datalist'); list.id = 'lnCities'; for (const c of CITIES) list.append(new Option(c.name + ', ' + c.state));
    form.append(label, input, list, Object.assign(el('button', '', 'Go'), {type: 'submit'}));
    form.addEventListener('submit', e => {
      e.preventDefault();
      const q = input.value.trim().toLowerCase().split(',')[0];
      const hit = CITIES.find(c => c.name.toLowerCase() === q) || CITIES.find(c => c.name.toLowerCase().startsWith(q));
      if (hit) api.go(pageFor(hit));
      else { status.textContent = 'FYNX Local News covers ' + CITIES.map(c => c.name).join(', ') + '. More cities are being added.'; }
    });
    const saved = prefs.saved.includes(current.id);
    const saveBtn = el('button', 'ln-btn', saved ? '★ Saved' : '☆ Save city'); saveBtn.type = 'button'; saveBtn.setAttribute('aria-pressed', String(saved));
    saveBtn.addEventListener('click', () => {
      prefs = load();
      prefs.saved = prefs.saved.includes(current.id) ? prefs.saved.filter(x => x !== current.id) : [...prefs.saved, current.id].slice(-12);
      save(prefs); draw();
    });
    const isHome = prefs.home === current.id;
    const homeBtn = el('button', 'ln-btn', isHome ? 'Default city ✓' : 'Make default'); homeBtn.type = 'button'; homeBtn.setAttribute('aria-pressed', String(isHome));
    homeBtn.addEventListener('click', () => { prefs = load(); prefs.home = prefs.home === current.id ? null : current.id; if (prefs.home && !prefs.saved.includes(current.id)) prefs.saved.push(current.id); save(prefs); draw(); });
    const locate = el('button', 'ln-btn', 'Use my location'); locate.type = 'button';
    locate.addEventListener('click', () => {
      if (!root.navigator.geolocation) { status.textContent = 'Location is not available in this browser. Choose a city instead.'; return; }
      status.textContent = 'Finding the nearest covered city…';
      root.navigator.geolocation.getCurrentPosition(p => {
        const d = c => Math.hypot(c.lat - p.coords.latitude, (c.lon - p.coords.longitude) * Math.cos(p.coords.latitude * Math.PI / 180));
        const near = CITIES.slice().sort((a, b) => d(a) - d(b))[0];
        // The position is used once to choose a city and is not stored or sent anywhere.
        api.go(pageFor(near));
      }, () => { status.textContent = 'Location was not shared. Choose a city from the list.'; }, {maximumAge: 600000, timeout: 10000});
    });
    const status = el('p', 'ln-status'); status.setAttribute('role', 'status');
    const chips = el('nav', 'ln-chips'); chips.setAttribute('aria-label', 'Your cities');
    const mine = prefs.saved.map(city).filter(Boolean);
    for (const c of (mine.length ? mine : CITIES)) { const a = el('a', c.id === current.id ? 'is-current' : '', c.name + (prefs.home === c.id ? ' ⌂' : '')); a.href = pageFor(c); if (c.id === current.id) a.setAttribute('aria-current', 'page'); chips.append(a); }
    if (mine.length) { const all = el('a', 'ln-all', 'All cities'); all.href = '/news/local-news'; chips.append(all); }
    bar.append(form, saveBtn, homeBtn, locate);
    return [bar, chips, status];
  }
  async function getJSON(url) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = setTimeout(() => ctl?.abort(), 10000);
    try { const r = await fetch(url, {headers: {Accept: 'application/geo+json'}, signal: ctl?.signal}); return r.ok ? await r.json() : null; } catch (_) { return null; } finally { clearTimeout(t); }
  }
  const weatherBox = el('section', 'ln-weather'); weatherBox.setAttribute('aria-label', current.name + ' weather');
  async function weather() {
    weatherBox.classList.add('is-loading');
    weatherBox.replaceChildren(el('h2', '', current.name + ' weather'), el('p', 'ln-note', 'Loading the National Weather Service forecast…'));
    const point = await getJSON(`https://api.weather.gov/points/${current.lat},${current.lon}`);
    const [daily, hourly, alerts] = await Promise.all([
      point?.properties?.forecast ? getJSON(point.properties.forecast) : null,
      point?.properties?.forecastHourly ? getJSON(point.properties.forecastHourly) : null,
      getJSON(`https://api.weather.gov/alerts/active?point=${current.lat},${current.lon}`)
    ]);
    weatherBox.replaceChildren(el('h2', '', current.name + ' weather'));
    weatherBox.classList.remove('is-loading');
    const active = (alerts?.features || []).map(f => f.properties).filter(p => p && p.event);
    if (active.length) {
      const box = el('div', 'ln-alerts'); box.setAttribute('role', 'alert');
      for (const a of active.slice(0, 4)) { const d = el('details'); d.append(el('summary', '', `${a.event} · ${a.severity || ''} · until ${a.ends || a.expires ? new Date(a.ends || a.expires).toLocaleString([], {weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: current.tz}) : 'further notice'}`), el('p', '', a.headline || ''), el('p', 'ln-note', (a.instruction || '').slice(0, 600))); box.append(d); }
      weatherBox.append(box);
    } else if (alerts) weatherBox.append(el('p', 'ln-ok', 'No active National Weather Service alerts.'));
    const now = hourly?.properties?.periods?.[0];
    if (now) { const n = el('p', 'ln-now'); n.append(el('strong', '', `${now.temperature}°${now.temperatureUnit}`), el('span', '', ` ${now.shortForecast} · wind ${now.windSpeed} ${now.windDirection}`)); weatherBox.append(n); }
    const hours = (hourly?.properties?.periods || []).slice(0, 12);
    if (hours.length) { const ol = el('ol', 'ln-hours'); for (const h of hours) { const li = el('li'); li.append(el('span', '', new Date(h.startTime).toLocaleTimeString([], {hour: 'numeric', timeZone: current.tz})), el('b', '', h.temperature + '°'), el('small', '', h.probabilityOfPrecipitation?.value != null ? h.probabilityOfPrecipitation.value + '%' : '')); ol.append(li); } weatherBox.append(ol); }
    const days = (daily?.properties?.periods || []).filter(p => p.isDaytime).slice(0, 7);
    if (days.length) { const ul = el('ul', 'ln-days'); for (const d of days) { const li = el('li'); li.append(el('span', '', d.name), el('b', '', `${d.temperature}°`), el('small', '', d.shortForecast)); ul.append(li); } weatherBox.append(ul); }
    if (!now && !days.length) weatherBox.append(el('p', 'ln-note', 'The National Weather Service forecast is unavailable right now.'));
    const updated = daily?.properties?.updateTime || daily?.properties?.generatedAt;
    const src = el('p', 'ln-note'); src.append('Source: ', Object.assign(el('a', '', 'National Weather Service'), {href: `https://forecast.weather.gov/MapClick.php?lat=${current.lat}&lon=${current.lon}`, rel: 'noopener'}), updated ? ` · updated ${new Date(updated).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: current.tz})}` : '');
    weatherBox.append(src);
  }
  // Topic filters for the story list rendered by newsroom-page.js.
  const filters = el('div', 'ln-topics'); filters.setAttribute('role', 'group'); filters.setAttribute('aria-label', 'Filter local stories');
  let topic = 'all';
  const empty = el('p', 'ln-empty'); empty.setAttribute('role', 'status'); empty.hidden = true;
  function applyTopic() {
    let total = 0, shown = 0;
    for (const art of doc.querySelectorAll('[data-newsroom-stories] article')) {
      const t = art.querySelector('h2,h3')?.textContent || '';
      total++;
      art.hidden = topic !== 'all' && !topicOf(t).includes(topic);
      if (!art.hidden) shown++;
    }
    for (const b of filters.children) b.setAttribute('aria-pressed', String(b.dataset.topic === topic));
    const label = (TOPICS.find(([k]) => k === topic) || [])[1];
    // Keep the filter row while stories are loading (no shift when they arrive); hide it only for an empty desk.
    filters.hidden = !total && doc.querySelector('[data-newsroom-stories]')?.getAttribute('aria-busy') === 'false';
    empty.hidden = topic === 'all' || !total || shown > 0;
    empty.textContent = label ? `No ${current.name} stories about ${label.toLowerCase()} in the current index. Choose All local to see every story.` : '';
  }
  for (const [k, label] of [['all', 'All local'], ...TOPICS.map(([k, l]) => [k, l])]) { const b = el('button', 'ln-topic', label); b.type = 'button'; b.dataset.topic = k; b.addEventListener('click', () => { topic = k; applyTopic(); }); filters.append(b); }
  const stories = doc.querySelector('[data-newsroom-stories]');
  if (stories && typeof MutationObserver === 'function') new MutationObserver(() => applyTopic()).observe(stories, {childList: true, subtree: true, attributes: true, attributeFilter: ['aria-busy']});
  // Weather sits at the top of the right rail (below the stories on phones), so loading it never pushes the
  // city tools or the story list down. Without a rail it follows the tools.
  const rail = root.matchMedia?.('(min-width: 801px)').matches ? doc.querySelector('.newsroom-rail') : null;
  if (rail) { weatherBox.classList.add('ln-weather-rail'); rail.prepend(weatherBox); }
  function draw() { prefs = load(); host.replaceChildren(...toolbar(), ...(rail ? [] : [weatherBox]), filters, empty); applyTopic(); }
  draw(); weather();
})(typeof window === 'undefined' ? globalThis : window);
