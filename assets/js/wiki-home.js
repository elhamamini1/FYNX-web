/* FYNX Wiki front page: the turning book, the shelf and the handover of the wordmark to the header. Links work without any of it. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const header = document.querySelector('header'), mark = document.querySelector('.hero h1');
  document.body.classList.add('js');
  if ('IntersectionObserver' in window && mark) new IntersectionObserver(([e]) => header.classList.toggle('stuck', !e.isIntersecting), {rootMargin: '-90px 0px 0px'}).observe(mark);
  else header.classList.add('stuck');

  const items = [...document.querySelectorAll('.stacks li')];
  if (!items.length) return;
  const node = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
  const data = items.map(li => { const a = li.querySelector('a'); return {href: a.getAttribute('href'), name: a.dataset.name, line: a.dataset.line, style: li.getAttribute('style'), solid: li.querySelector('.solid')}; });

  /* The turning book. u runs 0–360 per topic; the book lingers while the cover faces you and changes topic while only the page edges show. */
  const stage = $('stage'), table = stage.querySelector('.turntable');
  let at = 0, u = 0, last = 0, frame = 0, seen = false, paused = calm.matches, drag = null, extra = 0, speed = 0;
  const FULL = 15000, EDGE = 90 + 34;
  const angle = () => 14 - (u - 36 * Math.sin(u * Math.PI / 180)) + extra;
  const paint = () => table.style.setProperty('--turn', angle().toFixed(2) + 'deg');
  function preload(i) { const img = data[(i + data.length) % data.length].solid.querySelector('img'); img.loading = 'eager'; }
  function setTopic(i, quiet) {
    at = (i + data.length) % data.length;
    const t = data[at], copy = t.solid.cloneNode(true);
    copy.querySelector('img').loading = 'eager';
    table.setAttribute('style', t.style); table.href = t.href;
    table.querySelector('.solid').replaceWith(copy);
    for (const id of ['stage-title', 'stage-read']) $(id).href = t.href;
    $('stage-title').textContent = t.name; $('stage-line').textContent = t.line;
    if (!quiet) { stage.classList.remove('fresh'); void stage.offsetWidth; stage.classList.add('fresh'); }
    preload(at + 1); paint();
  }
  function tick(now) {
    frame = 0;
    const dt = Math.min(now - last, 60); last = now;
    if (drag) return;
    if (Math.abs(speed) > .004) { extra += speed * dt; speed *= Math.pow(.994, dt); }
    else { speed = 0; extra *= Math.pow(.997, dt); }
    if (!paused) {
      const before = u; u += dt / FULL * 360;
      if (before < EDGE && u >= EDGE && Math.abs(extra) < 60) setTopic(at + 1);
      if (u >= 360) u -= 360;
    }
    paint();
    if (!paused || speed || Math.abs(extra) > .05) run();
  }
  function run() { if (!frame && seen && !document.hidden) { frame = requestAnimationFrame(tick); } }
  const start = () => { last = performance.now(); run(); };
  function setPaused(on) { paused = on; $('stage-pause').textContent = on ? 'Play' : 'Pause'; $('stage-pause').setAttribute('aria-pressed', on); start(); }
  function step(by) { extra = 0; speed = 0; u = 0; setTopic(at + by); if (!paused && document.activeElement?.closest('.stage-keys')) setPaused(true); }
  $('stage-back').onclick = () => step(-1); $('stage-next').onclick = () => step(1); $('stage-pause').onclick = () => setPaused(!paused);
  stage.querySelector('.stage-keys').hidden = false;
  if (paused) $('stage-pause').textContent = 'Play';
  table.addEventListener('pointerdown', e => { if (e.button) return; drag = {x: e.clientX, from: e.clientX, t: performance.now(), v: 0}; });
  addEventListener('pointermove', e => {
    if (!drag) return;
    const now = performance.now(), dx = e.clientX - drag.x;
    if (Math.abs(e.clientX - drag.from) > 6) drag.moved = true;
    extra += dx * .55; drag.v = dx * .55 / Math.max(now - drag.t, 8); drag.x = e.clientX; drag.t = now; paint();
  });
  let swallow = false;
  function release() { if (!drag) return; swallow = !!drag.moved; speed = drag.moved && !calm.matches ? Math.max(-.7, Math.min(.7, drag.v)) : 0; extra = ((extra + 180) % 360 + 360) % 360 - 180; drag = null; start(); setTimeout(() => { swallow = false; }, 60); }
  addEventListener('pointerup', release); addEventListener('pointercancel', release);
  table.addEventListener('click', e => { if (swallow) e.preventDefault(); });
  table.addEventListener('dragstart', e => e.preventDefault());
  document.addEventListener('visibilitychange', start);
  at = Math.floor(Date.now() / 86400000) % data.length; // a different book opens the page each day
  setTopic(at, true);
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { seen = e.isIntersecting; start(); }).observe(table); else { seen = true; start(); }

  /* The shelf. First press pulls a book out, second press opens its page. */
  const row = document.querySelector('.stacks-row'), note = $('stacks-note'), hint = note.firstElementChild;
  let out = -1;
  function putBack(focus) {
    if (out < 0) return;
    const li = items[out]; li.classList.remove('out'); li.querySelector('a').removeAttribute('aria-describedby'); out = -1; note.replaceChildren(hint);
    if (focus) li.querySelector('a').focus({preventScroll: true});
  }
  function pull(i) {
    if (out >= 0) items[out].classList.remove('out');
    out = i; const li = items[i], t = data[i]; li.classList.add('out');
    const h = node('h3'), acts = node('div'), read = node('a', 'Read about it', 'go'), back = node('button', 'Put back');
    h.append(node('span', String(i + 1).padStart(2, '0')), t.name); read.href = t.href; back.type = 'button'; back.onclick = () => putBack(true);
    acts.append(read, back); note.replaceChildren(h, node('p', t.line), acts);
    // Work from the settled positions, since the widths are still moving.
    const closed = 44, wide = matchMedia('(max-width:650px)').matches ? 226 : 242, first = items[0].getBoundingClientRect().left + row.scrollLeft - row.getBoundingClientRect().left;
    row.scrollTo({left: first + i * closed + wide / 2 - row.clientWidth / 2, behavior: calm.matches ? 'auto' : 'smooth'});
  }
  items.forEach((li, i) => {
    const a = li.querySelector('a');
    a.addEventListener('click', e => { if (e.metaKey || e.ctrlKey || e.shiftKey || out === i) return; e.preventDefault(); pull(i); });
    a.addEventListener('keydown', e => {
      const to = {ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: items.length - 1}[e.key];
      if (e.key === 'Escape') return putBack(true);
      if (to === undefined || !items[to]) return;
      e.preventDefault(); items[to].querySelector('a').focus({preventScroll: true}); if (out >= 0) pull(to); else items[to].scrollIntoView({block: 'nearest', inline: 'center'});
    });
  });
  const [left, right] = document.querySelectorAll('.stacks-keys button');
  const move = by => out < 0 ? row.scrollBy({left: by * row.clientWidth * .6, behavior: calm.matches ? 'auto' : 'smooth'}) : pull(Math.max(0, Math.min(items.length - 1, out + by)));
  left.onclick = () => move(-1); right.onclick = () => move(1);
  left.parentElement.hidden = false;

  /* Rotating examples in the search box, only while it is empty and unfocused */
  const box = $('query');
  if (box && !calm.matches) { let n = at; setInterval(() => { if (document.hidden || document.activeElement === box || box.value || scrollY > 500) return; n = (n + 1) % data.length; box.placeholder = data[n].name; }, 2600); }
})();
