// The first screen: one field of points that rearranges itself into three pictures.
//   FYNX Data       the product mark
//   Source map      every provider, every dataset and each published link between them
//   Treasury curve  the last weeks of U.S. Treasury yields, one line per trading day
// The last two are drawn from the live catalog and the Macro Desk feed. Nothing is invented:
// if a feed cannot be read, its picture is left out.
(() => {
  'use strict';
  const MINT = '#8fe8c2', HOLD = 8000, MORPH = 1300;
  const TENORS = ['1M', '3M', '6M', '1Y', '2Y', '3Y', '5Y', '7Y', '10Y', '20Y', '30Y'];
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  // A fixed sequence, so the picture is the same on every visit.
  function random(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }

  // The FYNX Data mark: three bars with a slanted end, as in favicon.svg.
  function markScene(n) {
    const rnd = random(7), bars = [[7, 34, 7], [7, 27, 17], [7, 20, 27]], area = bars.map(b => b[1] - b[0] - 2), all = area.reduce((a, b) => a + b);
    const px = new Float32Array(n), py = new Float32Array(n), pz = new Float32Array(n), light = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let pick = rnd() * all, k = 0;
      while (pick > area[k]) pick -= area[k++];
      const v = rnd(), [left, right, top] = bars[k], end = right - 4 * v, dust = rnd() < .05 ? 5 : .42;
      px[i] = mix(left, end, rnd()) - 20.5 + (rnd() + rnd() - 1) * dust;
      py[i] = top + v * 6 - 20 + (rnd() + rnd() - 1) * dust;
      pz[i] = (rnd() - .5) * 5;
      light[i] = dust > 1 ? .28 : .45 + rnd() * .55;
    }
    return {
      place(i, now, box, out) {
        const turn = Math.sin(now / 4200) * .42, c = Math.cos(turn), s = Math.sin(turn), size = Math.min(box.w / 34, box.h / 30);
        const x = px[i] * c + pz[i] * s, z = -px[i] * s + pz[i] * c, near = 60 / (60 + z);
        out.x = box.w / 2 + x * size * near;
        out.y = box.h / 2 + (py[i] + Math.sin(now / 1500 + i) * .09) * size * near;
        out.a = light[i] * Math.min(1, near); out.hi = 0; out.r = 1.35;
      }
    };
  }

  function sourceScene(n, c) {
    const own = 'FYNX calculation or schedule', names = new Map(c.sources.map(s => [s.id, s.name]));
    const sets = c.datasets.map(d => ({ id: d.id, name: d.name, from: d.sources.length ? d.sources.map(id => names.get(id)).filter(Boolean) : [own] }));
    const middle = new Map();
    sets.forEach((d, i) => d.from.forEach(s => middle.set(s, [...(middle.get(s) || []), i])));
    // Order providers by the datasets they feed, so lines cross as little as possible.
    const providers = [...middle].map(([name, at]) => [name, at.reduce((x, y) => x + y, 0) / at.length]).sort((x, y) => x[1] - y[1]).map(x => x[0]);
    const links = sets.flatMap((d, to) => d.from.map(s => ({ to, from: providers.indexOf(s) })));
    const rnd = random(11), nodes = providers.length + sets.length, onNode = Math.round(n * .26);
    const jx = new Float32Array(n), jy = new Float32Array(n), along = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const angle = rnd() * 6.283, far = Math.sqrt(rnd());
      jx[i] = Math.cos(angle) * far; jy[i] = Math.sin(angle) * far; along[i] = rnd();
    }
    let active = 0;
    const at = (i, count, w) => 8 + (w - 16) * (i / (count - 1));
    return {
      sets,
      get active() { return active; },
      set active(i) { active = i; },
      nearest: (x, w) => Math.max(0, Math.min(sets.length - 1, Math.round((x - 8) / (w - 16) * (sets.length - 1)))),
      place(i, now, box, out) {
        const top = 12, bottom = box.h - 12;
        if (i < onNode) {
          const k = i % nodes, up = k < providers.length, j = up ? k : k - providers.length;
          const on = up ? sets[active].from.includes(providers[j]) : j === active, r = on ? 5.5 : 2.6;
          out.x = at(j, up ? providers.length : sets.length, box.w) + jx[i] * r;
          out.y = (up ? top : bottom) + jy[i] * r;
          out.a = on ? 1 : .6; out.hi = on ? 1 : 0; out.r = 1.2;
          return;
        }
        const l = links[i % links.length], on = l.to === active, t = (along[i] + now / (on ? 5200 : 26000)) % 1, u = 1 - t;
        const a = at(l.from, providers.length, box.w), b = at(l.to, sets.length, box.w);
        out.x = u * u * u * a + 3 * u * u * t * a + 3 * u * t * t * b + t * t * t * b + jx[i] * (on ? 1.3 : .7);
        out.y = top + (bottom - top) * (3 * u * u * t * .42 + 3 * u * t * t * .58 + t * t * t);
        out.a = on ? 1 : .2 + .34 * Math.abs(t - .5) * 2; out.hi = on ? 1 : 0; out.r = on ? 1.9 : 1.15;
      }
    };
  }

  function curveScene(n, curve) {
    const days = curve.history.filter(d => TENORS.every(t => Number.isFinite(d.values?.[t])));
    if (days.length < 10) return null;
    const values = days.flatMap(d => TENORS.map(t => d.values[t])), low = Math.min(...values), high = Math.max(...values);
    const per = Math.floor(n / (days.length + 3)), last = days.length - 1, rnd = random(5), jitter = Float32Array.from({ length: n }, () => rnd() - .5);
    const project = (step, row, y, turn) => {
      const c = Math.cos(turn), s = Math.sin(turn), x = (step - .5) * 1.5, z = (.5 - row / last) * 1.5, rx = x * c + z * s, rz = -x * s + z * c, near = 2.9 / (2.9 + rz);
      return [rx * near, (-y * .72 + rz * .3) * near, near];
    };
    // Measure the surface over its whole swing, so no edge is ever cut off.
    let left = 9, right = -9, top = 9, bottom = -9;
    for (const turn of [-.66, -.5, -.34]) for (let row = 0; row <= last; row++) TENORS.forEach((t, k) => {
      const [px, py] = project(k / (TENORS.length - 1), row, (days[row].values[t] - low) / (high - low) - .5, turn);
      left = Math.min(left, px); right = Math.max(right, px); top = Math.min(top, py); bottom = Math.max(bottom, py);
    });
    return {
      first: days[0].date, latest: days[last].date,
      place(i, now, box, out) {
        // The newest day gets three extra passes, so it reads as one bright line.
        const row = Math.min(last, Math.floor(i / per)), extra = i >= per * last, step = extra ? (i - per * last) / (n - per * last) : (i % per) / per;
        const f = step * (TENORS.length - 1), k = Math.min(TENORS.length - 2, Math.floor(f)), day = days[row].values;
        const y = (mix(day[TENORS[k]], day[TENORS[k + 1]], f - k) - low) / (high - low) - .5;
        const [px, py, near] = project(step, row, y, -.5 + Math.sin(now / 5200) * .16);
        const size = Math.min((box.w - 12) / (right - left), (box.h - 28) / (bottom - top));
        out.x = box.w / 2 + (px - (left + right) / 2) * size + jitter[i] * 1.1;
        out.y = box.h / 2 + (py - (top + bottom) / 2) * size + jitter[(i * 7) % n] * 1.1;
        out.a = extra ? 1 : (.16 + .5 * row / last) * Math.min(1.15, near); out.hi = extra ? 1 : 0; out.r = extra ? 1.9 : 1.2;
      }
    };
  }

  function start(catalog, { json, link }) {
    const figure = document.querySelector('#field'), canvas = figure?.querySelector('canvas');
    const pen = figure && window.matchMedia && canvas.getContext?.('2d');
    if (!pen) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const tabs = figure.querySelector('.scenes'), pause = figure.querySelector('.pause'), note = figure.querySelector('figcaption');
    const n = innerWidth < 760 ? 4200 : 8200, box = { w: 0, h: 0 };
    const x = new Float32Array(n), y = new Float32Array(n), a = new Float32Array(n), fromX = new Float32Array(n), fromY = new Float32Array(n), fromA = new Float32Array(n);
    const wait = Float32Array.from({ length: n }, random(3)), out = { x: 0, y: 0, a: 0, hi: 0, r: 1 };
    const sources = sourceScene(n, catalog);
    const scenes = [
      { id: 'mark', name: 'FYNX Data', scene: markScene(n), say: () => [catalog.datasets.length + ' datasets from ' + catalog.sources.length + ' registered providers', '/catalog'] },
      { id: 'sources', name: 'Source map', scene: sources, say: () => { const d = sources.sets[sources.active]; return [d.name + ', from ' + d.from.join(' and '), link(d)]; } }
    ];
    let now = 0, current = 0, changed = still.matches ? -MORPH * 2 : 0, elapsed = 0, before = 0, frame = 0, visible = true, paused = still.matches, turn = 0;

    function caption() {
      const [text, href] = scenes[current].say(), a = document.createElement('a');
      a.href = href; a.textContent = text;
      note.replaceChildren(a);
    }
    function buttons() {
      tabs.replaceChildren(...scenes.map((s, i) => {
        const b = document.createElement('button'), bar = document.createElement('i');
        b.type = 'button'; b.append(bar, s.name);
        b.setAttribute('aria-pressed', String(i === current));
        b.addEventListener('click', () => { hold(true); show(i); });
        return b;
      }));
      progress();
    }
    function progress() {
      [...tabs.children].forEach((b, i) => { b.firstChild.style.setProperty('--done', i === current ? (paused ? 1 : Math.min(1, elapsed / HOLD)) : 0); });
    }
    function show(i) {
      fromX.set(x); fromY.set(y); fromA.set(a);
      current = i; elapsed = 0; changed = now;
      if (scenes[i].id === 'sources') sources.active = (turn++ * 9) % sources.sets.length;
      [...tabs.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
      caption(); progress();
      if (still.matches) { changed = -MORPH * 2; draw(); }
      wake();
    }
    function hold(on) {
      paused = on;
      pause.setAttribute('aria-pressed', String(on));
      pause.setAttribute('aria-label', on ? 'Play animation' : 'Pause animation');
      progress();
    }
    function draw() {
      pen.clearRect(0, 0, box.w, box.h);
      const s = scenes[current].scene, moving = now - changed < MORPH * 1.6;
      let shade = -1, tone = -1;
      for (let i = 0; i < n; i++) {
        s.place(i, now, box, out);
        if (moving) {
          const t = ease(Math.max(0, Math.min(1, (now - changed - wait[i] * MORPH * .5) / MORPH)));
          out.x = mix(fromX[i], out.x, t); out.y = mix(fromY[i], out.y, t); out.a = mix(fromA[i], out.a, t);
          if (t < .6) out.hi = 0;
        }
        x[i] = out.x; y[i] = out.y; a[i] = out.a;
        if (out.hi !== tone) { tone = out.hi; pen.fillStyle = tone ? MINT : '#fff'; }
        const level = Math.round(out.a * 12) / 12;
        if (level !== shade) { shade = level; pen.globalAlpha = Math.max(0, Math.min(1, level)); }
        pen.fillRect(out.x - out.r / 2, out.y - out.r / 2, out.r, out.r);
      }
    }
    function run(stamp) {
      frame = 0;
      const step = Math.min(50, stamp - (before || stamp));
      before = stamp;
      const settling = now - changed < MORPH * 1.6;
      if (!paused || settling) now += step;
      if (!paused) {
        elapsed += step;
        if (elapsed > HOLD) show((current + 1) % scenes.length);
        progress();
      }
      draw();
      if (visible && !document.hidden && (!paused || settling)) wake(); else before = 0;
    }
    function wake() { if (!frame && !still.matches) frame = requestAnimationFrame(run); }
    function size() {
      const r = canvas.getBoundingClientRect(), scale = Math.min(window.devicePixelRatio || 1, 2);
      if (!r.width || (r.width === box.w && r.height === box.h)) return;
      // The first picture gathers out of loose points.
      if (!box.w) for (let i = 0; i < n; i++) { fromX[i] = wait[(i * 5) % n] * r.width; fromY[i] = wait[(i * 11) % n] * r.height; fromA[i] = .15; }
      box.w = r.width; box.h = r.height;
      canvas.width = Math.round(r.width * scale); canvas.height = Math.round(r.height * scale);
      pen.setTransform(scale, 0, 0, scale, 0, 0);
      draw();
    }
    // On the source map, a pointer or a tap picks the nearest dataset.
    function pick(e) {
      if (scenes[current].id !== 'sources') return;
      const i = sources.nearest(e.clientX - canvas.getBoundingClientRect().left, box.w);
      if (i !== sources.active) { sources.active = i; caption(); if (!frame) draw(); }
      if (e.type === 'click') hold(true);
    }

    figure.hidden = false;
    hold(paused);
    pause.hidden = still.matches;
    buttons(); caption(); size();
    pause.addEventListener('click', () => { hold(!paused); wake(); });
    canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') pick(e); });
    canvas.addEventListener('click', pick);
    new ResizeObserver(() => requestAnimationFrame(size)).observe(canvas);
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); }).observe(figure);
    document.addEventListener('visibilitychange', wake);
    wake();

    json('https://raw.githubusercontent.com/elhamamini1/FYNX-web/macro-data/desk.json').then(desk => {
      const scene = curveScene(n, desk.curves.US);
      if (!scene) return;
      const day = d => new Date(d + 'T12:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      scenes.push({ id: 'curve', name: 'Treasury curve', scene, say: () => ['U.S. Treasury yields by maturity, ' + day(scene.first) + ' to ' + day(scene.latest), '/datasets/yield-curve'] });
      buttons();
    }).catch(() => { /* The first two pictures do not need this feed. */ });
  }
  window.FynxField = { start };
})();
