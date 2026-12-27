import {test} from 'node:test';
import assert from 'node:assert/strict';
import {judgeRedirect, judgePage, judgeRange, REDIRECTS, PRIMARY, BUSINESS} from './check-live-domains.mjs';
import {legacy} from '../cloudflare/domains/legacy.mjs';
import {handle} from '../cloudflare/domains/worker.mjs';

test('temporary, missing and misdirected redirects are reported', () => {
  const from = BUSINESS + '/';
  assert.equal(judgeRedirect({status: 301, location: PRIMARY + '/', from}, PRIMARY + '/'), null);
  assert.equal(judgeRedirect({status: 308, location: '/news', from: PRIMARY + '/news.html'}, PRIMARY + '/news'), null);
  assert.match(judgeRedirect({status: 302, location: PRIMARY + '/', from}, PRIMARY + '/'), /temporary redirect 302/);
  assert.match(judgeRedirect({status: 200, location: null, from}, PRIMARY + '/'), /got 200/);
  assert.match(judgeRedirect({status: 301, location: PRIMARY + '/home', from}, PRIMARY + '/'), /forwards to/);
});
test('a page must be reachable, indexable and self-canonical', () => {
  const html = `<link rel="canonical" href="${PRIMARY}/news">`;
  assert.equal(judgePage({status: 200, html}, PRIMARY + '/news'), null);
  assert.match(judgePage({status: 200, html, robots: 'noindex'}, PRIMARY + '/news'), /noindex/);
  assert.match(judgePage({status: 200, html}, PRIMARY + '/'), /canonical is/);
});
test('the Workers in this repository already answer every listed address with one permanent redirect', async () => {
  for (const [from, to] of REDIRECTS) {
    const host = new URL(from).hostname, request = new Request(from, {redirect: 'manual'});
    const response = host.endsWith('fynxnews.com') ? await handle(request, {MOVE: 'enabled'}, () => assert.fail('origin read for ' + from)) : await legacy(request, () => assert.fail('origin read for ' + from));
    assert.equal(judgeRedirect({status: response.status, location: response.headers.get('location'), from}, to), null, from);
  }
});
test('a video that cannot be read in byte ranges is reported', async () => {
  assert.equal(judgeRange({status: 206, range: 'bytes 0-1/6611669', length: '2', type: 'video/mp4'}), null);
  assert.match(judgeRange({status: 200, length: '6611669', type: 'video/mp4'}), /iPhone Safari/);
  let asked; const media = PRIMARY + '/assets/media/course/02.mp4';
  const response = await handle(new Request(media, {headers: {Range: 'bytes=0-1'}}), {MOVE: 'enabled'}, async request => { asked = request.headers.get('Range'); return new Response('ab', {status: 206, headers: {'Content-Range': 'bytes 0-1/9', 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes'}}); });
  assert.equal(asked, 'bytes=0-1'); assert.equal(response.status, 206); assert.equal(response.headers.get('Content-Range'), 'bytes 0-1/9');
});
