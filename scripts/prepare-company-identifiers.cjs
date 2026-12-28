'use strict';
// Refresh with node scripts/prepare-company-identifiers.cjs [local SEC JSON].
const fs = require('node:fs');
const source = 'https://www.sec.gov/files/company_tickers_exchange.json';
async function run() {
  const file = process.argv[2];
  const raw = file ? fs.readFileSync(file,'utf8') : await fetch(source,{
    headers:{'User-Agent':'FYNX Finance World research contact@fynxnews.com'}
  }).then(res=>{if (!res.ok) throw Error('SEC '+res.status);return res.text();});
  const {fields,data} = JSON.parse(raw);
  if (fields.join(',') !== 'cik,name,ticker,exchange' || data.length < 5000 ||
      !data.every(([n,name,t,x])=>Number.isSafeInteger(n) && n>0 && name && typeof t==='string' && t && (x===null||typeof x==='string')))
    throw Error('Unexpected SEC reference data. Keeping previous file.');
  const retrieved = (file ? fs.statSync(file).mtime : new Date()).toISOString();
  fs.writeFileSync('assets/data/company-identifiers.json',JSON.stringify({source,retrieved,fields,data})+'\n');
}
run().catch(err=>{console.error(err.message);process.exitCode=1;});
