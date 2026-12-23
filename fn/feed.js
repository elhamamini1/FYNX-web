/* FYNX fast feed (Vercel serverless, served through Vercel's CDN).
 *   ?kind=news&edition=us&category=all   the FYNX market feed (same JSON as the webMarketFeed Cloud Function)
 *   ?kind=videos                         latest videos from financial broadcasters' YouTube channels (no Shorts)
 *   ?kind=library                      Video page library: more videos per channel, plus documentary and reporting channels
 *   ?kind=live                           broadcasters streaming live on YouTube right now, plus their latest full broadcasts
 *   ?kind=live&desk=studio  ?kind=library&desk=studio   the same with the wider Terminal Studio channel list (STUDIO_EXTRA)
 *   ?kind=watch&q=nvidia                 Terminal Studio search: live streams and videos about a topic, trusted publishers only
 *   ?kind=podcasts                       latest episodes of leading markets podcasts (Apple Podcasts directory data)
 *
 * Why: the Cloud Function selects story photos before it answers, which can take many seconds. Here the CDN keeps
 * the last good answer and serves it at once (stale-while-revalidate) while it refreshes in the background, so a
 * first-time visitor never waits on the slow path. Nothing is stored beyond Vercel's HTTP cache. */
'use strict';
const FEED = 'https://us-central1-fynx-c7a28.cloudfunctions.net/webMarketFeed';
const AGENT = 'Mozilla/5.0 (compatible; FYNXFinanceWorld/1.0; +https://www.fynxfinanceworld.com/news.html)';
const EDITIONS = new Set(['global', 'us', 'uk', 'canada', 'europe', 'asia', 'india', 'middle-east', 'africa', 'latin-america', 'japan', 'australia']);
const CATEGORIES = new Set(['all', 'forex', 'crypto', 'stocks', 'macro', 'commodities', 'world', 'finance', 'economics', 'technology', 'politics', 'industries', 'energy', 'analysis']);
// Financial broadcasters on YouTube. CNBC Television and Bloomberg Television match the FYNX iOS app (PublicMediaCatalog).
const CHANNELS = [
  {id: 'cnbc-tv', publisher: 'CNBC', show: 'CNBC Television', channel: 'UCrp_UI8XtuYfpiqluWLD7Lw', live: true},
  {id: 'bloomberg-tv', publisher: 'Bloomberg', show: 'Bloomberg Television', channel: 'UCIALMKvObZNtJ6AmdCLP7Lg', live: true},
  {id: 'yahoo-finance', publisher: 'Yahoo Finance', show: 'Yahoo Finance', channel: 'UCEAZeUIeJs0IjQiqTCdVSIg', live: true},
  {id: 'cnbc-international', publisher: 'CNBC', show: 'CNBC International', channel: 'UCo7a6riBFJ3tkeHjvkXPn1g', live: true},
  {id: 'schwab-network', publisher: 'Schwab Network', show: 'Schwab Network', channel: 'UCqoSrYgusd8ZddtMoWhjHYA', live: true}
];
// 24-hour world news channels that stream live on YouTube; shown only under Live coverage.
const WORLD_LIVE = [
  {id: 'dw-news', publisher: 'DW News', show: 'DW News', channel: 'UCknLrEdhRCp1aegoMqRaCZg', live: true, world: true},
  {id: 'sky-news', publisher: 'Sky News', show: 'Sky News', channel: 'UCoMdktPbSTixAyNGwb-UYkQ', live: true, world: true}
];
// Extra channels for the Terminal's Studio desk (FYNX TV): market channels, a central bank and world news. Each ID was
// checked against YouTube's own channel name (2026-12-22). They stay out of the Newsroom and Video page lists.
const STUDIO_EXTRA = [
  {id: 'bloomberg-podcasts', publisher: 'Bloomberg', show: 'Bloomberg Podcasts', channel: 'UChF5O40UBqAc82I7-i5ig6A', live: true},
  {id: 'fox-business', publisher: 'Fox Business', show: 'Fox Business', channel: 'UCCXoCcu9Rp7NPbTzIvogpZg', live: true},
  {id: 'cnbc-tv18', publisher: 'CNBC-TV18', show: 'CNBC-TV18', channel: 'UCmRbHAgG2k2vDUvb3xsEunQ', live: true},
  {id: 'et-now', publisher: 'ET Now', show: 'ET Now', channel: 'UCI_mwTKUhicNzFrhm33MzBQ', live: true},
  {id: 'kitco-news', publisher: 'Kitco', show: 'Kitco News', channel: 'UC9ijza42jVR3T6b8bColgvg', live: true},
  {id: 'federal-reserve', publisher: 'Federal Reserve', show: 'Federal Reserve', channel: 'UCAzhpt9DmG6PnHXjmJTvRGQ', live: true},
  {id: 'al-jazeera', publisher: 'Al Jazeera', show: 'Al Jazeera English', channel: 'UCNye-wNBqNL5ZzHSJj3l8Bg', live: true, world: true},
  {id: 'cna', publisher: 'CNA', show: 'CNA', channel: 'UC83jt4dlz1Gjl58fzQrrKZg', live: true, world: true},
  {id: 'france-24', publisher: 'France 24', show: 'France 24 English', channel: 'UCQfwfsi5VrQ8yKZ-UWmAEFg', live: true, world: true},
  {id: 'euronews', publisher: 'Euronews', show: 'Euronews', channel: 'UCSrZ3UV4jOidv8ppoVuvW9Q', live: true, world: true},
  {id: 'nbc-news', publisher: 'NBC News', show: 'NBC News', channel: 'UCeY0bbntWzzVIaj2z3QigXg', live: true, world: true},
  {id: 'abc-news', publisher: 'ABC News', show: 'ABC News', channel: 'UCBi2mrWuNuyYy4gbM6fU18Q', live: true, world: true}
];
// Markets podcasts, found in the Apple Podcasts directory by title and publisher (so a renamed ID never shows the wrong show).
const PODCASTS = [
  {term: 'Odd Lots', artist: 'bloomberg', publisher: 'Bloomberg'},
  {term: 'The Journal', artist: 'wall street journal', publisher: 'The Wall Street Journal'},
  {term: 'Squawk Pod', artist: 'cnbc', publisher: 'CNBC'},
  {term: 'Unhedged', artist: 'financial times', publisher: 'Financial Times'},
  {term: 'Planet Money', artist: 'npr', publisher: 'NPR'},
  {term: 'Marketplace', artist: 'marketplace', publisher: 'Marketplace'},
  {term: 'Bloomberg Surveillance', artist: 'bloomberg', publisher: 'Bloomberg'},
  {term: 'Motley Fool Money', artist: 'motley fool', publisher: 'The Motley Fool'},
  // Extra shows so the Podcasts tab always fills a full 3 x 3 grid even if one lookup misses.
  {term: 'The Indicator from Planet Money', artist: 'npr', publisher: 'NPR'},
  {term: "What's News", artist: 'wall street journal', publisher: 'The Wall Street Journal'},
  {term: 'Money Stuff', artist: 'bloomberg', publisher: 'Bloomberg'},
  {term: 'Mad Money', artist: 'cnbc', publisher: 'CNBC'}
];

async function fetchText(url, {timeout, accept, limit}) {
  const res = await fetch(url, {headers: {'User-Agent': AGENT, Accept: accept}, signal: AbortSignal.timeout(timeout), redirect: 'follow'});
  if (!res.ok) throw Object.assign(new Error('Upstream HTTP ' + res.status), {status: res.status});
  const text = await res.text();
  if (text.length > limit) throw new Error('Upstream response too large');
  return text;
}

const ENT = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"};
const decode = s => String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] !== '#') return Object.hasOwn(ENT, e.toLowerCase()) ? ENT[e.toLowerCase()] : m;
  const cp = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  // Malformed upstream numeric entities must not discard the entire channel.
  return Number.isInteger(cp) && (cp === 9 || cp === 10 || cp === 13 || (cp >= 32 && cp <= 0xD7FF) || (cp >= 0xE000 && cp <= 0xFFFD) || (cp >= 0x10000 && cp <= 0x10FFFF)) ? String.fromCodePoint(cp) : '\uFFFD';
}).trim();
const tag = (xml, name) => { const m = xml.match(new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + name + '>')); return m ? decode(m[1].replace(/^<!\[CDATA\[|\]\]>$/g, '')) : ''; };
const attr = (xml, name, a) => { const m = xml.match(new RegExp('<' + name + '\\s[^>]*' + a + '="([^"]+)"')); return m ? decode(m[1]) : ''; };

/** YouTube channel Atom feed → [{id, title, url, publishedAt, thumbnail, publisher, show, description}] */
function parseYouTube(xml, ch) {
  const out = [];
  for (const entry of String(xml).split('<entry>').slice(1, 31)) {
    const id = tag(entry, 'yt:videoId'), title = tag(entry, 'title'), publishedAt = tag(entry, 'published');
    if (!/^[\w-]{11}$/.test(id) || !title || !Number.isFinite(Date.parse(publishedAt))) continue;
    // Vertical Shorts look broken in a 16:9 player and card; keep full videos only.
    if (/youtube\.com\/shorts\//.test(attr(entry, 'link', 'href')) || /#shorts\b/i.test(title)) continue;
    // hqdefault is always generated, 16:9 friendly once cropped; the feed's own thumbnail is the same image.
    out.push({id, title: title.slice(0, 300), url: 'https://www.youtube.com/watch?v=' + id, publishedAt: new Date(publishedAt).toISOString(),
      thumbnail: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg', publisher: ch.publisher, show: ch.show, source: ch.id,
      description: tag(entry, 'media:description').slice(0, 400)});
  }
  return out;
}

async function channelVideos(list) {
  const lists = await Promise.allSettled(list.map(async ch => parseYouTube(await fetchText('https://www.youtube.com/feeds/videos.xml?channel_id=' + ch.channel, {timeout: 8000, accept: 'application/atom+xml,application/xml,text/xml', limit: 3e6}), ch)));
  return {lists, sources: list.map((ch, i) => ({id: ch.id, publisher: ch.publisher, show: ch.show, status: lists[i].status === 'fulfilled' ? 'fresh' : 'unavailable'}))};
}

// Upstream feeds can contain the same video more than once; retain the first ranked record.
function uniqueVideos(items, excluded = []) {
  const seen = new Set(excluded);
  return items.filter(v => {
    if (seen.has(v.id)) return false;
    seen.add(v.id);
    return true;
  });
}

async function videos() {
  const {lists, sources} = await channelVideos(CHANNELS);
  // At most 10 per channel so one busy channel cannot crowd out the others.
  const items = uniqueVideos(lists.flatMap(r => r.status === 'fulfilled' ? uniqueVideos(r.value).slice(0, 10) : []).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))).slice(0, 48);
  return {kind: 'videos', items, sources, fetchedAt: new Date().toISOString()};
}

// Extra publishers for the FYNX Video page library (documentaries, explainers and reporting). Not used by the Newsroom tabs.
const LIBRARY_EXTRA = [
  {id: 'bloomberg-originals', publisher: 'Bloomberg', show: 'Bloomberg Originals', channel: 'UCUMZ7gohGI9HcU9VNsr2FJQ'},
  {id: 'wsj', publisher: 'The Wall Street Journal', show: 'The Wall Street Journal', channel: 'UCK7tptUDHh-RYDsdxO1-5QQ'},
  {id: 'financial-times', publisher: 'Financial Times', show: 'Financial Times', channel: 'UCoUxsWakJucWg46KW5RsvPw'},
  {id: 'reuters', publisher: 'Reuters', show: 'Reuters', channel: 'UChqUTb7kYRX8-EiaN3XFrSQ'},
  {id: 'the-economist', publisher: 'The Economist', show: 'The Economist', channel: 'UC0p5jTq6Xx_DosDFxVXnWaQ'}
];

/** Video page library: up to 15 recent full videos per channel (markets broadcasters plus LIBRARY_EXTRA), newest first. */
async function library(extra = []) {
  const list = [...CHANNELS, ...LIBRARY_EXTRA, ...extra];
  const {lists, sources} = await channelVideos(list);
  const items = uniqueVideos(lists.flatMap(r => r.status === 'fulfilled' ? uniqueVideos(r.value).slice(0, 15) : []).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))).slice(0, extra.length ? 220 : 150);
  return {kind: 'library', items, sources, fetchedAt: new Date().toISOString()};
}

/** The JSON object assigned to a page variable (ytInitialData, ytInitialPlayerResponse), or null. */
function pageJson(text, name) {
  const raw = text.match(new RegExp(name + '\\s*=\\s*(\\{.+?\\});\\s*(?:</script>|var )', 's'))?.[1];
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}
/** Every object in a JSON tree, depth first. */
function* objects(node) {
  const stack = [node];
  while (stack.length) {
    const n = stack.pop();
    if (!n || typeof n !== 'object') continue;
    if (!Array.isArray(n)) yield n;
    const kids = Array.isArray(n) ? n : Object.values(n);
    for (let i = kids.length - 1; i >= 0; i--) if (kids[i] && typeof kids[i] === 'object') stack.push(kids[i]);
  }
}
const first = (node, test) => { for (const o of objects(node)) { const v = test(o); if (v) return v; } return null; };
const textOf = t => typeof t === 'string' ? t : t?.simpleText || t?.content || (Array.isArray(t?.runs) ? t.runs.map(r => r.text || '').join('') : '');
// YouTube asks data centres to "sign in to confirm you're not a bot". The player then says nothing about the stream,
// but the watch page around it still names the channel and says how many people are watching now.
const walled = player => player?.playabilityStatus?.status === 'LOGIN_REQUIRED';
function walledStream(text, ch) {
  const data = pageJson(text, 'ytInitialData'); if (!data) return null;
  const count = first(data, o => o.videoViewCountRenderer), owner = first(data, o => o.videoOwnerRenderer);
  if (count?.isLive !== true || !owner) return null;
  if (first(owner, o => o.browseEndpoint?.browseId) !== ch.channel) return null;
  const id = data.currentVideoEndpoint?.watchEndpoint?.videoId;
  const title = textOf(first(data, o => o.videoPrimaryInfoRenderer)?.title);
  const viewers = Number((textOf(count.viewCount).match(/[\d,]+/) || [''])[0].replace(/,/g, '')) || null;
  return {id, title, viewers};
}

/** A channel's /live page → the stream that is on air now, or null (offline, only scheduled or not readable). */
function parseLivePage(html, ch) {
  const text = String(html || '');
  const canonical = text.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/)?.[1];
  // Inspect the selected player only. A recommendation or a completed
  // broadcast with isLiveContent can appear on an otherwise offline page.
  const raw = text.match(/var ytInitialPlayerResponse\s*=\s*(\{.+?\});\s*(?:<\/script>|var )/s)?.[1];
  let player, wall = null;
  if (raw) {
    try { player = JSON.parse(raw); } catch { return null; }
    const details = player?.videoDetails, status = player?.playabilityStatus;
    const broadcast = player?.microformat?.playerMicroformatRenderer?.liveBroadcastDetails;
    if (walled(player)) {
      wall = walledStream(text, ch);
      if (!wall || details?.isUpcoming || broadcast?.endTimestamp || broadcast?.isLiveNow === false) return null;
    } else if (!details || details.channelId !== ch.channel || (canonical && canonical !== details.videoId) ||
        status?.status !== 'OK' || status.playableInEmbed === false || details.isUpcoming ||
        broadcast?.endTimestamp || broadcast?.isLiveNow === false ||
        !(broadcast?.isLiveNow === true || (details.isLive === true &&
          status.liveStreamability?.liveStreamabilityRenderer?.videoId === details.videoId))) return null;
  } else if (!/"liveBroadcastDetails"\s*:\s*\{[^}]*"isLiveNow"\s*:\s*true/.test(text)) return null;
  const id = canonical || player?.videoDetails?.videoId || wall?.id;
  if (!/^[\w-]{11}$/.test(id || '')) return null;
  const title = player?.videoDetails?.title || wall?.title || decode((text.match(/<meta name="title" content="([^"]*)"/) || text.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || ch.show + ' live');
  const started = (text.match(/"startTimestamp"\s*:\s*"([^"]+)"/) || [])[1];
  return {id, title: title.slice(0, 300), url: 'https://www.youtube.com/watch?v=' + id, live: true,
    publishedAt: Number.isFinite(Date.parse(started)) ? new Date(started).toISOString() : new Date().toISOString(),
    thumbnail: 'https://i.ytimg.com/vi/' + id + '/hqdefault_live.jpg', publisher: ch.publisher, show: ch.show, source: ch.id, world: !!ch.world,
    ...(wall?.viewers ? {viewers: wall.viewers} : {})};
}
/** 'live', 'offline' (YouTube answered with the channel page or a finished video) or 'unknown' (it would not say).
 *  An unknown channel must never be labelled off air: the visitor's own player can still find its stream. */
function liveState(html, ch, stream = parseLivePage(html, ch)) {
  if (stream) return 'live';
  const text = String(html || ''), player = pageJson(text, 'ytInitialPlayerResponse');
  if (player && !walled(player) && player.playabilityStatus?.status) return 'offline';
  const data = pageJson(text, 'ytInitialData');
  if (data && first(data, o => o.channelMetadataRenderer)?.externalId === ch.channel) return 'offline';
  return 'unknown';
}

async function live(recent = channelVideos(CHANNELS), extra = []) {
  const all = [...CHANNELS.filter(ch => ch.live), ...WORLD_LIVE, ...extra];
  const checks = await Promise.allSettled(all.map(async ch => {
    const html = await fetchText('https://www.youtube.com/channel/' + ch.channel + '/live', {timeout: 8000, accept: 'text/html', limit: 4e6});
    const stream = parseLivePage(html, ch);
    return {stream, state: liveState(html, ch, stream)};
  }));
  let now = checks.map(r => r.status === 'fulfilled' ? r.value.stream : null).filter(Boolean);
  // Markets channels first, then world news.
  now.sort((a, b) => (a.world - b.world) || all.findIndex(c => c.id === a.source) - all.findIndex(c => c.id === b.source));
  now = uniqueVideos(now);
  // Recent full broadcasts (long programmes) from the same channels, for when few streams are on air.
  const {lists} = await recent;
  const onAir = now.map(v => v.id);
  const broadcasts = uniqueVideos(lists.flatMap(r => r.status === 'fulfilled' ? uniqueVideos(r.value.filter(v => /full (episode|show)|live|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/i.test(v.title)), onAir).slice(0, 3) : [])
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)), onAir).slice(0, 9);
  // Never leave the tab empty: top up with the newest videos from the same broadcasters.
  if (broadcasts.length < 9) {
    const have = [...onAir, ...broadcasts.map(v => v.id)];
    broadcasts.push(...uniqueVideos(lists.flatMap(r => r.status === 'fulfilled' ? uniqueVideos(r.value, have).slice(0, 4) : []).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)), have).slice(0, 9 - broadcasts.length));
  }
  return {kind: 'live', items: now, broadcasts, sources: all.map((ch, i) => ({id: ch.id, publisher: ch.publisher, show: ch.show, status: checks[i].status === 'fulfilled' ? checks[i].value.state : 'unavailable'})), fetchedAt: new Date().toISOString()};
}

/* --- Studio search ---------------------------------------------------------------------------------------------------
 * Anyone can stream "live trading" on YouTube, and many of those streams sell signals or run giveaway scams, so results
 * are limited to the publishers listed in this file, matched by channel ID (names can be copied, IDs cannot). */
const TRUSTED = new Map([...CHANNELS, ...WORLD_LIVE, ...LIBRARY_EXTRA, ...STUDIO_EXTRA].map(ch => [ch.channel, ch]));
const DEEP = ['bloomberg-tv', 'cnbc-tv', 'yahoo-finance', 'schwab-network', 'fox-business', 'reuters', 'cnbc-international'];
const AGE = {second: 1e3, minute: 6e4, hour: 36e5, day: 864e5, week: 6048e5, month: 2629746e3, year: 31556952e3};
const SHORT_AGE = {s: 'second', m: 'minute', h: 'hour', d: 'day', w: 'week', wk: 'week', mo: 'month', y: 'year', yr: 'year'};
/** "3 hours ago", "Streamed 12 days ago" or "8mo ago" → milliseconds, or null. */
function ageOf(label) {
  const m = String(label || '').match(/(\d+)\s*(second|minute|hour|day|week|month|year|mo|wk|yr|s|m|h|d|w|y)s?\s+ago/i);
  return m ? Number(m[1]) * AGE[SHORT_AGE[m[2].toLowerCase()] || m[2].toLowerCase()] : null;
}
/** A YouTube results or channel page → video records. Reads both of YouTube's row formats (videoRenderer, lockupViewModel). */
function parseResults(html, owner = null, now = Date.now()) {
  const data = pageJson(String(html || ''), 'ytInitialData'); if (!data) return null;
  const out = [];
  for (const o of objects(data)) {
    const r = o.videoRenderer || o.compactVideoRenderer || o.gridVideoRenderer || (/VIDEO/.test(o.lockupViewModel?.contentType || '') ? o.lockupViewModel : null);
    if (!r) continue;
    const id = r.videoId || r.contentId, title = textOf(r.title) || textOf(r.metadata?.lockupMetadataViewModel?.title);
    if (!/^[\w-]{11}$/.test(id || '') || !title || /\baudio only\b|#shorts\b/i.test(title)) continue;
    const channel = first(r, x => /^UC[\w-]{22}$/.test(x.browseEndpoint?.browseId || '') && x.browseEndpoint.browseId) || owner?.channel;
    const ch = TRUSTED.get(channel); if (!ch) continue;
    let live = false, upcoming = !!r.upcomingEventData, short = false, age = null, length = '', viewers = null;
    for (const x of objects(r)) {
      if (/reelWatchEndpoint/.test(Object.keys(x).join())) short = true;
      if (/LIVE/.test(`${x.style || ''} ${x.badgeStyle || ''}`) && !/UPCOMING/.test(`${x.style || ''}`)) live = true;
      if (/UPCOMING/.test(`${x.style || ''} ${x.badgeStyle || ''}`)) upcoming = true;
      for (const v of [x.simpleText, x.text, x.content]) {
        const s = textOf(v); if (!s || s.length > 60) continue;
        if (age === null) age = ageOf(s);
        if (!length && /^\d{1,2}(:\d{2}){1,2}$/.test(s)) length = s;
        const w = s.match(/^([\d.,]+)\s*([KM]?)\s+watching/i); if (w) { live = true; viewers = Math.round(Number(w[1].replace(/,/g, '')) * ({K: 1e3, M: 1e6}[w[2].toUpperCase()] || 1)); }
      }
      if (viewers === null && Array.isArray(x.runs)) { const w = textOf(x).match(/^([\d.,]+)\s*([KM]?)\s+watching/i); if (w) { live = true; viewers = Math.round(Number(w[1].replace(/,/g, '')) * ({K: 1e3, M: 1e6}[w[2].toUpperCase()] || 1)); } }
    }
    if (short || upcoming || (!live && age === null)) continue;
    const about = first(r, x => Array.isArray(x.detailedMetadataSnippets) && textOf(x.detailedMetadataSnippets[0]?.snippetText)) || textOf(r.descriptionSnippet);
    out.push({id, title: title.slice(0, 300), url: 'https://www.youtube.com/watch?v=' + id, publisher: ch.publisher, show: ch.show, source: ch.id, world: !!ch.world,
      publishedAt: new Date(now - (live ? 0 : age)).toISOString(), approx: !live, ...(live ? {live: true} : {}), ...(viewers ? {viewers} : {}), ...(length && !live ? {length} : {}),
      ...(about ? {description: String(about).slice(0, 220)} : {})});
  }
  return uniqueVideos(out);
}
const cleanQuery = q => String(q || '').toLowerCase().replace(/[^\p{L}\p{N}&.$%' -]/gu, ' ').replace(/\s+/g, ' ').trim();
/** Live streams and videos about a topic: YouTube search (on air now, and this month) plus each main market channel's own archive. */
async function watch(q) {
  const enc = encodeURIComponent(q), page = u => fetchText('https://www.youtube.com' + u, {timeout: 9000, accept: 'text/html', limit: 5e6});
  const deep = DEEP.map(id => [...TRUSTED.values()].find(c => c.id === id));
  const jobs = [
    page(`/results?search_query=${enc}&sp=EgJAAQ%253D%253D&hl=en&gl=US`).then(t => parseResults(t)),
    page(`/results?search_query=${enc}&sp=EgQIBBAB&hl=en&gl=US`).then(t => parseResults(t)),
    ...deep.map(ch => page(`/channel/${ch.channel}/search?query=${enc}&hl=en&gl=US`).then(t => parseResults(t, ch)))
  ];
  const done = await Promise.allSettled(jobs), lists = done.map(r => r.status === 'fulfilled' ? r.value : null);
  if (lists.every(l => l === null)) throw new Error('Search unavailable');
  // A channel's own search is loose: keep rows that mention at least one of the words.
  const words = q.split(' ').filter(w => w.length > 1), hit = v => !words.length || words.some(w => `${v.title} ${v.description || ''}`.toLowerCase().includes(w));
  const all = uniqueVideos(lists.flatMap((l, i) => (l || []).filter(v => v.live || i < 2 || hit(v))));
  const items = [...all.filter(v => v.live).sort((a, b) => (a.world - b.world) || (b.viewers || 0) - (a.viewers || 0)).slice(0, 12), ...all.filter(v => !v.live).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 60)];
  return {kind: 'watch', q, items, complete: lists.every(Boolean), fetchedAt: new Date().toISOString()};
}

const https = u => /^https:\/\//.test(String(u || '')) ? String(u) : '';
/** Apple Podcasts lookup (podcast + episodes) → {show, episodes[]} */
function parsePodcast(data, p) {
  const rows = Array.isArray(data?.results) ? data.results : [];
  const show = rows.find(r => r.kind === 'podcast' || r.wrapperType === 'track');
  if (!show) return null;
  const episodes = rows.filter(r => r.kind === 'podcast-episode' || r.wrapperType === 'podcastEpisode').map(r => ({
    id: String(r.trackId || ''), title: String(r.trackName || '').slice(0, 300), publishedAt: Number.isFinite(Date.parse(r.releaseDate)) ? new Date(r.releaseDate).toISOString() : '',
    audio: https(r.episodeUrl), url: https(r.trackViewUrl), duration: Number(r.trackTimeMillis) > 0 ? Math.round(r.trackTimeMillis / 1000) : null,
    description: String(r.description || r.shortDescription || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400)
  })).filter(e => e.title && e.publishedAt && e.audio).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 3);
  const art = https(show.artworkUrl600 || show.artworkUrl100);
  if (!art || !episodes.length) return null;
  return {id: 'apple-' + show.collectionId, show: String(show.collectionName || p.term), publisher: p.publisher, artwork: art.replace(/\/\d+x\d+bb\./, '/600x600bb.'), url: https(show.collectionViewUrl), episodes};
}

async function podcasts() {
  const found = await Promise.allSettled(PODCASTS.map(async p => {
    const search = JSON.parse(await fetchText('https://itunes.apple.com/search?' + new URLSearchParams({media: 'podcast', entity: 'podcast', term: p.term, limit: '8', country: 'US'}), {timeout: 8000, accept: 'application/json', limit: 1e6}));
    const norm = v => String(v || '').toLowerCase().replace(/[\u2018\u2019`]/g, "'");
    const rows = (search.results || []).filter(r => norm(r.artistName).includes(p.artist));
    // Prefer an exact title prefix; fall back to a title that contains the show name (publishers rename shows).
    const match = rows.find(r => norm(r.collectionName).startsWith(norm(p.term))) || rows.find(r => norm(r.collectionName).includes(norm(p.term)));
    if (!match) return null;
    const data = JSON.parse(await fetchText('https://itunes.apple.com/lookup?' + new URLSearchParams({id: String(match.collectionId), entity: 'podcastEpisode', limit: '6', country: 'US'}), {timeout: 8000, accept: 'application/json', limit: 2e6}));
    return parsePodcast(data, p);
  }));
  const items = found.map(r => r.status === 'fulfilled' ? r.value : null).filter(Boolean)
    .sort((a, b) => b.episodes[0].publishedAt.localeCompare(a.episodes[0].publishedAt));
  return {kind: 'podcasts', items, fetchedAt: new Date().toISOString()};
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Methods', 'GET'); return res.status(204).end(); }
  if (req.method !== 'GET') return res.status(405).json({error: 'Use GET.'});
  const q = req.query || {};
  try {
    if (q.kind === 'videos') {
      const body = await videos();
      if (!body.items.length) return res.status(502).json({error: 'Video feeds are unavailable right now.'});
      // Fresh for 10 minutes; a stale copy may be served instantly for a day while the CDN refreshes it.
      res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=86400');
      return res.status(200).json(body);
    }
    if (q.kind === 'library') {
      const body = await library(q.desk === 'studio' ? STUDIO_EXTRA : []);
      if (!body.items.length) return res.status(502).json({error: 'The video library is unavailable right now.'});
      res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=86400');
      return res.status(200).json(body);
    }
    if (q.kind === 'live') {
      const body = await live(undefined, q.desk === 'studio' ? STUDIO_EXTRA : []);
      if (!body.items.length && !body.broadcasts.length) return res.status(502).json({error: 'Live coverage is unavailable right now.'});
      // On-air status changes often: fresh for 2 minutes, a stale copy for up to an hour while the CDN refreshes.
      res.setHeader('Cache-Control', 'public, s-maxage=120, stale-while-revalidate=3600');
      return res.status(200).json(body);
    }
    if (q.kind === 'watch') {
      const term = cleanQuery(q.q);
      if (term.length < 2 || term.length > 60) return res.status(400).json({error: 'Type 2 to 60 characters.'});
      const body = await watch(term);
      res.setHeader('Cache-Control', body.complete && body.items.length ? 'public, s-maxage=600, stale-while-revalidate=7200' : 'public, s-maxage=60');
      return res.status(200).json(body);
    }
    if (q.kind === 'podcasts') {
      const body = await podcasts();
      if (!body.items.length) return res.status(502).json({error: 'Podcasts are unavailable right now.'});
      res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=604800');
      return res.status(200).json(body);
    }
    if (q.kind === 'news') {
      const edition = String(q.edition || 'us'), category = String(q.category || 'all'), official = q.releases === '1';
      if (!EDITIONS.has(edition) || !CATEGORIES.has(category)) return res.status(400).json({error: 'Choose a valid edition and category.'});
      const params = new URLSearchParams(official ? {edition, category: 'all', kind: 'releases'} : {edition, category, section: 'today', limit: '50'});
      const text = await fetchText(FEED + '?' + params, {timeout: 55000, accept: 'application/json', limit: 1.5e6});
      const body = JSON.parse(text);
      if (!body || !Array.isArray(body.items)) return res.status(502).json({error: 'Feed unavailable.'});
      // Never pin an empty answer in the CDN for long: an empty desk is retried within a minute.
      res.setHeader('Cache-Control', body.items.length ? 'public, s-maxage=240, stale-while-revalidate=604800' : 'public, s-maxage=60');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.status(200).send(text);
    }
    return res.status(400).json({error: 'Choose kind=news, videos, live, watch or podcasts.'});
  } catch (e) {
    return res.status(502).json({error: 'Feed temporarily unavailable.'});
  }
};
module.exports.parseYouTube = parseYouTube;
module.exports.CHANNELS = CHANNELS;
module.exports.parseLivePage = parseLivePage;
module.exports.liveState = liveState;
module.exports.parseResults = parseResults;
module.exports.STUDIO_EXTRA = STUDIO_EXTRA;
module.exports.LIVE_CHANNELS = [...CHANNELS, ...WORLD_LIVE, ...STUDIO_EXTRA];
module.exports.parsePodcast = parsePodcast;
module.exports.videoChannels = [...CHANNELS, ...LIBRARY_EXTRA, ...WORLD_LIVE];
module.exports.videoSnapshot = async () => {
  const feeds = await channelVideos([...CHANNELS, ...LIBRARY_EXTRA]);
  const library = uniqueVideos(feeds.lists.flatMap(r => r.status === 'fulfilled' ? r.value.slice(0,15) : []));
  const streams = await live({lists:feeds.lists.slice(0,CHANNELS.length)});
  return {library, streams};
};
