/* One set of focusable quotes. A second, presentation-only copy closes the
   loop. The browser compositor moves the lane, never the document. */
(function () {
  'use strict';
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const ny = new Intl.DateTimeFormat('en-US', {timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const stamp = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
  let latest, host, track, lane, list, toggle, observer, motion, distance, refresh, pending, paused = false;
  function node(tag, cls, text) {
    const el = document.createElement(tag);
    el.className = cls;
    if (text) el.textContent = text;
    return el;
  }
  // Regular equities sessions only. Match the dated NYSE calendar in tools/market-hours.
  // https://ir.theice.com/press/news-details/2025/NYSE-Group-Announces-2026-2027-and-2028-Holiday-and-Early-Closings-Calendar/default.aspx
  const holidays = new Set([
    '2026-01-01','2026-01-19','2026-02-16','2026-04-03','2026-05-25','2026-06-19','2026-07-03','2026-09-07','2026-11-26','2026-12-25',
    '2027-01-01','2027-01-18','2027-02-15','2027-03-26','2027-05-31','2027-06-18','2027-07-05','2027-09-06','2027-11-25','2027-12-24',
    '2028-01-17','2028-02-21','2028-04-14','2028-05-29','2028-06-19','2028-07-04','2028-09-04','2028-11-23','2028-12-25'
  ]);
  const early = new Set(['2026-11-27','2026-12-24','2027-11-26','2028-07-03','2028-11-24']);
  // Index calculations settle well after the bell. On Dec 24, 2026 the S&P 500,
  // Dow and Nasdaq Composite closed out 41, 50 and 75 minutes after 1 PM.
  const closing = 90;
  // The US equities in the desk's supported universe share these core hours.
  const core = new Set(['AAPL','MSFT','NVDA','AMZN','GOOGL','META','TSLA','JPM','V','WMT','XOM','JNJ','BRK-B','AVGO','COST','NFLX','AMD','DIS','KO','BAC',
    'SPY','DIA','QQQ','VTI','TLT','GLD','IWM','EFA','EEM','XLF','XLK','XLE','^GSPC','^DJI','^IXIC']);
  function eastern(at) {
    const p=Object.fromEntries(ny.formatToParts(at).map(x=>[x.type,x.value]));
    return {date:[p.year,p.month,p.day].join('-'),minute:Number(p.hour)*60+Number(p.minute),weekday:p.weekday};
  }
  function closeMinute(date) {
    return [0,6].includes(new Date(date).getUTCDay()) || holidays.has(date) ? null : early.has(date) ? 780 : 960;
  }
  // The schedule can establish a closure even if the provider sends no observation.
  function schedule(symbol, venue, t) {
    const usVenue=!venue || /^(?:NYQ|NMS|NGM|NCM|PCX|SNP|DJI|NYSE(?: ?Arca| ?American)?|Nasdaq ?(?:GS|GM|CM|GIDS)?|XNYS|XNAS|ARCX)$/i.test(venue);
    if (usVenue && core.has(symbol) && t.date>='2026-01-01' && t.date<'2029-01-01') {
      const end=closeMinute(t.date), closed=end===null || t.minute<570 || t.minute>=end;
      return {kind:'equity', end, closed, market:closed?'Market closed':'Market open'};
    }
    if (/^(?:[A-Z]{3}){1,2}=X$/.test(symbol)) {
      const closed=t.weekday==='Sat' || (t.weekday==='Fri' && t.minute>=1020) || (t.weekday==='Sun' && t.minute<1020);
      return {kind:'fx', closed, market:closed?'FX closed (typical)':'FX open (typical)'};
    }
    return {market:/^(BTC|ETH|SOL|XRP|DOGE|LTC)-USD$/.test(symbol)?'24/7':''};
  }
  // The public homepage does not carry a last close across sessions. Allow one
  // 15-minute source delay plus one poll, measured from the trade, never retrieval.
  function landingState(item, q, data) {
    const now=Date.now(), observed=Date.parse(q?.asOf), age=now-observed;
    const venue=q?.exchange || item.exchange;
    const {closed,market}=schedule(item.symbol,venue,eastern(now));
    const current=!closed && age>=0 && age<30*60000 && q?.symbol===item.symbol &&
      Number.isFinite(q.price) && q.price>0 && q.source && !q.saved && !q.stale &&
      !q.demo && !q.sample && !q.replay && q.status!=='unavailable' && q.providerStatus!=='unavailable' &&
      !data?.stale && data?.status!=='unavailable' && data?.status!=='cached' &&
      !schedule(item.symbol,venue,eastern(observed)).closed;
    return {current, closed, market};
  }
  function session(q,item={},saved=false) {
    const symbol=q.symbol || item.symbol || '', now=Date.now(), at=Date.parse(q.asOf);
    if (q.sample || q.replay || q.demo) return {label:'Sample replay',stale:true};
    if (!Number.isFinite(at) || at>now) return {label:'Time unverified',stale:true};
    const delay=Number.isFinite(q.delayMinutes) && q.delayMinutes>=0 ? q.delayMinutes : null;
    const feed=q.delayed ? 'Delayed'+(delay===null?'':' '+delay+' min') : 'Indicative';
    const t=eastern(now), obs=eastern(at);
    let stale=now-at>Math.max(45,delay||0)*60000;
    const unavailable=!q.source || q.status==='unavailable' || q.providerStatus==='unavailable';
    const impaired=!!(saved || q.saved || q.stale || unavailable);
    const {kind,market,closed,end}=schedule(symbol,q.exchange || item.exchange,t);
    if (kind==='equity') {
      const open=!closed;
      let last=t.date;
      if (end===null || t.minute<end) {
        do { last=new Date(Date.parse(last)-86400000).toISOString().slice(0,10); } while (closeMinute(last)===null);
      }
      const due=open && t.minute>=570+(delay??15);
      if (!impaired && last>='2026-01-01' && obs.date===last && obs.minute>=closeMinute(last) && obs.minute<=closeMinute(last)+closing && at<=now && !due)
        return {label:market+(open?' · Awaiting update':'')+' · Last close',stale:false,feed};
      if (end!==null && t.minute>=end+(delay??15) && obs.date===t.date && obs.minute<end) stale=true;
      if (obs.date<last || (due && (obs.date<t.date || obs.minute<570))) stale=true;
    } else if (kind==='fx') {
      // Providers end the week at slightly different times. A quote from Friday's
      // final hour, or later, is the newest one that can exist until Sunday.
      if (closed && !impaired) {
        const since=t.weekday==='Fri' ? t.minute-1020 : t.weekday==='Sat' ? t.minute+420 : t.minute+1860;
        if (at>=now-(since+60)*60000) return {label:market+' · Last quote',stale:false,feed};
      }
    }
    return {label:stale || impaired?'As of':feed,market,feed:unavailable?'Provider unavailable':feed,stale:stale || impaired};
  }
  // The ticker, market menu and overview must use one observation at a time.
  // A source's comparison period and change always travel with its price.
  function observation(row, data = latest) {
    const q = data?.quotes?.[row?.symbol];
    const at = typeof q?.asOf === 'string' ? Date.parse(q.asOf) : NaN;
    const prior = Date.parse(row?.asOf);
    if (q?.sample || q?.replay || q?.demo || q?.status==='unavailable' || !Number.isFinite(q?.price) || q.price <= 0 || !Number.isFinite(at) ||
        at > Date.now() || data.status === 'unavailable' ||
        (Number.isFinite(prior) && (at < prior || (at === prior && (q.saved || data.stale))))) return row;
    return {...row, price:q.price, asOf:q.asOf, changePercent:q.changePercent ?? null,
      basis:q.basis, source:q.source, stale:!!(data.stale || q.saved || q.stale),
      delayed:q.delayed === true, delayMinutes:q.delayMinutes, canonical:true};
  }
  function description(q, item, saved = false) {
    const state=session(q,item,saved);
    if (state.label==='Time unverified') return state.label;
    return [(saved || q.saved || q.stale ? 'Saved · ' : '') + state.label + ' ' + stamp.format(new Date(q.asOf)),
      state.stale && 'Stale · Older', state.market, state.feed!==state.label && state.feed,
      q.source, q.basis].filter(Boolean).join(' · ');
  }
  window.FynxQuoteDisplay = Object.freeze({observation, session, description, landingState, get latest() { return latest; }});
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
      const q = data?.quotes?.[item.symbol];
      if (document.body.dataset.fynxLayout==='landing' && !landingState(item,q,data).current) continue;
      if (!q || q.sample || q.replay || q.demo || !Number.isFinite(Date.parse(q.asOf)) || !(q.price>0)) continue;
      const a = old.get(item.symbol) || node('a','terminal-ticker-item');
      old.delete(item.symbol);
      a.href = '/tools/research-heatmap'; a.dataset.symbol = item.symbol;
      const name = item.shortName + (item.group === 'ETF' ? ' ETF':'');
      const status = description(q, item, data.stale);
      const digits = ['EURUSD=X','GBPUSD=X'].includes(item.symbol)?4:2;
      const price = q.price.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits});
      const pct = q.changePercent;
      const change = Number.isFinite(pct) ? (pct>0?'▲ ':pct<0?'▼ ':'')+Math.abs(pct).toFixed(2)+'%' : '—';
      const time = node('time','',status);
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
  function publish(data) {
    latest = data;
    render(data);
    document.dispatchEvent(new CustomEvent('fynx:terminal-quotes',{detail:data}));
  }
  function start() {
    if (pending || document.hidden || !window.FynxTerminalData || !document.body?.hasAttribute('data-fynx-terminal')) return;
    pending = window.FynxTerminalData.loadQuotes().catch(() => ({quotes:{},status:'unavailable'}))
      .then(publish).catch(() => render({quotes:{}})).finally(() => { pending = null; });
  }
  let expiry;
  function recheck() { if (latest) publish(latest); }
  function resume() {
    clearInterval(refresh);clearInterval(expiry);
    if (!document.hidden) {
      if (document.body.dataset.fynxLayout==='landing') {
        // Expire the ticker, menu and table together, including after tab sleep.
        // This only re-evaluates the clock, keeping network polls 15 minutes apart.
        recheck();
        expiry = setInterval(recheck,60000);
      }
      start();
      refresh = setInterval(start,15*60000);
    }
    layout();
  }
  document.addEventListener('fynx:terminal-header',()=>{if (latest) render(latest);});
  reduced?.addEventListener?.('change',layout);
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('pagehide',()=>{clearInterval(refresh);clearInterval(expiry);motion?.pause();});
  window.addEventListener('pageshow',e=>{if(e.persisted)resume();});
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',resume,{once:true});
  else resume();
})();
