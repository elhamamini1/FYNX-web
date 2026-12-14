// Public, informational ECB observations. No credentials or FYNX calls.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const board = document.querySelector('.fx-board');
  const codes = ['USD','GBP','JPY','CHF','CAD','AUD'];
  const url = 'https://data-api.ecb.europa.eu/service/data/EXR/D.' + codes.join('+') +
    '.EUR.SP00.A?lastNObservations=65&format=csvdata&detail=dataonly';
  const svg = byId('fx-plot'), point = byId('fx-point');
  const formatDay = (date, year=true) => new Date(date+'T00:00:00Z').toLocaleDateString('en-US',
    {month:'short', day:'numeric', year:year?'numeric':undefined, timeZone:'UTC'});
  const price = (code, rate) => Number(rate).toFixed(code==='JPY'?2:Math.max(4,(String(rate).split('.')[1]||'').length));
  const percent = (a,b) => {
    const change = (b/a-1)*100;
    return (change>0?'+':'')+change.toFixed(2)+'%';
  };
  let quote='USD', limit=60, series, rows, response=false, points=[], copyTimer;
  const pairButtons = new Map();
  function validate(data) {
    for (const code of codes) {
      const entries=data[code];
      if (!entries || entries.length<60 || entries.length>65 || entries.some(({date,rate},i)=>
        !/^\d{4}-\d\d-\d\d$/.test(date) || new Date(date).toISOString().slice(0,10)!==date ||
        (i && entries[i-1].date>=date) || !/^\d+(\.\d+)?$/.test(rate) || !(Number(rate)>0 && Number(rate)<1e6))) throw Error('Incomplete daily reference series');
    }
    return data;
  }
  async function load(latest) {
    const request=await fetch(latest?url:'/api/examples/ecb-rates.json?v=20261213-platform-2',
      {signal:AbortSignal.timeout(15000), credentials:'omit', referrerPolicy:'no-referrer'});
    if (!request.ok) throw Error('No observations');
    if(!latest) {
      const {dates,series:stored}=await request.json();
      return validate(Object.fromEntries(codes.map(code=>[code,dates.map((date,i)=>({date,rate:stored[code][i]}))])));
    }
    const data=Object.fromEntries(codes.map(code=>[code,[]]));
    for(const line of (await request.text()).trim().split(/\r?\n/).slice(1)){
      const [key,,code,,,,date,rate]=line.split(',');
      if(!codes.includes(code)||key!=='EXR.D.'+code+'.EUR.SP00.A') throw Error('Unexpected series');
      data[code].push({date,rate});
    }
    return validate(data);
  }
  function inspect(i) {
    if (!points.length) return;
    const {date,rate}=rows[i], {x,y}=points[i];
    point.value=i;
    const value=formatDay(date)+' · '+price(quote,rate);
    point.setAttribute('aria-valuetext',value);
    byId('fx-value').textContent=value;
    byId('fx-marker').setAttribute('transform','translate('+x+' 0)');
    byId('fx-dot').setAttribute('cy',y);
  }
  function plot() {
    const w=svg.clientWidth, h=svg.clientHeight;
    if(!rows||w<135||h<100)return;
    const values=rows.map(r=>Number(r.rate)), low=Math.min(...values), high=Math.max(...values);
    const span=(high-low)||.0001, top=17, bottom=h-28, end=w-61;
    const x=i=>4+(end-4)*i/(rows.length-1), y=n=>bottom-(n-low)*(bottom-top)/span;
    points=values.map((value,i)=>({x:x(i),y:y(value)}));
    const path=points.map(p=>p.x+' '+p.y).join(' L');
    const tags=['<defs><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--green)" stop-opacity=".15"/><stop offset="1" stop-color="var(--green)" stop-opacity=".01"/></linearGradient></defs>'];
    for(let i=0;i<5;i++){
      const line=top+(bottom-top)*i/4;
      tags.push('<path stroke="var(--line)" d="M4 '+line+' H'+end+'"/><text x="'+(w-2)+'" y="'+(line+4)+'" text-anchor="end" fill="var(--muted)">'+(high-i*span/4).toFixed(quote==='JPY'?2:4)+'</text>');
    }
    const ticks=w<400?3:5;
    for(let i=0;i<ticks;i++){
      const k=Math.round((rows.length-1)*i/(ticks-1));
      tags.push('<text x="'+x(k)+'" y="'+(h-6)+'" text-anchor="'+(!i?'start':i===ticks-1?'end':'middle')+'" fill="var(--muted)">'+formatDay(rows[k].date,false)+'</text>');
    }
    tags.push('<path fill="url(#shade)" d="M'+path+' V'+bottom+' H4 Z"/><path fill="none" stroke="var(--green)" stroke-width="2" stroke-linejoin="round" d="M'+path+'"/>',
      '<g id="fx-marker"><path stroke="var(--muted)" stroke-dasharray="3 3" d="M0 4 V'+bottom+'"/><circle id="fx-dot" r="4" fill="var(--green)" stroke="var(--paper)"/></g>');
    svg.innerHTML=tags.join('');
    svg.setAttribute('aria-label','EUR/'+quote+' daily reference rates, '+formatDay(rows[0].date)+' to '+formatDay(rows.at(-1).date));
    inspect(Number(point.value));
  }
  function jsonPreview(){
    const code=byId('fx-json');
    byId('fx-response').setAttribute('aria-pressed',String(response));
    byId('fx-request').setAttribute('aria-pressed',String(!response));
    clearTimeout(copyTimer);
    byId('fx-copy').textContent='Copy';
    code.replaceChildren();
    const lines=JSON.stringify(response?rows.at(-1):{quote,limit},null,2).split('\n');
    lines.forEach((line,i)=>{
      const key=line.indexOf(': ');
      if(key<0)code.append(line);
      else {
        code.append(line.slice(0,key+2));
        const value=document.createElement('span');
        value.textContent=line.slice(key+2);
        code.append(value);
      }
      if(i<lines.length-1)code.append('\n');
    });
  }
  function render() {
    rows=series[quote].slice(-limit);
    for(const [code,button] of pairButtons) {
      const latest=series[code].at(-1), prev=series[code].at(-2);
      button.setAttribute('aria-pressed',String(code===quote));
      button.children[1].textContent=price(code,latest.rate);
      button.children[2].textContent=percent(prev.rate,latest.rate);
      button.children[2].className=Number(latest.rate)<Number(prev.rate)?'down':'up';
    }
    document.querySelectorAll('[data-limit]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.limit)===limit)));
    byId('fx-pair').textContent='EUR/'+quote;
    byId('fx-range').textContent=percent(rows[0].rate, rows.at(-1).rate)+' over '+limit+' observations';
    point.max=rows.length-1;
    point.value=rows.length-1;
    plot();
    jsonPreview();
  }
  for(const code of codes){
    const button=document.createElement('button');
    button.type='button';
    button.innerHTML='<b>EUR/'+code+'</b><span></span><span></span>';
    button.onclick=()=>{quote=code;render();};
    byId('fx-pairs').append(button);
    pairButtons.set(code,button);
  }
  document.querySelectorAll('[data-limit]').forEach(b=>b.onclick=()=>{limit=Number(b.dataset.limit);render();});
  byId('fx-request').onclick=()=>{response=false;jsonPreview();};
  byId('fx-response').onclick=()=>{response=true;jsonPreview();};
  byId('fx-copy').onclick=async e=>{
    const btn=e.currentTarget, value=byId('fx-json').textContent;
    clearTimeout(copyTimer);
    try{await navigator.clipboard.writeText(value);btn.textContent='Copied';}
    catch{
      const range=document.createRange();range.selectNodeContents(byId('fx-json'));
      getSelection().removeAllRanges();getSelection().addRange(range);btn.textContent='Selected';
    }
    copyTimer=setTimeout(()=>{btn.textContent='Copy';},2000);
  };
  byId('fx-csv').onclick=()=>{
    const csv=['date,base,quote,rate',...rows.map(r=>[r.date,'EUR',quote,r.rate].join(','))].join('\r\n');
    const file=document.createElement('a');
    file.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
    file.download='ECB-EUR-'+quote+'-'+rows.at(-1).date+'.csv';
    file.click();setTimeout(()=>URL.revokeObjectURL(file.href),5000);
  };
  point.oninput=()=>inspect(Number(point.value));
  point.onpointermove=e=>{
    if(e.pointerType!=='mouse')return;
    const rect=point.getBoundingClientRect();
    inspect(Math.max(0,Math.min(rows.length-1, Math.round((e.clientX-rect.left)/rect.width*(rows.length-1)))));
  };
  point.onpointerleave=()=>{if(document.activeElement!==point)inspect(rows.length-1);};
  new ResizeObserver(plot).observe(svg.parentElement);
  let fresh=false;
  function display(data,network){
    if(fresh)return;
    series=data;fresh=network;
    board.hidden=false;
    byId('fx-date').textContent=(fresh?'Published':'Historical sample')+' · '+formatDay(data.USD.at(-1).date);
    render();
  }
  Promise.allSettled([load(false).then(data=>display(data,false)),load(true).then(data=>display(data,true))]).then(()=>{
    if(!series){
      byId('fx-date').textContent='Reference rates unavailable';
      byId('fx-note').innerHTML='<a href="/api/markets#reference">Read the API reference →</a>';
    }
  });
})();
