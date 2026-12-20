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
  function terrain() {
    // Draw a decorative wire surface once, without tracking or animation.
    const canvas = $('#terrain');
    if (!canvas) return;
    const bell = (x, y, mx, my, sx, sy) => Math.exp(-(((x - mx) / sx) ** 2 + ((y - my) / sy) ** 2));
    function point(x,y) {
      const z = 235 * bell(x,y,.63,.36,.19,.32) + 144 * bell(x,y,.25,.66,.21,.27)
        + 95 * bell(x,y,.95,.75,.18,.25) + 25 * Math.sin(x*10 + y*4);
      return [(x*625 + y*138 - 45).toFixed(1), (262 + y*153 - x*58 - z).toFixed(1)].join(',');
    }
    let drawing = `<defs>
      <linearGradient id="thread"><stop stop-color="#7baaf9"/><stop offset=".44" stop-color="#1154d8"/><stop offset=".77" stop-color="#173fbf"/><stop offset="1" stop-color="#309eda"/></linearGradient>
      <pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#b0c9ec"/></pattern>
      <radialGradient id="fade"><stop offset=".52" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient>
      <mask id="mask" x="-30%" y="-30%" width="160%" height="160%"><ellipse cx="350" cy="235" rx="435" ry="286" fill="url(#fade)"/></mask>
    </defs><g mask="url(#mask)"><rect x="-70" y="-45" width="880" height="565" fill="url(#dots)"/>`;
    for (let i=0; i<=82; i++) {
      const points = Array.from({length:103},(_,j)=>point((j-4)/94,i/82));
      drawing += `<polyline points="${points.join(' ')}" stroke="url(#thread)" stroke-width="${i%6===0?1.45:.86}" stroke-opacity="${.44 + i/210}" fill="none"/>`;
    }
    for (let j=0; j<=49; j++) {
      const points = Array.from({length:64},(_,i)=>point(j/49,i/63));
      drawing += `<polyline points="${points.join(' ')}" stroke="#205ad0" stroke-opacity=".33" stroke-width=".7" fill="none"/>`;
    }
    canvas.innerHTML = drawing + '</g>';
  }
  terrain();

  const STATUS = {
    available: { label: 'Available via API', cls: 'b-ok' },
    internal: { label: 'Inside FYNX products', cls: '' },
    planned: { label: 'Planned', cls: 'b-plain' }
  };
  const LICENSE = {
    open: { label: 'Open', cls: 'b-ok', text: 'Public domain or open license. May be redistributed with attribution.' },
    conditional: { label: 'Conditional', cls: 'b-ok', text: 'Redistributed only under the conditions the provider sets, which FYNX Data enforces.' },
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
    const c = await json('/data/catalog.json');
    const available = c.datasets.filter(d => d.status === 'available');
    $('#stats').innerHTML = [
      [c.datasets.length, 'Datasets in the catalog'],
      [available.length, 'API datasets'],
      [c.sources.length, 'Registered providers'],
      [c.categories.length, 'Data categories']
    ].map(([n, l]) => `<div class="card stat"><div class="n">${esc(n)}</div><div class="l">${esc(l)}</div></div>`).join('');
    $('#verified').textContent = fmtDate(c.verified);
    const icons = ['M3 19V5m0 14h18M6 14l5-6 4 3 6-7','M4 20h16M6 16V9m6 7V9m6 7V9M2 7l10-5 10 5z','M4 21V3h11v18M8 7h3m-3 4h3m-3 4h3m4-5h5v11H3','M5 3h10l4 4v14H5zM9 11h6m-6 4h6M14 3v5h5'];
    $('#available').innerHTML = available.slice(0,4).map((d,i) => `
      <div class="row"><div class="dataset-name"><span class="dataset-icon" aria-hidden="true"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[i]}"/></svg></span>
      <div><h3><a href="${esc(catalogLink(d.name))}">${esc(d.name)}</a></h3><div class="desc">${esc(d.description)}</div></div></div>
      <div class="meta">${esc(d.frequency)}</div><div><code>${esc(d.api)}</code></div></div>`).join('');
  }

  // ---- Catalog -----------------------------------------------------------------------
  async function catalogPage() {
    const c = await json('/data/catalog.json');
    const field = $('#q'), select = $('#status');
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
      remember({q:field.value.trim(),category:cat,status});
      const rows = c.datasets.filter(d => (cat === 'all' || d.category === cat) && (status === 'all' || d.status === status) &&
        (!q || [d.name, d.id, d.api, d.description, names[d.category], ...d.sources.map(s => src[s])].join(' ').toLowerCase().includes(q)));
      $('#count').textContent = rows.length + (rows.length === 1 ? ' dataset' : ' datasets');
      $('#list').innerHTML = rows.length ? rows.map(d => {
        const st = STATUS[d.status];
        const from = d.sources.length ? 'From ' + d.sources.map(id => `<a href="/sources?provider=${encodeURIComponent(id)}">${esc(src[id])}</a>`).join(', ') : 'Computed by FYNX from your inputs';
        return `<div class="row"><div><h3>${esc(d.name)}</h3><div class="desc">${esc(d.description)}</div><div class="meta">${from}</div></div>
          <div class="meta">${esc(names[d.category])}<br>${esc(d.frequency)}</div>
          <div class="badges">${badge(st.label, st.cls)}${d.api ? `<code>${esc(d.api)}</code><a class="detailslink" href="/docs#request">Request guide →</a>` : ''}</div></div>`;
      }).join('') : '<div class="empty">No datasets match. <a href="/catalog">Clear filters</a></div>';
    }
    draw();
  }

  // ---- Sources and licensing -----------------------------------------------------------
  async function sourcesPage() {
    const c = await json('/data/catalog.json');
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
      .map(([v, l]) => `<div class="card stat"><div class="n">${v}</div><div class="l">${l}</div></div>`).join('');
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
