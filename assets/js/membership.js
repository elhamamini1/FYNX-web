/* Shared reading and Terminal access. A status result drives presentation only.
   Protected releases and reader comparisons require a separate authenticated call. */
(() => {
  'use strict';
  if(window.FynxMembership)return;
  const P=window.FYNXPlan;
  // Start account verification in parallel with article lookup. Cache entries
  // and prefetches never grant access to the reader.
  if(document.querySelector('[data-news-reader]'))P?.ready();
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
    const verify=s?.verificationRequired;
    const issue=error||s?.signedIn&&!s.verified&&!verify;
    box.setAttribute('aria-label','Membership access');
    if(headlineOnly&&!issue&&!verify){
      box.append(node('strong','News alert','member-label'),
        node('p',headlineOnly==='prices'?'Only the headline and a dated market comparison are available. This page checks for updates while it’s open.':'Only the headline is available so far. This page checks for updates while it’s open.','member-lead'),
        link('More news on FYNX','/news','member-next'));
      host.replaceChildren(box);
      return;
    }
    const label=terminal?'Terminal access':host.dataset?.label||'FYNX Intelligence';
    box.append(node('strong',label,'member-label'));
    const title=issue?'We couldn’t verify your access':verify?'Confirm your email':terminal?'Choose your Terminal':'Go deeper with FYNX';
    box.append(node(terminal?'h1':'h2',title));
    const message=issue?'Your membership has not changed. Reload to try again.':verify?'Verify the address on your FYNX account to continue.':terminal?'Plus opens four market panels. Professional unlocks every desk and tool.':host.dataset?.lead||'Read the full FYNX brief and explore the data behind the story.';
    box.append(node('p',message,'member-lead'));
    if(issue||verify){
      box.append(link(issue?'Try again':'Verify email',issue?location.href:'/auth/verify?returnTo='+route(),'member-next'));
    }else{
      const grid=node('div',null,'member-offers'),next=link('','#','member-next');
      grid.setAttribute('role','radiogroup');
      grid.setAttribute('aria-label','Choose a subscription');
      const plus=['plus','Plus',P?.PRICES?.plus||'$9.99',P?.PERIODS?.plus||'month',terminal?'Watchlist, price charts, top movers and headlines':'Essential reading plus Terminal Markets'];
      const offers=terminal?[plus,['pro','Professional',P?.PRICES?.pro||'$20.99',P?.PERIODS?.pro||'month','All desks, strategy testing, risk models and AI labs']]:
        [['starter','Essential',P?.PRICES?.starter||'$2.99',P?.PERIODS?.starter||'week',host.dataset?.offer||'News briefs, Intelligence and market comparisons'],plus];
      // A deep link to a full Terminal tool should recommend the plan that opens it.
      const selected=terminal&&location.hash.length>1?1:0;
      offers.forEach(([tier,name,price,period,detail],index)=>{
        const option=node('label',null,'member-option'),radio=node('input');
        radio.type='radio';radio.name='fynx-offer';radio.value=tier;
        const select=()=>{
          next.href='/pro?plan='+tier+'#plans';
          next.textContent='Continue with '+name;
        };
        radio.addEventListener('change',select);
        if(selected===index){radio.checked=true;select();}
        const plan=node('span',name,'member-name');plan.prepend(radio);
        const cost=node('b',price);
        cost.append(node('small',' / '+period));
        option.append(plan,cost,node('span',detail,'member-detail'));
        grid.append(option);
      });
      next.addEventListener('click',()=>{
        try{sessionStorage.setItem('fynx.plan.return',JSON.stringify({path:location.pathname+location.search+location.hash,at:Date.now()}));}catch{}
      });
      box.append(grid,next,node('p','USD · Renews at the selected rate until you cancel in Manage subscription.','member-note'));
    }
    const actions=node('div',null,'member-actions');
    if(!s?.signedIn)actions.append(link('Sign in','/auth/login?returnTo='+route()),link('Create free account','/auth/signup?returnTo='+route()));
    else actions.append(link(s.tester?'Complimentary · '+s.name:'My account','/profile'));
    actions.append(link('All plans','/pro#plans'),link(terminal?'Back to FYNX':'Browse headlines',terminal?'/home':'/news'));
    box.append(actions);host.replaceChildren(box);
  }
  const hub=document.querySelector('.fx-hub [data-intel-search]');
  if(hub){
    const msg=link('Unlock full Intelligence briefs and six Pro tools'+(P?.PRICES?' · '+P.PRICES.starter+' / '+P.PERIODS.starter:'')+' →','/pro?plan=starter#plans','member-promo');
    document.querySelector('.fx-hub .fx-head')?.append(msg);
    P?.onChange(s=>{msg.hidden=!!s.access?.reading;});
    P?.ready();
  }
  // Compare only published discovery metadata. A related headline must
  // never supply facts, a photograph or the summary for the current report.
  const recent=(at,age,now)=>Number.isFinite(at)&&at<=now+300000&&now-at<=age;
  const slugOK=slug=>typeof slug==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)&&slug.length<=250;
  const normalize=s=>String(s||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const ignored=new Set(('about above after ahead against amid among april august before below could december first friday from have into july june just last latest monday more news november october over september share shares should stock stocks sunday than that their this thursday today tuesday wednesday what when where which will with year your '+
    'price prices under would while market markets report world global higher lower these those gains falls calls says week wall street today rally session trading global investor investors').split(' '));
  const keywords=title=>new Set(normalize(title).split(' ').filter(w=>w.length>=4&&!ignored.has(w)));
  const shared=(title,words)=>[...keywords(title)].filter(w=>words.has(w)).length;
  function matchResearch(index,article,now=Date.now()){
    const title=normalize(article.title),phrase=' '+title+' ',symbols=new Set(),links=[],exact=[];
    const words=keywords(title);
    const ambiguous=new Set(['apple','meta','target','shell','block','visa','gap','ford','next','uber','coin','zoom']);
    const day=86400000;
    const rows=index.stories.filter(row=>slugOK(row?.slug)&&typeof row.title==='string'&&recent(row.at,3*day,now));
    for(const row of rows){
      const headline=normalize(row.title);
      const same=row.hashes?.includes(article.id)||row.ids?.includes(article.id)||
        (row.ids?.includes(article.id.slice(0,16))&&headline===title);
      if(same){exact.push(row);continue;}
      const overlap=shared(headline,words);
      let named=false;
      for(const [company,ticker] of row.companies||[]){
        const name=normalize(company);
        if(typeof ticker!=='string'||!/^[A-Z][A-Z0-9.-]{1,9}$/.test(ticker)||name.length<4||ambiguous.has(name)||!phrase.includes(' '+name+' '))continue;
        symbols.add(ticker);
        if((' '+headline+' ').includes(' '+name+' '))named=true;
      }
      if(headline!==title&&(named||overlap>=2))links.push({...row,score:overlap+(named?3:0)});
    }
    if(exact.length===1){
      links.push({...exact[0],score:1000});
      for(const sym of exact[0].markets||[])symbols.add(sym);
    }
    // Named benchmarks are comparison points, independent of the report.
    for(const [pattern,benchmarks] of [
      [/\b(?:asia|asian) (?:stocks|shares|markets|equities)\b/,['^N225','^HSI','^KS11']],
      [/\b(?:central banks?|treasury yields?|federal reserve|fomc)\b/,['^TNX','DX-Y.NYB']],
      [/\b(?:the dollar|u s dollar|us dollar|dollar index|greenback|dxy)\b/,['DX-Y.NYB']],
      [/\b(?:oil|crude|brent|opec)\b/,['BZ=F','CL=F']],
      [/\b(?:bitcoin|btc)\b/,['BTC-USD']],[/\b(?:ethereum|ether)\b/,['ETH-USD']],
      [/\b(?:gold prices?|gold futures?)\b/,['GC=F']],
      [/\b(?:wall street|s p 500|us stocks)\b/,['^GSPC','^IXIC']]
    ])if(pattern.test(title))benchmarks.forEach(s=>symbols.add(s));
    const quotes=new Map(index.quotes.filter(q=>symbols.has(q.symbol)&&q.source&&q.name&&
      recent(q.time,q.crypto?3600000:4*day,now)&&Number.isFinite(q.price)&&q.price>0&&
      Number.isFinite(q.day)&&['%','bp'].includes(q.unit)).map(q=>[q.symbol,q]));
    return {links,markets:[...symbols].map(s=>quotes.get(s)).filter(Boolean).slice(0,5)};
  }
  let cached;
  async function research(article){
    if(!cached||Date.now()-cached.at>300000){
      const response=await fetch('/assets/data/reader-discovery.json',{credentials:'omit',signal:AbortSignal.timeout(4000)});
      if(!response.ok)throw Error();
      cached={at:Date.now(),data:await response.json()};
    }
    return matchResearch(cached.data,article);
  }
  function perspective(data,index,article){
    const area=node('section',null,'member-context'),seen=new Set();
    const date=t=>new Date(t).toLocaleString([],{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
    // A wire headline can be filed under different slugs. Prefer the
    // highest-ranked edition and avoid matching generic market phrases.
    const words=keywords(article.title),headlines=new Set();
    const supplemental=(data.links||[]).filter(r=>r?.score===1000||shared(r?.title,words)>=2);
    const links=[...(index?.links||[]),...supplemental].filter(r=>slugOK(r?.slug)&&r.title&&recent(r.at,3*86400000,Date.now()))
      .sort((a,b)=>b.score-a.score||b.at-a.at).filter(r=>{
        const key=normalize(r.title);
        if(!key||seen.has(r.slug)||headlines.has(key))return false;
        seen.add(r.slug);headlines.add(key);return true;
      }).slice(0,4);
    const relevant=index?.markets?.length;
    const markets=relevant?index.markets.filter(q=>!article.report?.comparisons?.some(c=>c.symbol===q.symbol)):[];
    if(markets.length){
      area.append(node('h3',relevant?'Markets in focus':'Across markets'));
      if(relevant&&article.coverageLevel==='headline-only'){
        // Describe observed returns only. No generated claim about the event.
        const observed=markets[0];
        const move=n=>n===0?'was unchanged':(n>0?'rose ':'fell ')+Math.abs(n).toFixed(2)+(observed.unit==='bp'?' basis points':'%');
        const month=Number.isFinite(observed.month)?' and '+move(observed.month)+' over one month':'';
        const stamp=new Date(observed.time).toLocaleDateString([],{month:'long',day:'numeric',year:'numeric'});
        area.append(node('p',observed.name+' '+move(observed.day)+' over one session'+month+' through '+stamp+'.','member-observation'));
      }
      area.append(node('p',relevant?'These figures come from separate market snapshots. Changes can precede the story.':'The largest daily moves in the wider FYNX snapshot, shown separately from this story.'));
      const fmt=(n,unit)=>Number.isFinite(n)?(n>0?'+':'')+n.toFixed(2)+(unit==='bp'?' bp':'%'):'—';
      const head=node('div',null,'member-market member-columns');
      for(const column of ['Market','1 day','1 month'])head.append(node('span',column));
      area.append(head);
      for(const q of markets){
        const row=node('div',null,'member-market'),name=node('b',q.name);
        if(q.priceText)name.append(node('span','  '+q.priceText));
        const change=n=>node('span',fmt(n,q.unit),n>0?'move-up':n<0?'move-down':'');
        row.append(name,change(q.day),change(q.month),node('small',q.source+' · '+date(q.time)));area.append(row);
      }
    }
    if(links.length){
      area.append(node('h3','Related Intelligence'));
      for(const row of links){
        const a=link('','/intelligence/'+row.slug+'/');
        a.append(node('small',date(row.at)),node('strong',row.title+' →'));
        area.append(a);
      }
    }
    return area;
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
    const signature=[s?.uid,s?.signedIn,s?.tier,s?.checking,s?.verified,s?.access?.reading,s?.verificationRequired].join('|');
    if(signature===last)return;
    last=signature;
    const job=++run;
    const loaded=document.querySelector('[data-reader-loaded]');
    const controls=document.querySelector('.reader-reading-controls');
    clearReading();
    document.querySelector('[data-reader-research]')?.replaceChildren();
    if(loaded)loaded.hidden=true;
    if(controls)controls.hidden=true;
    host.replaceChildren(node('p','Checking membership…','member-loading'));
    if(s?.checking)return;
    if(!s?.signedIn||!s.uid||!s.verified||s.verificationRequired||!s.access?.reading){
      const limited=article?.coverageLevel==='headline-only'&&!article.report?.additional?.length;
      wall(host,s,false,false,limited&&(article.report?.comparisons?.length?'prices':true));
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
        // Status has already verified this account's reading entitlement.
        // The separate authenticated comparison must not delay the brief.
        full();loaded.hidden=false;
        if(controls)controls.hidden=false;
        host.replaceChildren();
        const insights=document.querySelector('[data-reader-research]')||host;
        let context;
        try{context=await P.server({action:'coverage',accountUid:s.uid,id:article.id,title:article.title});}
        catch(error){
          if(job===run&&['permission-denied','unauthenticated'].includes(error.code)){
            loaded.hidden=true;if(controls)controls.hidden=true;clearReading();wall(host,s,false,true);
          }
          return;
        }
        if(job!==run||loaded.hidden)return;
        const place=index=>{
          if(job!==run||!loaded.isConnected||loaded.hidden)return;
          const area=perspective(context,index,article);
          insights.replaceChildren(...(area.childElementCount?[area]:[]));
        };
        place(null);
        research(article).then(place).catch(()=>{});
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
