/* Crypto views share the Terminal's price history, chart engine and Kraken feed. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const K = T.ProDesk;
  if (!PG || !K) return;
  const {el,btn,finite,QuantLab:{kpis},StrategyLab:SL} = T;
  const {card,note,chartBox,lineChart} = T.QuantResearch.ui;
  const {UP,DOWN,AMBER,px,num,pct,spct} = K;
  const decimal = (v,d=2) => finite(v) ? v.toFixed(d) : '—';
  const price = v => finite(v) && Math.abs(v) < 1 ? '$'+v.toPrecision(5) : px(v);
  const day = 86400000;
  const markets = [
    ['BTC-USD','BTC',AMBER],['ETH-USD','ETH','#69b0fa'],['DX-Y.NYB','DXY',UP],
    ['^TNX','US 10Y','#ed7eba'],['^GSPC','S&P 500','#c4a7ff']
  ];
  // Align levels before differencing. A Friday to Monday move uses the
  // same endpoints for Bitcoin and the index, even though Bitcoin never closes.
  function changes(left,right,yieldSeries) {
    const points = [...left].filter(([d])=>right.has(d)).sort(([a],[b])=>a.localeCompare(b));
    return points.slice(1).map(([d,x],i) => {
      const [prev,p] = points[i], y = right.get(d), q = right.get(prev);
      return [d,x/p-1,yieldSeries ? y-q : y/q-1];
    });
  }
  function corr(points,n,end=points.length) {
    if (end<n || n<2 || end>points.length) return null;
    let a=0,b=0,aa=0,bb=0,ab=0;
    for(let i=0;i<n;i++){
      const [,x,y] = points[end-n+i], dx=x-a,dy=y-b;
      a+=dx/(i+1); b+=dy/(i+1);
      aa+=dx*(x-a); bb+=dy*(y-b); ab+=dx*(y-b);
    }
    return aa>0 && bb>0 ? Math.max(-1,Math.min(1,ab/Math.sqrt(aa*bb))) : null;
  }
  async function macro(host,arg,alive) {
    const w=K.page(host,'CRYP','Crypto and macro','BTC and ETH against the dollar, Treasury yields and US equities');
    const bar=el('div','pd-bar'), output=el('div','cm-body'), status=K.status(w,'Reading daily history from the FYNX market service…');
    w.append(bar,output);
    const today=new Date().toISOString().slice(0,10);
    const data=await T.QuantLab.loadCloses(markets.map(m=>m[0]),'5y');
    if(!alive()) return;
    const series=markets.map(([id,name,color]) => {
      const map=new Map([...(data.series.get(id)||[])].filter(([d])=>d<today).sort(([a],[b])=>a.localeCompare(b)));
      return {id,name,color,map,pts:[...map]};
    });
    const missing=series.filter(s=>!s.map.size).map(s=>s.name);
    status.textContent='Yahoo Finance via FYNX · daily observations before '+today+' UTC · cached up to 1 hour'+(missing.length?' · unavailable: '+missing.join(', '):'');
    if (missing.length) bar.append(btn('Retry missing series','fx-ql-btn',()=>PG.rerender()));
    if(missing.length===series.length) return;
    const pairs=[];
    for(const a of series.slice(0,2)) for(const b of series.slice(1)) {
      if(a===b) continue;
      const rows=changes(a.map,b.map,b.id==='^TNX');
      pairs.push({a,b,rows,name:a.name+' / '+b.name,values:[30,90,250].map(n=>corr(rows,n))});
    }
    let span=365, scale='range', base='BTC';
    const off=new Set();
    bar.append(K.select('Period',[[90,'3 months'],[180,'6 months'],[365,'1 year'],[730,'2 years']],span,v=>{span=+v; draw();}),
      K.select('Overlay',[['range','Own range'],['return','Change %']],scale,v=>{scale=v;draw();}),
      K.select('Rolling base',[['BTC','BTC'],['ETH','ETH']],base,v=>{base=v;draw();}),
      K.csvBtn('fynx-crypto-correlations.csv',()=>[['Pair','Through','30 intervals','90 intervals','250 intervals'],...pairs.map(p=>[p.name,p.rows.at(-1)?.[0],...p.values])]));
    const toggles=el('div','pg-tabs cm-toggles'); w.insertBefore(toggles,output);
    for (const s of series) {
      const b=btn(s.name,'',()=>{if(off.has(s)) off.delete(s); else off.add(s); b.setAttribute('aria-pressed',String(!off.has(s))); draw();});
      b.disabled=!s.map.size; b.style.setProperty('--series',s.color); b.setAttribute('aria-pressed',String(!b.disabled)); toggles.append(b);
    }
    function draw(){
      output.replaceChildren();
      const overlay=[], indicators=[], start=new Date(Date.parse(today)-day*span).toISOString().slice(0,10);
      for (const s of series) {
        const pts=s.pts.filter(p=>p[0]>=start);
        const values=pts.map(p=>p[1]), low=Math.min(...values), high=Math.max(...values), last=values.at(-1), delta=last/values[0]-1;
        indicators.push([s.name,finite(last)?(s.id==='^TNX'?decimal(last,3)+'%':numPrice(last)):'—',pts.length>1?(s.id==='^TNX'?decimal((last-values[0])*100,1)+' bp':spct(delta))+' · '+pts.at(-1)[0]:'No comparison',K.tint(delta)]);
        if(off.has(s)||pts.length<2) continue;
        overlay.push({...s,pts:pts.map(([d,v])=>[d,scale==='return'? v/values[0]-1 : high===low?0.5:(v-low)/(high-low)])});
      }
      function numPrice(x){return x.toLocaleString('en-US',{maximumFractionDigits:2});}
      kpis(output,indicators);
      const grid=el('div','cm-grid'), side=el('div','cm-body');
      const rows=pairs.map(p=>[p.name,...p.values.map(v=>({t:decimal(v),c:K.tint(v)})),p.rows.at(-1)?.[0]||'—']);
      const table=K.table(['Pair','30','90','250','Through'],rows,{stick:true,caption:'Pearson correlations on matched intervals'});
      pairs.forEach((p,i)=>p.values.forEach((v,j)=>{if(finite(v))table.querySelectorAll('tbody tr')[i].cells[j+1].style.backgroundColor=T.heatColor(v,Math.abs(v)*.62);}));
      const rolling=pairs.filter(p=>p.a.name===base||p.b.name===base)
        .map(({a,b,rows})=>({b:a.name===base?b:a,rows})).filter(({b})=>!off.has(b)).map(({b,rows})=>({name:b.name,color:b.color,
        pts:rows.map(([d],i)=>[d,corr(rows,60,i+1)]).filter(([d,v])=>d>=start&&finite(v))}));
      const graph=(list,fmt,height,aria)=>K.timeChart({series:list,fmt,height,aria,zero:true});
      grid.append(card('OVERLAY · '+start+' ONWARD',graph(overlay,v=>pct(v,0),394,'Crypto and macro overlay'),
        note(scale==='range'?'Each series spans its own low to high. A flat series sits at 50%.':'Percent change from each first observation, including relative change in the yield.')),side);
      side.append(card('CORRELATION · MATCHED INTERVALS',table),
        card(base+' · ROLLING 60 INTERVALS',K.legend(rolling),graph(rolling,x=>decimal(x),206,base+' rolling correlations')));
      output.append(grid,note('Pearson correlations use close-to-close returns on shared dates. The 10-year series uses the change in yield. The table uses all history regardless of chart period. A dash indicates insufficient overlap or no variation.'));
    }
    draw();
  }

  function indicators(rows) {
    if (rows.length<35) return null;
    const columns={};
    for(const k of ['o','h','l','c','v']) columns[k]=rows.map(r=>r[k]);
    const {c,v}=columns, last=c.at(-1), avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
    const slow=SL.emaArr(c,26), macd=SL.emaArr(c,12).map((x,i)=>x-slow[i]), signal=SL.emaArr(macd,9);
    const closes=c.slice(-20), mean=avg(closes), sd=Math.sqrt(avg(closes.map(x=>(x-mean)**2)));
    const sample=rows.slice(-20), sumV=sample.reduce((s,r)=>s+r.v,0), baseline=avg(v.slice(-21,-1));
    const vwap=sumV ? sample.reduce((s,r)=>s+r.v*r.vwap,0)/sumV : null;
    return {columns,rsi:SL.rsiArr(c,14).at(-1),hist:macd.at(-1)-signal.at(-1),atr:SL.atrArr(columns,14).at(-1)/last,
      width:4*sd/mean,vol:baseline?v.at(-1)/baseline:null,deviation:vwap?last/vwap-1:null,vwap};
  }
  function profile(rows, bins=32, lo=Math.min(...rows.map(r=>r.l)), hi=Math.max(...rows.map(r=>r.h))) {
    const step=(hi-lo)/bins;
    if (!(step>0)) return [];
    const volumes=Array(bins).fill(0);
    for(const r of rows) if(r.v>0) volumes[Math.max(0,Math.min(bins-1,Math.floor((r.vwap-lo)/step)))]+=r.v;
    return volumes.map((volume,i)=>({volume,price:lo+(i+.5)*step}));
  }
  function profilePlot(rows,coin,lo,hi) {
    const chart=el('div','cm-profile'), bins=profile(rows,32,lo,hi), peak=Math.max(...bins.map(b=>b.volume));
    if(!(peak>0)) return note('Volume by price unavailable.');
    for(const b of bins.reverse()) {
      const band=el('div'), bar=el('i'), hint=price(b.price)+' · '+num(b.volume)+' '+coin;
      band.title=hint; bar.style.width=100*b.volume/peak+'%'; band.append(bar);
      if(b.volume===peak) band.append(el('span','',price(b.price)));
      chart.append(band);
    }
    chart.setAttribute('role','img');chart.setAttribute('aria-label','Estimated volume profile. Peak '+price(bins.find(b=>b.volume===peak).price));
    return chart;
  }
  function derivative(host,coin) {
    const f=T.FlowTools, box=el('div'), stamp=note(''), id=f.perp(coin);
    host.append(card('KRAKEN PERPETUAL · '+id,box,stamp));
    let next=0;
    f.stream(box,f.unified,{channel:'ticker',asset_class:'derivatives',symbol:[id]},m=>{
      const tick=m.channel==='ticker'&&m.data?.[0];
      if(!tick||tick.symbol!==id||Date.now()<next) return;
      next=Date.now()+1000;
      const sample=f.fundingRow(tick,Date.now());
      const time=sample?.next;
      box.replaceChildren();
      kpis(box,[['MARK',price(tick.mark),'USD'],['PREMIUM',decimal(tick.premium,4),'vs index · %'],
        ['OPEN INTEREST',num(tick.open_interest),coin],['FUNDING',pct(sample?.rate,5),finite(time)?'Next '+new Date(time).toISOString().slice(11,16)+' UTC':'unavailable'],
        ['NEXT ESTIMATE',pct(sample&&tick.relative_funding_rate_prediction,5),'exchange estimate']]);
      stamp.textContent='Last exchange update '+(finite(Date.parse(tick.timestamp))?new Date(tick.timestamp).toISOString().slice(0,19).replace('T',' ')+' UTC':'unavailable');
    },text=>{stamp.textContent=text;if(!text.startsWith('Streaming'))box.replaceChildren();});
  }
  function studies(host,arg,alive) {
    const f=T.FlowTools, w=K.page(host,'PULSE','Crypto studies','Kraken USD spot · completed candles and perpetual contract data');
    let coin=String(arg||T.S.sym?.symbol||'BTC').toUpperCase().replace(/[-\/]?USD$/,'');
    if(!f.coins.includes(coin)) {
      if(arg) { w.append(note('No Kraken studies for '+coin+'.'),PG.go('Open Bitcoin','pulse','BTC')); return; }
      coin='BTC';
    }
    const bar=el('div','pd-bar'), spot=el('div','cm-body'), perps=el('div'), status=K.status(w,'');
    let minutes=60, style='line', revision=0;
    w.dataset.marketCoin=coin;
    const linked=page=>{
      const pair=T.OrderFlow?.pairFor(coin+'-USD');
      if(pair) T.OrderFlow.switchPair(pair);
      PG.open(page);
    };
    const hasBook=T.OrderFlow?.pairFor(coin+'-USD');
    bar.append(K.select('Pair',f.coins.map(c=>[c,c+'/USD']),coin,v=>PG.replaceTopArg(v)),
      K.select('Interval',[[1,'1m'],[5,'5m'],[15,'15m'],[60,'1h'],[240,'4h'],[1440,'1d'],[10080,'1w']],minutes,v=>{minutes=+v;load();}),
      K.select('View',[['line','Price + VWAP'],['candle','Candles']],style,v=>{style=v;load();}),
      btn('Refresh','fx-ql-btn',()=>load()),btn(hasBook?'Order flow':'Order flow · other pairs','fx-chip fx-chip-link',()=>linked('oflow')),
      btn(hasBook?'Depth':'Depth · other pairs','fx-chip fx-chip-link',()=>linked('dom')),PG.go('Chart wall','charts'),PG.go('Weather','world'));
    w.append(bar,spot,perps);
    derivative(perps,coin);
    f.positioning?.(w,coin);
    async function load() {
      const n=++revision;
      status.textContent='Reading closed '+coin+' candles…'; spot.replaceChildren();
      let rows;
      try { rows=await f.bars(coin,minutes); } catch(e) { T.report('pulse-spot',e); }
      if(!alive() || n!==revision) return;
      const m=rows&&indicators(rows);
      if(!m){status.textContent='Not enough recent Kraken data for these studies. Select another interval or refresh.';return;}
      const last=rows.at(-1), change=last.c/rows.at(-2).c-1;
      status.textContent=coin+' / USD · last closed bar through '+new Date(last.t+minutes*60000).toISOString().slice(0,16).replace('T',' ')+' UTC · refresh for a new sample';
      kpis(spot,[['CLOSE',price(last.c),spct(change)+' on bar',K.tint(change)],['RSI 14',decimal(m.rsi,1),'Wilder'],
        ['MACD HIST.',finite(m.hist)?m.hist.toPrecision(4):'—','12 / 26 / 9',K.tint(m.hist)],['ATR 14',pct(m.atr,2),'of close'],
        ['VOLUME',finite(m.vol)?decimal(m.vol,1)+'×':'—','vs prior 20'],['BAND WIDTH',pct(m.width,2),'20 bars · ±2σ'],
        ['VWAP GAP',spct(m.deviation,2),price(m.vwap)+' · 20 bars',K.tint(m.deviation)],['TRADES',num(last.n),num(last.v)+' '+coin]]);
      const sample=rows.slice(-120), xs=sample.map(r=>new Date(r.t).toISOString().slice(5,minutes>=1440?10:16).replace('T',' '));
      const plot=chartBox(270), pair=el('div','cm-profile-row'), B={...m.columns,day:rows.map((r,i)=>xs[i-(rows.length-sample.length)])};
      pair.classList.toggle('candles',style==='candle');
      spot.append(card(coin+' · '+sample.length+' BARS AND VOLUME PROFILE',pair,
        note('Volume is grouped by each bar’s VWAP. The highlighted price marks the busiest band. Values are estimates from closed candles.')));
      const series=[{name:coin,v:sample.map(r=>r.c),color:AMBER,width:2},{name:'VWAP 20',color:'#6bb7ff',v:sample.map((_,i)=>{
        const end=rows.length-sample.length+i+1;
        if(end<20) return NaN;
        const tail=rows.slice(end-20,end), v=tail.reduce((sum,r)=>sum+r.v,0);
        return v?tail.reduce((sum,r)=>sum+r.v*r.vwap,0)/v:NaN;
      })}];
      const extra=style==='candle'?[]:series[1].v.filter(finite);
      const lo=Math.min(...sample.map(r=>r.l),...extra), hi=Math.max(...sample.map(r=>r.h),...extra);
      pair.append(plot,profilePlot(sample,coin,lo,hi));
      K.responsive(plot,()=>{
        if(style==='candle' && hi>lo) SL.candleChart(plot,B,rows.length-sample.length,rows.length-1,{aria:coin+' candles'});
        else lineChart(plot,{series,xs,lo,hi,aria:coin+' and rolling VWAP',yfmt:x=>x.toPrecision(5)});
      });
    }
    load();
  }
  // Use the same routes as MENU. Keep the active coin when moving between compatible tools.
  T.marketNavigation = (host, name, arg) => {
    const pages = [['pulse','Studies'],['heatmaps','Heat map'],['whale','Whales'],['cscan','Scanner'],['liqmap','Liquidations'],
      ['paper','Practice'],['replay','Replay'],['news','News'],['btest','Backtest'],['wirp','Rate odds'],['cal','Calendar'],
      ['cryp','Crypto + macro'],['dots','Fed dots'],['ovme','Options']];
    if (!['pulse','whale','liqmap','cscan','cryp','paper','replay','dots','ovme'].includes(name)) return;
    const coin = typeof arg === 'string' ? arg.toUpperCase().replace(/[-\/]?USD$/, '') : '';
    const currentCoin=()=>host.querySelector('[data-market-coin]')?.dataset.marketCoin ?? coin;
    const nav = PG.pageTabs(pages,name,key=>{
      if (key===name) return;
      const current = currentCoin();
      const pass = T.FlowTools?.coins.includes(current) && ['pulse','whale','cscan','liqmap','paper','replay','ovme'].includes(key);
      if(key==='btest' && T.FlowTools?.coins.includes(current)) return PG.open(key,current+'-USD');
      PG.open(key,key==='heatmaps'?'crypto':key==='news'?{cat:'crypto'}:pass?current:undefined);
    });
    // Share only a public function and a known symbol. Omit query parameters,
    // entered scenarios, simulated positions and any private workspace state.
    nav.append(btn('Copy link','cm-copy',async()=>{
      const symbol=currentCoin();
      const suffix=T.FlowTools?.coins.includes(symbol)?'/'+symbol:'';
      const url=location.origin+location.pathname+'#'+name+suffix;
      try { await navigator.clipboard.writeText(url); T.say('Tool link copied.'); }
      catch { window.prompt('Copy this tool link',url); }
    },'Copy tool link'),btn('Help','',()=>PG.open('help')));
    nav.classList.add('cm-nav'); nav.setAttribute('aria-label','Market tools'); nav.setAttribute('role','navigation'); host.append(nav);
    requestAnimationFrame(()=>{
      if(!nav.isConnected)return;
      const active=nav.querySelector('.on');
      if(active) nav.scrollLeft=active.getBoundingClientRect().left-nav.getBoundingClientRect().left-(nav.clientWidth-active.offsetWidth)/2;
    });
  };
  T.CryptoMarkets={corr,changes,profile,indicators};
  PG.add('cryp','Crypto and macro',macro); PG.add('pulse','Crypto studies',studies);
  T.PAGE_NAMES.push('CRYP','PULSE');
});
