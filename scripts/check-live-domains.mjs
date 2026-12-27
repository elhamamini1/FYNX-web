// Read-only check of the public domain move. It sends no cookies, credentials or personal data.
// Run: node scripts/check-live-domains.mjs   (GitHub Actions runs it daily and after a manual start)
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export const PRIMARY = 'https://fynxnews.com', BUSINESS = 'https://www.fynxfinanceworld.com';
// Every address that must forward in ONE permanent hop, and where it must land.
export const REDIRECTS = [
  [BUSINESS + '/', PRIMARY + '/'],
  ['https://fynxfinanceworld.com/', PRIMARY + '/'],
  ['http://www.fynxfinanceworld.com/', PRIMARY + '/'],
  ['http://fynxfinanceworld.com/', PRIMARY + '/'],
  [BUSINESS + '/tools/position-size', PRIMARY + '/tools/position-size'],
  [BUSINESS + '/tools/position-size.html', PRIMARY + '/tools/position-size'],
  [BUSINESS + '/calculator?ref=check', PRIMARY + '/calculator?ref=check'],
  [BUSINESS + '/news', PRIMARY + '/news'],
  [BUSINESS + '/pro.html?checkout=complete', PRIMARY + '/pro?checkout=complete'],
  ['https://blog.fynxfinanceworld.com/', 'https://blog.fynxnews.com/'],
  ['https://www.fynxnews.com/', PRIMARY + '/'],
  ['https://www.fynxnews.com/news', PRIMARY + '/news'],
  ['http://fynxnews.com/news', PRIMARY + '/news'],
  [PRIMARY + '/news.html', PRIMARY + '/news'],
  [PRIMARY + '/api/pricing', BUSINESS + '/api/pricing'],
  [PRIMARY + '/enterprise/', BUSINESS + '/enterprise/']
];
export const PAGES = [
  [PRIMARY + '/', PRIMARY + '/'], [PRIMARY + '/news', PRIMARY + '/news'], [PRIMARY + '/pro', PRIMARY + '/pro'],
  [PRIMARY + '/tools/position-size', PRIMARY + '/tools/position-size'], [PRIMARY + '/tools/market-holidays', PRIMARY + '/tools/market-holidays'],
  [BUSINESS + '/api/', BUSINESS + '/api/'], [BUSINESS + '/enterprise/', BUSINESS + '/enterprise/']
];
// iPhone Safari refuses a video unless the server answers a small byte range with 206.
export const VIDEOS = ['/assets/media/fynx-terminal-tour-720.mp4', '/assets/media/course/02.mp4', '/assets/media/course/36.mp4', '/assets/media/tools/mcvar-720.mp4'];
export function judgeRange({status, range, length, type}) {
  if (status !== 206) return `asked for 2 bytes, got status ${status} (${length || 'unknown'} bytes); iPhone Safari cannot play this`;
  if (!/^bytes 0-1\/\d+$/.test(range || '')) return `content-range is ${range || 'missing'}`;
  return type === 'video/mp4' ? null : `content type is ${type || 'missing'}`;
}
const SITEMAPS = [[PRIMARY, '/sitemap.xml'], [PRIMARY, '/intelligence/sitemap.xml'], [BUSINESS, '/sitemap.xml']];

export function judgeRedirect({status, location, from}, expected) {
  const target = location ? new URL(location, from).href : null;
  if (![301, 308].includes(status)) return status >= 300 && status < 400
    ? `temporary redirect ${status} to ${target}; search engines need 301 or 308` : `expected a permanent redirect, got ${status}`;
  return target === expected ? null : `forwards to ${target}, expected ${expected}`;
}
export function judgePage({status, html, robots}, canonical) {
  if (status !== 200) return `status ${status}`;
  if (/noindex/i.test(robots || '') || /<meta name="robots" content="[^"]*noindex/i.test(html)) return 'blocked from search by noindex';
  const found = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  return found === canonical ? null : `canonical is ${found || 'missing'}, expected ${canonical}`;
}
const get = (url, redirect = 'manual') => fetch(url, {redirect, headers: {'User-Agent': 'FYNX-domain-check/1.0 (+https://fynxnews.com/contact)'}, signal: AbortSignal.timeout(20000)});

async function main() {
  const failures = [], line = (ok, name, note) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? ' — ' + note : ''}`); if (!ok) failures.push(`${name}: ${note}`); };
  const attempt = async (name, work) => { try { const problem = await work(); line(!problem, name, problem); } catch (error) { line(false, name, error?.cause?.code || error.message); } };
  for (const [from, to] of REDIRECTS) await attempt(from, async () => {
    const r = await get(from); await r.body?.cancel();
    const problem = judgeRedirect({status: r.status, location: r.headers.get('location'), from}, to);
    return problem && `${problem} [served by ${r.headers.get('server') || 'unknown'}]`;
  });
  for (const [url, canonical] of PAGES) await attempt(url, async () => { const r = await get(url); return judgePage({status: r.status, html: await r.text(), robots: r.headers.get('x-robots-tag')}, canonical); });
  for (const [origin, path] of SITEMAPS) await attempt(origin + path, async () => {
    const r = await get(origin + path); if (r.status !== 200) return `status ${r.status}`;
    const locs = [...(await r.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    if (!locs.length) return 'no addresses listed';
    const wrong = locs.filter(u => !u.startsWith(origin + '/')); return wrong.length ? `${wrong.length} addresses on another host, such as ${wrong[0]}` : null;
  });
  for (const path of VIDEOS) for (const origin of [PRIMARY, BUSINESS]) await attempt('video ' + origin + path, async () => {
    const r = await fetch(origin + path, {headers: {Range: 'bytes=0-1', 'User-Agent': 'FYNX-domain-check/1.0 (+https://fynxnews.com/contact)'}, signal: AbortSignal.timeout(20000)}), h = name => r.headers.get(name); await r.body?.cancel();
    console.log(`     ${r.status} ${r.url} range=${h('content-range')} length=${h('content-length')} accept=${h('accept-ranges')} encoding=${h('content-encoding')} cache=${h('cf-cache-status') || h('x-cache')} type=${h('content-type')} server=${h('server')}`);
    return judgeRange({status: r.status, range: h('content-range'), length: h('content-length'), type: h('content-type')});
  });
  await attempt('robots.txt names the primary sitemap', async () => (await (await get(PRIMARY + '/robots.txt')).text()).includes(PRIMARY + '/sitemap.xml') ? null : 'sitemap line missing');
  // The Firebase web configuration is public. Google sign-in and verification links fail on a domain missing here.
  await attempt('Firebase sign-in accepts fynxnews.com', async () => {
    const key = readFileSync(new URL('../auth/firebase.js', import.meta.url), 'utf8').match(/apiKey: "([^"]+)"/)[1];
    const r = await fetch('https://identitytoolkit.googleapis.com/v1/projects?key=' + key, {headers: {Referer: PRIMARY + '/'}, signal: AbortSignal.timeout(20000)});
    if (!r.ok) return `could not read the project settings (${r.status})`;
    const domains = (await r.json()).authorizedDomains || [];
    const missing = ['fynxnews.com', 'www.fynxfinanceworld.com'].filter(d => !domains.includes(d)); return missing.length ? 'not authorized: ' + missing.join(', ') : null;
  });
  console.log(failures.length ? `\n${failures.length} problem(s):\n- ${failures.join('\n- ')}` : '\nAll domain checks passed.');
  process.exitCode = failures.length ? 1 : 0;
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
