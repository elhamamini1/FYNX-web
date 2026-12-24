/* FYNX Money interface parts: forms, record lists, figures, bars and charts. Text from records is only ever set as text. */
(function () {
  'use strict';
  const M = window.FynxMoney, D = window.FynxDesk, {el} = D, S = window.FynxMoneyStore;
  const store = new S.Store({storage: localStorage});
  window.addEventListener('storage', e => { if (e.key === S.KEY || e.key === null) { store.readDevice(); store.emit(); } });
  let count = 0; const uid = p => `mn-${p}-${++count}`;

  // ---- Words and numbers
  const symbol = () => store.settings.currency;
  const money = (v, whole) => { if (!D.finite(v)) return '—'; const o = {style: 'currency', currency: symbol(), currencyDisplay: 'narrowSymbol'}; if (whole || Math.abs(v) >= 1e6) o.maximumFractionDigits = o.minimumFractionDigits = 0; return new Intl.NumberFormat('en-US', o).format(Object.is(v, -0) ? 0 : v).replace('-', '−'); };
  const short = v => new Intl.NumberFormat('en-US', {style: 'currency', currency: symbol(), currencyDisplay: 'narrowSymbol', notation: 'compact', maximumFractionDigits: 1, minimumFractionDigits: 0}).format(v).replace('-', '−');
  const pct = (v, d = 1) => D.finite(v) ? D.num(v, d).replace('-', '−') + '%' : '—';
  const at = s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d || 1)); };
  const day = s => at(s).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
  const monthName = (s, long) => at(s).toLocaleDateString('en-US', {month: long ? 'long' : 'short', year: 'numeric', timeZone: 'UTC'});
  const span = n => { if (n == null) return '—'; const y = Math.floor(n / 12), m = n % 12, p = (v, w) => `${v} ${w}${v === 1 ? '' : 's'}`; return [y && p(y, 'year'), (m || !y) && p(m, 'month')].filter(Boolean).join(' '); };
  const plural = (n, one, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

  // ---- Small parts
  const button = (text, onclick, kind = 'secondary') => el('button', {type: 'button', class: kind, onclick}, text);
  const heading = (text, ...more) => el('div', {class: 'mn-head'}, el('h2', null, text), more);
  const note = (...text) => el('p', {class: 'mn-note'}, ...text);
  const go = (text, href) => el('a', {class: 'inline-link', href}, text);
  /* The first figure is the answer the page exists for; the rest explain it. */
  const figures = list => el('dl', {class: 'mn-figures'}, list.filter(Boolean).map(([label, value, foot, tone], i) => el('div', {class: i ? null : 'is-main'}, el('dt', null, label), el('dd', {class: tone || null}, value), foot ? el('dd', {class: 'mn-foot'}, foot) : null)));
  const table = (label, head, rows, wide) => { const t = D.table(label, head.map((h, i) => ({label: h[0], num: h[1], cell: r => r[i] ?? ''})), rows); if (wide) t.classList.add('dk-wide'); return t; };
  const replace = (host, ...nodes) => host.replaceChildren(...nodes.flat().filter(Boolean));
  /* A bar against a limit or target. Over the limit is said in words as well as colour. */
  function meter(label, value, over) { const v = Math.max(0, Math.min(100, value || 0)); return el('div', {class: 'mn-meter' + (over ? ' is-over' : ''), role: 'progressbar', 'aria-label': label, 'aria-valuenow': Math.round(v), 'aria-valuemin': 0, 'aria-valuemax': 100}, el('i', {style: `width:${v}%`})); }
  /* Names with amounts, largest first. The bar shows size; the number is always written. */
  function bars(rows, total) { const top = Math.max(...rows.map(r => r[1]), 0) || 1, all = total || rows.reduce((s, r) => s + r[1], 0) || 1; return el('ul', {class: 'mn-bars'}, rows.map(([name, value]) => el('li', null, el('span', null, name), el('span', {class: 'mn-num'}, money(value), el('small', null, pct(value / all * 100, 0))), el('i', {'aria-hidden': 'true', style: `width:${Math.max(.5, value / top * 100)}%`})))); }
  let toastTimer; function say(text, action) { let t = document.getElementById('mn-toast'); if (!t) { t = el('div', {id: 'mn-toast', role: 'status'}); document.body.append(t); } t.replaceChildren(text, ...(action ? [action] : [])); t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, action ? 9000 : 4000); }
  const attempt = async (work, done) => { try { const r = await work(); if (done) say(done); return r; } catch (e) { say(e.message || 'That did not work. Nothing was changed.'); return undefined; } };

  // ---- Forms
  function control(key, f, value, options) {
    const id = uid(key), error = id + '-error', common = {id, name: key, 'aria-describedby': error};
    const input = f.t === 'c' ? el('select', common, (f.blank ? [el('option', {value: ''}, f.blank)] : []), Object.entries(options || f.options || {}).map(([v, t]) => el('option', {value: v}, t)))
      : el('input', {...common, type: f.t === 'd' ? 'date' : 'text', inputmode: f.t === 'n' ? f.whole ? 'numeric' : 'decimal' : null, maxlength: f.t === 't' ? f.max : f.t === 'n' ? 20 : null, autocomplete: 'off', placeholder: f.hint || null});
    if (value != null && value !== '') input.value = value;
    return el('div', {class: 'mn-field', 'data-field': key}, el('label', {for: id}, f.label, f.req || f.t === 'c' ? null : el('span', {class: 'mn-optional'}, ' (optional)')), input, el('p', {class: 'mn-error', id: error, hidden: true}));
  }
  const read = form => Object.fromEntries([...new FormData(form)]);
  function showErrors(form, errors, focus = true) {
    let first; for (const box of form.querySelectorAll('.mn-field')) { const key = box.dataset.field, text = errors?.[key], input = box.querySelector('input,select'), p = box.querySelector('.mn-error'); p.textContent = text || ''; p.hidden = !text; if (text) { input.setAttribute('aria-invalid', 'true'); first ||= input; } else input.removeAttribute('aria-invalid'); }
    if (focus) first?.focus();
  }
  /* A form for one kind of record. `fixed` values are saved with it but not shown. */
  function recordForm(kind, {fields, value = {}, fixed = {}, submit = 'Save', onsave, oncancel, onremove, cancel = 'Cancel', id}) {
    const spec = M.KINDS[kind], keys = fields || Object.keys(spec).filter(k => !spec[k].hidden), type = value.type || fixed.type || 'out';
    const cats = t => Object.fromEntries(M.categories(t).map(c => [c, c])), boxes = keys.map(k => control(k, spec[k], value[k], k === 'cat' ? cats(type) : null));
    const save = el('button', {type: 'submit', class: 'primary'}, submit), form = el('form', {class: 'mn-form', novalidate: true}, el('div', {class: 'mn-fields'}, boxes), el('div', {class: 'actions'}, save, oncancel ? button(cancel, oncancel) : null, onremove ? button('Delete', onremove, 'secondary mn-danger') : null));
    const typeInput = form.elements.type, cat = form.elements.cat;
    if (typeInput && cat) typeInput.addEventListener('change', () => cat.replaceChildren(...M.categories(typeInput.value).map(c => el('option', {value: c}, c))));
    form.addEventListener('submit', async e => {
      e.preventDefault(); if (save.disabled) return; const data = {...fixed, ...read(form)}; if (kind === 'recurring' && value.next === data.next && value.day) data.day = value.day;
      const {errors} = M.clean(kind, data); showErrors(form, errors); if (errors) return;
      save.disabled = true; try { await store.save([{kind, id: id || onsave?.id?.(data), data}]); onsave?.done?.(data, form); } catch (err) { say(err.message); } finally { save.disabled = false; }
    });
    return form;
  }
  /* Inputs for a calculator. Results update as the reader types; a field with a problem shows why and the last result is cleared. */
  function calculator(fields, onchange, {key} = {}) {
    const saved = key ? D.store.get('fynx_money_calc_' + key, {}) : {}, box = ([k, f]) => control(k, f, typeof saved?.[k] === 'string' ? saved[k] : f.value), groups = [...new Set(Object.values(fields).map(f => f.group || ''))];
    // Things being compared sit side by side, each under its own name.
    const part = g => { const list = Object.entries(fields).filter(([, f]) => (f.group || '') === g); return g ? el('fieldset', null, el('legend', null, g), list.map(box)) : el('div', {class: 'mn-fields'}, list.map(box)); };
    const named = groups.filter(Boolean), form = el('form', {class: 'mn-form', novalidate: true}, groups.includes('') ? part('') : null, named.length ? el('div', {class: 'mn-sides'}, named.map(part)) : null);
    function run(focus) {
      const raw = read(form), values = {}, errors = {};
      for (const [k, f] of Object.entries(fields)) { const s = String(raw[k] ?? '').trim(); if (f.t !== 'n') { values[k] = s; if (f.t === 'd' && s && !M.isDate(s)) errors[k] = 'Enter a real date.'; continue; } if (s === '') { if (f.req === false) values[k] = 0; else errors[k] = 'Enter a number.'; continue; } const n = Number(s.replace(/[,\s$€£₹]/g, '')); if (!Number.isFinite(n)) errors[k] = 'Enter a number.'; else if (n < f.min || (f.over && n <= 0)) errors[k] = f.over ? 'Must be more than 0.' : f.min ? `Must be ${f.min} or more.` : 'Cannot be negative.'; else if (n > f.max) errors[k] = f.max === 1e12 ? 'That is too large.' : `Must be ${f.max} or less.`; else if (f.whole && !Number.isInteger(n)) errors[k] = 'Enter a whole number.'; else values[k] = n; }
      const bad = Object.keys(errors).length > 0, focused = !!focus; showErrors(form, errors, focused);
      if (key && !bad) D.store.set('fynx_money_calc_' + key, raw); onchange(bad ? null : values);
    }
    form.addEventListener('input', () => run()); form.addEventListener('submit', e => { e.preventDefault(); run(true); });
    form.run = run; form.set = (k, v) => { form.elements[k].value = v; run(); }; return form;
  }
  const field = (label, value, o = {}) => ({label, t: 'n', min: 0, max: 1e12, value, req: true, ...o});

  /* A list of one kind of record with add, edit and delete. The form is open while the list is empty, so there is something to do at once. */
  function records(kind, {title, add, columns, blank, defaults = () => ({}), fields, filter = () => true, actions, sort, after, intro, saveId, wide, limit = 50}) {
    const formHost = el('div'), tableHost = el('div'), addButton = button(add, () => open()); let editing = null, isOpen = false, shown = limit;
    const box = el('section', {class: 'mn-block'}, heading(title, addButton), intro ? note(intro) : null, formHost, tableHost);
    function close(focus) { isOpen = false; editing = null; formHost.replaceChildren(); addButton.hidden = false; if (focus) addButton.focus(); }
    function open(item, quiet) {
      isOpen = true; editing = item?.id || null; addButton.hidden = true;
      const form = recordForm(kind, {fields, value: item || defaults(), id: item?.id, submit: editing ? 'Save changes' : 'Save', cancel: editing ? 'Cancel' : 'Done', onremove: item?.id ? () => { close(true); remove(item); } : null, oncancel: rows().length ? () => close(true) : null, onsave: {id: saveId, done: data => {
        say(item?.id ? 'Changes saved.' : 'Saved.'); after?.(data, item);
        if (item?.id) close(true); else { open(defaults(data), true); formHost.querySelector('input,select')?.focus(); }
      }}});
      formHost.replaceChildren(editing ? el('h3', null, 'Edit') : '', form); if (!quiet) form.querySelector('input,select')?.focus();
    }
    const rows = () => { const list = store.list(kind).filter(filter); return sort ? list.sort(sort) : list; };
    async function remove(item) { if (!await attempt(() => store.save([{kind, id: item.id, remove: true}]))) return; after?.(); say('Deleted.', button('Undo', () => attempt(() => store.save([{kind, id: item.id, data: item}]), 'Restored.'), 'text-button')); }
    function render() {
      const list = rows(); if (!list.length && !isOpen) open(null, true); if (editing && !store.get(kind, editing)) close();
      if (!list.length) { replace(tableHost, blank ? note(blank) : null); return; }
      const cells = list.slice(0, shown).map(item => [...columns.map(c => c.cell(item)), el('span', {class: 'mn-row-actions'}, (actions?.(item) || []), el('button', {type: 'button', onclick: () => open(item), 'aria-label': `Edit ${c0(item)}`}, 'Edit'))]);
      replace(tableHost, table(title, [...columns.map(c => [c.label, c.num]), ['']], cells, wide), list.length > shown ? button(`Show more (${list.length - shown} left)`, () => { shown += limit * 4; render(); }) : null);
    }
    const c0 = item => item.name || item.note || item.cat || '';
    return {node: box, render, open};
  }

  // ---- Charts. One scale per chart, two colours that stay apart for colour-blind readers, a table for every chart.
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs, ...kids) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs || {})) if (v != null) n.setAttribute(k, v); n.append(...kids.flat().filter(k => k != null)); return n; };
  function ticks(lo, hi) { const size = (hi - lo) / 4 || 1, mag = Math.pow(10, Math.floor(Math.log10(size))), step = [1, 2, 2.5, 5, 10].map(n => n * mag).find(n => n >= size); const out = []; for (let v = Math.floor(lo / step) * step; v < hi + step - 1e-9; v += step) out.push(Math.abs(v) < step / 1e6 ? 0 : v); return out; }
  /* series: [{name, values}], labels: x labels. type: 'line' or 'columns'. The summary is read out in place of the picture. */
  function chart({type = 'line', series, labels, summary, format = money, label = 'Date'}) {
    const host = el('figure', {class: 'mn-chart'}), n = labels.length; let last = 0;
    const plot = el('div', {class: 'mn-plot'}), tip = el('div', {class: 'mn-tip', hidden: true});
    if (series.length > 1) host.append(el('ul', {class: 'mn-legend'}, series.map((s, i) => el('li', null, el('i', {class: `mn-k${i} is-${type}`, 'aria-hidden': 'true'}), s.name))));
    function draw() {
      const W = Math.max(280, plot.clientWidth), H = W < 520 ? 210 : 260, all = series.flatMap(s => s.values), t = ticks(Math.min(0, ...all), Math.max(0, ...all, 1)), lo = t[0], hi = t.at(-1);
      const texts = t.map(short), L = Math.max(...texts.map(x => x.length)) * 6.6 + 10, R = 12, T = 10, B = 26, y = v => T + (hi - v) / (hi - lo) * (H - T - B), slot = (W - L - R) / (type === 'columns' ? n : Math.max(1, n - 1)), x = i => type === 'columns' ? L + slot * (i + .5) : n === 1 ? (L + W - R) / 2 : L + slot * i;
      const g = svg('svg', {viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': summary, tabindex: 0});
      t.forEach((v, i) => g.append(svg('line', {x1: L, x2: W - R, y1: y(v), y2: y(v), class: v === 0 ? 'mn-zero' : 'mn-grid'}), svg('text', {x: L - 8, y: y(v) + 4, 'text-anchor': 'end'}, texts[i])));
      const every = Math.ceil(n / Math.max(2, Math.floor((W - L) / 86))); labels.forEach((l, i) => { if ((n - 1 - i) % every === 0) g.append(svg('text', {x: Math.min(x(i), W - R - 2), y: H - 6, 'text-anchor': type === 'columns' || (i && i < n - 1) || n === 1 ? 'middle' : i ? 'end' : 'start'}, l)); });
      if (type === 'columns') { const w = Math.min(22, (slot - 8) / series.length); series.forEach((s, k) => s.values.forEach((v, i) => { if (!v) return; const h = Math.max(1, Math.abs(y(v) - y(0))), x0 = x(i) + (k - series.length / 2) * (w + 1) + .5, r = Math.min(3, h, w / 2), up = v > 0, y0 = y(0), y1 = up ? y0 - h : y0 + h, d = up ? 1 : -1; g.append(svg('path', {class: `mn-s${k}`, d: `M${x0} ${y0}V${y1 + r * d}Q${x0} ${y1} ${x0 + r} ${y1}H${x0 + w - r}Q${x0 + w} ${y1} ${x0 + w} ${y1 + r * d}V${y0}Z`})); })); }
      else series.forEach((s, k) => { g.append(svg('path', {class: `mn-l${k}`, d: s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')})); if (n < 3 || k < 2) g.append(svg('circle', {class: `mn-s${k} mn-dot`, cx: x(s.values.length - 1), cy: y(s.values.at(-1)), r: 4})); });
      const hair = svg('line', {class: 'mn-hair', y1: T, y2: H - B, visibility: 'hidden'}); g.append(hair);
      const show = i => { last = Math.max(0, Math.min(n - 1, i)); const px = x(last); hair.setAttribute('x1', px); hair.setAttribute('x2', px); hair.setAttribute('visibility', 'visible'); tip.replaceChildren(el('strong', null, labels[last]), ...series.map((s, k) => el('span', null, el('i', {class: `mn-k${k} is-line`}), el('b', null, format(s.values[last] ?? 0)), series.length > 1 ? ' ' + s.name : ''))); tip.hidden = false; const w = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(W - w, px + (px > W / 2 ? -w - 12 : 12))) + 'px'; }, hide = () => { tip.hidden = true; hair.setAttribute('visibility', 'hidden'); };
      const near = e => { const b = g.getBoundingClientRect(), px = (e.clientX - b.left) * W / b.width; show(type === 'columns' ? Math.floor((px - L) / slot) : Math.round((px - L) / slot)); };
      g.addEventListener('pointermove', near); g.addEventListener('pointerdown', near); g.addEventListener('pointerleave', hide); g.addEventListener('focus', () => show(last)); g.addEventListener('blur', hide);
      g.addEventListener('keydown', e => { const step = {ArrowRight: 1, ArrowLeft: -1}[e.key]; if (step) { e.preventDefault(); show(last + step); } });
      plot.replaceChildren(g, tip);
    }
    host.append(plot, el('details', {class: 'mn-data'}, el('summary', null, 'Show as a table'), table(summary, [[label], ...series.map(s => [s.name, true])], labels.map((l, i) => [l, ...series.map(s => format(s.values[i] ?? 0))]))));
    let width = 0; new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w && w !== width) { width = w; draw(); } }).observe(plot);
    return host;
  }
  /* A long monthly series on a phone: keep the first, the last and evenly spaced points between. */
  const thin = (list, most = 60) => { if (list.length <= most) return list.map((v, i) => [i, v]); const step = (list.length - 1) / (most - 1); return Array.from({length: most}, (_, k) => { const i = Math.round(k * step); return [i, list[i]]; }); };

  window.FynxMoneyUI = {M, D, S, el, store, money, short, pct, day, monthName, span, plural, button, heading, note, go, figures, table, replace, meter, bars, say, attempt, control, read, showErrors, recordForm, calculator, field, records, chart, thin};
})();
