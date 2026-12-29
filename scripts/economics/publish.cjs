'use strict';
// This extends the existing economy.json. The charts, local alerts and research
// brief all consume the same dated observations. Never fetch data through FRED.
const DAY = 86400000;
const aliases = {unemployment:'UNRATE', 'treasury-10y':'DGS10', 'treasury-2y':'DGS2', 'yield-spread':'T10Y2Y', 'fed-funds':'EFFR'};
const dateOK = (date, today) => typeof date==='string' && /^\d{4}-\d\d-\d\d$/.test(date)
  && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date && date<=today;

async function debt() {
  const url='https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_to_penny?fields=record_date,tot_pub_debt_out_amt&sort=-record_date&page%5Bsize%5D=10000';
  const response=await fetch(url,{signal:AbortSignal.timeout(25000)});
  if(!response.ok) throw Error('Fiscal Data HTTP '+response.status);
  const {data}=await response.json();
  return [{
    id:'federal-debt',name:'Total federal debt',group:'Activity',unit:'USD bn',frequency:'Daily',
    source:'U.S. Treasury Fiscal Data',url:'https://fiscaldata.treasury.gov/datasets/debt-to-the-penny/about',
    description:'Debt held by the public plus intragovernmental holdings. Business days since April 2005, in billions of dollars.',
    points:data.filter(d=>d.record_date>='2005-04-04' && /^\d+(\.\d+)?$/.test(d.tot_pub_debt_out_amt))
      .map(d=>[d.record_date,Number(d.tot_pub_debt_out_amt)/1e9]).reverse()
  }];
}

// The recorder tracks observed changes, not initial publication dates. Do not
// count an extended history, a different source, or a moving window as revisions.
function record(current, prior, now) {
  const stamp=new Date(now).toISOString();
  const consistent=prior && prior.url===current.url && prior.frequency===current.frequency && prior.unit===current.unit;
  const old=new Map(consistent ? prior.data : []);
  const revisions=[];
  for (const [date,value] of current.data) {
    if(old.has(date) && old.get(date)!==value) revisions.push({date,from:old.get(date),to:value,seen:stamp});
  }
  return {...current,trackingSince:consistent ? prior.trackingSince || prior.retrieved : current.retrieved,
    revisions:[...revisions.reverse(),...(consistent ? prior.revisions || [] : [])].slice(0,200)};
}

function combine(base, previous, incoming, now) {
  const stamp=new Date(now).toISOString(), series={...base};
  for(const [id,s] of Object.entries(previous)) if(!series[id]) series[id]={...s,stale:true};
  for(const s of incoming) {
    if(!s || !/^[a-z][a-z0-9-]*$/.test(s.id) || !Array.isArray(s.points) || !/^https:\/\/[a-z0-9.-]+\.gov\//i.test(s.url)) continue;
    const id=Object.hasOwn(aliases,s.id) ? aliases[s.id] : s.id;
    const old=series[id], rows=s.points;
    if(rows.length<12 || !rows.every((row,i)=>Array.isArray(row) && row.length===2 &&
        dateOK(row[0],stamp.slice(0,10)) && Number.isFinite(row[1]) && (!i || rows[i-1][0]<row[0]))) continue;
    if(old && (s.frequency!==old.frequency || old.unit!==s.unit || rows.length<old.data.length*.8)) continue;
    // Keep current releases from the original agency. History from the Board
    // before the original feed began is kept separately, with its own credit.
    if(old && old.url!==s.url && Object.hasOwn(aliases,s.id)) {
      const data=rows.filter(([d])=>d<old.data[0][0]);
      if(data.length && data.length>=(old.backfill?.data.length||0)*.8)
        series[id]={...old,backfill:{source:s.source,url:s.url,data,retrieved:stamp}};
      continue;
    }
    if(old && old.data.at(-1)[0]>rows.at(-1)[0]) continue;
    series[id]={id,name:s.name,category:s.group,unit:s.unit,frequency:s.frequency,
      source:s.source,url:s.url,description:s.description,data:rows,retrieved:stamp};
  }
  for(const [id,s] of Object.entries(series)) {
    if(previous[id]?.backfill && !s.backfill)
      s.backfill={...previous[id].backfill,stale:true};
    if(!s.stale) series[id]=record(s,previous[id],now);
    else if(now-Date.parse(s.retrieved)>7*DAY) console.warn('Older economic history',id,s.retrieved);
  }
  return {series};
}
async function enrich(base, previous, now) {
  const incoming=[];
  // The source archives are independent. Parse sequentially to bound memory.
  for(const key of ['fed','economy','debt','energy']) {
    try {
      const batch=await (key==='debt' ? debt() : require('./'+key+'.cjs').collect());
      incoming.push(...batch);
    } catch(error) {console.warn('Economic refresh',key,error.message);}
  }
  return combine(base,previous,incoming,now);
}
module.exports={combine,record,enrich,debt};
