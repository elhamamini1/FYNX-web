'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createReader, quotes, parseRates, validate, routes, fxURL, archiveURL} = require('./developer-reference.cjs');
const {InputError} = require('./developer-engine.cjs');
const days = ['2026-01-06','2026-01-05'];
const csv = ['KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE',
  ...quotes.flatMap(code => days.map(date => 'EXR.D.'+code+'.EUR.SP00.A,D,'+code+',EUR,SP00,A,'+date+',1.2340'))].join('\r\n');
const xml = '<gesmes:Envelope><Cube>' + days.map(date => '<Cube time="'+date+'">'+
  quotes.map(code=>'<Cube currency="'+code+'" rate="1.2340"/>').join('')+'</Cube>').join('')+'</Cube></gesmes:Envelope>';

test('ECB series keep dates and decimal precision and reject invalid or incomplete data',()=>{
  assert.deepEqual(parseRates(csv).USD, days.toReversed().map(date=>({date,rate:'1.2340'})));
  for(const bad of ['<html>',csv.replace('1.2340','0'),csv.replace('01-06','02-31'),
    csv.replace('01-06','01-05'),csv.replace('SP00','BAD'),csv.split('\r\n').slice(0,-1).join('\n')]){
    assert.throws(()=>parseRates(bad));
  }
});

test('FX shares in-flight downloads across currencies and expires cache after 15 minutes',async()=>{
  let time=1000;
  const calls=[];
  const read=createReader({now:()=>time, request:async url=>{
    calls.push(url);
    return new Response(url===archiveURL ? (time===1000 ? xml : '<bad>') : csv);
  }});
  const [one,two]=await Promise.all([read('fx',{quote:'CHF',limit:1}),read('fx',{quote:'USD'})]);
  assert.deepEqual(one.rows,[{date:days[0], rate:'1.2340'}]);
  assert.equal(two.rows.length,2);
  assert.equal(one.source_url,archiveURL);
  assert.ok((await read('fx',{quote:'GBP'})).cached);
  assert.deepEqual(calls,[archiveURL]);
  time+=900001;
  const refreshed=await read('fx',{quote:'USD'});
  assert.equal(refreshed.source_url,fxURL);
  assert.equal(refreshed.cached,false);
  assert.deepEqual(calls,[archiveURL,archiveURL,fxURL]);
});

test('unavailable upstreams fail clearly and can be retried',async()=>{
  let offline=true;
  const read=createReader({request:async()=>offline?new Response('',{status:503}):new Response(xml)});
  await assert.rejects(read('fx',{quote:'JPY'}),/unavailable/);
  offline=false;
  assert.equal((await read('fx',{quote:'JPY'})).rows.length,2);
});

test('only the approved SEC lookups can run and returned rows follow the requested filter',async()=>{
  const calls=[];
  const research={query:async({action,cik})=>{
    calls.push([action,cik]);
    return {name:'Test',source:'SEC',fetchedAt:'2026-01-01T00:00:00Z',
      companies:[{symbol:'XYZA',name:'Example A'},{symbol:'XYZ',name:'Example B'}],
      filings:[{group:'annual'},{group:'quarterly'}],periods:['2025','2024'],annual:{2025:{sales:1}},
      revenue:[{end:'2025-03'},{end:'2025-06'}]};
  }};
  const read=createReader({research});
  assert.equal((await read('companies',{query:' xyz ',limit:1})).rows[0].symbol,'XYZ');
  const filings=await read('filings',{cik:1,group:'quarterly'});
  assert.deepEqual(filings.rows,[{group:'quarterly'}]);
  assert.match(filings.source_url,/submissions\/CIK0000000001.json$/);
  assert.deepEqual((await read('financials',{cik:1,limit:1})).rows,[{end:'2025',metrics:{sales:1}}]);
  assert.deepEqual((await read('revenue',{cik:1,limit:1})).rows,[{end:'2025-06'}]);
  assert.deepEqual(calls,[['directory',undefined],['filings',1],['financials',1],['quarters',1]]);
});

test('reject invalid operations, CIK, quote, group, limit, and stray parameters before network I/O',()=>{
  for(const [op,input] of [['constructor',{}],['fx',{quote:'ABC'}],['fx',{quote:'USD',limit:66}],
    ['companies',{query:' '}],['filings',{cik:-1}],['filings',{cik:1,group:'all'}],['financials',{cik:'1'}],
    ['revenue',{cik:1,limit:1.5}],['revenue',{cik:1,action:'chart'}],['companies',{query:'XYZ',url:'other'}]]){
    assert.throws(()=>validate(op,input),InputError);
  }
  assert.equal(routes.length,5);
});
