/* Standalone historical replay, using closing bids on shared UTC dates.
   No account state, billable services, subscriber modules or portfolio storage. */
const names = {
  SPX500:'S&P 500', NAS100:'Nasdaq 100', US30:'Dow Jones', BTCUSD:'Bitcoin', ETHUSD:'Ether',
  XAUUSD:'Gold', XAGUSD:'Silver', EURUSD:'Euro / Dollar', GBPUSD:'Pound / Dollar', USDJPY:'Dollar / Yen',
  AUDUSD:'Aussie / Dollar', NZDUSD:'Kiwi / Dollar', USDCHF:'Dollar / Franc', USDCAD:'Dollar / CAD',
  EURJPY:'Euro / Yen', GBPJPY:'Pound / Yen', EURGBP:'Euro / Pound'
};
const symbols = Object.keys(names);
const tone = n => n < 0 ? 'neg' : n > 0 ? 'pos' : '';
const percent = n => (n > 0 ? '+' : '') + n.toFixed(2) + '%';
const move = (a,b) => 100 * (a / b - 1);
const price = n => {
  const digits = n < 3 ? 5 : n < 200 ? 3 : 2;
  return n.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits});
};
const day = (date, year = true) => new Date(date).toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:year?'numeric':undefined});
const text = value => String(value ?? '—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const initial = data => data.dates.length - 2;
function spark(values) {
  const low = Math.min(...values), height = Math.max(...values) - low || 1;
  const points = values.map((n,i) => i*2+','+(18-16*(n-low)/height).toFixed(1)).join(' ');
  return `<svg aria-hidden="true" viewBox="0 0 ${2*(values.length-1)} 20" preserveAspectRatio="none"><polyline points="${points}" stroke="currentColor" fill="none" stroke-width="1.3" vector-effect="non-scaling-stroke"/></svg>`;
}

export function tape(host, data, begin) {
  const index = initial(data);
  host.querySelector('[data-asof]').textContent = 'Replay · ' + day(data.dates[index]);
  const strip = host.querySelector('[data-tape]');
  for (const symbol of ['SPX500','NAS100','XAUUSD','BTCUSD','EURUSD','USDJPY','US30','ETHUSD','GBPUSD']) {
    const values = data.prices[symbol], change = move(values[index],values[index-1]);
    const button = document.createElement('button');
    button.title = 'Try the demo with ' + names[symbol];
    button.innerHTML = `<b>${symbol}</b><span>${price(values[index])}</span><span class="${tone(change)}">${percent(change)}</span><span class="${tone(change)}">${spark(values.slice(index-21,index+1))}</span>`;
    button.onclick = () => begin(symbol);
    strip.append(button);
  }
}

const tabs = ['Markets','FX & macro','Strategy lab','All desks'];
const captures = [
  ['Market board','market-board-1215','Compare the day’s biggest moves across asset classes. Follow a symbol from the watchlist into its price history and related headlines.'],
  ['News','news-1215','Scan headlines by topic, check the source and follow the markets connected to a story.'],
  ['World','world-1215','Explore a region on the map and check nearby developments alongside the markets you follow.'],
  ['Commodities','commodities-1214','Compare energy, metals and agricultural markets. Check how each contract has moved over several time frames.'],
  ['AI Lab','ai-lab-1215','Inspect a model’s historical results and compare its performance with a benchmark before you use it in research.'],
  ['Seasonality','seasonality-1215','Compare historical returns by calendar period. Look for years when the market broke its usual pattern.'],
  ['Builder','builder-1215','Build a custom panel, preview its output and add it to your workspace.'],
  ['Plus','plus-1214','Start with four connected panels for a watchlist, price history, the biggest movers and headlines.','plus']
];
const zones = [['New York','America/New_York'],['London','Europe/London'],['Tokyo','Asia/Tokyo']].map(([name,timeZone]) =>
  [name,new Intl.DateTimeFormat('en-GB',{timeZone,timeStyle:'medium'})]);
const desks = `<div class="fd-top">
  <strong>FYNX <span>Terminal</span></strong><b>Demo</b>
  <div class="fd-search"><input type="search" placeholder="Search markets" aria-label="Search markets" autocomplete="off">
  <div hidden data-results></div></div>
  <button data-upgrade>View plans ↗</button><button data-exit aria-label="Exit demo">Exit <span>×</span></button>
</div>
<div class="fd-nav"><div role="group" aria-label="Demo desks">
  ${tabs.map((tab,i) => `<button data-desk="${i}">${tab}</button>`).join('')}
</div>
<div class="fd-replay">
  <span>Historical replay</span><button data-step="-1" aria-label="Previous session">‹</button>
  <select aria-label="Replay date" data-date></select><button data-step="1" aria-label="Next session">›</button>
</div></div>
<div class="fd-body"></div>
<div class="fd-source">Historical demo · Dukascopy daily closing bids by UTC opening date · Forex Factory calendar
<a href="/data-sources" target="_blank" rel="noopener">Data sources ↗</a></div>`;

function chart(lines, labels, format) {
  const all = lines.flatMap(line => line.values), min = Math.min(...all), max = Math.max(...all);
  const height = max - min || 1;
  const x = i => 600 * i / (labels.length-1), y = v => 216 - (v-min)/height*198;
  const paths = lines.map(({values,color}) => {
    const d = values.map((v,i) => (i?'L':'M')+x(i).toFixed(2)+','+y(v).toFixed(2)).join('');
    return `${lines.length===1 ? `<path fill="url(#fd-fill)" d="${d}V236H0Z"/>` : ''}
      <path d="${d}" stroke="${color}" stroke-width="1.8" vector-effect="non-scaling-stroke" fill="none"/>
      <circle cx="600" cy="${y(values.at(-1))}" r="3.5" fill="${color}"/>`;
  }).join('');
  const axis = [0,.25,.5,.75,1].map(f => `<span style="top:${y(max-f*height)/2.36}%">${format(max-f*height)}</span>`).join('');
  return `<div class="fd-plot" tabindex="0" role="slider" aria-label="Chart date" aria-valuemin="0" aria-valuemax="${labels.length-1}" aria-valuenow="${labels.length-1}">
    <svg viewBox="0 0 600 236" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="fd-fill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${lines[0].color}" stop-opacity=".27"/><stop offset="1" stop-color="${lines[0].color}" stop-opacity="0"/></linearGradient></defs>
      ${paths}
    </svg>${axis}<div class="fd-dates">${[0,.33,.67,1].map(f=>`<span>${day(labels[Math.round(f*(labels.length-1))],false)}</span>`).join('')}</div>
    <div hidden class="fd-guide"><output></output></div></div>`;
}
function bindChart(plot,lines,dates,format) {
  const guide = plot.querySelector('.fd-guide'), last = dates.length - 1;
  let index = last;
  function show(i) {
    index = Math.max(0,Math.min(i,last));
    const label = day(dates[index]) + ' · ' + lines.map(l => l.name+' '+format(l.values[index])).join(' · ');
    plot.setAttribute('aria-valuenow',index);
    plot.setAttribute('aria-valuetext',label);
    guide.hidden = false;
    guide.style.left = (index/last*100)+'%';
    guide.firstChild.textContent = label;
    guide.classList.toggle('flip',index>last/2);
  }
  plot.onpointermove = plot.onpointerdown = e => {
    const r = plot.getBoundingClientRect();
    show(Math.round((e.clientX-r.left)/r.width*last));
  };
  plot.onpointerleave = plot.onblur = () => { guide.hidden = true; };
  plot.onkeydown = e => {
    const n = {ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:last}[e.key];
    if (n!==undefined) {e.preventDefault();show(n);}
  };
}


const section = (id,title,tools,content) => `<section class="fd-card fd-${id}"><div class="fd-heading"><strong>${title}</strong>${tools}</div><div class="fd-scroll">${content}</div></section>`;
const choose = (key,labels,selected) => `<div class="fd-choice">${Object.entries(labels).map(([value,label]) =>
  `<button data-${key}="${value}" aria-pressed="${String(selected)===value}">${label}</button>`).join('')}</div>`;
const fx = symbols.slice(7);
const currencies = ['EUR','GBP','JPY','CAD','AUD','NZD','CHF'];
const colors = ['#ffbd45','#79a8ff','#ff8190','#58dec0','#caa0ff','#e5ebf4','#6edef6'];

// The signal uses the previous close only. Hypothetical, long or cash, no costs or interest.
function testAverage(history, length) {
  const account = [100], hold = [100], start = history.length-91;
  let days = 0;
  for (let i=start+1;i<history.length;i++) {
    const average = history.slice(i-length,i).reduce((a,b)=>a+b,0)/length;
    const invested = history[i-1] > average;
    if (invested) days++;
    account.push(account.at(-1)*(invested ? history[i]/history[i-1] : 1));
    hold.push(100*history[i]/history[start]);
  }
  return {account,hold,days};
}

export function createDesk(dialog,data,actions) {
  const {dates,prices,events,news=[]} = data;
  const end = dates.length-1, first = end-25;
  let index = initial(data), symbol = 'SPX500', desk = 0, period = 63, average = 20;
  let sort = 'all', filter = 'all', selectedShot = 0, interval;
  let wire = 'moves', query = '';
  const pins = new Set(), active = new Set(currencies.slice(0,4));
  const get = selector => dialog.querySelector(selector);
  dialog.innerHTML = desks;
  const body = get('.fd-body'), search = get('input'), results = get('[data-results]'), date = get('[data-date]');
  date.replaceChildren(...dates.slice(first).map((d,i) => new Option(day(d),String(i+first))));
  const close = sym => prices[sym][index];
  const change = (sym,n=1) => move(close(sym),prices[sym][index-n]);
  const range = (sym,n=period) => prices[sym].slice(index-n,index+1);
  const pct = n => `<span class="${tone(n)}">${percent(n)}</span>`;
  const clock = () => {
    const el = get('.fd-zones');
    if (el) el.innerHTML = zones.map(([city,formatter])=>`<span>${city}<b>${formatter.format()}</b></span>`).join('');
  };

  function watchlist() {
    const list = desk===1 ? fx : symbols;
    const rows = [...list].sort((a,b)=>Number(pins.has(b))-Number(pins.has(a)) || (sort==='move' ? change(b)-change(a) : 0));
    return section('watch','Watchlist',choose('sort',{all:'Default',move:'% ↓'},sort),
      rows.map(s => `<div class="fd-quote" data-selected="${s===symbol}">
        <button data-pin="${s}" aria-label="Pin ${s}" aria-pressed="${pins.has(s)}">${pins.has(s)?'★':'☆'}</button>
        <button data-symbol="${s}"><b>${s}</b><span class="${tone(change(s))}">${spark(range(s,21))}</span>
        <span>${price(close(s))}</span>${pct(change(s))}</button></div>`).join(''));
  }
  function briefing() {
    const controls = news.length ? choose('wire',{moves:'Moves',news:'Headlines'},wire) : '';
    if (wire==='news') {
      return section('wire','News archive',controls,
        '<input class="fd-filter" type="search" aria-label="Filter archived headlines" placeholder="Filter headlines or sources">'+
        news.map(item => `<details>
          <summary><time>${day(item.publishedAt)} · ${text(item.publishedAt.slice(11,16))} UTC</time>
          <span>${text(item.headline)}</span></summary>
          <div>${item.publishers.map(text).join(' · ')}</div>
          <a href="/intelligence/${encodeURIComponent(item.slug)}/" target="_blank" rel="noopener">View coverage ↗</a>
        </details>`).join('')+'<div class="fd-week" hidden>No headlines match your search.</div>');
    }
    const list = desk===1 ? fx : symbols;
    const stories = [...list].sort((a,b)=>Math.abs(change(b))-Math.abs(change(a))).slice(0,8);
    return section('wire','Market wrap',controls,stories.map(s => {
      const n = change(s), five = change(s,5);
      return `<details><summary><b>${s}</b> ${pct(n)}<span>${names[s]} ${n>0?'rises to':n<0?'falls to':'holds at'} ${price(close(s))}</span></summary>
        <div>Over five sessions, the price moved from ${price(prices[s][index-5])} to ${price(close(s))} (${percent(five)}).</div>
        <button data-symbol="${s}">Open chart ↗</button></details>`;
    }).join(''));
  }
  function filterNews() {
    const input = get('.fd-filter');
    if (!input) return;
    input.value = query;
    input.oninput = () => {
      query = input.value;
      const key = query.trim().toLowerCase();
      for (const row of dialog.querySelectorAll('.fd-wire details'))
        row.hidden = !row.textContent.toLowerCase().includes(key);
      get('.fd-wire .fd-week').hidden = !!get('.fd-wire details:not([hidden])');
      input.parentElement.scrollTop = 0;
    };
    input.oninput();
  }
  function eventLink(event) {
    const i = dates.indexOf(event.time.slice(0,10));
    if (i<first || i>end) return '';
    const pair = event.currency==='USD' ? 'SPX500' : fx.find(s=>s.includes(event.currency));
    if (!pair) return '';
    const result = move(prices[pair][i],prices[pair][i-1]);
    return `<button data-session="${i}" data-symbol="${pair}">See ${pair} that day · ${percent(result)} ↗</button>`;
  }
  function calendar() {
    if (!events.length) return section('calendar','Event calendar','','<div class="fd-week">No archived events for this replay.</div>');
    const list = events.filter(e=>filter==='all' || e.impact===filter);
    const week = day(events[0].time,false)+' – '+day(events.at(-1).time);
    return section('calendar','Event calendar',choose('filter',{all:'All',high:'High impact'},filter),
      `<div class="fd-week">${week} · UTC</div>` + list.map(e=>`<details>
        <summary><time>${day(e.time,false)} · ${text(e.time.slice(11,16))}</time><b>${text(e.currency)}</b><i class="${e.impact==='high'?'hot':''}"></i>
        <span>${text(e.name)}</span></summary>
        <div>Forecast &nbsp; ${text(e.forecast || null)} &nbsp; · &nbsp; Previous &nbsp; ${text(e.previous || null)}</div>${eventLink(e)}</details>`).join(''));
  }
  function breadth() {
    const list = desk===1 ? fx : symbols;
    return section('breadth','Up days vs. down days','<small>20 sessions</small>', list.map(s=>{
      const series = range(s,20);
      const up = series.filter((v,i)=>i && v>series[i-1]).length;
      const down = series.filter((v,i)=>i && v<series[i-1]).length;
      return `<button data-symbol="${s}" title="${up} up, ${down} down, ${20-up-down} unchanged">
        ${s}<span><i style="width:${up*5}%"></i><i style="width:${down*5}%"></i></span><em>${up} / ${down}</em></button>`;
    }).join(''));
  }
  function heat() {
    const list = desk===1 ? fx : symbols;
    return section('heat','Performance map',`<small>${period} sessions</small>`,
      `<div class="fd-tiles">${list.map(s=>{
        const n = change(s,period);
        return `<button data-symbol="${s}" style="background:rgba(${n>=0?'10,145,109':'196,59,84'},${Math.min(.84,.22+Math.abs(n)/17)})">
          <b>${s}</b>${percent(n)}</button>`;
      }).join('')}</div>`);
  }
  function strategy(history) {
    const {account,hold,days} = testAverage(history,average);
    const lines = [{name:'Strategy',color:colors[0],values:account},{name:'Hold',color:colors[1],values:hold}];
    const labels = dates.slice(index-90,index+1);
    const format = n=>n.toFixed(2);
    const html = section('graph','Strategy test',choose('average',{10:'10D',20:'20D',40:'40D'},average),
      `<div class="fd-price"><strong>${symbol}</strong> <span>90 sessions · Start at 100</span></div>
       <div class="fd-key"><span style="color:${colors[0]}">Strategy ${percent(account.at(-1)-100)}</span>
       <span style="color:${colors[1]}">Hold ${percent(hold.at(-1)-100)}</span></div>
       ${chart(lines,labels,format)}
       <div class="fd-explain">The strategy held ${symbol} for ${days} of 90 sessions. It invests after a close above the ${average}-session moving average and holds cash otherwise. Hypothetical results exclude costs, slippage and interest.</div>`);
    return {html,lines,labels,format};
  }
  function graph() {
    if (desk===2) return strategy(prices[symbol].slice(0,index+1));
    const labels = dates.slice(index-period,index+1);
    const format = desk===1 ? percent : price;
    const periods = choose('period',{5:'5D',21:'21D',63:'63D',126:'126D'},period);
    let lines, headline, footer;
    if (desk===1) {
      lines = currencies.map((name,i)=>{
        const direct = prices[name+'USD'];
        const raw = range(direct ? name+'USD' : 'USD'+name);
        const values = raw.map(n=>direct?move(n,raw[0]):move(raw[0],n));
        return {name,values,color:colors[i]};
      });
      headline = `<div class="fd-key">${lines.map(l=>`<button data-fx="${l.name}" aria-pressed="${active.has(l.name)}" style="color:${l.color}">${l.name}</button>`).join('')}</div>`;
      lines = lines.filter(l=>active.has(l.name));
      footer = `<div class="fd-key">${lines.map(l=>`<span style="color:${l.color}">${l.name} ${percent(l.values.at(-1))}</span>`).join('')}</div>`;
    } else {
      const values = range(symbol);
      lines = [{name:symbol,color:change(symbol,period)>=0?'#53d9b4':'#ff7487',values}];
      headline = `<div class="fd-price"><strong>${price(close(symbol))}</strong>${pct(change(symbol))} <small>1 session</small></div>`;
      footer = `<div class="fd-stats"><span>Period return ${pct(change(symbol,period))}</span>
        <span>Lowest close <b>${price(Math.min(...values))}</b></span><span>Highest close <b>${price(Math.max(...values))}</b></span></div>`;
    }
    const html = section('graph',desk===1?'Currency strength vs. USD':symbol+' · '+names[symbol],periods,headline+chart(lines,labels,format)+footer);
    return {html,lines,labels,format};
  }

  function render() {
    for (const tab of dialog.querySelectorAll('[data-desk]')) tab.setAttribute('aria-pressed',Number(tab.dataset.desk)===desk);
    date.value = index;
    get('[data-step="-1"]').disabled = index===first;
    get('[data-step="1"]').disabled = index===end;
    get('.fd-replay').hidden = desk===3;
    if (desk===3) {
      const [title,file,detail,plan='pro'] = captures[selectedShot];
      body.innerHTML = `<div class="fd-gallery"><div>${choose('shot',captures.map(row=>row[0]),selectedShot)}
        <span>Product screenshots · Dec 2026</span></div>
        <a href="/assets/img/previews/terminal-${file}.png" target="_blank" rel="noopener"><img alt="${title} desk · Open full image" src="/assets/img/previews/terminal-${file}.png"></a>
        <aside class="fd-detail"><div><strong>${title}</strong><p>${detail}</p></div>
        <button data-offer="${plan}">View ${plan==='plus'?'Plus':'Professional'} →</button></aside></div>`;
      return;
    }
    const plot = graph();
    const old = [...body.querySelectorAll('.fd-scroll')].map(n=>n.scrollTop);
    body.innerHTML = `<div class="fd-grid">${watchlist()}${briefing()}${plot.html}${heat()}
      ${section('hours','World clock','<small>Current time</small>','<div class="fd-zones"></div>')}
      ${calendar()}${breadth()}</div>`;
    bindChart(get('.fd-plot'),plot.lines,plot.labels,plot.format);
    filterNews();
    [...body.querySelectorAll('.fd-scroll')].forEach((n,i)=>{n.scrollTop=old[i]||0;});
    clock();
  }
  function selectSymbol(s) {
    if (!symbols.includes(s)) return;
    symbol = s;
    if (desk!==2) desk = 0;
    search.value = '';
    results.hidden = true;
    render();
    get('.fd-plot').focus({preventScroll:true});
    dialog.scrollTop = 0;
    body.scrollTop = 0;
  }
  search.oninput = search.onfocus = () => {
    const key = search.value.toLowerCase().replace(/[/ ]/g,'');
    const hits = symbols.filter(s=>(s+names[s]).toLowerCase().replace(/[/ ]/g,'').includes(key));
    results.innerHTML = hits.map(s=>`<button data-symbol="${s}">${s} <span>${names[s]}</span></button>`).join('') || '<span>No markets found</span>';
    results.hidden = false;
  };
  // Safari can blur the input before a search result receives its click.
  results.onmousedown = e => e.preventDefault();
  dialog.addEventListener('focusout',e=>{
    if (!get('.fd-search').contains(e.relatedTarget)) results.hidden = true;
  });
  dialog.addEventListener('keydown',e=>{
    if (results.hidden) return;
    if (e.key==='Escape') { e.preventDefault(); results.hidden=true; }
    if (e.target===search && e.key==='Enter') { e.preventDefault(); results.querySelector('button')?.click(); }
    if (e.target===search && e.key==='ArrowDown') {e.preventDefault();results.querySelector('button')?.focus();}
  });
  date.onchange = () => { index = Number(date.value);render(); };
  if (actions.guest) {
    const signup = document.createElement('a');
    signup.href = '/auth/signup?returnTo=%2Fterminal';
    signup.textContent = 'Create free account';
    signup.onclick = actions.signup;
    get('.fd-source').append(signup);
  }
  dialog.onclick = event => {
    const button = event.target.closest('button');
    if (!event.target.closest('.fd-search')) results.hidden = true;
    if (!button) return;
    const d = button.dataset;
    if ('exit' in d) return dialog.close();
    if ('upgrade' in d) return actions.plans();
    if (d.offer) return actions.plans(d.offer);
    if (d.session) {index = Number(d.session);desk=0;}
    if (d.symbol) return selectSymbol(d.symbol);
    if (d.wire) {wire = d.wire; get('.fd-wire .fd-scroll').scrollTop = 0;}
    if (d.desk) {desk = Number(d.desk); body.scrollTop = 0;}
    if (d.shot) selectedShot = Number(d.shot);
    if (d.step) index = Math.max(first,Math.min(end,index+Number(d.step)));
    if (d.pin) {if (pins.has(d.pin)) pins.delete(d.pin); else pins.add(d.pin);}
    if (d.period) period = Number(d.period);
    if (d.average) average = Number(d.average);
    if (d.sort) sort = d.sort;
    if (d.filter) filter = d.filter;
    if (d.fx) {
      if (!active.has(d.fx)) active.add(d.fx);
      else if (active.size>1) active.delete(d.fx);
    }
    const key = Object.keys(d)[0];
    render();
    if (!button.isConnected) {
      const next = get('[data-'+key+'="'+d[key]+'"]');
      next?.focus({preventScroll:true});
      if (d.pin || d.filter) next?.closest('.fd-card')?.querySelector('.fd-scroll').scrollTo(0,0);
    }
    if (d.sort) get('.fd-watch .fd-scroll').scrollTop = 0;
  };
  return {
    show(s) {
      if (s) selectSymbol(s); else render();
      clearInterval(interval);
      interval = setInterval(clock,1000);
      get('[data-desk="'+desk+'"]').focus({preventScroll:true});
    },
    pause() {clearInterval(interval);results.hidden=true;}
  };
}
