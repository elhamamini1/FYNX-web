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
  function property(){
    // Calculators and housing indicators live in property-calc.js and property-tools.js (loaded on Real Estate pages).
    const tools=node('details','','world-tools pt-tools');tools.id='calculators';
    const data=node('section','','pt-housing');data.id='housing-data';data.setAttribute('aria-label','US housing rates and prices');
    // Indicators load after the stories' column so their arrival never pushes the page down; #housing-data links still land on them.
    host.append(tools);
    const layout=document.querySelector('.newsroom-layout');
    if(layout)layout.after(data);else host.append(data);
    const T=window.FynxPropertyTools;
    if(!T||!window.FynxPropertyCalc){tools.append(node('summary','Property calculators'),node('p','The calculators could not load. Refresh the page to try again.','world-note'));return;}
    T.mountCalculators(tools);T.mountHousing(data);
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
    // The full games (daily challenge, trivia, market math, sudoku, progress) live in puzzles.js.
    if(window.FynxPuzzles){window.FynxPuzzles.mount(host);return;}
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
    // The dated collection, archive and print layout live in editions.js (loaded on the edition pages).
    if(window.FynxEditions){window.FynxEditions.mount(host,/weekly/.test(location.pathname)?'weekly':'daily');return;}
    const bar=node('div','','world-resources');
    bar.id='print';bar.append(button('Print edition / Save PDF',()=>window.print()),link('Daily Edition','/news/daily-edition'),link('Weekly Edition','/news/weekly-edition'),link('Business Review','/business-review'));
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
  ({property,newsletters:newsletter,puzzles:puzzle,edition,films})[host.dataset.worldFeature]?.();
})();
