// Serve the Firebase-hosted popup helper from the canonical site. Enable only
// after registering the callback with both providers (docs/terminal-access.md).
const host = 'www.fynxfinanceworld.com';
const upstream = 'fynx-c7a28.firebaseapp.com';
const helpers = new Set(['handler', 'handler.js', 'iframe', 'iframe.js', 'experiments.js'].map(name => '/__/auth/' + name));
helpers.add('/__/firebase/init.json');

export async function firebaseHelper(request, env, originFetch = fetch) {
  const url = new URL(request.url);
  if (url.origin !== 'https://' + host || env?.FYNX_AUTH_HELPER !== 'enabled') return null;
  if (url.pathname === '/auth/firebase.js' && request.method === 'GET') {
    // Deliver one configuration to every FYNX auth entry point. No runtime
    // provider probe, additional SDK or extra round trip on the sign-in path.
    const headers = new Headers(request.headers);
    for (const key of ['if-none-match','if-modified-since','range','if-range']) headers.delete(key);
    const original = await originFetch(new Request(request, {headers}));
    if (original.status !== 200 || !/javascript/i.test(original.headers.get('content-type') || '')) return original;
    const config = (await original.text()).replace('authDomain: "' + upstream + '"', 'authDomain: "' + host + '"');
    const out = new Headers(original.headers);
    for (const key of ['content-encoding','content-length','etag','last-modified','content-md5','digest']) out.delete(key);
    out.set('Cache-Control', 'private, no-store');
    return new Response(config, {headers: out});
  }
  if (!helpers.has(url.pathname)) return null;
  const post = request.method === 'POST' && url.pathname === '/__/auth/handler';
  if (!post && !['GET','HEAD'].includes(request.method)) return new Response(null, {status:405});
  const destination = new URL('https://' + upstream + url.pathname);
  destination.search = url.search;
  const headers = new Headers();
  if (post) headers.set('Content-Type', 'application/x-www-form-urlencoded');
  // Never forward site cookies, bearer tokens or callback bodies to a redirect.
  const result = await originFetch(new Request(destination, {
    method:request.method, headers, redirect:'manual', body:post ? request.body : undefined,
    ...(post ? {duplex:'half'} : {})
  }), {cf:{cacheEverything:false,cacheTtl:0}});
  if (result.status >= 300 && result.status < 400) return new Response(null, {status:502});
  const out = new Headers(result.headers);
  out.delete('set-cookie');
  out.set('Cache-Control', 'private, no-store');
  out.set('Referrer-Policy', 'no-referrer');
  return new Response(result.body, {status:result.status,headers:out});
}
