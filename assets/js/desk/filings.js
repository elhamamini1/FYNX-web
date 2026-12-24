(() => {
  'use strict';
  const {D,C,el,div,p,btn,link,field,count,get,set,status,select,search,tools,chipBar,note,csv,table,source,boot,host}=window.FynxDiscovery;
  const groups=[['','All filings'],['current','Current reports'],['annual','Annual'],['quarterly','Quarterly'],['registration','Registrations'],['insider','Insiders'],['ownership','Ownership'],['proxy','Proxies'],['other','Other']];
  const norm=s=>s.toUpperCase().replace(/\./g,'-');
  const validCik=s=>/^\d{1,10}$/.test(s)&&+s>0;
  const secURL=cik=>'https://www.sec.gov/edgar/browse/?CIK='+Number(cik);
  function docLink(r) {
    const paths=C.secLinks(r.cik,r.accession);
    if(!paths)return '—';
    let url=paths.text,label='Text ↗';
    if(typeof r.url==='string' && r.url.startsWith(paths.index.slice(0,paths.index.lastIndexOf('/')+1)) && /^[\w.-]+$/.test(r.url.split('/').at(-1))) { url=r.url;label='Document ↗'; }
    return tools(link('Index ↗',paths.index,true),link(label,url,true));
  }
  const archiveBase='https://raw.githubusercontent.com/elhamamini1/FYNX-web/market-filings-index/';
  const cdn='https://cdn.jsdelivr.net/gh/elhamamini1/FYNX-web@market-filings-index/';
  const seed='https://raw.githubusercontent.com/elhamamini1/FYNX-web/2d0299fe652a779f9d526d0fa559bdc9ccec2b0e/';
  function fullText(){
    const query=el('input',{type:'search',placeholder:'Phrase or keywords',maxlength:160,required:true}),
      form=el('input',{type:'text',placeholder:'10-K',maxlength:24}),
      from=el('input',{type:'date',min:'2001-01-01'}),to=el('input',{type:'date',min:'2001-01-01'});
    const box=el('form',{class:'md-tools'},field('Document text',query),field('Form (optional)',form),field('From',from),field('Through',to),el('button',{type:'submit'},'Search SEC ↗'));
    box.onsubmit=e=>{
      e.preventDefault();
      if(!query.value.trim())return query.focus();
      const today=new Date().toISOString().slice(0,10),start=from.value||'2001-01-01',end=to.value||today;
      if(start>end||end>today){status('Select a valid date range ending today or earlier.');return;}
      const params=new URLSearchParams({q:query.value.trim(),dateRange:'custom',startdt:start,enddt:end});
      if(form.value.trim())params.set('forms',form.value.trim().toUpperCase());
      status('');window.open('https://www.sec.gov/edgar/search/#/'+params.toString().replace(/\+/g,'%20'),'_blank','noopener,noreferrer');
    };
    return el('details',{class:'md-extend'},el('summary',null,'Search inside filing documents'),box,p('Opens the official SEC full-text results. Use quotation marks for an exact phrase.'));
  }
  async function archive(doc,tickerIndex) {
    const back=link('← Recent filings','/markets/filings'),controls=div('md-tools'),output=div('md-output'),meta=div('md-panel');
    host.replaceChildren(tools(back,link('SEC master indexes ↗','https://www.sec.gov/Archives/edgar/full-index/',true)),fullText(),meta,controls,output);
    const {quarters}=await D.getJSON([archiveBase,cdn,seed].map(base=>base+'manifest.json'),12000);
    const keys=Object.keys(quarters).filter(k=>/^\d{4}Q[1-4]$/.test(k)).sort().reverse();
    const total=keys.reduce((n,k)=>n+quarters[k].count,0);
    let key=keys.includes(get('quarter'))?get('quarter'):keys[0],q=get('q'),form=get('form'),token=0;
    const selector=select(keys,key,v=>{key=v;load();});
    const find=search('Company, ticker, CIK or accession',q,v=>{q=v;filter();});
    let rows=[],filter=()=>{};
    controls.append(field('Quarter',selector),field('Search archive',find));
    async function load(){
      const id=++token,info=quarters[key];
      rows=[];filter=()=>{};controls.querySelector('.md-form')?.remove();
      set({quarter:key,q,form});status('');
      meta.replaceChildren(el('h2',null,'EDGAR archive · '+count(total)+' entries'),p(keys.at(-1)+' through '+keys[0]+' · Search one quarter at a time. Tickers identify current CIKs. Historical filer names may differ.'),
        tools(link('SEC source · '+key+' ↗',info.url,true),p('Through '+(info.asOf||key)+' · '+count(info.count)+' entries')));
      output.replaceChildren(p('Loading '+key+' · '+(info.bytes/1e6).toFixed(1)+' MB…'));
      try {
        let r;
        for(const base of [archiveBase,cdn]){
          r=await fetch(base+key+'.json.gz',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(22000)}).catch(()=>null);
          if(r?.ok)break;
        }
        if(!r?.ok)throw Error('Index unavailable');
        const blob=await r.blob(),compressed=new Uint8Array(await blob.slice(0,2).arrayBuffer())[0]===31;
        const data=await new Response(compressed?blob.stream().pipeThrough(new DecompressionStream('gzip')):blob.stream()).json();
        if(id!==token)return;
        const names=data.names.map(([cik,name])=>({cik,name,tickers:(doc.tickers[cik]||[]).join(', '),upper:name.toUpperCase()}));
        const forms=new Set();
        rows=data.rows.split('\n').map(line=>{
          const [i,form,filed,accession]=line.split('|');forms.add(form);
          return {filer:names[i],filed,form,accession};
        });
        if(info.count!==rows.length && key!==keys[0])throw Error('Incomplete index');
        rows.sort((a,b)=>a.filed<b.filed?1:a.filed>b.filed?-1:0);
        const options=select([['','All forms'],...[...forms].sort()],form,v=>{form=v;filter();});
        const formField=field('Form',options);formField.classList.add('md-form');controls.append(formField);
        if(!forms.has(form)&&form)options.append(el('option',{value:form,selected:true},form+' (0)'));
        filter=()=>{
          const term=q.toUpperCase(),cik=tickerIndex.get(norm(term))||(+term||0);
          set({quarter:key,q,form});
          const found=rows.filter(r=>(!form||form===r.form)&&(!term||r.filer.cik===cik||(!cik&&r.filer.upper.includes(term))||r.accession===term));
          const download=()=>csv('filings-'+key,[['Filed','Form','Filer','CIK','Accession','SEC index'],...found.map(r=>[r.filed,r.form,r.filer.name,r.filer.cik,r.accession,C.secLinks(r.filer.cik,r.accession)?.index])]);
          output.replaceChildren(div('md-between',el('h2',null,count(found.length)+' results · '+key),
            tools(btn('Clear filters',()=>{find.value=q=form=options.value='';filter();}),btn('Download CSV',download,'',{disabled:!found.length||found.length>25000}))));
          if(found.length>25000)output.append(p('Filter to 25,000 entries or fewer for a CSV download.'));
          if(!found.length){output.append(p('No matching filing in this quarter. Try a different quarter, name or CIK.','md-empty'));return;}
          output.append(table([{key:'filed',label:'Filed'},{key:'form',label:'Form'},{label:'Filer',show:({filer:f})=>div('md-filer',link(f.name,'/markets/filings?cik='+f.cik),el('small',null,[f.tickers,'CIK '+f.cik].filter(Boolean).join(' · ')))},{key:'accession',label:'Accession'},{label:'SEC originals',show:r=>docLink({...r,cik:r.filer.cik})}],found,'Historical filings'));
        };
        filter();
      } catch{
        if(id===token)output.replaceChildren(p('Could not load this quarter. Check the SEC source above or retry with a browser supporting gzip decompression.'),btn('Retry',load));
      }
    }
    await load();
  }
  boot(async()=>{
    const doc=await source('filings'),days=Object.keys(doc.days).sort().reverse(),tickerIndex=new Map();
    if(!days.length)throw Error('Missing daily indexes');
    for(const [id,list] of Object.entries(doc.tickers))for(const s of list)tickerIndex.set(norm(s),+id);
    if(get("quarter"))return archive(doc,tickerIndex);
    const daily=days.flatMap(day=>doc.days[day].map(([cik,name,form,group,accession])=>({cik,name,form,group,accession,filed:day,tickers:(doc.tickers[cik]||[]).join(', ')})));
    let company=null, generation=0,group=get('group'),q=get('q'),form=get('form'),date=get('date'),from=get('from'),to=get('to');
    if(!groups.some(([v])=>v===group))group='';
    if(!days.includes(date))date='';
    const hero=div('md-panel'),filters=div('md-tools'),tabs=div(''),output=div('md-output');
    const lookup=el('input',{type:'search',placeholder:'Ticker or CIK',maxlength:14,required:true,autocomplete:'off','aria-label':'Open company history'});
    const searchForm=el('form',{class:'md-tools'},lookup,el('button',{type:'submit',class:'md-primary'},'Company history'));
    searchForm.onsubmit=e=>{e.preventDefault();openCompany(lookup.value.trim(),true);};
    const dailyBtn=btn('Daily index',()=>{generation++;company=null;lookup.value='';reset();status('');draw();});
    host.replaceChildren(div('md-between',tools(dailyBtn,link('Historical index · 2001 onward','/markets/filings?quarter=latest'),searchForm),tools(link('EDGAR full text ↗','https://www.sec.gov/edgar/search/',true),link('SEC rulemaking ↗','https://www.sec.gov/rules-regulations',true))),fullText(),hero,tabs,filters,output);
    function reset(){group=q=form=date=from=to='';}
    function draw(){
      const sourceRows=company?company.filings:daily;
      const forms=[...new Set(sourceRows.filter(r=>!group||r.group===group).map(r=>r.form))].sort();
      if(!forms.includes(form))form='';
      if(company) {
        const {cik,name,tickers,industry,fetchedAt}=company;
        hero.replaceChildren(div('md-between',el('h2',null,name),link('All records at SEC ↗',secURL(cik),true)),
          p([tickers,'CIK '+cik,industry].filter(Boolean).join(' · ')),note('EDGAR submissions',fetchedAt,false,48));
        hero.append(link('Search earlier filings for this CIK →','/markets/filings?quarter=latest&q='+cik));
        const sym=tickers.split(',')[0];
        if(sym && /^[A-Z.-]+$/.test(sym)) hero.append(tools(link('Earnings','/earnings?symbol='+sym),link('Insider activity','/insiders?symbol='+sym),link('Headlines','/tools/symbol-news?q='+sym)));
      } else {
        hero.replaceChildren(div('md-between',el('h2',null,'Daily index · '+count(daily.length)+' entries'),note('SEC EDGAR',doc.generatedAt,doc.stale||Date.now()-Date.parse(days[0])>5*864e5,48)),
          p(days.at(-1)+' through '+days[0]+' · Select a filer to see its history. Insider forms can list a reporting person separately from the issuer.'));
      }
      tabs.replaceChildren(chipBar('Filing category',groups,group,v=>{group=v;form='';draw();}));
      filters.replaceChildren(field('Search filings',search('Name, ticker, CIK or item',q,v=>{q=v;results();})),
        field('Form',select([['','Any form'],...forms],form,v=>{form=v;results();})));
      if(company) {
        filters.append(field('Filed from',el('input',{type:'date',value:from,onchange:e=>{from=e.target.value;results();}})),
          field('Through',el('input',{type:'date',value:to,onchange:e=>{to=e.target.value;results();}})));
      } else filters.append(field('Filing day',select([['','All five days'],...days],date,v=>{date=v;results();})));
      filters.append(btn('Clear filters',()=>{reset();draw();}));
      function results(){
        const term=q.toUpperCase();
        set({group,q,form,date,from,to,cik:company?.cik,symbol:''});
        const rows=sourceRows.filter(r=>(!group||r.group===group)&&(!date||r.filed===date)&&(!form||r.form===form)&&(!from||r.filed>=from)&&(!to||r.filed<=to)&&
          (!term||[r.cik,r.tickers,r.form,r.name,r.accession,r.details].join(' ').toUpperCase().includes(term)));
        const download=()=>csv('sec-filings',[['Filed','Form','Filer','CIK','Tickers','Accession','Details','Index'],...rows.map(r=>[r.filed,r.form,r.name,r.cik,r.tickers,r.accession,r.details,C.secLinks(r.cik,r.accession)?.index])]);
        const columns=[{key:'filed',label:'Filed'},{key:'form',label:'Form',show:r=>el('strong',null,r.form)},
          company?{key:'details',label:'Report or item',show:r=>r.details||'—'}:
          {key:'name',label:'Filer',show:r=>div('md-filer',btn(r.name,()=>openCompany(String(r.cik),true),'md-ticker'),el('small',null,[r.tickers,'CIK '+r.cik].filter(Boolean).join(' · ')))},
          {key:'accession',label:'Accession'},{label:'SEC originals',show:docLink}];
        output.replaceChildren(div('md-between',el('h2',null,count(rows.length)+' records'),btn('Download CSV',download,'',{disabled:!rows.length})),
          rows.length?table(columns,rows,'SEC filings'):p(from&&to&&to<from?'The end date is earlier than the start.':'No matches. Try clearing a filter or open a ticker’s company history.','md-empty'));
      }
      results();
    }
    async function openCompany(value,clear) {
      const cik=validCik(value)?Number(value):tickerIndex.get(norm(value));
      if(!cik){status('No matching SEC ticker. Search by name below or enter a numeric CIK.');return;}
      const id=++generation;
      if(clear)reset();
      lookup.value=value.toUpperCase();
      status('Checking company records at the SEC…');
      hero.replaceChildren(link('View this filer on EDGAR ↗',secURL(cik),true));
      filters.replaceChildren();tabs.replaceChildren();output.replaceChildren();
      try {
        const d=await D.research('?action=filings&cik='+cik);
        if(id!==generation)return;
        if(+d.cik!==cik || !Array.isArray(d.filings))throw Error('Wrong issuer');
        const tickers=(d.tickers||[]).join(', ');
        company={...d,tickers,filings:d.filings.map(r=>({...r,cik,tickers,name:d.name,details:r.items?.map(i=>[i.code,i.title].filter(Boolean).join(' ')).join(' · ')||r.description||r.report}))};
        status('');draw();
      }catch{
        if(id!==generation)return;
        company=null;reset();q=String(cik);draw();
        status('Company history could not be retrieved. Showing the available daily index matches.');
        hero.append(tools(link('Open this filer at the SEC ↗',secURL(cik),true),btn('Retry history',()=>openCompany(String(cik),true))));
      }
    }
    const initial=new URLSearchParams(location.search);
    const requested=initial.get('symbol')||initial.get('cik');
    if(requested && (validCik(requested)||tickerIndex.has(norm(requested)))){date='';await openCompany(requested,false);}
    else {from=to='';draw();if(requested)status('No matching ticker. Search by name or CIK.');}
  });
})();
