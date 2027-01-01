// Same public screen for company, private and practice inputs. All data enters as text.
window.FynxModel = function(host,company,base) {
  'use strict';
  if (!host) return;
  const D=window.FynxDesk,V=window.FynxValuation,{el,link}=D;
  const num=(x,p=2)=>Number.isFinite(x)?x.toLocaleString(undefined,{maximumFractionDigits:p}):'—';
  const money=x=>Number.isFinite(x)?'$'+num(x):'Unavailable';
  const note=(...x)=>el('p',{class:'muted small'},...x);
  const btn=(text,onclick)=>el('button',{type:'button',class:'secondary',onclick},text);
  const row=(...x)=>el('div',{class:'actions'},...x);
  const box=(name,...x)=>el('details',null,el('summary',null,name),...x);
  function table(labels,rows){
    return el('div',{class:'fv-scroll',tabindex:0,role:'region','aria-label':labels.join(', ')},el('table',null,
      el('thead',null,el('tr',null,labels.map(v=>el('th',{scope:'col'},v)))),
      el('tbody',null,rows.map(a=>el('tr',null,a.map((v,i)=>el(i?'td':'th',i?null:{scope:'row'},v)))))));
  }
  host.replaceChildren();
  const c=company, f=c?.facts, quote=base?.scan.stocks?.asOf;
  const stamp=c?c.symbol+' · FY '+f.year+' · '+String(quote||'Quote date unknown').slice(0,10):'Manual · USD';
  const ready=c&&c.usable&&c.agree>.8&&c.agree<1.2;
  const restricted=['Real Estate','Finance'].includes(c?.sector);
  const scaled=x=>Number.isFinite(x)?x/1e6:'';
  const source={...V.defaults, revenue:scaled(c?.revenue),margin:c?.revenue>0&&Number.isFinite(c.ebit)?100*c.ebit/c.revenue:'',
    shares:ready?f.shares[0]/1000:'',cash:scaled(c?.cash),debt:Number.isFinite(f?.debt?.[0])&&Number.isFinite(f?.debtNow?.[0])?scaled(c.debt):'',
    price:ready&&quote&&Date.parse(quote)<=Date.now()&&Date.now()-Date.parse(quote)<7*864e5?c.price:''};
  const meta={label:stamp,source:c?'SEC frames · delayed US listing':'Manual',cik:f?.cik??null,quote:quote??null,filings:base?.q.generatedAt??null,units:'USD millions / million diluted shares',version:V.version};
  let start=source,current={...source},baseline=null,undo=null,origin=stamp,dirty=false;
  const status=note(),summary=el('div',{'aria-live':'polite'}),forecast=el('div'),comparison=el('div'),peer=el('div'),drivers=el('div');
  const input=(k,label,v,fn)=>el('label',null,label,el('input',{type:'number',step:'any','data-field':k,value:v,oninput:e=>fn(e.target.value)}));
  const fields=el('div',{class:'fv-fields'}),extra=el('div',{class:'fv-fields'});
  const select=(options,fn)=>el('select',{onchange:e=>fn(e.target.value)},options.map(([v,t])=>el('option',{value:v},t)));
  const years=select([[5,'5 years'],[10,'10 years']],v=>{current.years=+v;changed();});
  const mode=select([['quick','Quick · NOPAT'],['detail','Detailed · cash flows'],['exit','Detailed · exit multiple']],v=>{
    current.detail=v!=='quick';
    if(v==='exit') current.exit='';else delete current.exit;
    refresh();changed();
  });
  function refresh(){
    fields.replaceChildren();extra.replaceChildren();
    mode.value=current.exit!=null?'exit':current.detail?'detail':'quick';years.value=current.years;
    for(const [k,label] of Object.entries(V.fields)){
      if((!current.detail&&['da','capex','wc'].includes(k))||(current.detail&&k==='reinvest')||(k==='exit'&&current.exit==null)||(k==='terminal'&&current.exit!=null))continue;
      (['assets','preferred','minority','other','losses','dilution','target'].includes(k)?extra:fields).append(input(k,label+(k==='target'?' (optional)':''),current[k]??'',v=>{
        if(v===''&&k==='target') delete current[k];else current[k]=v;
        changed();
      }));
    }
  }
  const solve=select([['growth','Revenue growth'],['margin','Starting margin']],draw);solve.setAttribute('aria-label','Solve for');
  const explanation=note(),manual=el('details',{open:!c},el('summary',null,'Edit assumptions'),note('USD millions except price and percentages. Use the same split basis for price and diluted shares. Blank price disables comparison.'),row(el('label',null,'Forecast ',years),el('label',null,'Reinvestment ',mode)),fields,box('Margin path, dilution and equity adjustments',extra));
  const w={free:4,beta:1,premium:6,country:0,rate:5,shield:25,equity:60,debt:40,preferred:0,prefRate:0},wr=note(),wa=el('div',{class:'fv-fields'});
  function updateRate(){try{const r=V.wacc(w);wr.textContent='Equity / debt / preferred weights '+r.weights.map(x=>num(x)+'%').join(' · ')+'. Equity cost '+num(r.ke)+'%, after-tax debt '+num(r.kd)+'%. WACC '+current.wacc+'% → '+num(r.rate,4)+'%.';}catch(e){wr.textContent=e.message;}}
  ['USD risk-free %','Levered beta','Equity premium %','Incremental country %','Borrowing rate %','Usable tax shield %','Market equity','Market debt','Preferred value','Preferred cost %'].forEach((s,i)=>{const k=Object.keys(w)[i];wa.append(input('w-'+k,s,w[k],v=>{w[k]=v;updateRate();}));});
  const wacc=box('Cost of capital · apply to DCF',note('Illustrative inputs. Replace with market values and a USD rate matched to the horizon. Enter a beta measured over a consistent index window. Set the shield to zero if unusable. Include country exposure only once.'),wa,wr,
    row(btn('Apply to DCF',()=>{try{const r=V.wacc(w);undo=current.wacc;current.wacc=r.rate;refresh();changed();}catch{updateRate();}}),btn('Undo rate',()=>{if(undo!=null){current.wacc=undo;undo=null;refresh();changed();}}),link('Beta and debt structure','/corporate-finance/cost-of-capital')));
  function changed(){dirty=true;draw();}
  function draw(){
    summary.replaceChildren();forecast.replaceChildren();drivers.replaceChildren();explanation.textContent='';updateRate();
    status.textContent=origin+(dirty?' · Unsaved edits':' · Starting assumptions');
    comparison.textContent=baseline?'Pinned '+baseline.label+' · '+money(baseline.value):'';
    let r;
    try{r=V.forecast(current);}catch(e){summary.append(note(e.message+' Enter missing amounts explicitly, including true zeroes.'));return;}
    const cases=V.scenarios(current),values=cases.map(x=>x.value).filter(Number.isFinite);
    const points=[...values,r.price].filter(Number.isFinite);
    const low=Math.min(...points),span=Math.max(...points)-low;
    const bar=el('div',{class:'fv-range',role:'img','aria-label':cases.map(x=>x.name+' '+money(x.value)).join(', ')+', price '+money(r.price)});
    for(const x of [...cases,{name:'Price',value:r.price}])if(x.value!=null)bar.append(el('i',{class:'fv-'+x.name,style:'left:'+(span?(x.value-low)*100/span:50)+'%',title:x.name+' '+money(x.value)}));
    const metrics=[['Observed price',money(r.price),r.price?'USD per share':'Optional'],['Base FCFF',money(r.value),r.value?'Per diluted share':'No positive equity'],['Case range',values.length>1?money(Math.min(...values))+' – '+money(Math.max(...values)):'Insufficient cases','Growth ±3 pts · WACC ∓1 pt'],['Gap / safety',r.gap==null?'Unavailable':num(r.gap)+'% / '+num(r.safety)+'%','Value vs price / price vs value']];
    summary.append(D.metrics(metrics),bar,note(cases.map(x=>x.name+' '+money(x.value)).join('   ·   ')+'   ·   Vertical line = price. These cases can reverse order when growth consumes cash.'),note('This estimate depends on your assumptions. It is not a forecast or investment advice.'));
    if(r.unstable)summary.append(note('Small terminal spread. Tiny assumption changes can dominate the result.'));
    if(baseline&&r.value)comparison.append(' · Change '+money(r.value-baseline.value));
    if(r.price){
      const a=V.reverse(current,solve.value);
      explanation.textContent=(a.status==='verified'?'At '+num(a.rate,4)+'% '+a.key+', the model reprices to '+money(a.check)+'.':'No unique answer ('+a.status+').')+' FCFF · '+current.years+' years · '+a.bounds.join('% to ')+'% · other assumptions fixed.'+(c?.sales5?' Historical annual sales growth '+num(c.sales5.rate)+'%.':'');
    }else explanation.textContent='Add a current, compatible price to solve for growth or margin.';
    const effects=['growth','margin','wacc',current.exit!=null?'exit':'terminal'].map(k=>{
      try{const value=V.forecast({...current,[k]:+current[k]+1}).value;return [V.fields[k],value&&r.value?value-r.value:null];}catch{return [V.fields[k],null];}
    }).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
    drivers.append(note('Largest effects per +1 point or turn · '+effects.slice(0,2).map(([k,v])=>k+' '+money(v)).join(' · ')));
    forecast.append(table(['Year','Sales','EBIT','Tax','Reinvest','FCFF','Factor','PV'],r.rows.map(x=>[x.year,...[x.revenue,x.ebit,x.taxes,x.reinvest,x.fcff,x.factor,x.pv].map(n=>num(n,4))])),
      note('Forecast PV '+num(r.pv)+' + terminal PV '+num(r.pvTerminal)+' ('+num(r.terminalShare)+'%) = enterprise '+num(r.ev)+'. Add excess cash and other assets, deduct debt, preferred, minority and other claims once. Common equity '+num(r.equity)+' ÷ '+num(r.shares,4)+' million shares after dilution.'),
      table(['WACC / growth',...[-2,0,2].map(g=>num(+current.growth+g)+'%')],[-1,0,1].map(k=>[num(+current.wacc+k)+'%',...[-2,0,2].map(g=>{try{return money(V.forecast({...current,wacc:+current.wacc+k,growth:+current.growth+g}).value);}catch{return 'Invalid';}})])));
  }
  function reset(d=source,label=stamp){current={...d};start=d;origin=label;baseline=null;undo=null;dirty=false;refresh();draw();}
  const go=btn('Open in Pro',()=>{
    try{V.forecast(current);sessionStorage.setItem('fynx.valuation.pending',JSON.stringify({...current,kind:'fcff',version:V.version,label:origin,source:origin===stamp?meta.source:origin,asOf:meta.quote}));
      location.assign('/pro?tool=valuation#workbench');}catch(e){status.textContent=e.message;}
  });
  const pin=btn('Compare',()=>{try{const r=V.forecast(current);if(!r.value)throw Error('Pin a positive equity value.');baseline={label:origin,value:r.value,input:{...current}};draw();}catch(e){status.textContent=e.message;}});
  const actions=row(pin,btn('Reset',()=>reset(start,origin)),go,btn('Print',()=>window.print()));
  if(c&&ready&&!restricted){
    actions.append(btn('Review watchlist target',()=>{
      let price;
      try{
        price=V.forecast(current).value;
        if(!Number.isFinite(price)||price<1e-8||price>1e12)throw Error('Use a positive model value within the watchlist price range.');
      }catch(e){status.textContent=e.message;return;}
      // One-use, same-tab review. No notes, holdings or assumptions in the URL.
      try{
        sessionStorage.setItem('fynx.market.review',JSON.stringify({symbol:c.symbol,price:Number(price.toFixed(8)),at:Date.now()}));
        location.assign('/markets/watchlist#review-price');
      }catch{status.textContent='Tab storage is unavailable. Open My market watchlist to set a target manually.';}
    }));
  }
  const model=box('How was this calculated?',note('FCFF is EBIT less cash tax and reinvestment. Quick mode reinvests a share of positive operating profit after tax. Detailed mode uses capex plus extra working capital less depreciation. Losses offset future profit. No immediate refund.'),
    note('Discount each annual flow at WACC. At year end, divide normalized next cash flow by WACC less long-run growth, or use final EBITDA × exit multiple. The margin moves in equal steps to the target. Annual dilution compounds through exit. The gap divides by price. Safety divides by value.'),
    note('Growth, WACC, tax, reinvestment, long-run rates and zero adjustments start as assumptions. Verify excess cash, claims and share basis against the filing. Missing components require manual entry.'),
    link('Valuation methodology and practice','/learn/paths#valuation'),forecast);
  if(c){
    const group=el('input',{type:'search',value:c.industry||c.sector});
    const content=el('div');
    function renderGroup(){
      const s=group.value.toLowerCase().trim(),rows=base.list.filter(x=>x.usable&&(s.includes(',')?s.split(',').some(t=>t.trim()===x.symbol.toLowerCase()):[x.industry,x.sector,x.country,x.symbol].some(v=>String(v||'').toLowerCase().includes(s))));
      const keys=[['pe','P/E'],['pb','P/B'],['ps','P/S'],['evSales','EV / sales'],['evEBIT','EV / EBIT'],['fcfYield','FCF yield %'],['op','EBIT margin %'],['sales1','Sales growth %'],['roc','Return on tangible capital %'],['debtEquity','Debt / equity'],['payout','Payout %']];
      const describe=x=>({...x,evSales:x.ev>0&&x.revenue>0?x.ev/x.revenue:null,evEBIT:x.ev>0&&x.ebit>0?x.ev/x.ebit:null,op:Number.isFinite(x.ebit)&&x.revenue>0?100*x.ebit/x.revenue:null});
      const data=rows.map(describe),own=describe(c);
      const bridge=(i,multiple)=>{
        const metric=[own.ni,own.equity,own.revenue,own.revenue,own.ebit][i];
        const net=i<3?0:Number.isFinite(own.cash)&&Number.isFinite(own.debt)?own.debt-own.cash:null;
        if(!(metric>0&&multiple>0&&own.count>0&&Number.isFinite(net)))return '—';
        const result=(multiple*metric-net)/own.count;
        return box(result>0?money(result):'No positive equity',note(num(multiple)+' × $'+num(metric/1e6)+'m '+(i<3?'':'less $'+num(net/1e6)+'m net debt ')+'divided by '+num(own.count/1e6)+'m shares. Reported cash is treated as excess. Additional claims are assumed zero.'));
      };
      content.replaceChildren(note('US listings · annual FY '+c.year+' · excludes this issuer, duplicates and mismatched fiscal years. Fewer than five observations is a thin sample. Per-share illustrations require three observations and a positive underlying metric. Negative yields and margins are retained.'),
        table(['Measure','Company','Q1','Median','Q3','Count','Implied / share','Coverage'],keys.map(([key,label],i)=>{
          const r=V.peers(data,c,key,i<5);
          return [label,...[own[key],r.low,r.median,r.high].map(x=>num(x)),r.count+(r.count<5?' · thin':''),i<5&&r.count>=3?bridge(i,r.median):'—',box('Inspect',note('Included · '+(r.included.map(x=>x.symbol).join(', ')||'None')),note(r.excluded.map(x=>x.join(' · ')).join(', ')))];
        })));
      const history=box('Compare annual operating benchmarks');
      const ratios={margin:'Operating income / sales',growth:'Sales change / prior sales',capex:'Capex / sales',wc:'Net current assets / sales',fcf:'Operating cash less capex / sales',leverage:'Both debt components / equity',payout:'Dividends / profit',cash:'Cash / assets'};
      const historyRows=el('div');
      const metric=select(Object.entries(ratios),historyTable);
      metric.setAttribute('aria-label','Historical ratio');
      function historyTable(){
        const key=metric.value;
        const series=Array.from({length:Math.min(6,c.facts.revenue?.length||1)},(_,i)=>{
          const year=c.year-i,report=V.annualRatios(c,year);
          const result=V.peers(rows.map(x=>V.annualRatios(x,year)),report,key,false);
          return [year,num(report[key]),num(result.low),num(result.median),num(result.high),result.count+(result.count<5?' · thin':''),box('Inspect',note('Included · '+(result.included.map(x=>x.symbol).join(', ')||'None')),note('Omitted · '+(result.excluded.map(x=>x.symbol).join(', ')||'None')))];
        });
        historyRows.replaceChildren(table(['FY','Company %','Q1 %','Median %','Q3 %','N','Members'],series));
      }
      history.append(note('Annual SEC frames · '+String(meta.filings||'Collection date unavailable').slice(0,10)+' · same current US-listed group, matched by fiscal year. Requires a positive denominator and reported components. This view has survivorship bias. Earlier filings may have been restated.'),metric,historyRows,note('No separate Europe or emerging-market feed. International listings, historical price multiples, beta, risk premia, WACC and option series are unavailable in this snapshot.'));
      history.addEventListener('toggle',()=>{if(history.open)historyTable();});
      content.append(history);
    }
    group.addEventListener('input',renderGroup);
    const peers=box('Peers and industry benchmarks',el('label',null,'Industry, sector, country or tickers separated by commas',group),content);
    peers.addEventListener('toggle',()=>{if(peers.open)renderGroup();});peer.append(peers);
  }
  const equity=el('div',{class:'fv-fields'}),result=note(),e={ke:10,g:2,book:c?.book??'',earnings:'',flow:''};
  const kind=select([['dividend','Dividend discount'],['fcfe','Equity cash flow'],['residual','Residual income']],calc);kind.setAttribute('aria-label','Valuation method');
  function calc(){try{const v=V.equityModel(kind.value,e);result.textContent=v>0?'Equity per share '+money(v)+'.':'No positive residual value.';}catch(err){result.textContent=err.message;}}
  Object.keys(e).forEach((k,i)=>equity.append(input('eq-'+k,['Equity return %','Stable growth %','Book / share','Next EPS','Next dividend or FCFE / share'][i],e[k],v=>{e[k]=v;calc();})));
  const alternative=box('Dividends, FCFE and residual income',kind,note('For a sustainable payout or equity cash flow, divide the next payment by equity return less growth. For financial firms, add the value of excess earnings over the book capital charge to book value. Assume stable growth and clean surplus. No second debt deduction.'),equity,result);
  const title=el('h3',null,c?c.name+' · '+c.symbol:'Build a valuation');
  host.append(title,status);
  if(c)host.append(note('USD millions · SEC annual frames · CIK '+f.cik+' · weighted average diluted shares. Balance dates can differ. Treat available cash as excess only after review. ',link('SEC filings','https://www.sec.gov/edgar/browse/?CIK='+f.cik,true),' · ',link('Full statements','/tools/company-financials?symbol='+encodeURIComponent(c.symbol))));
  if(c)host.append(row(link('My market watchlist','/markets/watchlist'),link('Company news','/news/search?q='+encodeURIComponent(c.symbol)),link('Research notebook','/research/notebook?symbol='+encodeURIComponent(c.symbol))));
  if(!ready&&c)host.append(note('Share basis uncertain. Enter adjusted share count and price manually.'));
  if(restricted){alternative.open=true;host.append(note('Operating DCF is unsuitable for this sector. Use equity methods or the asset approach.'),alternative,link('Asset approach','/corporate-finance/company-valuation#assets'),peer);return;}
  if(!c)host.append(row(btn('Load worked example',()=>reset(V.practice,'Fictional practice · USD')),btn('Blank company',()=>reset())));
  host.append(summary,drivers,comparison,actions,manual,wacc,box('What needs to happen?',solve,explanation),model,peer,alternative,
    row(link('Startup funding','/corporate-finance/startup-funding'),link('Stock Ideas','/markets/stock-ideas#below-model'),link('Learn','/learn/paths#valuation')));
  if(c)manual.open=true;
  reset();
};
