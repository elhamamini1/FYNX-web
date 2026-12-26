/* One set of focusable quotes. A second, presentation-only copy closes the
   loop. The browser compositor moves the lane, never the document. */
(function () {
  'use strict';
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const ny = new Intl.DateTimeFormat('en-US', {timeZone:'America/New_York',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const stamp = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
  let latest, host, track, lane, list, toggle, observer, motion, distance, refresh, pending, paused = false;
  function node(tag, cls, text) {
    const el = document.createElement(tag);
    el.className = cls;
    if (text) el.textContent = text;
    return el;
  }
  function label(q, item) {
    // Only infer a close from an actual 16:00 Eastern print. On early
    // closes or ambiguous holiday gaps use the dated source label instead.
    const at = new Date(q.asOf), age = Date.now() - at;
    const parts = Object.fromEntries(ny.formatToParts(at).map(p => [p.type,p.value]));
    const now = Object.fromEntries(ny.formatToParts(Date.now()).map(p => [p.type,p.value]));
    const elapsed = age + (16*60 - Number(now.hour)*60 - Number(now.minute))*60000;
    const days = Math.round(elapsed/86400000);
    const prior = parts.weekday === 'Fri' ? 3 : 1;
    if (item.group === 'ETF' && parts.hour === '16' && parts.minute === '00' &&
        !['Sat','Sun'].includes(parts.weekday) && age >= 0 &&
        (days < prior || (days === prior && Number(now.hour)*60+Number(now.minute)<570))) return 'Last close';
    if (age > 45*60000) return 'As of';
    return q.delayed ? 'Delayed' : 'Indicative';
  }
  // The ticker, market menu and overview must use one observation at a time.
  // A source's comparison period and change always travel with its price.
  function observation(row, data = latest) {
    const q = data?.quotes?.[row?.symbol];
    const at = typeof q?.asOf === 'string' ? Date.parse(q.asOf) : NaN;
    const prior = Date.parse(row?.asOf);
    if (!Number.isFinite(q?.price) || q.price <= 0 || !Number.isFinite(at) ||
        at > Date.now() + 300000 || data.status === 'unavailable' ||
        (Number.isFinite(prior) && (at < prior || (at === prior && (q.saved || data.stale))))) return row;
    return {...row, price:q.price, asOf:q.asOf, changePercent:q.changePercent ?? null,
      basis:q.basis, source:q.source, stale:!!(data.stale || q.saved || q.stale),
      delayed:q.delayed === true, canonical:true};
  }
  function description(q, item, saved = false) {
    const state = label(q, item);
    const date = stamp.format(new Date(q.asOf));
    const prefix = saved || q.saved || q.stale ? 'Saved · ' : '';
    return prefix + state + ' ' + date + (state === 'As of' ? ' · Older' : '');
  }
  window.FynxQuoteDisplay = Object.freeze({observation, description, get latest() { return latest; }});
  function layout() {
    if (!track?.isConnected) return;
    const width = list.getBoundingClientRect().width;
    const movable = list.children.length > 1 && width > host.clientWidth + 1 && !!lane.animate && !reduced?.matches;
    toggle.hidden = !movable;
    const manual = !movable || list.contains(document.activeElement) || document.activeElement === track;
    toggle.setAttribute('aria-label', paused ? 'Resume market ticker' : 'Pause market ticker');
    toggle.textContent = paused ? '▶' : 'Ⅱ';
    const old = motion ? (motion.currentTime || 0) * .032 % distance : track.scrollLeft;
    if (motion && (manual || width !== distance)) {
      motion.cancel(); motion = null;
    }
    track.classList.toggle('is-moving', !manual);
    if (manual) {
      list.nextElementSibling?.remove();
      track.scrollLeft = old;
      return;
    }
    if (!list.nextElementSibling) {
      const copy = list.cloneNode(true);
      copy.setAttribute('aria-hidden','true');
      for (const a of copy.children) a.tabIndex = -1;
      // Focusing a pointer-only copy would otherwise remove it before click.
      copy.addEventListener('mousedown', event => event.preventDefault());
      lane.append(copy);
    }
    if (!motion) {
      track.scrollLeft = 0;
      distance = width;
      motion = lane.animate([{transform:'translateX(0)'},{transform:'translateX(-'+width+'px)'}],
        {duration:width/.032,iterations:Infinity,easing:'linear'});
      motion.currentTime = old/.032;
    }
    if (document.hidden || paused) motion.pause();
    else if (motion.playState === 'paused') motion.play();
  }
  function mount(root) {
    observer?.disconnect(); motion?.cancel(); motion = null;
    host = root;
    track = node('div','terminal-ticker-track'); track.dir = 'ltr'; track.tabIndex=0; track.setAttribute('aria-label','Global market quotes. Checks every 15 minutes while visible.');
    lane = node('div','terminal-ticker-lane');
    list = node('div','terminal-ticker-inner');
    toggle = node('button','terminal-ticker-toggle');
    toggle.type = 'button'; toggle.hidden = true;
    toggle.addEventListener('click', () => { paused = !paused; layout(); });
    track.addEventListener('focusin', e => {
      layout();
      e.target.scrollIntoView?.({block:'nearest',inline:'nearest'});
    });
    track.addEventListener('focusout', () => queueMicrotask(layout));
    lane.append(list); track.append(lane); host.replaceChildren(track,toggle);
    if (window.ResizeObserver) {
      observer = new ResizeObserver(layout);
      observer.observe(host); observer.observe(list);
    }
  }
  function render(data) {
    const root = document.querySelector('[data-terminal-ticker]');
    if (!root) return;
    if (root !== host) mount(root);
    const old = new Map([...list.children].map(el=>[el.dataset.symbol,el]));
    let i = 0;
    for (const item of window.FynxTerminalData.instruments) {
      const q = data.quotes[item.symbol];
      if (!q || !Number.isFinite(Date.parse(q.asOf)) || !(q.price>0)) continue;
      const a = old.get(item.symbol) || node('a','terminal-ticker-item');
      old.delete(item.symbol);
      a.href = '/tools/research-heatmap'; a.dataset.symbol = item.symbol;
      const name = item.shortName + (item.group === 'ETF' ? ' ETF':'');
      const status = description(q, item, data.stale);
      const digits = ['EURUSD=X','GBPUSD=X'].includes(item.symbol)?4:2;
      const price = q.price.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits});
      const pct = q.changePercent;
      const change = Number.isFinite(pct) ? (pct>0?'▲ ':pct<0?'▼ ':'')+Math.abs(pct).toFixed(2)+'%' : '—';
      const time = node('time','',status + (item.group === 'Crypto' && q.source ? ' · ' + q.source : ''));
      time.dateTime = q.asOf;
      const title = [name,item.name,price,q.currency,change,q.basis,time.textContent,q.source,
        q.fetchedAt && 'Retrieved '+new Date(q.fetchedAt).toLocaleString()].filter(Boolean).join(' · ');
      if (title !== a.title) {
        a.title = title; a.setAttribute('aria-label', title);
        a.replaceChildren(node('strong','',name),node('span','',price),
          node('span',pct>0?'terminal-up':pct<0?'terminal-down':'',change + (Number.isFinite(pct) && q.basis === '24 hours' ? ' 24h' : '')),time);
      }
      if (list.children[i] !== a) list.insertBefore(a,list.children[i] || null);
      i++;
    }
    for (const el of old.values()) {
      if (el === document.activeElement) (list.querySelector('a:not(:focus)') || host).focus({preventScroll:true});
      el.remove();
    }
    if (!i) list.append(node('small','terminal-ticker-status','Market quotes unavailable'));
    list.nextElementSibling?.remove();
    layout();
  }
  function start() {
    if (pending || document.hidden || !window.FynxTerminalData || !document.body?.hasAttribute('data-fynx-terminal')) return;
    pending = window.FynxTerminalData.loadQuotes().catch(() => ({quotes:{},status:'unavailable'})).then(data => {
      latest = data; render(data);
      document.dispatchEvent(new CustomEvent('fynx:terminal-quotes',{detail:data}));
    }).catch(() => render({quotes:{}})).finally(() => { pending = null; });
  }
  function resume() {
    clearInterval(refresh);
    if (!document.hidden) {
      start();
      refresh = setInterval(start,15*60000);
    }
    layout();
  }
  document.addEventListener('fynx:terminal-header',()=>{if (latest) render(latest);});
  reduced?.addEventListener?.('change',layout);
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('pagehide',()=>{clearInterval(refresh);motion?.pause();});
  window.addEventListener('pageshow',e=>{if(e.persisted)resume();});
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',resume,{once:true});
  else resume();
})();
