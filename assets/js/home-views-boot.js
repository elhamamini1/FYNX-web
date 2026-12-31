/* FYNX My Home switch. The feature is off unless the page says <meta name="fynx-my-home" content="on">.
 * Reviewers can open /home?myhome=1 to turn it on in their own browser, and /home?myhome=0 to turn it off again.
 * While it is off nothing below runs and Home is exactly the original page. docs/home-views.md */
(function (root) {
  'use strict';
  const doc = root.document, KEY = 'fynx.flag.myHome', V = '20261231-my-home-1';
  let on = doc.querySelector('meta[name="fynx-my-home"]')?.content === 'on';
  try {
    const asked = new URLSearchParams(root.location.search).get('myhome');
    if (asked === '1' || asked === '0') root.localStorage.setItem(KEY, asked);
    const own = root.localStorage.getItem(KEY); if (own === '1' || own === '0') on = own === '1';
  } catch (_) {}
  if (!on || !doc.getElementById('fynx-home-content') || root.FynxHomeViews) return;
  // The reader's last view was a personal one: hold the shared stories back briefly instead of showing them and then
  // swapping. This is a yes/no mark, never a choice or an account. If sign-in is slow, the original Home appears.
  try { if (root.localStorage.getItem('fynx.homeViews.opening') === '1') { const host = doc.getElementById('fynx-home-content'); host.dataset.hvWait = ''; root.setTimeout(() => { delete host.dataset.hvWait; }, 3500); } } catch (_) {}
  const css = doc.createElement('link'); css.rel = 'stylesheet'; css.href = '/assets/css/home-views.css?v=20261231-my-home-1'; doc.head.append(css);
  for (const name of ['core', 'store', ...(doc.querySelector('meta[name="fynx-my-home-alerts"]')?.content === 'on' ? ['alerts'] : []), 'panel', 'page']) { const s = doc.createElement('script'); s.src = '/assets/js/home-views-' + name + '.js?v=' + V; s.async = false; doc.head.append(s); }
})(window);
