// Terminal tour on the plans page. Same behavior as the Terminal access screen:
// a silent loop, and "Tap for sound" plays it once from the beginning.
(()=>{
  const film=document.querySelector('video[data-tour]');
  if(!film)return;
  const box=film.parentElement,play=box.querySelector('[data-film=play]'),sound=box.querySelector('[data-film=sound]');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  let stopped=false;
  const label=()=>{
    play.firstElementChild.textContent=film.paused?'▶\uFE0E':'❚❚';
    play.setAttribute('aria-label',film.paused?'Play video':'Pause video');
    sound.textContent=film.muted?'Tap for sound':'Mute';
  };
  const start=()=>film.play().catch(label);
  const toggle=()=>{
    stopped=!film.paused;
    if(stopped)film.pause();else start();
  };
  film.muted=true;
  play.addEventListener('click',toggle);
  film.addEventListener('click',toggle);
  sound.addEventListener('click',()=>{
    film.muted=!film.muted;
    film.loop=film.muted;
    if(!film.muted){stopped=false;film.currentTime=0;start();}
  });
  film.addEventListener('ended',()=>{film.muted=film.loop=true;start();});
  for(const event of ['play','pause','volumechange'])film.addEventListener(event,label);
  // Play the silent loop only while it is on screen.
  new IntersectionObserver(([entry])=>{
    if(!entry.isIntersecting){if(film.muted)film.pause();}
    else if(!stopped&&!reduced.matches&&film.paused)start();
  },{threshold:.25}).observe(film);
})();
