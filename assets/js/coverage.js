/* Shared public news archive. Keep each visible list stable while checking
   for updates. A failed refresh preserves verified rows. */
(function () {
  'use strict';
  const endpoint = /(^|\.)vercel\.app$/.test(location.hostname) ? '/fn/world.js?' : 'https://fynxfinanceworld.vercel.app/fn/world.js?';
  const pending = new Map(), cache = new Map();
  async function load(params, force=false) {
    const url = endpoint + new URLSearchParams(params);
    if (!force && cache.get(url)?.until > Date.now()) return cache.get(url).result;
    if (pending.has(url)) return pending.get(url);
    const request = (async()=>{
      const controller = new AbortController();
      const timer = setTimeout(()=>controller.abort(),12000);
      try {
        const r = await fetch(url,{credentials:'omit',signal:controller.signal});
        if (!r.ok) throw new Error('Source unavailable');
        const result = await r.json();
        const ttl = {forecast:600,sun:3600,alerts:120,football:60}[params.kind];
        if (cache.size >= 24) cache.delete(cache.keys().next().value);
        cache.set(url,{result,until:Date.now()+ttl*1000});
        return result;
      } finally { clearTimeout(timer); }
    })().finally(()=>pending.delete(url));
    pending.set(url,request);
    return request;
  }
  function unique(list) {
    const seen = new Set(), bySource=new Map();
    return list.filter(row=>{
      if (!row?.title || !row.source || !row.url || !Number.isFinite(Date.parse(row.publishedAt))) return false;
      let url;
      try {
        url = new URL(row.url);
        if (url.protocol!=='https:' || url.username || url.password) return false;
        url.hash='';
        for(const key of [...url.searchParams.keys()]) if (/^(utm_|fbclid|gclid|oc$)/i.test(key)) url.searchParams.delete(key);
      } catch {return false;}
      const keys=[url.href,row.articleId||row.id,row.title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')].filter(Boolean);
      if (keys.some(key=>seen.has(key))) return false;
      // Some wires republish a headline with very small wording changes.
      // Keep different numbers, different publishers and distinct updates.
      const words=new Set(row.title.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.filter(word=>!/^(a|an|and|the|in|on|for|of|to|at|by|with|as)$/i.test(word)));
      if(words.size>=6){
        const prior=bySource.get(row.source)||[];
        const time=Date.parse(row.publishedAt);
        if(prior.some(p=>{
          if(Math.abs(p.time-time)>=1800000 || p.words.size!==words.size)return false;
          const changed=[...words].filter(w=>!p.words.has(w));
          if(!changed.length)return true;
          // Only fold a one-word paraphrase of a long headline. Preserve
          // changes in figures, direction or negation as separate updates.
          const important=/[0-9]|^(no|not|never|more|less|up|down|cuts?|hikes?|raises?|rises?|falls?|drops?|gains?|loses?|adds?|wins?|beats?|misses?)$/i;
          return words.size>=8 && changed.length===1 && !important.test(changed[0]) &&
            [...p.words].every(w=>words.has(w)||!important.test(w));
        }))return false;
        prior.push({time,words});bySource.set(row.source,prior);
      }
      keys.forEach(key=>seen.add(key));
      return true;
    });
  }
  const currentLanguage=()=>(window.FynxTranslate?.language || document.documentElement.lang || 'en').split('-')[0];
  const archiveSource = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/world-data/';
  // Race the hosted snapshot with a bounded timeout. If the publisher is down
  // or behind, the packaged, dated section remains available and identifies itself.
  async function snapshot(desk,force,hostedOnly=false){
    if(!/^[a-z0-9-]{1,48}$/.test(desk))throw new Error('Unknown section');
    const file='news-'+desk+'.json';
    if(!force && cache.get(file)?.until>Date.now())return cache.get(file).result;
    const key=hostedOnly?'hosted:'+file:file;
    if(pending.has(key))return pending.get(key);
    const request=(async()=>{
      async function get(url,ms){
        const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),ms);
        try{
          const res=await fetch(url,{signal:ctl.signal,credentials:'omit',referrerPolicy:'no-referrer'});
          if(!res.ok)throw new Error('Index unavailable');
          const json=await res.json();
          if(json.source!=='https://www.gdeltproject.org/'||!Array.isArray(json.reports)||!Number.isFinite(Date.parse(json.fetchedAt)))throw new Error('Invalid index');
          return json;
        }finally{clearTimeout(timer);}
      }
      let result;
      // Sports has a larger index and no separate primary live feed.
      const sports=window.FynxRelevance?.familyOf?.(desk)==='sports';
      try{result=await get(archiveSource+file,sports?6500:1800);}
      catch(error){
        if(hostedOnly)throw error;
        result=await get('/assets/world/news/'+file,5500);result.packaged=true;
      }
      if(cache.size>=24)cache.delete(cache.keys().next().value);
      cache.set(file,{result,until:Date.now()+300000});
      return result;
    })().finally(()=>pending.delete(key));
    pending.set(key,request);
    return request;
  }
  // The broad index includes general-interest stories. Only show finance and
  // business reports there when filling the all-markets briefing.
  const marketSubject = /\b(?:stocks?|shares?|equities|nasdaq|dow jones|S&P|wall street|bonds?|treasur(?:y|ies)|earnings|profits?|revenues?|financial|bank(?:s|ing)?|invest(?:or|ment|ing)s?|interest rates?|inflation|gdp|econom(?:y|ic|ics)|trade deal|tariffs?|currenc(?:y|ies)|forex|crypto(?:currency)?|bitcoin|oil prices?|gold prices?|commodit(?:y|ies)|mercados?|acciones|bolsa|bancos?|inflación|economía|marchés?|bourse|banques?|économie)\b/i;
  async function reports({desk,edition,lang,opinion,reader},force,initial){
    const {reports,fetchedAt,packaged}=initial || await snapshot(desk,force);
    const now=Date.now();
    const rows=[];
    for(const entry of reports){
      if(!Array.isArray(entry))continue;
      const [publishedAt,title,url,language,id]=entry;
      const at=Date.parse(publishedAt);
      if(!Number.isFinite(at)||at>now||now-at>366*86400000||typeof title!=='string'||!title.trim()||
          !/^[a-f0-9]{64}$/.test(id)||!['en','es','fr'].includes(language)||!['en',lang].includes(language))continue;
      if(!reader && desk==='all' && !marketSubject.test(title.split(/ [-–|] /)[0]))continue;
      // Section desks keep only stories whose subject belongs there (assets/js/content-relevance.js).
      if(!reader && desk!=='all' && window.FynxRelevance && !(window.FynxRelevance.matchesTopic || window.FynxRelevance.accepts)({title,url},desk,opinion))continue;
      if(opinion&&!window.FynxRelevance?.matchesTopic&&!/\b(?:opinion|commentary|analysis|column|editorial|essay|análisis|analyse|avis)\b/i.test(title))continue;
      let host;
      try{
        const u=new URL(url);
        if(u.protocol!=='https:'||u.username||u.password||u.port||!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(u.hostname))continue;
        host=u.hostname.replace(/^www\./,'');
      }catch{continue;}
      const params={id,edition,category:'all',desk,...(language==='en'?{}:{lang:language}),...(opinion?{opinion:'1'}:{})};
      const row={id,articleId:id,title,url,publishedAt,source:host,edition,desk,language,category:'all',
        readerUrl:'/news/article?'+new URLSearchParams(params)};
      const projection=window.FynxRelevance?.present?.(row)||row;
      if(reader||projection.recommend!==false)rows.push(projection);
    }
    const items=unique(rows.sort((a,b)=>Number(b.language===lang)-Number(a.language===lang)));
    const stale=packaged || now-Date.parse(fetchedAt)>2*3600000;
    return {items,fetchedAt,status:stale?'cached':'fresh',message:stale?'Showing a saved index. Check each publication date.':''};
  }
  // A small same-origin first page ships with each release. It is supplemental
  // global reporting, never a replacement for the edition cache or the live feed.
  async function starter(desk,edition,opinion=false){
    if(!/^[a-z0-9-]{1,48}$/.test(desk))return null;
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(),2400);
    try {
      const res=await fetch('/assets/world/news/news-'+desk+'.json',{signal:controller.signal,credentials:'omit'});
      if(!res.ok)return null;
      const data=await res.json();
      const age=Date.now()-Date.parse(data.fetchedAt);
      if(data.source!=='https://www.gdeltproject.org/' || !Array.isArray(data.reports) ||
        !(age>=0 && age<7*86400000))return null;
      const lang=currentLanguage();
      const result=await reports({desk,edition,lang,opinion},false,{...data,packaged:true});
      const items=result.items.filter(row=>Date.now()-Date.parse(row.publishedAt)<7*86400000)
        .sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt))
        .slice(0,20).map(row=>({...row,stale:true}));
      if(!items.length)return null;
      return {...result,items,edition,stale:true,message:'Saved global coverage. Publication dates are shown.'};
    } catch {return null;} finally {clearTimeout(timer);}
  }
  // Keep primary reporting first within each age band. A partial refresh can
  // replace a matching story, but must not evict the rest of a working list.
  const day=86400000, target=20;
  function combine(edition,primary,saved){
    const now=Date.now();
    const valid=row=>row && (!row.edition||row.edition===edition) &&
      typeof row.title==='string' && typeof row.source==='string' &&
      Date.parse(row.publishedAt)<=now+300000 && now-Date.parse(row.publishedAt)<7*day;
    const current=unique((primary?.items||[]).filter(valid));
    const extra=unique(saved.filter(valid)).sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt));
    const items=unique([...current,...extra]).sort((a,b)=>
      Math.floor(Math.max(0,now-Date.parse(a.publishedAt))/day)-Math.floor(Math.max(0,now-Date.parse(b.publishedAt))/day));
    const rows=items.slice(0,Math.max(target,current.length));
    const added=rows.some(row=>!current.includes(row));
    const previous=rows.some(row=>now-Date.parse(row.publishedAt)>=day);
    const stale=!current.length||!!primary?.stale;
    return {...primary,edition,items:rows,stale,filled:true,
      status:rows.length?(stale?'cached':'fresh'):'unavailable',
      message:!rows.length?'Check the Newsroom for more coverage.':
        [added?'Includes saved reporting.':'',previous?'Earlier stories show their original dates.':''].filter(Boolean).join(' ')};
  }
  async function briefing({edition,force=false,previous=[],paint}={}){
    edition=edition||window.FynxEdition?.get()||'us';
    const saved=[];
    let result,done=false,hosted;
    function keep(rows) {
      if(done || !rows?.length)return;
      saved.push(...rows.map(row=>({...row,stale:true})));
      const early=combine(edition,result,saved);
      if(early.items.length)paint?.(early);
    }
    // Local and hosted indexes are independent of the publisher request. A
    // fast, complete response never needs a second network provider.
    const cache=window.FYNXMarketIntelligenceData?.getCachedHeadlines?.('all',{edition});
    keep([...(cache?.edition===edition?cache.items:[]),...previous]);
    const local=saved.length<target?starter('all',edition).then(result=>keep(result?.items)):null;
    // When starter already owns the packaged file, a hosted outage must
    // not download that same file a second time.
    const supplement=()=>hosted ||= snapshot('all',force,!!local)
      .then(data=>reports({desk:'all',edition,lang:currentLanguage()},force,data))
      .then(result=>keep(result.items)).catch(()=>{});
    const timer=setTimeout(supplement,1200);
    try {
      try { result=await window.FynxTerminalData.loadBriefing({edition,force}); } catch {}
      if(result?.edition && result.edition!==edition)result=null;
      const main=combine(edition,result,[]);
      if(main.items.length>=target && !main.stale)return main;
      const partial=combine(edition,result,saved);
      if(partial.items.length)paint?.(partial);
      await Promise.all([local,supplement()]);
      return combine(edition,result,saved);
    } finally { done=true;clearTimeout(timer); }
  }

  function archive(desk,edition,opinion=false){
    const lang=currentLanguage();
    let remaining=true,task;
    async function first(force){
      const result=await reports({desk,edition,lang,opinion},force);
      remaining=false;
      return result;
    }
    return {
      get more(){return remaining;},
      first,
      async recentInLanguage(){
        // A bounded preview of this desk, without consuming the existing Load More archive.
        if (!['es','fr'].includes(lang)) return [];
        const result=await reports({desk,edition,lang,opinion},false);
        const cutoff=Date.now()-7*86400000;
        return result.items.filter(row=>row.language===lang && Date.parse(row.publishedAt)>=cutoff)
          .sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt))
          .slice(0,60).map(row=>result.status==='cached'?{...row,stale:true}:row);
      },
      async fill(list,count){
        const items=unique(list);
        if(!remaining||items.length>=count)return items;
        if(!task)task=first().finally(()=>{task=null;});
        const result=await task;
        return unique([...items,...result.items]);
      }
    };
  }
  function href(item) {
    if (!item?.desk || !/^[a-z0-9-]+$/.test(item.desk) || !/^[a-f0-9]{64}$/.test(item.id)) return null;
    const url=new URL(item.readerUrl,location.origin);
    if(url.origin!==location.origin || url.pathname!=='/news/article' || url.searchParams.get('id')!==item.id || url.searchParams.get('desk')!==item.desk) return null;
    return url.pathname+url.search;
  }
  async function read(params,force) {
    const desk=params.get('desk'), edition=params.get('edition')||'us', opinion=params.get('opinion')==='1';
    let result;
    try {result=await reports({desk,edition,lang:params.get('lang')||'en',opinion,reader:true},force);}
    catch {result={items:[]};}
    const matches=i=>i.id===params.get('id');
    let row=result.items.find(matches);
    // The hosted index can roll forward between first paint and opening a story.
    if(!row){
      const saved=await starter(desk,edition,opinion);
      row=saved?.items.find(matches);
      if(row)result=saved;
    }
    if(!row) throw new Error('This report has left the index. Return to the section to check newer coverage.');
    return {...row,sourceUrl:row.url,preparedAt:result.fetchedAt,coverageLevel:'headline-only',
      coverageNote:'This entry includes a verified headline and publication details.',
      related:result.items.filter(i=>i.id!==row.id&&i.recommend!==false).slice(0,5)};
  }
  async function videos(){
    const key='fynx_video_library_v1';
    try{
      const saved=JSON.parse(localStorage.getItem(key));
      if(saved&&Date.now()-saved.at<600000&&Array.isArray(saved.value))return saved.value;
    }catch{}
    const r=await fetch(endpoint.replace('world.js?','feed.js?kind=library'),{credentials:'omit',signal:AbortSignal.timeout(6000)});
    if(!r.ok)return [];
    const {items}=await r.json();
    if(!Array.isArray(items))return [];
    try{localStorage.setItem(key,JSON.stringify({at:Date.now(),value:items}));}catch{}
    return items;
  }
  window.FynxCoverage={archive,briefing,starter,unique,load,read,href,videos};
})();
