/* The limited Terminal desk is packaged independently from Professional. */
window.FynxMarketsDesk=function(uid){
  'use strict';
  const api=window.FynxTerminalData, key='fynx.markets.pins.'+uid;
  const node=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text||'';if(cls)n.className=cls;return n;};
  const desk=node('main',null,'ftg-access plus-desk');
  desk.innerHTML=`
    <header><a class="ftg-brand" href="/home"><img src="/apple-touch-icon.png" width="28" height="28" alt=""><b>FYNX</b> Terminal</a>
      <a href="/pro#plans">Plus · My plan <span aria-hidden="true">→</span></a></header>
    <div class="plus-inner">
      <div class="plus-heading"><div><small>Plus / Markets</small><h1>Market monitor</h1></div>
        <nav aria-label="Market tools"><a href="/intelligence/">Intelligence</a><a href="/pro?tool=portfolio#workbench">Stress test</a><a href="/pro?tool=watchlist#workbench">Research notes</a></nav>
      </div>
      <div class="plus-line"><span class="notice" role="status"></span><button class="refresh" type="button"><span aria-hidden="true">↻</span> Refresh</button></div>
      <div class="plus-board">
        <section><div class="plus-line"><h2>Watchlist</h2>
          <select aria-label="Sort watchlist"><option value="pins">Pinned first</option><option value="gain">Top gainers</option><option value="loss">Top losers</option></select></div>
          <div class="quotes"></div></section>
        <section class="plus-chart"><div class="plus-line"><h2>SPY <span>/ S&amp;P 500 ETF</span></h2><div class="ranges" role="group" aria-label="Trading days"></div></div>
          <div class="plus-plot"></div></section>
        <section class="plus-moves"><div class="plus-line"><h2>Market moves</h2><span>Change %</span></div><div class="plus-bars"></div></section>
      </div>
      <details><summary>Sources &amp; quote times</summary><p>Indicative prices may be delayed. Each move uses the comparison period shown below. Pins are saved in this browser for your account.</p>
        <div class="plus-sources"></div></details>
      <aside><div><small>Professional</small><h2>Take your strategy further</h2><p>Backtest trading rules, model portfolio risk and explore the Quant and AI labs.</p></div>
        <a href="/pro?plan=pro#plans">Compare Professional · $20.99 / month →</a></aside>
    </div>`;
  document.body.append(desk);
  const $=s=>desk.querySelector(s);
  let pins=new Set(),snapshot,history,range=63;
  try{pins=new Set(JSON.parse(localStorage.getItem(key)||'[]'));}catch{}
  const pct=v=>Number.isFinite(v)?(v>0?'+':'')+v.toFixed(2)+'%':'—';
  const tone=v=>v>0?'plus-up':v<0?'plus-down':'';
  const sourceLink=q=>{
    if(!/^https:\/\//i.test(q.sourceURL))return node('span',q.source);
    const a=node('a',q.source);a.href=q.sourceURL;a.target='_blank';a.rel='noopener noreferrer';return a;
  };
  function quotes(){
    const data=snapshot?.quotes||{},mode=$('select').value;
    const order=(a,b)=>{
      const x=data[a.symbol]?.changePercent,y=data[b.symbol]?.changePercent;
      return Number.isFinite(x)?Number.isFinite(y)?(mode==='loss'?x-y:y-x):-1:Number.isFinite(y)?1:0;
    };
    const rows=[...api.instruments].sort(mode==='pins'?(a,b)=>Number(pins.has(b.symbol))-Number(pins.has(a.symbol)):order);
    $('.plus-sources').replaceChildren();
    $('.quotes').replaceChildren(...rows.map(({symbol,shortName,name,group})=>{
      const q=data[symbol],row=node('div',null,'plus-quote'),pin=node('button',pins.has(symbol)?'★':'☆');
      pin.setAttribute('aria-label','Pin '+name);pin.setAttribute('aria-pressed',String(pins.has(symbol)));pin.dataset.sym=symbol;
      pin.onclick=()=>{if(!pins.delete(symbol))pins.add(symbol);try{localStorage.setItem(key,JSON.stringify([...pins]));}catch{}quotes();$('.quotes [data-sym="'+symbol+'"]').focus();};
      const digits=group==='FX'?(symbol==='JPY=X'?3:5):2;
      const price=q?q.price.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits}):'—';
      const basis=q?q.basis+' · '+new Date(q.asOf).toLocaleString():'Unavailable';
      row.title=name+' · '+basis+(q?' · '+q.source:'');
      row.append(pin,node('b',shortName),node('span',price),node('span',pct(q?.changePercent),tone(q?.changePercent)));
      const info=node('div');info.append(node('b',shortName+' · '+name),node('span',basis));
      if(q)info.append(sourceLink(q));
      $('.plus-sources').append(info);
      return row;
    }));
    const peak=Math.max(.01,...rows.map(i=>Math.abs(data[i.symbol]?.changePercent||0)));
    $('.plus-bars').replaceChildren(...[...rows].sort(order).map(({symbol,shortName})=>{
      const change=data[symbol]?.changePercent,row=node('div',null,'plus-move'),track=node('i',null,tone(change));
      track.style.setProperty('--extent',50*Math.abs(change||0)/peak+'%');
      row.append(node('b',shortName),track,node('span',pct(change),tone(change)));return row;
    }));
  }
  function chart(){
    const host=$('.plus-plot'),bars=history?.bars?.slice(-range)||[];
    $('.ranges').replaceChildren(...[5,21,63,252].map(n=>{
      const b=node('button',n+'D');b.disabled=!history?.bars||history.bars.length<n;
      b.setAttribute('aria-pressed',String(n===range));b.onclick=()=>{range=n;chart();$('.ranges [aria-pressed=true]').focus();};return b;
    }));
    if(bars.length<2){host.textContent='Daily history unavailable. Try refreshing.';return;}
    const last=bars.at(-1),change=(last.close/bars[0].close-1)*100;
    const label=node('div',null,'plus-close'),detail=node('div',null,'plus-detail'),plot=node('div',null,'plus-candles');
    label.append(node('strong','$'+last.close.toFixed(2)),node('b',pct(change),tone(change)),node('span','over '+bars.length+' closes'));
    const foot=node('div',null,'plus-credit');
    foot.append(node('span',(history.stale?'Saved · ':'')+'Adjusted daily prices · USD'),sourceLink(history));
    host.replaceChildren(label,detail,plot,foot);
    const lo=Math.min(...bars.map(b=>b.low)),hi=Math.max(...bars.map(b=>b.high));
    const pad=(hi-lo||1)*.06,min=lo-pad,max=hi+pad;
    const width=Math.max(180,plot.clientWidth-52),height=plot.clientHeight-24,step=width/bars.length;
    const x=i=>(i+.5)*step,y=p=>height*(max-p)/(max-min);
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('width','100%');svg.setAttribute('height','100%');svg.setAttribute('aria-hidden','true');
    const draw=(tag,attrs,text)=>{
      const el=document.createElementNS(svg.namespaceURI,tag);
      for(const k in attrs)el.setAttribute(k,attrs[k]);
      if(text)el.textContent=text;
      svg.append(el);return el;
    };
    for(let i=0;i<5;i++){
      const top=i*height/4;
      draw('path',{d:'M0 '+top+'H'+width,class:'plus-grid'});
      draw('text',{x:width+6,y:Math.max(11,top+4)},(max-i*(max-min)/4).toFixed(2));
    }
    const ticks=Math.min(bars.length,width>430?5:3);
    for(let i=0;i<ticks;i++){
      const n=Math.round(i*(bars.length-1)/(ticks-1));
      draw('path',{d:'M'+x(n)+' 0V'+height,class:'plus-grid'});
      draw('text',{x:x(n),y:height+19,'text-anchor':i===0?'start':i===ticks-1?'end':'middle'},bars[n].date.slice(5));
    }
    bars.forEach((b,i)=>{
      const w=Math.max(1,Math.min(step*.66,19)),cls=b.close>=b.open?'plus-up':'plus-down';
      draw('path',{d:'M'+x(i)+' '+y(b.low)+'V'+y(b.high),class:cls,stroke:'currentColor'});
      draw('rect',{x:x(i)-w/2,y:y(Math.max(b.open,b.close)),width:w,height:Math.max(1,Math.abs(y(b.open)-y(b.close))),class:cls,fill:'currentColor'});
    });
    const cursor=draw('path',{class:'plus-cursor'});
    plot.append(svg);plot.tabIndex=0;plot.setAttribute('role','slider');
    plot.setAttribute('aria-label','SPY daily prices');plot.setAttribute('aria-valuemin','1');plot.setAttribute('aria-valuemax',bars.length);
    let index=bars.length-1;
    function inspect(n,active=true){
      index=Math.max(0,Math.min(bars.length-1,n));
      const b=bars[index];
      detail.textContent=b.date+'   '+['open','high','low','close'].map(k=>k[0].toUpperCase()+' '+b[k].toFixed(2)).join('  ');
      cursor.setAttribute('d',active?'M'+x(index)+' 0V'+height+' M0 '+y(b.close)+'H'+width:'');
      plot.setAttribute('aria-valuenow',index+1);plot.setAttribute('aria-valuetext',detail.textContent);
    }
    plot.onpointermove=e=>inspect(Math.floor((e.clientX-plot.getBoundingClientRect().left)/step));
    plot.onpointerdown=plot.onpointermove;
    plot.onpointerleave=plot.onblur=()=>inspect(bars.length-1,false);
    plot.onkeydown=e=>{
      const n={ArrowLeft:index-1,ArrowDown:index-1,ArrowRight:index+1,ArrowUp:index+1,Home:0,End:bars.length-1}[e.key];
      if(Number.isInteger(n)){e.preventDefault();inspect(n);}
    };
    inspect(index,false);
  }
  const refreshButton=$('.refresh');
  async function refresh(){
    // A natively disabled button loses focus. Keep it reachable and guard activation.
    if(refreshButton.getAttribute('aria-disabled')==='true')return;
    refreshButton.setAttribute('aria-disabled','true');$('.notice').textContent='Checking sources…';
    try{
      const results=await Promise.allSettled([api.loadQuotes({force:true}),api.loadHistory({force:true})]);
      snapshot=results[0].value;history=results[1].value;
      $('.notice').textContent=snapshot?.stale||snapshot?.partial||!Object.keys(snapshot?.quotes||{}).length?
        snapshot?.message||'No verified prices available. Refresh to try again.':
        'Indicative quotes · '+new Date(snapshot.fetchedAt).toLocaleTimeString()+' · Crypto 24h, others vs. previous session';
      quotes();chart();
    }finally{refreshButton.removeAttribute('aria-disabled');}
  }
  let size=0;
  new ResizeObserver(([entry])=>{
    if(size!==entry.contentRect.width){size=entry.contentRect.width;if(history)chart();}
  }).observe($('.plus-chart'));
  $('select').onchange=quotes;refreshButton.onclick=refresh;refresh();
};
