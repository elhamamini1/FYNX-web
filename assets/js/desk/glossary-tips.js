/* Word tooltips on lessons and news stories. Loads after the page is idle, marks the first use of each glossary term,
 * and changes no layout: the term keeps its own text style and gains a dotted underline. */
(function () {
  'use strict';
  const MAX = 12, SKIP = 'a,button,h1,h2,h3,h4,h5,h6,code,pre,input,select,textarea,label,summary,table,nav,form,script,style,blockquote,figcaption,[data-no-tips],.dk-tipbox';
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Acronyms must match their capitals ("PIP" is not "pip"-insensitive prose); other terms ignore case.
  function matcher(terms) {
    const sorted = [...terms].sort((a, b) => b.term.length - a.term.length), lookup = new Map(sorted.map(t => [t.term.toLowerCase(), t]));
    return {re: new RegExp(`(?<![\\p{L}\\p{N}-])(${sorted.map(t => esc(t.term)).join('|')})(?![\\p{L}\\p{N}-])`, 'giu'), get: text => { const t = lookup.get(text.toLowerCase()); return t && /^[^a-z]+$/.test(t.term) && text !== t.term ? null : t; }};
  }
  function mark(root, terms) {
    const doc = root.ownerDocument, m = matcher(terms), used = new Set(), nodes = [], walk = doc.createTreeWalker(root, 4); let n, id = 0;
    while ((n = walk.nextNode())) if (n.nodeValue.trim().length > 2 && n.parentElement && !n.parentElement.closest(SKIP) && n.parentElement.closest('p,li')) nodes.push(n);
    for (const node of nodes) {
      if (used.size >= MAX) break;
      const text = node.nodeValue, parts = []; let at = 0; m.re.lastIndex = 0;
      for (const hit of text.matchAll(m.re)) {
        const t = m.get(hit[0]); if (!t || used.has(t.term) || used.size >= MAX) continue;
        used.add(t.term); const b = doc.createElement('button'); b.type = 'button'; b.className = 'dk-tip'; b.textContent = hit[0]; b.dataset.tip = String(++id); b.setAttribute('aria-expanded', 'false'); b.fynxTip = t;
        parts.push(text.slice(at, hit.index), b); at = hit.index + hit[0].length;
      }
      if (parts.length) node.replaceWith(...parts, text.slice(at));
    }
    return used.size;
  }
  function wire(root) {
    const box = document.createElement('div'); box.className = 'dk-tipbox'; box.id = 'dk-tipbox'; box.setAttribute('role', 'status'); box.hidden = true; box.style.display = 'none'; document.body.append(box); let owner = null, timer = 0;
    const hide = () => { if (!owner) return; owner.setAttribute('aria-expanded', 'false'); owner.removeAttribute('aria-describedby'); owner = null; box.hidden = true; box.style.display = 'none'; };
    function show(b) {
      clearTimeout(timer); if (owner === b) return; hide(); owner = b; const t = b.fynxTip, s = document.createElement('strong'), p = document.createElement('span'), a = document.createElement('a');
      s.textContent = t.term; p.textContent = t.text + ' '; a.href = t.href; a.textContent = 'Glossary'; box.replaceChildren(s, p, a); box.hidden = false; box.style.display = 'block'; b.setAttribute('aria-expanded', 'true'); b.setAttribute('aria-describedby', box.id);
      const r = b.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, left = Math.max(12, Math.min(r.left, document.documentElement.clientWidth - w - 12)), top = r.bottom + h + 12 > innerHeight && r.top > h + 12 ? r.top - h - 8 : r.bottom + 8;
      box.style.left = left + scrollX + 'px'; box.style.top = top + scrollY + 'px';
    }
    const later = () => { clearTimeout(timer); timer = setTimeout(hide, 250); };
    root.addEventListener('pointerover', e => { const b = e.pointerType === 'mouse' && e.target.closest?.('.dk-tip'); if (b) show(b); }); root.addEventListener('pointerout', e => { if (e.pointerType === 'mouse' && e.target.closest?.('.dk-tip')) later(); });
    box.addEventListener('pointerenter', () => clearTimeout(timer)); box.addEventListener('pointerleave', later);
    // On touch, focus arrives before click, so opening is decided at pointer-down.
    let wasOpen = false; root.addEventListener('pointerdown', e => { const b = e.target.closest?.('.dk-tip'); if (b) wasOpen = owner === b && e.pointerType !== 'mouse'; });
    root.addEventListener('click', e => { const b = e.target.closest?.('.dk-tip'); if (!b) return; if (e.detail === 0 ? owner === b : wasOpen) hide(); else show(b); wasOpen = false; });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && owner) { const b = owner; hide(); b.focus(); } }); document.addEventListener('pointerdown', e => { if (owner && !box.contains(e.target) && !e.target.closest?.('.dk-tip')) hide(); });
    addEventListener('resize', hide);
  }
  async function start() {
    const root = document.querySelector('.lesson-article, article.fx-article'); if (!root) return;
    try {
      const r = await fetch('/assets/data/glossary-tips.json', {credentials: 'omit'}); if (!r.ok) return; const terms = await r.json(); if (!Array.isArray(terms) || !terms.length) return;
      if (!document.querySelector('link[href*="desk-pages.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/assets/css/desk-pages.css?v=20261222-desk-1'; await new Promise(ok => { l.onload = l.onerror = ok; document.head.append(l); }); }
      if (mark(root, terms)) wire(root);
    } catch (_) { /* Tooltips are an extra. The page reads the same without them. */ }
  }
  if (typeof module === 'object' && module.exports) { module.exports = {mark, matcher, MAX}; return; }
  const idle = () => (window.requestIdleCallback || (f => setTimeout(f, 800)))(start, {timeout: 4000});
  if (document.readyState === 'complete') idle(); else addEventListener('load', idle, {once: true});
})();
