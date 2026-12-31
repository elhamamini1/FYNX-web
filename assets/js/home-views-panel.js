/* FYNX My Home: the Customize Home panel. It edits a copy of the reader's choices; nothing changes on Home, in the
 * account or in this browser until Save. A side panel on wide screens and a full-height sheet on phones. */
(function (root) {
  'use strict';
  const doc = root.document;
  const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const button = (text, cls, fn, label) => { const b = el('button', cls || 'hv-btn', text); b.type = 'button'; if (fn) b.addEventListener('click', fn); if (label) b.setAttribute('aria-label', label); return b; };
  const LANGS = ['es', 'fr', 'de', 'it', 'pt', 'nl', 'pl', 'ru', 'uk', 'tr', 'ar', 'fa', 'ps', 'ur', 'hi', 'bn', 'zh', 'ja', 'ko', 'id', 'vi', 'th', 'he', 'el', 'sv'];
  const ISO = 'AF AX AL DZ AS AD AO AI AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BA BW BR BN BG BF BI KH CM CA CV KY CF TD CL CN CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI FR GF PF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG MK NO OM PK PW PS PA PG PY PE PH PL PT PR QA RE RO RU RW WS SM ST SA SN RS SC SL SG SK SI SB SO ZA SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TC TV UG UA AE GB US UY UZ VU VE VN YE ZM ZW XK'.split(' ');
  const ALIASES = {ai: 'artificial-intelligence', property: 'housing', homes: 'housing', cryptocurrency: 'crypto', football: 'soccer', jobs: 'employment', stocks: 'markets', bonds: 'fixed-income', 'interest rates': 'central-banks', inflation: 'inflation-prices', fed: 'federal-reserve', 'climate change': 'climate', cars: 'automotive', oil: 'energy', bank: 'banking', banks: 'banking', bancos: 'banking', banque: 'banking', vivienda: 'housing', logement: 'housing', f1: 'formula-1', gold: 'commodities', 'mergers and acquisitions': 'deals', earnings: 'earnings-news', semiconductors: 'semiconductors', movies: 'movies'};
  const FROM_NEWS = {cryptocurrency: 'crypto', stocks: 'markets', bonds: 'fixed-income', 'interest-rates': 'central-banks', 'monetary-policy': 'central-banks', inflation: 'inflation-prices', 'mergers-and-acquisitions': 'deals', earnings: 'earnings-news', gold: 'commodities', oil: 'energy', 'financial-technology': 'fintech', startups: 'entrepreneurs', gdp: 'economics', trade: 'economics', tariffs: 'economics', 'recession-risks': 'economics', 'consumer-spending': 'economics', blockchain: 'crypto', 'digital-payments': 'payments-industry', 'investment-banking': 'banking'};
  const SUGGEST = [['Places', [{place: 'state-idaho'}, {place: 'state-california'}, {place: 'country-united-kingdom'}, {place: 'country-germany'}, {place: 'country-japan'}, {place: 'country-india'}]], ['Business and markets', [{topic: 'banking'}, {topic: 'housing'}, {topic: 'private-equity'}, {topic: 'energy'}, {topic: 'economics'}, {symbol: 'BTC-USD'}]], ['Technology and science', [{topic: 'artificial-intelligence'}, {topic: 'cybersecurity'}, {topic: 'space'}, {topic: 'climate'}]], ['Life', [{topic: 'health'}, {topic: 'education'}, {topic: 'sports'}, {topic: 'culture'}, {topic: 'politics'}]]];

  /* ---------- search ---------- */
  function finder(C, ctx) {
    let countries = null;
    const L = ctx.places, topics = Object.entries(ctx.topics || {});
    const kind = p => p.kind === 'state' ? 'U.S. state' : p.kind === 'country' ? 'Country' : p.kind === 'region' ? 'World region' : 'City in ' + (L.STATES.find(s => s.state === p.state)?.name || p.state);
    function countryIndex() {
      if (countries) return countries; countries = new Map(); const by = new Map(L.COUNTRIES.map(c => [c.iso2, c.key]));
      for (const iso of ISO) { const key = by.get(iso) || 'iso-' + iso; for (const lang of ['en', ...LANGS]) { const n = C.countryName(iso, lang); if (n && n !== iso) { const k = C.fold(n); if (!countries.has(k)) countries.set(k, []); if (!countries.get(k).includes(key)) countries.get(k).push(key); } } }
      return countries;
    }
    const at = (name, q) => { const n = C.fold(name); return n === q ? 3 : n.startsWith(q) ? 2 : q.length > 2 && n.split(/[\s,-]+/).some(w => w.startsWith(q)) ? 1 : 0; };
    function places(q, max = 8) {
      const out = new Map(), add = (rule, title, context, s) => { const id = C.ruleId(rule); if (s && (!out.has(id) || out.get(id).s < s)) out.set(id, {rule: C.rule(rule), title, context, type: 'Place', s}); };
      const [town, ...tail] = q.split(',').map(x => x.trim()), parent = tail.join(', ');
      if (town && parent) {
        // "Meridian, Idaho" or "Paris, Texas": a town inside a place the reader names.
        for (const p of places(parent, 4).filter(x => x.s >= 2 && !x.rule.town)) {
          const city = L.CITIES.find(c => C.fold(c.name) === town && L.STATES.find(s => s.state === c.state)?.key === p.rule.place), known = L.find(p.rule.place)?.cities?.find(c => C.fold(c[0]) === town);
          if (city) add({place: 'local-' + city.id}, city.name, kind(city), 5); else { const name = known?.[0] || title(q0.split(',')[0].trim()); add({place: p.rule.place, town: name}, name, 'In ' + p.title + (known ? '' : ' · found by name'), 4); }
        }
        return [...out.values()].sort((a, b) => b.s - a.s).slice(0, max);
      }
      for (const c of L.CITIES) add({place: 'local-' + c.id}, c.name, kind(c), at(c.name, q) && at(c.name, q) + .3);
      for (const p of [...L.STATES, ...L.COUNTRIES, ...L.REGIONS]) add({place: p.key}, p.name, kind(p), at(p.name, q) && at(p.name, q) + .2);
      for (const [name, keys] of countryIndex()) { const s = at(name, q); if (s) for (const key of keys) { const title = L.find(key)?.name || C.countryName(key.slice(4)); add({place: key}, title, 'Country' + (C.fold(title) === name ? '' : ' · matches “' + name + '”') + (key.startsWith('iso-') ? ' · found by name' : ''), s + .1); } }
      for (const p of [...L.STATES, ...L.COUNTRIES]) for (const [name] of p.cities || []) if (!L.CITIES.some(c => c.name === name && c.state === p.state)) add({place: p.key, town: name}, name, 'City in ' + p.name, at(name, q));
      return [...out.values()].sort((a, b) => b.s - a.s || a.title.localeCompare(b.title)).slice(0, max);
    }
    const title = v => v.replace(/(^|\s)\p{Ll}/gu, c => c.toUpperCase());
    function subjects(q, max = 6) {
      const out = new Map(), add = (rule, name, context, type, s) => { const id = C.ruleId(rule); if (s && (!out.has(id) || out.get(id).s < s)) out.set(id, {rule: C.rule(rule), title: name, context, type, s}); };
      if (ALIASES[q] && ctx.topics[ALIASES[q]]) add({topic: ALIASES[q]}, ctx.topics[ALIASES[q]].label, 'Topic', 'Topic', 4);
      for (const s of root.FynxHomeDesk?.symbols || []) { const short = root.FynxHomeDesk.short(s.symbol); add({symbol: s.symbol}, s.name, `${short} · ${s.group === 'FX' ? 'Currency pair' : s.group === 'Crypto' ? 'Crypto asset' : s.group === 'ETFs' ? 'Fund' : 'Company'}`, 'Market', Math.max(at(s.name, q), C.fold(short) === q ? 3.5 : 0)); }
      for (const [id, t] of topics) add({topic: id}, t.label, 'Topic', 'Topic', at(t.label, q) && at(t.label, q) + .4);
      if (q.length > 3) for (const [id, t] of topics) if (!out.has('tc.' + id) && C.topicMatch(id, q, {topics: ctx.topics})) { add({topic: id}, t.label, 'Topic that covers “' + q + '”', 'Topic', .8); if (out.size > 14) break; }
      return [...out.values()].sort((a, b) => b.s - a.s || a.title.length - b.title.length).slice(0, max);
    }
    let q0 = '';
    function search(text) {
      q0 = C.text(text, 60); const q = C.fold(q0); if (q.length < 2) return [];
      const out = [], both = /^(.{2,}?)\s+(?:in|en|em|à|au|aux|dans)\s+(.{2,})$/iu.exec(q0);
      if (both) {
        const what = subjects(C.fold(both[1]), 2).filter(x => x.s >= 2), save = q0; q0 = both[2]; const where = places(C.fold(both[2]), 4).filter(x => x.s >= 2); q0 = save;
        for (const w of where) for (const s of what.length ? what.slice(0, 1) : [{rule: {phrase: both[1]}, title: '“' + both[1] + '”'}]) out.push({rule: C.rule({...s.rule, ...w.rule}), title: s.title + ' in ' + w.title, context: w.context + ' · both must match', type: 'Topic and place', s: 6});
      }
      const p = places(q), s = out.length ? [] : subjects(q); out.push(...[...p, ...s].sort((a, b) => b.s - a.s).slice(0, 9));
      if (q0.length > 1) out.push({rule: C.rule({phrase: q0}), title: '“' + q0 + '”', context: 'These exact words · people, events or anything else', type: 'Your words', s: 0});
      const seen = new Set(); return out.filter(x => x.rule && !seen.has(C.ruleId(x.rule)) && seen.add(C.ruleId(x.rule)));
    }
    return {search, places: t => { q0 = C.text(t, 60); return places(C.fold(q0), 6); }, subjects: t => subjects(C.fold(t), 6)};
  }

  let dlg = null, dirtyCheck = null;
  function close(force) { if (!dlg?.open) return; if (!force && dirtyCheck?.()) return; dlg.close(); }

  async function open(o) {
    const {store, core: C, ctx, from} = o; if (dlg?.open) return;
    dlg?.remove(); dlg = el('dialog', 'hv-panel'); dlg.setAttribute('aria-labelledby', 'hvPanelTitle'); doc.body.append(dlg);
    const headBar = el('div', 'hv-phead'), title = el('h2', '', 'Customize Home'), x = button('Close', 'hv-link', () => leave()); title.id = 'hvPanelTitle'; title.tabIndex = -1; headBar.append(title, x);
    const body = el('div', 'hv-pbody'), foot = el('div', 'hv-pfoot'); dlg.append(headBar, body, foot); body.append(el('p', 'nr-empty', 'Loading your choices…'));
    dlg.addEventListener('cancel', e => { e.preventDefault(); leave(); }); dlg.addEventListener('close', () => { doc.documentElement.classList.remove('hv-lock'); const d = dlg; setTimeout(() => d.remove(), 0); (from?.isConnected ? from : doc.querySelector('.hv-custom'))?.focus({preventScroll: true}); });
    doc.documentElement.classList.add('hv-lock'); dlg.showModal(); title.focus({preventScroll: true});
    try { await o.vocabulary(); } catch (_) { body.replaceChildren(el('p', '', 'The list of places and topics could not be loaded. Your choices are unchanged.'), button('Retry', 'hv-btn', () => { dlg.close(); open(o); })); return; }
    if (!dlg.open) return;
    const start = store.clone(), owner = store.uid; let draft = store.clone(), page = null, undo = null, find = finder(C, ctx);
    const changes = () => { const d = C.diff(start, C.read(draft)); return d ? Object.entries(d).reduce((n, [k, v]) => n + (k === 'v' ? 0 : v && typeof v === 'object' ? Object.keys(v).length : 1), 0) : 0; };
    dirtyCheck = () => changes() > 0;
    const say = el('p', 'hv-sr'); say.setAttribute('role', 'status'); const tell = t => { say.textContent = ''; setTimeout(() => { say.textContent = t; }, 40); };
    const labelOf = r => C.label(r, ctx);

    function footer(asking) {
      foot.replaceChildren(say); const n = changes();
      if (asking) { foot.append(el('span', 'hv-count', 'Discard your changes?'), button('Keep editing', 'hv-btn', () => { footer(); foot.querySelector('button')?.focus(); }), button('Discard', 'hv-btn is-danger', () => dlg.close())); foot.querySelector('button').focus(); return; }
      foot.append(el('span', 'hv-count', n ? (n === 1 ? '1 change not saved' : n + ' changes not saved') : 'No changes'));
      if (n) foot.append(button('Cancel', 'hv-btn', leave), button('Save', 'hv-btn is-main', save)); else foot.append(button('Done', 'hv-btn is-main', () => dlg.close()));
    }
    function leave() { if (changes()) footer(true); else dlg.close(); }
    function save() {
      if (store.uid !== owner) { dlg.close(); o.toast('Your account changed, so these choices were not saved.'); return; }
      // Apply only what was edited here, on top of anything another device saved while this was open.
      const patch = C.diff(start, C.read(draft)), next = C.read(C.merge(JSON.parse(JSON.stringify(encode(store.clone()))), patch)); store.commit(next); dlg.close();
      const s = store.state, none = o.view === 'global' && C.hasInterests(s) && !C.hasInterests(start);
      o.toast(({device: 'Saved on this device.', blocked: 'This browser blocked saving. Your choices last until you leave this page.'}[store.status] || 'Saved. Syncing to your account.') + (none ? ' Choose For You or My Interests to see them.' : ''));
    }
    // C.read stores publishers with dots; the wire format does not.
    const encode = s => ({...s, sources: Object.fromEntries(Object.entries(s.sources).map(([k, v]) => [k.replace(/\./g, '~'), v]))});

    const redraw = keepFocus => { const y = body.scrollTop, f = keepFocus && doc.activeElement?.dataset?.key; page(); body.scrollTop = y; if (f) [...body.querySelectorAll('[data-key]')].find(n => n.dataset.key === f)?.focus({preventScroll: true}); footer(); };
    function change(fn, message, canUndo) { const before = JSON.stringify(draft); fn(); undo = canUndo ? {before, message} : null; redraw(true); if (message) tell(message); }
    const undoRow = () => { if (!undo) return null; const u = undo, p = el('p', 'hv-undo'); p.append(el('span', '', u.message + ' '), button('Undo', 'hv-link', () => { draft = JSON.parse(u.before); undo = null; redraw(); tell('Undone.'); })); return p; };
    const section = (name, note, open = true) => { const d = el('details', 'hv-sect'), s = el('summary', '', name); d.open = openState[name] ?? open; d.addEventListener('toggle', () => { openState[name] = d.open; }); d.append(s); if (note) d.append(el('p', 'hv-note', note)); return d; };
    const openState = {}; if (o.section === 'markets') openState.Markets = true;

    /** Rows that can be dragged by the handle, or moved with the arrow keys and the Up and Down buttons. */
    function orderable(list, rows, move) {
      rows.forEach(({node, id, name}, i) => {
        node.dataset.row = id; const tools = el('span', 'hv-move'), grip = button('', 'hv-grip', null, `Reorder ${name}. Position ${i + 1} of ${rows.length}. Use the arrow keys.`); grip.textContent = '⠿'; grip.dataset.key = 'grip:' + id;
        const up = button('↑', 'hv-step', () => move(i, i - 1), 'Move ' + name + ' up'), down = button('↓', 'hv-step', () => move(i, i + 1), 'Move ' + name + ' down'); up.disabled = !i; down.disabled = i === rows.length - 1; up.dataset.key = 'up:' + id; down.dataset.key = 'down:' + id;
        grip.addEventListener('keydown', e => { const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : null; if (to === null) return; e.preventDefault(); if (to >= 0 && to < rows.length) move(i, to); });
        grip.addEventListener('pointerdown', e => {
          if (e.button) return; e.preventDefault(); grip.setPointerCapture(e.pointerId); node.classList.add('is-drag'); let to = i;
          const drag = ev => { const over = [...list.children].filter(n => n.dataset.row), hit = over.findIndex(n => { const b = n.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; }); const at = hit < 0 ? over.length : hit, cur = over.indexOf(node); if (at !== cur && at !== cur + 1) list.insertBefore(node, over[at] || null); to = [...list.children].filter(n => n.dataset.row).indexOf(node); };
          const end = ev => { grip.removeEventListener('pointermove', drag); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end); node.classList.remove('is-drag'); if (ev.type === 'pointerup' && to !== i) move(i, to); else redraw(true); };
          grip.addEventListener('pointermove', drag); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
        });
        tools.append(grip, up, down); node.prepend(tools); list.append(node);
      });
      return list;
    }
    const shift = (list, a, b) => { const n = list.slice(), [x] = n.splice(a, 1); n.splice(b, 0, x); return n; };

    /** Search box plus the "place, topic or both" step. `has` says what is already followed; `add` receives a rule. */
    function adder(has, add, target) {
      const box = el('div', 'hv-adder'), label = el('label', 'hv-field'), input = el('input'), results = el('ul', 'hv-results'), count = el('p', 'hv-sr'); count.setAttribute('role', 'status'); label.append(el('span', '', 'Search places, topics, companies, people or your own words'), input);
      input.type = 'search'; input.autocomplete = 'off'; input.maxLength = 60; input.placeholder = 'Try “housing in Boise” or “Paris, Texas”'; input.dataset.key = 'search'; input.value = memory.q; box.append(label, count, results);
      const paint = () => {
        memory.q = input.value; results.replaceChildren(); if (memory.pick) { results.append(builder()); return; }
        const list = find.search(input.value); count.textContent = input.value.trim().length < 2 ? '' : list.length + ' results';
        for (const r of list) {
          const li = el('li', 'hv-result'), text = el('div'), on = has(r.rule), nm = el('strong', '', r.title); if (r.type === 'Your words') nm.setAttribute('translate', 'no'); text.append(nm, el('small', '', r.context)); li.append(text, el('span', 'hv-type', r.type));
          const plain = r.rule.place && Object.keys(r.rule).length <= (r.rule.town ? 2 : 1) || !r.rule.place;
          const acts = el('span', 'hv-ractions'); if (plain) acts.append(button('Combine', 'hv-btn', () => { memory.pick = r.rule; memory.mode = null; paint(); results.querySelector('input')?.focus(); }, 'Combine ' + r.title + ' with a ' + (r.rule.place ? 'topic' : 'place')));
          acts.append(button(on ? 'Following' : 'Add', 'hv-btn' + (on ? '' : ' is-main'), () => { if (!on) add(r.rule); }, (on ? 'Following ' : 'Add ') + r.title + ', ' + r.context)); if (on) acts.lastChild.disabled = true; li.append(acts); results.append(li);
        }
        if (list.length && !list.some(r => r.rule.place)) results.append(el('li', 'hv-note', 'Looking for a town, province or state that is not listed? Add its country, such as “Quebec, Canada”.'));
      };
      function builder() {
        const base = memory.pick, li = el('li', 'hv-builder'), isPlace = !!base.place, group = el('fieldset'); group.append(el('legend', '', labelOf(base))); let rule = base;
        const alone = isPlace ? 'Everything in this place' : 'This topic anywhere', both = 'This topic in this place', other = el('input'), list = el('datalist'); list.id = 'hvOther'; other.setAttribute('list', 'hvOther'); other.type = 'text'; other.maxLength = 60; other.placeholder = isPlace ? 'Topic, company or your own words' : 'Place, or Town, Country'; other.setAttribute('aria-label', other.placeholder);
        const text = el('p', 'hv-sentence'), hint = el('p', 'hv-note'), wide = el('p', 'hv-note'), go = button('Add', 'hv-btn is-main', () => { if (rule && !has(rule)) { memory.pick = null; memory.q = ''; add(rule); } }); text.setAttribute('role', 'status');
        const upd = () => {
          const mode = group.querySelector('input:checked')?.value; other.hidden = mode !== 'both'; rule = base; let problem = '';
          if (mode === 'both') { const v = other.value.trim(), known = options.get(v), found = known || (isPlace ? null : find.places(v).filter(x => x.s >= 3)[0]?.rule), what = isPlace && !known ? find.subjects(v).filter(x => x.s >= 3)[0]?.rule : null; const extra = found || what || (isPlace && v.length > 1 ? {phrase: v} : null); rule = extra ? C.rule({...base, ...extra}) : null; if (!rule) problem = v.length < 2 ? (isPlace ? 'Choose the topic.' : 'Choose the place.') : 'That place was not found. For a smaller place, write the town and its country or state, such as “Göttingen, Germany”.'; }
          text.textContent = rule ? C.sentence(rule, ctx) + (has(rule) ? ' You already follow this.' : '') : problem; hint.textContent = rule ? C.coverage(rule, ctx).note : ''; go.disabled = !rule || has(rule);
          const b = rule && C.coverage(rule, ctx).level !== 'desk' && C.broader(rule, ctx); wide.replaceChildren(); if (b) wide.append('Too narrow? ', button('Use “' + labelOf(b) + '” instead', 'hv-link', () => { memory.pick = null; memory.q = ''; add(b); }));
        };
        const options = new Map();
        other.addEventListener('input', () => { list.replaceChildren(); options.clear(); for (const r of isPlace ? find.subjects(other.value) : find.places(other.value)) { const name = r.title + ' (' + r.context + ')'; options.set(name, r.rule); list.append(new Option(name)); } upd(); });
        for (const [v, name] of [['alone', alone], ['both', both]]) { const l = el('label', 'hv-choice'), i = el('input'); i.type = 'radio'; i.name = 'hvScope'; i.value = v; i.checked = v === 'both'; i.addEventListener('change', upd); l.append(i, el('span', '', name)); group.append(l); }
        const acts = el('div', 'hv-actions'); acts.append(go, button('Back to results', 'hv-btn', () => { memory.pick = null; paint(); input.focus(); })); li.append(group, other, list, text, hint, wide, acts); upd(); return li;
      }
      let t; input.addEventListener('input', () => { memory.pick = null; clearTimeout(t); t = setTimeout(paint, 140); }); input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(t); paint(); } }); paint(); return box;
    }
    const memory = {q: '', pick: null};

    /* ---------- main page ---------- */
    function main() {
      page = main; body.replaceChildren(); title.textContent = 'Customize Home';
      if (store.uid === null) { const p = el('p', 'hv-note', 'You are not signed in. Your choices are saved in this browser only. '), a = el('a', '', 'Sign in to keep them on every device'); a.href = '/auth/login?returnTo=%2Fhome'; p.append(a, '.'); body.append(p); }
      const waiting = store.uid && store.guest(); if (waiting) { const n = Object.keys(waiting.follows).length + Object.keys(waiting.timelines).length, p = el('div', 'hv-card'); p.append(el('p', '', `This browser also has ${n} Home ${n === 1 ? 'choice' : 'choices'} made while signed out. They are not in your account.`), button('Add them to my account', 'hv-btn', () => change(() => { draft.follows = {...waiting.follows, ...draft.follows}; draft.timelines = {...waiting.timelines, ...draft.timelines}; }, 'Added. Save to keep them.', true))); body.append(p); }
      const u = undoRow(); if (u) body.append(u);
      const has = r => !!draft.follows[C.ruleId(r)], add = r => { if (Object.keys(draft.follows).length >= C.LIMIT.follows) return tell('You can follow up to ' + C.LIMIT.follows + ' interests.'); memory.q = ''; change(() => { draft.follows[C.ruleId(r)] = {rule: r, at: Date.now(), order: Object.keys(draft.follows).length, pinned: false}; }, 'Added ' + labelOf(r) + '.', true); };
      const s1 = section('Add interests'); s1.append(adder(has, add)); const sug = el('div', 'hv-suggest'); for (const [name, list] of SUGGEST) { const row = el('div'); row.append(el('h4', '', name)); for (const r of list) if (!has(r)) row.append(button('+ ' + labelOf(r), 'hv-chip', () => add(C.rule(r)), 'Add ' + labelOf(r))); if (row.childElementCount > 1) sug.append(row); } const more = el('details'); more.open = openState.sug ?? !Object.keys(draft.follows).length; more.addEventListener('toggle', () => { openState.sug = more.open; }); more.append(el('summary', '', 'Suggestions'), sug); s1.append(more); body.append(s1);

      const follows = C.sorted(draft.follows), s2 = section('What you follow (' + follows.length + ')', follows.length ? 'Each line works on its own. Pinned interests come first in For You. Following never turns on alerts.' : 'Nothing yet. Home stays on Global.');
      s2.append(orderable(el('ul', 'hv-list'), follows.map(f => {
        const li = el('li'), t = el('div', 'hv-ltext'), nm = labelOf(f.rule), a = el('span', 'hv-lact'); t.append(el('strong', '', nm), el('small', '', C.sentence(f.rule, ctx)));
        const pin = button(f.pinned ? 'Unpin' : 'Pin', 'hv-btn', () => change(() => { draft.follows[f.id].pinned = !f.pinned; }, nm + (f.pinned ? ' unpinned.' : ' pinned.')), (f.pinned ? 'Unpin ' : 'Pin ') + nm); pin.dataset.key = 'pin:' + f.id; pin.setAttribute('aria-pressed', String(f.pinned));
        a.append(pin, button('Unfollow', 'hv-btn', () => change(() => { delete draft.follows[f.id]; }, 'Unfollowed ' + nm + '.', true), 'Unfollow ' + nm)); li.append(t, a); return {node: li, id: f.id, name: nm};
      }), (a, b) => change(() => { shift(follows, a, b).forEach((f, i) => { draft.follows[f.id].order = i; if (f.id === follows[a].id) draft.follows[f.id].pinned = follows[b].pinned; }); }, `Moved to position ${b + 1}.`))); body.append(s2);

      const tl = C.sorted(draft.timelines), s3 = section('Timelines (' + tl.length + ')', 'A timeline is its own view with its own interests. Pinned timelines sit next to My Interests; the others are under More.');
      s3.append(orderable(el('ul', 'hv-list'), tl.map(t => {
        const li = el('li'), x = el('div', 'hv-ltext'), a = el('span', 'hv-lact'), nm = el('strong', '', t.name); nm.setAttribute('translate', 'no'); x.append(nm, el('small', '', Object.values(t.rules).map(labelOf).join(', ') || 'Nothing followed yet'));
        const pin = button(t.pinned ? 'Unpin' : 'Pin', 'hv-btn', () => change(() => { draft.timelines[t.id].pinned = !t.pinned; }, t.name + (t.pinned ? ' unpinned. The timeline is kept.' : ' pinned.')), (t.pinned ? 'Unpin ' : 'Pin ') + t.name); pin.dataset.key = 'tpin:' + t.id; pin.setAttribute('aria-pressed', String(t.pinned));
        a.append(button('Edit', 'hv-btn', () => editor(t.id), 'Edit ' + t.name), pin); li.append(x, a); return {node: li, id: t.id, name: t.name};
      }), (a, b) => change(() => { shift(tl, a, b).forEach((t, i) => { draft.timelines[t.id].order = i; if (t.id === tl[a].id) draft.timelines[t.id].pinned = tl[b].pinned; }); }, `Moved to position ${b + 1}.`)));
      s3.append(button('Create a timeline', 'hv-btn', () => { if (tl.length >= C.LIMIT.timelines) return tell('You can keep up to ' + C.LIMIT.timelines + ' timelines.'); editor(null); })); body.append(s3);

      const s4 = section('Opening view', 'What Home shows when you open it.', false), l4 = el('label', 'hv-field'), sel = el('select'); sel.dataset.key = 'startup'; sel.append(new Option('The view I used last', ''), new Option('Global', 'global'), new Option('For You', 'for-you'), new Option('My Interests', 'interests'), ...tl.map(t => new Option(t.name, 'timeline:' + t.id))); sel.value = draft.startup || ''; sel.addEventListener('change', () => change(() => { draft.startup = sel.value || null; }, 'Opening view set to ' + sel.selectedOptions[0].text + '.')); l4.append(el('span', '', 'Open Home with'), sel); s4.append(l4); body.append(s4);

      const pos = C.SECTIONS.map((x, i) => ({...x, i})), ordered = pos.filter(x => !['briefing', 'more'].includes(x.id)).sort((a, b) => (draft.sections[a.id]?.order ?? a.i) - (draft.sections[b.id]?.order ?? b.i)), s5 = section('Home sections', 'For your personal views only. Global always keeps its own layout.', false);
      const toggle = x => { const l = el('label', 'hv-choice'), c = el('input'); c.type = 'checkbox'; c.checked = !draft.sections[x.id]?.hidden; c.dataset.key = 'sec:' + x.id; c.addEventListener('change', () => change(() => { draft.sections[x.id] = {hidden: !c.checked, order: draft.sections[x.id]?.order ?? null}; }, x.label + (c.checked ? ' shown.' : ' hidden.'))); l.append(c, el('span', '', x.label)); return l; };
      const fixed = el('div', 'hv-fixed'); fixed.append(...pos.filter(x => ['briefing', 'more'].includes(x.id)).map(toggle)); s5.append(fixed, orderable(el('ul', 'hv-list'), ordered.map(x => { const li = el('li'); li.append(toggle(x)); return {node: li, id: x.id, name: x.label}; }), (a, b) => change(() => { shift(ordered, a, b).forEach((x, i) => { draft.sections[x.id] = {hidden: draft.sections[x.id]?.hidden === true, order: i}; }); }, `Moved to position ${b + 1}.`)));
      s5.append(button('Restore all sections', 'hv-btn', () => change(() => { draft.sections = {}; }, 'Sections restored to today’s layout.', true))); body.append(s5);

      const s6 = section('Markets', 'Instruments for the ticker and Markets in For You and My Interests. Your watchlist and portfolio are not changed.', false), grid = el('div', 'hv-checks'); for (const g of ['Stocks', 'ETFs', 'Crypto', 'FX']) { grid.append(el('h4', '', {ETFs: 'Funds', FX: 'Currencies'}[g] || g)); for (const x of (root.FynxHomeDesk?.symbols || []).filter(y => y.group === g)) { const l = el('label', 'hv-choice'), c = el('input'); c.type = 'checkbox'; c.checked = x.symbol in draft.instruments; c.dataset.key = 'i:' + x.symbol; c.addEventListener('change', () => { if (c.checked && Object.keys(draft.instruments).length >= C.LIMIT.instruments) { c.checked = false; return tell('Choose up to ' + C.LIMIT.instruments + ' instruments.'); } change(() => { if (c.checked) draft.instruments[x.symbol] = Object.keys(draft.instruments).length; else delete draft.instruments[x.symbol]; }); }); l.append(c, el('span', '', root.FynxHomeDesk.short(x.symbol) + ' · ' + x.name)); grid.append(l); } } s6.append(grid); body.append(s6);

      const reuse = existing(has); if (reuse.length) { const s = section('Reuse what you already follow', 'These come from other parts of FYNX. Adding one here does not change it there.', false), g = el('div', 'hv-suggest'); for (const [name, list] of reuse) { const row = el('div'); row.append(el('h4', '', name)); for (const r of list) row.append(button('+ ' + labelOf(r), 'hv-chip', () => add(r), 'Add ' + labelOf(r))); g.append(row); } s.append(g); body.append(s); }

      const s7 = section('Recommendations', null, false), hist = el('label', 'hv-choice'), hc = el('input'), allowed = store.uid || root.FynxConsent?.allows('personalization'); hc.type = 'checkbox'; hc.checked = draft.useHistory; hc.disabled = !allowed; hc.dataset.key = 'history'; hc.addEventListener('change', () => change(() => { draft.useHistory = hc.checked; })); hist.append(hc, el('span', '', 'Use my reading history to order For You')); s7.append(hist, el('p', 'hv-note', allowed ? 'Off unless you turn it on. It can never add stories to My Interests or a timeline.' : 'To use this, turn on Personalization in Cookie settings.'));
      if (root.FYNXYourNews?.getHistory?.().length) { const p = el('p', 'hv-note'), b = button('Clear reading history', 'hv-link', () => { if (b.dataset.sure) { root.FYNXYourNews.clearHistory(); p.textContent = 'Reading history cleared.'; tell('Reading history cleared.'); } else { b.dataset.sure = '1'; b.textContent = 'Clear it everywhere in FYNX? This cannot be undone. Tap again to clear.'; } }); p.append(b); s7.append(p); }
      const hidden = Object.keys(draft.sources), rated = Object.entries(draft.feedback); s7.append(el('h4', '', 'Hidden sources')); if (!hidden.length) s7.append(el('p', 'hv-note', 'None. Use the menu on a story to hide its source.')); for (const h of hidden) { const p = el('p', 'hv-line'); p.append(el('span', '', h), button('Restore', 'hv-btn', () => change(() => { delete draft.sources[h]; }, h + ' restored.', true), 'Restore ' + h)); s7.append(p); }
      if (rated.length) { s7.append(el('h4', '', 'More and less')); for (const [id, f] of rated.slice(0, 20)) { const p = el('p', 'hv-line'); p.append(el('span', '', (f.dir > 0 ? 'More like: ' : 'Less like: ') + (f.title || f.source)), button('Remove', 'hv-btn', () => change(() => { delete draft.feedback[id]; }, 'Removed.', true), 'Remove feedback about ' + (f.title || f.source))); s7.append(p); } } body.append(s7);

      if (root.FynxHomeViewsAlerts) { const now = store.clone(), rows = [...C.sorted(now.follows).map(f => ({id: f.id, name: labelOf(f.rule)})), ...C.sorted(now.timelines).map(t => ({id: 'timeline-' + t.id, name: t.name}))], sa = section('Alerts', rows.length ? null : 'Save an interest or timeline first.', false), box = el('div'); if (rows.length) root.FynxHomeViewsAlerts.draw(box, rows, tell); sa.append(box); body.append(sa); }
      const s8 = section('Reset personalized Home', null, false), count = (n, one, many) => n + ' ' + (n === 1 ? one : many), box = el('div'); box.append(el('p', 'hv-note', `This removes ${count(follows.length, 'interest', 'interests')}, ${count(tl.length, 'timeline', 'timelines')}, ${count(hidden.length, 'hidden source', 'hidden sources')}, your story feedback, section layout, chosen instruments and opening view. Your News follows, saved stories, watchlist, portfolio, journal, alerts and subscription are not touched.`)); const rb = button('Reset personalized Home', 'hv-btn is-danger', () => { box.append(ask); rb.hidden = true; ask.querySelector('button').focus(); }), ask = el('div', 'hv-actions'); ask.append(el('strong', '', 'Reset now? This cannot be undone.'), button('Keep my choices', 'hv-btn', () => { ask.remove(); rb.hidden = false; rb.focus(); }), button('Reset', 'hv-btn is-danger', () => { if (store.uid !== owner) return dlg.close(); store.reset(); dlg.close(); o.choose('global'); o.toast('Personalized Home was reset. You are on Global.'); })); box.append(rb); s8.append(box); body.append(s8);
      footer();
    }
    /** Follows and places kept elsewhere in FYNX, offered one by one. */
    function existing(has) {
      const out = [], N = root.FYNXYourNews, ok = list => { const seen = new Set(); return list.map(C.rule).filter(r => r && !has(r) && !seen.has(C.ruleId(r)) && seen.add(C.ruleId(r))); }, topic = id => ctx.topics[id] ? {topic: id} : ctx.topics[FROM_NEWS[id]] ? {topic: FROM_NEWS[id]} : null;
      if (N) { const a = ok([...N.getTopics().map(topic).filter(Boolean), ...N.getRegions().map(id => ({place: ctx.places.find('country-' + id) ? 'country-' + id : 'region-' + id})).filter(r => ctx.places.find(r.place)), ...N.getCompanies().map(symbol => ({symbol}))]); if (a.length) out.push(['Your News', a]); }
      try { const v = JSON.parse(root.localStorage.getItem('fynx.localNews.v1') || 'null'), a = ok((v?.saved || []).map(id => ctx.places.find(id)).filter(Boolean).map(p => ({place: p.key || 'local-' + p.id}))); if (a.length) out.push(['Saved places', a]); } catch (_) {}
      const w = ok((root.FynxHomeDesk?.state.watch || []).map(symbol => ({symbol}))); if (w.length) out.push(['My watchlist', w]); return out;
    }

    /* ---------- timeline editor ---------- */
    function editor(id) {
      const old = id && draft.timelines[id], t = old ? JSON.parse(JSON.stringify(old)) : {name: '', rules: {}, at: Date.now(), order: Object.keys(draft.timelines).length, pinned: true, types: Object.fromEntries(C.TYPES.map(x => [x.id, true]))}, was = JSON.stringify(t); memory.q = ''; memory.pick = null; let run = 0;
      const show = () => {
        page = show; body.replaceChildren(); title.textContent = old ? 'Edit timeline' : 'New timeline';
        const l = el('label', 'hv-field'), name = el('input'); name.type = 'text'; name.maxLength = C.LIMIT.name; name.value = t.name; name.dataset.key = 'name'; name.placeholder = 'For example, Boise Real Estate'; name.addEventListener('input', () => { t.name = name.value; error.textContent = ''; }); const error = el('p', 'hv-error'); error.setAttribute('role', 'alert'); l.append(el('span', '', 'Name'), name); body.append(l, error);
        body.append(el('h3', '', 'What it follows')); const ul = el('ul', 'hv-list'); for (const [rid, r] of Object.entries(t.rules)) { const li = el('li'), x = el('div', 'hv-ltext'); x.append(el('strong', '', labelOf(r)), el('small', '', C.sentence(r, ctx))); li.append(x, button('Remove', 'hv-btn', () => { delete t.rules[rid]; redraw(); tell('Removed ' + labelOf(r) + '.'); }, 'Remove ' + labelOf(r))); ul.append(li); } if (!ul.childElementCount) ul.append(el('li', 'hv-note', 'Add at least one place, topic or phrase.')); body.append(ul);
        body.append(adder(r => !!t.rules[C.ruleId(r)], r => { if (Object.keys(t.rules).length >= C.LIMIT.rules) return tell('A timeline can follow up to ' + C.LIMIT.rules + ' things.'); memory.q = ''; t.rules[C.ruleId(r)] = r; redraw(); tell('Added ' + labelOf(r) + '.'); body.querySelector('[data-key=search]')?.focus({preventScroll: true}); }));
        body.append(el('h3', '', 'What it shows')); const types = el('div', 'hv-checks'); for (const x of C.TYPES) { const c = el('input'), w = el('label', 'hv-choice'); c.type = 'checkbox'; c.checked = t.types[x.id]; c.addEventListener('change', () => { t.types[x.id] = c.checked; }); w.append(c, el('span', '', x.label)); types.append(w); } body.append(types);
        const out = el('div', 'hv-preview'); out.setAttribute('aria-live', 'polite'); const pv = button('Preview stories', 'hv-btn', async () => {
          const mine = ++run, rules = Object.entries(t.rules).map(([i, rule]) => ({id: i, rule, pinned: false})); if (!rules.length) { out.replaceChildren(el('p', 'hv-note', 'Add something to follow first.')); return; } out.replaceChildren(el('p', 'hv-note', 'Checking the sources…'));
          try { const d = await o.gather(rules, {strict: true}), list = o.pick(d, rules); if (mine !== run || !dlg.open) return; const ol = el('ul', 'hv-plist'); for (const r of list.slice(0, 6)) { const li = el('li'); li.append(el('strong', '', r.item.title), el('small', '', r.item.source + ' · ' + o.when(r.item.publishedAt) + ' · ' + labelOf(r.hits[0].rule))); ol.append(li); } out.replaceChildren(el('p', 'hv-note', list.length ? `${list.length} matching ${list.length === 1 ? 'story' : 'stories'} now. This preview does not change your Home.` : d.failed ? 'Some sources could not be checked, so this preview is incomplete.' : 'No matching stories right now. You can still save the timeline.'), ol); }
          catch (_) { if (mine === run) out.replaceChildren(el('p', 'hv-note', 'The preview could not be loaded. Try again.')); }
        }); body.append(pv, out);
        const row = el('div', 'hv-actions'); row.append(button(old ? 'Apply changes' : 'Create timeline', 'hv-btn is-main', () => { t.name = C.text(t.name, C.LIMIT.name); if (!t.name) { error.textContent = 'Give the timeline a name.'; name.focus(); return; } if (Object.entries(draft.timelines).some(([k, x]) => k !== id && C.fold(x.name) === C.fold(t.name))) { error.textContent = 'You already have a timeline with this name.'; name.focus(); return; } const key = id || 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); draft.timelines[key] = t; memory.q = ''; back(); redraw(); tell(t.name + ' is ready. Save to keep it.'); }), button('Back', 'hv-btn', () => { if (JSON.stringify(t) !== was && !row.dataset.sure) { row.dataset.sure = '1'; error.textContent = 'Your edits to this timeline are not applied. Choose Back again to leave them.'; return; } back(); })); body.append(row);
        if (old) { const d = el('div', 'hv-actions'); d.append(button('Delete timeline', 'hv-btn is-danger', () => { d.replaceChildren(el('strong', '', `Delete “${old.name}”? Your interests and saved stories stay.`), button('Keep it', 'hv-btn', () => redraw()), button('Delete', 'hv-btn is-danger', () => { const before = JSON.stringify(draft); delete draft.timelines[id]; if (draft.startup === 'timeline:' + id) draft.startup = null; if (draft.view === 'timeline:' + id) draft.view = 'global'; undo = {before, message: old.name + ' deleted.'}; back(); tell(old.name + ' deleted.'); })); d.querySelector('button').focus(); })); body.append(d); }
        footer();
      };
      const back = () => { memory.q = ''; memory.pick = null; openState['Timelines (' + Object.keys(draft.timelines).length + ')'] = true; main(); body.scrollTop = 0; title.focus({preventScroll: true}); }; show(); body.scrollTop = 0; title.focus({preventScroll: true});
    }
    main(); if (o.section === 'markets') [...body.querySelectorAll('summary')].find(s => s.textContent === 'Markets')?.scrollIntoView();
  }
  root.FynxHomeViewsPanel = {open, close, finder};
})(window);
