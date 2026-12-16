/* The same podcast directory, cache and single player used by Watch & listen. */
(() => {
  'use strict';
  const main = document.querySelector('.audio-library');
  const rows = main.querySelector('[data-episodes]'), show = main.querySelector('select');
  const length = main.querySelector('[data-length]');
  const search = main.querySelector('input'), more = main.querySelector('[data-more]');
  const status = main.querySelector('[role=status]'), retry = main.querySelector('[data-retry]');
  const date = new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'});
  let episodes = [], limit = 9, saved = false, loading = false;
  function el(tag, text, cls='') {
    const n = document.createElement(tag); n.className = cls; n.textContent = text; return n;
  }
  function card({series,episode}, index) {
    const article = el('article','','audio-episode');
    const cover = el('div',series.show.slice(0,1),'audio-cover'); cover.setAttribute('aria-hidden','true');
    if (series.artwork) {
      const img = new Image(144,144); img.alt = ''; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
      img.loading = index < 2 ? 'eager' : 'lazy';
      if (!index) img.fetchPriority = 'high';
      img.onerror = () => img.remove(); img.src = series.artwork; cover.append(img);
    }
    const details = el('div','','audio-copy');
    const source = el('div',series.show,'audio-source');
    const time = el('time',date.format(new Date(episode.publishedAt))); time.dateTime = episode.publishedAt;
    const meta = el('p',series.publisher+' · ','audio-meta'); meta.append(time);
    details.append(source,el('h2',episode.title),meta);
    const play = el('button','Play','audio-play'); play.type = 'button';
    play.dataset.ftvPlay = 'podcasts:'+series.id; play.dataset.episode = episode.id;
    play.setAttribute('aria-label','Play '+episode.title);
    if (episode.duration>0) play.append(el('span',Math.floor(episode.duration/60)+':'+String(episode.duration%60).padStart(2,'0')));
    article.append(cover,details,play);
    if (episode.description) {
      const notes = el('details','');
      notes.append(el('summary','Episode summary'),el('p',episode.description));article.append(notes);
    }
    return article;
  }
  // Accept unaccented searches for Latin-script titles without removing
  // marks from other scripts or changing the original display text.
  const searchKey = text => text.toLowerCase().normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC');
  const knownRuntime = seconds => Number.isFinite(seconds) && seconds > 0;
  function matchesLength(seconds, filter) {
    if (!filter) return true;
    if (!knownRuntime(seconds)) return false;
    return filter==='short' ? seconds<=900 : filter==='medium' ? seconds>900 && seconds<=1800 : filter==='long' && seconds>1800;
  }
  function draw(append=false) {
    const query = searchKey(search.value.trim());
    const lengthFilter = length?.value;
    const hits = episodes.filter(({series,episode,key})=>(!show.value || series.id===show.value) &&
      key.includes(query) && matchesLength(episode.duration,lengthFilter));
    if (!append) rows.replaceChildren();
    const start = rows.children.length;
    hits.slice(start,limit).forEach((entry,i)=>rows.append(card(entry,start+i)));
    status.textContent = (saved?'Saved library · ':'') + (hits.length ? Math.min(limit,hits.length)+' of '+hits.length+' episodes' : 'No matches. Try another show, length, or search.');
    more.hidden = hits.length<=limit;
    if (append) rows.children[start]?.querySelector('button')?.focus({preventScroll:true});
  }
  function update(data) {
    const selected = show.value;
    show.length = 1;
    episodes = [];
    const seen = new Set();
    for (const series of data.items) {
      show.add(new Option(series.show,series.id));
      for (const episode of series.episodes) if (!seen.has(episode.audio)) {
        seen.add(episode.audio);
        const key = searchKey([series.show,series.publisher,episode.title,episode.description].join(' '));
        episodes.push({series,episode,key});
      }
    }
    if ([...show.options].some(o=>o.value===selected)) show.value = selected;
    episodes.sort((a,b)=>Date.parse(b.episode.publishedAt)-Date.parse(a.episode.publishedAt));
    show.disabled = search.disabled = false;
    if (length) {
      length.disabled = !episodes.some(({episode})=>knownRuntime(episode.duration));
      if (length.disabled) length.value = '';
    }
    draw();
  }
  async function load(fromRetry=false) {
    if (loading) return;
    loading = true;
    if (fromRetry) retry.setAttribute('aria-disabled','true');
    else retry.hidden = true;
    try {
      const directory = window.FynxTV;
      const existing = directory?.cached('podcasts');
      if (existing) { saved=true; update(existing); }
      else status.textContent='Loading episodes…';
      let data;
      try { data = await directory?.load('podcasts'); } catch (_) { data = null; }
      if (!data) {
        status.textContent='Podcasts are unavailable. Try again or visit Video.';
        retry.hidden=false;
      } else {
        saved = directory.isSaved('podcasts');
        if (existing !== data) update(data);
        else if (!saved) status.textContent=status.textContent.replace(/^Saved library · /,'');
        // Hide Retry only after moving its keyboard focus to the now-available search.
        if (!saved && document.activeElement===retry) search.focus();
        retry.hidden=!saved;
      }
    } finally {
      loading = false;
      retry.removeAttribute('aria-disabled');
    }
  }
  const refilter = () => {limit=9;draw();};
  search.oninput = show.onchange = refilter;
  if (length) length.onchange = refilter;
  more.onclick = () => {limit+=9;draw(true);};
  retry.onclick = () => load(true);
  load();
})();
