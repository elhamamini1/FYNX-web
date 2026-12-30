/* FYNX Terminal plugin: the user's own lists.
 *  MYWL   watchlists: up to 5 named lists of any markets, with a price target and a note per market
 *  NOTES  trader notebook: quick notes tagged with a market, pinned or searched, exportable
 * Both are saved with T.store (fx-term-mywl, fx-term-notes); saved-settings.js keeps them in the signed-in FYNX
 * account and on every device. Each setting must stay under the sync limit (T.Studio.SYNC_LIMIT), so lists and
 * notes have caps and the panels say when something stays on this device only. User text is shown with
 * textContent only. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const X = T.Studio; if (!X) return;
  const {S, el, btn, signed, tone, finite} = T;
  const $ = id => document.getElementById(id);
  const LIMIT = X.SYNC_LIMIT - 800;
  const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n);

  /* =============================================================================================== WATCHLISTS */
  const MAX_LISTS = 5, MAX_ITEMS = 40, NOTE_LEN = 140;
  const DEF = {lists: [{name: 'My markets', items: ['^GSPC', 'NVDA', 'AAPL', 'MSFT', 'TSLA', 'BTC-USD', 'EURUSD=X', 'GC=F'].map(s => ({s}))}], cur: 0, sort: 'manual'};
  function wl() {
    const v = X.read('mywl', null);
    if (!v || !Array.isArray(v.lists) || !v.lists.length) return structuredClone(DEF);
    const lists = v.lists.slice(0, MAX_LISTS).map((l, i) => ({name: clean(l?.name, 24) || `List ${i + 1}`, items: (Array.isArray(l?.items) ? l.items : []).filter(x => typeof x?.s === 'string' && /^[A-Za-z0-9.\-=^&]{1,24}$/.test(x.s)).slice(0, MAX_ITEMS)
      .map(x => ({s: x.s, ...(finite(x.t) && x.t > 0 ? {t: x.t} : {}), ...(x.n ? {n: clean(x.n, NOTE_LEN)} : {}), ...(finite(x.a) ? {a: x.a} : {}), ...(typeof x.d === 'string' ? {d: x.d.slice(0, 10)} : {})}))}));
    return {lists, cur: Math.min(Math.max(0, v.cur | 0), lists.length - 1), sort: ['manual', 'chg', 'name', 'dist'].includes(v.sort) ? v.sort : 'manual'};
  }
  X.watchSymbols = () => wl().lists.map(l => ({name: l.name, syms: l.items.map(x => x.s)}));
  let msg = '';
  function wlSave(v, note) {
    if (JSON.stringify(v).length > LIMIT) { msg = 'This list is full for account sync: remove a market or shorten a note.'; T.R('mywl'); PG?.rerender(); return false; }
    X.write('mywl', v); msg = note || ''; T.R('mywl'); if (PG?.isOpen()) PG.rerender(); return true;
  }
  const list = v => v.lists[v.cur];
  function addMarket(sym, v = wl()) {
    const l = list(v); if (l.items.some(x => x.s === sym)) { msg = `${T.shortOf(sym)} is already on ${l.name}.`; T.R('mywl'); return; }
    if (l.items.length >= MAX_ITEMS) { msg = `${l.name} holds ${MAX_ITEMS} markets: remove one first.`; T.R('mywl'); return; }
    const q = X.quote(sym); l.items.push({s: sym, ...(q && finite(q.price) ? {a: q.price} : {}), d: new Date().toISOString().slice(0, 10)});
    wlSave(v, `Added ${T.shortOf(sym)} to ${l.name}.`);
  }
  const addFlow = () => T.openFinder({title: 'Add to your watchlist', onPick: m => addMarket(m.symbol)});
  X.watchTools = {wl, addFlow, editItem};
  const dist = (x, q) => finite(x.t) && finite(q?.price) && q.price ? (x.t / q.price - 1) * 100 : null;
  function sorted(v) {
    const items = [...list(v).items];
    if (v.sort === 'chg') items.sort((a, b) => (X.quote(b.s)?.changePercent ?? -1e9) - (X.quote(a.s)?.changePercent ?? -1e9));
    else if (v.sort === 'name') items.sort((a, b) => T.shortOf(a.s).localeCompare(T.shortOf(b.s)));
    else if (v.sort === 'dist') items.sort((a, b) => Math.abs(dist(a, X.quote(a.s)) ?? 1e9) - Math.abs(dist(b, X.quote(b.s)) ?? 1e9));
    return items;
  }
  function sparkFor(sym, box) {
    const h = T.MKQ()[sym]?.history;
    if (Array.isArray(h) && h.length > 5) { box.append(X.spark(h.slice(-22).map(r => r[1]), {W: 70, H: 20})); return; }
    X.daily(sym, '3mo').then(d => { const rows = (d?.rows || []).slice(-22); if (rows.length > 4 && box.isConnected) box.replaceChildren(X.spark(rows.map(r => r.close), {W: 70, H: 20})); });
  }
  function editItem(sym) {
    const v = wl(), l = list(v), i = l.items.findIndex(x => x.s === sym); if (i < 0) return;
    const x = l.items[i], q = X.quote(sym);
    T.inspect(`${T.shortOf(sym)} · ${l.name}`, body => {
      T.kv(body, [['Market', T.nameOf(sym)], ['Last', q ? X.fmtPx(sym, q.price) : '—'], ['Today', q ? signed(q.changePercent, 2, '%') : '—'], ['Added', x.d ? `${x.d}${finite(x.a) ? ' at ' + X.fmtPx(sym, x.a) : ''}` : ''], ['Since added', finite(x.a) && q ? signed((q.price / x.a - 1) * 100, 2, '%') : '']]);
      const f = el('form', 'st-form');
      const tl = el('label', '', 'Price target'), ti = el('input'); ti.type = 'number'; ti.step = 'any'; ti.min = '0'; ti.inputMode = 'decimal'; ti.value = finite(x.t) ? String(x.t) : ''; ti.placeholder = q ? X.fmtPx(sym, q.price).replace(/,/g, '') : ''; tl.append(ti);
      const nl = el('label', '', `Note (${NOTE_LEN} characters)`), ni = el('textarea'); ni.maxLength = NOTE_LEN; ni.rows = 3; ni.value = x.n || ''; nl.append(ni);
      const row = el('div', 'st-form-row'), save = el('button', 'st-btn on', 'Save'); save.type = 'submit';
      row.append(save, btn('▲', 'st-btn', () => { if (i > 0) { [l.items[i - 1], l.items[i]] = [l.items[i], l.items[i - 1]]; v.sort = 'manual'; wlSave(v); editItem(sym); } }, 'Move up'),
        btn('▼', 'st-btn', () => { if (i < l.items.length - 1) { [l.items[i + 1], l.items[i]] = [l.items[i], l.items[i + 1]]; v.sort = 'manual'; wlSave(v); editItem(sym); } }, 'Move down'),
        btn('Remove', 'st-btn st-danger', () => { l.items.splice(i, 1); wlSave(v, `Removed ${T.shortOf(sym)}.`); $('fx-inspect').hidden = true; }));
      f.append(tl, nl, row);
      f.addEventListener('submit', e => { e.preventDefault(); const t = parseFloat(ti.value); if (finite(t) && t > 0) x.t = t; else delete x.t; const n = clean(ni.value.trim(), NOTE_LEN); if (n) x.n = n; else delete x.n; if (wlSave(v, `Saved ${T.shortOf(sym)}.`)) $('fx-inspect').hidden = true; });
      body.append(f);
      const go = el('div', 'st-form-row'); go.append(btn('Open full page ▸', 'st-btn', () => T.openPage('des', sym)), btn('Focus every box ▸', 'st-btn', () => { $('fx-inspect').hidden = true; T.setSymbol({symbol: sym}); }));
      if (T.Alerts?.setFollow) go.append(btn(T.Alerts.isFollowed?.(sym) ? '🔔 Following' : '🔔 Follow', 'st-btn', () => { T.Alerts.setFollow(sym, !T.Alerts.isFollowed(sym)); editItem(sym); }, 'Get alerts for this market'));
      body.append(go, X.saveChip());
    });
  }
  function manageLists() {
    const v = wl();
    T.inspect('Your watchlists', body => {
      v.lists.forEach((l, i) => {
        const row = el('form', 'st-form-row st-list-row'), inp = el('input'); inp.value = l.name; inp.maxLength = 24; inp.setAttribute('aria-label', `Name of list ${i + 1}`);
        const ok = el('button', 'st-btn', 'Rename'); ok.type = 'submit';
        row.append(inp, el('small', 'st-dim', `${l.items.length}`), ok, v.lists.length > 1 ? btn('Delete', 'st-btn st-danger', () => { if (!confirm(`Delete the list “${l.name}” and its ${l.items.length} markets?`)) return; v.lists.splice(i, 1); v.cur = 0; wlSave(v, `Deleted ${l.name}.`); manageLists(); }) : '');
        row.addEventListener('submit', e => { e.preventDefault(); l.name = clean(inp.value.trim(), 24) || l.name; wlSave(v, 'Renamed.'); manageLists(); });
        body.append(row);
      });
      if (v.lists.length < MAX_LISTS) body.append(btn('+ New list', 'st-btn on', () => { v.lists.push({name: `List ${v.lists.length + 1}`, items: []}); v.cur = v.lists.length - 1; wlSave(v, 'New list created.'); manageLists(); }));
      const imp = el('form', 'st-form'), il = el('label', '', 'Add several markets (symbols separated by commas or spaces)'), ii = el('input'); ii.placeholder = 'AAPL, MSFT, SPY, EURUSD=X, BTC-USD'; il.append(ii);
      const go = el('button', 'st-btn', `Add to ${list(v).name}`); go.type = 'submit'; imp.append(il, go);
      imp.addEventListener('submit', e => {
        e.preventDefault(); const w = wl(), l = list(w); let n = 0;
        for (const raw of ii.value.split(/[\s,;]+/)) { const s = (T.resolve?.(raw) || raw).toUpperCase(); if (!/^[A-Z0-9.\-=^&]{1,24}$/.test(s) || l.items.some(x => x.s === s) || l.items.length >= MAX_ITEMS) continue; l.items.push({s, d: new Date().toISOString().slice(0, 10)}); n++; }
        wlSave(w, `Added ${n} market${n === 1 ? '' : 's'}.`); manageLists();
      });
      body.append(imp, X.saveChip());
    });
  }
  function renderWl() {
    const host = T.panel('mywl'), v = wl(), l = list(v), items = sorted(v);
    T.tabs('mywl-tabs', v.lists.map((x, i) => [i, x.name.toUpperCase().slice(0, 12)]), v.cur, i => { const w = wl(); w.cur = i; X.write('mywl', w); T.R('mywl'); });
    X.wantQuotes(items.map(x => x.s)).then(got => { if (got && host.isConnected) T.R('mywl'); });
    const head = el('div', 'st-wl-r st-wl-head');
    const sortBtn = (k, label, cls) => { const b = btn(label + (v.sort === k ? ' ▾' : ''), 'st-wl-sort ' + (cls || '') + (v.sort === k ? ' on' : ''), () => { const w = wl(); w.sort = w.sort === k ? 'manual' : k; X.write('mywl', w); T.R('mywl'); }, `Sort by ${label.toLowerCase()}`); return b; };
    head.append(sortBtn('name', 'MARKET'), el('span', 'fx-num', 'LAST'), sortBtn('chg', 'CHG', 'fx-num'), el('span', '', '1M'), sortBtn('dist', 'TARGET', 'fx-num'));
    host.append(head);
    if (!items.length) host.append(el('p', 'fx-empty', 'This list is empty. Add any stock, fund, currency, coin, index or future.'));
    for (const x of items) {
      const q = X.quote(x.s), r = T.rowButton('st-wl-r', () => T.openPage('des', x.s), `${T.nameOf(x.s)}${q ? ', ' + signed(q.changePercent, 2, '%') : ''}`);
      const nm = el('span', 'st-wl-n'); nm.append(el('b', '', T.shortOf(x.s)), el('small', '', T.nameOf(x.s) !== T.shortOf(x.s) ? T.nameOf(x.s) : (q?.name || '')));
      if (x.n) { const ni = el('i', 'st-wl-note', '✎'); ni.title = x.n; nm.append(ni); }
      const sp = el('span', 'st-wl-sp'); sparkFor(x.s, sp);
      const d = dist(x, q), tg = el('span', 'fx-num st-wl-t'); if (finite(x.t)) { tg.append(el('span', '', X.fmtPx(x.s, x.t)), el('small', tone(d), signed(d, 1, '%'))); } else tg.textContent = '—';
      r.append(nm, el('span', 'fx-num', q ? X.fmtPx(x.s, q.price) : '…'), el('span', 'fx-num ' + tone(q?.changePercent), q ? signed(q.changePercent, 2, '%') : ''), sp, tg);
      const ed = btn('⋯', 'st-wl-ed', e => { e.stopPropagation(); editItem(x.s); }, `Edit ${T.shortOf(x.s)}: target, note, order`);
      const wrap = el('div', 'st-wl-wrap'); wrap.append(r, ed); host.append(wrap);
    }
    const foot = el('div', 'st-foot');
    foot.append(btn('+ Add market', 'st-lnk on', addFlow), btn('Lists', 'st-lnk', manageLists), msg ? el('span', 'st-msg', msg) : '', X.saveChip());
    host.append(foot);
    const seen = X.Watch?.forMarkets(items.map(x => x.s)); if (seen) host.append(seen);
    T.setText('n-mywl', `${l.items.length} markets`);
  }
  PG?.add('mywl', 'My watchlists', (host, arg, alive) => {
    const v = wl(), l = list(v), items = sorted(v);
    PG.setHead('MYWL', 'My watchlists', 'Your markets with targets and notes · saved to your FYNX account and every device you sign in on');
    const bar = el('div', 'st-pbar');
    bar.append(PG.pageTabs(v.lists.map((x, i) => [i, x.name]), v.cur, i => { const w = wl(); w.cur = i; X.write('mywl', w); PG.rerender(); T.R('mywl'); }), btn('+ Add market', 'st-btn on', addFlow), btn('Manage lists', 'st-btn', manageLists));
    const csv = ['symbol,name,last,change %,target,distance %,note,added'].concat(items.map(x => { const q = X.quote(x.s), dd = dist(x, q); return [x.s, T.nameOf(x.s), q?.price ?? '', finite(q?.changePercent) ? q.changePercent.toFixed(2) : '', x.t ?? '', finite(dd) ? dd.toFixed(2) : '', x.n || '', x.d || ''].map(c => `"${String(c).replace(/"/g, '""')}"`).join(','); })).join('\n');
    const dl = el('a', 'st-btn', 'Export CSV'); dl.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv); dl.download = `fynx-watchlist-${l.name.replace(/[^\w-]+/g, '-').toLowerCase()}.csv`;
    if (T.indexCharts) bar.append(btn('View charts', 'st-btn', () => T.openPage('charts', 'list:' + v.cur)));
    bar.append(dl, X.saveChip()); host.append(bar);
    if (msg) host.append(el('p', 'st-msg', msg));
    X.wantQuotes(items.map(x => x.s)).then(got => { if (got && alive()) PG.rerender(); });
    const t = el('table', 'fx-table pg-table st-wl-table'), h = el('tr');
    ['MARKET', 'NAME', 'LAST', 'TODAY', '1W', '1M', 'YTD', 'SINCE ADDED', 'TARGET', 'DISTANCE', 'NOTE', ''].forEach(x => h.append(el('th', '', x))); t.append(h);
    for (const x of items) {
      const q = X.quote(x.s), dd = dist(x, q), tr = el('tr', 'pg-click'); tr.tabIndex = 0;
      const go = () => T.openPage('des', x.s); tr.addEventListener('click', e => { if (!e.target.closest('button')) go(); }); tr.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === tr) go(); });
      const pr = w => { const r = T.periodReturn?.(x.s, w); return el('td', 'fx-num ' + tone(r), finite(r) ? signed(r, 1, '%') : '—'); };
      const since = finite(x.a) && q ? (q.price / x.a - 1) * 100 : null;
      tr.append(el('th', '', T.shortOf(x.s)), el('td', 'pg-name', T.nameOf(x.s)), el('td', 'fx-num', q ? X.fmtPx(x.s, q.price) : '—'), el('td', 'fx-num ' + tone(q?.changePercent), q ? signed(q.changePercent, 2, '%') : '—'), pr(5), pr(21), pr('ytd'),
        el('td', 'fx-num ' + tone(since), finite(since) ? signed(since, 1, '%') : '—'), el('td', 'fx-num', finite(x.t) ? X.fmtPx(x.s, x.t) : '—'), el('td', 'fx-num ' + tone(dd), finite(dd) ? signed(dd, 1, '%') : '—'), el('td', 'st-wl-nt', x.n || ''));
      const td = el('td'); td.append(btn('Edit', 'st-btn', () => editItem(x.s), `Edit ${T.shortOf(x.s)}`)); tr.append(td); t.append(tr);
    }
    const w = el('div', 'pg-scroll'); w.append(t); host.append(w);
    host.append(PG.sourceNote('Prices are delayed (Yahoo Finance via FYNX). Distance = how far the target is from the last price. Since added = change from the price when you added the market. Up to 5 lists of 40 markets.'));
  });

  /* ==================================================================================================== NOTES */
  const MAX_NOTE = 1000;
  function notes() { const v = X.read('notes', null); return Array.isArray(v?.items) ? v.items.filter(n => n && typeof n.x === 'string' && finite(n.t)).map(n => ({id: String(n.id || n.t), t: n.t, x: clean(n.x, MAX_NOTE), ...(n.s ? {s: clean(n.s, 24)} : {}), ...(n.p ? {p: 1} : {})})) : []; }
  let undo = null, noteMsg = '', tagOn = true;
  function notesSave(items, m) {
    const v = {items}; let size = JSON.stringify(v).length;
    // Full: keep what the user typed on screen (no redraw) and say why it was not saved.
    if (size > LIMIT) { document.querySelectorAll('.st-compose').forEach(f => { let m = f.querySelector('.st-msg'); if (!m) { m = el('span', 'st-msg'); f.querySelector('.st-compose-r')?.prepend(m); } m.textContent = 'Notebook full for account sync: delete or shorten older notes first.'; }); return false; }
    X.write('notes', v); noteMsg = m || ''; T.R('notes'); if (PG?.isOpen()) PG.rerender(); return true;
  }
  const order = items => [...items].sort((a, b) => (b.p || 0) - (a.p || 0) || b.t - a.t);
  // In FOCUS mode (one market on every box) new notes are tagged with that market; the user can untag.
  const currentTag = () => S.sym?.symbol || '';
  function addNote(text, tag) {
    const x = clean(String(text).trim(), MAX_NOTE); if (!x) return false;
    const items = notes(); items.push({id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: Date.now(), x, ...(tag ? {s: tag} : {})});
    return notesSave(items, 'Saved.');
  }
  function remove(id) {
    const items = notes(), i = items.findIndex(n => n.id === id); if (i < 0) return;
    undo = {note: items[i], at: Date.now()}; items.splice(i, 1); notesSave(items, '');
    setTimeout(() => { if (undo && Date.now() - undo.at >= 8000) { undo = null; T.R('notes'); } }, 8100);
  }
  function editNote(id) {
    const items = notes(), n = items.find(x => x.id === id); if (!n) return;
    T.inspect('Edit note', body => {
      const f = el('form', 'st-form'), ta = el('textarea'); ta.maxLength = MAX_NOTE; ta.rows = 8; ta.value = n.x; ta.setAttribute('aria-label', 'Note');
      const tl = el('label', '', 'Market tag'), ti = el('input'); ti.value = n.s || ''; ti.placeholder = 'AAPL, EURUSD=X… (optional)'; ti.maxLength = 24; tl.append(ti);
      const row = el('div', 'st-form-row'), ok = el('button', 'st-btn on', 'Save'); ok.type = 'submit';
      row.append(ok, btn(n.p ? 'Unpin' : 'Pin', 'st-btn', () => { n.p = n.p ? 0 : 1; if (!n.p) delete n.p; notesSave(items); editNote(id); }), btn('Delete', 'st-btn st-danger', () => { $('fx-inspect').hidden = true; remove(id); }));
      f.append(ta, tl, row);
      f.addEventListener('submit', e => { e.preventDefault(); const x = clean(ta.value.trim(), MAX_NOTE); if (!x) return; n.x = x; const s = ti.value.trim().toUpperCase(); if (/^[A-Z0-9.\-=^&]{1,24}$/.test(s)) n.s = s; else delete n.s; if (notesSave(items, 'Saved.')) $('fx-inspect').hidden = true; });
      body.append(f, el('p', 'st-dim', `Written ${new Date(n.t).toLocaleString()}`), X.saveChip()); ta.focus();
    });
  }
  function composer({big = false} = {}) {
    const f = el('form', 'st-compose' + (big ? ' big' : '')), ta = el('textarea'); ta.rows = big ? 4 : 2; ta.maxLength = MAX_NOTE; ta.placeholder = 'Write a note… Enter saves, Shift+Enter adds a line'; ta.setAttribute('aria-label', 'New note');
    const tag = currentTag(), row = el('div', 'st-compose-r');
    const tagB = tag ? btn(`# ${T.shortOf(tag)}`, 'st-tag' + (tagOn ? ' on' : ''), () => { tagOn = !tagOn; tagB.classList.toggle('on', tagOn); tagB.setAttribute('aria-pressed', String(tagOn)); }, `Tag with ${T.shortOf(tag)}`) : null;
    if (tagB) tagB.setAttribute('aria-pressed', String(tagOn));
    const save = el('button', 'st-btn on', 'Save note'); save.type = 'submit';
    row.append(tagB || el('span'), el('span', 'st-count', ''), save);
    const count = row.querySelector('.st-count'); ta.addEventListener('input', () => { count.textContent = ta.value.length > MAX_NOTE * 0.8 ? `${ta.value.length}/${MAX_NOTE}` : ''; });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.requestSubmit(); } });
    f.addEventListener('submit', e => { e.preventDefault(); if (addNote(ta.value, tag && tagOn ? tag : '')) { const again = document.querySelector(big ? '.st-compose.big textarea' : '#b-notes .st-compose textarea'); again?.focus(); } });
    f.append(ta, row); return f;
  }
  function noteRow(n, {full = false} = {}) {
    const r = el('div', 'st-note' + (n.p ? ' pin' : ''));
    const meta = el('div', 'st-note-m');
    meta.append(el('time', '', Date.now() - n.t < 86400000 ? T.ago(new Date(n.t).toISOString()) : new Date(n.t).toLocaleDateString(undefined, {month: 'short', day: 'numeric'})));
    if (n.s) meta.append(btn('#' + T.shortOf(n.s), 'st-tag', () => T.openPage('des', n.s), `Open ${n.s}`));
    if (n.p) meta.append(el('span', 'st-pin', '📌'));
    meta.append(btn(n.p ? 'Unpin' : 'Pin', 'st-note-a', () => { const items = notes(), m = items.find(x => x.id === n.id); if (m) { if (m.p) delete m.p; else m.p = 1; notesSave(items); } }, n.p ? 'Unpin note' : 'Pin note'),
      btn('Edit', 'st-note-a', () => editNote(n.id), 'Edit note'), btn('✕', 'st-note-a', () => remove(n.id), 'Delete note'));
    const body = el('p', 'st-note-x' + (full ? ' full' : ''), n.x);
    r.append(meta, body); return r;
  }
  function renderNotes() {
    const host = T.panel('notes'), items = order(notes());
    host.append(composer());
    const list = el('div', 'st-notes');
    if (!items.length) list.append(el('p', 'fx-empty', 'No notes yet. Ideas, levels, what you are waiting for: write it here and it follows you to every device.'));
    items.slice(0, 30).forEach(n => list.append(noteRow(n)));
    host.append(list);
    const foot = el('div', 'st-foot');
    if (undo) foot.append(el('span', 'st-msg', 'Note deleted.'), btn('Undo', 'st-lnk on', () => { const it = notes(); it.push(undo.note); undo = null; notesSave(it, 'Restored.'); }));
    else foot.append(noteMsg && noteMsg !== 'Saved.' ? el('span', 'st-msg', noteMsg) : '', X.saveChip());
    host.append(foot);
    T.setText('n-notes', `${items.length} note${items.length === 1 ? '' : 's'}`);
  }
  PG?.add('notes', 'Notebook', (host, arg, alive) => {
    PG.setHead('NOTES', 'Notebook', 'Your trading notes · saved to your FYNX account and every device you sign in on');
    let q = '', tag = arg && /^[A-Z0-9.\-=^&]{1,24}$/i.test(arg) ? String(arg).toUpperCase() : '';
    const top = el('div', 'st-pbar'), search = el('input', 'st-search'); search.type = 'search'; search.placeholder = 'Search notes'; search.setAttribute('aria-label', 'Search notes');
    const all = notes(), md = order(all).map(n => `## ${new Date(n.t).toLocaleString()}${n.s ? ' · ' + n.s : ''}${n.p ? ' · pinned' : ''}\n\n${n.x}\n`).join('\n');
    const dl = el('a', 'st-btn', 'Export (.md)'); dl.href = 'data:text/markdown;charset=utf-8,' + encodeURIComponent(`# FYNX notebook\n\n${md}`); dl.download = 'fynx-notes.md';
    top.append(search, dl, X.saveChip()); host.append(top, composer({big: true}));
    const tags = [...new Set(all.map(n => n.s).filter(Boolean))];
    const chips = el('div', 'fx-chips'); host.append(chips);
    const listBox = el('div', 'st-notes full'); host.append(listBox);
    const draw = () => {
      chips.replaceChildren(...(tags.length ? [btn('All', 'fx-chip' + (tag ? '' : ' on'), () => { tag = ''; draw(); }), ...tags.map(s => btn('#' + T.shortOf(s), 'fx-chip' + (tag === s ? ' on' : ''), () => { tag = s; draw(); }))] : []));
      const l = q.toLowerCase(), shown = order(notes()).filter(n => (!tag || n.s === tag) && (!l || n.x.toLowerCase().includes(l) || (n.s || '').toLowerCase().includes(l)));
      listBox.replaceChildren(...(shown.length ? shown.map(n => noteRow(n, {full: true})) : [el('p', 'fx-empty', all.length ? 'No notes match.' : 'No notes yet.')]));
    };
    search.addEventListener('input', () => { q = search.value.trim(); draw(); });
    draw();
    host.append(PG.sourceNote(`Notes up to ${MAX_NOTE} characters each. Enter saves, Shift+Enter starts a new line. Notes are private to your account.`));
  });

  /* ================================================================================================= register */
  T.PANELS.mywl = ['MYWL', 'My watchlists', 'mywl']; T.PANEL_DESC.mywl = 'Your own lists of any markets, with targets and notes · saved to your account'; T.RENDER.mywl = renderWl; T.TABBED.add('mywl'); T.LINK_LABEL.mywl = 'Full'; X.group('mywl');
  T.PANELS.notes = ['NOTES', 'Notebook', 'notes']; T.PANEL_DESC.notes = 'Quick trading notes tagged with a market · pinned, searchable, saved to your account'; T.RENDER.notes = renderNotes; T.LINK_LABEL.notes = 'All notes'; X.group('notes');
  if (PG) T.PAGE_NAMES.push('MYWL', 'WATCHLIST', 'NOTES', 'NOTEBOOK');
  window.addEventListener('fynx:ticks', () => { if ($('b-mywl') && !document.activeElement?.closest?.('#b-mywl')) T.R('mywl'); });
  // Another device (or tab) changed the lists or notes: redraw, unless the user is typing a note here.
  window.addEventListener('fynx:saved-settings', e => {
    const keys = e.detail?.keys || [];
    if (keys.includes('fx-term-mywl')) T.R('mywl');
    if (keys.includes('fx-term-notes') && !document.activeElement?.closest?.('.st-compose')) T.R('notes');
  });
  window.addEventListener('storage', e => { if (e.key === 'fx-term-mywl') T.R('mywl'); if (e.key === 'fx-term-notes' && !document.activeElement?.closest?.('.st-compose')) T.R('notes'); });
});
