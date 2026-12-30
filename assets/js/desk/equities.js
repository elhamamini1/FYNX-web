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
    if(r.kind!=='market' && /^[A-Z0-9.]+$/.test(r.symbol))nav.append(link('Intraday chart','/markets/compare?chart='+encodeURIComponent(r.symbol)));
    if(r.kind==='stock')nav.append(link('Equities workspace · Terminal Pro','/terminal#equities/'+encodeURIComponent(r.symbol)),link('Financial history',compareURL([r.symbol])+'&metric=revenue'));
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
    trending:[['turnover','Trading value'],['volume','Most active'],['gainers','Gainers'],['losers','Losers'],['filings','Most filings'],['views','My most viewed'],['etfs','ETFs']],
    rankings:[['cap','Market cap'],['income','Earnings'],['revenue','Revenue'],['growth','Sales growth'],['margin','Margin'],['pe','P/E'],['yield','Dividend yield'],['debt','Debt'],['equity','Equity']],
    breadth:[['day','Day'],['week','Week'],['month','Month'],['ma50','vs. 50-day'],['ma200','vs. 200-day'],['high','20-day highs'],['low','20-day lows'],['over','RSI ≥ 70'],['under','RSI ≤ 30']]
  };
  const labels={filings:'Filings',rsi:'RSI (14)',price:'Price',change:'Change',volume:'Volume',turnover:'Est. value',cap:'Market cap',sector:'Sector',country:'Country',income:'Net income',revenue:'Revenue',growth:'Sales growth',margin:'Net margin',pe:'P/E',yield:'Div. yield',debt:'Debt',equity:'Equity',debtEquity:'Debt / equity',industry:'Industry',views:'Views here',year:'1 year',day:'Day',week:'Week',month:'Month',ma50:'vs. SMA 50',ma200:'vs. SMA 200',last:'Latest · USD'};
  function format(r,k) {
    if(['sector','country','industry'].includes(k))return r[k]||'—';
    if(['change','day','week','month','ma50','ma200','growth','year'].includes(k))return pct(r[k]);
    if(k==='price'&&r.kind==='market')return D.price(r[k]);
    if(['price','last'].includes(k))return usd(r[k]);
    if(['margin','yield'].includes(k))return finite(r[k])?D.num(r[k])+'%':'—';
    if(k==='rsi')return finite(r[k])?D.num(r[k],1):'—';
    if(k==='filings')return link(count(r.filings),'/markets/filings?cik='+r.issuer);
    if(k==='pe'||k==='debtEquity')return finite(r[k])?D.num(r[k],k==='pe'?1:2)+'×':'—';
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
    const metric=['high','low','over','under'].includes(k)?'day':k;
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
    let activity,checking=false;
    async function readActivity(){
      if(checking)return;
      checking=true;
      try{
        const data=await source('filings');
        activity={stamp:data.generatedAt,days:Object.keys(data.days).sort(),results:C.filingActivity(data)};
        if(mode==='filings')draw(true);
      }catch{
        if(mode==='filings')output.replaceChildren(p('Could not load the SEC index.'),btn('Retry',readActivity));
      }finally{checking=false;}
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
      let k=({over:'rsi',under:'rsi',gainers:'change',losers:'change',etfs:'year',high:'day',low:'day'})[mode]||mode;
      output.replaceChildren();
      if(mode==='filings'){
        if(!activity){output.append(p('Checking SEC filing activity…'));readActivity();return;}
        const seen=new Set();
        rows=rows.filter(r=>activity.results.has(r.symbol)).sort((a,b)=>(b.cap||0)-(a.cap||0)).map(r=>({...r,...activity.results.get(r.symbol)})).filter(r=>{
          if(seen.has(r.issuer))return false;
          seen.add(r.issuer);return true;
        });
        output.append(note('SEC EDGAR',activity.stamp,false,48),p('Distinct accessions for each CIK during '+activity.days[0]+' to '+activity.days.at(-1)+'. One listing per issuer. Select a count to see that filer’s history.'));
      }
      if(['over','under'].includes(mode)){
        rows=rows.filter(r=>finite(r.rsi)&&(mode==='over'?r.rsi>=70:r.rsi<=30));
        output.append(p('14-session relative strength index using Wilder smoothing. The map and sector averages show daily returns for the matching stocks. A reading alone does not predict a reversal.'));
      }
      if(breadth && rows.length) output.append(breadthBoard(rows,mode,v=>{sector=sector===v?'':v;controls();draw();}));
      if(mode==='views') rows=rows.map(r=>({...r,views:available(views,r.symbol)}));
      if(mode==='high'||mode==='low')rows=rows.filter(r=>r[mode]);
      if(mode==='gainers'||mode==='losers')rows=rows.filter(r=>mode==='gainers'?r.change>0:r.change<0);
      const asc=['losers','low','pe','under'].includes(mode);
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
      const cols=[...new Set([k,...(etf?['price','change']:breadth?['last','day','week','month','ma50','ma200','rsi']:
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
  // On-demand only. The price view and market data load independently of SEC availability.
  const peerRequests=new Map();
  let directory;
  async function companyReport(stock,shared) {
    let cik=stock.facts?.cik;
    if(!Number.isSafeInteger(cik)) {
      directory??=shared.api('directory').catch(error=>{directory=null;throw error;});
      const ticker=stock.symbol.replace('.','-');
      cik=(await directory).companies.find(c=>c.symbol.split(', ').includes(ticker))?.cik;
    }
    if(!Number.isSafeInteger(cik)||cik<1)throw Error('No SEC match');
    if(!peerRequests.has(cik)) {
      // The desk endpoint also has share counts, operating income and interest expense.
      // The fallback is the same research service used by Company financials.
      const request=D.research('?action=financials&cik='+cik).then(r=>{
        if(r?.cik!==cik||!Array.isArray(r.periods)||!r.annual)throw Error('No annual facts');
        return r;
      }).catch(()=>shared.financials({cik})).finally(()=>peerRequests.delete(cik));
      peerRequests.set(cik,request);
    }
    return peerRequests.get(cik);
  }
  function annualPanel(picked,selected) {
    const panel=el('details',{class:'md-extend',id:'annual-comparison'},el('summary',null,'Financials by year · SEC filings'));
    const output=div('md-output'), controls=div('md-tools'), stocks=picked.filter(r=>r.kind==='stock');
    const excluded=selected.filter(s=>!stocks.some(r=>r.symbol===s));
    const clear=()=>set({metric:'',basis:'',years:''});
    if(!stocks.length){clear();return null;}
    panel.append(controls,output,tools(
      link('Quarterly and trailing charts in Terminal →','/terminal#fchart/'+encodeURIComponent(stocks.map(r=>r.symbol).join(' '))),
      link('Custom chart formulas in Research Assistant →','/tools/financial-research-assistant#assistant')));
    if(excluded.length)panel.append(p('Stock financials exclude '+excluded.join(', ')+'. These symbols remain in the price comparison.'));
    let running=false, ready=false, peers=[], chosen, basis, years;
    function sync() {
      if(panel.open)set({metric:chosen?.id||get('metric','revenue'),basis:basis||get('basis','level'),years:years||get('years','10')});
    }
    async function load() {
      if(running||ready)return;
      running=true;
      output.replaceChildren(D.loading('Checking SEC annual reports…'));
      try{
        await import('../research/core.js?v=20261206-clean-urls-1');
        const shared=await import('../research/shared.js?v=20261206-clean-urls-1');
        const R=shared.C, options=C.peerMetrics(R);
        chosen=options.find(m=>m.id===get('metric'))||options[0];
        basis=choices([['level'],['index'],['growth']],get('basis'));
        years=choices([['10'],['5'],['3']],get('years'));
        const failed=[];
        const results=[];
        // Limit source pressure when the user opens a basket of six issuers.
        for(const stock of stocks) {
          if(!panel.isConnected)return;
          try{
            const prior=shared.reports.get(stock.facts?.cik);
            const report=prior && Date.now()-Date.parse(prior.fetchedAt)<43200000 ? prior : await companyReport(stock,shared);
            shared.reports.set(report.cik,report);
            results.push({symbol:stock.symbol,report});
          }catch{failed.push(stock.symbol);}
        }
        if(!panel.isConnected)return;
        peers=results;
        const fmt=(n,u)=>u==='USD'?amount(n):u==='shares'?D.compact(n,2):D.num(n,2)+(u==='%'?'%':' '+u);
        function drawAnnual(){
          sync();
          const {lines,rows,unit,missing,stats}=C.peerSeries(R,peers,chosen,basis,+years);
          const levelUnit=basis==='index'?chosen.unit:unit;
          const chartValue=r=>lines.find(s=>s.name===r.symbol)?.data.find(([y])=>y===r.year)?.[1];
          const toCSV=()=>csv('annual-'+chosen.id,[
            ['Ticker','CIK','Fiscal end','Metric','Basis','Chart value','Chart unit','Observed or derived value','Unit','Input tag','Input value','Input unit','Start','End','Filed','SEC filing'],
            ...rows.flatMap(r=>r.items.map(f=>[r.symbol,r.cik,r.date,chosen.title,basis,chartValue(r),unit,r.value,levelUnit,f.tag,f.value,f.unit,f.start,f.end,f.filed,C.secLinks(r.cik,f.accession).index]))
          ]);
          output.replaceChildren();
          if(failed.length)output.append(tools(p('SEC annual data unavailable for '+failed.join(', ')+'.','md-warn'),
            btn('Retry reports',()=>{ready=false;controls.replaceChildren();load();})));
          if(!peers.length)return;
          const label=chosen.title+(basis==='growth'?' · YoY change':'')+' · '+unit;
          const evidence=row=>el('details',null,el('summary',null,'Inputs ('+row.items.length+')'),
            row.items.map((f,i)=>{
              const k=chosen.inputs[i%chosen.inputs.length], name=R.metrics.find(m=>m.id===k).title;
              return div('md-name',el('b',null,name+' · '+f.value.toLocaleString('en-US',{maximumSignificantDigits:16})+' '+f.unit),
                el('small',null,(f.start?f.start+' – ':'')+f.end),link('SEC filing · '+f.filed+' ↗',C.secLinks(row.cik,f.accession).index,true));
            }));
          output.append(div('md-between',el('h3',null,label),rows.length?btn('Download facts and sources',toCSV):null));
          if(chosen.id==='shares'||chosen.id==='eps')output.append(p('These are the reported values. Later splits can make observations incomparable. Terminal includes split adjustments when available.'));
          if(missing.length)output.append(p('Fewer than two usable observations for '+missing.join(', ')+'.','md-warn'));
          if(lines.length){
            output.append(chart(lines,unit,label+' by year of fiscal end'),
              p('The chart aligns shared years of fiscal end. Companies can close their books in different months. See the dates and sources below.'));
            const stat=(label,k)=>({label,num:true,show:r=>fmt(r[k],unit)});
            output.append(el('details',{class:'md-extend'},el('summary',null,'Mean and standard deviation'),
              table([{label:'Company',key:'name'},stat('Last shared year','last'),stat('Mean','mean'),stat('Std. dev.','sd'),{label:'Years',key:'n',num:true}],stats,'Statistics for the plotted observations'),
              p('Each year has equal weight. Standard deviation uses the full set of plotted values.')));
          }else output.append(p('Two shared years are required. Try another metric or remove a symbol.'+(basis==='index'?' Indexing requires a positive first value for every issuer.':'')));
          if(basis==='growth')output.append(p('Year-over-year changes use consecutive, similar-length annual periods and matching SEC tags. Percentages change in percentage points (pp). Other measures need a positive prior value.'));
          if(basis==='index')output.append(p('The first shared year equals 100. The table also shows the underlying values before indexing.'));
          if(['freeCash','freeMargin'].includes(chosen.id))output.append(p('Free cash flow subtracts property and equipment purchases from operating cash for the same period. Its margin divides this amount by revenue.'));
          if(rows.length)output.append(table([
            {label:'Company',key:'symbol',show:r=>assetLink(r)},
            {label:'Fiscal end',key:'date'},
            {label:basis==='growth'?'Change':'Value',num:true,key:'value',show:r=>fmt(r.value,levelUnit)},
            ...(basis==='index'?[{label:'Index',num:true,show:r=>D.num(chartValue(r),2)}]:[]),
            {label:'Source filings',show:r=>tools(evidence(r),...[...new Set(r.items.map(f=>f.accession))].map(acc=>{
              const values=r.items.filter(f=>f.accession===acc);
              const a=link(values[0].filed+' ↗',C.secLinks(r.cik,acc).index,true);
              a.title=values.map(f=>f.tag+' · '+f.end+' · '+f.value+' '+f.unit).join('\n');return a;
            }))}
          ],rows,'Annual observations with source filings',{size:12}));
          output.append(div('md-stamps',...peers.map(({symbol,report:r})=>note(symbol+' · SEC retrieved',r.fetchedAt,r.stale,24))));
          const old=peers.filter(({report:r})=>!r.periods[0]||Date.now()-Date.parse(r.periods[0])>550*864e5);
          if(old.length)output.append(p('No annual report within 550 days for '+old.map(p=>p.symbol).join(', ')+'.','md-warn'));
        }
        controls.replaceChildren(
          field('Annual metric',select(options.map(m=>[m.id,m.title]),chosen.id,id=>{chosen=options.find(m=>m.id===id);drawAnnual();})),
          field('Measure',select([['level','Levels'],['growth','YoY change'],['index','Start = 100']],basis,v=>{basis=v;drawAnnual();})),
          field('History',select([['3','3 years'],['5','5 years'],['10','10 years']],years,v=>{years=v;drawAnnual();})));
        drawAnnual();ready=true;
      }catch{output.replaceChildren(D.failed('The annual comparison',load));}
      finally{running=false;}
    }
    panel.ontoggle=()=>{
      if(!panel.isConnected)return;
      if(panel.open){sync();load();}
      else clear();
    };
    panel.open=!!get('metric');
    return panel;
  }
  function compare() {
    let list=get("symbols")==="none"?[]:[...new Set(get('symbols','AAPL,MSFT,SPY').toUpperCase().split(',').map(symbol=>symbols.has(symbol)?symbol:symbols.has(symbol.replace('-','.'))?symbol.replace('-','.'):symbol))].slice(0,6);
    let range=choices([['1M'],['3M'],['6M'],['1Y']],get('range','3M'));
    const header=div('md-tools'),body=div('md-compare');
    const input=picker(r=>{
      if(list.includes(r.symbol))return status(r.symbol+' is already visible.');
      if(list.length===6)return status('Remove one symbol before adding another.');
      list.push(r.symbol);draw();
    },()=>true,'Stock, ETF, index or currency');
    const presets=el('details',{class:'md-extend'},el('summary',null,'Saved comparisons and chart templates'));
    const name=el('input',{type:'text',maxlength:40,placeholder:'Name this view'});
    const savedViews=div('md-output'), presetKey=key('comparisons');
    const readViews=()=>{
      const a=D.store.get(presetKey,[]);
      return Array.isArray(a)?a.filter(v=>typeof v?.name==='string'&&Array.isArray(v.symbols)&&v.symbols.length<=6&&v.symbols.every(s=>typeof s==='string'&&s.length<=24)):[];
    };
    function showViews(){
      const items=readViews();
      savedViews.replaceChildren(...items.map(v=>{
        const apply=include=>{
          if(include)list=[...v.symbols];
          range=choices([['1M'],['3M'],['6M'],['1Y']],v.range);
          set({metric:v.metric,basis:v.basis,years:v.years});draw();
        };
        return div('md-between',el('span',null,v.name,el('small',null,v.symbols.join(', '))),tools(
          btn('Open',()=>apply(true)),btn('Use settings on current list',()=>apply(false)),btn('Remove',()=>{
            if(D.store.set(presetKey,readViews().filter(item=>item.name!==v.name)))showViews();
            else status('Storage is blocked.');
          },'',{'aria-label':'Remove comparison '+v.name})));
      }));
    }
    presets.append(tools(field('Save prices and annual chart settings',name),btn('Save view',()=>{
      const title=name.value.trim();
      if(!title){name.focus();return status('Name this view before saving it.');}
      if(!list.length)return status('Choose at least one symbol.');
      const view={name:title,symbols:list,range,metric:get('metric'),basis:get('basis'),years:get('years')};
      if(!D.store.set(presetKey,[...readViews().filter(v=>v.name!==title),view].slice(-20)))return status('Storage is blocked.');
      status('Saved in this browser.');name.value='';showViews();
    })),p('The last 20 views stay in this browser. Reusing a name replaces that view.'),savedViews);
    showViews();
    host.append(tools(input,btn('US indexes',()=>{list=['^GSPC','^IXIC','^RUT','^DJI'];draw();}),btn('Global markets',()=>{list=['^GSPC','^FTSE','^N225','^GDAXI'];draw();}),btn('From watchlist',()=>{
      if(!stars.size)return status('Star a stock or ETF first.');
      list=[...stars].slice(0,6);draw();
    })),header,presets,body);
    function draw() {
      status('');set({symbols:list.length?list.join(','):'none',range});
      header.replaceChildren(...list.map(s=>btn(s+' ×',()=>{list=list.filter(x=>x!==s);draw();},'md-token',{'aria-label':'Remove '+s})));
      body.replaceChildren();
      if(!list.length)return body.append(p('Choose up to six symbols to compare.'));
      const picked=list.map(s=>symbols.get(s)).filter(Boolean);
      const annual=annualPanel(picked,list);
      if(annual)body.append(annual);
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
      const fields=['price','change','cap','volume','revenue','growth','income','margin','debt','equity','debtEquity','pe','yield','country','sector','industry']
        .filter(k=>picked.some(r=>r[k]!=null && r[k]!==''));
      const priceReturn=r=>lines.find(l=>l.name===r.symbol)?.data.at(-1)[1];
      const quoteSource=r=>r.kind==='market'?'Yahoo · '+(r.currency||'native'):'Nasdaq · USD';
      const quoteTime=r=>r.kind==='market'?r.asOf:r.kind==='etf'?scan.etfs.asOf:scan.stocks.asOf;
      const filings=r=>'/markets/filings?symbol='+encodeURIComponent(r.symbol);
      const metrics=fields.map(k=>({label:labels[k],render:r=>format(r,k)}));
      metrics.unshift({label:'Name',render:r=>r.name||'—'},{label:'Price return',render:r=>pct(priceReturn(r))},
        {label:'Quote source',render:quoteSource},
        {label:'As of / retrieved',render:r=>D.stamp(quoteTime(r))});
      if(picked.some(r=>r.kind==='stock'))metrics.push({label:'SEC filings',render:r=>r.kind==='stock'?link(r.symbol+' filings',filings(r)):'—'});
      const download=()=>csv('comparison',[
        ['Symbol','Name','Quote source','Quote time','Return source','Return from','Return through','Price return %','SEC frame year','SEC retrieved',...fields.map(k=>labels[k]+(['change','growth','margin','yield'].includes(k)?' %':''))],
        ...picked.map(r=>{
          const change=priceReturn(r),dates=finite(change)?lines[0].data:null;
          return [r.symbol,r.name,quoteSource(r),quoteTime(r),dates?'Yahoo Finance (delayed)':null,dates?.[0][0],dates?.at(-1)[0],
            change,r.facts?facts.year:null,r.facts?facts.generatedAt:null,...fields.map(k=>r[k])];
        })
      ]);
      body.append(div('md-between',el('h2',null,'Side by side'),btn('Download comparison',download)));
      if(picked.length>2)body.append(p('Scroll across the table to see all '+picked.length+' symbols.','md-meta md-compare-hint'));
      body.append(table([{label:'Measure',key:'label',fixed:true},...picked.map(r=>({label:r.kind==='market'?r.symbol:assetLink(r),num:true,show:m=>m.render(r)}))],metrics,'Comparison by measure'),
        p('Market values and annual figures in USD. Price is in each instrument’s own units. Returns use the chart dates, while the quote table uses the indicated snapshots.'));
      if(picked.some(r=>r.facts))body.append(p('SEC annual figures use the '+facts.year+' reporting frame. Fiscal year ends can differ. Sales growth compares the same revenue tag year over year. Debt / equity requires positive equity. A dash means the measure is unavailable.'));
    }

    draw();
  }
  function alerts(){
    const area=el('details',{class:'md-extend'},el('summary',null,'Price notifications on this device'));
    if(!('Notification' in window)||!('serviceWorker' in navigator)||!isSecureContext||!('indexedDB' in window)){
      area.append(p('This browser does not support device alerts here. Check the target column for the latest snapshot.'));
      return {area,update(){}};
    }
    const scope='/assets/js/desk/market-alerts/',task='fynx-market-levels',message=el('p',{class:'md-meta',role:'status'});
    const enable=btn('Enable notifications',()=>send(true),'md-primary');
    const stop=btn('Turn off',disable);
    let timer,busy=false,enabled=D.store.get(key('notifications'),false)===true,reg;
    const updateUI=()=>{enable.textContent=enabled?'Check now':'Enable notifications';stop.hidden=!enabled;enable.disabled=busy;stop.disabled=busy;};
    area.append(p('Uses delayed stock and ETF snapshots. The first check includes targets already met. Later checks notify on a new crossing. Snapshots over 36 hours old are skipped. Notifications may show tickers and prices on your lock screen.'),
      tools(enable,stop),message,p('Checks every five minutes while this watchlist is running. An installed app may also get periodic checks when the browser permits. Delivery and timing depend on your device.'));
    async function post(type,rules){
      if(!reg)reg=await navigator.serviceWorker.register('/assets/js/desk/market-alert-worker.js',{scope,updateViaCache:'none'});
      const worker=reg.active||reg.installing||reg.waiting;
      if(!worker)throw Error();
      if(worker.state!=='activated')await new Promise((resolve,reject)=>{
        const timeout=setTimeout(reject,12000);
        worker.addEventListener('statechange',()=>{if(worker.state==='activated'){clearTimeout(timeout);resolve();}else if(worker.state==='redundant')reject();});
      });
      return new Promise((resolve,reject)=>{
        const channel=new MessageChannel(),timeout=setTimeout(()=>{channel.port1.close();reject();},30000);
        channel.port1.onmessage=e=>{clearTimeout(timeout);channel.port1.close();e.data?.error?reject():resolve(e.data);};
        worker.postMessage({type,rules},[channel.port2]);
      });
    }
    let pending=false;
    async function send(explicit=false){
      if(!explicit&&!enabled)return;
      if(busy){pending=true;return;}
      if(!enabled&&!Object.keys(targets).length){message.textContent='Set a price level with Edit before enabling notifications.';return;}
      busy=true;enable.disabled=stop.disabled=true;
      try{
        if(explicit&&Notification.permission==='default')await Notification.requestPermission();
        if(Notification.permission!=='granted'){message.textContent='Notifications are blocked. Check site permissions in your browser.';return;}
        if(!D.store.set(key('notifications'),true))throw Error();
        enabled=true;
        clearInterval(timer);timer=setInterval(()=>send(),300000);
        const result=await post('configure',saved('targets'));
        let background=false;
        if(reg.periodicSync){
          try{await reg.periodicSync.register(task,{minInterval:12*3600000});background=true;}catch{}
        }
        message.textContent=result.idle?'Waiting for a price target.':('Checked '+result.checked+' of '+result.total+' targets at '+new Date().toLocaleTimeString()+'. '+(background?'Periodic background checks registered.':'Keep this page open for checks.'));
      }catch{message.textContent='Could not verify the alert check. Check browser storage, connection and permissions, then retry.';}
      finally{busy=false;updateUI();if(explicit)area.open=true;if(pending){pending=false;send();}}
    }
    async function disable(){
      busy=true;enable.disabled=stop.disabled=true;
      clearInterval(timer);
      try{
        await post('stop');
        if(reg.periodicSync)await reg.periodicSync.unregister(task).catch(()=>{});
        if(!D.store.set(key('notifications'),false))throw Error();
        enabled=false;message.textContent='Price notifications are off.';
      }catch{message.textContent='Could not confirm deactivation. Retry or block notifications in your browser.';}
      finally{busy=false;updateUI();area.open=true;}
    }
    window.addEventListener('storage',e=>{
      if(e.key===key('notifications')&&!D.store.get(key('notifications'),false)){clearInterval(timer);enabled=false;message.textContent='';updateUI();}
    });
    updateUI();if(enabled)send();
    return {area,update:()=>send()};
  }
  function transfer(refresh){
    const area=el('details',{class:'md-extend'},el('summary',null,'Move a private watchlist between devices'));
    if(!window.crypto?.subtle){area.append(p('Encrypted transfers require a secure browser.'));return area;}
    const password=el('input',{type:'password',autocomplete:'new-password',maxlength:256,placeholder:'12 or more characters'});
    const file=el('input',{type:'file',accept:'application/json,.json'});
    const message=el('p',{role:'status',class:'md-meta'});
    const save=btn('Save encrypted backup',()=>run(false)),open=btn('Import backup',()=>run(true));
    const bytes=n=>crypto.getRandomValues(new Uint8Array(n));
    const encoder=new TextEncoder();
    async function run(read){
      const pass=password.value;
      if(pass.length<12){message.textContent='Choose a passphrase of at least 12 characters.';return;}
      open.disabled=save.disabled=true;
      try{
        const source=file.files?.[0];
        if(read&&(!source||source.size>3e6)){message.textContent='Choose a FYNX backup under 3 MB.';return;}
        const packet=read?JSON.parse(await source.text()):{v:1,salt:[...bytes(16)],iv:[...bytes(12)]};
        if(packet.v!==1||!Array.isArray(packet.salt)||packet.salt.length!==16||!Array.isArray(packet.iv)||packet.iv.length!==12)throw Error();
        const material=await crypto.subtle.importKey('raw',encoder.encode(pass),'PBKDF2',false,['deriveKey']);
        const secret=await crypto.subtle.deriveKey({name:'PBKDF2',salt:new Uint8Array(packet.salt),iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
        const algorithm={name:'AES-GCM',iv:new Uint8Array(packet.iv)};
        if(!read){
          const plain=encoder.encode(JSON.stringify({stars:[...stars],positions,targets}));
          const cipher=new Uint8Array(await crypto.subtle.encrypt(algorithm,secret,plain));
          packet.data=btoa(Array.from(cipher,b=>String.fromCharCode(b)).join(''));
          const text=JSON.stringify(packet);
          if(text.length>3e6)throw Error();
          D.download('fynx-watchlist.json',text,'application/json');
          message.textContent='Backup created. Keep the passphrase separate. FYNX cannot recover it.';
        }else{
          const ciphertext=Uint8Array.from(atob(packet.data),c=>c.charCodeAt(0));
          const data=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(algorithm,secret,ciphertext)));
          if(!Array.isArray(data.stars)||!data.positions||!data.targets)throw Error();
          const valid=s=>typeof s==='string'&&/^[A-Z0-9.-]{1,16}$/.test(s);
          const numeric=v=>Number.isFinite(v)&&v>=0&&v<=1e12;
          if(!data.stars.every(valid)||Object.entries(data.positions).some(([s,v])=>!valid(s)||!numeric(v.units)||!v.units||!numeric(v.cost))||
            Object.entries(data.targets).some(([s,v])=>!valid(s)||!numeric(v.price)||!v.price||!['above','below'].includes(v.side)))throw Error();
          const duplicate=Object.keys(data.positions).some(k=>Object.hasOwn(positions,k))||Object.keys(data.targets).some(k=>Object.hasOwn(targets,k));
          if(!window.confirm('Add '+data.stars.length+' stars, '+Object.keys(data.positions).length+' positions and '+Object.keys(data.targets).length+' targets to this browser? '+(duplicate?'Matching positions and targets will be replaced. ':'')+'Enabled device alerts will use these targets.'))return;
          for(const s of data.stars)stars.add(s);
          Object.assign(positions,data.positions);Object.assign(targets,data.targets);
          store('stars',[...stars]);store('positions',positions);store('targets',targets);refresh();
          message.textContent='Backup merged in this browser.';file.value='';
        }
        password.value='';
      }catch{message.textContent=read?'Could not open that file. Verify the passphrase and backup.':'Could not create a backup in this browser.';}
      finally{open.disabled=save.disabled=false;}
    }
    area.append(p('Download your stars, positions and price levels in an encrypted file. On another device, choose the file and enter the same passphrase. It never goes to a server.'),
      tools(field('Passphrase',password),save,field('Existing backup',file),open),message);
    return area;
  }
  function watchlist() {
    const notices=alerts();
    const body=div('md-watch');
    const input=picker(r=>{stars.add(r.symbol);store('stars',[...stars]);draw();},r=>r.kind!=='market','Add a stock or ETF');
    host.append(tools(input,link('Browse stocks','/markets/trending'),link('Portfolio tools','/tools/portfolio-tracker'),link('Value saved positions','/tools/portfolio-checkup#watchlist')),notices.area,transfer(()=>{draw();notices.update();}),body);
    function editor(r,draft) {
      const pos=available(positions,r.symbol), target=available(targets,r.symbol);
      const num=(v,min)=>el('input',{type:'number',min,max:'1000000000000',step:'any',inputmode:'decimal',value:v??''});
      const units=num(pos?.units,'0.00000001'), cost=num(pos?.cost,0), price=num(draft?.price??target?.price,'0.00000001');
      const side=select([['above','At or above'],['below','At or below']],target?.side||(draft?'below':'above'),()=>{});
      const form=el('form',{class:'md-tools'},draft?null:field('Shares',units),draft?null:field('Avg. cost · USD',cost),field('Price level',side),field('Target · USD',price),
        el('button',{class:'md-primary',type:'submit'},draft?(target?'Replace target':'Save target'):'Save'),btn('Cancel',()=>draw()));
      if(draft)price.required=true;
      form.onsubmit=e=>{
        e.preventDefault();
        if(draft){
          // Never write the displayed holding or clobber another tab's newer target.
          const latest=saved('targets');
          if(JSON.stringify(available(latest,r.symbol))!==JSON.stringify(target))return status('This target changed elsewhere. Refresh before editing it.');
          latest[r.symbol]={side:side.value,price:+price.value};
          if(!D.store.set(key('targets'),latest))return status('Storage unavailable. Target was not saved.');
          for(const k of Object.keys(targets))delete targets[k];
          for(const k of Object.keys(latest))if(/^[A-Z0-9.-]{1,16}$/.test(k))targets[k]=latest[k];
          draw();notices.area.open=true;notices.update();
          status('Saved a fixed price target for '+r.symbol+'. Review device notifications to control alerts.');
          return;
        }
        if(Boolean(units.value)!==Boolean(cost.value))return status('Enter both shares and cost, or clear both to remove a position.');
        if(units.value)positions[r.symbol]={units:+units.value,cost:+cost.value};else delete positions[r.symbol];
        if(price.value)targets[r.symbol]={side:side.value,price:+price.value};else delete targets[r.symbol];
        status('Updated '+r.symbol+' in this browser.');store('positions',positions);store('targets',targets);draw();notices.update();
      };
      const panel=div('md-panel',el('h3',null,r.symbol+' · '+r.name),form,draft?null:p('Clear a target or both position fields and save to remove them. No order will be placed.'));
      if(draft){
        panel.insertBefore(p('From Fair Value · fixed USD price. Future changes to your model do not update this target. '+(target?'Current target '+(target.side==='above'?'≥ ':'≤ ')+usd(target.price)+'. ':'')+'Saving leaves your position unchanged. If alerts are enabled on this device a match may notify immediately.'),form);
      }
      body.querySelector('.md-editor').replaceChildren(panel);
      (draft?price:units).focus();
    }
    function draw() {
      const ids=[...new Set([...stars,...Object.keys(positions),...Object.keys(targets)])];
      const rows=ids.map(s=>symbols.get(s)).filter(Boolean);
      body.replaceChildren();
      if(!ids.length)return body.append(div('md-editor'),div('md-empty',el('h2',null,'Follow your first company'),p('Search above or use the stars on Trending and Rankings. You can add a price level or a holding later.'),link('Explore company rankings →','/markets/rankings')));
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
        table([{label:'Save',show:star},{key:'symbol',label:'Symbol',show:r=>r.kind==='stock'?div('md-name',tick(r),link('Value '+r.symbol,'/tools/fair-value?symbol='+encodeURIComponent(r.symbol)+'#model')):tick(r)},{key:'price',label:'Price',num:true,show:r=>usd(r.price)},{key:'change',label:'Change',num:true,show:r=>pct(r.change)},
          {label:'Target',show:targetStatus},{label:'Shares',num:true,show:r=>positionsBySymbol.get(r.symbol)?.units??'—'},
          {label:'Value',num:true,show:r=>D.money(positionsBySymbol.get(r.symbol)?.market)},{label:'Gain',num:true,show:r=>D.money(positionsBySymbol.get(r.symbol)?.gain)},
          {label:'Position or target',show:r=>btn('Edit '+r.symbol,()=>editor(r))}],rows,'My market watchlist'));
    }
    watchRender=draw;draw();
    if(location.hash==='#review-price'){
      let draft;
      try{
        const raw=sessionStorage.getItem('fynx.market.review');
        sessionStorage.removeItem('fynx.market.review');
        draft=JSON.parse(raw);
      }catch{}
      const r=symbols.get(draft?.symbol);
      if(r?.kind==='stock'&&finite(draft.price)&&draft.price>=1e-8&&draft.price<=1e12&&finite(draft.at)&&draft.at<=Date.now()&&Date.now()-draft.at<300000)editor(r,draft);
      else status('No current target to review. Reopen a company in Fair Value and try again.');
    }
  }
  // Keep provider prices, display rights, delays and attribution inside TradingView.
  // Only offer markets confirmed to return local listings and local currencies.
  const venues=[
    ['argentina','Argentina','ARS'],['australia','Australia','AUD'],['brazil','Brazil','BRL'],['canada','Canada','CAD'],
    ['chile','Chile','CLP'],['china','China','CNY'],['colombia','Colombia','COP'],['germany','Germany','EUR'],
    ['greece','Greece','EUR'],['hungary','Hungary','HUF'],['india','India','INR'],['indonesia','Indonesia','IDR'],
    ['italy','Italy','EUR'],['mexico','Mexico','MXN'],['poland','Poland','PLN'],['romania','Romania','RON'],
    ['switzerland','Switzerland','CHF'],['taiwan','Taiwan','TWD'],['turkey','Türkiye','TRY'],['uae','United Arab Emirates','AED'],
    ['america','United States','USD'],['vietnam','Vietnam','VND']
  ];
  const worldPath='/markets/rankings?market=germany',chartPath='/markets/compare?chart=NASDAQ:AAPL';
  function providerView(isChart) {
    const box=div('md-provider'),settings=div('md-tools');
    const choices=venues.map(([id,title,ccy])=>[id,title+' · '+ccy]);
    let market=choices.some(([k])=>k===get('market'))?get('market'):'germany';
    let symbol=get('chart').toUpperCase();
    const valid=s=>/^(?:[A-Z0-9_]{1,20}:)?[A-Z0-9][A-Z0-9._!-]{0,25}$/.test(s);
    if(!valid(symbol))symbol='NASDAQ:AAPL';
    const dark=document.documentElement.dataset.theme==='dark'?'dark':'light';
    const src='https://www.tradingview.com/'+(isChart?'chart/':'screener/');
    function draw() {
      const venue=choices.find(([k])=>k===market)[1];
      const config={width:'100%',height:'100%',locale:'en',...(isChart?
        {symbol,interval:'15',timezone:'exchange',theme:dark,style:'1',allow_symbol_change:true,hide_side_toolbar:false,withdateranges:true}:
        {market,defaultColumn:'overview',defaultScreen:'most_capitalized',showToolbar:true,colorTheme:dark})};
      const type=isChart?'advanced-chart':'screener';
      const title=isChart?'Interactive chart · '+symbol:'Listed companies · '+venue;
      set(isChart?{chart:symbol}:{market});
      const frame=el('iframe',{title,referrerpolicy:'strict-origin-when-cross-origin',allowfullscreen:true,
        sandbox:'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms',
        src:'https://www.tradingview-widget.com/embed-widget/'+type+'/?locale=en#'+encodeURIComponent(JSON.stringify(config))});
      const credit=link(isChart?'Track all markets on TradingView ↗':'Stock screener by TradingView ↗',src,true);
      box.replaceChildren(div('md-between',el('h2',null,title),credit),
        p(isChart?'Check the exchange, currency and delay shown in the chart. Use the symbol and interval menus to change the view.':'Sorted initially by market value. Use Filters for a narrower list. Quotes can be delayed or unavailable by exchange. Check the venue before comparing currencies.'),
        frame,div('md-between',p('Embedded by TradingView. The FYNX download and target tools use separate snapshots.'),link('Open in TradingView ↗',src+(isChart?'?symbol='+encodeURIComponent(symbol):''),true)));
    }
    if(isChart){
      const input=el('input',{type:'search',value:symbol,maxlength:47,placeholder:'NASDAQ:AAPL',required:true});
      const form=el('form',{class:'md-tools'},field('Exchange and ticker',input),el('button',{type:'submit',class:'md-primary'},'Load chart'));
      form.onsubmit=e=>{e.preventDefault();const id=input.value.trim().toUpperCase();
        if(!valid(id)){status('Enter a ticker or a symbol such as NASDAQ:AAPL.');return;}
        symbol=id;status('');draw();
      };
      settings.append(form);
      for(const [name,ticker] of [['Apple','NASDAQ:AAPL'],['Bitcoin','COINBASE:BTCUSD'],['Euro','FX:EURUSD'],['Gold','OANDA:XAUUSD']]){
        settings.append(btn(name,()=>{symbol=input.value=ticker;status('');draw();}));
      }
    }else settings.append(field('Listing market',select(choices,market,v=>{market=v;draw();})),link('Economic indicators by country →','/markets/economic-data?source=world'));
    $('.md-title h1').textContent=isChart?'Interactive market chart':'International stocks';
    $('.md-title p').textContent=isChart?'Explore price bars, volume and technical studies. A chart can use a different venue and time period from a closing-price comparison.':'Explore companies on 22 markets in their trading currencies. Choose a market, then sort by market value, price or performance.';
    $('.md-notes>div:first-child').replaceChildren(el('h2',null,'Data coverage'),p('TradingView controls instrument availability and quote timing. The share link saves the starting '+(isChart?'symbol':'market')+' only. Edits inside the widget stay there.'));
    host.replaceChildren(tools(link('← '+(isChart?'Compare investments':'US company rankings'),location.pathname),
      link(isChart?'International stocks':'Interactive chart',isChart?worldPath:chartPath)),settings,box);
    draw();
  }
  boot(async()=>{
    if(page==='rankings'&&get('market'))return providerView(false);
    if(page==='compare'&&get('chart'))return providerView(true);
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
    if(page!=='watchlist')host.append(tools(link('International stocks · 22 markets →',worldPath),link('Interactive chart →',chartPath)));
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
