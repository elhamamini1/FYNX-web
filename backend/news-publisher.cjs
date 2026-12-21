'use strict';
const {Parser}=require('htmlparser2');
const Reader=require('./news-reader.cjs');
const Images=require('./news-images.cjs');
const {resolveGoogle}=require('./google-news-link.cjs');
const agent='FYNX-NewsReader/1.0 (+https://fynxnews.com/news)';
const preview='https://fynxfinanceworld.vercel.app/fn/preview.js?';
const google=/^https:\/\/news\.google\.com\/(?:rss\/)?(?:articles|read)\/[A-Za-z0-9_-]{20,2048}(?:\?|$)/;
const normal=s=>Reader.plain(s,900).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const words=s=>new Set(normal(s).split(' ').filter(t=>t.length>=3&&!/^(and|the|for|with|from|after|news|market|markets|stocks|shares|today|wall|street|this|that|report|live|says|what|more|amid)$/.test(t)));
function matches(a,b) {
  if(!a||!b)return false;
  const left=words(a),right=words(b);
  if(normal(a)===normal(b))return true;
  const common=[...left].filter(t=>right.has(t));
  return common.length>=3&&common.length>=Math.ceil(left.size*.5)&&common.length>=Math.ceil(right.size*.45);
}
const noSnippet=value=>/\b(?:nosnippet|noindex|none|noarchive|noai|noimageai)\b|max-snippet\s*:\s*\d/i.test(value||'');
const blocked=/\b(?:sign up|subscribe|cookie policy|copyright|click here|advertisement|sponsored|terms of use|your browser|all rights reserved|sign in|join our|read more|follow us|your inbox|please enable|for subscribers|try for free|stream .{0,65}for free|watch live|download (?:our|the) app|newsletter|investing involves risk)\b|https?:\/\/|www\.|[<>]/i;

// Inspect only public head metadata and visible paragraphs in the matching
// article. Ignore all script payloads, including JSON-LD, and sibling widgets.
function publicEvidence(html,item,headers={}) {
  if(!html||noSnippet(headers['x-robots-tag'])||Buffer.byteLength(html)>1400000)return null;
  const meta=new Map(),stack=[],articles=[];
  let title='',h1='',denied=false,restricted=/"isAccessibleForFree"\s*:\s*(?:false|"false")|"(?:requiresSubscription|isPremium)"\s*:\s*true|subscribe to (?:continue|unlock|read)|sign in to (?:read|continue)/i.test(html);
  const parser=new Parser({
    onopentag(tag,a){
      const parent=stack.at(-1)||{},label=[a.id,a.class].join(' ');
      if(/(?:^|[\s_-])(?:paywall|metered|subscription-wall|registration-wall|premium-content|subscriber-only)(?:[\s_-]|$)/i.test(label))restricted=true;
      if(tag==='meta'){
        const name=(a.property||a.name||'').toLowerCase();
        if(/^(?:robots|googlebot|fynx-newsreader)$/.test(name)&&noSnippet(a.content))denied=true;
        if(name==='article:content_tier'&&/paid|locked|metered/i.test(a.content))restricted=true;
        if(parent.inHead&&a.content&&/^(?:og:title|og:description|description|twitter:description|article:published_time)$/.test(name))meta.set(name,a.content.slice(0,1600));
      }
      const skip=parent.skip||/^(?:script|style|template|iframe|noscript|nav|form|footer|aside|figure|button|svg|dialog|video)$/.test(tag)||
        'hidden' in a||'inert' in a||'data-nosnippet' in a||a['aria-hidden']==='true'||/display\s*:\s*none|visibility\s*:\s*hidden/i.test(a.style)||
        /(?:^|[\s_-])(?:related|ad|advert|promo|comment|comments|recommendations?|newsletter|sidebar|outbrain|share|caption|disclaimer|suggested|more-stories|byline)(?:[\s_-]|$)/i.test(label);
      let article=parent.article;
      if(!skip&&(tag==='article'||!article&&a.itemprop==='articleBody')) {
        article={head:'',parts:[]};articles.push(article);
      }
      stack.push({skip,article,inHead:tag==='head'||parent.inHead,
        capture:tag==='h1'||tag==='title'||(tag==='p'&&article)?{tag,value:''}:parent.capture,tag});
    },
    ontext(text){const top=stack.at(-1);if(!top?.skip&&top?.capture&&top.capture.value.length<5000)top.capture.value+=text;},
    onclosetag(tag,implied){
      const node=stack.pop();
      if(node?.skip||!node?.capture||node.capture.tag!==tag)return;
      const value=Reader.plain(node.capture.value,4000);
      if(tag==='title'&&!title)title=value;
      if(tag==='h1'){h1||=value;if(node.article)node.article.head||=value;}
      if(tag==='p'&&!implied&&value.length>=32&&!blocked.test(value)&&node.article.parts.length<75)node.article.parts.push(value);
    }
  });
  parser.end(html);
  const headline=h1||meta.get('og:title')||title,stamp=Date.parse(meta.get('article:published_time'));
  if(denied||!matches(item.title,headline)||Number.isFinite(stamp)&&Math.abs(stamp-Date.parse(item.pubDate))>36*3600000)return null;
  const clean=s=>Reader.sentenceList(s.replace(/[\p{Extended_Pictographic}\uFE0F]+/gu,' ')).filter(x=>
    /[.!]["”’')]*$/.test(x)&&!blocked.test(x)&&!/[…]|\.\.\./.test(x)&&x.split(/\s+/).length<=35&&
    !/^(?:He|She|They|It|That|This|These|Those|His|Her|Its|Their|Such|There|But it|If so|If not|So far this|As such)\b/.test(x)&&normal(x)!==normal(item.title));
  // Never read through a paywall. A publisher's public description is the
  // only candidate on metered pages, subject to the same snippet controls.
  const descriptions=['og:description','description','twitter:description'].flatMap(k=>clean(meta.get(k)||''));
  const article=articles.find(a=>matches(item.title,a.head))||(articles.length&&!articles[0].head&&articles.slice(1).every(a=>a.head)?articles[0]:null);
  const body=restricted?[]:(article?.parts||[]).flatMap(clean);
  const subject=words(item.title);
  const relevant=s=>[...words(s)].some(t=>subject.has(t));
  const lines=body.length&&body.slice(0,3).some(relevant)?body:descriptions;
  const unique=[];
  for(const line of lines){
    if(unique.length===0&&!relevant(line))continue;
    if(!unique.some(s=>normal(s)===normal(line)||matches(s,line)))unique.push(line);
    if(unique.length===14)break;
  }
  if(!unique.length)return null;
  if(unique.length>1&&/^(?:And|But|So|While that|However|Meanwhile)\b/i.test(unique[0])&&unique.slice(1).some(relevant))unique.shift();
  return {sourceText:unique.join(' '),preferLead:true,coverageLevel:lines===body?'source-text':'publisher-excerpt',sourceAccess:lines===body?'public-source':'public-description'};
}

function createPublisher({request=Images.createTransport(),locate=Images.publisherFor,decode=resolveGoogle,clock=Date.now}={}){
  const robots=new Map(),cache=new Map(),pending=new Map();
  function save(map,key,value,ttl,max) {
    map.delete(key);map.set(key,{value,until:clock()+ttl});
    while(map.size>max)map.delete(map.keys().next().value);
  }
  async function scan(item,id,until) {
    const remaining=()=>Math.max(1,until-clock());
    const read=(url,maxBytes,accept,limit,prefix=false)=>{
      if(clock()>=until)throw Error('Reader deadline');
      return request(url,{redirects:false,maxBytes,prefix,timeoutMs:Math.min(limit,remaining()),headers:{'User-Agent':agent,Accept:accept}});
    };
    let url=item.verifiedDesk?item.link:locate(id,item.link);
    if(!url){
      // Reuse the same cached Google resolution as the photo pipeline. Never
      // use a client-supplied publisher URL or follow an unchecked redirect.
      try{
        const r=await read(preview+new URLSearchParams({u:item.link}),64000,'application/json',1150);
        if(!/^application\/json\b/i.test(r.headers['content-type']))return null;
        const v=JSON.parse(r.body.toString()).previews?.[item.link];
        if(!v||v.error)return null;
        url=v.url;
      }catch(error){
        if([401,403,429].includes(error.httpStatus)||remaining()<650)return null;
        url=await decode(item.link,AbortSignal.timeout(Math.min(950,remaining())));
      }
    }
    url=Reader.safeURL(url);
    if(!url)return null;
    const target=new URL(url);
    if(/(^|\.)google\.com$/i.test(target.hostname)||target.pathname==='/')return null;
    let rules=robots.get(target.origin);
    if(!rules||rules.until<=clock()){
      let text;
      try{
        const r=await read(target.origin+'/robots.txt',200000,'text/plain',850);
        if(r.status!==200||/html/i.test(r.headers['content-type']))return null;
        text=r.body.toString();
      }catch(error){if(error.httpStatus!==404)return null;text='';}
      save(robots,target.origin,text,3600000,160);rules=robots.get(target.origin);
    }
    if(!Reader.robotsAllows(rules.value,url))return null;
    const page=await read(url,1350000,'text/html,application/xhtml+xml',1800,true);
    if(page.status!==200||page.url!==url||!/^text\/html\b|^application\/xhtml\+xml\b/i.test(page.headers['content-type']))return null;
    const evidence=publicEvidence(page.body.toString(),item,page.headers);
    if(!evidence)return null;
    const brief=Reader.createBrief(item,{...evidence,now:clock()});
    if(brief.coverageLevel==='headline-only')return null;
    if(brief.sourceAccess==='public-description')brief.coverageNote='Based on the publisher’s public summary. The full article was not reviewed.';
    return brief;
  }
  return function expand(item,until=clock()+2900){
    const id=Reader.articleId(item.link);
    if(!id||(!item.verifiedDesk&&!google.test(item.link))||!item.title||!Number.isFinite(Date.parse(item.pubDate))||Date.parse(item.pubDate)<=clock()-7*86400000)return null;
    const key=JSON.stringify([id,item.title,item.pubDate,item.source]);
    const old=cache.get(key);
    if(old?.until>clock())return old.value;
    if(pending.has(key))return pending.get(key);
    if(pending.size>=8)return null;
    const job=scan(item,id,until).catch(()=>null).then(brief=>{
      save(cache,key,brief,brief?300000:60000,384);return brief;
    }).finally(()=>pending.delete(key));
    pending.set(key,job);
    return job;
  };
}
module.exports={createPublisher,expand:createPublisher(),publicEvidence,matches,words};
