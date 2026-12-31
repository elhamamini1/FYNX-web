/* FYNX My Home on the web Home page: the view control, the personal rendering of each Home section and story menus.
 *
 * Global is the original page and is never re-rendered here. A personal view hides the shared stories and shows its
 * own beside them, in the same places and with the same styles, so the original scripts can keep refreshing without
 * ever putting a story into a personal view, and going back to Global is immediate. */
(function (root) {
  'use strict';
  const doc = root.document, C = root.FynxHomeViewsCore, S = root.FynxHomeViewsStore, host = doc.getElementById('fynx-home-content');
  if (!host || !C || !S || root.FynxHomeViews) return;
  const DATA = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/world-data/', CADENCE = 900000;
  const VIEW_NAMES = {global: 'Global', 'for-you': 'For You', interests: 'My Interests'};
  const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const link = (text, href, cls) => { const a = el('a', cls, text); a.href = href; return a; };
  const button = (text, cls, fn) => { const b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; };
  const $ = id => doc.getElementById(id);
  const icon = (d, cls) => { const s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', cls || 'hv-icon'); const p = doc.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.append(p); return s; };
  const ICONS = {settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4.5v5M6 14.5v5', more: 'M6 12h.01M12 12h.01M18 12h.01'};
  const edition = () => root.FynxEdition?.get?.() || 'global';

  /* ---------- shared vocabulary, loaded only when a view needs it ---------- */
  const ctx = {places: null, topics: null, relevance: root.FynxRelevance, symbols: {}, groups: {}};
  const once = {};
  const script = src => once[src] ||= new Promise((ok, no) => { const s = el('script'); s.src = src; s.onload = ok; s.onerror = () => { delete once[src]; s.remove(); no(Error('unavailable')); }; doc.head.append(s); });
  const json = (url, ms = 12000) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); return fetch(url, {signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer'}).then(r => { if (!r.ok) throw Error('unavailable'); return r.json(); }).finally(() => clearTimeout(t)); };
  function symbols() { for (const s of root.FynxHomeDesk?.symbols || []) { ctx.symbols[s.symbol] = s.name; ctx.groups[s.symbol] = s.group; } }
  async function vocabulary({places = true, topics = true} = {}) {
    symbols();
    await Promise.all([
      places && !ctx.places && script('/assets/js/places.js?v=20261228-research-1').then(() => script('/assets/js/local-news.js?v=20261228-research-1')).then(() => { ctx.places = root.FynxLocal; }),
      topics && !ctx.topics && (once.topics ||= json('/assets/data/home-topics.json').then(d => { ctx.topics = d.topics; }).catch(e => { delete once.topics; throw e; }))
    ]);
    return ctx;
  }

  /* ---------- state ---------- */
  let view = 'global', opened = false, gen = 0, rows = [], report = null, loading = false, last = 0, shown = 0, calendarOff = null, order = null;
  const store = S.create({core: C, storage: safeStorage(), account: null, changed: onChange});
  function safeStorage() { try { const s = root.localStorage; s.getItem('x'); return s; } catch (_) { return {getItem: () => null, setItem() { throw Error('blocked'); }, removeItem() {}}; } }
  const strict = () => view === 'interests' || view.startsWith('timeline:');
  const personal = () => view !== 'global' && !(view === 'for-you' && !C.hasInterests(store.state));
  const rules = () => C.activeRules(store.state, view);
  const timeline = () => view.startsWith('timeline:') ? store.state.timelines[view.slice(9)] : null;
  const nameOf = v => VIEW_NAMES[v] || store.state.timelines[v.slice(9)]?.name || 'Global';
  const allows = type => !timeline() || timeline().types[type];
  const chosenSymbols = () => { const own = timeline() ? [] : Object.entries(store.state.instruments).sort((a, b) => a[1] - b[1]).map(([s]) => s); return [...new Set([...own, ...rules().map(r => r.rule.symbol).filter(Boolean)])]; };

  function onChange({why}) {
    if (why === 'identity') {
      // Another reader, or nobody: nothing of the previous one stays on screen.
      opened = false; closeMenu(); root.FynxHomeViewsPanel?.close?.(true); show('global', {quiet: true});
    }
    if (store.uid !== undefined && store.loaded && !opened) { opened = true; const first = C.viewId(C.opening(store.state), store.state.timelines) || 'global'; show(first, {quiet: true}); }
    if (view.startsWith('timeline:') && !store.state.timelines[view.slice(9)]) { show('global'); toast('That timeline was deleted. Showing Global.'); }
    drawControl();
    if (['edit', 'remote', 'reset', 'feedback'].includes(why) && view !== 'global') { if (why === 'feedback') render(); else show(view, {quiet: true, keep: true}); }
    drawNearby();
  }
  /** Reader chose a view: remember it. */
  function choose(next) { const s = store.clone(); s.view = next; store.commit(s, 'view'); show(next); }
  function show(next, {quiet = false, keep = false} = {}) {
    const changed = next !== view; view = next; gen++; if (opened) { delete host.dataset.hvWait; try { if (personal()) root.localStorage.setItem('fynx.homeViews.opening', '1'); else root.localStorage.removeItem('fynx.homeViews.opening'); } catch (_) {} }
    if (changed && !keep) { rows = []; report = null; shown = 0; }
    if (changed) closeMenu();
    drawControl(); layout();
    if (!personal()) { loading = false; clean(); ticker(); if (changed && !quiet) say('Showing Global.'); return; }
    if (changed && !quiet) say('Showing ' + nameOf(view) + '.');
    load();
  }

  /* ---------- the control under the ticker ---------- */
  const live = el('p', 'hv-sr'); live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite');
  const say = text => { live.textContent = ''; setTimeout(() => { live.textContent = text; }, 40); };
  const bar = el('section', 'hv-bar'); bar.setAttribute('aria-label', 'Home view'); bar.hidden = true;
  let barSignature = '';
  function drawControl() {
    if (store.uid === undefined) { bar.hidden = true; return; }
    const s = store.state, timelines = C.sorted(s.timelines), guest = store.uid === null, fresh = guest && !C.hasInterests(s) && !timelines.length;
    const pinned = timelines.filter(t => t.pinned || view === 'timeline:' + t.id), rest = timelines.filter(t => !pinned.includes(t));
    const signature = JSON.stringify([fresh, view, pinned.map(t => [t.id, t.name]), rest.map(t => [t.id, t.name]), store.status, s.startup, C.hasInterests(s)]);
    if (signature === barSignature && !bar.hidden) return;
    const focused = bar.contains(doc.activeElement) ? doc.activeElement.dataset.hv : null;
    barSignature = signature; bar.hidden = false; bar.replaceChildren(); bar.classList.toggle('is-guest', fresh);
    const custom = button('', 'hv-custom', e => openPanel(e.currentTarget)); custom.dataset.hv = 'customize'; custom.append(icon(ICONS.settings), el('span', '', 'Customize Home'));
    if (fresh) { bar.append(custom); return; }
    const row = el('div', 'hv-row'), views = el('div', 'hv-views'); views.setAttribute('role', 'group'); views.setAttribute('aria-label', 'Choose what fills Home');
    for (const [id, name] of [...C.VIEWS.map(v => [v, VIEW_NAMES[v]]), ...pinned.map(t => ['timeline:' + t.id, t.name])]) {
      const b = button(name, 'hv-view', () => choose(id)); b.dataset.hv = id; b.setAttribute('aria-pressed', String(id === view)); if (id.startsWith('timeline:')) b.setAttribute('translate', 'no');
      views.append(b);
    }
    row.append(views);
    if (rest.length) {
      const label = el('label', 'hv-more'), select = el('select'); label.append(el('span', 'hv-sr', 'More timelines'), select); select.dataset.hv = 'more';
      select.append(new Option('More', '')); for (const t of rest) select.append(new Option(t.name, 'timeline:' + t.id));
      select.addEventListener('change', () => { if (select.value) choose(select.value); }); row.append(label);
    }
    row.append(custom); bar.append(row);
    const words = view === 'interests' ? 'Only what you follow.' : view === 'for-you' ? (C.hasInterests(s) ? 'What you follow first, with important world coverage.' : 'You have not chosen any interests yet, so this is Global.') : view.startsWith('timeline:') ? 'Only what this timeline follows.' : '';
    const state = {device: 'Saved on this device', pending: root.navigator.onLine === false ? 'Sync pending. You are offline.' : 'Sync pending', offline: 'Your account could not be reached. Showing your last synced choices.', blocked: 'This browser blocked saving. Your choices last until you leave.'}[store.status] || '';
    if (words || state) {
      const p = el('p', 'hv-sub'); if (words) p.append(el('span', '', words));
      if (view === 'for-you' && !C.hasInterests(s)) p.append(' ', button('Customize Home', 'hv-link', e => openPanel(e.currentTarget)));
      if (state) p.append(el('span', 'hv-state', state)); bar.append(p);
    }
    if (focused) [...bar.querySelectorAll('[data-hv]')].find(n => n.dataset.hv === focused)?.focus({preventScroll: true});
    // Only the row of views scrolls, never the page, and the current view stays in sight.
    const on = views.querySelector('[aria-pressed=true]'); if (on && views.scrollWidth > views.clientWidth) views.scrollLeft = on.offsetLeft - views.offsetLeft - 24;
  }

  /* ---------- where personal sections go ---------- */
  const own = {};
  const place = (id, node, where) => { own[id]?.remove(); own[id] = node; if (node) where(node); };
  const sectionEls = () => ({briefing: null, front: $('home-front'), more: $('homeMoreStories')?.parentElement, edge: $('heBand'), tv: host.querySelector('.nr-tv'), calendar: host.querySelector('.nr-middle'), desk: $('hdRails'), topics: host.querySelector('.nr-topic-coverage'), resources: host.querySelector('.nr-resources'), learning: host.querySelector('.nr-learning:not(.hv-own)')});
  function layout() {
    const on = personal(), s = store.state, map = sectionEls();
    if (on) host.dataset.hvView = strict() ? 'strict' : 'for-you'; else delete host.dataset.hvView;
    doc.documentElement.toggleAttribute('data-hv-strict', on && strict());
    for (const {id} of C.SECTIONS) { const n = map[id]; if (n) n.toggleAttribute('data-hv-off', on && s.sections[id]?.hidden === true); }
    // Every movable section keeps a numbered slot; Global always puts each one back in its own.
    const movable = C.SECTIONS.map(x => x.id).filter(id => map[id]);
    order ||= movable.map(id => { const slot = doc.createComment('home:' + id); map[id].before(slot); return {id, slot}; });
    const want = on ? movable.slice().sort((a, b) => (s.sections[a]?.order ?? movable.indexOf(a)) - (s.sections[b]?.order ?? movable.indexOf(b))) : movable;
    order.forEach(({slot}, i) => { const n = map[want[i]]; if (n && slot.nextSibling !== n) slot.after(n); });
  }
  function clean() { for (const k of Object.keys(own)) { own[k]?.remove(); delete own[k]; } calendarOff?.(); calendarOff = null; }

  /* ---------- data ---------- */
  async function index() {
    if (once.index?.until > Date.now()) return once.index.rows;
    const d = await json(DATA + 'news-search-index.json', 15000);
    if (d.source !== 'https://www.gdeltproject.org/' || !Array.isArray(d.reports)) throw Error('invalid');
    once.index = {rows: d.reports, until: Date.now() + 300000}; return d.reports;
  }
  const sha = async v => [...new Uint8Array(await root.crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)))].map(b => b.toString(16).padStart(2, '0')).join('');
  /** Own words, towns and countries without a desk are matched here in the browser: the phrase is not sent anywhere. */
  async function fromIndex(active) {
    const lang = (root.FynxTranslate?.language || doc.documentElement.lang || 'en').split('-')[0], list = await index(), out = [];
    for (const [publishedAt, title, url, language, desk] of list) {
      if (typeof title !== 'string' || !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\//i.test(url) || !/^[a-z0-9-]{1,48}$/.test(desk) || !['en', lang].includes(language)) continue;
      const item = {title, url, publishedAt, language, desk}; if (!C.matching(active, item, ctx).length) continue;
      const id = await sha(url), ed = edition();
      out.push({...item, id, articleId: id, source: new URL(url).hostname.replace(/^www\./, ''), edition: ed, category: 'all', readerUrl: '/news/article?' + new URLSearchParams({id, edition: ed, category: 'all', desk, ...(language === 'en' ? {} : {lang: language})})});
      if (out.length >= 80) break;
    }
    return out;
  }
  async function gather(active, {force = false, strict: only = true, progress} = {}) {
    await vocabulary({places: active.some(r => r.rule.place), topics: active.some(r => r.rule.topic) || !only});
    const plan = C.plan(active, ctx), items = [], failed = []; let oldest = null, saved = false, world = [], done = 0, suggest = null;
    const total = plan.desks.length + (plan.index ? 1 : 0);
    const jobs = plan.desks.map(desk => async () => { const r = await root.FynxCoverage.archive(desk, edition()).first(force); items.push(...r.items); if (r.status === 'cached') saved = true; const at = Date.parse(r.fetchedAt); if (at && (!oldest || at < oldest)) oldest = at; });
    if (plan.index) jobs.push(async () => { items.push(...await fromIndex(active)); });
    // The shared edition may hold a matching report with a photo and summary. For You also takes its world reporting.
    const shared = async () => {
      try { const r = await root.FynxCoverage.briefing({edition: edition(), force: false}); world = (r.items || []).filter(i => only || !i.desk); } catch (_) { /* The reader's own desks do not depend on it. */ }
      if (!only) try { const r = await root.FynxCoverage.archive('world', edition()).first(false); world = world.concat(r.items.slice(0, 40)); } catch (_) {}
    };
    const near = only ? null : C.related(active, ctx);
    const discover = async () => { if (near) try { const r = await root.FynxCoverage.archive(near.desk, edition()).first(false); suggest = {items: r.items.slice(0, 30), topic: near.topic, because: C.label(near.rule, ctx)}; } catch (_) {} };
    const run = async job => { try { await job(); } catch (_) { failed.push(1); } finally { done++; if (done < total) progress?.({items, world}); } };
    const queue = jobs.slice(), worker = async () => { while (queue.length) await run(queue.shift()); };
    await Promise.all([shared(), discover(), worker(), worker(), worker(), worker()]);
    return {items, world, suggest, failed: failed.length, total, saved, oldest, trimmed: plan.trimmed};
  }
  const pick = (data, active, only) => C.select({rules: active, items: data.items, world: data.world, suggest: data.suggest, state: store.state, strict: only, ctx, unique: root.FynxCoverage.unique, history: only ? [] : historyTopics()});
  function historyTopics() {
    // Only when the reader turned it on, and for a guest only while Personalization is allowed in Cookie settings.
    if (!store.state.useHistory || (store.uid === null && !root.FynxConsent?.allows('personalization')) || !ctx.topics) return [];
    const n = new Map(); for (const h of (root.FYNXYourNews?.getHistory?.() || []).slice(0, 40)) for (const t of subjects(h.title).slice(0, 2)) n.set(t, (n.get(t) || 0) + 1);
    return [...n].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t]) => t);
  }
  async function load(force = false) {
    const run = ++gen, active = rules(), only = strict(); if (!personal()) return;
    loading = true; last = Date.now(); if (!rows.length) report = null; render();
    try {
      const apply = data => { if (run !== gen) return false; rows = pick(data, active, only); return true; };
      const data = await gather(active, {force, strict: only, progress: d => { if (run === gen && !report) { const next = pick(d, active, only); if (next.length >= 4 && !rows.length) { rows = next; render(); } } }});
      if (!apply(data)) return;
      report = {...data, items: undefined, world: undefined, media: report?.media};
    } catch (_) { if (run !== gen) return; report = {failed: 1, total: 1}; }
    loading = false; render(); media(run); learning(run);
  }

  /* ---------- stories ---------- */
  const when = (v, narrow) => { const d = new Date(v), today = d.toDateString() === new Date().toDateString(); return d.toLocaleString([], today ? (narrow ? {hour: '2-digit', minute: '2-digit', hourCycle: 'h23'} : {hour: 'numeric', minute: '2-digit'}) : {month: 'short', day: 'numeric'}); };
  const full = v => new Date(v).toLocaleString([], {month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'});
  const href = i => root.FynxCoverage?.href(i) || root.FYNXNewsReaderData?.href(i) || '/news/article?url=' + encodeURIComponent(i.url);
  const tagOf = r => r.hits?.length ? C.label(r.hits[0].rule, ctx) : r.suggested ? 'Suggested' : 'World coverage';
  function meta(r) { const p = el('p', 'hv-meta'), t = el('time', '', when(r.item.publishedAt)); t.dateTime = r.item.publishedAt; t.title = full(r.item.publishedAt); p.append(el('span', '', r.item.source || r.item.show || ''), t, el('span', 'hv-tag', tagOf(r))); return p; }
  function more(r) { const b = button('', 'hv-dots', e => openMenu(e.currentTarget, r)); b.append(icon(ICONS.more)); b.setAttribute('aria-label', 'Options for: ' + r.item.title); b.setAttribute('aria-haspopup', 'menu'); return b; }
  const title = (r, tag) => { const h = el(tag), a = link(r.item.title, href(r.item)); h.append(a); return h; };
  const thumb = i => { try { return root.FYNXNewsroomMedia?.thumb?.(i) || null; } catch (_) { return null; } };
  function small(r) { const a = el('article', 'hv-story'); a.dataset.articleId = r.item.articleId || r.item.id; const pic = r.item.imageUrl ? thumb(r.item) : null; if (pic) a.append(pic); a.append(title(r, 'h3'), meta(r), more(r)); return a; }
  function compact(r) {
    const a = el('article', 'nr-latest-story hv-story'), t = el('time', '', when(r.item.publishedAt, true)), d = el('div'); t.dateTime = r.item.publishedAt; t.title = full(r.item.publishedAt); a.dataset.articleId = r.item.articleId || r.item.id;
    d.append(title(r, 'h3'), el('span', 'nr-kind', r.item.source), el('span', 'hv-tag', tagOf(r))); a.append(t, d, more(r)); return a;
  }
  function empty(text, {broaden, retry} = {}) {
    const box = el('div', 'hv-empty'); box.append(el('p', '', text)); const row = el('div', 'hv-actions');
    if (retry) row.append(button('Retry', 'hv-btn', () => load(true)));
    if (broaden) row.append(broaden);
    row.append(button('Edit interests', 'hv-btn', e => openPanel(e.currentTarget)), button('View Global', 'hv-btn', () => choose('global'))); box.append(row); return box;
  }
  const head = (text, more) => { const h = el('div', 'nr-section-head'), t = el('h2', '', text); h.append(t); if (more) h.append(more); return h; };
  function describe() {
    if (loading && !report) return 'Checking the sources for what you follow.';
    const parts = [];
    if (report?.failed && report.failed < report.total) parts.push('Some sources could not be checked.');
    if (report?.saved) parts.push('Includes saved coverage; publication dates are shown.');
    if (report?.trimmed) parts.push('You follow many subjects, so some are matched from the last seven days of headlines.');
    if (report?.oldest) parts.push('Checked ' + when(report.oldest) + '.');
    parts.push('Refreshes every 15 minutes.'); return parts.join(' ');
  }
  function labelText() { const t = timeline(); if (t) return t.name; const r = rules(); return r.length === 1 ? C.label(r[0].rule, ctx) : 'what you follow'; }

  function render() {
    if (!personal()) return;
    layout();
    const front = $('home-front'), lead = front?.querySelector('.nr-lead'), latest = front?.querySelector('.nr-latest:not(.hv-own)'), side = front?.querySelector('.nr-side'); if (!lead || !latest || !side) return;
    const news = allows('news'), list = news ? rows : [], refocus = doc.activeElement?.closest?.('.hv-own [data-article-id]')?.dataset.articleId;
    /* briefing */
    const box = el('section', 'hv-own hv-briefing'); box.setAttribute('aria-labelledby', 'hvBriefingTitle'); const h = el('h2', '', 'Your briefing'); h.id = 'hvBriefingTitle'; box.append(h, briefing(list));
    place('briefing', store.state.sections.briefing?.hidden ? null : box, n => front.before(n));
    /* lead: strict views have no market map below the lead, so more of the reader's stories fill that column */
    const lead3 = strict() && list.length > 12 ? 9 : 3, end = lead3 + 11;
    const top = el('div', 'hv-own hv-lead'), mark = el('div', 'nr-eyebrow'); mark.append(el('span', 'nr-red-label', nameOf(view))); if (view.startsWith('timeline:')) mark.firstChild.setAttribute('translate', 'no'); top.append(mark);
    const failed = report && report.failed >= report.total && report.total > 0;
    if (list[0]) {
      const r = list[0], art = el('article', 'hv-story hv-first'); art.dataset.articleId = r.item.articleId || r.item.id;
      const pic = r.item.imageUrl && root.FYNXNewsroomMedia?.canonicalFigure?.(r.item, {className: 'nr-story-image', loading: 'eager'}); if (pic) art.append(pic);
      art.append(title(r, 'h2'), meta(r), more(r)); top.append(art);
      const two = el('div', 'nr-secondary'); for (const x of list.slice(1, lead3)) two.append(small(x)); if (two.childElementCount) top.append(two);
    } else if (!news) top.append(el('p', 'nr-empty', 'News is turned off for this timeline.'));
    else if (!rules().length) { const e = el('div', 'hv-empty'); e.append(el('p', '', timeline() ? 'This timeline does not follow anything yet.' : 'You have not added any interests yet.')); const a = el('div', 'hv-actions'); a.append(button('Add interests', 'hv-btn is-main', e => openPanel(e.currentTarget)), button('View Global', 'hv-btn', () => choose('global'))); e.append(a); top.append(e); }
    else if (loading) { top.append(el('p', 'nr-empty', 'Checking the sources for ' + labelText() + '…')); top.setAttribute('aria-busy', 'true'); }
    else if (failed) top.append(empty('The news sources could not be reached, so this view cannot be updated right now.', {retry: true}));
    else { const only = rules().length === 1 && rules()[0], wide = only && C.broader(only.rule, ctx); top.append(empty('No recent stories about ' + labelText() + '.', {broaden: wide && !timeline() ? button('Follow ' + C.label(wide, ctx) + ' instead', 'hv-btn', () => { const s = store.clone(), f = s.follows[only.id]; delete s.follows[only.id]; s.follows[C.ruleId(wide)] = {...f, rule: wide}; store.commit(s); toast('Now following ' + C.label(wide, ctx) + '.', () => { const u = store.clone(); delete u.follows[C.ruleId(wide)]; u.follows[only.id] = f; store.commit(u); }); }) : null})); }
    place('lead', top, n => lead.prepend(n));
    /* latest and more */
    const col = el('section', 'nr-latest hv-own'); col.setAttribute('aria-label', 'Latest'); col.append(head('Latest', strict() ? null : link('All coverage →', '/news'))); const ls = el('div');
    for (const r of list.slice(lead3, end)) ls.append(compact(r)); if (!ls.childElementCount && !loading) ls.append(el('p', 'nr-empty', list.length ? 'You’re up to date.' : 'Nothing new here yet.')); col.append(ls);
    const foot = el('div', 'nr-feed-status'), st = el('p', '', describe()); const re = button(loading ? 'Refreshing…' : '↻ Refresh', '', () => { if (!loading) load(true); }); re.setAttribute('aria-disabled', String(loading)); foot.append(st, re); col.append(foot);
    place('latest', col, n => latest.after(n));
    const rest = list.slice(end), cont = $('homeMoreStories')?.parentElement; let extra = null;
    if (rest.length && cont) { shown ||= 12; extra = el('div', 'hv-own hv-grid'); for (const r of rest.slice(0, shown)) extra.append(small(r)); if (rest.length > shown) { const b = button('Load more', 'hv-btn', () => { const from = shown; shown += 12; render(); own.more?.querySelectorAll('.hv-story a')[from]?.focus({preventScroll: true}); }); extra.append(b); } }
    place('more', extra && wrap('More reporting', extra), n => cont.after(n)); if (own.more && store.state.sections.more?.hidden) place('more', null);
    /* right column */
    place('markets', allows('markets') ? markets() : null, n => side.prepend(n));
    topics(list); video(); calendar(); lessons(); ticker(); ask(box);
    if (refocus) [...host.querySelectorAll('.hv-own [data-article-id]')].find(n => n.dataset.articleId === refocus)?.querySelector('a')?.focus({preventScroll: true});
  }
  const wrap = (name, node, more, cls = '') => { const s = el('section', 'hv-own hv-section' + cls); s.setAttribute('aria-label', name); s.append(head(name, more), node); return s; };

  function briefing(list) {
    const dl = el('dl', 'hv-brief'), add = (name, ...nodes) => { const w = el('div'), dd = el('dd'); dd.append(...nodes); w.append(el('dt', '', name), dd); dl.append(w); };
    const fresh = list.filter(r => r.hits.length && Date.now() - Date.parse(r.item.publishedAt) < 86400000);
    if (loading && !list.length) add('Reporting', 'Checking your sources…');
    else if (fresh.length) { const a = link(fresh[0].item.title, href(fresh[0].item)); add('Reporting', `${fresh.length} matching ${fresh.length === 1 ? 'report' : 'reports'} in the last 24 hours. Newest: `, a, ` (${fresh[0].item.source}).`); }
    else if (allows('news') && rules().length) add('Reporting', list.some(r => r.hits.length) ? 'Nothing new in the last 24 hours. Earlier reports are below.' : 'No matching reports right now.');
    const q = quotes(chosenSymbols()).filter(x => Number.isFinite(x.q?.changePercent));
    if (q.length && allows('markets')) { const best = q.slice().sort((a, b) => Math.abs(b.q.changePercent) - Math.abs(a.q.changePercent))[0]; add('Instruments you follow', `${best.item.name}: ${pct(best.q.changePercent)}${q.length > 1 ? `, the biggest move of ${q.length}` : ''}. Followed here, not your holdings.`); }
    if (nextEvent) add('Next release', link(nextEvent.title, '/calendar'), ` ${nextEvent.currency}, ${full(nextEvent.time)}. National data.`);
    return dl;
  }
  function ask(box) {
    if (!root.FynxAssistant?.ask || !rules().length) return;
    const row = el('div', 'hv-ask'), on = store.state.askContext, flip = button(on ? 'Turn off suggestions' : 'Suggest questions for this view', 'hv-link', () => { const s = store.clone(); s.askContext = !on; store.commit(s, 'view'); render(); });
    if (on) { row.append(el('span', 'hv-ask-title', 'Ask FYNX about ' + nameOf(view) + ':')); for (const r of rules().slice(0, 3)) { const q = 'Latest news on ' + C.label(r.rule, ctx).replace(/[“”]/g, ''); row.append(button(q, 'hv-chip', () => root.FynxAssistant.ask(q))); } }
    row.append(flip); if (on) row.append(el('small', '', 'Only the question you tap is sent. Your account, portfolio and other follows are not.')); box.append(row);
  }

  /* ---------- markets ---------- */
  const pct = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(2) + '%';
  const price = v => v.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: v < 10 ? 4 : 2});
  const quotes = list => { const all = root.FynxHomeDesk?.quotes?.data || {}, by = new Map((root.FynxHomeDesk?.symbols || []).map(s => [s.symbol, s])); return list.filter(s => by.has(s)).map(s => ({item: by.get(s), q: all[s] || null})); };
  const source = q => root.FynxQuoteDisplay?.description?.(q, {}, root.FynxHomeDesk?.quotes?.status !== 'fresh') || [q.source, new Date(q.asOf).toLocaleString(), q.basis].filter(Boolean).join(' · ');
  function markets() {
    const list = quotes(chosenSymbols()), sec = el('section', 'hv-own hv-markets'); sec.setAttribute('aria-label', 'Markets'); sec.append(head('Markets', link('Heat map →', '/tools/research-heatmap')));
    if (!list.length) { const p = el('p', 'nr-empty', 'No instruments chosen for this view. '); p.append(button('Choose instruments', 'hv-link', e => openPanel(e.currentTarget, 'markets'))); sec.append(p); return sec; }
    const t = el('table', 'nr-market-table'), th = el('tr'); for (const n of ['Instrument', 'Last', 'Change']) { const c = el('th', '', n); c.scope = 'col'; th.append(c); } const hd = el('thead'); hd.append(th); const tb = el('tbody');
    for (const {item, q} of list) {
      const tr = el('tr'), a = el('td'), b = el('td'), c = el('td'); a.append(el('strong', '', root.FynxHomeDesk.short(item.symbol)), el('small', '', item.name));
      if (q) { const time = el('time', '', source(q)); time.dateTime = q.asOf; b.append(el('span', '', price(q.price)), time); c.textContent = Number.isFinite(q.changePercent) ? pct(q.changePercent) : '—'; c.className = q.changePercent > 0 ? 'nr-positive' : q.changePercent < 0 ? 'nr-negative' : ''; } else { b.textContent = '—'; c.textContent = 'Unavailable'; }
      tr.append(a, b, c); tb.append(tr);
    }
    t.append(hd, tb); sec.append(t, el('p', 'nr-source-note', 'Indicative prices. These choices do not change your watchlist or portfolio.')); return sec;
  }
  function ticker() {
    const real = doc.querySelector('[data-terminal-ticker]'), list = personal() && allows('markets') ? quotes(chosenSymbols()).filter(x => x.q) : [];
    own.ticker?.remove(); delete own.ticker; real?.toggleAttribute('data-hv-hidden', list.length > 0); if (!real || !list.length) return;
    const bar = el('div', 'terminal-ticker-host hv-ticker'), track = el('div', 'terminal-ticker-track'), lane = el('div', 'terminal-ticker-inner'); bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Instruments in ' + nameOf(view)); track.tabIndex = 0; track.dir = 'ltr';
    for (const {item, q} of list) { const a = link('', '/tools/research-heatmap', 'terminal-ticker-item'), t = el('time', '', source(q)); t.dateTime = q.asOf; a.append(el('strong', '', root.FynxHomeDesk.short(item.symbol)), el('span', '', price(q.price)), el('span', q.changePercent > 0 ? 'terminal-up' : q.changePercent < 0 ? 'terminal-down' : '', Number.isFinite(q.changePercent) ? pct(q.changePercent) : '—'), t); lane.append(a); }
    track.append(lane); bar.append(track); own.ticker = bar; real.after(bar);
  }

  /* ---------- one block per follow ---------- */
  function topics(list) {
    const anchor = host.querySelector('.nr-topic-coverage'); if (!anchor) return;
    const active = rules(); if (!active.length || !allows('news') || store.state.sections.topics?.hidden || (loading && !list.length)) return place('topics', null);
    const grid = el('div', 'nr-topic-grid');
    for (const r of active.slice(0, 9)) {
      const sec = el('section', 'nr-topic-section'), hd = el('div', 'nr-section-head'), name = C.label(r.rule, ctx), only = Object.keys(r.rule).length === 1, path = only && r.rule.place && !r.rule.place.startsWith('iso-') ? '/news/' + r.rule.place : only && r.rule.topic && ctx.topics?.[r.rule.topic]?.desks[0] ? '/news/' + ctx.topics[r.rule.topic].desks[0] : null;
      const h3 = el('h3'); h3.append(path ? link(name + ' →', path) : name); hd.append(h3); sec.append(hd); const box = el('div', 'nr-topic-stories');
      const mine = list.filter(x => x.hits.some(q => q.id === r.id)).slice(0, 3); for (const x of mine) box.append(small(x));
      if (!mine.length) box.append(el('p', 'nr-empty', report?.failed ? 'Some sources could not be checked. Try Refresh.' : 'No new ' + name + ' stories yet.'));
      sec.append(box); grid.append(sec);
    }
    const s = wrap('By interest', grid); place('topics', s, n => anchor.after(n));
  }

  /* ---------- video and podcasts ---------- */
  let clips = null, talks = null;
  async function media(run) {
    const T = root.FynxTV; if (!T || !allows('video')) return; let ok = 0;
    const get = async k => { try { const d = await T.load(k); if (d) ok++; return d; } catch (_) { return null; } };
    const [videos, live, pods] = await Promise.all([get('videos'), get('live'), get('podcasts')]); if (run !== gen) return;
    const active = rules(), s = store.state, seen = new Set(), keep = v => v?.id && !seen.has(v.id) && seen.add(v.id) && !C.excluded(v, s);
    clips = [...(live?.items || []).map(v => ['live', v]), ...(videos?.items || []).map(v => ['videos', v]), ...(live?.broadcasts || []).map(v => ['videos-live', v])].filter(([, v]) => keep(v)).map(([kind, v]) => ({kind, item: v, hits: C.matching(active, v, ctx)})).filter(r => r.hits.length).slice(0, 8);
    talks = (pods?.items || []).flatMap(p => p.episodes.map(e => ({kind: 'podcasts', show: p, item: {...e, show: p.show, publisher: p.publisher}}))).map(r => ({...r, hits: C.matching(active, r.item, ctx)})).filter(r => r.hits.length && !C.excluded(r.item, s)).slice(0, 4);
    report = {...report, media: ok ? 'ok' : 'failed'}; video();
  }
  function card(r) {
    const v = r.item, w = el('div', 'hv-clip'), b = button('', 'ftv-card' + (r.kind === 'podcasts' ? ' ftv-podcast' : '')), art = el('span', 'ftv-thumb'), img = el('img'); b.dataset.ftvPlay = r.kind + ':' + (r.show?.id || v.id); if (r.show) b.dataset.episode = v.id;
    b.setAttribute('aria-label', (r.show ? 'Listen: ' : v.live ? 'Watch live: ' : 'Play video: ') + v.title); img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.referrerPolicy = 'no-referrer'; img.src = r.show ? r.show.artwork : 'https://i.ytimg.com/vi/' + v.id + '/hqdefault.jpg'; if (img.getAttribute('src')) art.append(img);
    const m = el('span', 'ftv-meta'); m.append(el('span', 'ftv-source', v.show || v.publisher), el('span', 'ftv-time', v.live ? 'On air now' : when(v.publishedAt))); b.append(art, m, el('span', 'ftv-title', v.title), el('span', 'ftv-action', (r.show ? '♪ Listen' : v.live ? '● Watch live' : '→ Watch video') + ' · ' + tagOf(r))); w.append(b, more(r)); return w;
  }
  function video() {
    const anchor = host.querySelector('.nr-tv'); if (!anchor) return;
    if (!personal() || store.state.sections.tv?.hidden || !allows('video')) return place('tv', null);
    const body = el('div'), found = [...(clips || []), ...(talks || [])];
    if (!clips) body.append(el('p', 'nr-empty', 'Checking videos and podcasts…'));
    else if (found.length) { const g = el('div', 'ftv-grid ftv-row'); g.append(...found.map(card)); body.append(g); }
    else if (report?.media === 'failed') { const p = el('p', 'nr-empty', 'Videos and podcasts are unavailable right now. '); p.append(button('Retry', 'hv-link', () => { clips = talks = null; video(); media(gen); })); body.append(p); }
    else body.append(el('p', 'nr-empty', `No new ${labelText()} videos yet.`));
    place('tv', wrap('FYNX TV · Watch & listen', body, link('All videos →', '/video')), n => anchor.after(n));
  }

  /* ---------- calendar ---------- */
  let nextEvent = null, calendarKey = '';
  function calendar() {
    const orig = host.querySelector('.nr-calendar:not(.hv-own)'); if (!orig) return;
    if (!allows('calendar')) { place('calendar', null); nextEvent = null; return; }
    const want = C.currencies(rules(), ctx), key = view + JSON.stringify([want.all, want.list, edition()]) + doc.documentElement.dataset.theme; if (own.calendar?.isConnected && key === calendarKey) return; calendarKey = key; calendarOff?.(); calendarOff = null; nextEvent = null;
    const sec = el('section', 'nr-calendar hv-own'), body = el('div', 'nr-calendar-widget'), note = el('p', 'nr-source-note'); sec.append(head('Economic calendar', link('Full calendar →', '/calendar')), body, note); place('calendar', sec, n => orig.after(n));
    if (!want.all && !want.list.length) { body.append(el('p', 'nr-empty', 'No published releases match what you follow. The calendar covers national data for the largest economies, so follow a country such as Germany or a subject such as Economics to see releases here.')); return; }
    note.textContent = (want.all ? 'High and medium importance releases for every covered economy.' : 'National data for ' + [...want.names].map(([c, n]) => c === 'EUR' && !/euro/i.test(n) ? `the euro area (${n})` : n).join(', ') + '.') + ' Times are local. National figures do not describe a single city or state.';
    if (!root.FynxCalendar) { body.append(el('p', 'nr-empty', 'The economic calendar could not be loaded. Use the full calendar.')); return; }
    calendarOff = root.FynxCalendar.mount(body, {compact: true, limit: 8, currencies: want.all ? null : want.list});
    const run = gen; root.FynxCalendar.load?.().then(d => { if (run !== gen) return; const e = (d?.list || []).find(x => ['high', 'medium'].includes(x.impact) && Date.parse(x.time) > Date.now() && (want.all || want.list.includes(x.currency))); if (e) { nextEvent = e; const b = own.briefing?.querySelector('.hv-brief'); if (b) b.replaceWith(briefing(allows('news') ? rows : [])); } }).catch(() => {});
  }

  /* ---------- lessons, tools and research already on FYNX ---------- */
  let guides = null;
  async function learning(run) {
    const active = rules().filter(r => r.rule.topic || r.rule.symbol || r.rule.phrase); if (!allows('learning')) return;
    if (!active.length) { guides = []; lessons(); return; }
    try { once.guides ||= json('/assets/resource-index.json').catch(e => { delete once.guides; throw e; }); const all = await once.guides; if (run !== gen) return; await vocabulary({places: false}); if (run !== gen) return;
      // Lessons and tools are about subjects, never places, so only the subject part of a rule applies.
      guides = all.filter(g => /^\/[a-z0-9]/.test(g.url) && active.some(({rule: {place, town, ...what}}) => C.matches(what, {title: g.title + ' ' + (g.topic || ''), description: g.description}, {...ctx, relevance: null, places: null}))).slice(0, 6);
    } catch (_) { if (run !== gen) return; guides = null; }
    lessons();
  }
  function lessons() {
    const anchor = host.querySelector('.nr-learning:not(.hv-own)'); if (!anchor) return;
    if (!personal() || !allows('learning') || store.state.sections.learning?.hidden || (!strict() && !guides?.length)) return place('learning', null);
    const body = el('div'); if (guides?.length) { const g = el('div', 'nr-learning-grid'); for (const x of guides) { const a = link('', x.url); a.append(el('span', '', x.category), el('h3', '', x.title), el('p', '', String(x.description || '').slice(0, 110)), el('b', '', 'Open ↗︎')); g.append(a); } body.append(g); } else body.append(el('p', 'nr-empty', 'No FYNX lessons or tools match this view yet.'));
    place('learning', wrap('Lessons and tools for this view', body, link('Learning center →', '/learn'), ' nr-learning'), n => anchor.after(n));
  }

  /* ---------- story menu ---------- */
  let menu = null, menuFrom = null;
  function closeMenu(focus) { if (!menu) return; menu.remove(); menu = null; menuFrom?.setAttribute('aria-expanded', 'false'); if (focus) menuFrom?.focus({preventScroll: true}); menuFrom = null; }
  const FIRST = ['banking', 'housing', 'artificial-intelligence', 'crypto', 'energy', 'cybersecurity', 'semiconductors', 'inflation-prices', 'central-banks', 'employment', 'immigration', 'elections', 'education', 'crime-justice', 'natural-disasters', 'transportation', 'medical-research', 'public-health', 'space', 'climate', 'real-estate', 'sports', 'markets', 'economics', 'technology', 'politics', 'health', 'science', 'culture', 'business'];
  const subjects = t => ctx.topics ? FIRST.filter(id => ctx.topics[id] && C.topicMatch(id, String(t), ctx)) : [];
  const placeIn = t => { const L = ctx.places; if (!L) return null; const p = L.CITIES.find(c => L.accepts({title: t}, c.id)); if (p) return 'local-' + p.id; return [...L.STATES, ...L.COUNTRIES].find(x => L.accepts({title: t}, x.key))?.key || null; };
  async function openMenu(from, r) {
    if (menuFrom === from) return closeMenu(true); closeMenu(); menuFrom = from; from.setAttribute('aria-expanded', 'true');
    const m = el('div', 'hv-menu'); m.setAttribute('role', 'menu'); m.setAttribute('aria-label', 'Story options'); menu = m; const i = r.item, id = i.articleId || i.id;
    const item = (text, fn) => { const b = button(text, '', () => { closeMenu(true); fn(); }); b.setAttribute('role', 'menuitem'); m.append(b); };
    const act = (text, change) => { const before = store.clone(), s = store.clone(); change(s); store.commit(s, 'feedback'); refilter(); toast(text, () => { store.commit(before, 'feedback'); refilter(); }); };
    const rate = dir => s => { s.feedback[id] = {dir, at: Date.now(), topics: subjects(i.title).slice(0, 3), source: C.sourceKey(i), title: C.text(i.title, 140)}; };
    try { await vocabulary(); } catch (_) {} if (menu !== m) return;
    item('Show more like this', () => act(strict() ? 'Noted. For You will show more like this. This view still shows only what you follow.' : 'You will see more like this in For You.', rate(1)));
    item('Show less like this', () => act('Hidden. You will see less like this in your personal views.', rate(-1)));
    const topic = subjects(i.title)[0], where = placeIn(i.title), follow = rule => { const rid = C.ruleId(rule); if (store.state.follows[rid]) return; item((rule.topic ? 'Follow this topic: ' : 'Follow this place: ') + C.label(rule, ctx), () => { const s = store.clone(); s.follows[rid] = {rule, at: Date.now(), order: Object.keys(s.follows).length, pinned: false}; const before = store.clone(); store.commit(s); toast(`Following ${C.label(rule, ctx)}. Alerts stay off.`, () => store.commit(before)); }); };
    if (topic) follow({topic}); if (where) follow({place: where});
    const src = C.sourceKey(i); if (/^[a-z0-9.-]{3,80}$/.test(src)) item('Hide this source: ' + (i.source || i.show || src), () => act(`${i.source || i.show || src} is hidden in your personal views. Restore it in Customize Home.`, s => { s.sources[src] = true; }));
    item('Why am I seeing this?', () => toast(C.why(r, ctx)));
    doc.body.append(m); const b = from.getBoundingClientRect(); m.dataset.at = b.top; const w = m.offsetWidth, hgt = m.offsetHeight; m.style.left = Math.max(8, Math.min(root.innerWidth - w - 8, b.right - w)) + 'px'; m.style.top = Math.max(8, b.bottom + hgt + 8 > root.innerHeight ? b.top - hgt - 4 : b.bottom + 4) + 'px';
    const all = [...m.children]; all.forEach((n, k) => { n.tabIndex = k ? -1 : 0; }); all[0].focus({preventScroll: true});
    m.addEventListener('keydown', e => { const k = all.indexOf(doc.activeElement), to = {ArrowDown: k + 1, ArrowUp: k - 1, Home: 0, End: all.length - 1}[e.key]; if (to !== undefined) { e.preventDefault(); all[(to + all.length) % all.length].focus(); } else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeMenu(true); } });
  }
  doc.addEventListener('pointerdown', e => { if (menu && !menu.contains(e.target) && !menuFrom?.contains(e.target)) closeMenu(); });
  root.addEventListener('scroll', () => { if (menu?.isConnected && Math.abs(menuFrom.getBoundingClientRect().top - Number(menu.dataset.at)) > 24) closeMenu(); }, {passive: true}); root.addEventListener('resize', () => closeMenu());
  function refilter() { rows = rows.filter(r => !C.excluded(r.item, store.state)); clips = clips?.filter(r => !C.excluded(r.item, store.state)) || null; render(); load(); }

  let toastTimer = null;
  function toast(text, undo) {
    doc.querySelector('.hv-toast')?.remove(); clearTimeout(toastTimer); const t = el('div', 'hv-toast'); t.setAttribute('role', 'status'); t.append(el('span', '', text));
    if (undo) t.append(button('Undo', 'hv-link', () => { t.remove(); undo(); say('Undone.'); })); t.append(button('Close', 'hv-link', () => t.remove())); doc.body.append(t);
    const go = () => { toastTimer = setTimeout(() => { if (t.matches(':hover, :focus-within')) go(); else t.remove(); }, 9000); }; go();
  }

  /* ---------- "Happening near you": guests only, and only from a place the guest picks ---------- */
  const NEAR = 'fynx.homeNearby.v1';
  const near = () => { try { return JSON.parse(root.localStorage.getItem(NEAR) || 'null') || {}; } catch (_) { return {}; } }, saveNear = v => { try { root.localStorage.setItem(NEAR, JSON.stringify(v)); } catch (_) {} };
  let nearBox = null, nearRun = 0;
  function drawNearby() {
    if (store.uid !== null || view !== 'global' || near().off) { nearBox?.remove(); nearBox = null; nearRun++; return; }
    if (nearBox) return;
    nearBox = el('section', 'hv-near'); nearBox.setAttribute('aria-label', 'Happening near you'); host.append(nearBox); paintNear();
  }
  async function paintNear(change) {
    const run = ++nearRun, box = nearBox, saved = near().place, off = button('Turn off', 'hv-link', () => { saveNear({off: true}); drawNearby(); toast('“Happening near you” is off in this browser.', () => { saveNear({}); drawNearby(); }); });
    box.replaceChildren(head('Happening near you', off));
    if (!saved || change) {
      const p = el('p', 'nr-source-note', 'Choose a place to see its headlines here. FYNX does not look up where you are, and the choice stays in this browser.'), b = button('Choose a place', 'hv-btn', async () => {
        b.disabled = true; try { await vocabulary({topics: false}); } catch (_) { b.disabled = false; p.textContent = 'The list of places could not be loaded. Try again.'; return; } if (run !== nearRun) return;
        const label = el('label', 'hv-field'), select = el('select'); label.append(el('span', '', 'Place'), select); select.append(new Option('Choose a place…', '')); const L = ctx.places;
        for (const [name, list] of [['Cities', L.CITIES], ['U.S. states', L.STATES], ['Countries', L.COUNTRIES]]) { const g = doc.createElement('optgroup'); g.label = name; for (const x of list) g.append(new Option(x.kind ? x.name : x.name + ', ' + x.state, x.key || 'local-' + x.id)); select.append(g); }
        select.addEventListener('change', () => { if (select.value) { saveNear({place: select.value}); paintNear().then(() => nearBox?.querySelector('a,button')?.focus({preventScroll: true})); } }); b.replaceWith(label); select.focus();
      });
      box.append(p, b); if (change) b.click(); return;
    }
    try { await vocabulary({topics: false}); const r = {rule: C.rule({place: saved}), id: 'near'}; if (!r.rule) throw Error('place'); const name = C.label(r.rule, ctx), data = await root.FynxCoverage.archive(saved, edition()).first(); if (run !== nearRun) return;
      const list = C.select({rules: [r], items: data.items, state: C.empty(), strict: true, ctx, unique: root.FynxCoverage.unique, limit: 4}), g = el('div', 'hv-grid'); for (const x of list) { const a = small(x); a.querySelector('.hv-dots').remove(); g.append(a); }
      box.append(el('p', 'nr-source-note', 'You chose ' + name + '.'), list.length ? g : el('p', 'nr-empty', 'No recent stories about ' + name + '.')); const row = el('div', 'hv-actions'); row.append(link('More from ' + name + ' →', '/news/' + saved, 'hv-btn'), button('Change location', 'hv-btn', () => paintNear(true))); box.append(row);
    } catch (_) { if (run === nearRun) { const row = el('div', 'hv-actions'); row.append(button('Retry', 'hv-btn', () => paintNear()), button('Change location', 'hv-btn', () => paintNear(true))); box.append(el('p', 'nr-empty', 'Local headlines could not be loaded.'), row); } }
  }

  /* ---------- wiring ---------- */
  function openPanel(from, section) { closeMenu(); root.FynxHomeViewsPanel.open({from, section, store, core: C, ctx, vocabulary, view, choose, say, toast, gather, pick: (d, r) => C.select({rules: r, items: d.items, world: d.world, state: store.state, strict: true, ctx, unique: root.FynxCoverage.unique}), href, when}); }
  host.prepend(bar, live);
  function wake() { if (doc.hidden || !personal() || loading || Date.now() - last < CADENCE) return; load(); }
  root.setInterval(wake, 60000); doc.addEventListener('visibilitychange', wake);
  doc.addEventListener('fynx:edition-change', () => { if (personal()) { rows = []; report = null; calendarKey = ''; load(); } });
  doc.addEventListener('fynx:desk-quotes', () => { if (!personal() || !own.markets) return; symbols(); place('markets', markets(), n => host.querySelector('.nr-side').prepend(n)); ticker(); const b = own.briefing?.querySelector('.hv-brief'); if (b) b.replaceWith(briefing(allows('news') ? rows : [])); });
  doc.addEventListener('fynx:terminal-header', () => ticker());
  new MutationObserver(() => { if (personal()) calendar(); }).observe(doc.documentElement, {attributes: true, attributeFilter: ['data-theme']});
  root.addEventListener('storage', e => { if (e.key === S.GUEST || e.key === null) store.reload(); });
  root.addEventListener('online', () => store.flush()); root.addEventListener('offline', () => { barSignature = ''; drawControl(); });
  // The account module is the one the rest of Home already loads. Nothing personal appears before it names the reader.
  import('/assets/js/account-sync.js?v=20261210-sync-quota-1').then(async api => {
    store.bind(api); await api.connected; let key = null, version = 0;
    api.subscribe(async sync => { const uid = sync.uid || null, v = ++version; if (uid !== store.uid) { key = uid ? (await api.stableID(uid)).slice(0, 32) : null; if (v !== version && (api.sync.uid || null) !== uid) return; await store.identity(uid, key); } store.refresh(); });
  }).catch(() => { if (store.uid === undefined) store.identity(null); });
  root.FynxHomeViews = {get view() { return view; }, get state() { return store.clone(); }, get status() { return store.status; }, choose, rows: () => rows.map(r => ({title: r.item.title, why: C.why(r, ctx), matched: r.hits.length > 0})), flush: () => store.flush()};
})(window);
