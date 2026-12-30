/* Public Hyperliquid data only. One socket for all visible panels, even when
 * several watch the same channel. Match context arrays by venue, never order
 * across venues. No account, signing, or trading endpoint is used here. */
(function (root) {
  'use strict';
  const num = v => (typeof v === 'number' || typeof v === 'string' && v.trim()) && Number.isFinite(+v) ? +v : null;
  const positive = v => num(v) > 0 ? +v : null;
  const sectors = ['CRYPTO','EQUITY','INDEX','CMDTY','CURNCY','PRE-IPO','ALL'];
  const sector = (name, category) => ({stocks:'EQUITY', stock:'EQUITY', crypto:'CRYPTO', preipo:'PRE-IPO', fx:'CURNCY', rates:'CURNCY', indices:'INDEX', commodities:'CMDTY'})[category?.toLowerCase()] || (name.includes(':') ? 'OTHER' : 'CRYPTO');
  const aliases = {OAI:'OPENAI', KLSH:'KALSHI', KRAK:'KRAKEN', ANTH:'ANT', SKHX:'SKHYNIX', SKHY:'SKHYNIX', TCNT:'TENCENT', CL:'WTIOIL', SP500:'S&P500', EUR:'EURUSD'};
  const symbol = coin => coin.split(':').at(-1);
  const base = coin => aliases[symbol(coin)] || symbol(coin);
  const label = coin => base(coin) + (coin.includes(':') ? ' ' + coin.split(':')[0].toUpperCase() : '');
  function amount(raw) {
    const m = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))([KMB]?)$/i.exec(String(raw).trim());
    return m ? num(+m[1] * ({K:1e3,M:1e6,B:1e9}[m[2].toUpperCase()] || 1)) : null;
  }
  function screen(query) {
    const fields = {PX:'price',VOL:'volume',CHG:'change',OI:'oi',FUND:'funding',LEV:'leverage'};
    const tests = query.toUpperCase().trim().replace(/\s*([<>]=?|=)\s*/g,'$1').split(/\s+/).filter(Boolean).map(word => {
      if (sectors.includes(word)) return q => word === 'ALL' || q.sector === word;
      const m = /^(PX|VOL|CHG|OI|FUND|LEV)(<=|>=|<|>|=)(.+)$/.exec(word), n = m && amount(m[3].replace(/%$/,''));
      if (n == null) throw Error('Check “' + word + '”. Try CHG>5 VOL>10M');
      return q => {
        const x = q[fields[m[1]]];
        return Number.isFinite(x) && ({'<':x<n, '>':x>n, '=':x===n, '<=':x<=n, '>=':x>=n})[m[2]];
      };
    });
    return q => tests.every(fn => fn(q));
  }
  function quotes(metas, batches, categories, at) {
    const out = new Map();
    for (const [dex, data] of batches) {
      const m = metas.get(dex);
      if (!m || !Array.isArray(data) || data.length !== m.universe.length) continue;
      const tiers = new Map(m.marginTables || []);
      m.universe.forEach((u,i) => {
        const x = data[i], coin = u.name, price = positive(x?.markPx);
        if (!price || u.isDelisted || !coin || (dex ? !coin.startsWith(dex + ':') : coin.includes(':'))) return;
        const prev = positive(x.prevDayPx), oi = num(x.openInterest), rate = num(x.funding);
        out.set(coin,{coin, dex, price, prev, change:prev ? 100*(price/prev-1) : null, volume:num(x.dayNtlVlm),
          oi:oi === null ? null : oi*price, funding:rate === null ? null : rate*100, oracle:positive(x.oraclePx),
          mid:positive(x.midPx), leverage:positive(u.maxLeverage), decimals:num(u.szDecimals), isolated:u.onlyIsolated || ['strictIsolated','noCross'].includes(u.marginMode),
          tiers:tiers.get(u.marginTableId)?.marginTiers, sector:sector(coin,categories.get(coin)), at});
      });
    }
    return out;
  }
  function book(data) {
    const list = data?.levels;
    if (!Array.isArray(list) || list.length !== 2) return;
    const sides = list.map((side,i) => {
      let total = 0;
      return Array.isArray(side) ? side.filter(x => positive(x?.px) && positive(x.sz)).sort((a,b)=>i?a.px-b.px:b.px-a.px).map(x => ({price:+x.px,size:+x.sz,total:total+=+x.sz})) : [];
    });
    const bid = sides[0][0]?.price, ask = sides[1][0]?.price;
    if (!(ask > bid)) return;
    const mid = (ask+bid)/2;
    return {sides, mid, spread:(ask-bid)/mid*1e4, at:num(data.time)};
  }
  function impact(depth, dollars, buy) {
    if (!depth || !(dollars>0)) return null;
    let left = dollars, size = 0;
    for (const r of depth.sides[buy ? 1 : 0]) {
      const usd = Math.min(left, r.size*r.price);
      size += usd/r.price; left -= usd;
      if (left < 1e-8) return (dollars/size/depth.mid-1)*(buy ? 1 : -1)*1e4;
    }
    return null;
  }
  function position(q, {side, entry, exit, value, leverage, fee}) {
    [entry,exit,value,leverage,fee]=[entry,exit,value,leverage,fee].map(num);
    if (![entry,exit,value,leverage].every(positive) || ![1,-1].includes(side) || leverage<1 || num(fee)===null || fee<0 || fee>=100) return;
    const max = q?.tiers?.filter(t=>num(t.lowerBound)<=value).at(-1)?.maxLeverage || q?.leverage;
    if (max && leverage>max) return;
    const units = value/entry, margin=value/leverage, fees=units*(entry+exit)*fee/100, pnl=side*units*(exit-entry)-fees;
    const breakeven=entry*(1+side*fee/100)/(1-side*fee/100);
    // Isolated margin, first tier only. Higher tiers require a maintenance deduction.
    const liquidation = max && (!q.tiers?.[1] || Math.max(value, value*(1+1/leverage)) < +q.tiers[1].lowerBound)
      ? entry*(1-side/leverage)/(1-side/(2*max)) : null;
    return {units, margin, fees, pnl, breakeven, liquidation, roi:100*pnl/margin,
      funding:Number.isFinite(q?.funding) && q.oracle ? -side*units*q.oracle*q.funding*.24 : null};
  }
  function connect({report=()=>{}}={}) {
    const pending = new Map(), subs = new Map(), metas = new Map(), controllers = new Set();
    let ws, retry, heartbeat, closed=false, delay=1000, last=0, ctx, categories=new Map(), map = new Map(), rows=[], snapshot=false, updated=0;
    const info = body => {
      const key = JSON.stringify(body);
      if (closed) return Promise.reject(Error('Workspace closed'));
      if (pending.has(key)) return pending.get(key);
      const ac = new AbortController(), timeout=setTimeout(()=>ac.abort(),15000);
      controllers.add(ac);
      const request = fetch('https://api.hyperliquid.xyz/info',{method:'POST', headers:{'Content-Type':'application/json'}, body:key, signal:ac.signal, credentials:'omit', referrerPolicy:'no-referrer'})
        .then(r=>{ if (!r.ok) throw Error('Hyperliquid HTTP ' + r.status); return r.json(); })
        .finally(()=>{clearTimeout(timeout); controllers.delete(ac); pending.delete(key);});
      pending.set(key,request);
      return request;
    };
    const publish = (pairs, fallback, time) => {
      const next = quotes(metas,pairs,categories,time);
      if (!next.size) return;
      map=next; rows=[...map.values()].sort((a,b)=>(b.volume||0)-(a.volume||0)); updated=time; snapshot=fallback;
    };
    const apply = () => { if(ctx) publish(ctx.pairs,false,ctx.at); };
    let refreshing=false;
    async function metadata() {
      if (refreshing) return;
      refreshing=true;
      const [universes,cats] = await Promise.allSettled([info({type:'allPerpMetas'}),info({type:'perpCategories'})]);
      refreshing=false;
      if (closed) return;
      if (Array.isArray(cats.value)) categories=new Map(cats.value);
      for (const m of universes.value || []) {
        const first=m?.universe?.[0]?.name;
        if (first) metas.set(first.includes(':') ? first.split(':')[0] : '', m);
      }
      apply();
    }
    let fetching=false;
    async function fallback() {
      if(fetching)return;
      fetching=true;
      const results = await Promise.allSettled(['','xyz','io','para'].map(dex=>info({type:'metaAndAssetCtxs',dex})));
      fetching=false;
      if (closed || Date.now()-(ctx?.at||0)<12000 && updated) return;
      const pairs=[];
      for(const {value:v} of results) if (v?.[0]?.universe?.length && Array.isArray(v[1])) {
        const name=v[0].universe[0].name, dex=name.includes(':') ? name.split(':')[0] : '';
        metas.set(dex,v[0]); pairs.push([dex,v[1]]);
      }
      publish(pairs,true,Date.now());
    }
    function send(method,subscription) { if(ws?.readyState===1) ws.send(JSON.stringify({method,subscription})); }
    function stream(type,coin,fn,extra={}) {
      const record={type,coin,...extra}, key=JSON.stringify(record);
      let sub=subs.get(key);
      if(!sub) { sub={record,fns:new Set()};subs.set(key,sub);send('subscribe',record); }
      sub.fns.add(fn);
      return ()=>{if(sub.fns.delete(fn) && !sub.fns.size){subs.delete(key);send('unsubscribe',record);}};
    }
    function receive(e) {
      last=Date.now();
      try {
        const {channel,data}=JSON.parse(e.data);
        if(channel==='allDexsAssetCtxs' && Array.isArray(data?.ctxs)) {ctx={pairs:data.ctxs,at:last};apply();return;}
        const sample=Array.isArray(data)?data[0]:data;
        for(const {record:s,fns} of subs.values()) if(channel===s.type && (sample?.coin||sample?.s)===s.coin && (!s.interval||s.interval===sample?.i)) {
          for(const fn of fns) fn(data);
        }
      } catch(error) {report('perps-data',error);}
    }
    function reconnect() { if(!closed){retry=setTimeout(start,delay);delay=Math.min(30000,delay*2);} }
    function start() {
      if(closed) return;
      last=Date.now();
      try {ws=new WebSocket('wss://api.hyperliquid.xyz/ws');} catch {reconnect();return;}
      ws.onopen=()=>{delay=1000;send('subscribe',{type:'allDexsAssetCtxs'});for(const s of subs.values()) send('subscribe',s.record);};
      ws.onmessage=receive; ws.onclose=reconnect;
    }
    metadata().catch(e=>report('perps-meta',e));start();
    let beat=0;
    heartbeat=setInterval(()=>{
      beat++;
      if (beat%12===0 || !metas.size && beat%3===0) metadata().catch(e=>report('perps-meta',e));
      if(!updated || Date.now()-updated>14000) fallback().catch(e=>report('perps-snapshot',e));
      if (Date.now()-last>21000) ws?.close();
    },5000);
    function resolve(text) {
      const raw=String(text).toUpperCase().trim(), id=root.FynxLiveFeed?.find(raw);
      return (rows.find(q=>q.coin.toUpperCase()===raw) || rows.find(q=>[symbol(q.coin),base(q.coin),label(q.coin)].some(x=>x.toUpperCase()===raw)||id?.contracts.includes(q.coin)))?.coin || null;
    }
    return {info,stream,resolve,markets:()=>rows,get:coin=>map.get(coin),get updated(){return updated;},
      status:()=> !updated ? 'Connecting' : Date.now()-updated>14000 ? 'Stale' : snapshot ? 'Snapshot' : 'Streaming',
      close(){closed=true;clearTimeout(retry);clearInterval(heartbeat);ws?.close();subs.clear();for(const ac of controllers)ac.abort();}};
  }
  const api={num,positive,sectors,base,label,amount,quotes,book,impact,screen,position,connect};
  root.FynxPerpFeed=api;
  if(typeof module==='object' && module.exports) module.exports=api;
})(typeof window==='object'?window:globalThis);
