/* FYNX Terminal plugin: the Terminal course (COURSE).
 * Narrated lessons in order from easy to hard. Each lesson explains five panels: what it shows, how traders use it, what to
 * watch out for. Every panel has an Open button. A lesson can be completed only after its whole video has played. When all
 * lessons are complete, the sealed certificate under the last lesson opens. Progress is kept in this browser
 * (fx-term-course) and in the member's FYNX account (progress/terminal-course), so it follows them to other devices. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const LESSONS = window.FynxCourse; if (!PG || !Array.isArray(LESSONS) || !LESSONS.length) return;
  const {el, btn, svg, store} = T, MEDIA = '/assets/media/course/', byId = id => LESSONS.find(l => l.id === id);
  const icon = (d, size = 16) => { const s = svg('svg', {viewBox: '0 0 16 16', width: size, height: size, 'aria-hidden': 'true'}); s.append(svg('path', {d, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'})); return s; };
  const CAP = 'M1.500 6.200 8 3.200l6.500 3L8 9.200zM4.200 7.600v3.200c1 .9 2.300 1.400 3.800 1.400s2.800-.5 3.800-1.400V7.600M14.500 6.200v3.600', TICK = 'M3.500 8.500l3 3 6-7', LOCK = 'M4 7.200h8v6H4zM5.500 7.200V5a2.500 2.500 0 0 1 5 0v2.200', SEAL = 'M8 1.800l1.700 1.300 2.100-.1.600 2 1.700 1.200-.700 2 .7 2-1.700 1.200-.6 2-2.100-.1L8 14.600l-1.700-1.300-2.100.1-.6-2-1.700-1.200.7-2-.7-2 1.700-1.200.6-2 2.100.1z', PLAY = 'M5 3.200l7.500 4.800L5 12.800z';
  const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

  /* --- progress -------------------------------------------------------------- */
  // v2: done is {lesson: time}, far is the furthest second that has played. Ticks from before the watch rule do not carry over.
  const clean = v => { const done = {}, far = {}; for (const [k, t] of Object.entries(v?.done || {})) if (byId(Number(k)) && Number(t) > 0) done[k] = Number(t); for (const [k, t] of Object.entries(v?.far || {})) if (byId(Number(k)) && Number(t) > 0) far[k] = Number(t); const c = v?.cert; return {v: 2, uid: typeof v?.uid === 'string' ? v.uid : '', done, far, last: byId(v?.last) ? v.last : 1, cert: c && typeof c.name === 'string' && c.name && typeof c.id === 'string' && Number(c.at) > 0 ? {name: c.name.slice(0, 60), id: c.id, at: Number(c.at)} : null}; };
  const read = () => { try { const v = JSON.parse(store.get('course') || '{}'); return clean(v.v === 2 ? v : {last: v.last}); } catch { return clean({}); } };
  let P = read(), kit = window.FynxShareKit, api = null;
  const TOTAL = LESSONS.length, save = () => store.set('course', JSON.stringify(P));
  const isDone = id => !!P.done[id], count = () => Object.keys(P.done).length, finished = () => count() >= TOTAL;
  const length = l => { const d = ui.video?.duration; return current === l.id && d > 0 && isFinite(d) ? Math.min(d, l.secs) : l.secs; };
  const watched = id => { const l = byId(id); return !!l && (P.far[id] || 0) >= length(l) - 2; };
  function complete(id) {
    if (isDone(id) || !watched(id)) return false;
    P.done[id] = Date.now(); delete P.far[id]; save(); push(); paint();
    if (finished()) say(P.cert ? '' : 'That was the last one. Your certificate is ready.', () => go('certificate'), 'Open it');
    return true;
  }

  /* --- account: the same progress on every device ------------------------------ */
  const REC = ['progress', 'terminal-course'];
  function pull() {
    const uid = api?.sync.uid; if (!uid || !api.sync.ready) return;
    if (P.uid && P.uid !== uid) P = clean({}); // another member used this browser
    P.uid = uid; const mine = clean(api.accountData(...REC) || {}), before = JSON.stringify([P.done, P.cert]);
    const extra = Object.keys(P.done).some(k => !mine.done[k]) || (P.cert && !mine.cert);
    for (const [k, t] of Object.entries(mine.done)) P.done[k] = Math.min(t, P.done[k] || Infinity);
    if (mine.cert) P.cert = mine.cert;
    save(); if (JSON.stringify([P.done, P.cert]) !== before) { paint(); if (view === 'cert') certificate(); }
    if (extra) push();
  }
  let sending = 0;
  function push() { if (!api?.sync.uid || !api.sync.ready || P.uid !== api.sync.uid) return; clearTimeout(sending); sending = setTimeout(() => api.save(...REC, {title: 'FYNX Terminal Course', total: TOTAL, done: P.done, ...(P.cert ? {cert: P.cert} : {})}).catch(() => {}), 400); }
  kit?.account().then(m => { if (!m) return; api = m; let last = ''; m.subscribe(s => { const key = `${s.uid}|${s.ready}|${s.record(...REC)?.revision}`; if (key !== last) { last = key; pull(); } }); });

  /* --- page (built once, so a redraw while data loads never restarts a video) -- */
  let root = null, ui = {}, current = null, resume = false, view = 'lesson', tick = 0, noteTimer = 0;
  // A short line under the video, with one optional action.
  function say(text, act, label) { if (!ui.say) return; clearTimeout(noteTimer); ui.say.replaceChildren(); ui.say.hidden = !text; if (!text) return; ui.say.append(document.createTextNode(text)); if (act) ui.say.append(btn(label, 'crs-link', act)); else noteTimer = setTimeout(() => { ui.say.hidden = true; }, 5000); }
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
    // Under the last lesson: sealed until every lesson is complete.
    ui.cert = btn('', 'crs-cert', () => go('certificate')); ui.certIcon = el('span', 'crs-cert-i'); ui.certText = el('span', 'crs-cert-t'); ui.cert.append(ui.certIcon, ui.certText); ui.list.append(ui.cert);
    ui.toggle = btn('All lessons', 'crs-toggle', () => { const on = root.classList.toggle('open'); ui.toggle.setAttribute('aria-expanded', String(on)); }); ui.toggle.setAttribute('aria-expanded', 'false');
    side.append(top, ui.toggle, ui.list);

    ui.lesson = el('div'); ui.award = el('div', 'crs-award'); ui.award.hidden = true;
    ui.kick = el('p', 'crs-kick'); ui.title = el('h2', 'crs-title'); ui.goal = el('p', 'crs-goal');
    const v = ui.video = document.createElement('video'); v.controls = true; v.playsInline = true; v.preload = 'none'; v.width = 1920; v.height = 1080;
    ui.fail = el('p', 'crs-fail'); ui.fail.hidden = true; ui.fail.setAttribute('role', 'status');
    const film = el('div', 'crs-film'); film.append(v, ui.fail);
    // Only seconds that really played count. Until a lesson is complete, jumping ahead returns to the furthest point.
    const allowed = () => isDone(current) ? Infinity : (P.far[current] || 0);
    v.addEventListener('seeking', () => { if (v.currentTime > allowed() + 1) { v.currentTime = allowed(); say('Watch this part first. You can jump around once the lesson is complete.'); } tick = performance.now(); });
    for (const e of ['play', 'playing', 'seeked']) v.addEventListener(e, () => { tick = performance.now(); });
    v.addEventListener('ratechange', () => { if (!isDone(current) && v.playbackRate > 1.5) { v.playbackRate = 1.5; say('The fastest speed is 1.5 until the lesson is complete.'); } });
    v.addEventListener('timeupdate', () => {
      if (!root.isConnected) return v.pause(); if (!current || v.seeking || v.paused && !v.ended || isDone(current)) return;
      const now = performance.now(), far = P.far[current] || 0, t = v.currentTime, room = (now - tick) / 1000 * v.playbackRate + 1.5; tick = now;
      if (t <= far) return; if (t > far + room) { v.currentTime = far; return; }
      const before = watched(current); P.far[current] = Math.round(t * 10) / 10; if (Math.floor(t / 5) !== Math.floor(far / 5) || watched(current) !== before) save(); progress();
    });
    v.addEventListener('pause', save);
    v.addEventListener('ended', () => { if (!isDone(current) && watched(current)) { save(); paint(); say('Lesson watched. Press Complete lesson.'); } });
    v.addEventListener('error', () => {
      if (!v.getAttribute('src')) return;
      const file = MEDIA + String(current).padStart(2, '0') + '.mp4', open = el('a', '', 'Open the video on its own'); open.href = file; open.target = '_blank'; open.rel = 'noopener';
      const again = btn('Try again', '', () => { window.FynxVideoFallback?.forget(v); ui.fail.hidden = true; v.src = file; v.load(); v.play().catch(() => {}); });
      ui.fail.replaceChildren(`This video could not load${v.error ? ` (code ${v.error.code})` : ''}. The lesson is written out below.`, again, open); ui.fail.hidden = false;
    });
    v.addEventListener('fynx-video-loading', () => { ui.fail.textContent = 'Loading the video…'; ui.fail.hidden = false; });
    v.addEventListener('fynx-video-ready', () => { ui.fail.hidden = true; });
    ui.prev = btn('Previous', 'crs-btn', () => go(current - 1)); ui.done = btn('', 'crs-btn crs-done', () => { if (isDone(current)) return; if (!complete(current)) say('Watch the whole video, then this button opens.'); else if (!finished()) say('Lesson complete.'); });
    ui.next = btn('Next lesson', 'crs-btn crs-next', () => { complete(current); go(current + 1, true); }); ui.say = el('p', 'crs-say'); ui.say.hidden = true; ui.say.setAttribute('role', 'status');
    const nav = el('div', 'crs-nav'); nav.append(ui.prev, ui.done, ui.next);
    ui.notes = el('div', 'crs-notes');
    const intro = el('div', 'crs-model-intro');
    intro.append(ui.kick);
    if (T.PAGE_NAMES.includes('MODEL')) intro.append(btn('Practice statement modeling  ›', 'crs-model', () => openTool('MODEL')));
    ui.lesson.append(intro, ui.title, ui.goal, film, nav, ui.say, ui.notes, el('p', 'crs-small', 'Education only, not investment advice. Prices in the videos are from December 2026 and can be delayed.'));
    main.append(ui.lesson, ui.award); root.append(side, main);
  }
  function openTool(cmd) { if (!cmd) return; ui.video.pause(); if (/^DESK /.test(cmd)) { PG.closeAll(); setTimeout(() => T.run(cmd), 60); } else T.run(cmd); }
  function show(id, play) {
    view = 'lesson'; ui.lesson.hidden = false; ui.award.hidden = true;
    const l = byId(id) || LESSONS[0], v = ui.video, n = LESSONS.length; if (current === l.id) { if (play) v.play().catch(() => {}); return paint(); }
    current = l.id; P.last = l.id; save();
    ui.kick.textContent = `Lesson ${l.id} of ${n} · ${l.part}`; ui.title.textContent = l.title; ui.goal.textContent = l.goal;
    v.pause(); ui.fail.hidden = true; say(''); const file = MEDIA + String(l.id).padStart(2, '0'); v.replaceChildren();
    const track = document.createElement('track'); track.kind = 'captions'; track.srclang = 'en'; track.label = 'English'; track.src = file + '.vtt'; v.append(track);
    v.poster = file + '.webp'; v.setAttribute('aria-label', `Lesson ${l.id}: ${l.title}`); v.src = file + '.mp4';
    const from = isDone(l.id) ? 0 : P.far[l.id]; if (from > 5 && !watched(l.id)) v.addEventListener('loadedmetadata', () => { v.currentTime = from; }, {once: true});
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
  function go(id, play) { if (id === 'certificate') showCert(); else if (byId(id)) show(id, play); else return; PG.replaceTopArg(String(id)); const top = view === 'cert' ? ui.award : ui.kick; (top.closest('.fx-page-body') || root).scrollTop = 0; if (top.getBoundingClientRect().top < 0) top.scrollIntoView({block: 'start'}); }
  function progress() {
    const ok = isDone(current), ready = !ok && watched(current), pct = Math.min(99, Math.floor((P.far[current] || 0) / length(byId(current)) * 100));
    const text = ok ? 'Completed' : ready ? 'Complete lesson' : pct ? `${pct}% watched` : 'Watch to complete', state = ok ? 'ok' : ready ? 'ready' : 'wait';
    if (ui.done.dataset.text === text) return; ui.done.dataset.text = text;
    ui.done.replaceChildren(icon(state === 'wait' ? LOCK : TICK, 14), document.createTextNode(text)); ui.done.classList.toggle('ok', ok); ui.done.classList.toggle('ready', ready); ui.next.classList.toggle('calm', ready); ui.done.setAttribute('aria-disabled', String(state !== 'ready'));
  }
  function paint() {
    if (!root) return; const d = count(), all = finished(), left = TOTAL - d;
    ui.count.textContent = `${d} of ${TOTAL} lessons`; ui.bar.style.width = d / TOTAL * 100 + '%'; ui.track.setAttribute('aria-valuenow', String(d));
    for (const [id, {b, num}] of ui.rows) { const on = view === 'lesson' && id === current, ok = isDone(id); b.classList.toggle('on', on); b.classList.toggle('ok', ok); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); num.replaceChildren(ok ? icon(TICK, 13) : document.createTextNode(String(id))); b.setAttribute('aria-label', `Lesson ${id}: ${byId(id).title}${ok ? ', completed' : ''}`); }
    ui.cert.classList.toggle('open', all); ui.cert.classList.toggle('on', view === 'cert'); ui.certIcon.replaceChildren(icon(all ? SEAL : LOCK, 18));
    ui.certText.replaceChildren(el('b', '', 'Your certificate'), el('small', '', !all ? `Sealed. ${left} lesson${left === 1 ? '' : 's'} to go` : P.cert ? 'Open, save or share it' : 'Ready to open'));
    if (current) progress();
  }

  /* --- the certificate ---------------------------------------------------------- */
  const day = t => new Date(t).toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric'});
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  async function number() { const key = (api?.sync.uid || P.uid || crypto.randomUUID()) + ':terminal-course', hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))); return 'FYNX-TC-' + [...hash.slice(0, 4)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase(); }
  const myName = () => (api?.accountData('profile')?.displayName || window.FynxTerminalUser || '').trim();
  function showCert() { ui.video.pause(); view = 'cert'; ui.lesson.hidden = true; ui.award.hidden = false; root.classList.remove('open'); ui.toggle.setAttribute('aria-expanded', 'false'); paint(); certificate(); }
  // The sealed cover: one mark for each lesson, lit when it is complete.
  function cover(open) {
    const box = el('div', 'crs-seal' + (open ? ' ready' : '')), s = svg('svg', {viewBox: '0 0 240 240', width: 240, height: 240, 'aria-hidden': 'true'});
    LESSONS.forEach((l, i) => { const a = i / TOTAL * Math.PI * 2 - Math.PI / 2, on = isDone(l.id); s.append(svg('path', {d: `M${(120 + 96 * Math.cos(a)).toFixed(1)} ${(120 + 96 * Math.sin(a)).toFixed(1)}L${(120 + 112 * Math.cos(a)).toFixed(1)} ${(120 + 112 * Math.sin(a)).toFixed(1)}`, stroke: on ? '#ffb000' : '#38423e', 'stroke-width': on ? 5 : 3, 'stroke-linecap': 'round'})); });
    s.append(svg('circle', {cx: 120, cy: 120, r: 78, fill: open ? '#ffb000' : '#141a17'}));
    const m = svg('g', {transform: 'translate(120 120) scale(2.4) translate(-14.5 -18)', fill: 'none', stroke: open ? '#0a0800' : '#6f7b75', 'stroke-width': 3.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}); m.append(svg('path', {d: 'M3 32C3 18 11 3 17 3c9 0 8 15-1 24L7 34M14 5c-3 10 0 20 12 28'})); s.append(m); box.append(s); return box;
  }
  function certificate() {
    const h = ui.award; h.replaceChildren();
    if (!kit) { h.append(el('h2', 'crs-title', 'Your certificate'), el('p', 'crs-goal', 'The certificate could not load. Reload the page to try again.')); return; }
    if (!finished()) {
      const left = TOTAL - count(), next = LESSONS.find(l => !isDone(l.id));
      h.append(cover(false), el('h2', 'crs-title', 'Your certificate is sealed'), el('p', 'crs-goal', `Watch all ${TOTAL} lessons to open it. ${left === 1 ? 'One lesson is' : left + ' lessons are'} left. It will carry your name, the date and its own number.`), btn(`Continue with lesson ${next.id}`, 'crs-btn crs-next', () => go(next.id, true))); return;
    }
    if (P.cert) return award(false); nameForm('You finished all ' + TOTAL + ' lessons', 'Check your name. It goes on the certificate exactly as you type it.', 'Open my certificate', true);
  }
  function nameForm(title, text, action, first) {
    const h = ui.award, f = el('form', 'crs-name-f'), label = el('label', '', 'First and last name'), i = el('input'), err = el('p', 'crs-say'); err.hidden = true; err.setAttribute('role', 'alert');
    i.type = 'text'; i.required = true; i.maxLength = 40; i.autocomplete = 'name'; i.id = 'crs-name'; label.htmlFor = i.id; i.value = P.cert?.name || myName();
    const go = el('button', 'crs-btn crs-next', action); go.type = 'submit'; f.append(label, i, go, err); h.replaceChildren(...(first ? [cover(true)] : []), el('h2', 'crs-title', title), el('p', 'crs-goal', text), f);
    if (!first) f.append(btn('Cancel', 'crs-btn', () => award(false)));
    f.addEventListener('submit', async e => { e.preventDefault(); const name = i.value.replace(/\s+/g, ' ').trim(); if (name.length < 2) { err.textContent = 'Type your name first.'; err.hidden = false; i.focus(); return; } go.disabled = true; P.cert = {name, id: P.cert?.id || await number(), at: P.cert?.at || Math.max(...Object.values(P.done))}; save(); push(); paint(); await award(first); });
  }
  async function award(reveal) {
    const h = ui.award, c = P.cert, art = kit.certificate({name: c.name, date: day(c.at), id: c.id, minutes: Math.round(LESSONS.reduce((a, l) => a + l.secs, 0) / 60)}), file = `FYNX certificate ${c.name.replace(/[^\p{L}\p{N} .-]/gu, '')}`;
    const frame = el('div', 'crs-paper'), img = document.createElement('img'), msg = el('p', 'crs-say'); img.alt = `Certificate of completion for ${c.name}, FYNX Terminal Course, ${day(c.at)}, number ${c.id}`; img.width = 1100; img.height = 850; msg.hidden = true; msg.setAttribute('role', 'status'); frame.append(img);
    const tell = t => { msg.textContent = t; msg.hidden = !t; }, work = (label, cls, fn) => { const b = btn(label, 'crs-btn ' + cls, async () => { b.disabled = true; tell('Preparing the file…'); try { tell(await fn() || ''); } catch { tell('That did not work. Try again.'); } b.disabled = false; }); return b; };
    const link = 'https://www.linkedin.com/profile/add?' + new URLSearchParams({startTask: 'CERTIFICATION_NAME', name: 'FYNX Terminal Course', organizationName: 'FYNX', issueYear: String(new Date(c.at).getFullYear()), issueMonth: String(new Date(c.at).getMonth() + 1), certId: c.id});
    const li = el('a', 'crs-btn', 'Add to LinkedIn'); li.href = link; li.target = '_blank'; li.rel = 'noopener';
    const row = el('div', 'crs-nav'); row.append(work('Share', 'crs-next', async () => await kit.share(await kit.png(art), file + '.png', `I finished all ${TOTAL} lessons of the FYNX Terminal Course.`) === 'saved' ? 'Saved as a picture. Attach it to your post.' : ''), work('Save PDF', '', async () => { kit.save(await kit.pdf(art, file), file + '.pdf'); return 'PDF saved.'; }), work('Save picture', '', async () => { kit.save(await kit.png(art), file + '.png'); return 'Picture saved.'; }), li, btn('Fix the name', 'crs-btn', () => nameForm('Fix the name', 'The date and the number stay the same.', 'Save name', false)));
    h.replaceChildren(el('h2', 'crs-title', reveal ? `Well done, ${c.name.split(' ')[0]}` : 'Your certificate'), el('p', 'crs-goal', `You completed the FYNX Terminal Course on ${day(c.at)}.`), frame, row, msg);
    try { img.src = await kit.url(art); await img.decode(); } catch { tell('The certificate picture could not load. Check your connection and open this page again.'); return; }
    if (reveal && !calm) { frame.classList.add('reveal'); burst(frame); }
  }
  // Candles rise behind the certificate once, when it is opened for the first time.
  function burst(frame) { const box = el('div', 'crs-burst'); box.setAttribute('aria-hidden', 'true'); for (let i = 0; i < TOTAL; i++) { const c = el('i'); c.style.cssText = `left:${(i + .5) / TOTAL * 100}%;height:${14 + (i * 37) % 46}px;animation-delay:${(i * 53) % 420}ms;--rise:${-(160 + (i * 71) % 260)}px`; if (i % 4 === 1) c.className = 'w'; box.append(c); } frame.append(box); setTimeout(() => box.remove(), 2600); }

  PG.add('course', 'Terminal course', (host, arg) => {
    PG.setHead('COURSE', 'Terminal course', `${LESSONS.length} narrated lessons, from the first chart to the hardest tools`);
    if (!root) { if (!P.uid) P = read(); build(); }
    const v = ui.video, playing = resume || (!v.paused && !v.ended); resume = false;
    const id = Number(String(arg || '').replace(/\D/g, '')); host.append(root); if (/^cert/i.test(String(arg || ''))) { if (!current) show(P.last, false); if (view !== 'cert') showCert(); return; } show(byId(id) ? id : current || P.last, false);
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
