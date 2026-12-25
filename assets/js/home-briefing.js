/* "Your briefing" at the top of the dashboard: how your watchlist moved, the next release that can move it, and today's
 * headlines about it. Uses only what the dashboard already loaded (FynxHomeDesk.briefing). A part without data is left
 * out, and without any data nothing is shown. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else { root.FynxHomeBriefing = api; api.start(root); }
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const pct = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(2) + '%', join = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
  function until(ms) { const m = Math.max(1, Math.round(ms / 60000)); if (m < 60) return `in ${m} min`; const h = Math.floor(m / 60); return h < 24 ? `in ${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `in ${Math.floor(h / 24)} day${Math.floor(h / 24) > 1 ? 's' : ''}`; }
  // Plain sentences from the data. Pure, so it can be tested.
  function lines(data, now = Date.now()) {
    const out = {}, known = (data?.watch || []).filter(w => Number.isFinite(w.change));
    if (known.length) {
      const up = known.filter(w => w.change > 0).length, down = known.filter(w => w.change < 0).length, top = [...known].sort((a, b) => Math.abs(b.change) - Math.abs(a.change))[0];
      out.watch = (known.length === 1 ? `${top.name}: ${pct(top.change)}.` : `${up} up, ${down} down${known.length > up + down ? `, ${known.length - up - down} flat` : ''}.` + (top.change ? ` Biggest move: ${top.name}, ${pct(top.change)}.` : '')) + (known.length < data.watch.length ? ` No price for ${data.watch.length - known.length} of ${data.watch.length}.` : '');
    }
    const e = (data?.events || []).find(x => x.at > now && x.at - now < 7 * 86400000); if (e) out.event = {title: `${e.currency} ${e.title}`, when: until(e.at - now), affects: e.affects?.length ? `Can move ${join(e.affects.slice(0, 3))}.` : ''};
    const news = (data?.news || []).slice(0, 2); if (news.length) out.news = news; return out;
  }
  function start(root) {
    const doc = root.document, front = doc.getElementById('home-front'); if (!front) return; let box = null;
    const el = (tag, text) => { const n = doc.createElement(tag); if (text != null) n.textContent = text; return n; }, safe = h => { try { const u = new URL(h, root.location.href); return /^https?:$/.test(u.protocol) ? h : null; } catch (_) { return null; } };
    function draw() {
      const l = lines(root.FynxHomeDesk?.briefing); if (!l.watch && !l.event && !l.news) { box?.remove(); box = null; return; }
      const next = el('section'); next.className = 'hb'; next.setAttribute('aria-labelledby', 'hbTitle'); const h = el('h2', 'Your briefing'), d = el('dl'); h.id = 'hbTitle'; d.className = 'hb-d'; next.append(h, d);
      const add = (name, ...parts) => { const w = el('div'), dd = el('dd'); dd.append(...parts); w.append(el('dt', name), dd); d.append(w); };
      if (l.watch) add('Your watchlist', l.watch);
      if (l.event) { const a = el('a', l.event.title); a.href = '/calendar'; add('Next big release', a, ` ${l.event.when}. ${l.event.affects}`.trimEnd()); }
      if (l.news) add('In the news', ...l.news.map(n => { const p = el('div'), href = safe(n.href), a = el(href ? 'a' : 'span', n.title); if (href) a.href = href; p.append(a, ` ${n.source ? n.source + '. ' : ''}${join(n.hits.slice(0, 3))}.`); return p; }));
      box ? box.replaceWith(next) : front.before(next); box = next;
    }
    doc.addEventListener('fynx:desk-state', draw); root.setInterval(draw, 60000); draw();
    const css = el('style', '.hb{margin:0 0 26px;padding:0 0 20px;border-bottom:1px solid var(--fynx-line,#d9ddd7);color:var(--fynx-text,inherit)}.hb h2{margin:0 0 12px;font-size:19px;line-height:1.3}.hb dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:16px 32px;margin:0}.hb dt{font-size:13px;color:var(--fynx-muted,#5c665f)}.hb dd{margin:3px 0 0;font-size:15px;line-height:1.5}.hb .hb-d dd div{margin:0 0 6px;color:var(--fynx-text,inherit);font-size:15px;line-height:1.5}.hb a{color:inherit;font-weight:600;text-underline-offset:3px;text-decoration:underline}.hb a:focus-visible{outline:2px solid currentColor;outline-offset:3px}'); doc.head.append(css);
  }
  return {lines, start};
});
