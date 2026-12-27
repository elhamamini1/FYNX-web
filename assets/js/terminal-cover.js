/* Public cover. This module has no account, payment or protected desk API. */
const media = '/assets/media/fynx-terminal-tour';
const gallery = '/resources/terminal-screenshots/';
// Each tab plays its own narrated video, with captions in the picture.
const films = [
  ['Tour', media, 'One-minute tour of FYNX Terminal Professional'],
  ['Markets', '/assets/media/terminal/markets', 'Compare asset classes on the market board'],
  ['World', '/assets/media/terminal/world', 'Explore the world map and regional coverage'],
  ['AI Lab', '/assets/media/terminal/ai-lab', 'Inspect a model and its historical results'],
  ['Builder', '/assets/media/terminal/builder', 'Build a custom panel for your desk']
];
const icon = path => `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
const arrow = icon('M4 12h16m-7-7 7 7-7 7');
const play = icon('M6 4v16l13-8z');
const brand = '<img src="/apple-touch-icon.png" width="26" height="26" alt=""><b>FYNX</b> Terminal';
const windows = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M1 1h10v10H1zm12 0h10v10H13zM1 13h10v10H1zm12 0h10v10H13z"/></svg>';
const mac = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17 1c.1 1.9-1.6 4.7-4.7 4.8C12 3.8 14.2 1.2 17 1ZM21 8c-3.6 2.4-3.4 7.2.7 9-1.2 3-3.1 6.3-5.2 6.1-1.6-.1-2.6-1.5-5.3-.6-2.8 1.2-3.6.7-5.5-1.9-3.9-5.2-4.7-13.7 2.2-14.5 2.3-.2 3.3 1.3 4.9 1 2.1-.5 5.1-2.6 8.2.9Z"/></svg>';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let install;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  install = e;
  const button = document.querySelector('[data-install]');
  if (button) button.hidden = false;
});
window.addEventListener('appinstalled', () => {
  install = null;
  const button = document.querySelector('[data-install]');
  if (button) button.hidden = true;
});

const markup = String.raw`
<header>
  <a class="ftg-brand" href="/home">${brand}</a>
  <nav aria-label="Explore Terminal">
    <button data-jump="tour">Product tour</button><button data-jump="plans">Pricing</button>
    <button data-jump="desktop">Desktop</button><a href="/news">Market news</a>
  </nav>
  <div class="ftg-account"><a data-account>Sign in</a><button class="ftg-btn dark" data-try>Open free demo</button></div>
</header>
<div class="ftg-tape" aria-label="Sample prices from the historical replay">
  <span data-asof>Market replay</span><div data-tape></div>
</div>
<section class="ftg-intro">
  <h1>See what moves markets<span>.</span></h1>
  <p>Follow the news, compare charts and test your ideas across stocks, currencies, commodities and crypto in FYNX Terminal.</p>
  <div><button class="ftg-btn gold" data-try>Open free demo ${arrow}</button>
  <button class="ftg-btn" data-jump="plans">View plans</button></div>
  <small>Sample prices from historical sessions. Guests enter an email in this tab. No purchase or signup required.</small>
  <a class="ftg-latest" href="/markets/stocks">Latest available market data →</a>
</section>
<section class="ftg-preview" data-section="tour" aria-label="Explore the Professional workspace">
  <div class="ftg-caption">
    <div role="group" aria-label="Product previews">${films.map(([label],i) =>
      `<button type="button" data-view="${i}" aria-pressed="${!i}">${play}${label}</button>`).join('')}</div>
    <a href="${gallery}" target="_blank" rel="noopener">Screenshots ${icon('M6 18 18 6M6 6h12v12')}</a>
  </div>
  <div class="ftg-film">
    <video muted loop playsinline preload="metadata" width="1280" height="720" poster="${media}.webp" aria-label="${films[0][2]}, with captions">
      <source src="${media}-720.mp4" type="video/mp4" media="(max-width:680px)">
      <source src="${media}.mp4" type="video/mp4">
    </video>
    <div class="ftg-controls">
      <button data-film="play" aria-label="Play video">${play}</button>
      <input type="range" min="0" max="100" value="0" step="0.1" aria-label="Seek in video">
      <span data-time></span>
      <button data-film="sound">Tap for sound</button>
      <button data-film="full" aria-label="Full screen">${icon('M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6')}</button>
    </div>
    <p hidden role="status">Video unavailable. Choose another video above.</p>
  </div>
</section>
<div class="ftg-panel" data-section="plans"></div>
<section class="ftg-cert" aria-labelledby="ftg-cert-title">
  <img src="/assets/media/course/certificate.webp" width="1320" height="1020" loading="lazy" decoding="async" alt="Sample FYNX Terminal Course certificate with a member's name, the date and a certificate number">
  <div><h2 id="ftg-cert-title">Learn it. Prove it.</h2>
  <p>Professional includes a 36-lesson video course. Watch every lesson to the end and a sealed certificate with your name opens. Save it, share it or add it to LinkedIn.</p>
  <button class="ftg-btn gold" data-jump="plans">View plans</button>
  <small>Sample shown. Course completion only, not a professional license.</small></div>
</section>
<section class="ftg-desktop" data-section="desktop">
  <div><h2>Terminal on your desktop</h2>
  <p>Install the web app or download a browser shortcut. Both require an internet connection.</p>
  <button hidden class="ftg-btn dark" data-install>Install web app</button></div>
  <div class="ftg-files">
    <a href="/assets/terminal/FYNX-Terminal.url" download="FYNX Terminal.url">${windows}<span>Download for <b>Windows</b><small>Shortcut · .url</small></span>${icon('M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5')}</a>
    <a href="/assets/terminal/FYNX-Terminal.webloc" download="FYNX Terminal.webloc">${mac}<span>Download for <b>macOS</b><small>Shortcut · .webloc</small></span>${icon('M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5')}</a>
  </div>
  <details><summary>Open Terminal in its own window</summary>
  <p><b>Windows</b> — Open this page in Microsoft Edge and select the install icon in the address bar.</p>
  <p><b>macOS Sonoma or later</b> — Open this page in Safari and choose File → Add to Dock.</p></details>
</section>
<footer><a href="/home">FYNX</a><a href="/contact">Support</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a></footer>
<dialog class="ftg-entry" aria-labelledby="ftg-title">
  <button aria-label="Close" data-close>${icon('M5 5l14 14M19 5 5 19')}</button>
  <div class="ftg-art"><div class="ftg-brand">${brand}</div></div>
  <form method="dialog">
    <small>FYNX TERMINAL &nbsp; / &nbsp; FREE DEMO</small>
    <h2 id="ftg-title">Explore the desk</h2>
    <p>Practice with 10 panels on one desk. Prices are historical samples. Preview the other desks before you upgrade.</p>
    <label for="ftg-email">Email address</label>
    <input type="email" id="ftg-email" required autofocus maxlength="254" autocomplete="email" placeholder="you@example.com" pattern="[^@\s]+@[^@\s]+\.[^@\s]{2,}">
    <button class="ftg-btn gold" type="submit">Open free demo ${arrow}</button>
    <p class="ftg-fine">We keep your email in this tab to prefill signup if you decide to join. <a href="/privacy" target="_blank" rel="noopener">Privacy</a></p>
    <p class="ftg-login">Already a member? <a data-account>Sign in</a></p>
    <div role="alert"></div>
  </form>
</dialog>
<dialog class="ftd" aria-label="FYNX Terminal demo"></dialog>`;

function setupFilm(screen) {
  const get = selector => screen.querySelector(selector);
  const frame = get('.ftg-film'), film = get('video'), problem = get('.ftg-film p');
  const toggle = get('[data-film=play]'), sound = get('[data-film=sound]'), seek = get('[type=range]');
  let stopped = false, inView = false;
  const label = () => {
    toggle.innerHTML = film.paused ? play : icon('M8 5v14M16 5v14');
    toggle.setAttribute('aria-label', film.paused ? 'Play video' : 'Pause video');
    sound.textContent = film.muted ? 'Tap for sound' : 'Mute';
  };
  const start = () => film.play().catch(label);
  const sync = () => {
    if (!inView || screen.querySelector('dialog[open]') || document.hidden) film.pause();
    else if (!stopped && !reduced()) start();
  };
  const observer = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; sync(); });
  observer.observe(frame);
  document.addEventListener('visibilitychange',sync);
  toggle.onclick = film.onclick = () => {
    stopped = !film.paused;
    if (stopped) film.pause(); else start();
  };
  sound.onclick = () => {
    film.muted = !film.muted;
    film.loop = film.muted;
    if (!film.muted) { stopped = false; film.currentTime = 0; start(); }
  };
  film.onended = () => { film.muted = film.loop = true; if (!reduced()) start(); };
  film.onerror = () => { problem.hidden = false; };
  film.onplay = film.onpause = film.onvolumechange = label;
  const stamp = n => Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
  film.onloadedmetadata = film.ontimeupdate = () => {
    if (!Number.isFinite(film.duration)) return;
    seek.max = film.duration;
    seek.value = film.currentTime;
    get('[data-time]').textContent = stamp(film.currentTime)+' / '+stamp(film.duration);
    seek.setAttribute('aria-valuetext',get('[data-time]').textContent);
  };
  seek.oninput = () => { if (film.readyState) film.currentTime = Number(seek.value); };
  get('[data-film=full]').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (frame.requestFullscreen) await frame.requestFullscreen();
      else film.webkitEnterFullscreen();
    } catch { if (film.webkitEnterFullscreen) film.webkitEnterFullscreen(); }
  };
  for (const button of screen.querySelectorAll('[data-view]')) button.onclick = () => {
    const index = Number(button.dataset.view);
    if (button.getAttribute('aria-pressed') === 'true') { if (film.paused) { stopped = false; start(); } return; }
    for (const tab of screen.querySelectorAll('[data-view]')) tab.setAttribute('aria-pressed',tab === button);
    const [,file,description] = films[index];
    problem.hidden = true;
    film.poster = file + '.webp';
    film.setAttribute('aria-label',description + ', with captions');
    film.src = file + (matchMedia('(max-width:680px)').matches ? '-720.mp4' : '.mp4');
    seek.value = 0;
    stopped = false;
    sync();
  };
  return {sync, destroy() { observer.disconnect(); document.removeEventListener('visibilitychange',sync); film.pause(); }};
}

export function createCover(state, error, membership) {
  const screen = document.createElement('main');
  screen.className = 'ftg-access ftg-cover';
  screen.innerHTML = markup;
  const get = selector => screen.querySelector(selector);
  const signedIn = state?.signedIn, entry = get('.ftg-entry'), form = get('form'), demo = get('.ftd');
  const panel = get('.ftg-panel'), input = get('#ftg-email');
  membership.wall(panel,state,true,error);
  const subtitle = document.createElement('h2');
  subtitle.textContent = panel.querySelector('h1').textContent;
  panel.querySelector('h1').replaceWith(subtitle);
  const back = encodeURIComponent(location.pathname + location.search + location.hash);
  for (const a of screen.querySelectorAll('[data-account]')) {
    a.href = signedIn ? '/profile' : '/auth/login?returnTo=' + back;
    if (signedIn) a.textContent = 'My account';
  }
  const film = setupFilm(screen);
  const jump = target => {
    const area = get('[data-section="'+target+'"]');
    area.tabIndex = -1;
    area.focus({preventScroll:true});
    area.scrollIntoView({behavior:reduced()?'instant':'smooth',block:'start'});
  };
  for (const b of screen.querySelectorAll('[data-jump]')) b.onclick = () => jump(b.dataset.jump);
  get('[data-install]').onclick = async e => {
    const prompt = install;
    install = null;
    e.currentTarget.hidden = true;
    try { await prompt.prompt(); } catch { get('details').open = true; }
  };

  let dataset, desk, address = '', selected, disposed = false;
  const load = () => dataset ||= Promise.all([
    import('/assets/js/terminal-demo.js?v=20261227-journeys-1'),
    fetch('/assets/data/terminal-replay.json?v=20261227-replay-2',{credentials:'omit',signal:AbortSignal.timeout(15000)}).then(r => {
      if (!r.ok) throw Error('Replay unavailable');
      return r.json();
    })
  ]).catch(e => { dataset = null; throw e; });
  // Prepare only the public frame and archives when a visitor asks for the demo.
  // Mount the interactive desk only after the entry form has been validated.
  let preparation;
  const prepare = () => preparation ||= load().then(([mod,data]) => {
    if (!disposed) return mod.prepareDesk(demo,data);
  }).catch(error => { preparation = null; throw error; });
  const start = async () => {
    const submit = form.querySelector('button');
    if (submit.disabled) return;
    submit.disabled = true;
    const alert = form.querySelector('[role=alert]');
    alert.textContent = '';
    try {
      const mount = desk ? null : await prepare();
      if (disposed || (!signedIn && !entry.open && !address)) return;
      if (!desk) desk = await mount({
        plans:tier => {
          demo.close();
          if (tier) panel.querySelector('input[name="fynx-offer"][value="'+tier+'"]')?.click();
          jump('plans');
        }
      });
      if (disposed || (!signedIn && !entry.open && !address)) { desk.pause(); return; }
      if (entry.open) {
        address = input.value.trim();
        input.value = '';
        entry.close();
      }
      demo.showModal();
      desk.show(selected);
      selected = null;
      film.sync();
      for (const b of screen.querySelectorAll('[data-try]')) b.textContent = 'Resume demo';
    } catch {
      if (disposed || (!signedIn && !entry.open && !address)) return;
      dataset = preparation = null;
      if (demo.open) demo.close();
      if (!entry.open) entry.showModal();
      alert.textContent = 'Couldn’t load the replay. Check your connection and try again.';
    } finally { submit.disabled = false; }
  };
  function rememberForSignup() {
    // One explicit same-tab handoff. Never put the address in navigation URLs or analytics.
    if (!address) return;
    try { sessionStorage.setItem('fynx.terminal.signup',JSON.stringify({address,at:Date.now()})); } catch {}
  }
  panel.querySelector('a[href^="/auth/signup"]')?.addEventListener('click', rememberForSignup);
  const begin = symbol => {
    selected = symbol;
    if (address || signedIn) start();
    else {
      entry.showModal(); film.sync();
      if (!navigator.connection?.saveData) prepare().catch(() => {});
    }
  };
  if (signedIn) {
    for (const node of form.querySelectorAll('label,input,.ftg-fine,.ftg-login')) node.remove();
    form.querySelector('button').textContent = 'Retry demo';
  }
  entry.onclose = () => { input.value = ''; film.sync(); };
  entry.querySelector('[data-close]').onclick = () => entry.close();
  form.onsubmit = e => { e.preventDefault(); start(); };
  demo.onclose = () => { desk?.pause(); film.sync(); };
  for (const b of screen.querySelectorAll('[data-try]')) b.onclick = () => begin();
  return {
    show() {
      get('[data-install]').hidden = !install;
      document.body.append(screen);
      load().then(([mod,data]) => {
        if (!disposed) mod.tape(get('.ftg-tape'),data,begin);
      }).catch(() => { get('.ftg-tape').hidden = true; });
      if (error || state?.verificationRequired || signedIn && !state.verified) {
        panel.scrollIntoView({block:'start'});
      } else if (new URLSearchParams(location.search).get('demo') === '1') begin();
    },
    destroy() {
      disposed = true;
      desk?.pause();
      film.destroy();
      screen.remove();
    }
  };
}
