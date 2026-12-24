(() => {
  'use strict';
  const {D,C,el,div,p,btn,link,field,count,get,set,select,search,tools,chipBar,note,csv,table,spark,chart,source,boot,host}=window.FynxDiscovery;
  const ranges=[['1','1Y'],['3','3Y'],['5','5Y'],['10','All']];
  const fmt=(v,u)=>D.num(v,u==='index'?3:2)+(u==='%'?'%':' '+u);
  const econ='/markets/economic-data';
  function sources(){
    const bar=tools();
    for(const [id,text] of [['','US releases'],['world','World indicators'],['file','Open FRED CSV']]){
      const a=link(text,econ+(id?'?source='+id:''));
      if(id===get('source'))a.setAttribute('aria-current','page');
      bar.append(a);
    }
    bar.classList.add('md-options');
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
    box.append(p('Checking the World Bank catalogue…'));
    const [license,[,indicators],[,countries]]=await Promise.all([D.getJSON('/assets/config/market-wdi.json'),D.getJSON(wb+'indicator?source=2&format=json&per_page=3000'),D.getJSON(wb+'country?format=json&per_page=500')]);
    const allowed=new Set(license.indicators);
    const list=indicators.filter(s=>allowed.has(s.id)).sort((a,b)=>a.name.localeCompare(b.name));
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
    for(const [code,title] of [['NY.GDP.MKTP.CD','GDP'],['NY.GDP.MKTP.KD.ZG','Growth'],['FP.CPI.TOTL.ZG','Inflation'],['SP.POP.TOTL','Population'],['SL.UEM.TOTL.ZS','Unemployment']]){
      const s=list.find(x=>x.id===code);if(s)menu.append(btn(title,()=>choose(s)));
    }
    const credits=tools(link('World Development Indicators ↗','https://databank.worldbank.org/source/world-development-indicators',true),link('CC BY 4.0 · terms ↗','https://datacatalog.worldbank.org/public-licenses',true));
    box.replaceChildren(menu,results,panel,credits,p('World Bank annual observations. FYNX filters out regional totals and aligns dates without filling gaps. License metadata checked '+license.verified+'.'));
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
          rank.replaceChildren(div('md-between',el('h2',null,count(rows.length)+' reporting economies'),tools(field('Observation year',select(years,year,v=>{year=v;ranking();})),
            btn('Download ranking',()=>csv(s.id+'-'+year,[['Rank','Economy','Code','Year',s.name,'Source'],...rows.map(r=>[r.rank,r.country,r.code,year,r.value,origin])])))),
            table([{key:'rank',num:true,label:'Rank'},{key:'country',label:'Economy',show:r=>btn(r.country,()=>{first=r.code;if(second===first)second='none';plot();graph.scrollIntoView({block:'center'});},'md-ticker md-country')},
              {key:'value',num:true,label:year,show:r=>r.value.toLocaleString('en-US',{maximumSignificantDigits:8})}],rows,'Economy rankings',{size:15}));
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
  boot(async()=>{
    if(get('source')==='world')return world();
    if(get('source')==='file')return openFile();
    const doc=await source('economy'),list=Object.values(doc.series).filter(s=>s.data?.length);
    if(!list.length)throw Error('No series');
    const byId=new Map(list.map(s=>[s.id,s]));
    let first=byId.get(get('series').toUpperCase())||byId.get('UNRATE')||list[0];
    let second=byId.get(get('with').toUpperCase()),mode=get('mode','level'),years=get('years','5'),query='',category='';
    if(!ranges.some(r=>r[0]===years))years='5';
    const chartBox=div('md-graph'),picker=div('md-chooser'),catalog=div('md-catalog'),info=div('md-sources'),data=div('md-data');
    const searchBar=search('Name or FRED code','',v=>{query=v;library();});
    const categoryFilter=select([['','All topics'],...new Set(list.map(s=>s.category))],'',v=>{category=v;library();});
    picker.append(tools(field('Find a series',searchBar),field('Topic',categoryFilter)),catalog);
    const main=div('md-series',chartBox,info,data);
    host.replaceChildren(sources(),div('md-econ',picker,main));
    function library() {
      const hits=list.filter(s=>(!category||s.category===category)&&[s.id,s.name,s.source].join(' ').toLowerCase().includes(query.toLowerCase()));
      catalog.replaceChildren(...hits.map(s=>{
        const [date,value]=s.data.at(-1);
        return btn(div('md-series-row',div('',el('b',null,s.name),el('small',null,s.id+' · '+date)),spark(s.data.slice(-32).map(r=>r[1])),el('strong',null,fmt(value,s.unit))),()=>{
          first=s;second=null;mode='level';render();library();
          if(innerWidth<800)main.scrollIntoView({block:'start'});
        },'',{'aria-pressed':String(first===s)});}));
      if(!hits.length)catalog.append(p('No match in this collection.'),link('Search FRED ↗','https://fred.stlouisfed.org/searchresults/?st='+encodeURIComponent(query),true));
    }
    function provenance(s) {
      const last=s.data.at(-1), prev=s.data.at(-2), warning=Date.now()-Date.parse(last[0])>(s.frequency==='Daily'?7:95)*864e5;
      return div('md-source',el('h3',null,s.name),el('strong',null,fmt(last[1],s.unit)),p(last[0]+' · '+s.frequency+' · Prior '+fmt(prev[1],s.unit)+' on '+prev[0]),
        tools(link(s.source+' ↗',s.url,true),link('FRED · '+s.id+' ↗','https://fred.stlouisfed.org/series/'+s.id,true)),
        note('Retrieved',s.retrieved,s.stale||doc.stale||warning,72));
    }
    function render(){
      if(second===first || second?.frequency!==first.frequency)second=null;
      const items=second?[first,second]:[first], sameUnit=!second||first.unit===second.unit;
      const modes=[['level','Level'],['delta','Period change'],['index','Index = 100']];
      if(first.frequency==='Monthly')modes.push(['year','Year over year %']);
      if(!modes.some(m=>m[0]===mode))mode='level';
      if(!sameUnit && !['year','index'].includes(mode))mode='index';
      const options=list.filter(s=>s!==first && s.frequency===first.frequency).map(s=>[s.id,s.name]);
      const base=items.map(s=>C.transform(s,mode));
      const end=base.map(l=>l.data.at(-1)?.[0]||'').sort()[0];
      let since='';
      if(years!=='10'&&end){const t=new Date(end);t.setUTCFullYear(t.getUTCFullYear()-Number(years));since=t.toISOString().slice(0,10);}
      const lines=C.common(base,mode==='index'?'index':'level',since);
      const unit=mode==='year'?'%':mode==='index'?'index':mode==='delta'&&first.unit==='%'?'pp':first.unit;
      set({series:first.id,with:second?.id,mode,years});
      chartBox.replaceChildren(el('h2',null,items.map(s=>s.name).join(' and ')),
        tools(field('Compare · '+first.frequency,select([['','No second series'],...options],second?.id||'',v=>{second=byId.get(v);render();})),
          field('Show',select(modes.filter(([v])=>sameUnit||['index','year'].includes(v)),mode,v=>{mode=v;render();}))),
        div('md-between',chipBar('Chart range',ranges,years,v=>{years=v;render();}),p((lines[0]?.data.length||0)+' observations · '+unit)),
        chart(lines,unit,first.name+' · '+mode));
      if(!sameUnit)chartBox.append(p('Different units are compared by indexing or percentage change. Only shared observation dates appear.'));
      if(mode==='year')chartBox.append(p('Change from the same month one year earlier. Months without a matching positive base are omitted.'));
      info.replaceChildren(...items.map(provenance));
      data.replaceChildren();
      if(!lines.length)return;
      const rows=lines[0].data.map(([date],i)=>Object.fromEntries([['date',date],...lines.map(l=>[l.id,l.data[i][1]])]));
      const download=()=>csv(first.id+'-'+mode,[['Date',...lines.map(l=>l.id+' '+mode+' '+unit)],...rows.map(r=>[r.date,...lines.map(l=>r[l.id])])]);
      data.append(div('md-between',el('h2',null,'Observations · '+count(rows.length)),btn('Download CSV',download)),
        table([{key:'date',label:'Date'},...lines.map(l=>({key:l.id,label:l.id,num:true,show:r=>fmt(r[l.id],unit)}))],rows.reverse(),'Economic observations',{size:12}));
    }
    render();library();
  });
})();
