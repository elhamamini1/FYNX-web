/* FYNX Local News and Country News: city registry, relevance rules and the place page app.
 * Cities are listed below. US states, countries and regions are in places.js and use the same rules and page.
 * Add a city by adding one entry to CITIES; the build creates /news/local-<id>, the news collector builds its
 * desk from the same rules (assets/data/local-cities.json), and the Sections menu can find it.
 * A story belongs to a city when its headline names the city or a place in its metro area (and no veto matches),
 * or when a local publisher's headline names the city's state or region. Weather and alerts come from the
 * US National Weather Service (api.weather.gov), and outside the US from MET Norway through the FYNX weather gateway;
 * location is used only after the reader asks for it. */
(function (root) {
  'use strict';
  const {STATES, COUNTRIES, REGIONS, PLACES} = (typeof module === 'object' && module.exports ? require('./places.js') : root.FynxPlaces) || {STATES: [], COUNTRIES: [], REGIONS: [], PLACES: []};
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
  const byKey = new Map(PLACES.map(p => [p.key, p]));
  /** A place by its page key: a city id ("boise"), or "state-idaho", "country-japan", "region-europe". */
  const find = key => city(key) || byKey.get(key) || null;
  const deskOf = p => p.key || 'local-' + p.id;
  /** The place a news desk belongs to ("local-boise", "state-idaho"), or null for any other desk. */
  const placeOf = desk => String(desk).startsWith('local-') ? city(String(desk).slice(6)) : byKey.get(desk) || null;
  const HUBS = {'local-news': [...CITIES, ...STATES], 'country-news': [...COUNTRIES, ...REGIONS]};
  const hostOf = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch (_) { return ''; } };
  const termsOf = new WeakMap();
  /** Does a headline name the place? (Vetoes are checked separately.) */
  function names(title, c) {
    if (!termsOf.has(c)) termsOf.set(c, splitTerms(c.strong));
    const terms = termsOf.get(c);
    return !!((terms.lower && rx(terms.lower).test(title)) || (terms.upper && rx(terms.upper, true).test(title)));
  }
  /** Does a story belong on a place's page? item: {title, url} or a title string. */
  function evaluate(item, id) {
    const c = find(id); if (!c) return {accepted: false, reason: 'unknown-city'};
    const title = headline(typeof item === 'string' ? item : item?.title);
    const host = typeof item === 'string' ? '' : hostOf(item?.url);
    if (c.veto && rx(c.veto).test(title)) return {accepted: false, reason: 'veto'};
    if (names(title, c)) return {accepted: true, reason: 'place'};
    if (c.members?.some(key => evaluate(item, key).accepted)) return {accepted: true, reason: 'member-country'};
    const local = (c.publishers || []).some(p => host === p || host.endsWith('.' + p));
    // State newsrooms also carry stories from elsewhere: one that names another state is not about this one.
    if (local && c.kind === 'state' && STATES.some(s => s !== c && names(title, s))) return {accepted: false, reason: 'other-state'};
    if (local && c.regional && rx(c.regional).test(title)) return {accepted: true, reason: 'local-publisher-region'};
    if (local && rx(LOCAL_TOPICS).test(title)) return {accepted: true, reason: 'local-publisher-topic'};
    return {accepted: false, reason: local ? 'local-publisher-no-place' : 'no-place'};
  }
  const accepts = (item, id) => evaluate(item, id).accepted;
  /** The same decision for a news desk, including the two hubs. */
  function evaluateDesk(item, desk) {
    if (!HUBS[desk]) { const p = placeOf(desk); return p ? evaluate(item, p.key || p.id) : {accepted: false, reason: 'unknown-place'}; }
    const hit = HUBS[desk].find(p => accepts(item, p.key || p.id));
    return hit ? {accepted: true, reason: hit.key || hit.id} : {accepted: false, reason: 'no-place'};
  }
  const topicOf = title => TOPICS.filter(([, , re]) => re.test(title)).map(([k]) => k);
  const api = {CITIES, STATES, COUNTRIES, REGIONS, PLACES, HUBS, TOPICS, evaluate, evaluateDesk, accepts, topicOf, city, find, placeOf, deskOf, headline,
    rules: () => ({version: 2, localTopics: LOCAL_TOPICS,
      cities: CITIES.map(({id, name, state, strong, regional, veto, publishers}) => ({id, name, state, strong, regional, veto, publishers})),
      places: PLACES.map(({key, kind, name, strong, regional, veto, publishers, members}) => ({key, kind, name, strong, regional: regional || '', veto: veto || '', publishers: publishers || [], ...(members ? {members} : {})}))})};
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.FynxLocal = api;
  api.go = url => { root.location.href = url; };

  /* ---------------- Place page app ---------------- */
  const doc = root.document;
  if (!doc) return;
  const KEY = 'fynx.localNews.v1';
  const load = () => { try { const v = JSON.parse(root.localStorage.getItem(KEY) || 'null'); return v && Array.isArray(v.saved) ? {saved: v.saved.filter(find), home: find(v.home) ? v.home : null} : {saved: [], home: null}; } catch (_) { return {saved: [], home: null}; } };
  const save = v => { try { root.localStorage.setItem(KEY, JSON.stringify(v)); } catch (_) {} };
  const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const pageFor = c => '/news/' + deskOf(c);
  const idOf = c => c.key || c.id;
  // Cities and states share one list; countries and regions share the other.
  const isWorld = c => c.kind === 'country' || c.kind === 'region';
  // Distance only ranks the listed cities. The position is used once to choose a page and is not stored or sent anywhere.
  function nearest(list, coords) {
    const d = (lat, lon) => Math.hypot(lat - coords.latitude, (lon - coords.longitude) * Math.cos(coords.latitude * Math.PI / 180));
    const far = c => c.cities ? Math.min(...c.cities.map(([, lat, lon]) => d(lat, lon))) : d(c.lat, c.lon);
    const best = list.slice().sort((a, b) => far(a) - far(b))[0];
    return {place: best, degrees: far(best)};
  }
  function locateButton(list, status, noun) {
    const b = el('button', 'ln-btn', 'Use my location'); b.type = 'button';
    b.addEventListener('click', () => {
      if (!root.navigator.geolocation) { status.textContent = `Location is not available in this browser. Choose a ${noun} instead.`; return; }
      status.textContent = `Finding the nearest covered ${noun}…`;
      root.navigator.geolocation.getCurrentPosition(p => {
        const {place, degrees} = nearest(list, p.coords);
        if (noun === 'state' && degrees > 8) { status.textContent = 'You seem to be outside the US. Open Country News to choose your country.'; return; }
        api.go(pageFor(place));
      }, () => { status.textContent = `Location was not shared. Choose a ${noun} from the list.`; }, {maximumAge: 600000, timeout: 10000});
    });
    return b;
  }
  // Hubs: a filter for the list, and links to the reader's default and saved places (never redirects on its own).
  const hub = doc.querySelector('[data-local-hub]');
  if (hub) {
    const world = hub.dataset.localHub === 'world', p = load(), mine = p.saved.map(find).filter(c => c && isWorld(c) === world);
    const heading = hub.querySelector('h2');
    const status = el('p', 'ln-status'); status.setAttribute('role', 'status');
    const bar = el('div', 'ln-bar'), field = el('div', 'ln-search ln-filter');
    const label = el('label', 'ln-sr', world ? 'Find a country or region' : 'Find a state or city'); label.htmlFor = 'lnFilter';
    const input = el('input'); input.id = 'lnFilter'; input.type = 'search'; input.autocomplete = 'off'; input.placeholder = world ? 'Find a country or region' : 'Find a state or city';
    const clean = v => v.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
    input.addEventListener('input', () => {
      const q = clean(input.value); let shown = 0;
      for (const li of hub.querySelectorAll('.ln-cities li')) { li.hidden = !!q && !clean(li.textContent).includes(q); if (!li.hidden) shown++; }
      for (const g of hub.querySelectorAll('[data-local-group]')) g.hidden = !g.querySelector('li:not([hidden])');
      status.textContent = shown ? '' : world ? 'No match. Try another country or a region such as Europe.' : 'No match. Try the name of a US state.';
    });
    field.append(label, input); bar.append(field);
    if (!world && STATES.length) bar.append(locateButton(STATES, status, 'state'));
    const tools = [bar, status];
    const home = find(p.home) && isWorld(find(p.home)) === world ? find(p.home) : null;
    if (home || mine.length) {
      const line = el('p', 'ln-mine');
      if (home) line.append('Your default: ', Object.assign(el('a', '', home.name), {href: pageFor(home)}));
      const others = mine.filter(c => c !== home);
      if (others.length) { if (home) line.append(' · '); line.append('Saved: '); others.forEach((c, i) => { if (i) line.append(', '); line.append(Object.assign(el('a', '', c.name), {href: pageFor(c)})); }); }
      tools.unshift(line);
    }
    heading?.after(...tools);
  }
  const host = doc.querySelector('[data-local-news]');
  if (!host) return;
  const current = find(host.dataset.localNews);
  if (!current) return;
  let prefs = load();
  const world = isWorld(current), noun = current.kind || 'city', group = world ? [...COUNTRIES, ...REGIONS] : current.kind ? [...STATES, ...CITIES] : [...CITIES, ...STATES];
  const optionLabel = c => c.kind === 'state' ? c.name + ' (state)' : c.kind ? c.name : c.name + ', ' + c.state;
  const findLabel = world ? 'a country or region' : STATES.length ? 'a state or city' : 'a city';
  function toolbar() {
    const bar = el('div', 'ln-bar');
    const form = el('form', 'ln-search'); form.setAttribute('role', 'search');
    const label = el('label', 'ln-sr', 'Find ' + findLabel); label.htmlFor = 'lnCity';
    const input = el('input'); input.id = 'lnCity'; input.type = 'search'; input.placeholder = 'Search ' + findLabel; input.autocomplete = 'off'; input.setAttribute('list', 'lnCities');
    const list = el('datalist'); list.id = 'lnCities'; for (const c of group) list.append(new Option(optionLabel(c)));
    form.append(label, input, list, Object.assign(el('button', '', 'Go'), {type: 'submit'}));
    form.addEventListener('submit', e => {
      e.preventDefault();
      const typed = input.value.trim().toLowerCase(), q = typed.split(',')[0].replace(/\s*\(state\)$/, '');
      if (!q) return;
      const hit = group.find(c => optionLabel(c).toLowerCase() === typed) || group.find(c => c.name.toLowerCase() === q) || group.find(c => c.name.toLowerCase().startsWith(q));
      if (hit) api.go(pageFor(hit));
      else status.textContent = world ? 'No match. Open All countries to see the full list.' : 'No match. Try the name of a US state, or open All states to see the full list.';
    });
    const id = idOf(current), saved = prefs.saved.includes(id);
    const saveBtn = el('button', 'ln-btn', saved ? '★ Saved' : '☆ Save ' + noun); saveBtn.type = 'button'; saveBtn.setAttribute('aria-pressed', String(saved));
    saveBtn.addEventListener('click', () => {
      prefs = load();
      prefs.saved = prefs.saved.includes(id) ? prefs.saved.filter(x => x !== id) : [...prefs.saved, id].slice(-12);
      save(prefs); draw();
    });
    const isHome = prefs.home === id;
    const homeBtn = el('button', 'ln-btn', isHome ? `Default ${noun} ✓` : 'Make default'); homeBtn.type = 'button'; homeBtn.setAttribute('aria-pressed', String(isHome));
    homeBtn.addEventListener('click', () => { prefs = load(); prefs.home = prefs.home === id ? null : id; if (prefs.home && !prefs.saved.includes(id)) prefs.saved.push(id); save(prefs); draw(); });
    const status = el('p', 'ln-status'); status.setAttribute('role', 'status');
    const chips = el('nav', 'ln-chips'); chips.setAttribute('aria-label', world ? 'Related countries and regions' : 'Your cities and states');
    const mine = prefs.saved.map(find).filter(c => c && isWorld(c) === world);
    // Cities show the reader's saved places, or every covered city. A state adds its covered cities, a country its
    // regions, and a region its countries.
    const near = noun === 'city' ? (mine.length ? mine : CITIES) : [current, ...(noun === 'state' ? CITIES.filter(c => c.state === current.state)
      : noun === 'country' ? REGIONS.filter(x => x.members.includes(current.key)) : COUNTRIES.filter(c => current.members.includes(c.key))), ...mine];
    for (const c of new Set(near)) { const a = el('a', c === current ? 'is-current' : '', c.name + (noun === 'state' && !c.kind && c.name === current.name ? ' City' : '') + (prefs.home === idOf(c) ? ' ⌂' : '')); a.href = pageFor(c); if (c === current) a.setAttribute('aria-current', 'page'); chips.append(a); }
    if (world || STATES.length) { const all = el('a', 'ln-all', world ? 'All countries' : 'All states'); all.href = world ? '/news/country-news' : '/news/local-news'; chips.append(all); }
    bar.append(form, saveBtn, homeBtn);
    if (!world) bar.append(locateButton(noun === 'city' ? CITIES : STATES, status, noun));
    return [bar, chips, status];
  }
  async function getJSON(url) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = setTimeout(() => ctl?.abort(), 10000);
    try { const r = await fetch(url, {headers: {Accept: 'application/geo+json'}, signal: ctl?.signal}); return r.ok ? await r.json() : null; } catch (_) { return null; } finally { clearTimeout(t); }
  }
  const weatherBox = el('section', 'ln-weather'); weatherBox.setAttribute('aria-label', current.name + ' weather');
  weatherBox.id = 'ln-weather';
  const spots = (current.cities || [[current.name, current.lat, current.lon, current.tz]]).map(([name, lat, lon, tz]) => ({name, lat, lon, tz}));
  let spot = spots[0], weatherRun = 0;
  // A state, country or region shows one city at a time, with a button for each of its main cities.
  function weatherHead() {
    const head = [el('h2', '', current.name + ' weather')];
    if (current.cities) {
      const row = el('div', 'ln-spots'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Choose a city for the forecast');
      for (const c of spots) {
        const b = el('button', 'ln-spot', c.name); b.type = 'button'; b.setAttribute('aria-pressed', String(c === spot));
        b.addEventListener('click', () => { spot = c; weather().then(() => [...weatherBox.querySelectorAll('.ln-spot')].find(x => x.textContent === c.name)?.focus({preventScroll: true})); });
        row.append(b);
      }
      head.push(row);
    }
    return head;
  }
  const SKY = [[/thunder/, 'Thunderstorms'], [/heavysnow/, 'Heavy snow'], [/lightsnow/, 'Light snow'], [/snow/, 'Snow'], [/sleet/, 'Sleet'], [/heavyrain/, 'Heavy rain'], [/lightrain/, 'Light rain'], [/rain/, 'Rain'], [/fog/, 'Fog'], [/partlycloudy/, 'Partly cloudy'], [/cloudy/, 'Cloudy'], [/fair/, 'Mostly clear'], [/clearsky/, 'Clear']];
  const sky = code => (SKY.find(([re]) => re.test(code || '')) || [])[1] || '';
  const celsius = n => Math.round(n) + '°C', fahrenheit = n => Math.round(n * 1.8 + 32) + '°F';
  const unit = current.iso2 === 'US' ? fahrenheit : celsius;
  /** Outside the National Weather Service: MET Norway's global forecast through the FYNX weather gateway. */
  async function worldWeather(run) {
    let data = null;
    try { data = await root.FynxCoverage.load({kind: 'forecast', lat: spot.lat.toFixed(3), lon: spot.lon.toFixed(3)}); } catch (_) { /* Shown as unavailable below. */ }
    if (run !== weatherRun) return;
    weatherBox.replaceChildren(...weatherHead());
    weatherBox.classList.remove('is-loading');
    const at = Date.now(), hours = (Array.isArray(data?.hours) ? data.hours : []).filter(h => Number.isFinite(h?.temp) && Date.parse(h.time) > at - 3600000);
    const now = hours[0] && Date.parse(hours[0].time) <= at + 3600000 ? hours[0] : null;
    if (!now) weatherBox.append(el('p', 'ln-note', 'The forecast is unavailable right now.'));
    else {
      const n = el('p', 'ln-now');
      n.append(el('strong', '', unit(now.temp)), el('span', '', ` ${unit === celsius ? fahrenheit(now.temp) : celsius(now.temp)} · ${spot.name} · ${sky(now.icon)}${Number.isFinite(now.wind) ? ` · wind ${Math.round(now.wind * 3.6)} km/h` : ''}`));
      const ol = el('ol', 'ln-hours');
      for (const h of hours.slice(0, 12)) { const li = el('li'); li.append(el('span', '', new Date(h.time).toLocaleTimeString([], {hour: 'numeric', timeZone: spot.tz})), el('b', '', unit(h.temp).slice(0, -1)), el('small', '', Number.isFinite(h.rain) ? Math.round(h.rain) + '%' : '')); ol.append(li); }
      const days = new Map();
      for (const h of hours) { const key = new Date(h.time).toLocaleDateString('en-CA', {timeZone: spot.tz}); if (!days.has(key)) days.set(key, []); days.get(key).push(h); }
      const ul = el('ul', 'ln-days');
      for (const list of [...days.values()].slice(0, 7)) {
        const temps = list.map(h => h.temp), noon = list.reduce((a, b) => { const off = h => Math.abs(Number(new Date(h.time).toLocaleTimeString('en-GB', {hour: '2-digit', timeZone: spot.tz}).slice(0, 2)) - 13); return off(b) < off(a) ? b : a; });
        const li = el('li'); li.append(el('span', '', new Date(noon.time).toLocaleDateString([], {weekday: 'long', timeZone: spot.tz})), el('b', '', unit(Math.max(...temps)).slice(0, -1) + ' / ' + unit(Math.min(...temps)).slice(0, -1)), el('small', '', sky(noon.icon))); ul.append(li);
      }
      weatherBox.append(n, ol, ul);
    }
    const updated = Date.parse(data?.updated), src = el('p', 'ln-note');
    src.append('Source: ', Object.assign(el('a', '', 'MET Norway'), {href: 'https://www.met.no/en', rel: 'noopener'}), ' (CC BY 4.0)', Number.isFinite(updated) ? ` · updated ${new Date(updated).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: spot.tz})} local time` : '',
      '. Official warnings: ', Object.assign(el('a', '', 'WMO Severe Weather Information Centre'), {href: 'https://severeweather.wmo.int/', rel: 'noopener'}));
    weatherBox.append(src);
  }
  const alertArea = current.kind === 'state' ? `area=${current.state}` : `point=${current.lat},${current.lon}`;
  // A statewide feed repeats one event for many counties: show each event once, most severe first, with its areas.
  const SEVERITY = ['Extreme', 'Severe', 'Moderate', 'Minor'];
  function groupAlerts(list) {
    if (current.kind !== 'state') return list;
    const groups = new Map();
    for (const a of list) { const g = groups.get(a.event); if (g) { g.areas++; g.where.push(a.areaDesc); } else groups.set(a.event, {...a, areas: 1, where: [a.areaDesc]}); }
    const rank = a => { const i = SEVERITY.indexOf(a.severity); return i < 0 ? 9 : i; };
    return [...groups.values()].sort((a, b) => rank(a) - rank(b) || b.areas - a.areas);
  }
  async function weather() {
    const run = ++weatherRun;
    weatherBox.classList.add('is-loading');
    weatherBox.replaceChildren(...weatherHead(), el('p', 'ln-note', world ? 'Loading the forecast…' : 'Loading the National Weather Service forecast…'));
    if (world) return worldWeather(run);
    const point = await getJSON(`https://api.weather.gov/points/${spot.lat},${spot.lon}`);
    const [daily, hourly, alerts] = await Promise.all([
      point?.properties?.forecast ? getJSON(point.properties.forecast) : null,
      point?.properties?.forecastHourly ? getJSON(point.properties.forecastHourly) : null,
      getJSON(`https://api.weather.gov/alerts/active?${alertArea}`)
    ]);
    if (run !== weatherRun) return;
    weatherBox.replaceChildren(...weatherHead());
    weatherBox.classList.remove('is-loading');
    const active = groupAlerts((alerts?.features || []).map(f => f.properties).filter(p => p && p.event));
    if (active.length) {
      const box = el('div', 'ln-alerts'); box.setAttribute('role', 'alert');
      for (const a of active.slice(0, current.kind === 'state' ? 6 : 4)) { const d = el('details'); d.append(el('summary', '', `${a.event} · ${a.severity || ''} · until ${a.ends || a.expires ? new Date(a.ends || a.expires).toLocaleString([], {weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: spot.tz}) : 'further notice'}${a.areas > 1 ? ` · ${a.areas} notices` : ''}`), el('p', '', a.where ? [...new Set(a.where)].join('; ').slice(0, 500) : a.headline || ''), el('p', 'ln-note', (a.instruction || '').slice(0, 600))); box.append(d); }
      weatherBox.append(box);
    } else if (alerts) weatherBox.append(el('p', 'ln-ok', current.kind === 'state' ? `No active National Weather Service alerts in ${current.name}.` : 'No active National Weather Service alerts.'));
    const now = hourly?.properties?.periods?.[0];
    if (now) { const n = el('p', 'ln-now'); n.append(el('strong', '', `${now.temperature}°${now.temperatureUnit}`), el('span', '', ` ${current.cities ? spot.name + ' · ' : ''}${now.shortForecast} · wind ${now.windSpeed} ${now.windDirection}`)); weatherBox.append(n); }
    const hours = (hourly?.properties?.periods || []).slice(0, 12);
    if (hours.length) { const ol = el('ol', 'ln-hours'); for (const h of hours) { const li = el('li'); li.append(el('span', '', new Date(h.startTime).toLocaleTimeString([], {hour: 'numeric', timeZone: spot.tz})), el('b', '', h.temperature + '°'), el('small', '', h.probabilityOfPrecipitation?.value != null ? h.probabilityOfPrecipitation.value + '%' : '')); ol.append(li); } weatherBox.append(ol); }
    const days = (daily?.properties?.periods || []).filter(p => p.isDaytime).slice(0, 7);
    if (days.length) { const ul = el('ul', 'ln-days'); for (const d of days) { const li = el('li'); li.append(el('span', '', d.name), el('b', '', `${d.temperature}°`), el('small', '', d.shortForecast)); ul.append(li); } weatherBox.append(ul); }
    if (!now && !days.length) weatherBox.append(el('p', 'ln-note', 'The National Weather Service forecast is unavailable right now.'));
    const updated = daily?.properties?.updateTime || daily?.properties?.generatedAt;
    const src = el('p', 'ln-note'); src.append('Source: ', Object.assign(el('a', '', 'National Weather Service'), {href: `https://forecast.weather.gov/MapClick.php?lat=${spot.lat}&lon=${spot.lon}`, rel: 'noopener'}), updated ? ` · updated ${new Date(updated).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: spot.tz})}` : '');
    weatherBox.append(src);
  }
  /* ---------- States, countries and regions: videos, information and wire headlines ---------- */
  const DATA = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/world-data/';
  const FEED = (/(^|\.)vercel\.app$/.test(root.location.hostname) ? '' : 'https://fynxfinanceworld.vercel.app') + '/fn/feed.js?';
  const panel = (id, title) => { const box = el('section', 'ln-panel'); box.id = id; const h = el('h2', '', title); h.id = id + '-title'; box.setAttribute('aria-labelledby', h.id); box.append(h, el('p', 'ln-note', 'Loading…')); return box; };
  const fill = (box, ...nodes) => box.replaceChildren(box.firstElementChild, ...nodes);
  const link = (text, href, external) => { const a = el('a', '', text); a.href = href; if (external) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } return a; };
  const shortDate = value => new Date(value).toLocaleDateString([], {month: 'short', day: 'numeric', year: 'numeric'});
  const videoBox = panel('ln-videos', current.name + ' videos'), infoBox = panel('ln-info', 'About ' + current.name), wireBox = panel('ln-wire', 'More ' + current.name + ' headlines');
  /** Videos from the publishers in the FYNX video feed whose title or description names the place. */
  async function videos() {
    const data = await getJSON(FEED + new URLSearchParams({kind: 'watch', q: current.video || current.name}));
    const names = v => accepts({title: String(v.title || '')}, current.key) || accepts({title: String(v.description || '')}, current.key);
    const list = (Array.isArray(data?.items) ? data.items : []).filter(v => /^[\w-]{11}$/.test(v?.id || '') && v.title && names(v) && (v.live || Date.now() - Date.parse(v.publishedAt) < 366 * 864e5)).slice(0, 8);
    if (!list.length) { const p = el('p', 'ln-note', data ? `No recent videos about ${current.name} from the publishers FYNX follows. ` : 'Videos are unavailable right now. '); p.append(link('Browse all videos', '/video')); fill(videoBox, p); return; }
    const grid = el('ul', 'ln-videos');
    for (const v of list) {
      const li = el('li'), frame = el('div', 'ln-video'), play = el('button', 'ln-play'); play.type = 'button'; play.setAttribute('aria-label', 'Play video: ' + v.title);
      const img = el('img'); img.src = `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`; img.alt = ''; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
      play.append(img, el('span', 'ln-play-icon', '▶'), ...(v.live ? [el('span', 'ln-length', 'LIVE')] : v.length ? [el('span', 'ln-length', v.length)] : []));
      play.addEventListener('click', () => {
        const player = el('iframe'); player.src = `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&playsinline=1&rel=0`; player.title = v.title; player.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; player.allowFullscreen = true; player.referrerPolicy = 'strict-origin-when-cross-origin';
        frame.replaceChildren(player); player.focus();
      });
      frame.append(play);
      li.append(frame, el('h3', '', v.title), el('p', 'ln-note', `${v.show || v.publisher} · ${v.live ? 'Live now' : (v.approx ? 'about ' : '') + shortDate(v.publishedAt)}`));
      grid.append(li);
    }
    const src = el('p', 'ln-note', 'Videos play from YouTube. '); src.append(link('All videos', '/video'));
    fill(videoBox, grid, src);
  }
  function facts(rows) { const dl = el('dl', 'ln-facts'); for (const [name, value, note] of rows) { const dd = el('dd', '', value); if (note) dd.append(el('small', '', note)); dl.append(el('dt', '', name), dd); } return dl; }
  const month = value => new Date(value + '-15T12:00:00Z').toLocaleDateString([], {month: 'short', year: 'numeric'});
  async function stateInfo() {
    getJSON(DATA + current.key + '.json').then(data => headlines(data?.news || null));
    const all = await getJSON(DATA + 'states.json'), data = all?.states?.[current.state];
    const rows = [['Capital', current.capital], ['Postal code', current.state]];
    const jobs = (data?.unemployment || []).filter(p => Number.isFinite(p?.value)), last = jobs.at(-1);
    if (last) { const [y, m] = last.date.split('-'), before = jobs.find(p => p.date === `${y - 1}-${m}`); rows.push(['Unemployment rate', last.value + '%', ` ${month(last.date)}${before ? `, ${before.value}% a year earlier` : ''}`]); }
    const nodes = [facts(rows)];
    if (data) {
      nodes.push(el('h3', '', 'Federal disaster declarations'));
      if (data.disasters?.length) { const ul = el('ul', 'ln-list'); for (const d of data.disasters.slice(0, 5)) { const li = el('li'); li.append(link(`${d.type}: ${String(d.title).toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase())}`, 'https://www.fema.gov/disaster/' + encodeURIComponent(d.number), true), el('small', '', ' ' + shortDate(d.date + 'T12:00:00Z'))); ul.append(li); } nodes.push(ul); }
      else nodes.push(el('p', 'ln-note', 'None in the last 120 days.'));
      nodes.push(el('p', 'ln-note', 'Sources: US Bureau of Labor Statistics (seasonally adjusted) and FEMA' + (all.generatedAt ? `, retrieved ${shortDate(all.generatedAt)}.` : '.')));
    } else nodes.push(el('p', 'ln-note', 'State statistics are unavailable right now.'));
    fill(infoBox, ...nodes);
  }
  const compact = n => new Intl.NumberFormat('en', {notation: 'compact', maximumFractionDigits: 2}).format(n);
  const INDICATORS = [['population', 'Population', compact], ['gdp', 'GDP (US$)', n => '$' + compact(n)], ['gdpPerCapita', 'GDP per person (US$)', n => '$' + Math.round(n).toLocaleString('en')], ['growth', 'GDP growth', n => n.toFixed(1) + '%'], ['inflation', 'Inflation', n => n.toFixed(1) + '%'], ['unemployment', 'Unemployment', n => n.toFixed(1) + '%']];
  // The hourly job already keeps only headlines about this place (scripts/refresh-world-data.cjs).
  function headlines(news) {
    const items = (news?.items || []).filter(i => i?.title && /^https:\/\//.test(i.url || '') && Number.isFinite(Date.parse(i.publishedAt))).sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    if (!items.length) { fill(wireBox, el('p', 'ln-note', news ? 'No other headlines in the latest hourly check.' : 'These headlines are unavailable right now.')); return; }
    const ul = el('ul', 'ln-list ln-wire');
    for (const i of items) { const li = el('li'); li.append(link(i.title, i.url, true), el('small', '', `${i.source || 'Publisher'} · ${new Date(i.publishedAt).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'})}`)); ul.append(li); }
    fill(wireBox, ul, el('p', 'ln-note', `Found through ${news.source || 'Google News'}. Links open the publisher's story.`));
  }
  async function worldInfo() {
    let data = await getJSON(DATA + current.key + '.json');
    // Existing world snapshots also work before the publisher's first combined region refresh.
    if (!data && current.combined) {
      const snapshot = await getJSON(DATA + 'countries.json');
      if (snapshot?.countries) {
        const members = {}, items = [], seen = new Set();
        for (const c of COUNTRIES.filter(x => current.members.includes(x.key))) {
          const source = snapshot.countries[c.iso2];
          members[c.iso2] = {population: source?.data?.population?.value, gdp: source?.data?.gdp?.value};
          for (const item of (source?.news?.items || []).filter(i => accepts(i,c.key)).slice(0,2)) {
            if (!item.title || seen.has(item.title)) continue;
            seen.add(item.title); items.push(item);
          }
        }
        items.sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt));
        data = {members, news:{items:items.slice(0,20), source:'Google News'}};
      }
    }
    headlines(data?.news || null);
    const nodes = [];
    if (noun === 'country') {
      const rows = [['Capital', current.capital]];
      for (const [key, name, format] of INDICATORS) { const v = data?.data?.[key]; if (Number.isFinite(v?.value)) rows.push([name, format(v.value), ' ' + v.year]); }
      nodes.push(facts(rows));
      if (rows.length === 1) nodes.push(el('p', 'ln-note', data ? 'The World Bank does not publish figures for this place.' : 'Country statistics are unavailable right now.'));
    } else {
      const table = el('table', 'ln-table'), head = el('tr'); for (const t of ['Country', 'Population', 'GDP (US$)']) { const th = el('th', '', t); th.scope = 'col'; head.append(th); }
      const body = el('tbody');
      for (const c of COUNTRIES.filter(x => current.members.includes(x.key))) {
        const row = data?.members?.[c.iso2], tr = el('tr'), th = el('th'); th.scope = 'row'; th.append(link(c.name, pageFor(c)));
        tr.append(th, el('td', '', Number.isFinite(row?.population) ? compact(row.population) : '—'), el('td', '', Number.isFinite(row?.gdp) ? '$' + compact(row.gdp) : '—')); body.append(tr);
      }
      const thead = el('thead'); thead.append(head); table.append(thead, body); nodes.push(table);
    }
    if (data) nodes.push(el('p', 'ln-note', 'Source: World Bank Open Data, most recent year available.'));
    fill(infoBox, ...nodes);
  }
  function extras() {
    if (!current.kind) return;
    const layout = doc.querySelector('.newsroom-layout'), after = el('div', 'ln-extra');
    after.append(videoBox, wireBox, ...(rail ? [] : [infoBox]));
    if (rail) weatherBox.after(infoBox);
    (layout || host).after(after);
    videos(); world ? worldInfo() : stateInfo();
  }
  function jumps() {
    const nav = el('nav', 'ln-jumps'); nav.setAttribute('aria-label', 'On this page');
    const news = doc.querySelector('.newsroom-section-label')?.id;
    for (const [text, id] of [['News', news], ['Videos', 'ln-videos'], ['Weather', 'ln-weather'], ['Information', 'ln-info']]) if (id) nav.append(link(text, '#' + id));
    return nav;
  }
  // Topic filters for the story list rendered by newsroom-page.js.
  const filters = el('div', 'ln-topics'); filters.setAttribute('role', 'group'); filters.setAttribute('aria-label', 'Filter local stories');
  let topic = 'all';
  const allLabel = world ? 'All news' : 'All local';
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
    empty.textContent = label ? `No ${current.name} stories about ${label.toLowerCase()} in the current index. Choose ${allLabel} to see every story.` : '';
  }
  for (const [k, label] of [['all', allLabel], ...TOPICS.map(([k, l]) => [k, world ? l.replace('Local sports', 'Sports') : l])]) { const b = el('button', 'ln-topic', label); b.type = 'button'; b.dataset.topic = k; b.addEventListener('click', () => { topic = k; applyTopic(); }); filters.append(b); }
  const stories = doc.querySelector('[data-newsroom-stories]');
  if (stories && typeof MutationObserver === 'function') new MutationObserver(() => applyTopic()).observe(stories, {childList: true, subtree: true, attributes: true, attributeFilter: ['aria-busy']});
  // Weather sits at the top of the right rail (below the stories on phones), so loading it never pushes the
  // city tools or the story list down. Without a rail it follows the tools.
  const rail = root.matchMedia?.('(min-width: 801px)').matches ? doc.querySelector('.newsroom-rail') : null;
  if (rail) { weatherBox.classList.add('ln-weather-rail'); rail.prepend(weatherBox); }
  // The edition picker does not change what a place page shows.
  if (current.kind) doc.querySelector('.newsroom-edition-context')?.classList.add('ln-hidden');
  const jumpNav = current.kind ? [jumps()] : [];
  function draw() { prefs = load(); host.replaceChildren(...toolbar(), ...jumpNav, ...(rail ? [] : [weatherBox]), filters, empty); applyTopic(); }
  draw(); weather(); extras();
})(typeof window === 'undefined' ? globalThis : window);
