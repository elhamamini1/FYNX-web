'use strict';

// Only the two fixed Google endpoints receive these requests. The publisher
// URL returned here is untrusted and must go through the caller's transport.
const AGENT = 'Mozilla/5.0 (compatible; FYNXPreview/1.0; +https://fynxnews.com/)';

async function read(url, init, limit, enough) {
  const res = await fetch('https://news.google.com' + url, {
    ...init, redirect: 'error', headers: {'User-Agent': AGENT, 'Accept-Language': 'en-US,en;q=0.8', ...init.headers}
  });
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error((init.method === 'POST' ? 'Google News decode ' : '') + 'HTTP ' + res.status);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = '', size = 0;
  try {
    while (size < limit) {
      const {done, value} = await reader.read();
      if (done) break;
      text += decoder.decode(value.subarray(0, limit - size), {stream: true});
      size += value.length;
      if (enough?.test(text)) break;
    }
    return text + decoder.decode();
  } finally { await reader.cancel().catch(() => {}); }
}

async function resolveGoogle(url, signal = AbortSignal.timeout(6000)) {
  const u = new URL(url);
  const id = u.pathname.match(/^\/(?:rss\/)?(?:articles|read)\/([A-Za-z0-9_-]{20,2048})$/)?.[1];
  if (u.origin !== 'https://news.google.com' || !id) throw new Error('Unknown Google News link');
  const page = await read('/rss/articles/' + id + '?hl=en-US&gl=US&ceid=US:en', {signal}, 1500000,
    /data-n-a-sg="[^"]+"[\s\S]*?data-n-a-ts="\d+"|data-n-a-ts="\d+"[\s\S]*?data-n-a-sg="[^"]+"/);
  const sg = page.match(/data-n-a-sg="([^"]{1,2048})"/)?.[1], ts = page.match(/data-n-a-ts="(\d{1,16})"/)?.[1];
  if (!sg || !ts) throw new Error('Google News signature missing');
  const inner = JSON.stringify(['garturlreq',[['X','X',['X','X'],null,null,1,1,'US:en',null,1,null,null,null,null,null,0,1],'X','X',1,[1,1,1],1,1,null,0,0,null,0], id, Number(ts), sg]);
  const raw = await read('/_/DotsSplashUi/data/batchexecute', {
    signal, method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},
    body:'f.req=' + encodeURIComponent(JSON.stringify([[['Fbv4je', inner]]]))
  }, 64000);
  const payload = JSON.parse(raw.split('\n\n')[1]);
  const target = new URL(JSON.parse(payload[0][2])[1]);
  if (target.protocol !== 'https:' || target.username || target.password || target.port ||
      /(^|\.)google\.com\.?$/i.test(target.hostname)) throw new Error('Google News link did not resolve');
  target.hash = '';
  return target.href;
}
module.exports = {resolveGoogle};
