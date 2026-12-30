/* Add local source controls to NEWS without changing the article reader, feeds
 * or publisher attribution. Alert audio is explicitly opt-in for this visit. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const {el,btn}=T;
  const names = [
    ['BTC','Bitcoin'],['ETH','Ethereum|Ether'],['XRP','Ripple'],['SOL','Solana'],['DOGE','Dogecoin'],
    ['ADA','Cardano'],['AVAX','Avalanche'],['LINK','Chainlink'],['BNB','Binance Coin'],['USDT','Tether'],
    ['AAPL','Apple'],['AMZN','Amazon'],['GOOGL','Alphabet|Google'],['MSFT','Microsoft'],['TSLA','Tesla'],
    ['NVDA','Nvidia'],['META','Meta Platforms'],['AMD','Advanced Micro Devices'],['MSTR','MicroStrategy'],
    ['COIN','Coinbase'],['SPX','S&P 500'],['NDX','Nasdaq 100'],['XAU','Gold'],['WTI','West Texas Intermediate']
  ].map(([symbol,name])=>[symbol,new RegExp('\\b(?:'+name+')\\b','i'),new RegExp('\\b'+symbol+'\\b')]);
  const key = h => h.id || h.url || h.source+'|'+h.title;
  function tags(title) { return names.filter(([,name,ticker])=>name.test(title)||ticker.test(title)).map(([code])=>code); }
  function rank(items,now){
    const counts=new Map(), seen=new Set();
    for(const h of items){
      const age=now-Date.parse(h.publishedAt);
      if(!(age>=0 && age<86400000) || seen.has(key(h))) continue;
      seen.add(key(h));
      for(const s of tags(h.title)) counts.set(s,(counts.get(s)||0)+1);
    }
    return [...counts].sort(([a,x],[b,y])=>y-x||a.localeCompare(b));
  }
  function mentions(title,symbol) {
    return tags(title).includes(symbol) || title.split(/[^A-Za-z0-9.]+/).some(s=>s.replace(/[.]+$/,'')===symbol);
  }
  const crypto = new Set(['BTC','ETH','XRP','SOL','DOGE','ADA','AVAX','LINK','BNB','USDT']);
  const tickers = {SPX:'^GSPC',NDX:'^NDX',XAU:'GC=F',WTI:'CL=F'};
  function annotate(list,items) {
    const now=Date.now(), labels=new Map();
    [...list.querySelectorAll('.fx-hrow small')].forEach((source,i)=>{
      for(const name of tags(items[i].title).slice(0,3)){
        if(!labels.has(name)){
          const ticker=crypto.has(name)?name+'-USD':tickers[name]||name;
          const q=T.quoteFor(ticker), age=now-Date.parse(q?.asOf);
          const label=el('span','cm-symbol',name);
          if(Number.isFinite(q?.changePercent)&&age>=0&&age<86400000&&q.source){
            const stamp=new Date(q.asOf).toISOString().slice(11,16);
            const move=el('span',T.tone(q.changePercent),' '+T.signed(q.changePercent,2,'%'));
            label.append(move,' · '+stamp+' UTC');
            label.title=ticker+' · '+q.source+' · '+new Date(q.asOf).toUTCString();
          }
          labels.set(name,label);
        }
        source.append(labels.get(name).cloneNode(true));
      }
    });
  }
  T.newsMentions={rank,tags,mentions};
  T.filterNews = (host,list,search,alive,refresh) => {
    const wrap=el('div','cm-news'),aside=el('div','cm-side'),bar=el('div','pd-bar cm-news-controls');
    const state=PG.pageState('news')||{}, muted=state.muted ||= new Set();
    const sound=btn('Sound off','fx-chip',toggle);
    search.placeholder='Filter headlines…';
    search.title='Type to filter this feed. Press Enter to search across desks.';
    search.setAttribute('aria-label','Search headlines');
    let localQuery='';
    let emptyText,items=[],prev=new Set(),topic='',category,ctx,enabled=false;
    function close(){ enabled=false; ctx?.close().catch(()=>{}); ctx=null; sound.textContent='Sound off'; sound.setAttribute('aria-pressed','false'); }
    function beep(){
      if(!ctx || !enabled || document.hidden) return;
      const osc=ctx.createOscillator(), gain=ctx.createGain(), t=ctx.currentTime;
      osc.frequency.value=740; gain.gain.setValueAtTime(.035,t); gain.gain.exponentialRampToValueAtTime(.0001,t+.12);
      osc.connect(gain).connect(ctx.destination); osc.start(t); osc.stop(t+.13);
    }
    async function toggle(){
      if(ctx) return close();
      try {
        ctx=new (window.AudioContext||window.webkitAudioContext)(); await ctx.resume();
        if(!ctx||!alive()) return close();
        enabled=true; sound.textContent='Sound on'; sound.setAttribute('aria-pressed','true'); beep();
      } catch { close(); T.say('Audio unavailable in this browser.'); }
    }
    sound.setAttribute('aria-pressed','false');
    const info=el('small',''), unmute=btn('Unmute all','fx-chip',()=>{muted.clear();draw();});
    const clear=btn('Clear filter','fx-chip',()=>{topic='';search.value=localQuery='';draw();});
    const focus=T.S.sym?.symbol;
    if(focus) bar.append(btn('This ticker · '+T.shortOf(focus),'fx-chip',()=>{
      topic=T.shortOf(focus); search.value=localQuery=''; draw();
    }));
    bar.append(clear,sound,unmute,btn('Refresh','fx-chip',()=>refresh()),info);
    wrap.append(list,aside); host.append(bar,wrap);
    search.oninput=()=>{topic='';localQuery=search.value;draw();};
    function visible(){
      const q=localQuery.trim().toLowerCase();
      return items.filter(h=>!muted.has(h.source)&&(!topic||mentions(h.title,topic))&&
        (!q||h.title.toLowerCase().includes(q)||tags(h.title).some(t=>t.toLowerCase()===q)));
    }
    function draw(){
      if(!alive()) return;
      const shown=visible(), sources=new Map();
      items.forEach(h=>sources.set(h.source,(sources.get(h.source)||0)+1));
      info.textContent=shown.length+' of '+items.length+' · checks every minute';
      unmute.hidden=!muted.size; clear.hidden=!topic&&!localQuery;
      clear.textContent=topic?'Clear '+topic:'Clear filter';
      const focused=aside.contains(document.activeElement)?document.activeElement.dataset.key:null;
      aside.replaceChildren();list.replaceChildren();
      PG.newsList(list,shown,!items.length?emptyText:'No matching headlines. Clear the filter or unmute a source.');
      annotate(list,shown);
      if(list.querySelector('.cm-symbol[title]')) list.append(PG.sourceNote('Market changes use the latest available Terminal quotes and may be delayed. Times are UTC. Select a headline to read it inside FYNX.'));
      const counts=rank(items.filter(h=>!muted.has(h.source)),Date.now());
      const button=(label,n,selected,fn,title)=>{
        const b=btn('','cm-row',fn,title); b.dataset.key=title;
        b.setAttribute('aria-pressed',String(selected));b.append(el('span','',label),el('b','',n));aside.append(b);
      };
      if(counts.length){
        aside.append(el('h3','','Most mentioned · 24h'));
        for(const [name,n] of counts.slice(0,10)) button(name,n,name===topic,()=>{topic=topic===name?'':name;search.value=localQuery='';draw();},'Filter mentions of '+name);
        aside.append(el('small','','Tracked names and tickers in this feed. Each headline counts once per symbol.'));
      }
      aside.append(el('h3','','Sources · select to mute'));
      for (const [source,n] of [...sources].sort((a,b)=>b[1]-a[1])) button(source||'Unspecified',muted.has(source)?'Muted':n,muted.has(source),()=>{
        if(muted.has(source)) muted.delete(source);else muted.add(source); draw();
      },'Mute '+source);
      if(focused) [...aside.querySelectorAll('button')].find(b=>b.dataset.key===focused)?.focus({preventScroll:true});
    }
    const timer=setInterval(()=>{if(!document.hidden&&alive())refresh();},60000);
    const observer=new MutationObserver(()=>{if(!wrap.isConnected){clearInterval(timer);close();observer.disconnect();}});
    observer.observe(host,{childList:true});
    return (incoming,id,message)=>{
      emptyText=message;
      const changed=id!==category;
      if(changed && category!==undefined) {topic='';localQuery='';if(!id.startsWith('search|'))search.value='';}
      items=incoming.filter(h=>typeof h?.title==='string'&&h.title.trim());
      if(!changed&&prev.size&&visible().some(h=>!prev.has(key(h))&&Date.now()-Date.parse(h.publishedAt)<120000&&Date.parse(h.publishedAt)<=Date.now())) beep();
      prev=new Set(items.map(key));category=id;draw();
    };
  };
});
