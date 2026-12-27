/* Route authentication through the same themed forms and verified session as
   News and Pro. Published Terminal code is delivered only after validation. */
import {auth} from '/auth/firebase.js?v=20261214-terminal-2';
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
    playPreview(preview);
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

// The cover film shows the Professional plan. It starts muted, because browsers
// block autoplay with sound; the captions are part of the picture.
function showPreview(host){
  const media='/assets/media/fynx-terminal-tour';
  host.innerHTML='<div class="ftg-caption">See it in action <a href="/resources/terminal-screenshots/" target="_blank" rel="noopener">Screenshots ↗</a></div>'+
    '<div class="ftg-film">'+
      '<video muted loop playsinline preload="metadata" width="1280" height="720" poster="'+media+'.webp" aria-label="One-minute tour of FYNX Terminal on the Professional plan, with captions">'+
        '<source src="'+media+'-720.mp4" type="video/mp4" media="(max-width:680px)">'+
        '<source src="'+media+'.mp4" type="video/mp4"></video>'+
      '<div class="ftg-controls"><button type="button" data-film="play" aria-label="Play video"><span aria-hidden="true">▶\uFE0E</span></button><button type="button" data-film="sound"><span>Tap for sound</span></button></div>'+
    '</div>';
  const film=host.querySelector('video'),play=host.querySelector('[data-film=play]'),sound=host.querySelector('[data-film=sound]');
  film.muted=true;
  const label=()=>{
    play.firstChild.textContent=film.paused?'▶\uFE0E':'❚❚';
    play.setAttribute('aria-label',film.paused?'Play video':'Pause video');
    sound.firstChild.textContent=film.muted?'Tap for sound':'Mute';
  };
  const start=()=>film.play().catch(label);
  const toggle=()=>{
    if(film.paused){film.dataset.stopped='';start();}
    else{film.dataset.stopped='yes';film.pause();}
  };
  play.addEventListener('click',toggle);
  film.addEventListener('click',toggle);
  sound.addEventListener('click',()=>{
    film.muted=!film.muted;
    // With sound, play the tour once from the beginning, then return to the silent loop.
    film.loop=film.muted;
    if(!film.muted){film.dataset.stopped='';film.currentTime=0;start();}
  });
  film.addEventListener('ended',()=>{film.muted=film.loop=true;start();});
  for(const event of ['play','pause','volumechange'])film.addEventListener(event,label);
}
function playPreview(host){
  const film=host.querySelector('video');
  if(!film||film.dataset.stopped==='yes'||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  film.play().catch(()=>{});
}
