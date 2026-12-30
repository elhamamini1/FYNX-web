/* Market panels for the linked PERPS workspace. Every lookup uses an exact
 * venue-qualified contract. Amounts are in dollars unless marked otherwise. */
window.FynxPerpMarkets = ctx => {
  'use strict';
  const {host,code,coin,T,state:s,feed,info,markets,onTick,pick,open,stream,watch,alerts,save,notify}=ctx;
  const F=window.FynxPerpFeed,{el,btn}=T,{num,positive,label}=F;
  const priceFmt=new Intl.NumberFormat('en-US',{maximumSignificantDigits:7}),shortFmt=new Intl.NumberFormat('en-US',{notation:'compact',maximumSignificantDigits:4});
  const ok=Number.isFinite,fmt=x=>ok(x)?priceFmt.format(x):'—',cash=x=>ok(x)?shortFmt.format(x):'—';
  const pct=(x,d=2)=>ok(x)?(x>0?'+':'')+x.toFixed(d)+'%':'—',tone=x=>x>0?'pp-up':x<0?'pp-down':'';
  const make=(tag,cls,...items)=>{const h=el(tag,cls);h.append(...items);return h;};
  const note=text=>el('p','pp-note',text), tools=(...items)=>make('div','pp-tools',...items);
  const action=(text,fn,on)=>{const b=btn(text,on?'pp-on':'',fn);if(typeof on==='boolean')b.setAttribute('aria-pressed',String(on));return b;};
  const stamp=ms=>positive(ms)?new Date(ms).toISOString().slice(11,19):'—';
  const delta=(x,d)=>el('span',tone(x),pct(x,d));
  const choose=q=>btn(label(q.coin),'pp-contract',()=>pick(q.coin));
  const field=(name,value='',placeholder='')=>{const i=el('input');i.setAttribute('aria-label',name);i.placeholder=placeholder||name;i.value=value;i.autocomplete='off';return i;};
  const pair=(k,v,cls='')=>make('div','',el('small','',k),el('b',cls,v));
  const facts=items=>make('div','pp-facts',...items.map(x=>pair(...x)));
  function table(labels,rows){
    const h=el('table','pp-table'),body=el('tbody');
    h.append(make('thead','',make('tr','',...labels.map(t=>el('th','',t)))),body);
    for(const cells of rows)body.append(make('tr','',...cells.map(v=>make('td','',v??'—'))));
    return h;
  }
  function refresh(fn){fn();onTick(fn);}
  function monitor(){
    const map=code==='IMAP',screen=code==='EQS',big=code==='MOST',world=code==='WEI',list=code==='W';
    const counter=el('span','pp-count'),filter=field('Filter contracts',screen?s.filter??'CHG>5 VOL>10M':'',screen?'CHG>5 VOL>10M':'Filter');
    filter.maxLength=120;
    const controls=tools(filter),summary=el('div','pp-tools'),out=el('div','pp-scroll'),blank=note('Loading Hyperliquid contracts…');
    filter.oninput=()=>{if(screen){s.filter=filter.value;save();}paint();};
    const add=()=>{
      const id=filter.value?feed.resolve(filter.value):s.coin;
      if(!id)return notify('Contract not found');
      if(!watch.includes(id)&&watch.length<100)watch.push(id);
      filter.value='';save();paint();
    };
    if(list){
      controls.append(action('＋ Add',add));filter.placeholder='Add or filter';
      filter.onkeydown=e=>{if(e.key==='Enter')add();};
    }else if(screen){
      for(const q of ['CHG>5 VOL>10M','CHG<-5 VOL>10M','FUND<0 VOL>5M','EQUITY VOL>5M','LEV>=20 OI>50M'])summary.append(action(q,()=>{filter.value=q;filter.oninput();}));
    }else if(big){
      const mode=el('select');mode.setAttribute('aria-label','Mover direction');
      for(const k of ['Both','Gainers','Losers'])mode.add(new Option(k,k));
      mode.onchange=()=>{s.direction=mode.value;paint();};mode.value=s.direction||'Both';
      controls.append(mode,el('span','','$1M+'));
    }else if(!world){
      const sector=el('select');sector.setAttribute('aria-label','Market sector');
      for(const k of F.sectors)sector.add(new Option(k,k,false,k===s.sector));
      sector.onchange=()=>ctx.run(sector.value);
      controls.prepend(sector);
    }
    controls.append(counter);host.append(controls);
    if(screen)host.append(summary,note('CHG and FUND in % · PX, VOL and OI in $ · LEV in ×. Combine with a sector.'));
    if(map)host.append(note('24h change · tile width scales with √volume · strongest color at ±8%'));
    host.append(blank,out);
    const columns=[['coin','Contract'],...screen||world?[['sector','Sector']]:[],['price','Mark'],['change','24h %'],['volume','Vol $'],['oi','OI $'],['funding','Fund 1h'],...screen?[['leverage','Max']]:[],...list?[['remove','']]:[]];
    let sort=big?'magnitude':world?'sector':'volume',dir=world?1:-1,old='';
    const cache=new Map(),headers=el('tr'),body=el('tbody');
    for(const [k,name] of columns){
      const b=action(name,()=>{dir=sort===k?-dir:k==='coin'||k==='sector'?1:-1;sort=k;paint();});
      headers.append(make('th','',name?b:''));
    }
    if(!map)out.append(make('table','pp-table pp-market',make('thead','',headers),body));else out.classList.add('pp-map');
    function paint(){
      let rows=markets();
      if(!rows.length){blank.textContent='Waiting for Hyperliquid contracts…';return;}
      const search=filter.value.trim().toUpperCase();
      let problem='';
      if(screen){
        try{rows=rows.filter(F.screen(search));}catch(e){problem=e.message;rows=[];}
      }else rows=rows.filter(q=>(list?watch.includes(q.coin):big?q.volume>=1e6&&ok(q.change)&&(s.direction==='Gainers'?q.change>0:s.direction==='Losers'?q.change<0:true):
        world?['INDEX','CMDTY','CURNCY'].includes(q.sector):s.sector==='ALL'||s.sector===q.sector)&&(!search||(q.coin+' '+label(q.coin)).toUpperCase().includes(search)));
      const by=q=>sort==='magnitude'?Math.abs(q.change):sort==='coin'?label(q.coin):q[sort];
      rows=rows.slice().sort((a,b)=>{
        const x=by(a),y=by(b);
        return x==null?1:y==null?-1:(typeof x==='string'?x.localeCompare(y):x-y)*dir||b.volume-a.volume;
      });
      counter.textContent=rows.length+' / '+markets().length;ctx.rows(rows.map(q=>q.coin));
      blank.hidden=!!rows.length;
      if(!rows.length)blank.textContent=problem||(list?'Use W ADD BTC ETH or add the selected contract.':'No matching contracts.');
      const max=rows[0]?.volume||1,signature=rows.map(q=>q.coin).join('|');
      for(const [i,q] of rows.entries()){
        let r=cache.get(q.coin);
        if(!r){
          if(map){r=choose(q);r.className='pp-tile';r.replaceChildren(el('b','',label(q.coin)),el('span'));}
          else{
            r=el('tr');r.onclick=e=>{if(!e.target.closest('button'))pick(q.coin);};
            for(const [k] of columns){
              const cell=el('td');
              if(k==='coin')cell.append(el('small'),choose(q));
              if(k==='remove')cell.append(action('Remove',()=>{const n=watch.indexOf(q.coin);if(n>=0)watch.splice(n,1);save();paint();}));
              r.append(cell);
            }
          }
          cache.set(q.coin,r);
        }
        r.classList.toggle('pp-selected',s.coin===q.coin);
        if(map){
          r.lastChild.textContent=pct(q.change,1);r.style.flexGrow=String(Math.sqrt((q.volume||0)/max)*20);
          r.style.flexBasis=68+130*Math.sqrt((q.volume||0)/max)+'px';
          r.style.background='color-mix(in srgb, var(--pp-'+(q.change<0?'down':'up')+') '+(q.change?12+Math.min(Math.abs(q.change),8)*6:0)+'%, var(--pp-bg))';
        }else{
          const values={price:fmt(q.price),change:pct(q.change),volume:cash(q.volume),oi:cash(q.oi),funding:pct(q.funding,4),sector:q.sector,leverage:ok(q.leverage)?q.leverage+'×':'—'};
          if(r.firstChild.firstChild.textContent!==String(i+1))r.firstChild.firstChild.textContent=i+1;
          for(let j=1;j<columns.length;j++){
            const k=columns[j][0],v=values[k],cell=r.children[j];
            if(v&&cell.textContent!==v)cell.textContent=v;
            if(k==='change'||k==='funding')cell.className=tone(q[k]);
          }
        }
      }
      if(old!==signature){
        const nodes=rows.map(q=>cache.get(q.coin)),where=map?out:body;
        // Reorder only what moved. Keep focus on the contract during a tick.
        for(let i=0;i<nodes.length;i++)if(nodes[i]!==where.children[i])where.insertBefore(nodes[i],where.children[i]||null);
        while(where.children.length>nodes.length)where.lastChild.remove();
        old=signature;
      }
      for(let i=0;i<columns.length;i++)headers.children[i].setAttribute('aria-sort',columns[i][0]===sort?dir===1?'ascending':'descending':'none');
    }
    refresh(paint);
  }
  function depth(){
    const depth=el('div','pp-scroll'),tape=el('div','pp-scroll'),spread=el('span'),last=el('span'),pause=action('Hold',()=>{held=!held;pause.textContent=held?'Resume':'Hold';});
    let held=false,book,rows=[],dirty=true;
    const seen=new Set();
    host.append(tools(spread,last,pause),make('div','pp-book',depth,tape));
    const update=d=>{if(d?.coin&&d.coin!==coin)return;const next=F.book(d);if(next&&(!book||next.at>=book.at)){book=next;dirty=true;}};
    function trade(batch){
      if(!Array.isArray(batch))return;
      for(const t of batch){
        const key=[t.time,t.tid,t.side,t.px,t.sz].join(':');
        if(seen.has(key)||t.coin!==coin||!positive(t.px)||!positive(t.sz)||!positive(t.time))continue;
        seen.add(key);rows.push(t);dirty=true;
      }
      rows.sort((a,b)=>b.time-a.time);rows.length=Math.min(100,rows.length);
      if(seen.size>800)for(const key of [...seen].slice(0,600))seen.delete(key);
    }
    stream('l2Book',coin,update);stream('trades',coin,trade);
    info({type:'l2Book',coin}).then(update).catch(()=>{});
    info({type:'recentTrades',coin}).then(trade).catch(()=>{});
    function paint(){
      if(held)return;
      spread.textContent=book?'Spread '+book.spread.toFixed(2)+' bp · '+stamp(book.at)+' UTC'+(Date.now()-book.at>12000?' · stale':''):'Depth unavailable · waiting';
      last.textContent=rows.length?'Last '+fmt(+rows[0].px):'';
      if(!dirty)return;dirty=false;
      if(book){
        const [bids,asks]=book.sides,limit=Math.max(bids.at(-1).total,asks.at(-1).total);
        const t=table(['Σ Bid','Size','Bid','Ask','Size','Σ Ask'],Array.from({length:Math.max(bids.length,asks.length)},(_,i)=>{
          const b=bids[i],a=asks[i];
          return [cash(b?.total),cash(b?.size),el('b','pp-up',fmt(b?.price)),el('b','pp-down',fmt(a?.price)),cash(a?.size),cash(a?.total)];
        }));
        [...t.tBodies[0].rows].forEach((r,i)=>{
          for(const [j,q,side] of [[0,bids[i],'up'],[5,asks[i],'down']])if(q)r.cells[j].style.background='linear-gradient(to '+(j?'right':'left')+', color-mix(in srgb,var(--pp-'+side+') 22%,transparent) '+(q.total/limit*100)+'%, transparent 0)';
        });
        depth.replaceChildren(t);
      }else depth.replaceChildren(note('Waiting for two-sided depth…'));
      tape.replaceChildren(rows.length?table(['UTC','Trade','Size'],rows.map(t=>[stamp(t.time),el('b',t.side==='B'?'pp-up':'pp-down',fmt(+t.px)),cash(+t.sz)])):note('Waiting for trades…'));
    }
    refresh(paint);
  }
  function funding(){
    const result=el('div','pp-scroll'),status=note('Loading funding rates…');
    const carry=code==='CARRY';let revision=0,at=0;
    host.append(tools(action('Refresh',load),status),result);
    async function load(){
      const token=++revision;at=Date.now();
      const [predicted,history]=await Promise.allSettled([info({type:'predictedFundings'}),carry?null:info({type:'fundingHistory',coin,startTime:Date.now()-7*86400000})]);
      if(!host.isConnected||token!==revision)return;
      const rates=new Map(),names={HlPerp:'Hyperliquid',BinPerp:'Binance',BybitPerp:'Bybit'};
      for(const [id,list] of predicted.value||[]){
        const set={};
        for(const [venue,x] of list||[])if(x&&num(x.fundingRate)!==null&&positive(x.fundingIntervalHours)){
          const rate=+x.fundingRate*100,hours=+x.fundingIntervalHours,perHour=rate/hours;
          set[venue]={rate,hours,perHour,annual:perHour*8760,next:x.nextFundingTime};
        }
        rates.set(id,set);
      }
      status.textContent='Read '+stamp(at)+' UTC · Next rate × payments/year, simple annualization';
      result.replaceChildren();
      if(carry){
        const items=[];
        if(!markets().length){status.textContent='Waiting for contract metadata…';at=0;return;}
        for(const q of markets()){
          const values=rates.get(q.coin),hl=values?.HlPerp?.annual;
          if(!ok(hl)||!(q.volume>=1e6))continue;
          const others=[values.BinPerp?.annual,values.BybitPerp?.annual].filter(ok);
          if(!others.length)continue;
          const gap=others.map(x=>hl-x).sort((a,b)=>Math.abs(b)-Math.abs(a))[0];
          items.push({q,values,gap});
        }
        items.sort((a,b)=>Math.abs(b.gap)-Math.abs(a.gap));ctx.rows(items.map(x=>x.q.coin));
        result.append(note('Hyperliquid minus the furthest venue, in percentage points. $1M+ in 24h volume. Excludes fees.'));
        result.append(items.length?table(['Contract','HL','Binance','Bybit','Gap pp','Volume $'],items.map(({q,values:v,gap})=>[choose(q),delta(v.HlPerp.annual,1),delta(v.BinPerp?.annual,1),delta(v.BybitPerp?.annual,1),el('b',tone(gap),gap.toFixed(1)),cash(q.volume)])):note('No comparable rates available. Refresh after the market list loads.'));
      }else{
        const data=Object.entries(rates.get(coin)||{}),q=feed.get(coin);
        if(!data.length&&ok(q?.funding))data.push(['HlPerp',{rate:q.funding,hours:1,perHour:q.funding,annual:q.funding*8760}]);
        result.append(data.length?table(['Exchange','Rate','Period','Per hour','Annualized','Next UTC'],data.map(([k,x])=>[names[k]||k,delta(x.rate,5),x.hours+'h',delta(x.perHour,5),delta(x.annual,1),stamp(x.next)])):note('Estimated rates unavailable.'));
        const past=(history.value||[]).filter(x=>positive(x.time)&&num(x.fundingRate)!==null).sort((a,b)=>b.time-a.time);
        result.append(note('Paid funding · past 7 days · positive means longs paid shorts'));
        if(past.length){
          const max=Math.max(...past.map(x=>Math.abs(x.fundingRate)))||1;
          const graph=el('div','pp-bars');graph.setAttribute('role','img');graph.setAttribute('aria-label','Hourly funding history. The table below lists exact rates.');
          for(const x of past.slice().reverse()){
            const bar=el('i',tone(+x.fundingRate));bar.style.height=Math.abs(x.fundingRate)/max*49+'%';
            bar.style[+x.fundingRate>=0?'bottom':'top']='50%';bar.title=new Date(x.time).toISOString()+' '+pct(x.fundingRate*100,5);
            graph.append(make('span','',bar));
          }
          result.append(graph,table(['Paid UTC','Rate','Premium'],past.map(x=>[new Date(x.time).toISOString().slice(0,16).replace('T',' '),delta(+x.fundingRate*100,5),delta(num(x.premium)===null?null:+x.premium*100,5)])));
        }else result.append(note('Funding history unavailable for '+coin));
      }
    }
    load().catch(()=>{status.textContent='Funding unavailable. Retry in a moment.';});
    onTick(()=>{if((at||markets().length)&&Date.now()-at>60000)load().catch(()=>{});});
  }
  function venues(){
    const controls=tools(),body=el('div','pp-scroll');host.append(controls,body);
    let revision=0;
    function render(){
      if(!markets().length){body.replaceChildren(note('Waiting for a market list…'));return;}
      const usd=s.notional||50000,token=++revision;
      controls.replaceChildren(...[1e4,5e4,25e4,1e6].map(n=>action('$'+cash(n),()=>{s.notional=n;render();},n===usd)),action('Refresh',render));
      const groups=new Map();
      for(const q of markets()){const key=F.base(q.coin);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(q);}
      const selected=groups.get(F.base(coin))||[],mark=feed.get(coin)?.price;
      const multi=[...groups.values()].filter(rows=>rows.length>1);
      ctx.rows(multi.map(a=>a[0].coin));
      const top=note('Reading order books…');
      body.replaceChildren(top,note('Indicative cost vs midpoint for $'+fmt(usd)+', up to 20 levels. Blank if liquidity is insufficient. Fees excluded. Contracts may have different terms.'),
        table(['Multiple venues','Contracts','24h volume $'],multi.map(l=>[choose(l[0]),l.map(q=>q.dex||'HL').join(' · '),cash(l.reduce((a,b)=>a+(b.volume||0),0))])));
      Promise.all(selected.map(async q=>{
        const depth=await info({type:'l2Book',coin:q.coin}).then(F.book).catch(()=>null);
        const bp=v=>ok(v)?v.toFixed(2):'—';
        return [choose(q),fmt(q.price),delta(mark?100*(q.price/mark-1):null,3),bp(depth?.spread),bp(F.impact(depth,usd,true)),bp(F.impact(depth,usd,false)),delta(q.funding,4),cash(q.oi)];
      })).then(rows=>{if(token===revision)top.replaceWith(rows.length?table(['Contract','Mark','Gap','Spread bp','Buy bp','Sell bp','Fund 1h','OI $'],rows):note('No venues available.'));});
    }
    render();onTick(()=>{if(!revision&&markets().length)render();});
  }
  function bigTrades(){
    const controls=tools(),out=el('div','pp-scroll');let started=false,dirty=false,hits=[];
    host.append(controls,out,note('25 most active contracts at open · new fills combined by order, side and timestamp. Click an address for public positions.'));
    const setup=()=>{
      s.threshold ||= 100000;
      controls.replaceChildren(...[...new Set([25e3,1e5,5e5,1e6,s.threshold])].map(n=>action('$'+cash(n),()=>{s.threshold=n;setup();dirty=true;},s.threshold===n)));
    };
    setup();
    const since=Date.now();
    refresh(()=>{
      if(!started&&markets().length){
        started=true;dirty=true;
        for(const q of markets().slice(0,25))stream('trades',q.coin,batch=>{
          if(!Array.isArray(batch))return;
          const fresh=batch.filter(x=>x.time>=since);
          for(const t of window.FynxLiveFeed.mergeFills(fresh)){
            const account=fresh.find(x=>[x.side,x.time,x.hash||''].join('|')===t.order)?.users?.[t.buy?0:1];
            if(!hits.some(x=>x.coin===t.coin&&x.order===t.order)){hits.push({...t,account});dirty=true;}
          }
          if(hits.length>3000)hits=hits.slice(-2000);
        });
      }
      if(!started){out.replaceChildren(note('Waiting for the Hyperliquid market list…'));return;}
      if(!dirty)return;dirty=false;
      const rows=hits.filter(x=>x.value>=s.threshold).sort((a,b)=>b.time-a.time).slice(0,100);
      out.replaceChildren(rows.length?table(['UTC','Contract','Side','Value $','Price','Taker'],rows.map(t=>[stamp(t.time),choose(t),el('b',t.buy?'pp-up':'pp-down',t.buy?'Buy':'Sell'),cash(t.value),fmt(t.price),/^0x[a-f0-9]{40}$/i.test(t.account)?action(t.account.slice(0,6)+'…'+t.account.slice(-4),()=>ctx.trader(t.account)):'—'])):note('Listening for trades over $'+cash(s.threshold)+'…'));
    });
  }
  function details(){
    const panel=el('div'),range=note('Loading daily range…'),period=note('Loading 12-month history…');
    host.append(tools(...['GP','HP','FUND','SPLC','TOKN','CALC'].map(k=>action(k,()=>open(k)))),panel,range,period,note('Perpetual derivative · no ownership of the underlying. Mark and oracle may differ from the underlying cash price.'));
    refresh(()=>{
      const q=feed.get(coin);
      if(!q){panel.textContent='Contract details unavailable • '+coin;return;}
      panel.replaceChildren(facts([['Contract',q.coin],['Sector',q.sector],['Venue',q.dex||'Hyperliquid'],['Mark $',fmt(q.price)],['Change 24h',pct(q.change),tone(q.change)],['Oracle $',fmt(q.oracle)],['Mid $',fmt(q.mid)],['Volume $',cash(q.volume)],['Open interest $',cash(q.oi)],['1h funding',pct(q.funding,5)],['Max leverage',q.leverage?q.leverage+'×':'—'],['Margin',q.isolated?'Isolated':'Cross / isolated'],['Size increment',ok(q.decimals)?fmt(10**-q.decimals):'—']]));
    });
    if(!coin.includes(':')){
      const token=note('Reading token data…');host.append(token);
      window.FynxPerpResearch.tokenSummary(coin).then(({x,source})=>{
        if(!x)return token.textContent='No unique spot token match. Use TOKN to check available identities.';
        token.replaceChildren(el('b','',x.name+' · spot market'),facts([
          ['Rank',x.market_cap_rank??'—'],['Market cap $',cash(x.market_cap)],['24h volume $',cash(x.total_volume)],
          ['Circulating',cash(x.circulating_supply)],['Max supply',cash(x.max_supply)],['Record high $',fmt(x.ath)],
          ['High date',x.ath_date?.slice(0,10)||'—'],['From high',pct(x.ath_change_percentage)]
        ]),source);
      }).catch(()=>{token.textContent='CoinGecko spot data unavailable.';});
    }
    for(const [interval,n,node] of [['1h',24,range],['1d',365,period]]){
      const endTime=Date.now();
      info({type:'candleSnapshot',req:{coin,interval,startTime:endTime-n*(interval==='1d'?86400000:3600000),endTime}}).then(data=>{
        const rows=data.map(window.FynxLiveFeed.candle).filter(Boolean);
        if(!rows.length)throw Error();
        node.textContent=rows.length+' × '+interval+' bars · High '+fmt(Math.max(...rows.map(x=>x.h)))+' · Low '+fmt(Math.min(...rows.map(x=>x.l)));
      }).catch(()=>{node.textContent=interval+' range unavailable';});
    }
  }
  function calculator(){
    const out=el('div'),fields=el('div','pp-inputs'),inputs={},side=el('select');
    side.add(new Option('Long','1'));side.add(new Option('Short','-1'));side.setAttribute('aria-label','Direction');
    const fill=()=>{const q=feed.get(coin);if(q)inputs.entry.value=q.price;calc();};
    host.append(tools(side,action('Use mark',fill),el('span','','Isolated · hypothetical')),fields,out,
      note('Enter your own notional and fee. P&L includes entry and exit fees. Funding assumes 24 hours at today’s rate and oracle. Liquidation uses first-tier maintenance only and excludes fees, funding and slippage. No orders are sent.'));
    for(const [k,name] of Object.entries({entry:'Entry $',exit:'Exit $',value:'Notional $',leverage:'Leverage ×',fee:'Fee per side %'})){
      const i=inputs[k]=field(name,k==='leverage'?'1':'');i.type='number';i.step='any';i.min='0';i.oninput=calc;fields.append(make('label','',name,i));
    }
    function calc(){
      const v=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,num(i.value)])),q=feed.get(coin);
      const r=F.position(q,{...v,side:+side.value});
      if(!r)return out.replaceChildren(note('Complete all fields with valid inputs.'+(q?.leverage?' Maximum leverage starts at '+q.leverage+'× and may drop for larger sizes.':'')));
      out.replaceChildren(facts([['Size · '+coin,fmt(r.units)],['Margin $',fmt(r.margin)],['Break-even $',fmt(r.breakeven)],['Est. liquidation $',fmt(r.liquidation)],['Fees $',fmt(r.fees)],['P&L $',fmt(r.pnl),tone(r.pnl)],['Return on margin',pct(r.roi),tone(r.roi)],['Funding / day $',fmt(r.funding),tone(r.funding)]]));
    }
    side.onchange=calc;fill();let prefilled=!!inputs.entry.value;
    onTick(()=>{if(!prefilled&&feed.get(coin)){if(!inputs.entry.value)fill();prefilled=true;}});
  }
  function alarm(){
    const id=field('Alert contract',coin),price=field('Trigger price'),op=el('select'),out=el('div','pp-scroll');
    op.setAttribute('aria-label','Direction');op.add(new Option('Above','>'));op.add(new Option('Below','<'));
    const form=make('form','pp-tools',id,op,price,el('button','','Arm alert'));
    form.onsubmit=e=>{e.preventDefault();ctx.alarm(feed.resolve(id.value),op.value,F.amount(price.value));paint();};
    host.append(form,note('Uses streaming mark prices only while Perpetuals is open. One alert per rule. Sound depends on browser permission. Saved in this browser.'),out);
    function paint(){
      if(out.contains(document.activeElement))return;
      out.replaceChildren(alerts.length?table(['Contract','Trigger','Mark','To go','State',''],alerts.map((a,i)=>{
        const mark=feed.get(a.coin)?.price;
        return [choose(a),a.op+' '+fmt(a.price),fmt(mark),a.hit?'—':mark?pct(100*(a.price/mark-1)):'—',a.hit?action('Rearm · '+stamp(a.hit),()=>{delete a.hit;save();out.replaceChildren();paint();}):feed.status()==='Streaming'&&mark?'Armed':'Waiting',action('Remove',()=>{alerts.splice(i,1);save();out.replaceChildren();paint();})];
      })):note('No rules yet. Try ALRT BTC > 100K'));
    }
    refresh(paint);
  }
  function time(){
    const zones=T.EXCHANGES.map(([id,city,zone,start,end])=>[id,city,start,end,new Intl.DateTimeFormat('en-GB',{timeZone:zone,weekday:'short',month:'short',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})]);
    const pause={TSE:[11.5,12.5],HKEX:[12,13],SSE:[11.5,13]};
    const hm=n=>String(Math.floor(n)).padStart(2,'0')+':'+String((n%1)*60).padStart(2,'0');
    refresh(()=>{
      const now=new Date(),items=zones.map(([id,city,start,end,formatter])=>{
        const p=Object.fromEntries(formatter.formatToParts(now).map(x=>[x.type,x.value])),t=+p.hour+p.minute/60,br=pause[id];
        const venue=T.VenueStatus?.find(id), session=venue&&T.VenueStatus.state(venue,now.getTime());
        const live=session?session.state==='open':!['Sat','Sun'].includes(p.weekday)&&t>=start&&t<end&&(!br||t<br[0]||t>=br[1]);
        return [id,city,p.weekday+' '+p.day+' '+p.month,p.hour+':'+p.minute+':'+p.second,hm(start)+(br?'–'+hm(br[0])+' / '+hm(br[1]):'')+'–'+hm(end),el('b',live?'pp-up':'',session?.why||session?.label||(live?'Open':'Closed'))];
      });
      host.replaceChildren(table(['Exchange','Location','Date','Time','Regular hours','Session'],[['HL','UTC',now.toISOString().slice(0,10),stamp(+now),'24/7','Continuous'],...items]),tools(action('All market hours ↗',()=>ctx.PG.open('hours')),note('Local regular hours · FYNX session calendars where available. Unscheduled halts may differ.')));
    });
  }
  if(['MON','MOST','WEI','EQS','IMAP','W'].includes(code))return monitor();
  ({DES:details,BOOK:depth,FUND:funding,CARRY:funding,CALC:calculator,SPLC:venues,BIG:bigTrades,ALRT:alarm,TIME:time})[code]();
};
