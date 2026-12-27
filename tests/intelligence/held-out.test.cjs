'use strict';
// Held-out headlines written after the matcher, to catch rules that only fit
// their own examples. Each row is [headline, must link, must not link].
const test=require('node:test'), assert=require('node:assert/strict');
const E=require('../../scripts/intelligence/entities.cjs');
const {cluster}=require('../../scripts/build-intelligence.cjs');
const syms=['^TNX','DX-Y.NYB','TLT','EURUSD=X','AUDUSD=X','GBPUSD=X','JPY=X','CNY=X','INR=X','EURJPY=X','CAD=X','^FTSE','^N225','^GSPC','ES=F','^IXIC','^DJI','BZ=F','CL=F','XLE','NG=F','GC=F','GLD','SI=F','HG=F','ZW=F','ZC=F','KC=F','CC=F','BTC-USD','IBIT','ETH-USD','SOL-USD','XRP-USD','SMH','XLF','^STOXX50E','^GDAXI','^HSI','000001.SS','^VIX','XLRE'];
const quotes=Object.fromEntries(syms.concat(E.COMPANIES.map(c=>c.ticker).filter(Boolean)).map(s=>[s,{name:s}]));
const cases=[
['Goldman Sachs raises Apple price target to $300',['AAPL'],['GS']],
['Morgan Stanley lifts Nvidia price target after strong earnings',['NVDA'],['MS']],
["Morgan Stanley's Wilson says S&P 500 stocks could rally",['^GSPC'],['MS']],
['Citi cuts Brent oil price forecast for 2027',['BZ=F'],['C']],
['Goldman hikes gold forecast as central banks buy bullion',['GC=F'],['GS']],
['JPMorgan initiates Micron with overweight rating, sees earnings upside',['MU'],['JPM']],
['BofA survey shows investors most bullish on stocks since 2021',[],['BAC']],
['Goldman Sachs profit rises 20% as dealmaking revenue rebounds',['GS'],[]],
['Citi to cut 10,000 jobs as CEO Fraser reshapes bank, shares rise',['C'],[]],
['Morgan Stanley to acquire wealth manager in $2 billion deal',['MS'],[]],
['Goldman Sachs raises dividend after quarterly profit beats',['GS'],[]],
['JPMorgan raises its dividend and announces buyback',['JPM'],[]],
['Brazil announces Amazon rainforest investment deal',[],['AMZN']],
['Amazon announces $10 billion data centre investment',['AMZN'],[]],
['Times Square retailers report record holiday sales',[],['XYZ']],
['Harrison Ford film posts record sales',[],['F']],
['Ford cuts guidance as EV loss widens',['F'],[]],
['Oracle of Omaha trims stocks in final quarter',[],['ORCL']],
['US intel report says Iran oil deal is close',[],['INTC']],
['Silver Lake to acquire software maker in $8 billion deal',[],['SI=F']],
['Silver prices hit record as investors seek safety',['SI=F'],[]],
['Euro 2028 ticket sales open for fans',[],['EURUSD=X']],
['Euro climbs to two-year high after ECB decision',['EURUSD=X'],[]],
['Senator apologises for crude remarks at rally',[],['BZ=F']],
['Crude jumps 4% after pipeline outage',['BZ=F'],[]],
['Gold Coast property sales surge',[],['GC=F']],
['Golden Globes ratings rise',[],['GC=F']],
['Tesla shares fall after Shell companies probe widens',['TSLA'],['SHEL']],
['Potato chips maker raises prices',[],['SMH']],
['Yankees score on RBI single as ticket sales rise',[],['INR=X']],
['Ripple effects of port strike hit retailers',[],['XRP-USD']],
['Nasdaq-listed Rivian shares surge on deliveries',['RIVN'],['^IXIC']],
['Nasdaq falls 2% as tech stocks slide',['^IXIC'],[]],
['Solana Beach council approves housing investment',[],['SOL-USD']],
['Apple growers face worst harvest as sales drop',[],['AAPL']],
['Meta shares jump on ad revenue',['META'],[]],
['Visa applications fall as US tightens rules',[],['V']],
['Coffee chain Starbucks sales beat forecasts',['SBUX'],[]],
['EUR/JPY rises to record on Bank of Japan caution',['EURJPY=X'],[]],
['Citi recommends buying the dollar against the euro and Australian dollar',['EURUSD=X','AUDUSD=X'],['C']],
['Dollar slips versus yen as Ueda hints at hike',['JPY=X'],['^N225']],
['Target shares slump after holiday sales miss',['TGT'],[]],
['Alaska Airlines and Delta Air Lines earnings beat',['DAL'],[]],
['Apple, Nvidia shares lead Wall Street higher, says Goldman Sachs',['AAPL','NVDA'],['GS']],
['Delta variant cases slow travel stocks',[],['DAL']],
['Bank of England holds rates as sterling slides',['GBPUSD=X'],[]],
['Hackers breach payment firms in China, millions of yuan stolen',[],['CNY=X']],
['Toyota invests 500 billion yen in battery plant',['TM'],['JPY=X']],
['Raheem Sterling transfer deal agreed',[],['GBPUSD=X']],
['Corn Belt towns see investment',[],['ZC=F']],
['Boeing wins $4 billion order as shares climb',['BA'],[]],
['Nike beats earnings estimates but shares fall',['NKE'],[]],
];
test('held-out headlines link their real subject and never a commentator, place or everyday word',()=>{
  const failures=[];
  for (const [title,include,exclude] of cases) {
    const linked=E.linkStory(title,{quotes,listings:null});
    const got=[...linked.companies.map(c=>c.ticker),...linked.markets.map(m=>m.symbol)];
    const missing=include.filter(s=>!got.includes(s)), wrong=exclude.filter(s=>got.includes(s));
    if (missing.length||wrong.length) failures.push({title,missing,wrong});
  }
  assert.deepEqual(failures,[]);
});
test('every curated company keeps a readable display name',()=>{
  for (const c of E.COMPANIES) assert.match(c.name,/^[A-Z][\w&.' \-]*$/i,c.name);
});
const sets=[
['BP/SOCAR 3 versions, one with amount',1,['BP and SOCAR sign Azerbaijan gas field deal','BP, SOCAR reach $5 billion agreement on Azerbaijan gas field','SOCAR and BP agree Azerbaijan gas deal']],
['BP/SOCAR + later regulator',2,['BP and SOCAR sign Azerbaijan gas field deal','BP, SOCAR reach agreement on Azerbaijan gas field','Azerbaijan regulator approves BP and SOCAR gas field deal']],
['conflicting amounts stay apart',2,['BP and SOCAR sign $5 billion Azerbaijan gas field deal','BP and SOCAR sign $7 billion Azerbaijan gas field deal']],
['same earnings, one names the quarter',1,['Nike earnings beat estimates as footwear sales climb','Nike Q2 earnings beat estimates as footwear sales climb']],
['two quarters stay apart',2,['Nike Q2 earnings beat estimates as footwear sales climb','Nike Q3 earnings beat estimates as footwear sales climb']],
['denial stays apart',2,['BP and SOCAR sign Azerbaijan gas field deal','BP denies Azerbaijan gas field deal with SOCAR']],
['billion vs bn spelled',1,['Netflix agrees $72 billion Warner Bros acquisition','Netflix agrees $72bn Warner Bros acquisition']],
['rounded vs precise',1,['Netflix agrees $72 billion Warner Bros acquisition','Netflix agrees $72.0bn Warner Bros acquisition']],
['Q2 vs second quarter',1,['Nike Q2 earnings beat estimates as footwear sales climb','Nike second quarter earnings beat estimates as footwear sales climb']],
['different companies same template',2,['Tesla shares fall after quarterly deliveries miss estimates','Rivian shares fall after quarterly deliveries miss estimates']],
['bridge must not merge conflicts',2,['BP and SOCAR sign $5 billion Azerbaijan gas field deal','BP and SOCAR sign Azerbaijan gas field deal','BP and SOCAR sign $7 billion Azerbaijan gas field deal']],
];
test('grouping agrees on one event and separates conflicting ones in either arrival order',()=>{
  const now=Date.parse('2026-12-27T12:00:00Z'), failures=[];
  let n=0;
  for (const [name,want,titles] of sets) for (const order of [titles,[...titles].reverse()]) {
    const rows=order.map((title,i)=>({title,source:'Outlet '+(++n),link:'https://outlet'+n+'.example/story-'+n,pubDate:new Date(now-(order.length-i)*3600000).toISOString()}));
    const got=cluster(rows,now).length;
    if (got!==want) failures.push({name,want,got});
  }
  assert.deepEqual(failures,[]);
});
test('an unrelated story that only shares topic words does not join a group',()=>{
  const now=Date.parse('2026-12-27T12:00:00Z');
  const pair=(a,b)=>cluster([a,b].map((title,i)=>({title,source:'Outlet '+i,link:'https://o'+i+'.example/'+i,pubDate:new Date(now-3600000).toISOString()})),now).length;
  assert.equal(pair("India's economy grew nearly 8% despite global challenges: PM Modi",'Five major challenges for the global economy in 2027'),2);
  assert.equal(pair('ECB leadership faces eurozone debt risks as inflation stays above target','Wall Street Faces Rising Risks From Debt and Inflation in 2027'),2);
});
test('fund quote pages and stock listicles are not reports of an event',()=>{
  const now=Date.parse('2026-12-27T12:00:00Z');
  const kept=t=>cluster([{title:t,source:'Outlet',link:'https://o.example/1',pubDate:new Date(now-3600000).toISOString()}],now).length;
  assert.equal(kept('Vanguard Funds PLC - Vanguard FTSE Global All-Cap UCITS ETF USD Acc (VALU.L)'),0);
  assert.equal(kept('Nvidia Stock Could Be Worth $151 or $350 by the End of 2027'),0);
  assert.equal(kept('Nvidia shares fall 3% after export rules tighten'),1);
});
