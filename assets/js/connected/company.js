import {mountExposures} from './exposures.js?v=20261229-issuer-1';
import {el, getJSON, money, num, pct, compact, stamp, finite, ticker, $, row, small, link,
  button, symbolURL, normalize, market, usable, price, age, news, stories} from './evidence.js?v=1';

const symbol=(new URLSearchParams(location.search).get('symbol')||'').trim().toUpperCase();
const financial = [['revenue','Revenue'],['income','Net income'],['operatingCash','Operating cash flow'],['eps','Diluted EPS']];
const secURL=(url,title)=>/^https:\/\/www\.sec\.gov\/Archives\//.test(url)?link(url,title):title;
function filing(cik,accession,title) {
  return /^\d{10}-\d{2}-\d{6}$/.test(accession) ?
    secURL('https://www.sec.gov/Archives/edgar/data/'+cik+'/'+accession.replaceAll('-','')+'/'+accession+'-index.htm',title) : title;
}
async function research(params) {
  const q='?'+new URLSearchParams(params);
  const cloud='https://us-central1-fynx-c7a28.cloudfunctions.net/webResearchData';
  const web='https://fynxfinanceworld.vercel.app/fn/research.js';
  // The two deployments may support different generations of research actions.
  const sources=['insiders','risks','filings','fulltext','exposure'].includes(params.action)?[web,cloud]:[cloud,web];
  let last;
  for(const base of sources){
    try {
      const data=await getJSON(base+q,30000);
      if(params.cik && params.action!=='fulltext' && data?.cik!==params.cik)throw Error('Issuer mismatch');
      return data;
    } catch(error) {
      if(error.status===400 && error.message!=='Choose a supported research action.')throw error;
      last=error;
    }
  }
  throw last;
}
let lookup;
async function issuer() {
  if (!lookup) lookup=research({action:'directory'}).then(data=>{
    const found=data.companies.find(c=>String(c.symbol).split(/,\s*/).some(s=>normalize(s)===normalize(symbol)));
    if (!found || !Number.isSafeInteger(found.cik) || found.cik<=0) throw Error('No issuer');
    $('issuer').textContent=symbol+' · '+found.name;
    $('reference').replaceChildren(link('https://www.sec.gov/edgar/browse/?CIK='+found.cik,'Original filings for '+symbol+' ↗'));
    return found;
  }).catch(error=>{ lookup=null; throw error; });
  return lookup;
}
async function report(action) {
  const {cik}=await issuer();
  const data=await research({action,cik,symbol});
  if (data.cik!==cik) throw Error('Issuer mismatch');
  return data;
}
// If a detailed parser cannot read an exhibit, keep the corresponding source documents usable.
// Both reports share one SEC submissions lookup. Discard failed lookups so Retry can recover.
let indexRequest;
function filingIndex(){
  if(!indexRequest)indexRequest=report('filings').then(data=>{
    if(!Array.isArray(data.filings))throw Error('Invalid filings');
    return data;
  }).catch(()=>{indexRequest=null;return null;});
  return indexRequest;
}
function sourceDocuments(id,data){
  if(!data)return [];
  const insider=id==='insiders';
  const matches=data.filings.filter(f=>typeof f?.form==='string'&&
    (insider?/^4(?:\/A)?$/:/^(?:10-K|20-F|40-F)(?:\/A)?$/).test(f.form)&&
    /^\d{4}-\d{2}-\d{2}$/.test(f.filed)&&/^\d{10}-\d{2}-\d{6}$/.test(f.accession))
    .slice(0,insider?6:3);
  if(!matches.length)return [];
  return [small('SEC EDGAR · Original filings · '+stamp(data.fetchedAt)),
    ...matches.map(f=>row(filing(data.cik,f.accession,(insider?'Form ':'')+f.form+' · '+f.filed+' ↗')))];
}
function loader(id, task, label) {
  const target=$(id);
  async function run() {
    const detailed=id==='insiders'||id==='risks';
    const fallback=detailed?filingIndex():null;
    target.replaceChildren(el('p',{role:'status'},'Loading '+label+'…'));
    try { target.replaceChildren(...await task()); }
    catch {
      const message=id==='insiders'?'Transaction details':id==='risks'?'Risk comparison':label;
      target.replaceChildren(el('p',null,message+' unavailable for '+symbol+'. Check coverage or retry.'));
      if(detailed){
        const docs=sourceDocuments(id,await fallback);
        if(docs.length)target.append(...docs);
        else if(lookup){
          const company=await lookup.catch(()=>null);
          if(company)target.append(link('https://www.sec.gov/edgar/browse/?CIK='+company.cik,'Browse original filings for '+symbol+' ↗'));
        }
      }
      target.append(button('Retry '+label,run));
    }
  }
  return run;
}
function priceChart(bars) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const values=bars.map(b=>b.close), lo=Math.min(...values), hi=Math.max(...values);
  svg.setAttribute('viewBox','0 0 480 128'); svg.setAttribute('role','img');
  svg.setAttribute('aria-label','Adjusted daily prices from '+bars[0].date+' to '+bars.at(-1).date+', low '+num(lo)+', high '+num(hi));
  const line=document.createElementNS(svg.namespaceURI,'polyline');
  line.setAttribute('fill','none'); line.setAttribute('stroke','currentColor'); line.setAttribute('stroke-width','2.5');
  line.setAttribute('points',values.map((v,i)=>[i*478/(bars.length-1)+1,hi===lo?64:124-(v-lo)*120/(hi-lo)].join(',')).join(' '));
  svg.append(line);
  return svg;
}
// A chart can include an unfinished day. Check the source timestamp in Eastern time.
function dailyContext(q) {
  const bars = q.rows;
  if (!Array.isArray(bars) || bars.length < 2 || bars.length > 120) return null;
  const clock = new Intl.DateTimeFormat('en-US', {timeZone:'America/New_York',
    year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'});
  const {year,month,day,hour} = Object.fromEntries(
    clock.formatToParts(new Date(q.asOf)).map(p => [p.type,p.value]));
  const quoteDay = year+'-'+month+'-'+day;
  // Never silently join two sessions across a malformed or duplicate bar.
  if (bars.some((bar,i) => !finite(bar?.close) || bar.close <= 0 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(bar.date) || !Number.isFinite(Date.parse(bar.date)) ||
      new Date(bar.date).toISOString().slice(0,10) !== bar.date ||
      bar.date > quoteDay || (i && bar.date <= bars[i-1].date))) return null;
  const latest = bars.at(-1);
  // A known early close is a full session. A later download cannot complete a partial print.
  const early = window.FynxSessions?.EARLY?.includes(quoteDay) && ['EQUITY','ETF'].includes(q.type)
    && ['America/New_York','US/Eastern'].includes(q.timezone);
  const partial = latest.date === quoteDay && (+hour < (early ? 13 : 16) ||
    (!!q.timezone && q.timezone !== 'America/New_York' && q.timezone !== 'US/Eastern'));
  const change = (latest.close / bars.at(-2).close - 1) * 100;
  if (!finite(change)) return null;
  const prior = bars.slice(-21,-1);
  const complete = !partial && prior.length===20 && [...prior,latest].every(b=>finite(b.volume) && b.volume>0);
  const average = complete ? prior.reduce((sum,b)=>sum+b.volume,0)/20 : null;
  const ratio = finite(average) && average>0 ? latest.volume/average : null;
  const parts = [el('h3',null,'How unusual was the move?'),
    el('p',null,el('strong',null,latest.date+' · '+pct(change)),
      partial ? ' at the last observation. A closing price is unconfirmed.' : ' from the previous adjusted close.')];
  if(!partial && bars.length>=22) {
    const sample = bars.slice(-22,-1);
    const moves = sample.slice(1).map((b,i)=>Math.abs(b.close/sample[i].close-1)*100);
    if(moves.every(finite)) {
      const count = moves.filter(move=>move+1e-10<Math.abs(change)).length;
      parts.push(el('p',null,'The absolute move exceeded '+count+' of the prior 20 daily moves.'));
    }
  }
  parts.push(el('p',null,finite(ratio) ?
    'Volume was '+num(ratio)+'× the prior 20-session average ('+compact(latest.volume)+' vs '+compact(average)+' shares).' :
    'Volume comparison unavailable. It requires a completed session and 20 prior sessions with reported volume.'));
  return {bars,parts,partial};
}
async function history() {
  const q=await market({op:'chart',symbol:normalize(symbol),range:'3mo'});
  if (!usable(q,symbol)) throw Error();
  const daily=dailyContext(q);
  const parts=[row(el('strong',{class:'ci-price'},price(q)),finite(q.changePercent)?pct(q.changePercent)+' vs prior close':'Change unavailable'),
    small('Yahoo Finance · '+age(q)+' · '+stamp(q.asOf)+' · '+q.currency)];
  if (daily) parts.push(...daily.parts);
  else parts.push(small('Daily comparisons unavailable for this price history.'));
  parts.push(el('p',null,link('#headlines','Compare dated headlines →'),' Timing alone cannot establish a cause. Check the filings and broader market too.'));
  if(daily){
    const {bars}=daily, from=bars[0], to=bars.at(-1);
    parts.push(priceChart(bars),row(from.date,to.date),small((daily.partial?'Adjusted prices through a partial day':'Adjusted closes')+' · '+pct((to.close/from.close-1)*100)+' over this period'));
    const replay=el('input',{type:'range',min:0,max:bars.length-1,value:bars.length-1,'aria-label':'Replay daily closes'});
    const readout=el('output');
    function update(){
      const i=Number(replay.value), bar=bars[i];
      readout.textContent=bar.date+' · '+num(bar.close)+' '+q.currency+(i?' · '+pct((bar.close/bars[i-1].close-1)*100)+' day change':'');
      replay.setAttribute('aria-valuetext',readout.textContent);
    }
    replay.oninput=update; update();
    parts.push(el('label',null,'Inspect a trading day',replay),readout);
  }
  return parts;
}
async function annual(){
  const data=await report('financials'), [now,prev]=data.periods;
  if(!now)throw Error();
  const rows=[small('SEC EDGAR · USD · retrieved '+stamp(data.fetchedAt)),
    row('Year ended',el('strong',null,now),prev||'Prior unavailable')];
  const up=[],down=[];
  for(const [id,label] of financial){
    const a=data.annual[now]?.[id],b=data.annual[prev]?.[id];
    const value=f=>finite(f?.value)?filing(data.cik,f.accession,id==='eps'?money(f.value):compact(f.value)):'—';
    rows.push(row(label,value(a),value(b)));
    const days=(Date.parse(now)-Date.parse(prev))/86400000;
    if(finite(a?.value)&&finite(b?.value)&&days>=330&&days<=400&&a.value!==b.value){
      (a.value>b.value?up:down).push(label+(a.value>b.value?' rose':' fell')+(b.value>0?' ('+pct((a.value/b.value-1)*100)+')':''));
    }
  }
  rows.push(small('Open any available figure to check the filing. EPS is per share.'));
  $('casebook').replaceChildren(...[['Bull case',up],['Bear case',down]].map(([label,list])=>el('p',null,
    el('strong',null,label+' · '),list.length?list.join(', ')+'.':'No matching change in comparable years.')),
    el('p',null,el('strong',null,'Neutral check · '),'Compare cash generation with earnings. Are changes recurring, or tied to one event?'),
    small('Directional changes in the two annual periods shown. This simple comparison does not account for valuation, acquisitions or restatements.'),
    link(symbolURL('/research/notebook',symbol),'Write a thesis and review date →'));
  return rows;
}
async function earnings(){
  const d=await report('earnings');
  if(!d.releases?.length) return ['No recent 8-K results filings returned.'];
  return [small('SEC 8-K · filed date, EPS and guidance wording'),
    ...d.releases.slice(0,6).map(r=>row(filing(d.cik,r.accession,r.filed),finite(r.eps?.eps)?money(r.eps.eps):'—',
      r.tone?.guidance==='none'?'No match':r.tone?.guidance||'Text unavailable')),
    small('FYNX checks wording in results releases, not transcripts. Read the source to confirm the context. Retrieved '+stamp(d.fetchedAt))];
}
async function insiders(){
  const d=await report('insiders');
  if(!d.forms?.length&&d.unread)throw Error('No readable forms');
  const trades=d.forms.flatMap(f=>f.trades.filter(t=>['P','S'].includes(t.code)).map(t=>({t,f})));
  return [small('SEC Form 4 · '+d.forms.length+' reports read · '+(d.unread??'—')+' unread'),
    ...trades.slice(0,6).map(({t,f})=>row(secURL(f.url,t.date),f.owners.map(o=>o.name).join(', '),(t.code==='P'?'Bought ':'Sold ')+money(t.value))),
    trades.length?small('Purchase and sale codes only. Other transactions excluded.'):'No purchases or sales in the filings read.',
    link(symbolURL('/insiders',symbol),'Review insider records →')];
}
async function risks(){
  const d=await report('risks'), x=d.diff;
  if(!x||![x.added,x.rewritten,x.removed].every(n=>Number.isInteger(n)&&n>=0))throw Error('Missing comparison');
  const keys=[...new Set(['supply',...Object.keys(x.topicsNow),...Object.keys(x.topicsBefore)])];
  return [row(secURL(d.previous.url,'Previous filing · '+d.previous.filed),secURL(d.latest.url,'Latest filing · '+d.latest.filed)),
    el('p',null,'Item 1A · '+x.added+' new paragraphs, '+x.rewritten+' rewritten, '+x.removed+' removed.'),
    ...keys.map(k=>row(d.topics?.[k]||k,(x.topicsBefore[k]||0)+' → '+(x.topicsNow[k]||0)+' mentions')),
    small('FYNX topic matches count paragraphs in the two annual reports. A supply-chain mention alone cannot identify a supplier. Verify the relationship in the filings.')];
}
// Find evidence in original reports. A mention alone is not a verified trading relationship.
function supplierSearch() {
  const form=$('supply-form'), target=$('supply-results');
  let token=0;
  form.oninput=()=>{++token;target.replaceChildren();};
  form.onsubmit=async event=>{
    event.preventDefault();
    const name=form.elements.partner.value.trim(), current=++token;
    if(name.length<2){target.textContent='Enter at least two characters.';return;}
    target.textContent='Searching annual and quarterly filings…';
    try{
      const company=await issuer();
      if(current!==token)return;
      const data=await research({action:'fulltext',q:name,cik:company.cik,forms:'10-K,10-Q,20-F'});
      if(current!==token)return;
      const documents=new Map();
      for(const h of data.hits){
        if(h.cik!==company.cik||!h.url?.startsWith('https://www.sec.gov/Archives/edgar/data/'+company.cik+'/'))continue;
        documents.set(h.accession||h.url,h);
      }
      const hits=[...documents.values()].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
      target.replaceChildren(small('SEC EDGAR · '+stamp(data.fetchedAt)+' · Matches for '+name+' · '+Math.min(6,hits.length)+' of '+hits.length+' distinct filings in these results'),
        ...hits.slice(0,6).map(h=>row(h.form,h.date,secURL(h.url,'Open document ↗'))),
        hits.length?'Read each match in context. A name may refer to a competitor, customer, supplier or unrelated business.':
          'No matching filing returned for this issuer. Try a legal name or a shorter keyword.');
    }catch{if(current===token)target.textContent='Filing search unavailable. Check the issuer on EDGAR or retry.';}
  };
}

function start(){
  delete document.documentElement.dataset.companyRequest;
  if(!symbol)return;
  if(!ticker(symbol)){ $('company-message').textContent='Enter a US ticker such as NVDA or BRK.B.'; return; }
  document.querySelector('#ci-main input').value=symbol;
  supplierSearch();
  $('company-empty').hidden=true; $('company-work').hidden=false;
  $('issuer').textContent=symbol;
  $('ticker-tools').append(...[['Fair value','/tools/fair-value'],['Earnings','/earnings'],['Filings','/markets/filings'],['Technicals','/markets/technical-ratings'],['Options','/markets/options-activity'],['Portfolio notebook','/research/notebook']].map(([name,path])=>link(symbolURL(path,symbol),name)),link('/news/search?q='+symbol,'News'));
  $('ticker-tools').append(
    link('#footprint','Revenue & supply'),link('#ownership','Ownership'),
    link(symbolURL('/tools/financial-research-assistant',symbol),'Research assistant'),
    link('/markets/compare?symbols='+symbol,'Compare'),
    link('/terminal#deals/'+symbol,'Deals · Terminal'));
  mountExposures(symbol,issuer,research);
  $('casebook').textContent='The bull and bear cases use comparable annual results when available. Review the underlying filings before drawing conclusions.';
  loader('history',history,'Price history')();
  loader('annual',annual,'Annual financials')();
  loader('headlines',async()=>[small('Related coverage from the last seven days. Timing alone cannot establish a cause.'),stories(await news(symbol)),link('/news/search?q='+symbol,'All coverage →')],'Headlines')();
  const extra=[['earnings',earnings,'Earnings'],['insiders',insiders,'Insider filings'],['risks',risks,'Risk factors']];
  for(const [id,task,label] of extra){
    $(id).append(button('Load '+label.toLowerCase(),loader(id,task,label)));
  }
  $('all-reports').onclick=()=>{
    $('all-reports').hidden=true;
    for(const [id] of extra) $(id).querySelector('button')?.click();
  };
}
start();
