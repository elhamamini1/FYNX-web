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
  return getJSON(['https://us-central1-fynx-c7a28.cloudfunctions.net/webResearchData'+q,
    'https://fynxfinanceworld.vercel.app/fn/research.js'+q],30000);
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
function loader(id, task, label) {
  const target=$(id);
  async function run() {
    target.replaceChildren(el('p',{role:'status'},'Loading '+label+'…'));
    try { target.replaceChildren(...await task()); }
    catch {
      target.replaceChildren(el('p',null,label+' unavailable for '+symbol+'. Check coverage or retry.'),button('Retry '+label,run));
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
async function history() {
  const q=await market({op:'chart',symbol:normalize(symbol),range:'3mo'});
  if (!usable(q,symbol)) throw Error();
  const bars=(q.rows||[]).filter(b=>finite(b.close)&&b.close>0&&/^\d{4}-\d{2}-\d{2}$/.test(b.date));
  const parts=[row(el('strong',{class:'ci-price'},price(q)),finite(q.changePercent)?pct(q.changePercent)+' vs prior close':'Change unavailable'),
    small('Yahoo Finance · '+age(q)+' · '+stamp(q.asOf)+' · '+q.currency)];
  if(bars.length>1){
    const from=bars[0], to=bars.at(-1);
    const changes=bars.slice(1).map((b,i)=>Math.abs(b.close/bars[i].close-1)).slice(-21);
    const prior=changes.slice(0,-1);
    if(prior.length===20){
      const move=changes.at(-1),larger=prior.filter(x=>x<move).length;
      parts.push(el('p',null,'The latest absolute move ('+num(move*100)+'%) exceeded '+larger+' of the prior 20 daily moves. Compare the timing with company reports and broader markets.'));
    }
    parts.push(priceChart(bars),row(from.date,to.date),small('Adjusted closes · '+pct((to.close/from.close-1)*100)+' over this period'));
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
  const trades=d.forms.flatMap(f=>f.trades.filter(t=>['P','S'].includes(t.code)).map(t=>({t,f})));
  return [small('SEC Form 4 · '+d.forms.length+' reports read · '+(d.unread??'—')+' unread'),
    ...trades.slice(0,6).map(({t,f})=>row(secURL(f.url,t.date),f.owners.map(o=>o.name).join(', '),(t.code==='P'?'Bought ':'Sold ')+money(t.value))),
    trades.length?small('Purchase and sale codes only. Other transactions excluded.'):'No purchases or sales in the filings read.',
    link(symbolURL('/insiders',symbol),'Review insider records →')];
}
async function risks(){
  const d=await report('risks'), x=d.diff;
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
      const hits=data.hits.filter(h=>h.cik===company.cik&&h.url?.startsWith('https://www.sec.gov/Archives/edgar/data/'+company.cik+'/'));
      target.replaceChildren(small('SEC EDGAR · '+stamp(data.fetchedAt)+' · Matches for '+name),
        ...hits.slice(0,6).map(h=>row(h.form,h.date,secURL(h.url,'Open document ↗'))),
        hits.length?'Read each match in context. A name may refer to a competitor, customer, supplier or unrelated business.':
          'No matching filing returned for this issuer. Try a legal name or a shorter keyword.');
    }catch{if(current===token)target.textContent='Filing search unavailable. Check the issuer on EDGAR or retry.';}
  };
}

function start(){
  if(!symbol)return;
  if(!ticker(symbol)){ $('company-message').textContent='Enter a US ticker such as NVDA or BRK.B.'; return; }
  document.querySelector('#ci-main input').value=symbol;
  supplierSearch();
  $('company-empty').hidden=true; $('company-work').hidden=false;
  $('issuer').textContent=symbol;
  $('ticker-tools').append(...[['Fair value','/tools/fair-value'],['Earnings','/earnings'],['Filings','/markets/filings'],['Technicals','/markets/technical-ratings'],['Options','/markets/options-activity'],['Portfolio notebook','/research/notebook']].map(([name,path])=>link(symbolURL(path,symbol),name)),link('/news/search?q='+symbol,'News'));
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
