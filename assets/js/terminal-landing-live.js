/* Public reporting and quotes for the landing page; no sample account figures. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const cadence = 900000, day = 86400000;
  let request = 0, pending = '', activeEdition = '', lastAttempt = 0, briefing = null, visibleStories = '', quoteSnapshotSeen = false;
  const node = (tag, text, className) => {const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;};
  const edition = () => window.FynxEdition?.get() || 'global';
  const label = code => window.FynxEdition?.editions?.find(item=>item.id===code)?.label || code;
  const date = value => new Date(value).toLocaleString([], {month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
  function url(value) {try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&(!u.port||u.port==='443')&&u.hostname.includes('.')&&!u.hostname.endsWith('.local')&&!u.hostname.endsWith('.localhost')&&!/^[\d.]+$/.test(u.hostname)&&!u.hostname.includes(':')?u.href:null;}catch{return null;}}
  // Newest first: today's reporting, then the latest older stories (3 days, a week, a month, then other
  // editions) so the newsroom is never empty. Each story shows its publication time.
  // 21 fills seven complete rows of the three-column newsroom grid.
  // Apply current rules even when reading an older, pre-projection local cache.
  function publicStories(rows) {
    const project=window.FynxRelevance?.present;
    return project ? rows.map(project).filter(item=>item.recommend) : rows;
  }
  function recent(want=21,source=briefing) {
    const seen=new Set(),titles=new Set(),out=[],items=publicStories(source?.items||[]);
    if(source?.schemaVersion===2)return items.filter(item=>{
      const at=Date.parse(item.publishedAt);
      const link=url(item.url),key=String(item.title||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
      if(!link||!key||!item.source||!Number.isFinite(at)||at>Date.now()+300000||Date.now()-at>=7*day||(item.edition&&item.edition!==activeEdition)||seen.has(link)||titles.has(key))return false;
      seen.add(link);titles.add(key);return true;
    }).slice(0,want);
    const legacy=items.slice().sort((a,b)=>(Date.parse(b.publishedAt)||0)-(Date.parse(a.publishedAt)||0));
    for(const anyEdition of [false,true])for(const span of [day,3*day,7*day,30*day]){
      const batch=legacy.filter(item=>{
        const at=Date.parse(item.publishedAt), key=String(item.title || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
        if(!url(item.url)||!key||!item.source||!Number.isFinite(at)||at>Date.now()+300000||Date.now()-at>span||(!anyEdition&&item.edition&&item.edition!==activeEdition)||seen.has(item.url)||titles.has(key))return false;
        seen.add(item.url);titles.add(key);return true;
      });
      out.push(...batch);
      if(out.length>=want)return out.slice(0,want);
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
  const titleKey=item=>String(item.title||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  function pictured(){
    const photoKey=window.FYNXNewsroomMedia?.photoKey;if(!photoKey)return [];
    const seen=new Set(),uses=new Map(),pool=[...recent(50),...publicStories(extras)].filter(item=>{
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
    const pool=pictured();
    photosOnly=pool.length>=ROW;
    if(!photosOnly){reserve=[];deskStory=null;return items.slice(0,CARDS);}
    // The Market Desk below takes the next story, so it has a picture too and repeats nothing above it.
    const cards=pool.slice(0,limit);
    deskStory=pool[limit]||(cards.length>ROW?cards.pop():null);
    reserve=pool.slice(limit+1);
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
    button.hidden=!photosOnly||!(reserve.length||desks.length);
    button.disabled=adding;button.textContent=adding?'Loading more news…':'More news';
  }
  async function more(){
    if(adding||!photosOnly)return;
    adding=true;moreButton();
    const grid=$('landingHeadlineGrid'),place=activeEdition,note=$('landingMoreStatus');let added=0;
    const fill=()=>{const have=onPage();reserve=pictured().filter(item=>!have.has(idOf(item)));};
    fill();
    try{
      while(reserve.length<STEP&&desks.length){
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
  let renderedNews='';
  function renderNews() {
    const target=$('landingLiveNews'), allItems=recent(50), cards=chooseCards(allItems), items=deskStory?[deskStory]:allItems.slice(0,1);
    const lead=$('fw-lead'),story=allItems[0];
    if(lead && story && url(story.url)){
      const a=node('a',story.title);
      a.href=window.FynxCoverage?.href(story)||window.FYNXNewsReaderData?.href(story)||story.url;
      const credit=node('small',story.source+' · '+date(story.publishedAt)+(story.stale?' · Saved coverage':''));
      if(lead.textContent!==credit.textContent+a.textContent)lead.replaceChildren(credit,a);
    }
    if(lead && !story)lead.innerHTML=initialLead;
    visibleStories=allItems.map(item=>item.url).join('|');
    const signature=JSON.stringify([...items,...cards].map(row=>[row.id,row.title,row.url,row.source,row.publishedAt,
      row.kind,row.readerUrl,row.stale,row.status,row.imageUrl,row.imageError,row.imageKind,row.imageCredit]));
    const status=label(activeEdition)+' edition · '+(briefing?.message || 'Coverage could not be refreshed.')+(briefing?.fetchedAt?' Retrieved '+date(briefing.fetchedAt)+'.':'')+' Newest reporting first. Checked every 15 minutes.';
    if(signature===renderedNews && items.length){
      headlineStatus(cards);
      $('landingNewsStatus').textContent=status;
      return;
    }
    renderedNews=signature;
    target.replaceChildren();target.setAttribute('aria-busy','false');
    window.FYNXNewsReaderData?.prefetch(allItems.slice(0,2).filter(item=>!item.desk));
    // Latest Headlines is the primary ordered feed; the workspace below previews one story of its own.
    renderHeadlines(cards);
    moreButton();
    if(!items.length){target.append(node('p','The FYNX Newsroom follows named publishers and official sources for the '+label(activeEdition)+' edition.','fw-live-status'));const a=node('a','Explore the News desk →');a.href='/news';target.append(a);}
    for(const item of items)renderDesk(item);
    $('landingNewsStatus').textContent=status;
  }
  // The Market Desk story, with its own photo when the page has stories with photos.
  function renderDesk(item){
      const target=$('landingLiveNews');target.replaceChildren();
      if(photosOnly&&item.imageError!=='editorial_review'){
        const photo=window.FYNXNewsroomMedia?.canonicalFigure?.(item)||null;
        if(photo){const link=node('a',undefined,'fw-desk-pic');link.href=window.FynxCoverage?.href(item)||window.FYNXNewsReaderData?.href(item)||'/news/article';link.tabIndex=-1;link.setAttribute('aria-hidden','true');link.append(photo);target.append(link);watch(target);}
      }
      const article=node('article',undefined,'fw-live-story'), a=node('a',item.title), title=node('h4'), time=node('time',date(item.publishedAt));
      article.dataset.articleId=item.articleId||item.id||'';
      a.href=window.FynxCoverage?.href(item)||window.FYNXNewsReaderData?.href(item)||'/news/article';title.append(a);time.dateTime=item.publishedAt;
      article.append(node('span',item.kind==='official-release'?'Official release · '+item.source:item.source,'fw-live-source'),title,time);
      if(item.stale || item.status==='cached')article.append(node('span',' · Saved coverage','fw-live-source'));
      target.append(article);
  }
  const initialLead=$('fw-lead')?.innerHTML||'';
  const staticDesks=document.getElementById('landingHeadlineGrid')?.innerHTML||'';
  const staticQuotes=document.getElementById('landingQuoteRows')?.innerHTML||'';
  function headlineStatus(items){
    const status=$('landingHeadlineStatus');
    if(status)status.textContent=(items[0]?.desk?'Global coverage':label(activeEdition)+' edition')+' · Newest first'+' · Checks every 15 minutes'+(briefing?.fetchedAt?' · Retrieved '+date(briefing.fetchedAt):'')+(briefing?.stale||briefing?.status==='cached'?' · Saved coverage':briefing?.status==='unavailable'?' · Sources unavailable':briefing?.partial?' · Partly refreshed':'')+'.';
  }
  function headlineCard(item,index) {
    const article=node('article',undefined,'fw-headline'),title=node('h3'),link=node('a',item.title),time=node('time',date(item.publishedAt));
    article.dataset.articleId=item.articleId||item.id||'';
    link.href=window.FynxCoverage?.href(item)||window.FYNXNewsReaderData?.href(item)||'/news/article';title.append(link);time.dateTime=item.publishedAt;
    if(item.imageError==='editorial_review'){
      const desk=item.desk || item.category;
      const topic=desk && desk!=='all' ? window.FynxRelevance?.deskLabel(desk) : 'News';
      article.append(node('span',[topic,item.reportingType].filter(Boolean).join(' · '),'fw-eyebrow'));
      if(item.imageCredit)article.append(node('span',item.imageCredit,'fw-live-source'));
    }
    const pic=item.imageError==='editorial_review'?null:window.FYNXNewsroomMedia?.cardImage?.(item,index===0);if(pic){const link2=node('a');link2.href=link.href;link2.tabIndex=-1;link2.setAttribute('aria-hidden','true');link2.className='fw-headline-pic';link2.append(pic);article.append(link2);}
    const credit=window.FYNXNewsroomMedia?.attribution?.(item);if(credit)article.append(credit);
    article.append(node('p',item.kind==='official-release'?'Official release · '+item.source:item.source,'fw-headline-source'),title,time);
    if(item.stale||item.status==='cached')article.append(node('span','Saved coverage','fw-headline-saved'));
    return article;
  }
  function renderHeadlines(items) {
    const grid=$('landingHeadlineGrid');if(!grid)return;
    const articles=items.map(headlineCard);
    if(!articles.length){grid.innerHTML=staticDesks;grid.setAttribute('aria-busy','false');return;}
    watch(grid);
    grid.replaceChildren(...articles);grid.setAttribute('aria-busy','false');
    headlineStatus(items);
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
  function failedBriefing(){
    if($('fw-retry'))$('fw-retry').hidden=false;
    $('landingLiveNews')?.setAttribute('aria-busy','false');
    $('landingHeadlineGrid')?.setAttribute('aria-busy','false');
    if(!briefing?.items?.length && $('landingLiveNews'))$('landingLiveNews').textContent='Reporting unavailable. Retry the briefing or browse the newsroom.';
    if($('landingHeadlineStatus'))$('landingHeadlineStatus').textContent=briefing?.items?.length
      ? 'Refresh unavailable. Showing previous reporting with original dates.'
      : 'Briefing unavailable. Browse the newsroom or try again.';
  }
  async function refresh(force=false) {
    const code=edition();if(pending===code)return;pending=code;lastAttempt=Date.now();const serial=++request;
    if($('fw-retry'))$('fw-retry').hidden=true;
    const valid=value=>value && (!value.edition || value.edition===code) && recent(1,value).length>0;
    const backup=!briefing?.items?.length
      ? bounded(Promise.resolve().then(()=>window.FynxCoverage?.starter?.('all',code))).catch(()=>null)
      : null;
    try{
      let result=await bounded(window.FYNXMarketIntelligenceData?.loadHeadlines
        ?window.FYNXMarketIntelligenceData.loadHeadlines('all',{edition:code,force})
        :window.FynxTerminalData.loadBriefing({edition:code,force})).catch(()=>null);
      if(serial!==request||code!==edition())return;
      if(!valid(result) && backup)result=await backup;
      if(serial!==request||code!==edition())return;
      if(!valid(result))return failedBriefing();
      briefing=result;renderNews();
    }catch{
      if(serial!==request||code!==edition())return;
      briefing=briefing?{...briefing,status:'cached',stale:true,message:'Refresh unavailable. Dated saved coverage is shown.'}:{items:[],message:'Coverage could not be refreshed.'};renderNews();
      failedBriefing();
    }finally{if(serial===request)pending='';}
  }
  function snapshot() {
    const target=$('fw-snapshot'), row=$('landingQuoteRows')?.querySelector('tr[data-symbol="SPY"]');
    const time=row?.querySelector('time'), price=row?.querySelector('td a');
    if(!target || !time || !price)return;
    const saved=row.hasAttribute('data-fynx-static') || row.hasAttribute('data-saved');
    const archive = row.hasAttribute('data-fynx-static');
    const quote = {symbol:'SPY',asOf:time.dateTime,source:'Yahoo Finance',delayed:true};
    const sourceTime = archive && window.FynxQuoteDisplay?.description
      ? window.FynxQuoteDisplay.description(quote,{symbol:'SPY'})
      : time.textContent;
    target.textContent=['Market snapshot → SPY',price.textContent,'USD',saved?'Saved':'',sourceTime].filter(Boolean).join(' · ');
  }
  function renderQuotes(data) {
    if(!data?.quotes || !window.FynxTerminalData.instruments.some(instrument=>data.quotes[instrument.symbol])) throw Error('No verified quotes available.');
    const target=$('landingQuoteRows'),previous=new Map([...target.querySelectorAll('tr[data-symbol]')].map(row=>[row.dataset.symbol,row]));target.replaceChildren();
    for(const instrument of window.FynxTerminalData.instruments.slice(0,5)){
      const row=node('tr'),name=node('td'),last=node('td'),change=node('td'),q=data.quotes[instrument.symbol];
      // One missing instrument keeps its last dated price instead of an empty row.
      const kept=!q&&previous.get(instrument.symbol);if(kept){
        if(!kept.hasAttribute('data-saved')){
          kept.dataset.saved='';
          const time=kept.querySelector('time');
          if(time)time.prepend('Previous observation · ');
        }
        target.append(kept);continue;
      }
      row.dataset.symbol=instrument.symbol;
      name.append(node('strong',instrument.shortName),node('small',instrument.name));
      if(q){
        const a=node('a',q.price.toLocaleString('en-US',{minimumFractionDigits:['EURUSD=X','GBPUSD=X'].includes(q.symbol)?4:2,maximumFractionDigits:['EURUSD=X','GBPUSD=X'].includes(q.symbol)?4:2}));a.href=q.sourceURL;a.target='_blank';a.rel='noopener noreferrer';a.title=q.source+' · '+q.currency;
        const time=node('time',window.FynxQuoteDisplay?.description(q,instrument,data.stale) || new Date(q.asOf).toLocaleString());time.dateTime=q.asOf;
        last.append(a,node('small',q.currency+' · '+q.source),time);
        change.textContent=q.changePercent===null?'—':`${q.changePercent>0?'▲ ':q.changePercent<0?'▼ ':''}${Math.abs(q.changePercent).toFixed(2)}%${q.basis==='24 hours'?' 24h':''}`;change.className=q.changePercent>0?'nr-positive':q.changePercent<0?'nr-negative':'';change.title=q.basis;
      }else{last.textContent='—';change.textContent='—';}
      row.append(name,last,change);target.append(row);
    }
    snapshot();
    quoteSnapshotSeen = true;
    $('landingQuoteStatus').textContent=(data.stale?'Saved quotes. ':'')+'Global indicative instruments for research, not for placing orders. ETFs are fund prices. Quote times are local. Changes follow each source’s comparison period. Checks every 15 minutes.';
  }
  function start(){
    if(!$('landingLiveNews')||!window.FynxTerminalData)return;
    snapshot();
    $('fw-retry')?.addEventListener('click',()=>refresh(true));
    activeEdition=edition();$('landingMoreNews')?.addEventListener('click',more);refresh();
    const quotes=()=>Promise.resolve().then(()=>window.FynxTerminalData.loadQuotes()).then(renderQuotes).catch(()=>{
      if (quoteSnapshotSeen) {
        const first=$('landingQuoteRows')?.querySelector('tr[data-symbol="SPY"]');
        if(first)first.dataset.saved='';
        snapshot();
        $('landingQuoteStatus').textContent='Quote refresh failed. Previously loaded quote values remain visible and may be out of date. Check their source timestamps or retry in the research heat map.';
      } else {
        $('landingQuoteRows').innerHTML=staticQuotes;
        $('landingQuoteStatus').textContent='Saved prices, each with its own date. They refresh automatically when the live feed answers. For research, not for placing orders.';
      }
    });quotes();
    document.addEventListener('fynx:terminal-quotes',event=>{try{renderQuotes(event.detail);}catch{/* [site-qa] run 112: an empty snapshot keeps the existing rows/status (set by quotes() above) instead of throwing an uncaught error */}});
    document.addEventListener('fynx:edition-change',()=>{activeEdition=edition();limit=CARDS;extras=[];desks=DESKS.slice();reserve=[];photosOnly=false;moreButton();++request;pending='';briefing=null;visibleStories='';renderedNews='';if($('fw-lead'))$('fw-lead').innerHTML=initialLead;$('landingLiveNews').replaceChildren(node('p','Checking '+label(activeEdition)+' reporting…'));$('landingLiveNews').setAttribute('aria-busy','true');$('landingNewsStatus').textContent='Checking published sources for the selected edition.';const grid=$('landingHeadlineGrid');if(grid){grid.innerHTML=staticDesks;}if($('landingHeadlineStatus'))$('landingHeadlineStatus').textContent='Checking published sources for the '+label(activeEdition)+' edition.';refresh();});
    function check(){if(document.hidden)return;if(briefing&&recent(50).map(item=>item.url).join('|')!==visibleStories)renderNews();if(Date.now()-lastAttempt>=cadence)refresh();quotes();}
    setInterval(check,60000);document.addEventListener('visibilitychange',check);
    window.addEventListener('fynx:news-updated',()=>{if(!document.hidden)refresh();});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
