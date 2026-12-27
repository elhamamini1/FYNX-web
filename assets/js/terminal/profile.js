/* FYNX Terminal plugin: the member profile (PROFILE).
 * It reads and saves the same account record as the website's Account settings and the FYNX apps, so a name, photo or bio
 * set anywhere shows up here, and a change here shows up there. Extra fields sit in nativeData.web. Nothing is public:
 * the member card is a picture that the member chooses to send. Email and trading results are never on it. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const kit = window.FynxShareKit; if (!PG || !kit) return;
  const {el, btn} = T, FB = 'https://www.gstatic.com/firebasejs/10.12.5/';
  const LEVELS = [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced'], ['pro', 'Professional']];
  const MARKETS = [['forex', 'Forex'], ['stocks', 'Stocks'], ['crypto', 'Crypto'], ['commodities', 'Commodities'], ['indices', 'Indices'], ['futures', 'Futures']];
  const word = m => MARKETS.find(x => x[0] === m)?.[1] || String(m)[0].toUpperCase() + String(m).slice(1);
  let api = null, user = null, saved = null, draft = null, dirty = false, page = null, photoData = '', photoFor = '', busy = false;

  const split = name => { const w = String(name || '').trim().split(/\s+/).filter(Boolean); return w.length > 1 ? [w.slice(0, -1).join(' '), w.at(-1)] : [w[0] || '', '']; };
  function load() {
    const d = api?.accountData('profile') || {}, x = d.nativeData?.web || {}, name = (d.displayName || user?.displayName || window.FynxTerminalUser || '').trim();
    const same = [x.firstName, x.lastName].filter(Boolean).join(' ') === name && name, [first, last] = same ? [x.firstName || '', x.lastName || ''] : split(name);
    return {first, last, username: d.username || '', headline: x.headline || '', bio: d.bio || '', country: d.country || '', experienceLevel: d.experienceLevel || '', preferredMarkets: Array.isArray(d.preferredMarkets) ? d.preferredMarkets.map(String) : [], website: x.website || '', x: x.x || '', linkedin: x.linkedin || '', photoURL: d.photoURL || user?.photoURL || ''};
  }
  const full = p => [p.first, p.last].map(s => s.trim()).filter(Boolean).join(' ');
  const course = () => api?.accountData('progress', 'terminal-course') || {};
  const since = () => { const t = Date.parse(user?.metadata?.creationTime || ''); return Number.isFinite(t) ? new Date(t).getFullYear() : ''; };
  const art = p => kit.memberCard({name: full(p) || 'Your name', handle: p.username, headline: p.headline, bio: p.bio, chips: [LEVELS.find(l => l[0] === p.experienceLevel)?.[1], ...p.preferredMarkets.map(word)].filter(Boolean), since: since(), graduate: !!course().cert, photo: photoData});
  // The photo goes inside the picture, so it has to be downloaded first. Without permission the card shows initials.
  async function loadPhoto(url) {
    if (photoFor === url) return; photoFor = url; photoData = ''; if (!url) return;
    try { const b = url.startsWith('blob:') || url.startsWith('data:') ? await (await fetch(url)).blob() : await (await fetch(url, {mode: 'cors', credentials: 'omit'})).blob(); if (!/^image\//.test(b.type) || photoFor !== url) return; photoData = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); }); } catch {}
  }
  let ask = 0;
  async function drawCard() {
    if (!page) return; const mine = ++ask; await loadPhoto(draft.preview || draft.photoURL); const src = await kit.url(art(draft)).catch(() => ''); if (mine !== ask || !src) return;
    page.card.src = src; page.card.alt = `Member card preview for ${full(draft) || 'your name'}`;
  }

  /* --- page --------------------------------------------------------------------- */
  function field(name, label, o = {}) {
    const box = el('div', 'prf-f' + (o.wide ? ' wide' : '')), l = el('label', '', label), i = el(o.tag || 'input'); i.id = 'prf-' + name; l.htmlFor = i.id;
    if (!o.tag) i.type = o.type || 'text'; if (o.max) i.maxLength = o.max; if (o.auto) i.autocomplete = o.auto; if (o.hint) i.placeholder = o.hint; if (o.tag === 'textarea') i.rows = 4;
    if (o.options) i.append(...[['', 'Choose one'], ...o.options].map(([v, t]) => { const x = el('option', '', t); x.value = v; return x; }));
    i.addEventListener(o.options ? 'change' : 'input', () => { draft[name] = i.value; touched(); }); box.append(l, i); if (o.note) box.append(el('small', '', o.note)); page.inputs[name] = i; return box;
  }
  let wait = 0;
  function touched() { dirty = true; page.save.disabled = busy; tell(''); clearTimeout(wait); wait = setTimeout(drawCard, 220); }
  function tell(t, bad) { page.msg.textContent = t; page.msg.classList.toggle('bad', !!bad); }
  function build() {
    page = {root: el('div', 'prf'), inputs: {}}; const form = el('form', 'prf-form'), side = el('aside', 'prf-side');
    page.msg = el('p', 'prf-msg'); page.msg.setAttribute('role', 'status');
    page.card = document.createElement('img'); page.card.width = 1200; page.card.height = 630; page.card.className = 'prf-card'; page.card.alt = '';
    const pic = el('div', 'prf-pic wide'), file = el('input'), label = el('label', 'crs-btn', 'Choose a photo'), off = btn('Remove photo', 'crs-btn', () => { draft.file = null; draft.preview = ''; draft.photoURL = ''; file.value = ''; touched(); });
    file.type = 'file'; file.accept = 'image/jpeg,image/png,image/webp'; file.id = 'prf-photo'; label.htmlFor = file.id; file.className = 'prf-file';
    file.addEventListener('change', () => { const f = file.files?.[0]; if (!f) return; if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size >= 5 * 1024 * 1024) { tell('Choose a JPEG, PNG or WebP picture smaller than 5 MB.', true); file.value = ''; return; } if (draft.preview) URL.revokeObjectURL(draft.preview); draft.file = f; draft.preview = URL.createObjectURL(f); touched(); });
    pic.append(file, label, off);
    const chips = el('fieldset', 'prf-chips wide'); chips.append(el('legend', '', 'Markets you follow'));
    page.chips = new Map(MARKETS.map(([id, name]) => { const b = btn(name, 'prf-chip', () => { const has = draft.preferredMarkets.includes(id); draft.preferredMarkets = has ? draft.preferredMarkets.filter(m => m !== id) : [...draft.preferredMarkets, id]; marks(); touched(); }); chips.append(b); return [id, b]; }));
    form.append(pic, field('first', 'First name', {max: 40, auto: 'given-name'}), field('last', 'Last name', {max: 40, auto: 'family-name'}), field('username', 'Username', {max: 30, auto: 'username', hint: 'fynxtrader'}), field('headline', 'Headline', {max: 60, hint: 'Swing trader, Boise'}),
      field('bio', 'Bio', {tag: 'textarea', max: 280, wide: true, note: 'Up to 280 characters. The card shows the first three lines.'}), field('experienceLevel', 'Experience', {tag: 'select', options: LEVELS}), field('country', 'Country', {max: 60, auto: 'country-name'}), chips,
      field('website', 'Website', {max: 200, type: 'url', auto: 'url', hint: 'https://', wide: true}), field('x', 'X profile', {max: 60, hint: '@name'}), field('linkedin', 'LinkedIn', {max: 200, hint: 'linkedin.com/in/name'}));
    page.save = el('button', 'crs-btn crs-next', 'Save profile'); page.save.type = 'submit'; const end = el('div', 'prf-end wide'); end.append(page.save, page.msg); form.append(end); form.noValidate = true;
    form.addEventListener('submit', e => { e.preventDefault(); store(); });
    const work = (text, cls, fn) => { const b = btn(text, 'crs-btn ' + cls, async () => { b.disabled = true; page.note.textContent = 'Preparing the card…'; try { page.note.textContent = await fn() || ''; } catch { page.note.textContent = 'That did not work. Try again.'; } b.disabled = false; }); return b; };
    page.note = el('p', 'prf-msg'); page.note.setAttribute('role', 'status'); const name = () => `FYNX member card ${full(draft).replace(/[^\p{L}\p{N} .-]/gu, '')}`.trim() + '.png';
    const acts = el('div', 'crs-nav'); acts.append(work('Share card', 'crs-next', async () => await kit.share(await kit.png(art(draft)), name(), details()) === 'saved' ? 'Saved as a picture. Attach it to your post.' : ''), work('Save picture', '', async () => { kit.save(await kit.png(art(draft)), name()); return 'Picture saved.'; }), work('Copy as text', '', async () => { await navigator.clipboard.writeText(details()); return 'Copied.'; }));
    page.course = btn('', 'prf-course', () => PG.open('course', course().cert ? 'certificate' : undefined));
    side.append(page.card, acts, page.note, el('p', 'prf-small', 'Only you can see this page. Your card goes where you send it, and it never shows your email or your trades.'), page.course);
    page.root.append(form, side);
  }
  function details() { const p = draft, web = p.website.trim(), x = p.x.trim().replace(/^@/, ''); return [full(p), p.headline, p.bio, /^https?:\/\//i.test(web) ? web : '', x ? 'https://x.com/' + encodeURIComponent(x) : '', p.linkedin.trim(), 'FYNX Terminal member: https://fynxnews.com/terminal'].map(s => String(s || '').trim()).filter(Boolean).join('\n'); }
  function marks() { for (const [id, b] of page.chips) { const on = draft.preferredMarkets.includes(id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } }
  function fill() {
    saved = load(); draft = {...saved, preferredMarkets: [...saved.preferredMarkets]}; dirty = false;
    for (const [k, i] of Object.entries(page.inputs)) i.value = draft[k] || ''; page.save.disabled = true; marks(); paintCourse(); drawCard();
  }
  function paintCourse() { const c = course(), n = Object.keys(c.done || {}).length, total = window.FynxCourse?.length || 36; page.course.replaceChildren(el('b', '', c.cert ? 'Terminal course completed' : 'Terminal course'), el('span', '', c.cert ? 'Open your certificate' : n ? `${n} of ${total} lessons. Finish them all to open your certificate` : `${total} lessons, then a certificate with your name`)); }
  const social = (v, re) => { v = v.trim(); return !v || re.test(v); };
  async function store() {
    if (busy) return; const p = draft, name = full(p);
    if (!p.first.trim()) { tell('Add your first name.', true); page.inputs.first.focus(); return; }
    if (p.username.trim() && !/^@?[\w.-]{3,30}$/.test(p.username.trim())) { tell('A username has 3 to 30 letters, numbers, dots, dashes or underscores.', true); page.inputs.username.focus(); return; }
    if (!social(p.website, /^https?:\/\/[^\s]+\.[^\s]+$/i)) { tell('Start the website with https://', true); page.inputs.website.focus(); return; }
    if (!api || !user) { tell('Your account is not connected right now. Check your connection and try again.', true); return; }
    busy = true; page.save.disabled = true; tell('Saving…'); const uid = user.uid;
    try {
      let photoURL = p.photoURL;
      if (p.file) { const [{app}, st] = await Promise.all([import('/auth/firebase.js?v=20261214-terminal-2'), import(FB + 'firebase-storage.js')]); const ref = st.ref(st.getStorage(app), `users/${uid}/profile/${Date.now()}-${p.file.name.replace(/[^\w.-]/g, '_')}`); await st.uploadBytes(ref, p.file, {contentType: p.file.type}); photoURL = await st.getDownloadURL(ref); }
      if (user.uid !== uid) throw Error('Your account changed.');
      await api.save('profile', 'default', {displayName: name, username: p.username.trim().replace(/^@/, ''), bio: p.bio.trim(), country: p.country.trim(), ...(p.experienceLevel ? {experienceLevel: p.experienceLevel} : {}), preferredMarkets: p.preferredMarkets, photoURL, nativeData: {web: {firstName: p.first.trim(), lastName: p.last.trim(), headline: p.headline.trim(), website: p.website.trim(), x: p.x.trim(), linkedin: p.linkedin.trim()}}});
      window.FynxTerminalUser = name; dirty = false; if (p.preview) URL.revokeObjectURL(p.preview); busy = false; fill(); tell('Saved. Your name and photo now match on the website, the Terminal and the FYNX apps.');
      import(FB + 'firebase-auth.js').then(m => m.updateProfile(user, {displayName: name, photoURL: photoURL || null})).catch(() => {}); try { localStorage.setItem('fynxUserName', name); } catch {}
    } catch { tell(api.sync.status === 'conflict' ? 'This profile was changed on another device. Open My workspace on the website to choose a version.' : 'Could not save. Your changes are still here. Check your connection and try again.', true); page.save.disabled = false; } finally { busy = false; }
  }
  PG.add('profile', 'Profile', host => {
    PG.setHead('PROFILE', 'Your profile', 'One profile for the Terminal, the FYNX website and the apps');
    if (!page) { build(); fill(); } host.append(page.root); if (!api) tell('Connecting to your account…');
  });
  T.PAGE_NAMES.push('PROFILE');
  kit.account().then(async m => {
    if (!m) { if (page) tell('Your account is not connected right now. Reload the page to try again.', true); return; }
    api = m; const {auth} = await import('/auth/firebase.js?v=20261214-terminal-2'); let last = '';
    m.subscribe(s => { user = auth.currentUser; const key = [s.uid, s.ready, s.record('profile')?.revision, s.record('progress', 'terminal-course')?.revision].join('|'); if (key === last) return; last = key; if (!page) return; if (s.ready && !dirty && !busy) { fill(); if (/^Connecting/.test(page.msg.textContent)) tell(''); } else paintCourse(); });
  }).catch(() => {});

  // The account menu (topbar.js) and the phone menu's Profile links open this page inside the Terminal.
  T.openProfile = () => PG.open('profile');
  document.addEventListener('click', e => { const a = e.target.closest?.('a[href="/profile"]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || !a.closest('header.fx-top, #fx-msheet')) return; e.preventDefault(); const d = document.getElementById('fx-msheet'); if (d?.open) d.close(); PG.open('profile'); }, true);
  // Exit always returns to the main FYNX site, wherever the visit started.
  const exit = document.getElementById('fx-classic'); if (exit) { exit.setAttribute('href', '/'); exit.title = 'Leave the Terminal and return to FYNX'; }
});
