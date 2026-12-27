/* Route authentication through the same themed forms and verified session as
   News and Pro. Published Terminal code is delivered only after validation. */
import '/assets/js/video-fallback.js?v=20261226-video-1';
import {createCover} from '/assets/js/terminal-cover.js?v=20261227-cert-2';
// Keep the public demo available if the authentication CDN is unavailable.
const account = () => import('/auth/firebase.js?v=20261214-terminal-2');
window.FynxTerminalSignOut=async()=>{
  const [{auth},{signOut}]=await Promise.all([account(),import('https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js')]);
  return signOut(auth);
};
const root=document.documentElement;
let active='',revision=0,started=false;
const checking=()=>root.classList.add('ftg-checking');
const reveal=()=>root.classList.remove('ftg-checking','ftg-locked');
async function boot(){
  const P=window.FYNXPlan,M=window.FynxMembership;
  let cover;
  function locked(state,error){
    cover?.destroy();
    cover=createCover(state,error,M);
    root.classList.remove('ftg-checking');
    root.classList.add('ftg-locked');
    cover.show();
  }
  async function update(state){
    // A new account must start with a fresh app, including when returning via Back.
    const level=state.verified&&state.access?.terminal;
    // A late signed-out result should leave an in-progress public demo intact.
    const signature=!state.signedIn&&!state.checking?'guest':JSON.stringify([state.uid,state.checking,state.verified,level,state.verificationRequired]);
    if(signature===active)return;
    active=signature;
    const job=++revision;
    checking();cover?.destroy();cover=null;
    if(started){location.reload();return;}
    if(state.checking)return;
    if(!state.signedIn||!level||!['markets','full'].includes(level))return locked(state,false);
    try{
      const full=level==='full',url=document.body.dataset[level];
      if(!url){if(full){started=true;reveal();return;}throw Error('Packaged release required');}
      const response=await fetch(url);
      if(!response.ok)throw Error('Release unavailable');
      const [{auth},encrypted]=await Promise.all([account(),response.json()]);
      if(job!==revision||auth.currentUser?.uid!==state.uid)return;
      const payload=await M.open(full?'terminal':'markets',encrypted,state.uid);
      if(job!==revision||auth.currentUser?.uid!==state.uid)return;
      started=true;
      window.FynxTerminalUser=auth.currentUser.displayName||''; // first name on the start-up screen
      const bundle=JSON.parse(payload);
      document.body.insertAdjacentHTML('beforeend',bundle.shell);
      document.body.classList.toggle('fx-plus',!full);
      reveal();
      // Classic plugins register in order and the application consumes them last.
      for(const code of bundle.code){
        const script=document.createElement('script');script.textContent=code;document.body.append(script);script.remove();
      }
      if(full){
        import('/assets/js/terminal/notify-bridge.js?v=20261210-account-home-trader-1').catch(()=>{});
        import('/assets/js/terminal/journal.js?v=20261210-trader-1').catch(()=>{});
      }else window.FynxMarketsDesk(state.uid);
    }catch{if(job===revision)locked(state,true);}
  }
  P.onChange(update);
  // A stalled external sign-in SDK must not block the public page. Only the
  // normal membership callback can replace it with a verified workspace.
  const fallback=setTimeout(()=>{if(!active)update({signedIn:false});},1800);
  const s=await P.ready();
  clearTimeout(fallback);
  if(!active||active==='guest')update(s);
  const recheck=()=>{if(started&&!document.hidden)P.refresh().catch(()=>locked(null,true));};
  setInterval(recheck,300000);
  document.addEventListener('visibilitychange',recheck);
  window.addEventListener('pagehide',checking);
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
}
if(document.readyState==='loading'||!window.FynxMembership)document.addEventListener('DOMContentLoaded',boot,{once:true});
else boot();
