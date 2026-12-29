const {test} = require('node:test');
const assert = require('node:assert/strict');
const T = require('../assets/js/desk/options-practice.js');
const now = Date.parse('2026-12-29T01:00:00Z');
const p = {symbol:'SPY',type:'call',strike:100,expiry:'2026-12-29'};
const fixture = () => ({underlyings:{SPY:{symbol:'SPY',status:'fresh',asOf:new Date(now-1700000).toISOString(),
  expiries:[{date:p.expiry,chain:[{strike:100,call:{ask:1.23,bid:1.18},put:{ask:2.21,bid:2.12}}]}]}}});
test('Long contracts use asks, bids, exact cents and the New York expiry date', () => {
  for(const [type,price,profit] of [['call',1.23,-15],['put',2.21,-27]]) {
    const x = T.open({...p,type},3,fixture(),null,now);
    assert.equal(x.price,price);
    const y = T.close(x,fixture(),null,now);
    assert.equal(T.pnl(y,y.exit),profit);
    assert.equal(T.close(y,fixture(),0,now),null);
    assert.equal(T.close(x,fixture(),null,now+4*3600000),null);
    assert.equal(T.close(x,fixture(),0,now+4*3600000).exit,0);
  }
});
test('Reject crossed, stale, absent, mismatched and zero-sided quotes', () => {
  for (const alter of [u=>u.symbol='QQQ',u=>u.status='stale',u=>u.asOf=new Date(now+1000).toISOString(),u=>u.asOf=new Date(now-86400001).toISOString(),
    u=>u.expiries=[],u=>u.expiries[0].chain[0].call.bid=2,u=>u.expiries[0].chain[0].call.bid=0]) {
    const data=fixture(); alter(data.underlyings.SPY);
    assert.equal(T.open(p,1,data,null,now),null);
  }
});
test('Manual scenarios require valid inputs and support total loss', () => {
  for(const qty of [0,-1,1.5,1001,NaN]) assert.equal(T.open(p,qty,null,1,now),null);
  for(const cost of [0,-1,1.2356,100001,NaN,null]) assert.equal(T.open(p,1,null,cost,now),null);
  const x=T.open(p,2,null,1.125,now);
  assert.equal(T.close(x,null,null,now),null);
  assert.equal(T.pnl(x,T.close(x,null,0,now).exit),-225);
  assert.equal(T.valid({...x,symbol:'=SUM()'}),false);
});
