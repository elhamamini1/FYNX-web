// Attach these routes only after DNS, TLS, callbacks and the new site are verified.
// Keep the live API, Accounts, email and Firebase service endpoints independent.
import { redirectLocation } from './redirects.mjs';
const primary = 'fynxnews.com';
const aliases = new Map([
  ['fynxfinanceworld.com', primary],
  ['www.fynxfinanceworld.com', primary],
  ['www.fynxnews.com', primary],
  ['blog.fynxfinanceworld.com', 'blog.fynxnews.com'],
  ['roadmap.fynxfinanceworld.com', 'roadmap.fynxnews.com'],
  ['site.fynxfinanceworld.com', primary],
  ['site.fynxnews.com', primary],
  ['data.fynxfinanceworld.com', 'data.fynxnews.com']
]);

export function moveResponse(request, routes) {
  if (!['GET','HEAD'].includes(request.method)) return null;
  const url = new URL(request.url);
  const target = aliases.get(url.hostname);
  if (!target || url.port || url.username || url.password ||
      !['http:', 'https:'].includes(url.protocol)) return null;
  // Preserve verification, native link association and the original callback origin.
  if (/^\/(?:__|\.well-known|fn|\.git)(?:\/|$)|^\/apple-app-site-association$|^\/google[a-z0-9]+\.html$/i.test(url.pathname)) return null;
  // The API landing pages are static. Do not send API traffic or signed downloads elsewhere.
  if (/^\/(?:v\d+|api)(?:\/|$)/.test(url.pathname) &&
      !(target === primary && (Object.hasOwn(routes,url.pathname) ||
        Object.values(routes).includes(url.pathname) || url.pathname === '/api'))) return null;
  if (url.hostname.startsWith('site.')) url.pathname = '/iphone' + (url.pathname === '/index.html' ? '/' : url.pathname);
  url.protocol = 'https:';
  url.hostname = target;
  // Use the URL setters to keep even double-slash paths on the configured destination.
  const location = (target === primary && redirectLocation(url.href, routes)) || url.href;
  const privateLink = !!url.search || /^\/(?:auth|app-return|open-app|profile|workspace|wallet|account-settings|security)(?:[./]|$)/.test(url.pathname);
  return new Response(null, {status:301, headers:{
    Location:location, 'Referrer-Policy':'no-referrer',
    'Cache-Control':privateLink ? 'private, no-store' : 'public, max-age=300'
  }});
}
