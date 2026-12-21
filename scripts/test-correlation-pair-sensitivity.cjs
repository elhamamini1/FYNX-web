'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm'), test=require('node:test');
const path=require('node:path');
const source=fs.readFileSync(process.env.SENSITIVITY_BASELINE||path.join(__dirname,'../tools/correlation.html'),'utf8');
const start=source.indexOf('    function pearsonCorrelation('), end=source.indexOf('    function getStrengthLabel(');
const {pearsonCorrelation:pearson,correlationPairSensitivity:check}=vm.runInNewContext(source.slice(start,end)+'\n({pearsonCorrelation,correlationPairSensitivity});');

test('one extreme pair can hide an inverse relationship; leave it out without changing either series',()=>{
 const x=Object.freeze([-3,-2,-1,1,2,3,80]),y=Object.freeze([3,2,1,-1,-2,-3,80]);
 const overall=pearson(x,y),r=check(x,y,overall);
 assert.ok(overall>0.9);assert.equal(r.valid,7);assert.equal(r.skipped,0);
 assert.equal(r.most.index,7);assert.ok(Math.abs(r.most.r+1)<1e-12);assert.ok(r.most.change>1.9);
 assert.equal(r.min,r.most.r);assert.ok(r.max>overall);
});
test('same-index pairs are omitted, valid zero is kept and inputs are never mutated',()=>{
 const x=[-2,-1,0,1,2,50],y=[1,-2,2,-2,1,50];
 const r=check(x,y,pearson(x,y));
 assert.equal(r.most.index,6);assert.equal(r.most.r,0);assert.equal(r.min,0);
 assert.deepEqual(x,[-2,-1,0,1,2,50]);assert.deepEqual(y,[1,-2,2,-2,1,50]);
});
test('constant remaining values are unavailable, not zero; stable sample is not called sensitive',()=>{
 const x=[1,1,1,1,9],r=check(x,x,pearson(x,x));
 assert.equal(r.valid,4);assert.equal(r.skipped,1);
 assert.ok(r.min>1-1e-12&&r.max>1-1e-12);assert.ok(r.most.change<1e-12);
});
test('bounds: keeps 3 pairs after omission and caps optional work at 500',()=>{
 const x=Array.from({length:501},(_,i)=>i+1);
 for(const n of [4,500]){
  const sample=x.slice(0,n),r=check(sample,sample,pearson(sample,sample));
  assert.equal(r.valid,n);assert.equal(r.skipped,0);
 }
 assert.equal(check(x,x,1),null);
 assert.equal(check(x.slice(0,3),x.slice(0,3),1),null);
 assert.equal(check(x.slice(0,4),x.slice(0,3),1),null);
 assert.equal(check(x.slice(0,4),x.slice(0,4),NaN),null);
});

test('omission direction counts keep sign changes, displayed zeros and skipped fits separate',()=>{
 const fixture = (x,y)=>check(x,y,pearson(x,y)).direction;
 assert.deepEqual({...fixture([-3,-2,-1,1,2,3,80],[3,2,1,-1,-2,-3,80])},{positive:6,nearZero:0,negative:1});
 assert.deepEqual({...fixture([-2,-1,0,1,2,50],[1,-2,2,-2,1,50])},{positive:5,nearZero:1,negative:0});
 assert.deepEqual({...fixture([1,1,1,1,9],[9,9,9,9,1])},{positive:0,nearZero:0,negative:4});
 assert.match(source,/id="pairSensitivityDirection"/);
});
