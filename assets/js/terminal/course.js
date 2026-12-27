/* FYNX Terminal plugin: the Terminal course (COURSE).
 * Narrated lessons in order from easy to hard. Each lesson explains five panels: what it shows, how traders use it, what to
 * watch out for. Every panel has an Open button. Progress is kept with the other Terminal settings (fx-term-course). */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const LESSONS = window.FynxCourse; if (!PG || !Array.isArray(LESSONS) || !LESSONS.length) return;
  const {el, btn, svg, store} = T, MEDIA = '/assets/media/course/', byId = id => LESSONS.find(l => l.id === id);
  const icon = (d, size = 16) => { const s = svg('svg', {viewBox: '0 0 16 16', width: size, height: size, 'aria-hidden': 'true'}); s.append(svg('path', {d, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'})); return s; };
  const CAP = 'M1.500 6.200 8 3.200l6.500 3L8 9.200zM4.200 7.600v3.200c1 .9 2.300 1.400 3.800 1.400s2.800-.5 3.800-1.400V7.600M14.500 6.200v3.600', TICK = 'M3.500 8.500l3 3 6-7', PLAY = 'M5 3.200l7.500 4.800L5 12.800z';
  const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

  /* --- progress -------------------------------------------------------------- */
  const read = () => { try { const v = JSON.parse(store.get('course') || '{}'); return {done: Array.isArray(v.done) ? v.done.filter(byId) : [], last: byId(v.last) ? v.last : 1, at: v.at && typeof v.at === 'object' ? v.at : {}}; } catch { return {done: [], last: 1, at: {}}; } };
  let P = read();
  const save = () => store.set('course', JSON.stringify(P));
  const isDone = id => P.done.includes(id);
  function mark(id, on) { P.done = on ? [...new Set([...P.done, id])] : P.done.filter(x => x !== id); if (on) delete P.at[id]; save(); paint(); }

  /* --- page (built once, so a redraw while data loads never restarts a video) -- */
  let root = null, ui = {}, current = null, resume = false;
  function build() {
    root = el('div', 'crs');
    const side = el('aside', 'crs-side'), main = el('div', 'crs-main'), top = el('div', 'crs-prog');
    ui.count = el('span'); ui.bar = el('i'); ui.track = el('div', 'crs-track'); ui.track.setAttribute('role', 'progressbar'); ui.track.setAttribute('aria-label', 'Course progress'); ui.track.setAttribute('aria-valuemin', '0'); ui.track.setAttribute('aria-valuemax', String(LESSONS.length)); ui.track.append(ui.bar);
    top.append(el('b', '', 'Your progress'), ui.count, ui.track);
    ui.list = el('nav', 'crs-list'); ui.list.setAttribute('aria-label', 'Lessons'); ui.rows = new Map();
    let part = '', box = null;
    for (const l of LESSONS) {
      if (l.part !== part) { part = l.part; const h = el('h2', '', part); box = el('ol'); ui.list.append(h, box); }
      const li = el('li'), b = btn('', 'crs-row', () => go(l.id)), num = el('span', 'crs-num', String(l.id)); b.append(num, el('span', 'crs-name', l.title), el('span', 'crs-len', clock(l.secs))); li.append(b); box.append(li); ui.rows.set(l.id, {b, num});
    }
    ui.toggle = btn('All lessons', 'crs-toggle', () => { const on = root.classList.toggle('open'); ui.toggle.setAttribute('aria-expanded', String(on)); }); ui.toggle.setAttribute('aria-expanded', 'false');
    side.append(top, ui.toggle, ui.list);

    ui.kick = el('p', 'crs-kick'); ui.title = el('h2', 'crs-title'); ui.goal = el('p', 'crs-goal');
    const v = ui.video = document.createElement('video'); v.controls = true; v.playsInline = true; v.preload = 'none'; v.width = 1920; v.height = 1080;
    ui.fail = el('p', 'crs-fail'); ui.fail.hidden = true; ui.fail.setAttribute('role', 'status');
    const film = el('div', 'crs-film'); film.append(v, ui.fail);
    v.addEventListener('timeupdate', () => { if (!root.isConnected) return v.pause(); if (current && v.currentTime > 5 && Math.abs((P.at[current] || 0) - v.currentTime) > 5 && !v.ended) { P.at[current] = Math.round(v.currentTime); save(); } });
    v.addEventListener('ended', () => { mark(current, true); });
    v.addEventListener('error', () => {
      if (!v.getAttribute('src')) return;
      const file = MEDIA + String(current).padStart(2, '0') + '.mp4', open = el('a', '', 'Open the video on its own'); open.href = file; open.target = '_blank'; open.rel = 'noopener';
      const again = btn('Try again', '', () => { window.FynxVideoFallback?.forget(v); ui.fail.hidden = true; v.src = file; v.load(); v.play().catch(() => {}); });
      ui.fail.replaceChildren(`This video could not load${v.error ? ` (code ${v.error.code})` : ''}. The lesson is written out below.`, again, open); ui.fail.hidden = false;
    });
    v.addEventListener('fynx-video-loading', () => { ui.fail.textContent = 'Loading the video…'; ui.fail.hidden = false; });
    v.addEventListener('fynx-video-ready', () => { ui.fail.hidden = true; });
    ui.prev = btn('Previous', 'crs-btn', () => go(current - 1)); ui.done = btn('', 'crs-btn crs-done', () => mark(current, !isDone(current))); ui.next = btn('Next lesson', 'crs-btn crs-next', () => go(current + 1, true));
    const nav = el('div', 'crs-nav'); nav.append(ui.prev, ui.done, ui.next);
    ui.notes = el('div', 'crs-notes');
    main.append(ui.kick, ui.title, ui.goal, film, nav, ui.notes, el('p', 'crs-small', 'Education only, not investment advice. Prices in the videos are from December 2026 and can be delayed.'));
    root.append(side, main);
  }
  function openTool(cmd) { if (!cmd) return; ui.video.pause(); if (/^DESK /.test(cmd)) { PG.closeAll(); setTimeout(() => T.run(cmd), 60); } else T.run(cmd); }
  function show(id, play) {
    const l = byId(id) || LESSONS[0], v = ui.video, n = LESSONS.length; if (current === l.id) return paint();
    current = l.id; P.last = l.id; save();
    ui.kick.textContent = `Lesson ${l.id} of ${n} · ${l.part}`; ui.title.textContent = l.title; ui.goal.textContent = l.goal;
    v.pause(); ui.fail.hidden = true; const file = MEDIA + String(l.id).padStart(2, '0'); v.replaceChildren();
    const track = document.createElement('track'); track.kind = 'captions'; track.srclang = 'en'; track.label = 'English'; track.src = file + '.vtt'; v.append(track);
    v.poster = file + '.webp'; v.setAttribute('aria-label', `Lesson ${l.id}: ${l.title}`); v.src = file + '.mp4';
    const from = P.at[l.id]; if (from > 5 && from < l.secs - 8) v.addEventListener('loadedmetadata', () => { v.currentTime = from; }, {once: true});
    ui.notes.replaceChildren();
    if (l.items.length) {
      ui.notes.append(el('h3', '', 'In this lesson'));
      l.items.forEach(([code, name, shows, use, watch, cmd], i) => {
        const s = el('section', 'crs-item'), h = el('header'), dl = el('dl');
        h.append(el('span', 'crs-i', String(i + 1)), el('b', 'crs-code', code), el('h4', '', name)); if (cmd) h.append(btn('Open', 'crs-open', () => openTool(cmd), `Open ${name}`));
        for (const [k, t] of [['What it shows', shows], ['How traders use it', use], ['Watch out', watch]]) dl.append(el('dt', '', k), el('dd', '', t));
        s.append(h, dl); ui.notes.append(s);
      });
      ui.notes.append(el('h3', '', 'Put it together'), el('p', 'crs-p', l.practice));
    }
    const task = el('div', 'crs-task'); task.append(el('b', '', 'Your task'), el('p', '', l.task)); ui.notes.append(task);
    ui.prev.disabled = l.id === 1; ui.next.disabled = l.id === n;
    root.classList.remove('open'); ui.toggle.setAttribute('aria-expanded', 'false'); paint();
    if (play) v.play().catch(() => {});
  }
  function go(id, play) { if (!byId(id)) return; show(id, play); PG.replaceTopArg(String(id)); (ui.kick.closest('.fx-page-body') || root).scrollTop = 0; if (ui.kick.getBoundingClientRect().top < 0) ui.kick.scrollIntoView({block: 'start'}); }
  function paint() {
    if (!root) return; const n = LESSONS.length, d = P.done.length;
    ui.count.textContent = `${d} of ${n} lessons`; ui.bar.style.width = d / n * 100 + '%'; ui.track.setAttribute('aria-valuenow', String(d));
    for (const [id, {b, num}] of ui.rows) { const on = id === current, ok = isDone(id); b.classList.toggle('on', on); b.classList.toggle('ok', ok); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); num.replaceChildren(ok ? icon(TICK, 13) : document.createTextNode(String(id))); b.setAttribute('aria-label', `Lesson ${id}: ${byId(id).title}${ok ? ', completed' : ''}`); }
    const ok = isDone(current); ui.done.replaceChildren(icon(ok ? TICK : PLAY, 14), document.createTextNode(ok ? 'Completed' : 'Mark as complete')); ui.done.classList.toggle('ok', ok); ui.done.setAttribute('aria-pressed', String(ok));
  }
  PG.add('course', 'Terminal course', (host, arg) => {
    PG.setHead('COURSE', 'Terminal course', `${LESSONS.length} narrated lessons, from the first chart to the hardest tools`);
    if (!root) { P = read(); build(); }
    const v = ui.video, playing = resume || (!v.paused && !v.ended); resume = false;
    const id = Number(String(arg || '').replace(/\D/g, '')); host.append(root); show(byId(id) ? id : current || P.last, false);
    if (playing) v.play().catch(() => {});
    const b = ui.rows.get(current)?.b, box = ui.list; if (b && box.scrollHeight > box.clientHeight + 4) box.scrollTop = Math.max(0, b.offsetTop - box.offsetTop - box.clientHeight / 3); // only the lesson list, never the page
  });
  // A redraw detaches the page for a moment, which pauses the video. Remember that it was playing.
  const pageBody = document.getElementById('fx-page-body');
  if (pageBody) new MutationObserver(() => { if (root && !root.isConnected) { resume = false; ui.video.pause(); } }).observe(pageBody, {childList: true});
  // Desk ✕ only hides the page, so stop the sound as well.
  const page = document.getElementById('fx-page'); if (page) new MutationObserver(() => { if (page.hidden && root) ui.video.pause(); }).observe(page, {attributes: true, attributeFilter: ['hidden']});
  document.addEventListener('pause', e => { if (ui.video && e.target === ui.video && !root.isConnected) resume = true; }, true);
  T.PAGE_NAMES.push('COURSE');

  // Phones show the header buttons in their menu (phone.js, iphone.js). The shortcut bar stays at five rows, so Course is not in it.
  const own = document.getElementById('fx-build');
  if (own) { const m = btn('Course', 'fx-editbtn', () => PG.open('course'), 'Terminal course: narrated lessons'); m.id = 'fx-course-m'; own.before(m); }
  // The Course button sits beside Functions in the desk bar.
  setTimeout(() => {
    const by = document.getElementById('fx-menu-btn') || document.getElementById('fx-scan-btn') || document.getElementById('fx-find-btn'); if (!by || document.getElementById('fx-course-btn')) return;
    const b = btn('', 'fx-findbtn', () => PG.open('course'), 'Terminal course: narrated lessons'); b.id = 'fx-course-btn'; b.dataset.tb = 'Course'; b.append(icon(CAP, 15), document.createTextNode(' COURSE')); by.before(b);
  }, 0);
});
