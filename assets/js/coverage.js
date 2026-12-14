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
    const seen = new Set();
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
      keys.forEach(key=>seen.add(key));
      return true;
    });
  }
  const archiveSource = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/world-data/';
  // Race the hosted snapshot with a bounded timeout. If the publisher is down
  // or behind, the packaged, dated section remains available and identifies itself.
  async function snapshot(desk,force){
    if(!/^[a-z0-9-]{1,48}$/.test(desk))throw new Error('Unknown section');
    const file='news-'+desk+'.json';
    if(!force && cache.get(file)?.until>Date.now())return cache.get(file).result;
    if(pending.has(file))return pending.get(file);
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
      try{result=await get(archiveSource+file,1800);}
      catch{result=await get('/assets/world/news/'+file,5500);result.packaged=true;}
      if(cache.size>=24)cache.delete(cache.keys().next().value);
      cache.set(file,{result,until:Date.now()+300000});
      return result;
    })().finally(()=>pending.delete(file));
    pending.set(file,request);
    return request;
  }
  // The broad index includes general-interest stories. Only show finance and
  // business reports there when filling the all-markets briefing.
  const marketSubject = /\b(?:stocks?|shares?|equities|nasdaq|dow jones|S&P|wall street|bonds?|treasur(?:y|ies)|earnings|profits?|revenues?|financial|bank(?:s|ing)?|invest(?:or|ment|ing)s?|interest rates?|inflation|gdp|econom(?:y|ic|ics)|trade deal|tariffs?|currenc(?:y|ies)|forex|crypto(?:currency)?|bitcoin|oil prices?|gold prices?|commodit(?:y|ies)|mercados?|acciones|bolsa|bancos?|inflación|economía|marchés?|bourse|banques?|économie)\b/i;
  async function reports({desk,edition,lang,opinion,reader},force,initial){
    const {reports,fetchedAt,packaged}=initial || await snapshot(desk,force);
    credit();
    const now=Date.now();
    const rows=[];
    for(const entry of reports){
      if(!Array.isArray(entry))continue;
      const [publishedAt,title,url,language,id]=entry;
      const at=Date.parse(publishedAt);
      if(!Number.isFinite(at)||at>now||now-at>366*86400000||typeof title!=='string'||!title.trim()||
          !/^[a-f0-9]{64}$/.test(id)||!['en','es','fr'].includes(language)||!['en',lang].includes(language))continue;
      if(!reader && desk==='all' && !marketSubject.test(title.split(/ [-–|] /)[0]))continue;
      if(opinion&&!/\b(?:opinion|commentary|analysis|column|editorial|essay|análisis|analyse|avis)\b/i.test(title))continue;
      let host;
      try{
        const u=new URL(url);
        if(u.protocol!=='https:'||u.username||u.password||u.port||!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(u.hostname))continue;
        host=u.hostname.replace(/^www\./,'');
      }catch{continue;}
      const params={id,edition,category:'all',desk,...(language==='en'?{}:{lang:language}),...(opinion?{opinion:'1'}:{})};
      rows.push({id,articleId:id,title,url,publishedAt,source:host,edition,desk,language,category:'all',
        readerUrl:'/news/article?'+new URLSearchParams(params)});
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
      const lang=(window.FynxTranslate?.language || document.documentElement.lang || 'en').split('-')[0];
      const result=await reports({desk,edition,lang,opinion},false,{...data,packaged:true});
      const items=result.items.filter(row=>Date.now()-Date.parse(row.publishedAt)<7*86400000)
        .sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt))
        .slice(0,20).map(row=>({...row,stale:true}));
      if(!items.length)return null;
      return {...result,items,edition,stale:true,message:'Saved global coverage. Publication dates are shown.'};
    } catch {return null;} finally {clearTimeout(timer);}
  }
  function archive(desk,edition,opinion=false){
    const lang=(window.FynxTranslate?.language||document.documentElement.lang||'en').split('-')[0];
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
    let result=await reports({desk,edition,lang:params.get('lang')||'en',opinion,reader:true},force);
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
      coverageNote:'Publisher metadata via the GDELT Project. Read the original for the full report.',
      related:result.items.filter(i=>i.id!==row.id).slice(0,5)};
  }
  function credit(){
    if(!document.querySelector('[data-coverage-credit]')){
      const box=document.createElement('p'),a=document.createElement('a');
      box.dataset.coverageCredit='';box.style.cssText='font:inherit;font-size:.84rem;max-width:78rem;margin:1rem auto;padding:0 1rem';
      a.href='https://www.gdeltproject.org/';a.textContent='The GDELT Project';
      box.append('Supplemental headline metadata · ',a);
      document.querySelector('main')?.append(box);
    }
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
  window.FynxCoverage={archive,starter,unique,load,read,href,videos};
})();
