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
  boot(async()=>{
    const doc=await source('filings'),days=Object.keys(doc.days).sort().reverse(),tickerIndex=new Map();
    if(!days.length)throw Error('Missing daily indexes');
    for(const [id,list] of Object.entries(doc.tickers))for(const s of list)tickerIndex.set(norm(s),+id);
    const daily=days.flatMap(day=>doc.days[day].map(([cik,name,form,group,accession])=>({cik,name,form,group,accession,filed:day,tickers:(doc.tickers[cik]||[]).join(', ')})));
    let company=null, generation=0,group=get('group'),q=get('q'),form=get('form'),date=get('date'),from=get('from'),to=get('to');
    if(!groups.some(([v])=>v===group))group='';
    if(!days.includes(date))date='';
    const hero=div('md-panel'),filters=div('md-tools'),tabs=div(''),output=div('md-output');
    const lookup=el('input',{type:'search',placeholder:'Ticker or CIK',maxlength:14,required:true,autocomplete:'off','aria-label':'Open company history'});
    const searchForm=el('form',{class:'md-tools'},lookup,el('button',{type:'submit',class:'md-primary'},'Company history'));
    searchForm.onsubmit=e=>{e.preventDefault();openCompany(lookup.value.trim(),true);};
    const dailyBtn=btn('Daily index',()=>{generation++;company=null;lookup.value='';reset();status('');draw();});
    host.replaceChildren(div('md-between',tools(dailyBtn,searchForm),tools(link('EDGAR full text ↗','https://www.sec.gov/edgar/search/',true),link('SEC rulemaking ↗','https://www.sec.gov/rules-regulations',true))),hero,tabs,filters,output);
    function reset(){group=q=form=date=from=to='';}
    function draw(){
      const sourceRows=company?company.filings:daily;
      const forms=[...new Set(sourceRows.filter(r=>!group||r.group===group).map(r=>r.form))].sort();
      if(!forms.includes(form))form='';
      if(company) {
        const {cik,name,tickers,industry,fetchedAt}=company;
        hero.replaceChildren(div('md-between',el('h2',null,name),link('All records at SEC ↗',secURL(cik),true)),
          p([tickers,'CIK '+cik,industry].filter(Boolean).join(' · ')),note('EDGAR submissions',fetchedAt,false,48));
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
