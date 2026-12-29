import {analyzeExposure,layouts} from './exposures-core.js?v=20261228-parity-1';
import {C, escape as e, number, money, metric, errorHTML, download, quoteCache} from './shared.js?v=20261206-clean-urls-1';

const pct = x => number(x)+'%';
const value = (usd,total) => money(usd)+' · '+pct(usd/total*100);
const sum = map => [...map.values()].reduce((s,v)=>s+v,0);
const table=(title,headers,rows)=>rows.length?`<div class="table-caption"><h3>${e(title)}</h3></div><div class="table-wrap" role="region" tabindex="0" aria-label="${e(title)}"><table class="research-table"><thead><tr>${headers.map(h=>'<th scope="col">'+e(h)+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(cell=>'<td>'+e(cell)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`:'';
const wrapped=value=>String(value).split(/(\S{16})/gu).map(e).join('<wbr>');
const title={accounts:'Other accounts · USD',funds:'Fund constituents · % of fund',models:'Proposed models · % of total',returns:'Monthly returns · %',benchmark:'One benchmark · % of total'};
const header = () => `<div class="report-heading"><h3>Fund overlap &amp; proposals</h3><button type="button" class="secondary" data-expand aria-expanded="false" aria-controls="compare-books">Compare portfolios</button></div>
<p class="method-note">See the same stock held across funds and accounts. Compare today’s allocation with up to four models.</p>
<div hidden id="compare-books">
<form class="card" autocomplete="off">
<p class="eyebrow">PRIVATE WORKSHEET · USD</p>
<p class="small muted">Inputs stay in this tab until you clear them, change accounts or reload. Use account aliases, never account numbers. Only positions shown above can be included automatically. Avoid counting the same holdings twice.</p>
<div class="filter-grid two-column">
<label class="check-label"><input type="checkbox" name="include" checked> Include visible positions and cash</label>
<label class="check-label"><input type="checkbox" name="reviewed"> I checked for duplicate accounts</label>
</div>
<p class="small">Paste rows or open a simple CSV in each optional field. Use USD.CASH for cash. Match exact symbols. Combine lots per account. For known ETFs, any undisclosed weight stays separate. Other symbols count as direct holdings unless listed as funds.</p>
${Object.keys(layouts).map(key=>`${key==='returns'?'<details><summary>Historical comparison (optional)</summary><p class="small muted">Supply consecutive completed months as YYYY-MM, symbol and monthly return %. Use the same return basis for every top-level holding including funds, USD.CASH and any benchmark assets. Include minus signs for losses. A custom benchmark must total 100%.</p>':''}<div class="filter-grid two-column"><label>${title[key]}<textarea rows="3" name="${key}" maxlength="512000" spellcheck="false" placeholder="${layouts[key]}"></textarea><span>${layouts[key]}</span></label><label>Open ${key} CSV<input type="file" accept=".csv,text/csv" data-kind="${key}"></label></div>${key==='benchmark'?'</details>':''}`).join('')}
<div class="filter-grid two-column">
<label>Current annual fee, %<input name="currentFee" placeholder="Optional" inputmode="decimal"></label>
<label>Annual fee for all models, %<input name="modelFee" placeholder="Optional" inputmode="decimal"></label>
<label>Report heading<input name="brand" maxlength="55" placeholder="FYNX Finance World"></label>
<label>Data source and date<input name="source" maxlength="100" placeholder="Optional statement or disclosure reference"></label>
</div>
<p class="small muted">Use positive USD values and percentage points. Each proposed model must total 100%. Include all annual costs you want to compare in each fee. The comparison applies rates to the same starting balance.</p>
<div class="actions"><button class="primary" type="submit">Analyze exposure</button><button class="secondary" type="reset">Clear worksheet</button></div></form>
<div role="status" data-status></div>
<div data-proposal></div></div>`;

function summary(report){
  const {current,comparisons,accounts,pairs,total}=report;
  const heading=report.brand||'FYNX Finance World';
  return `<div class="report-heading"><div><h3>${wrapped(heading)}</h3><p>FYNX · Portfolio comparison · ${e(report.date)}</p></div></div>
    <p class="method-note">${wrapped(report.provenance)}</p>
    <div class="metric-grid">
    ${metric('Combined value',money(total),accounts.size+' account(s) · USD')}
    ${metric('Largest mapped holding',current.ranking[0]?.symbol||'—',current.ranking.length?value(current.ranking[0].amount,total):'Supply fund weights')}
    ${metric('Multiple sources',current.ranking.filter(r=>r.via.size+Number(r.direct>0)>1).length,'Direct holdings and fund paths')}
    ${metric('Unmapped funds',money(current.unknown),pct(100*current.unknown/total)+' of current value')}</div>
    ${table('Account contributions',['Account','Value','Share'],[...accounts].map(([name,assets])=>[name,money(sum(assets)),pct(sum(assets)/total*100)]))}
    ${table('Allocation & annual fee comparison',['Portfolio','Top mapped holding','Unmapped','Rate','Annual cost','Cost vs current'],comparisons.map(c=>[c.name,c.ranking.length?c.ranking[0].symbol+' · '+pct(c.ranking[0].amount/total*100):'—',money(c.unknown),c.fee?pct(c.fee.pct):'—',c.fee?money(c.fee.usd):'—',c!==current&&c.fee&&current.fee?money(c.fee.usd-current.fee.usd):'—']))}
    ${table('Overlap by fund weight',['Funds','Shared symbols','Overlap','Coverage'],pairs.map(p=>[p.a+' / '+p.b,p.count,pct(p.overlap),p.partial?'Minimum · partial data':'All supplied weights']))}
    <p class="method-note">Overlap sums the smaller of two weights for each shared symbol. The matrix shows one level of holdings. Partial disclosures leave unmapped exposure, so individual amounts can be lower bounds. Fees assume constant principal for one year. Blank rates remain unavailable. Models are hypothetical and do not change positions.</p>`;
}

function matrix(report,book,rows){
  const {total,current}=report;
  return table('Undisclosed holdings · '+book.name,['Fund','Unmapped value','Share'],[...book.unmapped].map(([name,amount])=>[name,money(amount),pct(100*amount/total)]))+
    table('Holdings matrix · '+book.name,['Symbol','Direct','Through funds','Mapped total','Share',...(book===current?[]:['Mapped change vs current'])],rows.map(symbol=>{
      const row=book.rows.get(symbol), amount=row?.amount||0;
      return [symbol,money(row?.direct||0),row?[...row.via].map(([fund,v])=>fund+' '+money(v)).join(' · ')||'—':'—',money(amount),pct(100*amount/total),...(book===current?[]:[money(amount-(current.rows.get(symbol)?.amount||0))])];
    }));
}

function performanceSummary(history){
  if (!history.length) return '';
  const periods=history[0].periods;
  return table('Historical illustration · '+periods[0].month+' to '+periods.at(-1).month,
    ['Portfolio','Cumulative','Growth of 100','Worst drawdown','Annualized volatility'],
    history.map(s=>[s.name,pct(s.total),number(100+s.total),pct(s.worst),s.volatility===null?'—':pct(s.volatility)]))+
    '<p class="method-note">User-supplied monthly returns, rebalanced to fixed weights each month. No fee or tax adjustments. Drawdown uses month ends. Annualized sample volatility requires 12 months. Each contribution equals the weighted monthly return scaled by wealth entering that month, summed over the period. Contributions reconcile to total return in percentage points (pp).</p>';
}

function growthChart(series){
  const values=[100,...series.periods.map(p=>p.growth)];
  const high=Math.max(...values),low=Math.min(...values);
  const y=n=>high===low?56:10+92*((high-n)/(high-low));
  const points=values.map((v,i)=>[12+i*496/(values.length-1),y(v)].join(',')).join(' ');
  const description=series.name+' · Growth of 100 from '+series.periods[0].month+' to '+series.periods.at(-1).month;
  return `<p class="method-note">${e(description)} · Final ${number(values.at(-1))} · Range ${number(low)} to ${number(high)}</p>
    <svg width="100%" viewBox="0 0 520 114" role="img" aria-label="${e(description)}. Month-end values follow.">
    <line x1="12" x2="508" y1="${y(100)}" y2="${y(100)}" stroke="currentColor" stroke-opacity=".35" stroke-dasharray="5 5"></line>
    <polyline fill="none" stroke="currentColor" stroke-width="2" points="${points}"></polyline>
    <circle cx="508" cy="${y(values.at(-1))}" r="3" fill="currentColor"></circle></svg>`;
}

function historyTables(series,print=false){
  const periods=table('Month-end history · '+series.name,['Month','Return','Growth of 100','Drawdown','Vs benchmark'],
    [...series.periods].reverse().map(p=>[p.month,pct(p.rate),number(p.growth),pct(p.drawdown),p.excess===null?'—':number(p.excess)+' pp']));
  const contributions=table('Linked contributions · '+series.name,['Holding','Contribution'],
    [...series.contribution].sort((a,b)=>Math.abs(b[1])-Math.abs(a[1])).map(([s,v])=>[s,number(v,3)+' pp']));
  return growthChart(series)+(print?periods+contributions:'<details><summary>Month-end history &amp; contributions</summary>'+periods+contributions+'</details>');
}

function exportReport(report){
  const contents=report.comparisons.map(book=>matrix(report,book,book===report.current?book.ranking.map(r=>r.symbol):report.symbols)).join('');
  download('FYNX-portfolio-comparison.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FYNX portfolio comparison</title>
  <style>body{max-width:1000px;margin:auto;padding:4%;font:14px/1.5 system-ui;color:#122328}h3{margin:2em 0 .4em}p{color:#465157}.metric-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:1em}.metric{padding:1em;border:1px solid #bfd0cb}.metric-value{font-size:1.3em;font-weight:bold}table{font-size:12px;width:100%;border-collapse:collapse;text-align:left}th,td{border-bottom:1px solid #ccc;padding:8px 4px;overflow-wrap:anywhere}tr,.metric{break-inside:avoid}@media print{body{padding:0}h3{break-after:avoid}table{font-size:10px}}</style><body>${summary(report)}${performanceSummary(report.history)}${report.history.map(h=>historyTables(h,true)).join('')}${contents}</body></html>`,'text/html;charset=utf-8');
}

function present(host,report){
  host.innerHTML=summary(report)+performanceSummary(report.history)+`<div class="filter-grid two-column"><label>Portfolio to inspect<select data-book>${report.comparisons.map((book,i)=>`<option value="${i}">${e(book.name)}</option>`).join('')}</select></label><label>Find a symbol<input data-search type="search" autocomplete="off"></label></div><div data-history></div><div data-matrix></div>
    <div class="actions"><button class="secondary" data-prev>Previous</button><span class="small" role="status" data-count></span><button class="secondary" data-next>Next</button></div>
    <div class="actions"><button class="primary" data-export>Save printable report</button><span class="small muted">Private HTML file · includes all accounts and models</span></div>`;
  const el=name=>host.querySelector('[data-'+name+']');
  if (report.history.length){
    const data=report.history.map((s,i)=>'<option value="'+i+'">'+e(s.name)+'</option>').join('');
    el('history').innerHTML='<label>Review monthly returns<select data-series>'+data+'</select></label><div data-periods></div>';
    el('series').onchange=()=>{el('periods').innerHTML=historyTables(report.history[+el('series').value]);};
    el('series').onchange();
  }
  let page=0;
  function render(){
    const book=report.comparisons[+el('book').value],query=el('search').value.trim().toUpperCase();
    const symbols=(book===report.current?book.ranking.map(r=>r.symbol):report.symbols).filter(symbol=>symbol.includes(query));
    const begin=page*50;
    el('matrix').innerHTML=matrix(report,book,symbols.slice(begin,begin+50));
    el('prev').disabled=page===0;
    el('next').disabled=begin+50>=symbols.length;
    el('count').textContent=symbols.length?`${begin+1}–${Math.min(begin+50,symbols.length)} of ${symbols.length}`:'No matching mapped holdings';
  }
  el('book').onchange=el('search').oninput=()=>{page=0;render();};
  el('prev').onclick=()=>{page--;render();};
  el('next').onclick=()=>{page++;render();};
  el('export').onclick=()=>exportReport(report);
  render();
}

// The browser only downloads static editions. A typed symbol is matched locally.
// Worksheet data is never included in a URL, and a partial list is never rescaled.
function connectFundDisclosures(form) {
  const host=document.createElement('details');
  host.className='method-details';
  host.innerHTML=`<summary>Find disclosed fund holdings from SEC filings</summary>
    <p>Search by share class. Check the date, issuer and security names before adding weights. Reports cover at most ten long positions. Missing tickers stay unmapped.</p>
    <div class="actions"><label>Fund symbol<input data-query maxlength="5" spellcheck="false" autocomplete="off"></label>
    <button type="button" class="secondary" data-check>Check filings</button></div>
    <div data-disclosure role="status"></div>`;
  const funds=form.elements.funds;
  funds.closest('.filter-grid').before(host);
  const query=host.querySelector('[data-query]'), result=host.querySelector('[data-disclosure]');
  let token=0,index;
  const receipts=new Map();
  const clear=()=>{++token;result.replaceChildren();};
  form.addEventListener('reset',()=>{clear();receipts.clear();host.open=false;});
  const read=async file=>{
    const response=await fetch('/assets/data/fund-positions/'+file+'.json?v=20261229-investor-1',{credentials:'omit',referrerPolicy:'no-referrer'});
    if(!response.ok)throw Error('Unavailable');
    return response.json();
  };
  query.oninput=clear;
  query.onkeydown=event=>{
    if(event.key==='Enter'){event.preventDefault();host.querySelector('[data-check]').click();}
  };
  host.querySelector('[data-check]').onclick=async()=>{
    const symbol=query.value.trim().toUpperCase(),run=++token;
    if(!/^[A-Z]{1,5}$/.test(symbol)){result.textContent='Enter a fund share class ticker.';return;}
    result.textContent='Checking published SEC reports…';
    try{
      await import('../desk/fund-calendar-core.js?v=20261229-investor-1');
      const lib=window.FynxFundCalendar;
      if(!index)index=lib.fundIndex(await read('index'));
      if(run!==token||!host.isConnected)return;
      const report=index.get(symbol);
      if(!report){result.textContent='No unique filing in this edition. You can still provide a CSV.';return;}
      const {rows,count}=lib.fundPositions(await read(report.filing.at(-1)),report);
      if(run!==token||!host.isConnected)return;
      const usable=rows.filter(r=>r.symbol && r.symbol!==symbol && r.weight>=1e-8 && r.weight<=100 &&
        rows.filter(x=>x.symbol===r.symbol).length===1);
      result.innerHTML=`<p><b>${e(report.name)}</b> · ${e(symbol)} · <a class="inline-link" href="${e(report.url)}" target="_blank" rel="noopener noreferrer">SEC report · ${report.date} ↗</a></p>`+
        table('Largest long positions · '+rows.length+' of '+count,['Security','Ticker','Weight','Can import'],rows.map(r=>[r.name,r.symbol||'—',pct(r.weight),usable.includes(r)?'Yes':'No']));
      if(!usable.length||rows.reduce((n,r)=>n+r.weight,0)>100+1e-7){
        result.insertAdjacentHTML('beforeend','<p>No eligible tickers or the published positions exceed 100%. Supply verified weights separately.</p>');
        return;
      }
      const button=document.createElement('button');
      button.textContent='I checked the tickers · add '+usable.length+' weights';
      button.className='secondary';button.type='button';
      result.append(button);
      button.onclick=()=>{
        const field=funds.value.trim();
        const defined=field.split(/\r?\n/).some(line=>line.split(',')[0].trim().replaceAll('"','').toUpperCase()===symbol);
        if(defined){result.textContent='This fund already has rows. Review them before replacing any weights.';return;}
        const additions=usable.map(r=>[symbol,r.symbol,r.weight.toFixed(8)].join(','));
        const next=[field||layouts.funds,...additions].join('\n');
        if(next.length>funds.maxLength){result.textContent='The worksheet is full.';return;}
        receipts.set(symbol,{additions,date:report.date,url:report.url});
        funds.value=next;
        funds.dispatchEvent(new Event('input',{bubbles:true}));
        result.textContent='Added '+symbol+' · '+report.date+'. Verify the partial weights and any nested funds before analysis.';
        query.value='';
      };
    }catch{if(run===token)result.textContent='The published fund files could not be checked. Retry or supply your own CSV.';}
  };
  return ()=>{
    const lines=new Set(funds.value.split(/\r?\n/));
    return [...receipts].filter(([,r])=>r.additions.every(line=>lines.has(line))).map(([ticker,r])=>
      'Partial SEC holdings · '+ticker+' · '+r.date+' · '+r.url).join(' / ');
  };
}

let mountedScope, signature;
export function updateExposureDesk(store){
  const panel=document.querySelector('#panel-portfolio');
  let host=panel.querySelector('[data-exposure]');
  if (!store.ready || store.readOnly || !store.key || mountedScope!==store.key){
    host?.remove();host=null;mountedScope=store.key;
    if (!store.ready || store.readOnly || !store.key) return;
  }
  const snapshot=()=>C.portfolio(store.state.holdings,store.state.cash,quoteCache);
  const next=JSON.stringify(snapshot());
  if (host && signature===next) return;
  signature=next;
  if (host){
    if (host.querySelector('[name=include]').checked && host.querySelector('[data-proposal]').childElementCount){
      host.querySelector('[data-proposal]').replaceChildren();
      host.querySelector('[data-status]').textContent='Your tracked portfolio changed. Analyze again to refresh the report.';
    }
    return;
  }
  host=document.createElement('section');host.dataset.exposure='';host.innerHTML=header();panel.append(host);
  const form=host.querySelector('form'), status=host.querySelector('[data-status]'), output=host.querySelector('[data-proposal]');
  const disclosureSources=connectFundDisclosures(form);
  const toggle=host.querySelector('[data-expand]'),body=host.querySelector('#compare-books');
  toggle.onclick=()=>{body.hidden=!body.hidden;toggle.setAttribute('aria-expanded',String(!body.hidden));toggle.textContent=body.hidden?'Compare portfolios':'Collapse';};
  const reset=()=>{output.replaceChildren();status.replaceChildren();};
  form.onreset=reset;
  form.oninput=event=>{
    reset();
    if (['include','accounts'].includes(event.target.name)) form.elements.namedItem('reviewed').checked=false;
  };
  for (const file of form.querySelectorAll('[data-kind]')) file.onchange=async()=>{
    const source=file.files[0],field=form.elements.namedItem(file.dataset.kind);
    if (!source) return;
    if (source.size>512000){status.innerHTML=errorHTML('Choose a CSV smaller than 512 KB.');return;}
    const before=field.value;
    try {
      const text=await source.text();
      if (!host.isConnected || file.files[0]!==source || field.value!==before) return;
      reset();
      if (file.dataset.kind==='accounts') form.elements.namedItem('reviewed').checked=false;
      field.value=text;file.value='';status.textContent='Review '+file.dataset.kind+' before analyzing.';
    } catch {status.innerHTML=errorHTML('The CSV could not be read. Try pasting its rows.');}
  };
  form.onsubmit=event=>{
    event.preventDefault();reset();
    if (!host.isConnected || mountedScope!==store.key || !store.ready || store.readOnly) return;
    const data=Object.fromEntries(new FormData(form));
    const portfolio=snapshot();
    try {
      const report=analyzeExposure({...data,portfolio,knownFunds:C.catalog.filter(r=>r.group==='ETFs').map(r=>r.symbol)});
      report.date=new Date().toLocaleString();report.brand=data.brand.trim();
      const oldest=data.include&&portfolio.rows.length?new Date(Math.min(...portfolio.rows.map(r=>Date.parse(r.quote.asOf)))).toLocaleString():null;
      report.provenance=[disclosureSources(),oldest?'Tracked USD marks · oldest '+oldest:'',data.include&&portfolio.cash?'Tracked USD cash':'',data.accounts.trim()||data.funds.trim()||data.models.trim()||data.returns.trim()?'User-supplied inputs · '+(data.source.trim()||'source and date unspecified'):''].filter(Boolean).join(' / ');
      present(output,report);status.textContent='Portfolio comparison ready.';
    } catch(error){status.innerHTML=errorHTML(error.message);}
  };
}
