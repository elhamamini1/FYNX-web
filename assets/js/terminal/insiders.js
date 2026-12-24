/* FYNX Terminal plugin: INSIDERS. Who bought their own company's stock, straight from the filings.
 *
 * BUYS      One line per purchase: who, ticker, dollars, price, link to the filing. SEC Form 4, code P only. House members'
 *           reported stock purchases join the list when the data job has them (they give a dollar range and no price).
 * CLUSTERS  Stocks where three or more different insiders bought within 30 days.
 * FUNDS     What Berkshire, Citadel and Duquesne held and changed last quarter (Form 13F).
 * ALERTS    Each member's own choice of stocks, smallest purchase and what to be told about. Saved to their account
 *           (notificationPreferences.insiderAlerts) and delivered by the existing notification bell, nowhere else.
 *
 * Data: insiders.json and funds.json on the insider-data branch (scripts/insider_tracker/job.py, weekdays 7:00 New York). */
(function (root) {
  'use strict';
  /* ------------------------- pure logic (unit-tested in Node) ------------------------- */
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const FILING = /^https:\/\/(www\.sec\.gov\/Archives\/edgar\/|disclosures-clerk\.house\.gov\/public_disc\/)/;
  const MINS = [[0, 'ANY'], [25000, '$25K'], [100000, '$100K'], [250000, '$250K'], [1000000, '$1M']];
  const DEFAULTS = {on: false, scope: 'all', tickers: [], minUsd: 100000, clustersOnly: false, house: true, seen: null};
  const MAX_TICKERS = 50, PER_RUN = 8, FRESH = 4 * 86400000;
  const norm = s => String(s || '').toUpperCase().trim().replace('-', '.');
  const parseTickers = text => [...new Set(String(text || '').split(/[\s,;]+/).map(norm).filter(s => /^[A-Z]{1,5}(\.[A-Z]{1,2})?$/.test(s)))].slice(0, MAX_TICKERS);
  function clean(p) {
    const o = {...DEFAULTS, ...(p && typeof p === 'object' ? p : {})};
    return {on: o.on === true, scope: ['all', 'followed', 'list'].includes(o.scope) ? o.scope : 'all', tickers: parseTickers((Array.isArray(o.tickers) ? o.tickers : []).join(' ')),
      minUsd: MINS.some(m => m[0] === o.minUsd) ? o.minUsd : DEFAULTS.minUsd, clustersOnly: o.clustersOnly === true, house: o.house !== false, seen: Number.isFinite(Date.parse(o.seen)) ? o.seen : null};
  }
  // House reports give a range. The low end is the only amount that is certain, so it is the one compared with a minimum.
  const floorUsd = t => t.src === 'house' ? t.usdMin : t.usd;
  const big = v => !finite(v) ? '—' : v >= 999.5e6 ? '$' + (v / 1e9).toFixed(2) + 'B' : v >= 999500 ? '$' + (v / 1e6).toFixed(2) + 'M' : v >= 1000 ? '$' + Math.round(v / 1000) + 'K' : '$' + Math.round(v);
  const dollars = t => t.src === 'house' ? (finite(t.usdMax) ? `${big(t.usdMin)}–${big(t.usdMax)}` : `${big(t.usdMin)}+`) : big(t.usd);
  const priceOf = t => finite(t.price) && t.price > 0 ? '$' + t.price.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: t.price < 1 ? 4 : 2}) : 'not reported';
  // No link, no line. Everything the page or an alert shows passes through here.
  const valid = d => (Array.isArray(d?.trades) ? d.trades : []).filter(t => t && t.id && t.who && t.ticker && FILING.test(t.url || '') && finite(floorUsd(t)) && (t.src === 'house' || t.src === 'sec' && finite(t.price)));
  function clusterMap(d) { const m = new Map(); for (const c of d?.clusters || []) for (const id of c.ids || []) m.set(id, c); return m; }
  function select(d, {days = 30, minUsd = 0, src = 'all', only = null, q = '', now = Date.now()} = {}) {
    const from = new Date(now - days * 86400000).toISOString().slice(0, 10), l = q.trim().toLowerCase(), want = only && new Set(only.map(norm));
    return valid(d).filter(t => t.filed >= from && floorUsd(t) >= minUsd && (src === 'all' || t.src === src) && (!want || want.has(norm(t.ticker))) && (!l || `${t.who} ${t.ticker} ${t.company} ${t.role}`.toLowerCase().includes(l)));
  }
  /* New lines for one member since the last run they were told about. The largest cluster purchases come first. */
  function pending(d, prefs, followed = [], now = Date.now()) {
    const p = clean(prefs); if (!p.on || !p.seen) return [];
    const inCluster = clusterMap(d), only = p.scope === 'followed' ? followed : p.scope === 'list' ? p.tickers : null;
    return select(d, {days: 60, minUsd: p.minUsd, src: p.house ? 'all' : 'sec', only, now}).filter(t => t.added > p.seen && now - Date.parse(t.added) < FRESH && (!p.clustersOnly || inCluster.has(t.id)))
      .map(t => ({...t, cluster: inCluster.get(t.id) || null})).sort((a, b) => !!b.cluster - !!a.cluster || floorUsd(b) - floorUsd(a));
  }
  const line = t => `${t.who} | ${t.ticker} | ${dollars(t)} | ${t.src === 'house' ? 'price not reported' : priceOf(t)}`;
  const dshort = d => { const t = Date.parse(String(d).slice(0, 10) + 'T12:00:00Z'); return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'}) : '—'; };
  function messages(list, run) {
    const out = list.slice(0, PER_RUN).map(t => ({type: 'market.insider', category: 'market_alerts', title: line(t), source: t.src === 'house' ? 'House Clerk' : 'SEC Form 4', priority: t.cluster ? 'high' : 'medium',
      message: [t.role, `bought ${dshort(t.date)}`, t.cluster ? `CLUSTER: ${t.cluster.buyers} insiders in 30 days` : '', 'open for the filing'].filter(Boolean).join(' · '),
      sourceUrl: '/terminal#insiders/' + encodeURIComponent('t:' + t.id), metadata: {symbol: t.ticker, kind: 'insider', filingUrl: t.url}, deliveryChannels: ['in_app', 'browser'], dedupeKey: 'insider:' + t.id}));
    const rest = list.length - out.length;
    if (rest > 0) out.push({type: 'market.insider', category: 'market_alerts', title: `${rest} more insider purchase${rest === 1 ? '' : 's'} match your alert`, source: 'SEC Form 4', priority: 'medium', message: 'Open the full list with a link to every filing', sourceUrl: '/terminal#insiders', metadata: {kind: 'insider'}, deliveryChannels: ['in_app', 'browser'], dedupeKey: 'insider:more:' + run});
    return out;
  }
  root.FynxInsidersCore = {MINS, DEFAULTS, PER_RUN, clean, parseTickers, valid, select, pending, messages, line, dollars, priceOf, big, clusterMap, FILING};
  if (!root.document) return;

  /* ------------------------- Terminal plugin ------------------------- */
  (root.FynxTerminalPlugins = root.FynxTerminalPlugins || []).push((T, PG) => {
    const {S, el, btn, store, report, say} = T, C = root.FynxInsidersCore;
    const BASES = ['EA-LA', 'elhamamini1'].map(o => `https://raw.githubusercontent.com/${o}/FYNX-web/insider-data/`);
    const D = {}, loading = {};
    const good = {insiders: d => d?.version === 1 && Array.isArray(d.trades), funds: d => d?.version === 1 && Array.isArray(d.funds)};
    async function load(name, maxAge = 10 * 60000) {
      if (D[name] && Date.now() - D[name].at < maxAge) return D[name].d;
      return loading[name] ||= (async () => {
        let last;
        for (const b of BASES) { try { const d = await T.getJSON(b + name + '.json', {bust: true, timeout: 20000}); if (good[name](d)) { D[name] = {d, at: Date.now()}; return d; } } catch (e) { last = e; } }
        if (last) report('insiders-' + name, last);
        return D[name]?.d || null;
      })().finally(() => { delete loading[name]; });
    }
    const A = {bridge: null, user: null, prefs: null, followed: []};
    const mine = () => clean(A.prefs?.insiderAlerts);
    const ui = (() => { let v = {}; try { v = JSON.parse(store.get('insiders') || '{}') || {}; } catch {} return {min: MINS.some(m => m[0] === v.min) ? v.min : 25000, scope: v.scope === 'followed' ? 'followed' : 'all', src: ['sec', 'house'].includes(v.src) ? v.src : 'all'}; })();
    const saveUI = () => store.set('insiders', JSON.stringify(ui));
    const ext = (label, url, name) => { const a = el('a', 'fx-chip fx-chip-link ins-link'); a.append(el('span', '', label + ' '), '↗'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.setAttribute('aria-label', name); return a; };
    const none = text => el('p', 'fx-empty', text);
    const stockBtn = t => btn(t, 'ins-tk', () => PG.open('des', norm(t).replace('.', '-')), `Open ${t}`);

    function row(t, inCluster, mark) {
      const tr = el('tr', mark === t.id ? 'ins-mark' : ''), who = el('th', 'ins-who'), tk = el('td', 'ins-tkc'), usd = el('td', 'fx-num ins-usd', dollars(t)), px = el('td', 'fx-num' + (t.src === 'house' ? ' fx-dim ins-na' : ''), priceOf(t)), f = el('td', 'ins-f'), c = inCluster.get(t.id);
      who.scope = 'row';
      who.append(el('b', '', t.who), el('small', '', [t.role, dshort(t.date), t.lines > 1 ? `average of ${t.lines} fills` : '', t.plan ? '10b5-1 plan' : '', t.amended ? 'amended' : ''].filter(Boolean).join(' · ')));
      tk.append(stockBtn(t.ticker)); if (c) { const b = el('span', 'ins-cl', `${c.buyers} BUYERS`); b.title = `${c.buyers} different insiders bought ${t.ticker} between ${dshort(c.first)} and ${dshort(c.last)}`; tk.append(b); }
      f.append(ext(t.src === 'house' ? 'PTR' : 'Form 4', t.url, `Open the filing: ${line(t)}`));
      tr.append(who, tk, usd, px, f); return tr;
    }
    function table(list, inCluster, mark) {
      const t = el('table', 'fx-table pg-table ins-table ins-list'), h = el('tr'); ['WHO', 'TICKER', '$', 'PRICE', 'FILING'].forEach(x => { const th = el('th', '', x); th.scope = 'col'; h.append(th); }); t.append(h);
      list.forEach(x => t.append(row(x, inCluster, mark))); const s = el('div', 'pg-scroll'); s.append(t); return s;
    }
    const stale = d => Date.now() - Date.parse(d.generatedAt) > 5 * 86400000;
    const note = d => PG.sourceNote(`${stale(d) ? 'NOT UPDATED RECENTLY · ' : ''}Filings through ${dshort(d.asOf)}, read ${new Date(d.generatedAt).toLocaleString([], {dateStyle: 'medium', timeStyle: 'short'})}. SEC Form 4, transaction code P: an open-market or private purchase. Grants, gifts and option exercises are left out. A cluster is ${d.clusterSize} or more different insiders buying one stock within ${d.window} days; purchases under ${big(d.clusterMinUsd)} do not count towards it.${d.house?.enabled ? ` House reports give a dollar range and no price, and may arrive 45 days after the trade.${d.house.scanned ? ` ${d.house.scanned} recent House report${d.house.scanned === 1 ? ' was' : 's were'} filed on paper and cannot be read here.` : ''}${d.house.unread ? ` ${d.house.unread} House line${d.house.unread === 1 ? '' : 's'} could not be read.` : ''}` : ''}${d.sec?.unread ? ` ${d.sec.unread} SEC filing${d.sec.unread === 1 ? '' : 's'} could not be read yet.` : ''} A purchase is not a promise: insiders can be early or wrong. Not investment advice.`);

    const TABS = [['buys', 'Buys'], ['clusters', 'Clusters'], ['funds', 'Funds 13F'], ['alerts', 'Alerts']];
    function drawBuys(host, d, start) {
      const inCluster = clusterMap(d), mark = start.startsWith('t:') ? start.slice(2) : null, marked = mark && valid(d).find(t => t.id === mark);
      let q = marked ? marked.ticker : mark ? '' : start, shown = 60;
      // A link to one stock or purchase shows it whatever this member's usual filters are, until they touch a filter.
      let linked = !!(marked || q), min = linked ? 0 : ui.min;
      const cardsBox = el('div'), bar = el('div', 'ins-bar'), out = el('div');
      const find = el('input', 'ov-find'); find.type = 'search'; find.placeholder = 'Name, ticker or role'; find.value = q; find.setAttribute('aria-label', 'Filter purchases'); find.addEventListener('input', () => { q = find.value; shown = 60; list(); });
      const group = (label, items, current, pick) => { const g = el('div', 'ins-g'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', label); g.append(el('span', 'ins-gl', label), PG.pageTabs(items, current, pick)); return g; };
      function controls(focus) {
        bar.replaceChildren(group('At least', MINS, min, v => { min = ui.min = v; saveUI(); shown = 60; controls(['At least', v]); list(); }),
          group('Stocks', [['all', 'All'], ['followed', '★ Followed']], linked ? 'all' : ui.scope, v => { linked = false; ui.scope = v; saveUI(); shown = 60; controls(['Stocks', v]); list(); }));
        if (d.house?.enabled) bar.append(group('From', [['all', 'All'], ['sec', 'Insiders'], ['house', 'House']], ui.src, v => { ui.src = v; saveUI(); shown = 60; controls(['From', v]); list(); }));
        bar.append(find);
        if (focus) bar.querySelector(`[aria-label="${focus[0]}"] button.on`)?.focus();
      }
      function list() {
        const scoped = ui.scope === 'followed' && !linked, rows = select(d, {days: d.window, minUsd: min, src: d.house?.enabled ? ui.src : 'all', only: scoped ? A.followed : null, q});
        const sec = rows.filter(t => t.src === 'sec'), seen = new Set(rows.map(t => t.ticker)), cl = (d.clusters || []).filter(c => seen.has(c.ticker));
        cardsBox.replaceChildren(PG.cards([['PURCHASES, 30 DAYS', String(rows.length), '', `${seen.size} stock${seen.size === 1 ? '' : 's'}`], ['BOUGHT BY INSIDERS', big(sec.reduce((a, t) => a + t.usd, 0)), 'fx-up', 'Form 4, reported prices'], ['CLUSTERS', String(cl.length), cl.length ? 'fx-warn' : '', '3+ insiders, one stock'], ['LATEST FILING DAY', dshort(d.asOf).toUpperCase(), '', 'weekdays, 7:00 New York']]));
        out.replaceChildren();
        if (!rows.length) return out.append(none(scoped && !A.followed.length ? 'You do not follow any markets yet. Follow a stock with ★ or choose All.' : 'No purchases match. Lower the minimum or clear the filter.'));
        out.append(table(rows.slice(0, shown), inCluster, mark));
        if (rows.length > shown) out.append(btn(`Show ${Math.min(60, rows.length - shown)} more of ${rows.length - shown}`, 'fx-chip', () => { shown += 60; list(); }));
      }
      controls(); list(); host.append(cardsBox, bar, out);
      if (mark && !marked) host.prepend(none('That purchase is no longer in the 30-day list.'));
      out.querySelector('.ins-mark')?.scrollIntoView({block: 'center'});
    }
    function drawClusters(host, d) {
      const list = d.clusters || []; if (!list.length) return host.append(none('No stock has three or more insiders buying within 30 days right now.'));
      const g = el('div', 'ins-clg'), known = clusterMap(d), rows = valid(d);
      for (const c of list) {
        const k = el('section', 'ins-card'), h = el('div', 'ins-ch'), ids = new Set(c.ids), mineRows = rows.filter(t => ids.has(t.id)).sort((a, b) => b.usd - a.usd);
        h.append(stockBtn(c.ticker), el('span', 'ins-cn', c.company), el('b', 'ins-cb', `${c.buyers} BUYERS`)); k.append(h, el('p', 'ins-cs', `${big(c.usd)} bought, ${dshort(c.first)} to ${dshort(c.last)}`));
        k.append(table(mineRows.slice(0, 8), new Map(), null));
        if (mineRows.length > 8) k.append(PG.chips([PG.go(`All ${mineRows.length} purchases`, 'insiders', c.ticker)]));
        g.append(k);
      }
      host.append(g);
    }
    async function drawFunds(host, alive) {
      const box = el('div'); box.append(none('Loading 13F filings…')); host.append(box);
      const d = await load('funds'); if (!alive()) return; box.replaceChildren();
      if (!d?.funds?.length) return box.append(none('The 13F filings are not available right now.'));
      let cur = d.funds[0].cik;
      const chg = r => r.change === null ? 'NEW' : (r.change > 0 ? '+' : r.change < 0 ? '−' : '') + Math.abs(r.change).toFixed(Math.abs(r.change) < 10 ? 1 : 0) + '%';
      function fundTable(title, rows, cols) {
        const s = PG.section(title); if (!rows.length) { s.append(none('None this quarter.')); return s; }
        const t = el('table', 'fx-table pg-table ins-table ins-ft'), h = el('tr'); ['STOCK', ...cols.map(c => c[0])].forEach(x => h.append(el('th', '', x))); t.append(h);
        for (const r of rows) { const tr = el('tr'), n = el('th', 'ins-who'); n.scope = 'row'; n.append(r.ticker ? stockBtn(r.ticker) : '', el('small', '', r.name)); tr.append(n); for (const [, f, cls] of cols) tr.append(el('td', 'fx-num ' + (cls ? cls(r) : ''), f(r))); t.append(tr); }
        const w = el('div', 'pg-scroll'); w.append(t); s.append(w); return s;
      }
      const draw = () => {
        const f = d.funds.find(x => x.cik === cur), q = p => { const [y, m] = p.split('-'); return `Q${Math.ceil(m / 3)} ${y}`; }, tone = r => r.change > 0 || r.change === null ? 'fx-up' : r.change < 0 ? 'fx-down' : 'fx-dim';
        const g = el('div', 'pg-grid pg-g2');
        g.append(fundTable('LARGEST HOLDINGS', f.top, [['VALUE', r => big(r.value)], ['WEIGHT', r => r.weight.toFixed(1) + '%'], ['SHARES', chg, tone]]), fundTable('NEW POSITIONS', f.new, [['VALUE', r => big(r.value)], ['WEIGHT', r => r.weight.toFixed(1) + '%']]),
          fundTable('ADDED TO', f.added, [['VALUE', r => big(r.value)], ['SHARES', chg, tone]]), fundTable('CUT', f.cut, [['VALUE', r => big(r.value)], ['SHARES', chg, tone]]), fundTable('SOLD OUT', f.exited, [['WAS WORTH', r => big(r.was)]]));
        box.replaceChildren(PG.pageTabs(d.funds.map(x => [x.cik, x.name]), cur, v => { cur = v; draw(); box.querySelector('.pg-tabs .on')?.focus(); }),
          PG.cards([['QUARTER', q(f.period), '', `filed ${dshort(f.filed)}`], ['REPORTED VALUE', big(f.value), '', `was ${big(f.valueWas)} in ${q(f.priorPeriod)}`], ['STOCKS HELD', String(f.positions), '', 'long positions']]),
          PG.chips([ext('Form 13F', f.url, `Open the ${f.name} 13F filing`)]), g,
          PG.sourceNote('SEC Form 13F-HR. A quarter-end picture filed up to 45 days later: positions may have changed since. US-listed long positions only; options, shorts, cash and foreign listings are not shown. The share change compares two quarter ends, not actual trades.'));
      };
      draw();
    }
    function drawAlerts(host, d) {
      const box = el('div', 'ins-al'); host.append(box);
      let edit = null, busy = false, savedAt = null;
      function draw(focus) {
        box.replaceChildren();
        if (!A.bridge) return box.append(none('Your account is loading…'));
        if (!A.user) { const p = none('Sign in to be told in the Terminal when insiders buy the stocks you choose. '), a = el('a', 'fx-belllink', 'Sign in'); a.href = '/auth/login?returnTo=' + encodeURIComponent('/terminal#insiders/alerts'); p.append(a); return box.append(p); }
        if (!A.prefs) return box.append(none('Loading your settings…'));
        const p = edit ||= mine();
        const pick = (label, help, items, key) => { const s = el('div', 'ins-set'), id = 'ins-' + key; const l = el('h3', '', label); l.id = id; const tabs = PG.pageTabs(items, p[key], v => { p[key] = v; draw(key); }); tabs.dataset.k = key; tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-labelledby', id); s.append(l, tabs); if (help) s.append(el('p', 'ins-help', help)); return s; };
        const f = el('form', 'ins-form'); f.addEventListener('submit', e => { e.preventDefault(); save(); });
        const stocks = pick('Which stocks?', p.scope === 'followed' ? `The ${A.followed.length} market${A.followed.length === 1 ? '' : 's'} you follow with ★.` : p.scope === 'all' ? 'Every US-listed stock.' : '', [['all', 'All stocks'], ['followed', '★ Followed'], ['list', 'My list']], 'scope');
        if (p.scope === 'list') { const l = el('label', 'ins-lab', 'Tickers, separated by commas'), i = el('input', 'ins-in'); i.value = p.text ?? p.tickers.join(', '); i.placeholder = 'AAPL, NVDA, OXY'; i.autocomplete = 'off'; i.spellcheck = false; i.maxLength = 400; i.addEventListener('input', () => { p.text = i.value; }); l.append(i); stocks.append(l); }
        f.append(stocks, pick('Smallest purchase', d?.house?.enabled ? 'House reports are compared by the low end of their range.' : '', MINS, 'minUsd'), pick('Tell me about', p.clustersOnly ? `Only stocks where ${d?.clusterSize || 3} or more insiders bought within 30 days.` : 'Every purchase that matches. Clusters are marked and come first.', [[false, 'Every purchase'], [true, 'Clusters only']], 'clustersOnly'));
        if (d?.house?.enabled) f.append(pick('House members', '', [[true, 'Include'], [false, 'Leave out']], 'house'));
        const act = el('div', 'ins-act'), go = el('button', 'ins-go', busy ? 'Saving…' : mine().on ? 'Save changes' : 'Turn on alerts'); go.type = 'submit'; go.disabled = busy; act.append(go);
        if (mine().on) act.append(btn('Turn off', 'fx-chip', () => save(false)));
        const st = el('p', 'ins-help', A.prefs.marketAlerts === false ? 'Market alerts are off in your bell, so nothing will be sent until you turn them on there.' : savedAt || (mine().on ? 'Alerts are on.' : 'Alerts are off.')); st.setAttribute('role', 'status'); act.append(st);
        f.append(act, el('p', 'pg-note', `New filings are read at 7:00 New York time on weekdays. Alerts appear in the Terminal bell the next time your Terminal is open: up to ${PER_RUN} lines a day, then one line with the rest. Each line opens its filing.`)); box.append(f);
        if (focus) box.querySelector(`[data-k="${focus}"] button.on`)?.focus();
      }
      async function save(on = true) {
        if (busy) return; const p = edit;
        if (on && p.scope === 'list') { p.tickers = parseTickers(p.text ?? p.tickers.join(' ')); if (!p.tickers.length) { savedAt = 'Add at least one ticker, for example OXY.'; draw(); box.querySelector('.ins-in')?.focus(); return; } delete p.text; }
        busy = true; draw(); const old = mine();
        try {
          // Turning alerts on starts from now, so nobody is sent a month of old purchases.
          await A.bridge.savePrefs({insiderAlerts: {...clean(p), on, seen: old.on && old.seen ? old.seen : d?.generatedAt || new Date().toISOString()}});
          edit = null; savedAt = on ? 'Saved. Alerts are on.' : 'Alerts are off.';
        } catch (e) { savedAt = 'Could not save. Check your connection and try again.'; report('insiders-prefs', e); }
        finally { busy = false; if (box.isConnected) { draw(); box.querySelector('.ins-go')?.focus(); } }
      }
      draw(); redrawAlerts = () => { if (box.isConnected && !busy) draw(); };
    }
    let redrawAlerts = null;
    const render = async (host, arg, alive) => {
      const raw = String(arg || ''), low = raw.toLowerCase(), tab = TABS.some(t => t[0] === low) ? low : /^(13f|fund)$/.test(low) ? 'funds' : 'buys', start = tab === 'buys' && low !== 'buys' ? raw : '';
      PG.setHead('INSIDERS', {buys: 'Insider buys', clusters: 'Insider clusters', funds: 'Fund holdings', alerts: 'Insider alerts'}[tab], 'Who is buying their own company’s stock, with a link to every filing');
      host.append(PG.pageTabs(TABS, tab, v => PG.replaceTopArg(v)));
      const box = el('div'); box.append(none('Loading filings…')); host.append(box);
      if (tab === 'funds') { box.replaceChildren(); return drawFunds(box, alive); }
      const d = await load('insiders'); if (!alive()) return; box.replaceChildren();
      if (tab === 'alerts') { drawAlerts(box, d); return; }
      if (!d) return box.append(none('The insider filings are not available right now. Try again in a minute.'));
      if (tab === 'clusters') drawClusters(box, d); else drawBuys(box, d, start);
      box.append(note(d));
    };
    if (PG) { PG.add('insiders', 'Insider buys', render); PG.add('insider', 'Insider buys', render); T.PAGE_NAMES.push('INSIDERS', 'INSIDER'); }

    // Panel for any desk: Edit → + → INSIDERS.
    T.PANELS.insiders = ['INSIDERS', 'Insider buys', 'insiders']; T.PANEL_DESC.insiders = 'Insiders buying their own company’s stock, clusters first, linked to SEC filings'; T.LINK_LABEL.insiders = 'All';
    T.RENDER.insiders = async () => {
      const host = T.panel('insiders'); if (!D.insiders) host.append(none('Loading filings…'));
      const d = await load('insiders'); if (!host.isConnected) return; host.replaceChildren(); if (!d) return host.append(none('The insider filings are not available right now.'));
      const cl = clusterMap(d), rows = select(d, {days: d.window, minUsd: ui.min}).sort((a, b) => cl.has(b.id) - cl.has(a.id) || b.filed.localeCompare(a.filed) || floorUsd(b) - floorUsd(a)).slice(0, 14);
      host.append(rows.length ? table(rows, cl, null) : none('No purchases in the last 30 days at this size.'), el('p', 'fx-foot', `SEC Form 4, code P · filings through ${dshort(d.asOf)}`));
    };
    T.EXTRA_GROUPS.push(['Filings', ['insiders']]);

    // Security page: this stock's recent insider purchases, when there are any.
    (T.DES_SECTIONS = T.DES_SECTIONS || []).push((host, id, {inf, alive}) => {
      if (inf.group !== 'Stocks') return; const sec = PG.section('INSIDER BUYS, 30 DAYS'); sec.hidden = true; host.append(sec);
      load('insiders').then(d => { if (!d || !alive()) return sec.remove(); const rows = select(d, {days: d.window, only: [id]}); if (!rows.length) return sec.remove(); sec.append(table(rows.slice(0, 6), clusterMap(d), null), PG.chips([PG.go('All insider buys', 'insiders', norm(id))])); sec.hidden = false; }).catch(e => { report('insiders-des', e); sec.remove(); });
    });

    /* Alerts: compares the newest run with the last one this member was told about, then hands each line to the bell. */
    let checking = false;
    async function check() {
      const p = mine(), owner = A.user; if (checking || !A.bridge || !owner || !p.on || !p.seen || A.prefs.marketAlerts === false) return;
      checking = true;
      const work = async () => {
        const d = await load('insiders', 5 * 60000); if (!d || A.user !== owner || !(d.generatedAt > mine().seen)) return;
        // The bell lists the newest first, so the most important line is sent last.
        for (const m of messages(pending(d, mine(), A.followed), d.generatedAt).reverse()) { const r = await A.bridge.emit(m); if (A.user !== owner) return; if (!(r?.created || r?.reason === 'suppressed')) return; }
        if (A.user === owner && mine().on) await A.bridge.savePrefs({insiderAlerts: {...mine(), seen: d.generatedAt}});
      };
      try { await (navigator.locks?.request ? navigator.locks.request('fynx-insider-alerts', {ifAvailable: true}, l => l && work()) : work()); }
      catch (e) { report('insiders-alerts', e); } finally { checking = false; }
    }
    function attach(b) {
      if (A.bridge || !b) return; A.bridge = b;
      b.onUser(u => { A.user = u; A.prefs = null; A.followed = []; redrawAlerts?.(); });
      b.onAccount(s => { const first = !A.prefs; A.prefs = s.prefs; A.followed = s.followed || []; if (first) { redrawAlerts?.(); check(); } });
    }
    if (root.FynxNotifyBridge) attach(root.FynxNotifyBridge); else root.addEventListener('fynx:notify-bridge', () => attach(root.FynxNotifyBridge));
    setInterval(() => { if (!document.hidden) check(); }, 10 * 60000);
  });
})(typeof window !== 'undefined' ? window : globalThis);
