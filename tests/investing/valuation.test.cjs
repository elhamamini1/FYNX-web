const {test}=require('node:test'),assert=require('node:assert/strict'),V=require('../../backend/valuation.js'),P=require('../../backend/valuation-workspace.cjs');
const near=(a,b,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<t,a+' vs '+b);
const base=V.practice;
test('1 Market weights and usable shield',()=>{
  const d={free:4,beta:1,premium:6,country:0,rate:5,shield:25,equity:60,debt:40,preferred:0,prefRate:0};
  near(V.wacc(d).rate,7.5);near(V.wacc({...d,shield:0}).rate,8);assert.throws(()=>V.wacc({...d,debt:null}));
});
test('2 Five payments, terminal, bridge and split',()=>{
  for(const split of [1,2]){
    const r=V.forecast({...base,shares:50*split,price:15/split});
    for(const x of r.rows)near(x.fcff,100);
    near(r.ev,1000);near(r.equity,900);near(r.value,18/split);near(r.gap,20);near(r.safety,100/6);
  }
  assert.ok(V.forecast({...base,wacc:11}).value<18);
});
test('3 Recover two assumptions and withhold ambiguous or impossible results',()=>{
  const d={...base,growth:7.249,years:10};d.price=V.forecast(d).value;
  for(const key of ['growth','margin']){const r=V.reverse(d,key);near(r.rate,d[key],.01);near(r.check,d.price,.01);}
  assert.equal(V.reverse({...d,price:1e10}).status,'no bracket');
  assert.equal(V.reverse({...base,margin:0,cash:250,price:1}).status,'ambiguous');
});
test('4 Peer exclusions, multiple to equity',()=>{
  const rows=[6,8,10,0,null,500,88].map((x,i)=>({year:2025,symbol:'ABCDESA'[i],x}));
  const r=V.peers(rows,{year:2025,symbol:'S'},'x');assert.equal(r.count,3);near(r.median,8);near(20*r.median,160);near((20*r.median-40)/10,12);
  assert.equal(V.peers([],{},'x').median,null);
});
const deal={ebitda:10,entry:10,fees:0,refinance:0,rollover:0,minimum:0,senior:40,junior:10,seniorRate:0,juniorRate:0,seniorPay:0,juniorPay:0,seniorDue:8,juniorDue:9,years:5,growth:0,da:0,capex:6,tax:0,sweep:100,distribution:0,covenant:1,exit:13};
test('5 Separate debt schedule, returns and cash stress',()=>{
  const r=P.buyout(deal);assert.deepEqual(r.rows.map(y=>y.ending),[46,42,38,34,30]);near(r.proceeds,100);near(r.moic,2);near(r.irr,14.8698355,.0001);
  near(P.buyout({...deal,capex:14}).shortfall,4);
  assert.ok(P.buyout({...deal,seniorDue:2}).shortfall>0);
  near(P.buyout({...deal,distribution:100,sweep:0}).proceeds,100);
});
const round={pre:8,investment:2,shares:8,safe:0,discount:0,cap:0,pool:0,later:0,nextPre:10,exit:50,required:30,future:20,years:5,sales:2,arr:1,multiple:4};
test('6 Pool timing, conversion basis, dilution and allocation',()=>{
  const r=P.venture(round);near(r.post,10);near(r.rows[0].final,80);near(r.rows[3].final,20);
  for(const postPool of [true,false]){
    const a=P.venture({...round,pool:10,postPool,later:2});near(a.rows[2].first,10);near(a.rows[3].first,postPool?18:20);
    near(a.rows.reduce((s,x)=>s+x.final,0),100);near(a.rows.reduce((s,x)=>s+x.gets,0),50);
  }
  for(const postSafe of [true,false])near(P.venture({...round,safe:1,cap:5,postSafe}).rows[1].shares,postSafe?2:1.6);
});
test('Missing, losses, dilution, exits, equity methods and units',()=>{
  for(const override of [{shares:0},{debt:null},{cash:''},{wacc:2.55,terminal:2.5},{terminal:10},{growth:true},{detail:true,da:0,capex:null,wc:0}])assert.throws(()=>V.forecast({...base,...override}));
  const r=V.forecast({...base,margin:-20,target:20,detail:true,da:2,capex:3,wc:1,exit:8});
  near(r.rows[0].taxes,0);near(r.rows[2].taxes,0);near(r.rows[4].fcff,130);near(r.terminal,1760);
  assert.equal(V.forecast({...base,debt:2000}).gap,null);
  near(V.equityModel('fcfe',{flow:2,ke:10,g:0}),20);near(V.equityModel('residual',{book:10,earnings:2,ke:10,g:0}),20);
});
test('benchmark history uses matching years, keeps real zeroes and refuses missing cash and debt components',()=>{
 const f={year:2025,revenue:[100,80,40],operating:[25,8,6],cashFlow:[22,20],capex:[0,null],equity:[40,30],debt:[20,10],debtNow:[0,null]};
 const current=V.annualRatios({facts:f},2025),past=V.annualRatios({facts:f},2024);
 assert.equal(current.growth,25);assert.equal(current.margin,25);assert.equal(current.capex,0);assert.equal(current.fcf,22);assert.equal(current.leverage,50);
 assert.equal(past.margin,10);assert.equal(past.growth,100);assert.equal(past.leverage,null);assert.equal(past.fcf,null);
 assert.equal(V.annualRatios({facts:f},2026).margin,null);
});
test('saved groups sanitize tickers and require finite values for every active filter',()=>{
 const input={kind:'universe',version:V.version,tickers:'aapl, MSFT,aapl',margin:0,leverage:2,gap:10,country:'US'};
 const query=P.run(input),sample={symbol:'AAPL',estimate:12,price:10,gap:20,country:'us',ebit:4,revenue:100,debtEquity:0};
 assert.deepEqual(query.tickers,['AAPL','MSFT']);
 assert.ok(V.filterMatches(sample,query));
 for(const change of [{debtEquity:null},{debtEquity:3},{symbol:'XX'},{gap:4},{country:'GB'},{ebit:null}])assert.ok(!V.filterMatches({...sample,...change},query));
 assert.throws(()=>P.run({...input,tickers:'bad/stock'}));assert.throws(()=>P.run({...input,year:2020.5}));
});
test('Annual model preserves old cases and values the operating path independently',()=>{
 const stages=[{growth:10,margin:-5,tax:5},{growth:-5,reinvest:-5},{},{},{margin:2,tax:-5}];
 const d={...base,kind:'fcff',version:V.annualVersion,stages};
 const result=P.run(d);
 const sales=1100*.95,steady=sales*.22*.8*(2/3);
 const first=1100*.15*.70*(2/3),second=sales*.2*.75*(2/3+.05);
 const pv=first/1.1+second/1.1**2+sales*.1*(1/1.1**3+1/1.1**4)+steady/1.1**5;
 near(result.pv,pv);near(result.next,steady);near(result.value,(pv+steady/.1/1.1**5-100)/50);
 near(result.cases[1].value,result.value);
 near(V.reverse({...d,price:result.value}).rate,0);
 const previous=P.run({...base,version:V.version,kind:'fcff'});
 near(previous.value,18);assert.equal(previous.version,'FCFF-1');
 near(P.run({...d,stages:[{},{},{},{},{}]}).value,previous.value);
});
test('Annual inputs validate versions, active drivers, horizons, missing values and bounds',()=>{
 const d={...base,kind:'fcff',version:V.annualVersion};
 for(const x of [undefined,{},[],[{},{}],[{},{},{},{},null],[...Array(5)]]){
   assert.throws(()=>P.run({...d,stages:x}));
 }
 for(const first of [{da:5},{margin:81},{growth:-91},{tax:-26},{tax:76},{reinvest:-40},{growth:null},{growth:' '},{other:1}]){
   assert.throws(()=>P.run({...d,stages:[first,{},{},{},{}]}));
 }
 assert.throws(()=>P.run({...d,version:V.version,stages:[{},{},{},{},{}]}));
 assert.throws(()=>P.run({...d,kind:'venture'}),/version/);
 assert.throws(()=>P.run({...d,version:'FCFF-3'}),/version/);
});
test('Ten-year detailed annual investments reconcile to exit EBITDA and operating tax',()=>{
 const stages=Array.from({length:10},()=>({}));stages[9]={growth:5,margin:1,da:1,capex:1,wc:-1,tax:-1};
 const d={...base,version:V.annualVersion,kind:'fcff',years:10,detail:true,da:4,capex:6,wc:1,exit:8,stages};
 const result=P.run(d),last=result.rows.at(-1);
 near(last.da,1050*.05);near(last.capex,1050*.07);near(last.wc,0);near(last.taxes,1050*.21*.24);
 near(result.terminal,1050*(.21+.05)*8);
 near(result.next,1050*(.21*.76-.02));
 near(P.run({...d,price:result.value}).reverse.rate,0);
 assert.throws(()=>P.run({...d,stages:[{reinvest:5},...stages.slice(1)]}));
});
