/* FYNX Terminal • linked perpetual contract workspace. The standard Terminal
 * page and command registries own navigation and the full-plan bundle. */
(window.FynxTerminalPlugins ||= []).push((T,PG)=>{
  'use strict';
  const F=window.FynxPerpFeed;
  if (!F || !PG) return;
  const {el,btn}=T;
  const groups={
    Contract:{DES:'Contract details',GP:'Price graph',BOOK:'Depth & trades',HP:'Price history',COMP:'Compare returns',HVT:'Realized volatility',BETA:'Beta',SEAG:'Seasonality',VAP:'Volume profile',FUND:'Funding',SPLC:'Venue comparison',TOKN:'Token metrics',CALC:'Position calculator'},
    Markets:{MON:'Monitor',WEI:'Global markets',IMAP:'Heat map',MOST:'Biggest moves',EQS:'Screener',CORR:'Correlation',CARRY:'Funding gaps',BIG:'Large trades'},
    Research:{CAP:'Market cap',THEME:'Themes',NEWS:'Headlines',FEAR:'Fear & greed',STAB:'Stablecoins',DEFI:'DeFi',HELD:'Corporate holdings',OMON:'Options chain',IVOL:'Implied volatility',GC:'Treasury yields',FXC:'FX rates',CHAIN:'Bitcoin network',HYPT:'HYPE',SUP:'Supply',REV:'Revenue'},
    Traders:{TOP:'Leaderboard',PORT:'Public positions',SUBS:'Subaccounts',ORD:'Open orders',BLOT:'Recent fills',PERF:'Profit history',VLT:'Vaults'},
    Tools:{CHAT:'Discussion',W:'Watchlist',ALRT:'Price alerts',TIME:'World clocks',HELP:'Function guide'}
  };
  const titles=Object.assign({},...Object.values(groups));
  const chartCodes='GP HP COMP HVT BETA SEAG VAP CORR'.split(' ');
  const quick='HELP CHAT MON GP BOOK FUND MOST DES PORT HP COMP WEI IMAP EQS TOP W ALRT PDF'.split(' ');
  const layouts=['Single','Two columns','Large left','Four panels','Chart above','Six panels','Free windows'];
  const counts=[1,2,3,4,4,6,6], presets={
    Default:'MON GP BOOK FUND', Trading:'MON GP BOOK TOP', 'Pre-IPO':'MON MON BOOK TOP', Activity:'GP BOOK BIG TOP', Overview:'MON IMAP MOST CARRY EQS WEI',
    Chat:'CHAT GP MON', World:'WEI GC FXC TIME', Tokens:'CAP TOKN SUP REV', Traders:'TOP PORT PERF BLOT'
  };
  const profile = (name='Default')=>{
    const codes=presets[name].split(' ');
    return {layout:codes.length===6?6:codes.length,active:['Trading','Default'].includes(name)?1:0,panels:[...codes,...['MON','GP','BOOK','FUND','IMAP','TOP'].slice(codes.length)].map((code,i)=>({code,coin:'BTC',group:'A',sector:name==='Pre-IPO'&&i===0?'PRE-IPO':'CRYPTO'}))};
  };
  const settings={look:'Carbon',zoom:'100%',text:'Normal',palette:'Mint / red'};
  const safeCoin=s=>typeof s==='string' && /^(?:[a-z0-9]{1,12}:)?[A-Za-z0-9&.-]{1,24}$/.test(s);
  function restore(data) {
    const v=profile();
    if(!Number.isInteger(data?.layout)||!counts[data.layout-1]||!Array.isArray(data.panels))return v;
    v.layout=data.layout;
    if(Number.isInteger(data.active)&&data.active>=0&&data.active<counts[v.layout-1])v.active=data.active;
    v.panels.forEach((p,i)=>{
      const raw=data.panels[i];if(!raw)return;
      if(Object.hasOwn(titles,raw.code))p.code=raw.code;
      if(safeCoin(raw.coin))p.coin=raw.coin;
      if(['A','B','C','–'].includes(raw.group))p.group=raw.group;
      if(F.sectors.includes(raw.sector))p.sector=raw.sector;
      if(Array.isArray(raw.rect)&&raw.rect.length===4&&raw.rect.every(x=>Number.isFinite(x)&&x>=0&&x<=100))p.rect=raw.rect;
      if(typeof raw.filter==='string')p.filter=raw.filter.slice(0,120);
      for(const key of ['interval','range','days','vap','direction'])if(typeof raw[key]==='string')p[key]=raw[key].slice(0,12);
      for(const key of ['threshold','notional'])if(Number.isFinite(raw[key])&&raw[key]>0)p[key]=raw[key];
      for(const k of ['ma','boll','rsi'])p[k]=raw[k]===true;
      if(raw.style==='Line')p.style='Line';
      if(Array.isArray(raw.peers))p.peers=raw.peers.filter(safeCoin).slice(0,9);
    });
    return v;
  }
  const make=(tag,cls,...parts)=>{const h=el(tag,cls);h.append(...parts);return h;};
  function button(text,fn,title,cls='') {
    const b=btn(text,cls,fn);b.title=title||text;return b;
  }
  function choose(label,options,current,change) {
    const s=el('select');s.setAttribute('aria-label',label);
    for(const name of options)s.add(new Option(name,name,false,name===current));
    s.onchange=()=>change(s.value);return s;
  }
  function guide(host,run) {
    host.append(el('p','pp-note','Pick a panel, then a function. Select a contract to change panels with the same link letter. Click the letter to unlink. All markets here are perpetuals.'));
    const help=el('div','pp-guide');
    for (const [name,items] of Object.entries(groups)){
      const section=make('section','',el('h3','',name));
      for(const [code,title] of Object.entries(items))section.append(button(code+'  '+title,()=>run(code)));
      help.append(section);
    }
    host.append(help,el('p','pp-note','Examples · TSLA GP 1D / ETH BOOK / CORR BTC ETH SOL / BETA ETH / EQS FUND<0 VOL>5M / ALRT BTC > 100K / W ADD BTC ETH / BIG 500K / LAYOUT 3 / VIEW PRE-IPO / PDF'));
    host.append(el('p','pp-note','Alt 1–6 selects a panel. Repeat to expand. Alt ↑ ↓ moves through contracts. Alt B goes back. Esc clears or restores. Use ↑ ↓ for history, Tab for suggestions, a row number to select, or GO to refresh. F1 opens this menu. F2–F4 and F6–F9 select sectors.'));
  }
  async function page(host,arg,alive) {
    PG.setHead('PERPS','Perpetuals','Hyperliquid · Contract prices · Read only');
    const plan=await window.FYNXPlan?.ready?.().catch(()=>null);
    if(!alive())return;
    const key='perps-v1-'+(plan?.uid||'local');
    let data;
    try{data=JSON.parse(T.store.get(key));}catch{}
    const watch=Array.isArray(data?.watch)?data.watch.filter(safeCoin).slice(0,100):[];
    const alerts=Array.isArray(data?.alerts)?data.alerts.filter(a=>safeCoin(a?.coin)&&['>','<'].includes(a.op)&&F.positive(a.price)).slice(0,100):[];
    const views=new Map();
    for(const item of Array.isArray(data?.views)?data.views.slice(0,20):[])if(typeof item?.[0]==='string')views.set(item[0].slice(0,32),restore(item[1]));
    const prefs={...settings};
    for(const k of Object.keys(settings))if(typeof data?.prefs?.[k]==='string')prefs[k]=data.prefs[k];
    let view=restore(data?.view), max=-1, lastMessage=0, z=1, audio, timer, first=true, stopped=false;
    const history=[], typed=[], mounts=new Map(), feed=F.connect({report:T.report});
    const root=el('section','pp-root'), bar=el('div','pp-bar'), ribbon=el('nav','pp-ribbon'), command=el('form','pp-command'), line=el('input'), suggestions=el('datalist'), grid=el('div','pp-grid');
    root.setAttribute('aria-label','Perpetuals workspace');ribbon.setAttribute('aria-label','Sectors and panel functions');
    const foot=el('footer','pp-foot'), status=el('span'), message=el('span','pp-message'), warning=el('div','pp-alerts'), tape=el('div','pp-tape'), clock=el('time'), drawer=el('aside','pp-settings');
    drawer.hidden=true;drawer.setAttribute('aria-label','Display settings');message.setAttribute('role','status');
    function notify(text){message.textContent=text;message.title=text;lastMessage=Date.now();}
    warning.setAttribute('role','alert');warning.hidden=true;
    function fire(text){
      const chip=button(text+'  ×',()=>{chip.remove();warning.hidden=!warning.childElementCount;},'Dismiss '+text);
      warning.hidden=false;warning.prepend(chip);
      while(warning.childElementCount>4)warning.lastChild.remove();
    }
    function save(){
      const raw=JSON.stringify({view:restore(view),prefs,watch,alerts,views:[...views]});
      T.store.set(key,raw);
      if(T.store.get(key)!==raw)notify('Browser storage unavailable • changes last this visit');
    }
    const active=()=>view.panels[view.active],count=()=>counts[view.layout-1];
    function remember(){history.push(restore(view));if(history.length>50)history.shift();}
    function mark(){
      for(const [i,m] of mounts){
        m.box.classList.toggle('pp-active',i===view.active);m.box.hidden=max>=0&&max!==i;
        m.zoom.textContent=max===i?'Restore':'Max';m.zoom.setAttribute('aria-pressed',String(max===i));
      }
      grid.classList.toggle('pp-max',max>=0);
      for(const b of ribbon.querySelectorAll('[data-code]')){
        const code=b.dataset.code;
        b.setAttribute('aria-pressed',String(active().code===code||code===active().sector||code==='PDF'&&!drawer.hidden));
      }
      for(const b of bar.querySelectorAll('[data-layout]'))b.setAttribute('aria-pressed',String(view.layout===Number(b.dataset.layout)));
      line.placeholder='P'+(view.active+1)+' · '+active().coin+'   /   ETH GP 4H, EQS, HELP…';
      current.textContent='P'+(view.active+1);
    }
    function select(i,scroll=false){
      if(i<0||i>=count())return;
      if(max>=0)max=i;
      view.active=i;const box=mounts.get(i)?.box;
      if(box&&view.layout===7)box.style.zIndex=String(++z);
      mark();
      if(scroll)box?.scrollIntoView({block:'nearest'});
    }
    function expand(i){max=max===i?-1:i;select(i,true);}
    function unload(i){
      const m=mounts.get(i);if(!m)return;
      for(const off of m.clean)try{off();}catch(e){T.report('perps-unmount',e);}
      m.box.remove();mounts.delete(i);
    }
    function pick(coin,i=view.active,record=true){
      const p=view.panels[i];if(!safeCoin(coin))return;
      if(record)remember();
      view.panels.forEach((other,j)=>{
        if((i===j||p.group!=='–'&&p.group===other.group)&&other.coin!==coin){
          other.coin=coin;
          if((record||j!==i)&&j<count()&&!Object.hasOwn(groups.Traders,other.code)&&!['MON','EQS','MOST','WEI','IMAP','CARRY','W','ALRT','TOP','BIG'].includes(other.code))mount(j);
        }
      });
      mark();save();
    }
    function inspectCoin(coin,i=view.active){
      const p=view.panels[i];
      const follow=['GP','BOOK','DES','FUND','HP','COMP','VAP','HVT','SEAG','BETA','SPLC','TOKN','CALC'];
      const linked=view.panels.slice(0,count()).some((q,j)=>i!==j&&q.group===p.group&&q.group!=='–'&&follow.includes(q.code));
      if(!linked&&!follow.includes(p.code))return open('GP',coin,i);
      pick(coin,i);
    }
    function open(code,coin,i=view.active,changes={}){
      if(!Object.hasOwn(titles,code))return;
      remember();select(i);
      const p=active();
      if(coin)pick(coin,i,false);
      if(['MON','IMAP'].includes(code)&&!changes.sector&&!F.sectors.includes(p.sector))p.sector='CRYPTO';
      Object.assign(p,{code},changes);
      mount(i);mark();save();
    }
    function free(box,i,p,handle){
      const rect=p.rect||[(i%3)*31,Math.floor(i/3)*44,38,56];
      const apply=()=>{const [x,y,w,h]=rect;Object.assign(box.style,{left:x+'%',top:y+'%',width:w+'%',height:h+'%'});};
      apply();
      const grip=el('span','pp-grip');grip.title='Drag to resize';box.append(grip);
      for(const control of [handle,grip])control.onpointerdown=e=>{
        if(e.target!==control||max>=0||!matchMedia('(min-width: 901px)').matches)return;
        e.preventDefault();control.setPointerCapture(e.pointerId);
        const [x,y,w,h]=rect;
        control.onpointermove=ev=>{
          const dx=(ev.clientX-e.clientX)/grid.clientWidth*100,dy=(ev.clientY-e.clientY)/grid.clientHeight*100;
          const clamp=(n,min,limit)=>Math.max(min,Math.min(n,limit));
          if(control===grip){rect[2]=clamp(w+dx,23,100-x);rect[3]=clamp(h+dy,25,100-y);}
          else{rect[0]=clamp(x+dx,0,100-w);rect[1]=clamp(y+dy,0,100-h);}
          apply();
        };
        control.onlostpointercapture=()=>{p.rect=rect;control.onpointermove=null;save();};
      };
    }
    function mount(i){
      const old=mounts.get(i)?.box, next=old?.nextSibling;
      unload(i);
      const p=view.panels[i],box=el('section','pp-box'),head=el('header','pp-head'),body=el('div','pp-body'),clean=[],ticks=[];
      const fn=el('select'),zoom=button('Max',()=>expand(i),'Maximize or restore panel '+(i+1)),link=button(p.group,()=>{
        const a=['A','B','C','–'];p.group=a[(a.indexOf(p.group)+1)%a.length];link.textContent=p.group;
        const peer=view.panels.find((v,j)=>j!==i&&j<count()&&p.group!=='–'&&v.group===p.group);
        if(peer)pick(peer.coin,i);save();
      },'Change link group for panel '+(i+1),'pp-link');
      const title=el('b','pp-drag',String(i+1).padStart(2,'0'));
      box.setAttribute('aria-label','Panel '+(i+1));box.dataset.index=String(i);box.dataset.code=p.code;
      fn.setAttribute('aria-label','Panel '+(i+1)+' function');
      for(const [group,items] of Object.entries(groups)){
        const opt=el('optgroup');opt.label=group;
        for(const [k,v] of Object.entries(items))opt.append(new Option(k+' · '+v,k,false,k===p.code));
        fn.append(opt);
      }
      fn.onchange=()=>open(fn.value,null,i);
      const symbol=button('',()=>{select(i);line.focus();line.select();},'Enter contract for panel '+(i+1),'pp-symbol');
      const sync=()=>{
        const name=Object.hasOwn(groups.Traders,p.code)?'Public':['MON','IMAP'].includes(p.code)?p.sector:F.label(p.coin);
        if(symbol.textContent!==name)symbol.textContent=name;
      };
      sync();head.append(link,title,fn,symbol,zoom);box.append(head,body);
      box.addEventListener('pointerdown',()=>select(i),true);
      box.addEventListener('focusin',()=>{if(view.active!==i)select(i);});
      head.ondblclick=e=>{if(e.target===title||e.target===head)expand(i);};
      if(view.layout===7)free(box,i,p,title);
      grid.insertBefore(box,next||null);
      const m={box,zoom,body,clean,ticks,sync};mounts.set(i,m);
      const ctx={T,PG,host:body,state:p,code:p.code,coin:p.coin,feed,info:feed.info,markets:feed.markets,resolve:feed.resolve,watch,alerts,save,notify,
        pick:coin=>inspectCoin(coin,i),open:(code,coin)=>open(code,coin,i),address:p.address,
        trader:(address,code='PORT')=>open(code,null,i,{address}),
        stream(...args){if(!box.isConnected)return ()=>{};const off=feed.stream(...args);clean.push(off);return off;},
        onTick(fn){ticks.push(fn);return ()=>{const at=ticks.indexOf(fn);if(at>=0)ticks.splice(at,1);};},
        rows:list=>{m.rows=list;}, alarm:addAlert, run};
      const render=chartCodes.includes(p.code)?window.FynxPerpCharts:
        Object.hasOwn(groups.Traders,p.code)?window.FynxPerpTraders:
        Object.hasOwn(groups.Research,p.code)||p.code==='TOKN'?window.FynxPerpResearch:
        p.code==='CHAT'?window.FynxPerpChat:window.FynxPerpMarkets;
      try{
        if(p.code==='HELP')return guide(body,run);
        const off=render(ctx);if(typeof off==='function')clean.push(off);
      }catch(e){T.report('perps-panel',e);body.append(el('p','pp-note','This panel could not load.'),button('Retry',()=>{mount(i);mark();}));}
    }
    function redraw(){
      for(const i of [...mounts.keys()])unload(i);
      grid.dataset.layout=String(view.layout);max=-1;
      for(let i=0;i<count();i++)mount(i);
      select(Math.min(view.active,count()-1));save();
    }
    function layout(n){
      if(!Number.isInteger(n)||!counts[n-1])return notify('Choose a layout from 1 to 7');
      remember();view.layout=n;view.active=Math.min(view.active,count()-1);
      if(n===5){
        const chart=view.panels.findIndex(p=>p.code==='GP');
        if(chart>0)[view.panels[0],view.panels[chart]]=[view.panels[chart],view.panels[0]];
        if(chart<0)view.panels[0].code='GP';
        view.active=0;
      }
      redraw();
    }
    function style(){
      root.style.setProperty('--pp-size',((prefs.text==='Small'?11:prefs.text==='Large'?14:12)*parseInt(prefs.zoom,10)/100)+'px');
      root.dataset.look=prefs.look;root.dataset.palette=prefs.palette;
    }
    function settingsPanel(show){
      drawer.hidden=!show;mark();if(!show)return;
      const reset=button('Reset display and layout',()=>{Object.assign(prefs,settings);style();use(profile());});
      drawer.replaceChildren(make('div','pp-tools',el('strong','','Display settings'),button('Close',()=>settingsPanel(false))),el('h3','','Layout'));
      for(const [i,title] of layouts.entries()){
        const b=button(title,()=>{layout(i+1);settingsPanel(false);});
        b.setAttribute('aria-pressed',String(view.layout===i+1));drawer.append(b);
      }
      drawer.append(el('h3','','Workspace'));
      const use=v=>{remember();view=v;redraw();settingsPanel(false);};
      for(const [name] of Object.entries(presets))drawer.append(button(name,()=>use(profile(name))));
      drawer.append(el('h3','','Saved views'));
      for(const [name,v] of views)drawer.append(make('div','pp-tools',button(name,()=>use(restore(v))),button('Delete',()=>{views.delete(name);save();settingsPanel(true);},'Delete '+name)));
      const input=el('input');input.placeholder='View name';input.maxLength=32;input.setAttribute('aria-label','Name this view');
      const form=make('form','pp-tools',input,el('button','','Save view'));
      form.onsubmit=e=>{
        e.preventDefault();const name=input.value.trim();
        if(!name||[...views.keys(),...Object.keys(presets)].some(v=>v.toUpperCase()===name.toUpperCase())||views.size>=20){input.setCustomValidity('Use a unique name. Up to 20 views.');return input.reportValidity();}
        views.set(name,restore(view));save();settingsPanel(true);
      };input.oninput=()=>input.setCustomValidity('');
      drawer.append(form,el('h3','','Appearance'));
      for(const [k,list] of Object.entries({look:['Carbon','Classic'],zoom:['100%','125%','150%'],text:['Small','Normal','Large'],palette:['Mint / red','Green / red','Blue / orange']})){
        drawer.append(make('label','pp-setting',k,choose(k,list,prefs[k],v=>{prefs[k]=v;style();save();})));
      }
      drawer.append(reset,el('p','pp-note','Views, alerts and watchlist stay in this browser for this account. Addresses and chat are excluded from saved views.'));
    }
    function addAlert(coin,op,price){
      if(!coin||!['>','<'].includes(op)||!(price>0))return notify('Try ALRT BTC > 100K');
      if(alerts.length>=100)return notify('Remove an alert first • limit 100');
      try{audio ||=new AudioContext();audio.resume().catch(()=>{});}catch{}
      alerts.push({coin,op,price});save();notify('Alert armed • '+coin+' '+op+' '+price);
    }
    function checkAlerts(){
      if(feed.status()!=='Streaming')return;
      for(const a of alerts){
        const price=feed.get(a.coin)?.price;
        if(a.hit||!price||!(a.op==='>'?price>a.price:price<a.price))continue;
        a.hit=Date.now();save();fire(a.coin+' mark '+price+' '+a.op+' '+a.price);
        if(audio?.state==='running'){
          const osc=audio.createOscillator(),gain=audio.createGain();gain.gain.value=.055;
          osc.connect(gain).connect(audio.destination);osc.start();osc.stop(audio.currentTime+.16);
        }
      }
    }
    function back(){
      if(!drawer.hidden)return settingsPanel(false);
      if(max>=0)return expand(max);
      if(!history.length)return PG.back();
      view=history.pop();redraw();
    }
    const list=()=>mounts.get(view.active)?.rows||[...mounts.values()].find(m=>m.rows)?.rows||[];
    function run(raw){
      const text=raw.trim().toUpperCase(),p=active();
      const [cmd,...parts]=text.split(/\s+/),[a,b,c]=parts;
      if(!cmd){mount(view.active);mark();return;}
      if(cmd==='VIEW'&&parts.length){
        const name=Object.keys(presets).find(k=>k.toUpperCase()===parts.join(' '));
        if(name){remember();view=profile(name);redraw();return;}
        const saved=[...views].find(([n])=>n.toUpperCase()===parts.join(' '));
        if(saved){remember();view=restore(saved[1]);redraw();return;}
        return notify('Try VIEW TRADING or VIEW PRE-IPO');
      }
      if(cmd==='BACK')return back();
      if(cmd==='CANCEL'){line.value='';settingsPanel(false);return;}
      if(cmd==='MAX')return expand(view.active);
      if(cmd==='LAYOUT')return layout(Number(a));
      if(cmd==='PDF')return settingsPanel(drawer.hidden);
      if(F.sectors.includes(cmd)&&!parts.length)return open(['MON','IMAP'].includes(p.code)?p.code:'MON',null,view.active,{sector:cmd});
      if(/^\d+$/.test(cmd))return list()[+cmd-1]?inspectCoin(list()[+cmd-1]):notify('No such row in this panel');
      if(['MA','BOLL','RSI'].includes(cmd))return open('GP',null,view.active,{[cmd.toLowerCase()]:!p[cmd.toLowerCase()]});
      if(cmd==='EQS')return open('EQS',null,view.active,parts.length?{filter:parts.join(' ')}:{});
      if(cmd==='W'&&['ADD','DEL','REMOVE'].includes(a)){
        const coins=parts.length>1?parts.slice(1).map(feed.resolve):[p.coin];
        if(coins.some(x=>!x))return notify('Use listed contracts. Try W ADD BTC GOLD');
        for(const coin of coins){
          const n=watch.indexOf(coin);
          if(a==='ADD'&&n<0&&watch.length<100)watch.push(coin);
          if(a!=='ADD'&&n>=0)watch.splice(n,1);
        }
        return open('W');
      }
      if(cmd==='ALRT'&&a){
        const m=/^ALRT\s+(?:(\S+?)\s*)?([<>])\s*([\d.KMB]+)$/.exec(text), coin=m&&(m[1]?feed.resolve(m[1]):p.coin);
        if(!coin||!(F.amount(m[3])>0))return notify('Try ALRT BTC > 100K');
        addAlert(coin,m[2],F.amount(m[3]));return open('ALRT');
      }
      if(cmd==='TOP'&&a){
        const period={'1D':'day','1W':'week','1M':'month',ALL:'allTime'}[a]||'month';
        const rank={PROFIT:'pnl',LOSS:'loss',RETURN:'roi',VOLUME:'vlm',ACCOUNT:'value'}[b||a]||'pnl';
        return open(cmd,null,view.active,{traders:{period,rank,metric:'pnlHistory',dex:''}});
      }
      if(Object.hasOwn(groups.Traders,cmd)&&a){
        if(!/^0X[0-9A-F]{40}$/.test(a))return notify('Enter a public 0x address');
        return open(cmd,null,view.active,{address:a.toLowerCase()});
      }
      if(cmd==='HLP')return open('VLT',null,view.active,{address:'0xdfc24b077bc1425ad1dea75bcb6f8158e10df303'});
      if(cmd==='NEWS'&&a)return open(cmd,null,view.active,{NEWS:{query:raw.trim().slice(5),tab:'All'}});
      if(cmd==='CHAT'&&a==='MAIN')return open('CHAT',null,view.active,{chatMain:true});
      if(['CAP','THEME','HELD','DEFI','SUP','HYPT','REV'].includes(cmd)&&a){
        const tab={GAINERS:'Gainers',LOSERS:'Losers',TRENDING:'Trending',LEADERS:'Leaders',LAGGARDS:'Laggards',ETH:'ETH',BTC:'BTC',FEES:'Fees',CHAINS:'Chains',VOLUME:'Volume',COMING:'Supply gap',CHEAPEST:'Low multiple',STAKING:'Staking',BUYBACKS:'Buybacks'}[a];
        if(tab)return open(cmd,null,view.active,{[cmd]:{tab}});
      }
      if(cmd==='BIG'&&F.amount(a)>0)return open(cmd,null,view.active,{threshold:F.amount(a)});
      let code=cmd,coin,extra={};
      if(Object.hasOwn(titles,cmd)&&!F.sectors.includes(a)){
        if(parts.length && !(cmd==='GP'&&/^\d+[MHDW]$/.test(a))){
          if(cmd!=='COMP'&&(cmd!=='BETA'||parts.length>1||a===p.coin.toUpperCase())&&!(cmd==='SPLC'&&F.amount(a)>0))coin=feed.resolve(parts.shift());
          if(coin===null)return notify('Unknown contract • '+a);
        }
      }else{
        coin=feed.resolve(cmd);
        if(!coin)return notify('Contract or command unavailable • '+cmd);
        if(!a||F.sectors.includes(a))return inspectCoin(coin);
        code=parts.shift();
      }
      if(!Object.hasOwn(titles,code))return notify('Unknown function • '+code);
      if(code==='GP'&&parts.length){
        if(!/^(1M|5M|15M|1H|4H|1D|1W)$/.test(parts[0]))return notify('Try 1M, 5M, 15M, 1H, 4H, 1D or 1W');
        extra.interval=parts[0].toLowerCase();
      }
      if(code==='SPLC'&&F.amount(parts[0])>0)extra.notional=F.amount(parts[0]);
      if(['CORR','COMP','BETA'].includes(code)&&parts.length){
        if(code==='COMP'&&['1D','1W','1M','3M','1Y'].includes(parts.at(-1)))extra.range=parts.pop();
        extra.peers=parts.map(feed.resolve);
        if(extra.peers.some(x=>!x))return notify('One or more contracts are unavailable');
      }
      if(code==='CHAT'&&coin)extra.chatMain=false;
      if(['IVOL','OMON'].includes(code)&&coin)extra[code]={asset:coin};
      open(code,coin,view.active,extra);
    }
    const current=button('',()=>expand(view.active),'Maximize selected panel','pp-current');
    for(const code of ['CANCEL','BACK',...F.sectors,...quick]){
      const sector=F.sectors.includes(code);
      const b=button(code,()=>run(code),titles[code]||(code==='PDF'?'Display settings and saved views':code),sector?'pp-sector':'');
      b.dataset.code=code;ribbon.append(b);
    }
    const paths=['','M12 1V15','M14 1V15M14 8H23','M12 1V15M1 8H23','M1 8H23M8 8V15M16 8V15','M1 8H23M8 1V15M16 1V15','M4 4H14V11H4ZM10 6H20V13H10Z'];
    for(const [i,name] of layouts.entries()){
      const b=button('',()=>layout(i+1),name),icon=T.svg('svg',{viewBox:'0 0 24 16',width:23,height:16,'aria-hidden':'true'});
      b.dataset.layout=String(i+1);b.setAttribute('aria-label','Layout '+(i+1)+' • '+name);
      icon.append(T.svg('path',{d:'M1 1H23V15H1Z'+paths[i],fill:'none',stroke:'currentColor','stroke-width':1.4}));b.append(icon);bar.append(b);
    }
    bar.append(button('Display',()=>settingsPanel(drawer.hidden),'Display settings and saved views'));
    line.setAttribute('aria-label','Perpetuals command');line.autocomplete='off';line.spellcheck=false;line.maxLength=120;
    suggestions.id='pp-options';line.setAttribute('list',suggestions.id);
    const go=el('button','pp-go','GO');go.type='submit';
    command.append(current,line,suggestions,go);bar.append(command,message,clock);
    const keys=[...Object.keys(titles),...F.sectors,'LAYOUT','PDF',...Object.keys(presets).map(n=>'VIEW '+n.toUpperCase())];
    let cursor=0;
    line.oninput=()=>{
      const term=line.value.trim().toUpperCase();
      if(!term||/0X/.test(term)){suggestions.replaceChildren();return;}
      const choices=[...keys.filter(k=>k.startsWith(term)),...feed.markets().filter(q=>[q.coin,F.label(q.coin)].some(n=>n.toUpperCase().startsWith(term))).map(q=>q.coin)];
      suggestions.replaceChildren(...choices.slice(0,12).map(k=>new Option(titles[k]||F.label(k),k)));
    };
    command.onsubmit=e=>{
      e.preventDefault();const text=line.value.trim();line.value='';
      if(text&&!/0x/i.test(text)){typed.push(text);if(typed.length>40)typed.shift();}
      cursor=typed.length;suggestions.replaceChildren();run(text);
    };
    function keyboard(e){
      if(document.querySelector('dialog[open]')||!alive()||e.isComposing||e.metaKey||e.ctrlKey||e.defaultPrevented)return;
      const key=e.key, typedIn=/INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
      if(typedIn&&e.target!==line&&key!=='Escape')return;
      // WebKit can consume Return when a datalist suggestion exactly matches
      // the command. Use the same form path as GO and suppress a second submit.
      if(key==='Enter'&&e.target===line&&!e.altKey){
        e.preventDefault();e.stopImmediatePropagation();
        if(!e.repeat)command.requestSubmit(go);
        return;
      }
      if(key==='Escape'){
        if(line.value)line.value='';else if(!drawer.hidden)settingsPanel(false);else if(max>=0)expand(max);else return;
      }else if(e.altKey&&/^[1-6]$/.test(key)){
        const i=+key-1;if(i<count())i===view.active?expand(i):select(i,true);
      }else if(e.altKey&&key.toLowerCase()==='b')back();
      else if(['ArrowUp','ArrowDown'].includes(key)&&(e.altKey||e.target===line)){
        const d=key==='ArrowUp'?-1:1;
        if(e.altKey){const l=list();if(l.length)pick(l[(l.indexOf(active().coin)+d+l.length)%l.length]);}
        else{cursor=Math.max(0,Math.min(typed.length,cursor+d));line.value=typed[cursor]||'';}
      }else if(key==='Tab'&&!e.shiftKey&&e.target===line&&line.value&&suggestions.firstChild&&line.value.trim()!==suggestions.firstChild.value){
        line.value=suggestions.firstChild.value+' ';
      }else if(key==='F1')run('HELP');
      else if(['F2','F3','F4','F6','F7','F8','F9'].includes(key))run(F.sectors[['F2','F3','F4','F6','F7','F8','F9'].indexOf(key)]);
      else if(!typedIn&&key==='/')line.focus();
      else return;
      e.preventDefault();e.stopImmediatePropagation();
    }
    foot.append(status,tape,el('span','pp-source','Hyperliquid · Perpetuals only'));
    root.append(ribbon,bar,warning,grid,foot,drawer);host.append(root);style();redraw();
    document.addEventListener('keydown',keyboard,true);
    function stop(){
      if(stopped)return;stopped=true;clearInterval(timer);observer.disconnect();save();
      document.removeEventListener('keydown',keyboard,true);
      for(const i of [...mounts.keys()])unload(i);
      feed.close();audio?.close().catch(()=>{});
    }
    const observer=new MutationObserver(()=>{if(!alive()||!root.isConnected)stop();});observer.observe(host,{childList:true});
    function paint(){
      if(!alive()||!root.isConnected)return stop();
      const rows=feed.markets(),now=Date.now();
      const statusText=feed.status();
      clock.textContent=new Date().toISOString().slice(11,19)+' UTC';
      status.dataset.live=String(statusText==='Streaming');
      status.textContent=(statusText==='Connecting'&&now-began>15000?'Unavailable • retrying':statusText)+' · '+rows.length+' contracts'+(feed.updated&&statusText!=='Streaming'?' · '+Math.floor((now-feed.updated)/1000)+'s ago':'');
      if(first&&rows.length){
        first=false;
        // Shared links may select instruments or pages. Never execute local writes from a URL.
        if(typeof arg==='string'&&arg.length<120&&!/0x|^(W\s+|ALRT\s+|BACK\b|CANCEL\b)/i.test(arg.trim()))run(arg);
      }
      checkAlerts();
      if(now-lastMessage>9000)message.title=message.textContent=rows.length?rows.filter(q=>q.change>0).length+' up  /  '+rows.filter(q=>q.change<0).length+' down  ·  24h':'';
      for(const m of mounts.values()){
        m.sync();
        for(const f of m.ticks)try{f();}catch(e){T.report('perps-tick',e);}
      }
      if(rows.length){
        const sorted=rows.slice(0,20),idx=Math.floor(now/8000)%sorted.length;
        if(tape.contains(document.activeElement)||tape.matches(':hover'))return;
        tape.replaceChildren(...sorted.map((_,i)=>{
          const q=sorted[(idx+i)%sorted.length];
          return button(F.label(q.coin)+' '+q.price.toLocaleString('en-US',{maximumSignificantDigits:6})+' '+(Number.isFinite(q.change)?(q.change>0?'+':'')+q.change.toFixed(2)+'%':'—'),()=>pick(q.coin),q.coin,q.change>0?'pp-up':q.change<0?'pp-down':'');
        }));
      }
    }
    const began=Date.now();paint();timer=setInterval(paint,1000);
  }
  T.PAGE_NAMES.push('PERPS');
  PG.add('perps','Perpetuals',page);
});
