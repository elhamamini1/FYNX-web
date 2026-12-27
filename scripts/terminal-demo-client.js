// This runs inside mountDemo, with the shared Terminal view declarations.
// The only data inputs are public archives. Navigation has no paid route handler.
async function mountDemo(data, actions) {
// Insert shared Terminal declarations here.
const M = window.FynxMacroModel;
const {dates,prices,names} = data, ids = Object.keys(prices), pins = new Set();
const main = $('fx-main'), bar = $('fx-deskbar-list'), command = $('fx-command');
// Six static panel previews sit alongside the ten working demo panels.
const previews = {intel:'intel',pos:'cot',term:'vol',desks:'news',opt:'option-chain',tools:'calc'};
const getSlots = () => ['mkts','focus','intel','top','movers','eco','perf','pos','range','term','heat','corr','sess','desks','opt','tools'];
const pairs = ['EURUSD','GBPUSD','USDJPY','AUDUSD','USDCAD','USDCHF'];
const S = {
  deskKey:'all',editing:false,focus:'SPX500',mktTab:'ALL',range:126,perfWin:21,corrWindow:60,
  quotes:{},bars:{},corr:{},ecoHigh:false,paused:false,
  calendar:{...data.calendar,events:data.events.map(e=>({...e,title:e.name}))},
  briefing:data.news.map(n=>({title:n.headline,source:n.publishers.join(' · ')||'FYNX',publishedAt:n.publishedAt,slug:n.slug,url:'/intelligence/'+n.slug+'/'}))
};
const D = () => ({
  noun:'Watchlist',news:'all',range:S.focus,heat:{syms:ids},movers:{syms:ids},perf:{syms:ids},
  mkts:[['IDX',ids.slice(0,3)],['MET',ids.slice(3,5)],['CRY',ids.slice(5,7)],['FX',ids.slice(7)]]
});
const nameOf = id => names[id], shortOf = id => id, digitsOf = id => EDGE[id][2];
const stripSymbols = () => ids;
const universe = group => [...(group.syms || group)].sort((a,b)=>Number(pins.has(b))-Number(pins.has(a)));
const quoteFor = id => S.quotes[FX_TO_EDGE[id] || id];
const stat = id => S.quotes[id];
const tk = n=>n, setSymbol = ({symbol})=>focusOn(symbol);
const pending = host => empty(host,'No data in this archive.');
let index = data.index;
const change = (a,b) => (a / b - 1) * 100;

function correlation(windowSize) {
  const samples = pairs.map(id=>{
    const v = prices[id].slice(index-windowSize,index+1);
    const returns = v.slice(1).map((value,i)=>change(value,v[i]));
    const mean = returns.reduce((a,b)=>a+b,0)/windowSize;
    const centered = returns.map(x=>x-mean);
    const norm = Math.hypot(...centered);
    return centered.map(x=>x/norm);
  });
  const matrix = samples.map(a=>samples.map(b=>a.reduce((sum,x,i)=>sum+x*b[i],0)));
  return {pairs,matrix,window:windowSize,startDate:dates[index-windowSize],observationDate:dates[index],
    method:'Pearson correlation of returns on shared trading dates',source:'Dukascopy · daily bids'};
}
// The archive never changes during a replay. Build the date rows once and
// expose only the slice through the selected close to every chart.
const archive = Object.fromEntries(ids.map(id => [id,{
  rows:prices[id].map((close,i)=>({date:dates[i],close})),
  raw:data.ranges[id].map(([time,high,low])=>({time,high,low})),
  history:prices[id].map((close,i)=>[dates[i],close])
}]));
function selectSession(next) {
  index = next;
  for (const id of ids) {
    const v = prices[id], price = v[index];
    const {rows,raw,history} = archive[id];
    S.bars[id] = {rows:rows.slice(0,index+1),raw:raw.filter(r=>r.time<=dates[index]),source:'Dukascopy'};
    S.quotes[id] = {price,changePercent:change(price,v[index-1]),history:history.slice(0,index+1)};
  }
  for (const size of [30,60,90]) S.corr[size] = correlation(size);
  renderStrip(); renderMkts(); renderFocus(); renderMovers(); renderHeat(); renderPerf(); renderRange(); renderCorr();
  setText('demo-date',dates[index]);
  $('demo-prev').disabled = index === dates.length-26;
  $('demo-next').disabled = index === dates.length-1;
}
function focusActions(host,id) {
  const row = el('div','fx-focus-extra');
  const pin = btn((pins.has(id)?'★ Unpin ':'☆ Pin ')+id,'fx-chip',()=>{
    if (pins.has(id)) pins.delete(id); else pins.add(id);
    renderMkts(); renderFocus();
    $('b-focus').querySelector('.fx-chip').focus({preventScroll:true});
  });
  pin.setAttribute('aria-pressed',String(pins.has(id)));
  row.append(pin,btn('Compare & draw ▸','fx-chip fx-chip-link',()=>locked('chart')),
    btn('News ▸','fx-chip fx-chip-link',()=>jump('top')));
  host.append(row);
}
const {renderMkts,renderFocus,renderMovers} = window.FynxMarketPanels({
  S,D,el,btn,finite,fmt,day,signed,tone,tk,panel,setText,tabs,rowButton,empty,
  shortOf,nameOf,digitsOf,quoteFor,universe,setSymbol,focusOn,FX_TO_EDGE,EDGE_TO_FX,EDGE,
  svg,focusActions,pending,hhmm,pinned:pins,marketFooter:host=>host.append(el('p','fx-foot','Dukascopy · historical bids through '+dates[index])),
  chartSize:host=>host.clientWidth<470 ? {W:356,H:260} : {},
  ranges:[[5,'5D'],[21,'1M'],[63,'3M'],[126,'6M'],[252,'1Y']]
});
function jump(id) {
  backToDemo();
  const n = $('tp-'+id);
  n.tabIndex = -1;
  n.focus({preventScroll:true});
  n.scrollIntoView({block:'nearest'});
}
function focusOn(id) {
  if (!ids.includes(id)) return;
  backToDemo();
  S.focus = id;
  renderMkts(); renderFocus(); renderRange();
  if (innerWidth<=1280 || innerHeight<=700) jump('focus');
}
function headline(h) {
  inspect(h.title,host=>{
    kv(host,[['Published',new Date(h.publishedAt).toLocaleString()],['Source',h.source]]);
    host.append(link('View on FYNX ↗',new URL(h.url,document.baseURI).href,'fx-chip fx-chip-link'));
  });
}
function help() {
  inspect('Demo mode', host=>{
    kv(host,[['Workspace','10 sample panels. Exit the demo and choose Latest available market data to leave the replay.'],['Markets','Select a symbol to update its price chart and daily range. Use the date arrows to replay a session.'],
      ['Prices','Dukascopy closing bids on shared UTC dates. Short sessions included.'],
      ['Headlines and events','Separate dated archives. Check the date on each item.'],
      ['Sessions','Local market clocks use the current time.'],
      ['Professional','Unlock the other desks, full pages, advanced tools and live feeds.']]);
    host.append(btn('See Professional ▸','fx-chip fx-chip-link',actions.upgrade));
  });
}
$('fx-inspect-close').onclick = ()=>$('fx-inspect').hidden=true;

// The shell stays interactive. The working area is a static capture of the
// requested desk or page, with no subscriber router or data behind the lock.
const lockView = el('section','demo-locked');
lockView.hidden = true;
lockView.setAttribute('aria-labelledby','demo-title');
lockView.innerHTML = `<img alt="" draggable="false">
  <div class="demo-prompt">
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M7 10V7a5 5 0 0110 0v3M12 14v4"/><rect x="4" y="10" width="16" height="12" rx="2"/></svg>
    <span>FYNX PROFESSIONAL · PREVIEW</span><h2 id="demo-title" tabindex="-1"></h2>
    <p></p><button type="button" data-upgrade>Unlock with Professional →</button>
    <button type="button" data-return>Back to demo</button>
  </div>`;
main.after(lockView);
const deskId = label=>label.toLowerCase().replaceAll(' ','-');
const pages = new Map([
  ...desks.map(([label,description])=>[deskId(label),{
    title:label==='AI LAB'?'AI Lab':label.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()),
    desk:label,description
  }]),
  ...tools.map(([id,title,description])=>[id,{title,description}]),
  ...Object.entries({
    news:'News',mkts:'Market Board',macro:'Macro Desk',edge:'Edge Radar',intel:'Intelligence',
    research:'Research',journal:'Journal',calc:'Calculators',cal:'Economic Calendar','option-chain':'Options Chain',
    settings:'Settings',menu:'Functions',builder:'Builder',edit:'Edit',alerts:'Alerts',finder:'Market Search',
    focus:'Focus',compare:'Compare',chart:'Compare & Draw',des:'Security Overview',cot:'Futures Positioning',
    vol:'Volatility',port:'Portfolio',oflow:'Order Flow'
  }).map(([id,title])=>[id,{title}]),
  ['course',{title:'Terminal Course',description:'Watch the narrated lessons and open each tool from the course.'}]
]);
let previous, scroll;
function highlight(name) {
  for (const button of bar.children) {
    const active = button.textContent === name;
    button.classList.toggle('on',active);
    button.setAttribute('aria-pressed',String(active));
    if (active) button.setAttribute('aria-current','true'); else button.removeAttribute('aria-current');
  }
  // The shared top bar observes changes to the list and updates both menu labels.
  bar.replaceChildren(...bar.children);
}
// Keep only a few public pictures ready. Evict failed loads so a later visit can retry.
const pictures = new Map();
function picture(id, warm = false) {
  let img = pictures.get(id);
  if (!img || (!warm && img.isConnected)) {
    img = new Image();
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    img.onerror = () => { if (pictures.get(id) === img) pictures.delete(id); };
    img.fetchPriority = warm ? 'low' : 'high';
    img.src = captureUrls[id];
  }
  if (!warm) img.fetchPriority = 'high';
  pictures.delete(id);
  pictures.set(id,img);
  if (pictures.size > 6) pictures.delete(pictures.keys().next().value);
  return img;
}
function locked(id) {
  const page = pages.get(id);
  if (!page) return;
  if (lockView.hidden) { previous=document.activeElement; scroll=scrollY; }
  $('fx-inspect').hidden = true;
  // Replace immediately so a slow download can never leave a different desk in view.
  lockView.querySelector('img').replaceWith(picture(id));
  setText('demo-title',page.title);
  lockView.querySelector('p').textContent = page.description || 'This page is locked in demo mode. Professional gives you access to every desk and tool.';
  highlight(page.desk || '');
  main.hidden = true;
  lockView.hidden = false;
  $('demo-title').focus({preventScroll:true});
  window.scrollTo(0,0);
  if ($('demo-title').getBoundingClientRect().bottom>innerHeight) lockView.scrollIntoView({block:'center'});
}
function backToDemo() {
  $('fx-inspect').hidden = true;
  if (lockView.hidden) return;
  lockView.hidden = true;
  main.hidden = false;
  highlight('ALL');
  const target = previous?.isConnected && previous.getClientRects().length ? previous : bar.firstElementChild;
  target.focus({preventScroll:true});
  window.scrollTo(0,scroll);
}
lockView.querySelector('[data-return]').onclick = backToDemo;
lockView.querySelector('[data-upgrade]').onclick = actions.upgrade;
function openPage(route,item) {
  if (route==='article') return headline(item);
  if (route==='help') return help();
  // F11 opens the full options chain. The Options desk has its own grid.
  locked(route==='options'?'option-chain':route);
}

// Use the subscriber navigation labels and the same menu, fullscreen and
// phone controllers. Only ALL and in-panel actions can change the demo.
function unavailable(name, cls, action) {
  const b = btn(name,cls+' demo-lock',action,name+' · Locked, Professional');
  b.title = name+' · Professional';
  return b;
}
const home = ()=>{ backToDemo(); window.scrollTo(0,0); };
$('fx-brand').onclick = home;
bar.append(btn('ALL','fx-desk on',home,'All desks · 10 demo panels'));
for (const [label] of desks) bar.append(unavailable(label,'fx-desk',()=>locked(deskId(label))));
highlight('ALL');
const modeOf = ()=>'all', setMode = mode=>mode==='all'?home():locked(mode);
renderModeBar();
for (const b of $('fx-modebar').querySelectorAll('button:not(.on)')) b.title += ' · Locked, Professional';
for (const id of ['fx-build','fx-edit']) $(id).onclick = ()=>locked(id==='fx-build'?'builder':'edit');
const trader = el('nav','tr-nav'), list = el('div','tr-nav-list');
trader.id = 'tr-nav';
for (const [id,label] of tools) {
  const b = unavailable(label,'tr-nav-btn',()=>locked(id));
  b.dataset.page = id;
  list.append(b);
}
trader.append(list);
bar.closest('nav').after(trader);
const scan = unavailable('Scanner','fx-findbtn',()=>locked('scan'));
scan.id = 'fx-scan-btn';
const menu = unavailable('Functions','fx-findbtn',()=>locked('menu'));
menu.id = 'fx-menu-btn'; menu.dataset.tb='Functions';
const openCourse = ()=>locked('course');
const course = unavailable('Course','fx-findbtn',openCourse);
course.id = 'fx-course-btn'; course.dataset.tb = 'Course';
const mobileCourse = unavailable('Course','fx-editbtn',openCourse);
mobileCourse.id = 'fx-course-m';
$('fx-build').before(mobileCourse);
$('fx-find-btn').after(course,menu,scan);
KEYS.push(['SET','Settings','settings'],['ALL','Functions','menu'],['BLD','Build','builder']);
KEYS.find(([code])=>code==='F12').splice(1,2,'World','world');
renderKeys();
const header = document.querySelector('header.fx-top');
const controls = el('div','demo-controls');
const tag = btn('Demo','demo-tag',help,'Demo mode · 10 panels · Historical prices');
const prev = btn('‹','',()=>selectSession(index-1),'Previous session');
const next = btn('›','',()=>selectSession(index+1),'Next session');
const date = el('time');
date.id='demo-date'; prev.id='demo-prev'; next.id='demo-next';
// Session stepping stays manual until Play. Stop on the final archived
// quote and on exit. Replaying must never write to the real desk.
let playback;
const play = btn('Play','',()=> {
  if (playback) return stopReplay();
  if (index===dates.length-1) selectSession(dates.length-26);
  play.textContent='Pause';
  playback=setInterval(()=>{
    if (index<dates.length-1) selectSession(index+1);
    if (index===dates.length-1) stopReplay();
  },3000);
});
function stopReplay(){
  clearInterval(playback);
  playback=null;
  play.textContent='Play';
}
play.id='demo-play';
const restart=btn('Restart','',()=>{stopReplay();selectSession(data.index);});
restart.id='demo-restart';
controls.append(tag,prev,date,next,play,restart);
const upgrade = btn('Upgrade','demo-upgrade',actions.upgrade);
const exit = btn('Exit','demo-exit',actions.exit,'Exit demo');
header.append(controls,upgrade,exit);
$('fx-live').textContent = 'Historical sample';
$('fx-live').onclick = help;
$('fx-classic').href='/terminal';
$('fx-news-pause').onclick = e=>{
  S.paused=!S.paused;
  e.currentTarget.setAttribute('aria-pressed',String(S.paused));
  e.currentTarget.textContent=S.paused?'Play':'Pause';
  $('fx-news-track').classList.toggle('paused',S.paused);
};
const T = {S,el,btn,svg,finite,quoteFor,signed,tone,SESSIONS};
for (const init of window.FynxTerminalPlugins) init(T);
const bell = btn('','fx-bell',()=>locked('alerts'),'Alerts · Locked, Professional');
bell.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 18h16l-2-4V9a6 6 0 0 0-12 0v5z M10 21h4" stroke="currentColor" stroke-width="1.6" fill="none"/></svg>';
const wrap = el('div','fx-bellwrap');
wrap.append(bell);
header.append(wrap,$('fx-full-btn'));
if ($('fx-tb-status')) {
  $('fx-tb-status').querySelector('.fx-tb-label').textContent = 'Sessions';
  $('fx-tb-feeds').textContent = 'Historical';
  $('fx-tb-account-menu').addEventListener('click',event=>{
    if (event.target.closest('a')) { event.preventDefault(); actions.exit(); }
  });
}
if (/\biPhone\b/i.test(navigator.userAgent)) {
  const css = el('link');
  css.rel='stylesheet'; css.href='/assets/css/terminal-iphone.css?v=20261215-iphone-menu-1';
  document.head.append(css);
  const iphone = await import('/assets/js/terminal/iphone.js?v=20261226-course-1');
  iphone.mount(KEYS);
  header.after(controls);
  controls.append(upgrade,exit);
}
document.addEventListener('click',e=>{
  if (e.target.closest('#fx-classic')) { e.preventDefault(); actions.exit(); }
  const a=e.target.closest('a');
  if (a && !a.target && !a.matches('.fx-skip')) a.target='_top';
});
const finder = $('fx-finder'), input = $('fx-finder-input');
function matches(query) {
  const q=query.trim().toUpperCase().replaceAll('/','');
  return ids.filter(id=>id.includes(q) || nameOf(id).toUpperCase().includes(q));
}
function find() {
  const results = matches(input.value);
  const host = $('fx-finder-list');
  host.replaceChildren();
  for (const id of results) {
    const b = btn('','fx-row fx-find',()=>{finder.close();focusOn(id);},id+' '+nameOf(id));
    b.append(el('b','',id),el('span','',nameOf(id)),el('span','fx-num',fmt(quoteFor(id).price,digitsOf(id))));
    host.append(b);
  }
  if (!results.length) empty(host,'No matches in these 17 markets.');
  host.append(unavailable('Search all markets','fx-chip',()=>{finder.close();locked('finder');}));
}
$('fx-find-btn').onclick = ()=>{
  input.value=''; input.placeholder='Search demo markets'; find(); finder.showModal(); input.focus();
};
$('fx-finder-close').onclick = ()=>finder.close();
input.oninput = find;
$('fx-finder-form').onsubmit = event=>{event.preventDefault();$('fx-finder-list').querySelector('button')?.click();};
const suggestions = el('ul','pd-sug');
suggestions.hidden = true;
$('fx-cmd-form').append(suggestions);
// Submit the same way as Enter so the iPhone menu dismisses before the chart changes.
const choose = id=>{command.value=id; $('fx-cmd-form').requestSubmit();};
command.oninput=()=>{
  const results = command.value.trim()?matches(command.value).slice(0,5):[];
  suggestions.hidden=!results.length;
  suggestions.replaceChildren();
  for (const id of results) {
    const li=el('li');
    const b=btn('','',()=>choose(id));
    b.dataset.symbol=id;
    b.append(el('b','',id),el('span','',nameOf(id)));
    li.append(b);suggestions.append(li);
  }
};
command.onblur=()=>setTimeout(()=>{if(!suggestions.contains(document.activeElement))suggestions.hidden=true;},160);
$('fx-cmd-form').onsubmit = e=>{
  e.preventDefault();
  const q = command.value.trim().toUpperCase().replace(/^DESK /,'');
  command.value='';command.blur();suggestions.hidden=true;
  if (!q || q==='FIND') return $('fx-find-btn').click();
  if (q==='ALL') return home();
  if (q==='HELP') return help();
  const desk = deskId(q);
  if (pages.get(desk)?.desk) return locked(desk);
  const aliases = {DASH:'dashboard',DEALFLOW:'deal-flow',AILAB:'ai-lab',AI:'ai-lab',ORDERFLOW:'oflow',FUNCTIONS:'menu'};
  if (Object.hasOwn(aliases,q)) return locked(aliases[q]);
  if (['PORT','BTEST','DES','CAL','SCAN','MACRO','BUILDER','OFLOW'].includes(q.split(' ')[0])) return openPage(q.split(' ')[0].toLowerCase());
  const slot=getSlots().find(id=>PANELS[id][0]===q);
  if (slot) return previews[slot]?locked(previews[slot]):jump(slot);
  const id = matches(q)[0];
  if (id) return focusOn(id);
  const route = q.split(' ')[0].toLowerCase();
  locked(pages.has(route)?route:'finder');
};
document.addEventListener('keydown',event=>{
  if (event.defaultPrevented || document.body.classList.contains('fx-mopen') || document.querySelector('dialog[open]')) return;
  if (event.key==='Escape') {
    event.preventDefault();
    if (!suggestions.hidden) suggestions.hidden=true;
    else if (!$('fx-inspect').hidden) $('fx-inspect-close').click();
    else if (!lockView.hidden) backToDemo();
    else if (event.target===command) command.blur();
    else actions.exit();
  }
  if (event.target.closest('input,select,textarea,[contenteditable]') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const shortcut = KEYS.find(([k])=>k===event.key);
  if (shortcut) { event.preventDefault(); openPage(shortcut[2]); }
  if (event.key==='/') { event.preventDefault();command.focus(); }
});
buildGrid();
for (const [id,route] of Object.entries(previews)) {
  const label = id==='opt'?'Options':pages.get(route).title;
  const section=$('tp-'+id);
  section.classList.add('demo-preview');
  section.querySelector('.tp-right').remove();
  setText('t-'+id,label);
  const preview = unavailable('Professional','demo-tile',()=>locked(route));
  preview.setAttribute('aria-label',label+' · Locked, Professional');
  preview.style.setProperty('--panel-preview','url("'+captureUrls['tile-'+id]+'")');
  $('b-'+id).replaceWith(preview);
}
main.setAttribute('aria-busy','false');
renderNews(); renderTop(); renderEco();
$('fx-headline-feed-status').textContent='ARCHIVE';
let timer, warmup;
function warmPreviews() {
  const network = navigator.connection;
  if (network?.saveData || /2g|3g/.test(network?.effectiveType) || innerWidth < 1100 || document.hidden) return;
  // The first five desktop tabs are the most likely next actions.
  for (const [name] of desks.slice(0,5)) picture(deskId(name),true);
}
function clock() { renderClocks(); renderSess(); }
return {
  show(id) {
    const changed = ids.includes(id) && S.focus !== id;
    if (changed) S.focus=id;
    document.body.classList.remove('demo-paused');
    backToDemo();
    if (!S.bars[S.focus]) {
      selectSession(index);
      warmup = setTimeout(warmPreviews,150);
    } else if (changed) focusOn(id);
    clock();
    clearInterval(timer); timer=setInterval(clock,30000);
    if (id && innerWidth<=760) jump('focus');
    window.focus();
  },
  pause() {
    stopReplay();
    clearInterval(timer);
    clearTimeout(warmup);
    document.body.classList.add('demo-paused');
    if (T.FullScreen?.on) T.FullScreen.leave();
  }
};
}
