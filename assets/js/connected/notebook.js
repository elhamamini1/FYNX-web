import {el, $, button, link, row, small, today, finite, ticker, money, pct, stamp, normalize, market, news,
  stories, symbolURL, usable, age} from './evidence.js?v=1';

const positions=new Map();
const limit=10;
const fields={
  units:['Shares',0.000001,1e8],basis:['My price (USD)',0.000001,1e8],
  sensitivity:['Return per +100 bp (%)',-100,100], threshold:['Alert price (USD)',0.000001,1e8],
  move:['Minimum absolute day move (%)',0,10000], target:['Forecast price (USD)',0.000001,1e8]
};
const textFields={thesis:'Investment thesis and evidence',counter:'Counterargument or reviewer feedback',relation:'Supplier or customer and supporting filing'};
const problem=message=>{throw Error(message);};
const value=input=>input.value===''?null:input.valueAsNumber;
function validate(raw,review=false){
  if(!raw||typeof raw.symbol!=='string'||!ticker(raw.symbol))problem('Enter a valid US ticker.');
  const p={symbol:normalize(raw.symbol)};
  for(const [key,[label,min,max]] of Object.entries(fields)){
    const n=review&&key!=='target'?null:raw[key]??null;
    if(n!==null&&(!finite(n)||n<min||n>max))problem('Check '+label+' for '+p.symbol+'.');
    p[key]=n;
  }
  for(const key of Object.keys(textFields)){
    const text=raw[key]??'';
    if(typeof text!=='string'||text.length>1500)problem('Invalid research note.');
    p[key]=text;
  }
  p.due=raw.due??'';
  if(p.due!==''&&(typeof p.due!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(p.due)||!finite(Date.parse(p.due))||
    new Date(p.due).toISOString().slice(0,10)!==p.due))problem('Invalid review date.');
  p.direction=raw.direction==='below'?'below':'above';
  return p;
}
function add(list) {
  const seen=new Set(positions.keys());
  for(const p of list){
    if(seen.has(p.symbol))problem(p.symbol+' already exists. No positions added.');
    seen.add(p.symbol);
  }
  if(!list.length||seen.size>limit)problem('Use 1 to 10 unique US tickers.');
  list.forEach(p=>{positions.set(p.symbol,p);render(p);});
  $('notice').textContent='Added '+list.map(p=>p.symbol).join(', ')+'.';
  refresh();
}
function calculate(){
  const rate=$('rate').checkValidity()?value($('rate')):null;
  let sum=0,delta=0,covered=0;
  for(const p of positions.values()){
    const price=p.basis??p.quote?.price;
    const change=rate!==null&&finite(p.sensitivity)?rate*p.sensitivity/100:null;
    const total=price>0&&p.units>0?price*p.units:null;
    const valid=total!==null&&finite(change)&&change>=-100;
    const impact=valid?total*change/100:null;
    p.result.textContent=(total===null?'Value unavailable':money(total)+' at '+(p.basis?'your price':'the displayed quote'))+
      (valid?' · Scenario '+money(impact)+' ('+pct(change)+')':change!==null&&change< -100?' · Loss exceeds 100%. Adjust the scenario.':' · Scenario incomplete');
    if(valid){sum+=total;delta+=impact;covered++;}
    const q=p.quote;
    let alert='Set a price and a minimum move to check both conditions on refresh.';
    if(p.threshold!=null&&p.move!=null){
      alert='No recent quote for this check.';
      if(q&&age(q)==='Delayed'&&finite(q.changePercent)){
        const match=(p.direction==='below'?q.price<=p.threshold:q.price>=p.threshold)&&Math.abs(q.changePercent)>=p.move;
        alert=match?'Both conditions met on the displayed quote.':'Conditions not both met on the displayed quote.';
      }
    }
    p.alert.textContent=alert;
    p.review.textContent=p.target&&p.due ? (today()<p.due?'Review on '+p.due:
      q&&q.asOf.slice(0,10)>=p.due?'Review due · latest quote vs target '+pct((q.price/p.target-1)*100)+' as of '+stamp(q.asOf)+'. This compares the latest observation, not the closing price on the due date.':'Review due · awaiting a quote on or after '+p.due+'.'):'Add a dated target to track your forecast.';
  }
  $('scenario').textContent=!positions.size?'Add a position above.':rate===null?'Choose a whole number from −500 to 500.':
    covered!==positions.size?covered+' of '+positions.size+' positions ready. Enter shares, a price and a valid return for every position.':
    money(sum)+' → '+money(sum+delta)+' · '+money(delta)+' ('+pct(delta/sum*100)+') across '+covered+' positions.';
}
function numeric(p,key){
  const [label,min,max]=fields[key];
  const input=el('input',{type:'number',min,max,step:'any',value:p[key]??'',oninput:()=>{
    p[key]=input.validity.valid?value(input):null;
    calculate();
  }});
  return el('label',{class:'ci-wide'},label,input);
}
function render(p){
  const box=el('section'), symbol=p.symbol;
  p.result=el('p'); p.alert=el('p'); p.review=el('p'); p.summary=el('p'); p.stories=el('div');
  const notes=Object.entries(textFields).map(([key,label])=>{
    const field=el('textarea',{rows:2,maxlength:1500,oninput:()=>{p[key]=field.value;}});
    field.value=p[key]; return el('label',null,label,field);
  });
  const direction=el('select',{onchange:()=>{p.direction=direction.value;calculate();}},
    el('option',{value:'above'},'At or above'),el('option',{value:'below'},'At or below'));
  direction.value=p.direction;
  const due=el('input',{type:'date',value:p.due,oninput:()=>{p.due=due.value;calculate();}});
  const remove=button('Remove '+symbol,()=>{
    if(Object.keys(textFields).some(k=>p[k])&&!confirm('Remove '+symbol+' including the written notes?'))return;
    positions.delete(symbol);box.remove();calculate();$('notice').textContent=symbol+' removed.';
  });
  remove.className='ci-quiet';
  box.append(el('div',{class:'ci-bar'},el('h2',null,link(symbolURL('/company',symbol),symbol+' ↗')),remove),
    p.summary,el('div',{class:'ci-row'},['units','basis','sensitivity'].map(k=>numeric(p,k))),p.result,
    el('details',null,el('summary',null,'Thesis, evidence and forecast'),notes,
      row(numeric(p,'target'),el('label',null,'Review date (UTC)',due)),p.review),
    el('details',null,el('summary',null,'Two-condition alert'),
      small('Checked in this tab on refresh using delayed market data, never your manual price. Background alerts are separate.'),
      row(el('label',null,'Price rule',direction),numeric(p,'threshold'),numeric(p,'move')),p.alert),
    p.stories);
  $('positions').append(box);
}
let generation=0;
async function refresh(){
  $('archive').replaceChildren();
  const token=++generation, list=[...positions.values()], queue=list.slice();
  if(!list.length){$('notice').textContent='Add a ticker to refresh your brief.';return;}
  const current=p=>token===generation&&positions.get(p.symbol)===p;
  for(const p of list){p.quote=null;p.summary.textContent='Checking delayed price…';p.stories.textContent='Checking headlines…';}
  calculate();
  market({op:'quotes',symbols:list.map(p=>p.symbol).join(',')}).catch(()=>null).then(data=>{
    for(const p of list){
      if(!current(p))continue;
      const q=data?.quotes?.[p.symbol];
      if(usable(q,p.symbol)&&q.currency==='USD')p.quote=q;
      p.summary.textContent=p.quote?money(q.price)+' · '+pct(q.changePercent)+' vs prior close · Yahoo Finance · '+age(q)+' · '+stamp(q.asOf):
        'USD quote unavailable. Enter a price for the scenario.';
    }
    if(token===generation)$('archive').replaceChildren();
    calculate();
  });
  // Bound concurrency on the public briefing service.
  async function worker(){
    while(queue.length&&token===generation){
      const p=queue.shift();
      const items=await news(p.symbol).catch(()=>null);
      if(current(p))p.stories.replaceChildren(items?stories(items,2):'Headlines unavailable. ',link('/news/search?q='+p.symbol,'Search reporting →'));
    }
  }
  await Promise.all([worker(),worker()]);
}
$('add-position').onsubmit=e=>{
  e.preventDefault();
  try{
    add([validate({symbol:$('symbol').value.trim().toUpperCase(),units:value($('units')),basis:value($('basis'))})]);
    $('symbol').value='';$('basis').value='';$('units').value='1';
  }catch(error){$('notice').textContent=error.message;}
};
$('refresh').onclick=refresh;
$('rate').oninput=calculate;
$('import-portfolio').onclick=async()=>{
  try{
    const account=window.FynxAccountSync;
    if(!account)problem('Account connection unavailable. Enter shares manually.');
    await account.connected;
    if(account.sync.uid&&!account.sync.ready)problem('Wait for your account to finish syncing.');
    if(account.sync.uid)await activeAccount();
    const holdings=account.sync.uid?account.accountData('portfolios','manual-default')?.holdings:
      JSON.parse(localStorage.getItem('fynx.research.v1.guest')||'{}').holdings;
    if(!holdings?.length)problem('No Research Desk positions found.');
    const totals=new Map();
    for(const {symbol,units} of holdings){
      if(!finite(units)||units<=0)problem('Only positive share positions can be imported.');
      totals.set(symbol,(totals.get(symbol)||0)+units);
    }
    add([...totals].map(([symbol,units])=>validate({symbol,units})));
  }catch(error){$('notice').textContent=error.message;}
};
function save(review){
  try{
    if(!positions.size)problem('Add a position first.');
    if(document.querySelector('#positions :invalid')||!$('rate').checkValidity())problem('Correct invalid fields before downloading.');
    const items=[...positions.values()].map(p=>{
      const {symbol,thesis,counter,relation,target,due}=p;
      return review?{symbol,thesis,counter,relation,target,due}:validate(p);
    });
    const file={format:'fynx-notebook-1',review,created:new Date().toISOString(),items};
    if(!review)file.rate=value($('rate'));
    window.FynxDesk.download('fynx-'+(review?'review':'notebook')+'-'+today()+'.json',JSON.stringify(file,null,2),'application/json');
    $('file-status').textContent='Download requested. Keep your file private.';
  }catch(error){$('file-status').textContent=error.message;}
}
$('save-file').onclick=()=>save(false);
$('share-file').onclick=()=>save(true);
$('open-file').onchange=async event=>{
  const input=event.target,file=input.files[0];
  if(!file)return;
  try{
    if(file.size>300000)problem('File exceeds 300 KB.');
    const d=JSON.parse(await file.text());
    if(d?.format!=='fynx-notebook-1'||typeof d.review!=='boolean'||!Array.isArray(d.items)||d.items.length>limit)problem('Invalid notebook format.');
    const empty=!positions.size;
    add(d.items.map(p=>validate(p,d.review)));
    if(empty&&!d.review&&Number.isInteger(d.rate)&&Math.abs(d.rate)<=500)$('rate').value=d.rate;
    calculate();$('file-status').textContent='Imported '+d.items.length+' positions. Confirm the assumptions and sources before using them.';
  }catch(error){$('file-status').textContent=error instanceof SyntaxError?'Invalid JSON file.':error.message;}
  finally{input.value='';}
};
const requested=new URLSearchParams(location.search).get('symbol')?.toUpperCase();
if(requested&&ticker(requested))$('symbol').value=requested;
calculate();

// Forecast snapshots use ordinary, editable research notes, not private portfolio quantities.
let observing=false;
async function activeAccount(){
  const api=window.FynxAccountSync;
  if(!api)problem('Account connection unavailable. You can still use local files.');
  await api.connected;
  if(!api.sync.uid||!api.sync.ready)problem('Sign in and wait for workspace sync to finish.');
  if(!observing){
    observing=true;
    const uid=api.sync.uid;
    const stop=api.subscribe(s=>{
      if(s.uid===uid)return;
      ++generation;
      positions.clear();
      $('positions').replaceChildren();
      $('archive').replaceChildren();
      $('file-status').textContent='';
      $('add-position').reset();
      $('notice').textContent='Account changed. The briefing has been cleared.';
      calculate();observing=false;stop();
    });
  }
  return api;
}
function showArchive(api){
  const notes=api.sync.records('researchNotes').filter(r=>r.id.startsWith('forecast-')&&r.data?.forecast?.version===1);
  const entries=[];
  for(const {data} of notes.sort((a,b)=>b.updatedAt-a.updatedAt)){
    const f=data.forecast;
    if(typeof f.symbol!=='string'||!ticker(f.symbol)||!finite(f.target)||f.target<=0||
      typeof f.due!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(f.due))continue;
    const q=positions.get(f.symbol)?.quote;
    const review=q&&Date.parse(q.asOf)>=Date.parse(f.due)?
      'Latest observation '+money(q.price)+' · '+pct((q.price/f.target-1)*100)+' vs target on review · '+stamp(q.asOf):
      today()<f.due?'Review pending.':'Refresh this symbol in your briefing to compare a quote on or after the due date.';
    entries.push(el('details',null,el('summary',null,f.symbol+' · '+money(f.target)+' by '+f.due),
      small('Recorded '+stamp(f.created)),el('p',null,review),
      ...[data.evidence,data.counterEvidence,data.question].filter(s=>typeof s==='string'&&s).map(s=>el('p',null,s)),
      link(symbolURL('/company',f.symbol),'Open company research →')));
  }
  $('archive').replaceChildren(...(entries.length?entries:['No dated forecast notes found.']));
}
$('archive-read').onclick=async()=>{
  try{showArchive(await activeAccount());}
  catch(error){$('archive').textContent=error.message;}
};
$('archive-save').onclick=async event=>{
  const control=event.currentTarget;
  control.disabled=true;
  try{
    const api=await activeAccount(), uid=api.sync.uid, created=new Date().toISOString();
    const changes=[];
    for(const {symbol,target,due,thesis,counter,relation} of positions.values()){
      if(!target||!due||due<=today())continue;
      changes.push({domain:'researchNotes',id:'forecast-'+crypto.randomUUID(),data:{
        market:symbol,title:symbol+' forecast · '+money(target)+' by '+due,
        evidence:thesis,counterEvidence:counter,question:relation,nextCheck:'Review on '+due+' (UTC)',
        forecast:{version:1,symbol,target,due,created}
      }});
    }
    if(!changes.length)problem('Enter a target and a future review date for at least one position.');
    await api.saveMany(changes);
    if(uid!==api.sync.uid)return;
    showArchive(api);
    $('archive-status').textContent=api.sync.pending?.length?'Notes pending sync. Check My workspace.':
      'Added '+changes.length+' forecast notes. Tickers without future targets were skipped.';
  }catch(error){$('archive-status').textContent=error.message;}
  finally{control.disabled=false;}
};
