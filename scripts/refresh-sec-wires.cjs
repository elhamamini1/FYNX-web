#!/usr/bin/env node
'use strict';
const fs = require('node:fs/promises'), path = require('node:path');
const W = require('../backend/sec-wires.cjs');
const {ITEMS_8K} = require('../backend/filings-core.cjs');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const DAY = 86400000;
const dayET = now => new Intl.DateTimeFormat('sv-SE', {timeZone:'America/New_York'}).format(now);
const VERSION = 1;
// Search metadata is inexpensive. Cache primary-document fields by accession
// and fill the backlog over several runs instead of rereading every filing.
async function refresh({prev, now = Date.now(), get, budget = 360, sessions = 10}) {
  const prior = prev?.version === VERSION ? prev : null;
  const days = new Map(), saved = new Map();
  for (const row of prior?.rows || []) {
    if (!days.has(row.day)) days.set(row.day, []);
    days.get(row.day).push(row);
    saved.set(row.acc, row);
  }
  const today = dayET(now), start = Date.parse(today);
  const issues = [], checked = [];
  let paused = false, failures = 0;
  function failed(e) {
    if ([403,429].includes(e.status) || ++failures >= 3) paused = true;
    console.warn('SEC',e.message);
  }
  const dates = [];
  for (let i=0; i<24 && dates.length<sessions; i++) {
    const d = new Date(start-i*DAY), day = d.toISOString().slice(0,10);
    if (d.getUTCDay()%6 === 0) continue;
    if (!paused && (i < 2 || !days.has(day) || prior?.incomplete?.includes(day) || day === prior?.through)) {
      const fresh = new Map();
      async function batch(forms) {
        let offset = 0, complete = false;
        while (offset < 10000) {
          const query = new URLSearchParams({forms,dateRange:'custom',startdt:day,enddt:day,from:offset});
          let data;
          for (let attempt=0; attempt<2; attempt++) {
            try {
              data = await (await get('https://efts.sec.gov/LATEST/search-index?'+query)).json();
              break;
            } catch (e) {
              if (!(e.status >= 500) || attempt === 1) throw e;
              await sleep(1000 * (attempt+1));
            }
          }
          const {total,rows,capped} = W.indexPage(data, day);
          for (const row of rows) {
            const old = saved.get(row.acc);
            const same = old?.cik === row.cik && old.form === row.form;
            fresh.set(row.acc, same ? {...old,...row,party:old.party || row.party} : row);
          }
          failures = 0;
          offset += 100;
          if (offset >= total) { complete = !capped; break; }
          if (!data.hits.hits.length) break;
        }
        if (!complete) throw Error('Incomplete index for '+day);
      }
      try {
        // Exclude 424B2 structured notes from the public equity monitor.
        const forms = W.FORMS.replace('424B2,','').split(',');
        try { await batch(forms.join(',')); }
        catch(e) {
          if (!(e.status >= 500)) throw e;
          const cut = Math.ceil(forms.length/2);
          await batch(forms.slice(0,cut).join(','));
          await batch(forms.slice(cut).join(','));
        }
        const old = days.get(day) || [];
        if (fresh.size < old.length * .9) throw Error('Incomplete index for '+day);
        if (fresh.size) days.set(day, [...fresh.values()]);
        checked.push(day);
      } catch (e) {
        issues.push(day); failed(e);
        if (fresh.size) {
          const union = new Map((days.get(day)||[]).map(r=>[r.acc,r]));
          for(const [key,row] of fresh) union.set(key,row);
          days.set(day,[...union.values()]);
        }
      }
    }
    if (paused && prior?.incomplete?.includes(day) && !issues.includes(day)) issues.push(day);
    if (days.has(day)) dates.push(day);
  }
  const rows = dates.flatMap(d => days.get(d));
  if (!rows.length || !checked.length || prior?.through > dates[0]) throw Error('No usable SEC refresh. Keeping previous snapshot.');
  const priority = row => /^(144|SCHEDULE|EFFECT|[SF]-|424B[345]|RW|25)/.test(row.form) || row.items.includes('3.02') ? 0 :
    /^(424B2|FWP)/.test(row.form) ? 2 : 1;
  // Round-robin among forms so a large batch of bank notes cannot starve the other wires.
  const groups = new Map();
  for (const row of rows.filter(r=>!r.read && !(r.attempts >= 3)).sort((a,b)=>a.day===b.day ? priority(a)-priority(b) : b.day.localeCompare(a.day))) {
    const k = row.day + ':' + row.form.replace(/\/A$/,'');
    if (!groups.has(k)) groups.set(k,[]);
    groups.get(k).push(row);
  }
  const queue = [];
  for (const day of dates) {
    const lists = [...groups.entries()].filter(([k])=>k.startsWith(day)).map(([,l])=>l);
    for (let i=0; lists.some(l=>l[i]) && queue.length<budget; i++) for (const l of lists) if (l[i]) queue.push(l[i]);
  }
  for (const row of queue.slice(0,budget)) {
    if (paused) break;
    try {
      const data = await W.prefix(await get(W.archiveURL(row.cik,row.acc)));
      failures = 0;
      const fields = W.details(data,row.cik,row.acc);
      if (fields.form !== row.form) throw Error('Form mismatch');
      Object.assign(row,fields); delete row.attempts;
    } catch (e) {
      if (e.status !== 403 && e.status !== 429) row.attempts = (row.attempts || 0) + 1;
      if (e.status !== 404 && (e.status || e.name === 'TimeoutError' || e.name === 'TypeError')) failed(e);
    }
  }
  return {version:VERSION,generatedAt:new Date(now).toISOString(), through:dates[0], dates, incomplete:issues,
    paused, remaining:rows.filter(r=>!r.read).length, titles:ITEMS_8K, rows};
}
async function main() {
  const [out,previous] = process.argv.slice(2);
  const prev = previous ? await fs.readFile(previous,'utf8').then(JSON.parse).catch(e=>{if(e.code!=='ENOENT') throw e;}) : null;
  const agent = process.env.SEC_USER_AGENT || 'FYNX Finance World Research (+https://www.fynxfinanceworld.com/contact)';
  const get = async url => {
    await sleep(325);
    const r = await fetch(url,{headers:{'User-Agent':agent},signal:AbortSignal.timeout(15000)});
    if (!r.ok) { await r.body?.cancel(); throw Object.assign(Error('HTTP '+r.status),{status:r.status}); }
    return r;
  };
  const data = await refresh({prev,get,budget:Number(process.env.WIRE_BUDGET ?? 360)});
  await fs.mkdir(out,{recursive:true});
  await fs.writeFile(path.join(out,'wires.json'),JSON.stringify(data));
  console.log(data.dates, data.rows.length+' filings, '+data.remaining+' awaiting details, incomplete days:',data.incomplete);
}
if (require.main === module) main().catch(e=>{ console.error(e.message); process.exitCode=1; });
module.exports = {refresh};
