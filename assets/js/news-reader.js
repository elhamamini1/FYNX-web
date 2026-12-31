/* Source-backed reading, with explicit evidence limits and stable reading state. */
(function () {
  'use strict';
  const root = document.querySelector('[data-news-reader]');
  if (!root || root.dataset.readerReady) return;
  root.dataset.readerReady = 'true';
  const $ = selector => root.querySelector(selector);
  const HOUR = 3600000, cadence = 5 * 60000;
  const params = new URLSearchParams(location.search);
  let originalEdition = params.get('edition') || window.FynxEdition?.get() || 'us';
  const options = {id:params.get('id') || '', edition:originalEdition, category:params.get('category') || 'all'};
  if (params.get('symbol')) options.symbol = params.get('symbol');
  const sourceURL = safeURL(params.get('url'));
  const desk=params.get('desk');
  const resolveShared = !desk && (!!sourceURL || !params.has('edition'));
  let current = null, pendingUpdate = null, request = 0, loading = false, timer = null, lastCheck = 0, lastAttempt = 0, refreshUnavailable = false;
  let sharing = false, markedOpened = false, shared=null, imageExpiryTimer=null;
  const preferenceKey = 'fynx:reader-preferences:v1';
  let preferences = {size:'standard',focus:false};
  const labels = {all:'News',stocks:'Markets',forex:'Currencies',crypto:'Digital assets',macro:'Economics',commodities:'Commodities',finance:'Finance',economics:'Economics',technology:'Technology',politics:'Politics & Policy',industries:'Industries',energy:'Energy',world:'World',analysis:'Analysis',official:'Official sources'};
  const sections = {stocks:'markets',finance:'finance',economics:'economics',macro:'economics',technology:'technology',politics:'politics',industries:'industries',energy:'energy',world:'world'};
  const coverageLabels = {'source-text':'Source text reviewed','publisher-excerpt':'Publisher excerpt reviewed','headline-only':'Headline only'};
  const text = (value, length=1200) => typeof value === 'string' ? value.replace(/\s+/g,' ').trim().slice(0,length) : '';
  function node(tag, value, className) { const el=document.createElement(tag); if(value !== undefined)el.textContent=value;if(className)el.className=className;return el; }
  function safeURL(value) {
    try {
      const url=new URL(value);
      if(url.protocol!=='https:'||url.username||url.password||(url.port&&url.port!=='443')||!url.hostname.includes('.')||url.hostname.includes(':')||/^[\d.]+$/.test(url.hostname)||/\.(?:local|localhost|internal)$/.test(url.hostname)||url.href.length>4096)return null;
      return url.href;
    } catch {return null;}
  }
  function time(value) {const at=typeof value==='string'?Date.parse(value):NaN;return Number.isFinite(at)?new Date(at).toLocaleString([], {month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}):'';}
  function labelEdition(code) {return window.FynxEdition?.editions?.find(item=>item.id===code)?.label || code;}
  function deskURL(code) {if(desk && /^[a-z0-9-]+$/.test(desk))return window.FynxSections?.desks[desk]?.path || '/news';const route=sections[options.category];return (route?'/news/'+route:'/news')+'?edition='+encodeURIComponent(code || originalEdition);}
  function syncBackLinks() {const code=window.FynxEdition?.get() || originalEdition;root.querySelectorAll('[data-reader-back]').forEach(link=>{link.href=deskURL(code);});}
  function validate(article) {
    if(!article || article.id!==options.id || !/^[a-f0-9]{64}$/.test(article.id) || !text(article.title) || !text(article.source) || !safeURL(article.sourceUrl) || !time(article.publishedAt) || Date.parse(article.publishedAt)>Date.now()+300000)throw new Error('This story could not be verified.');
    if(article.edition && article.edition!==originalEdition)throw new Error('The source returned a different news edition.');
    if(!Object.hasOwn(coverageLabels,article.coverageLevel))throw new Error('The available source material could not be verified.');
    return article;
  }
  function fingerprint(article,withPhoto=true) {
    const photo=withPhoto?[article.image,article.imageUrl,article.imageWidth,article.imageHeight,article.imageOrigin,
      article.imageStatus,article.imageKind,article.imageProvider,article.imageCredit,article.imagePhotographerURL,article.imageProviderURL]:null;
    return JSON.stringify([article.id,article.title,article.sourceUrl,article.publishedAt,article.coverageLevel,
      article.coverageNote,article.summary,article.keyPoints,article.numbers,article.context,article.questions,
      article.terms,photo,article.related,article.intelligence,article.marketContext,article.report,article.memberDetails,article.editorialUpdatedAt]);
  }
  function currentStory(article) {const age=Date.now()-Date.parse(article.publishedAt);return article.isCurrent!==false&&age>=-300000&&age<=24*HOUR;}
  function contentExpiry(article) {
    if(!article)return NaN;
    // The archive retains metadata only. Never extend publisher text or photo expiry.
    if(desk && article.desk===desk && article.coverageLevel==='headline-only'&&!article.report)return Date.parse(article.publishedAt)+367*24*HOUR;
    const published=Date.parse(article.publishedAt),limit=published+(article.category==='official'?30:7)*24*HOUR;
    return published>0?(article.contentExpiresAt?Math.min(limit,Date.parse(article.contentExpiresAt)):limit):NaN;
  }
  function retained(article) {const expiry=contentExpiry(article);return Number.isFinite(expiry)&&expiry>Date.now();}
  function clearExpired() {
    clearExpiredImages();
    if(!current||retained(current))return;
    window.FynxMembership?.closeReader?.();
    current=null;pendingUpdate=null;
    for(const name of ['preview','summary','points','context','questions','numbers','terms','sources','related','image','research'])$('[data-reader-'+name+']')?.replaceChildren();
    fail('This story’s source material has expired. Check for updates or open current reporting.');
  }
  function status(message) { $('[data-reader-status]').textContent=message; }
  // Keep the headline and original source in the first phone viewport.
  // Move the existing controls together so save, audio and focus keep their state.
  const compact=window.matchMedia?.('(max-width:680px)');
  const tools=node('details',null,'reader-tools');
  tools.append(node('summary','Story tools'));
  function placeTools() {
    const bar=$('.reader-statusbar'), controls=$('.reader-reading-controls');
    if(!bar||!controls)return;
    if(compact?.matches && !tools.isConnected) {
      bar.before(tools);
      tools.append(bar,controls);
      tools.open=!!pendingUpdate||preferences.focus;
    }else if(!compact?.matches&&tools.isConnected)tools.replaceWith(bar,controls);
  }
  placeTools();
  compact?.addEventListener?.('change',placeTools);
  function updateRevisionAction() {
    // Other news refresh buttons are intentionally hidden by shared styling.
    // A reader revision needs an explicit, visible acceptance action.
    if(pendingUpdate&&retained(pendingUpdate))tools.open=true;
    $('[data-reader-refresh]').toggleAttribute('data-reader-update-available',!!pendingUpdate&&retained(pendingUpdate));
  }
  function actionStatus(message) { $('[data-reader-action-status]').textContent=message; }
  function readingPreferences(save=false) {
    root.dataset.readerSize=preferences.size;
    document.body.classList.toggle('reader-focus-view',preferences.focus);
    $('[data-reader-text-size]').value=preferences.size;
    const button=$('[data-reader-focus]');button.setAttribute('aria-pressed',String(preferences.focus));button.textContent=preferences.focus?'Exit focus view':'Focus view';
    if(save&&shared?.sync.uid){shared.save('preferences','default',{reader:preferences}).catch(error=>actionStatus(error.message));return;}
    if(save)try{localStorage.setItem(preferenceKey,JSON.stringify(preferences));}catch{ $('[data-reader-preferences-note]').textContent='Preferences apply for this visit. Browser storage is unavailable.'; }
  }
  function storyURL() {
    if (desk && current) return new URL(current.readerUrl,location.origin).href;
    const url=new URL('/news/article',location.origin);
    url.searchParams.set('id',options.id);
    if(!resolveShared){url.searchParams.set('edition',originalEdition);url.searchParams.set('category',options.category);if(options.symbol)url.searchParams.set('symbol',options.symbol);}
    return url.href;
  }
  function fallbackLink() {
    $('[data-reader-share-fallback]').hidden=false;
    const input=$('[data-reader-share-url]');input.value=storyURL();input.focus();input.select();
    actionStatus('Automatic copying is unavailable. The story link is selected below; copy it using your browser or keyboard.');
  }
  async function copyLink() {
    try {
      if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(storyURL());
      $('[data-reader-share-fallback]').hidden=true;actionStatus('FYNX story link copied.');
    }catch{fallbackLink();}
  }
  async function shareStory() {
    if(!current||sharing)return;
    sharing=true;const button=$('[data-reader-share]');button.disabled=true;
    try {
      if(typeof navigator.share==='function'){
        try{await navigator.share({title:text(current.title,600),url:storyURL()});actionStatus('Story shared.');}
        catch(error){if(error?.name==='AbortError')actionStatus('Sharing cancelled.');else await copyLink();}
      }else await copyLink();
    }finally{sharing=false;button.disabled=!current;}
  }
  function updateStatus(note) {
    updateRevisionAction();
    if(note){status(note);return;}
    if(!current)return;
    if(refreshUnavailable){status('The brief could not be refreshed. The previously prepared source material remains visible with its dates.');return;}
    const checked=lastCheck?time(new Date(lastCheck).toISOString()):time(current.preparedAt);
    status((pendingUpdate?'An updated brief is available. Use “Read updated brief” when you’re ready.':currentStory(current)?'Current reporting · Checks every 5 minutes while open.':'Past coverage · This story is outside the current news window.')+(checked?' Last brief check: '+checked+'.':''));
  }
  function section(name, visible) { $('[data-reader-'+name+'-section]').hidden=!visible;const link=$('[data-reader-'+name+'-link]');if(link)link.hidden=!visible; }
  function preview(article) {
    const host=$('[data-reader-preview]');
    host.replaceChildren();host.hidden=false;
    const limited=article.coverageLevel==='headline-only'||article.reportingType==='Photo';
    const lead=!limited && text(article.summary,1800)!==text(article.title) && text(article.summary,1800);
    const detail=lead && (article.keyPoints||[]).find(row=>text(row?.text)&&text(row.text)!==lead);
    const source=text(article.source,150);
    host.append(node('div',article.reportingType==='Photo'?'Photo · '+(text(article.imageCredit,180)||'Rights under review'):
      (lead?'Source excerpt · ':'Headline only · ')+source,'reader-section-label'));
    if(lead){
      // Recast only complete, narrow quantitative statements. Retain dates
      // and qualifiers, and leave everything else as an attributed excerpt.
      const fact=/^The (supplier|company|group|manufacturer|automaker|bank) (increased|reduced) (annual|quarterly|monthly) (output|shipments|deliveries|sales|production|revenue) by (\d+(?:\.\d+)?(?: percent|%))( as [^.]{3,85})?\.$/i.exec(lead);
      if(fact)host.firstChild.textContent='FYNX summary · '+source;
      const summary=fact?source+' reported that the '+fact[1].toLowerCase()+'’s '+fact[3]+' '+fact[4]+
        (fact[2].toLowerCase()==='increased'?' rose ':' fell ')+fact[5]+(fact[6]||'')+'.':lead;
      host.append(node('h2','In brief'),node('p',summary));
      // These are original definitions of the measures in the supplied
      // excerpt. Don't infer a move, outlook or cause from a headline.
      const guide=[
        [/\b(?:production|output|deliveries|shipments?)\b/i,'Output and deliveries measure volume. To check the impact on profit, compare selling prices and costs for the same period.'],
        [/\b(?:sales|revenue)\b/i,'Revenue measures sales before expenses. Check the margin for the same period to see how much reached operating profit.'],
        [/\b(?:basis points?|bps)\b/i,'One basis point equals 0.01 percentage points. The cost to a borrower also depends on when the loan rate resets.'],
        [/\b(?:quarterly earnings|net income|profit)\b/i,'Profit can include one-time gains. Compare it with operating cash flow for the same period.'],
        [/\binflation\b/i,'Slower inflation means prices rise more slowly. A fall in the price level would require a negative rate over the same period.'],
        [/\b(?:tariffs?|import duties)\b/i,'Import duties affect the cost of goods at the border. How much reaches customers depends on how importers adjust prices.']
      ].find(([test])=>test.test(lead));
      if(guide)host.append(node('small','FYNX context'),node('p',guide[1]));
      if(detail)host.append(node('h3','Key takeaways'),node('p',text(detail.text,900)));
    }else if(article.reportingType==='Photo'){
      host.append(node('p','Open the publisher’s photo page for the original caption and credit.'));
    }else{
      host.append(node('p','Only the headline and publication details are available from '+source+'.'));
    }
    const links=node('nav');links.setAttribute('aria-label','Research this report');
    const search=node('a','Find related reporting');
    search.href='/news/search?'+new URLSearchParams({q:text(article.title,90)});
    const topic=node('a','Browse '+(labels[options.category]||'News'));topic.href=deskURL(originalEdition);
    const research=node('a','Research desk');research.href='/tools/research-desk';
    links.append(search,topic,research);host.append(links);
    const extra=article.memberDetails;
    const comparison=extra?.comparisons?.find(c=>text(c?.name)&&time(c.asOf));
    const sample=comparison?'Compare '+text(comparison.name,80)+' over one and three sessions through '+time(comparison.asOf)+'.':
      extra?.reports?'Compare this report with '+extra.reports+' additional publisher '+(extra.reports===1?'account.':'accounts.'):
      extra?.points>0||(!extra&&lead&&article.keyPoints?.length>1)?'Read the remaining source evidence from '+source+'.':
      lead&&text(extra?.terms?.[0])?'See how FYNX defines “'+text(extra.terms[0],80)+'” in this report.':'';
    return lead?sample:'';
  }
  function metadata(article) {
    const host=$('[data-reader-meta]'), publisher=node('details');
    publisher.className='reader-credit';
    publisher.append(node('summary','Reporting credit'),node('span',text(article.source,150)));
    const publication=node('time','Published '+time(article.publishedAt));publication.dateTime=article.publishedAt;
    host.replaceChildren(publication,node('span',labelEdition(originalEdition)+' edition'),node('span',currentStory(article)?'Current coverage':'Past coverage'),publisher);
    const revision=Date.parse(article.editorialUpdatedAt);
    if(revision>Date.parse(article.publishedAt)&&revision<=Date.now()){
      const updated=node('time','Updated '+time(article.editorialUpdatedAt));
      updated.dateTime=article.editorialUpdatedAt;host.append(updated);
    }
    const original=node('a','Read original at '+text(article.source,150));
    original.href=safeURL(article.publisherURL)||safeURL(article.sourceUrl);
    original.dataset.readerOriginal='';original.target='_blank';original.rel='noopener noreferrer';
    host.append(original);
    const deck=$('[data-reader-deck]');
    const limited=article.coverageLevel==='headline-only';
    const extra=reportDetails(article);
    deck.textContent=text(article.source,150)+' · '+(limited?
      (extra.additional.length||extra.comparisons.length?'FYNX coverage':'Headline only'):'FYNX brief');
    const check=$('[data-reader-check]');check.replaceChildren();
    const detail=[['Publisher',text(article.source,150)],['Material available',coverageLabels[article.coverageLevel]],['Published',time(article.publishedAt)],['Brief prepared',time(article.preparedAt)],['Coverage',currentStory(article)?'Within the current news window':'Outside the current news window']];
    for(const [term,value] of detail){if(!value)continue;const row=node('div');row.append(node('dt',term),node('dd',value));check.append(row);}
    $('[data-reader-check-note]').textContent=limited?'Only the headline and publication details were available from this publisher. Other reporting and market data are credited separately.':'FYNX distinguishes the reported facts from market observations and analysis.';
  }
  // Version 2 supplies the exact image selected by the shared newsroom. Legacy
  // media still requires its article-bound rights metadata; neither path scrapes.
  function approvedImage(article, parentExpiry=Infinity) {
    if(window.FynxRelevance?.present?.(article)?.imageError==='editorial_review')return null;
    if(article&&Object.prototype.hasOwnProperty.call(article,'imageUrl')){
      const url=typeof article.imageUrl==='string'&&safeURL(article.imageUrl)?article.imageUrl:null;
      const source=safeURL(article.sourceUrl),expires=Math.min(contentExpiry(article),parentExpiry);
      if(!url||!source||!Number.isFinite(expires)||expires<=Date.now())return null;
      if(article.imageKind==='illustrative'){
        try{const photo=new URL(url),person=new URL(article.imagePhotographerURL),provider=new URL(article.imageProviderURL);if(article.imageProvider!=='unsplash'||photo.hostname!=='images.unsplash.com'||!photo.searchParams.get('ixid')||![person,provider].every(u=>u.protocol==='https:'&&u.hostname==='unsplash.com'&&!u.username&&!u.password&&!u.port)||!text(article.imageCredit,180))return null;}catch{return null;}
        return {url,source:article.imagePhotographerURL,providerURL:article.imageProviderURL,expires,kind:'illustrative',credit:text(article.imageCredit,180),alt:'Illustrative photography for '+text(article.title,500)};
      }
      return {url,source,expires,kind:'preview',credit:text(article.source,160),alt:'Publisher preview for '+text(article.title,500)};
    }
    const image=article?.image;
    if(!image||typeof image!=='object'||Array.isArray(image))return null;
    const id=article.id||article.articleId, source=safeURL(article.sourceUrl), imageSource=safeURL(image.sourceURL||image.sourceUrl);
    const url=safeURL(image.url),licenseURL=safeURL(image.licenseURL||image.licenseUrl),credit=text(image.credit,300),license=text(image.license,100);
    const licenses={'https://creativecommons.org/licenses/by/4.0/':'CC BY 4.0','https://creativecommons.org/licenses/by-sa/4.0/':'CC BY-SA 4.0','https://creativecommons.org/publicdomain/zero/1.0/':'CC0'};
    const expires=typeof image.expiresAt==='string'?Date.parse(image.expiresAt):NaN,limit=Math.min(contentExpiry(article),parentExpiry);
    if(!/^[a-f0-9]{64}$/.test(id||'')||image.articleID!==id||!source||imageSource!==source||!url||!licenseURL||licenses[licenseURL]!==license||!credit||image.credit.length>300||!Number.isFinite(expires)||!Number.isFinite(limit)||expires<=Date.now()||expires>limit||expires>Date.now()+30*24*HOUR)return null;
    if([image.width,image.height].some(value=>value!=null&&(!Number.isInteger(value)||value<1||value>10000)))return null;
    const kind=image.kind||'source',caption=text(image.caption,600),sourcePage=safeURL(image.sourcePage);
    if(!['source','article','context'].includes(kind)||(kind==='context'&&(!caption||typeof image.caption!=='string'||image.caption.length>600||!sourcePage)))return null;
    return {url,source,licenseURL,license,credit,expires,kind,caption,sourcePage,alt:text(image.alt,300)||(kind==='context'?'Illustrative photo · '+caption:'Article image for '+text(article.title,500))};
  }
  function imageFigure(article, {compact=false,parentExpiry=Infinity}={}) {
    const image=approvedImage(article,parentExpiry);if(!image)return null;
    const media=window.FYNXNewsroomMedia;
    if(media?.storyPhoto && !media.storyPhoto(image.url,article.id||article.articleId))return null;
    const key=media?.photoKey?.(image.url)||image.url;
    if(compact && [...root.querySelectorAll('[data-reader-image-expiry] img')].some(img=>(media?.photoKey?.(img.src)||img.src)===key))return null;
    const figure=node('figure',undefined,compact?'reader-related-photo':'reader-approved-photo'),img=node('img');
    figure.dataset.readerImageExpiry=String(image.expires);
    img.alt=image.alt;img.loading=compact?'lazy':'eager';img.decoding='async';img.referrerPolicy='no-referrer';
    if(!compact)img.fetchPriority='high';
    const context=image.kind==='context';
    if(context){figure.dataset.readerImageKind='context';img.style.objectFit='contain';}
    const preview=image.kind==='preview',illustrative=image.kind==='illustrative';
    const caption=node('figcaption');caption.append(node('strong',illustrative?'Illustrative photography: ':preview?'Publisher preview: ':context?'Illustrative photo · ':'Source image: '));
    if(context)caption.append(image.caption+' Photo: '+image.credit+' · ');
    const source=node(context||illustrative?'a':'span',context?'Original image source':illustrative?'Photo by '+image.credit:image.credit);if(context||illustrative){source.href=context?image.sourcePage:image.source;source.target='_blank';source.rel='noopener noreferrer';}
    caption.append(source);
    if(illustrative){const provider=node('a','Unsplash');provider.href=image.providerURL;provider.target='_blank';provider.rel='noopener noreferrer';caption.append(' · ',provider);}
    if(!preview&&!illustrative){const rights=node('a',image.license);rights.href=image.licenseURL;rights.target='_blank';rights.rel='noopener noreferrer';caption.append(' · ',rights);}
    img.addEventListener('error',()=>{figure.remove();scheduleImageExpiry();},{once:true});
    img.src=image.url;figure.append(img,caption);return figure;
  }
  // Use the same validated observations as the brief. This makes the
  // comparison readable without waiting for another image or chart service.
  function marketFigure(article) {
    const quote=reportDetails(article).comparisons[0],rows=quote?.observations;
    if(!Array.isArray(rows)||rows.length!==4||rows[0]?.date!==quote.from||rows[3]?.date!==quote.to||
      rows[0]?.close!==quote.base||rows[2]?.close!==quote.previous||rows[3]?.close!==quote.price||
      rows.some((r,i)=>!Number.isFinite(r?.close)||r.close<=0||!/^\d{4}-\d\d-\d\d$/.test(r.date)||
        !Number.isFinite(Date.parse(r.date))||i>0&&r.date<=rows[i-1].date))return null;
    const values=rows.map(r=>r.close),low=Math.min(...values),high=Math.max(...values);
    const unit=quote.symbol.startsWith('^')?'':'$';
    const labels=rows.map(r=>({date:new Date(r.date).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}),
      value:unit+r.close.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}));
    const svg=(tag,attrs,value)=>{
      const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
      for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
      if(value!==undefined)el.textContent=value;
      return el;
    };
    const figure=node('figure'),name=text(quote.name,120);
    figure.dataset.readerImageExpiry=String(Math.min(contentExpiry(article),Date.parse(quote.asOf)+(/-USD$/.test(quote.symbol)?1:96)*HOUR));
    const plot=svg('svg',{viewBox:'0 0 600 234',width:'100%',role:'img',fill:'currentColor',
      'aria-label':name+' · '+labels.map(x=>x.date+' '+x.value).join(', ')});
    plot.append(svg('text',{x:6,y:25,'font-weight':700,'font-size':22},name),
      svg('text',{x:594,y:25,'text-anchor':'end','font-size':18},'3 sessions'));
    const positions=values.map((v,i)=>[66+i*156,high===low?132:180-94*(v-low)/(high-low)]);
    for(const y of [86,133,180])plot.append(svg('line',{x1:6,x2:594,y1:y,y2:y,stroke:'currentColor',opacity:.12}));
    plot.append(svg('polyline',{points:positions.map(p=>p.join(',')).join(' '),fill:'none',stroke:'currentColor','stroke-width':3}));
    positions.forEach(([x,y],i)=>{
      plot.append(svg('circle',{cx:x,cy:y,r:5}),
        svg('text',{x,y:y-16,'text-anchor':'middle','font-size':21,'font-weight':600},labels[i].value),
        svg('text',{x,y:222,'text-anchor':'middle','font-size':19},labels[i].date));
    });
    figure.append(plot,node('figcaption','FYNX · '+quote.source+' · '+time(quote.asOf)));
    return figure;
  }
  function photograph(article) {
    const host=$('[data-reader-image]');host.replaceChildren();
    const fallback=()=>{
      if(current!==article||!retained(article))return;
      const chart=marketFigure(article);
      if(chart){host.append(chart);scheduleImageExpiry();}
    };
    const figure=imageFigure(article);
    if(!figure){fallback();return;}
    figure.querySelector('img')?.addEventListener('error',fallback,{once:true});
    host.append(figure);
  }
  function clearExpiredImages() {
    root.querySelectorAll('[data-reader-image-expiry]').forEach(figure=>{
      if(Number(figure.dataset.readerImageExpiry)<=Date.now()){figure.querySelector('img')?.removeAttribute('src');figure.remove();}
    });
    scheduleImageExpiry();
  }
  function scheduleImageExpiry() {
    if(imageExpiryTimer!==null){window.clearTimeout(imageExpiryTimer);imageExpiryTimer=null;}
    const dates=[...root.querySelectorAll('[data-reader-image-expiry]')].map(figure=>Number(figure.dataset.readerImageExpiry)).filter(Number.isFinite);
    if(dates.length)imageExpiryTimer=window.setTimeout(clearExpiredImages,Math.max(1,Math.min(2147483647,Math.min(...dates)-Date.now())));
  }
  function reportDetails(article) {
    const report=article.report?.version===1?article.report:{},stamp=Date.parse(article.publishedAt);
    const comparisons=(Array.isArray(report.comparisons)?report.comparisons:[]).filter(row=>{
      const at=Date.parse(row?.asOf);
      return row?.source==='Yahoo Finance (delayed)'&&text(row.symbol,24)&&text(row.name,120)&&text(row.text,900)&&
        Number.isFinite(at)&&at<=Date.now()+300000&&Date.now()-at<=(/-USD$/.test(row.symbol)?1:96)*HOUR&&Math.abs(at-stamp)<=96*HOUR;
    }).slice(0,2);
    const additional=(Array.isArray(report.additional)?report.additional:[]).filter(row=>{
      const at=Date.parse(row?.publishedAt);
      return /^[a-f0-9]{64}$/.test(row?.id)&&row.id!==article.id&&safeURL(row.sourceUrl)&&
        row.sourceUrl!==article.sourceUrl&&text(row.source,160)&&row.source!==article.source&&text(row.text,900)&&
        Number.isFinite(at)&&Math.abs(at-stamp)<=12*HOUR&&at<=Date.now()+300000&&Date.now()-at<=24*HOUR;
    }).slice(0,2);
    return {comparisons,additional};
  }
  function summary(article) {
    const host=$('[data-reader-summary]');host.replaceChildren();
    const limited=article.coverageLevel==='headline-only';
    const {additional,comparisons}=reportDetails(article);
    const alert=limited&&!additional.length&&!comparisons.length;
    $('#reader-brief-title').textContent=limited?(alert?'News alert':'What we know'):'In brief';
    if(!limited)host.append(node('p',text(article.summary,2500)));
    for(const row of additional){
      // Intraday reports can refer to different readings of the same market.
      const offset=Date.parse(row.publishedAt)-Date.parse(article.publishedAt);
      const when=offset<=-60000?'Earlier reporting':offset>=60000?'Later reporting':'Additional reporting';
      const credit=node('small',when+' · '+text(row.source,160)+' · '+time(row.publishedAt));
      host.append(credit,node('p',text(row.text,900)));
    }
    for(const row of comparisons){
      host.append(node('small','FYNX calculation · '+row.source+' · '+time(row.asOf)),node('p',text(row.text,900)));
    }
    if(alert)host.append(node('p','We have only the headline from '+text(article.source,150)+'. We’ll check for further reporting while this page is open.'));
    $('[data-reader-access]').textContent=limited&&!alert?'FYNX context':coverageLabels[article.coverageLevel];
    const note=$('[data-reader-coverage]');
    note.hidden=true;note.replaceChildren();
    if(!limited)$('[data-reader-check-note]').textContent=text(article.coverageNote,1200);
  }
  function points(article) {
    const rows=Array.isArray(article.keyPoints)?article.keyPoints.filter(row=>text(row?.text)&&text(row.text)!==text(article.summary)).slice(0,6):[];
    section('points',rows.length>0);const host=$('[data-reader-points]');host.replaceChildren();
    rows.forEach((row,index)=>{const article=node('article'),detail=node('div');article.append(node('span',String(index+1).padStart(2,'0'),'reader-point-number'));detail.append(node('p',text(row.text,1800)));const evidence=text(row.evidence,600);if(evidence&&evidence!==text(row.text,1800)){const details=node('details');details.append(node('summary','See the source evidence'),node('blockquote',evidence));detail.append(details);}article.append(detail);host.append(article);});
  }
  function context(article) {
    const evidence=new Set([article.summary,...(article.keyPoints||[]).map(x=>x.text)]),sections=article.intelligence;
    const groups=[['whyItMatters','Why it matters'],['marketImpact','Potential market impact'],['context','Broader context'],['nextEvents','What happens next']];
    const host=$('[data-reader-context]');host.replaceChildren();
    if(!article.report&&sections?.version===1)for(const [key,title] of groups){
      const rows=(Array.isArray(sections[key])?sections[key]:[]).filter(x=>evidence.has(x.text)&&safeURL(x.sourceURL)===safeURL(article.sourceUrl)).slice(0,2);
      if(!rows.length)continue;const block=node('article');block.append(node('h3',title));
      for(const row of rows){block.append(node('p',text(row.text,2200)));block.append(node('small',row.kind==='potential'?'Potential effect described by the source':row.kind==='reported-movement'?'Source-reported movement; causal attribution not established':'Attributed to '+text(article.source,160)));}
      host.append(block);
    }
    const snapshots=(Array.isArray(article.marketContext)?article.marketContext:[]).filter(row=>{
      const age=Date.now()-Date.parse(row.asOf),maxAge=/-USD$/.test(row.symbol||'')?HOUR:4*24*HOUR;
      return text(row.symbol,24)&&text(row.name,160)&&Number.isFinite(row.price)&&row.price>0&&text(row.source,160)&&safeURL(row.sourceURL)&&Number.isFinite(age)&&age>=-300000&&age<=maxAge;
    }).slice(0,6);
    if(snapshots.length){const block=node('article');block.append(node('h3','Dated market context'),node('p','These separate market snapshots do not establish a reaction to this report.'));
      for(const row of snapshots){const value=Number(row.price).toLocaleString(undefined,{maximumFractionDigits:6}),change=Number.isFinite(row.changeValue)&&['%','bp'].includes(row.changeUnit)?' · '+(row.changeValue>=0?'+':'')+row.changeValue.toFixed(2)+row.changeUnit:Number.isFinite(row.changePercent)?' · '+(row.changePercent>=0?'+':'')+row.changePercent.toFixed(2)+'%':'';
        block.append(node('p',text(row.name,160)+' ('+text(row.symbol,24)+') · '+value+(text(row.currency,8)?' '+text(row.currency,8):'')+change));
        block.append(node('small','Data: '+text(row.source,160)+' · '+time(row.asOf)));
      }host.append(block);
    }
    section('context',host.childElementCount>0);section('questions',false);$('[data-reader-questions]').replaceChildren();
  }
  function rail(article) {
    const numbers=Array.isArray(article.numbers)?article.numbers.filter(row=>text(row?.value)&&text(row?.context)).slice(0,5):[];
    section('numbers',numbers.length>0);const host=$('[data-reader-numbers]');host.replaceChildren();
    numbers.forEach(row=>{const article=node('article');article.append(node('strong',text(row.value,80)),node('p',text(row.context,600)));host.append(article);});
    const terms=Array.isArray(article.terms)?article.terms.filter(row=>text(row?.term)&&text(row?.definition)).slice(0,6):[];
    section('terms',terms.length>0);const glossary=$('[data-reader-terms]');glossary.replaceChildren();
    terms.forEach(row=>{
      const item=node('div'),term=text(row.term,100),title=node('dt');
      const link=node('a',term);
      link.href='/wiki/search?'+new URLSearchParams({q:term});
      link.setAttribute('aria-label',term+' · Search FYNX Wiki');
      title.append(link);
      item.append(title,node('dd',text(row.definition,1000)));
      glossary.append(item);
    });
  }
  function sources(article) {
    const host=$('[data-reader-sources]'), seen=new Set();host.replaceChildren();
    const rows=[{name:article.source,url:article.sourceUrl,accessedAt:article.preparedAt},...(Array.isArray(article.sources)?article.sources:[])];
    for(const row of rows.slice(0,8)){
      const url=safeURL(row?.url), name=text(row?.name,160);if(!url||!name||seen.has(url))continue;seen.add(url);
      // The original link remains available above the public preview.
      const credit=node('div'), detail=node('span');credit.className='reader-source-credit';
      detail.append(node('strong',name),node('small','Original reporting'+(row.accessedAt&&time(row.accessedAt)?' · Checked '+time(row.accessedAt):'')));
      credit.append(detail);
      host.append(credit);
    }
    const {additional,comparisons}=reportDetails(article);
    for(const row of additional)host.append(node('div',row.source+' · Additional reporting · '+time(row.publishedAt),'reader-source-credit'));
    for(const row of comparisons)host.append(node('div',row.name+' · '+row.source+' · '+time(row.asOf),'reader-source-credit'));
    $('[data-reader-method]').textContent='FYNX credits the reporting used in this brief. Market data is dated separately.';
  }
  function related(article) {
    const rows=Array.isArray(article.related)?article.related:[], host=$('[data-reader-related]'),seen=new Set();host.replaceChildren();
    for(const row of rows.slice(0,12)){
      const id=row?.articleId || row?.id, published=Date.parse(row?.publishedAt);if(!/^[a-f0-9]{64}$/.test(id || '')||id===article.id||seen.has(id)||!text(row.title)||!text(row.source)||!Number.isFinite(published)||Date.now()-published>(desk?367:7)*24*HOUR||published>Date.now()+300000)continue;
      // Verified shared-service rows retain the exact publisher source. Resolve
      // it directly instead of searching a different edition/category feed.
      const sourceValue=row.sourceUrl??row.sourceURL,source=sourceValue==null?null:safeURL(sourceValue);
      if(sourceValue!=null&&!source)continue;
      const exact=source?new URL('/news/article',location.origin):null;if(exact)exact.searchParams.set('url',source);
      const linked=row.desk?window.FynxCoverage?.href({...row,id}):null;
      const href=linked||exact?.href||window.FYNXNewsReaderData?.href({...row,articleId:id,edition:row.edition||originalEdition,category:row.category||options.category});
      if(!href)continue;let target;try{target=new URL(href,location.origin);}catch{continue;}
      // Both the source-backed reader and its published FYNX Intelligence analysis are valid internal destinations.
      // An Intelligence URL has no article id parameter; only accept the exact, clean slug route.
      const readerRoute=target.pathname.replace(/\.html$/i,'')==='/news/article'&&(linked?target.searchParams.get('id')===id&&target.searchParams.get('desk')===row.desk:source?target.searchParams.get('url')===source&&!target.searchParams.has('edition'):target.searchParams.get('id')===id);
      const intelligenceRoute=/^\/intelligence\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(target.pathname)&&!target.search&&!target.hash;
      if(target.origin!==location.origin||(!readerRoute&&!intelligenceRoute))continue;
      seen.add(id);const card=node('article'),heading=node('h3'),link=node('a',text(row.title,500));const figure=imageFigure({...row,id},{compact:true,parentExpiry:contentExpiry(article)});if(figure)card.append(figure);link.href=target.pathname+target.search;heading.append(link);const publishedAt=node('time',time(row.publishedAt));publishedAt.dateTime=row.publishedAt;card.append(heading,publishedAt);host.append(card);
      if(seen.size===5)break;
    }
    section('related',seen.size>0);
  }
  let panelObserver;
  function relatedVideos(article) {
    if(!window.IntersectionObserver || !window.FynxCoverage)return;
    panelObserver?.disconnect();
    const host=$('[data-reader-related-section]');
    if(!host)return;
    host.querySelector('[data-story-videos]')?.remove();
    const ignore=new Set('that their there these those where about after years during market markets more than says what this from with when could most have your into news live video world latest does will over before'.split(' '));
    const words=value=>new Set((text(value).toLowerCase().match(/[\p{L}]{4,}/gu)||[]).filter(w=>!ignore.has(w)));
    const terms=words(article.title);
    if(terms.size<2)return;
    panelObserver=new IntersectionObserver(async entries=>{
      if(!entries.some(e=>e.isIntersecting))return;
      panelObserver.disconnect();
      try{
        const library=await window.FynxCoverage.videos();
        if(article!==current)return;
        const matches=library.filter(v=>/^[\w-]{11}$/.test(v.id)&&text(v.title)&&text(v.publisher)&&Number.isFinite(Date.parse(v.publishedAt)))
          .map(v=>({v,score:[...words(v.title)].filter(word=>terms.has(word)).length}))
          .filter(m=>m.score>=2).sort((a,b)=>b.score-a.score).slice(0,3);
        if(!matches.length)return;
        const area=node('div');area.dataset.storyVideos='';area.append(node('h2','Related videos'));
        for(const {v} of matches){
          const a=node('a',text(v.title));a.href='/video?v='+v.id;
          const row=node('p');row.append(a,node('small',' · '+text(v.publisher)+' · '+time(v.publishedAt)));area.append(row);
        }
        host.append(area);
      }catch{/* The source article does not depend on the video feed. */}
    },{rootMargin:'300px'});
    panelObserver.observe(host);
  }
  // A saved brief can supply text immediately. Release photos only after
  // both the membership callback and the current source check have finished.
  let confirmPhotos=null;
  function render(article, checking=false) {
    article=window.FynxRelevance?.present?.(article)||article;
    current=validate(article);pendingUpdate=null;refreshUnavailable=article.refreshUnavailable===true;
    root.toggleAttribute('data-source-report',article.report?.version===1);
    $('[data-reader-error]').hidden=true;$('[data-reader-content]').hidden=false;$('[data-reader-content]').setAttribute('aria-busy','false');$('[data-reader-loading]').hidden=true;$('[data-reader-loaded]').hidden=true;
    $('[data-reader-title]').textContent=text(article.title,600);document.title='FYNX Finance World | '+text(article.title,150);
    $('[data-reader-copy]').disabled=false;
    $('[data-reader-share]').disabled=sharing;
    metadata(article);syncBackLinks();updateStatus();
    const offer=preview(article);
    $('[data-reader-image]').replaceChildren();
    const drawPhotos=(body=article)=>{
      if(current!==article||!retained(article))return;
      photograph(body);related(body);scheduleImageExpiry();
    };
    let allowed=false;
    confirmPhotos=checking?confirmed=>{
      checking=false;
      confirmPhotos=null;
      current=article=confirmed;
      if(allowed)drawPhotos();
    }:null;
    const full=(verified)=>{
      if(current!==article||!retained(article))return;
      allowed=true;
      const body=verified||article;
      summary(body);points(body);context(body);rail(body);sources(body);relatedVideos(article);
      if(!checking)drawPhotos(body);
    };
    if(window.FynxMembership)window.FynxMembership.reader(article,full,{offer,selector:{desk,symbol:options.symbol}});
    else status('Membership could not load. Refresh the page to retry.');
    if(!markedOpened)try{window.FYNXYourNews?.markOpened({...article,url:article.sourceUrl,edition:originalEdition,category:options.category,...(options.symbol?{symbol:options.symbol}:{})});markedOpened=!!window.FYNXYourNews;}catch{}
  }
  function fail(message) {
    if(current&&!retained(current)){current=null;pendingUpdate=null;}
    updateRevisionAction();
    if(current){refreshUnavailable=true;updateStatus();return;}
    const host=$('[data-reader-error]');host.hidden=false;
    const invalid=!sourceURL&&!/^[a-f0-9]{64}$/.test(options.id);
    host.replaceChildren(node('h1',invalid?'Choose a story':'More from the Newsroom'),node('p',invalid?message:'We couldn’t verify this story. Try again or choose another report below.'));
    if(!invalid){
      const retry=node('button','Try again');
      retry.type='button';retry.onclick=()=>refresh(true);host.append(retry);
      const alternatives=node('div',null,'reader-alternatives');
      host.append(alternatives);
      window.FynxCoverage?.starter?.('all',originalEdition).then(result=>{
        if(!alternatives.isConnected||current)return;
        for(const item of (result?.items||[]).filter(row=>row.id!==options.id).slice(0,5)){
          const path=window.FynxCoverage.href(item);
          if(!path)continue;
          const link=node('a',item.title);
          link.href=path;
          alternatives.append(link,node('small',item.source+' · '+time(item.publishedAt)));
        }
      }).catch(()=>{});
    }
    const back=node('a','Browse the latest reporting →');back.href=deskURL(window.FynxEdition?.get()||originalEdition);host.append(back);
    window.FynxMembership?.closeReader?.();
    $('[data-reader-preview]').replaceChildren();
    $('[data-reader-content]').hidden=true;$('[data-reader-copy]').disabled=true;$('[data-reader-share]').disabled=true;status('No unverified article information is displayed.');
  }
  async function refresh(force=false) {
    if(loading)return;loading=true;lastAttempt=Date.now();const serial=++request, button=$('[data-reader-refresh]');
    button.disabled=true;button.textContent='Checking…';
    try {
      const service=window.FYNXNewsReaderData;
      let raw;
      if(desk){
        // Resolve a recent section story against the same server-owned index.
        // Older archive entries still open using the published metadata.
        try{raw=await service.resolveArticle({id:options.id,desk,edition:originalEdition});}
        catch{raw=await window.FynxCoverage.read(params,force);}
      }
      else if(resolveShared)raw=await service.resolveArticle(sourceURL?{url:sourceURL}:{id:options.id});
      else {
        try {raw=await service.loadArticle({...options,force});}
        catch(error){
          // A rotating feed can lose its entry while the exact shared record
          // still exists. Never substitute a story selected by title alone.
          if(current||error?.name==='TimeoutError'||!service?.resolveArticle||[404,410].includes(error?.status))throw error;
          raw=await service.resolveArticle({id:options.id});
        }
      }
      if(resolveShared&&!current){options.id=raw.id;options.category=raw.category||'all';originalEdition=raw.edition||'us';options.edition=originalEdition;}
      // When only metadata arrived, ask the existing shared reader for
      // the very same report. Never merge across sources or replace a
      // previously read full brief with a metadata-only refresh.
      if(!sourceURL&&!raw.report&&raw.coverageLevel==='headline-only'&&service?.resolveArticle&&safeURL(raw.sourceUrl)&&
         (desk||current?.coverageLevel!=='source-text')){
        Promise.resolve().then(()=>service.resolveArticle({url:raw.sourceUrl})).then(brief=>{
          if(serial!==request||current?.id!==raw.id||current.sourceUrl!==raw.sourceUrl||
             brief.sourceUrl!==raw.sourceUrl||text(brief.title)!==text(raw.title)||
             (brief.coverageLevel==='headline-only'&&!brief.report?.additional?.length&&!brief.report?.comparisons?.length)||!retained(brief)||
             Math.abs(Date.parse(raw.publishedAt)-Date.parse(brief.publishedAt))>24*HOUR)return;
          const next=validate({...brief,id:raw.id,articleId:raw.id,edition:raw.edition,readerUrl:raw.readerUrl,
            desk:raw.desk,related:brief.related?.length?brief.related:raw.related});
          if(current.coverageLevel==='headline-only'&&!current.report){
            render(next);
          }else if(fingerprint(current)!==fingerprint(next)){
            pendingUpdate=next;updateRevisionAction();updateStatus();
          }
        }).catch(()=>{});
      }
      const article=validate(window.FynxRelevance?.present?.(raw)||raw);
      if(!retained(article))throw new Error('This story’s source material has expired.');
      if(serial!==request)return;
      if(article.refreshUnavailable){
        if(!current)render(article);
        fail('The source could not be checked just now.');
        return;
      }
      lastCheck=Date.now();refreshUnavailable=false;
      if(!current)render(article);
      else {
        // An issued feed headline is only a preview. Complete it in place
        // even after the reader scrolls or focuses a control. Text corrections
        // to a brief that was already readable still require explicit consent.
        const firstReport=confirmPhotos&&!current.report&&article.sourceUrl===current.sourceUrl&&
          article.title===current.title&&article.publishedAt===current.publishedAt;
        const addsDetail=article.report?.version===1&&article.coverageLevel===current.coverageLevel&&
          article.summary===current.summary&&(current.keyPoints||[]).every((p,i)=>p.text===article.keyPoints?.[i]?.text);
        if(firstReport&&(addsDetail||current.coverageLevel==='headline-only'&&(article.report||article.coverageLevel!=='headline-only'))){
          render(article);
          return;
        }
        // A later successful check may withdraw a previously offered revision.
        const thinner=current.coverageLevel!=='headline-only'&&article.coverageLevel==='headline-only'&&
          current.title===article.title&&current.sourceUrl===article.sourceUrl;
        // A photo-only refresh can complete the existing brief in place.
        // Corrected text still waits for the reader to accept the revision.
        if(confirmPhotos && !thinner && fingerprint(article,false)===fingerprint(current,false))confirmPhotos(article);
        pendingUpdate=!thinner&&fingerprint(article)!==fingerprint(current)?article:null;
        updateStatus();
      }
    }catch(error){if(serial===request){if(error?.status===404||error?.status===410){current=null;pendingUpdate=null;}clearExpired();fail(text(error?.message,400));}}
    finally{if(serial===request){loading=false;button.disabled=false;button.textContent=pendingUpdate?'Read updated brief':'Check for updates ↻';}}
  }
  function schedule(){if(!timer){timer=window.setInterval(()=>{if(!document.hidden)refresh();},cadence);window.setInterval(clearExpired,20000);}}
  function onReturn(){if(document.hidden)return;clearExpired();if(Date.now()-lastAttempt>=cadence)refresh();else updateStatus();}
  async function start() {
    syncBackLinks();
    if(!sourceURL&&!/^[a-f0-9]{64}$/.test(options.id)){fail('Open a story from the FYNX newsroom to see its source-backed brief. This address does not identify a verified story.');$('[data-reader-refresh]').disabled=true;return;}
    try {
      const saved=resolveShared||desk?null:await window.FYNXNewsReaderData?.getCachedArticle(options);
      if(saved&&retained(validate(saved))){
        // Feed metadata can paint the correct headline immediately. Do not
        // open a provisional alert, paywall or comparison request while the
        // server is still preparing the first actual report.
        if(saved.coverageLevel==='headline-only'&&!saved.report){
          const item=window.FynxRelevance?.present?.(saved)||saved;
          $('[data-reader-title]').textContent=text(item.title,600);
          metadata(item);
          $('[data-reader-deck]').textContent=text(saved.source,150)+' · Checking reports…';
        }else render(saved,true);
      }
    }catch{}
    refresh();schedule();
  }
  $('[data-reader-refresh]').addEventListener('click',()=>{if(pendingUpdate&&retained(pendingUpdate)){render(pendingUpdate);$('[data-reader-refresh]').textContent='Check for updates ↻';}else {pendingUpdate=null;clearExpired();refresh(true);}});
  $('[data-reader-copy]').addEventListener('click',()=>{if(current)copyLink();});
  $('[data-reader-share]').addEventListener('click',shareStory);
  $('[data-reader-share-close]').addEventListener('click',()=>{$('[data-reader-share-fallback]').hidden=true;$('[data-reader-copy]').focus();});
  $('[data-reader-share-url]').addEventListener('click',event=>event.target.select());
  try{const saved=JSON.parse(localStorage.getItem(preferenceKey));if(saved&&['standard','large','larger'].includes(saved.size))preferences.size=saved.size;if(typeof saved?.focus==='boolean')preferences.focus=saved.focus;}catch{}
  readingPreferences();
  if(preferences.focus)tools.open=true;
  $('[data-reader-text-size]').addEventListener('change',event=>{const value=event.target.value;if(['standard','large','larger'].includes(value)){preferences.size=value;readingPreferences(true);}});
  $('[data-reader-focus]').addEventListener('click',()=>{preferences.focus=!preferences.focus;readingPreferences(true);actionStatus(preferences.focus?'Focus view on. Navigation is hidden; source details remain below the brief. Press Escape to exit.':'Focus view off.');});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&preferences.focus){preferences.focus=false;readingPreferences(true);$('[data-reader-focus]').focus();actionStatus('Focus view off.');}});
  document.addEventListener('fynx:edition-change',()=>{
    syncBackLinks();
    // Keep a shared story tied to the edition that retrieved it. The preference
    // still applies to Back to news and subsequent browsing, without replacing
    // the report the visitor is currently reading.
    if(!resolveShared)try{const url=new URL(location.href);url.searchParams.set('edition',originalEdition);history.replaceState(history.state,'',url);}catch{}
  });
  document.addEventListener('visibilitychange',onReturn);
  window.addEventListener('pagehide',()=>{clearInterval(timer);timer=null;window.clearTimeout(imageExpiryTimer);imageExpiryTimer=null;});
  window.addEventListener('pageshow',()=>{if(/^[a-f0-9]{64}$/.test(options.id)){schedule();onReturn();}});
  start();
  import('/assets/js/account-sync.js?v=20261210-sync-quota-1').then(api=>{
    shared=api;const saveButton=node('button','Save story');saveButton.type='button';$('[data-reader-share]').before(saveButton);
    let version=0;
    function sourceIdentity(value){
      const source=safeURL(value);if(!source)return null;
      const url=new URL(source);url.hash='';
      // Keep literal '+' distinct from a space, as native bookmark hashing does.
      // URLSearchParams would silently change that significant source value.
      try{const pairs=(url.search?url.search.slice(1).split('&'):[]).map(raw=>({raw,name:decodeURIComponent(raw.split('=',1)[0])}));url.search=pairs.filter(({name})=>!/^utm_|^(fbclid|gclid|oc|mc_cid|mc_eid|__source)$/i.test(name)).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).map(x=>x.raw).join('&');return window.FynxAccountSyncMapping?.canonicalStoryURL(url.href)||url.href;}catch{return null;}
    }
    function existingBookmark(article){
      const rows=[...(api.sync.rows?.values()||[])].filter(row=>!row.deleted&&row.domain==='readingRecords'&&safeURL(row.data?.url));
      // A reader ID and the original bookmark's source-URL hash are different
      // identities. Retain that original record when the resolver removes oc.
      const source=sourceIdentity(article.sourceUrl);
      return rows.find(row=>row.data.webArticleId===article.id)||(source?rows.find(row=>sourceIdentity(row.data.url)===source):null);
    }
    async function bookmark(article){const existing=existingBookmark(article);return {id:existing?.id||await api.storyID(article.sourceUrl),url:existing?.data.url||article.sourceUrl};}
    async function paint(){const request=++version,article=current,uid=api.sync.uid;if(!article){saveButton.disabled=true;return;}const {id}=await bookmark(article);if(request!==version||uid!==api.sync.uid||article!==current)return;const saved=!!api.accountData('readingRecords',id)?.saved;saveButton.disabled=false;saveButton.textContent=saved?'Saved story':'Save story';saveButton.setAttribute('aria-pressed',String(saved));}
    saveButton.onclick=async()=>{if(!current)return;if(!api.sync.uid){location.href='/auth/login?returnTo='+encodeURIComponent(location.pathname+location.search);return;}saveButton.disabled=true;const article=current,uid=api.sync.uid;try{const {id,url}=await bookmark(article);if(uid!==api.sync.uid)throw Error('Your account changed. Please try again.');const saved=!!api.accountData('readingRecords',id)?.saved;await api.save('readingRecords',id,{id,webArticleId:article.id,title:article.title,url,source:article.source,publishedAt:article.publishedAt,readerUrl:new URL(storyURL()).pathname+new URL(storyURL()).search,saved:!saved});actionStatus(saved?'Removed from saved stories.':'Story saved to your account.');}catch(error){actionStatus(error.message);}finally{await paint();}};
    api.subscribe(()=>{const settings=api.accountData('preferences')?.reader;if(settings){if(['standard','large','larger'].includes(settings.size))preferences.size=settings.size;if(typeof settings.focus==='boolean')preferences.focus=settings.focus;readingPreferences();}paint();});
    const observer=new MutationObserver(()=>paint());observer.observe($('[data-reader-share]'),{attributes:true,attributeFilter:['disabled']});paint();
  }).catch(()=>{});
})();
