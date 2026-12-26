/* Trade Coach page. A report file is read on this device and is not uploaded. Journal trades are read only after the visitor asks. */
(function () {
  'use strict';
  const D = window.FynxDesk, C = window.FynxTradeCoach, box = document.getElementById('tc-output'), status = document.getElementById('tc-status'); if (!D || !C || !box) return;
  const {el} = D, $ = id => document.getElementById(id), MAX = 20 * 1024 * 1024; let current = null, chosen = null, run = 0;
  const money = v => (v < 0 ? '−\u2060' : '') + (current?.symbol || '') + Math.abs(v).toLocaleString('en-US', {minimumFractionDigits: 0, maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0}) + (current?.code ? ' ' + current.code : ''), plus = v => (v > 0 ? '+' : '') + money(v);
  const say = (text, bad) => { status.textContent = text; status.dataset.kind = bad ? 'error' : ''; };
  const NS = 'http://www.w3.org/2000/svg', svg = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  function curve(trades, leak) {
    const p = C.curves(trades, leak?.test), W = Math.max(300, box.clientWidth || 720), H = W < 520 ? 220 : 270, L = 8, R = 8, T = 14, B = 14, all = p.flatMap(q => [q.actual, q.without]), lo = Math.min(0, ...all), hi = Math.max(0, ...all), X = i => L + i / Math.max(1, p.length - 1) * (W - L - R), Y = v => T + (hi - v) / ((hi - lo) || 1) * (H - T - B);
    const root = svg('svg', {viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'tt-curve', role: 'img', 'aria-label': `Running total over ${p.length} trades. All trades end at ${money(p.at(-1).actual)}.${leak ? ` Without this group they end at ${money(p.at(-1).without)}.` : ''}`});
    root.append(svg('line', {x1: L, x2: W - R, y1: Y(0), y2: Y(0), class: 'zero'})); const line = (k, cls) => root.append(svg('polyline', {points: p.map((q, i) => `${X(i).toFixed(1)},${Y(q[k]).toFixed(1)}`).join(' '), class: cls})); if (leak) line('without', 'without'); line('actual', 'actual'); return root;
  }
  function days(list) {
    const max = Math.max(...list.map(d => Math.abs(d.net))) || 1;
    return el('div', {class: 'tt-days'}, list.filter(d => d.n).sort((a, b) => ((a.name === 'Sunday') - (b.name === 'Sunday'))).map(d => el('div', {}, el('span', {}, d.name.slice(0, 3)), el('div', {class: 'tt-dayline', 'aria-hidden': 'true'}, el('i', {class: d.net < 0 ? 'dn' : 'up', style: `width:${(Math.abs(d.net) / max * 50).toFixed(1)}%`})), el('b', {class: d.net < 0 ? 'tt-dn' : 'tt-up'}, plus(d.net)), el('small', {}, `${d.n} trade${d.n === 1 ? '' : 's'}`))));
  }
  function draw() {
    if (!current) return; const r = C.analyze(current.trades), a = r.all;
    if (r.trades.length < r.min * 2) { box.replaceChildren(el('p', {class: 'notice'}, `Trade Coach needs at least ${r.min * 2} closed trades. This has ${r.trades.length}.`)); return; }
    const leak = r.leaks.find(l => l.id === chosen) || r.leaks[0]; chosen = leak?.id || null; const nodes = [];
    if (current.sample) nodes.push(el('p', {class: 'tt-sample'}, 'Sample trades, made up to show how the page works. Add your own file to see your results.'));
    if (leak) nodes.push(el('section', {class: 'tt-leak', 'aria-labelledby': 'tc-leak'}, el('div', {}, el('span', {class: 'metric-label'}, leak === r.leaks[0] ? 'Your most costly group' : 'Selected group'), el('h3', {id: 'tc-leak'}, leak.title), el('p', {}, `${leak.n} trades lost ${money(leak.cost)}. They averaged ${money(leak.avg)} each, against ${plus(leak.rest.avg)} for the other ${leak.rest.n}.`), el('p', {class: 'tt-rule'}, el('strong', {}, 'Rule to try: '), leak.rule)), el('div', {class: 'tt-cost'}, el('span', {}, 'Cost'), el('strong', {}, money(-leak.cost)), el('small', {}, leak.strong ? `${leak.n} trades behind it` : `Early sign: only ${leak.n} trades`))));
    else nodes.push(el('section', {class: 'tt-leak is-clear'}, el('div', {}, el('h3', {}, 'No losing habit stands out'), el('p', {}, `No group of at least ${r.min} trades lost money while doing worse than the rest. Check again after more trades.`))));
    nodes.push(el('div', {class: 'metric-grid'}, ...[['Net result', plus(a.net), `${a.n} closed trades`], ['Win rate', Math.round(a.winRate * 100) + '%', 'Share of trades that made money'], ['Average win', money(a.avgWin), `Average loss ${money(a.avgLoss)}`], ['Profit factor', a.factor == null ? '—' : a.factor.toFixed(2), 'Money won for each 1 lost']].map(([x, y, z]) => el('div', {class: 'metric'}, el('span', {class: 'metric-label'}, x), el('div', {class: 'metric-value'}, y), el('span', {class: 'metric-foot'}, z)))));
    nodes.push(el('section', {class: 'tt-block'}, el('h3', {}, 'Running total'), el('div', {class: 'tt-legend'}, el('span', {class: 'actual'}, `All trades: ${plus(a.net)}`), leak ? el('span', {class: 'without'}, `Without this group: ${plus(a.net + leak.cost)}`) : null), curve(r.trades, leak)));
    const list = r.leaks.slice(0, 6), cols = el('div', {class: 'tt-cols'});
    if (list.length) cols.append(el('section', {class: 'tt-block'}, el('h3', {}, 'What cost you money'), el('div', {class: 'tt-leaks', role: 'group', 'aria-label': 'Choose a group'}, list.map(l => el('button', {type: 'button', 'aria-pressed': String(l.id === chosen), onclick: () => { chosen = l.id; draw(); [...box.querySelectorAll('.tt-leaks button')][list.indexOf(l)]?.focus({preventScroll: true}); }}, el('span', {}, l.title, el('small', {}, `${l.n} trades`)), el('b', {}, money(-l.cost)))))));
    cols.append(el('section', {class: 'tt-block'}, el('h3', {}, 'Result by day'), days(r.byDay))); nodes.push(cols);
    nodes.push(el('p', {class: 'method-note'}, `Groups overlap, so do not add their costs together. A small group can lose by chance: treat fewer than ${C.STRONG} trades as an early sign.${r.timed < r.trades.length ? ` ${r.trades.length - r.timed} of these trades have no open and close time, so the habits that depend on timing leave them out.` : ''}`));
    box.replaceChildren(...nodes);
  }
  function use(trades, meta) { current = {trades, ...meta}; chosen = null; draw(); }
  async function file(f) {
    if (!f) return; const id = ++run; if (f.size > MAX) return say('That file is larger than 20 MB. Export a shorter period.', true); say(`Reading ${f.name}…`);
    try {
      const buf = await f.arrayBuffer(), head = new Uint8Array(buf.slice(0, 200)); let text = new TextDecoder('utf-8').decode(buf); if ((head[0] === 0xff && head[1] === 0xfe) || head.includes(0)) text = new TextDecoder('utf-16le').decode(buf);
      const report = window.FynxJournalMT5.parseReport(text, f.name); if (id !== run) return; if (!report.positions.length) return say('No closed trades were found in this file. Export the History tab as an HTML report, or use a CSV with symbol, type and profit columns.', true);
      const rows = window.FynxJournalMT5.toJournal(report.positions, report.info, Number($('tc-offset').value)), code = /^[A-Z]{3}$/.test(report.info.currency || '') ? report.info.currency : ''; use(rows, {code}); say(`${rows.length} closed trades read from ${f.name}. The file stayed on this device.`);
    } catch { if (id === run) say('This file could not be read. Export it again and retry.', true); }
  }
  async function journal() {
    const id = ++run, button = $('tc-journal'); button.disabled = true; say('Opening your Journal…');
    try {
      const [{auth, app}, {getFirestore, collection, getDocs}] = await Promise.all([import('/auth/firebase.js?v=20261214-terminal-2'), import('https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js')]); await auth.authStateReady(); const user = auth.currentUser;
      if (!user || user.isAnonymous) { status.replaceChildren('Sign in to use your Journal. ', el('a', {href: '/auth/login?returnTo=%2Ftrade-coach'}, 'Sign in')); return; }
      const snap = await getDocs(collection(getFirestore(app), 'users', user.uid, 'trades')); if (id !== run || auth.currentUser?.uid !== user.uid) return; const rows = snap.docs.map(d => d.data()).filter(t => typeof t.pl === 'number'), codes = new Set(rows.map(t => t.currency).filter(Boolean));
      if (codes.size > 1) return say('Your Journal holds trades in more than one currency, so their results cannot be added together. Use one account’s report file instead.', true);
      if (!rows.length) return say('Your Journal has no closed trades yet.', true); use(rows, {code: [...codes][0] || ''}); say(`${rows.length} trades read from your Journal. Nothing was changed.`);
    } catch { if (id === run) say('Your Journal could not be opened. Check your connection and try again.', true); } finally { button.disabled = false; }
  }
  const sample = () => { run++; use(C.sample(), {sample: true, symbol: '$'}); say(''); };
  const input = $('tc-file'), drop = $('tc-drop'); input.addEventListener('change', () => { file(input.files[0]); input.value = ''; });
  for (const t of ['dragover', 'dragleave', 'drop']) drop.addEventListener(t, e => { e.preventDefault(); drop.toggleAttribute('data-over', t === 'dragover'); if (t === 'drop') file(e.dataTransfer.files[0]); });
  $('tc-journal').addEventListener('click', journal); $('tc-sample').addEventListener('click', sample);
  let width = innerWidth, wait; addEventListener('resize', () => { if (innerWidth === width) return; width = innerWidth; clearTimeout(wait); wait = setTimeout(draw, 200); });
  sample();
})();
