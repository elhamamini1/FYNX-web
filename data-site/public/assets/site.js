// FYNX Data site. Renders from /data/catalog.json and /data/feeds.json, which are generated
// from the FYNX Data registry (scripts/build-data-site.cjs). No numbers are hard-coded.
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => /^https:\/\//.test(u || '') ? u : null;
  const page = document.body.dataset.page;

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

  async function json(url) { const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); }
  const ago = ms => { const m = Math.round(ms / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; const h = Math.round(m / 60); if (h < 48) return h + ' h ago'; return Math.round(h / 24) + ' days ago'; };
  const fmtDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

  function chips(el, items, onChange) {
    el.innerHTML = items.map((it, i) => `<button type="button" class="chip" data-v="${esc(it.id)}" aria-pressed="${i === 0}">${esc(it.name)}</button>`).join('');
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
    const cleared = c.sources.filter(s => s.channels.api).length;
    $('#stats').innerHTML = [
      [c.datasets.length, 'Datasets in the catalog'],
      [available.length, 'Available through the API today'],
      [c.sources.length, 'Data providers registered'],
      [cleared, 'Providers cleared for redistribution']
    ].map(([n, l]) => `<div class="card stat"><div class="n">${esc(n)}</div><div class="l">${esc(l)}</div></div>`).join('');
    $('#verified').textContent = fmtDate(c.verified);
    $('#available').innerHTML = available.map(d => `
      <div class="row"><div><h3>${esc(d.name)}</h3><div class="desc">${esc(d.description)}</div></div>
      <div class="meta">${esc(d.frequency)}</div><div><code>${esc(d.api)}</code></div></div>`).join('');
  }

  // ---- Catalog -----------------------------------------------------------------------
  async function catalogPage() {
    const c = await json('/data/catalog.json');
    let cat = 'all', status = 'all', q = '';
    chips($('#cats'), [{ id: 'all', name: 'All' }, ...c.categories], v => { cat = v; draw(); });
    $('#status').addEventListener('change', e => { status = e.target.value; draw(); });
    $('#q').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); draw(); });
    const names = Object.fromEntries(c.categories.map(x => [x.id, x.name]));
    const src = Object.fromEntries(c.sources.map(s => [s.id, s.name]));
    function draw() {
      const rows = c.datasets.filter(d => (cat === 'all' || d.category === cat) && (status === 'all' || d.status === status) &&
        (!q || [d.name, d.description, ...d.sources.map(s => src[s])].join(' ').toLowerCase().includes(q)));
      $('#count').textContent = rows.length + (rows.length === 1 ? ' dataset' : ' datasets');
      $('#list').innerHTML = rows.length ? rows.map(d => {
        const st = STATUS[d.status];
        const from = d.sources.length ? 'From ' + d.sources.map(s => src[s]).join(', ') : 'Computed by FYNX from your inputs';
        return `<div class="row"><div><h3>${esc(d.name)}</h3><div class="desc">${esc(d.description)}</div><div class="meta">${esc(from)}</div></div>
          <div class="meta">${esc(names[d.category])}<br>${esc(d.frequency)}</div>
          <div class="badges">${badge(st.label, st.cls)}${d.api ? `<code>${esc(d.api)}</code>` : ''}</div></div>`;
      }).join('') : '<div class="empty">No datasets match.</div>';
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
    let cls = 'all', q = '';
    chips($('#classes'), [{ id: 'all', name: 'All' }, ...Object.entries(LICENSE).map(([id, v]) => ({ id, name: v.label }))], v => { cls = v; draw(); });
    $('#q').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); draw(); });
    function draw() {
      const rows = c.sources.filter(s => (cls === 'all' || s.license === cls) && (!q || [s.name, s.provider, s.category].join(' ').toLowerCase().includes(q)));
      $('#count').textContent = rows.length + (rows.length === 1 ? ' provider' : ' providers');
      $('#list').innerHTML = rows.length ? rows.map(s => {
        const l = LICENSE[s.license];
        const channels = Object.entries(CHANNEL_LABEL).map(([k, label]) => badge(label, s.channels[k] ? 'b-ok' : 'b-plain')).join('');
        const terms = safeUrl(s.terms);
        return `<details class="src"><summary><div><h3>${esc(s.name)}</h3><div class="meta">${esc(s.provider)}</div></div>
          <div class="meta">${esc(s.category.charAt(0).toUpperCase() + s.category.slice(1).replace(/-/g, ' '))}</div><div class="badges">${badge(l.label, l.cls)}</div></summary>
          <div class="body"><p class="muted" style="margin:0">${esc(s.summary)}</p><dl>
            <dt>Allowed channels</dt><dd class="channels">${channels}</dd>
            ${s.attribution ? `<dt>Attribution</dt><dd>${esc(s.attribution)}</dd>` : ''}
            ${terms ? `<dt>Terms</dt><dd><a href="${esc(terms)}" rel="noopener" target="_blank">${esc(new URL(terms).hostname)}</a></dd>` : ''}
            ${s.replacement ? `<dt>Replacement plan</dt><dd>${esc(s.replacement)}</dd>` : ''}
          </dl></div></details>`;
      }).join('') : '<div class="empty">No providers match.</div>';
    }
    draw();
  }

  // ---- Status ----------------------------------------------------------------------------
  async function statusPage() {
    const f = await json('/data/feeds.json');
    const now = Date.now();
    const results = await Promise.all(f.feeds.map(async feed => {
      try {
        const body = await json(feed.url);
        const t = Date.parse(body[feed.field]);
        if (!Number.isFinite(t)) return { ...feed, state: 'unknown' };
        const age = Math.max(0, now - t);
        return { ...feed, age, state: age <= feed.maxAgeMs ? 'fresh' : age <= feed.maxAgeMs * 4 ? 'late' : 'stale' };
      } catch { return { ...feed, state: 'unreachable' }; }
    }));
    const n = s => results.filter(r => r.state === s).length;
    const bad = n('stale') + n('unreachable') + n('unknown');
    $('#overall').innerHTML = bad ? badge(bad + ' feed' + (bad === 1 ? '' : 's') + ' need attention', 'b-bad') : n('late') ? badge('Some feeds are running late', 'b-warn') : badge('All feeds on schedule', 'b-ok');
    $('#checked').textContent = new Date(now).toLocaleString();
    $('#stats').innerHTML = [[n('fresh'), 'On schedule'], [n('late'), 'Running late'], [n('stale'), 'Stale'], [n('unreachable') + n('unknown'), 'Unreachable']]
      .map(([v, l]) => `<div class="card stat"><div class="n">${v}</div><div class="l">${l}</div></div>`).join('');
    const label = { fresh: ['On schedule', 'b-ok'], late: ['Late', 'b-warn'], stale: ['Stale', 'b-bad'], unreachable: ['Unreachable', 'b-bad'], unknown: ['No timestamp', 'b-bad'] };
    const order = { stale: 0, unreachable: 0, unknown: 0, late: 1, fresh: 2 };
    $('#list').innerHTML = results.sort((a, b) => order[a.state] - order[b.state]).map(r => `
      <div class="row"><div><h3>${esc(r.name)}</h3><div class="desc">Used by ${esc(r.products.join(', '))}</div></div>
      <div class="meta">Every ${esc(r.every)}<br>${r.age !== undefined ? 'Updated ' + esc(ago(r.age)) : '—'}</div>
      <div class="badges">${badge(...label[r.state])}</div></div>`).join('');
  }

  const run = { overview, catalog: catalogPage, sources: sourcesPage, status: statusPage }[page];
  if (run) run().catch(() => { const el = $('#list') || $('#stats'); if (el) el.innerHTML = '<div class="empty">This information could not be loaded. Refresh to try again.</div>'; });
})();
