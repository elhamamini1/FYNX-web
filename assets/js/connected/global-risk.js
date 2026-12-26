/* Public data only. The country, market, disruption and archive panels load independently. */
(function () {
  'use strict';
  const D = window.FynxDesk, S = window.FynxStudies;
  const $ = id => document.getElementById(id);
  const {el, link, num, pct, compact} = D;
  const field = (label, value, note) => el('div', {class:'ci-row'},
    el('div', null, label, note && el('small', null, note)), el('strong', null, value));
  const button = (title, onclick) => el('button', {type:'button', class:'ci-quiet', onclick}, title);
  const verified = iso => typeof iso === 'string' && Number.isFinite(Date.parse(iso)) && Date.parse(iso) <= Date.now()+300000;
  const time = iso => verified(iso) ? new Date(iso).toLocaleString([], {
    year:'numeric', month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZoneName:'short'
  }) : 'Time unavailable';
  const archiveDay = iso => new Date(iso).toLocaleDateString('en-US', {year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
  const root = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/';
  function snapshot(branch, file) {
    return D.getJSON(root + branch + '/' + file + '.json', 12000);
  }
  function remember(name, value) {
    const url = new URL(location.href);
    url.searchParams.set(name, value);
    try { history.replaceState(history.state, '', url); } catch { /* The controls work with history disabled. */ }
  }
  async function panel(id, title, load) {
    const box = $(id);
    box.textContent = 'Checking sources…';
    try { await load(box); }
    catch {
      box.replaceChildren(el('p',null,title + ' unavailable.'), button('Try again', () => panel(id,title,load)));
    }
  }
  $('print-brief').onclick = () => window.print();

  const countries = new Map((window.FynxPlaces?.COUNTRIES || []).map(c => [c.iso2,c]));
  const picker = $('country');
  const code = new URLSearchParams(location.search).get('country')?.toUpperCase();
  const indicators = [
    ['gdp','GDP', v => '$' + compact(v)], ['growth','Real GDP growth',pct],
    ['inflation','Consumer price inflation',pct], ['unemployment','Unemployment',pct],
    ['debt','Central government debt / GDP',pct], ['currentAccount','Current account / GDP',pct],
    ['exports','Exports / GDP',pct]
  ];
  let profiles, reference;
  function countryView() {
    const id = picker.value, place = countries.get(id), profile = profiles?.countries[id];
    if (!place) return;
    $('country-title').textContent = place.name;
    $('country-news').href = place.key ? '/news/'+place.key : '/news/search?q='+encodeURIComponent(place.name);
    $('country-news').textContent = place.name+' news →';
    const iso3 = /^[A-Z]{3}$/.test(profile?.iso3) ? profile.iso3 : '';
    $('country-debt').href = '/public-finance/government-debt'+(iso3?'?country='+iso3:'');
    $('country-debt').textContent = iso3 ? 'Debt history →' : 'Compare debt →';
    if (profiles) {
      const rows = indicators.map(([key,label,format]) => {
        const point = profile?.data?.[key];
        const ok = Number.isFinite(point?.value) && Number.isInteger(point.year) &&
          point.year >= 1900 && point.year <= new Date().getUTCFullYear();
        return field(label, ok ? format(point.value) : 'Unavailable', ok ? String(point.year) : '');
      });
      $('country-values').replaceChildren(...rows, el('small',null,'World Bank · Latest available year per series. Collected '+time(profiles.indicatorsAt)));
    }
    const notes = $('country-context');
    notes.replaceChildren();
    if (!reference) return;
    const {ports,exchanges,zones} = reference.layers;
    const examples = [...ports,...exchanges].filter(x=>x.c===id).map(x=>x.n);
    const areas = zones.filter(x=>x.c.includes(id)).map(x=>x.n);
    if (examples.length || areas.length) {
      notes.append(el('small',null,'FYNX geographic reference · Reviewed '+reference.reviewed));
      if (examples.length) notes.append(el('p',null,'Selected ports and exchanges · '+examples.join(', ')));
      if (areas.length) notes.append(el('p',null,'Conflict coverage · '+areas.join(', ')));
    }
  }
  function setupCountries() {
    const previous = picker.value || code;
    picker.replaceChildren(...[...countries].sort((a,b)=>a[1].name.localeCompare(b[1].name))
      .map(([value,c])=>el('option',{value},c.name)));
    picker.value = countries.has(previous) ? previous : 'US';
    picker.disabled = !countries.size;
    countryView();
  }
  picker.onchange = () => { remember('country',picker.value); countryView(); };
  setupCountries();
  panel('country-values','Country indicators',async () => {
    const data = await snapshot('world-data','countries');
    if (!data?.countries || !verified(data.generatedAt)) throw Error();
    const valid = Object.values(data.countries).filter(c=>/^[A-Z]{2}$/.test(c?.iso2) && typeof c.name==='string' && c.name);
    if (!valid.length) throw Error();
    for (const c of valid) if (!countries.has(c.iso2)) countries.set(c.iso2,{iso2:c.iso2,name:c.name});
    profiles = data;
    setupCountries();
  });
  D.getJSON('/assets/data/world/intel-layers.json',8000).then(data => {
    if (['ports','exchanges','zones'].every(key=>Array.isArray(data?.layers?.[key]))) {
      reference = data;
      countryView();
    }
  }).catch(()=>{ /* Optional reference. */ });

  panel('risk-prices','Market snapshot',async box => {
    const d = await snapshot('terminal-data','pulse');
    if (!Array.isArray(d?.items) || !verified(d.generatedAt)) throw Error();
    const markets = [['^VIX','VIX'],['^TNX','US 10-year yield'],['DX-Y.NYB','US Dollar Index'],
      ['CL=F','WTI crude futures'],['GC=F','Gold futures'],['^GSPC','S&P 500']];
    const rows = markets.map(([key,label])=>{
      const q = d.items.find(item=>item?.symbol===key);
      if (!Number.isFinite(q?.price) || !verified(q.asOf) || Date.parse(q.asOf)>Date.parse(d.generatedAt)+300000)
        return field(label,'Unavailable');
      const older = q.stale || d.stale || Date.now()-Date.parse(q.asOf)>45*60000;
      let value = num(q.price) + (key==='^TNX'?'%':'');
      if (key!=='^TNX' && Number.isFinite(q.changePercent)) value += ' · '+pct(q.changePercent);
      return field(label, value, (older?'Older':'Delayed')+' · '+time(q.asOf));
    });
    box.replaceChildren(...rows,el('small',null,'Yahoo Finance · Changes from previous close · Snapshot '+time(d.generatedAt)));
  });

  panel('hazards','Event reports',async box => {
    const d = await snapshot('world-data','hazards');
    if (!Array.isArray(d?.alerts) || !verified(d.generatedAt)) throw Error();
    const aged = d.stale || Date.now()-Date.parse(d.generatedAt)>3*3600000;
    const rows = d.alerts.filter(a=>['high','med'].includes(a?.level) && a.title && verified(a.from))
      .sort((a,b)=>Date.parse(b.from)-Date.parse(a.from)).slice(0,5);
    const notices = rows.map(a=>el('li',null,el('strong',null,String(a.title).slice(0,160)),
      el('small',null,[a.country,a.src,a.level==='med'?'Medium':'High',time(a.from)].filter(Boolean).join(' · '))));
    box.replaceChildren(el('small',null,(aged?'Older or partial snapshot · ':'Snapshot · ')+time(d.generatedAt)),
      notices.length ? el('ul', null, notices) : el('p',null,'No dated medium or high alerts in this snapshot.'),
      el('small',null,'Up to five recent events by start date. Severity follows the FYNX feed classification.'),
      el('div',{class:'ci-links'},link('GDACS','https://www.gdacs.org/',true),link('NASA EONET','https://eonet.gsfc.nasa.gov/',true)));
  });

  // Each series shares a symmetric scale. Scaling uses only the points the
  // reader has revealed so later sessions cannot influence an earlier frame.
  function replayChart(days) {
    const svg = (tag, attributes) => {
      const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
      for (const [key,value] of Object.entries(attributes)) node.setAttribute(key,value);
      return node;
    };
    const values = days.map(row => row.closes.map((close,i)=>(close/days[0].closes[i]-1)*100));
    const magnitude = Math.max(.1,...values.flat().map(Math.abs));
    const chart = svg('svg',{viewBox:'0 0 340 157',role:'img','aria-label':'Cumulative moves from '+days[0].d+' through '+days.at(-1).d});
    const text = (x,y,value,align='start') => {
      const label = svg('text',{x,y,'text-anchor':align,'font-size':12,fill:'currentColor'});
      label.textContent=value;
      return label;
    };
    S.names.forEach((name,i)=>{
      const y = 24+46*i;
      const points=values.map((v,k)=>[90+184*k/(days.length-1),y-17*v[i]/magnitude]);
      const group=svg('g',{});
      group.append(text(0,y+4,name),
        svg('line',{x1:90,x2:274,y1:y,y2:y,stroke:'currentColor','stroke-opacity':.42,'stroke-dasharray':'2 3'}),
        svg('polyline',{points:points.map(pair=>pair.join(',')).join(' '),fill:'none',stroke:'currentColor','stroke-width':1.8}),
        ...points.map(([cx,cy])=>svg('circle',{cx,cy,r:2.7,fill:'currentColor'})),
        text(338,y+4,pct(values.at(-1)[i]),'end'));
      chart.append(group);
    });
    chart.append(text(90,152,days[0].d),text(274,152,days.at(-1).d,'end'));
    return chart;
  }

  panel('replay-controls','Historical replay',async box => {
    const [calendar,...feeds] = await Promise.all([D.getJSON('/assets/data/decision-dates.json'),
      ...S.keys.map(key=>D.getJSON('/assets/data/research/bars/'+key+'-D1.json'))]);
    const prices = S.matched(feeds.map((feed,i)=>{
      if (feed?.symbol!==S.keys[i] || feed.timeframe!=='D1' || !Array.isArray(feed.bars)) throw Error();
      return window.FynxMarketMemory.series(feed.bars);
    }));
    const last = 5;
    const events = new Map(prices.flatMap((row,index)=>{
      const action = calendar.fed?.[row.d];
      return index>0 && index+last<prices.length && ['hold','hike','cut'].includes(action)
        ? [[row.d,{action,index}]] : [];
    }).reverse());
    if (!events.size) throw Error();
    const select = el('select',{id:'fed-date'},[...events].map(([date,entry])=>
      el('option',{value:date},archiveDay(date)+' · '+entry.action)));
    const requested = new URLSearchParams(location.search).get('event');
    if (events.has(requested)) select.value = requested;
    let step = 0;
    const back = button('Previous close',()=>{step--;draw();}), next = button('Next close',()=>{step++;draw();});
    const result = $('replay-result');
    function draw() {
      const date = select.value, {index,action} = events.get(date);
      const base = prices[index-1], row = prices[index+step];
      back.disabled = step<=0;
      next.disabled = step>=last;
      result.replaceChildren(el('h3',null,archiveDay(row.d)+' · '+(step?'Session +'+step:'Decision day')),
        el('p',null,'Fed '+action+' on '+archiveDay(date)+'. Cumulative moves since '+archiveDay(base.d)+'.'),
        replayChart(prices.slice(index-1,index+step+1)),
        el('small',null,'The dotted lines mark zero change. All three charts share a scale.'),
        ...S.names.map((label,i)=>field(label,pct((row.closes[i]/base.closes[i]-1)*100),num(base.closes[i],i===2?4:2)+' → '+num(row.closes[i],i===2?4:2))),
        el('small',null,'Dukascopy · Archived weekday closes common to all three markets.'),
        link('Read Fed statement','https://www.federalreserve.gov/newsevents/pressreleases/monetary'+date.replaceAll('-','')+'a.htm',true));
    }
    select.onchange=()=>{step=0;remember('event',select.value);draw();};
    box.replaceChildren(el('label',{class:'ci-hide-print'},'Decision date',select),el('div',{class:'ci-bar'},back,next));
    draw();
  });
})();
