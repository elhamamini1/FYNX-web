/* Shared reading and Terminal access. A status result drives presentation only.
   Protected releases and reader comparisons require a separate authenticated call. */
(() => {
  'use strict';
  if(window.FynxMembership)return;
  const P=window.FYNXPlan;
  const node=(tag,text,cls)=>{
    const n=document.createElement(tag);
    if(text)n.textContent=text;
    if(cls)n.className=cls;
    return n;
  };
  const link=(label,href,cls)=>{const a=node('a',label,cls);a.href=href;return a;};
  const route=()=>encodeURIComponent(location.pathname+location.search+location.hash);
  const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  async function open(scope,record,uid){
    const {key}=await P.server({action:'unlock',scope,wrapped:record.wrapped,accountUid:uid});
    const aes=await crypto.subtle.importKey('raw',decode(key),'AES-GCM',false,['decrypt']);
    const bytes=decode(record.payload);
    return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},aes,bytes.slice(12)));
  }
  function wall(host,s,terminal=false,error=false,headlineOnly=false){
    const box=node('section',null,'member-wall');
    const issue=error||s?.signedIn&&!s.verified;
    const verify=s?.verificationRequired;
    box.setAttribute('aria-label','Membership access');
    box.append(node('strong',terminal?'FYNX TERMINAL':'FYNX MEMBERSHIP','member-label'));
    const title=issue?'We couldn’t verify your access':verify?'Confirm your email':terminal?'Open the Terminal with Plus':'Keep reading with FYNX';
    box.append(node('h2',title));
    const message=issue?'Your membership has not changed. Reload to try again.':verify?'Verify the address on your FYNX account to continue.':terminal?'Plus includes the Markets desk. Professional adds every desk, strategy testing and the AI labs.':headlineOnly?'This source shared a headline only. Membership adds FYNX market comparisons and full Intelligence briefs. The publisher controls the original report.':'Read FYNX briefs, compare market moves and explore upcoming events. Publisher subscriptions are separate.';
    box.append(node('p',message,'member-lead'));
    if(issue||verify){
      box.append(link(issue?'Try again':'Verify email',issue?location.href:'/auth/verify?returnTo='+route(),'member-next'));
    }else{
      const grid=node('div',null,'member-offers');
      const offers=terminal?[['plus','Markets desk','$9.99 / month'],['pro','Full Terminal','$20.99 / month']]:[['starter','Essential','$2.99 / week'],['plus','Plus with Terminal Markets','$9.99 / month']];
      for(const [tier,name,price] of offers){
        const option=link('','/pro?plan='+tier+'#plans','member-option');
        option.append(node('small',name),node('b',price),node('span',s?.tier==='starter'?'Compare plans →':'View plan →'));
        option.addEventListener('click',()=>{
          try{sessionStorage.setItem('fynx.plan.return',JSON.stringify({path:location.pathname+location.search+location.hash,at:Date.now()}));}catch{}
        });
        grid.append(option);
      }
      box.append(grid,node('p','USD · Renews at the displayed rate until canceled in Manage subscription.','member-note'));
    }
    const actions=node('div',null,'member-actions');
    if(!s?.signedIn)actions.append(link('Sign in','/auth/login?returnTo='+route()),link('Create free account','/auth/signup?returnTo='+route()));
    else actions.append(link(s.tester?'Test account · '+s.name:'My account','/profile'));
    actions.append(link('All plans','/pro#plans'),link(terminal?'Back to FYNX':'Browse headlines',terminal?'/home':'/news'));
    box.append(actions);host.replaceChildren(box);
  }
  const hub=document.querySelector('.fx-hub [data-intel-search]');
  if(hub){
    const msg=link('Unlock full Intelligence briefs and six Pro tools · $2.99 / week →','/pro?plan=starter#plans','member-promo');
    document.querySelector('.fx-hub .fx-head')?.append(msg);
    P?.onChange(s=>{msg.hidden=!!s.access?.reading;});
    P?.ready();
  }
  function perspective(data){
    const section=node('section',null,'member-context');
    if(data.links?.length){
      section.append(node('h2','Related Intelligence'));
      for(const row of data.links)section.append(link(row.title+' →','/intelligence/'+row.slug+'/'));
    }
    if(data.markets?.length){
      section.append(node('h2','Market moves in context'),node('p','Largest daily moves in the FYNX snapshot, alongside one-month changes. These observations are independent of the story.'));
      const fmt=n=>(n>0?'+':'')+n.toFixed(2)+'%';
      for(const q of data.markets){
        const row=node('div',null,'member-market');
        row.append(node('b',q.name),node('span',fmt(q.day)+' day'),node('span',fmt(q.month)+' month'),node('small',q.source+' · '+new Date(q.time).toLocaleString()));section.append(row);
      }
    }
    return section;
  }
  function clearReading(){
    document.querySelectorAll('.rt-listen button:not([hidden])').forEach(b=>{
      if(b.textContent.includes('Stop'))b.click();
    });
    document.querySelector('.fx-article .rt-bar')?.remove();
  }
  let target=null,last,run=0;
  function observe(s){
    if(!target)return;
    const {host,record,article,full}=target;
    const signature=[s?.uid,s?.tier,s?.checking,s?.verified,s?.access?.reading,s?.verificationRequired].join('|');
    if(signature===last)return;
    last=signature;
    const job=++run;
    const loaded=document.querySelector('[data-reader-loaded]');
    const controls=document.querySelector('.reader-reading-controls');
    clearReading();
    if(loaded)loaded.hidden=true;
    if(controls)controls.hidden=true;
    host.replaceChildren(node('p','Checking membership…','member-loading'));
    if(s?.checking)return;
    if(!s?.verified||!s?.access?.reading){
      wall(host,s,false,false,article?.coverageLevel==='headline-only');
      if(article?.sourceUrl&&/^https:\/\//.test(article.sourceUrl))host.append(link('Visit '+article.source+' ↗',article.sourceUrl,'member-original'));
      return;
    }
    (async()=>{
      if(record){
        const html=await open('reading',record,s.uid);
        if(job!==run)return;
        host.innerHTML=html;
        document.dispatchEvent(new Event('fynx:reading-ready'));
        if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView();
      }else{
        const context=await P.server({action:'coverage',accountUid:s.uid,id:article.id,title:article.title});
        if(job!==run)return;
        full();loaded.hidden=false;
        if(controls)controls.hidden=false;
        host.replaceChildren(perspective(context));
      }
    })().catch(()=>{if(job===run)wall(host,s,false,true);});
  }
  let current=null;
  P?.onChange(s=>{current=s;observe(s);});
  function start(t){
    target=t;last=null;run++;
    t.host.textContent='Checking membership…';
    if(!P){wall(t.host,null,false,true);return;}
    P.ready().then(s=>{if(target===t)observe(current||s);});
  }
  function reader(article,full){
    let host=document.querySelector('[data-member-brief]');
    if(!host){host=node('div');host.dataset.memberBrief='';document.querySelector('[data-reader-loaded]').before(host);}
    start({host,article,full});
  }
  const host=document.querySelector('[data-member-read]');
  if(host)start({host,record:JSON.parse(document.getElementById('member-story').textContent)});
  window.addEventListener('pagehide',()=>{
    if(!target)return;
    ++run;last=null;clearReading();target.host.replaceChildren();
    const loaded=document.querySelector('[data-reader-loaded]');if(loaded)loaded.hidden=true;
  });
  window.addEventListener('pageshow',e=>{if(e.persisted&&target)P?.refresh().then(observe);});
  window.FynxMembership={wall,open,reader};
})();
