// Tool videos on the plans page. Pointing at a card previews it without sound.
// Selecting it opens the full video, with sound, in a player.
(()=>{
  const clips=document.querySelectorAll('.fxm-clip');
  if(!clips.length||typeof HTMLDialogElement==='undefined')return;
  const reduced=matchMedia('(prefers-reduced-motion:reduce)'),hover=matchMedia('(hover:hover)'),small=matchMedia('(max-width:680px)');
  const player=document.createElement('dialog');
  player.className='fxm-player';
  player.setAttribute('aria-labelledby','fxmPlayerTitle');
  player.innerHTML='<header><span id="fxmPlayerTitle"></span><button type="button">Close</button></header><video controls playsinline preload="none" width="1280" height="720"></video>';
  document.body.append(player);
  const film=player.querySelector('video'),title=player.querySelector('span');
  player.querySelector('button').addEventListener('click',()=>player.close());
  player.addEventListener('click',event=>{if(event.target===player)player.close();});
  player.addEventListener('close',()=>{film.pause();film.removeAttribute('src');film.load();});
  // One narrator at a time: the free tools video stops the tour above it.
  const tools=document.querySelector('.fxm-film video');
  tools?.addEventListener('play',()=>{const tour=document.querySelector('video[data-tour]');if(tour&&!tour.muted)tour.pause();});
  for(const clip of clips){
    const preview=clip.querySelector('video');
    const stop=()=>{preview.pause();clip.classList.remove('playing');};
    clip.addEventListener('pointerenter',()=>{
      if(!hover.matches||reduced.matches)return;
      preview.play().then(()=>clip.classList.add('playing')).catch(()=>{});
    });
    clip.addEventListener('pointerleave',stop);
    clip.addEventListener('click',()=>{
      stop();
      const file='/assets/media/tools/'+clip.dataset.clip;
      title.textContent=clip.parentElement.querySelector('b').textContent.replace(/\s*↗\uFE0E?$/,'');
      film.poster=file+'.webp';
      film.src=file+(small.matches?'-720.mp4':'.mp4');
      const tour=document.querySelector('video[data-tour]');
      if(tour&&!tour.muted)tour.pause();
      player.showModal();
      film.play().catch(()=>{});
    });
  }
})();
