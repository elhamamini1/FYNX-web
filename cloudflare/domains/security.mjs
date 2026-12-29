// Apply at the outer response boundary, including HEAD, errors and read-throughs.
// Keep provider callbacks, API transports and the public embed independent.
const protectedScreen = /^\/(?:auth\/(?:login|signup|forgot|verify|action)|profile\/(?:accounts|security)(?:\/[^.]*)?|api\/workspace|enterprise\/console)(?:\/index)?(?:\.html)?\/?$/i;
const privateScreen = /^\/(?:profile|auth|account-settings|security|app-return|open-app|api\/workspace|enterprise\/console)(?:[/.]|$)/i;
export const authScripts = "script-src 'self' https://www.gstatic.com/firebasejs/ https://www.gstatic.com/recaptcha/ https://apis.google.com https://www.google.com/recaptcha/ https://www.recaptcha.net/recaptcha/";
export function secureResponse(request, response) {
  if (!(response instanceof Response) || !['GET','HEAD'].includes(request.method)) return response;
  const url = new URL(request.url);
  const path = url.pathname;
  if (/^\/(?:__|fn|v1)\//.test(path)) return response;
  const headers = new Headers(response.headers);
  headers.delete('x-powered-by');
  headers.set('X-Content-Type-Options', 'nosniff');
  // The Pages origin sends the extensionless app association file as a download.
  if (response.status === 200 && path === '/.well-known/apple-app-site-association' &&
      /^(?:www\.)?fynxfinanceworld\.com$/.test(url.hostname) &&
      /^application\/octet-stream\b/i.test(headers.get('Content-Type') || '')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('Referrer-Policy')) headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (/^text\/html\b/i.test(headers.get('Content-Type') || '') &&
      /^(?:www\.)?(?:fynxnews|fynxfinanceworld)\.com$/.test(url.hostname)) {
    const widget = path === '/assets/widgets/calculator.htm';
    const privatePage = privateScreen.test(path);
    // GitHub Pages supplies wildcard CORS. Documents have no cross-origin API contract.
    headers.delete('Access-Control-Allow-Origin');
    headers.delete('Access-Control-Allow-Credentials');
    if (privatePage) headers.set('Cache-Control', 'private, no-store, no-transform');
    else if (url.search) headers.set('Cache-Control', 'private, no-store');
    if (privatePage) headers.set('Referrer-Policy', 'no-referrer');
    if (!headers.has('Permissions-Policy')) headers.set('Permissions-Policy', 'camera=(), microphone=(), usb=(), geolocation=(self)');
    const policy = ["object-src 'none'", "base-uri 'self'"];
    if (!widget) {
      if (!headers.has('X-Frame-Options')) headers.set('X-Frame-Options', 'SAMEORIGIN');
      policy.push("frame-ancestors 'self'");
    }
    // The residential listing search explicitly submits to Realtor.com.
    const listings = /\/news\/residential(?:\.html)?\/?$/.test(path);
    policy.push(listings ? "form-action 'self' https://www.realtor.com" : "form-action 'self'");
    // These screens use external modules only. Other pages still have inline
    // code (including the isolated Terminal builder) and need separate policies.
    if (protectedScreen.test(path)) policy.push(authScripts, "script-src-attr 'none'");
    // Preserve existing policies, including the independently pinned Wallet CSP.
    const value = policy.join('; ');
    if (!(headers.get('Content-Security-Policy') || '').split(/,\s*/).includes(value)) {
      headers.append('Content-Security-Policy', value);
    }
  }
  return new Response(response.body, {status:response.status, statusText:response.statusText, headers});
}
