// Rendering only. Run, save, list and delete stay on the verified Pro service.
window.FynxProValue=(()=>{
  const V=window.FynxValuation;
  const key='fynx.valuation.pending';
  const fields={
    universe:{tickers:'Tickers separated by commas',country:'Country',sector:'Sector',gap:'Minimum gap %',safety:'Minimum safety %',size:'Minimum market cap ($m)',growth:'Minimum one-year sales growth %',margin:'Minimum EBIT margin %',roc:'Minimum return on tangible capital %',leverage:'Maximum debt / equity ×',year:'Earliest fiscal year'},
    fcff:{...V.fields,years:'Horizon (5 or 10)',detail:'Detailed reinvestment'},
    buyout:{ebitda:'Entry EBITDA',entry:'Entry EV / EBITDA ×',refinance:'Debt refinanced',fees:'Fees',minimum:'Minimum cash',rollover:'Rollover equity',
      senior:'Senior principal',seniorRate:'Senior rate %',seniorDue:'Senior maturity year',seniorPay:'Senior annual amortization %',
      junior:'Junior principal',juniorRate:'Junior rate %',juniorDue:'Junior maturity year',juniorPay:'Junior annual amortization %',
      sweep:'Sweep %',covenant:'Minimum interest coverage ×',distribution:'Distribute residual %',growth:'EBITDA growth %',capex:'Annual capex',da:'Annual depreciation',tax:'Cash tax rate %',years:'Exit year',exit:'Exit EV / EBITDA ×'},
    venture:{shares:'Founder shares',pre:'Pre-money value',investment:'New primary capital',safe:'SAFE consideration',cap:'SAFE cap (0 for none)',discount:'Discount %',postSafe:'Post-money SAFE',pool:'Pool % of first round',postPool:'Create pool after investment',later:'Next investment',nextPre:'Next pre-money',sales:'Revenue',arr:'Recurring revenue',multiple:'Reference multiple ×',exit:'Exit cash',years:'Years to exit',required:'Required return %',future:'Future dilution %'}
  };
  const examples={
    universe:{gap:0},
    fcff:V.practice,
    buyout:{ebitda:10,entry:10,refinance:0,fees:0,minimum:0,rollover:0,senior:40,seniorRate:5,seniorDue:7,seniorPay:5,junior:10,juniorRate:8,juniorDue:8,juniorPay:0,sweep:90,covenant:2,distribution:50,growth:4,capex:2,da:2,tax:25,years:5,exit:11},
    venture:{shares:8,pre:8,investment:2,safe:0,cap:0,discount:0,postSafe:false,pool:0,postPool:false,later:2,nextPre:18,sales:2,arr:1.5,multiple:4,exit:50,years:5,required:30,future:20}
  };
  const names={fcff:'Operating DCF',buyout:'Sponsor buyout',venture:'Two funding rounds',universe:'Saved screen and peer group'};
  const node=(tag,text='')=>{const e=document.createElement(tag);e.textContent=text;return e;};
  const button=(name,fn)=>{const b=node('button',name);b.type='button';b.onclick=fn;return b;};
  const fmt=x=>typeof x==='number'?x.toLocaleString(undefined,{maximumFractionDigits:4}):x??'Unavailable';
  function mount(area,initial,changed,allowed) {
    const body=node('section');body.className='wide fv';area.append(body);
    const select=node('select'),slot=node('div'),status=node('p');
    for (const [id,title] of Object.entries(names))select.add(new Option(title,id));
    const label=node('label','Model');label.append(select);
    const back=node('a','Use free calculator');back.href='/tools/fair-value';
    body.append(label,status,slot,back);
    const local={};
    let data,values;
    function load(d){
      const kind=d.kind;select.value=kind;data={...d,version:d.version||V.version};
      // Editing a reopened case must never mutate a saved input or another draft.
      values=()=>({...data});
      const stages=(Array.isArray(d.stages)?d.stages:[]).map(x=>({...x}));
      delete data.stages;
      let refreshYears=()=>{};
      slot.replaceChildren();
      const grid=node('div');grid.className='fv-fields';
      const field=(k,title,type='number')=>{
        const l=node('label',title),e=node('input');e.type=type;e.name=k;e.id='tool-'+k;
        if(type==='checkbox')e.checked=d[k]===true;
        else {e.value=d[k]??'';if(type==='number')e.step='any';else e.maxLength=500;}
        e.oninput=()=>{data[k]=type==='checkbox'?e.checked:e.value;if(e.value===''&&['target','exit'].includes(k)&&kind==='fcff')delete data[k];changed();if(k==='years')refreshYears();if(k==='detail'){if(!data.detail)delete data.exit;load({...data,stages});}};
        l.append(e);grid.append(l);
      };
      field('label','Company / case','text');
      for(const [k,title] of Object.entries(fields[kind])){
        if(kind==='fcff'&&(d.detail?k==='reinvest':['capex','da','wc','exit'].includes(k)))continue;
        field(k,title,['country','sector','tickers'].includes(k)?'text':['detail','postPool','postSafe'].includes(k)?'checkbox':'number');
      }
      field('notes','Model notes','text');
      slot.append(node('p','Currency and share amounts in millions. '+(d.source||'Fictional examples')+'. '+(d.asOf||'')),node('p',{
        universe:'Leave limits blank to ignore them. Sector and country use exact names. Group membership and screens refresh against the latest eligible snapshot. Quotes older than seven days are excluded.',
        fcff:'Leave target margin and exit multiple blank for a flat margin and perpetual growth. Price is optional.',
        buyout:'Interest on opening balances. Repay scheduled debt, then sweep senior first. Refinancing replaces existing debt inside the entry price.',
        venture:'One SAFE before pool expansion. Better of cap and discount. Exit proceeds are pro rata as converted with a fully issued pool. Use the public cap table for preference waterfalls.'
      }[kind]),grid);
      if(kind==='fcff'&&allowed()){
        const block=node('details'),wrap=node('div'),toggle=node('input'),title=node('label','Use annual changes');
        title.className='fv-enable';toggle.type='checkbox';toggle.checked=data.version===V.annualVersion;
        title.prepend(toggle);block.open=toggle.checked;
        block.append(node('summary','Annual assumptions'),title,wrap);slot.append(block);
        const keys=V.drivers(data.detail);
        refreshYears=()=>{
          wrap.replaceChildren();
          data.version=toggle.checked?V.annualVersion:V.version;
          delete data.stages;
          if(!toggle.checked)return;
          if(![5,10].includes(+data.years)){wrap.append(node('p','Choose a five or ten year horizon above.'));return;}
          wrap.append(node('p','Enter changes in percentage points. Blank keeps the original path. For example, +3 on 5% growth gives 8% for that year. Margin changes apply after the transition. The final year carries into continuing value except for growth. Scenarios and reverse pricing shift the underlying path.'));
          const scroll=node('div'),t=node('table'),h=node('tr');
          scroll.className='fv-scroll';scroll.tabIndex=0;
          h.append(node('th','Year'),...keys.map(k=>node('th',V.fields[k].replace(' %',' (pt)'))));t.append(h);
          for(let i=0;i<+data.years;i++){
            const line=node('tr');line.append(node('th',String(i+1)));
            const stage=stages[i]??={};
            for(const k of keys){
              const cell=node('td'),v=node('input');
              v.type='number';v.step='any';v.value=stage[k]??'';v.placeholder='0';
              v.setAttribute('aria-label','Year '+(i+1)+' change to '+V.fields[k]+' in points');
              v.style.minWidth='6rem';
              v.oninput=()=>{if(!v.value&&!v.validity.badInput)delete stage[k];else stage[k]=v.value;changed();};
              cell.append(v);line.append(cell);
            }
            t.append(line);
          }
          scroll.append(t);wrap.append(scroll,button('Clear annual changes',()=>{stages.length=0;changed();refreshYears();}));
        };
        toggle.onchange=()=>{changed();refreshYears();};refreshYears();
        values=()=>{
          const copy={...data};
          if(toggle.checked)copy.stages=stages.slice(0,+data.years).map(x=>Object.fromEntries(keys.filter(k=>Object.hasOwn(x,k)).map(k=>[k,x[k]])));
          return copy;
        };
      }
      const pending=read();
      if(pending&&allowed()){
        status.textContent='A local Fair Value draft is available. Only Run or Save submits inputs.';
        slot.append(button('Use local draft',()=>{sessionStorage.removeItem(key);status.textContent='';changed();load(pending);}),button('Discard draft',()=>{sessionStorage.removeItem(key);status.textContent='';load(values());}));
      }else status.textContent=allowed()?'Saving creates a separate version.':'Professional adds saved versions, detailed financing models and reports.';
    }
    function read(){try{const d=JSON.parse(sessionStorage.getItem(key));return d?.version===V.version&&d.kind==='fcff'?d:null;}catch{return null;}}
    const example=kind=>kind==='universe'?{...examples[kind],kind,label:'My screen',source:'Delayed US listings'}:{...examples[kind],kind,label:'Practice',source:'Fictional practice'};
    select.onchange=()=>{local[data.kind]=values();changed();load(local[select.value]||example(select.value));};
    load(initial&&Object.hasOwn(names,initial.kind)?initial:example('fcff'));
    return {get:()=>values(),sync:()=>load(values())};
  }
  async function showScreen(panel,query){
    const host=node('div','Reading the latest delayed US listing and fiscal-year snapshots…');
    panel.append(host);
    try{
      if(!window.FynxDesk)await import('./desk/common.js');
      if(!window.FynxInvesting)await import('./desk/investing-core.js');
      const D=window.FynxDesk,C=window.FynxInvesting;
      const [scan,quality]=await Promise.all([D.snapshot('terminal-data','scanner.json'),D.snapshot('investing-data','quality.json')]);
      if(!panel.isConnected)return;
      const at=scan.stocks?.asOf;
      const all=C.universe(scan,quality,null),matches=[];
      let eligible=0;
      for(const c of all){
        const row={...c,...V.screen(c,at)};
        if(row.estimate>0)eligible++;
        if(V.filterMatches(row,query))matches.push(row);
      }
      const order=node('select'),result=node('div');
      order.setAttribute('aria-label','Sort valuation matches');
      for(const [k,v] of [['gap','Highest gap'],['safety','Highest safety'],['cap','Largest first'],['symbol','Ticker A–Z']])order.add(new Option(v,k));
      let limit=25;
      function draw(){
        const rows=matches.slice().sort((a,b)=>order.value==='symbol'?a.symbol.localeCompare(b.symbol):b[order.value]-a[order.value]);
        const cols=[{label:'Ticker',cell:c=>D.link(c.symbol,'/tools/fair-value?symbol='+encodeURIComponent(c.symbol)+'&asof='+encodeURIComponent(at)+'#model')},
          ...[['price','Price $'],['estimate','FCFF $'],['gap','Gap %'],['safety','Safety %'],['sales1','Sales Δ %'],['roc','Tangible return %'],['debtEquity','Debt / equity'],['sector','Sector'],['country','Country'],['year','FY']].map(([k,label])=>({label,cell:c=>k==='year'?String(c.year):fmt(c[k])}))];
        result.replaceChildren();
        if(!rows.length)return result.append(node('p','No eligible matches. Check the snapshot date and broaden the filters.'));
        const wrap=node('div');wrap.className='fv-scroll';wrap.tabIndex=0;wrap.append(D.table('Screen matches',cols,rows.slice(0,limit)));result.append(wrap);
        if(rows.length>limit)result.append(button('Show 25 more',()=>{limit+=25;draw();}));
      }
      order.onchange=()=>{limit=25;draw();};
      host.replaceChildren(node('p',matches.length+' matches · '+eligible+' eligible of '+all.length+' issuers · '+String(at||'No quote date')+' · filings collected '+String(quality.generatedAt||'unknown')),
        node('p',V.preset.rule.replace('Price below positive FCFF value','Thresholds use FCFF value')+' Missing metrics fail the corresponding filter. The group saves the rules. Reopening refreshes the data.'),order,result);
      draw();
    }catch{host.replaceChildren(node('p','Company snapshots are unavailable.'),button('Retry',()=>{host.remove();showScreen(panel,query);}));}
  }
  function render(area,r,d,historical){
    const panel=node('section');panel.className='fv';area.replaceChildren(panel);
    panel.append(node('h3',names[r.kind]+' · '+(d.label||'Unnamed case')),node('p',(historical?'Saved version':'Current run')+' · '+d.version+' · '+(d.source||'Manual')+' '+(d.asOf||'')+' · millions'),node('p',d.notes||''));
    const table=(heads,rows)=>{
      const wrap=node('div'),t=node('table');wrap.className='fv-scroll';wrap.tabIndex=0;
      [heads,...rows].forEach((cells,i)=>{const tr=node('tr');cells.forEach((x,j)=>tr.append(node(!i||!j?'th':'td',fmt(x))));t.append(tr);});wrap.append(t);panel.append(wrap);
    };
    const pairs=keys=>table(['Measure','Result'],Object.entries(keys).map(([k,v])=>[k,r[v]]));
    if(r.kind==='universe'){showScreen(panel,r);return;}
    if(r.kind==='fcff'){
      pairs({'Base per share':'value','Price':'price','Gap %':'gap','Safety %':'safety','Forecast PV':'pv','Terminal PV':'pvTerminal','Terminal share %':'terminalShare','Enterprise':'ev','Common equity':'equity','Diluted shares':'shares'});
      table(['Case','Per share','Check'],r.cases.map(x=>[x.name,x.value,x.reason||'']));
      if(d.stages){
        panel.append(node('p','Annual changes in percentage points. Growth scenarios shift the starting rate. Continuing margins, tax and reinvestment use final-year changes.'));
        const keys=V.drivers(d.detail);
        table(['Year',...keys.map(k=>V.fields[k].replace(' %',' (pt)'))],d.stages.map((x,i)=>[i+1,...keys.map(k=>Number(x[k]??0))]));
      }
      if(r.reverse)panel.append(node('p',(d.stages?'Implied growth before annual changes · ':'Implied growth · ')+(r.reverse.status==='verified'?fmt(r.reverse.rate)+'% at '+fmt(r.reverse.check):r.reverse.status)));
      table(['Year','Sales','EBIT','Tax','Reinvest','FCFF','Factor','PV'],r.rows.map(x=>[x.year,x.revenue,x.ebit,x.taxes,x.reinvest,x.fcff,x.factor,x.pv]));
      const msg=node('p');
      panel.append(button('Forecast CSV',()=>{
        const rows=[['Year','Revenue USD m','EBIT USD m','Cash tax USD m','Reinvested USD m','FCFF USD m','Discount factor','PV USD m'],...r.rows.map(x=>[x.year,x.revenue,x.ebit,x.taxes,x.reinvest,x.fcff,x.factor,x.pv].map(v=>Number.isFinite(v)?v:''))];
        const a=node('a');a.href=URL.createObjectURL(new Blob([rows.map(row=>row.join(',')).join('\r\n')],{type:'text/csv'}));a.download='FYNX-Forecast.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
      }),button('Excel model',async()=>{try{const {download}=await import('./valuation-export.js');await download(d);}catch{msg.textContent='Report could not load. Check your connection and retry.';}}),msg);
    }else if(r.kind==='buyout'){
      if(r.reason)panel.append(node('p',r.reason));
      pairs({'Seller consideration':'purchase','Refinance':'refinance','Uses':'uses','Debt':'debt','Rollover':'rollover','Sponsor':'sponsor','Exit EV':'exitEV','Exit equity':'equity','Proceeds':'proceeds','MOIC ×':'moic','IRR %':'irr','Operating growth':'growthBridge','Multiple change':'multipleBridge','Debt reduction':'paydown'});
      table(['Year','EBITDA','Cash in','Interest','Tax','Net cash flow','Coverage','Distributions','Cash left','Shortfall','Covenant'],r.rows.map(x=>[x.year,x.ebitda,x.start,x.interest,x.taxes,x.operating,x.coverage,x.payout,x.cash,x.shortfall,x.breach?'Breach':'Clear']));
      table(['Year','Loan','Opening','Interest','Required paid','Unpaid','Sweep','Ending'],r.rows.flatMap(x=>x.parts.map((p,i)=>[x.year,i?'Junior':'Senior',p.opening,p.interest,p.paid,p.unpaid,p.optional,p.ending])));
      table(['Growth %','Exit ×','IRR %'],r.grid.map(x=>[x.growth,x.exit,x.irr]));
    }else{
      pairs({'Round price':'price','Post-money':'post','Issued':'issued','Shares after B':'total','VC implied post-money':'vcPost','Sales approach':'salesValue','ARR approach':'arrValue'});
      table(['Holder','Shares','After A %','After B %','Exit proceeds'],r.rows.map(x=>[x.owner,x.shares,x.first,x.final,x.gets]));
    }
    const assumptions=node('details');
    assumptions.append(node('summary','Inputs and units'));
    for(const [key,label] of Object.entries(fields[r.kind])){
      if(r.kind==='fcff'&&(d.detail?key==='reinvest':['capex','da','wc','exit'].includes(key)))continue;
      if(d[key]!=null&&d[key]!=='')assumptions.append(node('div',label+' · '+String(d[key])));
    }
    panel.append(assumptions);
    panel.append(node('p','This estimate depends on your assumptions. It is not a forecast or investment advice. Check dilution, borrowing terms and the terminal assumptions.'),button('Print / PDF',()=>{
      const w=window.open('','_blank');if(!w)return;
      w.document.title='FYNX Valuation';const report=panel.cloneNode(true);report.querySelectorAll('button').forEach(x=>x.remove());
      report.querySelectorAll('details').forEach(x=>x.open=true);
      const style=w.document.createElement('style');
      style.textContent='@page{margin:14mm}body{font:12px system-ui;color:#16191b}h3{border-top:3px solid;padding-top:14px}table{width:100%;font-size:10px;border-collapse:collapse;margin:12px 0;font-variant-numeric:tabular-nums}th,td{padding:5px;text-align:right;border-bottom:1px solid #ccc}th:first-child{text-align:left}tr{break-inside:avoid}details{columns:2;line-height:1.6}summary{font-weight:bold;column-span:all}p,div{overflow-wrap:anywhere}';
      w.document.head.append(style);w.document.body.append(report);w.print();
    }));
  }
  return {mount,render};
})();
