/* Local place search. GPS is requested only on a button press. Send rounded
   coordinates to the public weather gateway, never a user or saved-place ID. */
(function(){
  'use strict';
  const root=document.querySelector('[data-world-feature="weather"]');
  if(!root)return;
  const key='fynx-weather-v1', load=window.FynxCoverage.load;
  const node=(tag,label,cls='')=>{const n=document.createElement(tag);n.className=cls;if(label)n.textContent=label;return n;};
  function button(label,fn){const b=node('button',label);b.type='button';b.onclick=fn;return b;}
  function link(text,url){const a=node('a',text);a.href=url;return a;}
  const search=node('input'),list=node('div','','wx-results'),saved=node('div','','wx-saved'),tools=node('div','','wx-tools');
  const info=node('section','','wx-info'),chart=node('div','','wx-map'),alerts=node('div','','wx-alerts');
  const outlook=node('section','','wx-outlook'),mapStatus=node('p','','world-note'),note=node('p','','world-note');
  const pins=new Map(), presets=['New York City','London','Dubai','Tokyo','Sydney','Cape Town','Los Angeles','Paris'];
  let unit='C', favorites=[], city, forecast, sun, map, globe=true, ticket=0, cities=[],layer='temp';
  let cityIndexState='loading', solarReadings=[], temperatureReadings=[];
  function validCity(c,zones){
    if(!Array.isArray(c)||c.length<7||!c.slice(0,4).every(v=>typeof v==='string')||!c[0].trim()||
      !Number.isFinite(c[4])||Math.abs(c[4])>90||!Number.isFinite(c[5])||Math.abs(c[5])>180||
      typeof c[6]!=='string'||!c[6].trim())return false;
    if(!zones.has(c[6])){
      try{new Intl.DateTimeFormat('en',{timeZone:c[6]});zones.set(c[6],true);}
      catch{zones.set(c[6],false);}
    }
    return zones.get(c[6]);
  }
  try{
    const value=JSON.parse(localStorage.getItem(key));
    if(value?.unit==='F')unit='F';
    if(Array.isArray(value?.favorites)){
      const zones=new Map();
      favorites=value.favorites.filter(c=>validCity(c,zones)).slice(0,15);
    }
  }catch{}
  const coords=c=>({lat:c[4].toFixed(3),lon:c[5].toFixed(3)});
  const point=c=>c[4]+','+c[5];
  const label=c=>[c[0],c[2]==='US'?c[3]:'',c[2]].filter(Boolean).join(', ');
  const temp=n=>Number.isFinite(n)?Math.round(unit==='F'?n*1.8+32:n)+'°'+unit:'—';
  function temperatureNode(tag,format,cls){
    const el=node(tag,format(),cls);
    temperatureReadings.push([el,format]);
    return el;
  }
  const value=(n,s)=>Number.isFinite(n)?Math.round(n)+s:'—';
  const validPercent=n=>Number.isFinite(n)&&n>=0&&n<=100;
  const percent=n=>validPercent(n)?value(n,'%'):'—';
  const icon=s=>/thunder/.test(s)?'⛈️':/snow|sleet/.test(s)?'❄️':/rain/.test(s)?'🌧️':/fog/.test(s)?'🌫️':/partlycloudy|fair/.test(s)?'⛅':/cloud/.test(s)?'☁️':/night/.test(s)?'🌙':/clear/.test(s)?'☀️':'';
  const validHour=h=>h&&typeof h.time==='string'&&Number.isFinite(Date.parse(h.time))&&Number.isFinite(h.temp);
  const current=f=>{
    if(!Array.isArray(f?.hours))return;
    const at=Date.now();
    return f.hours.find(h=>validHour(h)&&Date.parse(h.time)>at-3600000&&Date.parse(h.time)<=at+3600000);
  };
  const windReading=n=>Number.isFinite(n)&&n>=0?value(n*3.6,' km/h'):'—';
  const localDate=(d,z)=>new Intl.DateTimeFormat('sv-SE',{timeZone:z,day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(d));
  function time(d,options={hour:'numeric',minute:'2-digit'}){
    return typeof d==='string'&&Number.isFinite(Date.parse(d))?new Date(d).toLocaleString([],{timeZone:city[6],...options}):'—';
  }
  function persist(){
    try{localStorage.setItem(key,JSON.stringify({favorites,unit}));}catch{note.textContent='Storage unavailable. Changes last for this visit.';}
  }
  function showSaved(rebuild=false){
    if(rebuild||!saved.firstChild){
      saved.replaceChildren(node('strong','Saved locations'));
      for(const c of favorites)saved.append(button(label(c),()=>choose(c)));
      if(!favorites.length)saved.append(node('span','Save a city to return here.'));
    }
    const exists=city&&favorites.some(c=>point(c)===point(city));
    save.textContent=exists?'Remove location':'Save location';
    save.disabled=!city || city[0]==='Current location' || (!exists&&favorites.length>=15);
  }
  const save=button('Save location',()=>{
    favorites=favorites.some(c=>point(c)===point(city))?favorites.filter(c=>point(c)!==point(city)):[...favorites,city];
    persist();showSaved(true);
  });
  const units=['C','F'].map(u=>button('°'+u,()=>{unit=u;persist();paintUnits();}));
  const useGPS=button('Use my location',()=>{
    note.textContent='Waiting for permission to use your position…';
    const run=ticket;
    navigator.geolocation.getCurrentPosition(p=>{
      if(run!==ticket)return;
      choose(['Current location','','','',p.coords.latitude,p.coords.longitude,Intl.DateTimeFormat().resolvedOptions().timeZone]);
    },()=>{if(run===ticket)note.textContent='Position unavailable. Search for a city instead.';},{timeout:12000,enableHighAccuracy:false});
  });
  useGPS.hidden=!navigator.geolocation;
  search.type='search';search.placeholder='Search cities';search.setAttribute('aria-label','Search cities');search.autocomplete='off';
  const box=node('div','','wx-search');box.append(search,list);list.hidden=true;
  tools.append(box,useGPS,save,...units);
  const clean=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
  function suggest(){
    const q=clean(search.value);
    list.replaceChildren();list.hidden=!q;
    if(!q)return;
    for(const c of cities){
      if(!c[7].some(s=>s.startsWith(q)))continue;
      list.append(button(label(c),()=>choose(c)));
      if(list.children.length===8)break;
    }
    if(!list.children.length)list.append(node('p',cityIndexState==='loading'?'Loading cities…':cityIndexState==='unavailable'?'City search unavailable. Reload to try again or use a saved location.':cityIndexState==='partial'?'No match in available city records. Try a nearby town.':'No city found. Try a nearby town.'));
  }
  search.oninput=suggest;
  box.onkeydown=e=>{
    if(e.key==='Escape'&&!list.hidden){
      e.preventDefault();
      if(list.contains(e.target))search.focus();
      list.hidden=true;
      return;
    }
    if(e.key==='Enter'&&e.target===search&&!list.hidden)list.querySelector('button')?.click();
    if(e.key==='ArrowDown'){e.preventDefault();(e.target.nextElementSibling?.matches('button')?e.target.nextElementSibling:list.querySelector('button'))?.focus();}
  };
  box.addEventListener('focusout',e=>{if(!box.contains(e.relatedTarget)&&e.relatedTarget)list.hidden=true;});
  const projection=button('Map',()=>{
    globe=!globe;
    projection.textContent=globe?'Map':'Globe';
    map.setProjection({type:globe?'globe':'mercator'});
    map.easeTo({center:[city[5],city[4]],zoom:globe?1.2:7,duration:400});
  });
  const layers=node('select');layers.setAttribute('aria-label','Weather layer');
  ['Temperature','Wind','Precipitation'].forEach((t,i)=>layers.add(new Option(t,['temp','wind','rain'][i])));
  layers.onchange=()=>{layer=layers.value;renderPins();};
  projection.disabled=layers.disabled=true;
  const controls=node('div','','wx-controls');controls.append(projection,layers);
  const mapBox=node('div','','wx-frame');mapBox.append(chart,controls,mapStatus);
  const layout=node('div','','wx-layout');layout.append(info,mapBox);
  const credit=node('p','','world-note');
  credit.append('Forecasts and solar times from ',link('MET Norway','https://www.met.no/en'),' · ',link('CC BY 4.0','https://creativecommons.org/licenses/by/4.0/'),
    ' · Rounded, converted and grouped by local date. US alerts from ',link('NWS','https://www.weather.gov/'),'. City index adapted from ',link('GeoNames','https://www.geonames.org/'),' (cities5000, ',link('CC BY','https://creativecommons.org/licenses/by/4.0/'),').');
  note.setAttribute('role','status');
  root.append(tools,note,saved,layout,alerts,outlook,credit);
  function paintUnits(){
    units.forEach((b,i)=>b.setAttribute('aria-pressed',String(['C','F'][i]===unit)));
    // Changing units should not replace controls or reset the forecast scroll.
    for(const [reading,format] of temperatureReadings)reading.textContent=format();
    renderPins();
  }
  function paint(){
    temperatureReadings=[];
    paintUnits();
    solarReadings=[];
    if(!forecast)return;
    const now=current(forecast);
    if(!now){info.replaceChildren(node('h2',label(city)),node('p','No current forecast available.'),button('Retry',()=>choose(city,true)));outlook.replaceChildren();return;}
    const local=time(now.time,{weekday:'long',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
    info.replaceChildren(node('p','Current forecast · '+local,'newsroom-kicker'),node('h2',label(city)),
      temperatureNode('div',()=>icon(now.icon)+' '+temp(now.temp),'wx-temp'));
    const facts=node('dl');
    for (const [name,reading] of [['Wind',windReading(now.wind)],['Humidity',percent(now.humidity)],['Precipitation',percent(now.rain)]]){
      facts.append(node('dt',name),node('dd',reading));
    }
    for(const [key,name] of [['sunrise','Sunrise'],['sunset','Sunset']]){
      const reading=node('dd',time(sun?.[key]?.time));
      facts.append(node('dt',name),reading);
      solarReadings.push([key,reading]);
    }
    info.append(facts,node('p','Updated '+time(forecast.updated,{dateStyle:'medium',timeStyle:'short'}),'world-note'));
    const days=new Map(),hourly=node('div','','wx-hours'),daily=node('div','','wx-days');
    hourly.tabIndex=0;
    for(const h of forecast.hours){
      if(!validHour(h))continue;
      const date=localDate(h.time,city[6]);
      if(!days.has(date))days.set(date,[]);
      days.get(date).push(h);
      if(h.time<now.time||hourly.children.length>=24)continue;
      const cell=node('div');
      cell.append(node('small',time(h.time)),node('span',icon(h.icon)),temperatureNode('b',()=>temp(h.temp)),node('small',percent(h.rain)));
      hourly.append(cell);
    }
    daily.id='weather-daily-forecast';
    const more=button('Extended forecast',()=>{
      const expanded=daily.classList.toggle('extended');
      more.setAttribute('aria-expanded',String(expanded));
      more.textContent=expanded?'Seven days':'Extended forecast';
    });
    more.setAttribute('aria-expanded','false');
    more.setAttribute('aria-controls',daily.id);
    for(const hours of days.values()){
      const row=node('div'),mid=hours[Math.floor(hours.length/2)],temps=hours.map(h=>h.temp),rain=hours.map(h=>h.rain).filter(validPercent);
      const low=Math.min(...temps),high=Math.max(...temps);
      row.append(node('strong',time(mid.time,{weekday:'short',day:'numeric',month:'short'})),node('span',icon(mid.icon)),
        temperatureNode('b',()=>temp(low)+' / '+temp(high)),node('span',rain.length?percent(Math.max(...rain)):'—'));
      daily.append(row);
    }
    more.hidden=days.size<=7;
    outlook.replaceChildren(node('h2','Hourly forecast'),hourly,node('h2','Daily forecast'),node('p','Low / high across available hours and highest forecast precipitation probability. A dash means the provider supplied no usable value (missing or invalid).','world-note'),daily,more);
  }
  async function choose(c,force=false){
    const run=++ticket;
    city=c;forecast=sun=null;solarReadings=[];temperatureReadings=[];
    // Return focus before hiding a selected search result; leave other controls alone.
    if(list.contains(document.activeElement))search.focus();
    search.value='';list.hidden=true;note.textContent='';showSaved();
    alerts.replaceChildren();outlook.replaceChildren();info.replaceChildren(node('h2',label(c)),node('p','Checking forecast…'));
    map?.easeTo({center:[c[5],c[4]],duration:450});
    const params=coords(c);
    load({kind:'sun',...params,date:localDate(Date.now(),c[6])}).then(s=>{
      if(run!==ticket)return;
      sun=s;
      // Update just the solar readings: do not replace focused forecast controls.
      for(const [key,reading] of solarReadings)reading.textContent=time(sun?.[key]?.time);
    }).catch(()=>{});
    const us=c[2]==='US'||(!c[2]&&c[4]>17&&c[4]<72&&c[5]<-65&&c[5]>-170);
    if(us)load({kind:'alerts',...params}).then(data=>{
      if(run!==ticket)return;
      if(!Array.isArray(data))throw new Error('Invalid alert feed');
      const at=Date.now();
      let incomplete=false, count=0;
      for(const alert of data){
        const expires=typeof alert?.expires==='string'?Date.parse(alert.expires):NaN;
        if(!Number.isFinite(expires)){incomplete=true;continue;}
        if(expires<=at)continue;
        if(typeof alert.headline!=='string'||!alert.headline.trim()){incomplete=true;continue;}
        const hasDescription=typeof alert.description==='string'&&!!alert.description.trim();
        if(!hasDescription)incomplete=true;
        const details=node('details');
        details.append(node('summary',alert.headline),node('p',hasDescription?alert.description:'Description unavailable.'));
        alerts.append(details);count++;
      }
      if(incomplete)alerts.append(link('Some alert records could not be verified. Check the National Weather Service ↗','https://www.weather.gov/'));
      else if(!count)alerts.textContent='NWS returned no active alerts at this location.';
    }).catch(()=>{if(run===ticket)alerts.replaceChildren(link('Alert feed unavailable. Check the National Weather Service ↗','https://www.weather.gov/'));});
    else alerts.append(link('US alerts only. Check your local weather authority for warnings ↗','https://severeweather.wmo.int/'));
    try{
      const data=await load({kind:'forecast',...params},force);
      if(run!==ticket)return;
      if(!current(data))throw new Error('No current forecast available.');
      forecast=data;paint();pin(c,data);
    }catch{
      if(run===ticket){forecast=null;outlook.replaceChildren();info.replaceChildren(node('h2',label(c)),node('p','Forecast unavailable.'),button('Retry',()=>choose(c,true)));}
    }
  }
  function renderPins(){
    for(const {b,c,data} of pins.values()){
      const h=current(data);
      b.hidden=!h;
      if(!h)continue;
      const reading=layer==='temp'?temp(h.temp):layer==='wind'?windReading(h.wind):percent(h.rain);
      b.textContent=icon(h.icon)+' '+c[0]+' '+reading;
    }
    if(map)separatePins();
  }
  // Reserve the selected city's label first. Reveal neighbouring labels as the reader zooms in.
  function separatePins(){
    const used=[];
    const active=pins.get(point(city));
    for(const item of [active,...pins.values()]){
      if(!item||item.b.hidden||used.some(box=>box.item===item))continue;
      const {b,c}=item;
      const {x,y}=map.project([c[5],c[4]]);
      const w=b.offsetWidth/2+3,h=b.offsetHeight/2+3;
      const covered=used.some(box=>Math.abs(box.x-x)<box.w+w&&Math.abs(box.y-y)<box.h+h);
      if(!covered)used.push({x,y,w,h,item});
      b.style.visibility=covered?'hidden':'';
    }
  }
  function pin(c,data){
    if(!map||!current(data)||!map.loaded()&&projection.disabled)return;
    const k=point(c);
    if(pins.has(k))pins.get(k).data=data;
    else{
      const b=button(c[0],()=>choose(c));b.className='wx-pin';
      b.addEventListener('click',e=>e.stopPropagation());
      const marker=new maplibregl.Marker({element:b,opacityWhenCovered:'0'}).setLngLat([c[5],c[4]]).addTo(map);
      pins.set(k,{b,c,data,marker});
    }
    renderPins();
  }
  function mapUnavailable(){mapStatus.textContent='Interactive map unavailable. Search cities above to see forecasts.';projection.disabled=layers.disabled=true;}
  function bootMap(){
    const base='https://unpkg.com/maplibre-gl@5.6.2/dist/maplibre-gl.';
    const script=node('script'),css=node('link');
    script.crossOrigin=css.crossOrigin='anonymous';
    script.integrity='sha384-1qC0PnXk2fgMDybOtZF1ui4LM5Sxm7o0TbEkwfxTTVdlZvuNENNGCKUub7d644HP';
    css.integrity='sha384-gNYNsUmuZqDYiT3gbirWTV5K7rt71RoveS/yXAaU09d4ZUmeDVTD3XoqB6uJAIFR';
    css.rel='stylesheet';css.href=base+'css';script.src=base+'js';script.onerror=mapUnavailable;
    script.onload=()=>{
      try{
        map=new maplibregl.Map({container:chart,style:'https://tiles.openfreemap.org/styles/positron',center:[city[5],city[4]],zoom:1.2,attributionControl:true});
        map.addControl(new maplibregl.NavigationControl(),'bottom-right');
        map.on('move',separatePins);
        map.on('resize',separatePins);
        map.on('load',()=>{
          map.setProjection({type:'globe'});
          mapStatus.textContent='';projection.disabled=layers.disabled=false;
          if(forecast)pin(city,forecast);
          for(const name of presets){
            const c=cities.find(row=>row[0]===name);
            if(c)load({kind:'forecast',...coords(c)}).then(f=>pin(c,f)).catch(()=>{});
          }
        });
        map.on('click',e=>{
          if(e.originalEvent?.target.closest('.wx-pin'))return;
          const {lat,lng}=e.lngLat.wrap();
          let nearest=null,distance=Infinity;
          for(const c of cities){
            const d=(lat-c[4])**2+(((lng-c[5]+540)%360-180)*Math.cos(lat*Math.PI/180))**2;
            if(d<distance){nearest=c;distance=d;}
          }
          if(nearest)choose(nearest);
        });
        setTimeout(()=>{if(projection.disabled)mapUnavailable();},15000);
      }catch{mapUnavailable();}
    };
    document.head.append(css,script);
  }
  const initial=favorites[0]||['New York City','','US','NY',40.71427,-74.00597,'America/New_York'];
  choose(initial);
  fetch('/assets/world/cities.json').then(r=>{
    if(!r.ok)throw new Error('City index unavailable');
    return r.json();
  }).then(rows=>{
    if(!Array.isArray(rows)||!rows.length)throw new Error('Invalid city index');
    const zones=new Map();
    const valid=rows.filter(c=>Array.isArray(c)&&c.length===7&&validCity(c,zones));
    if(!valid.length)throw new Error('No usable city records');
    cities=valid.map(c=>[...c,[clean(label(c)),clean(c[1])]]);
    cityIndexState=valid.length===rows.length?'ready':'partial';
    if(cityIndexState==='partial')note.textContent='Some city records are unavailable. Search includes the remaining locations.';
    if(search.value&&!list.hidden)suggest();
  }).catch(()=>{
    cities=[];cityIndexState='unavailable';
    note.textContent='City index unavailable. You can still use saved locations.';
    if(search.value&&!list.hidden)suggest();
  }).then(()=>bootMap());
})();
