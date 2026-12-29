'use strict';
// Rebuild the small, verified offline selection from the exact annual reports.
// Changing a filing requires reviewing its named relationships and source pointers.
const fs=require('node:fs'),path=require('node:path');
const {client}=require('./refresh-investing.cjs');
const {extract}=require('../backend/exposure-core.cjs');
const {htmlToLines}=require('../backend/investor-kit-core.cjs');
const file=path.resolve(__dirname,'../assets/data/company-exposures.json');

async function build(get=client({pause:650})) {
  const prior=JSON.parse(fs.readFileSync(file,'utf8'));
  const companies=[];
  for(const {ticker,cik,filed,end,url,links=[]} of prior.companies){
    if(!url.startsWith('https://www.sec.gov/Archives/edgar/data/'+cik+'/') ||
      !/\/\d{18}\/[\w.-]+\.html?$/.test(url))throw Error('Invalid filing URL for '+ticker);
    const html=await get(url,{type:'text'});
    const report=extract(html,cik,end);
    const clean=htmlToLines(html).replace(/\s+/g,' ').toLowerCase();
    for(const {find} of links)if(!clean.includes(find.toLowerCase()))throw Error('Review source for '+ticker+': '+find);
    if(!report.years.length&&!report.concentrations.length&&!links.length)throw Error('Missing disclosures for '+ticker);
    companies.push({ticker,cik,filed,end,url,...report,...(links.length?{links}:{})});
  }
  return {source:'SEC EDGAR annual filings',companies};
}
if(require.main===module)build().then(data=>fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n')).catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={build};
