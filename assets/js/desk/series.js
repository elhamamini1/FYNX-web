(() => {
  'use strict';
  const {D,C,el,div,p,btn,link,field,count,get,set,select,search,tools,chipBar,note,csv,table,spark,chart,source,boot,host}=window.FynxDiscovery;
  const ranges=[['1','1Y'],['3','3Y'],['5','5Y'],['10','All']];
  const fmt=(v,u)=>D.num(v,u==='index'?3:2)+(u==='%'?'%':' '+u);
  boot(async()=>{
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
    host.replaceChildren(div('md-econ',picker,main));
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
