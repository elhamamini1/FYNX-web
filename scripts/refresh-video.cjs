'use strict';
// Keep only publisher metadata. Playback and images stay on YouTube.
const fs = require('node:fs');
const path = require('node:path');
const {videoSnapshot, videoChannels} = require('../fn/feed.js');
const bySource = new Map(videoChannels.map(channel => [channel.id,channel]));
const byDate = (a,b) => b.publishedAt.localeCompare(a.publishedAt);

function clean(rows, now) {
  const seen = new Set();
  const items = [];
  for (const v of Array.isArray(rows) ? rows : []) {
    const channel = bySource.get(v?.source);
    if (!channel || !/^[\w-]{11}$/.test(v.id) || seen.has(v.id) ||
        typeof v.title !== 'string' || !v.title.trim() || /\baudio only\b/i.test(v.title) ||
        !(Date.parse(v.publishedAt) <= now)) continue;
    seen.add(v.id);
    items.push({id:v.id, source:channel.id, show:channel.show, publisher:channel.publisher,
      title:v.title.trim().slice(0,300), publishedAt:new Date(v.publishedAt).toISOString(),
      ...(v.description ? {description:String(v.description).replace(/\s+/g,' ').trim().slice(0,220)} : {})});
  }
  return items;
}

function build({library,streams}, previous, now = Date.now()) {
  const current = clean(library, now);
  const retained = clean(previous?.items, now);
  const live = clean(streams?.items?.filter(v=>v.live===true), now).map(v=>({...v,live:true}));
  const checked = new Set(live.map(v=>v.id));
  // An outage for one broadcaster must not erase other publishers or promote an old stream to live.
  const items = [];
  for (const source of bySource.keys()) {
    const fresh = current.filter(v=>v.source===source);
    const rows = fresh.length ? fresh : retained.filter(v=>v.source===source);
    for (const v of rows.slice(0,15)) {
      if (!checked.has(v.id)) { items.push(v); checked.add(v.id); }
    }
  }
  if (!items.length) throw Error('No valid video library');
  const ids = new Set(live.map(v=>v.id));
  const broadcasts = clean([...(streams?.broadcasts || []), ...(previous?.broadcasts || [])],now)
    .filter(v=>!ids.has(v.id)).slice(0,9);
  return {
    fetchedAt:current.length ? new Date(now).toISOString() : previous.fetchedAt,
    liveCheckedAt:live.length ? streams.fetchedAt : null,
    live, broadcasts, items:items.sort(byDate)
  };
}

async function refresh(target, previous) {
  let prior;
  for (const file of [previous,path.join(__dirname,'../assets/world/video.json')]) {
    try {
      const data = JSON.parse(fs.readFileSync(file,'utf8'));
      if (clean(data.items, Date.now()).length) {prior=data;break;}
    } catch { /* First publication or unreadable snapshot. */ }
  }
  const input = await videoSnapshot();
  const result = build(input,prior);
  console.log('Library entries', result.items.length, 'fresh from channel feeds', input.library.length,
    'confirmed live', result.live.length, 'recent broadcasts', result.broadcasts.length);
  if (!input.library.length) console.warn('::warning::Retaining the last available video library.');
  fs.writeFileSync(target,JSON.stringify(result,null,2)+'\n');
}

if (require.main === module) refresh(...process.argv.slice(2));
module.exports = {build};
