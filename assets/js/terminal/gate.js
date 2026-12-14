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

// Only a dated screenshot is public. Never request the protected desk for a preview.
function showPreview(host){
  host.innerHTML='<div class="ftg-caption">Terminal Markets <span>Snapshot · 14 Dec 2026</span></div>'+
    '<picture><source media="(max-width:680px)"><img alt="FYNX Markets desk with an SPY daily candlestick chart"></picture>';
  const sync=()=>{
    const theme=root.dataset.theme==='light'?'light':'dark';
    const base='/assets/img/previews/markets-1214-'+theme;
    host.querySelector('source').srcset=base+'-mobile.png';
    host.querySelector('img').src=base+'.png';
  };
  sync();
  new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-theme']});
}
