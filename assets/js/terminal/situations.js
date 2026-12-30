/* FYNX World monitors. The publisher and browser use the same boundaries,
 * topic rules, observation windows and vessel classifications. */
(function(root){
  'use strict';
  const hour=3600000, day=24*hour, finite=Number.isFinite;
  const topics=[
    ['Israel / Gaza',/\b(israel\w*|gaza|hamas|hezbollah|leban\w+|palestin\w+)\b/i,['BZ=F','GC=F']],
    ['Red Sea / Yemen',/\b(red sea|houthi\w*|yemen\w*|bab.el.mandeb)\b/i,['BZ=F','ZIM']],
    ['Russia',/\b(russia\w*|moscow|kremlin|putin)\b/i,['BZ=F','NG=F']],
    ['Iran',/\b(iran\w*|tehran|hormuz|persian gulf)\b/i,['CL=F','BZ=F']],
    ['Ukraine',/\b(ukrain\w*|kyiv|black sea|zelensky\w*)\b/i,['ZW=F','NG=F']],
    ['Sanctions',/\b(sanctions?|embargo\w*|export curbs?|export controls?)\b/i,['DX-Y.NYB','GC=F']],
    ['Venezuela',/\b(venezuel\w+|caracas|maduro)\b/i,['CL=F','XOM']],
    ['China',/\b(china|chinese|beijing)\b/i,['FXI','AAPL']],
    ['Tariffs / trade',/\b(tariffs?|trade war|trade deal|import dut(y|ies))\b/i,['SPY','CAT']],
    ['Taiwan',/\b(taiwan\w*|taipei|formosa)\b/i,['TSM','NVDA']],
    ['Cuba / Caribbean',/\b(cuba\w*|havana|caribbean|haiti\w*)\b/i,['CCL','RCL']]
  ];
  // [south, west, north, east], related topics and country pages.
  const regions=[
    ['Cuba / Caribbean',[15,-90,30,-65],[10],['CU','HT','US']],
    ['Taiwan Strait',[20,115,28,125],[9,7],['TW','CN']],
    ['Persian Gulf / Hormuz',[22,47,31,60],[3],['IR','AE','OM']],
    ['Ukraine / Black Sea',[40,27,53,42],[4,2],['UA','RO','TR']],
    ['Venezuela / S. Caribbean',[3,-75,17,-58],[6],['VE','TT','CO']]
  ];
  const chokes={
    Hormuz:[25.4,55.4,27.2,57.5],'Bab-el-Mandeb':[11.8,42.6,13.4,44.2],Suez:[29.8,32.2,31.4,32.7],
    Malacca:[1,100,4.5,104],Panama:[8.8,-80.1,9.5,-79.4],Bosphorus:[40.9,28.9,41.3,29.2],
    Gibraltar:[35.7,-6.2,36.3,-5.2],'Danish Straits':[54.6,10.3,56.4,13],
    'English Channel':[49,-2,51.2,1.9],'Straits of Florida':[23,-82.5,26.5,-79],
    'Windward Passage':[19.4,-74.9,20.6,-73],'Gulf of Finland':[59.4,23.5,60.3,28.5],'Skagerrak':[57.7,7,59,11],'Cape of Good Hope':[-35.8,17.5,-33.5,21]
  };
  const valid=p=>finite(p?.lat)&&finite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
  const inside=(p,[s,w,n,e])=>valid(p)&&p.lat>=s&&p.lat<=n&&p.lon>=w&&p.lon<=e;
  function areas(ref) {
    const ports=[...(ref?.layers?.ports || []),{n:'Tampa Bay',ll:[-82.5,27.8]},{n:'Jacksonville / Mayport',ll:[-81.45,30.39]},
      {n:'Bergen',ll:[5.31,60.4]},{n:'Stavanger',ll:[5.72,58.97]},{n:'Oslo',ll:[10.74,59.9]},
      {n:'Tallinn',ll:[24.77,59.45]},{n:'Helsinki',ll:[24.96,60.16]},{n:'Ålesund',ll:[6.15,62.47]},
      {n:'Tromsø',ll:[18.96,69.65]}];
    return {prts:ports.map(({n,ll:[x,y]})=>{
      const dy=30/111,dx=dy/Math.cos(y*Math.PI/180);return [n,[y-dy,x-dx,y+dy,x+dx]];
    }),chok:Object.entries(chokes)};
  }
  function vesselState(v) {
    if(v.nav===1)return 'At anchor';
    if(v.nav===5)return 'Moored';
    if(!finite(v.sog))return 'Unknown';
    return v.sog<.5?'Slow':'Moving';
  }
  function activity(vessels,bounds) {
    const vs=[...new Map(vessels.filter(v=>v.mmsi && inside(v,bounds)).map(v=>[v.mmsi,v])).values()];
    const count=fn=>vs.filter(fn).length;
    const total=vs.length, waiting=count(v=>['At anchor','Moored','Slow'].includes(vesselState(v)));
    return {vs,total,tankers:count(v=>v.kind==='tanker'),cargo:count(v=>v.kind==='cargo'),moving:count(v=>vesselState(v)==='Moving'),
      anchored:count(v=>v.nav===1),moored:count(v=>v.nav===5),waiting,ratio:total?waiting/total:null};
  }
  function headlines(countries,now) {
    const seen=new Set(),list=[];
    for(const c of Object.values(countries?.countries || {})) for(const n of c.news?.items || []) {
      const when=Date.parse(n.publishedAt), key=n.title?.toLowerCase().replace(/\s+/g,' ').trim();
      if(!key || seen.has(key) || !/^https?:\/\/[^\s]+$/i.test(n.url) || !finite(when) || when>now || now-when>day)continue;
      seen.add(key);list.push(n);
    }
    return list.sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt));
  }
  function attention(list,history,now) {
    const conflict=/\b(war|missiles?|attacks?|invasion|armed|troops?|airstrikes?|military|terror\w*|bomb\w*|blockade|clashes|fighting)\b/i;
    const negative=/\b(kill\w*|dead\w*|crisis|threat\w*|attack\w*|fear\w*|tensions?|strike\w*|collapse\w*|wound\w*|seize\w*|conflict\w*)\b/i;
    return topics.map(([name,re,links])=>{
      const items=list.filter(n=>re.test(n.title)), n=items.length;
      const share=list.length ? n/list.length : null;
      // One trailing 24-hour observation per day. Omit uncovered days rather
      // than treating a missed publisher run as zero news.
      const trend=[];
      for(let i=7;i>=1;i--){
        const target=now-i*day;
        const sample=history.filter(h=>Math.abs(h.at-target)<=3*hour && finite(h.values?.[name])).sort((a,b)=>Math.abs(a.at-target)-Math.abs(b.at-target))[0];
        trend.push(sample?.values[name] ?? null);
      }
      const base=trend.filter(finite), mean=base.length===7 ? base.reduce((a,b)=>a+b,0)/7:null;
      const spike=mean>0 && finite(share) ? share/mean : null;
      const tone=n ? items.filter(a=>negative.test(a.title)).length/n:null;
      const war=n ? items.filter(a=>conflict.test(a.title)).length/n:null;
      const level=finite(share)?Math.min(100,share*2000):null;
      const score=finite(spike)&&n>=3 ? Math.round((level+Math.min(100,spike*25)+100*tone+100*war)/4):null;
      return {name,links,items,n,share,spike,tone,war,level,score,trend:[...trend,share],samples:base.length};
    }).sort((a,b)=>(b.score??-1)-(a.score??-1)||b.n-a.n);
  }
  function aircraftClass(type) {
    for(const [name,re] of [
      ['Tanker',/^(K35R|K35T|KC10|KC46|K30A|K35E|KC2|KC3)$/],
      ['ISR',/^(P8|P3|R135|U2|RQ4|E8|EP3|RC12|MQ9)$/],
      ['AWACS / AEW',/^(E3\w*|E2\w*|E7\w*|A50|B737AEW)$/],
      ['Bomber',/^(B1|B2|B52|T160|T95)$/],
      ['Transport',/^(C17|C5\w*|C130|C30J|C27J|C295|A400|IL76|CN35)$/],
      ['Fighter',/^(F1[4568]|F22|F35|EUFI|RFAL|F2|SU2[57])\w*$/],
      ['Helicopter',/^(H60|H47|H53\w*|H64|H1|UH1|EC35|A139|NH90|S70|S92|H65)$/]
    ]) if(re.test(type))return name;
    return 'Other';
  }
  const area=p=>p.lon< -30?'Americas':p.lat>35 && p.lon<55?'Europe':p.lon<35?'Africa':p.lon<65?'Middle East':'Asia Pacific';
  function air(data,now) {
    const at=data?.now<1e12 ? data.now*1000:data?.now;
    if(!Array.isArray(data?.ac)||!finite(at)||at>now+60000||at<now-2*hour)throw Error('Aircraft feed missing or out of date');
    const seen=new Set(), aircraft=[];
    for(const a of data.ac) {
      if(!valid(a) || !/^[a-f0-9]{6}$/i.test(a.hex) || seen.has(a.hex) || a.t==='TWR' || !finite(a.seen_pos) || a.seen_pos>260 || a.seen_pos<0)continue;
      seen.add(a.hex);
      const type=String(a.t||'').slice(0,10), pos={lat:+a.lat.toFixed(2),lon:+a.lon.toFixed(2)};
      aircraft.push({...pos,type,region:area(pos),kind:aircraftClass(type),flight:String(a.flight || '').trim().slice(0,12),
        reg:String(a.r || '').slice(0,14),alt:a.alt_baro==='ground'?'Ground':finite(a.alt_baro)?a.alt_baro:null,seen:Math.round(a.seen_pos)});
    }
    if(!aircraft.length)throw Error('No aircraft with usable positions');
    return {at,aircraft,source:'ADSB.lol · ODbL 1.0'};
  }
  function append(history,at,values,now) {
    const keep=(history || []).filter(h=>h.at>now-15*day && h.at<=now);
    if(finite(at) && at<=now && at>now-15*day && (!keep.length || keep.at(-1).at<at))keep.push({at,values});
    return keep.slice(-800);
  }
  // Compare like times of day. Missed collection windows remain missing.
  function airBaseline(data,key) {
    const daily=[];
    for(let i=1;i<=14;i++){
      const target=data.at-i*day;
      const nearest=(data.history || []).filter(h=>Math.abs(h.at-target)<=hour).sort((a,b)=>Math.abs(a.at-target)-Math.abs(b.at-target))[0];
      if(nearest)daily.push(nearest.values[key] || 0);
    }
    const mean=daily.length>=7 ? daily.reduce((a,b)=>a+b,0)/daily.length : null;
    const current=data.history?.find(h=>h.at===data.at);
    const value=current ? current.values[key] || 0 : null;
    return {days:daily.length,mean,value,multiple:mean>0 && finite(value)?value/mean:null};
  }
  function observations(ships,countries,ref,prev,now) {
    const sea={},geo={},newsAt=Date.parse(countries?.generatedAt), aisAt=Date.parse(ships?.generatedAt);
    if(ships?.vessels?.length) for(const [name,box] of Object.values(areas(ref)).flat()) {
      const {total,waiting,tankers,moving}=activity(ships.vessels,box);
      if(total)sea[name]=[total,waiting,tankers,moving];
    }
    const list=headlines(countries,newsAt);
    if(list.length) for(const t of attention(list,[],newsAt))geo[t.name]=t.share;
    return {sea:append(prev?.sea,Object.keys(sea).length?aisAt:null,sea,now),news:append(prev?.news,list.length?newsAt:null,geo,now)};
  }
  const shared={airBaseline,areas,activity,headlines,attention,air,append,observations,inside,regions,aircraftClass};
  if(typeof module!=='undefined' && module.exports){module.exports=shared;return;}

  (root.FynxTerminalPlugins=root.FynxTerminalPlugins || []).push((T,PG)=>{
    const U=T.WireKit,K=T.ProDesk,G=root.FynxGeo;
    if (!U || !PG || !G)return;
    const {el,btn,svg}=T,{num,note,stamp,panel,bar,nav,table,input,page,spark,badge}=U;
    const pct=v=>finite(v)?num(v*100,1)+'%':'—';
    const when=at=>finite(at)?stamp(new Date(at).toISOString()):'unavailable';
    const age=(at,stale)=>!finite(at)?'unavailable':(stale || Date.now()-at>hour*2?'Cached · ':'')+when(at);
    const options=all=>[['All','All'],...all.map(x=>[x,x])];
    const field=(name,k)=>[name,r=>r[k],null,'l'];
    const count=(name,k)=>[name,r=>r[k],(_,v)=>num(v)];
    const percent=(name,k)=>[name,r=>r[k],(_,v)=>pct(v)];
    const tabs=[['wall','Six panels'],['sitr','Situation report'],['geor','Geopolitical news'],['prts','Port activity'],['chok','Chokepoints'],['mil','Military aviation']];
    const highlight=(name,on,fn)=>btn(name,'pd-link'+(on?' wm-active':''),fn);
    function stats(entries) {
      const b=el('div','wm-stats');
      for(const [name,value] of entries) {const d=el('div','',name);d.append(el('strong','',value));b.append(d);}
      return b;
    }
    function stories(list,title) {
      const c=panel(title,list.length), box=el('div','pd-scroll');
      let i=0;
      const more=btn('More headlines','fx-ql-btn',add);
      function add(){
        for(const n of list.slice(i,i+20)){
          if(!/^https?:\/\//i.test(n.url)) continue;
          const a=K.ext(n.title,n.url);a.classList.add('wm-story');
          a.append(el('small','',stamp(n.publishedAt)+' · '+(n.source || 'Source')));box.append(a);
        }
        i+=20;more.hidden=i>=list.length;
      }
      add();c.append(list.length?box:note('No matching headlines in this sample.'),more);return c;
    }
    const colors={Tanker:'#ffb446',Cargo:'#47d3b4',Ship:'#8bc9e0',Air:'#e7adff',Base:'#aecb82',Alert:'#fe7769',Quake:'#ffbd62','Public service':'#6bacff'};
    function plot(feats,bounds,points,zones=[]) {
      if(!feats)return note('Map geometry unavailable. The table remains available.');
      const [s,w,n,e]=bounds, svgMap=svg('svg',{class:'wm-map',viewBox:'0 0 600 320',role:'img','aria-label':`${points.length} observations and reference points in this region`});
      const x=(w+e)/2,y=(s+n)/2,scale=Math.min(500/((e-w)*Math.cos(y*Math.PI/180)),250/(n-s))*180/Math.PI;
      const flat=e-w>=130;
      const proj=flat ? G.geoNaturalEarth1().rotate([-x,0]).scale(107).translate([300,160]) : G.geoOrthographic().rotate([-x,-y]).scale(scale).translate([300,160]).clipExtent([[0,0],[600,320]]);
      const path=G.geoPath(proj);
      svgMap.append(svg('path',{d:path(feats)||'',fill:'#1c2e2a',stroke:'#425951','stroke-width':.9}));
      const [x1,y1]=proj([w,n]),[x2,y2]=proj([e,s]);
      if(e-w<130)svgMap.append(svg('rect',{x:x1,y:y1,width:x2-x1,height:y2-y1,stroke:'#80978a','stroke-dasharray':'5 5',fill:'none'}));
      for(const zone of zones){
        const lines=zone.rings.map(r=>'M'+r.map(ll=>proj(ll).map(Math.round).join(',')).join('L')+'Z').join('');
        const area=svg('path',{d:lines,fill:'#65b8ff','fill-opacity':.09,'fill-rule':'evenodd',stroke:'#65b8ff','stroke-width':.9,'stroke-dasharray':'3 2'});
        const label=svg('title');label.textContent=zone.name+' · '+zone.code;area.append(label);svgMap.append(area);
      }
      for(const p of points) {
        const [cx,cy]=proj([p.lon,p.lat]);
        if(!flat && G.geoDistance([x,y],[p.lon,p.lat])>Math.PI/2) continue;
        const dot=svg('circle',{cx,cy,r:p.layer==='Base'?4:3,fill:colors[p.layer],stroke:'#061411','stroke-width':.8});
        const text=svg('title'); text.textContent=p.name || p.flight || p.title || p.layer;dot.append(text);svgMap.append(dot);
      }
      const wrap=el('div'), key=bar();wrap.append(svgMap,key);
      for(const layer of new Set(points.map(p=>p.layer))) {
        const span=el('span','',`● ${layer} · ${points.filter(p=>p.layer===layer).length}`);
        span.style.color=colors[layer];key.append(span);
      }
      if(zones.length){const z=el('span','','▧ Special use · '+zones.length);z.style.color='#65b8ff';key.append(z);}
      if(!points.length && !zones.length)key.append(note('No observations in this area.'));
      return wrap;
    }
    const service=p=>({3:'Government',35:'Military',51:'Search and rescue',55:'Law enforcement'})[p.type];
    const markShip=p=>({...p,layer:service(p)?'Public service':p.kind==='tanker'?'Tanker':p.kind==='cargo'?'Cargo':'Ship'});
    const vcols=[['Ship',v=>v.name || String(v.mmsi),null,'l'],field('Type','kind'),['Status',vesselState],count('Knots','sog'),field('Destination','dest'),field('ETA UTC','eta'),field('Observed UTC','at')];
    function trafficRows(d,k,hours) {
      const data=d.ships, at=Date.parse(data?.generatedAt), vs=data?.vessels || [];
      const history=(d.situations?.sea || []).filter(h=>h.at>=at-hours*hour && h.at<=at);
      const rows=areas(d.ref)[k].map(([name,box])=>{
        const a=activity(vs,box), samples=history;
        const trend=samples.map(h=>h.values?.[name]?.[0] ?? null);
        if(!samples.length || samples.at(-1).at!==at)trend.push(a.total || null);
        const first=trend.find(finite);
        return {name,box,...a,trend,change:first && a.total && trend.filter(finite).length>=2?a.total-first:null};
      }).sort((a,b)=>b.total-a.total || a.name.localeCompare(b.name));
      return rows;
    }
    function traffic(out,s,d,redraw,k) {
      const data=d.ships, at=Date.parse(data?.generatedAt), vs=data?.vessels || [];
      const rows=trafficRows(d,k,s.hours);
      const selected=rows.find(r=>r.name===s.place) || rows[0];
      const list=panel(k==='chok'?'Straits and canals':'Port areas',rows.length,K.select('History',[[12,'12h'],[24,'24h'],[48,'48h'],[168,'7 days']],s.hours,v=>{s.hours=+v;redraw();}));
      const select=r=>{s.place=r.name;redraw();};
      const cols=[['Area',r=>r.name,(r,v)=>highlight(v,r===selected,()=>select(r)),'l'],
        ...[['Ships','total'],['Tankers','tankers'],['Cargo','cargo'],['Moving','moving'],['Anchor','anchored'],['Moored','moored'],['Still','waiting']].map(([name,key])=>[name,r=>r.total?r[key]:null]),
        percent('Still %','ratio'),count('Δ ships','change'),['History',r=>r.trend.map(x=>x??'').join(' '),r=>r.total?spark(r.trend,'Ships by sample'):badge('No coverage')]];
      const info=panel(selected.name,selected.total || null);
      info.append(plot(d.feats,selected.box,selected.vs.map(markShip)),note('Reference boundary · '+selected.box.map(v=>num(v,3)).join(' / ')+' (S, W, N, E)'));
      list.append(table('Traffic by area',rows,cols,{file:k,limit:50}));
      const g=el('div','wm-grid'); g.append(list,info);
      const bottom=panel('Vessels in sample',selected.total,K.select('Type',options(['tanker','cargo','passenger','other','unknown']),s.kind,v=>{s.kind=v;redraw();}));
      bottom.append(table('Vessels',selected.vs.filter(v=>s.kind==='All'||v.kind===s.kind),vcols,{file:k+'-ships',empty:'No matching positions. Missing coverage does not imply an empty route.'}));
      const status=data?.status==='not-configured'?'AIS collection is not configured.':data?.status==='error'?'AIS collection failed. No saved observations available.':
        `AISStream · ${age(at,data?.stale)} · ${num(vs.length)} of ${num(data?.total)} sampled vessels published · ${num(data?.sampleSeconds)} seconds sampled. Counts reflect receiver coverage.${data?.stale?' Latest refresh failed.':''}`;
      out.append(note(status),
        stats([['Selected area',selected.name],['Ships',selected.total || '—'],['Moving',selected.total?selected.moving:'—'],['Still',pct(selected.ratio)],['Areas with reports',rows.filter(r=>r.total).length+' / '+rows.length]]),g,bottom,
        note('Still includes vessels at anchor, moored or below 0.5 knots. A stop may be routine. Changes compare first and last covered samples in the window. '+(k==='prts'?'Port boxes extend about 30 km from each reference point. ':'')+'Locations are approximate. For market research only.'));
    }
    function headlineBars(t,at){
      const series=Array(24).fill(0);
      for(const n of t.items)series[Math.min(23,Math.floor((at-Date.parse(n.publishedAt))/hour))]++;
      series.reverse();
      const hi=Math.max(1,...series);
      const chart=svg('svg',{viewBox:'0 0 480 105',class:'wm-hourly',role:'img','aria-label':'Headline count by hour, oldest first · '+series.join(', ')});
      series.forEach((n,i)=>{
        const h=80*n/hi, bar=svg('rect',{x:20*i+2,y:84-h,width:16,height:Math.max(h,1),fill:n?'var(--am)':'var(--mu)'});
        const title=svg('title');title.textContent=when(at-(24-i)*hour)+' · '+n;bar.append(title);chart.append(bar);
      });
      for(const [x,label] of [[2,'−24h'],[228,'−12h'],[422,'Latest']]){
        const tick=svg('text',{x,y:101,fill:'#a6b4ac','font-size':12});tick.textContent=label;chart.append(tick);
      }
      const box=el('div');box.append(note('Matching headlines by hour · peak '+hi),chart);return box;
    }
    function geopolitics(out,s,d,redraw) {
      if(!d.news.length){out.append(note('No timestamped headlines available for the latest 24-hour sample.'));return;}
      const rows=attention(d.news,d.situations?.news || [],d.newsAt);
      const t=rows.find(r=>r.name===s.topic) || rows[0];
      const c=panel('Topic comparisons',rows.length), detail=panel(t.name,t.n);
      c.append(table('Geopolitical news',rows,[
        ['Topic',r=>r.name,(r,v)=>highlight(v,r===t,()=>{s.topic=v;redraw();}),'l'],
        count('Index','score'),count('24h','n'),percent('Share','share'),['vs 7D',r=>r.spike,(_,v)=>finite(v)?num(v)+'×':'—'],
        percent('Negative','tone'),percent('Conflict','war'),['Daily share',r=>r.trend.map(v=>pct(v)).join(' '),r=>spark(r.trend,'Topic share')]],{file:'geor'}));
      detail.append(stats([['Coverage points',num(t.level,1)],['Baseline days',t.samples+' / 7'],['Negative language',pct(t.tone)],['Conflict terms',pct(t.war)]]),
        ...(t.n?[headlineBars(t,d.newsAt)]:[]),
        bar(...t.links.map(v=>PG.go('Chart '+v,'chart',v))),note('Related markets are research shortcuts. Headline matches alone cannot establish the direction of a price move.'));
      const grid=el('div','wm-grid');grid.append(c,detail);
      const headlines=el('div'), find=input('Filter selected headlines',s.query,v=>{s.query=v;show();});
      const show=()=>headlines.replaceChildren(stories(t.items.filter(n=>n.title.toLowerCase().includes(s.query.toLowerCase())),t.name+' · 24 hours'));
      show();out.append(note(`FYNX country feeds · ${age(d.newsAt)} · ${num(d.news.length)} distinct headlines. Topics may overlap. This index measures news coverage and language.`),
        grid,bar(find),headlines,note('The index averages four 0–100 values. Coverage reaches 100 at 5% of all headlines. A spike reaches 100 at four times the prior seven-day mean share. Negative and conflict measures count the percentage of matching titles with those terms. The index needs three articles and seven daily samples with a positive baseline. Keyword matches may miss context.'));
    }
    function military(out,s,d,redraw) {
      const a=d.aviation, rows=a?.aircraft || [], parts=el('div','wm-stack');
      const classes=['Tanker','ISR','AWACS / AEW','Bomber','Transport','Fighter','Helicopter','Other'];
      const regions=['Americas','Europe','Africa','Middle East','Asia Pacific'];
      const query=input('Callsign, registration or type',s.query,v=>{s.query=v;draw();});
      const toggle=el('label','','Include older positions'), check=el('input');check.type='checkbox';check.checked=s.older;check.onchange=()=>{s.older=check.checked;draw();};toggle.prepend(check);
      const from=age(a?.at,a?.stale);
      out.append(bar(query,K.select('Class',options(classes),s.kind,v=>{s.kind=v;redraw();}),K.select('Region',options(regions),s.region,v=>{s.region=v;redraw();}),
        K.select('History',[[24,'1 day'],[168,'7 days'],[336,'14 days']],s.hours,v=>{s.hours=+v;redraw();}),toggle),
        note(`ADSB.lol · ${from} · Military feed sample. Classifications use type codes. Missions are unknown. Coverage is incomplete. Older positions are 61–260 seconds old at collection.${a?.stale?' Latest refresh failed.':''}`),parts);
      function draw(){
        const searched=rows.filter(p=>(s.older || p.seen<=60) && [p.flight,p.type,p.reg].join(' ').toLowerCase().includes(s.query.toLowerCase()));
        const shown=searched.filter(p=>(s.kind==='All' || p.kind===s.kind) && (s.region==='All' || p.region===s.region));
        const matrix=panel('Class by region',searched.length);
        const cell=(r,k)=>searched.filter(p=>p.kind===r && p.region===k).length;
        matrix.append(table('Aircraft by class',classes,[['Class',r=>r,null,'l'],...regions.map(k=>[k,r=>cell(r,k),(r,v)=>v?highlight(String(v),r===s.kind && k===s.region,()=>{s.kind=r;s.region=k;redraw();}):'—'])],{sort:false}));
        const key=s.region==='All'?s.kind:s.kind==='All'?s.region:s.region+'|'+s.kind;
        const series=(a?.history || []).filter(h=>h.at>=a.at-s.hours*hour).map(h=>h.values[key] || 0);
        const base=airBaseline(a,key);
        matrix.append(bar('Airborne · '+key,spark(series,'Airborne count'),num(series.length)+(series.length===1?' sample':' samples')),
          stats([['Last count',num(base.value)],['14D mean',num(base.mean,1)],['vs mean',finite(base.multiple)?num(base.multiple)+'×':'—'],['Baseline days',base.days+' / 14']]),
          note('Counts use reports with numeric altitude for this class and region, independent of text and age filters. The mean needs seven prior days sampled within an hour of this time.'));

        const map=panel('Reported positions',shown.length),g=el('div','wm-grid');g.append(matrix,map);
        const center={Americas:-95,Europe:15,Africa:15,'Middle East':50,'Asia Pacific':115}[s.region] ?? 0;
        const bounds=s.region==='All'?[-75,-168,85,168]:[-40,center-75,80,center+75];
        map.append(plot(d.feats,bounds,shown.map(p=>({...p,layer:'Air'}))));
        const c=panel('Observed aircraft',shown.length);
        c.append(table('Aircraft',shown,[field('Callsign','flight'),field('Registration','reg'),field('Type','type'),field('Class','kind'),field('Region','region'),field('Altitude ft','alt'),count('Age s','seen')],{file:'mil',empty:'No matching reports. Only aircraft with received positions are counted.'}));
        parts.replaceChildren(g,c);
      }
      draw();
      out.append(bar(K.ext('ADSB.lol','https://www.adsb.lol/'),K.ext('ODbL 1.0','https://opendatacommons.org/licenses/odbl/1-0/'),K.ext('Open aviation database',T.WDATA+'aviation.json')));
    }
    function markers(d,bounds){
      const ships=(d.ships?.vessels || []).filter(p=>inside(p,bounds));
      const planes=(d.aviation?.aircraft || []).filter(p=>inside(p,bounds));
      const bases=(d.ref?.layers?.bases || []).map(p=>({name:p.n,lon:p.ll[0],lat:p.ll[1],layer:'Base'})).filter(p=>inside(p,bounds));
      const alerts=[...(d.hazards?.alerts || []).map(a=>({...a,layer:'Alert'})),...(d.hazards?.quakes || []).map(q=>({...q,title:'M'+q.mag+' · '+q.place,type:'Quake',layer:'Quake'}))].filter(p=>inside(p,bounds));
      return {ships,planes,bases,alerts};
    }
    function specialUse(d,bounds){
      return (d.situations?.sua?.items || []).filter(z=>z.rings?.some(r=>r.some(([lon,lat])=>inside({lon,lat},bounds))));
    }
    const regionsNav=(s,redraw)=>nav(regions.map(([n],i)=>[i,n]),s.regionIndex,i=>{s.regionIndex=i;s.event='All';redraw();},'Region');
    function regionReport(out,s,d,redraw){
      const [name,bounds,ids,codes]=regions[s.regionIndex];
      const {ships,planes,bases,alerts}=markers(d,bounds);
      const news=d.news.filter(n=>ids.some(i=>topics[i][1].test(n.title)));
      const tfr=d.situations?.tfr, sua=d.situations?.sua;
      const zones=specialUse(d,bounds);
      const notices=(tfr?.items || []).filter(n=>s.regionIndex===0 ? ['FL','PR','VI'].includes(n.state):s.regionIndex===4 ? ['PR','VI'].includes(n.state):false);
      const map=panel(name), info=panel('Regional observations'),g=el('div','wm-grid');
      const sources=[['Air',planes.map(p=>({...p,layer:'Air'}))],['Ships',ships.filter(p=>!service(p)).map(markShip)],['Public service',ships.filter(service).map(markShip)],['Bases',bases],['Hazards',alerts]];
      const controls=sources.map(([name])=>name);
      if(zones.length)controls.push('Special use');
      map.append(bar(...controls.map(label=>{
        const b=el('label','',label),i=el('input');i.type='checkbox';i.checked=s.layers[label]!==false;
        i.onchange=()=>{s.layers[label]=i.checked;redraw();};b.prepend(i);return b;
      })),plot(d.feats,bounds,sources.flatMap(([key,a])=>s.layers[key]===false?[]:a),s.layers['Special use']===false?[]:zones),
      note(`Ships · ${age(Date.parse(d.ships?.generatedAt),d.ships?.stale)} · Aircraft · ${age(d.aviation?.at,d.aviation?.stale)} · Hazards · ${age(Date.parse(d.hazards?.generatedAt))}. Bases are reference locations.`));
      if(zones.length)map.append(bar(K.ext('FAA chart boundaries','https://www.arcgis.com/home/item.html?id=dd0d1b726e504137ab3c41b21835d05b'),note(age(sua.at,sua.stale)+' · Reference areas only. Check the FAA schedule for activity.')));
      const events=[...alerts.map(a=>({type:a.type,label:a.title,url:a.url})),...planes.map(p=>({type:'Aircraft',label:[p.flight || p.reg,p.type,p.kind].filter(Boolean).join(' · ')})),
        ...ships.map(p=>({type:service(p) || 'Ship',label:[p.name || p.mmsi,p.kind,vesselState(p)].join(' · ')})),...bases.map(p=>({type:'Base',label:p.name}))];
      const observationList=el('div');
      const show=()=>observationList.replaceChildren(table('Regional observations',events.filter(e=>!s.event || s.event==='All' || e.type===s.event),[
        field('Type','type'),['Observation',r=>r.label,r=>/^https?:\/\//.test(r.url)?K.ext(r.label,r.url):r.label,'l wm-wrap']
      ],{limit:12,sort:false}));
      show();
      info.append(bar(K.select('Event',options([...new Set(events.map(e=>e.type))]),s.event || 'All',v=>{s.event=v;show();})),observationList,
        bar(...codes.map(code=>PG.go(code,'ctry',code)),K.ext('Search Bluesky','https://bsky.app/search?q='+encodeURIComponent(name.split(' / ')[0]))),
        note('Public observations can be incomplete. Ships and aircraft may have been sampled at different times. Map filters only affect markers. Public service includes government, military, rescue and law enforcement vessel codes.'));
      const side=el('div','wm-stack wm-side');side.append(info,stories(news,'Regional headlines · '+age(d.newsAt)));g.append(map,side);
      const restrictions=panel('US flight restrictions',null,K.ext('FAA special use schedule','https://sua.faa.gov/sua/siteFrame.app'));
      const search=el('div'),draw=()=>{
        const list=(tfr?.items || []).filter(r=>(r.id+' '+r.state+' '+r.type+' '+r.title).toLowerCase().includes(s.faa.toLowerCase()));
        search.replaceChildren(table('FAA notices',list,[field('NOTAM','id'),field('State','state'),field('Type','type'),['Description',r=>r.title,null,'l wm-wrap']],{limit:8}));
      };
      draw();restrictions.append(bar(input('Search all US notices',s.faa,v=>{s.faa=v;draw();}),K.ext('FAA TFR map','https://tfr.faa.gov/')),
        note(`FAA list · ${age(tfr?.at,tfr?.stale)} · ${notices.length} in nearby US jurisdictions. Search covers the entire US list. Check official schedules for active times. Unsuitable for navigation.`),search);
      out.append(regionsNav(s,redraw),g,restrictions);
    }
    const openMap=()=>T.setDesk('world');
    function wall(out,s,d,redraw){
      const grid=el('div','wm-six wm-world');
      const [name,bounds]=regions[s.regionIndex], local=markers(d,bounds), world=[-90,-180,90,180];
      const {planes,alerts}=markers(d,world);
      function tile(k,title,arg){
        const link=btn('Open ↗','pd-link',()=>k==='bmap'?openMap():PG.open(k,arg),'Open '+title);
        const c=panel(k.toUpperCase()+' · '+title,null,link);grid.append(c);return c;
      }
      const aircraft=rows=>rows.map(p=>({...p,layer:'Air'}));
      const region=tile('sitr',name,name);
      region.append(plot(d.feats,bounds,[...local.ships.map(markShip),...aircraft(local.planes),...local.bases,...local.alerts],specialUse(d,bounds)));
      const geo=tile('geor','Geopolitical news');
      geo.append(table('News topics',d.news.length?attention(d.news,d.situations?.news || [],d.newsAt):[],[
        ['Topic',r=>r.name,(_,v)=>K.goLink(v,'geor',v),'l'],count('24h','n'),percent('Share','share'),percent('Conflict','war'),count('Index','score')
      ],{sort:false}),note('News · '+age(d.newsAt)));
      tile('bmap','Global hazards').append(plot(d.feats,world,alerts),note('Hazards · '+age(Date.parse(d.hazards?.generatedAt))));
      const sea=k=>{
        const list=trafficRows(d,k,48), rows=list.filter(r=>r.total);
        const c=tile(k,k==='prts'?'Port activity':'Chokepoints');
        c.append(table('Sampled areas',rows,[
          ['Area',r=>r.name,(_,v)=>K.goLink(v,k,v),'l'],count('Ships','total'),count('Tankers','tankers'),count('Moving','moving'),percent('Still','ratio')
        ],{limit:50,sort:false,empty:'No covered areas in this sample.'}),note('AIS · '+rows.length+' / '+list.length+' areas covered · '+age(Date.parse(d.ships?.generatedAt),d.ships?.stale)));
      };
      sea('prts');
      tile('mil','Military aviation').append(plot(d.feats,world,aircraft(planes.filter(p=>p.seen<=60))),note('ADSB.lol · '+age(d.aviation?.at,d.aviation?.stale)));
      sea('chok');
      out.append(regionsNav(s,redraw),grid,note('Each panel uses its own dated sample. Unreported locations have unknown activity. Regional markers include reference bases and older positions. The index needs seven daily observations.'),
        bar(K.ext('ADSB.lol','https://www.adsb.lol/'),K.ext('ODbL 1.0','https://opendatacommons.org/licenses/odbl/1-0/'),K.ext('Open aviation database',T.WDATA+'aviation.json')));
    }
    async function render(host,arg,alive,k){
      const multi=k==='sitr' && String(arg).toLowerCase()==='all';
      const w=page(host,k.toUpperCase(),multi?'World monitors':tabs.find(t=>t[0]===k)[1],'WORLD · public observations');
      const state=PG.pageState(k) || {},query=String(arg || '').toLowerCase();
      if(!state.started)Object.assign(state,{started:true,hours:k==='mil'?24:48,query:k==='mil'?String(arg || ''):'',kind:'All',region:'All',layers:{},faa:'',
        place:query?areas()[k]?.find(([n])=>n.toLowerCase().includes(query))?.[0]:null,
        topic:query?topics.find(([n])=>n.toLowerCase().includes(query))?.[0]:null,regionIndex:Math.max(0,regions.findIndex(([n])=>n.toLowerCase().includes(query)))});
      const out=el('div','wm-stack');
      w.append(bar(nav(tabs,multi?'wall':k,v=>{
        if(v==='wall')PG.open('sitr','all');
        else if(multi || v!==k)PG.open(v);
      }),btn('WORLD map','fx-ql-btn',openMap),btn('Refresh','fx-ql-btn',()=>PG.rerender())),out);
      const msg=K.status(out,'Loading observations…'), d={};
      U.poll(host,alive,()=>{
        if(host.scrollTop===0 && !host.contains(document.activeElement)) PG.rerender();
      },15);
      const get=async(key,url)=>{try{d[key]=await T.getJSON(url,{bust:url.startsWith('https:'),timeout:12000});}catch(_){d[key]=null;}};
      const files={geor:['countries','situations'],sitr:['ships','countries','hazards','aviation','situations'],mil:['aviation']}[k] || ['ships','situations'];
      const jobs=files.map(name=>get(name,T.WDATA+name+'.json'));
      if(k!=='geor')jobs.push(get('topo','/assets/data/world/countries-110m.json'));
      if(k==='sitr' || k==='prts')jobs.push(get('ref','/assets/data/world/intel-layers.json?v=20261119-intel-1'));
      await Promise.all(jobs);if(!alive())return;
      if(d.topo?.objects?.countries)d.feats=G.feature(d.topo,d.topo.objects.countries);
      d.newsAt=Date.parse(d.countries?.generatedAt);d.news=finite(d.newsAt)?headlines(d.countries,d.newsAt):[];
      if(query && k==='prts' && !state.place) state.place=areas(d.ref).prts.find(([n])=>n.toLowerCase().includes(query))?.[0];
      if((!d[files[0]] || k==='mil' && !Array.isArray(d.aviation?.aircraft)) && k!=='sitr'){msg.textContent='This feed is unavailable. Retry or open WORLD for other layers.';return;}
      const draw=()=>{
        out.replaceChildren();
        if(multi)return wall(out,state,d,draw);
        ({geor:geopolitics,sitr:regionReport,mil:military,prts:traffic,chok:traffic})[k](out,state,d,draw,k);
      };
      draw();
    }
    for(const [k,name] of tabs){
      PG.add(k,name,(host,arg,alive)=>render(host,arg,alive,k));T.PAGE_NAMES.push(k.toUpperCase());
    }
    PG.add('bmap','World intelligence map',openMap);T.PAGE_NAMES.push('BMAP');
  });
})(typeof window!=='undefined'?window:globalThis);
