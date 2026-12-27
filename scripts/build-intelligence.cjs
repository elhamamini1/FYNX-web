#!/usr/bin/env node
'use strict';
/* FYNX Intelligence publisher.
 * 1. Reads headline metadata from the FYNX news service (publisher RSS feeds / news services).
 * 2. Groups reports of the same event.  3. Links each story to markets and companies it names.
 * 4. Computes market data, rates context and dated catalysts from FYNX's public data snapshots.
 * 5. Keeps weak or repetitive groups in the feed. 6. Holds sensitive stories for review.
 * 7. Writes article records (intelligence/data), static pages and an Intelligence sitemap.
 * Usage: node scripts/build-intelligence.cjs [--offline <dir with feeds.json>] */
const fs = require('node:fs/promises'), path = require('node:path'), {createHash} = require('node:crypto');
const Reader = require('../backend/news-reader.cjs');
const E = require('./intelligence/entities.cjs'), A = require('./intelligence/analysis.cjs'), R = require('./intelligence/render.cjs');
const P = require('./intelligence/publication.cjs');
const Editorial = require('./intelligence/editorial.cjs');
const Events = require('./intelligence/events.cjs');
const reviews = require('../content/intelligence-reviews.json');

const ROOT = path.resolve(__dirname, '..'), OUT = path.join(ROOT, 'intelligence'), DATA = path.join(OUT, 'data');
const FEED = 'https://us-central1-fynx-c7a28.cloudfunctions.net/webMarketFeed';
const REPOSITORY='elhamamini1/FYNX-web';
// A temporary raw-host error should not discard a healthy feed. Read the same
// branch and file through GitHub Contents, never the default branch or a fixture.
async function snapshotFile(file, request=fetch, pause=sleep) {
  const [ref,name]=file.split('/');
  const raw='https://raw.githubusercontent.com/'+REPOSITORY+'/'+file;
  const api='https://api.github.com/repos/'+REPOSITORY+'/contents/'+name+'?ref='+ref;
  for (const [attempt,url] of [raw,api,raw].entries()) {
    try {
      const response=await request(url,{headers:{Accept:'application/vnd.github.raw+json','User-Agent':'FYNX-Intelligence/1.0'},signal:AbortSignal.timeout(18000)});
      if (!response.ok) throw Object.assign(Error('HTTP '+response.status),{status:response.status});
      const data=await response.json();
      if (name==='markets.json' && (!data?.quotes || !Object.keys(data.quotes).length)) throw Error('Empty market snapshot');
      return data;
    } catch(error) {
      if(attempt===2 || (error.status>=400 && error.status<500 && ![408,429].includes(error.status))) throw error;
      console.warn('Snapshot retry',file,attempt+1,error.status||error.name);
      await pause(500*(attempt+1));
    }
  }
}
const EDITIONS = ['us', 'global', 'uk', 'europe', 'asia'];
const CATEGORIES = ['all', 'stocks', 'forex', 'crypto', 'macro', 'commodities', 'finance', 'economics', 'technology', 'energy', 'industries'];
const DAY = 86400000, KEEP_DAYS = 21, RECHECK_HOURS = 36, MAX_NEW = Number(process.env.INTELLIGENCE_MAX_NEW || 30), MAX_RECORDS = 600;
// The published Intelligence page has a stricter attributed-source excerpt limit
// than the upstream reader's private evidence brief. Keep complete sentences.
const MAX_PUBLISHED_EXCERPT_WORDS = 31;
const sourceWords = text => typeof text === 'string' ? text.trim().split(/\s+/).filter(Boolean).length : 0;
// Some saved articles are older than the 36-hour refresh window and therefore
// never reach reusableExcerpt(). Clean the persisted records before building
// pages so one legacy long quote cannot block the entire daily publication.
function sanitizeStoredExcerpts(records, now = Date.now()) {
  for (const record of records.values()) {
    const excerpt = record.excerpt;
    if (!excerpt) continue;
    const text = excerpt.text, expiry = Date.parse(excerpt.expiresAt);
    // Old records outside the refresh window still render their saved excerpt.
    // Never publish expired, truncated, ellipsized or otherwise invalid quotes.
    if (typeof text !== 'string' || sourceWords(text) === 0 ||
        sourceWords(text) > MAX_PUBLISHED_EXCERPT_WORDS ||
        !/[.!]["”’')]*$/.test(text) || /[\u2026]|\.\.\./.test(text) ||
        !Number.isFinite(expiry) || expiry <= now) {
      record.excerpt = null;
    }
  }
  return records;
}
// Not news events: quote pages, investor-conference notices and programme listings.
// Quote pages, listicles and events are not reports of something that happened.
const NOT_NEWS = /\b(stock price, news, quote|quote and history|stock quote|share price (?:today|chart)|to (?:participate|present) (?:in|at)|fireside chat|conference call|webcast|announces? (?:date|timing) (?:of|for)|rewind|podcast|live updates?:|market brief \(|newsletter|price targets?|upside for|analysts? (?:like|love|hate|bullish|bearish)|should you buy|is it a buy|(?:stock|shares?) could be worth|worth \$[\d,.]+ or \$|UCITS ETF|best crypto to buy|at close of trade|convert \d+|price in (?:[A-Z]|british|us|singapore)|^economic outlook$|stocks? to (?:buy|watch)|undervalued)\b|\([A-Z0-9]{2,6}\.[A-Z]{1,3}\)\s*$/i;
const HOLD = /\b(killed|dead|death|dies|died|shooting|shot|murder|rape|sexual|abuse|assault|suicide|terror|bomb|massacre|accused|alleg(?:e|es|ed|ation|ations)|lawsuit|sued|indicted|charged with|arrested|fraud|scandal|investigat(?:ion|ed|ing) into)\b/i;

const sleep = ms => new Promise(r => setTimeout(r, ms));
async function getJSON(url, timeout = 20000) {
  const res = await fetch(url, {headers: {'User-Agent': 'FYNX-Intelligence/1.0 (+https://www.fynxfinanceworld.com/intelligence/method.html)', Accept: 'application/json', Origin: 'https://www.fynxfinanceworld.com'}, signal: AbortSignal.timeout(timeout)});
  if (!res.ok) throw new Error(`HTTP ${res.status} ${new URL(url).pathname}`);
  return res.json();
}
async function pool(items, size, task) { const out = []; let i = 0; await Promise.all(Array.from({length: size}, async () => { while (i < items.length) { const k = i++; try { out[k] = await task(items[k]); } catch (e) { out[k] = {error: e.message}; } } })); return out; }
const readJSON = async (f, d) => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return d; throw e; } };
const tokens = t => [...new Set(Reader.plain(t).toLowerCase().match(/[a-z][a-z\d-]{3,}/g) || [])].filter(w => !STOP.has(w));
const STOP = new Set('this that with from have into about after before when where will would could should their there these those more than over under says said news market markets stock stocks updates latest report reports business world company shares finance amid what your here first year week today live price prices'.split(/\s+/));
const cleanTitle = item => Reader.plain(item.title, 300).replace(new RegExp('\\s[-–|]\\s' + Reader.plain(item.source, 80).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'), '').trim();
const slugify = (t, id) => (t.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 72).replace(/-[^-]*$/, '') || 'story') + '-' + id.slice(0, 6);
const short = id => id.slice(0, 16);

async function loadFeeds(offline) {
  if (offline) return readJSON(path.join(offline, 'feeds.json'), []);
  const jobs = EDITIONS.flatMap(edition => CATEGORIES.map(category => ({edition, category})));
  const res = await pool(jobs, 4, async ({edition, category}) => (await getJSON(`${FEED}?${new URLSearchParams({edition, category})}`)).items.map(i => ({...i, edition, category: i.category || category})));
  const failures = res.filter(r => r?.error).length;
  console.log(`feeds: ${jobs.length - failures}/${jobs.length} ok`);
  return res.filter(Array.isArray).flat();
}
async function loadData(offline) {
  if (offline) return {markets: await readJSON(path.join(offline, 'markets.json')), desk: await readJSON(path.join(offline, 'desk.json')), earnings: await readJSON(path.join(offline, 'earnings.json')), symbols: await readJSON(path.join(offline, 'symbols.json'))};
  const [markets, earnings, desk, symbols] = await Promise.all(['terminal-data/markets.json','terminal-data/earnings.json','macro-data/desk.json','world-data/symbols.json'].map(u => snapshotFile(u).catch(e => { console.warn('data', u, e.message); return null; })));
  return {markets, earnings, desk, symbols};
}

/* Yahoo daily history for companies that FYNX's snapshot does not already carry. */
async function extraQuotes(tickers, now) {
  const out = {};
  await pool(tickers.slice(0, 40), 3, async t => {
    const data = await getJSON(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(t)}?range=1y&interval=1d`, 15000);
    const r = data?.chart?.result?.[0], m = r?.meta; if (!m || !Number.isFinite(m.regularMarketPrice)) return;
    const gmt = m.gmtoffset || 0, closes = r.indicators?.quote?.[0]?.close || [], rows = [];
    (r.timestamp || []).forEach((ts, i) => { const c = closes[i]; if (Number.isFinite(c) && c > 0) { const d = new Date((ts + gmt) * 1000).toISOString().slice(0, 10); if (rows.at(-1)?.[0] === d) rows[rows.length - 1] = [d, c]; else rows.push([d, c]); } });
    const marketDate = new Date((m.regularMarketTime + gmt) * 1000).toISOString().slice(0, 10), prior = rows.filter(x => x[0] < marketDate), prev = prior.at(-1)?.[1];
    if (rows.at(-1)?.[0] !== marketDate) rows.push([marketDate, m.regularMarketPrice]); else rows[rows.length - 1][1] = m.regularMarketPrice;
    const rets = []; for (let i = Math.max(1, rows.length - 21); i < rows.length - 1; i++) rets.push(Math.log(rows[i][1] / rows[i - 1][1]) * 100);
    const mean = rets.reduce((a, b) => a + b, 0) / (rets.length || 1), vol20 = rets.length > 5 ? Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length - 1)) : null;
    out[t] = {symbol: t, name: m.longName || m.shortName || t, price: m.regularMarketPrice, previousClose: prev, changePercent: prev ? (m.regularMarketPrice / prev - 1) * 100 : null, vol20, asOf: new Date(m.regularMarketTime * 1000).toISOString(), stale: m.regularMarketTime * 1000 < now - 4 * DAY, history: rows.slice(-260)};
    await sleep(250);
  });
  return out;
}

/* Group reports of the same event: shared distinctive words across different publishers. */
function cluster(items, now, count=()=>{}) {
  const fresh = new Map();
  for (const it of items) {
    const url = Reader.safeURL(it.link || it.url), t = Date.parse(it.pubDate || it.publishedAt);
    if (NOT_NEWS.test(it.title || '') || cleanTitle(it).split(/\s+/).length < 4) { count('not an event'); continue; }
    if (!url || !Number.isFinite(t) || now - t > 2 * DAY || t > now + 600000 || (Reader.isNewsworthy && !Reader.isNewsworthy(it))) { count('invalid, out of window or excluded'); continue; }
    const id = Reader.articleId(url);
    const key = Events.canonical(url);
    if (fresh.has(key)) { fresh.get(key).aliases.push(short(id)); count('same URL'); continue; }
    fresh.set(key, {...it, url, id, aliases:[], signature:Events.signature(cleanTitle(it)), title: cleanTitle(it), source: Reader.plain(it.source, 120) || new URL(url).hostname, publishedAt: new Date(t).toISOString(), terms: tokens(cleanTitle(it))});
  }
  const rows = [...fresh.values()].sort((a, b) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt) || a.url.localeCompare(b.url));
  // Rare words carry the event ("Payward", "Goolsbee"); common ones ("Wall Street", "stock") do not.
  const df = new Map(); for (const r of rows) for (const w of r.terms) df.set(w, (df.get(w) || 0) + 1);
  const idf = w => 0.25 + Math.log((rows.length + 1) / (1 + (df.get(w) || 0)));
  const weight = terms => terms.reduce((s, w) => s + idf(w), 0);
  const similar = (a, b) => { const shared = a.terms.filter(w => b.terms.includes(w)); return (shared.length >= 3 || (shared.length === 2 && Math.min(a.terms.length, b.terms.length) <= 2)) && weight(shared) / Math.min(weight(a.terms), weight(b.terms)) >= 0.5; };
  const groups = [];
  for (const row of rows) {
    const g = groups.find(g => g.items.every(peer=>Events.sameEvent(peer,row,similar)));
    if (g) g.items.push(row); else groups.push({items: [row]});
  }
  return groups;
}

function reusableExcerpt(excerpt,item,now=Date.now()) {
  const sourceURL=Reader.safeURL(item.url||item.link),id=Reader.articleId(sourceURL);
  return !!excerpt&&excerpt.articleID===id&&Reader.safeURL(excerpt.sourceURL)===sourceURL&&excerpt.publisher===item.source&&typeof excerpt.text==='string'&&/[.!]["”’')]*$/.test(excerpt.text)&&!/[\u2026]|\.\.\./.test(excerpt.text)&&sourceWords(excerpt.text)<=MAX_PUBLISHED_EXCERPT_WORDS&&Number.isFinite(Date.parse(excerpt.expiresAt))&&Date.parse(excerpt.expiresAt)>now;
}
function excerptFromArticle(a,item,now=Date.now()) {
  const sourceURL=Reader.safeURL(item.url||item.link),id=Reader.articleId(sourceURL);
  if(!a||a.id!==id||Reader.safeURL(a.sourceUrl)!==sourceURL||a.title!==cleanTitle(item)||Date.parse(a.publishedAt)!==Date.parse(item.publishedAt||item.pubDate)||!['source-text','publisher-excerpt'].includes(a.coverageLevel)||a.method!=='source-backed-extractive')return null;
  const paragraphs=[a.summary,...(Array.isArray(a.keyPoints)?a.keyPoints:[]).map(p=>p?.text)];
  if(paragraphs.some(p=>typeof p!=='string'||!/[.!]["”’')]*$/.test(p)||/[\u2026]|\.\.\./.test(p)))return null;
  const declaredExpiry=a.contentExpiresAt===undefined?Infinity:Date.parse(a.contentExpiresAt);
  // Each upstream summary/key point is a complete, directly sourced sentence.
  // Select one that fits the public page instead of clipping a longer quote
  // mid-sentence or concatenating several sentences beyond the publication cap.
  const candidates=paragraphs.filter(p=>sourceWords(p)>=8&&sourceWords(p)<=MAX_PUBLISHED_EXCERPT_WORDS);
  // Dated catalysts are more useful than a generic first sentence; keep the
  // exact complete publisher wording rather than recombining or paraphrasing.
  const dated=/\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:,?\s+\d{4})?\b|\b\d{4}-\d{2}-\d{2}\b/i;
  const text=candidates.find(p=>dated.test(p))||candidates[0];
  const expiry=Math.min(declaredExpiry,Date.parse(a.publishedAt)+(a.category==='official'?30:7)*DAY);
  if(!text||!Number.isFinite(expiry)||expiry<=now)return null;
  return {text,publisher:a.source,sourceURL,articleID:id,expiresAt:new Date(expiry).toISOString(),coverageLevel:a.coverageLevel,sourceAccess:a.sourceAccess,accessedAt:a.updatedAt,numbers:(a.numbers||[]).map(n=>n.value).filter(n=>typeof n==='string'&&text.includes(n)).slice(0,4),image:Reader.approvedImage(a.image,{link:sourceURL,pubDate:a.publishedAt,source:a.source,kind:a.category==='official'?'official-release':'headline'},{now,expiresAt:expiry})};
}
async function readerExcerpt(item) {
  try {
    const data = await getJSON(`${FEED}?${new URLSearchParams({kind:'resolve',id:item.id,url:item.url||item.link})}`, 12000);
    return excerptFromArticle(data.article,item);
  } catch { return null; }
}

function relatedFor(rec, all) {
  const syms = new Set(rec.stats.map(s => s.symbol)), cos = new Set(rec.companies.map(c => c.ticker || c.name)), themes = new Set(rec.themes.map(t => t.label)), words = tokens(rec.headline);
  return all.filter(o => o.slug !== rec.slug).map(o => ({o, score: o.companies.filter(c => cos.has(c.ticker || c.name)).length * 4 + o.stats.filter(s => syms.has(s.symbol)).length * 2 + o.themes.filter(t => themes.has(t.label)).length * 2 + tokens(o.headline).filter(w => words.includes(w)).length}))
    .filter(x => x.score >= 3).sort((a, b) => b.score - a.score || Date.parse(b.o.publishedAt) - Date.parse(a.o.publishedAt)).slice(0, 5).map(x => x.o.slug);
}

function summaryLine(rec) {
  const p = rec.sources[0], others = rec.sources.length - 1, lead = rec.stats[0];
  let text = `${p.publisher} reported this story on ${R.when(p.publishedAt)}${others ? `, and ${others} other outlet${others > 1 ? 's' : ''} (${rec.sources.slice(1, 4).map(s => s.publisher).join(', ')}) covered the same development` : ''}.`;
  if (lead) {
    const observed = R.observationTime(lead.asOf);
    text += ` Market context${observed ? ' as of ' + observed : ' (observation time unavailable)'}: ${lead.name} was at ${lead.priceText}, ${lead.dayText} on the session.`;
  }
  return text;
}
function whyLine(rec) {
  const big = rec.stats.filter(s => Number.isFinite(s.zscore) && Math.abs(s.zscore) >= 1.5), small = rec.stats.filter(s => Number.isFinite(s.zscore) && Math.abs(s.zscore) < 1);
  const names = [...rec.themes.map(t => t.label), ...rec.companies.map(c => c.name + (c.ticker ? ` (${c.ticker})` : ''))].slice(0, 4);
  const parts = names.length ? [`The story names ${names.join(', ')}.`] : [];
  const describe = (s, magnitude) => {
    const observed = R.observationTime(s.asOf);
    return `${s.name} (${s.dayText}; ${observed || 'observation time unavailable'}) moved ${magnitude} its typical daily swing.`;
  };
  if (big.length || small.length) {
    parts.push('Market context; this does not measure a response to the report or event.');
    for (const s of big) parts.push(describe(s, 'at least 1.5×'));
    for (const s of small) parts.push(describe(s, 'less than'));
  }
  const fed = rec.macro.find(m => m.kind === 'fed'); if (fed) parts.push(fed.text);
  const next = rec.catalysts[0]; if (next) parts.push(`The dated event listed with this story is ${next.title} on ${R.when(next.date).replace(/,? \d+:\d+ [AP]M UTC$/, '') || next.date}.`);
  return parts.join(' ');
}

/* A brief is current for KEEP_DAYS. The window is measured from the newest brief when
 * publishing has stopped, so a gap keeps the last verified edition, with its original
 * dates, instead of emptying the page. While a new edition fills up, briefs from the
 * gap's near side stay beside it. Input is newest publication first. */
const MIN_EDITION = 60;
function currentEdition(all, now) {
  if (!all.length) return [];
  const newest = Math.min(now, Date.parse(all[0].publishedAt));
  const within = (end, days) => all.filter(r => end-Date.parse(r.publishedAt)<days*DAY);
  const recent = within(newest, KEEP_DAYS);
  if (recent.length >= MIN_EDITION) return recent.slice(0, MAX_RECORDS);
  return within(newest, 2*KEEP_DAYS).slice(0, Math.max(MIN_EDITION, recent.length));
}

async function main() {
  const args = process.argv.slice(2), offline = args.includes('--offline') ? args[args.indexOf('--offline') + 1] : null;
  const now = Date.now(), nowISO = new Date(now).toISOString();
  const [items, data, db, archive] = await Promise.all([loadFeeds(offline), loadData(offline), readJSON(path.join(DATA, 'articles.json'), {articles: []}), readJSON(path.join(DATA, 'archive.json'), {articles: []})]);
  if (!items.length) throw Error('News feeds unavailable or empty; preserving current publication.');
  if (!Number.isInteger(MAX_NEW) || MAX_NEW<0 || MAX_NEW>600) throw Error('Invalid publication limit');
  if (!data.markets?.quotes || !Object.keys(data.markets.quotes).length) throw new Error('Market snapshot unavailable; nothing published.');
  if (process.env.INTELLIGENCE_DUMP) await fs.writeFile(process.env.INTELLIGENCE_DUMP, JSON.stringify(items));
  const quotes = {...data.markets.quotes}, listings = E.buildListingIndex(data.symbols?.rows || []);
  const previous = new Map([...(archive.articles || []),...(db.articles || [])].map(r => [r.id,r]));
  const records = sanitizeStoredExcerpts(new Map([...previous].map(([id,r]) => [id,JSON.parse(JSON.stringify(r))])),now);
  const owner = new Map(); for (const r of records.values()) for (const a of r.articleIds) owner.set(a, r.id);
  const rejected = {}, count = reason => { rejected[reason]=(rejected[reason]||0)+1; };
  const groups = cluster(items, now, count);
  // Link every group, then fetch history for named companies the snapshot does not carry.
  // Headlines only: feed descriptions are often unrelated teaser text.
  for (const g of groups) { const text = Events.rank(g.items).map(i => i.title).join(' \n '); g.link = E.linkStory(text, {listings, quotes}); }
  const need = [...new Set(groups.filter(g=>g.items.length>1).flatMap(g => g.link.companies.map(c => c.ticker)).filter(t => t && !quotes[t]))];
  if (!offline && need.length) Object.assign(quotes, await extraQuotes(need, now));
  const review = [];
  // A redirect cannot pass screening. Resolve before screening, and retain
  // the feed's ID alongside the publisher's ID so either link can be opened.
  const toResolve=groups.filter(g=>g.items.length>1 && (g.link.markets.length||g.link.companies.some(c=>quotes[c.ticker])))
    .flatMap(g=>g.items).filter(i=>Events.redirect(i.url));
  if (toResolve.length) {
    const redirects=offline ? await readJSON(path.join(offline,'redirects.json'),{}) : null;
    const resolveGoogle=offline ? async url=>redirects[url] : require('../backend/google-news-link.cjs').resolveGoogle;
    await pool(toResolve,4,item=>Events.resolveCandidate(item,resolveGoogle));
  }
  const previousSources = new Map();
  for (const r of records.values()) for (const s of r.sources) previousSources.set(Events.canonical(s.url),r.id);
  function hold(g,reason) {
    count(reason);
    // The repository is public. Retain a lookup key and reason, never
    // serialize an unpublished candidate or reviewer notes to the site.
    review.push({reason,decision:'pending-review',articleIds:g.items.map(i=>i.feedId||i.id),at:nowISO});
  }
  const idsFor = i=>[short(i.id),...(i.feedId?[short(i.feedId)]:[]),...i.aliases];
  const screen = Editorial.screening();
  for (const r of records.values()) screen(r);
  let created = 0, updated = 0;
  // Larger, better-sourced, newer groups first.
  groups.sort((a, b) => b.items.length - a.items.length || Date.parse(b.items.at(-1).publishedAt) - Date.parse(a.items.at(-1).publishedAt));
  for (const g of groups) {
    const owners = new Set(g.items.flatMap(i=>[...idsFor(i).map(id=>owner.get(id)), previousSources.get(Events.canonical(i.url))]).filter(Boolean));
    if (owners.size>1) { hold(g,'multiple published versions'); continue; }
    const [ownerId]=owners, existing = ownerId && records.get(ownerId);
    const text = g.items.map(i => i.title).join(' ');
    if (HOLD.test(text)) { hold(g,'sensitive subject'); continue; }
    if (g.items.some(i=>['denial','correction'].includes(i.signature.kind) || i.paid===true || i.sensitive===true)) { hold(g,'disputed, corrected or paid coverage'); continue; }
    if (g.items.length<2 && !existing) { count('one report'); continue; }
    if (!g.link.markets.length && !g.link.companies.some(c=>quotes[c.ticker])) {
      if (g.link.uncertain.length) hold(g,'uncertain instrument');
      else count('no supported instrument');
      continue;
    }
    if (g.items.some(i=>Events.redirect(i.url))) { hold(g,'unresolved redirect'); continue; }
    if (existing && (existing.method === 'ai' || Object.hasOwn(reviews,existing.slug))) { count('review protected'); continue; }
    if (existing && now - Date.parse(existing.publishedAt) > RECHECK_HOURS * 3600000) { count('outside recheck window'); continue; }
    // A company leads only when the main headline is about it; otherwise the macro market leads.
    const [primary,...others]=Events.rank(g.items);
    const leadCompanies=E.linkStory(primary.title,{listings,quotes}).companies;
    const companyMarkets = g.link.companies.filter(c => c.ticker && quotes[c.ticker]).map(c => ({
      symbol:c.ticker,assetClass:'stocks',theme:c.name,label:c.name,matchReason:c.matchReason,confidence:c.confidence,
      inLead:leadCompanies.some(x=>x.ticker===c.ticker)
    }));
    const linked = [...companyMarkets.filter(c => c.inLead), ...g.link.markets, ...companyMarkets.filter(c => !c.inLead)].filter((m, i, a) => a.findIndex(x => x.symbol === m.symbol) === i);
    const stats = linked.map(m => { const s = A.instrumentStats(m.symbol, quotes[m.symbol]); return s && !s.stale ? {...s, name: m.label || s.name, assetClass: m.assetClass,matchReason:m.matchReason,confidence:m.confidence} : null; }).filter(Boolean).slice(0, 6);
    if (!stats.length) {
      if (g.link.uncertain.length) hold(g,'uncertain instrument');
      else count(linked.length?'stale or missing market data':'no instrument');
      continue;
    }
    // Company-only stories need a business angle (results, deals, shares…), not just a brand mention.
    if (!g.link.themes.length && !/\b(shares?|stocks?|earnings|revenue|profit|loss|results|deal|acqui\w+|merger|IPO|valuation|sales|CEO|chief executive|layoffs?|jobs|buyback|guidance|forecast|billion|million|bn|investors?|market|downgrade|upgrade|rating|bond|debt|dividend|tariffs?)\b|[$€£%]/i.test(g.items.map(i => i.title).join(' '))) { count('no business event'); continue; }
    if (!existing && created >= MAX_NEW) { count('publication limit'); continue; }
    const sources = [primary, ...others].map(i => ({publisher: i.source, title: i.title, url: i.url, publishedAt: i.publishedAt,
      ...(i.wireService ? {wireService:Reader.plain(i.wireService,100)}:{})}));
    for (const prior of existing?.sources||[]) if (!sources.some(s=>Events.canonical(s.url)===Events.canonical(prior.url))) sources.push(prior);
    if (Events.reports(sources)<2) { count('one underlying report'); continue; }
    const newSources = !existing || sources.length!==existing.sources.length ||
      sources.some(s=>!existing.sources.some(old=>Events.canonical(old.url)===Events.canonical(s.url) &&
        old.title===s.title && old.publisher===s.publisher && old.publishedAt===s.publishedAt &&
        old.wireService===s.wireService));
    // Retry a previous miss; an old null or clipped/unbound excerpt must not
    // remain frozen forever simply because the source count did not change.
    const excerpt = !newSources&&reusableExcerpt(existing?.excerpt,primary,now) ? existing.excerpt : offline ? null : await readerExcerpt(primary);
    const macro = A.macroContext(data.desk, g.link.themes, linked), catalysts = A.catalysts({companies: g.link.companies, markets: linked, themes: g.link.themes}, {earnings: data.earnings, desk: data.desk}, now);
    const dataPoints = A.dataAnalysis(stats, macro).points;
    const id = existing?.id || createHash('sha256').update(primary.id).digest('hex').slice(0, 12);
    const rec = {id, slug: existing?.slug || slugify(primary.title, id), articleIds: [...new Set([...(existing?.articleIds || []), ...g.items.flatMap(idsFor)])],
      headline: existing?.headline || primary.title, publishedAt: existing?.publishedAt || nowISO, updatedAt: nowISO, analyzedAt: newSources ? nowISO : existing.analyzedAt,
      ...(existing?.attributionCorrection?{attributionCorrection:existing.attributionCorrection}:{}),sources, excerpt, markets: linked.map(m => m.symbol), stats, companies: g.link.companies, themes: g.link.themes, macro, catalysts, dataPoints,
      facts: [...sources.slice(0, 5).map(s => `${s.publisher} (${R.when(s.publishedAt)}): ${s.title}`), ...(excerpt?.numbers?.length ? [`Figures in the ${excerpt.publisher} brief: ${excerpt.numbers.join(', ')}`] : [])],
      method: existing?.method || 'data', narrative: existing?.narrative || null, model: existing?.model || null};
    // A newer ticker snapshot is not an edit to the original analysis. Keep
    // the dated evidence together until a material source changes. The new
    // source IDs and permitted excerpt can still be repaired independently.
    if (!newSources) {
      for (const key of ['stats','markets','companies','themes','macro','catalysts','dataPoints']) {
        rec[key]=existing[key];
      }
    }
    // Saving a model response used to publish it automatically. Scheduled
    // builds now emit data only and never request or promote AI narrative.
    const invalid = Editorial.errors(rec,now);
    if (invalid.length) {
      hold(g,invalid.join(', '));
      continue;
    }
    const flags = screen(rec,false).issues;
    if (rec.stats.some(s=>now-Date.parse(s.asOf)>4*DAY)) { count('stale observation'); continue; }
    if (flags.some(f=>!existing || !['duplicate report','repeated calculation'].includes(f))) { flags.forEach(count); continue; }
    if (!existing) screen(rec);
    records.set(id, rec); if (!existing) created++;
    for (const s of sources) previousSources.set(Events.canonical(s.url),id);
  }
  // Preserve the historical class repair independently of quote retrieval.
  for (const r of records.values()) for (const st of r.stats || []) if (st.symbol && st.assetClass !== 'stocks') st.assetClass = E.classOf(st.symbol, quotes[st.symbol]);
  const all = [...records.values()].sort(P.byPublication);
  const list = currentEdition(all, now);
  for (const r of all) {
    // Refresh deterministic copy even when a saved record kept its original data.
    if (!Object.hasOwn(reviews,r.slug)) {
      r.summary = summaryLine(r);
      r.whyData = whyLine(r);
    }
    r.related = relatedFor(r, list);
    Editorial.repairAttribution(r,now,{summaryLine,whyLine});
    const old=previous.get(r.id);
    Object.assign(r,P.publicationDates(r,old,now));
    if (old && r.updatedAt!==old.updatedAt) updated++;
  }
  // A rolling feed is not a retention policy. Keep already published URLs and
  // their source-bound records when they leave the recent feed.
  await fs.mkdir(DATA, {recursive: true});
  const keep = new Set(list.map(r => r.slug));
  await fs.writeFile(path.join(DATA,'archive.json'),JSON.stringify({version:1,articles:all.filter(r=>!keep.has(r.slug))})+'\n');
  const map = {}; for (const r of all) for (const a of r.articleIds) map[a] = r.slug;
  await fs.writeFile(path.join(DATA, 'map.json'), JSON.stringify({generatedAt: nowISO, map}) + '\n');
  await fs.writeFile(path.join(DATA, 'articles.json'), JSON.stringify({version: 1, generatedAt: nowISO, articles: list}) + '\n');
  const prevReview = (await readJSON(path.join(DATA, 'review.json'), {items: []})).items.filter(x => now - Date.parse(x.at) < 3 * DAY);
  await fs.writeFile(path.join(DATA, 'review.json'), JSON.stringify({generatedAt: nowISO, items: [...review, ...prevReview].slice(0, 200)}, null, 1) + '\n');
  require('./build-news-seo.cjs').build(ROOT,{now});
  const report={inputs:items.length,latestInput:groups.flatMap(g=>g.items.map(i=>i.publishedAt)).sort().at(-1)||null,
    snapshot:data.markets.generatedAt||null,groups:groups.length,redirects:toResolve.length,
    unresolved:toResolve.filter(i=>Events.redirect(i.url)).length,unresolvedGroups:rejected['unresolved redirect']||0,limit:MAX_NEW,created,updated,held:review.length,rejected};
  if (process.env.INTELLIGENCE_RESULT) await fs.writeFile(process.env.INTELLIGENCE_RESULT,JSON.stringify(report));
  console.log(JSON.stringify(report));
  console.log(`groups ${groups.length} · created ${created} · updated ${updated} · published ${list.length} · held for review ${review.length} · scheduled AI off`);
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = {currentEdition,MIN_EDITION,snapshotFile,summaryLine,whyLine,cluster, slugify, relatedFor, cleanTitle, NOT_NEWS,excerptFromArticle,reusableExcerpt,sanitizeStoredExcerpts};
