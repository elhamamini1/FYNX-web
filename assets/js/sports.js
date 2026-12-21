/* Only loaded by Sports. Keep the news feed, scoreboards and search independent. */
(function () {
  'use strict';
  const host=document.querySelector('[data-world-feature="sports"]');
  const desk=host?.closest('[data-newsroom-page]')?.dataset.newsroomPage;
  const D=window.FynxSportsData;
  if(!host || !D?.desks[desk])return;
  const [,leagues,...examples]=D.desks[desk];
  const node=(tag,text='',cls='')=>{
    const el=document.createElement(tag);
    el.className=cls;
    el.textContent=text;
    return el;
  };
  function button(text,action) {
    const b=node('button',text);
    b.type='button';
    b.onclick=action;
    return b;
  }
  function link(label,url) {
    const a=node('a',label);
    a.href=url;
    if(!url.startsWith('/')){a.target='_blank';a.rel='noopener noreferrer';}
    return a;
  }
  async function json(url,signal) {
    const controller=new AbortController();
    const stop=()=>controller.abort();
    const timer=setTimeout(stop,8500);
    signal?.addEventListener('abort',stop,{once:true});
    try {
      const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal});
      if(!res.ok)throw Error('Source unavailable');
      return await res.json();
    } finally {clearTimeout(timer);signal?.removeEventListener('abort',stop);}
  }
  function date(value,time=false) {
    const allDay=/^\d{4}-\d\d-\d\d$/.test(value);
    const d=new Date(value);
    const opts={month:'short',day:'numeric',year:'numeric'};
    if(allDay)opts.timeZone='UTC';
    else if(time)Object.assign(opts,{hour:'numeric',minute:'2-digit'});
    return Number.isFinite(+d)?d.toLocaleString([],opts):'';
  }
  async function wiki(params,signal) {
    const args=new URLSearchParams({action:'query',format:'json',origin:'*',prop:'description|pageimages|pageprops',ppprop:'wikibase_item',
      pilicense:'free',pithumbsize:'640',...params});
    const data=await json('https://en.wikipedia.org/w/api.php?'+args,signal);
    if(!data.query && data.error)throw Error('Profile lookup unavailable');
    return Object.values(data.query?.pages||{}).filter(p=>p.pageid>0 && p.title && D.fits(p.description,desk));
  }
  // Some team pages use non-free badges. Only request the freely hosted
  // Commons image associated with the same Wikidata record.
  async function teamPicture(page,signal) {
    const id=page.pageprops?.wikibase_item;
    if(!/^Q[0-9]+$/.test(id))return;
    const claim=await json('https://www.wikidata.org/w/api.php?action=wbgetclaims&property=P18&format=json&origin=*&entity='+id,signal);
    const filename=claim.claims?.P18?.find(c=>c.rank!=='deprecated')?.mainsnak?.datavalue?.value;
    if(!filename || signal.aborted)return;
    const url='https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url&iiurlwidth=500&titles=File:'+encodeURIComponent(filename);
    const result=await json(url,signal);
    const src=Object.values(result.query?.pages||{})[0]?.imageinfo?.[0]?.thumburl;
    if(src)Object.assign(page,{thumbnail:{source:src},pageimage:filename});
  }
  function portrait(page) {
    const src=D.safe(page?.thumbnail?.source,['upload.wikimedia.org','thumb.wikimedia.org']);
    if(!src || !new URL(src).pathname.startsWith('/wikipedia/commons/') || !page.pageimage)return null;
    const img=node('img');
    img.alt=page.title;
    img.referrerPolicy='no-referrer';
    img.decoding='async';
    const credit=link('Photo credits','https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(page.pageimage));
    return {src,img,credit};
  }
  // One bounded title lookup for each new group of cards. Never associate a
  // person by surname alone or use a file from an unrelated sporting discipline.
  const queue=new Map(),people=new Map(),assigned=new Map(),rotation=new Map();
  let lookupTimer;
  function upgrade(fig,title,page) {
    if(!fig.isConnected || !page || !D.matches(title,page.title))return;
    const photo=portrait(page);
    if(!photo)return;
    const {src,img,credit}=photo;
    img.onload=()=>{
      if(!fig.isConnected || img.naturalWidth<200)return;
      const cap=node('figcaption');
      cap.append(link(page.title,'/news/'+desk+'?q='+encodeURIComponent(page.title)),' · ',credit);
      fig.replaceChildren(img,cap);
      fig.dataset.person=page.title;
    };
    img.src=src;
  }
  async function flushPhotos() {
    const batch=[...queue.entries()].filter(([fig])=>fig.isConnected);
    queue.clear();
    const titles=[...new Set(batch.flatMap(([,v])=>v.names))].filter(t=>!people.has(t)).slice(0,40);
    if(titles.length) {
      try {
        const pages=await wiki({titles:titles.join('|'),redirects:'1'});
        for(const name of titles)people.set(name,pages.find(p=>D.normalize(p.title)===D.normalize(name)));
      } catch { /* The labeled local image stays visible. */ }
    }
    for(const [fig,{title,names}] of batch)upgrade(fig,title,names.map(n=>people.get(n)).find(Boolean));
  }
  function photo(item,kind) {
    const library=window.FynxSportsPhotos;
    if(!library)return null;
    const title=item.title;
    const signals=Object.keys(D.terms).map(k=>[k,window.FynxRelevance?.evaluate(title,k)]);
    const specific=signals.find(([,r])=>r?.reason==='strong')?.[0] ||
      signals.find(([,r])=>r?.accepted && r.signals.length>1 && !['football','world cup','playoffs'].includes(r.signals[0].toLowerCase()))?.[0];
    const key=D.terms[desk] ? desk : specific || (library[desk] && desk!=='international-sports'?desk:'arena');
    const pool=library[key];
    if(!assigned.has(item.url)) {
      const index=rotation.get(key)||0;
      assigned.set(item.url,pool[index%pool.length]);
      rotation.set(key,index+1);
    }
    const pic=assigned.get(item.url);
    const fig=node('figure','','newsroom-story-image sport-photo');
    const image=node('img');
    image.alt='Illustrative photo · '+(window.FynxSections.desks[key]?.label || 'Sports venue');
    image.loading=kind==='lead'?'eager':'lazy';
    image.decoding='async';
    image.onerror=()=>{if(!fig.dataset.person)fig.remove();};
    image.src='/assets/img/sports/'+pic.file;
    const caption=node('figcaption','Illustration · ');
    caption.append(link(pic.artist,pic.source),' · ',pic.licenseUrl?link(pic.license,pic.licenseUrl):pic.license);
    fig.append(image,caption);
    // Exclude source suffixes and limit enrichment to the visible first page.
    if(assigned.size<=40) {
      const words=title.split(/ [|–—-] /)[0].match(/[\p{Lu}][\p{L}'’.-]+(?: [\p{Lu}][\p{L}'’.-]+)+/gu)||[];
      const names=words.flatMap(w=>{
        const parts=w.replace(/[’']s$/,'').split(' ');
        return parts.slice(1).flatMap((_,i)=>[parts.slice(i,i+2).join(' '),parts.slice(i,i+3).join(' ')]);
      }).slice(0,8);
      if(names.length) {
        queue.set(fig,{title,names});
        clearTimeout(lookupTimer);
        lookupTimer=setTimeout(flushPhotos,60);
      }
    }
    return fig;
  }
  window.FynxSports={photo};

  async function german(key,view,signal) {
    const base='https://api.openligadb.de/';
    const day=await json(base+'getmatchdata/'+key,signal);
    const year=day[0]?.leagueSeason;
    if(!/^\d{4}$/.test(year))throw Error('Season unavailable');
    if(view==='table')return {table:await json(base+'getbltable/'+key+'/'+year,signal)};
    const schedule=view==='board'?day:await json(base+'getmatchdata/'+key+'/'+year,signal);
    const rows=schedule.filter(g=>g.team1?.teamName && g.team2?.teamName && date(g.matchDateTimeUTC))
      .filter(g=>view==='board'||(view==='results'?g.matchIsFinished:Date.parse(g.matchDateTimeUTC)>Date.now()))
      .map(g=>{
        const score=g.matchResults?.find(s=>s.resultTypeID===2);
        const last=g.goals?.at(-1);
        const phase=g.matchIsFinished?'Final':Date.parse(g.matchDateTimeUTC)>Date.now()?'Scheduled':'Awaiting update';
        return {date:g.matchDateTimeUTC,phase,time:true,lines:[
          [g.team1.teamName,score?.pointsTeam1??last?.scoreTeam1],
          [g.team2.teamName,score?.pointsTeam2??last?.scoreTeam2]
        ]};
      }).sort((a,b)=>(view==='results'?-1:1)*(Date.parse(a.date)-Date.parse(b.date)));
    return {rows};
  }
  async function fixtures(key,view,signal) {
    if(/^bl[123]$/.test(key))return german(key,view,signal);
    const now=Date.now();
    if(key==='olympics')return {rows:D.olympics.filter(e=>Date.parse(e.end)+86400000>now)};
    if(key==='boxing') {
      let saved=false,calendar;
      try {calendar=await json('https://raw.githubusercontent.com/elhamamini1/FYNX-web/world-data/boxing.json',signal);}
      catch {
        if(signal.aborted)throw Error('Changed sport');
        calendar=await json('/assets/world/boxing.json',signal);saved=true;
      }
      const rows=calendar.events.filter(e=>e.title && Date.parse(e.date)+86400000>now)
        .map(e=>({title:e.title,date:e.date,time:true,phase:'Fight card',lines:[],url:D.safe(e.url,['www.cageside.nl'])}));
      return {rows,stamp:(saved || calendar.stale?'Saved calendar · ':'Calendar · ')+date(calendar.fetchedAt)};
    }
    const path=D.leagues[key][1];
    const query=view==='board'?'':'?dates='+view;
    const data=await json('https://site.web.api.espn.com/apis/site/v2/sports/'+path+'/scoreboard'+query,signal);
    if(!data.events && data.leagues?.length && !data.error)data.events=[];
    return {rows:D.scoreboard(data,key),url:D.espnURL(data.leagues?.[0]?.links?.[0]?.href)};
  }
  function gameCard(game) {
    const card=game.url?link('',game.url):node('div');
    card.className='sport-game';
    const head=node('div','','sport-time');
    head.append(node('span',date(game.date,game.time)+(game.end?' – '+date(game.end):'')),node('b',game.phase,game.live?'sport-live':''));
    card.append(head);
    if(game.title)card.append(node('strong',game.title));
    for(const [name,score,winner] of game.lines) {
      const line=node('div','','sport-line');
      line.append(node(winner?'strong':'span',name),node('b',score??''));
      card.append(line);
    }
    if(game.note)card.append(node('small',game.note));
    return card;
  }
  function standings(rows) {
    const table=node('table');
    const tr=table.createTHead().insertRow();
    for(const text of ['Team','P','W','D','L','GD','Pts'])tr.append(node('th',text));
    const body=table.createTBody();
    for(const t of rows) {
      const row=body.insertRow();
      for(const k of ['teamName','matches','won','draw','lost','goalDiff','points'])row.insertCell().textContent=t[k]??'—';
    }
    return table;
  }
  function mountBoard() {
    const board=node('section','','sport-board');
    const bar=node('div','','sport-bar'), list=node('div','','sport-games');
    const heading=node('h2',desk==='boxing'?'Fight schedule':desk==='olympics'?'Games calendar':'Scores & schedule');
    const providers=node('div','','sport-credit');
    const select=node('select'),filter=node('select');
    select.setAttribute('aria-label','Competition');
    filter.setAttribute('aria-label','Schedule view');
    for(const k of leagues)select.add(new Option(D.leagues[k][0],k));
    let request,previous;
    function configure() {
      filter.replaceChildren(new Option('Latest','board'));
      const key=select.value;
      if(/^bl[123]$/.test(key)) {
        for(const v of ['Fixtures','Results','Table'])filter.add(new Option(v,v.toLowerCase()));
      } else if(D.leagues[key][1]) {
        for(const [offset,label] of [[-1,'Yesterday'],[0,'Today'],[1,'Tomorrow']]) {
          const day=new Date();
          day.setDate(day.getDate()+offset);
          filter.add(new Option(label,day.getFullYear()+String(day.getMonth()+1).padStart(2,'0')+String(day.getDate()).padStart(2,'0')));
        }
      }
      filter.hidden=filter.options.length===1;
    }
    const expand=button('Show all',()=>{
      const open=list.classList.toggle('expanded');
      expand.setAttribute('aria-expanded',String(open));
      expand.textContent=open?'Show less':'Show all';
    });
    const status=node('span');
    status.setAttribute('role','status');
    const credit=node('span');
    const controls=node('div','','sport-controls');
    select.hidden=leagues.length===1;
    controls.append(select,filter,expand);
    bar.append(heading,controls);
    providers.append(status,credit);
    board.append(bar,list,providers);
    host.append(board);
    function attribution(key,url) {
      credit.replaceChildren();
      if(key==='olympics')credit.append(link('IOC',D.olympics[1].url));
      else if(key==='boxing')credit.append(link('Cageside','https://www.cageside.nl/calendar'));
      else if(/^bl[123]$/.test(key))credit.append(link('OpenLigaDB','https://www.openligadb.de/'),' · ',link('ODbL','https://opendatacommons.org/licenses/odbl/1-0/'));
      else credit.append(link('ESPN',url||'https://www.espn.com/'));
      if(!['olympics','boxing'].includes(key))credit.append(' · Local times · Updates may be delayed');
    }
    async function load() {
      request?.abort();
      request=new AbortController();
      const {signal}=request,key=select.value,view=filter.value;
      const same=previous===key+view;
      if(!same) {
        previous=null;
        list.replaceChildren();
        list.classList.remove('expanded');
        expand.setAttribute('aria-expanded','false');
        expand.textContent='Show all';
        expand.hidden=true;
        attribution(key);
        status.textContent='Checking schedule…';
      }
      try {
        const {rows=[],table,url,stamp}=await fixtures(key,view,signal);
        if(signal.aborted)return;
        const content=table?[standings(table)]:rows.map(gameCard);
        attribution(key,url);
        if(!same || !list.contains(document.activeElement))list.replaceChildren(...content);
        previous=key+view;
        expand.hidden=rows.length<2;
        status.textContent=content.length ? (stamp || (key==='olympics'?'Opening and closing dates':(table?table.length+' teams':rows.length+(rows.length===1?' event':' events'))+' · Checked '+date(Date.now(),true))) :
          'No events listed for this selection.';
      } catch {
        if(signal.aborted)return;
        status.replaceChildren(same && list.children.length?'Showing the previous update. ':'Schedule unavailable. ',button('Retry',load));
      }
    }
    configure();
    select.onchange=()=>{configure();load();};
    filter.onchange=load;
    load();
    setInterval(()=>{if(!document.hidden && !['boxing','olympics'].includes(select.value))load();},90000);
    document.querySelector('[data-newsroom-refresh]')?.addEventListener('click',load);
  }

  // Submit only a deliberate search, never individual keystrokes. Each provider
  // paints independently so an outage cannot strand the other columns.
  const field=node('input');
  field.type='search';
  field.name='q';
  field.maxLength=80;
  field.required=true;
  field.placeholder='Search players and teams';
  field.setAttribute('aria-label',field.placeholder);
  const form=node('form','','sport-search');
  form.setAttribute('role','search');
  const submit=node('button','Search');
  submit.type='submit';
  form.append(field,submit);
  const tools=node('div','','sport-tools'),trending=node('div','Try ','sport-examples');
  for(const name of examples)trending.append(button(name,()=>search(name)));
  tools.append(form,trending);
  const output=node('section','','sport-results');
  output.hidden=true;

  host.append(tools,output);
  let searchRequest;
  const label=window.FynxSections.desks[desk].label;
  function profile(page,person) {
    const box=node('div','','sport-profile');
    const info=node('div');
    if(page) {
      const photo=portrait(page);
      if(photo) {
        photo.img.onerror=()=>{photo.img.remove();photo.credit.remove();};
        photo.img.src=photo.src;
        box.append(photo.img);
      }
      info.append(node('h3',page.title),node('p',page.description),link('Wikipedia','https://en.wikipedia.org/?curid='+page.pageid));
      if(photo)info.append(photo.credit);
    } else if(person)info.append(node('h3',person.displayName));
    if(person) {
      info.append(node('p',[person.description,person.subtitle].filter(Boolean).join(' · ')));
      const url=D.espnURL(person.link?.web);
      if(url)info.append(link('ESPN profile',url));
    }
    box.append(info);
    return box;
  }
  function espnResults(data,query) {
    const groups=data?.results||[];
    const items=key=>groups.find(g=>g.type===key)?.contents||[];
    const people=[...items('league'),...items('player'),...items('team')].filter(p=>
      D.nameMatches(p.displayName,query) || (p.type==='league' && D.normalize(p.subtitle)===D.normalize(query)));
    const person=people.find(p=>!D.terms[desk] || D.fits([p.sport,p.description].join(' '),desk) ||
      (desk==='american-football' && p.sport==='football') || (desk==='mma' && p.sport==='mma') ||
      (desk==='formula-1' && p.defaultLeagueSlug==='f1'));
    if(people.length && !person)return {news:[],video:[]};
    const parts=D.normalize(person?.displayName||query).split(' ');
    const surname=parts.at(-1);
    function collect(key) {
      return items(key).flatMap(r=>{
        const title=r.displayName,url=D.espnURL(r.link?.web);
        const limit=r.timeRestrictions;
        if(!url || !date(r.date) || Date.parse(r.date)>Date.now() ||
           Date.parse(limit?.expirationDate)<=Date.now() || Date.parse(limit?.embargoDate)>Date.now())return [];
        // Provider search can return unrelated league stories. Require a name
        // in the headline or a specific name in its matching caption.
        const caption=r.images?.[0]?.caption;
        // Exclude a quoted nickname attached to somebody else's name.
        if(person?.type==='player' && /\p{L}+ ['‘“][^'’”]+['’”] \p{Lu}/u.test(title) &&
           !D.matches(title.replace(/['‘“][^'’”]+['’”]/gu,''),query))return [];
        const hit=D.matches(title,query) || D.matches(r.subtitle,query) || (parts.length>1 && D.matches(caption,query)) ||
          (person?.type==='league' && key==='clips' && D.normalize(person.subtitle)===D.normalize(query)) ||
          (person?.type==='player' && parts.length>1 && surname.length>=4 && D.matches(title,surname)) ||
          (person?.type==='player' && parts[0].length>=6 && D.matches(title,parts[0]));
        if(!hit)return [];
        return [{title,url,publishedAt:r.date,source:['ESPN',r.displayDuration,r.isPremium?'Subscription':''].filter(Boolean).join(' · ')}];
      });
    }
    return {person,news:collect('article'),video:collect('clips')};
  }
  async function supplement(result,signal) {
    const {person,news,video}=result;
    const id=person?.uid?.match(/~a:(\d+)$/)?.[1];
    const league=Object.values(D.leagues).find(([,path])=>path===person?.sport+'/'+person?.defaultLeagueSlug);
    if(!id || !league || (news.length>=3 && video.length>=3))return;
    // Older tagged items are useful even when the headline omits the player's
    // name. Require the exact athlete ID before adding any such result.
    const url='https://site.web.api.espn.com/apis/common/v3/sports/'+league[1]+'/athletes/'+id+'/overview';
    const data=await json(url,signal);
    for(const r of data.news||[]) {
      const href=D.espnURL(r.links?.web?.href?.replace(/^http:/,'https:'));
      if(!href || !r.headline || !date(r.published) || Date.parse(r.published)>Date.now() ||
        !r.categories?.some(c=>c.type==='athlete' && c.uid===person.uid))continue;
      const media=r.type==='Media';
      if(media && (!href.includes('/video/') || Date.parse(r.video?.[0]?.timeRestrictions?.expirationDate)<=Date.now()))continue;
      (media?video:news).push({source:r.premium?'ESPN · Subscription':'ESPN',title:r.headline,url:href,publishedAt:r.published});
    }
  }
  function episodes(data,query) {
    return (data.results||[]).flatMap(r=>{
      const url=D.safe(r.trackViewUrl,['podcasts.apple.com']);
      if(!url || !r.trackName || !date(r.releaseDate) || Date.parse(r.releaseDate)>Date.now())return [];
      const named=D.matches(r.trackName,query) || D.matches(r.collectionName,query);
      const related=r.genres?.some(g=>g.id==='1545'||D.fits(g.name,desk)) && D.matches(r.description,query);
      if(!named && !related)return [];
      return [{title:r.trackName,url,publishedAt:r.releaseDate,source:r.collectionName,priority:named?1:0}];
    });
  }
  function display(column,items,message) {
    const seen=new Set();
    const rows=items.sort((a,b)=>(b.priority||0)-(a.priority||0)||Date.parse(b.publishedAt)-Date.parse(a.publishedAt))
      .filter(r=>{
        const key=D.normalize(r.title);
        if(!key || seen.has(key) || seen.has(r.url))return false;
        seen.add(key);
        seen.add(r.url);
        return true;
      }).slice(0,6);
    if(!rows.length){column.replaceChildren(node('p',message));return;}
    column.replaceChildren(...rows.map(r=>{
      const entry=link(r.title,r.url);
      const old=Date.now()-Date.parse(r.publishedAt)>7*86400000;
      entry.append(node('small',(old?'Archive · ':'')+r.source+' · '+date(r.publishedAt)));
      return entry;
    }));
  }
  function changeURL(query) {
    const url=new URL(location.href);
    if(query)url.searchParams.set('q',query);
    else url.searchParams.delete('q');
    if(url.href!==location.href)history.pushState(null,'',url);
  }
  function search(value,push=true) {
    const query=value.trim().replace(/\s+/g,' ').slice(0,80);
    if(query && D.normalize(query).length<2){
      field.setCustomValidity('Enter at least two letters or numbers.');
      field.reportValidity();
      return;
    }
    searchRequest?.abort();
    field.setCustomValidity('');
    field.value=query;
    if(push)changeURL(query);
    output.replaceChildren();
    output.hidden=!query;
    if(!query){if(push)field.focus();return;}
    searchRequest=new AbortController();
    const {signal}=searchRequest;
    const bar=node('div','','sport-bar'),identity=node('div');
    const title=node('h2','Results for “'+query+'”');
    title.tabIndex=-1;
    bar.append(title,button('Clear search',()=>search('')));
    const progress=node('p','Checking profiles and coverage…','sport-credit');
    progress.setAttribute('role','status');
    const grid=node('div','','sport-columns');
    const jump=node('nav','','sport-jump');
    jump.setAttribute('aria-label','Sports search results');
    function column(title,more,href) {
      const section=node('div'),list=node('div','Searching…','sport-matches');
      const heading=node('h3',title);
      heading.tabIndex=-1;
      jump.append(button(title,()=>{heading.focus({preventScroll:true});heading.scrollIntoView();}));
      section.append(heading,list,link(more+' ↗',href));
      grid.append(section);
      return list;
    }
    const term=encodeURIComponent(query);
    const news=column('News','Search all news','/news/search?q='+term);
    const video=column('Videos','Find highlights on YouTube','https://www.youtube.com/results?search_query='+encodeURIComponent(query+' '+(D.terms[desk]?label:'sports')+' highlights'));
    const audio=column('Podcasts','Search Apple Podcasts','https://podcasts.apple.com/us/search?term='+term);
    output.append(bar,progress,identity,jump,grid);
    if(push)title.focus({preventScroll:true});
    if(push && output.getBoundingClientRect().top>window.innerHeight*.65)output.scrollIntoView();
    const state={archive:[],news:[],video:[]};
    let previousProfile;
    const pending=new Set(['profiles','headlines','ESPN','Apple Podcasts']);
    const failed=[];
    function paint() {
      if(signal.aborted)return;
      const person=state.person;
      const page=state.pages?.find(p=>D.normalize(p.title)===D.normalize(person?.displayName||query)) ||
        state.pages?.find(p=>D.nameMatches(p.title,query));
      const same=!page || D.normalize(page.title.split(' (')[0])===D.normalize(person?.displayName) ||
        (person?.type==='team' && D.matches(page.title,person.displayName));
      const profileKey=[page?.pageid,page?.pageimage,person?.id].join('|');
      if((page || person) && previousProfile!==profileKey){
        identity.replaceChildren(profile(page,same?person:null));
        previousProfile=profileKey;
      }
      const stories=[...state.archive,...state.news];
      display(news,stories,pending.has('ESPN')||pending.has('headlines')?'Searching the archive…':'No matching reports found.');
      if(!pending.has('ESPN'))display(video,[...state.video,...D.archivedClips(query,desk)],failed.includes('ESPN')?'Videos unavailable.':'No matching clips found.');
      progress.textContent=pending.size?'Checking '+[...pending].join(', ')+'…':
        (stories.length && stories.every(r=>Date.now()-Date.parse(r.publishedAt)>7*86400000)?'Showing older reports. ':'')+
        (failed.length?'Unavailable sources · '+failed.join(', '):'Coverage from FYNX, ESPN and Apple Podcasts. Availability varies by region.');
      if(!pending.size && failed.length)progress.append(button('Retry',()=>search(query,false)));
    }
    function task(name,promise,apply) {
      promise.then(result=>{if(!signal.aborted)apply(result);}).catch(()=>{
        failed.push(name);
        if(!signal.aborted && name==='Apple Podcasts')audio.textContent='Podcast search unavailable.';
      }).finally(()=>{pending.delete(name);paint();});
    }
    task('profiles',wiki({generator:'search',gsrsearch:query,gsrlimit:'8'},signal),pages=>{
      state.pages=pages.filter(p=>!/^list of |^history of /i.test(p.title)).sort((a,b)=>a.index-b.index);
      const first=state.pages.find(p=>D.normalize(p.title)===D.normalize(query)) || state.pages.find(p=>D.nameMatches(p.title,query));
      if(first && !first.thumbnail)teamPicture(first,signal).then(paint).catch(()=>{});
    });
    task('ESPN',json('https://site.web.api.espn.com/apis/search/v2?query='+term+'&limit=24',signal),
      data=>{
        const result=espnResults(data,query);
        Object.assign(state,result);
        supplement(result,signal).then(paint).catch(()=>{ /* Primary results remain available. */ });
      });
    task('Apple Podcasts',json('https://itunes.apple.com/search?entity=podcastEpisode&limit=20&term='+term,signal),
      data=>display(audio,episodes(data,query),'No matching episodes found.'));
    const coverage=window.FynxCoverage;
    const edition=window.FynxEdition?.get()||'global';
    const indices=D.terms[desk] || desk==='sports'?[desk]:[desk,'sports'];
    task('headlines',Promise.allSettled(indices.map(k=>coverage.archive(k,edition).first())),results=>{
      if(results.every(r=>r.status==='rejected'))throw Error('Missing archive');
      state.archive=results.flatMap(r=>r.value?.items||[]).filter(r=>D.matches(r.title,query))
        .map(r=>({...r,url:coverage.href(r)||r.url}));
    });
  }
  field.oninput=()=>field.setCustomValidity('');
  field.addEventListener('search',()=>{if(!field.value)search('');});
  form.onsubmit=e=>{e.preventDefault();search(field.value);};
  const restore=()=>search(new URLSearchParams(location.search).get('q')||'',false);
  window.addEventListener('popstate',restore);
  if(leagues.length)mountBoard();
  restore();
})();
