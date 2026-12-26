(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const node = (tag, text, className) => {const el = document.createElement(tag); if (text !== undefined) el.textContent = text; if (className) el.className = className; return el;};
  const cadence = 900000, day = 86400000;
  let briefingRequest = 0, topicRequest = 0, briefingPending = '', topicPending = '', lastAttempt = 0, activeEdition = '', briefing = null, topicResults = [], calendarCleanup = () => {}, briefingSignature = '', topicSignature = '';
  const DESK = {finance:/\b(banks?|lending|credit|bonds?|yields?|Treasur\w+|Fed|ECB|central bank|rates?)\b/i, economics:/\b(econom\w+|GDP|jobs|payrolls|unemployment|inflation|tariffs?|trade|wages|recession|consumer)\b/i, technology:/\b(AI|chips?|semiconductor\w*|Nvidia|software|tech\w*|Apple|Microsoft|Google|Amazon|Meta|Tesla|OpenAI|Anthropic|cyber|quantum)\b/i, politics:/\b(Trump|president|election|Congress|Senate|government|minister|parliament|policy|court|lawmakers?|White House)\b/i, industries:/\b(airlines?|autos?|carmakers?|retail\w*|shipping|steel|mining|pharma\w*|drug\w*|manufactur\w+|merger|acquisition|deal|SpaceX|Boeing|Delta)\b/i, energy:/\b(oil|crude|OPEC|natural gas|LNG|energy|power|electric\w*|solar|wind|nuclear|pipeline|utilit\w+)\b/i};
  const topics = [ ['finance','Finance'], ['economics','Economics'], ['technology','Technology'], ['politics','Politics & Policy'], ['industries','Industries'], ['energy','Energy'] ];
  const edition = () => window.FynxEdition?.get() || 'global';
  const editionLabel = code => window.FynxEdition?.editions?.find(item => item.id === code)?.label || code;
  function safeURL(value) { try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password && (!url.port || url.port === '443') && url.hostname.includes('.') && !url.hostname.endsWith('.local') && !url.hostname.endsWith('.localhost') && !/^[\d.]+$/.test(url.hostname) && !url.hostname.includes(':') ? url.href : null; } catch { return null; } }
  function recent(items, code, span = day) {
    const seen = new Set(), titles = new Set(), now = Date.now();
    if(Array.isArray(items)&&items.some(item=>item.schemaVersion===2))return items.filter(item=>(!code||!item.edition||item.edition===code||item.fromGlobal) && now-Date.parse(item.publishedAt)<7*day&&Date.parse(item.publishedAt)<=now+300000);
    const valid=(Array.isArray(items) ? items : []).filter(item => {
      const published = Date.parse(item?.publishedAt), url = safeURL(item?.url), title = typeof item?.title === 'string' ? item.title.trim() : '', key = title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
      if (!url || !title || !item.source || !Number.isFinite(published) || published > now + 300000 || now - published > span || (code && item.edition && item.edition !== code) || seen.has(url) || titles.has(key)) return false;
      seen.add(url); titles.add(key); return true;
    });
    return valid.some(item=>item.schemaVersion===2)?valid:valid.sort((a,b) => (a.rank||1000)-(b.rank||1000) || (b.priorityScore||0)-(a.priorityScore||0) || Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  }
  // Widen the date window within the selected edition only.
  function freshFirst(items, code, want, skip = new Set()) {
    const out = [], have = new Set(skip);
    if(Array.isArray(items)&&items.some(item=>item.schemaVersion===2))return recent(items,code).filter(item=>!have.has(item.url)).slice(0,want);
    for (const span of [day, 3 * day, 7 * day, 30 * day]) {
      const batch = recent(items, code, span).filter(item => !have.has(item.url));
      batch.forEach(item => have.add(item.url));
      out.push(...(out.length ? batch.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)) : batch));
      if (out.length >= want) return out.slice(0, want);
    }
    return out;
  }
  function leadImage(item, stories = []) {
    if(item&&Object.prototype.hasOwnProperty.call(item,'imageUrl'))return window.FYNXNewsroomMedia?.canonicalFigure(item,{className:'nr-story-image',loading:'eager'})||null;
    const meta = !item?.provisional && item?.image, context = () => window.FYNXNewsroomMedia?.createFigure('markets', {loading:'eager',story:stories});
    const permitted = meta && (meta.licensed === true || /^(cc0|cc[- ]by(?:[- ]sa)?(?:[ -][34]\.0)?|public domain|publisher[- ]licensed)$/i.test(meta.license));
    if (!permitted || !safeURL(meta.url) || !meta.credit || !meta.license) return context();
    const figure = node('figure',undefined,'nr-story-image'), img = node('img'); img.fetchPriority='high'; img.src=meta.url; img.alt=typeof meta.alt==='string'?meta.alt:''; img.loading='eager'; img.decoding='async'; img.referrerPolicy='no-referrer';
    const caption=node('figcaption',meta.credit+' · '+meta.license);
    const license=safeURL(meta.licenseUrl || meta.licenseURL);
    if(license) {const a=node('a','License');a.href=license;a.target='_blank';a.rel='noopener noreferrer';caption.append(' · ',a);}
    img.addEventListener('error',()=>{const fallback=context();if(fallback)figure.replaceWith(fallback);else figure.remove();},{once:true});figure.append(img,caption);return figure;
  }
  const date = value => new Date(value).toLocaleString([], {month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
  function sourceLink(item) {const a = node('a', item.title); a.href = window.FynxCoverage?.href(item) || window.FYNXNewsReaderData?.href(item) || '/news/article'; return a;}
  function kind(item) {return item.kind === 'official-release' ? 'Official release' : item.kind === 'analysis' ? 'Analysis' : 'Market news';}
  function time(item) {const el = node('time', date(item.publishedAt) + (item.stale ? ' · Saved coverage' : ''), 'nr-published'); el.dateTime = item.publishedAt; return el;}
  function thumbFor(item) {try {return window.FYNXNewsroomMedia?.thumb?.(item) || null;} catch (_) {return null;}}
  function miniStory(item, withPhoto = true) {
    const article = node('article'), title = node('h3');
    article.dataset.articleId = item.articleId || item.id;
    const thumb = withPhoto && thumbFor(item);
    if (thumb) article.append(thumb);
    title.append(sourceLink(item));
    article.append(node('span',item.source||kind(item),'nr-kind'), title, time(item));
    const credit = withPhoto && window.FYNXNewsroomMedia?.attribution?.(item);
    if (credit) article.append(credit);
    return article;
  }

  let columnObserver;
  function balanceLatest(latest, continuation) {
    columnObserver?.disconnect();
    const front = $('home-front');
    if (!front || !continuation || typeof ResizeObserver !== 'function') return;
    const lead = front.querySelector('.nr-lead'), side = front.querySelector('.nr-side');
    const rows = [...latest.children, ...continuation.children];
    if (!lead || !side || rows.length <= 9) return;
    // Measure the seven rows common to every layout. Only observe the adjacent
    // columns, so moving stories never triggers another measurement of the list.
    columnObserver = new ResizeObserver(() => {
      const top = latest.getBoundingClientRect().top;
      const sample = (rows[6].getBoundingClientRect().bottom - top) / 7;
      if (sample <= 0) return;
      const neighbors = [lead,side].map(el=>el.getBoundingClientRect());
      const columnTop = latest.parentElement.getBoundingClientRect().top;
      const adjacent = neighbors.filter(rect=>Math.abs(rect.top - columnTop)<8);
      const room = Math.max(...adjacent.map(rect=>rect.bottom-top));
      let count = adjacent.length ? Math.max(7,Math.round(room / sample)) : 9;
      if (rows.length - count < 2) count = rows.length;
      const before = latest.children.length;
      while (latest.children.length < count && continuation.firstElementChild) latest.append(continuation.firstElementChild);
      while (latest.children.length > count) continuation.prepend(latest.lastElementChild);
      continuation.parentElement.hidden = !continuation.childElementCount;
      if (before !== latest.children.length) try { document.dispatchEvent(new CustomEvent('fynx:home-briefing')); } catch (_) {}
    });
    columnObserver.observe(lead);
    columnObserver.observe(side);
  }
  function renderBriefing(result) {
    const lead = $('homeLeadStory'), latest = $('homeLatestStories'), secondary = $('homeSecondaryStories');
    // Enough stories for the Latest column to run the full height of the lead column (balanceLatest moves the
    // rest into "More reporting" below), instead of stopping after ten and leaving an empty block.
    const items = result.filled ? result.items.filter(row=>Date.now()-Date.parse(row.publishedAt)<7*day).slice(0,40)
      : freshFirst(result.items, activeEdition, 40);
    const first = items[0];
    briefingRows=items;
    const status = result.filled ? [editionLabel(activeEdition)+' edition',result.message,'Updates every 15 minutes.'].filter(Boolean).join(' · ') : editionLabel(activeEdition)+' edition · '+(result.message || (items.length ? 'Dated source coverage.' : 'Loading the latest coverage.'))+(result.fetchedAt?' Retrieved '+date(result.fetchedAt)+'.':'')+' Newest reporting first. Updates automatically every 15 minutes.';
    if ($('homeBriefingStatus').textContent !== status) $('homeBriefingStatus').textContent = status;
    const editionText = first?.desk ? 'Saved global coverage' : editionLabel(activeEdition)+' edition';
    if ($('homeEditionStatus').textContent !== editionText) $('homeEditionStatus').textContent = editionText;
    // A revalidated response may only change the retrieval time. Keep the
    // existing links and decoded images, but do render corrections to a story.
    const signature = JSON.stringify(items.map(item=>[item.id,item.articleId,item.url,item.title,item.source,
      item.kind,item.publishedAt,item.edition,item.readerUrl,item.stale,item.provisional,item.image,item.imageUrl,
      item.imageError,item.imageKind,item.imageCredit,item.imagePhotographerURL,item.imageProviderURL]));
    if (signature === briefingSignature && items.length) return;
    briefingSignature = signature;
    lead.replaceChildren(); latest.replaceChildren(); secondary.replaceChildren();
    // Keep the quote column next to a compact list. Continue below all three columns.
    const continuation = $('homeMoreStories');
    if (continuation) {
      continuation.replaceChildren();
      continuation.parentElement.hidden = items.length <= 12;
    }
    lead.setAttribute('aria-busy','false'); latest.setAttribute('aria-busy','false');
    if(first)lead.dataset.articleId=first.articleId||first.id;else delete lead.dataset.articleId;
    window.FYNXNewsReaderData?.prefetch(items.slice(0,2).filter(i=>!i.desk));
    const photograph = first && leadImage(first, [first]); if (photograph) lead.append(photograph);
    if (!first) {
      columnObserver?.disconnect();
      $('briefingSource').textContent = 'FYNX · Market intelligence';
      const title = node('h2','Your market briefing.'); title.id = 'briefing-title';
      const a = node('a','Explore the News desk →'); a.href = '/news';
      lead.append(title, node('p','No recent verified coverage is available for the '+editionLabel(activeEdition)+' edition.','nr-empty'),a);
      latest.append(node('p','Explore the latest stories in the Newsroom.','nr-empty'));
    } else {
      $('briefingSource').textContent = first.source ? kind(first)+' · '+first.source : kind(first);
      const title = node('h2'); title.id = 'briefing-title'; title.append(sourceLink(first)); lead.append(title,time(first));
      items.slice(1,3).forEach(item => secondary.append(miniStory(item)));
      items.slice(3).forEach((item,index) => {
        const article = node('article',undefined,'nr-latest-story');
        article.dataset.articleId=item.articleId||item.id;
        const recent = new Date(item.publishedAt).toDateString() === new Date().toDateString();
        const stamp = node('time', new Date(item.publishedAt).toLocaleString([], recent ? {hour:'2-digit',minute:'2-digit',hourCycle:'h23'} : {month:'short',day:'numeric'})); stamp.dateTime = item.publishedAt; stamp.title = date(item.publishedAt);
        const detail = node('div'), title = node('h3'); title.append(sourceLink(item)); detail.append(title,node('span',(item.source||kind(item))+(item.stale?' · Saved':''),'nr-kind')); article.append(stamp,detail); const pic = thumbFor(item); if (pic) {article.classList.add('has-thumb'); article.append(pic);} const credit=window.FYNXNewsroomMedia?.attribution?.(item);if(credit)detail.append(credit); (index >= 9 && continuation || latest).append(article);
      });
      balanceLatest(latest,continuation);
      if (items.length <= 3) latest.append(node('p','You’re up to date with the available coverage.','nr-empty'));
      try { document.dispatchEvent(new CustomEvent('fynx:home-briefing')); } catch (_) {}
    }
  }
  async function refreshBriefing(force = false) {
    const code = edition(); if (briefingPending === code) return;
    const request = ++briefingRequest; briefingPending = code; lastAttempt = Date.now();
    const button = $('homeBriefingRefresh');
    button.setAttribute('aria-disabled','true'); button.textContent = 'Refreshing…';
    const paint=result=>{
      if(request!==briefingRequest||code!==edition())return;
      if(briefing?.items?.length)return;
      briefing={...result,items:result.items.map(item=>({...item,provisional:true}))};
      renderBriefing(briefing);
    };
    try {
      const result = window.FynxCoverage?.briefing
        ? await window.FynxCoverage.briefing({edition:code,force,previous:briefing?.items,paint})
        : await window.FynxTerminalData.loadBriefing({edition:code,force});
      if (request !== briefingRequest || code !== edition()) return;
      if (!result.filled && !result.items?.length && briefing?.items?.length && !briefing.items[0].provisional) {
        $('homeBriefingStatus').textContent = 'Showing previously loaded stories with their publication dates.';
        return;
      }
      briefing = result.edition && result.edition !== code ? {items:[],message:'The selected edition could not be loaded.'} : result;
      renderBriefing(briefing);
      if (topicResults.length) renderTopics();
    } catch (_) {
      if (request !== briefingRequest || code !== edition()) return;
      if (!briefing) briefing = {items:[],message:'Check the Newsroom for more coverage.'};
      else briefing = {...briefing,items:briefing.items.map(({provisional,...row})=>row), message:'Showing the latest saved coverage.'};
      renderBriefing(briefing);
    } finally {
      if (request === briefingRequest) {briefingPending = ''; button.removeAttribute('aria-disabled'); button.textContent = '↻ Refresh';}
    }
  }
  let briefingRows=[];
  const topicNodes=new Map();
  function renderTopics() {
    const host=$('homeTopicSections');if(!host)return;
    if(!topicNodes.size)host.replaceChildren();
    host.setAttribute('aria-busy',String(topicResults.length<topics.length));
    topicSignature=topicResults.map(value=>value.id+':'+recent(value.result?.items,activeEdition).map(item=>item.url).join('|')).join(';');
    const shown=briefingRows.filter(row=>!row.provisional);
    for(const [id,label] of topics){
      const result=topicResults.find(value=>value.id===id)?.result;
      const matches=row=>row && row.kind!=='official-release' && (window.FynxRelevance?.matchesTopic?.(row,id) ?? DESK[id].test(row.title));
      // Reuse the same URL, story-id and normalized-headline checks across
      // the briefing and all desks. Never pad a quiet desk with other news.
      const pool=result ? [
        ...recent(result.items,activeEdition), ...recent(result.supplement,activeEdition),
        ...recent(briefing?.items,activeEdition)
      ].filter(row=>!row.provisional && matches(row)) : [];
      const distinct=window.FynxCoverage?.unique || (list=>list.filter((row,i)=>list.findIndex(r=>r.url===row.url)===i));
      const prior=distinct(shown);
      const available=distinct([...prior,...pool]).slice(prior.length);
      // These six sections are curated, unlike the chronological Latest list.
      // Feature a recent illustrated *story* with all its own metadata. Never
      // attach a different row's image to the first headline.
      const feature=available.find(row=>!row.provisional && !row.stale && row.imageUrl &&
        row.imageKind!=='illustrative' && Date.now()-Date.parse(row.publishedAt)<day);
      const rows=feature ? [feature,...available.filter(row=>row!==feature).slice(0,2)] : available.slice(0,3);
      shown.push(...rows);
      const signature=JSON.stringify([activeEdition,!!result,rows.map(r=>[r.id,r.url,r.title,r.source,r.publishedAt,r.imageUrl,r.imageError,r.stale])]);
      const old=topicNodes.get(id);
      const scope=rows[0]?.desk?'Saved global coverage':editionLabel(rows[0]?.edition||activeEdition)+' edition';
      const note=scope+(result?.fetchedAt?' · Updated '+date(result.fetchedAt):'');
      if(old?.signature===signature){old.note.textContent=note;continue;}
      const section=node('section',undefined,'nr-topic-section'), head=node('div',undefined,'nr-section-head'), title=node('h3'), link=node('a',label+' →');
      link.href='/news/'+id+'?edition='+encodeURIComponent(activeEdition);title.append(link);head.append(title);section.append(head);
      const list=node('div',undefined,'nr-topic-stories');
      const photo=rows.length && window.FYNXNewsroomMedia?.createFigure(id,{story:rows[0]});
      if(photo)section.append(photo);
      window.FYNXNewsReaderData?.prefetch(rows.slice(0,1).filter(i=>!i.desk));
      rows.forEach((item,index)=>list.append(miniStory(item,index>0||!photo)));
      if(!rows.length)list.append(node('p',result?'No additional reports available. Open the desk for more coverage.':'Loading the latest reporting…','nr-empty'));
      const stamp=node('p',note,'nr-source-note');section.append(list,stamp);
      if(old)old.section.replaceWith(section);else host.append(section);
      topicNodes.set(id,{signature,section,note:stamp});
    }
  }
  let topicsVisible = false;
  function prepareTopics() {
    const host = $('homeTopicSections');
    if (!host) return;
    renderTopics();
    if (!window.IntersectionObserver) { topicsVisible=true; refreshTopics(); return; }
    // Reserve the first requests for the lead, prices and chart.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      topicsVisible=true;
      refreshTopics();
    }, {rootMargin:'800px 0px'});
    observer.observe(host);
  }
  async function refreshTopics(force = false) {
    if (!topicsVisible && !force) return;
    const code=edition(); if(topicPending===code)return;
    const request=++topicRequest; topicPending=code;
    const service=window.FYNXMarketIntelligenceData;
    const current=()=>request===topicRequest && code===edition();
    const settle=(id,result)=>{
      if(!current())return;
      topicResults=[...topicResults.filter(value=>value.id!==id),{id,result}];
      renderTopics();
    };
    try {
      await Promise.all(topics.map(async ([id])=>{
        const previous=topicResults.find(v=>v.id===id)?.result;
        let result;
        try {result=await service?.loadHeadlines(id,{edition:code,force});}catch{}
        if(!current())return;
        if(!result?.items?.length || (result.edition && result.edition!==code)){
          result=previous?.items?.length ? previous : {items:[],status:'unavailable'};
        }
        if(result.borrowed)result={...result,items:result.items.map(row=>row.edition==='global'?{...row,fromGlobal:true}:row)};
        settle(id,result);
        // An archive belongs to this named desk. Never race an older snapshot
        // against a live answer or repaint other desks as it arrives.
        if(topicNodes.get(id).section.querySelectorAll('article').length<3 && window.FynxCoverage?.archive){
          try{
            const extra=await window.FynxCoverage.archive(id,code).first(force);
            if(extra.items.length)settle(id,{...result,supplement:extra.items.map(row=>({...row,stale:true}))});
          }catch{}
        }
      }));
    }finally{if(request===topicRequest)topicPending='';}
    if(!force&&request===topicRequest&&topicResults.some(value=>!recent(value.result?.items,code).length&&value.result?.status==='unavailable'))setTimeout(()=>{if(request===topicRequest&&!document.hidden)refreshTopics(true);},45000);
  }
  function switchEdition() {
    columnObserver?.disconnect();
    briefingRows=[];
    $('homeMoreStories')?.replaceChildren();
    delete $('homeLeadStory').dataset.articleId;
    activeEdition=edition(); briefing=null;topicResults=[];briefingSignature='';topicSignature='';
    ++briefingRequest;++topicRequest;briefingPending='';topicPending='';
    $('homeLeadStory').replaceChildren(node('h2','Checking '+editionLabel(activeEdition)+' reporting…'));
    $('homeLeadStory').setAttribute('aria-busy','true');$('homeLatestStories').replaceChildren();$('homeSecondaryStories').replaceChildren();
    $('briefingSource').textContent='FYNX · Market intelligence';
    $('homeEditionStatus').textContent=editionLabel(activeEdition)+' edition';$('homeBriefingStatus').textContent='Checking published sources for the selected edition.';
    renderTopics();refreshBriefing();refreshTopics();mountCalendar();
  }
  let renderedQuotes;
  function renderQuotes(data) {
    if (!data?.quotes || data===renderedQuotes) return;
    renderedQuotes=data;
    const rows = $('homeQuoteRows'); rows.replaceChildren();
    for (const item of window.FynxTerminalData.instruments) {
      const row = node('tr'), name = node('td'), price = node('td'), change = node('td'), q = data.quotes[item.symbol];
      name.append(node('strong',item.shortName),node('small',item.name));
      if (q) {
        const a = node('a',q.price.toLocaleString('en-US',{minimumFractionDigits:['EURUSD=X','GBPUSD=X'].includes(q.symbol)?4:2,maximumFractionDigits:['EURUSD=X','GBPUSD=X'].includes(q.symbol)?4:2})); a.href = q.sourceURL; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = q.source + ' · ' + q.currency;
        const time = node('time',window.FynxQuoteDisplay?.description(q,item,data.stale) || new Date(q.asOf).toLocaleString());
        time.dateTime = q.asOf;
        price.append(a,node('small',q.source),time);
        change.textContent = q.changePercent === null ? '—' : `${q.changePercent>0?'▲ ':q.changePercent<0?'▼ ':''}${Math.abs(q.changePercent).toFixed(2)}%${q.basis==='24 hours'?' 24h':''}`;
        change.className = q.changePercent>0?'nr-positive':q.changePercent<0?'nr-negative':''; change.title = q.basis;
      } else {price.textContent = '—'; change.textContent = 'Unavailable';}
      row.append(name,price,change); rows.append(row);
    }
    const sources = [...new Set(Object.values(data.quotes).map(q => q.source))];
    $('homeQuoteStatus').textContent = `${data.stale?'Saved quotes. ':''}Global instruments · Indicative · ${sources.join(' / ') || 'Source unavailable'}. ETFs are fund prices. Changes follow each source’s comparison period. Quote times are local. Checks every 15 minutes. News edition does not change these global instruments.`;
  }
  function drawHistory(data) {
    const target = $('homeHistoryChart'); target.replaceChildren();
    if (!data.bars.length) {target.append(node('p','Daily price history is unavailable.')); $('homeChartSource').textContent = data.message; return;}
    const bars = data.bars.slice(-30), values = bars.map(b => b.close), low = Math.min(...values), high = Math.max(...values), span = high-low || high*.01;
    const coords = values.map((value,i) => [i/Math.max(1,values.length-1)*460+10, 170-(value-low)/span*145]);
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns,'svg'); svg.setAttribute('viewBox','0 0 480 195'); svg.setAttribute('role','img');
    const title = document.createElementNS(ns,'title'); title.textContent = `SPY adjusted daily closes, ${bars[0].date} to ${bars.at(-1).date}. From ${values[0].toFixed(2)} to ${values.at(-1).toFixed(2)} USD.`; svg.append(title);
    for (const y of [25,73,121,170]) {const line = document.createElementNS(ns,'line'); Object.entries({x1:0,x2:480,y1:y,y2:y,stroke:'#24332b','stroke-width':1}).forEach(([k,v]) => line.setAttribute(k,v)); svg.append(line);}
    const area = document.createElementNS(ns,'path'); area.setAttribute('d',`M ${coords.map(c=>c.join(',')).join(' L ')} L 470,180 L 10,180 Z`); area.setAttribute('fill','#275d4533'); svg.append(area);
    const line = document.createElementNS(ns,'polyline'); line.setAttribute('points',coords.map(c=>c.join(',')).join(' ')); line.setAttribute('fill','none'); line.setAttribute('stroke','#71c7a0'); line.setAttribute('stroke-width','2.5'); svg.append(line); target.append(svg);
    $('homeChartValue').textContent = '$'+values.at(-1).toFixed(2);
    const caption = $('homeChartSource'); caption.replaceChildren();
    const source = node('a',data.source); source.href = data.sourceURL; source.target = '_blank'; source.rel = 'noopener noreferrer';
    caption.append(`${bars[0].date} — ${bars.at(-1).date} · Adjusted daily close · `,source,data.stale?' · Saved history':'');
  }
  function mountCalendar() {
    calendarCleanup();
    const wrap = $('homeEconomicCalendar'); if (!wrap) return;
    const currencies={us:'USD',uk:'GBP',canada:'CAD',europe:'EUR',japan:'JPY',australia:'AUD',india:'INR'}, currency=currencies[edition()];
    $('homeCalendarScope').textContent=(currency ? editionLabel(edition())+' edition: '+currency+' releases, high and medium importance.' : 'High and medium importance releases for every major currency.');
    if (!window.FynxCalendar) { wrap.replaceChildren(node('p','The economic calendar could not be loaded. Use the full calendar.','nr-empty')); return; }
    calendarCleanup = window.FynxCalendar.mount(wrap, {compact: true, limit: 8, currencies: currency ? [currency] : null});
  }
  function mirrorSessions() {
    const host = document.querySelector('[data-terminal-sessions]'); if (!host) return;
    host.replaceChildren();
    for (const [key,name] of [['London','London'],['NewYork','New York'],['Sydney','Sydney'],['Asia','Asia']]) {
      const badge = $('badge'+key); if (!badge) continue; const label = node('span',undefined,badge.classList.contains('open')?'is-open':'');
      label.append(name+' ',node('b',badge.textContent)); host.append(label);
    }
  }
  function start() {
    if (!$('homeLeadStory') || !window.FynxTerminalData) return;
    activeEdition=edition();refreshBriefing();prepareTopics();
    const refreshQuotes=()=>window.FynxTerminalData.loadQuotes().then(renderQuotes).catch(()=>{});
    refreshQuotes();document.addEventListener('fynx:terminal-quotes',event=>renderQuotes(event.detail));
    window.FynxTerminalData.loadHistory().then(drawHistory).catch(()=>{$('homeChartSource').textContent='Daily price history is temporarily unavailable.';});
    mountCalendar();mirrorSessions();
    $('homeBriefingRefresh').addEventListener('click',event=>{
      // Keep the button in the tab order while requests settle, but ignore
      // activation during the same pending interval as native disabled.
      if(event.currentTarget.getAttribute('aria-disabled')==='true')return;
      refreshBriefing(true);refreshTopics(true);
    });
    document.addEventListener('fynx:terminal-header',mirrorSessions);
    document.addEventListener('fynx:edition-change',switchEdition);
    function checkCoverage() {
      if(document.hidden)return;
      if(briefing)renderBriefing(briefing);
      if(topicResults.map(value=>value.id+':'+recent(value.result?.items,activeEdition).map(item=>item.url).join('|')).join(';')!==topicSignature)renderTopics();
      if(Date.now()-lastAttempt>=cadence){refreshBriefing();refreshTopics();}
    }
    let sessionTimer,coverageTimer;
    function suspend(){clearInterval(coverageTimer);clearInterval(sessionTimer);}
    function resume(){
      suspend();
      if(document.hidden)return;
      coverageTimer=setInterval(checkCoverage,60000);
      sessionTimer=setInterval(mirrorSessions,20000);
    }
    resume();
    window.addEventListener('pagehide',suspend);
    window.addEventListener('pageshow',e=>{if(e.persisted){resume();checkCoverage();mirrorSessions();}});
    window.addEventListener('fynx:news-updated',event=>{
      if(document.hidden || event.detail?.official || (event.detail?.edition && event.detail.edition!==edition()))return;
      if(!event.detail?.category || event.detail.category==='all')refreshBriefing();
      else refreshTopics();
    });
    document.addEventListener('visibilitychange',()=>{resume();if(!document.hidden){checkCoverage();mirrorSessions();}});
    let theme=document.documentElement.dataset.theme;
    new MutationObserver(()=>{if(theme!==document.documentElement.dataset.theme){theme=document.documentElement.dataset.theme;mountCalendar();}}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
