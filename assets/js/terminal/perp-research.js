/* Read-only research for the perpetuals desk. Only the selected panel requests data.
 * FYNX snapshots, news and the macro desk keep their original dates and sources. */
(() => {
  'use strict';
  const cg = 'https://api.coingecko.com/api/v3/', llama = 'https://api.llama.fi/', deribit = 'https://www.deribit.com/api/v2/public/';
  const stable = 'https://stablecoins.llama.fi/', crypto = 'https://raw.githubusercontent.com/EA-LA/FYNX-web/crypto-data/';
  const day = 86400000, num = Number.isFinite, blank = '—';
  const format = (x, digits = 2) => num(x) ? x.toLocaleString('en-US', {maximumFractionDigits:digits}) : blank;
  const compact = new Intl.NumberFormat('en-US', {notation:'compact', maximumSignificantDigits:4});
  const short = x => num(x) ? compact.format(x) : blank;
  const money = x => num(x) ? (x < 0 ? '−$' : '$') + short(Math.abs(x)) : blank;
  const price = x => num(x) ? x.toLocaleString('en-US', {maximumSignificantDigits:6}) : blank;
  const pct = x => num(x) ? format(x) + '%' : blank;
  const ratio = (a,b) => num(a) && num(b) && b > 0 ? a / b : null;
  const share = (a,b) => ratio(a,b) == null ? null : 100 * a / b;
  const delta = (a,b) => ratio(a,b) == null ? null : 100 * (a / b - 1);
  const sum = rows => rows.some(num) ? rows.reduce((s,x) => num(x) ? s + x : s, 0) : null;
  const iso = time => num(new Date(time).getTime()) && time != null ? new Date(time).toISOString().slice(0,10) : blank;
  const stamp = t => iso(t) === blank ? blank : new Date(t).toISOString().slice(0,16).replace('T',' ') + ' UTC';
  const descending = get => (a,b) => (get(b) ?? -Infinity) - (get(a) ?? -Infinity);
  const el = (tag, text, cls) => {
    const x = document.createElement(tag);
    if (cls) x.className = cls;
    if (text != null) x.textContent = text;
    return x;
  };
  const button = (name, fn, on) => {
    const b = el('button',name,on ? 'pp-on' : '');
    b.type = 'button'; b.onclick = fn;
    if (on != null) b.setAttribute('aria-pressed', String(on));
    return b;
  };
  const change = (n,unit='%') => el('span',num(n) ? (n>0 ? '+' : '') + format(n) + unit : blank, n>0 ? 'pp-up' : n<0 ? 'pp-down' : '');
  const note = text => el('div',text,'pp-note');
  function metrics(...items) {
    const row = el('div',null,'ppr-metrics');
    for (const [name,value] of items) {
      const cell = el('div'), val = el('strong');
      val.append(value ?? blank); cell.append(el('span',name),val); row.append(cell);
    }
    return row;
  }
  function table(head, rows) {
    if (!rows.length) return note('No records match this view.');
    const wrap = el('div',null,'ppr-scroll'), tbl = el('table',null,'pp-table');
    const row = tbl.createTHead().insertRow();
    for (const label of head) { const th = el('th',label); th.scope='col'; row.append(th); }
    const body = tbl.createTBody();
    for (const values of rows) {
      const tr = body.insertRow();
      for (const value of values) tr.insertCell().append(value ?? blank);
    }
    wrap.append(tbl); return wrap;
  }
  function select(title, values, current, pick) {
    const s = el('select'); s.setAttribute('aria-label',title);
    for (const value of values) s.add(new Option(value,value,false,value === current));
    s.onchange = () => pick(s.value);
    return s;
  }
  // Pointer and arrow keys inspect the identical set of dated observations.
  function plot(points, label, fmt = format) {
    const rows = points.filter(x => num(x[1]));
    if (rows.length < 2) return note('History unavailable for ' + label);
    const wrap = el('div',null,'ppr-plot'), title = el('div'), path = document.createElementNS('http://www.w3.org/2000/svg','svg');
    const lo = Math.min(...rows.map(x=>x[1])), hi = Math.max(...rows.map(x=>x[1]));
    const coords = rows.map(([,v],i)=>[i*500/(rows.length-1), hi===lo?40:76-(v-lo)*72/(hi-lo)]);
    path.setAttribute('viewBox','0 0 500 80'); path.setAttribute('preserveAspectRatio','none');
    const line = document.createElementNS(path.namespaceURI,'polyline'), cursor = document.createElementNS(path.namespaceURI,'line');
    line.setAttribute('points',coords.join(' ')); cursor.setAttribute('y2','80'); path.append(line,cursor);
    path.setAttribute('tabindex','0'); path.setAttribute('role','slider'); path.setAttribute('aria-label',label);
    path.setAttribute('aria-valuemin','1'); path.setAttribute('aria-valuemax',String(rows.length));
    let index;
    const show = i => {
      index = Math.min(rows.length-1,Math.max(0,i));
      cursor.setAttribute('x1',coords[index][0]); cursor.setAttribute('x2',coords[index][0]);
      const text = rows[index][0] + ' · ' + fmt(rows[index][1]);
      path.setAttribute('aria-valuenow',String(index+1)); path.setAttribute('aria-valuetext',text);
      title.replaceChildren(el('strong',label),el('span',text));
    };
    path.onpointermove = e => { const r = path.getBoundingClientRect(); if (r.width) show(Math.round((e.clientX-r.left)/r.width*(rows.length-1))); };
    path.onkeydown = e => {
      const next = {ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:rows.length-1}[e.key];
      if (num(next)) { e.preventDefault(); e.stopPropagation(); show(next); }
    };
    show(rows.length-1);
    const axis = el('div'); axis.append(el('span',rows[0][0]),el('span',fmt(lo)+' – '+fmt(hi)),el('span',rows.at(-1)[0]));
    wrap.append(title,path,axis); return wrap;
  }

  // Coalesce concurrent reads and keep only reduced rows from the large provider responses.
  const cache = new Map();
  function read(url, project = x=>x) {
    const before = cache.get(url);
    if (before && Date.now()-before.at<120000) return before.request;
    if (cache.size>=28) cache.delete(cache.keys().next().value);
    const entry = {at:Date.now()};
    entry.request = fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(18000)})
      .then(r=>{if(!r.ok) throw Error('HTTP '+r.status); return r.json();})
      .then(project).then(data=>({data,at:Date.now()})).catch(e=>{ if (cache.get(url)===entry) cache.delete(url); throw e; });
    cache.set(url,entry); return entry.request;
  }
  const optional = p => p.catch(()=>null);
  const prices = () => read(cg+'coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1&price_change_percentage=1h,24h,7d,30d');
  const snapshot = () => read(crypto+'coins.json');
  const fallback = c => c.rows.map(([id,symbol,name,current_price,h,change,w,market_cap,total_volume,market_cap_rank,ath_change_percentage]) =>
    ({id,symbol,name,current_price,price_change_percentage_1h_in_currency:h,price_change_percentage_24h:change,price_change_percentage_7d_in_currency:w,market_cap,total_volume,market_cap_rank,ath_change_percentage}));
  // CoinGecko's shared public rate limit can temporarily reject a browser.
  // Retain FYNX's dated, ID-bearing snapshot. A separate supply count may be
  // joined only on a unique match of both token name and ticker.
  async function tokens(withSupply=false) {
    const live=await optional(prices());
    if(live?.data?.length)return {...live,provider:'CoinGecko'};
    const {data:backup}=await snapshot();
    const supplemental=withSupply&&await optional(read('https://api.coinpaprika.com/v1/tickers',r=>r.map(({symbol,name,total_supply,max_supply})=>({symbol,name,total_supply,max_supply}))));
    const identity=x=>x.symbol.toUpperCase()+'|'+x.name.toUpperCase();
    const byName=new Map();
    for(const x of supplemental?.data||[]) {
      const id=identity(x);
      byName.set(id,byName.has(id)?null:x);
    }
    const data=fallback(backup).slice(0,250);
    for(const x of data) {
      x.circulating_supply=ratio(x.market_cap,x.current_price);
      const match=byName.get(identity(x));
      if(!match) continue;
      x.max_supply=match.max_supply>0?match.max_supply:null;
      x.total_supply=match.total_supply>0?match.total_supply:null;
    }
    return {data,at:stamp(backup.asOf),provider:'CoinGecko via FYNX'+(supplemental?' · CoinPaprika limits':''),snapshot:true,stale:backup.stale||Date.now()-Date.parse(backup.asOf)>day};
  }
  const sourceNames = {CAP:'CoinGecko',THEME:'CoinGecko',NEWS:'FYNX newsroom',FEAR:'Alternative.me via FYNX',STAB:'DefiLlama',DEFI:'DefiLlama',HELD:'CoinGecko',OMON:'Deribit',IVOL:'Deribit DVOL',GC:'US Treasury via FYNX',FXC:'ECB via Frankfurter',CHAIN:'Bitview via FYNX · mempool.space',HYPT:'Hyperliquid',SUP:'CoinGecko',REV:'DefiLlama · CoinGecko',TOKN:'CoinGecko'};
  const providers = {
    'CoinGecko':'https://www.coingecko.com/',
    'CoinPaprika':'https://coinpaprika.com/',
    'DefiLlama':'https://defillama.com/',
    'Alternative.me':'https://alternative.me/crypto/fear-and-greed-index/',
    'US Treasury':'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/TextView?type=daily_treasury_yield_curve',
    'SEC EDGAR':'https://www.sec.gov/edgar/search/',
    'Frankfurter':'https://frankfurter.dev/',
    'Deribit':'https://www.deribit.com/',
    'Bitview':'https://bitview.space/',
    'mempool.space':'https://mempool.space/',
    'Hyperliquid':'https://hyperliquid.gitbook.io/hyperliquid-docs/trading/fees'
  };
  function credit(node,provider,stamp) {
    const parts = provider.split(/(CoinGecko|CoinPaprika|DefiLlama|Alternative\.me|US Treasury|SEC EDGAR|Frankfurter|Deribit|Bitview|mempool\.space|Hyperliquid)/);
    node.replaceChildren(...parts.map(name=>{
      if (!Object.hasOwn(providers,name)) return name;
      const a=el('a',name);
      a.href=providers[name]; a.target='_blank'; a.rel='noopener noreferrer'; a.title='Open '+name+' in a new tab';
      return a;
    }),stamp);
  }
  if (typeof module==='object' && module.exports) module.exports={options,supply,revenues,ratio,delta,allocation};
  if (typeof window==='undefined') return;
  window.FynxPerpResearch = ctx => {
    const {host,code,coin,state,PG,T} = ctx;
    const s = state[code] ||= {};
    if (s.linked !== coin && ['BTC','ETH'].includes(coin)) {
      if (['OMON','IVOL'].includes(code)) { s.asset = coin; delete s.expiry; }
      if (code==='HELD' && s.tab!=='SEC filings' && (s.linked || !s.tab)) s.tab = coin;
    }
    s.linked = coin;
    let generation = 0;
    const update = (key,val) => { s[key]=val; render(); };
    let pendingLinks=[];
    function activateSymbols() {
      if (!pendingLinks.length) return;
      const listed=ctx.markets();
      if (!listed.length) return;
      const symbols=new Map(listed.filter(q=>!q.coin.includes(':')).map(q=>[q.coin.toUpperCase(),q.coin]));
      const linked=[];
      for(const [label,cell] of pendingLinks) {
        if (!host.contains(cell)) continue;
        const contract=symbols.get(label)||symbols.get('K'+label);
        if (!contract || (contract.toUpperCase()!==label && contract[0]!=='k'))continue;
        const b=button(label,()=>ctx.pick(contract));
        b.prepend(el('small',String(linked.length+1),'ppr-ordinal'));
        b.title='Select '+contract+' perpetual'; cell.replaceWith(b);
        linked.push(contract);
      }
      ctx.rows?.(linked); pendingLinks=[];
    }
    // A saved multi-panel view can load CoinGecko before the first exchange
    // update. Enable links only once a matching perpetual is actually listed.
    const coinButton = symbol => {
      const label = symbol.toUpperCase(), cell=el('span',label);
      pendingLinks.push([label,cell]);
      return cell;
    };
    ctx.onTick?.(activateSymbols);
    async function render() {
      const current = ++generation, root = el('div',null,'ppr-panel'), tools = el('div',null,'pp-tools'), body = el('div',null,'ppr-body');
      const source = el('div',sourceNames[code],'ppr-source');
      root.append(tools,source,body); host.replaceChildren(root); pendingLinks=[];
      function tabs(labels,initial=labels[0],key='tab') {
        const value = labels.includes(s[key]) ? s[key] : initial;
        labels.forEach(label=>tools.append(button(label,()=>update(key,label),value===label)));
        return value;
      }
      const asset = () => tabs(['BTC','ETH'],coin==='ETH'?'ETH':'BTC','asset');
      const show = (...items) => {
        if (current!==generation) return;
        body.replaceChildren(...items.filter(Boolean));
        activateSymbols();
      };
      const asOf = (at, provider=sourceNames[code], stale=false) => {
        credit(source,provider,' · ' + (stale?'Stale · ':'') + (typeof at==='string'?at:'Read '+stamp(at)));
      };
      show(note('Loading '+sourceNames[code]+'…'));
      try {
        if (code === 'CAP') {
          const sort = tabs(['Largest','Gainers','Losers','Trending']);
          const [live,global,trending] = await Promise.all([optional(prices()),optional(read(cg+'global')),sort==='Trending'?optional(read(cg+'search/trending')):null]);
          if(current!==generation) return;
          const backup = !live && (await snapshot()).data, g = global?.data?.data;
          let list = live?.data || fallback(backup);
          const t = backup?.totals;
          asOf(live?.at || stamp(backup.asOf),live?'CoinGecko':'CoinGecko · FYNX snapshot',backup?.stale);
          if(sort==='Trending'&&trending) {
            const byId = new Map(list.map(r=>[r.id,r]));
            list = trending.data.coins.map(({item:i})=>byId.get(i.id) || {symbol:i.symbol,market_cap_rank:i.market_cap_rank,current_price:i.data?.price,price_change_percentage_24h:i.data?.price_change_percentage_24h?.usd});
          } else if(sort==='Gainers'||sort==='Losers') list = list.filter(x=>num(x.price_change_percentage_24h)).sort(descending(r=>(sort==='Gainers'?1:-1)*r.price_change_percentage_24h));
          show(sort==='Trending'&&!trending&&note('Search trends unavailable. Showing the largest coins by market cap.'),g||t ? metrics([g?'Global cap':'Sample cap',money(g?.total_market_cap?.usd??t?.total)],['24h',change(g?.market_cap_change_percentage_24h_usd)],['Volume',money(g?.total_volume?.usd??t?.volume)],['BTC share',pct(g?.market_cap_percentage?.btc??t?.btc)],['ETH share',pct(g?.market_cap_percentage?.eth??t?.eth)]):null,
            table(['Coin','Rank','USD','1h','24h','7d','30d','Cap','Vol 24h','vs high'],list.map(r=>[coinButton(r.symbol),r.market_cap_rank,price(r.current_price),change(r.price_change_percentage_1h_in_currency),change(r.price_change_percentage_24h),change(r.price_change_percentage_7d_in_currency),change(r.price_change_percentage_30d_in_currency),money(r.market_cap),money(r.total_volume),change(r.ath_change_percentage)])),
            note(sort==='Trending'&&trending?'CoinGecko search trends. Some coins have limited metrics.':list.length+' coins by market capitalization. Select a linked symbol to inspect its perpetual.'));
        } else if (code === 'THEME') {
          const sort = tabs(['Leaders','Laggards','By size']);
          const categories = await optional(read(cg+'coins/categories'));
          if (!categories) {
            const {data}=await snapshot();
            const names={l1:'Layer 1',l2:'Layer 2',stable:'Stablecoins',meme:'Meme coins',ai:'AI',depin:'DePIN',gaming:'Gaming',solana:'Solana',defi:'DeFi',rwa:'Real-world assets'};
            const themes=Object.entries(names).map(([id,label])=>{
              const rows=data.rows.filter(r=>r[11]?.includes(id)&&num(r[5])&&r[7]>0);
              const cap=sum(rows.map(r=>r[7]));
              return {label,cap,n:rows.length,leader:rows[0]?.[1],move:ratio(sum(rows.map(r=>r[7]*r[5])),cap)};
            }).filter(x=>x.n).sort(descending(x=>sort==='By size'?x.cap:(sort==='Leaders'?x.move:-x.move)));
            asOf(stamp(data.asOf),'CoinGecko via FYNX',data.stale);
            return show(table(['Theme','24h','Cap','Coins','Largest'],themes.map(x=>[x.label,change(x.move),money(x.cap),x.n,x.leader])),
              note('FYNX snapshot. Value-weighted 24h price moves within each theme. Coins may appear in multiple categories.'));
          }
          const {data,at}=categories;
          const rows = data.filter(x=>x.market_cap>=1e8 && x.volume_24h>=1e6 && num(x.market_cap_change_24h));
          rows.sort(descending(x=>sort==='By size'?x.market_cap:(sort==='Leaders'?1:-1)*x.market_cap_change_24h));
          asOf(at);
          show(table(['Theme','24h','Cap','Volume','Largest asset'],rows.slice(0,100).map(r=>[r.name,change(r.market_cap_change_24h),money(r.market_cap),money(r.volume_24h),r.top_3_coins_id?.[0]])),
            note('Up to 100 overlapping categories with at least $100M in value and $1M in volume. Change measures market cap.'));
        } else if (code === 'NEWS') {
          const cat = tabs(['Crypto','Macro','All']).toLowerCase();
          tools.append(button('Full reader',()=>PG.open('news',s.query?{q:s.query}:{cat})));
          let feed = await T.loadNews(cat);
          if(current!==generation) return;
          if (!feed?.items?.length && cat!=='all') {
            const all=await T.loadNews('all');
            if(current!==generation) return;
            if(all?.items?.length) feed={...all,allMarkets:true};
          }
          if (!feed?.items?.length) throw Error();
          const freshness=feed.allMarkets?'Desk unavailable · all headlines · ':feed.status==='cached'?'Cached · ':'';
          asOf(freshness+(feed.fetchedAt ? stamp(feed.fetchedAt):'Latest available stories'),sourceNames.NEWS,feed.status==='stale'||feed.stale);
          const search = el('input'), filter = el('div',null,'ppr-news');
          const publishers=[...new Set(feed.items.map(x=>x.source).filter(Boolean))].sort();
          if(!publishers.includes(s.publisher)) s.publisher='All sources';
          const bySource=select('Filter headlines by publisher',['All sources',...publishers],s.publisher,value=>{s.publisher=value;search.oninput();});
          search.type='search'; search.value=typeof s.query==='string'?s.query:''; search.placeholder='Headline or publisher'; search.setAttribute('aria-label',search.placeholder);
          search.oninput = () => {
            s.query = search.value;
            const q = search.value.toLowerCase().trim();
            const items = feed.items.filter(x=>(s.publisher==='All sources'||x.source===s.publisher)&&(x.title+' '+x.source).toLowerCase().includes(q));
            filter.replaceChildren(...(items.length ? items.map(h=>T.headlineRow(h)) : [note('No matching stories.')]));
          };
          search.oninput(); tools.append(bySource,search); show(filter);
        } else if (code === 'FEAR') {
          const range = tabs(['30D','90D','1Y'],'1Y'), {data} = await snapshot(), f = data.fear;
          const rows = f.history.filter(x=>num(x[1])).slice(-(range==='1Y'?365:parseInt(range))), vals=rows.map(x=>x[1]);
          if (!vals.length || !num(f.now)) throw Error();
          asOf(f.asOf,sourceNames.FEAR,data.stale||Date.now()-Date.parse(f.asOf)>2*day);
          show(metrics(['Now',f.now+' · '+f.label],['Prior',vals.at(-2)],['Week ago',f.week],['Month ago',f.month],['Low / high',Math.min(...vals)+' / '+Math.max(...vals)],['Days below',pct(share(vals.filter(x=>x<f.now).length,vals.length))]),
            plot(rows,'Bitcoin sentiment'),note('Daily scale from 0 (extreme fear) to 100 (extreme greed).'));
        } else if (code === 'HELD') {
          const mode = tabs(['BTC','ETH','SEC filings']);
          const holdings=mode==='SEC filings'?null:await optional(read(cg+'companies/public_treasury/'+(mode==='BTC'?'bitcoin':'ethereum')));
          if (!holdings?.data?.companies?.length) {
            if (current!==generation) return;
            const {data}=await read(crypto+'treasuries.json');
            asOf(stamp(data.generatedAt),'SEC EDGAR via FYNX',data.stale||Date.now()-Date.parse(data.generatedAt)>3*day);
            show(mode!=='SEC filings'&&note(mode+' counts unavailable from CoinGecko. Showing SEC filings for all crypto assets.'),
              note('Reported crypto fair value across assets. Each date is a company filing period end.'),
              table(['Company','Symbol','Fair value','Prior period','Reported at'],data.companies.map(r=>{
                const a=el('a',r.name); if (/^https:\/\/www\.sec\.gov\/Archives\//.test(r.url)) {a.href=r.url; a.target='_blank'; a.rel='noopener noreferrer';}
                return [a,r.ticker,money(r.value),money(r.before),r.end];
              })));
          } else {
            const {data:d,at}=holdings; asOf(at);
            show(metrics([mode+' held',format(d.total_holdings,1)],['Value',money(d.total_value_usd)],['Supply share',pct(d.market_cap_dominance)]),
              table(['Company','Ticker','Country',mode,'Value','Paid','vs cost'],d.companies.map(x=>[x.name,x.symbol,x.country,format(x.total_holdings),money(x.total_current_value_usd),x.total_entry_value_usd>0?money(x.total_entry_value_usd):blank,change(delta(x.total_current_value_usd,x.total_entry_value_usd))])),
              note('Public companies. Report dates vary. Missing cost basis is left blank.'));
          }
        } else if (code === 'STAB') {
          const [coins,history]=await Promise.all([
            read(stable+'stablecoins?includePrices=true',r=>r.peggedAssets.filter(x=>x.pegType==='peggedUSD' && x.circulating?.peggedUSD>0).map(x=>({
              name:x.symbol,value:x.circulating.peggedUSD,d:x.circulatingPrevDay?.peggedUSD,w:x.circulatingPrevWeek?.peggedUSD,m:x.circulatingPrevMonth?.peggedUSD,
              hl:x.chainCirculating?.['Hyperliquid L1']?.current?.peggedUSD,price:x.price,type:x.pegMechanism
            })).sort(descending(x=>x.value))),
            optional(read(stable+'stablecoincharts/all',r=>r.slice(-180).map(x=>[iso(+x.date*1000),x.totalCirculating?.peggedUSD])))
          ]);
          const rows=coins.data,total=sum(rows.map(x=>x.value));
          asOf(coins.at);
          show(metrics(['USD-pegged units',short(total)],['7d',change(delta(total,sum(rows.map(x=>x.w))))],['30d',change(delta(total,sum(rows.map(x=>x.m))))],['Hyperliquid L1',short(sum(rows.map(x=>x.hl)))]),
            history && plot(history.data,'Supply · 180d',short),
            table(['Coin','Supply','24h','7d','30d','Price $','Backing'],rows.slice(0,100).map(x=>[x.name,short(x.value),change(delta(x.value,x.d)),change(delta(x.value,x.w)),change(delta(x.value,x.m)),
              el('span',price(x.price),num(x.price)&&Math.abs(1-x.price)>.005?'pp-down':''),x.type])),
            note('USD pegs only. Red prices are over 0.5% from $1. Showing up to 100 by supply.'));
        } else if (code === 'DEFI') {
          const mode = tabs(['Apps','Chains','Fees','Volume','Exchanges']);
          if (mode==='Apps' || mode==='Chains') {
            const [data,history] = await Promise.all([mode==='Apps'?projects():read(llama+'v2/chains'),optional(read(llama+'v2/historicalChainTvl',r=>r.slice(-180).map(x=>[iso(x.date*1000),x.tvl])))]);
            asOf(data.at);
            const rows = (mode==='Apps'?data.data.apps:data.data).filter(x=>x.tvl>0).sort(descending(x=>x.tvl)).slice(0,100), values=history?.data.map(x=>x[1])||[];
            show(history && metrics(['Global TVL',money(values.at(-1))],['7d',change(delta(values.at(-1),values.at(-8)))],['30d',change(delta(values.at(-1),values.at(-31)))]),
              history && plot(history.data,'Total value locked',money),
              mode==='Apps' ? table(['Protocol','Category','TVL','24h','7d','30d'],rows.map(x=>[x.name,x.category,money(x.tvl),change(delta(x.tvl,x.tvlPrevDay)),change(delta(x.tvl,x.tvlPrevWeek)),change(delta(x.tvl,x.tvlPrevMonth))])) :
                table(['Chain','Token','TVL'],rows.map(x=>[x.name,x.tokenSymbol,money(x.tvl)])),
              note('Top 100 by value locked. Positions can overlap across protocols.'));
          } else if (mode==='Exchanges') {
            const {data,at}=await read(llama+'cexs'); asOf(at);
            show(table(['Exchange','Assets','Net 24h','Net 7d','Spot vol','Deriv vol','OI'],data.cexs.filter(x=>x.currentTvl>0).sort(descending(x=>x.currentTvl)).map(x=>[x.name,money(x.currentTvl),money(x.inflows_24h),money(x.inflows_1w),money(x.spotVolume),money(x.derivVolume),money(x.oi)])),note('Tracked exchange wallets only. Net flows in USD. Liabilities are excluded.'));
          } else {
            const {data,at}=await overview(mode==='Fees'?'fees':'dexs'); asOf(at);
            show(table(['Protocol',mode+' 24h','7d','30d','vs prior 30d'],data.filter(x=>x.total24h>0).sort(descending(x=>x.total24h)).slice(0,100).map(x=>[x.name,money(x.total24h),money(x.total7d),money(x.total30d),change(delta(x.total30d,x.total60dto30d))])),
              note(mode==='Fees'?'Gross fees paid by users. See REV for protocol revenue.':'Decentralized exchange volume in USD.'));
          }
        } else if (code === 'SUP') {
          const mode=tabs(['Largest','Supply gap','Most circulating']);
          const px=await tokens(true);
          asOf(px.at,px.provider,px.stale);
          const rows = px.data.map(x=>({x,...supply(x)})).sort(descending(r=>mode==='Largest'?r.x.market_cap:mode==='Supply gap'?r.gap:r.fraction));
          show(table(['Coin','USD','Cap','FDV','Circulating','Gap','Vol days','Max units'],rows.map(({x,fraction,gap})=>[
            coinButton(x.symbol),price(x.current_price),money(x.market_cap),money(dilutedValue(x)),pct(fraction),money(gap),format(ratio(gap,x.total_volume),1),short(x.max_supply)])),
            note((px.snapshot?'Snapshot circulation uses cap ÷ price. ':'')+'FDV uses maximum supply or total supply × spot. Gap measures units outside circulation at spot. Volume days divide that gap by 24h volume.'));
        } else if (code === 'REV') {
          const mode=tabs(['Revenue','Low multiple','Holders']);
          const [rev,pr,holder,px] = await Promise.all([overview('fees','dailyRevenue'),projects(),optional(overview('fees','dailyHoldersRevenue')),tokens()]);
          asOf(rev.at,px.snapshot?'DefiLlama · FYNX snapshot '+px.at:sourceNames.REV,px.stale);
          const rows=revenues(rev.data,pr.data,holder?.data,px.data);
          rows.sort(descending(x=>mode==='Holders'?x.toHolders:mode==='Low multiple'?x.multiple>0?-x.multiple:null:x.amount));
          show(table(['Coin','Project','30d','Change','Cap','Cap / rev','FDV / rev','Holders 30d'],rows.map(x=>[
            coinButton(x.symbol),x.name,money(x.amount),change(x.change),money(x.cap),multiple(x.multiple),multiple(x.diluted),money(x.toHolders)])),
            note('Revenue equals fees less supply-side costs. Multiples use 30 days × 365/30. Protocols grouped by project and matched by CoinGecko ID in the top 250. Holders includes buybacks, burns and payouts.'));
        } else if (code === 'TOKN') {
          const symbol=coin.replace(/^k(?=[A-Z])/,'').toUpperCase(), metric=tabs(['Supply','Revenue']);
          if(coin.includes(':')) return show(note('Token data is unavailable for this venue contract. Select a crypto perpetual.'),button('Largest coins',()=>ctx.open('CAP')));
          const px=await tokens(true), matches=px.data.filter(x=>x.symbol.toUpperCase()===symbol);
          asOf(px.at,px.provider,px.stale);
          if (!matches.length) return show(note('No token match among the 250 largest CoinGecko assets for '+symbol+'.'),button('Largest coins',()=>ctx.open('CAP')));
          if (matches.length>1) tools.append(select('Token identity',['Choose token',...matches.map(x=>x.id)],s.id,id=>update('id',id)));
          const x = matches.length===1 ? matches[0] : matches.find(x=>x.id===s.id);
          if(!x) return show(note('Multiple tokens share this symbol. Select the matching CoinGecko ID.'));
          const {fraction,gap} = supply(x), oi = ctx.markets().find(r=>r.coin===coin)?.oi;
          if (metric==='Revenue') {
            const [rev,pr,holder] = await Promise.all([overview('fees','dailyRevenue'),projects(),optional(overview('fees','dailyHoldersRevenue'))]);
            asOf(rev.at,sourceNames.REV);
            const rows=revenues(rev.data,pr.data,holder?.data,[x]);
            show(note(x.name+' · '+x.id),rows.length?table(['Project','Revenue 30d','Change','Cap / rev','Holders 30d'],rows.map(r=>[r.name,money(r.amount),change(r.change),multiple(r.multiple),money(r.toHolders)])):note('No positive 30-day project revenue matched this token ID.'),
              note('Multiple uses market cap divided by annualized 30-day revenue.'),button('Compare projects',()=>ctx.open('REV')));
          } else {
            const stats=metrics([x.name+' · USD',price(x.current_price)],['Cap',money(x.market_cap)],['FDV',money(dilutedValue(x))],['Circulating',short(x.circulating_supply)],['Max supply',short(x.max_supply)],['Circulating %',pct(fraction)],['Gap',money(gap)],['Perp OI / cap',pct(share(oi,x.market_cap))]);
            if (px.snapshot && x.id!=='bitcoin') return show(stats,note('Dated market snapshot. Circulating units use market cap divided by spot price. Daily history is unavailable.'),button('Compare supply',()=>ctx.open('SUP')));
            show(stats,note('Reading daily supply…'));
            if(current!==generation) return;
            const chain=x.id==='bitcoin'&&await optional(read(crypto+'onchain/supply.json'));
            if(current!==generation) return;
            const hist = chain ? {data:chain.data.values.map((v,i)=>[iso(Date.parse(chain.data.start)+i*day),v]).filter(x=>x[1]>0).slice(-366)} : !px.snapshot&&await optional(read(cg+'coins/'+encodeURIComponent(x.id)+'/market_chart?vs_currency=usd&days=365&interval=daily',r=>{
              const prices = new Map(r.prices);
              return r.market_caps.filter(([t,v])=>v>0 && prices.get(t)>0).map(([t,v])=>[iso(t),v/prices.get(t)]);
            }));
            const history=hist?.data||[], end=history.at(-1), past=n=>history.findLast(r=>r[0]<=iso(Date.parse(end?.[0])-n*day))?.[1];
            show(stats,history.length ? metrics(['Supply 30d',change(delta(end[1],past(30)))],['Supply '+Math.round((Date.parse(end[0])-Date.parse(history[0][0]))/day)+'d',change(delta(end[1],history[0][1]))]) : null,
              plot(history,chain?'Bitcoin supply · on-chain':'Implied circulating units',short),
              note(chain ? 'Bitview via FYNX (CC BY 4.0) · '+(chain.data.stale?'stale · ':'')+chain.data.asOf+'. On-chain issuance can differ from circulating supply.' :
                'Supply history divides market cap by spot price. Revisions can change this figure. Gap uses maximum or total supply less circulating units.'));
          }
        } else if (code === 'HYPT') {
          const mode=tabs(['Supply','Buybacks','Staking']);
          const user='0x'+'fe'.repeat(20);
          if (mode==='Staking') {
            const rows=await ctx.info({type:'validatorSummaries'}); asOf(Date.now());
            const active=rows.filter(x=>x.isActive&&!x.isJailed), stake=sum(active.map(x=>x.stake));
            show(metrics(['Active stake · HYPE',num(stake)?short(stake/1e8):blank],['Active validators',active.length],['Listed',rows.length]),
              table(['Validator','HYPE','Stake %','Commission','Uptime 7d','Status'],rows.sort(descending(x=>x.stake)).map(x=>{
                const week=x.stats?.find(v=>v[0]==='week')?.[1];
                return [x.name||x.validator,short(x.stake/1e8),active.includes(x)?pct(share(x.stake,stake)):blank,pct(+x.commission*100),pct(+week?.uptimeFraction*100),x.isJailed?'Jailed':x.isActive?'Active':'Inactive'];
              })));
          } else {
            const meta=await ctx.info({type:'spotMeta'}), h=meta.tokens.find(x=>x.name==='HYPE');
            if(current!==generation) return;
            if(mode==='Supply') {
              const detail=await ctx.info({type:'tokenDetails',tokenId:h.tokenId}); asOf(Date.now());
              const px=+detail.markPx,max=+detail.maxSupply;
              const parts=allocation(detail,user), segments=el('div',null,'ppr-allocation');
              const fills=['var(--pp-up)','var(--pp-muted)','var(--pp-accent)','var(--pp-fg)','var(--or)','var(--pp-down)'];
              const rows=parts.map(([name,v],i)=>{
                const color=fills[i%fills.length],segment=el('span'), label=el('span',name,'ppr-slice');
                segment.style.width=share(v,max)+'%'; segment.style.background=color;
                segment.title=name+' · '+pct(share(v,max)); segments.append(segment);
                label.style.borderColor=color;
                return [label,format(v,1),pct(share(v,max)),money(v*px)];
              });
              show(metrics(['Spot mark','$'+price(px)],['Market value',money(+detail.circulatingSupply*px)],['Fully diluted',money(max*px)]),
                segments,
                table(['Allocation','HYPE','Share of max','At mark'],rows),
                note('Total '+format(+detail.totalSupply,0)+' of '+format(max,0)+' maximum HYPE. Hyperliquid excludes listed wallets from circulating supply.'));
            } else {
              const pair=meta.universe.find(r=>r.tokens[0]===h.index && r.tokens[1]===0);
              if(!pair) throw Error();
              const fills=await ctx.info({type:'userFills',user}); asOf(Date.now());
              const rows=fills.filter(r=>r.coin===pair.name && r.side==='B' && +r.px>0 && +r.sz>0).sort(descending(x=>x.time));
              const quantity=sum(rows.map(x=>+x.sz)), amount=sum(rows.map(x=>x.px*x.sz));
              let running=0;
              const series=[...rows].reverse().map(x=>[stamp(x.time),running+=+x.sz]);
              show(metrics(['HYPE bought',short(quantity)],['Cost · USDC',short(amount)],['VWAP',price(ratio(amount,quantity))],['Purchases',rows.length]),
                plot(series,'Cumulative HYPE · by fill',short),
                note('Assistance Fund · HYPE/USDC purchases in the last '+fills.length+' fills since '+stamp(fills.at(-1)?.time)+'. Latest 100 purchases below.'),
                table(['UTC','Price','HYPE','USDC'],rows.slice(0,100).map(x=>[stamp(x.time),price(+x.px),format(+x.sz),format(x.px*x.sz)])));
            }
          }
        } else if (code === 'CHAIN') {
          const mode = tabs(['Blocks','Mining pools']);
          const [mining,blocks,mempool] = await Promise.all([optional(read(crypto+'mining.json')),optional(read('https://mempool.space/api/blocks')),optional(read('https://mempool.space/api/mempool'))]);
          if (!mining && !blocks) throw Error();
          const m=mining?.data, latest=blocks?.data?.[0]?.height??m?.height;
          asOf([m?'Bitview via FYNX '+stamp(m.generatedAt)+(m.stale?' · stale':''):null,blocks?'mempool.space read '+stamp(blocks.at):null].filter(Boolean).join(' · '),'BTC');
          const week=m?.pools?.week;
          show(metrics(['Block',format(latest)],['Hash rate',num(m?.hashrate)?format(m.hashrate/1e18,1)+' EH/s':blank],['Difficulty',short(m?.difficulty)],['Next estimate',change(m?.next?.change)],['Blocks to halving',num(latest)?format(210000-latest%210000):blank],['Next block',num(m?.fees?.fastestFee)?m.fees.fastestFee+' sat/vB':blank],['Waiting',format(mempool?.data?.count)]),
            mode==='Blocks' ? (blocks ? table(['Height','Mined · UTC','Transactions','MB'],blocks.data.map(x=>[format(x.height),stamp(x.timestamp*1000),format(x.tx_count),format(x.size/1e6)])) : note('Recent blocks unavailable.')) :
              (week ? table(['Pool · 7d','Blocks','Share'],week.list.map(([name,n])=>[name,format(n),pct(share(n,week.blocks))])) : note('Pool data unavailable.')),
            m?.adjustments && plot(m.adjustments.slice(0,26).reverse().map(x=>[x[0],x[2]]),'Difficulty',short),
            note('Mining data from Bitview (CC BY 4.0). Fee and retarget estimates may change.'));
        } else if (code === 'GC') {
          let curve=T.curveChart('US',{W:560,H:126});
          if (!curve) {
            // The desk fetch can still be pending when a saved layout opens.
            const {data}=await read('https://raw.githubusercontent.com/EA-LA/FYNX-web/macro-data/desk.json');
            curve={curve:data.curves.US,view:T.M.curveView(data.curves.US)};
          }
          const {rows,latestDate} = curve.view, hist=curve.curve.history, last=hist.at(-1).values, before=hist.at(-2)?.values;
          const bp=(a,b)=>num(a)&&num(b)?Math.round((a-b)*100):null;
          const mode=tabs(['Curve','3M','2Y','10Y','30Y']);
          asOf(latestDate,sourceNames.GC,Date.now()-Date.parse(latestDate)>5*day);
          tools.append(button('Macro desk',()=>PG.open('macro')));
          show(metrics(['10Y − 2Y',change(bp(last['10Y'],last['2Y']),' bp')],['10Y − 3M',change(bp(last['10Y'],last['3M']),' bp')]),
            mode==='Curve' ? curve.chart || plot(rows.map(x=>[x.tenor,x.value]),'Treasury yield',pct) :
              plot(hist.map(x=>[x.date,x.values[mode]]),mode+' Treasury',pct),
            table(['Tenor','Yield','1 day bp','1 week bp','1 month bp'],rows.map(x=>[x.tenor,pct(x.value),change(bp(x.value,before?.[x.tenor]),''),change(x.weekChangeBp,''),change(x.monthChangeBp,'')])),
            note('Treasury daily closes. One basis point is 0.01 percentage points.'+(mode==='Curve' && curve.chart?' Dashed line shows the previous month.':'')));
        } else if (code === 'FXC') {
          const ccys=['USD','EUR','JPY','GBP','CHF','CAD','AUD','NZD'];
          const {data} = await read('https://api.frankfurter.dev/v2/providers/ecb/rates?base=EUR&quotes=USD,JPY,GBP,CHF,CAD,AUD,NZD&from='+iso(Date.now()-100*day));
          const rates=new Map();
          for(const r of data) {
            if (!rates.has(r.date)) rates.set(r.date,{EUR:1});
            if (r.base==='EUR' && ccys.includes(r.quote)) rates.get(r.date)[r.quote]=r.rate;
          }
          const dates=[...rates.keys()].sort(), latest=dates.at(-1);
          if (!latest) throw Error();
          asOf(latest,sourceNames.FXC,Date.now()-Date.parse(latest)>5*day);
          const base=s.base||'EUR',quote=s.quote||'USD';
          const swap=(a,b)=>{s.base=a; update('quote',b);};
          tools.append(select('Base currency',ccys,base,v=>swap(v,v===quote?base:quote)),button('⇄',()=>swap(quote,base)),select('Quote currency',ccys,quote,v=>swap(v===base?quote:base,v)));
          tools.querySelector('button').setAttribute('aria-label','Invert currency pair');
          const rate=(date,a,b)=>ratio(rates.get(date)?.[b],rates.get(date)?.[a]);
          const matrix=table(['1 unit',...ccys],ccys.map(a=>[a,...ccys.map(b=>{
            if(a===b)return '·';
            const v=rate(latest,a,b), d=delta(v,rate(dates.at(-2),a,b)), cell=button(price(v),()=>swap(a,b),a===base&&b===quote);
            cell.title=a+'/'+b+' · 1d '+pct(d); cell.setAttribute('aria-label',cell.title+' · '+price(v));
            if(d>0||d<0)cell.classList.add(d>0?'pp-up':'pp-down');
            return cell;
          })]));
          const pair=dates.map(t=>[t,rate(t,base,quote)]);
          show(plot(pair,base+'/'+quote,price),matrix,note('One unit of the row currency in column units. Colors show the daily change. Select a pair for its history.'),
            table(['Date',base+'/'+quote,'Move'],pair.map(([date,n],i)=>[date,price(n),change(delta(n,pair[i-1]?.[1]))]).reverse()));
        } else if (code === 'OMON') {
          const currency=asset();
          const {data:d,at}=await optionBook(currency);
          const times=[...d.expiries.keys()].filter(t=>t>Date.now()).sort((a,b)=>a-b);
          if (!times.length) throw Error();
          const labels=['All expiries',...times.map(iso)];
          const expiry=labels.includes(s.expiry)?s.expiry:labels[0];
          tools.append(select('Option expiry',labels,expiry,value=>update('expiry',value)));
          asOf(d.time ? stamp(d.time):at);
          const all=times.map(t=>({date:iso(t),...d.expiries.get(t)}));
          const calls=sum(all.map(x=>x.calls)), puts=sum(all.map(x=>x.puts));
          const selected=all.find(x=>x.date===expiry);
          show(metrics([currency+' · USD',price(d.index)],['Call OI',short(calls)],['Put OI',short(puts)],['Put / call',format(ratio(puts,calls))]),
            selected ? table(['Call OI','Call IV','Call mark','Strike $','Put mark','Put IV','Put OI'],selected.strikes.map(x=>[short(x.C?.open_interest),pct(x.C?.mark_iv),price(x.C?.mark_price),el('strong',format(x.strike)),price(x.P?.mark_price),pct(x.P?.mark_iv),short(x.P?.open_interest)])) :
              table(['Expiry','Calls','Puts','P / C','ATM IV','Max pain $','vs price'],all.map(x=>[button(x.date,()=>update('expiry',x.date)),short(x.calls),short(x.puts),format(ratio(x.puts,x.calls)),pct(x.iv),price(x.pain),change(delta(x.pain,d.index))])),
            note('OI and option marks in '+currency+'. ATM IV averages available sides at the nearest strike. Max pain minimizes intrinsic payouts across reported open interest. Select an expiry for strikes.'));
        } else if (code === 'IVOL') {
          const currentAsset=asset(), mode=tabs(['By expiry','History']);
          const [btc,eth] = await Promise.all(['BTC','ETH'].map(x=>optional(read(deribit+'get_index_price?index_name='+x.toLowerCase()+'dvol_usdc',r=>r.result.index_price))));
          if (!num(btc?.data) && !num(eth?.data)) throw Error();
          asOf(Math.min(btc?.at??Infinity,eth?.at??Infinity));
          const header=metrics(...[['BTC',btc?.data],['ETH',eth?.data]].flatMap(([symbol,v])=>[
            [symbol+' DVOL',pct(v)],[symbol+' daily σ',pct(v/Math.sqrt(365))]
          ]));
          const caption=note('DVOL measures annualized 30-day implied volatility. Daily σ divides that figure by √365.');
          show(header,caption,note('Reading volatility observations…'));
          if(current!==generation) return;
          if (mode==='History') {
            const history=await volatility(currentAsset), values=history.map(x=>x[1]), now=currentAsset==='BTC'?btc?.data:eth?.data;
            if(!values.length)return show(header,caption,note('Deribit DVOL history is unavailable. Choose By expiry to inspect the current implied volatility curve.'));
            show(header,plot(history,currentAsset+' DVOL daily close',pct),
              metrics(['7d ago',pct(values.at(-8))],['30d ago',pct(values.at(-31))],['Low',pct(Math.min(...values))],['High',pct(Math.max(...values))],['Days below',num(now)?pct(share(values.filter(x=>x<now).length,values.length)):blank]),
              caption,note('Statistics over '+values.length+' daily observations.'));
          } else {
            const book=await optional(optionBook(currentAsset));
            if (!book) return show(header,caption,note('Option expiries unavailable.'));
            const rows=[...book.data.expiries].sort(([a],[b])=>a-b).map(([t,x])=>[iso(t),x.iv]);
            show(header,plot(rows,currentAsset+' at-the-money IV · by expiry',pct),
              table(['Expiry','ATM IV','Call OI','Put OI'],[...book.data.expiries].sort(([a],[b])=>a-b).map(([t,x])=>[button(iso(t),()=>{state.OMON={asset:currentAsset,linked:currentAsset,expiry:iso(t)}; ctx.open('OMON',currentAsset);}),pct(x.iv),short(x.calls),short(x.puts)])),
              caption,note('Curve uses the nearest strike to the index and equally spaced expiries.'));
          }
        }
      } catch(error) {
        if (current!==generation) return;
        const detail=/^HTTP \d+$/.test(error?.message)?' ('+error.message+')':'';
        show(note(sourceNames[code]+' data unavailable'+detail+'. Refresh to try again.'),button('Retry',render));
      }
    }
    render();
    return ()=>{generation++;};
  };

  function allocation(detail,user) {
    const max=+detail.maxSupply, total=+detail.totalSupply, circulating=+detail.circulatingSupply;
    if (!(max>0 && total>0 && circulating>0 && max>=total && total>=circulating)) throw Error();
    const rows=[['Circulating',circulating]];
    if (detail.futureEmissions>0) rows.push(['Future emissions',+detail.futureEmissions]);
    for (const [address,size] of detail.nonCirculatingUserBalances||[]) {
      if (!(size>0) || !num(+size) || typeof address!=='string') continue;
      const label=address===user?'Assistance Fund':address.slice(0,6)+'…'+address.slice(-4);
      rows.push([label,+size]);
    }
    const remainder=total-sum(rows.map(x=>x[1]));
    if (remainder < -0.001) throw Error();
    if (remainder > 0.001) rows.push(['Other non-circulating',remainder]);
    if (max>total) rows.push(['Max less total',max-total]);
    return rows;
  }
  function supply(x) {
    const limit=x.max_supply>0?x.max_supply:x.total_supply;
    const valid=num(limit)&&limit>0&&num(x.circulating_supply)&&x.circulating_supply>=0&&limit>=x.circulating_supply;
    return {fraction:valid?share(x.circulating_supply,limit):null,gap:valid&&num(x.current_price)&&x.current_price>0?(limit-x.circulating_supply)*x.current_price:null};
  }
  function dilutedValue(x) {
    const units=x.max_supply>0?x.max_supply:x.total_supply;
    return units>0&&x.current_price>0?units*x.current_price:null;
  }
  function projects() {
    return read(llama+'lite/protocols2',r=>({
      apps:r.protocols.map(({name,category,tvl,tvlPrevDay,tvlPrevWeek,tvlPrevMonth,defillamaId,geckoId})=>({name,category,tvl,tvlPrevDay,tvlPrevWeek,tvlPrevMonth,id:defillamaId,geckoId})),
      parents:r.parentProtocols.map(({id,name,gecko_id})=>({id,name,geckoId:gecko_id}))
    }));
  }
  function overview(type,metric) {
    const url=llama+'overview/'+type+'?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true'+(metric?'&dataType='+metric:'');
    return read(url,r=>r.protocols.map(({id,parentProtocol,name,total24h,total7d,total30d,total60dto30d})=>({id,parentProtocol,name,total24h,total7d,total30d,total60dto30d})));
  }
  const multiple=v=>num(v)?format(v,1)+'×':blank;
  function revenues(rev,projects,holders,quotes) {
    const entries=new Map([...projects.apps,...projects.parents].map(x=>[x.id,x]));
    const byId=new Map(quotes.map(x=>[x.id,x]));
    const grouped=rows=>{
      const groups=new Map();
      for(const x of rows||[]) {
        const id=x.parentProtocol||x.id;
        if(!groups.has(id)) groups.set(id,[]);
        groups.get(id).push(x);
      }
      return groups;
    };
    const output=[], holderGroups=grouped(holders);
    for(const [id,rows] of grouped(rev)) {
      const project=entries.get(id), quote=byId.get(project?.geckoId);
      const amount=sum(rows.map(x=>x.total30d)), previous=sum(rows.map(x=>x.total60dto30d));
      if(!quote || !(amount>0))continue;
      const annual=amount*365/30;
      output.push({symbol:quote.symbol,name:project.name,cap:quote.market_cap,amount,change:delta(amount,previous),
        multiple:ratio(quote.market_cap,annual),diluted:ratio(dilutedValue(quote)??quote.fully_diluted_valuation,annual),toHolders:sum((holderGroups.get(id)||[]).map(x=>x.total30d))});
    }
    return output;
  }

  function options(list,currency,now=Date.now()) {
    const months='JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
    const groups=new Map(), expiries=new Map();
    let index,time;
    for(const r of list) {
      if(!r) continue;
      const m=/^(BTC|ETH)-(\d{1,2})([A-Z]{3})(\d{2})-(\d+(?:\.\d+)?)-([CP])$/.exec(r.instrument_name);
      if(!m||m[1]!==currency||months.indexOf(m[3])<0)continue;
      const t=Date.UTC(2000+Number(m[4]),months.indexOf(m[3]),Number(m[2]),8),strike=Number(m[5]);
      if(t<=now || new Date(t).getUTCDate()!==Number(m[2]) || !num(strike) || !(strike>0))continue;
      if (!num(r.open_interest) || r.open_interest<0) continue;
      if(!groups.has(t))groups.set(t,new Map());
      const g=groups.get(t);
      if(!g.has(strike))g.set(strike,{strike});
      g.get(strike)[m[6]]=r;
      if (num(r.estimated_delivery_price) && r.estimated_delivery_price>0 && (!time||time<r.creation_timestamp)) { index=r.estimated_delivery_price; time=r.creation_timestamp; }
    }
    for(const [t,g] of groups) {
      const strikes=[...g.values()].sort((a,b)=>a.strike-b.strike);
      const calls=sum(strikes.map(x=>x.C?.open_interest)), puts=sum(strikes.map(x=>x.P?.open_interest));
      let pain,nearest,best=Infinity;
      for(const x of strikes) {
        if(index && (!nearest || Math.abs(index-x.strike)<Math.abs(index-nearest.strike))) nearest=x;
        if(!(calls>0 || puts>0))continue;
        const payout=strikes.reduce((v,r)=>v+Math.max(x.strike-r.strike,0)*(r.C?.open_interest||0)+Math.max(r.strike-x.strike,0)*(r.P?.open_interest||0),0);
        if(payout<best) { best=payout; pain=x.strike; }
      }
      const iv=[nearest?.C?.mark_iv,nearest?.P?.mark_iv].filter(num);
      expiries.set(t,{calls,puts,strikes,pain,iv:ratio(sum(iv),iv.length)});
    }
    return {expiries,index,time};
  }
  function optionBook(currency) {
    return read(deribit+'get_book_summary_by_currency?currency='+currency+'&kind=option',r=>options(r.result,currency));
  }
  async function volatility(currency) {
    const end=Math.floor(Date.now()/60000)*60000;
    const response=await optional(read(deribit+'get_volatility_index_data?currency='+currency+'&start_timestamp='+(end-365*day)+'&end_timestamp='+end+'&resolution=1D',
      r=>r.result.data.map(x=>[iso(x[0]),x[4]]).filter(x=>num(x[1])).slice(-365)));
    return response?.data||[];
  }
  // Use the same dated asset universe and token identity rules for DES and TOKN.
  window.FynxPerpResearch.tokenSummary = async coin => {
    const px=await tokens(true), symbol=coin.replace(/^k(?=[A-Z])/,'').toUpperCase();
    const matches=px.data.filter(x=>x.symbol.toUpperCase()===symbol);
    const source=el('div');
    credit(source,px.provider,' · '+(px.stale?'Stale · ':'')+(px.snapshot?'Snapshot · circulation estimated from market cap and spot · '+px.at:'Read '+stamp(px.at)));
    return {x:matches.length===1?matches[0]:null,source};
  };
})();
