/* Public reporting and quotes for the landing page; no sample account figures. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const cadence = 900000, day = 86400000;
  let request = 0, pending = '', activeEdition = '', lastAttempt = 0, briefing = null, visibleStories = '', quoteSnapshotSeen = false;
  const node = (tag, text, className) => {const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;};
  const edition = () => window.FynxEdition?.get() || 'global';
  const label = code => window.FynxEdition?.editions?.find(item=>item.id===code)?.label || code;
  const date = value => new Date(value).toLocaleString([], {month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
  function url(value) {try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&(!u.port||u.port==='443')&&u.hostname.includes('.')&&!u.hostname.endsWith('.local')&&!u.hostname.endsWith('.localhost')&&!/^[\d.]+$/.test(u.hostname)&&!u.hostname.includes(':')?u.href:null;}catch{return null;}}
  // Newest first: today's reporting, then the latest older stories (3 days, a week, a month, then other
  // editions) so the newsroom is never empty. Each story shows its publication time.
  // 21 fills seven complete rows of the three-column newsroom grid.
  function recent(want=21) {
    const seen=new Set(),titles=new Set(),out=[],items=briefing?.items||[];
    if(briefing?.schemaVersion===2)return items.filter(item=>{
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
  let renderedNews='';
  function renderNews() {
    const target=$('landingLiveNews'), allItems=recent(), items=allItems.slice(0,1);
    visibleStories=allItems.map(item=>item.url).join('|');
    const signature=JSON.stringify(allItems.slice(0,9).map(row=>[row.id,row.title,row.url,row.source,row.publishedAt,
      row.kind,row.readerUrl,row.stale,row.status,row.imageUrl,row.imageError,row.imageKind,row.imageCredit]));
    const status=label(activeEdition)+' edition · '+(briefing?.message || 'Coverage could not be refreshed.')+(briefing?.fetchedAt?' Retrieved '+date(briefing.fetchedAt)+'.':'')+' Newest reporting first. Checked every 15 minutes.';
    if(signature===renderedNews && items.length){
      headlineStatus(allItems);
      $('landingNewsStatus').textContent=status;
      return;
    }
    renderedNews=signature;
    target.replaceChildren();target.setAttribute('aria-busy','false');
    window.FYNXNewsReaderData?.prefetch(allItems.slice(0,2).filter(item=>!item.desk));
    // Latest Headlines is the primary ordered feed; the workspace below keeps
    // its independent preview of the first story.
    renderHeadlines(allItems.slice(0,9));
    const photo=window.FYNXNewsroomMedia?.createFigure('markets',{story:allItems[0]});if(photo)target.append(photo);
    if(!items.length){target.append(node('p','The FYNX Newsroom follows named publishers and official sources for the '+label(activeEdition)+' edition.','fw-live-status'));const a=node('a','Explore the News desk →');a.href='/news';target.append(a);}
    for(const item of items){
      const article=node('article',undefined,'fw-live-story'), a=node('a',item.title), title=node('h4'), time=node('time',date(item.publishedAt));
      article.dataset.articleId=item.articleId||item.id||'';
      a.href=window.FynxCoverage?.href(item)||window.FYNXNewsReaderData?.href(item)||'/news/article';title.append(a);time.dateTime=item.publishedAt;
      article.append(node('span',item.kind==='official-release'?'Official release · '+item.source:item.source,'fw-live-source'),title,time);
      if(item.stale || item.status==='cached')article.append(node('span',' · Saved coverage','fw-live-source'));
      target.append(article);
    }
    $('landingNewsStatus').textContent=status;
  }
  const staticDesks=document.getElementById('landingHeadlineGrid')?.innerHTML||'';
  const staticQuotes=document.getElementById('landingQuoteRows')?.innerHTML||'';
  function headlineStatus(items){
    const status=$('landingHeadlineStatus');
    if(status)status.textContent=(items[0]?.desk?'Global coverage':label(activeEdition)+' edition')+' · Newest first · Checks every 15 minutes'+(briefing?.fetchedAt?' · Retrieved '+date(briefing.fetchedAt):'')+(briefing?.stale||briefing?.status==='cached'?' · Saved coverage':briefing?.status==='unavailable'?' · Sources unavailable':briefing?.partial?' · Partly refreshed':'')+'.';
  }
  function renderHeadlines(items) {
    const grid=$('landingHeadlineGrid');if(!grid)return;
    const articles=items.map((item,index)=>{
      const article=node('article',undefined,'fw-headline'),title=node('h3'),link=node('a',item.title),time=node('time',date(item.publishedAt));
      article.dataset.articleId=item.articleId||item.id||'';
      link.href=window.FynxCoverage?.href(item)||window.FYNXNewsReaderData?.href(item)||'/news/article';title.append(link);time.dateTime=item.publishedAt;
      const pic=window.FYNXNewsroomMedia?.cardImage?.(item,index===0);if(pic){const link2=node('a');link2.href=link.href;link2.tabIndex=-1;link2.setAttribute('aria-hidden','true');link2.className='fw-headline-pic';link2.append(pic);article.append(link2);}
      const credit=window.FYNXNewsroomMedia?.attribution?.(item);if(credit)article.append(credit);
      article.append(node('p',item.kind==='official-release'?'Official release · '+item.source:item.source,'fw-headline-source'),title,time);
      if(item.stale||item.status==='cached')article.append(node('span','Saved coverage','fw-headline-saved'));
      return article;
    });
    if(!articles.length){grid.innerHTML=staticDesks;grid.setAttribute('aria-busy','false');return;}
    grid.replaceChildren(...articles);grid.setAttribute('aria-busy','false');
    headlineStatus(items);
  }
  async function refresh(force=false) {
    const code=edition();if(pending===code)return;pending=code;lastAttempt=Date.now();const serial=++request;
    const backup=!briefing?.items?.length ? window.FynxCoverage?.starter?.('all',code) : null;
    try{
      let result=window.FYNXMarketIntelligenceData?.loadHeadlines
        ?await window.FYNXMarketIntelligenceData.loadHeadlines('all',{edition:code,force})
        :await window.FynxTerminalData.loadBriefing({edition:code,force});
      if(serial!==request||code!==edition())return;
      if(!result?.items?.length && briefing?.items?.length)return;
      if(!result?.items?.length && backup)result=await backup || result;
      if(serial!==request||code!==edition())return;
      briefing=result.edition&&result.edition!==code?{items:[],message:'The selected edition could not be loaded.'}:result;renderNews();
    }catch{
      if(serial!==request||code!==edition())return;
      briefing=briefing?{...briefing,status:'cached',stale:true,message:'Refresh unavailable. Dated saved coverage is shown.'}:{items:[],message:'Coverage could not be refreshed.'};renderNews();
    }finally{if(serial===request)pending='';}
  }
  function renderQuotes(data) {
    if(!data?.quotes || !window.FynxTerminalData.instruments.some(instrument=>data.quotes[instrument.symbol])) throw Error('No verified quotes available.');
    const target=$('landingQuoteRows');target.replaceChildren();
    for(const instrument of window.FynxTerminalData.instruments.slice(0,5)){
      const row=node('tr'),name=node('td'),last=node('td'),change=node('td'),q=data.quotes[instrument.symbol];
      name.append(node('strong',instrument.shortName),node('small',instrument.name));
      if(q){
        const a=node('a',q.price.toLocaleString('en-US',{minimumFractionDigits:['EURUSD=X','GBPUSD=X'].includes(q.symbol)?4:2,maximumFractionDigits:['EURUSD=X','GBPUSD=X'].includes(q.symbol)?4:2}));a.href=q.sourceURL;a.target='_blank';a.rel='noopener noreferrer';a.title=q.source+' · '+q.currency;
        const time=node('time',window.FynxQuoteDisplay?.description(q,instrument,data.stale) || new Date(q.asOf).toLocaleString());time.dateTime=q.asOf;
        last.append(a,node('small',q.currency+' · '+q.source),time);
        change.textContent=q.changePercent===null?'—':`${q.changePercent>0?'▲ ':q.changePercent<0?'▼ ':''}${Math.abs(q.changePercent).toFixed(2)}%${q.basis==='24 hours'?' 24h':''}`;change.className=q.changePercent>0?'nr-positive':q.changePercent<0?'nr-negative':'';change.title=q.basis;
      }else{last.textContent='—';change.textContent='—';}
      row.append(name,last,change);target.append(row);
    }
    quoteSnapshotSeen = true;
    $('landingQuoteStatus').textContent=(data.stale?'Saved quotes. ':'')+'Global indicative instruments, independent of your news edition. ETFs are fund prices. Quote times are local. Changes follow each source’s comparison period. Checks every 15 minutes.';
  }
  function start(){
    if(!$('landingLiveNews')||!window.FynxTerminalData)return;
    activeEdition=edition();refresh();
    const quotes=()=>Promise.resolve().then(()=>window.FynxTerminalData.loadQuotes()).then(renderQuotes).catch(()=>{
      if (quoteSnapshotSeen) {
        $('landingQuoteStatus').textContent='Quote refresh failed. Previously loaded quote values remain visible and may be out of date. Check their source timestamps or retry in the research heat map.';
      } else {
        $('landingQuoteRows').innerHTML=staticQuotes;
        $('landingQuoteStatus').textContent='Prices refresh automatically. Open the research heat map for the full market view.';
      }
    });quotes();
    document.addEventListener('fynx:terminal-quotes',event=>{try{renderQuotes(event.detail);}catch{/* [site-qa] run 112: an empty snapshot keeps the existing rows/status (set by quotes() above) instead of throwing an uncaught error */}});
    document.addEventListener('fynx:edition-change',()=>{activeEdition=edition();++request;pending='';briefing=null;visibleStories='';renderedNews='';$('landingLiveNews').replaceChildren(node('p','Checking '+label(activeEdition)+' reporting…'));$('landingLiveNews').setAttribute('aria-busy','true');$('landingNewsStatus').textContent='Checking published sources for the selected edition.';const grid=$('landingHeadlineGrid');if(grid){grid.innerHTML=staticDesks;}if($('landingHeadlineStatus'))$('landingHeadlineStatus').textContent='Checking published sources for the '+label(activeEdition)+' edition.';refresh();});
    function check(){if(document.hidden)return;if(briefing&&recent().map(item=>item.url).join('|')!==visibleStories)renderNews();if(Date.now()-lastAttempt>=cadence)refresh();quotes();}
    setInterval(check,60000);document.addEventListener('visibilitychange',check);
    window.addEventListener('fynx:news-updated',()=>{if(!document.hidden)refresh();});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
