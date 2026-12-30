'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {options,supply,revenues,ratio,delta}=require('../assets/js/terminal/perp-research.js');

test('option chains group expiries, preserve strike sides and calculate intrinsic payout minimum',()=>{
  const instant=Date.UTC(2026,11,30,8), contract=(name,oi,vol,px=108)=>({
    instrument_name:name,open_interest:oi,mark_iv:vol,estimated_delivery_price:px,creation_timestamp:instant
  });
  const book=options([
    contract('BTC-31DEC26-100-C',1,20),contract('BTC-31DEC26-100-P',4,23),
    contract('BTC-31DEC26-110-C',2,30),contract('BTC-31DEC26-110-P',2,34),
    contract('BTC-31DEC26-120-C',4,45),contract('BTC-31DEC26-120-P',1,48),
    contract('BTC-1JAN27-110-C',0,18),contract('ETH-31DEC26-110-P',400,70),
    contract('BTC-30DEC26-80-C',3,20),contract('BTC-31FEB27-80-C',3,20),
    contract('BTC-31DEC26-90-C',null,20),contract('BTC-31DEC26-99-P',-1,20),null
  ],'BTC',instant);
  assert.equal(book.expiries.size,2);
  const near=book.expiries.get(Date.UTC(2026,11,31,8)),far=book.expiries.get(Date.UTC(2027,0,1,8));
  assert.deepEqual([near.calls,near.puts,near.pain,near.iv],[7,7,110,32]);
  assert.equal(near.strikes[1].P.open_interest,2);
  assert.equal(far.pain,undefined);
  assert.equal(far.puts,null);
  assert.equal(far.iv,18);
});

test('missing currency quotes, bases and supply limits do not fabricate ratios',()=>{
  assert.equal(ratio(null,10),null);
  assert.equal(ratio(1,0),null);
  assert.equal(delta(null,10),null);
  assert.equal(delta(0,100),-100);
  const token={max_supply:500,total_supply:400,circulating_supply:300,current_price:2};
  assert.deepEqual(supply(token),{fraction:60,gap:400});
  assert.deepEqual(supply({...token,max_supply:null}),{fraction:75,gap:200});
  assert.deepEqual(supply({...token,current_price:null}),{fraction:60,gap:null});
  for(const circulating_supply of [null,'',-1,999]) assert.deepEqual(supply({...token,circulating_supply}),{fraction:null,gap:null});
});

test('revenue groups by parent, matches on token ID and annualizes 30 days only',()=>{
  const projects={parents:[{id:'parent#dex',geckoId:'exchange',name:'Exchange'}],apps:[
    {id:'11',geckoId:'unknown',name:'Exchange'}, {id:'12',geckoId:'unknown'}, {id:'13',geckoId:'other'}
  ]};
  const rev=[
    {id:'11',parentProtocol:'parent#dex',total30d:20,total60dto30d:10},
    {id:'12',parentProtocol:'parent#dex',total30d:10,total60dto30d:5},
    {id:'13',total30d:100,total60dto30d:0}
  ];
  const holders=[{id:'11',parentProtocol:'parent#dex',total30d:7}];
  const quotes=[{id:'exchange',symbol:'XXX',market_cap:730,fully_diluted_valuation:1095}];
  const rows=revenues(rev,projects,holders,quotes);
  assert.deepEqual(rows,[{symbol:'XXX',name:'Exchange',cap:730,amount:30,change:100,multiple:2,diluted:3,toHolders:7}]);
  assert.equal(revenues(rev,projects,undefined,quotes)[0].toHolders,null);
  assert.deepEqual(revenues(rev,projects,holders,[{id:'different',symbol:'XXX'}]),[]);
});

test('HYPE allocation separates the assistance fund from future and unclassified amounts',()=>{
  const {allocation}=require('../assets/js/terminal/perp-research.js');
  const raw={maxSupply:'100',totalSupply:'98',circulatingSupply:'35',futureEmissions:'40',nonCirculatingUserBalances:[['fund','20']]};
  const parts=allocation(raw,'fund');
  assert.deepEqual(parts,[['Circulating',35],['Future emissions',40],['Assistance Fund',20],['Other non-circulating',3],['Max less total',2]]);
  assert.equal(parts.reduce((a,b)=>a+b[1],0),100);
  assert.throws(()=>allocation({...raw,futureEmissions:'90'},'fund'));
});
