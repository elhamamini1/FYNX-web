/* Native Web Push worker for the existing FYNX delivery queue. */
function safeUrl(raw) {
  try {
    const u = new URL(raw || '/notifications', self.location.origin);
    const pathname = u.pathname.replace(/\.html$/, '');
    // Resolve notebook targets against the origin where this browser opted in.
    if (u.origin === self.location.origin && !u.username && !u.password && pathname === '/company'
        && /^\?symbol=[A-Z][A-Z0-9]{0,5}(?:-[A-Z])?$/.test(u.search) && !u.hash) {
      return self.location.origin + pathname + u.search;
    }
    if (u.origin === self.location.origin && ['/notifications','/news/article'].includes(pathname)) {
      u.pathname = pathname;
      return u.href;
    }
  } catch {}
  return new URL('/notifications', self.location.origin).href;
}
self.addEventListener('push', event => {
  let data;
  try { data = event.data?.json(); } catch { return; }
  if (!data || typeof data !== 'object') return;
  event.waitUntil(self.registration.showNotification(String(data.title || 'FYNX Intelligence').slice(0,120), {
    body: String(data.body || '').slice(0,600),
    tag: String(data.tag || data.notificationId || 'fynx-news'),
    data: {url:safeUrl(data.url)}
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = safeUrl(event.notification.data?.url);
  event.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list => {
    const existing = list.find(client => client.url === url);
    return existing ? existing.focus() : clients.openWindow(url);
  }));
});
