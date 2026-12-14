/* Route authentication through the same themed forms and verified session as
   News and Pro. Published Terminal code is delivered only after validation. */
import {auth} from '/auth/firebase.js?v=20261206-clean-urls-1';
import {signOut} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
window.FynxTerminalSignOut=()=>signOut(auth);
const root=document.documentElement;
let active='',revision=0,started=false;
const checking=()=>root.classList.add('ftg-checking');
const reveal=()=>root.classList.remove('ftg-checking','ftg-locked');
async function boot(){
  const P=window.FYNXPlan,M=window.FynxMembership;
  const screen=document.createElement('main');
  screen.className='ftg-access ftg-cover';
  const header=document.createElement('header');
  header.innerHTML='<a class="ftg-brand" href="/home"><img src="/apple-touch-icon.png" width="28" height="28" alt=""><b>FYNX</b> Terminal</a><a href="/pro#plans">Compare plans <span aria-hidden="true">→</span></a>';
  const preview=document.createElement('div'),panel=document.createElement('div');
  preview.className='ftg-preview';
  panel.className='ftg-panel';
  screen.append(header,preview,panel);
  function locked(state,error){
    if(!preview.childNodes.length)showPreview(preview);
    M.wall(panel,state,true,error);
    root.classList.remove('ftg-checking');
    root.classList.add('ftg-locked');
    document.body.append(screen);
  }
  async function update(state){
    // A new account must start with a fresh app, including when returning via Back.
    const level=state.verified&&state.access?.terminal;
    const signature=JSON.stringify([state.uid,state.checking,state.verified,level,state.verificationRequired]);
    if(signature===active)return;
    active=signature;
    const job=++revision;
    checking();screen.remove();
    if(started){location.reload();return;}
    if(state.checking)return;
    if(!state.signedIn||!level||!['markets','full'].includes(level))return locked(state,false);
    try{
      const full=level==='full',url=document.body.dataset[level];
      if(!url){if(full){started=true;reveal();return;}throw Error('Packaged release required');}
      const response=await fetch(url);
      if(!response.ok)throw Error('Release unavailable');
      const payload=await M.open(full?'terminal':'markets',await response.json(),state.uid);
      if(job!==revision||auth.currentUser?.uid!==state.uid)return;
      started=true;
      if(full){
        const bundle=JSON.parse(payload);
        document.body.insertAdjacentHTML('beforeend',bundle.shell);
        reveal();
        // Classic plugins register in order and the application consumes them last.
        for(const code of bundle.code){
          const script=document.createElement('script');script.textContent=code;document.body.append(script);script.remove();
        }
        import('/assets/js/terminal/notify-bridge.js?v=20261210-account-home-trader-1').catch(()=>{});
        import('/assets/js/terminal/journal.js?v=20261210-trader-1').catch(()=>{});
      }else{
        const script=document.createElement('script');script.textContent=payload;document.body.append(script);script.remove();
        window.FynxMarketsDesk(state.uid);
      }
      reveal();
    }catch{if(job===revision)locked(state,true);}
  }
  P.onChange(update);
  const s=await P.ready();
  if(!active)update(s);
  const recheck=()=>{if(started&&!document.hidden)P.refresh().catch(()=>locked(null,true));};
  setInterval(recheck,300000);
  document.addEventListener('visibilitychange',recheck);
  window.addEventListener('pagehide',checking);
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
}
if(document.readyState==='loading'||!window.FynxMembership)document.addEventListener('DOMContentLoaded',boot,{once:true});
else boot();

// Render a read-only market snapshot. The chart and performance bars use different
// intervals, each identified in its own heading.
async function showPreview(host){
  const make=(tag,content,cls)=>{
    const n=document.createElement(tag);n.textContent=content||'';if(cls)n.className=cls;return n;
  };
  const svg=(name,attrs)=>{
    const n=document.createElementNS('http://www.w3.org/2000/svg',name);
    for(const [key,value] of Object.entries(attrs))n.setAttribute(key,value);
    return n;
  };
  const price=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:n<2?5:2});
  const percent=n=>(n>0?'+':'')+n.toFixed(2)+'%';
  const change=(values,i)=>(values.at(-1)/values.at(-1-i)-1)*100;
  const tone=n=>n<0?'ftg-down':'ftg-up';
  const caption=make('div','Historical preview','ftg-caption');
  host.replaceChildren(caption);
  try{
    const response=await fetch('/assets/data/terminal-preview.json',{credentials:'omit'});
    if(!response.ok)throw Error();
    const series=await response.json(),lead=series[0];
    const board=make('div',null,'ftg-board');
    const list=make('div',null,'ftg-list'),chart=make('div',null,'ftg-chart'),moves=make('div',null,'ftg-list ftg-moves');
    const title=make('div',null,'ftg-chart-title');
    title.append(make('b','BTC / USD'),make('span','1D'),make('strong','$'+price(lead.closes.at(-1))),make('span',percent(change(lead.closes,1)),tone(change(lead.closes,1))));
    const graph=svg('svg',{viewBox:'0 0 900 184',preserveAspectRatio:'none','aria-hidden':true});
    const low=Math.min(...lead.candles.map(r=>r[2])),high=Math.max(...lead.candles.map(r=>r[1]));
    const y=n=>174-164*(n-low)/(high-low||1);
    lead.candles.forEach(([o,h,l,c],i)=>{
      const x=(i+.5)*900/lead.candles.length;
      const group=svg('g',{class:tone(c-o)});
      group.append(svg('path',{d:'M'+x+' '+y(h)+'V'+y(l),stroke:'currentColor','stroke-width':1.4}),
        svg('rect',{x:x-3,y:Math.min(y(o),y(c)),width:6,height:Math.max(1.5,Math.abs(y(o)-y(c))),fill:'currentColor'}));
      graph.append(group);
    });
    chart.append(title,graph);
    list.append(make('b','Watchlist  /  1 day'));moves.append(make('b','Performance  /  20 sessions'));
    const scale=Math.max(1,...series.map(s=>Math.abs(change(s.closes,20))));
    for(const {symbol,closes,date} of series){
      const row=make('div'),day=change(closes,1),swing=change(closes,20);
      row.title=date;
      row.append(make('b',symbol),make('span',price(closes.at(-1))),make('span',percent(day),tone(day)));
      list.append(row);
      const perf=make('div'),bar=make('i',null,tone(swing));
      bar.style.setProperty('--extent',Math.abs(swing)*50/scale+'%');
      perf.title=date;
      perf.append(make('b',symbol),bar,make('span',percent(swing),tone(swing)));
      moves.append(perf);
    }
    board.append(list,chart,moves);
    const dates=[...new Set(series.map(s=>s.date))].sort();
    const stamp=make('span',dates.join(' – '));
    stamp.title='Historical data · '+[...new Set(series.map(s=>s.source))].join(' · ');
    stamp.setAttribute('aria-label',stamp.textContent+' · '+stamp.title);
    caption.append(stamp);
    host.append(board);
  }catch{
    caption.textContent='Professional  /  Strategy testing preview';
    host.classList.add('ftg-fallback');
  }
}
