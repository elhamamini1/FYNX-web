/* Tickers, company research, people, sections, tools and reporting. Typing searches local indexes.
 * Enter opens an exact company, then prefers the library for tool matches and news otherwise. */
import './public-sections.js?v=20261229-trade-2';

const TOPICS = [['Latest', '/news'], ['AI', '/news/artificial-intelligence'], ['Crypto', '/news/crypto-news'], ['Stocks', '/news/stocks'], ['Fixed Income', '/news/fixed-income'], ['Future of Work', '/news/future-of-work'],
  ['ETFs', '/news/etfs'], ['Deals', '/news/deals'], ['Economics', '/news/economics'], ['Energy', '/news/energy'], ['Market prices', '/markets/stocks'], ['Help Center', '/help']];
const INDEX = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/world-data/news-search-index.json';
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const words = s => String(s || '').toLowerCase().replace(/(\d)\(([a-z])\)/g, '$1$2').normalize('NFKD').replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]+/gu) || [];
/* Every typed word must begin a word of the text, so "rat" finds "rates" and not "strategy". */
export function matches(text, query) { const have = words(text), want = words(query); return want.length > 0 && want.every(w => have.some(h => h.startsWith(w))); }

let library, headlines;
const json = async (url, ms) => { const r = await fetch(url, {credentials: 'omit', signal: AbortSignal.timeout(ms)}); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
export const loadLibrary = () => library ||= json('/assets/resource-index.json', 8000).then(d => Array.isArray(d) ? d : []).catch(() => { library = null; return []; });
const loadHeadlines = () => headlines ||= navigator.connection?.saveData ? Promise.resolve([]) : json(INDEX, 15000).then(d => (Array.isArray(d.reports) ? d.reports : []).filter(r => Array.isArray(r) && typeof r[1] === 'string' && /^https:/.test(r[2]))).catch(() => { headlines = null; return []; });

const productKeywords = {
  '/wiki':'encyclopedia definitions glossary articles explained',
  '/api/':'API developer keys endpoints REST SDK docs',
  'https://data.fynxfinanceworld.com/':'Datasets catalog sources feeds status licensing',
  '/enterprise/':'Teams organization console seats roles audit log white label',
  '/company':'Company research stock profile US ticker',
  '/research/notebook':'Investment thesis tracker portfolio news impact forecast archive rate scenario',
  '/research/global-risk':'Country intelligence global risk monitor market replay',
  '/tools/widgets':'Embed calculator widget builder',
  '/tools/fair-value':'Valuation stock',
  '/markets/stock-ideas':'Stock screener'
};
const resourcePath = /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*\/?)?$/;
const keyFor = text => words(text).join(' ').replace(/^fynx /, '');
export function findSections(query, limit = 5) {
  const seen = new Set(), out = [], phrase = keyFor(query);
  const add = (label, href, note, terms, product = false) => {
    if (globalThis.FynxEditorial?.excludes(href) || seen.has(href) || !matches([label, ...terms].join(' '), query)) return;
    seen.add(href);
    out.push({label, href, note, product});
  };
  for (const g of window.FynxSections?.groups || []) for (const e of g.entries) {
    add(e.label, e.path, g.title, [e.keywords]);
  }
  for (const group of window.FynxCompanyProducts || []) for (const product of group.items) {
    const href = product.href.replace(/\.html(?=[?#]|$)/, '');
    if (/^\/[a-z0-9-]/i.test(href) || /^https:\/\/data\.fynxfinanceworld\.com\/$/.test(href)) add(product.name, href, group.title, [product.shortcut, product.keywords, productKeywords[href]], true);
  }
  const rank = item => {
    const name = keyFor(item.label);
    return name === phrase ? 4 : name.startsWith(phrase) ? 3 : matches(name, query) ? 2 : 1;
  };
  return out.sort((a, b) => rank(b) - rank(a) || a.label.length - b.label.length).slice(0, limit);
}
export function findTools(list, query, skip = new Set()) {
  const phrase = words(query).join(' '), score = r => matches(r.title, query) ? words(r.title).join(' ').includes(phrase) ? 3 : 2 : matches([r.title, r.keywords, r.url.split('/').filter(Boolean).at(-1)].join(' '), query) ? 1 : 0;
  // Among equal matches, the page whose title starts with the subject comes first.
  const first = words(query)[0], at = r => { const i = words(r.title).findIndex(w => w.startsWith(first)); return i < 0 ? 99 : i; };
  return list.filter(r => typeof r?.url === 'string' && resourcePath.test(r.url) && !globalThis.FynxEditorial?.excludes(r.url) && r.title && !skip.has(r.url)).map(r => [score(r), r]).filter(x => x[0]).sort((a, b) => b[0] - a[0] || at(a[1]) - at(b[1])).map(([, r]) => ({label: r.title, href: r.url, note: r.category || ''}));
}
// Match only links supported by an existing public resource. A specific list,
// lesson or tab wins over its parent page, with one result per resource.
export function directoryLinks(query, rows, includeTools = true) {
  const allowed = new Set(rows.map(r => r.url).filter(url => url !== '/' && resourcePath.test(url)));
  const results = new Map();
  const subject = aliases.get(query.toLowerCase()) || query;
  const pages = findSections(subject, Infinity);
  const links = includeTools ? pages.concat(findTools(rows, query)) : pages;
  for (const link of links) {
    const path = link.href.split(/[?#]/)[0];
    if (!allowed.has(path) || (link.product && path !== link.href)) continue;
    const prior = results.get(path);
    // Broad queries such as “stock” should keep the page link when
    // several tabs match. Only a specific query should preselect one.
    if (!prior || (link.href === path && keyFor(prior.label) !== keyFor(subject))) results.set(path, link);
  }
  return results;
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

// Always available, including on slow connections. No prices or forecasts are cached here.
// Longer-tail companies are matched locally against the same SEC index as Research Desk.
const POPULAR = [
  ['NVDA','NVIDIA'], ['AAPL','Apple'], ['MSFT','Microsoft'], ['AMZN','Amazon'],
  ['GOOGL','Alphabet','Google'], ['GOOG','Alphabet Class C'], ['META','Meta Platforms','Facebook'],
  ['TSLA','Tesla'], ['BRK-B','Berkshire Hathaway'], ['JPM','JPMorgan Chase'], ['V','Visa'],
  ['WMT','Walmart'], ['XOM','Exxon Mobil'], ['JNJ','Johnson & Johnson'], ['AVGO','Broadcom'],
  ['COST','Costco'], ['NFLX','Netflix'], ['AMD','Advanced Micro Devices'], ['DIS','Disney'],
  ['KO','Coca-Cola'], ['BAC','Bank of America'], ['PLTR','Palantir'], ['COIN','Coinbase'],
  ['INTC','Intel'], ['SOUN','SoundHound AI'], ['SMR','NuScale Power'], ['TE','T1 Energy']
];
const PEOPLE = ['Jensen Huang','Elon Musk','Jerome Powell','Jamie Dimon','Tim Cook','Satya Nadella',
  'Lisa Su','Christine Lagarde','Larry Fink','Jeff Bezos','Sundar Pichai','Mark Zuckerberg'];
// Match the same snapshot used to publish profiles. Never send the query to a data provider.
let profiles, profileRequest;
function loadProfiles() {
  if (profiles || navigator.connection?.saveData) return Promise.resolve();
  return profileRequest ||= json('/assets/data/billionaires-search.json', 8000).then(data => {
    if (!Array.isArray(data?.people)) return;
    profiles = data.people.filter(p => typeof p?.name === 'string' && p.name.trim() &&
      typeof p.slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug))
      .map(p => ({label:p.name, name:keyFor(p.name), terms:words([p.name, p.business, p.company].join(' ')),
        href:p.bio ? '/billionaires/' + p.slug + '/' : '/billionaires/?person=' + p.slug,
        note:p.company || p.business ? 'Billionaires · ' + (p.company || p.business) : 'Billionaires'}));
  }).catch(() => {}).finally(() => { profileRequest = null; });
}
function peopleResults(query, rows = []) {
  const subject = keyFor(query).replace(/^billionaire | (?:net worth|profile|wealth)$/g, '');
  const terms = words(subject), exact = [], hits = [], other = [];
  if (terms.length) for (const person of rows) {
    if (!terms.every(word => person.terms.some(term => term.startsWith(word)))) continue;
    if (person.name === subject || person.name === subject + ' family') exact.push(person);
    else if (hits.length < 3 && matches(person.name, subject)) hits.push(person);
    else if (other.length < 3) other.push(person);
  }
  // A shared name is ambiguous. Leave the business labels visible for the reader to choose.
  if (exact.length === 1) exact[0] = {...exact[0], exact:true};
  const news = PEOPLE.filter(name => matches(name,query) && !exact.concat(hits).some(p => p.name === keyFor(name)))
    .map(name => ({label:name, href:newsSearch(name), note:'Search news'}));
  return exact.concat(hits,news,other).slice(0,3);
}
const aliases = new Map([['ai','Artificial Intelligence'],['usa','United States'],['us','United States'],
  ['uk','United Kingdom'],['fed','Federal Reserve'],['btc','Crypto Desk'],['eth','Crypto Desk'],
  ['billionaire','Billionaires'],['world billionaires','Billionaires'],['richest people','Billionaires'],
  ['company research','Company Intelligence'],['widget builder','FYNX Widgets'],
  ['investment thesis','Portfolio Notebook'],['country intelligence','Global Risk'],
  ['mortgage calculator','Property calculators'],['fund comparison','Compare funds'],['multiple quotes','Compare investments'],['multiple quotes tool','Compare investments'],
  ['virtual stock exchange','Paper Trading'],['stock checkup','Company research score'],['ipo calendar','IPO Watch'],
  ['where should i retire','Where to retire'],['psychological indicators','Market sentiment'],
  ['stock of the day','Stock spotlight'],['rising profit estimates','Profit estimate revisions'],
  ['stock market today','Morning Note'],['my stock lists','My market watchlist']]);
const destinations = [
  ['Company overview','/company', / (?:stock|price|overview)$/i],
  ['Fair value','/tools/fair-value', / (?:fair value|valuation)$/i],
  ['Annual financials','/company', / (?:financials|financial statements)$/i, '#annual'],
  ['Insider trades','/insiders', / (?:insiders|insider trades)$/i],
  ['Company news','/tools/symbol-news', / (?:news|headlines)$/i]
];
function makeEntry(symbol, name, alias) {
  return {symbol, name, key: words(name).join(' ').replace(/ (?:inc|corp|corporation|ltd|plc)$/, ''), alias: alias?.toLowerCase()};
}
const popular = POPULAR.map(row => makeEntry(...row));
let directory, pending;
function loadCompanies() {
  if (directory || navigator.connection?.saveData) return Promise.resolve();
  // Nothing the visitor types leaves the browser. Fetch once, only after typing.
  return pending ||= import('./research/shared.js?v=20261226-search-3').then(m => m.api('directory')).then(data => {
    if (!Array.isArray(data?.companies) || data.companies.length > 50000) return;
    const seen = new Set(popular.map(c => c.symbol));
    const all = [...popular];
    for (const row of data.companies) {
      if (typeof row?.name !== 'string' || !row.name.trim() || row.name.length > 500 ||
          typeof row.symbol !== 'string' || row.symbol.length > 100) continue;
      for (const symbol of row.symbol.split(/,\s*/)) {
        if (!/^[A-Z][A-Z0-9-]{0,9}$/.test(symbol) || seen.has(symbol)) continue;
        seen.add(symbol);
        all.push(makeEntry(symbol, row.name));
      }
    }
    directory = all;
  }).catch(() => {}).finally(() => { pending = null; });
}
export function companyResults(query) {
  const target = destinations.find(([, , pattern]) => pattern.test(query));
  const name = (target ? query.replace(target[2], '') : query).replace(/^\$/, '').trim();
  const key = words(name).join(' ').replace(/ (?:inc|corp|corporation|ltd|plc)$/, ''), ticker = name.toUpperCase().replace('.', '-');
  if (!key) return [];
  const ranked = [];
  for (const entry of directory || popular) {
    const exact = entry.symbol === ticker || entry.key === key || entry.alias === key;
    const score = exact ? 3 : key.length < 2 ? 0 : entry.symbol.startsWith(ticker) ? 2 :
      entry.key.startsWith(key) || entry.alias?.startsWith(key) ? 1 : 0;
    if (score) ranked.push({entry, score});
  }
  ranked.sort((a,b) => b.score - a.score);
  const best = ranked[0];
  const canOpen = best?.score === 3 && (query.startsWith('$') || !aliases.has(key));
  const link = (entry, [label, path,, hash]) => ({
    label: path === '/company' && !hash ? entry.symbol + ' · ' + entry.name : entry.symbol + ' · ' + label,
    href: path + (path === '/tools/symbol-news' ? '?q=' : '?symbol=') + encodeURIComponent(entry.symbol) + (hash || ''),
    note: path === '/company' && !hash ? label : 'Research'
  });
  if (canOpen) {
    const links = [target || destinations[0], ...destinations.filter(d => d !== (target || destinations[0]))];
    return links.map((d, i) => ({...link(best.entry,d), exact: i === 0}));
  }
  return ranked.slice(0,3).map(r => link(r.entry, destinations[0]));
}

const several = q => words(q).length > 1;
/* The page that Return opens, or null when only a results page fits. The panel marks the same row,
   so what the reader sees highlighted is always where they land. */
export function bestMatch(q, {companies = [], people = [], tools = []} = {}) {
  if (companies[0]?.exact) return companies[0].href;
  const subject = aliases.get(q.toLowerCase()) || q, pages = findSections(subject), name = keyFor(subject);
  // A complete multi-word menu label can be opened directly. Keep ticker and single-word searches intact.
  const page = pages.find(r => (several(subject) || r.product || r.href === '/billionaires/' || Object.hasOwn(productKeywords, r.href) || r.note === 'Country News' || subject !== q) && keyFor(r.label) === name);
  if (page) return page.href;
  if (people[0]?.exact) return people[0].href;
  const tool = tools.find(t => keyFor(t.label) === name);
  if (tool && (several(q) || Object.hasOwn(productKeywords, tool.href))) return tool.href;
  // A long-form keyword such as “RS line at new high” may match only a specific tab.
  const single = pages.length === 1 && several(q) ? pages[0] : null;
  if (single && (!tools.length || (/[?#]/.test(single.href) && tools.every(t => t.href === single.href.split(/[?#]/)[0])))) return single.href;
  return null;
}
const ICONS = {
  company: '<path d="M5 20V5l8-2v17M13 9h6v11M3 20h18M8 8.5h2M8 12h2M8 15.5h2"/>',
  page: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 6.5 0 0 1 15 0"/>',
  tool: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 21H19v-3"/>',
  story: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2h-1M7.5 9h6M7.5 12.5h6M7.5 16h4"/>',
  find: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>'
};
const icon = name => {
  const box = el('i', 'fx-search-icon');
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + ICONS[name] + '</svg>';
  return box;
};
/* Emphasize the letters the reader typed. Text nodes only: labels include outside headlines. */
function marked(label, query) {
  const node = el('span', 'fx-search-label'), parts = query.trim().split(/\s+/).filter(Boolean).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!parts.length) { node.textContent = label; return node; }
  const starts = new RegExp('(^|[^\\p{L}\\p{N}])(' + parts.join('|') + ')', 'giu');
  let at = 0;
  for (const m of label.matchAll(starts)) {
    const from = m.index + m[1].length;
    node.append(label.slice(at, from), el('b', '', m[2]));
    at = from + m[2].length;
  }
  node.append(label.slice(at));
  return node;
}

let serial = 0;
export function attach(form, input) {
  if (form.dataset.searchPanel) return;
  form.dataset.searchPanel = '1';
  const dialog = form.closest('dialog');
  const scope = dialog && (form.closest('.phone-scroll') || dialog);
  const panel = el('div', 'fx-search-panel');
  panel.id = 'fx-search-panel-' + ++serial;
  panel.hidden = true;
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Search suggestions');
  const live = el('p', 'fx-search-status');
  live.setAttribute('role', 'status');
  form.after(live);
  // Modal dialogs make the rest of the document inert. Keep their links in the focus trap.
  if (dialog) (form.closest('.fw-menu-line') || form).after(panel);
  else document.body.append(panel);
  input.setAttribute('aria-controls', panel.id);
  input.setAttribute('aria-expanded', 'false');
  input.autocomplete = 'off';
  let turn = 0, timer, pressed = false, waiting = null;
  const clear = el('button', 'fx-search-clear');
  clear.type = 'button';
  clear.setAttribute('aria-label', 'Clear search');
  clear.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  clear.hidden = !input.value;
  clear.addEventListener('click', () => {
    input.value = '';
    input.dispatchEvent(new Event('input', {bubbles: true}));
    input.focus({preventScroll: true});
  });
  if (dialog) input.after(clear);
  function place() {
    if (panel.hidden || dialog) return;
    const r = form.getBoundingClientRect(), width = Math.min(Math.max(r.width, 620), innerWidth - 24);
    panel.style.width = width + 'px';
    panel.style.left = Math.max(12, Math.min(r.left, innerWidth - width - 12)) + 'px';
    panel.style.top = Math.round(r.bottom + 6) + 'px';
    panel.style.maxHeight = Math.max(100, (window.visualViewport?.height || innerHeight) - r.bottom - 24) + 'px';
  }
  const show = () => {
    panel.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    // In the menu the results take the place of the section list, instead of pushing it down.
    scope?.classList.toggle('fx-searching', !!input.value.trim());
    place();
  };
  const hide = () => {
    clearTimeout(timer);
    pressed = false;
    waiting = null;
    panel.hidden = true;
    scope?.classList.remove('fx-searching');
    input.setAttribute('aria-expanded', 'false');
    live.textContent = '';
    turn++;
  };
  function group(title, rows, symbol, query, best) {
    const box = el('section');
    box.append(el('h2', '', title));
    const ul = el('ul');
    for (const r of rows) {
      const li = el('li'), a = el('a');
      a.href = r.href;
      const text = el('span', 'fx-search-text');
      text.append(marked(r.label, query));
      if (r.note) text.append(el('small', '', r.note));
      a.append(icon(symbol), text);
      if (best && r.href === best) { a.className = 'fx-search-best'; best = null; }
      li.append(a);
      ul.append(li);
    }
    box.append(ul);
    return box;
  }
  function topics() {
    if (dialog) { hide(); return; } // The drawer already has topic buttons.
    const box = el('section');
    box.append(el('h2', '', 'Explore topics'));
    const list = el('div', 'fx-search-topics');
    for (const [label, href] of TOPICS) {
      const a = el('a', '', label); a.href = href; list.append(a);
    }
    box.append(list);
    panel.replaceChildren(box);
    show();
  }
  function paint() {
    clear.hidden = !input.value;
    clearTimeout(timer);
    const q = input.value.trim().slice(0, 100), my = ++turn;
    if (!q) { topics(); live.textContent = ''; return; }
    const sections = q.length > 1 ? findSections(aliases.get(q.toLowerCase()) || q) : [];
    let people = q.length > 1 ? peopleResults(q) : [];
    const skip = new Set(sections.map(s => s.href));
    const ends = group('Search for “' + q + '”', [{label: 'Search all news', href: newsSearch(q)}, {label: 'Search tools and lessons', href: librarySearch(q)}], 'find', '');
    ends.classList.add('fx-search-all');
    let companies = companyResults(q), tools = [], stories = [];
    const current = () => my === turn && !panel.contains(document.activeElement);
    function draw() {
      if (!current()) return;
      // A slower list may arrive between touch and release. Redrawing then would remove the row being tapped.
      if (pressed) { waiting = draw; return; }
      const best = bestMatch(q, {companies, people, tools});
      const companyGroup = companies.length && group('Companies', companies, 'company', q, best);
      const direct = companies[0]?.exact;
      const groups = [
        direct && companyGroup,
        sections.length && group('Sections and pages', sections, 'page', q, best),
        people.length && group('People', people, 'person', q, best),
        tools.length && group('Tools and lessons', tools, 'tool', q, best),
        !direct && companyGroup,
        stories.length && group('Latest headlines', stories, 'story', q), ends
      ];
      panel.replaceChildren(...groups.filter(Boolean));
      show();
      const n = stories.length + sections.length + people.length + tools.length + companies.length;
      live.textContent = direct ? 'Press Enter for ' + companies[0].label : n ? n + ' suggestions' : 'Search all news or tools and lessons.';
    }
    draw();
    panel.scrollTop = 0;
    if (q.length < 2) return;
    // Fetch independently so a stalled feed cannot hold up tools or company results.
    timer = setTimeout(() => {
      if (q.length >= 3) loadProfiles().then(() => {
        if (!current()) return;
        people = peopleResults(q,profiles);
        draw();
      });
      if (!companies[0]?.exact && !directory) loadCompanies().then(() => {
        if (!current()) return;
        companies = companyResults(q);
        draw();
      });
      loadLibrary().then(list => {
        if (!current()) return;
        tools = findTools(list, q, skip).slice(0, 4);
        draw();
      });
      loadHeadlines().then(async list => {
        if (!current()) return;
        const lang = (document.documentElement.lang || 'en').slice(0, 2);
        const found = findHeadlines(list, q, ['es', 'fr'].includes(lang) ? lang : 'en');
        stories = (await Promise.all(found.map(async r => {
          try {
            return {label:r[1], href:await storyHref(r) || newsSearch(q), note:new URL(r[2]).hostname.replace(/^www\./,'') + ' · ' + new Date(r[0]).toLocaleDateString([], {month:'short',day:'numeric'})};
          } catch { return null; }
        }))).filter(Boolean);
        draw();
      });
    }, 140);
  }
  input.addEventListener('focus', () => { if (panel.hidden) paint(); });
  input.addEventListener('input', paint);
  form.addEventListener('submit', async event => {
    if (event.defaultPrevented) return;
    event.preventDefault();
    clearTimeout(timer);
    const q = input.value.trim();
    if (!q) { topics(); input.focus(); return; }
    const known = bestMatch(q, {companies: companyResults(q), people: peopleResults(q, profiles)});
    // The library can still hold a closer page than a lone keyword match, so only names open at once.
    const named = findSections(aliases.get(q.toLowerCase()) || q).some(r => r.href === known && keyFor(r.label) === keyFor(aliases.get(q.toLowerCase()) || q));
    if (known && (named || companyResults(q)[0]?.exact)) { location.href = known; return; }
    const list = loadLibrary();
    // Give cold directories the same short window to resolve a ticker or a full name.
    const lookups = [];
    if (!directory && q.length >= 2) lookups.push(loadCompanies());
    if (!profiles && words(q).length > 1) lookups.push(loadProfiles());
    if (lookups.length) await Promise.race([Promise.all(lookups), new Promise(resolve => setTimeout(resolve, 800))]);
    if (input.value.trim() !== q) return;
    const tools = findTools(await list, q);
    if (input.value.trim() !== q) return;
    location.href = bestMatch(q, {companies: companyResults(q), people: peopleResults(q, profiles), tools}) || (tools.length ? librarySearch(q) : newsSearch(q));
  });
  const keys = event => {
    if (panel.hidden || event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation(); input.focus(); hide(); return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const links = [...panel.querySelectorAll('a')], at = links.indexOf(document.activeElement);
    event.preventDefault();
    const next = at + (event.key === 'ArrowDown' ? 1 : -1);
    next < 0 ? input.focus() : links[Math.min(next, links.length - 1)]?.focus();
  };
  input.addEventListener('keydown', keys);
  panel.addEventListener('keydown', keys);
  // Safari does not focus a tapped link. It moves focus to the nearest container instead (here, the menu itself),
  // which used to count as leaving the search: the results closed before the tap could open them.
  panel.addEventListener('mousedown', event => { if (event.button === 0) event.preventDefault(); });
  panel.addEventListener('pointerdown', () => { pressed = true; });
  const release = () => {
    if (!pressed) return;
    // The click follows the release. Let it reach its link before any waiting results are drawn.
    setTimeout(() => {
      pressed = false;
      const next = waiting;
      waiting = null;
      next?.();
    }, 350);
  };
  addEventListener('pointerup', release, {passive: true});
  addEventListener('pointercancel', release, {passive: true});
  if (!dialog) {
    const outside = node => !panel.hidden && !panel.contains(node) && !form.contains(node);
    document.addEventListener('pointerdown', event => { if (outside(event.target)) hide(); });
    document.addEventListener('focusin', event => { if (outside(event.target) && !event.target.contains(panel)) hide(); });
  }
  if (dialog) dialog.addEventListener('close', hide);
  else {
    addEventListener('resize', place, {passive:true});
    addEventListener('scroll', place, {passive:true});
    window.visualViewport?.addEventListener('resize',place,{passive:true});
  }
  if (document.activeElement === input) paint();
}
