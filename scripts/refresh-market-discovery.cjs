#!/usr/bin/env node
'use strict';
// Independent publisher for Market Discovery. Each observation retains its source
// date. Never replace a good snapshot with an empty or materially truncated one.
const fs = require('node:fs/promises');
const path = require('node:path');
const {enrich} = require('./economics/publish.cjs');
const {parseTreasury} = require('./refresh-macro-desk.cjs');
const {sparkSeries} = require('./refresh-equities.cjs');
const {groupOf} = require('../backend/filings-core.cjs');
const agent = 'FYNX Finance World Research (+https://www.fynxfinanceworld.com/contact)';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const iso = ms => new Date(ms).toISOString().slice(0, 10);
const DAY = 86400000;
const raw = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/terminal-data/';
async function get(url, options = {}) {
  const r = await fetch(url, {signal: AbortSignal.timeout(30000), ...options,
    headers: {'User-Agent': agent, ...options.headers}});
  if (!r.ok) throw Error(new URL(url).hostname + ' HTTP ' + r.status);
  return r;
}
const json = async (url, opts) => (await get(url, opts)).json();
const BLS = [
  ['CPIAUCSL','CUSR0000SA0','Consumer prices','Prices','index'],
  ['CPILFESL','CUSR0000SA0L1E','Core consumer prices','Prices','index'],
  ['CPIUFDSL','CUSR0000SAF1','Food prices','Prices','index'],
  ['CPIENGSL','CUSR0000SA0E','Energy prices','Prices','index'],
  ['UNRATE','LNS14000000','Unemployment rate','Jobs','%'],
  ['U6RATE','LNS13327709','Underemployment (U-6)','Jobs','%'],
  ['CIVPART','LNS11300000','Labor force participation','Jobs','%'],
  ['EMRATIO','LNS12300000','Employment to population','Jobs','%'],
  ['PAYEMS','CES0000000001','Nonfarm payrolls','Jobs','thousand'],
  ['USPRIV','CES0500000001','Private payrolls','Jobs','thousand'],
  ['MANEMP','CES3000000001','Manufacturing payrolls','Jobs','thousand'],
  ['CES0500000003','CES0500000003','Hourly earnings, private','Jobs','USD'],
  ['AWHAETP','CES0500000002','Weekly hours, private','Jobs','hours'],
  ['JTSJOL','JTS000000000000000JOL','Job openings','Jobs','thousand'],
  ['JTSQUR','JTS000000000000000QUR','Quits rate','Jobs','%']
];
const TREASURY = 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/';
function points(rows) {
  return [...new Map(rows.filter(([date, value]) => /^\d{4}-\d\d-\d\d$/.test(date) &&
    Number.isFinite(Date.parse(date)) && iso(date) === date && Number.isFinite(value)))].sort(([a],[b]) => a.localeCompare(b));
}
function blsRows(series) {
  return points(series.data.filter(d => /^M(0[1-9]|1[0-2])$/.test(d.period) && /^-?\d+(\.\d+)?$/.test(d.value))
    .map(d => [d.year + '-' + d.period.slice(1) + '-01', Number(d.value)]));
}
async function economy(prev, now) {
  const year = +iso(now).slice(0,4), series = Object.fromEntries(Object.entries(prev?.series || {}).map(([k,v]) => [k,{...v, stale:true}]));
  function put(id, name, category, unit, source, url, frequency, rows) {
    const data = points(rows);
    // Preserve older BLS observations as its ten-year query window rolls.
    if (data.length < 24 || (series[id] && (data.at(-1)[0] < series[id].data.at(-1)[0] || data.length < (frequency==='Monthly'?Math.min(110,series[id].data.length):series[id].data.length) * .8))) return;
    if (series[id]?.url===url && frequency==='Monthly') data.unshift(...series[id].data.filter(([d])=>d<data[0][0]));
    series[id] = {id, name, category, unit, source, url, frequency, data, retrieved: new Date(now).toISOString()};
  }
  try {
    const reply = await json('https://api.bls.gov/publicAPI/v2/timeseries/data/', {method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({seriesid:BLS.map(r=>r[1]),startyear:String(year-9),endyear:String(year)})});
    for (const [id,key,name,group,unit] of BLS) {
      const s = reply.Results?.series?.find(x => x.seriesID === key);
      if (s) put(id,name,group,unit,'BLS · seasonally adjusted','https://data.bls.gov/timeseries/' + key,'Monthly',blsRows(s));
    }
  } catch (e) { console.warn('BLS', e.message); }
  for (const [id,type,name] of [['EFFR','unsecured','Effective federal funds rate'],['SOFR','secured','Secured overnight financing rate']]) {
    try {
      const d = await json('https://markets.newyorkfed.org/api/rates/' + type + '/' + id.toLowerCase() + '/search.json?startDate=' + (year-9) + '-01-01&endDate=' + iso(now));
      put(id,name,'Rates','%','New York Fed','https://www.newyorkfed.org/markets/reference-rates/' + id.toLowerCase(),'Daily',d.refRates.filter(r=>r.type===id).map(r=>[r.effectiveDate,r.percentRate]));
    } catch (e) { console.warn(id,e.message); }
  }
  const rows = [];
  for (let y=year; y>year-10; y--) {
    try {
      const text = await (await get(TREASURY + 'daily-treasury-rates.csv/' + y + '/all?type=daily_treasury_yield_curve&field_tdr_date_value=' + y + '&page&_format=csv')).text();
      rows.push(...parseTreasury(text));
    } catch (e) { console.warn('Treasury', y, e.message); }
    await wait(350);
  }
  for (const tenor of ['1M','3M','6M','1Y','2Y','3Y','5Y','7Y','10Y','20Y','30Y','spread']) {
    const spread = tenor === 'spread', id = spread ? 'T10Y2Y' : 'DGS' + tenor.replace('M','MO').replace('Y','');
    const fresh = rows.filter(({values:v})=>!spread || (Number.isFinite(v['10Y']) && Number.isFinite(v['2Y']))).map(({date,values:v})=>[date, spread ? +(v['10Y'] - v['2Y']).toFixed(3) : v[tenor]]).filter(r=>Number.isFinite(r[1]));
    if (!fresh.length || (series[id] && points(fresh).at(-1)[0] < series[id].data.at(-1)[0])) continue;
    put(id,spread ? '10-year minus 2-year yield' : tenor.replace('M','-month').replace('Y','-year') + ' Treasury yield',
      'Treasuries',spread?'pp':'%','US Treasury' + (spread ? ' · FYNX difference' : ''),TREASURY + 'TextView?type=daily_treasury_yield_curve','Daily',[...(series[id]?.url?.startsWith(TREASURY) ? series[id].data : []),...fresh]);
  }
  const expanded=await enrich(series,prev?.series||{},now);
  if (Object.keys(expanded.series).length<5) throw Error('No economic coverage');
  console.log('Series',Object.keys(expanded.series).length,'carried over',Object.keys(expanded.series).filter(k=>expanded.series[k].stale));
  return expanded;
}
function parseIndex(text, day) {
  const rows = [], seen = new Set();
  for (const line of text.split(/\r?\n/)) {
    const [cik,name,form,date,file] = line.split('|');
    const m = /^edgar\/data\/(\d+)\/(\d{10}-\d{2}-\d{6})\.txt$/.exec(file);
    if (!m || !/^\d+$/.test(cik) || !name || !form || date.replace(/-/g,'') !== day.replace(/-/g,'') || +m[1] !== +cik || seen.has(cik+m[2])) continue;
    seen.add(cik+m[2]);
    rows.push([+cik,name,form,groupOf(form),m[2]]);
  }
  return rows;
}
async function filings(prev, now) {
  const days = {}, tickers = {};
  await wait(800);
  const list = await json('https://www.sec.gov/files/company_tickers.json');
  for (const r of Object.values(list)) if (Number.isInteger(r.cik_str) && /^[A-Z0-9.-]+$/.test(r.ticker)) (tickers[r.cik_str] ||= []).push(r.ticker);
  if (Object.keys(tickers).length < 5000) throw Error('Short SEC directory');
  for(let n=1; n<=15 && Object.keys(days).length<5; n++) {
    const t = now - n*DAY, day=iso(t), d=new Date(t);
    if ([0,6].includes(d.getUTCDay())) continue;
    if (prev?.days?.[day]?.length && n>2) { days[day]=prev.days[day]; continue; }
    await wait(850);
    try {
      const url='https://www.sec.gov/Archives/edgar/daily-index/' + d.getUTCFullYear() + '/QTR' + (1+Math.floor(d.getUTCMonth()/3)) + '/master.' + day.replace(/-/g,'') + '.idx';
      const rows=parseIndex(await (await get(url)).text(),day);
      if (rows.length > 50) days[day]=rows;
    } catch(e) { console.warn('Index',day,e.message); }
    if (!days[day] && prev?.days?.[day]?.length) days[day]=prev.days[day];
  }
  if (!Object.keys(days).length || (prev?.days && Object.keys(days)[0]<Object.keys(prev.days)[0])) throw Error('No current SEC index');
  console.log('SEC days',Object.entries(days).map(([d,r])=>[d,r.length]));
  return {days,tickers};
}
// Columns are aligned to the actual dates returned by the source, never to
// ordinal position. A missing session stays null, including for a new IPO.
function align(histories) {
  const dates = [...new Set(Object.values(histories).flatMap(rows => rows.map(r=>r[0])))].sort().slice(-260);
  const prices = {};
  for(const [sym,rows] of Object.entries(histories)) {
    const map = new Map(rows);
    prices[sym]=dates.map(day=>map.get(day)??null);
  }
  return {dates,prices};
}
async function history(prev, now) {
  const [scan,equities]=await Promise.all(['scanner','equities'].map(file=>json(raw+file+'.json')));
  const rows=scan.stocks.rows, top=(col,n)=>rows.filter(r=>r[col]>0).sort((a,b)=>b[col]-a[col]).slice(0,n).map(r=>r[0]);
  const symbols=[...new Set([...Object.values(equities.indices).flat(),...top(5,1200),...top(4,180)]
    .map(s=>s.replace('.','-')).filter(s=>/^[A-Z][A-Z0-9-]{0,7}$/.test(s)))];
  const histories={};
  for(let i=0;i<symbols.length;i+=20) {
    const batch=symbols.slice(i,i+20);
    try {
      const result=await json('https://query1.finance.yahoo.com/v8/finance/spark?symbols='+batch.join(',')+'&range=1y&interval=1d',{headers:{'User-Agent':'Mozilla/5.0 (compatible; '+agent+')',Accept:'application/json'}});
      for (const s of batch) {
        const data=points(sparkSeries(result[s]).points.map(([t,p])=>[iso(t),p]));
        if(data.length>=2) histories[s]=data;
      }
    } catch(e) { console.warn('Price batch',i,e.message); if (/HTTP (429|403)/.test(e.message)) break; }
    await wait(800);
  }
  const count=Object.keys(histories).length;
  if(count<symbols.length*.85) throw Error('Insufficient history coverage: '+count);
  const aligned=align(histories);
  if(prev && aligned.dates.at(-1)<prev.dates.at(-1)) throw Error('Older prices');
  console.log('History',count,'of',symbols.length,'through',aligned.dates.at(-1));
  // Extra views reuse this snapshot. Failure must not invalidate price history.
  let lists = prev?.lists;
  try {
    const seed = require('../assets/data/stock-lists.json');
    lists = await require('./stock-list-snapshots.cjs').stockLists(scan, {...seed, ...lists}, now);
  } catch (e) { console.warn('Stock lists', e.message); }
  return {...aligned, indices:equities.indices, membersAt:equities.membersAt, lists};
}
async function main() {
  const [out,prior]=process.argv.slice(2), now=Date.now();
  if(!out) throw Error('Pass output directory');
  await fs.mkdir(out,{recursive:true});
  const jobs={economy,filings,history};
  await Promise.all(Object.entries(jobs).map(async ([key,build])=>{
    let prev,doc;
    try { prev=JSON.parse(await fs.readFile(path.join(prior,key+'.json'),'utf8')); } catch {}
    try { doc={version:1,generatedAt:new Date(now).toISOString(),...await build(prev,now)}; }
    catch(e) { console.warn(key,e.message); if(prev) doc={...prev,stale:true}; else process.exitCode=1; }
    if(doc) await fs.writeFile(path.join(out,key+'.json'),JSON.stringify(doc)+'\n');
  }));
}
if(require.main===module) main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={align,blsRows,parseIndex,points,BLS,economy};
