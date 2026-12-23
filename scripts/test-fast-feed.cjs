/* fn/feed.js: YouTube channel feeds become FYNX TV video records; bad entries are skipped. */
'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict');
const {parseYouTube} = require('../fn/feed.js');
const ch = {id: 'cnbc-tv', publisher: 'CNBC', show: 'CNBC Television'};
const entry = (id, title, published) => `<entry><yt:videoId>${id}</yt:videoId><title>${title}</title><published>${published}</published><media:group><media:description>About &amp; more</media:description></media:group></entry>`;
test('parses videos with thumbnail, link and decoded text', () => {
  const xml = '<feed>' + entry('AbCdEfGhIj0', 'Stocks &amp; bonds rally', '2026-12-03T20:00:00+00:00') + entry('bad', 'Skip me', '2026-12-03T20:00:00Z') + entry('AbCdEfGhIj1', '', '2026-12-03T20:00:00Z') + entry('AbCdEfGhIj2', 'No date', 'x') + '</feed>';
  const v = parseYouTube(xml, ch);
  assert.equal(v.length, 1);
  assert.deepEqual({...v[0], description: undefined}, {id: 'AbCdEfGhIj0', title: 'Stocks & bonds rally', url: 'https://www.youtube.com/watch?v=AbCdEfGhIj0', publishedAt: '2026-12-03T20:00:00.000Z',
    thumbnail: 'https://i.ytimg.com/vi/AbCdEfGhIj0/hqdefault.jpg', publisher: 'CNBC', show: 'CNBC Television', source: 'cnbc-tv', description: undefined});
  assert.equal(v[0].description, 'About & more');
});
test('caps a feed at 30 entries', () => {
  const xml = '<feed>' + Array.from({length: 40}, (_, i) => entry('AbCdEfGhI' + String(i).padStart(2, '0'), 'T' + i, '2026-12-03T20:00:00Z')).join('') + '</feed>';
  assert.equal(parseYouTube(xml, ch).length, 30);
});

test('invalid numeric XML entities do not discard a channel or later videos', () => {
  const xml = '<feed>' + entry('AbCdEfGhIj0', 'Bad &#x110000; &#999999999999999999999999; &#xD800; &#0;', '2026-12-03T20:00:00Z') + entry('AbCdEfGhIj1', 'Market &#x1F4C8; &#65; &constructor; &unknown;', '2026-12-03T20:00:00Z') + '</feed>';
  const videos = parseYouTube(xml, ch);
  assert.equal(videos.length, 2);
  assert.equal(videos[0].title, 'Bad \uFFFD \uFFFD \uFFFD \uFFFD');
  assert.equal(videos[1].title, 'Market 📈 A &constructor; &unknown;');
});

test('live page: only a stream that is on air now is returned, with its live thumbnail', () => {
  const {parseLivePage} = require('../fn/feed.js');
  const ch = {id: 'bloomberg-tv', publisher: 'Bloomberg', show: 'Bloomberg Television'};
  const page = '<link rel="canonical" href="https://www.youtube.com/watch?v=dp8PhLsUcFE"><meta name="title" content="Bloomberg Business News Live &amp; Markets">"liveBroadcastDetails":{"isLiveNow":true,"startTimestamp":"2026-12-03T13:00:00+00:00"}';
  const v = parseLivePage(page, ch);
  assert.equal(v.id, 'dp8PhLsUcFE');
  assert.equal(v.title, 'Bloomberg Business News Live & Markets');
  assert.equal(v.live, true);
  assert.equal(v.thumbnail, 'https://i.ytimg.com/vi/dp8PhLsUcFE/hqdefault_live.jpg');
  assert.equal(parseLivePage(page.replace('"isLiveNow":true', '"isLiveNow":false,"isUpcoming":true'), ch), null, 'scheduled streams are not live');
  assert.equal(parseLivePage('<html>consent</html>', ch), null);
});

test('YouTube Shorts are left out of the video feed', () => {
  const {parseYouTube} = require('../fn/feed.js');
  const entry = (id, link) => `<entry><yt:videoId>${id}</yt:videoId><title>T ${id}</title><link rel="alternate" href="${link}"/><published>2026-12-03T10:00:00+00:00</published></entry>`;
  const xml = '<feed>' + entry('aaaaaaaaaaa', 'https://www.youtube.com/watch?v=aaaaaaaaaaa') + entry('bbbbbbbbbbb', 'https://www.youtube.com/shorts/bbbbbbbbbbb') + '</feed>';
  assert.deepEqual(parseYouTube(xml, {id: 'x', publisher: 'X', show: 'X'}).map(v => v.id), ['aaaaaaaaaaa']);
});

test('podcasts: newest playable episodes with large artwork; shows without audio are dropped', () => {
  const {parsePodcast} = require('../fn/feed.js');
  const p = {term: 'Odd Lots', publisher: 'Bloomberg'};
  const show = {wrapperType: 'track', kind: 'podcast', collectionId: 1056200096, collectionName: 'Odd Lots', artworkUrl600: 'https://is1-ssl.mzstatic.com/image/thumb/a/100x100bb.jpg', collectionViewUrl: 'https://podcasts.apple.com/us/podcast/odd-lots/id1056200096'};
  const ep = (n, day, audio) => ({wrapperType: 'podcastEpisode', kind: 'podcast-episode', trackId: n, trackName: 'Episode ' + n, releaseDate: `2026-12-0${day}T10:00:00Z`, episodeUrl: audio, trackTimeMillis: 2400000, description: '<p>About <b>rates</b></p>'});
  const out = parsePodcast({results: [show, ep(1, 1, 'https://a/1.mp3'), ep(2, 3, 'https://a/2.mp3'), ep(3, 2, 'http://insecure/3.mp3')]}, p);
  assert.equal(out.artwork, 'https://is1-ssl.mzstatic.com/image/thumb/a/600x600bb.jpg');
  assert.deepEqual(out.episodes.map(e => e.title), ['Episode 2', 'Episode 1']);
  assert.equal(out.episodes[0].duration, 2400);
  assert.equal(out.episodes[0].description, 'About rates');
  assert.equal(parsePodcast({results: [show]}, p), null);
  assert.equal(parsePodcast({}, p), null);
});

// Mock upstream feeds; no external requests or live publisher credentials needed.
test('video and live endpoints deduplicate upstream videos and keep on-air items out of broadcasts', async () => {
  const handler = require('../fn/feed.js');
  const priorFetch = global.fetch;
  const timestamp = '2026-12-03T20:00:00Z';
  const xml = '<feed>' + entry('AbCdEfGhIj0', 'Full show', timestamp) + entry('AbCdEfGhIj0', 'Full show duplicate', timestamp) + entry('AbCdEfGhIj1', 'Market update', timestamp) + entry('AbCdEfGhIj2', 'Another update', timestamp) + '</feed>';
  global.fetch = async url => ({ok: true, text: async () => String(url).includes('/live') ? '<link rel="canonical" href="https://www.youtube.com/watch?v=AbCdEfGhIj0">"liveBroadcastDetails":{"isLiveNow":true}' : xml});
  const request = async kind => {
    const response = {setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; }};
    await handler({method: 'GET', query: {kind}}, response);
    assert.equal(response.code, 200);
    return response.body;
  };
  try {
    const videos = await request('videos');
    assert.deepEqual(videos.items.map(v => v.id), ['AbCdEfGhIj0', 'AbCdEfGhIj1', 'AbCdEfGhIj2']);
    const live = await request('live');
    assert.deepEqual(live.items.map(v => v.id), ['AbCdEfGhIj0']);
    assert.deepEqual(live.broadcasts.map(v => v.id), ['AbCdEfGhIj1', 'AbCdEfGhIj2']);
  } finally { global.fetch = priorFetch; }
});

test('current live player metadata identifies only the active, embeddable channel stream', () => {
  const {parseLivePage, CHANNELS} = require('../fn/feed.js');
  const ch = CHANNELS[0], videoId = 'AbCdEfGhIj7';
  const page = (details={}, status={}) => '<script>var ytInitialPlayerResponse = '+JSON.stringify({
    videoDetails:{videoId,title:'Markets TV',channelId:ch.channel,isLive:true,...details},
    playabilityStatus:{status:'OK',playableInEmbed:true,liveStreamability:{liveStreamabilityRenderer:{videoId}},...status}
  })+';</script>';
  assert.equal(parseLivePage(page(),ch).id,videoId);
  assert.equal(parseLivePage(page({isLive:false,isLiveContent:true}),ch),null);
  assert.equal(parseLivePage(page({isUpcoming:true}),ch),null);
  assert.equal(parseLivePage(page({channelId:'other'}),ch),null);
  assert.equal(parseLivePage(page({}, {playableInEmbed:false}),ch),null);
  assert.equal(parseLivePage(page({}, {status:'UNPLAYABLE'}),ch),null);
  assert.equal(parseLivePage(page({}, {liveStreamability:{}}),ch),null);
});

test('channel outages keep the library but cannot renew a live badge or an old publication date', () => {
  const {build} = require('./refresh-video.cjs');
  const now=Date.now(), publishedAt=new Date(now-86400000).toISOString();
  const first={id:'AbCdEfGhIj1',source:'cnbc-tv',title:'First',publishedAt};
  const second={...first,id:'AbCdEfGhIj2',source:'bloomberg-tv',title:'Second'};
  const streams={items:[{...first,live:true}],broadcasts:[first,second],fetchedAt:publishedAt};
  const prior=build({library:[first,second],streams},null,now);
  assert.deepEqual(prior.live.map(v=>v.id),[first.id]);
  assert.deepEqual(prior.broadcasts.map(v=>v.id),[second.id]);
  const partial=build({library:[first, first, {...second,id:'invalid'}],streams:{}},prior,now+1000);
  assert.deepEqual(partial.items.map(v=>v.id).sort(),[first.id,second.id]);
  assert.deepEqual(partial.live,[]);
  const offline=build({library:[],streams:{}},partial,now+2000);
  assert.equal(offline.liveCheckedAt,null);
  assert.equal(offline.fetchedAt,partial.fetchedAt);
  assert.deepEqual(offline.items,partial.items);
});

/* --- Studio: bot checks, wider channel list and search ------------------------------------------------------------------ */
const wallPage = (ch, {live = true, owner = ch.channel} = {}) => '<script>var ytInitialPlayerResponse = ' + JSON.stringify({playabilityStatus: {status: 'LOGIN_REQUIRED', reason: 'Sign in to confirm you’re not a bot'}}) + ';</script><script>var ytInitialData = ' +
  JSON.stringify({currentVideoEndpoint: {watchEndpoint: {videoId: 'QB5BNdBFujE'}}, contents: [{videoPrimaryInfoRenderer: {title: {runs: [{text: 'Bloomberg Business News Live'}]}, viewCount: {videoViewCountRenderer: {viewCount: {runs: [{text: '2,233'}, {text: ' watching now'}]}, isLive: live}}}}, {videoSecondaryInfoRenderer: {owner: {videoOwnerRenderer: {navigationEndpoint: {browseEndpoint: {browseId: owner}}}}}}]}) + ';</script>';
test('a bot check on the player no longer reads as off air', () => {
  const {parseLivePage, liveState, CHANNELS} = require('../fn/feed.js'), ch = CHANNELS[1];
  const v = parseLivePage(wallPage(ch), ch);
  assert.equal(v.id, 'QB5BNdBFujE'); assert.equal(v.title, 'Bloomberg Business News Live'); assert.equal(v.viewers, 2233);
  assert.equal(liveState(wallPage(ch), ch), 'live');
  assert.equal(parseLivePage(wallPage(ch, {live: false}), ch), null); assert.equal(liveState(wallPage(ch, {live: false}), ch), 'unknown', 'never claims off air behind a check');
  assert.equal(parseLivePage(wallPage(ch, {owner: 'UCsomebodyelse0000000000'}), ch), null, 'another channel’s stream is not this one');
  assert.equal(liveState('<script>var ytInitialData = ' + JSON.stringify({metadata: {channelMetadataRenderer: {externalId: ch.channel}}}) + ';</script>', ch), 'offline', 'the channel page means nothing is on air');
  assert.equal(liveState('<html>consent</html>', ch), 'unknown');
});
test('search results: both YouTube row formats, trusted channels only, no Shorts or scheduled streams', () => {
  const {parseResults, CHANNELS} = require('../fn/feed.js'), [cnbc, bbg] = CHANNELS, now = Date.parse('2026-12-23T05:00:00Z');
  const row = (id, title, channel, more) => ({videoRenderer: {videoId: id, title: {runs: [{text: title}]}, ownerText: {runs: [{text: 'x', navigationEndpoint: {browseEndpoint: {browseId: channel}}}]}, ...more}});
  const page = d => '<script>var ytInitialData = ' + JSON.stringify(d) + ';</script>';
  const rows = parseResults(page({contents: [
    row('AbCdEfGhIj0', 'Nvidia live', cnbc.channel, {badges: [{metadataBadgeRenderer: {style: 'BADGE_STYLE_TYPE_LIVE_NOW', label: 'LIVE'}}], viewCountText: {runs: [{text: '2.1K'}, {text: ' watching'}]}}),
    row('AbCdEfGhIj1', 'Nvidia falls', cnbc.channel, {publishedTimeText: {simpleText: '3 hours ago'}, lengthText: {simpleText: '6:21'}}),
    row('AbCdEfGhIj2', 'FREE NVIDIA SIGNALS LIVE', 'UCscamscamscamscamscams0', {badges: [{metadataBadgeRenderer: {style: 'BADGE_STYLE_TYPE_LIVE_NOW'}}]}),
    row('AbCdEfGhIj3', 'Later today', cnbc.channel, {upcomingEventData: {startTime: '1'}}),
    {lockupViewModel: {contentId: 'AbCdEfGhIj4', contentType: 'LOCKUP_CONTENT_TYPE_VIDEO', contentImage: {thumbnailViewModel: {overlays: [{badges: [{thumbnailBadgeViewModel: {text: '5:02', badgeStyle: 'THUMBNAIL_OVERLAY_BADGE_STYLE_DEFAULT'}}]}]}}, metadata: {lockupMetadataViewModel: {title: {content: 'Uranium demand'}, image: {x: {browseEndpoint: {browseId: bbg.channel}}}, metadata: {rows: [{text: {content: '17K views'}}, {text: {content: '8 months ago'}}]}}}}}
  ]}), null, now);
  assert.deepEqual(rows.map(v => v.id), ['AbCdEfGhIj0', 'AbCdEfGhIj1', 'AbCdEfGhIj4']);
  assert.equal(rows[0].live, true); assert.equal(rows[0].viewers, 2100);
  assert.equal(rows[1].publishedAt, '2026-12-23T02:00:00.000Z'); assert.equal(rows[1].length, '6:21');
  assert.equal(rows[2].source, 'bloomberg-tv'); assert.equal(rows[2].publishedAt.slice(0, 7), '2026-04');
  assert.equal(parseResults('<html>blocked</html>'), null);
});
test('kind=watch checks its input, merges searches, and reports an outage instead of an empty answer', async () => {
  const handler = require('../fn/feed.js'), {CHANNELS} = handler, prior = global.fetch, urls = [];
  const request = async query => { const r = {headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }}; await handler({method: 'GET', query}, r); return r; };
  const page = '<script>var ytInitialData = ' + JSON.stringify({a: {videoRenderer: {videoId: 'AbCdEfGhIj1', title: {simpleText: 'Uranium rally'}, publishedTimeText: {simpleText: '2 days ago'}, ownerText: {runs: [{navigationEndpoint: {browseEndpoint: {browseId: CHANNELS[0].channel}}}]}}}}) + ';</script>';
  try {
    global.fetch = async u => { urls.push(String(u)); return {ok: true, text: async () => page}; };
    assert.equal((await request({kind: 'watch', q: ' '})).code, 400);
    const ok = await request({kind: 'watch', q: '  Uranium <b>&& '});
    assert.equal(ok.code, 200); assert.equal(ok.body.q, 'uranium b &&'); assert.deepEqual(ok.body.items.map(v => v.id), ['AbCdEfGhIj1']); assert.match(ok.headers['Cache-Control'], /s-maxage=600/);
    assert.ok(urls.every(u => u.startsWith('https://www.youtube.com/')));
    global.fetch = async () => ({ok: true, text: async () => '<html>blocked</html>'});
    assert.equal((await request({kind: 'watch', q: 'uranium'})).code, 502);
  } finally { global.fetch = prior; }
});
test('quotes compare with the previous session, not with the start of the range', async () => {
  const handler = require('../fn/market.js'), prior = global.fetch, day = d => Date.parse(`2026-12-${d}T14:30:00Z`) / 1000;
  const chart = {chart: {result: [{meta: {symbol: 'NVDA', regularMarketPrice: 134.93, regularMarketTime: Date.parse('2026-12-22T21:00:00Z') / 1000, gmtoffset: -18000, chartPreviousClose: 119.22, previousClose: 119.22}, timestamp: [16, 17, 18, 21, 22].map(day), indicators: {quote: [{close: [123.28, 137.77, 141.22, 141.44, 134.93]}]}}]}};
  const r = {setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, send(b) { this.body = JSON.parse(b); return this; }};
  try { global.fetch = async () => ({ok: true, json: async () => chart}); await handler({method: 'GET', query: {op: 'quotes', symbols: 'NVDA'}}, r); } finally { global.fetch = prior; }
  assert.equal(r.body.quotes.NVDA.previousClose, 141.44); assert.ok(Math.abs(r.body.quotes.NVDA.changePercent + 4.6026) < 0.01);
});
