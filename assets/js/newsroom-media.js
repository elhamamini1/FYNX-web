/* Section-context images, upgraded to the publisher's own story photo when one is published.
 * Context photographs load first (and stay as the fallback); createFigure(section, {story}) then asks
 * the FYNX preview service for the share image each publisher attaches to that story.
 * Per-file authorship and license verified using Commons imageinfo/extmetadata.
 * The corresponding 960px Commons thumbnails are served unchanged from assets/img/context.
 */
(function (root) {
  'use strict';
  const sections = {
    markets: {
      context: true,
      subject: 'The New York Stock Exchange and Federal Hall at Broad and Wall Streets, New York',
      alt: 'The New York Stock Exchange and Federal Hall at the intersection of Broad Street and Wall Street',
      url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/92/New_York_Stock_Exchange_August_2017_02.jpg/960px-New_York_Stock_Exchange_August_2017_02.jpg',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:New_York_Stock_Exchange_August_2017_02.jpg',
      credit: 'Arild Vågen', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', width: 960, height: 641
    },
    finance: {
      context: true,
      subject: 'Canary Wharf viewed from Limehouse, London',
      alt: 'The Canary Wharf skyline across the River Thames from Limehouse, London',
      url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c5/Canary_Wharf_from_Limehouse_London_June_2016_HDR.jpg/960px-Canary_Wharf_from_Limehouse_London_June_2016_HDR.jpg',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Canary_Wharf_from_Limehouse_London_June_2016_HDR.jpg',
      credit: 'King of Hearts', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', width: 960, height: 540
    },
    economics: {
      context: true,
      subject: 'Container cranes at the Port of Oakland, California',
      alt: 'Three container cranes at the Port of Oakland in California',
      url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/38/Container_cranes_at_the_Port_of_Oakland.jpg/960px-Container_cranes_at_the_Port_of_Oakland.jpg',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Container_cranes_at_the_Port_of_Oakland.jpg',
      credit: 'Jim Heaphy (Cullen328)', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', width: 960, height: 634
    },
    technology: {
      context: true,
      subject: 'A 12-inch silicon wafer',
      alt: 'A circular 12-inch silicon wafer with a grid of semiconductor dies and colored reflections',
      url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/eb/12-inch_silicon_wafer.jpg/960px-12-inch_silicon_wafer.jpg',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:12-inch_silicon_wafer.jpg',
      credit: 'Peellden', license: 'CC BY-SA 3.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/', width: 960, height: 960
    },
    politics: {
      context: true,
      subject: 'The west front of the U.S. Capitol, Washington, D.C.',
      alt: 'The west front, dome and grounds of the United States Capitol in Washington, D.C.',
      url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a3/United_States_Capitol_west_front_edit2.jpg/960px-United_States_Capitol_west_front_edit2.jpg',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:United_States_Capitol_west_front_edit2.jpg',
      credit: 'Architect of the Capitol; derivative by O.J.', license: 'Public domain', licenseUrl: 'https://commons.wikimedia.org/wiki/File:United_States_Capitol_west_front_edit2.jpg#Licensing', width: 960, height: 497
    },
    industries: {
      context: true,
      subject: 'Industrial robots used for automatic packaging',
      alt: 'Industrial robotic arms operating on an automatic packaging line',
      url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9c/Robots_empaquetado_automatico.jpg/960px-Robots_empaquetado_automatico.jpg',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Robots_empaquetado_automatico.jpg',
      credit: 'Tecnowey', license: 'CC BY-SA 3.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/', width: 960, height: 661
    },
    energy: {
      context: true,
      subject: 'Power County Wind Farm in Idaho',
      alt: 'An aerial view of wind turbines across the Power County Wind Farm in Idaho',
      url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/54/Power_County_Wind_Farm_002.jpg/960px-Power_County_Wind_Farm_002.jpg',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Power_County_Wind_Farm_002.jpg',
      credit: 'ENERGY.GOV', license: 'Public domain', licenseUrl: 'https://commons.wikimedia.org/wiki/File:Power_County_Wind_Farm_002.jpg#Licensing', width: 960, height: 675
    },
    world: {
      context: true,
      subject: 'NASA’s Blue Marble composite of Earth’s Eastern Hemisphere',
      alt: 'A NASA Blue Marble composite rendering of Earth’s Eastern Hemisphere using satellite and other Earth-observation data',
      url: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4e/Blue_Marble_Eastern_Hemisphere.jpg/960px-Blue_Marble_Eastern_Hemisphere.jpg',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Blue_Marble_Eastern_Hemisphere.jpg',
      credit: 'NASA / Reto Stöckli, using NASA and NOAA data', license: 'Public domain', licenseUrl: 'https://commons.wikimedia.org/wiki/File:Blue_Marble_Eastern_Hemisphere.jpg#Licensing', width: 960, height: 960
    }
  };
  Object.values(sections).forEach(Object.freeze);
  Object.freeze(sections);
  function settings0(o) { return o || {}; }
  // image URL -> story URL it was first used for, so one photo never illustrates two different stories.
  const usedImages = new Map();
  const taken = (img, story) => usedImages.has(img) && usedImages.get(img) !== story;
  const canonical = item => !!item && Object.prototype.hasOwnProperty.call(item, 'imageUrl');
  // Only the shared backend selects canonical photos. Pending/broken images may
  // request that same selection, never an independent browser OG/stock lookup.
  const SHARED_PREVIEW='https://us-central1-fynx-c7a28.cloudfunctions.net/webMarketFeed';
  const imageFields=['imageUrl','imageWidth','imageHeight','imageOrigin','imageStatus','imageError','imageCheckedAt','imageKind','imageProvider','imageCredit','imagePhotographerURL','imageProviderURL'];
  const previewWork=new Map(),previewResults=new Map(),creditTargets=new WeakMap();
  let previewStarts=[],previewActive=0;const previewQueue=[];
  function validIllustration(item) {
    if(item?.imageKind!=='illustrative'||item.imageProvider!=='unsplash'||typeof item.imageCredit!=='string'||!item.imageCredit||item.imageCredit.length>180)return false;
    try {const photo=new URL(item.imageUrl),photographer=new URL(item.imagePhotographerURL),provider=new URL(item.imageProviderURL);return photo.protocol==='https:'&&photo.hostname==='images.unsplash.com'&&!!photo.searchParams.get('ixid')&&![photo,photographer,provider].some(u=>u.username||u.password||u.port)&&[photographer,provider].every(u=>u.protocol==='https:'&&u.hostname==='unsplash.com'&&u.searchParams.get('utm_source')&&u.searchParams.get('utm_medium')==='referral');}catch{return false;}
  }
  function fillCredit(caption,item) {
    caption.replaceChildren();caption.hidden=!validIllustration(item);if(caption.hidden)return;
    caption.append('Illustrative photography · ');
    for(const [label,url] of [['Photo by '+item.imageCredit,item.imagePhotographerURL],['Unsplash',item.imageProviderURL]]){const link=root.document.createElement('a');link.textContent=label;link.href=url;link.target='_blank';link.rel='noopener noreferrer';caption.append(link,' ');}
  }
  function attribution(item) {
    if(!canonical(item))return null;
    const caption=root.document.createElement('span');caption.className='newsroom-illustrative-credit';caption.style.cssText='font-size:10px;line-height:1.5;color:inherit;margin:4px 0 8px';
    fillCredit(caption,item);let targets=creditTargets.get(item);if(!targets){targets=new Set();creditTargets.set(item,targets);}targets.add(caption);return caption;
  }
  function applyPreview(item,result) {
    Object.assign(item,Object.fromEntries(imageFields.map(key=>[key,result[key]??null])));
    if(item.reader)Object.assign(item.reader,Object.fromEntries(imageFields.map(key=>[key,item[key]])));
    for(const caption of creditTargets.get(item)||[])fillCredit(caption,item);
    root.FYNXNewsReaderData?.remember?.([item]);
  }
  async function sharedPreview(item,failedURL) {
    const url=item.url||item.link,id=item.id||item.articleId;
    if(!/^[a-f0-9]{64}$/.test(id||'')||!safe(url)||typeof root.fetch!=='function')return null;
    const key=id+'|'+url+'|'+(failedURL||''),saved=previewResults.get(key),now=Date.now();
    if(saved&&now-saved.at<300000)return saved.value;
    if(previewWork.has(key))return previewWork.get(key);
    previewStarts=previewStarts.filter(at=>now-at<300000);if(previewStarts.length>=30)return null;previewStarts.push(now);
    const task=(async()=>{
      if(previewActive>=4)await new Promise(resolve=>previewQueue.push(resolve));else previewActive++;
      let timer;const controller=typeof root.AbortController==='function'?new root.AbortController():null;
      try {
        if(Date.now()-now>8000)return null;
        const query=new URLSearchParams({kind:'preview',id,url});if(failedURL)query.set('imageFailed',failedURL);
        const value=await Promise.race([root.fetch(SHARED_PREVIEW+'?'+query,{signal:controller?.signal,credentials:'omit',cache:'no-store'}).then(async response=>{if(!response.ok)return null;const text=await response.text();if(text.length>32000)return null;return JSON.parse(text);}),new Promise(resolve=>{timer=setTimeout(()=>{controller?.abort();resolve(null);},8000);})]);
        const dimension=x=>x===null||(Number.isSafeInteger(x)&&x>0&&x<=20000);
        if(!value||value.id!==id||value.url!==url||!(value.imageUrl===null||(typeof value.imageUrl==='string'&&safe(value.imageUrl)))||!dimension(value.imageWidth)||!dimension(value.imageHeight)||!Number.isFinite(Date.parse(value.imageCheckedAt))||Date.parse(value.imageCheckedAt)>Date.now()+300000||(value.imageKind==='illustrative'&&!validIllustration(value)))return null;
        previewResults.set(key,{at:Date.now(),value});while(previewResults.size>100)previewResults.delete(previewResults.keys().next().value);return value;
      }catch{return null;}finally{clearTimeout(timer);const next=previewQueue.shift();if(next)next();else previewActive--;}
    })().finally(()=>previewWork.delete(key));previewWork.set(key,task);return task;
  }
  // Hold offscreen work until the actual card approaches the viewport. A
  // shared observer avoids initiating a batch of repairs for every archive row.
  const waitingImages = new WeakMap();
  const nearby = root.IntersectionObserver && new root.IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) if (isIntersecting || !target.isConnected) {
      nearby.unobserve(target);
      if (target.isConnected) waitingImages.get(target)?.();
      waitingImages.delete(target);
    }
  },{rootMargin:'480px'});
  function scheduleImage(box, eager, load) {
    if (eager || !nearby) return load();
    waitingImages.set(box,load); nearby.observe(box);
  }
  function loadCanonical(item,settle,eager=false) {
    let finished=false;const finish=img=>{if(finished)return;finished=true;clearTimeout(deadline);settle(img);},deadline=setTimeout(()=>finish(null),18000);
    const load=async(repaired=false)=>{
      if(item.imageKind==='illustrative'&&!validIllustration(item)){finish(null);return;}
      let src=typeof item.imageUrl==='string'&&safe(item.imageUrl)?item.imageUrl:null;
      if(!src&&!repaired&&item.imageError==='resolution_pending'){
        const result=await sharedPreview(item);if(finished)return;if(result)applyPreview(item,result);src=typeof item.imageUrl==='string'&&safe(item.imageUrl)?item.imageUrl:null;repaired=true;
      }
      if(!src){finish(null);return;}
      const img=root.document.createElement('img');img.alt=item.imageKind==='illustrative'?'Illustrative photography for '+item.title:'';img.decoding='async';img.referrerPolicy='no-referrer';
      img.fetchPriority=eager?'high':'auto';
      if(item.imageWidth>0)img.width=item.imageWidth;if(item.imageHeight>0)img.height=item.imageHeight;
      img.onload=()=>finish(img.naturalWidth>0?img:null);
      img.onerror=async()=>{if(finished)return;if(repaired){finish(null);return;}const result=await sharedPreview(item,src);if(finished)return;if(!result||result.imageUrl===src){finish(null);return;}applyPreview(item,result);load(true);};img.src=src;
    };
    load().catch(()=>finish(null));
  }
  function canonicalFigure(item, options = {}) {
    const doc = root.document; if (!doc) return null;
    const figure = doc.createElement('figure');
    figure.className = 'newsroom-context-image' + (options.className ? ' ' + options.className : '');
    figure.dataset.imageContract = 'shared-v2';
    const card=cardImage(item,options.loading==='eager',options.section);
    card.classList.add('fx-cardimg-figure');
    figure.append(card);
    const credit=attribution(item);if(credit)figure.append(credit);
    return figure;
  }
  function get(section) { return Object.prototype.hasOwnProperty.call(sections, section) ? sections[section] : null; }
  function createFigure(section, options) {
    const first = Array.isArray(options?.story) ? options.story[0] : options?.story;
    if (canonical(first)) return canonicalFigure(first, {...options, section});
    const doc = root.document;
    const item = photosFor(section).length && contextPhoto(first || {title:section,desk:section}, section);
    if (!item || !doc) return null;
    // (contextPhoto returns null for desks and stories that must not carry a finance photograph.)
    const settings = options || {};
    const figure = doc.createElement('figure');
    figure.className = 'newsroom-context-image' + (settings.className ? ' ' + settings.className : '');
    frameStyle(doc);
    figure.dataset.contextImage = section; figure.dataset.contextSrc = item.url;
    const image = doc.createElement('img');
    const stories = (Array.isArray(settings.story) ? settings.story : settings.story ? [settings.story] : []).filter(Boolean).slice(0, 1);
    const pending = stories.length > 0 && typeof root.fetch === 'function';
    // Keep the attribution visible while the exact story photo is checked.
    image.dataset.contextPhoto = section;
    image.src = localPhoto(item);
    image.alt = item.alt || item.subject;
    image.width = item.width; image.height = item.height;
    image.loading = settings.loading === 'eager' ? 'eager' : 'lazy';
    image.decoding = 'async'; image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => { if (!figure.dataset.storyImage) figure.remove(); });
    const caption = doc.createElement('figcaption');
    const label = doc.createElement('strong'); label.textContent = 'Illustrative photo · ' + item.subject + '. ';
    const rights = doc.createElement('a');
    rights.href = '/data-sources#photo-'+localPhoto(item).split('/').pop().split('.')[0];
    rights.textContent = item.credit+' · '+item.license;
    caption.append(label, rights);
    figure.append(image, caption);
    if (pending) {
      figure.setAttribute('aria-busy', 'true');
      let settled = false;
      const settle = ok => {
        if (settled) return; settled = true; figure.dataset.photoSettled = ok ? 'story' : 'context';
        figure.removeAttribute('aria-busy');
      };
      scheduleImage(figure, settings.loading === 'eager', () => {
        upgrade(figure, image, caption, stories, settings, settle).catch(() => settle(false));
      });
    }
    return figure;
  }

  /* ---- Story photos: the publisher's share image for the actual headline ---- */
  const host = root.location?.hostname || '';
  const PREVIEW = /(^|\.)vercel\.app$/.test(host) ? '/fn/preview.js' : 'https://fynxfinanceworld.vercel.app/fn/preview.js';
  const CACHE_KEY = 'fynx_story_previews_v1', HIT_MS = 6 * 3600000, MISS_MS = 3600000;
  let cache = {};
  try { const raw = root.sessionStorage?.getItem(CACHE_KEY); if (raw && raw.length < 400000) cache = JSON.parse(raw) || {}; } catch { cache = {}; }
  const waiting = new Map(), inflight = new Set(); let timer = null;
  function safe(value) { try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.') ? u.href : null; } catch { return null; } }
  function persist() {
    try { const now = Date.now(), keep = Object.entries(cache).filter(([, v]) => v && now - v.at < HIT_MS).slice(-150); cache = Object.fromEntries(keep); root.sessionStorage?.setItem(CACHE_KEY, JSON.stringify(cache)); } catch {}
  }
  function fresh(url) { const v = cache[url]; return v && Date.now() - v.at < (v.image ? HIT_MS : MISS_MS) ? v : null; }
  // A hung fetch or JSON body must release the batch even on older WebViews.
  async function fetchPreviews(query) {
    const controller = typeof root.AbortController === 'function' ? new root.AbortController() : null;
    let deadline;
    try {
      return await Promise.race([
        new Promise(resolve => {
          deadline = setTimeout(() => {
            resolve(null);
            if (controller) controller.abort();
          }, 15000);
        }),
        (async () => {
          const response = await root.fetch(PREVIEW + '?' + query, {
            credentials: 'omit', referrerPolicy: 'no-referrer',
            ...(controller ? {signal: controller.signal} : {})
          });
          return response.ok ? response.json() : null;
        })()
      ]);
    } catch { return null; }
    finally { clearTimeout(deadline); }
  }
  function flush() {
    timer = null;
    const urls = [...waiting.keys()].filter(u => !inflight.has(u)); if (!urls.length) return;
    urls.forEach(u => inflight.add(u));
    for (let i = 0; i < urls.length; i += 8) {
      const batch = urls.slice(i, i + 8), query = new URLSearchParams(); batch.forEach(u => query.append('u', u));
      const done = data => batch.forEach(u => {
        const p = data?.previews?.[u];
        const image = p && typeof p === 'object' && !p.error ? safe(p.image) : null;
        // Missing entries, explicit provider errors and malformed images are transient.
        // Only a successful preview explicitly reporting no photo is a cacheable miss.
        const hit = image
          ? {image, site: String(p.site || '').slice(0, 80), url: safe(p.url) || u, alt: p.alt ? String(p.alt).slice(0, 300) : '', at: Date.now()}
          : p && typeof p === 'object' && !p.error && p.image === null ? {image: null, at: Date.now()} : null;
        if (hit) cache[u] = hit;
        inflight.delete(u); (waiting.get(u) || []).forEach(fn => fn(hit)); waiting.delete(u);
      });
      fetchPreviews(query).then(data => { if (data) done(data); else batch.forEach(u => { inflight.delete(u); (waiting.get(u) || []).forEach(fn => fn(null)); waiting.delete(u); }); persist(); });
    }
  }
  function lookup(url) {
    const known = fresh(url); if (known) return Promise.resolve(known);
    return new Promise(resolve => { if (!waiting.has(url)) waiting.set(url, []); waiting.get(url).push(resolve); if (!timer && !inflight.has(url)) timer = setTimeout(flush, 40); });
  }
  async function upgrade(figure, image, caption, stories, settings, settle = () => {}) {
    if (typeof root.fetch !== 'function') return settle(false);
    const candidates = stories.map(item => ({item, url: safe(item.url || item.link)})).filter(c => c.url);
    const found = await Promise.all(candidates.map(c => lookup(c.url)));
    const shown = new Set([...(root.document?.querySelectorAll('[data-story-image] img') || [])].map(img => img.src));
    const index = found.findIndex((p, i) => p && p.image && !shown.has(p.image) && !taken(p.image, candidates[i].url));
    if (index < 0) return settle(false);
    usedImages.set(found[index].image, candidates[index].url);
    const {item} = candidates[index], p = found[index], doc = root.document;
    const probe = new root.Image(); probe.referrerPolicy = 'no-referrer'; probe.decoding = 'async';
    probe.onload = () => {
      // Only replace the labeled context with a decoded photo for this story.
      if (figure.dataset.photoSettled === 'context') return;
      if (!figure.isConnected && !figure.parentNode) return settle(false);
      if (probe.naturalWidth < 200 || probe.naturalHeight < 110) return settle(false);
      probe.alt = p.alt || String(item.title || 'Story photo').slice(0, 300);
      probe.width = probe.naturalWidth; probe.height = probe.naturalHeight;
      const context = [...caption.childNodes];
      image.replaceWith(probe);
      figure.classList.add('newsroom-story-photo'); figure.dataset.storyImage = 'publisher';
      const label = doc.createElement('strong'); label.textContent = 'Story photo · ';
      const site = doc.createElement('span'); site.textContent = p.site || new URL(p.url).hostname.replace(/^www\./, '');
      caption.replaceChildren(label, site, doc.createTextNode(settings.captionTitle === false ? '' : ' — ' + String(item.title || '').slice(0, 160)));
      settle(true);
      probe.onerror = () => {
        probe.replaceWith(image);
        caption.replaceChildren(...context);
        figure.classList.remove('newsroom-story-photo');
        delete figure.dataset.storyImage;
        figure.dataset.photoSettled = 'context';
      };
    };
    probe.onerror = () => settle(false);
    probe.src = p.image;
  }
  function frameStyle(doc) {
    if (doc.getElementById('fynx-picture-frames')) return;
    const style = doc.createElement('style'); style.id = 'fynx-picture-frames';
    style.textContent = [
      '.fx-cardimg-tile{position:absolute;inset:0;display:flex;align-items:flex-end;background:#182820 center/cover no-repeat;overflow:hidden}',
      'html body .fx-thumb{position:relative;isolation:isolate}',
      'html body :is(.fx-cardimg,.fx-thumb)>img{display:block;width:100%!important;height:100%!important;max-height:none!important;object-fit:cover!important}',
      'html body .newsroom-context-image>img{display:block;width:100%!important;height:auto!important;max-height:none!important;aspect-ratio:16/9;object-fit:cover!important}',
    ].join('');
    doc.head.append(style);
  }
  function thumbStyle(doc) {
    frameStyle(doc);
    if (doc.getElementById('fynx-thumb-style')) return;
    const st = doc.createElement('style'); st.id = 'fynx-thumb-style';
    st.textContent = '.fx-thumb{float:right;flex:0 0 auto;width:112px;height:74px;margin:2px 0 8px 16px;border-radius:8px;overflow:hidden;position:relative;display:grid;place-items:center;background:linear-gradient(135deg,rgba(31,90,63,.14),rgba(31,90,63,.04));border:1px solid rgba(127,127,127,.18);font:800 12px/1 "IBM Plex Mono",ui-monospace,monospace;letter-spacing:.08em;color:#1f5a3f}'
      + '.fx-thumb img{width:100%;height:100%;object-fit:cover;display:block;animation:fx-thumb-in .35s ease}'
      + '.fx-thumb.fx-thumb-photo{background:#0d1210;border-color:transparent}'
      + '.fx-thumb-wait{color:transparent!important;background:linear-gradient(100deg,rgba(127,127,127,.10) 30%,rgba(127,127,127,.22) 50%,rgba(127,127,127,.10) 70%);background-size:300% 100%;animation:fynx-photo-wait 1.4s ease-in-out 5}'
      + '.nr-latest-story.has-thumb{grid-template-columns:42px minmax(0,1fr) auto}.nr-latest-story .fx-thumb{float:none;width:76px;height:52px;margin:0}'
      + '#homeSecondaryStories .fx-thumb{width:84px;height:58px}'
      + 'html[data-theme=dark] .fx-thumb,body.dark-mode .fx-thumb,.terminal-shell .fx-thumb{color:#7fd3a6}'
      + '@keyframes fynx-photo-wait{0%{background-position:100% 0}100%{background-position:0 0}}@keyframes fx-thumb-in{from{opacity:0}to{opacity:1}}'
      + '@media (max-width:600px){.fx-thumb{width:84px;height:58px;margin-left:12px}.nr-latest-story .fx-thumb{width:64px;height:46px}}'
      + '@media (prefers-reduced-motion:reduce){.fx-thumb-wait,.fx-thumb img{animation:none}}';
    doc.head.append(st);
  }
  // The same verified story-first policy applies to list rows and large cards.
  function thumb(item) {
    const doc = root.document, url = safe(item && (item.url || item.link)); if (!doc) return null;
    thumbStyle(doc);
    const box = doc.createElement('span'); box.className = 'fx-thumb fx-thumb-wait';
    const artwork = contextTile(doc, item);
    box.append(artwork);
    let done = false; const settle = img => {
      if (done) return; done = true; box.classList.remove('fx-thumb-wait');
      if (img) { box.classList.add('fx-thumb-photo'); box.replaceChildren(img); box.dataset.storyImage = 'publisher'; }
    };
    if (canonical(item)) box.dataset.imageContract = 'shared-v2';
    scheduleImage(box,false,()=> {
      // Stop the loading shimmer if the preview service never answers; the section artwork stays.
      if (typeof root.setTimeout === 'function') root.setTimeout(() => { if (!done) { box.classList.remove('fx-thumb-wait'); } }, 9000);
      if (canonical(item)) return loadCanonical(item,settle);
      loadLegacy(item, url, settle, 80, 45);
    });
    return box;
  }
  function loadLegacy(item, url, settle, minWidth, minHeight) {
    const doc = root.document;
    if (!url || typeof root.fetch !== 'function') return settle(null);
    lookup(url).then(p => {
      const src = p && safe(p.image); if (!src || taken(src, url)) return settle(null);
      const img = doc.createElement('img'); img.alt = ''; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        if (img.naturalWidth < minWidth || img.naturalHeight < minHeight || taken(src,url)) return settle(null);
        usedImages.set(src,url); settle(img);
      }; img.onerror = () => settle(null); img.src = src;
    }, () => settle(null));
  }

  /* ---- Card photos: a 16:9 image for headline cards ----
     Context is labeled and never saved as the story's own photo. */
  const TOPICS = [
    [/\b(oil|crude|opec|gas|lng|energy|power (grid|demand|supply|plant|generation)|electric(?:ity| grid| utility)|nuclear|solar|wind|pipeline|refiner)/i, 'Energy', ['#3a1f0c', '#9a5418']],
    [/\b(ai\b|a\.i\.|artificial intelligence|chips?\b|semiconductor|nvidia|software|tech|apple|microsoft|alphabet|google|amazon|meta|tesla|openai|anthropic|cyber|robot)/i, 'Technology', ['#1b1840', '#4a3d9e']],
    [/\b(fed|ecb|boe|boj|central bank|rates?|bonds?|yields?|treasur|banks?|lending|inflation|currency|dollar|yen|euro)\b/i, 'Finance', ['#12293f', '#2a5a86']],
    [/\b(gdp|economy|economic|jobs|unemployment|tariffs?|trade|exports?|imports?|growth|recession|wages)\b/i, 'Economy', ['#33290f', '#7a6122']],
    [/\b(election|trump|white house|president|prime minister|minister|senate|congress|parliament|government|policy|court|summit|sanctions?|diplomat)/i, 'Politics', ['#36141d', '#7c2d3e']],
    [/\b(war|military|strike|missile|conflict|troops|china|russia|ukraine|iran|israel|india|europe|africa|middle east)\b/i, 'World', ['#0c2a34', '#1f6f86']],
    [/\b(factory|manufactur|autos?|airline|retail|shipping|ports?|steel|mining|pharma|drug)/i, 'Industries', ['#262b30', '#55606b']]
  ];
  /* ---- Every story gets a picture ----
     When neither the shared feed nor the publisher supplies a photo, the story shows a licensed topic photograph
     (Wikimedia Commons, credited in the FYNX photo index) chosen by the headline's topic, never a letter tile. */
  const TOPIC_SECTION = {Energy:'energy', Technology:'technology', Finance:'finance', Economy:'economics', Politics:'politics', World:'world', Industries:'industries', Markets:'markets'};
  // More context photographs per topic so neighbouring stories rarely share one. Each file's author and license
  // were checked on its Commons file page (2026-12-04). Local copies use the corresponding 960px thumbnails.
  const commons = (file, o) => Object.freeze({context: true, url: 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(file) + '?width=960',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file.replace(/ /g, '_')), ...o});
  const EXTRA = Object.freeze({
    crypto: [
      commons('Bitcoins.jpg', {subject: 'Bitcoin tokens in front of a chart', credit: 'Jorge Franganillo', license: 'CC BY 2.0', licenseUrl: 'https://creativecommons.org/licenses/by/2.0/'})
    ],
    fed: [
      commons('Marriner S. Eccles Federal Reserve Board Building.jpg', {subject: 'The Federal Reserve Board building in Washington, D.C.', credit: 'AgnosticPreachersKid', license: 'CC BY-SA 3.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/'}),
      commons('The Entrance to the FOMC Board Room.jpg', {subject: 'Entrance to the FOMC Board Room', credit: 'Federal Reserve', license: 'Public domain (US)', licenseUrl: 'https://commons.wikimedia.org/wiki/Template:PD-USGov'})
    ],
    energy: [
      commons('Snowfall at night over Brofjorden and Preemraff oil refinery.jpg', {subject: 'Preemraff oil refinery at Brofjorden, Sweden, at night', alt: 'An oil refinery lit up at night during snowfall beside a fjord', credit: 'W.carter', license: 'CC0', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', width: 960, height: 540}),
      commons('Anacortes Refinery 31911.JPG', {subject: 'An oil refinery at Anacortes, Washington', alt: 'Storage tanks and towers of an oil refinery at Anacortes, Washington', credit: 'Walter Siegmund', license: 'CC BY-SA 3.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/', width: 960, height: 712})
    ],
    finance: [
      commons('Seat of the European Central Bank and Frankfurt Skyline at dawn 20150422 1.jpg', {subject: 'The European Central Bank and the Frankfurt skyline at dawn', alt: 'The European Central Bank tower and the Frankfurt skyline at dawn', credit: 'Daniel Vorndran (DXR)', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', width: 960, height: 504}),
      commons('Europäische Zentralbank - European Central Bank (19190136328).jpg', {subject: 'The European Central Bank headquarters in Frankfurt at dusk', alt: 'The European Central Bank headquarters in Frankfurt at dusk', credit: 'Kiefer. (Flickr)', license: 'CC BY-SA 2.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0/'}),
      commons('Canary Wharf from Rotherhithe October 2020.jpg', {subject: 'London’s Canary Wharf skyline from Rotherhithe', credit: 'Bex Walton', license: 'CC BY 2.0', licenseUrl: 'https://creativecommons.org/licenses/by/2.0/'})
    ],
    markets: [
      commons('Chicago Board of Trade traders cph.3d02368.jpg', {subject: 'Traders on the floor of the Chicago Board of Trade, 1949', alt: 'Traders working the floor of the Chicago Board of Trade in 1949', credit: 'Stanley Kubrick / Library of Congress', license: 'No known restrictions', licenseUrl: 'https://www.loc.gov/rr/print/res/rights.html', width: 960, height: 615}),
      commons('Wall Street Sign NYC.jpg', {subject: 'Wall Street sign in New York', credit: 'JSquish', license: 'CC BY-SA 3.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/'}),
      commons('NASDAQ stock market display.jpg', {subject: 'Nasdaq stock market display', credit: 'bfishadow', license: 'CC BY 2.0', licenseUrl: 'https://creativecommons.org/licenses/by/2.0/'}),
      commons('Stock-exchange-trading-floor.jpg', {subject: 'Stock exchange trading floor', credit: 'S.aderogba', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/'})
    ],
    economics: [
      commons('Container ships President Truman (IMO 8616283) and President Kennedy (IMO 8616295) at San Francisco.jpg', {subject: 'Container ships at San Francisco', alt: 'Two container ships loaded with containers in San Francisco Bay', credit: 'Public domain (Wikimedia Commons)', license: 'Public domain', licenseUrl: 'https://commons.wikimedia.org/wiki/File:Container_ships_President_Truman_(IMO_8616283)_and_President_Kennedy_(IMO_8616295)_at_San_Francisco.jpg#Licensing', width: 960, height: 620})
    ],
    industries: [
      commons('KUKA Industrial Robots IR.jpg', {subject: 'KUKA industrial robots assembling car bodies', alt: 'Orange industrial robots welding car bodies on an automotive line', credit: 'Mixabest', license: 'CC BY-SA 3.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/', width: 960, height: 638})
    ],
    technology: [
      commons('Amazon Echo Dot (RS03QR) - motherboard-0557.jpg', {subject: 'A smart-speaker circuit board', alt: 'Close-up of a printed circuit board with chips and components', credit: 'Raimond Spekking', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/'})
    ]
  });
  function photosFor(key) { return [sections[key], ...(Array.isArray(EXTRA[key]) ? EXTRA[key] : [])].filter(p => p && safe(p.url)); }
  function hashOf(text) { let h = 2166136261; for (const c of String(text || '')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  const localPaths = new Map();
  for (const key of new Set([...Object.keys(sections), ...Object.keys(EXTRA)])) {
    photosFor(key).forEach((photo,i) => localPaths.set(photo, '/assets/img/context/'+key+i+'.jpg'));
  }
  const localPhoto = photo => localPaths.get(photo);
  // Keep each story stable on rerenders, and rotate within the same subject
  // before repeating a photo on the next card.
  const assigned = new Map(), recentPhotos = [];
  // Choose from the licensed library by subject. A regional edition is not a subject.
  const related = {
    world:['economics','finance','industries','markets'],
    politics:['politics','economics','finance'], energy:['energy','industries'],
    crypto:['crypto','technology','markets'], industries:['industries','economics'],
    technology:['technology','industries'], economics:['economics','finance'],
    finance:['finance','markets'], markets:['markets','finance'], fed:['fed','finance']
  };
  // Finance and business photographs illustrate finance and business desks only. A sports, health, culture,
  // science, property or personal-finance story without its own verified photo gets a typographic section tile.
  const FINANCE_DESKS = new Set(['all','markets','finance','economics','industries','technology','artificial-intelligence','energy','automotive','business','businessweek','politics','world','united-states','breaking','live-coverage','opinion','analysis','macro','stocks','forex','commodities','crypto','fed']);
  function mayUseFinancePhoto(item, section) {
    const desk = [section, item?.desk, item?.category].find(k => typeof k === 'string' && k && k !== 'all') || '';
    const R = root.FynxRelevance;
    if (R) return R.mayUseFinancePhoto(item, desk || 'all');
    return !desk || FINANCE_DESKS.has(desk);
  }
  function contextPhoto(item, section, used, board) {
    const title=item?.title||'', id=item?.url||item?.link||item?.articleId||title;
    if (!mayUseFinancePhoto(item, section)) return null;
    if (!used && assigned.has(id)) return assigned.get(id);
    const topic=TOPIC_SECTION[topicOf(title).label];
    const desk=[section,item?.desk,item?.category].find(k=>photosFor(k).length);
    let key=topic && topic!=='world' && topic!=='markets' ? topic : desk||topic||'markets';
    if (/\b(bitcoin|btc|ethereum|crypto\w*|stablecoins?)\b/i.test(title)) key='crypto';
    else if (/\b(federal reserve|fed|fomc)\b/i.test(title)) key='fed';
    else if (/\b(airlines?|aircraft|airbus|boeing|automakers?|factories|manufacturing)\b/i.test(title)) key='industries';
    else if (/\b(equities|shares?|stocks?|nasdaq|s&p|dow jones)\b/i.test(title) && key!=='energy') key='markets';
    if (key==='politics' && !/\b(US|U\.S|Congress|Senate|Washington|Trump|White House)\b/i.test(title)) key='world';
    const pool=(related[key]||['markets']).flatMap(k=>{
      const list=photosFor(k), start=hashOf(id)%list.length;
      return list.slice(start).concat(list.slice(0,start));
    });
    if (key==='markets' && item?.edition && !['global','us'].includes(item.edition)) {
      // Use a neutral trading floor first, then other financial districts.
      const floor=photosFor('markets').filter(p=>p.subject==='Stock exchange trading floor');
      pool.splice(0,pool.length,...floor,...photosFor('finance'));
    }
    // A cached choice from another list can collide with a neighbor in this one.
    // Prefer the matching subject before widening to related illustrations.
    const previous=assigned.get(id);
    const available=used ? pool.filter(p=>!used.has(p)) : pool;
    const unused=board ? available.filter(p=>!board.has(p)) : [];
    const candidates=unused.length ? unused : available.length ? available : pool;
    if (candidates.includes(previous)) return previous;
    const primary = used && photosFor(key);
    const photo=(used && candidates.find(p=>primary.includes(p) && !recentPhotos.includes(p))) ||
      (used && candidates.find(p=>primary.includes(p))) ||
      candidates.find(p=>!recentPhotos.includes(p)) ||
      candidates.reduce((a,b)=>recentPhotos.indexOf(a)>recentPhotos.indexOf(b)?a:b);
    recentPhotos.unshift(photo);recentPhotos.length=Math.min(8,recentPhotos.length);
    if (assigned.size>=256) assigned.delete(assigned.keys().next().value);
    assigned.set(id,photo);
    return photo;
  }
  function contextTile(doc, item, section) {
    const photo = contextPhoto(item, section);
    if (!photo) {
      const desk = [section, item?.desk, item?.category].find(k => typeof k === 'string' && k && k !== 'all') || '';
      const tile = root.FynxRelevance?.sectionTile?.(doc, desk, item);
      if (tile) return tile;
      const plain = doc.createElement('span'); plain.className = 'fx-cardimg-tile'; plain.setAttribute('aria-hidden', 'true');
      return plain;
    }
    const tile = doc.createElement('span');
    tile.className = 'fx-cardimg-tile';
    tile.dataset.contextPhoto = localPhoto(photo);
    tile.title = 'Illustrative photo · ' + photo.subject + ' · ' + photo.credit + ' · ' + photo.license;
    tile.setAttribute('role','img');
    tile.setAttribute('aria-label', tile.title);
    scheduleImage(tile, false, () => {
      tile.style.backgroundImage = 'url("' + localPhoto(photo) + '")';
    });
    return tile;
  }
  function topicOf(title) { for (const [rx, label, tint] of TOPICS) if (rx.test(title || '')) return {label, tint}; return {label: 'Markets', tint: ['#0e352a', '#1f6b4f']}; }
  function cardStyle(doc) {
    frameStyle(doc);
    if (doc.getElementById('fynx-cardimg-style')) return;
    const st = doc.createElement('style'); st.id = 'fynx-cardimg-style';
    st.textContent = '.fx-cardimg{position:relative;display:block;margin:0 0 14px;aspect-ratio:16/9;overflow:hidden;border-radius:6px;background:#11161a}'
      + '.fx-cardimg img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;animation:fx-thumb-in .35s ease;transition:transform .35s ease}'
      // Every lead photo sits in the same 16:9 frame (portrait photos used to stretch a card to twice its neighbours).
      + '.fx-cardimg-figure[data-story-image] img{object-position:50% 30%}'
      + 'a:hover .fx-cardimg img,.fx-cardimg:hover img,article:hover .fx-cardimg img{transform:scale(1.03)}'
      + '@keyframes fynx-photo-wait{0%{background-position:100% 0}100%{background-position:0 0}}@keyframes fx-thumb-in{from{opacity:0}to{opacity:1}}'
      + '@media (prefers-reduced-motion:reduce){.fx-cardimg img{animation:none;transition:none}.fx-cardimg-wait::before{animation:none}}';
    doc.head.append(st);
  }
  function cardImage(item, eager=false, section) {
    const doc = root.document; if (!doc || !item) return null;
    cardStyle(doc);
    const fig = doc.createElement('span'); fig.className = 'fx-cardimg fx-cardimg-wait';
    const tile = contextTile(doc, item, section);
    fig.append(tile);
    const settle = img => {
      fig.classList.remove('fx-cardimg-wait');
      if (!img) return;
      if (eager) img.style.animation = 'none';
      fig.replaceChildren(img); fig.dataset.storyImage = 'publisher';
    };
    if (canonical(item)) fig.dataset.imageContract = 'shared-v2';
    scheduleImage(fig,eager,()=> {
      if (typeof root.setTimeout === 'function') root.setTimeout(() => fig.classList.remove('fx-cardimg-wait'), 9000);
      if (canonical(item)) return loadCanonical(item,settle,eager);
      loadLegacy(item,safe(item.url || item.link),settle,240,120);
    });
    return fig;
  }
  // Reuse the exact image-to-credit mapping from the cards, including the
  // alternate photos. The site footer already links to Data sources.
  const gallery=root.document?.querySelector?.('[data-photo-credits]');
  if(gallery){
    const create=(tag,t='')=>{const n=root.document.createElement(tag);n.textContent=t;return n;};
    for(const [photo,path] of localPaths){
      const card=create('figure'),image=create('img'),caption=create('figcaption');
      card.id='photo-'+path.split('/').pop().split('.')[0];
      image.src=path;image.alt=photo.alt||photo.subject;image.loading='lazy';
      const source=create('a',photo.credit),license=create('a',photo.license);
      source.href=photo.sourceUrl;license.href=photo.licenseUrl;
      for(const a of [source,license]){a.target='_blank';a.rel='noopener noreferrer';}
      caption.append(create('strong',photo.subject),source,' · ',license);
      card.append(image,caption);gallery.append(card);
    }
    if(/^#photo-[a-z]+[0-9]+$/.test(root.location.hash))root.document.getElementById(root.location.hash.slice(1))?.scrollIntoView?.();
  }
  const api = Object.freeze({ sections, get, createFigure, lookupStoryImage: lookup, thumb, cardImage, canonicalFigure, attribution, topicOf, contextPhoto });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FYNXNewsroomMedia = api;
})(typeof window === 'undefined' ? globalThis : window);

// No per-scroll DOM reads. Recalculate the stopping point only when content resizes.
if (typeof document !== 'undefined' && typeof ResizeObserver === 'function') {
  const rail = document.querySelector('.newsroom-rail, .your-news-rail');
  if (rail) new ResizeObserver(([entry]) => {
    const height = Math.ceil(entry.borderBoxSize?.[0]?.blockSize || rail.offsetHeight);
    rail.style.setProperty('--rail-height', height+'px');
  }).observe(rail);
}
