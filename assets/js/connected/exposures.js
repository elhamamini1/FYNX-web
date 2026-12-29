// Company intelligence uses the same manager snapshots as Big Investors. Historical
// snapshots contain overlapping shortlists, newer ones also carry matched positions.
import {el,getJSON,num,compact,stamp,finite,ticker,$,row,small,link,button,symbolURL,normalize} from './evidence.js?v=1';

const D=window.FynxDesk;
const usd=v=>finite(v)?'$'+compact(v,2):'—';
const percent=v=>finite(v)?num(v*100,1)+'%':'—';
const source=(url,label)=>el('a',{href:url,target:'_blank',rel:'noopener noreferrer'},label+' ↗');
const download=(symbol,which,rows)=>button('Export '+which+' CSV',()=>D.download(symbol+'-'+which+'.csv',D.csv(rows)));
const sec=(url,cik)=>typeof url==='string' && url.startsWith('https://www.sec.gov/Archives/edgar/data/'+cik+'/') &&
  /\/\d{18}\/[\w.-]+\.html?$/.test(url);
const date=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s));

function position(f,symbol){
  const matches=new Map();
  const records=Array.isArray(f.positions)?f.positions.map(([t,s,v,w,c])=>({t,s,v,w,c})):
    ['top','opened','added','cut'].flatMap(key=>f[key]||[]);
  for (const r of records) if (typeof r?.t==='string' && normalize(r.t)===normalize(symbol) &&
    finite(r.s)&&r.s>0&&finite(r.v)&&r.v>=0&&finite(r.w)&&r.w>=0&&r.w<=100) matches.set([r.s,r.v,r.w,r.c].join('/'),r);
  return matches.size===1?[...matches.values()][0]:null;
}
async function ownership(symbol){
  const data=await D.snapshot('investing-data','investors.json');
  if (!data.funds?.length || data.source!=='SEC Form 13F-HR') throw Error('No reports');
  const found=new Map();
  for (const f of data.funds){
    if(!Number.isSafeInteger(f.id)||!date(f.period)||!date(f.filed)||f.filed<f.period||
      !/^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d{18}\/\d{10}-\d{2}-\d{6}-index\.htm$/.test(f.url))continue;
    const r=position(f,symbol);
    if(r)found.set(f.url,{f,r});
  }
  const rows=[...found.values()].sort((a,b)=>b.f.period.localeCompare(a.f.period)||b.r.v-a.r.v);
  const partial=data.funds.some(f=>!Array.isArray(f.positions));
  const change=({r,f})=>!date(f.before)?'—':r.c===null?'Newly listed':finite(r.c)?(r.c>0?'+':'')+num(r.c,1)+'%':'—';
  return [
    small('SEC 13F-HR · '+data.funds.length+' tracked managers · '+(data.stale?'Last good copy · ':'')+stamp(data.generatedAt)),
    el('p',null,partial?'Matches cover published top positions and selected changes only.':'Matches cover reported stocks with an identified ticker.',
      ' These are delayed quarter-end disclosures. Share changes can reflect splits. Fund weights are percentages of each manager’s reported long equity positions.'),
    ...(rows.length?[
      small('Scroll across for quarterly changes, values and filing links.'),
      D.table('Managers reporting '+symbol,[
        {label:'Manager',cell:({f})=>link('/markets/big-investors#'+f.id,f.name)},
        {label:'Shares',num:true,cell:({r})=>num(r.s,0)},
        {label:'Share change',num:true,cell:change},
        {label:'Quarter end',cell:({f})=>f.period},
        {label:'Value',num:true,cell:({r})=>usd(r.v)},
        {label:'Fund weight',num:true,cell:({r})=>num(r.w,2)+'%'},
        {label:'Filed',cell:({f})=>source(f.url,f.filed+(f.kept?' · retained':''))}
      ],rows),
      download(symbol,'holdings',[['Symbol','Manager','Period','Shares','Prior period','Share change (%)','Reported value (USD)','Fund weight (%)','Filed','SEC'],
        ...rows.map(({r,f})=>[symbol,f.name,f.period,r.s,f.before,f.before?r.c:null,r.v,r.w,f.filed,f.url])])
    ]:[el('p',null,'No matching position in this selection. Other institutions may hold '+symbol+'.')]),
    link('/markets/big-investors','Explore all tracked managers →')];
}
function geography(symbol,d){
  const [latest,prior]=d.years;
  if(!latest)return [el('p',null,'No comparable geographic revenue figures in the supported tags for this year.')];
  const periods=el('div'), picker=el('select',{'aria-label':'Revenue year'},d.years.map(y=>el('option',{value:y.end},'Year to '+y.end)));
  const output=el('div');
  function draw(){
    const y=d.years.find(x=>x.end===picker.value);
    const rows=y.rows.map(r=>{
      const prev=prior&&y===latest?prior.rows.find(x=>x.member===r.member&&x.name===r.name):null;
      return {...r,share:r.value/y.total,delta:prev?(r.value/y.total-prev.value/prior.total)*100:null};
    });
    output.replaceChildren(
      row(el('strong',null,usd(y.total)+' reported revenue'),small(y.end+' · USD')),
      ...rows.map(r=>el('div',{class:'ci-region'},
        source(d.url+(r.anchor?'#'+encodeURIComponent(r.anchor):''),r.name),
        el('meter',{min:0,max:1,value:r.share,'aria-label':r.name+' revenue share'},percent(r.share)),
        el('strong',null,percent(r.share)),el('span',null,usd(r.value)),
        y===latest&&prior?small(finite(r.delta)?(r.delta>0?'+':'')+num(r.delta,1)+' pp':'—'):null)),
      small((y.complete?'The displayed amounts reconcile to reported revenue.':'Coverage can be partial or include overlapping regions. Do not add these rows.')+
        (y===latest&&prior?' Changes are percentage points of revenue versus '+prior.end+'.':'')+
        ' Companies may assign sales by billing address, shipment or customer location. Check the annual filing for the definition.'),
      download(symbol,'revenue',[['Ticker','Period end','Geography','Revenue USD','Reported total USD','Share (%)','Change (pp)','XBRL member','Filing'],
        ...rows.map(r=>[symbol,y.end,r.name,r.value,y.total,r.share*100,r.delta,r.member,d.url])]));
  }
  picker.onchange=draw;periods.append(picker,output);draw();
  return [periods];
}
function relations(symbol,cik,companies){
  const grouped=new Map();
  for(const c of companies){
    if(!sec(c.url,c.cik))continue;
    for (const item of c.links||[]){
      const reverse=item.symbol===symbol;
      if(c.cik!==cik && !reverse)continue;
      const other=reverse?c.ticker:item.symbol, name=reverse?c.ticker:item.partner;
      const role=reverse?(item.role==='Supplier'?'Customer':'Supplier'):item.role;
      const url=c.url+'#:~:text='+encodeURIComponent(item.find);
      const key=[role,other||name,c.cik].join('/');
      if(!grouped.has(key))grouped.set(key,{other,name,role,declared:c.ticker,filed:c.filed,products:[]});
      const products=grouped.get(key).products;
      if(!products.some(p=>p.product===item.product))products.push({product:item.product,url});
    }
  }
  return [...grouped.values()];
}
function relationships(symbol,rows){
  if(!rows.length)return [el('p',null,'No reviewed partner names for this issuer in the current selection. Search original filings below.')];
  const container=el('div'), search=el('input',{type:'search',placeholder:'Partner, product or role','aria-label':'Filter supply chain'});
  function draw(){
    const q=search.value.toLowerCase().trim();
    const filtered=rows.filter(r=>[r.name,r.role,r.other,...r.products.map(p=>p.product)].join(' ').toLowerCase().includes(q));
    container.replaceChildren(...filtered.map(r=>row(el('div',null,
      r.other&&ticker(r.other)?link(symbolURL('/company',r.other)+'#supply',r.name):el('strong',null,r.name),
      small(r.role+' · '+r.declared+' · '+r.filed)),el('div',{class:'ci-products'},r.products.map(p=>source(p.url,p.product))))),
      ...(filtered.length?[download(symbol,'partners',[['Ticker','Role','Partner','Product','Disclosed by','Filed','SEC'],
        ...filtered.flatMap(r=>r.products.map(p=>[symbol,r.role,r.name,p.product,r.declared,r.filed,p.url]))])]:[small('No partner matches this filter.')]));
  }
  search.oninput=draw;draw();
  return [small('Named in selected annual reports. Each product links to the reporting company’s filing. Relationships may have changed.'),search,container];
}
export function mountExposures(symbol,issuer,research){
  const geo=$('geography'), supply=$('partners'), concentration=$('concentration'), managers=$('managers');
  async function loadFunds(){
    managers.replaceChildren(small('Checking manager reports…'));
    try {managers.replaceChildren(...await ownership(symbol));}
    catch {managers.replaceChildren(small('Manager reports unavailable.'),button('Retry ownership',loadFunds),link('/markets/big-investors','Big Investors →'));}
  }
  loadFunds();
  async function load(){
    geo.replaceChildren(small('Checking annual disclosures…'));
    supply.replaceChildren(small('Checking reported partners…'));
    const [snapshot,company]=await Promise.all([getJSON('/assets/data/company-exposures.json',10000).catch(()=>null),issuer().catch(()=>null)]);
    const companies=snapshot?.companies||[];
    const saved=companies.find(c=>company?c.cik===company.cik:c.ticker===symbol);
    const cik=company?.cik||saved?.cik;
    const partnerRows=relations(symbol,cik,companies);
    supply.replaceChildren(...(snapshot?relationships(symbol,partnerRows):[small('Partner records unavailable.'),button('Retry partner records',load)]));
    function display(d,stored){
      if (!sec(d.url,cik)||d.cik!==cik||!date(d.end)||!date(d.filed)||!Array.isArray(d.years)||!Array.isArray(d.concentrations))throw Error('Invalid report');
      const provenance=()=>source(d.url,'SEC '+(d.form||'10-K')+' · filed '+d.filed);
      geo.replaceChildren(row(small(stored?'Saved filing':'Retrieved '+stamp(d.fetchedAt)),provenance()),...geography(symbol,d));
      if(d.concentrations.length){
        concentration.replaceChildren(el('h3',null,'Reported concentration'),
          ...d.concentrations.map(x=>row(x.name,el('strong',null,percent(x.value)+' of '+x.basis.toLowerCase()))),
          small('Year to '+d.end+'. Labels follow the filing. Groups may overlap. Unnamed customers and suppliers are kept anonymous.'),provenance());
      } else concentration.replaceChildren();
    }
    const status=el('p',{role:'status'});
    async function update(){
      status.textContent='Checking the latest annual filing…';refresh.disabled=true;
      try{
        const d=await research({action:'exposure',cik});
        if(saved&&d.filed<saved.filed)throw Error('Older response');
        display(d,false);
        status.textContent='';
      }catch{
        status.textContent=saved?'Latest filing check unavailable. The saved report remains below.':'No supported annual data returned. Retry or open the original filings.';
      }finally{refresh.disabled=false;}
    }
    const refresh=button('Check latest filing',update);
    $('exposure-actions').replaceChildren(...(cik?[refresh,link('/markets/filings?cik='+cik,'All filings →')]:[button('Retry issuer lookup',load)]),status);
    if(saved)display(saved,true);
    else if(cik){
      geo.replaceChildren();
      await update();
    }
    else geo.replaceChildren(small('No matching SEC company. Check the ticker or retry.'));
  }
  load().catch(()=>geo.replaceChildren(small('Could not verify this filing.'),button('Retry disclosures',load)));
}
