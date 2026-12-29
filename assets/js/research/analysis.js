import {C,$,escape as e,number,compact,download,toast,api,errorHTML} from './shared.js?v=20261206-clean-urls-1';
import {operators,calculate,thresholdState,seriesFromCSV,excerpts,chartIntent} from './analysis-core.js?v=20261228-parity-1';
import {store} from './store.js?v=20261215-review-1';

function graph(rows,unit) {
  const valid=rows.filter(r=>r.result!==null);
  if (!valid.length) return '<p class="notice">There are no matching observations for this calculation. Check dates, units and the divisor.</p>';
  const height=142, width=540;
  const high=Math.max(...valid.map(r=>r.result),0), low=Math.min(...valid.map(r=>r.result),0);
  const span=high-low||1;
  const y=v=>height-(v-low)/span*height+9, step=width/rows.length;
  const first=rows[0].end,last=rows.at(-1).end;
  const bars=rows.map((r,i)=>{
    if (r.result===null) return '';
    const y1=y(r.result), y2=y(0);
    return `<rect x="${56+(i+.12)*step}" y="${Math.min(y1,y2)}" width="${.76*step}" height="${Math.max(.8,Math.abs(y2-y1))}" fill="var(--desk-${r.result<0?'negative':'positive'})"><title>${e(r.end)} · ${number(r.result,4)} ${e(unit)}</title></rect>`;
  });
  return `<div class="equity-chart"><div class="chart-title"><strong>${valid.length} of ${rows.length} dates</strong><span>${e(unit)} · ${e(first)} – ${e(last)}</span></div>
  <svg viewBox="0 0 604 168" role="img" aria-label="Formula result on matching dates. Values in the table below.">
  <path d="M56 ${y(0)}H596" stroke="currentColor" opacity=".45"/>
  <g font-size="11" fill="currentColor" text-anchor="end"><text x="51" y="14">${compact(high)}</text><text x="51" y="154">${compact(low)}</text></g>${bars.join('')}</svg></div>`;
}

const metrics=C.metrics.filter(f=>f.unit==='USD');
const options=rows=>rows.map(([id,title])=>`<option value="${e(id)}">${e(title)}</option>`).join('');
const preset=['income','pct','revenue'];
const asText=(a,op,b)=>[metrics.find(v=>v.id===a)?.title,operators[op].toLowerCase(),metrics.find(v=>v.id===b)?.title].join(' ');
const validFormula=r=>Array.isArray(r)&&(r.length===3||r.length===5&&['above','below'].includes(r[3])&&Number.isFinite(r[4]))&&Object.hasOwn(operators,r[1])&&[r[0],r[2]].every(id=>metrics.some(f=>f.id===id));

export function installAnalysis(company,clearModel) {
  const tools=document.createElement('div');
  $('#assistant-context').after(tools);
  let scope=store.key, token=0, upload=null, directory=null;
  const key=()=>scope+'.chart-templates';
  const saved=()=>{
    try { return JSON.parse(localStorage.getItem(key())||'[]').filter(validFormula).slice(0,20); }
    catch { return []; }
  };
  function write(rows) {
    if (!scope || !store.ready || store.readOnly) return toast('Wait for the research workspace to be ready.');
    try { localStorage.setItem(key(),JSON.stringify(rows)); }
    catch { return toast('This browser could not store your chart templates.'); }
    templates();
  }
  const fields=()=>['a','formula-op','b'].map(id=>$('#'+id).value);
  function apply(values) {
    ['a','formula-op','b'].forEach((id,i)=>$('#'+id).value=values[i]);
    draw();
  }
  function templates() {
    const box=$('#formula-saved');
    box.replaceChildren();
    const {report}=company();
    for (const r of scope?saved():[]) {
      const [a,op,b,side,limit]=r;
      const result=i=>{
        const row=report?.annual[report.periods[i]];
        return calculate(row?.[a],op,row?.[b]);
      };
      const latest=result(0), prior=result(1);
      const name=asText(a,op,b);
      const status=document.createElement('p');
      status.className='small';
      const check=side?' · '+side+' '+limit+' · '+thresholdState(latest,prior,side,limit):'';
      status.textContent=(report?.periods[0]||'No report')+' · '+(latest===null?'Unavailable':number(latest,3)+(op==='pct'?'%':op==='ratio'?'×':' USD'))+check;
      const row=document.createElement('div');
      row.className='actions';
      for(const [label,fn] of [[name,()=>{apply(r);$('#formula-side').value=side||'';$('#formula-limit').value=limit??'';}],['Remove',()=>write(saved().filter(v=>v.join()!==r.join()))]]) {
        const b=document.createElement('button');
        b.className='secondary';b.textContent=label;b.type='button';b.onclick=fn;
        if(label==='Remove') b.setAttribute('aria-label','Remove '+asText(...r));
        row.append(b);
      }
      box.append(row,status);
    }
  }
  function draw() {
    const [left,op,right]=fields(), {report,issuer}=company(), box=$('#formula-out');
    const local=!!upload;
    templates();
    $('#formula-inputs').hidden=local;
    $('#formula-secondary').hidden=local;
    $('#formula-actions').hidden=local;
    $('#formula-saved').hidden=local;
    $('#formula-clear').hidden=!local;
    if (!report && !local) {box.textContent='Choose a company with annual filings or open your own CSV.';return;}
    const rows=(upload||report.periods.slice().reverse().map(end=>({
      end,a:report.annual[end]?.[left],b:report.annual[end]?.[right]
    }))).map(r=>({...r,result:calculate(r.a,op,r.b)}));
    const unit=op==='ratio'?'×':op==='pct'?'%':local?'input units':'USD';
    const title=local?'A '+operators[op].toLowerCase()+' B':asText(left,op,right);
    const source=f=>!local && f && /^\d{10}-\d{2}-\d{6}$/.test(f.accession)?C.filingURL(report.cik,f):'';
    const cell=f=>!f?'—':source(f)?`<a href="${e(source(f))}" target="_blank" rel="noopener noreferrer">${compact(f.value)} ↗</a><small>${e(f.tag)} · filed ${e(f.filed)}</small>`:number(f.value,4);
    box.innerHTML=`<div class="table-caption"><h3>${e(title)}</h3><button type="button" class="secondary" id="formula-export">Download CSV</button></div>
    <p class="method-note">${local?'Your CSV · unverified · each row represents one observation':e(issuer.symbol)+' · SEC annual facts · open each input to check its filing'}. ${local?'':'Only inputs from the same filing are combined.'} Blank results indicate missing or incompatible values. Percentages need a positive base.</p>`+
      graph(rows,unit)+(rows.length?`<details><summary>Check the inputs · latest ${Math.min(24,rows.length)} dates</summary>
      <div class="table-wrap" tabindex="0" role="region" aria-label="Calculation and source filings"><table class="research-table">
      <thead><tr><th>Date</th><th>A</th><th>B</th><th>Result (${unit})</th></tr></thead>
      <tbody>${rows.slice(-24).reverse().map(r=>`<tr><td>${e(r.end)}</td><td>${cell(r.a)}</td><td>${cell(r.b)}</td><td>${number(r.result,4)}</td></tr>`).join('')}</tbody></table></div></details>`:'');
    $('#formula-export').onclick=()=>download('fynx-formula.csv',[
      ['Date',local?'A':left,local?'B':right,op+' ('+unit+')','Source','A filing','B filing'],
      ...rows.map(r=>[r.end,r.a?.value,r.b?.value,r.result,local?'User CSV':'SEC CIK '+report.cik,source(r.a),source(r.b)])
    ].map(r=>r.join(',')).join('\r\n'),'text/csv');
  }
  function reset(){
    token++; upload=null;
    const list=options(metrics.map(f=>[f.id,f.title]));
    tools.innerHTML=`<section class="card">
      <form id="chart-prompt" autocomplete="off">
        <label>Compare companies by ticker<input id="chart-request" maxlength="150" placeholder="Compare AAPL and MSFT revenue growth" required></label>
        <div class="actions"><button type="submit" class="primary">Find chart</button><span class="small muted">Local keyword search · up to 6 tickers</span></div>
        <p id="chart-result" role="status"></p>
      </form>
      <details id="formulas" class="method-details"><summary>Custom financial charts &amp; saved formulas</summary>
        <p>Use two annual figures with matching dates, or open paired data on this device.</p>
        <div class="filter-grid">
          <label id="formula-inputs">A · Financial figure<select id="a">${list}</select></label>
          <label>Calculation<select id="formula-op">${options(Object.entries(operators))}</select></label>
          <label id="formula-secondary">B · Financial figure<select id="b">${list}</select></label>
        </div>
        <div id="formula-actions">
          <div class="filter-grid">
            <label>Check the latest filing<select id="formula-side"><option value="">No threshold</option><option value="above">Above</option><option value="below">Below</option></select></label>
            <label>Threshold in result units<input type="number" step="any" id="formula-limit" placeholder="Optional"></label>
          </div>
          <button type="button" class="secondary" id="formula-add">Save formula on this device</button>
          <p class="small muted">Saved checks apply to the selected company when you open its report. A new match means the preceding reported period was outside the range. No background notifications.</p>
        </div>
        <div id="formula-saved"></div>
        <label>Your series · CSV with header date,a,b in the same unit<input type="file" accept=".csv,text/csv" id="formula-file"></label>
        <button type="button" class="secondary" id="formula-clear">Use SEC figures</button>
        <div id="formula-out" aria-live="polite"></div>
      </details>
      <details class="method-details" id="doc-review"><summary>Search a transcript, release or filing</summary>
        <p>Paste text you can use or select a text file. Search stays in this tab. The optional on-device assistant can explain selected passages.</p>
        <label>Open a text document<input id="source-file" type="file" accept=".txt,text/plain"></label>
        <label>Source text<textarea id="doc-text" rows="4" maxlength="500000" autocomplete="off" spellcheck="false"></textarea></label>
        <label>Find lines containing all keywords<input id="doc-query" maxlength="100" autocomplete="off" placeholder="guidance demand"></label>
        <div class="actions"><button type="button" class="secondary" id="doc-clear">Clear document</button></div>
        <div id="doc-output" aria-live="polite"></div>
      </details>
    </section>`;
    for (const id of ['a','formula-op','b']) $('#'+id).onchange=()=>{
      $('#formula-side').value=$('#formula-limit').value='';
      draw();
    };
    $('#formula-add').onclick=()=>{
      const r=fields(),items=saved(), side=$('#formula-side').value;
      if(side){
        const limit=$('#formula-limit').valueAsNumber;
        if(!Number.isFinite(limit))return toast('Set the threshold or choose No threshold.');
        r.push(side,limit);
      }
      if(items.some(v=>v.join()===r.join())) return toast('That formula is already saved.');
      if(items.length>=20) return toast('Remove a formula before adding another one.');
      write([r,...items]);
    };
    $('#formula-clear').onclick=()=>{++token;upload=null;draw();};
    $('#formula-file').onchange=async event=>{
      const file=event.target.files[0]; if(!file)return;
      event.target.value=''; const id=++token;
      try {
        if(file.size>500000) throw Error('Use a CSV up to 500 KB.');
        const parsed=seriesFromCSV(await file.text());
        if(id===token){upload=parsed;draw();}
      }catch(err){if(id===token){upload=null;draw();$('#formula-out').innerHTML=errorHTML(err.message);}}
    };
    $('#chart-prompt').onsubmit=async event=>{
      event.preventDefault();
      const output=$('#chart-result'), query=$('#chart-request').value, id=++token;
      output.textContent='Checking the SEC directory…';
      try {
        directory ||= (await api('directory').catch(()=>null))?.companies || C.seedCompanies;
        if(id!==token)return;
        const intent=chartIntent(query,directory,company().issuer.symbol);
        const a=document.createElement('a');a.className='inline-link';
        a.textContent=`Open comparison · ${intent.symbols} · ${intent.metric} · ${intent.basis} →`;
        a.href='/markets/compare?'+new URLSearchParams(intent);
        output.replaceChildren(a);
      } catch(err) {if(id===token)output.textContent=err.message;}
    };
    $('#chart-request').oninput=()=>{token++;$('#chart-result').replaceChildren();};
    const doc=$('#doc-text'), query=$('#doc-query'), output=$('#doc-output');
    function find(){
      ++token;
      const wasShared=$('#doc-share')?.checked;
      if(wasShared) { $('#doc-share').checked=false;clearModel(); }
      try {
        const hits=excerpts(doc.value,query.value);
        output.innerHTML=!hits.length?(doc.value.trim()&&query.value.trim()?'<p>No matching lines.</p>':''):
          `<p>Showing ${hits.length} matching lines (up to 30). Use the line numbers to check the original.</p>`+
          hits.map(h=>`<details><summary>Line ${h.line} · ${e(h.text.slice(0,82))}</summary><p>${e(h.text)}</p></details>`).join('')+
          '<label class="check-label"><input type="checkbox" id="doc-share"> Use the first six matching excerpts in the next on-device answer</label>';
        if($('#doc-share'))$('#doc-share').onchange=clearModel;
      } catch(err){output.textContent=err.message;}
    }
    doc.oninput=query.oninput=find;
    $('#doc-clear').onclick=()=>{doc.value=query.value='';find();};
    $('#source-file').onchange=async event=>{
      const file=event.target.files[0]; if(!file)return;
      event.target.value='';doc.value='';find(); const id=++token;
      try{
        if(file.size>500000)throw Error('Use a text file up to 500 KB.');
        const text=await file.text();
        if(id===token){doc.value=text;find();}
      }catch(err){if(id===token)output.textContent=err.message;}
    };
    apply(preset);
  }
  reset();
  const clear=()=>{clearModel();reset();};
  store.addEventListener('change',()=>{if(scope!==store.key){scope=store.key;clear();}});
  addEventListener('pagehide',clear);
  addEventListener('research-company',()=>{if(!upload)draw();});
  const open=document.createElement('button');
  open.type='button';open.textContent='Custom charts ↗';open.className='secondary';
  open.onclick=()=>{location.hash='assistant';$('#formulas').open=true;requestAnimationFrame(()=>$('#formulas').scrollIntoView({block:'start'}));};
  $('#financial-output').before(open);
  return ()=>$('#doc-share')?.checked ? excerpts($('#doc-text').value,$('#doc-query').value).slice(0,6).map(h=>'Line '+h.line+' · '+h.text).join('\n') : '';
}
