/* The panel under the search box at the top of every page. Empty box: topics to explore. While typing: matching sections,
 * tools and lessons, and the newest headlines, then a full search of the news or the library. Enter goes to the library when
 * a tool or lesson matches, and to the news search when none does. What is typed stays in the browser until a search is opened. */
import './public-sections.js?v=20261226-investing-1';

const TOPICS = [['Latest', '/news'], ['AI', '/news/artificial-intelligence'], ['Crypto', '/news/crypto-news'], ['Stocks', '/news/stocks'], ['Fixed Income', '/news/fixed-income'], ['Future of Work', '/news/future-of-work'],
  ['ETFs', '/news/etfs'], ['Deals', '/news/deals'], ['Economics', '/news/economics'], ['Energy', '/news/energy'], ['Market prices', '/markets/stocks'], ['Help Center', '/help']];
const INDEX = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/world-data/news-search-index.json';
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const words = s => String(s || '').toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]+/gu) || [];
/* Every typed word must begin a word of the text, so "rat" finds "rates" and not "strategy". */
export function matches(text, query) { const have = words(text), want = words(query); return want.length > 0 && want.every(w => have.some(h => h.startsWith(w))); }

let library, headlines;
const json = async (url, ms) => { const r = await fetch(url, {credentials: 'omit', signal: AbortSignal.timeout(ms)}); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
const loadLibrary = () => library ||= json('/assets/resource-index.json', 8000).then(d => Array.isArray(d) ? d : []).catch(() => { library = null; return []; });
const loadHeadlines = () => headlines ||= navigator.connection?.saveData ? Promise.resolve([]) : json(INDEX, 15000).then(d => (Array.isArray(d.reports) ? d.reports : []).filter(r => Array.isArray(r) && typeof r[1] === 'string' && /^https:/.test(r[2]))).catch(() => { headlines = null; return []; });

export function findSections(query) {
  const seen = new Set(), out = [];
  for (const g of window.FynxSections?.groups || []) for (const e of g.entries) if (!seen.has(e.path) && matches(e.label, query)) { seen.add(e.path); out.push({label: e.label, href: e.path, note: g.title}); }
  const first = words(query)[0]; return out.sort((a, b) => (words(b.label)[0] || '').startsWith(first) - (words(a.label)[0] || '').startsWith(first) || a.label.length - b.label.length).slice(0, 5);
}
export function findTools(list, query, skip = new Set()) {
  const phrase = words(query).join(' '), score = r => matches(r.title, query) ? words(r.title).join(' ').includes(phrase) ? 3 : 2 : matches(r.title + ' ' + (r.keywords || ''), query) ? 1 : 0;
  // Among equal matches, the page whose title starts with the subject comes first.
  const first = words(query)[0], at = r => { const i = words(r.title).findIndex(w => w.startsWith(first)); return i < 0 ? 99 : i; };
  return list.filter(r => r?.url && r.title && !skip.has(r.url)).map(r => [score(r), r]).filter(x => x[0]).sort((a, b) => b[0] - a[0] || at(a[1]) - at(b[1])).map(([, r]) => ({label: r.title, href: r.url, note: r.category || ''}));
}
export function findHeadlines(list, query, lang = 'en') {
  const seen = new Set();
  return list.filter(r => (r[3] || 'en') === lang && matches(r[1], query) && !seen.has(r[1]) && seen.add(r[1])).slice(0, 5);
}
const newsSearch = q => '/news/search?q=' + encodeURIComponent(q), librarySearch = q => '/explore?q=' + encodeURIComponent(q);
/* A published story opens in the FYNX reader, which finds it by the hash of its address. */
async function storyHref([, , url, , desk]) {
  if (!/^[a-z0-9-]+$/.test(desk || '') || !crypto.subtle) return null;
  const id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url)))].map(b => b.toString(16).padStart(2, '0')).join('');
  return '/news/article?' + new URLSearchParams({id, edition: window.FynxEdition?.get() || 'us', category: 'all', desk});
}

export function attach(form, input) {
  if (form.dataset.searchPanel) return; form.dataset.searchPanel = '1';
  const panel = el('div', 'fx-search-panel'); panel.id = 'fx-search-panel'; panel.hidden = true; panel.setAttribute('role', 'region'); panel.setAttribute('aria-label', 'Search suggestions');
  const live = el('p', 'fx-search-status'); live.setAttribute('role', 'status'); form.after(live); document.body.append(panel);
  input.setAttribute('aria-controls', panel.id); input.setAttribute('aria-expanded', 'false'); input.autocomplete = 'off';
  let turn = 0, timer;
  function place() {
    if (panel.hidden) return; const r = form.getBoundingClientRect(), width = Math.min(Math.max(r.width, 620), innerWidth - 24);
    panel.style.width = width + 'px'; panel.style.left = Math.max(12, Math.min(r.left, innerWidth - width - 12)) + 'px'; panel.style.top = Math.round(r.bottom + 6) + 'px'; panel.style.maxHeight = Math.max(180, innerHeight - r.bottom - 24) + 'px';
  }
  const show = () => { panel.hidden = false; input.setAttribute('aria-expanded', 'true'); place(); };
  const hide = () => { panel.hidden = true; input.setAttribute('aria-expanded', 'false'); live.textContent = ''; turn++; };
  function group(title, rows) {
    const box = el('section'); box.append(el('h2', '', title)); const ul = el('ul');
    for (const r of rows) { const li = el('li'), a = el('a'); a.href = r.href; a.append(el('span', '', r.label)); if (r.note) a.append(el('small', '', r.note)); li.append(a); ul.append(li); } box.append(ul); return box;
  }
  function topics() {
    const box = el('section'); box.append(el('h2', '', 'Explore topics')); const list = el('div', 'fx-search-topics');
    for (const [label, href] of TOPICS) { const a = el('a', '', label); a.href = href; list.append(a); } box.append(list); panel.replaceChildren(box); show();
  }
  async function paint() {
    const q = input.value.trim().slice(0, 100), my = ++turn;
    if (q.length < 2) { topics(); live.textContent = ''; return; }
    const sections = findSections(q), skip = new Set(sections.map(s => s.href));
    const ends = group('Search for “' + q + '”', [{label: 'Search all news', href: newsSearch(q)}, {label: 'Search tools and lessons', href: librarySearch(q)}]); ends.classList.add('fx-search-all');
    const draw = (tools, stories) => { panel.replaceChildren(...[stories?.length && group('Latest headlines', stories), sections.length && group('Sections and pages', sections), tools?.length && group('Tools and lessons', tools), ends].filter(Boolean)); show(); };
    draw(); const tools = findTools(await loadLibrary(), q, skip).slice(0, 4); if (my !== turn) return; draw(tools);
    const lang = (document.documentElement.lang || 'en').slice(0, 2), found = findHeadlines(await loadHeadlines(), q, ['es', 'fr'].includes(lang) ? lang : 'en');
    const stories = (await Promise.all(found.map(async r => ({label: r[1], href: await storyHref(r) || newsSearch(q), note: new URL(r[2]).hostname.replace(/^www\./, '') + ' · ' + new Date(r[0]).toLocaleDateString([], {month: 'short', day: 'numeric'})}))));
    if (my !== turn) return;
    // Do not redraw under someone who has already moved into the list.
    if (panel.contains(document.activeElement)) return;
    draw(tools, stories); const n = stories.length + sections.length + tools.length; live.textContent = n ? n + ' suggestions' : 'No suggestions. Press Enter to search the news.';
  }
  input.addEventListener('focus', () => { if (panel.hidden) paint(); });
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(paint, 140); });
  form.addEventListener('submit', async event => {
    const q = input.value.trim(); if (event.defaultPrevented) return; event.preventDefault(); clearTimeout(timer);
    if (!q) { topics(); input.focus(); return; }
    const tools = await loadLibrary().then(list => findTools(list, q)); location.href = tools.length ? librarySearch(q) : newsSearch(q);
  });
  const keys = event => {
    if (panel.hidden) return; if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); hide(); input.focus(); hide(); return; }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return; const links = [...panel.querySelectorAll('a')], at = links.indexOf(document.activeElement);
    event.preventDefault(); const next = at + (event.key === 'ArrowDown' ? 1 : -1); next < 0 ? input.focus() : links[Math.min(next, links.length - 1)]?.focus();
  };
  input.addEventListener('keydown', keys); panel.addEventListener('keydown', keys);
  document.addEventListener('pointerdown', event => { if (!panel.hidden && !panel.contains(event.target) && !form.contains(event.target)) hide(); });
  document.addEventListener('focusin', event => { if (!panel.hidden && !panel.contains(event.target) && !form.contains(event.target)) hide(); });
  addEventListener('resize', place, {passive: true}); addEventListener('scroll', place, {passive: true});
  if (document.activeElement === input) paint();
}
