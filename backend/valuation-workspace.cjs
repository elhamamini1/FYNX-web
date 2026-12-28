'use strict';
const V=require('./valuation.js');
// Called only through the consumer service after its regular plan and UID checks.
function buyout(d) {
  const n=(k,hi=1e8,lo=0)=>V.number(d[k],k,lo,hi);
  const entry=n('ebitda',1e8,.001)*n('entry'), uses=entry+n('fees')+n('minimum');
  const refinance=n('refinance',entry), rollover=n('rollover');
  const tranches=['senior','junior'].map(key=>{
    const amount=n(key),maturity=n(key+'Due',40,1);
    if(!Number.isInteger(maturity))throw Error('Use whole maturity years.');
    return {amount,balance:amount,maturity,rate:n(key+'Rate',100)/100,amort:n(key+'Pay',100)/100};
  });
  const debt=tranches.reduce((s,t)=>s+t.amount,0),sponsor=uses-debt-rollover;
  if(sponsor<=0)throw Error('Debt and rollover must leave positive sponsor equity.');
  const share=sponsor/(sponsor+rollover), flows=[-sponsor], rows=[];
  let cash=n('minimum'), ebitda=n('ebitda'), distributions=0;
  const years=n('years',15,1);
  if(!Number.isInteger(years))throw Error('Use whole years.');
  for(let y=1;y<=years;y++){
    ebitda*=1+n('growth',200,-90)/100;
    const start=cash,interest=tranches.reduce((s,t)=>s+t.balance*t.rate,0);
    const taxes=Math.max(0,ebitda-n('da')-interest)*n('tax',100)/100;
    const operating=ebitda-taxes-n('capex')-interest;
    cash+=operating;
    const parts=tranches.map(t=>{
      const opening=t.balance,due=y>=t.maturity?opening:Math.min(opening,t.amount*t.amort);
      const paid=Math.min(Math.max(0,cash-n('minimum')),due);
      cash-=paid;t.balance-=paid;
      return {opening,interest:opening*t.rate,paid,unpaid:due-paid};
    });
    const shortfall=Math.max(0,n('minimum')-cash)+parts.reduce((s,t)=>s+t.unpaid,0);
    let sweep=Math.max(0,cash-n('minimum'))*n('sweep',100)/100;
    for(const [i,t] of tranches.entries()){
      const optional=Math.min(sweep,t.balance);
      sweep-=optional;cash-=optional;t.balance-=optional;
      Object.assign(parts[i],{optional,ending:t.balance});
    }
    const payout=Math.max(0,cash-n('minimum'))*n('distribution',100)/100;
    cash-=payout;flows.push(payout*share);distributions+=payout*share;
    const ending=tranches.reduce((s,t)=>s+t.balance,0),coverage=interest?ebitda/interest:null;
    rows.push({year:y,start,ebitda,interest,taxes,operating,parts,ending,payout,cash,coverage,breach:coverage!==null&&coverage<n('covenant'),shortfall});
    if(shortfall>1e-8)return {rows,sponsor,uses,shortfall,reason:'Funding shortfall. Returns withheld until the gap is funded.'};
  }
  const exitEV=ebitda*n('exit'), ending=rows.at(-1).ending,equity=Math.max(0,exitEV+cash-ending);
  const proceeds=share*equity+distributions;
  flows[years]+=share*equity;
  // One outflow followed only by inflows gives at most one IRR.
  const npv=r=>flows.reduce((s,x,i)=>s+x/(1+r)**i,0);
  let l=-.999999,h=1;
  while(npv(h)>0&&h<1e12)h*=2;
  const bracket=proceeds>0&&npv(l)>=0&&npv(h)<=0;
  for(let i=0;i<100;i++){const mid=(l+h)/2;if(npv(mid)>0)l=mid;else h=mid;}
  return {entry,refinance,purchase:entry-refinance,uses,debt,rollover,sponsor,rows,exitEV,equity,proceeds,moic:proceeds/sponsor,irr:bracket?50*(l+h):null,
    reason:bracket?'':'No positive distributions or no finite IRR in range.',growthBridge:(ebitda-n('ebitda'))*n('entry'),multipleBridge:ebitda*(n('exit')-n('entry')),paydown:debt-ending};
}
function venture(d){
  const n=(k,h=1e9,l=0)=>V.number(d[k],k,l,h);
  const base=n('shares',1e9,.0001),pre=n('pre',1e9,.0001),investment=n('investment'),pool=n('pool',95)/100;
  const amount=n('safe'), cap=n('cap'), discount=n('discount',99)/100;
  if(amount&&d.postSafe&&cap&&amount>=cap)throw Error('Post-money SAFE would take all shares.');
  // One SAFE. Cap applies before the pool top-up. Discount references round price.
  const capped=cap?amount*base/(cap-(d.postSafe?amount:0)):0;
  const ratio=amount/(pre*(1-discount)), funding=investment/pre;
  const reserve=d.postPool?0:pool*(1+funding);
  if(reserve+ratio>=1)throw Error('SAFE and pool consume the round. Review the terms.');
  const before=Math.max((base+capped)/(1-reserve),base/(1-reserve-ratio));
  const price=pre/before,safe=Math.max(capped,ratio*before),issued=investment/price;
  const options=d.postPool?(before+issued)*pool/(1-pool):reserve*before;
  const round=before+issued+(d.postPool?options:0);
  const next=n('later')*round/n('nextPre',1e9,.0001),total=round+next;
  const rows=['Founders','SAFE','Option pool','Series A','Series B'].map((owner,i)=>{
    const shares=[base,safe,options,issued,next][i];
    return {owner,shares,first:i===4?0:100*shares/round,final:100*shares/total,gets:n('exit')*shares/total};
  });
  const future=n('future',99)/100,required=n('required',500)/100;
  return {price,post:pre+investment,issued,rows,total,vcPost:n('exit')*(1-future)/(1+required)**n('years',40,1),salesValue:n('sales')*n('multiple'),arrValue:n('arr')*n('multiple')};
}
function run(d){
  if(d.version!==V.version&&!(d.kind==='fcff'&&d.version===V.annualVersion))throw Error('Unknown model version. Open a supported snapshot.');
  if(d.kind==='universe'){
    const thresholds={};
    for(const key of ['size','margin','gap','safety','growth','roc','leverage','year']){
      if(d[key]==null||d[key]==='')continue;
      thresholds[key]=V.number(d[key],key,key==='year'?1900:['size','leverage'].includes(key)?0:-1e6,key==='year'?2100:1e10);
    }
    if(thresholds.year!=null&&!Number.isInteger(thresholds.year))throw Error('Use a whole reporting year.');
    const field=(key,max)=>{const s=d[key]??'';if(typeof s!=='string'||s.length>max)throw Error('Check '+key);return s.trim();};
    const tickers=[...new Set(field('tickers',500).toUpperCase().split(/[\s,]+/).filter(Boolean))];
    if(tickers.length>50||tickers.some(s=>!/^[A-Z][A-Z0-9.-]{0,11}$/.test(s)))throw Error('Use up to 50 valid US listing symbols.');
    return {version:V.version,kind:d.kind,thresholds,tickers,sector:field('sector',90),country:field('country',90)};
  }
  if(d.kind==='buyout'){
    const result=buyout(d);
    return {...result,kind:d.kind,grid:[-2,0,2].flatMap(g=>[-1,0,1].map(m=>{
      const growth=+d.growth+g,exit=+d.exit+m;
      return {growth,exit,irr:exit<0||growth< -90||growth>200?null:buyout({...d,growth,exit}).irr};
    }))};
  }
  if(d.kind==='venture')return {...venture(d),kind:d.kind};
  if(d.kind!=='fcff')throw Error('Choose a model.');
  const result=V.forecast(d);
  return {...result,kind:d.kind,cases:V.scenarios(d),reverse:result.price?V.reverse(d):null};
}
module.exports={run,buyout,venture};
