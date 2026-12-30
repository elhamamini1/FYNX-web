/* Plus mounts the Terminal's shared market panels. Only the four panels below
   exist in this release. The Professional router and plugins are never loaded. */
window.FynxMarketsDesk = function (uid) {
  'use strict';
  const $ = id => document.getElementById(id);
  const data = window.FynxTerminalData;
  const markets = new Map(data.instruments.map(m => [m.symbol, m]));
  const ids = [...markets.keys()];
  const key = 'fynx.markets.pins.' + uid;
  const pins = new Set();
  try {
    for (const id of JSON.parse(localStorage.getItem(key) || '[]')) if (markets.has(id)) pins.add(id);
  } catch {}
  const S = {quotes:{}, history:{}, focus:'SPY', range:126, mktTab:'ALL'};
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function btn(text, cls, click, label) {
    const n = el('button', cls, text);
    n.type = 'button';
    if (label) n.setAttribute('aria-label', label);
    n.addEventListener('click', click);
    return n;
  }
  function link(text, href, cls) {
    const a = el('a', cls, text);
    a.href = href;
    return a;
  }
  function svg(tag, attrs) {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  }
  const finite = Number.isFinite;
  const formats = new Map();
  const fmt = (v,d) => {
    if (!finite(v)) return '—';
    if (!formats.has(d)) formats.set(d,new Intl.NumberFormat('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}));
    return formats.get(d).format(v);
  };
  const signed = (v,d=2,u='') => finite(v) ? (v>0?'+':'')+v.toFixed(d)+u : '—';
  const tone = v => !finite(v)||!v ? 'fx-flat' : v>0 ? 'fx-up' : 'fx-down';
  const shortOf = id => markets.get(id).shortName;
  const nameOf = id => markets.get(id).name;
  const digitsOf = id => markets.get(id).group === 'FX' ? id==='JPY=X' ? 3 : 5 : 2;
  const setText = (id, text) => { $(id).textContent = text; };
  const stamp = date => new Date(date).toLocaleString([], {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  let statusTimer;
  function status(text) {
    setText('fx-cmd-msg', text);
    clearTimeout(statusTimer);
    $('fx-cmd-msg').classList.add('fx-show');
    statusTimer=setTimeout(()=>$('fx-cmd-msg').classList.remove('fx-show'),3500);
  }
  const empty = (host,text) => host.append(el('p','fx-empty',text));
  const main = $('fx-main');
  const upgradeURL = '/pro?plan=pro#plans';
  const rate = (window.FYNXPlan.PRICES?.pro || '$20.99') + ' / month';
  function upgrade(text, cls) {
    const a = link(text,upgradeURL,cls);
    a.addEventListener('click', () => {
      try { sessionStorage.setItem('fynx.plan.return',JSON.stringify({path:location.pathname+location.search+location.hash,at:Date.now()})); } catch {}
    });
    return a;
  }
  function section(id,code,title,tabbed=false) {
    const item = el('section','tp'), head = el('header'), label = el('h2'), name = el('span','',title);
    item.id='tp-'+id;
    item.style.setProperty("--slot",id);
    label.id='h-'+id;
    name.id='t-'+id;
    item.setAttribute('aria-labelledby',label.id);
    label.append(el('b','',code),name); head.append(label);
    const right=el('div','tp-right');
    if (tabbed) {
      const tabs=el('div','tp-tabs');
      tabs.id=id+'-tabs'; tabs.setAttribute('aria-label',title+' options');
      right.append(tabs);
    }
    const note=el('span','tp-note'); note.id='n-'+id; right.append(note);
    const body=el('div',id==='focus'?'tp-b tp-flex':'tp-b'); body.id='b-'+id;
    head.append(right); item.append(head,body); main.append(item);
    return body;
  }
  section('mkts','MKTS','Watchlist',true);
  section('focus','GP','Price chart',true);
  section('movers','MOV','Top movers');
  const top=section('top','TOP','Headlines');
  $('n-top').append(link('News ↗','/news','tp-link'));
  const previews = [
    ['btest','BTEST','Strategy backtester','Run your trading rules against past prices and inspect every trade.'],
    ['mcvar','RISK','Portfolio risk simulator','Explore a range of possible losses across your holdings.'],
    ['panic','QUANT','Market panic detector','See which markets start moving together during a sell-off.']
  ];
  function previewImage(id,title) {
    const img=el('img');
    img.src=id==='perps' ? '/assets/img/previews/terminal-demo/perps.jpg?v=20261230-perps-1' :
      '/assets/img/previews/terminal-'+id+(id==='commodities-1214'?'.png':'.webp');
    img.alt=title+' preview'; img.width=800; img.height=400;
    return img;
  }
  const dialog=el('dialog','fx-upgrade');
  dialog.setAttribute('aria-labelledby','fx-upgrade-label');
  document.body.append(dialog);
  let opener;
  dialog.addEventListener('close',()=>opener?.focus({preventScroll:true}));
  dialog.addEventListener('click',e=>{
    const r=dialog.getBoundingClientRect();
    if(e.target===dialog && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)) dialog.close();
  });
  function show(title,copy,image,paid=true,origin=document.activeElement) {
    if (!dialog.open) opener=origin?.closest?.('#fx-msheet') ? $('fx-mmenu') : origin;
    const h=el('h2','',title), close=btn('×','fx-close',()=>dialog.close(),'Close');
    h.id='fx-upgrade-label';
    dialog.replaceChildren(close,el('b','fx-tier',paid?'PROFESSIONAL':'PLUS  /  MARKETS'),h);
    if (image) dialog.append(previewImage(image,title));
    dialog.append(el('p','',copy));
    if (paid) dialog.append(upgrade('View Professional · '+rate+' →','fx-get-pro'));
    dialog.append(btn('Back to Markets','fx-editbtn',()=>dialog.close()));
    dialog.showModal();
  }
  // Labels and static screenshots only. A locked action never starts a plugin.
  const features=new Map();
  function register(title,copy,image,...aliases) {
    const feature={title,copy,image};
    for (const key of [title,...aliases]) features.set(key.toUpperCase(),feature);
    return feature;
  }
  function preview(feature,origin) {
    show(feature.title,feature.copy,feature.image,true,origin);
  }
  function lock(b,feature) {
    b.classList.add('fx-pro-tab');
    b.setAttribute('aria-haspopup','dialog');
    b.setAttribute('aria-label',(b.getAttribute('aria-label')||b.textContent.trim()||feature.title)+' · Professional');
    b.title=feature.title+' · Professional';
    b.addEventListener('click',()=>preview(feature,b));
    return b;
  }
  function locked(label,cls,feature) {
    const b=el('button',cls,label);
    b.type='button';
    return lock(b,feature);
  }
  for (const [id,code,title,copy] of previews) {
    const body=section(id,code,title);
    body.parentElement.classList.add('fx-preview');
    setText('n-'+id,'Professional');
    const feature=register(title,copy,id,code,id);
    const b=btn('','fx-preview-link',()=>preview(feature,b),title+' · Professional');
    b.setAttribute('aria-haspopup','dialog');
    b.append(previewImage(id,title),el('span','',copy),el('b','','Preview Professional →'));
    body.append(b);
  }
  function jump(id) {
    for (const button of $('fx-deskbar-note').children) button.classList.toggle('on',button.dataset.panel===id);
    const item=$('tp-'+id);
    item.tabIndex=-1; item.focus({preventScroll:true}); item.scrollIntoView({block:'nearest'});
  }
  const order=list=>[...list].sort((a,b)=>Number(pins.has(b))-Number(pins.has(a)));
  function tabs(id,items,current,onPick) {
    $(id).replaceChildren(...items.map(([value,label])=>{
      const b=btn(label,value===current?'on':'',()=>{onPick(value);$(id).querySelector('.on')?.focus({preventScroll:true});});
      b.setAttribute('aria-pressed',String(value===current));
      return b;
    }));
  }
  function marketFooter(host) {
    host.append(el('p','fx-foot','Select a row to chart it. Pins are saved in this browser for this account.'));
    const sources=el('details','fx-sources');
    sources.append(el('summary','','Sources & quote times'));
    for (const id of ids) {
      const q=S.quotes[id];
      if (!q) continue;
      const p=el('p','',shortOf(id)+' · '+stamp(q.asOf)+' · '+q.basis+' · ');
      const a=link(q.source,q.sourceURL,'tp-link');
      a.target='_blank'; a.rel='noopener noreferrer';
      p.append(a); sources.append(p);
    }
    host.append(sources);
  }
  function focusActions(host,id,q) {
    const series=S.history[id], row=el('div','fx-focus-extra');
    if (series) row.append(el('p','fx-foot','Through '+series.rows.at(-1).date+' · '+(q ? q.source+' · '+stamp(q.asOf)+' · '+q.basis : 'Last close only')));
    const pin=btn(pins.has(id)?'★ Unpin '+shortOf(id):'☆ Pin '+shortOf(id),'fx-chip',()=>{
      if (pins.has(id)) pins.delete(id); else pins.add(id);
      try {localStorage.setItem(key,JSON.stringify([...pins]));}catch{status('Pins available until you leave');}
      draw();
      $('b-focus').querySelector('button')?.focus({preventScroll:true});
    });
    pin.setAttribute('aria-pressed',String(pins.has(id)));
    row.append(pin,link('Stress test ↗','/pro?tool=portfolio#workbench','fx-chip fx-chip-link'),
      link('Research notes ↗','/pro?tool=watchlist#workbench','fx-chip fx-chip-link'));
    host.append(row);
  }
  function focusOn(id) {
    if (!markets.has(id)) return;
    S.focus=id; status(shortOf(id)+' · '+nameOf(id)); renderMkts(); renderFocus();
    if (window.innerWidth<800) jump('focus');
  }
  const {renderMkts,renderMovers,renderFocus}=window.FynxMarketPanels({
    S,el,btn,finite,fmt,day:date=>date.slice(5),signed,tone,tk:n=>n,setText,tabs,svg,
    panel:id=>{const n=$('b-'+id); n.replaceChildren(); return n;},
    rowButton:(cls,click,label)=>btn('','fx-row '+cls,click,label), empty, shortOf,nameOf,digitsOf,
    FX_TO_EDGE:{},EDGE_TO_FX:{},EDGE:{},focusOn,setSymbol:({symbol})=>focusOn(symbol),quoteFor:id=>S.quotes[id],
    D:()=>({noun:'Watchlist',mkts:[['ETF',['ETF']],['FX',['FX']],['CRY',['Crypto']]],movers:{syms:ids}}),
    universe:g=>order(g.syms||ids.filter(id=>g.includes(markets.get(id).group))),
    marketFooter,focusActions,pinned:pins,ranges:[[5,'5D'],[21,'1M'],[63,'3M'],[126,'6M'],[252,'1Y']]
  });
  function draw() {
    renderMkts(); renderMovers(); renderFocus();
  }
  function ticker(snapshot) {
    const bar=$('fx-quotes');
    bar.replaceChildren();
    for (const id of ids) {
      const q=S.quotes[id], b=btn('','fx-q',()=>focusOn(id));
      b.append(el('b','',shortOf(id)),el('span','',fmt(q?.price,digitsOf(id))),el('em',tone(q?.changePercent),signed(q?.changePercent,2,'%')));
      bar.append(b);
    }
    const n=Object.keys(S.quotes).length;
    setText('fx-live',(n ? n+'/'+ids.length+' · '+(snapshot.stale?'CACHED':'DELAYED') : 'UNAVAILABLE')+' ↻');
    $('fx-live').classList.toggle('fx-warn',n<ids.length||snapshot.stale);
    S.moveStatus='No changes available. Refresh to retry.';
    if (snapshot.fetchedAt) bar.append(el('span','fx-dim',stamp(snapshot.fetchedAt)));
  }
  let previousNews=[], retryNews, newsAttempts=0;
  function news(feed) {
    const items=feed.items.slice(0,18),track=$('fx-news-track');
    previousNews=items;
    track.replaceChildren(); top.replaceChildren();
    setText('fx-headline-feed-status',items.length?(feed.stale?'SAVED':'HEADLINES'):'NEWS');
    $('fx-news-pause').disabled=!items.length;
    track.classList.toggle('run',!!items.length);
    if (!items.length) {
      top.append(link('Open the Newsroom →','/news','tp-link'));
      track.append(link('Open FYNX News ↗','/news','tp-link'));
      return;
    }
    window.FYNXNewsReaderData?.remember(items.filter(item=>!item.desk));
    for (const story of items) {
      const href=window.FynxCoverage?.href(story)||window.FYNXNewsReaderData?.href(story)||'/news';
      const a=link('',href,'fx-hl');
      a.append(el('time','',stamp(story.publishedAt)),el('strong','',story.title),el('span','',story.source));
      track.append(a);
      top.append(a.cloneNode(true));
    }
    for (const child of [...track.children]) {
      const copy=child.cloneNode(true);copy.tabIndex=-1;copy.setAttribute('aria-hidden','true');track.append(copy);
    }
  }
  async function refreshNews(force) {
    clearTimeout(retryNews);
    try {
      const result=window.FynxCoverage?.briefing
        ? await window.FynxCoverage.briefing({force,previous:previousNews,paint:news})
        : await data.loadBriefing({force});
      news(result);
    } catch { news({items:previousNews,stale:true}); }
    if (previousNews.length>=10) newsAttempts=0;
    else if (newsAttempts<3) retryNews=setTimeout(()=>refreshNews(true),30000*2**newsAttempts++);
  }
  $('fx-news-pause').onclick=()=>{
    const paused=$('fx-news-track').classList.toggle('paused');
    $('fx-news-pause').setAttribute('aria-pressed',String(paused));
    setText('fx-news-pause',paused?'Resume':'Pause');
  };
  async function prices(force) {
    const snapshot=await data.loadQuotes({force});
    S.quotes=snapshot.quotes; ticker(snapshot); draw();
  }
  async function history(force) {
    // The same Yahoo Finance daily snapshot used by the full Terminal. Only
    // read the included symbols. Keep SPY's validated adjusted bars if present.
    try {
      const r=await fetch('https://raw.githubusercontent.com/EA-LA/FYNX-web/terminal-data/markets.json',{credentials:'omit',cache:force?'reload':'default',signal:AbortSignal.timeout(15000)});
      if (!r.ok) throw Error();
      const payload=await r.json();
      if (payload.version!==1) throw Error();
      for (const id of ids) {
        if (id==='SPY' && S.history.SPY && !S.history.SPY.closeOnly) continue;
        const rows=(payload.quotes?.[id]?.history||[]).map(([date,close])=>({date,close}));
        if (rows.length>1 && rows.every(({date,close},i)=>/^\d{4}-\d\d-\d\d$/.test(date)&&finite(Date.parse(date))&&Date.parse(date)<=Date.now()&&(!i||date>rows[i-1].date)&&finite(close)&&close>0))
          S.history[id]={source:'Yahoo Finance (snapshot)',closeOnly:true,rows};
      }
    } catch { /* Missing series receive an explicit unavailable state below. */ }
    S.historyStatus='Daily history unavailable. Refresh to retry.';
    renderFocus();
  }
  const refreshButton=$('fx-live');
  async function refresh(force=false) {
    // Keep the keyboard target focused while all four requests settle.
    if (refreshButton.getAttribute('aria-disabled')==='true') return;
    refreshButton.setAttribute('aria-disabled','true');
    if (force) status('Checking sources…');
    try {
      const [quotes]=await Promise.allSettled([prices(force),history(force),refreshNews(force),
        data.loadHistory({force}).then(result=>{
          if (result.bars.length) S.history.SPY={rows:result.bars,source:result.source+(result.stale?' (cached)':'')};
          if (S.focus==='SPY') renderFocus();
        })]);
      if (quotes.status==='rejected') {
        S.quotes={}; ticker({stale:true}); draw();
      }
      if (!Object.keys(S.quotes).length) status('No verified prices available. Refresh to try again.');
      else if (force) status('Indicative quotes · '+refreshButton.textContent.replace(' ↻',''));
    } finally {
      refreshButton.removeAttribute('aria-disabled');
    }
  }
  refreshButton.setAttribute('aria-label','Refresh quotes, daily history and headlines');
  refreshButton.onclick=()=>refresh(true);
  const brand=$('fx-brand'), command=$('fx-command'), bar=$('fx-deskbar-list');
  brand.setAttribute('aria-label','Return to Markets');
  brand.onclick=()=>{focusOn('SPY'); jump('mkts');};
  command.placeholder='Symbol or command · SPY · BTC · EUR/USD · HELP';
  const actions=[['MARKETS','mkts'],['CHART','focus'],['MOVERS','movers'],['NEWS','top']];
  const home=btn('ALL','fx-desk on',()=>jump('mkts'));
  home.dataset.panel='mkts';
  bar.append(home);
  const desks=[
    ['LIVE','Watch prices, trades and order books move in real time, with alerts for large trades.'],
    ['PERPS','Link perpetual markets, price charts, order books and funding rates. Inspect public trader activity and set local alerts.','perps'],
    ['MONITOR','Track more symbols side by side and watch for changes across markets.'],
    ['FLOOR','See futures, metals and crypto on one timeline, chart studies, a market map and world trade flows.'],
    ['STUDIO','Watch FYNX TV beside your charts, market breadth, watchlists and notes.'],
    ['DASHBOARD','Arrange your markets, performance and risk panels in one workspace.'],
    ['WORLD','Follow global markets by region and compare sessions.'],
    ['QUANT','Explore correlations and spot groups of assets moving together in a sell-off.','panic'],
    ['STRATEGY','Test entry and exit rules on historical prices and inspect each trade.','btest'],
    ['QLIB','Explore the strategy library and compare historical results.','btest'],
    ['AI LAB','Explore model forecasts and compare predictions with historical results.','mlpred'],
    ['STOCKS','Compare stocks, earnings and valuations.','value'],
    ['DEAL FLOW','Follow mergers, private funding rounds and new listings from SEC filings.'],
    ['FOREX','Compare currency pairs, relative strength and economic releases.'],
    ['BONDS','Track yields and rate changes across maturities.'],
    ['CRYPTO','Compare digital assets, performance and volatility.'],
    ['FUNDS','Compare funds and track their performance against the market.'],
    ['FUTURES','Track contracts across commodities, rates and equity indices.'],
    ['INDICES','Compare major indices and the markets driving their moves.'],
    ['ECONOMY','Follow releases, rate decisions and their market impact.'],
    ['OPTIONS','Explore option prices and test payoff scenarios.','optlab'],
    ['COMMODITIES','Track energy, metals and agriculture alongside positioning and futures prices.','commodities-1214']
  ];
  for (const [label,copy,image] of desks) bar.append(locked(label,'fx-desk',register(label,copy,image)));
  const scan=register('Market scanner','Screen a wider market universe and investigate unusual moves.',null,'SCAN','SCANNER');
  lock($('fx-find-btn'),register('Find any market','Search the full market universe. In Plus, type a watchlist symbol in the command bar.',null,'FIND'));
  const scanner=locked('Scanner','fx-findbtn',scan);
  scanner.id='fx-scan-btn';
  $('fx-find-btn').after(scanner);
  $('fx-modebar').append(btn('ALL','fx-mode on',()=>jump('mkts')),
    locked('FOCUS','fx-mode',register('Focus mode','Load the panels on a desk for a single instrument.')),
    locked('COMPARE','fx-mode',register('Compare','Compare multiple instruments on the same chart.')));
  const jumpBar=$('fx-deskbar-note');
  jumpBar.replaceChildren();
  for (const [label,id] of actions) {
    const button=btn(label,'fx-desk',()=>jump(id));
    button.dataset.panel=id;
    jumpBar.append(button);
  }
  const trader=el('nav','tr-nav'),list=el('div','tr-nav-list');
  trader.id='tr-nav';
  trader.setAttribute('aria-label','Trader system');
  const toggle=btn('','tr-nav-toggle',()=>{
    toggle.setAttribute('aria-expanded',String(!trader.classList.toggle('is-collapsed')));
  });
  toggle.append(el('b','','TRADER'),el('span','tr-nav-caret','▾'));
  toggle.setAttribute('aria-expanded','true');
  const tools=[
    ['trader','Overview','Review your trading plan, risk and performance together.','trader'],
    ['tplan','Daily Plan','Set your limits and prepare a trading plan for the session.','tplan'],
    ['tvalid','Validator','Check a trade against your rules before you enter.','tvalid'],
    ['trisk','Risk','Check position size and daily loss limits against your trading plan.','trisk'],
    ['tprob','Probability','Explore the chance of different outcomes using your trading assumptions.'],
    ['tstats','Analytics','Break down results from your trading history.'],
    ['tdisc','Discipline','Review your trades against the rules in your plan.'],
    ['scan','Scanner'],['btest','Backtest'],
    ['memory','Memory','Review past decisions and look for repeated patterns.'],
    ['hpi','Performance','Track changes in your trading performance over time.']
  ];
  for (const [id,label,copy,image] of tools) {
    const feature=id==='scan'?scan:id==='btest'?features.get('BTEST'):register(label,copy,image,id);
    const b=locked(label,'tr-nav-btn',feature);
    b.dataset.page=id;
    list.append(b);
  }
  trader.append(toggle,list,upgrade('Professional · '+rate+' →','fx-plus-upgrade'));
  bar.closest('nav').after(trader);
  const help=()=>show('Using Markets','Select a symbol to chart it. Use the star beneath the chart to pin it. Type CHART, MOVERS or NEWS to jump to a panel. A lock opens a Professional preview.',null,false);
  const build=register('Build your own','Create a private tool and add it to your Terminal layout.',null,'BUILD','BLD','BUILDER');
  lock($('fx-build'),build);
  lock($('fx-edit'),register('Edit','Move, resize and add panels to create your own layout.'));
  const mood=locked('Risk tone','fx-editbtn',register('Risk tone','See how market moves affect the balance between risk and caution.'));
  mood.id='fx-mood';
  refreshButton.before(mood);
  const plan=link('PLUS','/pro#plans','fx-plus-plan'),tour=btn('Tour','fx-editbtn',help);
  plan.id='fx-plan';tour.id='fx-tour-btn';
  $('fx-build').before(plan,tour);
  const bell=locked('','fx-editbtn',register('Alerts','Manage your Terminal alerts and review triggered events.'));
  bell.id='fx-plus-alerts';
  bell.append(svg('svg',{viewBox:'0 0 24 24',width:15,height:15,'aria-hidden':'true'}));
  bell.firstChild.append(svg('path',{d:'M4 18h16l-2-4V9a6 6 0 0 0-12 0v5z M10 21h4',stroke:'currentColor','stroke-width':2,fill:'none'}));
  $('fx-edit').before(bell);
  const shortcuts=new Map();
  register('Terminal course','Watch 36 narrated lessons, from your first chart to the hardest tools. Each one explains five panels and how traders use them.',null,'COURSE');
  const keys=[
    ['F1','Help',help],['F2','News','/news'],['F3','Markets',()=>jump('mkts')],
    ['F4','Macro',features.get('ECONOMY')],['F5','Edge',register('Edge Radar','Compare market regimes, volatility and positioning.','regime')],
    ['F6','Intel','/intelligence/'],['F7','Research','/pro?tool=watchlist#workbench'],['F8','Journal','/journal'],
    ['F9','Calc','/calculator'],['F10','Calendar','/calendar'],['F11','Options',features.get('OPTIONS')],['F12','World',features.get('WORLD')],
    ['SET','Settings',register('Settings','Customize your Professional workspace and display preferences.')],
    ['ALL','Functions',register('Every function','Search every Professional tool, from company statements and dividends to deals and stress tests.',null,'MENU','FUNCTIONS')],['BLD','Build',build]
  ];
  for (const [code,name,target] of keys) {
    const a=typeof target==='string'?link('',target,'fx-key'):typeof target==='function'?btn('','fx-key',target):locked('','fx-key',target);
    a.append(el('b','',code),name);
    a.setAttribute('aria-label',code+' '+name+(a.classList.contains('fx-pro-tab')?' · Professional':''));
    $('fx-keys').append(a);
    if (code.startsWith('F')) a.setAttribute('aria-keyshortcuts',code);
    shortcuts.set(code,a);
  }
  document.addEventListener('keydown',event=>{
    if (dialog.open || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey ||
        event.target.closest('input,textarea,select,[contenteditable]')) return;
    const key=shortcuts.get(event.key);
    if (key) { event.preventDefault(); key.focus({preventScroll:true}); key.click(); }
  });
  const aliases={AI:'AI LAB',BACKTEST:'BTEST',PORT:'MCVAR',RISK:'MCVAR',MACRO:'ECONOMY',EDGE:'EDGE RADAR'};
  function navigate(text,fromHash=false) {
    const name=text.trim().toUpperCase().replace(/^(GP|DESK)\s+/,'').replace('/','');
    const match=ids.find(id=>[id,shortOf(id).replace('/',''),nameOf(id).toUpperCase()].includes(name));
    const action=actions.find(([label,id])=>label===name||id.toUpperCase()===name);
    const feature=features.get(aliases[name]||name);
    if (match) focusOn(match);
    else if (action) jump(action[1]);
    else if (name==='ALL') jump('mkts');
    else if (name==='HELP'||!name) help();
    else if (feature) preview(feature);
    else if (shortcuts.has(name)) shortcuts.get(name).click();
    else if (fromHash || /^DESK /i.test(text)) show('All desks','Professional opens every Terminal desk, including Quant, Strategy and AI Lab.');
    else status('Unknown symbol · type HELP');
  }
  $('fx-cmd-form').onsubmit=e=>{
    e.preventDefault();
    command.select();
    navigate(command.value);
  };
  function clocks() {
    $('fx-clocks').replaceChildren(...[['SYD','Australia/Sydney'],['TKY','Asia/Tokyo'],['LDN','Europe/London'],['NY','America/New_York']].map(([name,timeZone])=>{
      const clock=el('span','fx-clock');
      clock.append(el('b','',name),new Date().toLocaleTimeString('en-GB',{timeZone,hour:'2-digit',minute:'2-digit'}));return clock;
    }));
  }
  const route=()=>{
    const hash=location.hash.slice(1).split(/[/?]/)[0].toLowerCase();
    if (hash && hash!=='fx-command') navigate(hash,true);
  };
  document.title='FYNX Terminal · Markets | Plus';
  main.setAttribute('aria-busy','false');
  if (window.innerWidth>760) status('Markets desk · Plus');
  draw(); clocks(); refresh(); route();
  window.addEventListener('hashchange',route);
  setInterval(clocks,30000);
  setInterval(()=>{if (!document.hidden) refresh();},900000);
};
