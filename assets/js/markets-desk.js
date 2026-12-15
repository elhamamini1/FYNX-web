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
  const fmt = (v,d) => finite(v) ? v.toLocaleString('en-US', {minimumFractionDigits:d,maximumFractionDigits:d}) : '—';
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
    img.src='/assets/img/previews/terminal-'+id+'.webp';
    img.alt=title+' preview'; img.width=800; img.height=400;
    return img;
  }
  for (const [id,code,title,copy] of previews) {
    const body=section(id,code,title);
    body.parentElement.classList.add('fx-preview');
    setText('n-'+id,'Professional');
    const a=upgrade('','fx-preview-link');
    a.append(previewImage(id,title),el('span','',copy),el('b','','Unlock with Professional →'));
    body.append(a);
  }
  const dialog=el('dialog','fx-upgrade');
  dialog.setAttribute('aria-labelledby','fx-upgrade-label');
  document.body.append(dialog);
  function preview(title,tool) {
    const [id,,name,copy]=previews.find(p=>p[0]===tool)||previews[0];
    const h=el('h2','',title+' · Professional');
    h.id='fx-upgrade-label';
    const close=btn('Back to Markets','fx-editbtn',()=>dialog.close());
    dialog.replaceChildren(h,previewImage(id,name),el('p','',title===name ? copy : 'Professional opens every desk and panel, including the '+name.toLowerCase()+'.'),
      upgrade('View Professional · '+rate+' →','fx-get-pro'),close);
    dialog.showModal();
  }
  function jump(id) {
    for (const button of $('fx-deskbar-list').children) button.classList.toggle('on',button.dataset.panel===id);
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
    S.focus=id; status(shortOf(id)+' · '+nameOf(id)); draw();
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
  function news(feed) {
    const items=feed.items.slice(0,18),track=$('fx-news-track');
    track.replaceChildren(); top.replaceChildren();
    setText('fx-headline-feed-status',items.length?(feed.stale?'SAVED':'HEADLINES'):'UNAVAILABLE');
    $('fx-news-pause').disabled=!items.length;
    track.classList.toggle('run',!!items.length);
    if (!items.length) {
      empty(top,'Headlines are temporarily unavailable.');
      track.append(link('Open FYNX News ↗','/news','tp-link'));
      return;
    }
    window.FYNXNewsReaderData?.remember(items);
    for (const story of items) {
      const href=window.FYNXNewsReaderData?.href(story)||'/news';
      const a=link('',href,'fx-hl');
      a.append(el('time','',stamp(story.publishedAt)),el('strong','',story.title),el('span','',story.source));
      track.append(a);
      top.append(a.cloneNode(true));
    }
    for (const child of [...track.children]) {
      const copy=child.cloneNode(true);copy.tabIndex=-1;copy.setAttribute('aria-hidden','true');track.append(copy);
    }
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
      const [quotes]=await Promise.allSettled([prices(force),history(force),data.loadBriefing({force}).then(news),
        data.loadHistory({force}).then(result=>{
          if (result.bars.length) S.history.SPY={rows:result.bars,source:result.source+(result.stale?' (cached)':'')};
          renderFocus();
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
  for (const [label,id] of actions) {
    const button=btn(label,'fx-desk'+(id==='mkts'?' on':''),()=>jump(id));
    button.dataset.panel=id;
    bar.append(button);
  }
  for (const [id,code,title] of previews) bar.append(btn(code,'fx-desk fx-pro-tab',()=>preview(title,id),title+' · Professional'));
  $('fx-deskbar-note').replaceChildren(upgrade('Unlock every desk · '+rate+' →','fx-plus-upgrade'));
  $('fx-classic').before(link('PLUS','/pro#plans','fx-plus-plan'));
  const byName=text=>ids.find(id=>[id,shortOf(id).replace('/',''),nameOf(id).toUpperCase()].includes(text));
  $('fx-cmd-form').onsubmit=e=>{
    e.preventDefault();
    const text=command.value.trim().toUpperCase().replace(/^GP\s+/,'').replace('/','');
    const match=byName(text),action=actions.find(([label,id])=>label===text||id.toUpperCase()===text);
    const tool=previews.find(p=>p[1]===text||p[0].toUpperCase()===text);
    if (match) focusOn(match);
    else if (action) jump(action[1]);
    else if (text==='HELP'||!text) {status('SPY · QQQ · DIA · BTC · ETH · EUR/USD · GBP/USD · USD/JPY');command.focus();}
    else if (tool) preview(tool[2],tool[0]);
    else if (/^(DESK |PORT|STRATEGY|OPTIONS|AI|QLIB|BACKTEST|FOREX|STOCKS|COMMODITIES|CRYPTO|FUTURES|BONDS|INDICES|FUNDS|SCANNER|WORLD|DASHBOARD|MONITOR|ECONOMY)/.test(text)) preview('All desks','btest');
    else status('Unknown symbol · type HELP');
    command.select();
  };
  const shortcuts=new Map();
  for (const [code,name,url] of [['F2','News','/news'],['F3','Markets',null],['F6','Intelligence','/intelligence/'],['F7','Notes','/pro?tool=watchlist#workbench'],['F8','Journal','/journal'],['F9','Stress test','/pro?tool=portfolio#workbench']]) {
    const a=url?link(' ',url,'fx-key'):btn(' ','fx-key',()=>jump('mkts'));
    a.append(el('b','',code),name);$('fx-keys').append(a);
    a.setAttribute('aria-keyshortcuts',code);
    shortcuts.set(code,a);
  }
  document.addEventListener('keydown',event=>{
    if (dialog.open || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey ||
        event.target.closest('input,textarea,select,[contenteditable]')) return;
    const key=shortcuts.get(event.key);
    if (key) { event.preventDefault(); key.click(); }
  });
  $('fx-keys').append(upgrade('PRO · All desks →','fx-key fx-plus-upgrade'));
  function clocks() {
    $('fx-clocks').replaceChildren(...[['LDN','Europe/London'],['NY','America/New_York']].map(([name,timeZone])=>{
      const clock=el('span','fx-clock');
      clock.append(el('b','',name),new Date().toLocaleTimeString('en-GB',{timeZone,hour:'2-digit',minute:'2-digit'}));return clock;
    }));
  }
  const route=()=>{
    const hash=location.hash.slice(1).toLowerCase();
    const tool=previews.find(p=>p[0]===hash);
    if (hash && !['markets','mkts','focus','movers','top','fx-command'].includes(hash))
      preview(tool?.[2]||'All desks',tool?.[0]);
  };
  document.title='FYNX Terminal · Markets | Plus';
  main.setAttribute('aria-busy','false');
  if (window.innerWidth>760) status('Markets desk · Plus');
  draw(); clocks(); refresh(); route();
  window.addEventListener('hashchange',route);
  setInterval(clocks,30000);
  setInterval(()=>{if (!document.hidden) refresh();},900000);
};
