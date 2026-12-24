(() => {
  'use strict';
  const {D,C,el,$,finite,div,p,btn,link,field,count,get,set,status,select,search,tools,chipBar,amount,tone,pct,note,csv,table,spark,chart,source,boot,page,host}=window.FynxDiscovery;
  const S=window.FynxScreener, symbols=new Map();
  const key=k=>'fynx.market.'+k+'.1';
  const saved=k=>{const obj=D.store.get(key(k),{});return obj && typeof obj==='object' && !Array.isArray(obj)?obj:{};};
  const stored=D.store.get(key('stars'),[]);
  const stars=new Set(Array.isArray(stored)?stored.filter(s=>typeof s==='string'):[]);
  const positions=saved('positions'),views=saved('views'),targets=saved('targets');
  function store(k,v){if(!D.store.set(key(k),v))status('Storage blocked. Changes will last only until this page closes.');}
  let scan,facts,hist,markets,stocks,funds,details,watchRender;
  const usd=v=>finite(v)?'$'+(v>0&&v<0.0001?v.toPrecision(3):D.price(v)):'—';
  const dateLimit=(date,n)=>new Date(Date.parse(date)-n*86400000).toISOString().slice(0,10);
  const quoteURL=s=>'/markets/trending?symbol='+encodeURIComponent(s);
  const compareURL=list=>'/markets/compare?symbols='+encodeURIComponent(list.join(','));
  const assetLink=r=>link(r.symbol,quoteURL(r.symbol));
  const tick=r=>el('span',{class:'md-name'},assetLink(r),el('small',null,r.name));
  const metric=(label,value,detail='')=>div('md-stat',el('span',null,label),el('strong',null,value),el('small',null,detail));
  const available=(data,k)=>data && Object.hasOwn(data,k)?data[k]:null;
  const choices=(items,def)=>items.some(([k])=>k===def)?def:items[0][0];
  function star(r) {
    const s=r.symbol,on=stars.has(s);
    return btn(on?'★':'☆',()=>{
      if(on)stars.delete(s);else stars.add(s);
      status(on?s+' unstarred. Positions and targets are kept separately.':s+' saved to My market watchlist.');
      store('stars',[...stars]);
      if(page==='watchlist')watchRender();
      else for(const node of host.querySelectorAll('[data-star]'))if(node.dataset.star===s)node.replaceWith(star(r));
    },'md-star',{'data-star':s,'aria-label':'Watch '+s,'aria-pressed':String(on),title:'Watch '+s});
  }
  function dated(r) {
    if(r.kind==='market')return r.history||[];
    const a=available(hist?.prices,r.symbol.replace('.','-'));
    if(a)return a.flatMap((v,i)=>finite(v)?[[hist.dates[i],v]]:[]);
    const q=available(markets?.quotes,r.symbol);
    return q?.currency==='USD'?q.history||[]:[];
  }
  function picker(onPick,filter,placeholder) {
    const results=div('md-results'),input=el('input',{type:'search',placeholder,autocomplete:'off',maxlength:65,'aria-label':placeholder});
    const container=div('md-pick',input,results);
    const close=()=>results.replaceChildren();
    input.oninput=()=>{
      const q=input.value.toUpperCase().trim();
      close();if(!q)return;
      const hits=[...symbols.values()].filter(r=>filter(r)&&(r.symbol.includes(q)||r.name.toUpperCase().includes(q)));
      const score=s=>s===q?0:s.startsWith(q)?1:2;
      hits.sort((a,b)=>score(a.symbol)-score(b.symbol)||(b.cap||0)-(a.cap||0));
      for(const r of hits.slice(0,8))results.append(btn(el('span',null,el('b',null,r.symbol),' · '+r.name),()=>{input.value='';close();onPick(r);}));
      if(!hits.length)results.append(p('No matching symbol in this feed.'));
    };
    container.onkeydown=e=>{
      const buttons=[...results.querySelectorAll('button')],i=buttons.indexOf(document.activeElement);
      if(e.key==='Escape'){close();input.focus();}
      if(e.key==='Enter'&&e.target===input){e.preventDefault();buttons[0]?.click();}
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();(buttons[i+(e.key==='ArrowDown'?1:-1)]||input).focus();}
    };
    container.onfocusout=e=>{if(!container.contains(e.relatedTarget))setTimeout(()=>{if(!container.contains(document.activeElement))close();},180);};
    return container;
  }
  function marketStrip() {
    const strip=div('md-strip');
    for(const s of ['^GSPC','^IXIC','^DJI','^RUT','^VIX','GC=F','BTC-USD']) {
      const q=markets?.quotes?.[s];if(!q?.history?.length)continue;
      const a=link(el('b',null,q.name),compareURL([s]));
      a.append(div('md-striprow',el('strong',null,D.price(q.price)),spark(q.history.slice(-22).map(v=>v[1]))),div('md-striprow',pct(q.changePercent),el('small',null,(q.stale?'Older · ':'')+q.asOf?.slice(0,10))));
      strip.append(a);
    }
    if(strip.children.length)host.append(strip);
  }
  function metadata() {
    const age=div('md-stamps',note('Nasdaq stocks · delayed · retrieved',scan.stocks.asOf,scan.stocks.stale));
    if(['compare','watchlist','trending'].includes(page)&&scan.etfs)age.append(note('ETFs',scan.etfs.asOf,scan.etfs.stale));
    if(facts)age.append(note('SEC annual figures · '+facts.year,facts.generatedAt,facts.stale,72));
    if(hist)age.append(el('span',{class:hist.stale||Date.now()-Date.parse(hist.dates.at(-1))>4*864e5?'md-warn':''},'Yahoo Finance · history through '+hist.dates.at(-1)+(hist.stale?' · last available':'')));
    host.append(age);
  }
  async function news(box,r) {
    const all='/tools/symbol-news?q='+encodeURIComponent(r.symbol);
    const head=div('md-between',el('h3',null,r.symbol+' in the news'),link('More coverage →',all));
    box.replaceChildren(head,p('Checking recent reporting…'));
    try {
      const result=await D.getJSON('https://us-central1-fynx-c7a28.cloudfunctions.net/webMarketFeed?'+new URLSearchParams({kind:'symbol',q:r.symbol,windowHours:'168'}),18000);
      if(result.query?.toUpperCase()!==r.symbol||!Array.isArray(result.items))throw Error('No matching feed');
      window.FYNXNewsReaderData?.remember(result.items);
      const articles=[];
      for(const item of result.items) {
        const t=Date.parse(item.pubDate||item.publishedAt);
        if(!finite(t)||t>Date.now()+300000||t<Date.now()-7*864e5||!item.title)continue;
        const href=window.FYNXNewsReaderData?.href(item);
        if(!href||!/^\/(news\/article\?|intelligence\/)/.test(href))continue;
        articles.push(div('md-report',link(item.title,href),el('small',null,(item.source||'Publisher')+' · '+D.stamp(new Date(t).toISOString()))));
        if(articles.length===3)break;
      }
      box.replaceChildren(head,...(articles.length?articles:[p('No matched headlines in the past seven days.')]));
    }catch{box.replaceChildren(head,p('Headlines couldn’t be retrieved.'),btn('Retry headlines',()=>news(box,r)));}
  }
  function detail(r) {
    if(!r){details.replaceChildren();set({symbol:''});return;}
    views[r.symbol]=(Number(views[r.symbol])||0)+1;store('views',views);set({symbol:r.symbol});
    const unit=r.kind==='market'?(r.currency||'native units'):'USD';
    const prices=dated(r),graph=div('md-graph'),reports=div('md-reports');
    const nav=tools(link('Compare',compareURL([r.symbol,'SPY'])),link('Headlines','/tools/symbol-news?q='+encodeURIComponent(r.symbol)));
    if(r.kind==='stock') for(const [label,url] of [['SEC filings','/markets/filings'],['Earnings','/earnings'],['Insider trades','/insiders'],['Research score','/tools/research-score']])nav.append(link(label,url+'?symbol='+encodeURIComponent(r.symbol)));
    function draw(n) {
      graph.replaceChildren(div('md-between',el('h3',null,'Daily prices · '+unit),chipBar('History length',[['22','1M'],['64','3M'],['126','6M'],['260','1Y']],String(n),s=>draw(+s))),
        chart([{name:r.symbol,data:prices.slice(-n)}],unit,'Daily price of '+r.symbol),p('Yahoo Finance · '+prices.at(-1)[0]+' · delayed. The quote can reflect another session.'));
    }
    if(prices.length>1)draw(64);
    else graph.append(el('h3',null,'Listing details'),p([r.sector,r.industry,r.country].filter(Boolean).join(' · ')||r.name),p('Daily history is unavailable for this listing. Compare reported figures or open its news.'));
    const metrics=div('md-stats',metric(r.kind==='market'?'Yahoo Finance':'Nasdaq quote',r.kind==='market'?D.price(r.price):usd(r.price),D.stamp(r.kind==='market'?r.asOf:(r.kind==='stock'?scan.stocks:scan.etfs).asOf)),metric('Change',pct(r.change),'Session'));
    if(r.kind==='stock')metrics.append(metric('Market value',amount(r.cap),r.country||'Country unavailable'),metric('Volume',D.compact(r.volume),'Shares'),metric('Net income',amount(r.income),r.facts?'SEC · '+facts.year:'No annual figure'));
    else if(r.kind==='etf')metrics.append(metric('One year',pct(r.year),'Nasdaq ETF return'));
    details.replaceChildren(div('md-panel',div('md-between',tools(r.kind!=='market'?star(r):null,el('h2',null,r.symbol+' · '+r.name)),btn('Close ×',()=>detail(null))),metrics,div('md-pair',graph,reports),nav));
    news(reports,r);
  }
  const configs={
    trending:[['turnover','Trading value'],['volume','Most active'],['gainers','Gainers'],['losers','Losers'],['views','My most viewed'],['etfs','ETFs']],
    rankings:[['cap','Market cap'],['income','Earnings'],['revenue','Revenue'],['growth','Sales growth'],['margin','Margin'],['pe','P/E'],['yield','Dividend yield'],['debt','Debt'],['equity','Equity']],
    breadth:[['day','Day'],['week','Week'],['month','Month'],['ma50','vs. 50-day'],['ma200','vs. 200-day'],['high','20-day highs'],['low','20-day lows']]
  };
  const labels={price:'Price',change:'Change',volume:'Volume',turnover:'Est. value',cap:'Market cap',sector:'Sector',country:'Country',income:'Net income',revenue:'Revenue',growth:'Sales growth',margin:'Net margin',pe:'P/E',yield:'Div. yield',debt:'Debt',equity:'Equity',views:'Views here',year:'1 year',day:'Day',week:'Week',month:'Month',ma50:'vs. SMA 50',ma200:'vs. SMA 200',last:'Latest · USD'};
  function format(r,k) {
    if(['sector','country'].includes(k))return r[k]||'—';
    if(['change','day','week','month','ma50','ma200','growth','year'].includes(k))return pct(r[k]);
    if(k==='price'&&r.kind==='market')return D.price(r[k]);
    if(['price','last'].includes(k))return usd(r[k]);
    if(['margin','yield'].includes(k))return finite(r[k])?D.num(r[k])+'%':'—';
    if(k==='pe')return finite(r[k])?D.num(r[k],1)+'×':'—';
    if(['volume','views'].includes(k))return D.compact(r[k],2);
    return amount(r[k]);
  }
  function listingTable(rows,cols,onOrder) {
    const columns=[{label:'#',show:(r,i)=>i+1},{label:'Save',show:r=>r.kind==='market'?'—':star(r)},
      {key:'symbol',label:'Symbol',show:r=>div('md-name',btn(r.symbol,()=>{detail(symbols.get(r.symbol)||r);details.scrollIntoView({block:'start'});},'md-ticker'),el('small',null,r.name))},
      ...cols.map(k=>({key:k,label:labels[k],num:!['country','sector'].includes(k),show:r=>format(r,k)})),
      {label:'22 sessions',show:r=>spark(dated(r).slice(-22).map(d=>d[1]))},
      {label:'Research',show:r=>tools(link('Compare',compareURL([r.symbol,'SPY'])),r.kind==='stock'?link('Filings','/markets/filings?symbol='+encodeURIComponent(r.symbol)):null)}];
    const sort=get('sort');
    return table(columns,rows,'Ranked listings',{sort:columns.some(c=>c.key===sort)?sort:null,dir:get('dir')==='asc'?1:-1,onOrder});
  }
  function tiles(rows,k) {
    const box=div('md-map');
    const picked=C.issuers(rows.filter(r=>r.cap>0 && finite(r[k]))).sort((a,b)=>b.cap-a.cap).slice(0,28);
    if(!picked.length)return p('No companies with both a market value and this measure.');
    const caption=p('');
    const observer=new ResizeObserver(()=>{
      if(!box.isConnected){observer.disconnect();return;}
      const tiles=C.tileLayout(picked,box.clientWidth,box.clientHeight);
      const focus=[...box.children].indexOf(document.activeElement);
      box.replaceChildren(...tiles.map(({row:r,x,y,w,h})=>{
        const value=r[k],opacity=Math.min(1,.42+Math.abs(value)/(k==='day'?5:18));
        const b=btn(el('b',null,r.symbol),()=>{detail(symbols.get(r.symbol)||r);details.scrollIntoView({block:'start'});},'',{title:r.name+' · '+D.pct(value),'aria-label':r.symbol+' '+D.pct(value)});
        b.append(el('small',null,D.pct(value,1)));
        Object.assign(b.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px',backgroundColor:!value?'#505f61':value>0?`hsl(158 62% ${36-18*opacity}%)`:`hsl(351 59% ${53-18*opacity}%)`});
        return b;
      }));
      caption.textContent='Showing '+tiles.length+' companies by market value. Select a tile for its price history and news.';
      if(focus>=0)box.children[Math.min(focus,tiles.length-1)]?.focus({preventScroll:true});
    });
    observer.observe(box);
    return div('',box,caption);
  }
  function breadthBoard(rows,k,change) {
    const summaries=div('md-measures');
    for(const [field,name] of [['day','Advancing'],['ma50','Above 50-day average'],['ma200','Above 200-day average']]) {
      const b=C.breadth(rows,field),ratio=b.total?b.up/b.total*100:0;
      const bar=div('md-bar',el('i',{style:'width:'+ratio+'%'}),el('i',{style:'width:'+(b.total?b.down/b.total*100:0)+'%'}));
      summaries.append(div('md-measure',div('md-between',el('b',null,name),el('strong',null,b.total?D.num(ratio,1)+'%':'—')),bar,p(`${b.up} above · ${b.down} below · ${b.flat} flat · ${b.total} measured`)));
    }
    const metric=['high','low'].includes(k)?'day':k;
    const groups=new Map();
    for(const r of rows)if(finite(r[metric])) {
      if(!groups.has(r.sector))groups.set(r.sector,[]);
      groups.get(r.sector).push(r[metric]);
    }
    const sectors=[...groups].map(([name,list])=>[name,list.reduce((a,b)=>a+b,0)/list.length,list.length]).sort((a,b)=>b[1]-a[1]);
    const links=div('md-sectors',el('h3',null,'Sector averages'),...sectors.map(([name,val,n])=>btn(div('md-between',el('span',null,name+' · '+n),pct(val)),()=>change(name))));
    return div('md-board',summaries,div('md-pair',div('',div('md-between',el('h3',null,'Largest by market cap'),p(labels[metric]+' · '+hist.dates.at(-1))),tiles(rows,metric)),links));
  }
  function listings() {
    const breadth=page==='breadth', ranks=page==='rankings', modes=configs[page];
    const segments=div(''), filters=div('md-tools'), output=div('md-output');
    const indices=[['sp500','S&P 500'],['ndx','Nasdaq-100'],['dow','Dow 30'],['all','All covered']];
    const list=k=>[...new Set(stocks.map(r=>r[k]).filter(Boolean))].sort();
    let mode=choices(modes,get('by')), q=get('q'),sector=get('sector'),country=breadth?'':get('country'),index=choices(indices,get('index'));
    if(breadth && !hist) throw Error('History missing');
    let view=choices([['summary'],['financials'],['profile']],get('view')),group=ranks && ['country','sector'].includes(get('group'))?get('group'):'';
    const sectors=[...new Set([...list('sector'),'Not classified'])],countries=list('country');
    if(!sectors.includes(sector))sector='';
    if(!countries.includes(country))country='';
    function controls(){
      segments.replaceChildren(chipBar('Rank by',modes,mode,v=>{mode=v;view='summary';group='';controls();draw();}));
      filters.replaceChildren(field('Search',search('Ticker or company',q,v=>{q=v;draw();})));
      if(breadth) filters.append(field('Universe',select(indices,index,v=>{index=v;draw();})));
      if(mode!=='etfs') {
        filters.append(field('Sector',select([['','All sectors'],...sectors],sector,v=>{sector=v;draw();})));
        if(!breadth) filters.append(field('Country',select([['','All countries'],...countries],country,v=>{country=v;draw();})));
        if(ranks) filters.append(field('Group by',select([['','Companies'],['sector','Sector'],['country','Country']],group,v=>{group=v;draw();})));
        if(!breadth && !group)filters.append(field('Columns',select([['summary','Overview'],['financials','Financials'],['profile','Profile']],view,v=>{view=v;draw();})));
      }
      filters.append(btn('Reset',()=>{q=sector=country=group='';mode=modes[0][0];view='summary';index='sp500';controls();draw();}));
    }
    const historyRows=breadth?Object.entries(hist.prices).map(([s,v])=>{
      const id=s.replace('-','.'), r=symbols.get(id)||symbols.get(s);
      return {...(r || {symbol:id,name:s,kind:'stock',sector:'Not classified'}),sector:r?.sector||'Not classified',id:s,...C.technical(v)};
    }).filter(r=>finite(r.last)):[];
    function draw(first=false){
      if(!first)set({sort:'',dir:''});
      const etf=mode==='etfs';
      set({by:mode,q,sector:etf?'':sector,country:etf?'':country,index:breadth?index:'',group,view:!etf&&view!=='summary'?view:''});
      const universe=breadth?new Set(hist.indices[index]||[]):null;
      const universeRows=etf?funds:breadth?historyRows:stocks;
      let rows=universeRows.filter(r=>(!q||(r.symbol+' '+r.name).toUpperCase().includes(q.toUpperCase())) &&
        (etf||(!sector||r.sector===sector)&&(!country||r.country===country))&&(!breadth||index==='all'||universe.has(r.id)));
      if(ranks) rows=C.issuers(rows);
      let k=({gainers:'change',losers:'change',etfs:'year',high:'day',low:'day'})[mode]||mode;
      output.replaceChildren();
      if(breadth && rows.length) output.append(breadthBoard(rows,mode,v=>{sector=sector===v?'':v;controls();draw();}));
      if(mode==='views') rows=rows.map(r=>({...r,views:available(views,r.symbol)}));
      if(mode==='high'||mode==='low')rows=rows.filter(r=>r[mode]);
      if(mode==='gainers'||mode==='losers')rows=rows.filter(r=>mode==='gainers'?r.change>0:r.change<0);
      const asc=['losers','low','pe'].includes(mode);
      rows=S.sort(rows.filter(r=>finite(r[k])),k,asc?1:-1);
      if(!rows.length) {
        output.append(p(mode==='views'?'Open a stock symbol to see your most viewed stocks here.':ranks&&!facts&&k!=='cap'?'Annual SEC figures could not be loaded. Refresh to retry.':'No matching listings with this measure. Try another filter.','md-empty'));
        return;
      }
      const totalCap=rows.reduce((sum,r)=>sum+(r.cap||0),0);
      if(ranks) {
        output.append(div('md-stats',metric('Companies',count(rows.length),'With '+labels[k].toLowerCase()),metric('Combined value',amount(totalCap),count(rows.filter(r=>r.cap).length)+' reported values'),
          metric('First by '+labels[k],assetLink(rows[0]),format(rows[0],k)),metric('Countries',new Set(rows.map(r=>r.country).filter(Boolean)).size,'US-listed companies')));
      }
      if(group) {
        const groups=new Map();
        for(const r of rows) {
          if(!r[group])continue;
          if(!groups.has(r[group])) groups.set(r[group],{name:r[group],cap:0,n:0,valued:0,first:r});
          const a=groups.get(r[group]);a.n++; if(r.cap){a.cap+=r.cap;a.valued++;}
        }
        const list=[...groups.values()].sort((a,b)=>b.cap-a.cap);
        output.append(div('md-between',el('h2',null,group==='country'?'By country':'By sector'),btn('Download CSV',()=>csv('groups',[[group,'Companies','Market cap USD','Count with cap','Leader by '+labels[k]],...list.map(a=>[a.name,a.n,a.valued?a.cap:null,a.valued,a.first.symbol])]))),
          p('Groups rank by combined market value. The leader in each group uses your selected measure. Unclassified listings are omitted.'),
          table([{key:'name',label:group==='country'?'Country':'Sector',show:a=>btn(a.name,()=>{if(group==='country')country=a.name;else sector=a.name;group='';controls();draw();},'md-ticker')},
            {key:'n',label:'Companies',num:true},{key:'cap',label:'Combined value',num:true,show:a=>a.valued?amount(a.cap):'—'},
            {key:'valued',label:'With market cap',num:true},{label:'Leader',show:a=>tick(a.first)},{label:labels[k],num:true,show:a=>format(a.first,k)}],list,'Company groups'));
        return;
      }
      const cols=[...new Set([k,...(etf?['price','change']:breadth?['last','day','week','month','ma50','ma200']:
        view==='profile'?['country','sector','cap','price','change']:view==='financials'?['revenue','income','margin','growth','pe','yield']:
        ranks?['cap','price','change','country']:['price','change','volume','cap'])])];
      const stamp=breadth?hist.dates.at(-1):etf?scan.etfs.asOf:scan.stocks.asOf;
      output.append(div('md-between',el('h2',null,modes.find(m=>m[0]===mode)[1]+' · '+count(rows.length)),
        tools(link('Advanced screener →','/screener'),btn('Download CSV',()=>csv(page,[['Symbol','Name',...cols.map(c=>labels[c]),breadth?'History end':'Nasdaq snapshot', 'SEC year'],...rows.map(r=>[r.symbol,r.name,...cols.map(k=>r[k]),stamp,r.facts?facts?.year:''])])))),
        listingTable(rows,cols,(ordered,key,dir)=>{rows=ordered;if(key)set({sort:key,dir:dir===1?'asc':'desc'});}));
    }
    host.append(segments,filters,output);
    controls();draw(true);
    host.append(p(breadth?'Sector returns are equal-weight averages of the measured members. The extended list covers index members and selected large or active US listings.':
      'Quotes, volume and market values use Nasdaq’s delayed snapshot. Sparklines are from dated Yahoo Finance history where available and can end in a different session. A dash means the figure is unavailable. Annual ratios use SEC net income, dividends and sales for the indicated year, not trailing estimates.'));
  }
  function compare() {
    let list=get("symbols")==="none"?[]:[...new Set(get('symbols','AAPL,MSFT,SPY').toUpperCase().split(','))].slice(0,6);
    let range=choices([['1M'],['3M'],['6M'],['1Y']],get('range','3M'));
    const header=div('md-tools'),body=div('md-compare');
    const input=picker(r=>{
      if(list.includes(r.symbol))return status(r.symbol+' is already visible.');
      if(list.length===6)return status('Remove one symbol before adding another.');
      list.push(r.symbol);draw();
    },()=>true,'Stock, ETF, index or currency');
    host.append(tools(input,btn('US indexes',()=>{list=['^GSPC','^IXIC','^RUT','^DJI'];draw();}),btn('Global markets',()=>{list=['^GSPC','^FTSE','^N225','^GDAXI'];draw();}),btn('From watchlist',()=>{
      if(!stars.size)return status('Star a stock or ETF first.');
      list=[...stars].slice(0,6);draw();
    })),header,body);
    function draw() {
      status('');set({symbols:list.length?list.join(','):'none',range});
      header.replaceChildren(...list.map(s=>btn(s+' ×',()=>{list=list.filter(x=>x!==s);draw();},'md-token',{'aria-label':'Remove '+s})));
      body.replaceChildren();
      if(!list.length)return body.append(p('Choose up to six symbols to compare.'));
      const picked=list.map(s=>symbols.get(s)).filter(Boolean);
      const history=picked.map(r=>({name:r.symbol,data:dated(r)})).filter(l=>l.data.length>1);
      const missing=list.filter(s=>!history.some(l=>l.name===s));
      const end=history.map(l=>l.data.at(-1)[0]).sort()[0];
      const lines=end?C.common(history,'return',dateLimit(end,{'1M':31,'3M':92,'6M':183,'1Y':366}[range])):[];
      body.append(div('md-between',el('h2',null,'Price return'),chipBar('Comparison period',['1M','3M','6M','1Y'].map(k=>[k,k]),range,n=>{range=n;draw();})));
      if(missing.length)body.append(p('No dated history for '+missing.join(', ')+'. Only available data are shown.','md-warn'));
      if(lines.length) {
        const dates=lines[0].data;
        body.append(chart(lines,'%','Percentage change since the first common date'),div('md-between',p(`${dates.length} shared dates · ${dates[0][0]} to ${dates.at(-1)[0]} · Yahoo Finance, delayed`),
          btn('Download returns',()=>csv('returns',[['Date',...lines.map(l=>l.name+' price return %')],...dates.map(([date],i)=>[date,...lines.map(l=>l.data[i][1])])]))));
      } else if(history.length)body.append(p('No overlapping price window. Change the period or remove a symbol.'));
      if(!picked.length)return;
      const fields=['price','change','cap','volume','revenue','income','margin','pe','yield','country','sector'];
      const metrics=fields.filter(k=>picked.some(r=>r[k]!=null)).map(k=>({label:labels[k],render:r=>format(r,k)}));
      metrics.unshift({label:'Price return',render:r=>pct(lines.find(l=>l.name===r.symbol)?.data.at(-1)[1])},
        {label:'Quote source',render:r=>r.kind==='market'?'Yahoo · '+(r.currency||'native'):'Nasdaq · USD'},
        {label:'As of / retrieved',render:r=>D.stamp(r.kind==='market'?r.asOf:r.kind==='etf'?scan.etfs.asOf:scan.stocks.asOf)});
      body.append(el('h2',null,'Side by side'),table([{label:'Measure',key:'label',fixed:true},...picked.map(r=>({label:r.kind==='market'?r.symbol:assetLink(r),num:true,show:m=>m.render(r)}))],metrics,'Comparison by measure'),
        p('Market values and annual figures in USD. Price is in each instrument’s own units. Returns use the chart dates, while the quote table uses the indicated snapshots.'));
    }

    draw();
  }
  function watchlist() {
    const body=div('md-watch');
    const input=picker(r=>{stars.add(r.symbol);store('stars',[...stars]);draw();},r=>r.kind!=='market','Add a stock or ETF');
    host.append(tools(input,link('Browse stocks','/markets/trending'),link('Portfolio tools','/tools/portfolio-tracker')),body);
    function editor(r) {
      const pos=available(positions,r.symbol), target=available(targets,r.symbol);
      const num=(v,min)=>el('input',{type:'number',min,max:'1000000000000',step:'any',inputmode:'decimal',value:v??''});
      const units=num(pos?.units,'0.00000001'), cost=num(pos?.cost,0), price=num(target?.price,'0.00000001');
      const side=select([['above','At or above'],['below','At or below']],target?.side||'above',()=>{});
      const form=el('form',{class:'md-tools'},field('Shares',units),field('Avg. cost · USD',cost),field('Price level',side),field('Target · USD',price),
        el('button',{class:'md-primary',type:'submit'},'Save'),btn('Cancel',()=>draw()));
      form.onsubmit=e=>{
        e.preventDefault();
        if(Boolean(units.value)!==Boolean(cost.value))return status('Enter both shares and cost, or clear both to remove a position.');
        if(units.value)positions[r.symbol]={units:+units.value,cost:+cost.value};else delete positions[r.symbol];
        if(price.value)targets[r.symbol]={side:side.value,price:+price.value};else delete targets[r.symbol];
        status('Updated '+r.symbol+' in this browser.');store('positions',positions);store('targets',targets);draw();
      };
      const panel=div('md-panel',el('h3',null,r.symbol+' · '+r.name),form,p('Clear a target or both position fields and save to remove them. No order will be placed.'));
      body.querySelector('.md-editor').replaceChildren(panel);
      units.focus();
    }
    function draw() {
      const ids=[...new Set([...stars,...Object.keys(positions),...Object.keys(targets)])];
      const rows=ids.map(s=>symbols.get(s)).filter(Boolean);
      body.replaceChildren();
      if(!ids.length)return body.append(div('md-empty',el('h2',null,'Follow your first company'),p('Search above or use the stars on Trending and Rankings. You can add a price level or a holding later.'),link('Explore company rankings →','/markets/rankings')));
      if(rows.length<ids.length)body.append(p('Missing from this snapshot and excluded from totals: '+ids.filter(s=>!symbols.has(s)).join(', '),'md-warn'));
      const portfolio=C.portfolio(rows,positions);
      const positionsBySymbol=new Map(portfolio.positions.map(r=>[r.symbol,r]));
      function targetStatus(r) {
        const t=available(targets,r.symbol);
        if(!t || !finite(r.price) || r.price<=0)return '—';
        const met=t.side==='above'?r.price>=t.price:r.price<=t.price;
        return el('span',{class:met?'md-up':''},(met?'Met · ':'')+(t.side==='above'?'≥ ':'≤ ')+usd(t.price));
      }
      body.append(div('md-editor'),div('md-stats',metric('Watching',rows.length,'Stocks and funds'),metric('Market value',D.money(portfolio.market),portfolio.positions.length+' holdings'),
        metric('Total cost',D.money(portfolio.basis),'US dollars'),metric('Unrealized gain',el('span',{class:tone(portfolio.gain)},D.money(portfolio.gain)),D.pct(portfolio.change))),
        div('md-between',p('Price levels use delayed quotes. Refresh to check new snapshots.'),tools(rows.length?link('Compare first six →',compareURL(rows.slice(0,6).map(r=>r.symbol))):null,
          btn('Export holdings',()=>csv('holdings',[['Symbol','Shares','Cost per share USD','Price USD','Market value USD','Gain USD','Snapshot'],...portfolio.positions.map(r=>[r.symbol,r.units,r.cost,r.price,r.market,r.gain,(r.kind==='etf'?scan.etfs:scan.stocks).asOf])]),'',{disabled:!portfolio.positions.length}))),
        table([{label:'Save',show:star},{key:'symbol',label:'Symbol',show:tick},{key:'price',label:'Price',num:true,show:r=>usd(r.price)},{key:'change',label:'Change',num:true,show:r=>pct(r.change)},
          {label:'Target',show:targetStatus},{label:'Shares',num:true,show:r=>positionsBySymbol.get(r.symbol)?.units??'—'},
          {label:'Value',num:true,show:r=>D.money(positionsBySymbol.get(r.symbol)?.market)},{label:'Gain',num:true,show:r=>D.money(positionsBySymbol.get(r.symbol)?.gain)},
          {label:'Position or target',show:r=>btn('Edit '+r.symbol,()=>editor(r))}],rows,'My market watchlist'));
    }
    watchRender=draw;draw();
  }
  boot(async()=>{
    const [s,f,h,m]=await Promise.all([D.snapshot('terminal-data','scanner.json'),page==='watchlist'?null:D.snapshot('fundamentals-data','fundamentals.json').catch(()=>null),
      page==='watchlist'?null:source('history').catch(()=>null),['compare','trending','breadth'].includes(page)?D.snapshot('terminal-data','markets.json').catch(()=>null):null]);
    if(!s?.stocks?.rows?.length)throw Error('Missing stock data');
    scan=s;facts=f;hist=h;markets=m;
    stocks=S.stocks(scan,facts).map(r=>({...r,turnover:finite(r.volume)?r.volume*r.price:null,income:r.facts?.netIncome,revenue:r.facts?.revenue,debt:r.facts?.debt,equity:r.facts?.equity}));
    funds=S.etfs(scan);
    for(const r of [...stocks,...funds]) symbols.set(r.symbol,r);
    for(const r of Object.values(markets?.quotes||{})) if(!symbols.has(r.symbol))symbols.set(r.symbol,{...r,kind:'market',change:r.changePercent});
    for(const sym of Object.keys(hist?.prices||{})) if(!symbols.has(sym.replace('-','.')) && !symbols.has(sym)) {
      const price=hist.prices[sym];
      const id=sym.replace('-','.');
      symbols.set(id,{symbol:id,name:sym,kind:'market',sector:'Not classified',price:price.at(-1),asOf:hist.dates.at(-1),change:C.move(price.at(-1),price.at(-2)),currency:'USD',history:price.flatMap((v,i)=>finite(v)?[[hist.dates[i],v]]:[])});
    }
    host.replaceChildren();
    if(page==='trending'||page==='breadth')marketStrip();
    metadata();
    if((!facts&&page!=='watchlist')||(!hist && page!=='watchlist')||(!markets && ['compare','trending','breadth'].includes(page))) host.append(p('Some secondary sources are unavailable. Refresh to retry.','md-warn'));
    if(page==='compare')return compare();
    if(page==='watchlist')return watchlist();
    details=div('md-detail');
    host.append(details);
    const chosen=get('symbol').toUpperCase();
    if(chosen && symbols.has(chosen))detail(symbols.get(chosen));
    else if(chosen)status('This symbol is missing from the latest snapshot. Search by company name.');
    listings();
  });
})();
