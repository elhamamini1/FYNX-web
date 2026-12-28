// Crawl the packaged site the way a search engine receives it: static files, then both domain Workers.
// Run after package-static.cjs and build-i18n-pages.cjs:  node scripts/test-edge-publication.mjs [dist]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {parse} from 'parse5';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.resolve(process.argv[2] || path.join(root, 'dist'));
const NEWS = 'https://fynxnews.com', BUSINESS = 'https://www.fynxfinanceworld.com';

// The Workers import a generated route list. Load copies beside this build's list and leave the checkout alone.
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'fynx-edge-'));
const workers = path.join(temp, 'cloudflare/domains');
fs.mkdirSync(workers, {recursive:true});
fs.mkdirSync(path.join(temp, 'assets/js/finance'), {recursive:true});
const quoteModule = 'assets/js/finance/sol-usdc.mjs';
fs.copyFileSync(path.join(dist, quoteModule), path.join(temp, quoteModule));
for (const file of ['worker.mjs','legacy.mjs','domain-move.mjs','redirects.mjs','sections.mjs','sol-usdc.mjs']) fs.copyFileSync(path.join(root, 'cloudflare/domains', file), path.join(workers, file));
fs.copyFileSync(path.join(dist, 'assets/config/url-routes.json'), path.join(workers, 'url-routes.json'));
const {handle} = await import(pathToFileURL(path.join(workers, 'worker.mjs')));
const {legacy} = await import(pathToFileURL(path.join(workers, 'legacy.mjs')));

const TYPES = {'.html':'text/html; charset=utf-8', '.xml':'application/xml', '.txt':'text/plain', '.js':'application/javascript', '.css':'text/css', '.json':'application/json'};
const isFile = file => fs.statSync(file, {throwIfNoEntry:false})?.isFile();
// GitHub Pages: exact file, then name.html, then a directory index, then 404.html.
function pages(request) {
  const url = new URL(request.url), file = path.join(dist, decodeURIComponent(url.pathname));
  assert(file === dist || file.startsWith(dist + path.sep) || file === dist + '/');
  const send = (target, status = 200) => new Response(request.method === 'HEAD' ? null : fs.readFileSync(target), {status, headers:{'Content-Type':TYPES[path.extname(target)] || 'application/octet-stream'}});
  if (url.pathname.endsWith('/')) return isFile(file + 'index.html') ? send(file + 'index.html') : send(path.join(dist, '404.html'), 404);
  if (isFile(file)) return send(file);
  if (isFile(file + '.html')) return send(file + '.html');
  if (isFile(path.join(file, 'index.html'))) return new Response(null, {status:301, headers:{Location:url.origin + url.pathname + '/' + url.search}});
  return send(path.join(dist, '404.html'), 404);
}
function fetchPublic(address, method = 'GET') {
  const request = new Request(address, {method, redirect:'manual'});
  return new URL(address).hostname.endsWith('fynxnews.com') ? handle(request, {MOVE:'enabled'}, next => legacy(next, pages)) : legacy(request, pages);
}
function inspect(html) {
  const page = {canonicals:[], alternates:{}, links:new Set(), robots:''};
  (function walk(node) {
    const attrs = Object.fromEntries((node.attrs || []).map(a => [a.name, a.value]));
    if (node.tagName === 'link' && attrs.rel === 'canonical') page.canonicals.push(attrs.href);
    if (node.tagName === 'link' && attrs.rel === 'alternate' && attrs.hreflang) page.alternates[attrs.hreflang] = attrs.href;
    if (node.tagName === 'meta' && attrs.name === 'robots') page.robots = attrs.content;
    if (node.tagName === 'a' && attrs.href) page.links.add(attrs.href);
    for (const child of node.childNodes || []) walk(child);
  })(parse(html));
  return page;
}
const cache = new Map(), problems = [];
async function load(address) {
  if (!cache.has(address)) {
    const response = await fetchPublic(address);
    cache.set(address, {status:response.status, header:response.headers.get('x-robots-tag') || '', ...inspect(response.status === 200 ? await response.text() : '')});
  }
  return cache.get(address);
}

// 1. Sitemaps: one host each, and every address is a live, indexable, self-canonical page.
const robots = await (await fetchPublic(NEWS + '/robots.txt')).text();
const maps = [...robots.matchAll(/^Sitemap: (\S+)$/gm)].map(m => m[1]);
assert(maps.includes(NEWS + '/sitemap.xml') && maps.includes(NEWS + '/sitemap-languages.xml'), 'robots.txt must list the public sitemaps');
const listed = new Set();
for (const map of [...maps, BUSINESS + '/sitemap.xml']) {
  const response = await fetchPublic(map);
  assert.equal(response.status, 200, map);
  for (const [, address] of (await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)) {
    if (new URL(address).origin !== new URL(map).origin) problems.push(`${map} lists another host: ${address}`);
    listed.add(address);
  }
}
assert(listed.size > 500, 'the sitemaps are unexpectedly small');
for (const address of listed) {
  const page = await load(address);
  if (page.status !== 200) { problems.push(`sitemap address returns ${page.status}: ${address}`); continue; }
  if (page.canonicals.length !== 1 || page.canonicals[0] !== address) problems.push(`canonical of ${address} is ${page.canonicals.join(', ') || 'missing'}`);
  if (/noindex/i.test(page.robots + page.header)) problems.push('noindex page in a sitemap: ' + address);
  // 2. Language versions point at each other.
  for (const [language, other] of Object.entries(page.alternates)) {
    const target = await load(other);
    if (target.status !== 200 || target.canonicals[0] !== other) problems.push(`hreflang ${language} on ${address} is not a canonical page: ${other}`);
    else if (!Object.values(target.alternates).includes(address)) problems.push(`hreflang ${language} on ${address} is not returned by ${other}`);
  }
  // 3. Static links never name a ?lang= copy or a missing page.
  for (const href of page.links) {
    let url; try { url = new URL(href, address); } catch { continue; }
    if (![NEWS, BUSINESS].includes(url.origin)) continue;
    // The story reader is excluded from search and needs its parameters. Any other page is a duplicate.
    if (url.searchParams.has('lang') && !/noindex/i.test((await load(url.origin + url.pathname)).robots)) problems.push(`${address} links to a language copy: ${href}`);
    url.hash = '';
    if (!cache.has('HEAD ' + url.href)) cache.set('HEAD ' + url.href, (await fetchPublic(url.href, 'HEAD')).status);
    if (cache.get('HEAD ' + url.href) >= 400) problems.push(`${address} links to a missing page: ${href}`);
  }
}

// 4. Every old or alternative address reaches the same page in one permanent step, with its parameters.
for (const page of ['/tools/crypto', '/tools/position-size', '/tools/trading-journal']) {
  assert(listed.has(NEWS + page), page + ' must be in the sitemap');
  for (const variant of ['https://www.fynxfinanceworld.com' + page, 'http://fynxfinanceworld.com' + page, NEWS + page + '.html', NEWS + page + '/', 'http://fynxnews.com' + page, 'https://www.fynxnews.com' + page + '.html']) {
    const query = '?lang=en&stopPips=20&utm_source=test', response = await fetchPublic(variant + query);
    assert([301, 308].includes(response.status), `${variant} returned ${response.status}`);
    assert.equal(response.headers.get('location'), NEWS + page + query, variant);
  }
  const copy = await load(NEWS + page + '?lang=en');
  assert.deepEqual(copy.canonicals, [NEWS + page], 'parameter copies consolidate to the clean address');
}
assert.equal((await fetchPublic(NEWS + '/tools/no-such-page')).status, 404, 'unknown pages must not be soft 404s');

fs.rmSync(temp, {recursive:true, force:true});
if (problems.length) { console.error(problems.slice(0, 40).join('\n')); console.error(`${problems.length} publication problems`); process.exitCode = 1; }
else console.log(`Edge publication passed: ${listed.size} sitemap addresses are live, indexable and self-canonical, with reciprocal languages.`);
