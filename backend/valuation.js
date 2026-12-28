// v1. Amounts and diluted shares in millions. The input contract uses percentage
// points, like finance/core.js. Inside the forecast, all rates are fractions.
(function (root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.FynxValuation = build();
})(globalThis, function () {
  'use strict';
  const version = 'FCFF-1', annualVersion = 'FCFF-2';
  function number(x, label, lo = -1e10, hi = 1e10) {
    if (typeof x === 'string' && /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(x.trim())) x = Number(x);
    if (!Number.isFinite(x) || x < lo || x > hi) throw Error('Check ' + label + ' (' + lo + ' to ' + hi + ').');
    return x;
  }
  const defaults = {years:5, growth:4, tax:21, reinvest:20, wacc:9, terminal:2.5, preferred:0, minority:0, other:0, assets:0, dilution:0, losses:0};
  const fields = {revenue:'Annual sales',margin:'EBIT margin %',growth:'Revenue growth %',wacc:'WACC %',terminal:'Long-run growth %',tax:'Operating tax %',reinvest:'Reinvested NOPAT %',debt:'Interest-bearing debt',cash:'Excess cash',shares:'Diluted shares',price:'Price per share',assets:'Other assets',preferred:'Preferred claims',minority:'Noncontrolling interests',other:'Other claims',losses:'Unused tax losses',dilution:'Annual dilution %',da:'D&A / sales %',capex:'Capex / sales %',wc:'Δ working capital / sales %',target:'Final EBIT margin %',exit:'Final EV / EBITDA ×'};
  const practice = {...defaults, revenue:1000, margin:20, tax:25, reinvest:100/3, growth:0, wacc:10, terminal:0, cash:100, debt:200, shares:50, price:15};
  function compare(value, price) {
    return value > 0 && price > 0 ? {gap:(value / price - 1)*100,safety:(1-price/value)*100} : {gap:null,safety:null};
  }
  function wacc(d) {
    const n = (k, hi=1e10) => number(d[k],k,0,hi);
    const e=n('equity'), debt=n('debt'), p=n('preferred'), total=e+debt+p;
    if (!total) throw Error('Enter market values for the capital structure.');
    const ke=number(d.free,'risk-free rate',-10,100)+number(d.beta,'beta',-5,10)*n('premium',100)+n('country',100);
    const kd=n('rate',100)*(1-n('shield',100)/100);
    return {ke,kd,rate:(e*ke+debt*kd+p*n('prefRate',100))/total,weights:[e,debt,p].map(x=>100*x/total)};
  }
  // Year-specific changes are percentage points relative to the original
  // trajectory. A shift in the common growth rate therefore moves all years
  // together, including in scenario comparisons and the inverse calculation.
  const drivers=detail=>['growth','margin','tax',...(detail?['da','capex','wc']:['reinvest'])];
  function annualChanges(d,years,detail){
    if(d.version!==annualVersion){
      if(d.stages!=null)throw Error('Annual changes require the annual model version.');
      return null;
    }
    if(!Array.isArray(d.stages)||d.stages.length!==years)throw Error('Enter one set of changes for each forecast year.');
    const keys=drivers(detail);
    return Array.from(d.stages,(row,i)=>{
      if(!row||Array.isArray(row)||typeof row!=='object'||Object.keys(row).some(k=>!keys.includes(k)))throw Error('Check year '+(i+1)+' drivers and reinvestment mode.');
      return Object.fromEntries(keys.map(k=>[k,Object.hasOwn(row,k)?number(row[k],'year '+(i+1)+' '+fields[k],-600,600)/100:0]));
    });
  }
  function forecast(d) {
    const n=(k,l=0,h=1e10)=>number(d[k],fields[k]||k,l,h);
    const years=n('years',5,10), g=n('growth',-90,200)/100, tax=n('tax',0,100)/100, margin=n('margin',-500,100)/100;
    if (![5,10].includes(years)) throw Error('Choose five or ten years.');
    const target=d.target==null?margin:n('target',-500,100)/100;
    const k=n('wacc',.1,100)/100, t=n('terminal',-20,20)/100;
    const exit=d.exit==null?null:n('exit',.01,100);
    if (!exit && k-t < .001-1e-12) throw Error('WACC must exceed long-run growth by at least 0.1 percentage point.');
    const detail=d.detail===true;
    if (exit&&!detail) throw Error('Use detailed mode for EV / EBITDA.');
    const f=detail?0:n('reinvest',0,500)/100, da=detail?n('da',0,100)/100:0, cap=detail?n('capex',0,500)/100:0, wc=detail?n('wc',-100,100)/100:0;
    const stages=annualChanges(d,years,detail);
    const dilution=n('dilution',0,100)/100, shares=n('shares',1e-8)*(1+dilution)**years;
    const price=d.price==null||d.price===''?null:n('price',.000001);
    let revenue=n('revenue',.000001), losses=n('losses'), pv=0;
    const rows=[];
    for(let y=1;y<=years+1;y++){
      const normalized=y>years;
      // Normalize to the final explicit year's economics, except for growth.
      const a=stages?.[Math.min(y,years)-1];
      const adjusted=(key,base,lo,hi)=>{
        if(!a)return base;
        const x=base+a[key];
        if(x<lo-1e-12||x>hi+1e-12)throw Error('Year '+y+' '+fields[key]+' must be between '+(lo*100)+' and '+(hi*100)+'.');
        return Math.max(lo,Math.min(hi,x));
      };
      const growth=normalized?t:adjusted('growth',g,-.9,2);
      const m=adjusted('margin',margin+(target-margin)*Math.min(1,y/years),-5,1);
      const taxRate=adjusted('tax',tax,0,1);
      const dep=detail?adjusted('da',da,0,1):0, investment=detail?adjusted('capex',cap,0,5):0;
      const working=detail?adjusted('wc',wc,-1,1):0;
      revenue*=1+growth;
      const ebit=revenue*m;
      // No immediate refund. Do not capitalize a finite tax shield forever.
      const offset=normalized?0:Math.min(losses, Math.max(0,ebit));
      losses+=Math.max(0,-ebit)-offset;
      const taxes=Math.max(0,ebit-offset)*taxRate, nopat=ebit-taxes;
      const reinvest=detail?revenue*(investment+working-dep):Math.max(0,nopat)*adjusted('reinvest',f,0,5);
      const fcff=nopat-reinvest, factor=(1+k)**(-y);
      rows.push({year:y,revenue,ebit,taxes,nopat,reinvest,fcff,factor,pv:fcff*factor,da:detail?revenue*dep:null,capex:detail?revenue*investment:null,wc:detail?revenue*working:null});
      if(!normalized) pv+=fcff*factor;
    }
    const next=rows.pop(), last=rows.at(-1), terminal=exit?exit*(last.ebit+last.da):next.fcff/(k-t);
    if (terminal < 0) throw Error('Negative terminal economics. Set a credible path to profitability or use liquidation value.');
    const pvTerminal=terminal*last.factor, ev=pv+pvTerminal;
    const equity=ev+n('cash')+n('assets')-n('debt')-n('preferred')-n('minority')-n('other');
    const value=equity>0?equity/shares:null;
    return {version:stages?annualVersion:version,rows,pv,next:next.fcff,terminal,pvTerminal,ev,equity,shares,value,price,...compare(value,price),terminalShare:ev>0?100*pvTerminal/ev:null,unstable:!exit&&k-t<.01};
  }
  function reverse(d,key='growth') {
    if(!['growth','margin'].includes(key)) throw Error('Choose growth or margin.');
    const price=number(d.price,'price',.000001), bounds=key==='growth'?[-90,200]:[-100,100];
    const at=x=>{try{return forecast({...d,[key]:x}).equity/forecastShares-price;}catch{return NaN;}};
    const forecastShares=Number(d.shares)*(1+Number(d.dilution)/100)**Number(d.years);
    const roots=[];
    let a=bounds[0], fa=at(a);
    for(let b=a+1;b<=bounds[1];b++){
      const fb=at(b);
      if(Math.abs(fa)<1e-9) roots.push(a);
      if(fa*fb<0 && Math.min(Math.abs(fa),Math.abs(fb))>=1e-9){
        let l=a,h=b;
        for(let i=0;i<55;i++){const mid=(l+h)/2;if(at(mid)*fa>0)l=mid;else h=mid;}
        roots.push((l+h)/2);
      }
      a=b;fa=fb;
    }
    if(Math.abs(fa)<1e-9) roots.push(a);
    if(roots.length!==1)return {key,bounds,status:roots.length?'ambiguous':'no bracket'};
    const rate=roots[0],check=forecast({...d,[key]:rate}).value;
    return {key,bounds,status:check>0&&Math.abs(check-price)<.01?'verified':'no match',rate,check};
  }
  function scenarios(d) {
    return [-1,0,1].map((s,i)=>{
      const name=['Bear','Base','Bull'][i],input={...d,growth:+d.growth+s*3,wacc:+d.wacc-s};
      try{return {name,value:forecast(input).value};}catch(e){return {name,value:null,reason:e.message};}
    });
  }
  function equityModel(kind,d) {
    const k=number(d.ke,'cost of equity',.1,100)/100,g=number(d.g,'perpetual growth',-50,50)/100;
    if(k-g<.001-1e-12)throw Error('Keep the equity return at least 0.1 point above growth.');
    if(kind==='residual'){
      const b=number(d.book,'book per share',.0001);
      return b+(number(d.earnings,'next EPS')-k*b)/(k-g);
    }
    if(!['dividend','fcfe'].includes(kind))throw Error('Select an equity method.');
    return number(d.flow,'next payment per share',.0001)/(k-g);
  }
  function quantiles(values) {
    const v=values.filter(Number.isFinite).sort((a,b)=>a-b);
    const q=p=>{const i=(v.length-1)*p,j=Math.floor(i);return v.length?v[j]+(i-j)*(v[Math.ceil(i)]-v[j]):null;};
    return {count:v.length,low:q(.25),median:q(.5),high:q(.75)};
  }
  function peers(rows,subject,key,positive=true) {
    const seen=new Set([subject.symbol,subject.facts?.cik].filter(Boolean)),included=[],excluded=[];
    for(const c of rows){
      const id=c.facts?.cik||c.symbol;
      const reason=seen.has(c.symbol)||seen.has(id)?'Subject or duplicate':c.year!==subject.year?'Different fiscal year':!Number.isFinite(c[key])?'Missing or inapplicable':positive&&c[key]<=0?'Nonpositive multiple':null;
      if(reason){excluded.push([c.symbol,reason]);continue;}
      seen.add(id);seen.add(c.symbol);included.push(c);
    }
    return {...quantiles(included.map(c=>c[key])),included,excluded};
  }
  // History is calculated from annual statement series. Today's quote and
  // market capitalization cannot supply a historical multiple.
  function annualRatios(c,year){
    const f=c.facts,index=f?.year-year;
    const at=(k,offset=0)=>index>=0&&Number.isFinite(f[k]?.[index+offset])?f[k][index+offset]:null;
    const ratio=(a,b)=>Number.isFinite(a)&&b>0?100*a/b:null;
    const diff=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)?a-b:null;
    const sales=at('revenue'),past=at('revenue',1),investment=at('capex'),debt=at('debt'),current=at('debtNow');
    return {symbol:c.symbol,facts:{cik:f?.cik},year,
      margin:ratio(at('operating'),sales),growth:ratio(diff(sales,past),past),
      capex:ratio(investment,sales),wc:ratio(diff(at('current'),at('currentDebts')),sales),
      fcf:ratio(diff(at('cashFlow'),investment),sales),leverage:ratio(Number.isFinite(debt)&&Number.isFinite(current)?debt+current:null,at('equity')),
      payout:ratio(at('dividends'),at('netIncome')),cash:ratio(at('cash'),at('assets'))};
  }
  const preset={id:'below-model',group:'Value',name:'Below modeled value',line:'Price below the five-year base FCFF',cols:['estimate','gap','safety','year'],sort:['gap',-1],rule:'One US listing per issuer. Price below positive FCFF value at 4% growth, 21% tax, 20% reinvestment, 9% WACC and 2.5% perpetual growth. Requires positive EBIT, comparable diluted shares, recent quote, reported cash and both debt components. Excludes financial and property firms.',test:c=>c.gap>0};
  const screenColumns={estimate:['FCFF · USD',2,''],gap:['Gap',1,'%'],safety:['Safety',1,'%'],year:['FY',0,'']};
  function filterMatches(row,query) {
    if(!(row.estimate>0))return false;
    if(query.tickers.length&&!query.tickers.includes(row.symbol))return false;
    for(const key of ['country','sector'])if(query[key]&&String(row[key]||'').toLowerCase()!==query[key].toLowerCase())return false;
    const metrics={size:row.cap/1e6,margin:row.revenue>0&&Number.isFinite(row.ebit)?100*row.ebit/row.revenue:null,gap:row.gap,safety:row.safety,growth:row.sales1,roc:row.roc,leverage:row.debtEquity,year:row.year};
    return Object.entries(query.thresholds).every(([k,v])=>Number.isFinite(metrics[k])&&(k==='leverage'?metrics[k]<=v:metrics[k]>=v));
  }
  function screen(c,asOf) {
    const f=c.facts,age=Date.now()-Date.parse(asOf);
    if(!c.usable||!f||!(c.agree>.8&&c.agree<1.2)||['Finance','Real Estate'].includes(c.sector)||!(age>=0&&age<=7*864e5)||
        !(c.ebit>0&&c.revenue>0)||![f.debt?.[0],f.debtNow?.[0],c.cash].every(Number.isFinite))return {};
    const d={...defaults,revenue:c.revenue/1e6,margin:100*c.ebit/c.revenue,cash:c.cash/1e6,debt:c.debt/1e6,shares:f.shares[0]/1000,price:c.price};
    try {
      const r=forecast(d);
      if(!r.value)return {};
      const modelCases=scenarios(d).map(s=>s.value),values=modelCases.filter(Number.isFinite);
      return {modelCases,estimate:r.value,gap:r.gap,safety:r.safety,range:Math.min(...values).toFixed(2)+' – '+Math.max(...values).toFixed(2)};
    }catch{return {};}
  }
  // Compare the same covered slice of priced USD positions in each case.
  // Never scale the valuation gap up to an uncovered fund or holding.
  function exposure(rows,index){
    if(![0,1,2].includes(index))throw Error('Choose bear, base or bull.');
    let priced=0,covered=0,modeled=0;
    const excluded=[];
    for(const x of rows){
      const eligible=Number.isFinite(x.price)&&x.price>0&&Number.isFinite(x.value)&&x.value>0;
      if(eligible)priced+=x.value;
      const price=x.modelCases?.[index];
      if(!eligible||!Number.isFinite(price)||price<=0){excluded.push(x.symbol);continue;}
      covered+=x.value;
      modeled+=x.value*price/x.price;
    }
    return {priced,covered,excluded,modeled:covered?modeled:null,gap:covered?(modeled/covered-1)*100:null,coverage:priced?covered/priced*100:null};
  }
  return {exposure,annualVersion,drivers,preset,screenColumns,filterMatches,annualRatios,screen,version,number,defaults,fields,practice,compare,wacc,forecast,reverse,scenarios,equityModel,quantiles,peers};
});
