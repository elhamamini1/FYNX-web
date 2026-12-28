/* Use the shared desk DOM builder for all issuer data and pasted values. */
(function(){
  'use strict';
  const D=window.FynxDesk, M=window.FynxResearchModels;
  const app=document.querySelector('main[data-mi]');
  if (!app || !D || !M) return;
  const {el,num,money,link}=D;
  const id=k=>document.getElementById('mi-'+k);
  app.querySelectorAll('form,textarea').forEach(field=>{
    field.setAttribute('data-private',''); field.setAttribute('translate','no');
  });
  const out=id('result');
  const clear=()=>out.replaceChildren();
  const warn=text=>out.replaceChildren(el('p',{class:'md-warn',role:'alert'},text));
  const text=s=>el('p',{class:'md-meta'},s);
  const row=(...children)=>el('div',{class:'md-between'},children);
  const action=(label,onclick,attrs={})=>el('button',{type:'button',onclick,...attrs},label);
  const csv=(file,head,body)=>action('Export CSV',()=>D.download('fynx-'+file+'.csv',D.csv([head,...body])),{disabled:!body.length});
  const stats=list=>el('div',{class:'md-stats'},list.map(([label,value,caption])=>
    el('div',{class:'md-stat'},el('span',null,label),el('strong',null,value),el('small',null,caption))));
  function table(label,headers,body) {
    const tr=(values,tag)=>el('tr',null,values.map((v,i)=>el(tag,{scope:tag==='th'?'col':null,class:i?'md-num':null},v)));
    return el('div',{class:'md-scroll',tabindex:0,role:'region','aria-label':label},el('table',{'aria-label':label},
      el('thead',null,tr(headers,'th')),el('tbody',null,body.map(v=>tr(v,'td')))));
  }
  function paged(items,render,size=20) {
    const box=el('div',{class:'mi-body-list'});
    let at=0;
    function draw(){
      box.replaceChildren(render(items.slice(at,at+size)));
      if(items.length>size) box.append(row(action('Previous',()=>{at-=size;draw();},{disabled:!at}),
        text((at+1)+'–'+Math.min(items.length,at+size)+' of '+items.length),
        action('Next',()=>{at+=size;draw();},{disabled:at+size>=items.length})));
    }
    draw();return box;
  }
  function bind(form,run,reset) {
    const handle=()=>{try{run();}catch(err){warn(err.message);}};
    form.addEventListener('input',clear);
    form.addEventListener('reset',()=>{clear();reset?.();});
    form.addEventListener('submit',ev=>{
      ev.preventDefault();handle();
      if(out.getBoundingClientRect().top>innerHeight-100) out.scrollIntoView({block:'start'});
    });
    return handle;
  }
  function bars(list) {
    const max=Math.max(...list.map(x=>x[1]),1e-12);
    return el('div',{class:'mi-body'},list.map(([title,n,value])=>el('div',{class:'mi-rail'},
      el('span',null,title),el('i',{style:'width:'+(n/max*100)+'%'}),el('b',null,value))));
  }
  function identifiers() {
    const query=id('query'),exchange=id('exchange'), form=id('id-form');
    let data;
    function results(){
      if (!data) return;
      const groups=M.identifiers(data,query.value,exchange.value);
      const list=groups.flatMap(({term,matches})=>(matches.length?matches:[[]]).map(([cik,name,t,x])=>
        [term||'All',t||'—',name||'No match',cik?String(cik).padStart(10,'0'):'',x||(cik?'Unknown':''),!term?'Directory':!cik?'Missing':matches.length>1?'Review '+matches.length:'One match']));
      const h=['Query','Symbol','Registrant','CIK','Exchange','Result'];
      out.replaceChildren(row(el('h2',null,'Matching listings'),csv('identifiers',h,list)),
        text(list.filter(x=>x[3]).length.toLocaleString('en-US')+' listing matches · '+groups.filter(g=>!g.matches.length).length+' unmatched queries · '+groups.filter(g=>g.term&&g.matches.length>1).length+' with multiple matches'),
        paged(list,items=>table('SEC listings',h,items.map(([q,t,name,cik,x,state])=>[
          el('small',null,q),cik?link(t,'/company?symbol='+encodeURIComponent(t)):t,el('small',null,name),
          cik?link(cik,'/markets/filings?cik='+Number(cik)):'—',x,state]))));
    }
    const draw=bind(form,results,()=>setTimeout(results,0));
    exchange.onchange=draw;
    id('example').onclick=()=>{exchange.value='';query.value='AAPL, 1652044, BRK.B';draw();};
    async function load(){
      id('stamp').textContent='Reading the SEC directory…';
      try{
        const f=await D.getJSON('/assets/data/company-identifiers.json');
        if(!f.data?.length) throw Error();
        data=f.data;
        for(const x of [...new Set(data.map(v=>v[3]||'Unknown'))].sort())exchange.add(new Option(x,x));
        id('stamp').textContent='SEC · '+data.length.toLocaleString('en-US')+' listings · Retrieved '+D.stamp(f.retrieved)+' · Select a symbol for company research or a CIK for filings.';
        form.querySelector('.md-primary').disabled=false;
        draw();
      } catch(_){id('stamp').textContent='';out.replaceChildren(D.failed('The SEC directory',load));}
    }
    load();
  }
  function portfolio() {
    const form=id('port'),holdings=id('holdings'),source=id('data'),tip=id('tip'),original=tip.textContent;
    const data=()=>Array.from(holdings.children,r=>Array.from(r.querySelectorAll('input'),f=>f.value));
    function set(rows){
      holdings.replaceChildren(...rows.map((values,i)=>{
        const line=el('div',{class:'mi-row'});
        M.columns.forEach((name,j)=>line.append(el('label',null,el('span',null,name),el('input',{
          type:j?'number':'text',step:j?'any':null,required:true,maxlength:j?null:90,value:values[j]??'',
          'aria-label':name+' '+(i+1),autocomplete:'off','data-private':true,spellcheck:'false'}))));
        line.append(action('Remove',()=>{
          const all=data();all.splice(i,1);set(all.length?all:[[]]);
        },{'aria-label':'Remove holding '+(i+1)}));
        return line;
      }));
      id('add').disabled=rows.length>=200;clear();
    }
    set([[]]);
    function run(){
      const raw=data(),g=id('growth').value,d=id('delta').value;
      const v=M.portfolio(raw,g,d);
      const labels=['Holding','Current equity','Scenario equity','Change','Gross MOIC','Debt headroom','Limit'];
      const values=v.items.map(r=>[r.name,r.base,r.stressed,r.stressed-r.base,r.moic,r.headroom,r.headroom<0?'Exceeded':'Within']);
      const headers=[...M.columns,'EBITDA change %','Multiple change',...labels.slice(1)];
      out.replaceChildren(row(el('h2',null,'Scenario by holding'),csv('private-capital',headers,values.map((r,i)=>[...raw[i],g,d,...r.slice(1)]))),
        stats([['Current equity',num(v.base),'Invested '+num(v.cost)],['Scenario equity',num(v.stressed),'Distributions '+num(v.paid)],
          ['Gross MOIC',num(v.moic)+'×','Current '+num(v.original)+'×'],['Limits exceeded',v.breaches+' of '+v.items.length,
            v.largest===null?'No remaining equity':'Largest share '+num(v.largest,1)+'%']]),
        table('Portfolio by holding',labels,values.map(([name,b,s,diff,x,h,flag])=>[
          el('small',null,name),num(b),num(s),num(diff),num(x)+'×',num(h),el('span',{class:h<0?'md-down':'md-up'},flag)])),
        text('Headroom is shown for the whole company. Equity and returns reflect your ownership.'));
    }
    const draw=bind(form,run,()=>{set([[]]);tip.textContent=original;id('import').hidden=true;id('paste').setAttribute('aria-expanded','false');});
    id('example').onclick=()=>{
      set([['Holding A',16,4,40,10,8,30,5,3],['Holding B',22,3,70,8,6,15,4,2]]);
      id('growth').value=-20;id('delta').value=-1;
      tip.textContent='Illustrative holdings in millions. Edit the figures to test your own assumptions.';draw();
    };
    id('add').onclick=()=>{set([...data(),[]]);holdings.lastElementChild.querySelector('input').focus();};
    id('template').onclick=()=>D.download('fynx-holdings.csv',D.csv([M.columns]));
    id('paste').onclick=()=>{
      id('import').hidden=!id('import').hidden;
      id('paste').setAttribute('aria-expanded',String(!id('import').hidden));
      if(!id('import').hidden)source.focus();
    };
    id('read').onclick=()=>{
      try {
        const all=M.parseRows(source.value);M.portfolio(all,0,0);
        set(all);source.value='';id('paste').click();tip.textContent=original;draw();
      } catch(err){warn(err.message);}
    };
  }
  function power(){
    const config=[
      ['Facility demand',[
        ['IT capacity','IT capacity (MW)',20],['Average load','Average IT load (%)',75],['PUE','Power usage effectiveness',1.4],
        ['Grid price','Grid price ($/MWh)',80],['Grid intensity','Grid intensity (kg CO₂e/MWh)',350]]],
      ['Generation project',[
        ['Plant size','Plant size (MW)',60],['Capacity factor','Capacity factor (%)',32],['Capital cost','Capital cost ($/kW)',1100],
        ['Fixed cost','Fixed cost ($/kW/year)',15],['Variable cost','Variable cost ($/MWh)',4],
        ['Life','Life (years)',25],['Discount rate','Real discount rate (%)',6]]]
    ];
    const entries=config.flatMap(g=>g[1]), form=id('power'),tip=id('tip'),original=tip.textContent;
    for (const [name,fields] of config)
      id('assumptions').append(el('div',null,el('h3',null,name),el('div',{class:'mi-numbers'},fields.map(([key,label])=>
        el('label',null,el('span',null,label),el('input',{name:key,type:'number',step:'any',required:true}))))));
    function run(){
      const v=Object.fromEntries(new FormData(form)),r=M.power(v);
      const sensitivity=[-20,-10,0,10,20].map(p=>{
        const a=M.power({...v,'Grid price':v['Grid price']*(1+p/100)});
        return [p,v['Grid price']*(1+p/100),a.grid,a.annual,a.npv];
      });
      const heads=['Grid change (%)','Grid $/MWh','Annual grid bill','Annual savings','Project NPV'];
      out.replaceChildren(row(el('h2',null,'Annual demand and investment'),
        csv('power',['Input','Value'],[...entries.map(([k,label])=>[label,v[k]]),[],['Measure','Value'],
          ['Facility MWh',r.energy],['Grid tonnes CO2e',r.carbon],['Plant MWh',r.output],['Uncredited MWh',r.excess],['Grid MWh remaining',r.netGrid],
          ['Capital $',r.capex],['Operating $',r.opex],['LCOE $/MWh',r.lcoe],['Break-even $/MWh',r.breakEven],[],heads,...sensitivity])),
        stats([['Grid-only bill',money(r.grid,0),num(r.carbon,0)+' tonnes CO₂e'],['Levelized cost',money(r.lcoe)+'/MWh','All generation'],
          ['Break-even grid rate',money(r.breakEven)+'/MWh','No value for excess output'],['Project NPV',money(r.npv,0),v.Life+' years · '+v['Discount rate']+'% real']]),
        bars([['Facility load',r.energy,num(r.energy,0)+' MWh'],['Plant output',r.output,num(r.output,0)+' MWh'],['Net grid use',r.netGrid,num(r.netGrid,0)+' MWh']]),
        text(num(r.coverage,1)+'% annual coverage · '+num(r.excess,0)+' MWh uncredited · '+money(r.capex,0)+' initial investment · '+money(r.opex,0)+' operating cost per year.'),
        el('h3',null,'Grid price sensitivity'),table('Grid price sensitivity',heads,sensitivity.map(([p,price,bill,annual,npv])=>
          [p===0?'Base':D.pct(p,0),money(price),money(bill,0),money(annual,0),money(npv,0)])),
        text('Savings equal avoided purchases less operating costs. Project NPV discounts those annual savings at year-end and subtracts the initial investment.'));
    }
    const draw=bind(form,run,()=>{tip.textContent=original;});
    id('example').onclick=()=>{
      for(const [key,,value] of entries)form.elements.namedItem(key).value=value;
      tip.textContent='Illustrative assumptions. Replace with facility measurements and project quotes.';draw();
    };
  }
  function reports() {
    const form=id('report'),tip=id('file-message'),original=tip.textContent;
    const inputs=['a','b'];
    let versions={a:0,b:0};
    const reset=()=>{
      for(const k of inputs) {
        versions[k]++;id('file-'+k).value='';id(k).readOnly=false;
      }
      tip.textContent=original;
    };
    for(const k of inputs){
      const field=id(k),picker=id('file-'+k);
      picker.onchange=async ()=>{
        const file=picker.files[0], token=++versions[k];
        if(!file)return;
        field.value='';clear();field.readOnly=true;
        try{
          if(file.size>4000000 || !/\.(txt|md)$/i.test(file.name))throw Error('Use a .txt or .md file of at most 4 MB.');
          const s=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
          if(token!==versions[k])return;
          if(s.length>1000000||s.includes('\0'))throw Error('Use plain text of up to 1 million characters.');
          field.value=s;tip.textContent=original;
        }catch(err){if(token===versions[k]){picker.value='';warn(err.message);}}
        finally {if(token===versions[k])field.readOnly=false;}
      };
      field.oninput=()=>{picker.value='';};
    }
    function run() {
      const results=M.compare(id('a').value,id('b').value,id('terms').value);
      const head=['Phrase','Earlier','Later','Difference','Removed lines','Added lines'];
      const display=el('div',{class:'mi-pair'}),select=el('select',{'aria-label':'View mode'},new Option('Changed lines','diff'),new Option('All matching lines','all'));
      let pos=0;
      const tableRows=results.map((r,i)=>[action(r.term,()=>{pos=i;show();},{class:'md-ticker'}),r.old,r.current,r.current-r.old,r.removed.length,r.added.length]);
      const quote=(r,t)=>{
        const block=el('article',null,el('small',null,'Line '+r.line));
        const escaped=t.replace(/[.*+?^$()|[\]\\]/g,'\\$&').split(/\s+/).join('\\s+');
        const pattern=new RegExp('('+escaped+')','ig');
        // Limit DOM size for very long lines. The CSV preserves the complete source.
        const idx=Math.max(0,r.text.search(pattern)-350);
        const s=r.text.slice(idx,idx+1800);
        if(idx)block.append('…');
        s.split(pattern).forEach((v,i)=>block.append(i%2?el('mark',null,v):v));
        if(r.text.length>idx+s.length)block.append('…');
        return block;
      };
      const show=()=>{
        const r=results[pos], all=select.value==='all';
        tableRows.forEach(([b],i)=>b.setAttribute('aria-pressed',String(pos===i)));
        const section=(name,lines)=>el('div',{class:'mi-body'},el('h3',null,name+' · '+r.term),
          lines.length?paged(lines,batch=>el('div',{class:'mi-body'},batch.map(line=>quote(line,r.term))),5):text(all?'No matches.':'No changed lines.'));
        display.replaceChildren(section(all?'Earlier':'Removed',all?r.left:r.removed),section(all?'Later':'Added',all?r.right:r.added));
      };
      select.onchange=show;show();
      const exportLines=action('Export passages',()=>{
        const rows=[['Phrase','Report','Line','Status','Text']];
        let size=0;
        for (const r of results) for(const [key,label,set] of [['left','Earlier',new Set(r.removed)],['right','Later',new Set(r.added)]]){
          for(const q of r[key]){
            size+=q.text.length+r.term.length+60;
            if(size>15000000){tip.textContent='Please use fewer terms or shorter reports for this export.';return;}
            rows.push([r.term,label,q.line,set.has(q)?key==='left'?'Removed':'Added':'Shared',q.text]);
          }
        }
        D.download('fynx-passages.csv',D.csv(rows));
      },{disabled:!results.some(r=>r.old||r.current)});
      out.replaceChildren(row(el('h2',null,'Mention counts'),exportLines),table('Mentions by phrase',head,tableRows),
        row(text('Select a phrase to review its passages. Long lines are abbreviated on screen.'),select),display);
    }
    const draw=bind(form,run,reset);
    id('example').onclick=()=>{
      reset();tip.textContent='Illustrative excerpts for practice. Replace them with your reports.';
      id('terms').value='liquidity, refinancing, margin';
      id('a').value='Liquidity included a credit line of $10 million.\nOperating margin held at 8%.';
      id('b').value='Liquidity included a credit line of $14 million.\nOperating margin held at 8%.\nRefinancing is due next April.';
      draw();
    };
  }
  function directory(){
    const sections=[...app.querySelectorAll('.mi-collection')];
    const area=id('area'),search=id('filter'),sector=id('sector');
    for(const s of sections){
      const cards=[...s.querySelectorAll('.mi-card')];
      const fold=el('details',null,el('summary',null,'Show '+(cards.length-3)+' more'));
      fold.append(...cards.slice(3));s.querySelector('.mi-products').append(fold);
      fold.ontoggle=()=>fold.firstChild.textContent=fold.open?'Show fewer':'Show '+(cards.length-3)+' more';
    }
    function filter(){
      let n=0;
      const words=search.value.toLowerCase().split(/\s+/).filter(Boolean);
      sections.forEach((s,i)=>{
        const active=area.value==='' || area.value===String(i);
        const cards=[...s.querySelectorAll('.mi-card')],details=s.querySelector('details');
        let hits=0;
        for(const a of cards){
          const desc=[a.textContent,a.dataset.keywords||'',area.options[i+1].text,s.querySelector('h3').textContent].join(' ').toLowerCase();
          a.hidden=!active||!words.every(k=>desc.includes(k));
          if(!a.hidden)hits++;
        }
        details.hidden=!cards.slice(3).some(c=>!c.hidden);
        details.open=hits>0 && (words.length>0 || area.value!=='');
        details.querySelector('summary').hidden=details.open;
        s.hidden=hits===0;n+=hits;
      });
      id('total').textContent=n?n+' matching resources':'No matching resources. Try a shorter term or select all areas.';
    }
    search.oninput=filter;area.onchange=filter;filter();
    let stocks=[];
    function surface(){
      const groups=M.industries(stocks,sector.value);
      const detail=el('div',{class:'mi-body',tabindex:-1});
      const h=[sector.value?'Industry':'Sector','Listings','Reported market cap','Advancing / priced','Mean change'];
      const open=g=>{
        const body=[...g.items].sort((a,b)=>(b.cap||0)-(a.cap||0));
        const headers=['Symbol','Name','Price ($)','Change (%)','Market cap ($)','Industry'];
        detail.replaceChildren(row(el('h3',null,g.name+' · '+g.count.toLocaleString('en-US')+' listings'),
          csv('listings',headers,body.map(r=>[r.symbol,r.name,r.price,r.change,r.cap,r.industry]))),
          paged(body,slice=>table(g.name,headers.map((n,i)=>i===5?'Research':n),slice.map(r=>[
            link(r.symbol,'/company?symbol='+encodeURIComponent(r.symbol)),el('small',null,r.name),D.price(r.price),D.pct(r.change),D.compact(r.cap),
            link('Credit','/research/credit-monitor?symbol='+encodeURIComponent(r.symbol))]))));
        detail.hidden=false;detail.focus({preventScroll:true});detail.scrollIntoView({block:'nearest'});
      };
      detail.hidden=true;
      out.replaceChildren(row(text('Select a row for its largest listings and exports.'),
        csv('industry-breadth',h,groups.map(g=>[g.name,g.count,g.cap,g.up+' / '+g.observed,g.change]))),
        table('Industry breadth',h,groups.map(g=>[action(g.name,()=>open(g),{class:'md-ticker'}),g.count,D.compact(g.cap),g.up+' / '+g.observed,
          el('span',{class:g.change>0?'md-up':g.change<0?'md-down':''},D.pct(g.change))])),detail);
    }
    async function load(){
      const stamp=id('stamp'),refresh=id('refresh');
      const last=sector.value;
      stamp.textContent='Reading the market snapshot…';refresh.disabled=true;sector.disabled=true;clear();
      try{
        const f=await D.snapshot('terminal-data','scanner.json');
        stocks=window.FynxScreener.stocks(f);
        if(!stocks.length)throw Error();
        sector.replaceChildren(new Option('Compare all sectors',''));
        [...new Set(stocks.map(r=>r.sector))].sort().forEach(x=>sector.add(new Option(x,x)));
        if(stocks.some(r=>r.sector===last))sector.value=last;
        const old=f.stale || f.stocks.stale || Date.now()-Date.parse(f.stocks.asOf)>5*86400000;
        stamp.textContent='Nasdaq · '+stocks.length.toLocaleString('en-US')+' listings · Delayed · Retrieved '+D.stamp(f.stocks.asOf)+(old?' · Older snapshot':'');
        surface();sector.disabled=false;
      }catch(_){stamp.textContent='';out.replaceChildren(D.failed('The industry snapshot',load));}
      finally{refresh.disabled=false;}
    }
    sector.onchange=surface;id('refresh').onclick=load;load();
  }
  const key=app.dataset.mi;
  const start={'market-intelligence':directory,'private-capital':portfolio,'power-economics':power,identifiers,'document-compare':reports}[key];
  if(start)start();
  if(key==='document-compare'||key==='private-capital'){
    window.addEventListener('pagehide',()=>{app.querySelector('form').reset();clear();});
  }
})();
