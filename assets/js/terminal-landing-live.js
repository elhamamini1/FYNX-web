/* Public reporting and quotes for the landing page; no sample account figures. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const cadence = 900000, day = 86400000;
  let request = 0, pending = '', activeEdition = '', lastAttempt = 0, briefing = null, visibleStories = '';
  const node = (tag, text, className) => {const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;};
  const edition = () => window.FynxEdition?.get() || 'global';
  const label = code => window.FynxEdition?.editions?.find(item=>item.id===code)?.label || code;
  const date = value => new Date(value).toLocaleString([], {month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
  function url(value) {try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&(!u.port||u.port==='443')&&u.hostname.includes('.')&&!u.hostname.endsWith('.local')&&!u.hostname.endsWith('.localhost')&&!/^[\d.]+$/.test(u.hostname)&&!u.hostname.includes(':')?u.href:null;}catch{return null;}}
  const titleKey=item=>String(item.title||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  // Reapply editorial rules and the seven-day limit as an open page or cache ages.
  function recent(want=21,source=briefing) {
    if(!Array.isArray(source?.items))return [];
    const canonical=source.schemaVersion===2,project=window.FynxRelevance?.present;
    const foreign=item=>!!item.edition&&item.edition!==activeEdition;
    const rows=source.items.filter(Boolean);
    // Keep canonical server order. Older unscoped feeds group local stories first.
    if(!canonical)rows.sort((a,b)=>Number(foreign(a))-Number(foreign(b))||Date.parse(b.publishedAt)-Date.parse(a.publishedAt));
    const seen=new Set(),titles=new Set(),out=[],now=Date.now();
    for(const row of rows){
      if((canonical||source.edition||source.stale)&&foreign(row))continue;
      const at=Date.parse(row.publishedAt);
      if(!Number.isFinite(at)||at>now+300000||now-at>=7*day)continue;
      const item=project?project(row):row;
      if(!item||(project&&!item.recommend)||!item.source)continue;
      const link=url(item.url),key=titleKey(item);
      if(!link||!key||seen.has(link)||titles.has(key))continue;
      seen.add(link);titles.add(key);out.push(item);
      if(out.length>=want)break;
    }
    return out;
  }
  // The Latest cards lead with the picture published with each story, so they take the newest stories that have their
  // own. A picture that several stories share is the publisher's general artwork, not a photo of the news, so it does
  // not count, and neither do stock and illustrative photos. When fewer than a row of stories qualify, the newest
  // stories are listed as they are, without pictures.
  const CARDS=9,ROW=3,STEP=6;
  const DESKS=['finance','technology','economics','energy','stocks','crypto','world','industries','politics'];
  let limit=CARDS,extras=[],desks=DESKS.slice(),reserve=[],photosOnly=false,deskStory=null,adding=false;
  function pictured(items=recent(50)){
    const photoKey=window.FYNXNewsroomMedia?.photoKey;if(!photoKey)return [];
    const seen=new Set(),uses=new Map(),pool=[...items,...recent(extras.length,{schemaVersion:2,items:extras})].filter(item=>{
      const key=titleKey(item);
      // A reviewed text card has equal standing with a photo-led card.
      const textCard=item.imageError==='editorial_review';
      if((!textCard&&(!url(item.imageUrl)||item.imageKind==='illustrative'))||seen.has(item.url)||seen.has(key))return false;
      seen.add(item.url);seen.add(key);return true;
    });
    for(const item of pool){if(!item.imageUrl)continue;const key=photoKey(item.imageUrl);uses.set(key,(uses.get(key)||0)+1);}
    return pool.filter(item=>item.imageError==='editorial_review'||uses.get(photoKey(item.imageUrl))===1);
  }
  function chooseCards(items){
    const pool=pictured(items);
    photosOnly=pool.length>=ROW;
    if(!photosOnly){reserve=[];deskStory=null;return items.slice(0,CARDS);}
    // Reserve a separate pictured story for the market desk.
    const cards=pool.slice(0,limit);
    deskStory=$('landingLiveNews')?(pool[limit]||(cards.length>ROW?cards.pop():null)):null;
    reserve=pool.slice(limit+(deskStory?1:0));
    return cards;
  }
  const idOf=item=>item.articleId||item.id||'';
  const onPage=()=>new Set([...document.querySelectorAll('#landingHeadlineGrid .fw-headline,#landingLiveNews .fw-live-story')].map(card=>card.dataset.articleId));
  function nextStory(){const have=onPage();let item;while((item=reserve.shift())&&have.has(idOf(item)));return item;}
  // A picture can still fail to load. Its card then gives way to the next story that has one.
  function replaceMissing(changes){
    if(!photosOnly)return;
    for(const card of new Set(changes.map(change=>change.target.closest('#landingHeadlineGrid .fw-headline')))){
      const grid=card?.parentElement;
      if(!grid||!card.querySelector('[data-photo-settled="missing"]'))continue;
      const next=nextStory();
      if(next)grid.append(headlineCard(next));
      if(next||grid.children.length>ROW)card.remove();
    }
    const desk=$('landingLiveNews');
    if(desk?.querySelector('[data-photo-settled="missing"]')&&changes.some(change=>desk.contains(change.target))){const next=nextStory();if(next){deskStory=next;renderDesk(next);}}
  }
  const settled=window.MutationObserver&&new MutationObserver(replaceMissing);
  const watch=target=>settled?.observe(target,{subtree:true,attributes:true,attributeFilter:['data-photo-settled']});
  // "More news": the rest of this feed first, then the other desks, two at a time. Only stories with their own photo.
  function moreButton(){
    const button=$('landingMoreNews');if(!button)return;
    button.hidden=!photosOnly||!(reserve.length||(desks.length&&window.FYNXMarketIntelligenceData?.loadHeadlines));
    button.disabled=adding;button.textContent=adding?'Loading more news…':'More news';
  }
  async function more(){
    if(adding||!photosOnly)return;
    adding=true;moreButton();
    const grid=$('landingHeadlineGrid'),place=activeEdition,note=$('landingMoreStatus');let added=0;
    const fill=()=>{const have=onPage();reserve=pictured().filter(item=>!have.has(idOf(item)));};
    fill();
    try{
      while(reserve.length<STEP&&desks.length&&window.FYNXMarketIntelligenceData?.loadHeadlines){
        const batch=await Promise.all(desks.splice(0,2).map(desk=>window.FYNXMarketIntelligenceData.loadHeadlines(desk,{edition:place}).catch(()=>null)));
        if(place!==activeEdition)return;
        extras.push(...batch.flatMap(data=>(data?.schemaVersion===2?data.items:[])||[]).filter(item=>item.kind!=='official-release'&&Date.now()-Date.parse(item.publishedAt)<7*day));
        fill();
      }
      const next=reserve.splice(0,STEP);added=next.length;
      grid.append(...next.map(item=>headlineCard(item)));limit+=added;
    }finally{adding=false;moreButton();}
    if(note)note.textContent=added?added+' more stories added.':'See All reporting for more stories.';
  }
  const saved=item=>item?.stale||item?.status==='cached'||item?.sourceCached;
  const storyLink=item=>window.FynxCoverage?.href?.(item)||window.FYNXNewsReaderData?.href?.(item)||'/news';
  function status(id,text){
    const el=$(id);
    if(el&&el.textContent!==text)el.textContent=text;
  }
  function briefingStatus(items,cards){
    const lead=items[0], scope=lead?.desk?'Global archive':label(activeEdition)+' edition';
    const retrieved=Date.parse(briefing?.fetchedAt);
    const state=saved(briefing)||saved(lead)?'Saved coverage':briefing?.partial?'Partly refreshed':'';
    status('landingHeadlineStatus',cards.length
      ? [scope,state,Number.isFinite(retrieved)?'Retrieved '+date(retrieved):''].filter(Boolean).join(' · ')
      : 'Headlines are temporarily unavailable. Browse reporting by topic.');
    status('landingNewsStatus',lead?[scope,state].filter(Boolean).join(' · '):'');
  }
  let renderedNews='';
  function renderNews() {
    const target=$('landingLiveNews'), allItems=recent(50), cards=chooseCards(allItems), items=deskStory?[deskStory]:allItems.slice(0,1);
    const lead=$('fw-lead'),story=allItems[0];
    if(lead && story && url(story.url)){
      const a=node('a',story.title);
      a.href=storyLink(story);
      const credit=node('small',story.source+' · '+date(story.publishedAt)+(saved(story)||saved(briefing)?' · Saved coverage':''));
      if(lead.textContent!==credit.textContent+a.textContent||lead.querySelector('a')?.href!==a.href)lead.replaceChildren(credit,a);
    }
    if(lead && !story)lead.innerHTML=initialLead;
    visibleStories=allItems.map(item=>item.url).join('|');
    const signature=JSON.stringify([...items,...cards].map(row=>[row.id,row.title,row.url,row.source,row.publishedAt,
      row.kind,row.readerUrl,row.stale,row.status,row.sourceCached,row.imageUrl,row.imageError,row.imageKind,row.imageCredit]));
    target?.setAttribute('aria-busy','false');
    $('landingHeadlineGrid')?.setAttribute('aria-busy','false');
    briefingStatus(items,cards);
    if(signature===renderedNews&&items.length)return;
    renderedNews=signature;
    window.FYNXNewsReaderData?.prefetch?.(allItems.slice(0,2).filter(item=>!item.desk));
    renderHeadlines(cards);
    moreButton();
    if(!target)return;
    if(!items.length)target.innerHTML=initialDesk;
    else renderDesk(items[0]);
  }
  // The Market Desk story, with its own photo when the page has stories with photos.
  function renderDesk(item){
      const target=$('landingLiveNews');target.replaceChildren();
      if(photosOnly&&item.imageError!=='editorial_review'){
        const photo=window.FYNXNewsroomMedia?.canonicalFigure?.(item)||null;
        if(photo){const link=node('a',undefined,'fw-desk-pic');link.href=storyLink(item);link.tabIndex=-1;link.setAttribute('aria-hidden','true');link.append(photo);target.append(link);watch(target);}
      }
      const article=node('article',undefined,'fw-live-story'), a=node('a',item.title), title=node('h4'), time=node('time',date(item.publishedAt));
      article.dataset.articleId=item.articleId||item.id||'';
      a.href=storyLink(item);title.append(a);time.dateTime=item.publishedAt;
      article.append(node('span',item.kind==='official-release'?'Official release · '+item.source:item.source,'fw-live-source'),title,time);
      target.append(article);
  }
  const initialLead=$('fw-lead')?.innerHTML||'',initialDesk=$('landingLiveNews')?.innerHTML||'';
  const staticDesks=document.getElementById('landingHeadlineGrid')?.innerHTML||'';
  function headlineCard(item,index) {
    const article=node('article',undefined,'fw-headline'),title=node('h3'),link=node('a',item.title),time=node('time',date(item.publishedAt));
    article.dataset.articleId=item.articleId||item.id||'';
    link.href=storyLink(item);title.append(link);time.dateTime=item.publishedAt;
    if(item.imageError==='editorial_review'){
      const desk=item.desk || item.category;
      const topic=desk && desk!=='all' ? window.FynxRelevance?.deskLabel(desk) : 'News';
      article.append(node('span',[topic,item.reportingType].filter(Boolean).join(' · '),'fw-eyebrow'));
      if(item.imageCredit)article.append(node('span',item.imageCredit,'fw-live-source'));
    }
    const pic=item.imageError==='editorial_review'?null:window.FYNXNewsroomMedia?.cardImage?.(item,index===0);if(pic){const link2=node('a');link2.href=link.href;link2.tabIndex=-1;link2.setAttribute('aria-hidden','true');link2.className='fw-headline-pic';link2.append(pic);article.append(link2);}
    const credit=window.FYNXNewsroomMedia?.attribution?.(item);if(credit)article.append(credit);
    article.append(node('p',item.kind==='official-release'?'Official release · '+item.source:item.source,'fw-headline-source'),title,time);
    if(saved(item))article.append(node('span','Saved coverage','fw-headline-saved'));
    return article;
  }
  function renderHeadlines(items) {
    const grid=$('landingHeadlineGrid');if(!grid)return;
    const articles=items.map(headlineCard);
    if(!articles.length){grid.innerHTML=staticDesks;return;}
    watch(grid);
    grid.replaceChildren(...articles);
  }
  // Bound the first paint even if a provider adapter does not settle.
  async function bounded(promise) {
    let timeout;
    try {
      return await Promise.race([promise,new Promise((_,reject)=>{
        timeout=setTimeout(()=>reject(Error('Briefing timed out')),10000);
      })]);
    } finally {clearTimeout(timeout);}
  }
  function loading(){
    const grid=$('landingHeadlineGrid'),desk=$('landingLiveNews');
    if($('fw-lead'))$('fw-lead').innerHTML=initialLead;
    if(grid){grid.innerHTML=staticDesks;grid.setAttribute('aria-busy','true');}
    if(desk){desk.innerHTML=initialDesk;desk.setAttribute('aria-busy','true');}
    status('landingHeadlineStatus','Loading market headlines…');
    status('landingNewsStatus','Loading featured reporting…');
  }
  async function refresh(force=false) {
    const code=edition();if(pending===code)return;
    pending=code;lastAttempt=Date.now();
    const serial=++request,feed=window.FYNXMarketIntelligenceData;
    const current=()=>serial===request&&code===edition();
    const valid=value=>value&&(!value.edition||value.edition===code)&&recent(1,value).length>0;
    let backup,timer,cache;
    function showSaved(value){
      if(!current()||pending!==code||!value||valid(briefing))return;
      const age=Date.now()-Date.parse(value.fetchedAt);
      if(value.fetchedAt&&(!Number.isFinite(age)||age< -300000||age>=7*day))return;
      const snapshot={...value,status:'cached',stale:true};
      if(!valid(snapshot))return;
      briefing=snapshot;
      renderNews();
    }
    // The archive uses global reporting and falls back to the packaged desk.
    // Request it only for a slow or failed first load with no usable local cache.
    function supplement(){
      if(!current()||pending!==code)return;
      return backup ||= Promise.resolve().then(()=>{
        const coverage=window.FynxCoverage;
        return coverage?.archive?coverage.archive('all',code).first():coverage?.starter?.('all',code);
      }).then(showSaved).catch(()=>{ /* Keep static topic links. */ });
    }
    async function load(){
      let result;
      try{
        result=await (feed?.loadHeadlines
          ?feed.loadHeadlines('all',{edition:code,force})
          :window.FynxTerminalData?.loadBriefing?.({edition:code,force}));
      }catch{ /* Try the shared archive below. */ }
      if(!current())return;
      // The shared adapter can answer just after the loading deadline. A late
      // response is still useful unless a newer request or edition superseded it.
      if(valid(result)){
        // The shared adapter returns its fresh local cache for up to one poll.
        // Keep its provenance until a new edition snapshot actually arrives.
        const fromCache=!force && cache?.fetchedAt && cache.fetchedAt===result.fetchedAt &&
          cache.edition===result.edition && cache.items?.[0]?.title===result.items?.[0]?.title;
        briefing=fromCache?{...result,status:'cached',stale:true}:result;
        renderNews();
        return true;
      }
      if(!valid(briefing))await supplement();
    }
    try{
      if(!valid(briefing)){
        try{cache=feed?.getCachedHeadlines?.('all',{edition:code});}catch{}
        showSaved(cache);
        if(!valid(briefing)){
          loading();
          timer=setTimeout(supplement,2500);
        }
      }
      const updated=await bounded(load()).catch(()=>false);
      if(!current()||updated)return;
      briefing=valid(briefing)?{...briefing,status:'cached',stale:true}:null;
      renderNews();
    }finally{
      clearTimeout(timer);
      if(serial===request)pending='';
    }
  }
  const quoteTime=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
  function renderQuotes(data) {
    const target=$('landingQuoteRows'), instruments=window.FynxTerminalData?.instruments;
    if(!target || !instruments?.length || !window.FynxQuoteDisplay?.landingState)return;
    const loading=!data;
    let count=0;
    for(const [index,item] of instruments.slice(0,5).entries()){
      const q=data?.quotes?.[item.symbol], state=window.FynxQuoteDisplay.landingState(item,q,data);
      const row=node('tr'),name=node('td'),last=node('td'),change=node('td','—');
      row.dataset.symbol=item.symbol;
      name.append(node('strong',item.shortName),node('small',item.name));
      if(state.current && url(q.sourceURL) && q.currency && q.basis){
        count++;
        const digits=['EURUSD=X','GBPUSD=X'].includes(item.symbol)?4:2;
        const a=node('a',q.price.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits}));
        a.href=q.sourceURL;a.target='_blank';a.rel='noopener noreferrer';a.title=q.source+' · '+q.currency;
        const feed=q.delayed?'Delayed'+(Number.isFinite(q.delayMinutes)?' '+q.delayMinutes+' min':''):'Indicative';
        const time=node('time',feed+' · '+quoteTime.format(new Date(q.asOf)));
        time.dateTime=q.asOf;time.title=date(q.asOf);
        last.append(a,node('small',q.currency+' · '+q.source),time);
        const pct=q.changePercent;
        if(Number.isFinite(pct)){
          change.textContent=(pct>0?'▲ ':pct<0?'▼ ':'')+Math.abs(pct).toFixed(2)+'%'+(q.basis==='24 hours'?' 24h':'');
          change.className=pct>0?'nr-positive':pct<0?'nr-negative':'';
          change.title=q.basis;
        }
      }else{
        last.textContent=state.closed?state.market:loading?'Checking…':'Unavailable';
      }
      row.append(name,last,change);
      // Clock checks should not move keyboard focus from an unchanged source link.
      const previous=target.rows[index];
      if(!previous)target.append(row);
      else if(!previous.isEqualNode(row))previous.replaceWith(row);
    }
    while(target.rows.length>Math.min(instruments.length,5))target.deleteRow(-1);
    target.setAttribute('aria-busy',String(loading));
    status('landingQuoteStatus',loading?'Checking market sources…':count
      ?'Research only. Quotes may be delayed. Times are local.'
      :'No recent quotes available. Older prices are hidden.');
  }
  function start(){
    // Use exactly the same validated observation and expiry clock as the ticker.
    if($('landingQuoteRows')){
      document.addEventListener('fynx:terminal-quotes',event=>renderQuotes(event.detail || {}));
      renderQuotes(window.FynxQuoteDisplay?.latest);
    }
    if(!$('landingLiveNews')&&!$('landingHeadlineGrid'))return;
    activeEdition=edition();$('landingMoreNews')?.addEventListener('click',more);refresh();
    document.addEventListener('fynx:edition-change',()=>{
      ++request;pending='';activeEdition=edition();
      limit=CARDS;extras=[];desks=DESKS.slice();reserve=[];photosOnly=false;moreButton();
      briefing=null;visibleStories='';renderedNews='';status('landingMoreStatus','');
      refresh();
    });
    window.addEventListener('online',()=>{if(!document.hidden)refresh(true);});
    function check(){if(document.hidden)return;if(briefing&&recent(50).map(item=>item.url).join('|')!==visibleStories)renderNews();if(Date.now()-lastAttempt>=cadence)refresh();}
    setInterval(check,60000);document.addEventListener('visibilitychange',check);
    window.addEventListener('fynx:news-updated',()=>{if(!document.hidden)refresh();});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
