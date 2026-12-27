/* FYNX Terminal plugin: Watch — find and follow anything in finance on FYNX TV.
 *  Search     type a company, ticker, person or theme: matches from the video library appear as you type, then FYNX's
 *             search adds live streams and each publisher's archive (fn/feed.js ?kind=watch, trusted publishers only)
 *  Topics     Stocks, AI & chips, Fed & rates, Crypto… or any search you follow. A topic plays non-stop: a stream about
 *             it when one is on air, else its newest videos one after another, with new ones joining the queue
 *  Context    the markets a video talks about, with their live quotes, under the player
 *  WATCH      full page: player, up next, who is live now, events ahead, saved and recently watched videos
 * Saved under fx-term-watch (followed topics, saved videos, recent videos and searches), synced to the FYNX account by
 * saved-settings.js. Registers after studio-tv.js, whose single player it drives. Feed text goes in with textContent. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const X = T.Studio, TV = X?.TV; if (!TV) return;
  const {S, el, btn, signed, tone, finite} = T;
  const FEED = /(^|\.)vercel\.app$/.test(location.hostname) ? '/fn/feed.js' : 'https://fynxfinanceworld.vercel.app/fn/feed.js';
  const DAY = 86400000, clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

  /* --- topics --------------------------------------------------------------------------------------------------- *
   * rx: what a title must say. q: what FYNX searches for. syms: its markets. live: channels that cover it all day. */
  const TOPICS = [
    {k: 'stocks', l: 'Stocks today', q: 'stock market today', rx: /\b(stocks?|wall street|s&p|spx|nasdaq|dow|equit(y|ies)|closing bell|market (open|close|midday|wrap)|at the close|final takeaways|first moves|sell-?off|rally)\b/i, syms: ['^GSPC', '^IXIC', '^DJI', '^VIX'], live: ['bloomberg-tv', 'cnbc-tv', 'schwab-network', 'yahoo-finance', 'fox-business']},
    {k: 'ai', l: 'AI & chips', q: 'ai chip stocks', rx: /\b(ai|a\.i\.|artificial intelligence|chips?|chipmakers?|semiconductors?|nvidia|nvda|amd|broadcom|tsmc|intel|openai|anthropic|data cent(er|re)s?|gpus?)\b/i, syms: ['NVDA', 'AMD', 'AVGO', 'SMH'], live: ['bloomberg-tv', 'cnbc-tv', 'yahoo-finance']},
    {k: 'fed', l: 'Fed & rates', q: 'federal reserve interest rates', rx: /\b(fed|fomc|federal reserve|interest rates?|rate (cut|hike)s?|central banks?|ecb|bank of (england|japan)|boj|boe|treasur(y|ies)|yields?|bonds?)\b/i, syms: ['^TNX', '^FVX', 'DX-Y.NYB', 'TLT'], live: ['federal-reserve', 'bloomberg-tv', 'cnbc-tv']},
    {k: 'economy', l: 'Economy', q: 'us economy inflation jobs', rx: /\b(econom(y|ic|ics|ists?)|inflation|cpi|pce|gdp|jobs?|payrolls?|unemployment|recession|consumer (confidence|spending|prices)|retail sales)\b/i, syms: ['^GSPC', '^TNX', 'DX-Y.NYB', 'IWM'], live: ['bloomberg-tv', 'cnbc-tv', 'yahoo-finance']},
    {k: 'crypto', l: 'Crypto', q: 'bitcoin crypto', rx: /\b(crypto|bitcoin|btc|ethereum|ether|solana|stablecoins?|blockchain|coinbase|tokeni[sz]\w+)\b/i, syms: ['BTC-USD', 'ETH-USD', 'SOL-USD', 'IBIT'], live: ['bloomberg-tv', 'cnbc-tv', 'yahoo-finance']},
    {k: 'energy', l: 'Oil & energy', q: 'oil prices energy', rx: /\b(oil|crude|brent|wti|opec\+?|energy|natural gas|lng|uranium|nuclear|exxon|chevron|power demand)\b/i, syms: ['CL=F', 'BZ=F', 'NG=F', 'XLE'], live: ['bloomberg-tv', 'cnbc-international']},
    {k: 'gold', l: 'Gold & metals', q: 'gold price silver', rx: /\b(gold|silver|copper|platinum|precious metals?|miners?|mining|bullion)\b/i, syms: ['GC=F', 'SI=F', 'HG=F', 'GDX'], live: ['kitco-news', 'bloomberg-tv']},
    {k: 'fx', l: 'Dollar & FX', q: 'us dollar currency forex', rx: /\b(dollar|currenc(y|ies)|forex|fx|euro|yen|pound|sterling|yuan|rupee|franc|peso)\b/i, syms: ['DX-Y.NYB', 'EURUSD=X', 'JPY=X', 'GBPUSD=X'], live: ['bloomberg-tv', 'cnbc-international']},
    {k: 'earnings', l: 'Earnings', q: 'earnings results stock', rx: /\b(earnings|results|revenue|guidance|profits?|beats?|misses|quarter(ly)?|q[1-4])\b/i, syms: ['^GSPC', 'XLK', 'XLF', 'XLY'], live: ['cnbc-tv', 'schwab-network', 'yahoo-finance']},
    {k: 'deals', l: 'IPOs & deals', q: 'ipo merger acquisition', rx: /\b(ipos?|listing|debut|mergers?|acqui\w+|buyout|takeover|deal|private equity|going public)\b/i, syms: ['^IXIC', 'XLF', 'IWM', 'ARKK'], live: ['bloomberg-tv', 'cnbc-tv']},
    {k: 'policy', l: 'Trade & policy', q: 'tariffs trade policy congress markets', rx: /\b(tariffs?|trade (war|deal|talks)|sanctions?|export (controls?|curbs?|rules?|restrictions?)|congress|senate|white house|trump|treasury secretary|regulat\w+|tax(es)?|antitrust|sec)\b/i, syms: ['^GSPC', 'DX-Y.NYB', '000001.SS', 'CNY=X'], live: ['bloomberg-tv', 'fox-business', 'nbc-news', 'abc-news']},
    {k: 'options', l: 'Trading & options', q: 'options trading strategy', rx: /\b(options|traders?|trading|technicals?|volatility|vix|short sell\w+|hedg\w+|big 3|bull v|price target)\b/i, syms: ['^VIX', 'SPY', 'QQQ', 'NVDA'], live: ['schwab-network', 'cnbc-tv']},
    {k: 'housing', l: 'Housing', q: 'housing market mortgage rates', rx: /\b(housing|homes?|home ?builders?|mortgages?|real estate|property|rents?|reits?|apartments?)\b/i, syms: ['ITB', 'VNQ', '^TNX', 'XLRE'], live: ['cnbc-tv', 'bloomberg-tv']},
    {k: 'investing', l: 'Investing', q: 'where to invest etf portfolio', rx: /\b(invest(ing|ors?|ment)?|portfolio|etfs?|funds?|retire(ment)?|dividends?|savings?|money|wealth|diversif\w+)\b/i, syms: ['VTI', 'AGG', 'SCHD', 'GLD'], live: ['yahoo-finance', 'schwab-network', 'cnbc-tv']},
    {k: 'asia', l: 'Asia', q: 'asia markets china japan', rx: /\b(asia|china|chinese|japan|japanese|hong kong|korea|seoul|taiwan|singapore|nikkei|hang seng|beijing|tokyo)\b/i, syms: ['^N225', '^HSI', '000001.SS', '^KS11'], live: ['cnbc-international', 'cna', 'bloomberg-tv']},
    {k: 'india', l: 'India', q: 'india stock market nifty', rx: /\b(india|indian|nifty|sensex|rupee|rbi|mumbai|adani|reliance)\b/i, syms: ['^NSEI', 'INR=X', 'EPI', 'CL=F'], live: ['cnbc-tv18', 'et-now']},
    {k: 'europe', l: 'Europe', q: 'european markets ecb', rx: /\b(europe|european|uk|britain|london|germany|german|france|french|italy|eurozone|ftse|dax|berlin|paris)\b/i, syms: ['^STOXX50E', '^FTSE', '^GDAXI', 'EURUSD=X'], live: ['cnbc-international', 'euronews', 'bloomberg-tv']},
    {k: 'world', l: 'World news', q: 'world news markets', rx: /\b(world news|war|iran|israel|ukraine|russia|middle east|nato|summit|president|minister|election|missiles?)\b/i, syms: ['CL=F', 'GC=F', 'DX-Y.NYB', '^VIX'], live: ['al-jazeera', 'sky-news', 'dw-news', 'france-24', 'euronews', 'nbc-news', 'abc-news']}];
  const BY = Object.fromEntries(TOPICS.map(t => [t.k, t]));
  const START = ['stocks', 'ai', 'fed', 'crypto'];

  /* --- names in titles → markets --------------------------------------------------------------------------------- */
  const NAMES = [['NVDA', 'nvidia'], ['AAPL', 'apple'], ['MSFT', 'microsoft'], ['AMZN', 'amazon|aws'], ['GOOGL', 'google|alphabet'], ['META', 'meta(?= (stock|shares|rally|platforms|ai|earnings))|meta platforms|facebook'], ['TSLA', 'tesla'], ['AVGO', 'broadcom'], ['AMD', 'amd'], ['INTC', 'intel'], ['ORCL', 'oracle'], ['CRM', 'salesforce'], ['NFLX', 'netflix'], ['PLTR', 'palantir'], ['DIS', 'disney'],
    ['JPM', 'jp ?morgan'], ['BAC', "bank of america|bofa(?:'s|’s)?"], ['GS', 'goldman'], ['MS', 'morgan stanley'], ['C', 'citigroup'], ['BRK-B', 'berkshire|buffett'], ['V', 'visa'], ['MA', 'mastercard'], ['LLY', 'eli lilly'], ['UNH', 'unitedhealth'], ['WMT', 'walmart'], ['COST', 'costco'], ['TGT', 'target (stock|shares|corp)'], ['NKE', 'nike'], ['HD', 'home depot'], ['KO', 'coca-cola'], ['MCD', "mcdonald(?:'s|’s)"], ['SBUX', 'starbucks'],
    ['XOM', 'exxon'], ['CVX', 'chevron'], ['BA', 'boeing'], ['F', 'ford motor'], ['GM', 'general motors'], ['JBLU', 'jetblue'], ['FDX', 'fedex'], ['UPS', 'ups'], ['PAYX', 'paychex'], ['COIN', 'coinbase'], ['MSTR', 'microstrategy'], ['TSM', 'tsmc|taiwan semiconductor'], ['ASML', 'asml'], ['MU', 'micron'], ['ARM', 'arm holdings'], ['BABA', 'alibaba'], ['UBER', 'uber'], ['CCJ', 'cameco'],
    ['BTC-USD', 'bitcoin'], ['ETH-USD', 'ethereum|ether'], ['SOL-USD', 'solana'], ['GC=F', 'gold'], ['SI=F', 'silver'], ['HG=F', 'copper'], ['CL=F', 'oil|crude|wti'], ['BZ=F', 'brent'], ['NG=F', 'natural gas|lng'], ['^TNX', 'treasur(?:y|ies) yields?|10-year|bond yields?'], ['DX-Y.NYB', 'dollar'], ['^GSPC', 's&p 500|s&p|spx|stock market|stocks|wall street'], ['^IXIC', 'nasdaq'], ['^DJI', 'dow'], ['^VIX', 'vix|volatility'], ['^N225', 'nikkei|japanese stocks'], ['^FTSE', 'ftse'], ['^GDAXI', 'dax'], ['^HSI', 'hang seng'], ['^NSEI', 'nifty|sensex'], ['SMH', 'chip stocks|chipmakers|semiconductors?'], ['XBI', 'biotech']]
    .map(([s, rx]) => [s, new RegExp('(?:^|[^\\p{L}\\p{N}])(?:' + rx + ')(?![\\p{L}\\p{N}])', 'iu')]);
  // Upper-case words that are not tickers even when a stock has that symbol.
  const NOT = new Set('AI US UK EU UN AM PM TV CEO CFO COO CTO IPO ETF ETFS FED ECB GDP CPI PCE SEC FOMC LIVE NEW NOW ALL ARE BIG FOR THE AND ONE TWO DAY OUT CAN HAS WSJ NBC ABC CBS CNBC FBI CIA USA NATO OPEC NBA NFL MLB NASA CEOS EV EVS LNG ASA DNI HOW WHY WHO GOP DC NY LA SF KG YOU WAR OIL BANK CASH FAST REAL LOVE PLAY GOOD NEXT OPEN MAIN ON IT SO GO BE AT BY OR AN AS IS IN TO UP'.split(' '));
  let KNOWN = null, knownAsk = null, fallbackQuotes, fallbackSymbols, titleUniverse;
  const titleSymbols = new Map();
  function known() {
    if (KNOWN) return KNOWN;
    knownAsk ||= Promise.resolve(T.loadScanner?.()).then(d => { const st = d?.stocks, i = st?.fields?.indexOf('symbol'); if (st?.rows && i >= 0) { KNOWN = new Set(st.rows.map(r => String(r[i]).replace(/[./]/g, '-'))); Object.keys(T.MKQ()).forEach(s => KNOWN.add(s)); emit(); } else knownAsk = null; }).catch(() => { knownAsk = null; });
    const quotes = T.MKQ();
    if (quotes !== fallbackQuotes) {
      fallbackQuotes = quotes;
      fallbackSymbols = new Set(Object.keys(quotes));
    }
    return fallbackSymbols;
  }
  const emit = () => window.dispatchEvent(new CustomEvent('fynx:tv'));
  function markets(text, max = 4) {
    const found = [], add = s => { if (!found.includes(s)) found.push(s); }, t = String(text || ''), set = known();
    if (titleUniverse !== set) {
      titleUniverse = set;
      titleSymbols.clear();
    }
    const cached = titleSymbols.get(t);
    if (cached) return cached.slice(0, max);
    for (const m of t.matchAll(/(\$)?\b([A-Z]{2,5})\b/g)) if ((m[1] || (m[2].length >= 3 && !NOT.has(m[2]))) && set.has(m[2])) add(m[2]);
    for (const [s, rx] of NAMES) if (rx.test(t)) add(s);
    // Companies first, broad indices last.
    const broad = s => /^(\^GSPC|\^IXIC|\^DJI)$/.test(s) ? 1 : 0;
    const list = found.sort((a, b) => broad(a) - broad(b));
    if (titleSymbols.size >= 512) titleSymbols.delete(titleSymbols.keys().next().value);
    titleSymbols.set(t, list);
    return list.slice(0, max);
  }

  /* --- what the user keeps -------------------------------------------------------------------------------------- */
  const LIMITS = {topics: 12, later: 40, hist: 30, find: 8};
  const slim = v => ({id: v.id, title: clean(v.title, 140), source: clean(v.source, 24), publisher: clean(v.publisher || v.show, 28), publishedAt: String(v.publishedAt || '').slice(0, 24)});
  function kept() {
    const v = X.read('watch', null) || {}, vids = l => (Array.isArray(l) ? l : []).filter(x => /^[\w-]{11}$/.test(x?.id || '') && x.title);
    return {topics: (Array.isArray(v.topics) ? v.topics : START).map(x => clean(x, 40)).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).slice(0, LIMITS.topics),
      later: vids(v.later).slice(0, LIMITS.later).map(x => ({...slim(x)})), hist: vids(v.hist).slice(0, LIMITS.hist).map(x => ({...slim(x), at: Number(x.at) || 0, t: Number(x.t) || 0, d: Number(x.d) || 0})),
      find: (Array.isArray(v.find) ? v.find : []).map(x => clean(x, 60)).filter(Boolean).slice(0, LIMITS.find), open: v.open === true};
  }
  const keep = patch => { X.write('watch', {...kept(), ...patch}); emit(); };
  const saved = id => kept().later.some(v => v.id === id);
  const toggleSave = v => { const k = kept(); keep({later: saved(v.id) ? k.later.filter(x => x.id !== v.id) : [slim(v), ...k.later].slice(0, LIMITS.later)}); };
  const follows = key => kept().topics.includes(key);
  const toggleFollow = key => { const k = kept(); keep({topics: follows(key) ? k.topics.filter(x => x !== key) : [...k.topics.slice(-(LIMITS.topics - 1)), key]}); };
  TV.hooks.start = v => { const k = kept(), old = k.hist.find(x => x.id === v.id); keep({hist: [{...slim(v), at: Date.now(), t: old?.t || 0, d: old?.d || 0}, ...k.hist.filter(x => x.id !== v.id)].slice(0, LIMITS.hist)}); };
  TV.hooks.leave = (c, t, d) => { const k = kept(), h = k.hist.find(x => x.id === c.p.vid); if (!h || !finite(t)) return; const near = d && t > d - 15 ? 0 : Math.floor(t); if (near === h.t && Math.floor(d || 0) === h.d) return; h.t = near; h.d = Math.floor(d || 0); X.write('watch', k); };

  /* --- finding ---------------------------------------------------------------------------------------------------- */
  const fold = s => String(s || '').toLowerCase().replace(/[’‘]/g, "'");
  // "NVDA" also means Nvidia: a ticker or alias searches by the company's name too.
  function expand(q) {
    const raw = clean(q, 60), up = raw.toUpperCase().replace(/^\$/, ''), hit = /^[A-Z.\-=^]{1,10}$/.test(up) ? NAMES.find(([s]) => s === up || T.shortOf(s) === up) : null, named = hit || NAMES.find(([, rx]) => { const m = rx.exec(raw); return m && m[0].trim().length === raw.length; });
    const name = hit ? clean(X.label(hit[0]) === hit[0] ? T.nameOf(hit[0]) : T.nameOf(hit[0]), 40).toLowerCase().replace(/[,.]?\s+(inc|corp|corporation|company|co|plc|ltd)\b.*$/, '') : '';
    return {q: fold(raw), sym: named?.[0] || '', name: name && name !== fold(raw) ? name : '', remote: name && /^[A-Z]{1,5}$/.test(up) ? name : fold(raw.replace(/^\$/, ''))};
  }
  function score(v, x) {
    const title = fold(v.title), about = fold(v.description), words = x.q.split(' ').filter(Boolean);
    if (x.sym && (NAMES.find(([s]) => s === x.sym)[1].test(v.title) || (/^[A-Z]{2,5}$/.test(x.sym) && new RegExp('\\b' + x.sym + '\\b').test(v.title)))) return 10;
    if (x.name && title.includes(x.name)) return 10;
    if (title.includes(x.q)) return 9;
    const at = (text, w) => new RegExp('(^|[^\\p{L}\\p{N}])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'u').test(text);
    const inTitle = words.filter(w => at(title, w)).length, any = words.filter(w => at(title, w) || at(about, w) || at(fold(v.publisher + ' ' + v.show), w)).length;
    return any < words.length ? 0 : 3 + inTitle / words.length * 4;
  }
  const byNew = (a, b) => (b.live ? 1 : 0) - (a.live ? 1 : 0) || String(b.publishedAt).localeCompare(String(a.publishedAt));
  function merge(...lists) { const seen = new Set(); return lists.flat().filter(v => v && /^[\w-]{11}$/.test(v.id) && !seen.has(v.id) && seen.add(v.id)); }
  // Streams on air now as records that can be listed and played like any other video.
  const streams = () => TV.onAir().map(({ch, stream}) => stream ? {...stream, live: true, show: ch.name, source: ch.id} : null).filter(Boolean);
  const REMOTE = new Map(); // query → {at, items, req, failed}
  function remote(q) {
    const hit = REMOTE.get(q); if (hit && (hit.req || Date.now() - hit.at < (hit.failed ? 30000 : 300000))) return hit.req || Promise.resolve(hit.items);
    const o = {at: Date.now(), items: hit?.items || [], failed: false};
    o.req = T.getJSON(`${FEED}?kind=watch&q=${encodeURIComponent(q)}`, {timeout: 25000}).then(d => { if (Array.isArray(d?.items)) o.items = d.items; else o.failed = true; }).catch(() => { o.failed = true; }).then(() => { o.req = null; o.at = Date.now(); if (REMOTE.size > 40) REMOTE.delete(REMOTE.keys().next().value); return o.items; });
    REMOTE.set(q, o); return o.req;
  }
  const remoteState = q => { const h = REMOTE.get(q); return !h ? 'none' : h.req ? 'busy' : h.failed ? 'failed' : 'done'; };
  /* A subject is one of the topics, a search the user typed, or the market in FOCUS mode. */
  function subject(key) {
    const t = BY[key]; if (t) return {key, label: t.l, topic: t, remote: t.q, test: v => t.rx.test(v.title), syms: t.syms};
    const x = expand(key); return {key, label: clean(key, 40), remote: x.remote, x, test: v => score(v, x) >= 7, syms: x.sym ? [x.sym] : markets(key)};
  }
  function results(key) {
    const s = subject(key), extra = REMOTE.get(s.remote)?.items || [], pool = merge(streams(), TV.library());
    const list = s.topic ? merge(pool.filter(s.test), extra.filter(v => v.live || s.test(v) || s.test({title: v.description || ''}))) : merge(pool.map(v => [score(v, s.x), v]).filter(r => r[0] > 0).sort((a, b) => b[0] - a[0]).map(r => r[1]), extra);
    const live = list.filter(v => v.live), rest = list.filter(v => !v.live).sort(byNew);
    // Channels that cover the subject all day, when they are on air but not showing something about it by name.
    const cover = (s.topic?.live || (s.syms.length ? ['bloomberg-tv', 'cnbc-tv', 'schwab-network'] : [])).map(id => streams().find(v => v.source === id)).filter(v => v && !live.some(l => l.id === v.id));
    return {...s, live, cover, recent: rest.filter(v => Date.now() - Date.parse(v.publishedAt) < 7 * DAY), older: rest.filter(v => Date.now() - Date.parse(v.publishedAt) >= 7 * DAY)};
  }
  const fresh = key => { const s = subject(key); return TV.library().filter(v => Date.now() - Date.parse(v.publishedAt) < DAY && s.test(v)).length; };
  // Play a subject non-stop: a stream about it first, then its newest videos; new ones join while it plays.
  function playSubject(key, {sound = true} = {}) {
    const go = () => { const r = results(key), list = [...r.live, ...r.recent, ...r.older].slice(0, 40); return list.length && TV.playQueue(list, {label: r.label, key, sound}); };
    const ok = go(), q = subject(key).remote;
    remote(q).then(() => { if (!ok) go() || emit(); else { const r = results(key); TV.refill(key, [...r.live, ...r.recent].slice(0, 20)); emit(); } });
    return ok;
  }

  /* --- one shared state for the desk panel and the page ----------------------------------------------------------- */
  const V = {key: '', q: '', open: kept().open, tab: 'list'};
  function choose(key, {play = false} = {}) {
    V.key = clean(key, 60); V.q = BY[key] ? '' : V.key; if (V.key) setOpen(true);
    if (V.key && !BY[V.key]) { const k = kept(); keep({find: [V.key, ...k.find.filter(x => fold(x) !== fold(V.key))].slice(0, LIMITS.find)}); }
    if (play) playSubject(V.key); else if (V.key) remote(subject(V.key).remote).then(emit);
    emit();
  }
  function setOpen(o) { if (V.open === o) return; V.open = o; keep({open: o}); }

  /* --- pieces ------------------------------------------------------------------------------------------------------- */
  const iconBtn = (name, cls, on, label) => { const b = btn('', cls, on, label); b.title = label; b.append(X.icon(name, 12)); return b; };
  function searchBox({page = false} = {}) {
    const f = el('form', 'stx-search' + (page ? ' big' : '')); f.setAttribute('role', 'search');
    const i = el('input'); i.type = 'search'; i.maxLength = 60; i.autocomplete = 'off'; i.spellcheck = false; i.enterKeyHint = 'search'; i.value = V.q;
    i.placeholder = page ? 'Search live TV and videos: Nvidia, rate cuts, bitcoin, Jamie Dimon, uranium…' : 'Watch anything in finance: Nvidia, rate cuts, bitcoin…'; i.setAttribute('aria-label', 'Search live TV and finance videos');
    const x = iconBtn('close', 'stx-clear', () => { i.value = ''; V.key = V.q = ''; emit(); i.focus(); }, 'Clear the search'); x.hidden = !V.q;
    const go = el('button', 'stx-go', 'Search'); go.type = 'submit';
    f.append(X.icon('search', 14), i, x, go);
    let wait = 0;
    i.addEventListener('input', () => {
      x.hidden = !i.value; clearTimeout(wait);
      wait = setTimeout(() => { V.q = clean(i.value, 60); V.key = V.q.length > 1 ? V.q : ''; if (V.key) { setOpen(true); V.tab = 'list'; } emit(); if (V.key.length > 2) wait = setTimeout(() => remote(subject(V.key).remote).then(emit), 600); }, 140);
    });
    i.addEventListener('keydown', e => { if (e.key === 'Escape' && i.value) { e.stopPropagation(); e.preventDefault(); x.click(); } if (e.key === 'ArrowDown') { const r = f.closest('.stv-pan, .stx-page')?.querySelector('.stx-row-b, .stx-card-b'); if (r) { e.preventDefault(); r.focus(); } } });
    f.addEventListener('submit', e => { e.preventDefault(); clearTimeout(wait); const q = clean(i.value, 60); if (q.length > 1) { V.tab = 'list'; choose(q); } });
    return f;
  }
  function topicChips({all = false} = {}) {
    const row = el('div', 'stx-topics'); row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Topics to watch');
    const mine = kept().topics, keys = [...(S.sym ? [T.shortOf(S.sym.symbol)] : []), ...mine, ...TOPICS.map(t => t.k).filter(k => !mine.includes(k))].filter((k, i, a) => a.indexOf(k) === i);
    const on = streams();
    for (const k of keys) {
      const s = subject(k), n = fresh(k), live = on.some(s.test), cur = TV.queue.key === k && TV.current;
      const b = btn('', 'stx-topic' + (cur ? ' on' : V.key === k ? ' sel' : '') + (mine.includes(k) ? ' mine' : ''), () => { V.tab = 'list'; choose(k, {play: true}); }, `Watch ${s.label}${live ? ', live now' : ''}${n ? `, ${n} new in 24 hours` : ''}`);
      b.setAttribute('aria-pressed', String(!!cur)); b.title = `Play ${s.label} non-stop`;
      if (live) b.append(el('i', 'stx-dot')); b.append(el('span', '', s.label)); if (n) b.append(el('small', '', String(n))); row.append(b);
    }
    return row;
  }
  const when = v => v.live ? (v.viewers ? `${v.viewers.toLocaleString('en-US')} watching` : 'On air now') : T.ago(v.publishedAt);
  function thumb(v) {
    const th = el('span', 'stx-th'), im = el('img'); im.alt = ''; im.loading = 'lazy'; im.referrerPolicy = 'no-referrer'; im.src = `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`; im.onerror = () => im.remove(); th.append(im);
    if (v.live) th.append(el('b', 'stv-badge live', 'LIVE')); else if (v.length) th.append(el('em', '', v.length));
    const h = v.d ? v : kept().hist.find(x => x.id === v.id); if (h?.t && h.d) { const p = el('i', 'stx-prog'); p.style.width = Math.min(100, h.t / h.d * 100).toFixed(0) + '%'; th.append(p); }
    return th;
  }
  const playFrom = (list, i, label, key) => { const v = list[i], h = kept().hist.find(x => x.id === v.id); TV.playQueue(list, {at: i, label, key, sound: true, start: v.live ? 0 : h?.t || 0}); };
  const saveBtn = v => { const on = saved(v.id), b = iconBtn('save', 'stx-save' + (on ? ' on' : ''), e => { e.stopPropagation(); toggleSave(v); }, on ? 'Remove from saved videos' : 'Save for later'); b.setAttribute('aria-pressed', String(on)); return b; };
  function row(v, onPlay) {
    const w = el('div', 'stx-row' + (TV.current?.p.vid === v.id ? ' on' : '')), b = btn('', 'stx-row-b', onPlay, `Play: ${v.title}`), t = el('span', 'stx-row-t');
    t.append(el('b', '', v.title), el('small', '', `${v.publisher || v.show} · ${when(v)}`)); b.append(thumb(v), t); w.append(b); if (!v.live) w.append(saveBtn(v)); return w;
  }
  function card(v, onPlay) {
    const w = el('div', 'stx-card' + (TV.current?.p.vid === v.id ? ' on' : '')), b = btn('', 'stx-card-b', onPlay, `Play: ${v.title}`);
    b.append(thumb(v), el('small', '', `${v.publisher || v.show} · ${v.live ? when(v) : T.ago(v.publishedAt)}`), el('span', 'stx-card-t', v.title)); w.append(b); if (!v.live) w.append(saveBtn(v)); return w;
  }
  // The markets a video talks about, each with its quote; opens the market.
  function chips(syms) {
    const out = el('span', 'stx-mk'); X.wantQuotes(syms).then(got => { if (got && out.isConnected) emit(); });
    for (const s of syms) { const q = X.quote(s), b = btn('', 'stx-m', () => T.openPage('des', s), `${X.label(s)}: open the market`); b.append(el('b', '', T.shortOf(s))); if (q) b.append(el('span', 'fx-num ' + tone(q.changePercent), X.isYield(s) && finite(X.chgAbs(q)) ? signed(X.chgAbs(q) * 100, 1, 'bp') : signed(q.changePercent, 2, '%'))); out.append(b); }
    return out;
  }
  function context(c) {
    const line = el('div', 'stv-now-s'), video = c.p.kind === 'video' || c.p.kind === 'replay';
    const from = video ? markets(c.p.title + ' ' + (c.p.about || '').slice(0, 160)) : markets(c.p.title);
    line.append(el('span', '', `${c.ch.name}${c.p.at ? ' · ' + T.ago(c.p.at) : ''}`));
    const syms = from.length ? from : TV.queue.key ? subject(TV.queue.key).syms.slice(0, 4) : [];
    if (syms.length) line.append(el('span', 'stx-in', from.length ? 'In this video' : 'Markets'), chips(syms));
    return line;
  }

  /* --- the list beside the player ------------------------------------------------------------------------------------ */
  function status(key) {
    const st = remoteState(subject(key).remote);
    return st === 'busy' ? 'Searching live streams and publisher archives…' : st === 'failed' ? 'Showing the FYNX video library. The wider search is not answering right now.' : '';
  }
  const youtube = q => T.link('Search YouTube', 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q), 'st-lnk');
  function group(host, title, list, r, all) { if (!list.length) return; host.append(el('h3', 'stx-h', title)); list.forEach(v => host.append(row(v, () => playFrom(all, all.indexOf(v), r.label, r.key)))); }
  function drawResults(host) {
    const r = results(V.key), all = [...r.live, ...r.recent, ...r.older].slice(0, 60);
    const head = el('div', 'stx-lh'), on = follows(V.key);
    head.append(el('b', '', r.label), all.length ? btn('Play all', 'stx-act', () => playSubject(V.key), `Play every video about ${r.label}`) : '', (() => { const b = btn(on ? 'Following' : 'Follow', 'stx-act' + (on ? ' on' : ''), () => toggleFollow(V.key), on ? `Stop following ${r.label}` : `Follow ${r.label}`); b.prepend(X.icon(on ? 'check' : 'star', 11)); b.setAttribute('aria-pressed', String(on)); return b; })());
    host.append(head);
    group(host, 'Live now', r.live, r, all);
    if (r.cover.length && r.live.length < 3) { host.append(el('h3', 'stx-h', 'Live channels that cover this')); r.cover.slice(0, 2).forEach(v => host.append(row(v, () => TV.play(v.source, {sound: true})))); }
    group(host, 'This week', r.recent.slice(0, 25), r, all);
    group(host, 'Earlier', r.older.slice(0, 20), r, all);
    const msg = status(V.key); if (msg) { const p = el('p', 'stx-msg', msg); p.setAttribute('role', 'status'); host.append(p); }
    else if (!all.length) { const p = el('p', 'fx-empty', `Nothing about “${r.label}” from the publishers FYNX follows yet. Try a company, person or theme, or `); p.append(youtube(V.q || r.label)); host.append(p); }
  }
  function drawQueue(host) {
    const Q = TV.queue, next = Q.items.slice(Q.i + 1, Q.i + 21), head = el('div', 'stx-lh');
    head.append(el('b', '', Q.label || 'Up next')); const a = btn(TV.options.auto ? 'Autoplay on' : 'Autoplay off', 'stx-act' + (TV.options.auto ? ' on' : ''), () => { TV.options.auto = !TV.options.auto; TV.saveOptions(); emit(); }, 'Play the next video automatically'); a.setAttribute('aria-pressed', String(TV.options.auto)); head.append(a); host.append(head);
    if (!next.length) { host.append(el('p', 'fx-empty', Q.items.length ? 'This is the last video in the queue.' : 'Pick a topic and its videos play here one after another.')); }
    next.forEach((v, k) => host.append(row(v, () => TV.step(k + 1))));
  }
  function drawSaved(host) {
    const k = kept();
    const part = (t, list) => { if (!list.length) return; host.append(el('h3', 'stx-h', t)); list.forEach((v, i) => host.append(row(v, () => playFrom(list, i, t)))); };
    part('Saved for later', k.later); part('Recently watched', k.hist);
    if (!k.later.length && !k.hist.length) host.append(el('p', 'fx-empty', 'Save a video with the bookmark and it waits for you here, on every device you sign in on.'));
  }
  const forYou = max => { const tests = kept().topics.map(k => subject(k)); return TV.library().filter(v => tests.some(t => t.test(v))).slice(0, max); };
  function drawList(host, {page = false} = {}) {
    host.replaceChildren();
    const tabs = el('div', 'stx-tabs'), queue = TV.queue.items.length > 1;
    for (const [k, l] of [['list', 'Results'], ['next', 'Up next'], ['saved', 'Saved']]) { if (k === 'next' && !queue) continue; const b = btn(l, V.tab === k ? 'on' : '', () => { V.tab = k; emit(); }); b.setAttribute('aria-pressed', String(V.tab === k)); tabs.append(b); }
    if (!page) tabs.append(iconBtn('close', 'stx-x', () => { setOpen(false); emit(); }, 'Close the list'));
    const body = el('div', 'stx-scroll'); host.append(tabs, body);
    if (V.tab === 'next' && queue) drawQueue(body); else if (V.tab === 'saved') drawSaved(body);
    else if (V.key) drawResults(body);
    else {
      const on = streams(), mine = forYou(14), rest = TV.library().filter(v => !mine.some(m => m.id === v.id)).slice(0, 20);
      if (on.length) { body.append(el('h3', 'stx-h', 'Live now')); on.forEach(v => body.append(row(v, () => TV.play(v.source, {sound: true})))); }
      for (const [t, l] of [['From your topics', mine], ['Newest videos', rest]]) if (l.length) { body.append(el('h3', 'stx-h', t)); l.forEach((v, i) => body.append(row(v, () => playFrom(l, i, t)))); }
      if (!mine.length && !rest.length) body.append(el('p', 'fx-empty', 'Loading the video library…'));
    }
  }

  /* --- inside the TV panel and above the TV wall --------------------------------------------------------------------- */
  let panel = null; // {box, topics, side, body}
  function mount(host, body) {
    const box = el('div', 'stx-bar'), line = el('div', 'stx-line'), topics = el('div', 'stx-topics-w'), side = el('div', 'stx-side'); side.setAttribute('aria-label', 'Videos'); side.setAttribute('role', 'region');
    const list = iconBtn('list', 'stx-list', () => { setOpen(!V.open); emit(); }, 'Show or hide the video list');
    line.append(searchBox(), list, btn('Watch page ▸', 'tp-link stx-more', () => T.openPage('watch', V.key || undefined), 'Open the Watch page'));
    box.append(line, topics); host.append(box); body.append(side); panel = {topics, side, body, list}; paint();
  }
  function paintKeep(node, draw) { // redraw without losing the scroll position or the focused row
    const sc = node.querySelector('.stx-scroll, .stx-topics'), y = sc?.scrollTop || 0, x = sc?.scrollLeft || 0, f = node.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null;
    draw(); const s2 = node.querySelector('.stx-scroll, .stx-topics'); if (s2) { s2.scrollTop = y; s2.scrollLeft = x; }
    if (f) [...node.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === f)?.focus({preventScroll: true});
  }
  function paint() {
    if (!panel) return; if (panel.painted && !panel.body.isConnected) { panel = null; return; } panel.painted = true;
    paintKeep(panel.topics, () => panel.topics.replaceChildren(topicChips()));
    panel.body.classList.toggle('open', V.open); panel.side.hidden = !V.open; panel.list.classList.toggle('on', V.open); panel.list.setAttribute('aria-pressed', String(V.open));
    if (V.open) paintKeep(panel.side, () => drawList(panel.side));
  }
  function strip() { const w = el('div', 'stx-strip'); w.append(btn('', 'stx-find', () => T.openPage('watch'), 'Search live TV and videos')); w.firstChild.append(X.icon('search', 13), el('span', '', 'Search a topic to watch')); const t = topicChips(); w.append(t); return w; }

  /* --- WATCH page ------------------------------------------------------------------------------------------------------- */
  // Speeches, press conferences and decisions ahead, with the channel that usually carries them.
  function ahead() {
    const now = Date.now(), who = [['USD', /\b(fed|fomc|powell|waller|jefferson|bowman)\b/i, 'federal-reserve']];
    const ev = (S.calendar?.events || []).filter(e => Date.parse(e.time) > now - 30 * 60000 && (e.impact === 'high' || /speak|speech|testif|press conference|statement|decision|rate/i.test(e.title)))
      .map(e => ({t: Date.parse(e.time), title: e.title, sub: `${e.currency}${e.impact ? ' · ' + e.impact + ' impact' : ''}`, ch: who.find(w => w[1].test(e.title))?.[2] || (e.currency === 'INR' ? 'cnbc-tv18' : 'bloomberg-tv')}));
    for (const b of S.schedule?.banks || []) { const n = T.M?.nextDecision?.(b), t = n && Date.parse(n.time || n.date + 'T18:00:00Z'); if (t > now && t < now + 45 * DAY && !ev.some(e => Math.abs(e.t - t) < DAY && e.title.includes(b.short))) ev.push({t, day: !n.time, title: `${b.name} rate decision`, sub: `${b.currency} · central bank`, ch: b.currency === 'USD' ? 'federal-reserve' : 'bloomberg-tv'}); }
    return ev.sort((a, b) => a.t - b.t).slice(0, 6);
  }
  const until = t => { const m = Math.round((t - Date.now()) / 60000); return m <= 0 ? 'now' : m < 60 ? `in ${m}m` : m < 1440 ? `in ${Math.floor(m / 60)}h ${m % 60}m` : `in ${Math.round(m / 1440)}d`; };
  const F = {scope: 'all', pub: '', sort: 'new'};
  PG?.add('watch', 'Watch', (host, arg, alive) => {
    if (typeof arg === 'string' && arg.trim() && arg !== V.key) { V.key = clean(BY[arg.toLowerCase()] ? arg.toLowerCase() : arg, 60); V.q = BY[V.key] ? '' : V.key; remote(subject(V.key).remote).then(emit); }
    PG.setHead('WATCH', 'Watch', 'Search live TV and videos on anything in finance · follow topics · plays while you work');
    const root = el('div', 'stx-page'); host.append(root);
    const search = el('div', 'stx-hero'), recent = el('div', 'stx-recent'), topics = el('div', 'stx-topics-w'); search.append(searchBox({page: true}), recent); root.append(search, topics);
    const split = el('div', 'stx-split'), left = el('div', 'stx-left'), main = el('div', 'stx-main'), now = el('div', 'stv-now'), side = el('div', 'stx-queue');
    left.append(main, now); split.append(left, side); root.append(split);
    const found = el('section', 'stx-sec'), live = el('section', 'stx-sec'), plan = el('section', 'stx-sec'), mine = el('section', 'stx-sec'); root.append(found, live, plan, mine);
    const title = (sec, t, ...more) => { const h = el('div', 'stx-sh'); h.append(el('h2', '', t), ...more); sec.append(h); };
    let playing = null;
    const screen = () => { const id = TV.current ? 'on' : 'off'; if (id === playing) return; playing = id; main.replaceChildren(); if (TV.current) TV.attach(main); else TV.poster(main, {big: true}); };
    const segs = (items, cur, on) => { const g = el('div', 'stw-seg'); for (const [k, l] of items) { const b = btn(l, k === cur ? 'on' : '', () => { on(k); emit(); }); b.setAttribute('aria-pressed', String(k === cur)); g.append(b); } return g; };
    function drawFound() {
      found.replaceChildren();
      const r = V.key ? results(V.key) : null, all = r ? [...r.live, ...r.recent, ...r.older] : merge(TV.library());
      let list = all.filter(v => F.scope === 'live' ? v.live : F.scope === 'week' ? v.live || Date.now() - Date.parse(v.publishedAt) < 7 * DAY : true);
      const pubs = [...new Set(list.map(v => v.publisher || v.show))].sort(); if (F.pub && !pubs.includes(F.pub)) F.pub = ''; if (F.pub) list = list.filter(v => (v.publisher || v.show) === F.pub);
      if (F.sort === 'best' && r?.x) list = list.map(v => [score(v, r.x) + (v.live ? 5 : 0), v]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
      const tools = [segs([['all', 'All'], ['live', 'Live'], ['week', 'This week']], F.scope, k => { F.scope = k; })];
      if (r?.x) tools.push(segs([['new', 'Newest'], ['best', 'Best match']], F.sort, k => { F.sort = k; }));
      if (pubs.length > 1) { const sel = el('select', 'stx-pub'); sel.setAttribute('aria-label', 'Publisher'); [['', 'All publishers'], ...pubs.map(p => [p, p])].forEach(([v, l]) => { const o = el('option', '', l); o.value = v; o.selected = v === F.pub; sel.append(o); }); sel.addEventListener('change', () => { F.pub = sel.value; emit(); }); tools.push(sel); }
      if (r) { const on = follows(V.key), b = btn(on ? 'Following' : 'Follow', 'stx-act' + (on ? ' on' : ''), () => toggleFollow(V.key), on ? `Stop following ${r.label}` : `Follow ${r.label}`); b.prepend(X.icon(on ? 'check' : 'star', 11)); b.setAttribute('aria-pressed', String(on)); if (list.length) tools.push(btn('Play all', 'stx-act', () => TV.playQueue(list, {label: r.label, key: V.key, sound: true}), `Play every video about ${r.label}`)); tools.push(b); }
      title(found, r ? r.label : 'Newest videos', el('span', 'stx-n', `${list.length} video${list.length === 1 ? '' : 's'}`), ...tools);
      if (r && r.syms.length) { const m = el('div', 'stx-ctx'); m.append(el('span', 'stx-in', 'Markets'), chips(r.syms)); found.append(m); }
      const msg = V.key ? status(V.key) : ''; if (msg) { const p = el('p', 'stx-msg', msg); p.setAttribute('role', 'status'); found.append(p); }
      const shown = list.slice(0, 30), g = el('div', 'stx-cards'); shown.forEach((v, i) => g.append(card(v, () => { playFrom(shown, i, r?.label || 'Newest videos', V.key); toTop(); }))); found.append(g);
      if (!list.length && !msg) { const p = el('p', 'fx-empty', F.scope === 'live' ? 'No stream about this is on air right now. The channels below are live. ' : 'Nothing here yet from the publishers FYNX follows. Try a company, person or theme, or '); if (F.scope !== 'live' && V.key) p.append(youtube(V.q || r.label)); found.append(p); }
    }
    const toTop = () => host.closest('.fx-page-body')?.scrollTo?.({top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
    function drawLive() {
      live.replaceChildren(); const on = TV.onAir(), other = TV.channels.filter(c => !on.some(o => o.ch.id === c.id));
      title(live, 'On air now', el('span', 'stx-n', on.length ? `${on.length} channel${on.length === 1 ? '' : 's'}` : ''));
      const g = el('div', 'stx-cards'); on.forEach(({ch, stream}) => g.append(card(stream ? {...stream, live: true, publisher: ch.name} : {id: '', title: ch.name, publisher: ch.name, live: true}, () => { TV.play(ch.id, {sound: true}); toTop(); }))); if (on.length) live.append(g);
      const more = el('div', 'stx-other'); more.append(el('span', 'stx-in', on.length ? 'Other channels' : 'Channels')); other.forEach(c => more.append(btn(c.name, 'stx-ch', () => { TV.play(c.id, {sound: true}); toTop(); }, `${c.name}${TV.status(c) === 'offline' ? ': off air, plays the latest broadcast' : ''}`))); if (other.length) live.append(more);
    }
    function drawPlan() {
      plan.replaceChildren(); const list = ahead(); if (!list.length) return;
      title(plan, 'Coming up to watch'); const g = el('div', 'stx-plan');
      list.forEach(e => { const c = TV.find(e.ch), d = el('div', 'stx-ev'); d.append(el('b', 'fx-num', until(e.t)), el('span', 'stx-ev-t', e.title), el('small', '', `${new Date(e.t).toLocaleString([], {weekday: 'short', month: 'short', day: 'numeric', ...(e.day ? {} : {hour: 'numeric', minute: '2-digit'})})} · ${e.sub}`), btn(`Watch on ${c.name}`, 'stx-act', () => { TV.play(e.ch, {sound: true}); toTop(); })); g.append(d); });
      plan.append(g);
    }
    function drawMine() {
      mine.replaceChildren(); const k = kept();
      for (const [t, list, key] of [['Saved for later', k.later, 'later'], ['Recently watched', k.hist.slice(0, 12), 'hist']]) { if (!list.length) continue; title(mine, t, btn('Clear', 'st-lnk', () => keep({[key]: []}), `Clear ${t.toLowerCase()}`)); const g = el('div', 'stx-cards'); list.forEach((v, i) => g.append(card(v, () => { playFrom(list, i, t); toTop(); }))); mine.append(g); }
      mine.append(X.saveChip());
    }
    const drawSide = () => drawList(side, {page: true});
    const draw = () => {
      if (!alive()) { window.removeEventListener('fynx:tv', later); return; }
      paintKeep(topics, () => topics.replaceChildren(topicChips())); screen(); now.replaceChildren(...TV.nowInfo({wall: true}));
      recent.replaceChildren(); const k = kept().find; if (k.length) { recent.append(el('span', 'stx-in', 'Recent')); k.slice(0, 6).forEach(q => recent.append(btn(q, 'stx-ch', () => { V.q = q; const i = search.querySelector('input'); if (i) i.value = q; choose(q); }))); }
      for (const [n, f] of [[side, drawSide], [found, drawFound], [live, drawLive], [plan, drawPlan], [mine, drawMine]]) paintKeep(n, f);
    };
    let raf = 0; const later = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; draw(); }); };
    window.addEventListener('fynx:tv', later); draw(); TV.loadMedia();
    root.append(PG.sourceNote('Videos and streams play in YouTube’s player and belong to their publishers. FYNX search only returns the news and market channels it follows, matched by channel ID, so signal sellers and copycat streams stay out. Markets under a video are names found in its title and description. Prices are delayed.'));
  });

  /* --- WATCH panel: your topics on any desk ------------------------------------------------------------------------------ */
  let deskTab = 'topics';
  function renderWatch() {
    const host = T.panel('watch'); T.tabs('watch-tabs', [['topics', 'MY TOPICS'], ['live', 'LIVE'], ['saved', 'SAVED']], deskTab, v => { deskTab = v; T.R('watch'); });
    const add = (list, label) => list.forEach((v, i) => host.append(row(v, () => v.live ? TV.play(v.source, {sound: true}) : playFrom(list, i, label))));
    if (deskTab === 'live') { const l = streams(); add(l); if (!l.length) host.append(el('p', 'fx-empty', 'No channel has confirmed a live stream yet. Open TV to try one.')); }
    else if (deskTab === 'saved') drawSaved(host);
    else { const l = forYou(25); add(l, 'Your topics'); if (!l.length) host.append(el('p', 'fx-empty', 'Loading videos on your topics…')); }
    T.setText('n-watch', `${kept().topics.length} topics`);
  }
  // Videos about a set of markets (the watchlist panel shows them under the user's list).
  function forMarkets(syms, max = 4) {
    const set = new Set(syms.filter(s => !/^(\^GSPC|\^IXIC|\^DJI)$/.test(s))), l = TV.library().filter(v => Date.now() - Date.parse(v.publishedAt) < 7 * DAY && markets(v.title, 6).some(s => set.has(s))).slice(0, max);
    if (!l.length) return null;
    const w = el('div', 'stx-mine'); w.append(el('h3', 'stx-h', 'Watch: your markets in the news')); l.forEach((v, i) => w.append(row(v, () => playFrom(l, i, 'Your markets')))); return w;
  }

  /* --- register ------------------------------------------------------------------------------------------------------------ */
  X.Watch = {mount, context, strip, forMarkets, choose, results, subject, markets, expand, kept, playSubject, topics: TOPICS};
  T.PANELS.watch = ['WATCH', 'Videos on your topics', 'watch']; T.PANEL_DESC.watch = 'The newest videos on the topics you follow, who is live now, and what you saved'; T.LINK_LABEL.watch = 'Search'; T.RENDER.watch = renderWatch; T.TABBED.add('watch'); X.group('watch');
  if (PG) T.PAGE_NAMES.push('WATCH');
  let raf = 0; window.addEventListener('fynx:tv', () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; paint(); if (X.on('b-watch')) T.R('watch'); }); });
  let mediaAt = 0; window.addEventListener('fynx:tv', () => { if (TV.media.at !== mediaAt) { mediaAt = TV.media.at; if (X.on('b-mywl')) T.R('mywl'); } });
  // While a topic plays, look for newer videos and streams about it.
  X.every(5 * 60000, () => { const k = TV.queue.key; if (k) remote(subject(k).remote).then(() => { const r = results(k); TV.refill(k, [...r.live, ...r.recent].filter(v => v.live || Date.now() - Date.parse(v.publishedAt) < DAY)); }); }, () => !!TV.queue.key);
});
