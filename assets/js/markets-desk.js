/* The limited Terminal desk is packaged independently from Professional. */
window.FynxMarketsDesk=function(uid){
  'use strict';
  const api=window.FynxTerminalData, key='fynx.markets.pins.'+uid;
  const node=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text||'';if(cls)n.className=cls;return n;};
  const desk=node('main',null,'ftg-access plus-desk');
  desk.innerHTML='<header><a href="/home"><b>FYNX</b> TERMINAL</a><a href="/pro#plans">Plus · My plan</a></header>'+
    '<div class="plus-inner"><div class="plus-heading"><div><small>PLUS / MARKETS</small><h1>Market monitor</h1></div><button class="refresh">Refresh</button></div>'+
    '<nav><a href="/intelligence/">Intelligence</a><a href="/pro?tool=portfolio#workbench">Stress test</a><a href="/pro?tool=watchlist#workbench">Research notes</a></nav>'+
    '<div class="plus-panels"><section><div class="plus-heading"><h2>Watchlist</h2><label>Sort by <select><option value="pins">Pinned first</option><option value="gain">Top gainers</option><option value="loss">Top losers</option></select></label></div><p class="notice" role="status"></p><div class="quotes"></div><p>Stars are saved in this browser for this account. Quotes can be delayed and use different comparison periods.</p></section>'+
    '<section><h2>SPY · S&amp;P 500 ETF</h2><div class="ranges"></div><div class="chart" aria-live="polite"></div>'+
    '<aside><small>PROFESSIONAL · LOCKED</small><h2>Test a strategy</h2><p>Open the full Terminal to backtest rules, model portfolio risk and work with the Quant and AI labs.</p><a href="/pro?plan=pro#plans">Compare Professional · $20.99 / month →</a></aside></section></div></div>';
  document.body.append(desk);
  const $=s=>desk.querySelector(s);
  let pins=new Set(),snapshot,history,range=21;
  try{pins=new Set(JSON.parse(localStorage.getItem(key)||'[]'));}catch{}
  const pct=v=>Number.isFinite(v)?(v>0?'+':'')+v.toFixed(2)+'%':'—';
  function quotes(){
    const data=snapshot?.quotes||{},mode=$('select').value;
    const rows=[...api.instruments].sort((a,b)=>{
      if(mode==='pins')return Number(pins.has(b.symbol))-Number(pins.has(a.symbol));
      const x=data[a.symbol]?.changePercent,y=data[b.symbol]?.changePercent;
      return Number.isFinite(x)?Number.isFinite(y)?(mode==='gain'?y-x:x-y):-1:Number.isFinite(y)?1:0;
    });
    $('.quotes').replaceChildren(...rows.map(({symbol,shortName,name})=>{
      const q=data[symbol],row=node('div',null,'plus-quote'),pin=node('button',pins.has(symbol)?'★':'☆');
      pin.setAttribute('aria-label','Pin '+name);pin.setAttribute('aria-pressed',String(pins.has(symbol)));pin.dataset.sym=symbol;
      pin.onclick=()=>{if(!pins.delete(symbol))pins.add(symbol);try{localStorage.setItem(key,JSON.stringify([...pins]));}catch{}quotes();$('.quotes [data-sym="'+symbol+'"]').focus();};
      const title=node('b',shortName);title.append(node('small',name));
      row.append(pin,title,node('span',q?q.price.toLocaleString(undefined,{maximumFractionDigits:5}):'—'),node('b',pct(q?.changePercent),q?.changePercent>0?'gain':q?.changePercent<0?'loss':''));
      const label=node('small',q?new Date(q.asOf).toLocaleString()+' · '+q.basis+' · ':'Quote unavailable');
      if(q){const a=node('a',q.source);a.href=q.sourceURL;label.append(a);}
      row.append(label);return row;
    }));
  }
  function chart(){
    const host=$('.chart'),bars=history?.bars?.slice(-range)||[];
    $('.ranges').replaceChildren(...[5,21,63,252].map(n=>{
      const b=node('button',n+'D');b.disabled=!history?.bars||history.bars.length<n;
      b.setAttribute('aria-pressed',String(n===range));b.onclick=()=>{range=n;chart();$('.ranges [aria-pressed=true]').focus();};return b;
    }));
    if(bars.length<2){host.textContent='Daily history unavailable. Try refreshing.';return;}
    const prices=bars.map(b=>b.close),min=Math.min(...prices),max=Math.max(...prices);
    const change=(prices.at(-1)/prices[0]-1)*100;
    const line=prices.map((p,i)=>(i*490/(prices.length-1)+5)+','+(175-165*(p-min)/(max-min||1))).join(' ');
    const visual=node('div');visual.innerHTML='<svg viewBox="0 0 500 185" aria-hidden="true"><path d="M0 45H500M0 90H500M0 135H500M0 180H500" stroke="currentColor" opacity=".15"/><polyline fill="none" stroke="currentColor" stroke-width="2.5" points="'+line+'"/></svg>';
    const source=node('a',history.source);source.href=history.sourceURL;
    host.replaceChildren(node('h2','$'+prices.at(-1).toFixed(2)+'  '+pct(change),change<0?'loss':'gain'),visual,node('p',bars[0].date+' – '+bars.at(-1).date+' · Adjusted daily closes · USD'),source);
  }
  async function refresh(){
    $('.refresh').disabled=true;$('.notice').textContent='Checking sources…';
    try{
      const results=await Promise.allSettled([api.loadQuotes({force:true}),api.loadHistory({force:true})]);
      snapshot=results[0].value;history=results[1].value;
      $('.notice').textContent=snapshot?.message||'No verified prices available. Refresh to try again.';
      quotes();chart();
    }finally{$('.refresh').disabled=false;}
  }
  $('select').onchange=quotes;$('.refresh').onclick=refresh;refresh();
};
