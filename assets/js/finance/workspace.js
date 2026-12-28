/* One frame for every finance calculator: inputs, results, saved scenarios side by side, CSV and print.
 * A page gives it fields and a calculation; scenarios are kept with the reader's other private records (assets/js/money/store.js). */
(function () {
  'use strict';
  const U = window.FynxMoneyUI, F = window.FynxFinance, {M, D, el, store, money, button, heading, note, go, table, replace, say, attempt, calculator} = U;
  const today = M.today(), file = name => `fynx-${name}-${today}`;
  const num = (v, d = 2) => D.finite(v) ? D.num(v, d).replace('-', '−') : '—', times = (v, d = 1) => D.finite(v) ? num(v, d) + '×' : '—';
  const csvButton = (name, rows) => button('Download as CSV', () => D.download(file(name) + '.csv', D.csv(rows())));
  // Short names for the field kinds most tools use.
  const {field} = U, rate = (l, v, o) => field(l, v, {max: 100, ...o}), signed = (l, v, o) => field(l, v, {min: -99, max: 1000, ...o}), whole = (l, v, o) => field(l, v, {whole: true, ...o}), opt = {req: false}, col = (label, t = 'n', o = {}) => ({label, t, ...o}), pick = (label, options, value) => ({label, t: 'c', options, value}), grid = (label, cols, rows, o = {}) => ({label, t: 'g', cols, rows, ...o});
  const sign = (v, d = 1) => D.finite(v) ? (v > 0 ? '+' : '') + U.pct(v, d) : '—', kit = {rate, signed, whole, opt, col, pick, grid, sign};
  /* Two years of daily closes, adjusted for dividends and splits. Kept for this visit only. */
  const history = new Map(); async function closes(symbols) { const out = []; for (const s of symbols) { if (!history.has(s)) { const d = await D.research('?action=history&symbol=' + encodeURIComponent(s)); if (!d.bars?.length) throw Error(s); history.set(s, d.bars); } out.push(history.get(s)); } return out; }
  const symbolOf = s => { const x = s.trim().toUpperCase(); return /^[A-Z0-9^][A-Z0-9.\-=^]{0,11}$/.test(x) ? x : null; };
  const priceSource = dates => note(`Daily prices from Yahoo Finance, adjusted for dividends and splits, ${U.day(dates[0])} to ${U.day(dates.at(-1))}. Prices can be delayed or corrected later. The past does not predict the future.`);
  const priceProblem = e => `Prices could not be loaded${/^[A-Z0-9.^=-]+$/.test(e.message) ? ` for ${e.message}` : ''}. Check the ticker, or try again in a minute. No substitute figures are shown. Only prices in US dollars are supported.`;
  /* Files our collector publishes twice a day (scripts/refresh-finance-data.cjs). */
  const DATA = ['https://raw.githubusercontent.com/elhamamini1/FYNX-web/finance-data/', 'https://cdn.jsdelivr.net/gh/elhamamini1/FYNX-web@finance-data/'], published = (path, wait) => D.getJSON(DATA.map(d => d + path), wait || 20000);
  /* One calculator. compute(values) returns the result, or {error}. view(result, values) returns what to show.
   * summary(result, values) returns [[label, text]] and is what saved scenarios are compared by. */
  function tool(page, {key, title, intro, fields, compute, view, summary, csv, presets, extra}) {
    const out = el('div'), saved = el('div'), saveHost = el('div', {class: 'mn-save'}), prefix = `${page}.${key}.`; let now = null, compare = false;
    const form = calculator(fields, values => {
      now = null; if (!values) { replace(out); return drawSaved(); }
      const result = compute(values); if (result.error) { replace(out, el('p', {class: 'notice'}, result.error)); return drawSaved(); }
      now = {values, result}; replace(out, view(result, values)); drawSaved();
    }, {key: page + '-' + key});
    const list = () => store.list('projects').filter(p => p.id.startsWith(prefix)).sort((a, b) => a.name.localeCompare(b.name));
    // A saved scenario is recalculated from its inputs, so it always uses the current formula.
    function results(p) { try { const values = check(JSON.parse(p.data)); if (!values) return null; const r = compute(values); return r.error ? null : summary(r, values); } catch (_) { return null; } }
    function check(raw) { const values = {}; for (const [k, f] of Object.entries(fields)) { const s = String(raw[k] ?? '').trim(); if (f.t === 'g') { const g = U.gridValues(f, s); if (g.error) return null; values[k] = g.rows; } else if (f.t === 'n') { const n = s === '' ? f.req === false ? 0 : NaN : Number(s.replace(/[,\s$€£₹]/g, '')); if (!Number.isFinite(n) || n < f.min || n > f.max) return null; values[k] = n; } else values[k] = s; } return values; }
    function drawSaved() {
      const rows = list(); if (!rows.length) return replace(saved);
      const current = now ? summary(now.result, now.values) : null, sets = rows.map(p => [p, results(p)]), head = current || sets.find(s => s[1])?.[1]; if (!head) return replace(saved);
      const line = (name, cells, tail) => [name, ...head.map((_, i) => cells?.[i]?.[1] ?? '—'), tail];
      replace(saved, el('h3', null, 'Saved scenarios'), table('Saved scenarios', [['Scenario'], ...head.map(h => [h[0], true]), ['']], [...(current ? [line('Now', current, '')] : []), ...sets.map(([p, r]) => line(p.name, r, el('span', {class: 'mn-row-actions'}, el('button', {type: 'button', 'aria-label': `Open ${p.name}`, onclick: () => { form.load(JSON.parse(p.data)); section.dispatchEvent(new Event('fynx:scenario-open', {bubbles: true})); say(`${p.name} is open.`); section.scrollIntoView({block: 'start'}); }}, 'Open'), el('button', {type: 'button', 'aria-label': `Delete ${p.name}`, onclick: async () => { if (await attempt(() => store.save([{kind: 'projects', id: p.id, remove: true}]))) say('Deleted.', button('Undo', () => attempt(() => store.save([{kind: 'projects', id: p.id, data: p}]), 'Restored.'), 'text-button')); }}, 'Delete'))))], head.length > 2));
    }
    function askName() {
      if (!now) return say('Fix the highlighted fields first.');
      const input = el('input', {type: 'text', maxlength: 60, id: `mn-name-${key}`, autocomplete: 'off'}), f = el('form', {class: 'mn-form', novalidate: true}, el('div', {class: 'mn-fields'}, el('div', {class: 'mn-field'}, el('label', {for: input.id}, 'Name this scenario'), input)), el('div', {class: 'actions'}, el('button', {type: 'submit', class: 'primary'}, 'Save'), button('Cancel', () => replace(saveHost))));
      f.addEventListener('submit', async e => { e.preventDefault(); const name = input.value.trim(); if (!name) return input.focus(); const old = list().find(p => p.name.toLowerCase() === name.toLowerCase()); if (await attempt(() => store.save([{kind: 'projects', id: old?.id || prefix + crypto.randomUUID().slice(0, 8), data: {name, data: JSON.stringify(form.raw())}}]), old ? `${name} updated.` : `${name} saved.`)) replace(saveHost); });
      replace(saveHost, f); input.focus();
    }
    const examples = presets ? el('div', {class: 'actions', role: 'group', 'aria-label': 'Examples'}, Object.entries(presets).map(([name, raw]) => button(name, () => form.load(raw)))) : null;
    const section = el('section', {class: 'mn-block mn-tool', id: key}, heading(title), intro ? note(intro) : null, examples, form, out, el('div', {class: 'actions'}, extra ? extra(form) : null, button('Save this scenario', askName), csv ? csvButton(`${page}-${key}`, () => now ? csv(now.result, now.values) : [['Fix the highlighted fields first.']]) : null, button('Print or save as PDF', () => window.print())), saveHost, saved);
    return {node: section, form, run: () => form.run(), draw: drawSaved, get now() { return now; }};
  }
  /* A table of results for two changing inputs. The cell nearest the current inputs is outlined. */
  function matrix(label, rowName, rows, colName, cols, value, format, here) { const t = table(label, [[rowName], ...cols.map(c => [c[0], true])], rows.map(r => [r[0], ...cols.map(c => { const v = value(r[1], c[1]); return D.finite(v) ? format(v) : '—'; })])); t.classList.add('mn-matrix'); if (here) t.querySelector('tbody').rows[here[0]]?.cells[here[1] + 1]?.classList.add('is-now'); return el('div', null, el('p', {class: 'mn-note'}, `${colName} runs across the top.`), t); }
  /* Low, middle and high values on one scale, with a mark for a reference such as today's price. */
  function ranges(rows, mark, format = money) { const all = rows.flatMap(r => [r[1], r[2]]).concat(mark ? [mark[1]] : []), lo = Math.min(0, ...all), hi = Math.max(...all) || 1, at = v => (v - lo) / (hi - lo) * 100; return el('ul', {class: 'mn-range'}, rows.map(([name, a, b]) => el('li', null, el('span', null, name), el('span', {class: 'mn-num'}, a === b ? format(a) : `${format(a)} to ${format(b)}`), el('span', {class: 'mn-span', 'aria-hidden': 'true'}, el('i', {style: `left:${at(a)}%;width:${at(b) - at(a)}%`}), mark ? el('b', {style: `left:${at(mark[1])}%`}) : null)))); }
  const examples = (...more) => note('Numbers shown first are examples. Change them to yours. ', ...more);
  /* Mount the page named in the HTML, then redraw it when records change. */
  function start(pages, words) {
    const host = document.querySelector('[data-finance]'), mount = host && pages[host.dataset.finance]; if (!mount) return;
    const bar = el('div', {class: 'mn-where'}), body = el('div'), parts = [], render = mount(body, spec => { const t = tool(host.dataset.finance, spec); parts.push(t); body.append(t.node); return t; }); host.replaceChildren(bar, body);
    const draw = () => { replace(bar, el('span', null, store.unreadable && store.mode === 'device' ? 'The records in this browser cannot be read.' : store.mode === 'account' ? 'Scenarios and records are saved in your FYNX account' : words || 'Free. No sign-in needed. What you enter stays in this browser.'), go('My records', '/personal-finance#records')); render?.(); parts.forEach(p => p.draw()); };
    let currency = store.settings.currency, queued = false; store.subscribe(() => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; if (currency !== store.settings.currency) { currency = store.settings.currency; parts.forEach(p => p.run()); } draw(); }); } });
    parts.forEach(p => p.run()); draw();
    const strip = document.querySelector('#desk-nav'), here = strip?.querySelector('[aria-current]'); if (here && strip.scrollWidth > strip.clientWidth) strip.scrollLeft = here.offsetLeft - strip.offsetLeft - 20;
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    const connect = () => { if (window.FynxAccountSync && !store.remote) { store.connect(window.FynxAccountSync); return true; } return false; }; if (!connect()) window.addEventListener('fynx:account-sync', connect);
  }
  window.FynxWorkspace = {kit, closes, symbolOf, priceSource, priceProblem, published, tool, matrix, ranges, examples, start, num, times, csvButton, file, today, F};
})();
