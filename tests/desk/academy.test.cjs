'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const A=require('../../assets/js/desk/academy'),L=require('../../assets/js/desk/labs');
const near=(x,y,e=1e-7)=>assert.ok(Math.abs(x-y)<e,x+' expected '+y);
test('all 31 worked examples and five itineraries resolve to original exercises',()=>{
 const expected={books:-15,ratios:25,govern:-2,time:1000,budget:7,wacc:7.5,beta:1.1,debt:2.5,working:15,payout:8,restate:5,fcff:60,terminal:1000,bridge:18,reverse:85,peers:12,choice:25,property:100,cycle:28,distress:41,control:86,merger:-2,buyout:14.8698355,startup:60,flex:1.636363636,utility:20,policy:48,cost:-.2,attrib:.8,claim:-4.5,hedge:15};
 assert.equal(Object.keys(A.cases).length,31);
 for(const [id,n] of Object.entries(expected)){
   const c=A.cases[id];near(c.compute(c.initial),n);
   assert.ok(c.href.startsWith('/')&&A.sources[c.ref][1].startsWith('https://')&&c.formula&&c.body.length>=2);
 }
 assert.equal(A.routes.length,5);
 for(const r of A.routes) for(const id of r[3].split(' ')) assert.ok(A.cases[id],id);
});
test('thirteen distributions, counts, probability tails and invalid scales',()=>{
 const expected={binomial:1,poisson:.423190081,geometric:.5904,hypgeom:1-160/1140,uniform:.5,normal:.841344746,lognormal:.5,exponential:1-1/Math.E,beta:.890625,weibull:1-Math.exp(-.5625),triangular:1-25/60,cauchy:.75,gumbel:Math.exp(-1/Math.E)};
 for(const [id,cdf] of Object.entries(expected)){
   const [,p,x]=L.specs[id],d=L.distribution(id,p,x,.7);
   near(d.cdf,cdf,1e-6);
   const actual=L.distribution(id,p,d.quantile,.7).cdf;
   if(d.discrete)assert.ok(actual>=.7);else near(actual,.7,1e-5);
 }
 near(L.distribution('binomial',[2,.5],2,.5).density,.25);
 assert.throws(()=>L.distribution('normal',[0,0],1,.5));
 assert.throws(()=>L.distribution('poisson',[1],3,1));
});
test('calendar, discounting, regression and degenerate samples',()=>{
 const p=L.timeline(1100,10,0,1,false,1,'2024-02-29')[0];near(p[2],1000);assert.equal(p[0],'2025-02-28');
 near(L.timeline(100,12,0,12,true,12,'2024-01-31')[1][2],100/1.01);
 assert.throws(()=>L.timeline(100,10,10,0,false,1,'2024-01-01'));
 assert.throws(()=>L.timeline(100,10,0,5,false,1,'2024-02-31'));
 const r=L.regression([1,2,3,4],[3,5,7,9]);near(r.beta,2);near(r.alpha,1);near(r.correlation,1);assert.equal(r.t,null);
 assert.throws(()=>L.regression([1,1,1],[2,3,4]));
});
test('all three indexed lectures have timed captions and valid linked practice',()=>{
 for(const [id,duration] of Object.entries({corporate:210,valuation:252,practice:168})){
   const base=__dirname+'/../../assets/media/academy/'+id,rows=require(base+'.json');
   assert.ok(fs.statSync(base+'.mp4').size>50000);
   const captions=fs.readFileSync(base+'.vtt','utf8');
   assert.match(captions,/^WEBVTT/);assert.ok(captions.split('-->').length>rows.length);
   let last=-1;for(const [,time,k] of rows){assert.ok(time>last&&time<duration&&A.cases[k]);last=time;}
 }
});
