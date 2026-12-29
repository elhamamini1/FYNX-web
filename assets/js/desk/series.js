(() => {
  'use strict';
  const {D,C,el,div,p,btn,link,field,count,get,set,select,search,tools,chipBar,note,csv,table,spark,chart,source,boot,host}=window.FynxDiscovery;
  const E=window.FynxEconomics;
  const ranges=[['1','1Y'],['3','3Y'],['5','5Y'],['10','All'],['crisis','2007–10'],['pandemic','2019–21']];
  const view=get('source');
  const storage='fynx-economic-series-v1';
  const fmt=(v,u)=>D.num(v,u==='index'?3:2)+(u==='%'?'%':' '+u);
  const econ='/markets/economic-data';
  function sources(){
    const bar=tools();
    for(const [id,text] of [['','US releases'],['liquidity','Liquidity'],['cycle','Recession monitor'],['saved','My indicators'],['world','World indicators'],['file','Open FRED CSV']]){
      const a=link(text,econ+(id?'?source='+id:''));
      if(id===get('source'))a.setAttribute('aria-current','page');
      bar.append(a);
    }
    bar.classList.add('md-options','eco-nav');
    return bar;
  }
  function explorer(title,body){
    const box=div('md-workbench');
    document.querySelector('.md-title h1').textContent=title;
    document.querySelector('.md-title p').textContent=body;
    host.replaceChildren(sources(),box);
    return box;
  }
  async function world(){
    const box=explorer('World development indicators','Compare economies over time or rank them for the same year. Search World Bank indicators by name or code.');
    const wb='https://api.worldbank.org/v2/',now=new Date().getUTCFullYear();
    const waiting=p('Checking the World Bank catalogue…');
    box.append(tools(link('World map','/world'),link('Policy rates','/tools/interest-rates'),link('Compare economies','/tools/economic-indicators-heatmap')),waiting);
    const [license,[,indicators],[,countries]]=await Promise.all([D.getJSON('/assets/config/market-wdi.json'),D.getJSON(wb+'indicator?source=2&format=json&per_page=3000'),D.getJSON(wb+'country?format=json&per_page=500')]);
    const allowed=new Set(license.indicators);
    const list=indicators.filter(s=>allowed.has(s.id)).sort((a,b)=>a.name.localeCompare(b.name));
    const iso=new Map(countries.map(c=>[c.iso2Code,c.id]));
    const geometry=D.getJSON('/assets/data/world/countries-110m.json').catch(()=>null);
    const places=new Map(countries.filter(c=>c.region?.id&&c.region.id!=='NA').map(c=>[c.id,c.name]));
    let indicator=list.find(s=>s.id===get('indicator'))||list.find(s=>s.id==='NY.GDP.MKTP.CD')||list[0];
    let first=get('country','USA'),second=get('with','CHN'),year=get('year'),generation=0;
    const panel=div('md-series'),menu=div('md-tools'),results=div('md-catalog');
    const input=search('GDP, life expectancy, CO2…','',q=>{
      const words=q.toLowerCase().split(/\s+/);
      const hits=q?list.filter(s=>words.every(word=>(s.name+' '+s.id).toLowerCase().includes(word))):[];
      results.replaceChildren(...hits.slice(0,50).map(s=>btn(s.name+' · '+s.id,()=>choose(s))));
      if(q&&!hits.length)results.append(p('No match in the open catalogue.'));
      if(hits.length>50)results.append(p('Showing 50 of '+count(hits.length)+' results. Refine the keywords.'));
    });
    function choose(s){
      input.value='';results.replaceChildren();indicator=s;year='';load();
    }
    menu.append(field('Search '+count(list.length)+' indicators',input));
    for(const [code,title] of [['NY.GDP.MKTP.CD','GDP'],['NY.GDP.MKTP.KD.ZG','Growth'],['FP.CPI.TOTL.ZG','Inflation'],['SP.POP.TOTL','Population'],['SL.UEM.TOTL.ZS','Unemployment'],['FM.LBL.BMNY.ZG','Broad money growth'],['FS.AST.PRVT.GD.ZS','Private credit'],['GC.DOD.TOTL.GD.ZS','Debt'],['NV.IND.MANF.KD.ZG','Manufacturing']]){
      const s=list.find(x=>x.id===code);if(s)menu.append(btn(title,()=>choose(s)));
    }
    const credits=tools(link('World Development Indicators ↗','https://databank.worldbank.org/source/world-development-indicators',true),link('CC BY 4.0 · terms ↗','https://datacatalog.worldbank.org/public-licenses',true));
    waiting.replaceWith(menu,results,panel,credits,p('World Bank annual observations. FYNX filters out regional totals and aligns dates without filling gaps. License metadata checked '+license.verified+'.'));
    async function load(){
      const s=indicator,id=++generation;
      panel.replaceChildren(el('h2',null,s.name),p('Retrieving observations…'));
      set({indicator:s.id,year});
      try{
        const [meta,raw]=await D.getJSON(wb+'country/all/indicator/'+encodeURIComponent(s.id)+'?format=json&source=2&date=1960:'+now+'&per_page=30000',32000);
        if(id!==generation)return;
        if(!raw||meta.pages>1)throw Error('Incomplete response');
        const data=new Map(),byYear=new Map();
        for(const r of raw){
          const k=r.countryiso3code;
          if(!Number.isFinite(r.value)||!places.has(k)||!/^\d{4}$/.test(r.date))continue;
          if(!data.has(k))data.set(k,[]);
          data.get(k).push([r.date,r.value]);
          if(!byYear.has(r.date))byYear.set(r.date,[]);
          byYear.get(r.date).push({code:k,country:places.get(k),value:r.value});
        }
        const years=[...byYear.keys()].sort().reverse();
        const options=[...data.keys()].map(k=>[k,places.get(k)]).sort((a,b)=>a[1].localeCompare(b[1]));
        const origin='https://data.worldbank.org/indicator/'+encodeURIComponent(s.id);
        panel.replaceChildren(div('md-between',el('h2',null,s.name),link('World Bank · '+s.id+' ↗',origin,true)),
          p('Updated '+meta.lastupdated+' · '+count(data.size)+' economies with observations since 1960'),
          el('details',{class:'md-extend'},el('summary',null,'Definition and source'),p(s.sourceNote||s.name),p(s.sourceOrganization||'World Bank')));
        if(!years.length){panel.append(p('No country observations reported for this series.'));return;}
        if(!data.has(first))first=options[0][0];
        if(!data.has(second)||first===second)second='none';
        if(!byYear.has(year))year=years.find(y=>byYear.get(y).length>=data.size*.5)||years[0];
        const graph=div('md-graph'),rank=div('md-output');
        panel.append(graph,rank);
        function plot(){
          set({country:first,with:second});
          const selected=[first,second].filter(k=>data.has(k));
          const lines=C.common(selected.map(k=>({name:places.get(k),id:k,data:data.get(k)})));
          graph.replaceChildren(tools(field('Economy',select(options,first,v=>{first=v;if(first===second)second='none';plot();})),
            field('Compare with',select([['none','No comparison'],...options.filter(([k])=>k!==first)],second,v=>{second=v;plot();}))),
            chart(lines,'',s.name),p('Annual values · '+(lines[0]?.data.length||0)+' shared years. Values retain the units of the indicator.'));
          if(lines.length)graph.append(btn('Download series',()=>csv(s.id,[['Year',...lines.map(l=>l.name+' · '+s.name),'Source'],...lines[0].data.map(([date],i)=>[date,...lines.map(l=>l.data[i][1]),origin])])));
        }
        function ranking(){
          set({year});
          const rows=byYear.get(year).slice().sort((a,b)=>b.value-a.value).map((r,i)=>({...r,rank:i+1}));
          const map=div('eco-map');
          rank.replaceChildren(div('md-between',el('h2',null,count(rows.length)+' reporting economies'),tools(field('Observation year',select(years,year,v=>{year=v;ranking();})),
            btn('Download ranking',()=>csv(s.id+'-'+year,[['Rank','Economy','Code','Year',s.name,'Source'],...rows.map(r=>[r.rank,r.country,r.code,year,r.value,origin])])))),
            map,table([{key:'rank',num:true,label:'Rank'},{key:'country',label:'Economy',show:r=>btn(r.country,()=>{first=r.code;if(second===first)second='none';plot();graph.scrollIntoView({block:'center'});},'md-ticker md-country')},
              {key:'value',num:true,label:year,show:r=>r.value.toLocaleString('en-US',{maximumSignificantDigits:8})}],rows,'Economy rankings',{size:15}));
          geometry.then(topo=>{
            if(!map.isConnected || !topo || !window.FynxGeo)return;
            drawWorldMap(map,topo,iso,rows,year,s.name,code=>{first=code;if(second===code)second='none';plot();graph.scrollIntoView({block:'center'});});
          });
        }
        plot();ranking();
      }catch{
        if(id===generation)panel.replaceChildren(p('The World Bank did not return a complete series. Choose another indicator or retry.'),btn('Retry',load),link('Source ↗','https://data.worldbank.org/indicator/'+encodeURIComponent(s.id),true));
      }
    }
    await load();
  }
  function openFile(){
    const box=explorer('Open a FRED download','Chart one or more data columns from a FRED CSV. The file stays in this tab. Copy link shares only the empty tool.');
    const file=el('input',{type:'file',accept:'.csv,text/csv'}),output=div('md-output');
    box.append(tools(field('Choose a CSV file',file),link('Browse FRED series ↗','https://fred.stlouisfed.org/',true)),p('On FRED, choose Download → CSV. Use an unmodified file with a date column followed by up to 12 series. Maximum 5 MB.'),output);
    file.onchange=async()=>{
      const selected=file.files?.[0];output.replaceChildren();
      if(!selected)return;
      try{
        if(selected.size>5*1024*1024)throw Error('The selected file is larger than 5 MB.');
        const items=C.parseFred(await selected.text());
        if(selected!==file.files?.[0])return;
        let first='0',second='',mode='level';
        const choices=items.map((s,i)=>[String(i),s.name]);
        function draw(){
          const lines=C.common([items[first],items[second]].filter(Boolean),mode);
          const opts=choices.filter(([k])=>k!==first);
          output.replaceChildren(tools(field('Series',select(choices,first,v=>{first=v;if(first===second)second='';draw();})),
            field('Compare',select([['','No comparison'],...opts],second,v=>{second=v;draw();})),
            field('Display',select([['level','Original values'],['index','Index = 100']],mode,v=>{mode=v;draw();}))),
            div('md-graph',chart(lines,mode==='index'?'index':'','Local observations')),
            p('Only shared numeric dates appear. Verify units in the source file. Indexing needs positive starting values.'));
          if(!lines.length)return;
          const rows=lines[0].data.map(([date],i)=>({date,values:lines.map(l=>l.data[i][1])}));
          output.append(div('md-between',el('h2',null,count(rows.length)+' observations'),btn('Download CSV',()=>csv('local-series',[['Date',...lines.map(l=>l.name+' '+mode)],...rows.map(r=>[r.date,...r.values])]))),
            table([{key:'date',label:'Date'},...lines.map((l,i)=>({label:l.name,num:true,show:r=>String(r.values[i])}))],rows.reverse(),'Local series',{size:15}));
        }
        draw();
      }catch(e){output.replaceChildren(p(e.message,'md-warn'));}
    };
  }
  function drawWorldMap(host,topo,iso,rows,year,name,choose){
    const G=window.FynxGeo, NS='http://www.w3.org/2000/svg';
    const path=G.geoPath(G.geoNaturalEarth1().fitSize([960,470],{type:'Sphere'}));
    const lookup=new Map(rows.map(r=>[r.code,r])),svg=document.createElementNS(NS,'svg');
    svg.setAttribute('viewBox','0 0 960 424');svg.setAttribute('role','img');
    svg.setAttribute('aria-label',name+' in '+year+'. Select any economy from the ranking below.');
    const palette=['#d4e6de','#99c8b5','#53a387','#21775e','#084535'];
    const hint=p('Select a country on the map or in the ranking to chart it.');
    const thresholds=[1,2,3,4].map(i=>rows[Math.floor((rows.length-1)*i/5)].value);
    for(const f of G.feature(topo,topo.objects.countries).features){
      if(f.properties.name==='Antarctica') continue;
      const item=lookup.get(iso.get(f.properties.iso2)),shape=document.createElementNS(NS,'path'),tip=document.createElementNS(NS,'title');
      shape.setAttribute('d',path(f)||'');
      shape.style.fill=item ? palette[thresholds.filter(t=>item.value>=t).length] : 'var(--line)';
      tip.textContent=item ? item.country+' · '+D.compact(item.value,4)+' · '+year : f.properties.name+' · No observation';
      if(item){
        shape.style.cursor='pointer';shape.onclick=()=>choose(item.code);
        shape.onpointerenter=()=>{hint.textContent=tip.textContent;};
      }
      shape.append(tip);svg.append(shape);
    }
    host.replaceChildren(svg,div('eco-key',p('Lower'),...palette.map(color=>el('i',{style:'background:'+color})),p('Higher · five groups by value · gray areas lack data')),hint);
  }

  const monitors={
    '':{ids:['cpi-yoy','gdp-growth','UNRATE','EFFR','DGS10'],main:'UNRATE'},
    liquidity:{title:'Liquidity monitor',subtitle:'Follow US money, central bank balances and commercial lending. Compare broad money and private credit across countries.',
      ids:['m2','fed-assets','reserves','tga','reverse-repo','bank-credit','deposits','credit-growth','credit-spread','EFFR','SOFR'],main:'fed-assets'},
    cycle:{title:'Recession monitor',subtitle:'Track the labor market, yield curve and output through past downturns. These readings have different publication dates and can be revised.',
      ids:['sahm-gap','T10Y2Y','UNRATE','gdp-growth','industrial-production','payrolls','credit-spread','initial-claims','continued-claims','housing-starts','retail-sales','manufacturing','capacity-utilization','credit-growth'],main:'sahm-gap'},
    saved:{title:'My indicators',subtitle:'Save a series to follow it in this browser. FYNX checks for new readings and revisions on opening and every 15 minutes while this page is visible.',main:'UNRATE'}
  };
  const deltaUnit=u=>u==='%'?'pp':u;
  const signed=(v,u)=>(v>0?'+':'')+fmt(v,u);
  const short=(v,u)=>u.toLowerCase()==='index'?D.num(v,2):u==='USD bn'?'$'+D.compact(v*1e9,2):u==='thousand'?D.compact(v*1000,1):u==='claims'?D.compact(v,1):fmt(v,u);
  const period=(s,d)=>s.frequency==='Quarterly'?d.slice(0,4)+' Q'+Math.ceil(+d.slice(5,7)/3):s.frequency==='Monthly'?d.slice(0,7):d;
  const observed=(s)=>period(s,s.data.at(-1)[0]);
  const warning=s=>E.isOld(s)?' · Older data':'';
  const sourceOf=(s,d)=>s.backfill && d<=s.backfill.through ? s.backfill : s;
  function indicatorHint(s){
    const last=s.data.at(-1)[1];
    if(s.id==='sahm-gap')return (last>=.5?'At or above':'Below')+' the 0.50 pp threshold';
    if(s.id==='T10Y2Y')return last<0?'Inverted yield curve':last===0?'Flat yield curve':'10Y yield above 2Y';
    const change=last-s.data.at(-2)[1];
    return signed(change,deltaUnit(s.unit))+' vs prior';
  }
  function revisions(s){
    const list=s.revisions||[],title='Revision history · '+list.length;
    const details=el('details',{class:'eco-revisions'},el('summary',null,title),
      p(s.trackingSince?'Changes observed by FYNX since '+D.stamp(s.trackingSince)+'. Up to 200 latest changes. Detection time can differ from publication.':'Revision tracking begins with the next dated collection.'));
    if(list.length)details.append(table([{key:'date',label:'Period'},{key:'from',label:'Previous',num:true,show:r=>fmt(r.from,s.unit)},
      {key:'to',label:'Revised',num:true,show:r=>fmt(r.to,s.unit)},{key:'seen',label:'Observed',show:r=>D.stamp(r.seen)}],list,'Revisions for '+s.name,{size:5}));
    return details;
  }
  function provenance(s){
    const [date,value]=s.data.at(-1),[prev,prior]=s.data.at(-2);
    const box=div('md-source',el('h3',null,s.name),el('strong',null,fmt(value,s.unit)),
      p(period(s,date)+' · '+s.frequency+' · Prior '+fmt(prior,s.unit)+' in '+period(s,prev)));
    if(s.description)box.append(p(s.description));
    const refs=tools(link(s.source+' ↗',s.url,true));
    if(/^[A-Z0-9]+$/.test(s.id))refs.append(link('FRED · '+s.id+' ↗','https://fred.stlouisfed.org/series/'+s.id,true));
    box.append(refs,note('Retrieved',s.retrieved,E.isOld(s),72));
    if(s.backfill)box.append(link('Earlier history through '+s.backfill.through+' · '+s.backfill.source+' ↗',s.backfill.url,true),
      note('History retrieved',s.backfill.retrieved,s.backfill.stale,72));
    if(E.notice(s))box.append(p(E.notice(s)));
    box.append(revisions(s));return box;
  }
  function research(items,lines,unit,mode){
    const facts=[];
    for(const [i,s] of items.entries()){
      const line=lines[i], [start,a]=line.data[0],[end,b]=line.data.at(-1);
      const first=line.dates.get(start),last=line.dates.get(end);
      const credits=[...new Set([sourceOf(s,first).source,sourceOf(s,last).source])].join(' and ');
      const label={level:'',standard:' (standardized)',index:' (indexed)',year:' (yearly change)',delta:' (period change)'}[mode];
      facts.push(s.name+label+' went from '+fmt(a,unit)+' ('+period(s,first)+') to '+fmt(b,unit)+' ('+period(s,last)+')'+
        ', a change of '+signed(b-a,deltaUnit(unit))+'. '+credits+warning(s)+'.');
      if(s.description)facts.push(s.description);
    }
    const result=el('div',{role:'status'}), box=div('eco-brief',el('h3',null,'Research brief'),
      el('ol',null,facts.map(f=>el('li',null,f))),result);
    const copy=btn('Copy sourced brief',async()=>{
      try{
        await navigator.clipboard.writeText([facts.join('\n'),...items.flatMap(s=>[s,s.backfill].filter(Boolean).map(o=>o.source+' · '+o.url+' · '+o.retrieved)),
          ...new Set(items.map(E.notice).filter(Boolean)),location.href].join('\n'));
        result.textContent='Brief and source links copied.';
      }catch{result.textContent='Copy is unavailable. Select the brief and source links manually.';}
    });
    const actions=tools(copy,link('Economics news','/news/economics'),link('Portfolio stress test','/tools/portfolio-stress-test'),link('Compare US indexes','/markets/compare?symbols=%5EGSPC,%5EIXIC,%5ERUT,%5EDJI'));
    box.append(actions);
    const past=[['2008-12','Dec 2008'],['2009-06','Jun 2009'],['2020-04','Apr 2020']];
    const comparison=items.map(s=>{
      const row={name:s.name};
      for(const [month] of past){
        const values=s.data.filter(([d])=>s.frequency==='Quarterly'?
          d.slice(0,4)===month.slice(0,4)&&Math.ceil(+d.slice(5,7)/3)===Math.ceil(+month.slice(5,7)/3):
          d.startsWith(month));
        row[month]=values.at(-1);
      }
      row.latest=s.data.at(-1);row.item=s;return row;
    });
    if(comparison.some(row=>past.some(([m])=>row[m]))){
      const columns=[{key:'name',label:'Indicator',fixed:true},...[...past,['latest','Latest']].map(([key,label])=>({
        key,label,num:true,fixed:true,show:r=>r[key]?div('',fmt(r[key][1],r.item.unit),el('small',null,period(r.item,r[key][0]))):'—'}))];
      box.append(el('details',null,el('summary',null,'Compare with 2008, 2009 and 2020'),
        p('Original units, including later revisions. Each column uses the last available reading within that month or the corresponding quarterly observation. A dash means no data.'),
        table(columns,comparison,'Historical economic readings')));
    }
    // Restrict model context to direct government releases, with explicit
    // submission. No file contents, saved selections or account data.
    if(items.every(s=>s.url.includes('.gov/') && !E.isOld(s) && !s.backfill?.stale)){
      const prompt=el('input',{type:'text',maxlength:340,placeholder:'What changed over this period?',required:true});
      const submit=el('button',{type:'submit'},'Ask FYNX');
      const form=el('form',{class:'md-tools'},field('Ask about these readings',prompt),submit);
      const response=el('div',{role:'status',class:'eco-answer'});
      form.onsubmit=async e=>{
        e.preventDefault();
        if(!prompt.value.trim() || submit.disabled)return;
        submit.disabled=true;response.textContent='Checking the research service…';
        try{
          const url=location.hostname.endsWith('.vercel.app')?'/fn/assistant.js':'https://fynxfinanceworld.vercel.app/fn/assistant.js';
          const config=await D.getJSON(url,4500);
          if(!config.enabled || !config.research){
            response.textContent='AI answers are off. The numbered observations above are calculated directly from the selected data.';return;
          }
          const r=await fetch(url,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(22000),
            headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'research',question:prompt.value.trim(),context:{facts}})});
          if(!r.ok) throw Error();
          const {text}=await r.json();
          response.textContent=E.cited(text,facts)?'FYNX Assistant · '+text:'The answer could not be matched to the selected figures. Check the numbered brief above.';
        }catch{response.textContent='The research service is unavailable. You can still use the sourced brief.';}
        finally{submit.disabled=false;}
      };
      box.append(el('details',null,el('summary',null,'FYNX Assistant'),p('When AI is enabled, Ask FYNX sends your question and these numbered facts to the research service. Leave out private details.'),form,response));
    }
    return box;
  }
  function monitor(doc){
    const list=E.prepare(doc);
    if(!list.length)throw Error('No verified observations');
    const byId=new Map(list.map(s=>[s.id,s]));
    const lookup=id=>byId.get(id)||byId.get(id.toUpperCase())||byId.get(id.toLowerCase());
    const spec=Object.hasOwn(monitors,view)?monitors[view]:monitors[''];
    if(spec.title){
      document.querySelector('.md-title h1').textContent=spec.title;
      document.querySelector('.md-title p').textContent=spec.subtitle;
    }
    const saved=new Map(Object.entries(D.store.get(storage,{})||{}).filter(([id,s])=>/^[a-z0-9-]{1,50}$/i.test(id)&&s&&typeof s.date==='string'));
    const notices=el('div',{class:'eco-notices',role:'status'});
    const watchlist=()=>view==='saved'?[...saved.keys()]:spec.ids;
    let first=lookup(get('series'))||byId.get(spec.main)||availableFirst();
    function availableFirst(){return watchlist().map(id=>byId.get(id)).find(Boolean)||list[0];}
    if(view==='saved'&&!get('series')&&saved.size)first=availableFirst();
    let second=lookup(get('with')),mode=get('mode','level'),years=get('years','5'),query='',category=spec.title?'focus':'';
    if(!ranges.some(r=>r[0]===years))years='5';
    const strip=div('eco-strip'),lead=div('eco-lead'),noteBar=div('eco-note'),picker=div('md-chooser');
    const chartBox=div('md-graph'),catalog=div('md-catalog'),info=div('md-sources'),data=div('md-data'),brief=div('eco-research');
    const tabs=sources(),searchBar=search('CPI, M2, claims, yields…','',v=>{query=v.toLowerCase();library();});
    const keywords={m2:'M2SL',reserves:'WRESBAL',tga:'WTREGEN','fed-assets':'WALCL',deposits:'DPSACBW027SBOG',
      'federal-debt':'national debt debt to the penny','industrial-production':'INDPRO','sahm-gap':'recession','credit-spread':'risk premium',
      'cpi-yoy':'consumer prices inflation','pce-yoy':'inflation expenditure','mortgage-rate':'housing loans','initial-claims':'unemployment insurance'};
    const filters=[['','All topics'],...new Set(list.map(s=>s.category))];
    if(spec.title)filters.unshift(['focus',view==='saved'?'Saved only':view==='cycle'?'Cycle indicators':'Liquidity indicators']);
    const categoryFilter=select(filters,category,v=>{category=v;library();});
    const found=el('small',{'aria-live':'polite'});
    picker.append(tools(field('Find a series',searchBar),field('Topic',categoryFilter)),found,catalog);
    const main=div('md-series',chartBox,brief,info,data),layout=div('md-econ',picker,main);
    const calendar=div('eco-events');
    const resources=div('eco-links',link('Full calendar','/calendar'),link('Release reminders','/tools/calendar-alerts'),link('Macro Desk','/macro-desk'),
      link('World map','/world'),link('Market valuation','/markets/market-valuation'),link('Economic news','/news/economics'));
    host.replaceChildren(tabs,lead,strip,noteBar,notices,layout,div('eco-end',el('h2',null,'US release calendar'),resources,calendar));
    window.FynxCalendar?.mount(calendar,{compact:true,currencies:['USD'],limit:5});
    const available=()=>watchlist().map(id=>byId.get(id)).filter(Boolean);
    const savedTab=tabs.querySelector('a[href$="=saved"]');
    function sync(){
      if(!D.store.set(storage,Object.fromEntries(saved)))window.FynxDiscovery.status('Browser storage is unavailable. These changes will last only until you leave.');
      render();library();
    }
    function toggle(s){
      if(saved.has(s.id))saved.delete(s.id);else saved.set(s.id,E.observation(s));
      if(view==='saved'&&!saved.size){category='';categoryFilter.value='';}
      sync();
    }
    function choose(s){
      first=s;second=null;mode='level';render();library();
      if(innerWidth<800)main.scrollIntoView({block:'start'});
    }
    function updateLead(){
      const rows=available(), changes=[...saved].filter(([id,s])=>byId.has(id)&&E.updated(byId.get(id),s));
      savedTab.textContent='My indicators'+(saved.size?' ('+saved.size+')':'')+(changes.length?' · '+changes.length+' new':'');
      const label=el('span',{class:'eco-kicker'},view==='cycle'?'US business cycle':view==='liquidity'?'US liquidity':view==='saved'?'Saved in this browser':'US economy');
      lead.replaceChildren(label,note(list.length+' series · snapshot',doc.generatedAt,doc.stale,72));
      strip.replaceChildren(...rows.slice(0,view==='saved'?rows.length:5).map(s=>{
        const [date,val]=s.data.at(-1);
        const active=first===s;
        return btn(div('eco-cell',el('span',null,s.name),
          div('eco-value',el('b',null,short(val,s.unit)),spark(s.data.slice(-36).map(r=>r[1]))),
          el('small',null,period(s,date)+warning(s)+(E.updated(s,saved.get(s.id))?' · New':'')),
          el('small',null,indicatorHint(s))),()=>choose(s),'',{'aria-pressed':String(active)});
      }));
      noteBar.replaceChildren();
      if(view==='liquidity')noteBar.append(p('Weekly balance sheets use Wednesday readings. Fed reverse repos include all counterparties.'),
        tools(link('Global money growth',econ+'?source=world&indicator=FM.LBL.BMNY.ZG'),link('Private credit by country',econ+'?source=world&indicator=FS.AST.PRVT.GD.ZS'),link('Banking indicators','/financial-system/banking-indicators')));
      if(view==='cycle')noteBar.append(p('A negative 10Y–2Y spread signals inversion. A Sahm-style estimate of 0.50 percentage points or more flags labor weakness. Neither establishes a recession.'),
        tools(link('US cycle dates ↗','https://www.nber.org/research/business-cycle-dating',true),link('Financial conditions and sentiment','/markets/market-valuation')));
      if(view==='saved'){
        if(!saved.size)noteBar.append(p('Choose a series below and select Save indicator. Your selections stay on this device.'));
        else noteBar.append(p(changes.length?changes.length+' saved series have a new reading or revision.':'No changes detected since your last review. This page checks every 15 minutes while visible.'));
        if(changes.length)noteBar.append(btn('Mark changes reviewed',()=>{for(const [id] of changes)saved.set(id,E.observation(byId.get(id)));sync();}));
      }
      const missing=watchlist().filter(id=>!byId.has(id));
      if(missing.length)noteBar.append(p('Unavailable in this snapshot · '+missing.join(', '),'md-warn'));

    }
    function library(){
      const hits=list.filter(s=>(!category || (category==='focus'?watchlist().includes(s.id):s.category===category)) &&
        [s.id,s.name,s.category,s.source,s.description,keywords[s.id]].join(' ').toLowerCase().includes(query));
      if(category==='focus')hits.sort((a,b)=>watchlist().indexOf(a.id)-watchlist().indexOf(b.id));
      found.textContent=hits.length+' of '+list.length+' series · latest observations';
      const top=catalog.scrollTop;
      catalog.replaceChildren(...hits.map(s=>{
        const [date,val]=s.data.at(-1);
        return btn(div('md-series-row',div('',el('b',null,(saved.has(s.id)?'★ ':'')+s.name),
          el('small',null,period(s,date)+' · '+s.frequency+warning(s))),spark(s.data.slice(-32).map(r=>r[1])),el('strong',null,short(val,s.unit))),
          ()=>choose(s),'',{'aria-pressed':String(first===s)});
      }));
      catalog.scrollTop=top;
      if(!hits.length)catalog.append(p('No series in this selection.'),btn('Show all topics',()=>{category='';query='';searchBar.value='';categoryFilter.value='';library();}),
        link('Search FRED ↗','https://fred.stlouisfed.org/searchresults/?st='+encodeURIComponent(query),true));
    }
    function render(){
      if(second===first)second=null;
      const items=second?[first,second]:[first],sameUnit=!second || first.unit===second.unit;
      const modes=[['level','Level'],['delta','Period change'],['index','Index = 100'],['standard','Standardized']];
      if(items.every(s=>['Monthly','Quarterly'].includes(s.frequency)))modes.push(['year','Year over year %']);
      if(!modes.some(m=>m[0]===mode))mode='level';
      if(!sameUnit && !['year','index','standard'].includes(mode))mode='index';
      const options=list.filter(s=>s!==first).sort((a,b)=>a.name.localeCompare(b.name)).map(s=>[s.id,s.name+' · '+s.frequency]);
      let aligned=E.align(items,mode,years,C);
      if(!sameUnit && mode==='index' && !aligned.lines.length){
        const standard=E.align(items,'standard',years,C);
        if(standard.lines.length){mode='standard';aligned=standard;}
      }
      const {lines,bucket}=aligned;
      const unit=mode==='standard'?'σ':mode==='year'?'%':mode==='index'?'index':mode==='delta'?deltaUnit(first.unit):first.unit;
      const requested=get('series');
      set({series:first.id,with:second?.id,mode,years});
      updateLead();
      if(requested && !lookup(requested))noteBar.append(p('Requested series unavailable. Showing '+first.name+'.','md-warn'));
      chartBox.replaceChildren(div('md-between',el('h2',null,items.map(s=>s.name).join(' and ')),
          btn(saved.has(first.id)?'★ Saved':'☆ Save indicator',()=>toggle(first),'eco-save',{'aria-pressed':String(saved.has(first.id))})),
        tools(field('Compare with',select([['','No comparison'],...options],second?.id||'',v=>{second=byId.get(v);render();})),
          field('Show',select(modes.filter(([v])=>sameUnit||['index','year','standard'].includes(v)),mode,v=>{mode=v;render();}))),
        div('md-between',chipBar('Chart range',ranges,years,v=>{years=v;render();}),p((lines[0]?.data.length||0)+' observations · '+unit)));
      if(items.some(s=>E.isOld(s)))chartBox.append(p('Older data · '+items.filter(s=>E.isOld(s)).map(s=>s.name+' through '+observed(s)).join(', '),'md-warn'));
      if(bucket)chartBox.append(p('Last reported value in each shared '+bucket+'. Chart dates label periods. The CSV includes each actual observation date.'));
      if(mode==='standard')chartBox.append(p('Each line shows standard deviations (σ) from its own mean on the displayed dates. This works with negative starting values. A constant series cannot be standardized.'));
      if(mode==='year')chartBox.append(p('Change from the same period one year earlier. A missing or nonpositive base is omitted.'));
      if(mode==='index')chartBox.append(p('Each series begins at 100. The first shared value must be positive.'));
      chartBox.append(chart(lines,unit,first.name+' · '+mode));
      info.replaceChildren(...items.map(provenance));
      data.replaceChildren();brief.replaceChildren();
      if(!lines.length)return;
      brief.append(research(items,lines,unit,mode));
      const rows=lines[0].data.map(([date],i)=>Object.fromEntries([['date',date],...lines.map(l=>[l.id,l.data[i][1]])]));
      const name=items.map(s=>s.id).join('-')+'-'+mode;
      const download=()=>{const {observations}=E.exportData(items,lines,unit,mode,bucket);csv(name,[Object.keys(observations[0]),...observations.map(Object.values)]);};
      const json=()=>D.download('fynx-'+name+'.json',JSON.stringify(E.exportData(items,lines,unit,mode,bucket)),'application/json');
      data.append(div('md-between',el('h2',null,'Observations · '+count(rows.length)),tools(btn('Download CSV',download),btn('Download JSON',json))),
        table([{key:'date',label:bucket?'Period':'Date'},...lines.map(l=>({key:l.id,label:l.id,num:true,show:r=>fmt(r[l.id],unit)}))],rows.reverse(),'Economic observations',{size:12}),
        el('details',{class:'md-extend'},el('summary',null,'Excel and developer access'),
          p('CSV and JSON contain the plotted data, source credits and retrieval times. Use the Power Query template to refresh US agency series in Excel. Edit the series IDs in the first lines, then paste into the Advanced Editor of a blank query.'),
          p('Selected IDs · '+items.map(s=>s.id).join(', ')+(items.some(s=>s.url.includes('newyorkfed.org/'))?' · New York Fed rates are excluded from the Power Query template.':'')),
          tools(link('Power Query template ↗','/assets/data/macro/economics-power-query.txt',true),link('FYNX API','https://www.fynxfinanceworld.com/api/docs',true))));
    }
    if(view==='saved'&&!saved.size){category='';categoryFilter.value='';}
    const disclaimer=el('details',{class:'md-extend'},el('summary',null,'Data credits and retrieval times'));
    const labor=list.filter(s=>s.url.includes('bls.gov/'));
    if(labor.length)disclaimer.append(p(E.notice(labor[0])),p('BLS data retrieved · '+[...new Set(labor.map(s=>D.stamp(s.retrieved)))].join(', ')));
    for(const s of list.filter(s=>s.url.includes('newyorkfed.org/')))disclaimer.append(p(E.notice(s)));
    disclaimer.append(link('New York Fed terms ↗','https://www.newyorkfed.org/privacy/termsofuse',true));
    picker.append(disclaimer);
    // Visibility-aware checks use the same public file. Saved IDs never leave this device.
    let lastCheck=Date.now(),checking=false;
    async function checkUpdates(){
      if(document.hidden || !saved.size || checking || Date.now()-lastCheck<15*60*1000)return;
      lastCheck=Date.now();checking=true;
      try{
        const incoming=await source('economy');
        if(Date.parse(incoming.generatedAt)<=Date.parse(doc.generatedAt))return;
        const updates=E.prepare(incoming).filter(s=>saved.has(s.id)&&E.updated(s,saved.get(s.id)));
        if(updates.length)notices.replaceChildren(p('New readings or revisions · '+updates.map(s=>s.name).join(', ')),btn('Load updates',()=>location.reload()));
      }catch{notices.replaceChildren(p('Could not check for updates. Showing the previously loaded snapshot.','md-warn'));}
      finally{checking=false;}
    }
    setInterval(checkUpdates,15*60*1000);
    document.addEventListener('visibilitychange',checkUpdates);
    render();library();
  }
  boot(async()=>{
    host.replaceChildren(sources(),p('Loading published observations…'));
    try{
      if(view==='world')return await world();
      if(view==='file')return openFile();
      monitor(await source('economy'));
    }catch(error){
      console.warn('Economic source unavailable',error.message);
      host.replaceChildren(sources(),div('md-workbench',el('h2',null,'Data unavailable'),
        p('This source could not be loaded. Retry or choose a different data source.'),tools(btn('Try again',()=>location.reload()),link('World map','/world'),link('Economic calendar','/calendar'))));
    }
  });
})();
