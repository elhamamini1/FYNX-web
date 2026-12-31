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
  async function copy(text,button) {
    try {
      await navigator.clipboard.writeText(text);
      button.textContent='Copied';
    } catch {
      window.prompt('Copy this text',text);
    }
  }
  if ($('copy')) $('copy').onclick=()=>copy(location.origin+location.pathname,$('copy'));
  const report=$('suggest');
  if (report) {
    const {kind,topic,details,source}=report.elements;
    if (params.has('article')) {
      kind.value='Correction';
      topic.value=params.get('article').slice(0,100).replace(/-/g,' ');
    }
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

  const input=$('query');
  if (!input) return;
  if (matchMedia('(max-width: 650px)').matches) input.placeholder='Search financial terms…';
  const list=$('matches'), results=$('results');
  const filters=['category','level','language'].map($).filter(Boolean);
  const selections=()=>({language:params.get('language')||'',...Object.fromEntries(filters.map(el=>[el.id,el.value]))});
  let pending,active=-1,version=0;
  // No reader input is sent to a search service. Only fetch the versioned site index.
  function load() {
    if (!pending) pending=fetch(document.body.dataset.index,{credentials:'omit',signal:AbortSignal.timeout(10000)})
      .then(r=>{if (!r.ok) throw Error('Index unavailable'); return r.json();})
      .then(rows=>WikiSearch.createIndex(rows)).catch(error=>{pending=null;throw error;});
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
    more.hidden=true;
    try {
      const search=await load();
      if (id!==request) return;
      const q=input.value.trim();
      const rows=search(q,{...selections(),limit:Infinity});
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
