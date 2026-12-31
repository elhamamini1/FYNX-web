/* FYNX My Home: the preference format and the matching rules. No DOM and no network, so the browser, the tests and
 * (later) the iOS app can share one behaviour. The format is described in docs/home-views.md.
 *
 * A follow is one rule. Every part that is present must match (place AND topic AND phrase AND symbol).
 * Separate follows are alternatives: a story qualifies when any one rule accepts it.
 *   place   a FYNX place key ("state-idaho", "local-boise", "country-afghanistan", "region-europe") or a country
 *           without a desk ("iso-GE")
 *   town    a town, province or area inside `place`, matched by name
 *   topic   an id from assets/data/home-topics.json
 *   phrase  the reader's own words
 *   symbol  an instrument from the Home desk list */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxHomeViewsCore = api;
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const VERSION = 1, FIELD = 'homeViews', DAY = 86400000;
  const LIMIT = {follows: 60, timelines: 20, rules: 20, sources: 60, feedback: 80, name: 40, phrase: 60, instruments: 12, bytes: 40000};
  const VIEWS = ['global', 'for-you', 'interests'];
  // Sections a reader can hide or move in personal views, in today's order.
  const SECTIONS = Object.freeze([['briefing', 'Your briefing'], ['front', 'Top stories, Latest and Markets'], ['more', 'More reporting'], ['edge', 'Your FYNX edge'], ['tv', 'Watch & listen'], ['calendar', 'Economic calendar and journal'], ['desk', 'Your desk and Market pulse'], ['topics', 'By interest'], ['resources', 'Quick access and recent'], ['learning', 'Lessons and tools']].map(([id, label]) => Object.freeze({id, label})));
  const TYPES = Object.freeze([['news', 'News'], ['video', 'Videos and podcasts'], ['calendar', 'Economic calendar'], ['markets', 'Markets'], ['learning', 'Lessons and tools']].map(([id, label]) => Object.freeze({id, label})));
  const SYMBOL_TERMS = Object.freeze({
    AAPL: 'Apple(?! (?:pie|cider|orchard|picking|butter)s?)|AAPL|iPhones?', MSFT: 'Microsoft|MSFT', NVDA: 'Nvidia|NVDA', AMZN: 'Amazon(?! (?:rainforest|river|basin|jungle))|AMZN|AWS', GOOGL: 'Alphabet Inc|Google|GOOGL?', META: 'Meta Platforms|Facebook|Instagram|WhatsApp',
    TSLA: 'Tesla|TSLA', JPM: 'JP ?Morgan|JPM', V: 'Visa Inc|Visa(?= (?:shares|stock|earnings|card))', WMT: 'Walmart|WMT', XOM: 'Exxon\\w*|XOM', JNJ: 'Johnson & Johnson|J&J', 'BRK-B': 'Berkshire Hathaway|Buffett', AVGO: 'Broadcom|AVGO', COST: 'Costco', NFLX: 'Netflix|NFLX', AMD: 'AMD|Advanced Micro Devices', DIS: 'Disney', KO: 'Coca-Cola', BAC: 'Bank of America|BofA',
    SPY: 'S&P 500|SPY', QQQ: 'Nasdaq[- ]100|QQQ|Nasdaq', IWM: 'Russell 2000|IWM', DIA: 'Dow Jones|the Dow', VTI: 'total stock market|VTI', TLT: 'Treasury bonds?|Treasury yields?|Treasuries|TLT', GLD: 'gold prices?|bullion|spot gold|gold (?:futures|rises|falls|hits|slips|climbs|rally)', XLF: 'bank stocks|bank shares|financial stocks', XLK: 'tech stocks|technology stocks|chip stocks', XLE: 'energy stocks|oil stocks',
    'BTC-USD': 'Bitcoin\\w*|BTC', 'ETH-USD': 'Ethereum|Ether|ETH', 'SOL-USD': 'Solana', 'LTC-USD': 'Litecoin', 'EURUSD=X': 'EUR/USD|euro (?:rises|falls|slips|gains|hits|exchange)|the euro', 'GBPUSD=X': 'GBP/USD|sterling|British pound|the pound', 'JPY=X': 'USD/JPY|yen', 'AUDUSD=X': 'AUD/USD|Australian dollar|Aussie dollar', 'CAD=X': 'USD/CAD|Canadian dollar|loonie', 'CHF=X': 'USD/CHF|Swiss franc'});
  const SYMBOL_DESKS = {Crypto: ['crypto'], FX: ['forex'], ETFs: ['markets'], Stocks: ['us-companies', 'technology']};
  // Economies whose releases the FYNX calendar publishes.
  const EURO = ['AT', 'BE', 'BG', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK'];
  const CURRENCY = {US: 'USD', GB: 'GBP', JP: 'JPY', CN: 'CNY', AU: 'AUD', NZ: 'NZD', CA: 'CAD', CH: 'CHF', IN: 'INR', ...Object.fromEntries(EURO.map(c => [c, 'EUR']))};
  const MACRO = new Set(['economics', 'macro', 'inflation-prices', 'central-banks', 'federal-reserve', 'employment', 'world-economy', 'us-economy', 'forex']);
  // Countries that share a name with somewhere else need more than the name.
  const COUNTRY_TERMS = {GE: 'republic of georgia|tbilisi|batumi|georgian (?:dream|government|parliament|president|prime minister|opposition|lari|protest\\w*)|south ossetia|abkhazia', JO: 'amman|jordanian\\w*|kingdom of jordan', TD: 'chadian\\w*|n.djamena|(?:in|from|to) chad', TR: 'türkiye|turkish|ankara|istanbul', MT: 'maltese|valletta|malta'};
  const SHARED_TOWNS = new Set(['paris', 'london', 'springfield', 'portland', 'birmingham', 'cambridge', 'columbus', 'manchester', 'georgia', 'washington', 'athens', 'rome', 'moscow', 'berlin', 'dublin', 'victoria', 'valencia', 'cordoba', 'granada', 'santiago', 'san jose', 'san juan', 'santa cruz', 'hamilton', 'kingston', 'lincoln', 'jackson', 'aurora', 'richmond', 'florence', 'vienna', 'geneva', 'naples', 'melbourne', 'perth', 'newcastle', 'york', 'boston', 'hyderabad', 'tripoli', 'alexandria', 'salem', 'arlington', 'franklin', 'clinton', 'madison', 'burlington', 'dover', 'lebanon', 'cuba', 'peru', 'mexico']);

  const object = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const text = (v, max) => typeof v === 'string' ? v.normalize('NFC').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
  const fold = v => String(v ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim();
  const escape = v => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const cache = new Map();
  function rx(source, flags = 'iu') { const k = flags + source; if (!cache.has(k)) { if (cache.size > 500) cache.clear(); cache.set(k, new RegExp('(?:^|[^\\p{L}\\p{N}])(?:' + source + ')(?=$|[^\\p{L}\\p{N}])', flags)); } return cache.get(k); }
  function topicRx(source) { const k = 't:' + source; if (!cache.has(k)) cache.set(k, new RegExp('(?:^|[^\\w])(?:' + source + ')(?!\\w)', 'i')); return cache.get(k); }
  // Scripts written without spaces (Chinese, Japanese, Thai…) have no word edges to look for.
  const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
  /** Whole words, accents and case ignored. Two or three capitals ("ID", "AI") must be written in capitals. */
  function names(phrase, value) {
    const p = String(phrase || '').normalize('NFC').trim(), v = String(value || '').normalize('NFC');
    if (!p || !v) return false;
    if (UNSPACED.test(p)) return fold(v).includes(fold(p));
    if (/^[A-Z]{2,3}$/.test(p)) return rx(p, 'u').test(v);
    return rx(escape(fold(p))).test(fold(v));
  }

  /* ---------- the record ---------- */
  const PLACE = /^(?:(?:state|country|region|local)-[a-z0-9-]{2,40}|iso-[A-Z]{2})$/;
  function rule(value) {
    if (!object(value)) return null;
    const r = {};
    if (typeof value.place === 'string' && PLACE.test(value.place)) r.place = value.place;
    const town = text(value.town, LIMIT.phrase); if (town && r.place) r.town = town;
    if (typeof value.topic === 'string' && /^[a-z0-9-]{2,40}$/.test(value.topic)) r.topic = value.topic;
    const phrase = text(value.phrase, LIMIT.phrase); if (phrase.length > 1) r.phrase = phrase;
    if (typeof value.symbol === 'string' && Object.hasOwn(SYMBOL_TERMS, value.symbol)) r.symbol = value.symbol;
    // A part this version cannot read must never widen the rule: refuse the whole rule instead of dropping the part.
    for (const k of ['place', 'town', 'topic', 'phrase', 'symbol']) if (value[k] != null && value[k] !== '' && !r[k]) return null;
    return Object.keys(r).length ? r : null;
  }
  const slug = v => { const s = fold(v).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); if (/^[\x20-\x7e]*$/.test(fold(v)) && s) return s.slice(0, 40); let h = 5381; for (const c of fold(v)) h = (h * 33 ^ c.codePointAt(0)) >>> 0; return 'u' + h.toString(36); };
  /** The same rule always has the same id, on every device, so a follow is never saved twice. */
  function ruleId(value) { const r = rule(value); return r ? ['place', 'town', 'topic', 'phrase', 'symbol'].filter(k => r[k]).map(k => ({place: 'p', town: 'tn', topic: 'tc', phrase: 'q', symbol: 's'}[k]) + '.' + (k === 'place' ? r[k] : slug(r[k]))).join('_') : null; }
  const number = (v, d = 0) => Number.isFinite(v) ? v : d;
  function viewId(value, timelines) {
    if (VIEWS.includes(value)) return value;
    const id = typeof value === 'string' && value.startsWith('timeline:') ? value.slice(9) : null;
    return id && timelines?.[id] ? value : null;
  }
  const empty = () => ({v: VERSION, view: null, startup: null, follows: {}, timelines: {}, sections: {}, instruments: {}, sources: {}, feedback: {}, useHistory: false, askContext: true});
  const entries = (o, max) => object(o) ? Object.entries(o).filter(([k, v]) => object(v) && !['__proto__', 'constructor', 'prototype'].includes(k)).slice(0, max) : [];
  /** Reads a saved record. Anything invalid is left out; a removed item is stored as null. */
  function read(value) {
    const s = empty();
    if (!object(value) || (value.v != null && value.v !== VERSION)) return s;
    for (const [, f] of entries(value.follows, 500)) { const r = rule(f.rule), id = r && ruleId(r); if (id) s.follows[id] = {rule: r, at: number(f.at), order: number(f.order, 1e6), pinned: f.pinned === true}; if (Object.keys(s.follows).length >= LIMIT.follows) break; }
    for (const [id, t] of entries(value.timelines, 200)) {
      const name = text(t.name, LIMIT.name); if (!name || !/^[a-z0-9-]{1,40}$/.test(id)) continue;
      const rules = {}; for (const [, v] of entries(t.rules, LIMIT.rules)) { const r = rule(v), rid = r && ruleId(r); if (rid) rules[rid] = r; }
      s.timelines[id] = {name, rules, at: number(t.at), order: number(t.order, 1e6), pinned: t.pinned === true, types: Object.fromEntries(TYPES.map(({id: k}) => [k, t.types?.[k] !== false]))};
      if (Object.keys(s.timelines).length >= LIMIT.timelines) break;
    }
    for (const {id} of SECTIONS) { const v = value.sections?.[id]; if (object(v)) s.sections[id] = {hidden: v.hidden === true, order: Number.isFinite(v.order) ? v.order : null}; }
    if (object(value.instruments)) for (const [k, v] of Object.entries(value.instruments).filter(([k, v]) => Object.hasOwn(SYMBOL_TERMS, k) && Number.isFinite(v)).slice(0, LIMIT.instruments)) s.instruments[k] = v;
    if (object(value.sources)) for (const [k, v] of Object.entries(value.sources).filter(([, v]) => v === true)) { const host = decodeHost(k); if (host) s.sources[host] = v; }
    for (const [k, v] of entries(value.feedback, 400).sort((a, b) => number(b[1].at) - number(a[1].at)).slice(0, LIMIT.feedback)) if (/^[a-f0-9A-Z_-]{6,64}$/i.test(k) && (v.dir === 1 || v.dir === -1)) s.feedback[k] = {dir: v.dir, at: number(v.at), topics: Array.isArray(v.topics) ? v.topics.filter(t => typeof t === 'string').slice(0, 6) : [], source: text(v.source, 80), title: text(v.title, 140)};
    s.view = viewId(value.view, s.timelines); s.startup = viewId(value.startup, s.timelines);
    s.useHistory = value.useHistory === true; s.askContext = value.askContext !== false;
    return s;
  }
  // Account records are merged field by field, and a dot in a field name is unsafe in Firestore paths.
  const encodeHost = h => h.replace(/\./g, '~'), decodeHost = h => { const v = h.replace(/~/g, '.'); return /^[a-z0-9.-]{3,80}$/.test(v) ? v : null; };
  const encodeSources = s => Object.fromEntries(Object.entries(s).map(([k, v]) => [encodeHost(k), v]));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /** The smallest change that turns `before` into `after`. Removed items become null, so another device's edits to
   *  other items survive the account's field-by-field merge. */
  function diff(before, after) {
    const out = {};
    for (const k of ['view', 'startup', 'useHistory', 'askContext']) if (before[k] !== after[k]) out[k] = after[k];
    for (const k of ['follows', 'timelines', 'sections', 'instruments', 'sources', 'feedback']) {
      const a = k === 'sources' ? encodeSources(before[k]) : before[k], b = k === 'sources' ? encodeSources(after[k]) : after[k], part = {};
      for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (!(id in b)) part[id] = null;
        else if (!same(a[id], b[id])) {
          part[id] = b[id];
          if (k === 'timelines' && a[id]) { const {rules, ...rest} = b[id], gone = Object.fromEntries(Object.keys(a[id].rules).filter(r => !rules[r]).map(r => [r, null])); part[id] = {...Object.fromEntries(Object.entries(rest).filter(([f, v]) => !same(a[id][f], v))), ...(same(a[id].rules, rules) ? {} : {rules: {...Object.fromEntries(Object.entries(rules).filter(([r]) => !a[id].rules[r])), ...gone}})}; }
        }
      }
      if (Object.keys(part).length) out[k] = part;
    }
    return Object.keys(out).length ? {v: VERSION, ...out} : null;
  }
  function merge(a, b) { if (b === null) return null; const n = object(a) ? JSON.parse(JSON.stringify(a)) : {}; for (const [k, v] of Object.entries(b)) { if (['__proto__', 'constructor', 'prototype'].includes(k)) continue; n[k] = object(v) ? merge(n[k], v) : v; } return n; }
  const sorted = map => Object.entries(map).map(([id, v]) => ({id, ...v})).sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.order - b.order || a.at - b.at || (a.id < b.id ? -1 : 1));
  const hasInterests = s => Object.keys(s.follows).length > 0;
  /** The view a page opens with: a pinned start-up view, then the last one chosen, then Global. */
  const opening = s => s.startup || s.view || 'global';
  function activeRules(s, view) {
    if (view === 'global') return [];
    if (view.startsWith('timeline:')) return Object.entries(s.timelines[view.slice(9)]?.rules || {}).map(([id, r]) => ({id, rule: r, pinned: false}));
    return sorted(s.follows);
  }

  /* ---------- words ---------- */
  function names2(places, topics) {
    const place = key => { if (!key) return ''; if (key.startsWith('iso-')) return countryName(key.slice(4)); const p = places?.find?.(key.replace(/^local-/, '')) || places?.find?.(key); return p?.name || key.replace(/^[a-z]+-/, '').split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' '); };
    const topic = id => topics?.[id]?.label || id.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
    return {place, topic};
  }
  let english; const countryName = (iso, lang) => { try { if (lang) return new Intl.DisplayNames([lang], {type: 'region', fallback: 'none'}).of(iso); english ||= new Intl.DisplayNames(['en'], {type: 'region', fallback: 'none'}); return english.of(iso) || iso; } catch { return iso; } };
  /** A short name for a rule: "Banking in Afghanistan", "Boise", "Bitcoin". `symbols` maps a symbol to its name. */
  function label(r, ctx = {}) {
    const n = names2(ctx.places, ctx.topics), where = r.place ? (r.town ? r.town + ', ' : '') + n.place(r.place) : '';
    const what = [r.symbol && (ctx.symbols?.[r.symbol] || r.symbol), r.topic && n.topic(r.topic), r.phrase && '“' + r.phrase + '”'].filter(Boolean).join(' and ');
    return what && where ? what + ' in ' + where : what || where;
  }
  /** The rule in plain language, shown before it is saved. */
  function sentence(r, ctx = {}) {
    const n = names2(ctx.places, ctx.topics), where = r.place ? (r.town ? r.town + ' (' + n.place(r.place) + ')' : n.place(r.place)) : '';
    const what = [r.symbol && (ctx.symbols?.[r.symbol] || r.symbol), r.topic && n.topic(r.topic).toLowerCase().replace(/\bai\b/g, 'AI'), r.phrase && '“' + r.phrase + '”'].filter(Boolean);
    if (!what.length) return `Everything FYNX has about ${where}.`;
    return where ? `Only stories about both ${what.join(' and ')} and ${where}.` : `Stories about ${what.length > 1 ? 'both ' : ''}${what.join(' and ')}, anywhere in the world.`;
  }

  /* ---------- matching ---------- */
  const host = item => { try { return new URL(item.url).hostname.replace(/^www\./, ''); } catch { return String(item?.source || '').toLowerCase().replace(/^www\./, ''); } };
  // A broadcaster's show for videos and podcasts, the publisher's site for reports.
  const sourceKey = item => item?.show || (item?.publisher && !item.url) ? slug(item.show || item.publisher) : host(item);
  const first = v => String(v || '').split(/\n|https?:|subscribe\b|follow us|sign up/i)[0].slice(0, 260);
  function topicMatch(id, value, ctx, item) {
    const t = ctx.topics?.[id]; if (!t) return false;
    const clean = t.not ? value.replace(new RegExp('\\b(?:' + t.not + ')\\b', 'gi'), ' ') : value;
    if (!topicRx(t.match).test(clean)) return false;
    const e = ctx.relevance?.evaluate?.({title: value, url: item?.url}, t.desks[0] || id);
    return !(e && !e.accepted && ['veto', 'off-topic', 'weak-without-context'].includes(e.reason));
  }
  function placeMatch(r, item, value, ctx) {
    const local = ctx.places, key = r.place.replace(/^local-/, ''), about = {title: value, url: item.url};
    if (r.place.startsWith('iso-')) {
      const iso = r.place.slice(4), terms = COUNTRY_TERMS[iso];
      const hit = terms ? rx(terms).test(value) : names(countryName(iso), value);
      return hit && (!r.town || names(r.town, value)) || (!!r.town && !SHARED_TOWNS.has(fold(r.town)) && names(r.town, value));
    }
    if (!local?.find?.(key)) return false;
    const accepted = () => local.accepts(about, key);
    if (!r.town) return accepted();
    if (!names(r.town, value)) return false;
    if (accepted()) return true;
    // The parent is not named. Accept only a town name that is not shared, in a story no other known place claims.
    if (SHARED_TOWNS.has(fold(r.town)) || (local.PLACES || []).some(p => p.key !== key && p.name && fold(p.name) === fold(r.town))) return false;
    const parent = local.find(key);
    return !(local.PLACES || []).some(p => p.key !== key && p.kind === parent.kind && local.accepts({title: value}, p.key));
  }
  function parts(r, item, value, ctx) {
    return [r.place && (() => placeMatch(r, item, value, ctx)), r.topic && (() => topicMatch(r.topic, value, ctx, item)), r.phrase && (() => names(r.phrase, value)), r.symbol && (() => rx(SYMBOL_TERMS[r.symbol], /^(?:META|AMD|V|DIA)$/.test(r.symbol) ? 'u' : 'iu').test(value))].filter(Boolean);
  }
  /** Does a report or video satisfy a rule? Every part must be in the headline; a verified summary may supply some
   *  parts, but never all of them. */
  function matches(r, item, ctx = {}) {
    const title = ctx.places?.headline ? ctx.places.headline(item?.title) : String(item?.title || ''); if (!title) return false;
    const inTitle = parts(r, item, title, ctx).map(f => f()); if (!inTitle.length) return false;
    if (inTitle.every(Boolean)) return true;
    const extra = first(item.reader?.summary || item.summary || item.description);
    if (!extra || !inTitle.some(Boolean)) return false;
    return parts(r, {...item, url: undefined}, title + '. ' + extra, ctx).every((f, i) => inTitle[i] || f());
  }
  const matching = (rules, item, ctx) => rules.filter(({rule: r}) => matches(r, item, ctx));
  const excluded = (item, s) => s.feedback[item.articleId || item.id]?.dir === -1 || !!s.sources[sourceKey(item)];

  /** Which published desks can hold stories for these rules, most useful first and without repeats. `index` is true
   *  when a rule needs the seven-day headline index as well (own words, towns and countries without a desk). */
  function plan(rules, ctx = {}, max = 12) {
    const want = [], groups = ctx.groups || {}; let index = false;
    for (const {rule: r} of rules) {
      const own = [];
      if (r.place && !r.place.startsWith('iso-')) {
        own.push(r.place);
        const p = ctx.places?.find?.(r.place); if (p?.kind === 'state') for (const c of ctx.places.CITIES || []) if (c.state === p.state) own.push('local-' + c.id);
        if (r.place.startsWith('local-')) { const c = ctx.places?.find?.(r.place.slice(6)), st = c && (ctx.places.STATES || []).find(x => x.state === c.state); if (st) own.push(st.key); }
      }
      if (r.topic) own.push(...(ctx.topics?.[r.topic]?.desks || []));
      if (r.symbol) own.push(...(SYMBOL_DESKS[groups[r.symbol]] || ['markets']));
      if (r.phrase || r.town || r.place?.startsWith('iso-') || !own.length) index = true;
      want.push(own);
    }
    const desks = [];
    for (let i = 0; i < 4; i++) for (const own of want) if (own[i] && !desks.includes(own[i])) desks.push(own[i]);
    // Past the limit one request for the index covers the rest, instead of one request per follow.
    return {desks: desks.slice(0, max), index: index || desks.length > max, trimmed: desks.length > max};
  }

  /** How completely FYNX can cover a rule: shown to the reader before saving. */
  function coverage(r, ctx = {}) {
    if (r.town || r.place?.startsWith('iso-')) return {level: 'text', note: `FYNX has no separate desk for ${r.town || countryName(r.place.slice(4))}, so stories are found by name in the last seven days of headlines. Expect limited coverage.`};
    if (r.phrase) return {level: 'text', note: 'Custom search: matches these words in the last seven days of headlines.'};
    if (r.place && r.topic) return {level: 'combined', note: 'Combines the place and the topic, so new stories may be occasional.'};
    return {level: 'desk', note: ''};
  }
  /** The next wider rule, offered to the reader and never applied by itself. */
  function broader(r, ctx = {}) {
    if (r.town) { const {town, ...rest} = r; return rest; }
    if (r.place?.startsWith('local-')) { const c = ctx.places?.find?.(r.place.slice(6)), st = c && (ctx.places.STATES || []).find(x => x.state === c.state); if (st) return {...r, place: st.key}; }
    if (r.place && (r.topic || r.phrase || r.symbol)) { const {topic, phrase, symbol, ...rest} = r; return rest; }
    return null;
  }

  /* ---------- order ---------- */
  function boosts(s) { const m = new Map(); for (const f of Object.values(s.feedback)) { for (const t of f.topics) m.set('t:' + t, (m.get('t:' + t) || 0) + f.dir); if (f.source) m.set('s:' + f.source, (m.get('s:' + f.source) || 0) + f.dir * .5); } return m; }
  function score(item, hits, s, ctx, now, b, history) {
    const age = Math.max(0, now - Date.parse(item.publishedAt)) / 3600000; let v = Math.max(0, 48 - age) / 12;
    if (hits.length) v += 3 + Math.min(2, hits.length - 1) + (hits.some(h => h.pinned) ? 2 : 0);
    if (!item.stale && !item.desk) v += .5;
    for (const [k, n] of b) { const c = Math.max(-3, Math.min(3, n)); if (k.startsWith('s:') ? sourceKey(item) === k.slice(2) : ctx.topics?.[k.slice(2)] && topicMatch(k.slice(2), String(item.title), ctx, item)) v += c; }
    for (const t of history || []) if (ctx.topics?.[t] && topicMatch(t, String(item.title), ctx, item)) { v += .8; break; }
    return v;
  }
  // Newest first, but no publisher and no single follow takes over the page.
  function spread(rows) {
    const out = [], rest = rows.slice();
    while (rest.length) {
      const last = out.slice(-2), i = rest.findIndex(r => !(last.length === 2 && last.every(l => host(l.item) === host(r.item))) && !(last.length === 2 && r.hits.length && last.every(l => l.hits[0]?.id === r.hits[0].id)));
      out.push(rest.splice(i < 0 ? 0 : i, 1)[0]);
    }
    return out;
  }
  // One neighbouring subject for a labelled suggestion in For You. Never used in a strict view.
  const RELATED = {banking: 'fintech', housing: 'mortgage-rates', 'artificial-intelligence': 'semiconductors', crypto: 'fintech', energy: 'energy-transition', economics: 'employment', technology: 'cybersecurity', cybersecurity: 'cloud-computing', space: 'science', climate: 'climate-solutions', health: 'medical-research', education: 'careers', politics: 'elections', 'private-equity': 'venture-capital', markets: 'earnings-news', sports: 'sports-business', culture: 'arts'};
  function related(rules, ctx = {}) {
    const own = new Set(rules.map(r => r.rule.topic).filter(Boolean));
    for (const {rule: r} of rules) { if (r.place) continue; const topic = RELATED[r.topic || (ctx.groups?.[r.symbol] === 'Crypto' ? 'crypto' : r.symbol ? 'markets' : '')], t = ctx.topics?.[topic]; if (t && !own.has(topic)) return {topic, desk: t.desks[0], rule: r}; }
    return null;
  }
  /** Stories for one personal view. In a strict view (My Interests and every timeline) only matches are returned.
   *  For You keeps every fourth place for important world coverage, labelled as such. */
  function select({rules, items, world = [], suggest = null, state, strict, ctx = {}, now = Date.now(), unique = x => x, history = [], limit = 60}) {
    const ok = i => i?.title && i.recommend !== false && !excluded(i, state) && Date.parse(i.publishedAt) <= now + 300000 && now - Date.parse(i.publishedAt) < 14 * DAY;
    const b = boosts(state), hit = unique(items.concat(world).filter(ok).sort((x, y) => Number(!!y.imageUrl) - Number(!!x.imageUrl))).map(item => ({item, hits: matching(rules, item, ctx)})).filter(r => r.hits.length);
    const by = strict ? r => Date.parse(r.item.publishedAt) : r => score(r.item, r.hits, state, ctx, now, b, history);
    const mine = spread(hit.map(r => ({...r, rank: by(r)})).sort((x, y) => y.rank - x.rank));
    if (strict) return mine.slice(0, limit);
    const seen = new Set(mine.map(r => r.item.url)), other = unique(world.filter(ok)).filter(i => !seen.has(i.url)).map(item => ({item, hits: [], world: true, rank: score(item, [], state, ctx, now, b, history)})).filter(r => r.rank > 0);
    if (!mine.length) return other.slice(0, limit);
    const out = []; let w = 0;
    for (const r of mine) { out.push(r); if (out.length % 4 === 3 && other[w]) out.push(other[w++]); }
    // At most two suggestions, named as such.
    if (suggest) { const have = new Set(out.map(r => r.item.url)), extra = unique(suggest.items.filter(ok)).filter(i => !have.has(i.url) && topicMatch(suggest.topic, String(i.title), ctx, i) && !matching(rules, i, ctx).length).slice(0, 2); extra.forEach((item, n) => { if (out.length > 5 + n * 7) out.splice(5 + n * 7, 0, {item, hits: [], suggested: suggest.because}); }); }
    return out.concat(other.slice(w, w + 8).filter(r => !out.some(o => o.item.url === r.item.url))).slice(0, limit);
  }
  /** Why a story is here, in the reader's own terms. */
  function why(row, ctx) { if (row.hits?.length) return 'You follow ' + row.hits.slice(0, 2).map(h => label(h.rule, ctx)).join(' and ') + '.'; return row.suggested ? 'Suggested because you follow ' + row.suggested + '. You do not follow this subject.' : 'World coverage from the shared FYNX edition. You do not follow this subject.'; }

  /** Calendar currencies for these rules. National figures are never offered for a state, a town or another subject. */
  function currencies(rules, ctx = {}) {
    const out = new Map(); let all = false;
    for (const {rule: r} of rules) {
      if (r.phrase || r.town) continue;
      const macro = !r.topic || MACRO.has(r.topic), p = r.place && ctx.places?.find?.(r.place);
      if (r.symbol && !r.place) { if (r.symbol.endsWith('=X')) for (const c of r.symbol.length === 8 ? [r.symbol.slice(0, 3), r.symbol.slice(3, 6)] : ['USD', r.symbol.slice(0, 3)]) out.set(c, label(r, ctx)); continue; }
      if (!macro) continue;
      if (!r.place) { if (r.topic === 'federal-reserve' || r.topic === 'us-economy') out.set('USD', label(r, ctx)); else if (r.topic) all = true; continue; }
      if (p?.kind === 'country' && CURRENCY[p.iso2]) out.set(CURRENCY[p.iso2], p.name);
      if (p?.kind === 'region') for (const m of p.members || []) { const c = ctx.places.find(m); if (CURRENCY[c?.iso2]) out.set(CURRENCY[c.iso2], p.name); }
    }
    return {all, list: [...out.keys()], names: out};
  }
  return {VERSION, FIELD, LIMIT, VIEWS, SECTIONS, TYPES, SYMBOL_TERMS, SHARED_TOWNS, EURO, empty, read, rule, ruleId, diff, merge, sorted, opening, hasInterests, activeRules, viewId, text, fold, names, label, sentence, coverage, broader, matches, matching, excluded, plan, related, select, why, currencies, countryName, host, sourceKey, topicMatch, slug};
});
