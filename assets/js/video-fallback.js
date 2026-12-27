// If one of our own videos cannot stream, download the whole file and play that copy instead,
// so the viewer still gets the video.
(()=>{
  if(window.FynxVideoFallback)return;
  const own=url=>{try{const u=new URL(url,location.href);return u.origin===location.origin&&u.pathname.startsWith('/assets/media/')?u.href:'';}catch{return '';}};
  const state=new WeakMap();
  const say=(video,name)=>video.dispatchEvent(new CustomEvent('fynx-video-'+name));
  async function whole(video,url){
    const before=state.get(video);
    if(before?.url===url)return false;
    if(before?.blob)URL.revokeObjectURL(before.blob);
    const mine={url},asked=video.getAttribute('src'),wanted=!video.paused||video.autoplay;
    state.set(video,mine);
    say(video,'loading');
    try{
      const response=await fetch(url,{credentials:'omit'});
      if(!response.ok)throw Error('Video '+response.status);
      const data=await response.arrayBuffer();
      // Another video was chosen while this one was downloading.
      if(state.get(video)!==mine||video.getAttribute('src')!==asked)return true;
      mine.blob=URL.createObjectURL(new Blob([data],{type:'video/mp4'}));
      video.src=mine.blob;
      video.load();
      say(video,'ready');
      if(wanted)video.play().catch(()=>{});
    }catch{
      if(state.get(video)===mine&&video.getAttribute('src')===asked)video.dispatchEvent(new Event('error'));
    }
    return true;
  }
  document.addEventListener('error',event=>{
    const node=event.target;
    if(!event.isTrusted)return;
    if(node instanceof HTMLVideoElement){
      const url=own(node.getAttribute('src')||'');
      if(!url||state.get(node)?.url===url)return;
      event.stopImmediatePropagation();
      whole(node,url);
    }else if(node instanceof HTMLSourceElement&&node.parentElement instanceof HTMLVideoElement){
      const video=node.parentElement,url=own(node.src);
      if(url&&!video.hasAttribute('src'))setTimeout(()=>{if(video.networkState===HTMLMediaElement.NETWORK_NO_SOURCE)whole(video,url);});
    }
  },true);
  window.FynxVideoFallback={whole,forget:video=>{const s=state.get(video);if(s?.blob)URL.revokeObjectURL(s.blob);state.delete(video);}};
})();
