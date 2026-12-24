/* Drag, zoom, search and trace for /finance-map. The tree itself is in the page (scripts/build-finance-map.cjs). */
(function () {
  'use strict';
  const app = document.querySelector('.fm'), view = document.getElementById('fm-view');
  if (!app || !view) return;
  const info = document.getElementById('fm-info'), search = document.getElementById('fm-search'), results = document.getElementById('fm-results'), chips = app.querySelector('.fm-chips');
  const sheets = [...view.querySelectorAll('.fm-sheet')], button = action => app.querySelector(`[data-do="${action}"]`);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const press = (label, run, cls) => { const b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', run); return b; };
  const listed = () => app.classList.contains('is-list');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let sheet = sheets[0], at = {x: 0, y: 0, k: 1}, selected = null, frame = 0;

  // A name's place in the tree comes from the markup around it.
  function parent(a) {
    if (a.closest('.fm-root')) return null;
    if (a.closest('.fm-head')) return a.closest('.fm-sheet').querySelector('.fm-root .fm-n');
    if (a.closest('.fm-box')) return a.closest('.fm-div').querySelector('.fm-head .fm-n');
    const up = a.closest('li').parentElement;
    return up.parentElement.matches('li') ? up.parentElement.querySelector('.fm-n') : up.parentElement.querySelector('.fm-box .fm-n');
  }
  const above = a => { const out = []; for (let p = parent(a); p; p = parent(p)) out.unshift(p); return out; };
  const label = a => { const t = a.textContent.replace(/^\d+\. /, ''); return t[0].toUpperCase() + t.slice(1); };
  const all = sheets.flatMap(s => [...s.querySelectorAll('.fm-n')].map(a => ({a, text: label(a), title: a.dataset.title || '', path: above(a).map(label)})));

  /* View */
  const size = () => ({w: sheet.offsetWidth, h: sheet.offsetHeight, vw: view.clientWidth, vh: view.clientHeight});
  const narrow = () => view.clientWidth < 700; // On phones the name card covers the foot of the map.
  const fit = () => { const s = size(); return Math.min(s.vw / s.w, s.vh / s.h); };
  const least = () => Math.min(fit(), 1), most = 2.4;
  function hold(p) {
    const s = size(), k = Math.min(most, Math.max(least(), p.k));
    // The sheet may leave the frame by at most half a screen, so it cannot be lost.
    const keep = (v, frameSize, sheetSize) => sheetSize * k <= frameSize ? (frameSize - sheetSize * k) / 2 : Math.min(frameSize / 2, Math.max(frameSize / 2 - sheetSize * k, v));
    return {k, x: keep(p.x, s.vw, s.w), y: s.h * k <= s.vh ? Math.max(0, Math.min(p.y, s.vh - s.h * k)) : keep(p.y, s.vh, s.h)};
  }
  function draw(p) { at = p; sheet.style.transform = `translate(${p.x}px,${p.y}px) scale(${p.k})`; }
  function go(p, instant) {
    cancelAnimationFrame(frame);
    const to = hold(p), from = {...at};
    if (instant || still.matches) return draw(to);
    let start;
    const step = now => {
      start ??= now;
      const t = Math.min(1, (now - start) / 420), e = 1 - Math.pow(1 - t, 3);
      draw({x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, k: from.k * Math.pow(to.k / from.k, e)});
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }
  function zoom(factor, cx = view.clientWidth / 2, cy = view.clientHeight / 2, instant) {
    const k = Math.min(most, Math.max(least(), at.k * factor)), r = k / at.k;
    go({k, x: cx - (cx - at.x) * r, y: cy - (cy - at.y) * r}, instant);
  }
  // Position on the unscaled sheet.
  function box(node) {
    const n = node.getBoundingClientRect(), s = sheet.getBoundingClientRect(), k = s.width / sheet.offsetWidth || 1;
    return {x: (n.left - s.left) / k, y: (n.top - s.top) / k, w: n.width / k, h: n.height / k};
  }
  function whole(instant) { go({k: fit(), x: 0, y: 0}, instant); }
  function opening() {
    const s = size();
    if (!narrow()) return go({k: s.vw / s.w, x: 0, y: 0}, true);
    go({k: .86, x: (s.vw - s.w * .86) / 2, y: -8}, true);
  }
  function show(a, instant) {
    const {vw} = size(), vh = view.clientHeight - (narrow() ? info.offsetHeight : 0);
    if (a.closest('.fm-root')) return whole(instant);
    const branch = a.closest('.fm-head') ? a.closest('.fm-div') : null;
    if (branch) { const b = box(branch), k = Math.min(1.15, (vw - 24) / b.w); return go({k, x: vw / 2 - (b.x + b.w / 2) * k, y: 14 - b.y * k}, instant); }
    const b = box(a), k = Math.max(at.k, 1), high = a.closest('.fm-box') ? .16 : .42;
    go({k, x: vw / 2 - (b.x + b.w / 2) * k, y: vh * high - (b.y + b.h / 2) * k}, instant);
  }

  /* Trace: follow the tree's own lines from a name to the top. */
  function trace(a) {
    sheet.querySelector('.fm-trace')?.remove();
    if (listed() || a.closest('.fm-root')) return;
    const spine = ul => box(ul).x + 12.75;
    let node = a, d = '';
    for (;;) {
      const b = box(node), up = parent(node);
      if (!up) break;
      const u = box(up), middle = b.y + b.h / 2;
      if (node.closest('.fm-head')) d += `M${b.x + b.w / 2} ${b.y}V${box(node.closest('.fm-div')).y + 1}H${u.x + u.w / 2}V${u.y + u.h}`;
      else if (node.closest('.fm-box')) d += `M${b.x < u.x + u.w / 2 - 20 ? b.x + b.w : b.x} ${middle}H${u.x + u.w / 2}V${u.y + u.h}`;
      else { const row = box(node.closest('.fm-row')); d += `M${row.x - 5} ${row.y + 15.75}H${spine(node.closest('ul'))}V${u.y + u.h}`; }
      node = up;
    }
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), line = document.createElementNS(ns, 'path');
    svg.setAttribute('class', 'fm-trace'); svg.setAttribute('aria-hidden', 'true'); line.setAttribute('d', d); svg.append(line); sheet.append(svg);
  }

  /* Choosing a name */
  function inside(a) {
    if (a.closest('.fm-root')) return sheet.querySelectorAll('.fm-n').length - 1;
    const area = a.closest('.fm-head') ? a.closest('.fm-div') : a.closest('.fm-box') ? a.closest('.fm-cell') : a.closest('li').querySelector('ul');
    return area ? area.querySelectorAll('.fm-n').length - (area.matches('ul') ? 0 : 1) : 0;
  }
  function describe(a) {
    const text = el('div'), path = el('div', 'fm-path');
    above(a).forEach((p, i) => { if (i) path.append(el('span', '', '›')); path.append(press(label(p), () => choose(p))); });
    const n = inside(a), notes = [];
    if (a.dataset.alias) notes.push(`Also called ${a.dataset.alias}.`);
    if (n) notes.push(n === 1 ? '1 name inside.' : `${n} names inside.`);
    text.append(el('strong', '', a.dataset.title || label(a)));
    if (notes.length) text.append(el('p', '', notes.join(' ')));
    info.replaceChildren(path, text);
    const page = el('a', 'fm-open', 'Open page'); page.href = a.href; info.append(page);
    const deeper = a.dataset.deeper && (document.getElementById(a.dataset.deeper) || document.querySelector(`#map-${a.dataset.deeper} .fm-root .fm-n`));
    if (deeper) info.append(press('Go deeper', () => choose(deeper), 'fm-deeper'));
    const close = press('×', clear, 'fm-close'); close.setAttribute('aria-label', 'Clear the selected name');
    info.append(close);
    info.hidden = false; path.scrollLeft = path.scrollWidth;
  }
  function unmark() { app.querySelectorAll('.fm-on,.fm-up').forEach(n => { n.classList.remove('fm-on', 'fm-up'); n.removeAttribute('aria-current'); }); app.querySelectorAll('.fm-trace').forEach(n => n.remove()); }
  function paintChips() { const d = selected?.closest('.fm-div'); [...chips.children].forEach((c, i) => c.setAttribute('aria-pressed', String(sheet.querySelectorAll('.fm-div')[i] === d))); }
  function choose(a, {instant, keepUrl} = {}) {
    open(a.closest('.fm-sheet'));
    unmark(); selected = a;
    a.classList.add('fm-on'); a.setAttribute('aria-current', 'true');
    above(a).forEach(p => p.classList.add('fm-up'));
    describe(a); trace(a); paintChips();
    if (listed()) a.scrollIntoView({block: 'center', behavior: instant || still.matches ? 'auto' : 'smooth'}); else show(a, instant);
    if (!keepUrl) history.replaceState(history.state, '', '#' + a.id);
  }
  function clear() {
    unmark(); selected = null; info.hidden = true; paintChips();
    history.replaceState(history.state, '', location.pathname + location.search);
  }
  function open(next, reset) {
    if (next === sheet && !reset) return;
    sheet = next;
    sheets.forEach(s => s.toggleAttribute('data-off', s !== sheet));
    app.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === sheet.dataset.map)));
    chips.replaceChildren(...[...sheet.querySelectorAll('.fm-head .fm-n')].map(a => press(label(a), () => choose(a))));
    if (!listed()) opening();
  }

  /* Search */
  function find() {
    const q = search.value.trim().toLowerCase();
    results.hidden = !q;
    if (!q) return;
    const rank = t => { const s = t.toLowerCase(); return s === q ? 0 : s.startsWith(q) ? 1 : s.split(/[\s(]/).some(w => w.startsWith(q)) ? 2 : s.includes(q) ? 3 : 9; };
    const hits = all.map(x => ({...x, r: Math.min(rank(x.text), x.title ? rank(x.title) : 9, x.a.dataset.alias ? rank(x.a.dataset.alias.replace('the ', '')) : 9)})).filter(x => x.r < 9).sort((a, b) => a.r - b.r || a.path.length - b.path.length).slice(0, 12);
    results.replaceChildren(...(hits.length ? hits.map(x => {
      const b = press(x.title && rank(x.title) < rank(x.text) ? x.title : x.text, () => { results.hidden = true; search.value = ''; search.blur(); choose(x.a); });
      if (x.path.length) b.append(el('small', '', x.path.join(' › ')));
      return b;
    }) : [el('p', '', 'No match. Try a shorter word.')]));
  }
  search.addEventListener('input', find);
  search.addEventListener('focus', find);
  search.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); results.querySelector('button')?.click(); }
    if (e.key === 'Escape' && !results.hidden) { e.stopPropagation(); results.hidden = true; }
    if (e.key === 'ArrowDown') { e.preventDefault(); results.querySelector('button')?.focus(); }
  });
  document.addEventListener('click', e => { if (!e.target.closest('.fm-find')) results.hidden = true; });

  /* Fingers and mouse */
  const points = new Map();
  let moved = 0;
  view.addEventListener('pointerdown', e => {
    if (listed() || (e.pointerType === 'mouse' && e.button)) return;
    cancelAnimationFrame(frame);
    if (!points.size) moved = 0;
    points.set(e.pointerId, {x: e.clientX, y: e.clientY});
  });
  addEventListener('pointermove', e => {
    const p = points.get(e.pointerId);
    if (!p) return;
    const others = [...points].filter(([id]) => id !== e.pointerId).map(([, v]) => v), next = {x: e.clientX, y: e.clientY};
    moved += Math.hypot(next.x - p.x, next.y - p.y);
    if (moved > 6) view.classList.add('is-drag');
    if (others.length) {
      const o = others[0], r = view.getBoundingClientRect(), before = Math.hypot(p.x - o.x, p.y - o.y) || 1, after = Math.hypot(next.x - o.x, next.y - o.y);
      const mid = {x: (p.x + o.x) / 2 - r.left, y: (p.y + o.y) / 2 - r.top}, dx = (next.x - p.x) / 2, dy = (next.y - p.y) / 2;
      zoom(after / before, mid.x, mid.y, true);
      go({k: at.k, x: at.x + dx, y: at.y + dy}, true);
    } else if (moved > 6) go({k: at.k, x: at.x + next.x - p.x, y: at.y + next.y - p.y}, true);
    points.set(e.pointerId, next);
  });
  const lift = e => { points.delete(e.pointerId); if (!points.size) view.classList.remove('is-drag'); };
  addEventListener('pointerup', lift);
  addEventListener('pointercancel', lift);
  view.addEventListener('dragstart', e => e.preventDefault());
  view.addEventListener('click', e => {
    const dragged = !listed() && moved > 6 && e.detail > 0, a = e.target.closest('.fm-n');
    moved = 0;
    if (dragged) return e.preventDefault();
    // A name opens its own page. Remember the place, so Back returns to it on the map.
    if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey) history.replaceState(history.state, '', '#' + a.id);
  });
  // The page keeps its normal scroll. A trackpad pinch, Ctrl + wheel, or the wheel in full screen zooms the map.
  view.addEventListener('wheel', e => {
    if (listed() || !(e.ctrlKey || e.metaKey || app.classList.contains('is-full'))) return;
    e.preventDefault();
    const r = view.getBoundingClientRect(), by = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    zoom(Math.exp(-Math.max(-80, Math.min(80, by)) * (e.ctrlKey ? .01 : .0025)), e.clientX - r.left, e.clientY - r.top, true);
  }, {passive: false});
  view.addEventListener('focusin', e => { if (listed() || !e.target.matches('.fm-n:focus-visible')) return; view.scrollTo(0, 0); show(e.target); });
  view.addEventListener('scroll', () => { if (!listed()) view.scrollTo(0, 0); });

  /* Buttons */
  function full(on) {
    app.classList.toggle('is-full', on); document.documentElement.classList.toggle('fm-lock', on);
    button('full').textContent = on ? 'Close' : 'Full screen'; button('full').setAttribute('aria-pressed', String(on));
    if (selected) show(selected, true); else opening();
  }
  button('in').addEventListener('click', () => zoom(1.45));
  button('out').addEventListener('click', () => zoom(1 / 1.45));
  button('fit').addEventListener('click', () => whole());
  button('full').addEventListener('click', () => full(!app.classList.contains('is-full')));
  button('list').addEventListener('click', () => {
    const on = app.classList.toggle('is-list');
    button('list').textContent = on ? 'Map' : 'List';
    sheets.forEach(s => { s.style.transform = ''; });
    if (on) { app.querySelectorAll('.fm-trace').forEach(n => n.remove()); selected?.scrollIntoView({block: 'center'}); }
    else { opening(); if (selected) { trace(selected); show(selected, true); } view.scrollIntoView({block: 'nearest'}); }
  });
  app.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { if (selected) clear(); open(sheets.find(s => s.dataset.map === b.dataset.tab), true); }));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && app.classList.contains('is-full')) full(false); });
  const fromUrl = instant => {
    let id = ''; try { id = decodeURIComponent(location.hash.slice(1)); } catch {}
    const a = id ? document.getElementById(id) : null;
    if (a?.matches('.fm-n')) choose(a, {instant, keepUrl: true});
  };
  addEventListener('hashchange', () => fromUrl());
  let width = 0;
  new ResizeObserver(() => {
    if (listed() || view.clientWidth === width) return;
    const first = !width; width = view.clientWidth;
    if (first) return;
    if (selected) show(selected, true); else opening();
  }).observe(view);

  app.classList.add('is-live');
  open(sheets[0], true); fromUrl(true);
  document.fonts?.ready.then(() => { if (selected) trace(selected); });
})();
