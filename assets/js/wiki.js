(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const params = new URLSearchParams(location.search);
  const theme = $('theme');
  const setTheme = () => theme.setAttribute('aria-pressed', String(root.dataset.theme==='dark'));
  setTheme();
  theme.onclick = () => {
    const next = root.dataset.theme==='dark'?'light':'dark';
    root.style.colorScheme=root.dataset.theme=next;
    root.style.backgroundColor=next==='dark'?'#000':'#fff';
    window.FynxPreferences?.setItem('fynx_theme',next);
    setTheme();
  };
  const menu = $('toggle');
  const toggle = open => {
    menu.setAttribute('aria-expanded',String(open));
    $('nav').classList.toggle('open',open);
  };
  $('nav').addEventListener('click',e=>{ if (e.target.closest('a')) toggle(false); });
  menu.onclick = () => toggle(menu.getAttribute('aria-expanded')!=='true');
  document.addEventListener('keydown',e=>{
    if (e.key==='Escape' && $('nav').classList.contains('open')) {
      toggle(false);
      menu.focus();
    }
    if (e.key==='/' && !e.ctrlKey && !e.metaKey && !e.altKey &&
        !e.target.matches('input,select,textarea,[contenteditable]')) {
      e.preventDefault();
      if ($('query')) $('query').focus();
      else location.assign('/wiki/search');
    }
  });
  const confirmations=new WeakMap();
  async function copy(text,button) {
    try {
      await navigator.clipboard.writeText(text);
      if (confirmations.has(button)) return;
      const original=[...button.childNodes];
      confirmations.set(button,true);
      button.textContent='Copied';
      setTimeout(()=>{button.replaceChildren(...original);confirmations.delete(button);},2000);
    } catch {
      window.prompt('Copy this text',text);
    }
  }
  if ($('copy')) $('copy').onclick=()=>{
    const url=new URL(location.pathname,location.origin);
    const comparison=document.querySelector('.compare select')?.value;
    if (comparison) url.searchParams.set('compare',comparison);
    url.hash=location.hash;
    copy(url.href,$('copy'));
  };
  const report=$('suggest');
  if (report) {
    const {kind,topic,details,source}=report.elements;
    if (params.has('article')) {
      kind.value='Correction';
      topic.value=params.get('article').slice(0,100).replace(/-/g,' ');
    } else if (params.has('topic')) topic.value=params.get('topic').trim().slice(0,100);
    function compose(send) {
      details.setCustomValidity(details.value.trim()?'':'Add the details of your request.');
      if (!report.reportValidity()) return;
      const subject='FYNX Wiki — '+kind.value;
      const body=[subject,topic.value.trim(),details.value.trim(),source.value.trim()].join('\n\n');
      if (!send) return copy(body,$('copy-report'));
      report.querySelector('[role=status]').textContent='Send the draft in your mail app. If it didn’t open, copy the report and email it to the address above.';
      location.href='mailto:fynxteam5@gmail.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
    }
    details.oninput=()=>details.setCustomValidity('');
    report.onsubmit=e=>{e.preventDefault();compose(true);};
    $('copy-report').onclick=()=>compose(false);
  }

  const shelf=$('library');
  if (shelf) {
    const links=[...shelf.querySelectorAll('.spine')];
    const covers=[...shelf.querySelectorAll('.selection')];
    const controls=shelf.querySelector('.browse');
    const counter=controls.querySelector('.volume-count');
    let current=0, pending;
    function choose(index) {
      clearTimeout(pending);
      const next=(index+links.length)%links.length;
      if (next===current) return;
      covers[current].hidden=true;
      links[current].classList.remove('featured');
      current=next;
      counter.textContent=String(current+1).padStart(2,'0')+' / '+String(links.length).padStart(2,'0');
      links[current].classList.add('featured');
      covers[current].classList.add('turned');
      covers[current].hidden=false;
    }
    links[0].classList.add('featured');
    links.forEach((link,i)=>{
      link.addEventListener('pointerenter',e=>{
        if (e.pointerType==='mouse') pending=setTimeout(()=>choose(i),65);
      });
      link.addEventListener('pointerleave',()=>clearTimeout(pending));
      link.onfocus=()=>choose(i);
      link.onkeydown=e=>{
        const step={ArrowLeft:-1,ArrowRight:1,Home:-current,End:links.length-1-current}[e.key];
        if (typeof step!=='number') return;
        e.preventDefault();
        choose(current+step);
        links[current].focus();
      };
    });
    controls.firstElementChild.onclick=()=>choose(current-1);
    controls.lastElementChild.onclick=()=>choose(current+1);
    controls.hidden=false;
  }

  const contents=document.querySelector('.contents details');
  if (contents) {
    const small=matchMedia('(max-width: 900px)');
    const adapt=()=>{contents.open=!small.matches;};
    adapt();
    small.addEventListener('change',adapt);
    contents.querySelector('nav').addEventListener('click',e=>{
      if (small.matches && e.target.closest('a')) contents.open=false;
    });
    const selected=contents.querySelector('[aria-current]');
    if (selected) selected.parentElement.scrollTop=selected.offsetTop-100;

    const anchors=[...document.querySelectorAll('.reader aside nav a[href^="#"]')];
    const targets=anchors.map(a=>$(a.hash.slice(1)));
    // Read offsets only after reflow, not for every topic on every scroll frame.
    let offsets=[];
    function measure() {
      offsets=small.matches ? [] : targets.map(el=>el.getBoundingClientRect().top+window.scrollY);
      track();
    }
    let last,scheduled=false;
    function track() {
      scheduled=false;
      const threshold=window.scrollY+innerHeight*.28;
      const active=anchors[offsets.findLastIndex(top=>top<threshold)];
      if (active===last) return;
      last?.removeAttribute('aria-current');
      last=active;
      if (!active) return;
      active.setAttribute('aria-current','location');
      const nav=active.parentElement;
      if (nav.scrollHeight>nav.clientHeight && !nav.matches(':focus-within,:hover')) {
        const delta=active.getBoundingClientRect().top-nav.getBoundingClientRect().top;
        const heading=nav.querySelector('strong')?.offsetHeight || 0;
        if (delta<heading || delta>nav.clientHeight-active.offsetHeight) nav.scrollTop+=delta-nav.clientHeight/3;
      }
    }
    window.addEventListener('scroll',()=>{
      if (small.matches || !anchors.length) return;
      if (!scheduled) requestAnimationFrame(track);
      scheduled=true;
    },{passive:true});
    if (anchors.length) {
      measure();
      small.addEventListener('change',measure);
      if (window.ResizeObserver) new ResizeObserver(measure).observe(document.querySelector('.leaf'));
      else window.addEventListener('resize',measure);
      document.fonts.ready.then(measure);
    }
  }

  // Long chapters get a floating Contents button on small screens.
  const local=document.querySelector('.reader .local-topics');
  if (local && window.HTMLDialogElement) {
    const pill=document.createElement('button'),sheet=document.createElement('dialog');
    pill.className='pill';pill.type='button';pill.append(menu.querySelector('svg').cloneNode(true),'Contents');
    sheet.className='pill-sheet';sheet.setAttribute('aria-label','In this chapter');
    const bar=document.createElement('div'),shut=document.createElement('button'),links=document.createElement('nav');
    const name=document.createElement('strong');name.textContent='In this chapter';
    shut.type='button';shut.textContent='Close';shut.onclick=()=>sheet.close();
    links.append(...[...document.querySelectorAll('.leaf .wb-contents a'),...local.querySelectorAll('a')].map(a=>a.cloneNode(true)));
    bar.append(name,shut);sheet.append(bar,links);document.body.append(pill,sheet);
    pill.onclick=()=>sheet.showModal();
    sheet.addEventListener('click',e=>{if (e.target===sheet || e.target.closest('nav a')) sheet.close();});
    const first=document.querySelector('.leaf .wb-body>section')||document.querySelector('.concept');
    const place=()=>pill.classList.toggle('on',first.getBoundingClientRect().top<innerHeight*.4);
    window.addEventListener('scroll',place,{passive:true});place();
  }

  if ($('atlas-filters')) {
    const query=$('country'),region=$('region');
    const fold=s=>s.toLowerCase().normalize('NFKD').replace(/[\p{M}’'.]/gu,'').replace(/[-\s]+/g,' ');
    const rows=[...document.querySelectorAll('.economies a')].map(a=>
      [a,fold(a.querySelector('strong').textContent+' '+a.dataset.names),a.dataset.codes.split('|').map(fold)]);
    function filter() {
      const term=fold(query.value.trim());
      const exact=rows.some(([, ,codes])=>codes.includes(term));
      let count=0;
      for (const [a,text,codes] of rows) {
        const match=exact?codes.includes(term):text.includes(term);
        a.hidden=!!((region.value && region.value!==a.dataset.region) || !match);
        if (!a.hidden) count++;
      }
      $('found').textContent=count===0?'No matches. Try a different name or region.':count===1?'1 economy':count+' economies';
    }
    query.oninput=region.onchange=filter;
    $('clear-atlas').onclick=()=>{query.value=region.value='';filter();query.focus();};
    $('atlas-filters').hidden=false;
    filter();
  }

  const compare=document.querySelector('.compare');
  if (compare) {
    const button=compare.querySelector('button'), menu=compare.querySelector('select');
    const status=compare.querySelector('[role=status]');
    compare.hidden=false;
    async function loadComparison(initial) {
      button.disabled=true;
      status.textContent='Loading economies…';
      try {
        const response=await fetch(document.body.dataset.atlas,{credentials:'omit',signal:AbortSignal.timeout(10000)});
        if (!response.ok) throw Error('Missing data');
        const data=await response.json();
        const others=data.filter(c=>c.code!==compare.dataset.code);
        menu.replaceChildren(menu.firstElementChild,...others.map(c=>new Option(c.name,c.code)));
        menu.onchange=()=>{
          const country=others.find(c=>c.code===menu.value);
          const head=document.querySelector('.measures thead tr').lastElementChild;
          head.hidden=!country;
          head.textContent=country?.name||'';
          let count=0;
          for (const row of document.querySelectorAll('[data-measure]')) {
            const cell=row.lastElementChild;
            cell.hidden=!country;
            const other=country?.values[row.dataset.measure];
            if (other && String(other[0])===row.dataset.year) {
              cell.textContent=other[1];
              cell.append(node('small',other[0]));
              count++;
            } else cell.textContent='—';
          }
          status.textContent=!country?'':count?count+(count===1?' indicator matches':' indicators match')+' by year.':'No matching years for these economies.';
        };
        button.hidden=true;
        menu.parentElement.hidden=false;
        status.textContent='';
        if (initial) {
          if (others.some(c=>c.code===initial)) {
            menu.value=initial;
            menu.onchange();
          }
        } else menu.focus();
      } catch {
        status.textContent='Could not load comparison data. Try again.';
        button.disabled=false;
      }
    }
    button.onclick=()=>loadComparison();
    const initial=params.get('compare');
    if (/^[A-Z]{2}$/.test(initial||'')) loadComparison(initial);
  }


  if ($('era-filter')) {
    const entries=[...document.querySelectorAll('[data-era]')];
    const links=[...document.querySelectorAll('a[href^="#year-"]')];
    const filter=()=>{
      let count=0;
      entries.forEach((entry,i)=>{
        entry.hidden=links[i].hidden=!!$('era').value && entry.dataset.era!==$('era').value;
        if(!entry.hidden) count++;
      });
      $('era-count').textContent=count+' events';
    };
    $('era-filter').hidden=false;
    $('era').onchange=filter;
    filter();
  }
  const save=document.querySelector('.wiki-save [data-save-resource]');
  if (save?.hasAttribute('aria-pressed')) save.hidden=false;
  if ($('field-filter')) {
    const find=$('find-field');
    const list=[...document.querySelectorAll('.subject-guide .field')];
    function filterFields() {
      const term=find.value.trim().toLowerCase();
      let count=0;
      for(const field of list) {
        field.hidden=!field.textContent.toLowerCase().includes(term);
        if(!field.hidden) count++;
      }
      $('field-count').textContent=count ? count+' of '+list.length+' subjects' : 'No subjects found. Try a shorter term.';
    }
    find.oninput=filterFields;
    $('all-fields').onclick=()=>{find.value='';filterFields();find.focus();};
    $('field-filter').hidden=false;
    filterFields();
  }
  const input=$('query');
  if (!input) return;
  if (matchMedia('(max-width: 650px)').matches) input.placeholder='Terms, books, countries…';
  const list=$('matches'), results=$('results');
  const filters=['category','kind','level','language'].map($).filter(Boolean);
  const selections=()=>({language:params.get('language')||'',...Object.fromEntries(filters.map(el=>[el.id,el.value]))});
  let referenceRows;
  let pending,active=-1,version=0;
  if ($('daily-term')) {
    // Share one lazy fetch with autocomplete. If offline, keep the static
    // featured definition without claiming it is today's selection.
    const show=()=>load().then(search=>{
      const terms=search('',{kind:'term',limit:Infinity}).filter(r=>r.source==='Finance Map');
      const row=terms[Math.floor(Date.now()/86400000)%terms.length];
      if (!row || !/^\/finance-map\/[a-z0-9-]+$/.test(row.href)) return;
      $('daily-term').href=row.href;
      $('daily-term').textContent=row.title;
      $('daily-definition').textContent=row.definition;
      $('daily-label').textContent='Term of the day · UTC';
    }).catch(()=>{});
    if ('IntersectionObserver' in window) {
      const observer=new IntersectionObserver(entries=>{
        if(entries.some(e=>e.isIntersecting)) { observer.disconnect(); show(); }
      });
      observer.observe($('daily-term'));
    } else show();
  }
  // No reader input is sent to a search service. Only fetch the versioned site index.
  function load() {
    if (!pending) pending=fetch(document.body.dataset.index,{credentials:'omit',signal:AbortSignal.timeout(10000)})
      .then(r=>{if (!r.ok) throw Error('Index unavailable'); return r.json();})
      .then(rows=>{referenceRows=rows;return WikiSearch.createIndex(rows);}).catch(error=>{pending=null;throw error;});
    return pending;
  }
  function node(tag,text) {
    const element=document.createElement(tag);
    element.textContent=text;
    return element;
  }
  function link(row,i,option=false) {
    const a=document.createElement('a');
    a.className='item';
    if (/^\/[a-z0-9-]+(?:[/?#]|$)/.test(row.href)) a.href=row.href;
    a.append(node('strong',row.title),node('span',row.definition),node('small',[row.label,row.source,row.level].filter(Boolean).join(' · ')));
    if (option) {
      a.id='match-'+i;
      a.role='option';
      a.tabIndex=-1;
      a.setAttribute('aria-selected','false');
    }
    return a;
  }
  function select(i) {
    active=i;
    input.removeAttribute('aria-activedescendant');
    for (const option of list.children) option.setAttribute('aria-selected',String(option===list.children[i]));
    if (i>=0) {
      const selected=list.children[i];
      input.setAttribute('aria-activedescendant',selected.id);
      selected.scrollIntoView({block:'nearest'});
    }
  }
  function close() {
    version++;
    list.hidden=true;
    input.setAttribute('aria-expanded','false');
    select(-1);
  }
  async function suggest() {
    close();
    const term=input.value.trim(),id=version;
    if (!term) return;
    let choices;
    try {
      choices=(await load())(term,{...selections(),limit:6}).map((r,i)=>link(r,i,true));
    } catch {
      if (id===version) $('announce').textContent='Search unavailable. Retry or browse A–Z.';
      return;
    }
    if (id!==version || document.activeElement!==input) return;
    $('announce').textContent=choices.length+' suggestions available';
    if (!choices.length) {
      const a=node('a','No results. Suggest a topic →');
      a.href='/wiki/suggest';a.className='item';a.role='option';a.id='missing';a.tabIndex=-1;
      choices.push(a);
    }
    list.replaceChildren(...choices);
    list.hidden=false;
    input.setAttribute('aria-expanded','true');
  }
  input.oninput=suggest;
  input.onfocus=()=>{if (input.value) suggest();else load().catch(()=>{});};
  input.onkeydown=e=>{
    if (e.isComposing) return;
    if (e.key==='Escape' && !list.hidden) {e.preventDefault();close();}
    if (e.key==='Tab') close();
    if ((e.key==='ArrowDown'||e.key==='ArrowUp') && !list.hidden) {
      e.preventDefault();
      const n=list.children.length;
      select(e.key==='ArrowDown'?(active+1)%n:active<=0?n-1:active-1);
    }
    if (e.key==='Enter' && active>=0) {
      e.preventDefault();
      list.children[active].click();
    }
  };
  for (const event of ['focusin','pointerdown']) document.addEventListener(event,e=>{
    if (!input.form.contains(e.target)) close();
  });
  input.form.onsubmit=e=>{
    e.preventDefault();
    const url=new URL('/wiki/search',location.origin);
    for (const [key,value] of Object.entries({q:input.value.trim(),...selections()})) if (value) url.searchParams.set(key,value);
    location.assign(url);
  };
  if (!results) return;
  input.value=(params.get('q')||'').slice(0,100);
  const count=$('count'),more=$('more');
  let request=0;
  async function render() {
    close();
    const id=++request;
    count.textContent='Searching…';
    results.replaceChildren();
    const response=$('wiki-answer');
    if (response) { response.hidden=true;response.replaceChildren(); }
    more.hidden=true;
    try {
      const search=await load();
      if (id!==request) return;
      const q=input.value.trim();
      const rows=search(q,{...selections(),limit:Infinity});
      if (response && !Object.values(selections()).some(Boolean) &&
        /^(?:what |how |explain |define |compare |example |formula |give me |show me )| (?:vs\.?|versus) /i.test(q)) {
        const answer=window.FynxAssistant?.wikiLookup?.(q,referenceRows);
        if (answer) {
          response.append(node('strong','FYNX Assistant · From the library'),node('p',answer.text));
          const refs=node('div','');
          refs.className='field-actions';
          for(const row of answer.refs) {
            const link=node('a',row.source+' · '+row.title);
            link.href=row.href;
            refs.append(link);
          }
          response.append(refs);
          response.hidden=false;
          // Multi-concept questions can have two exact references but no
          // single entry containing the full question. Keep both discoverable.
          const seen=new Set(rows.map(row=>row.slug));
          for (const row of answer.refs) if (!seen.has(row.slug)) {
            seen.add(row.slug);
            rows.push(row);
          }
        }
      }
      $('margin-help').hidden=!/^(?:(?:net |profit )?margin)$/i.test(q) || rows.some(r=>r.slug==='profit-margin') || Boolean($('category').value);
      const exact=rows.filter(r=>[r.title,...r.aliases].some(s=>s.toLowerCase()===q.toLowerCase()));
      count.textContent=(exact.length>1?'Several meanings · ':'')+rows.length+(rows.length===1?' result':' results')+(q?' for “'+q+'”':'');
      if (!rows.length) results.append(node('p','Try a shorter term, a different spelling or fewer filters.'));
      let offset=0;
      function append() {
        const slice=rows.slice(offset,offset+24).map((r,i)=>link(r,i));
        results.append(...slice);
        if (offset && slice.length) slice[0].focus();
        offset+=slice.length;
        more.hidden=offset>=rows.length;
      }
      more.onclick=append;
      append();
    } catch {
      count.textContent='Search unavailable. Check your connection and retry.';
      const retry=node('button','Retry search');
      retry.className='button';retry.onclick=render;
      results.append(retry);
    }
  }
  for (const el of filters) {
    el.value=params.get(el.id)||'';
    if (el.selectedIndex<0) el.selectedIndex=0;
    el.onchange=()=>{
      const url=new URL(location.href);
      for (const [key,value] of Object.entries({q:input.value.trim(),...selections()})) {
        if (value) url.searchParams.set(key,value);
        else url.searchParams.delete(key);
      }
      history.replaceState(null,'',url);
      render();
    };
  }
  render();
})();
