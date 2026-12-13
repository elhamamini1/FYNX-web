/* Interactive sections use only public reporting, provider scores and reader inputs. */
(function(){
  'use strict';
  const host=document.querySelector('[data-world-feature]');
  if(!host)return;
  const node=(tag,text,cls='')=>{const n=document.createElement(tag);if(text)n.textContent=text;n.className=cls;return n;};
  const button=(text,fn)=>{const n=node('button',text);n.type='button';n.onclick=fn;return n;};
  const link=(label,href)=>{const a=node('a',label);a.href=href;return a;};
  function selectGroup(labels,draw){
    const bar=node('div','','world-select');
    labels.forEach((title,index)=>bar.append(button(title,()=>{
      for(const [i,b] of [...bar.children].entries())b.setAttribute('aria-pressed',String(i===index));
      draw(index);
    })));
    bar.firstChild.setAttribute('aria-pressed','true');
    return bar;
  }
  const clock=t=>new Date(t).toLocaleString([], {dateStyle:'medium',timeStyle:'short'});
  function scores(){
    let matches,view=0,serial=0,league='bl1';
    const leagueSelect=node('select');
    leagueSelect.setAttribute('aria-label','League');
    for(const [slug,name] of [['bl1','Bundesliga'],['bl2','2. Bundesliga'],['bl3','3. Liga']])leagueSelect.add(new Option(name,slug));
    const heading=node('div','','world-heading');
    heading.append(node('h2','Match centre'),leagueSelect);
    const body=node('div','','scoreboard'), status=node('p','','world-note');
    status.setAttribute('role','status');
    const credit=node('div','','world-note');
    credit.append(link('OpenLigaDB','https://www.openligadb.de/'),' · ',link('ODbL','https://opendatacommons.org/licenses/odbl/1-0/'),' · Community updates may be delayed. Times shown locally.');
    function paint(){
      if(!matches)return;
      body.replaceChildren();
      const {games,table,competition,asOf}=matches;
      status.textContent=competition+' · Checked '+clock(asOf);
      const tableEl=node('table'),columns=view===3?['Team','P','W','D','L','GD','Pts']:['Kickoff','Home','Score','Away','Status'];
      const header=tableEl.createTHead().insertRow();
      columns.forEach(t=>header.append(node('th',t)));
      const data=tableEl.createTBody();
      const now=Date.now();
      const live=games.filter(g=>!g.finished&&g.date<=now&&now-g.date<3*3600000);
      const next=games.filter(g=>g.date>now&&!g.finished);
      const past=games.filter(g=>g.finished).reverse();
      const rows=view===3?table:(view===0?[...live,...past.slice(0,3),...next.slice(0,3)]:view===1?next.slice(0,18):past.slice(0,18))
        .map(g=>[clock(g.date),g.home,g.score?g.score.join(' – '):'—',g.away,g.finished?'Final':g.date>now?'Upcoming':g.score?'In progress':'Awaiting update']);
      for(const row of rows){
        const tr=data.insertRow();
        for(const value of row)tr.insertCell().textContent=value??'—';
      }
      body.append(rows.length?tableEl:node('p','The provider has no confirmed records for this view.'));
    }
    async function check(){
      const run=++serial;
      if(!matches)status.textContent='Checking fixtures…';
      try{
        const result=await window.FynxCoverage.load({kind:'football',league});
        if(run!==serial)return;
        matches=result;paint();
      }catch{
        if(run!==serial)return;
        status.textContent=matches?'Updates unavailable. Last checked '+clock(matches.asOf):'Scores currently unavailable. News remains available below.';
        status.append(button('Retry',check));
      }
    }
    leagueSelect.onchange=()=>{league=leagueSelect.value;matches=null;body.replaceChildren();check();};
    host.append(heading,selectGroup(['Scores','Fixtures','Results','Standings'],i=>{view=i;paint();}),status,body,credit);
    check();
    setInterval(()=>{if(!document.hidden)check();},60000);
  }
  function property(){
    const tools=node('details','','world-tools');tools.id='calculators';
    tools.open=location.hash==='#calculators';
    const defs={
      price:'Purchase price',down:'Down payment',apr:'Fixed annual interest (%)',years:'Loan term (years)',
      income:'Gross monthly income',debt:'Other monthly debt',ratio:'Maximum debt to income (%)',
      costs:'Monthly ownership costs excluding loan',rent:'Monthly rent',setup:'Purchase and sale costs combined',
      horizon:'Years before sale',sale:'Expected sale price',expenses:'Annual operating expenses',capital:'Initial cash invested',
      flow:'Net cash flow over holding period',net:'Sale proceeds after debt and costs'
    };
    const names=['Mortgage','Affordability','Rent versus buy','Rental yield','Investment return'];
    const fields=['price down apr years','income debt ratio costs down apr years','price down apr years costs rent setup horizon sale','price rent expenses','capital flow net'];
    const notes=['Principal and interest only. Taxes, insurance and fees are excluded.',
      'Uses your monthly debt ceiling after other debts and ownership costs. This estimate does not determine loan eligibility.',
      'Compares constant rent with ownership costs, interest, transaction costs and the change in home value. Excludes taxes on sale, inflation and returns on savings.',
      'Gross yield uses annual rent. Net yield deducts annual expenses before financing and taxes.',
      'Cumulative cash return on the amount invested. Enter losses as negative cash flow. This return is not annualized.'];
    const form=node('form','','world-form'), answer=node('output'), note=node('p','','world-note');
    const format=n=>n.toLocaleString(undefined,{maximumFractionDigits:2});
    const money=n=>n.toLocaleString(undefined,{style:'currency',currency:'USD'});
    function draw(index){
      form.replaceChildren();answer.textContent='';note.textContent=notes[index];
      for(const f of fields[index].split(' ')){
        const label=node('label',defs[f]),input=node('input');
        input.name=f;input.type='number';input.step=['years','horizon'].includes(f)?'1':'any';
        input.inputMode=input.step==='1'?'numeric':'decimal';input.required=true;
        if(!['flow','net'].includes(f))input.min=['years','horizon','price','capital'].includes(f)?'1':'0';
        if(f==='ratio')input.max='100';
        label.append(input);form.append(label);
      }
      form.append(node('button','Calculate'));
      form.oninput=()=>{answer.textContent='';};
      form.onsubmit=event=>{
        event.preventDefault();
        const v=Object.fromEntries([...new FormData(form)].map(([k,n])=>[k,Number(n)]));
        const rate=v.apr/1200,months=v.years*12,principal=v.price-v.down;
        const factor=n=>rate?-Math.expm1(-n*Math.log1p(rate))/rate:n;
        const payment=principal/factor(months);
        if(principal<0){answer.textContent='Down payment exceeds the price.';return;}
        let result;
        if(index===0)result='Monthly payment '+money(payment)+' · Total interest '+money(payment*months-principal);
        if(index===1){
          const budget=v.income*v.ratio/100-v.debt-v.costs;
          result=budget<0?'Monthly costs exceed your debt ceiling.':'Estimated maximum price '+money(v.down+budget*factor(months))+' · Monthly loan budget '+money(budget);
        }
        if(index===2){
          const length=v.horizon*12, paid=Math.min(length,months),balance=payment*factor(months-paid);
          const own=v.down+paid*payment+balance+length*v.costs+v.setup-v.sale,rent=length*v.rent;
          result='Rent '+money(rent)+' · Buy '+money(own)+' · Difference (buy minus rent) '+money(own-rent);
        }
        if(index===3) result='Gross yield '+format(1200*v.rent/v.price)+'% · Net yield '+format(100*(12*v.rent-v.expenses)/v.price)+'%';
        if(index===4)result='Net gain '+money(v.net+v.flow-v.capital)+' · Return '+format(100*(v.net+v.flow-v.capital)/v.capital)+'%';
        answer.textContent=/NaN|∞/.test(result)?'Check the size of the inputs.':result;
      };
    }
    tools.append(node('summary','Property calculators · USD'),selectGroup(names,draw),form,answer,note);draw(0);
    const data=node('div','','world-resources');data.id='housing-data';
    data.append(link('Mortgage rate history · Freddie Mac via FRED ↗','https://fred.stlouisfed.org/series/MORTGAGE30US'),
      link('US house price trends · FHFA via FRED ↗','https://fred.stlouisfed.org/series/USSTHPI'));
    const open=()=>{if(location.hash==='#calculators')tools.open=true;};
    window.addEventListener('hashchange',open);
    host.append(tools,data);
  }
  function newsletter(){
    const form=node('form','','world-subscribe'),info=node('p','','world-note'),out=node('div','','world-briefs');
    const key='fynx-newsletters-v1';
    let saved=[];
    try{saved=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(saved))saved=[];}catch{}
    const desks=Object.values(window.FynxSections.desks);
    for(const desk of desks.filter(e=>['world','finance','politics','technology','economics','sports','real-estate','health','science','climate','culture','personal-finance'].includes(e.slug))){
      const label=node('label',desk.label),input=node('input');
      input.type='checkbox';input.name='desk';input.value=desk.slug;input.checked=saved.includes(desk.slug);
      label.prepend(input);form.append(label);
    }
    let run=0;
    async function show(){
      const token=++run;out.replaceChildren();
      const chosen=desks.filter(d=>saved.includes(d.slug));
      if(!chosen.length)return;
      const seen=new Set();
      for(const desk of chosen){
        const box=node('section'),heading=node('h2'),links=node('div');
        heading.append(link(desk.label,desk.path));box.append(heading,links);out.append(box);
        links.textContent='Checking sources…';
        try{
          const {items}=await window.FynxCoverage.archive(desk.slug,window.FynxEdition?.get()||'us').first();
          if(run!==token)return;
          links.replaceChildren();
          for(const i of items.filter(i=>!seen.has(i.title)).slice(0,3)){
            seen.add(i.title);
            const a=link(i.title,window.FynxCoverage.href(i));a.append(node('small',i.source+' · '+clock(i.publishedAt)));links.append(a);
          }
          if(!links.children.length)links.textContent='No matching reports available.';
        }catch{
          if(run!==token)return;
          links.textContent='Reporting unavailable. Open the section to try again.';
        }
      }
    }
    const clear=button('Clear selection',()=>{ for(const input of form.querySelectorAll('input'))input.checked=false;form.requestSubmit();});
    form.append(node('button','Save briefing'),clear);
    form.onsubmit=event=>{
      event.preventDefault();saved=new FormData(form).getAll('desk');
      try{localStorage.setItem(key,JSON.stringify(saved));info.textContent=saved.length?'Saved on this browser.':'Selection cleared.';}
      catch{info.textContent='Browser storage unavailable. This selection lasts for this visit.';}
      show();
    };
    host.append(node('h2','Your on-site newsletter'),node('p','Select editions to read together here. Preferences stay in this browser. No email is sent.','world-note'),form,info,out);
    document.addEventListener('fynx:edition-change',show);show();
  }
  function puzzle(){
    const words=[['BOND','A debt security issued by a company or government.'],['YIELD','Income from an investment expressed as a percentage of its price.'],['EQUITY','Ownership interest in a company.'],['INFLATION','A sustained increase in the general price level.'],['INDEX','A measure tracking a basket of securities.'],['DIVIDEND','A distribution to shareholders.'],['LIQUIDITY','How easily you can trade without moving the market price.']];
    let i=Math.floor(Date.now()/86400000)%words.length;
    function draw(){
      const [answer,clue]=words[i],form=node('form','','world-form'),label=node('label','Your answer · '+answer.length+' letters');
      const input=node('input'),note=node('output');input.required=true;input.maxLength=answer.length;input.autocomplete='off';label.append(input);
      const next=button('Next puzzle',()=>{i=(i+1)%words.length;draw();host.querySelector('input').focus();});
      form.append(label,node('button','Check answer'),button('Reveal',()=>{note.textContent=answer;}),next);
      form.onsubmit=e=>{e.preventDefault();note.textContent=input.value.trim().toUpperCase()===answer?'Correct · '+answer:'Try again. The first letter is '+answer[0]+'.';};
      host.replaceChildren(node('h2',clue),form,note);
    }
    draw();
  }
  function edition(){
    const bar=node('div','','world-resources');
    bar.id='print';bar.append(button('Print edition / Save PDF',()=>window.print()),link('Daily Edition','/news/daily-edition'),link('Weekly Edition','/news/weekly-edition'),link('Businessweek','/businessweek'));
    host.append(bar);
  }
  async function films(){
    const title=node('h2','Earth films · NASA Goddard');
    const selection=node('div','','world-films'),frame=node('div','','world-screen');
    host.append(title,frame,selection,link('Watch documentaries in FYNX Video →','/video#documentaries'));
    try{
      const result=await fetch('/assets/world/films.json',{credentials:'omit'});
      if(!result.ok)throw Error();
      const films=await result.json();
      for(const item of films){
        if(!/^GSFC_[\w-]+$/.test(item.id))continue;
        const base='https://images-assets.nasa.gov/video/'+item.id+'/'+item.id;
        if(!item.src.startsWith(base+'~')||!item.poster?.startsWith(base+'~'))continue;
        const card=button('',()=>{
          const video=node('video');
          video.controls=true;video.playsInline=true;video.poster=item.poster;
          if(item.captions===base+'.vtt'){
            video.crossOrigin='anonymous';
            const track=node('track');track.kind='captions';track.label='English';track.srclang='en';track.src=item.captions;
            video.append(track);
          }
          video.src=item.src;
          frame.replaceChildren(video,link(item.title+' · NASA Goddard ↗','https://images.nasa.gov/details/'+item.id));
          video.play().catch(()=>{});
          video.focus();frame.scrollIntoView({block:'nearest'});
        });
        const img=node('img');img.src=item.poster;img.alt='';img.loading='lazy';img.decoding='async';
        card.append(img,node('b',item.title),node('small','NASA Goddard · '+item.date.slice(0,10)));
        selection.append(card);
      }
    }catch{title.hidden=true;}
  }
  ({scores,property,newsletters:newsletter,puzzles:puzzle,edition,films})[host.dataset.worldFeature]?.();
})();
