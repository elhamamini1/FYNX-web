// FYNX Data site. Renders from /data/catalog.json and /data/feeds.json, which are generated
// from the FYNX Data registry (scripts/build-data-site.cjs). No numbers are hard-coded.
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => /^https:\/\//.test(u || '') ? u : null;
  const page = document.body.dataset.page;
  const params = new URLSearchParams(location.search);
  const catalogLink = text => '/catalog?q=' + encodeURIComponent(text);
  function remember(filters) {
    const url = new URL(location.href);
    url.search = '';
    for (const [key, value] of Object.entries(filters)) if (value && value !== 'all') url.searchParams.set(key, value);
    if (url.href !== location.href) history.replaceState(null, '', url);
  }
  // Phone navigation. Without this script the links stay visible.
  const menu = $('.top .menu-toggle'), nav = $('#data-nav');
  if (menu && nav) {
    const toggle = open => {
      nav.classList.toggle('open', open);
      menu.setAttribute('aria-expanded', String(open));
      menu.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    };
    menu.hidden = false;
    document.body.classList.add('has-menu');
    menu.addEventListener('click', () => toggle(!nav.classList.contains('open')));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { toggle(false); menu.focus(); } });
    document.addEventListener('pointerdown', e => { if (!e.target.closest('.top')) toggle(false); });
  }

  // The first screen draws the catalog itself: providers along the top, datasets along the bottom,
  // and one line for every published source relationship. Nothing here is decorative data.
  function trace(c) {
    const figure = $('#trace'), canvas = figure?.querySelector('canvas');
    const pen = figure && window.matchMedia && canvas.getContext?.('2d');
    if (!pen) return;
    const own = 'FYNX calculation or schedule';
    const names = new Map(c.sources.map(s => [s.id, s.name]));
    const sets = c.datasets.map(d => ({name: d.name, from: d.sources.length ? d.sources.map(id => names.get(id)).filter(Boolean) : [own]}));
    const middle = new Map();
    sets.forEach((d, i) => d.from.forEach(n => middle.set(n, [...(middle.get(n) || []), i])));
    // Order providers by the datasets they feed, so lines cross as little as possible.
    const providers = [...middle].map(([name, at]) => [name, at.reduce((x, y) => x + y, 0) / at.length]).sort((x, y) => x[1] - y[1]).map(x => x[0]);
    const links = sets.flatMap((d, to) => d.from.map(n => ({to, from: providers.indexOf(n)})));
    const fromLabel = $('#trace-from'), toLabel = $('#trace-to');
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let width = 0, height = 0, active = 0, changed = 0, visible = true, frame = 0, held = false;
    const edge = 6, top = 34, bottom = 40;
    const x = (i, n) => edge + (width - edge * 2) * (n > 1 ? i / (n - 1) : .5);
    const point = (l, t) => {
      const a = x(l.from, providers.length), b = x(l.to, sets.length), u = 1 - t, h = height - top - bottom;
      return [u * u * u * a + 3 * u * u * t * a + 3 * u * t * t * b + t * t * t * b, top + h * (3 * u * u * t * .42 + 3 * u * t * t * .58 + t * t * t)];
    };
    function label(node, text, at) {
      node.textContent = text;
      node.style.left = Math.max(0, Math.min(at - node.offsetWidth / 2, width - node.offsetWidth)) + 'px';
    }
    function choose(i, now = performance.now()) {
      active = i;
      changed = now;
      const d = sets[i], first = Math.min(...d.from.map(n => providers.indexOf(n))), last = Math.max(...d.from.map(n => providers.indexOf(n)));
      label(fromLabel, d.from.join(', '), (x(first, providers.length) + x(last, providers.length)) / 2);
      label(toLabel, d.name, x(i, sets.length));
      toLabel.href = catalogLink(d.name);
    }
    function draw(now) {
      pen.clearRect(0, 0, width, height);
      const grown = still.matches ? 1 : Math.min(1, (now - changed) / 700);
      const step = width < 600 ? 6 : 7;
      links.forEach((l, k) => {
        const on = l.to === active, length = Math.hypot(x(l.from, providers.length) - x(l.to, sets.length), height), count = Math.round(length / step);
        const drift = still.matches ? 0 : (now / (on ? 1400 : 5200) + k * .37) % 1;
        pen.fillStyle = on ? '#8fe8c2' : '#fff';
        for (let i = 0; i < count; i++) {
          const t = (i + drift) / count;
          if (on && t > grown) break;
          pen.globalAlpha = on ? 1 : .24 + .3 * Math.abs(t - .5) * 2;
          const [px, py] = point(l, t), r = on ? 2.2 : 1.1;
          pen.fillRect(px - r / 2, py - r / 2, r, r);
        }
      });
      const node = (at, y, on) => {
        pen.globalAlpha = on ? 1 : .5;
        pen.fillStyle = on ? '#8fe8c2' : '#fff';
        pen.beginPath(); pen.arc(at, y, on ? 4 : 2, 0, 7); pen.fill();
      };
      providers.forEach((n, i) => node(x(i, providers.length), top - 4, sets[active].from.includes(n)));
      sets.forEach((_, i) => node(x(i, sets.length), height - bottom + 4, i === active));
    }
    function run(now) {
      frame = 0;
      if (!held && now - changed > 3600) choose((active + 1) % sets.length, now);
      draw(now);
      if (visible && !still.matches && !document.hidden) frame = requestAnimationFrame(run);
    }
    const start = () => { if (!frame) frame = requestAnimationFrame(run); };
    function size() {
      const box = canvas.getBoundingClientRect(), scale = Math.min(window.devicePixelRatio || 1, 2);
      width = box.width; height = box.height;
      canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
      pen.setTransform(scale, 0, 0, scale, 0, 0);
      choose(active, changed);
      draw(performance.now());
    }
    const nearest = e => {
      const at = (e.clientX - canvas.getBoundingClientRect().left - edge) / (width - edge * 2);
      const i = Math.max(0, Math.min(sets.length - 1, Math.round(at * (sets.length - 1))));
      if (i !== active) { choose(i); if (still.matches) draw(performance.now()); }
    };
    figure.hidden = false;
    size();
    figure.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !e.target.closest('a')) { held = true; nearest(e); } });
    figure.addEventListener('pointerleave', () => { held = false; });
    canvas.addEventListener('click', nearest);
    toLabel.addEventListener('focus', () => { held = true; });
    toLabel.addEventListener('blur', () => { held = false; });
    new ResizeObserver(size).observe(figure);
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) start(); }).observe(figure);
    document.addEventListener('visibilitychange', start);
    start();
  }

  // Suggestions on the overview link straight to a dataset or provider.
  function lookup(c) {
    const field = $('#lookup'), panel = $('#matches'), form = field?.form;
    if (!field || !panel) return;
    const find = text => {
      const want = text.toLowerCase().split(/\s+/).filter(Boolean);
      const has = value => want.every(w => value.toLowerCase().includes(w));
      const rank = name => name.toLowerCase().startsWith(want[0]) ? 0 : 1;
      const pick = (rows, by, make, n) => rows.filter(r => has(by(r))).sort((a, b) => rank(a.name) - rank(b.name)).slice(0, n).map(make);
      return [
        ...pick(c.datasets, d => [d.name, d.id, d.description, ...(d.operations || []).map(o => o.route)].join(' '), d => ({name: d.name, note: STATUS[access(d)].label + ', ' + d.frequency.toLowerCase(), href: catalogLink(d.name)}), 5),
        ...pick(c.sources, s => [s.name, s.provider, s.id].join(' '), s => ({name: s.name, note: 'Provider, ' + LICENSE[s.license].label.toLowerCase() + ' license', href: '/sources?provider=' + encodeURIComponent(s.id)}), 3)
      ];
    };
    const close = () => { panel.hidden = true; field.setAttribute('aria-expanded', 'false'); };
    function paint() {
      const text = field.value.trim();
      if (!text) return close();
      const rows = find(text);
      panel.innerHTML = rows.map(r => `<a href="${esc(r.href)}"><b>${esc(r.name)}</b><small>${esc(r.note)}</small></a>`).join('') + `<a class="all" href="${esc(catalogLink(text))}">Search the catalog for “${esc(text)}”</a>`;
      panel.hidden = false;
      field.setAttribute('aria-expanded', 'true');
    }
    field.addEventListener('input', paint);
    field.addEventListener('focus', paint);
    // Keep the field focused while a suggestion is tapped, so the list cannot close first.
    panel.addEventListener('mousedown', e => e.preventDefault());
    document.addEventListener('pointerdown', e => { if (!form.contains(e.target)) close(); });
    form.addEventListener('keydown', e => {
      if (e.key === 'Escape') { close(); field.focus(); return; }
      if (panel.hidden || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
      const items = [...panel.querySelectorAll('a')], at = items.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
      e.preventDefault();
      if (at < 0) field.focus(); else items[Math.min(at, items.length - 1)].focus();
    });
    form.addEventListener('submit', e => {
      // A complete dataset name opens its entry; a complete provider name opens its terms.
      const text = field.value.trim().toLowerCase(), source = c.sources.find(s => s.name.toLowerCase() === text);
      if (source) { e.preventDefault(); location.href = '/sources?provider=' + encodeURIComponent(source.id); }
    });
  }

  const STATUS = {
    available: { label: 'API routes', cls: 'b-ok' },
    standard: { label: 'API routes', cls: 'b-ok' },
    preview: { label: 'API preview', cls: 'b-warn' },
    internal: { label: 'Inside FYNX products', cls: '' },
    planned: { label: 'Planned', cls: 'b-plain' }
  };
  const mainSite = 'https://www.fynxfinanceworld.com';
  const access = d => d.operations?.some(op => op.preview) ? 'preview' : d.status === 'available' ? 'standard' : d.status;
  function detail(d, query='') {
    const routes = d.operations || [];
    if (!routes.length) return '';
    const link = (op, label) => `<a class="detailslink" href="${mainSite}/api/?endpoint=${encodeURIComponent(op.route)}#request-builder">${esc(label)} →</a>`;
    if (routes.length === 1) return link(routes[0], 'Build request');
    const match = query && routes.filter(op => op.route.includes(query));
    if (match && match.length === 1) return link(match[0], match[0].route);
    return `<details class="routes"><summary>${routes.length} API examples</summary>${routes.map(op=>link(op,op.route)).join('')}</details>`;
  }
  const LICENSE = {
    open: { label: 'Open', cls: 'b-ok', text: 'Check the original source for attribution and reuse requirements.' },
    conditional: { label: 'Conditional', cls: 'b-ok', text: 'The provider limits reuse. Review its terms for the intended channel and audience.' },
    display: { label: 'Display only', cls: 'b-warn', text: 'Shown inside FYNX products with attribution. Never redistributed.' },
    restricted: { label: 'Restricted', cls: 'b-bad', text: 'No commercial license on current terms. Blocked from every external channel and scheduled for replacement.' },
    review: { label: 'In review', cls: 'b-warn', text: 'Terms not yet confirmed. Blocked externally until reviewed.' },
    private: { label: 'Customer private', cls: '', text: 'A customer\'s own account data. Returned only to that customer.' }
  };
  const CHANNEL_LABEL = { internal: 'FYNX products', api: 'Developer API', mcp: 'MCP', download: 'Downloads' };
  const badge = (text, cls = '') => `<span class="badge ${cls}">${esc(text)}</span>`;

  async function json(url) { const r = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); }
  const ago = ms => {
    const minutes = Math.floor(ms / 60000);
    if (minutes < 1) return 'just now';
    if (minutes < 60) return minutes + ' min ago';
    if (minutes < 2880) return Math.floor(minutes / 60) + ' h ago';
    return Math.floor(minutes / 1440) + ' days ago';
  };
  const fmtDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

  function chips(el, items, onChange, selected) {
    el.innerHTML = items.map((it, i) => `<button type="button" class="chip" data-v="${esc(it.id)}" aria-pressed="${selected ? it.id === selected : i === 0}">${esc(it.name)}</button>`).join('');
    el.addEventListener('click', e => {
      const b = e.target.closest('.chip'); if (!b) return;
      el.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(c === b)));
      onChange(b.dataset.v);
    });
  }

  // ---- Overview ----------------------------------------------------------------------
  async function overview() {
    const c = await json('/data/catalog.json?v=funds-1');
    const available = c.datasets.filter(d => d.status === 'available');
    const preview = available.filter(d=>access(d)==='preview').length;
    trace(c);
    lookup(c);
    $('#stats').innerHTML = [
      [c.datasets.length, 'Datasets in the catalog'],
      [available.length-preview, 'API datasets'],
      [c.sources.length, 'Registered providers'],
      [preview, 'Dataset previews']
    ].map(([n, l]) => `<div class="stat"><div class="n">${esc(n)}</div><div class="l">${esc(l)}</div></div>`).join('');
    $('#verified').textContent = fmtDate(c.verified);
    $('#available').innerHTML = ['market-hours','filings','options-analytics','fx-reference-rates'].map(id=>available.find(d=>d.id===id)).filter(Boolean).map(d => `
      <div class="row"><div><h3><a href="${esc(catalogLink(d.name))}">${esc(d.name)}</a></h3><div class="desc">${esc(d.description)}</div></div>
      <div class="meta">${esc(d.frequency)}</div><div class="badges">${badge(STATUS[access(d)].label, STATUS[access(d)].cls)}${detail(d)}</div></div>`).join('');
  }

  // ---- Catalog -----------------------------------------------------------------------
  async function catalogPage() {
    const c = await json('/data/catalog.json?v=funds-1');
    const field = $('#q'), select = $('#status');
    const selected = new Set((params.get('compare') || '').split(',').filter(id=>c.datasets.some(d=>d.id===id)).slice(0,4));
    let cat = c.categories.some(x => x.id === params.get('category')) ? params.get('category') : 'all';
    let status = Object.hasOwn(STATUS,params.get('status')) ? params.get('status') : 'all';
    field.value = params.get('q') || ''; select.value = status;
    let q = field.value.trim().toLowerCase();
    chips($('#cats'), [{ id: 'all', name: 'All' }, ...c.categories], v => { cat = v; draw(); }, cat);
    $('#status').addEventListener('change', e => { status = e.target.value; draw(); });
    $('#q').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); draw(); });
    const names = Object.fromEntries(c.categories.map(x => [x.id, x.name]));
    const src = Object.fromEntries(c.sources.map(s => [s.id, s.name]));
    function draw() {
      remember({q:field.value.trim(),category:cat,status,compare:[...selected].join(',')});
      compare();
      const rows = c.datasets.filter(d => (cat === 'all' || d.category === cat) && (status === 'all' || d.status === status || access(d) === status) &&
        (!q || [d.name, d.id, d.api, ...(d.operations || []).map(op=>op.route), d.description, names[d.category], ...d.sources.map(s => src[s])].join(' ').toLowerCase().includes(q)));
      $('#count').textContent = rows.length + (rows.length === 1 ? ' dataset' : ' datasets');
      $('#list').innerHTML = rows.length ? rows.map(d => {
        const st = STATUS[access(d)];
        const from = d.sources.length ? 'From ' + d.sources.map(id => `<a href="/sources?provider=${encodeURIComponent(id)}">${esc(src[id])}</a>`).join(', ') : 'FYNX calculation or schedule';
        return `<div class="row"><div><h3>${esc(d.name)}</h3><div class="desc">${esc(d.description)}</div><div class="meta">${from}</div></div>
          <div class="meta">${esc(names[d.category])}<br>${esc(d.frequency)}</div>
          <div class="badges">${badge(st.label, st.cls)}${d.api ? `<code>${esc(d.api)}</code>${detail(d,q)}` : ''}<button class="compare-btn" data-pick="${esc(d.id)}" type="button" aria-label="Compare ${esc(d.name)}" aria-pressed="${selected.has(d.id)}" ${selected.size>=4&&!selected.has(d.id)?'disabled':''}>${selected.has(d.id)?'✓ Selected':'+ Compare'}</button></div></div>`;
      }).join('') : '<div class="empty">No datasets match. <a href="/catalog">Clear filters</a></div>';
    }
    const box = $('#selection');
    const review = document.createElement('a');
    review.href = '#selection';
    review.className = 'review-selection';
    review.hidden = true;
    box.after(review);
    const observer = window.IntersectionObserver && new IntersectionObserver(([entry])=>{
      review.hidden = !selected.size || entry.isIntersecting || entry.boundingClientRect.bottom > 0;
    });
    function compare() {
      const entries = c.datasets.filter(d=>selected.has(d.id));
      if (!entries.length) observer?.disconnect();
      else if (box.hidden) observer?.observe(box);
      box.hidden = !entries.length;
      review.textContent = 'Review selection ('+entries.length+'/4) ↑';
      if (!entries.length) review.hidden = true;
      if (!entries.length) { box.replaceChildren(); return; }
      const href = mainSite+'/enterprise/?datasets='+encodeURIComponent([...selected].join(','))+'#capacity';
      box.innerHTML = `<div class="compare-head"><h2>Coverage comparison · ${entries.length}/4</h2><button type="button" data-clear>Clear all</button></div>
        <div class="compare-grid">${entries.map(d=>{
          const providers = d.sources.map(id=>c.sources.find(s=>s.id===id)).filter(Boolean);
          const scopes=[...new Set((d.operations||[]).map(op=>op.scope))];
          return `<article><h3>${esc(d.name)}</h3>
            <p>${esc(STATUS[access(d)].label)} · ${esc(d.frequency)}</p>
            <p>${providers.map(s=>`<a href="/sources?provider=${encodeURIComponent(s.id)}">${esc(s.name)} · ${esc(LICENSE[s.license].label)}</a>`).join('<br>') || 'FYNX calculation or schedule'}</p>
            ${scopes.length ? '<code>'+esc(scopes.join(', '))+'</code>' : '<strong>No public API</strong>'}
            <div>${detail(d,q)}</div><button type="button" data-pick="${esc(d.id)}" aria-label="Remove ${esc(d.name)}">Remove</button></article>`;
        }).join('')}</div>
        <div class="compare-footer"><a class="btn primary" href="${esc(href)}">Plan team access →</a><button class="btn" type="button" data-export>Download metadata</button><button class="btn" type="button" data-share>Copy comparison link</button></div>
        <small>Metadata only. Review individual terms before using or distributing data.</small>`;
    }
    function change(id) {
      if (selected.has(id)) selected.delete(id);
      else if (selected.size<4) selected.add(id);
      draw();
      const target = Array.from($('#list').querySelectorAll('[data-pick]')).find(b=>b.dataset.pick===id);
      if (target) target.focus({preventScroll:true});
    }
    $('#list').addEventListener('click', e=>{
      const id = e.target.closest('[data-pick]')?.dataset.pick;
      if(id) change(id);
    });
    box.addEventListener('click', async e=>{
      const b=e.target.closest('button');
      if (!b) return;
      if (b.dataset.pick) change(b.dataset.pick);
      if (b.hasAttribute('data-clear')) { selected.clear(); draw(); field.focus(); }
      if (b.hasAttribute('data-share')) {
        try { await navigator.clipboard.writeText(location.href); b.textContent='Link copied'; }
        catch { b.textContent='Copy the address from your browser'; }
      }
      if (b.hasAttribute('data-export')) {
        const datasets = c.datasets.filter(d=>selected.has(d.id));
        const sources = c.sources.filter(s=>datasets.some(d=>d.sources.includes(s.id)));
        const blob = new Blob([JSON.stringify({verified:c.verified,datasets,sources},null,2)],{type:'application/json'});
        const a = document.createElement('a');
        a.href=URL.createObjectURL(blob);a.download='fynx-coverage.json';a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),5000);
      }
    });

    draw();
  }

  // ---- Sources and licensing -----------------------------------------------------------
  async function sourcesPage() {
    const c = await json('/data/catalog.json?v=funds-1');
    $('#verified').textContent = fmtDate(c.verified);
    const counts = {};
    c.sources.forEach(s => { counts[s.license] = (counts[s.license] || 0) + 1; });
    $('#legend').innerHTML = Object.entries(LICENSE).map(([k, v]) => `<div>${badge(v.label + ' · ' + (counts[k] || 0), v.cls)}<span class="muted">${esc(v.text)}</span></div>`).join('');
    const selected = c.sources.find(s=>s.id === params.get('provider'));
    let cls = Object.hasOwn(LICENSE,params.get('license')) ? params.get('license') : 'all';
    $('#q').value = selected?.name || params.get('q') || '';
    let q = $('#q').value.trim().toLowerCase();
    chips($('#classes'), [{ id: 'all', name: 'All' }, ...Object.entries(LICENSE).map(([id, v]) => ({ id, name: v.label }))], v => { cls = v; draw(); }, cls);
    $('#q').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); draw(); });
    function draw() {
      const exact = selected && q === selected.name.toLowerCase();
      remember({provider:exact ? selected.id : '',q:exact ? '' : $('#q').value.trim(),license:cls});
      const rows = c.sources.filter(s => (cls === 'all' || s.license === cls) && (exact ? s.id === selected.id : !q || [s.name, s.provider, s.category].join(' ').toLowerCase().includes(q)));
      $('#count').textContent = rows.length + (rows.length === 1 ? ' provider' : ' providers');
      $('#list').innerHTML = rows.length ? rows.map(s => {
        const l = LICENSE[s.license];
        const channels = Object.entries(CHANNEL_LABEL).map(([k, label]) => badge(label + (s.channels[k] ? ' · Allowed' : ' · Blocked'), s.channels[k] ? 'b-ok' : 'b-plain')).join('');
        const terms = safeUrl(s.terms);
        return `<details class="src" ${exact ? 'open' : ''}><summary><div><h3>${esc(s.name)}</h3><div class="meta">${esc(s.provider)}</div></div>
          <div class="meta">${esc(s.category.charAt(0).toUpperCase() + s.category.slice(1).replace(/-/g, ' '))}</div><div class="badges">${badge(l.label, l.cls)}</div></summary>
          <div class="body"><p class="muted" style="margin:0">${esc(s.summary)}</p><dl>
            <dt>Allowed channels</dt><dd class="channels">${channels}</dd>
            ${s.attribution ? `<dt>Attribution</dt><dd>${esc(s.attribution)}</dd>` : ''}
            ${terms ? `<dt>Terms</dt><dd><a href="${esc(terms)}" rel="noopener" target="_blank">${esc(new URL(terms).hostname)}</a></dd>` : ''}
            ${s.replacement ? `<dt>Replacement plan</dt><dd>${esc(s.replacement)}</dd>` : ''}
          </dl></div></details>`;
      }).join('') : '<div class="empty">No providers match. <a href="/sources">Clear filters</a></div>';
    }
    draw();
  }

  // ---- Status ----------------------------------------------------------------------------
  async function statusPage() {
    $('#list').textContent = 'Checking publication times…';
    $('#overall').textContent = ''; $('#stats').replaceChildren(); $('#checked').textContent = '—';
    const f = await json('/data/feeds.json?v=20261220-2');
    // Use the small server summary. If it is unavailable, read the public snapshots.
    let checkedAt = Date.now(), snapshot = null;
    try {
      const response = await json('https://us-central1-fynx-c7a28.cloudfunctions.net/fynxDataStatus?site=' + encodeURIComponent(location.hostname));
      const stamp = Date.parse(response.checkedAt);
      if (Number.isFinite(stamp) && Math.abs(Date.now() - stamp) < 600000 && Array.isArray(response.feeds)) {
        snapshot = new Map(response.feeds.map(feed => [feed.id, feed]));
        checkedAt = stamp;
      }
    } catch { /* Static hosting also works without the status service. */ }
    const now = Date.now();
    const results = await Promise.all(f.feeds.map(async feed => {
      try {
        const result = snapshot?.get(feed.id);
        if (result?.state === 'unreachable') return { ...feed, state: 'unreachable' };
        const source = result || await json(feed.url);
        const t = Date.parse(result ? result.updatedAt : source[feed.field]);
        const stale = result ? result.state === 'stale' : source.stale === true;
        if (!Number.isFinite(t) || t > now + 300000) return { ...feed, state: 'unknown' };
        const age = Math.max(0, now - t);
        return { ...feed, updated: new Date(t).toLocaleString(), age, state: stale ? 'stale' : age <= feed.maxAgeMs ? 'fresh' : age <= feed.maxAgeMs * 4 ? 'late' : 'stale' };
      } catch { return { ...feed, state: 'unreachable' }; }
    }));
    const n = s => results.filter(r => r.state === s).length;
    const bad = n('stale') + n('unreachable') + n('unknown');
    $('#overall').innerHTML = bad ? badge(bad + (bad === 1 ? ' feed needs attention' : ' feeds need attention'), 'b-bad') : n('late') ? badge('Some feeds are running late', 'b-warn') : badge('All feeds on schedule', 'b-ok');
    $('#checked').textContent = new Date(checkedAt).toLocaleString();
    $('#stats').innerHTML = [[n('fresh'), 'On schedule'], [n('late'), 'Running late'], [n('stale'), 'Stale'], [n('unreachable') + n('unknown'), 'Unverified']]
      .map(([v, l]) => `<div class="stat"><div class="n">${v}</div><div class="l">${l}</div></div>`).join('');
    const label = { fresh: ['On schedule', 'b-ok'], late: ['Late', 'b-warn'], stale: ['Stale', 'b-bad'], unreachable: ['Unreachable', 'b-bad'], unknown: ['No timestamp', 'b-bad'] };
    const order = { stale: 0, unreachable: 0, unknown: 0, late: 1, fresh: 2 };
    $('#list').innerHTML = results.sort((a, b) => order[a.state] - order[b.state]).map(r => `
      <div class="row"><div><h3>${esc(r.name)}</h3><div class="desc">Used by ${esc(r.products.join(', '))}</div></div>
      <div class="meta">${r.every === 'nightly' ? 'Nightly' : 'Every ' + esc(r.every)}<br>${r.age !== undefined ? 'Updated ' + esc(ago(r.age)) + '<br>' + esc(r.updated) : '—'}</div>
      <div class="badges">${badge(...label[r.state])}</div></div>`).join('');
  }

  const run = { overview, catalog: catalogPage, sources: sourcesPage, status: statusPage }[page];
  async function load() {
    const retry = $('#recheck');
    if (retry) retry.disabled = true;
    try { await run(); }
    catch {
      const el = $('#list') || $('#stats');
      if (el) el.innerHTML = '<div role="alert" class="empty">Unable to load the data. <a href="">Try again</a></div>';
    } finally { if (retry) retry.disabled = false; }
  }
  if (run) load();
  $('#recheck')?.addEventListener('click', load);
  for (const block of document.querySelectorAll('.docs pre')) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'btn copy-action';
    button.textContent = 'Copy example';
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(block.textContent);
        button.textContent = 'Copied';
      } catch {
        const range = document.createRange(); range.selectNodeContents(block);
        const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
        button.textContent = 'Example selected. Use Copy.';
      }
      setTimeout(() => {button.textContent = 'Copy example';},2400);
    });
    block.after(button);
  }
})();
