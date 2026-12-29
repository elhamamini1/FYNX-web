(() => {
  'use strict';
  const {graph,esc,number,dollars,date,movement,link,portrait,row,select} = window.FynxBillionaires;
  const byId = id => document.getElementById(id);
  const main = document.querySelector('main[data-date]');
  const asOf = main.dataset.date, size = Number(main.dataset.size);
  const warn = byId('load-state');
  if (Date.now() - Date.parse(asOf) > 8*86400000) document.querySelector('[data-fresh]').textContent='Older snapshot';
  document.addEventListener('error', e => {
    if (e.target.matches?.('.portrait img')) e.target.remove();
  }, true);
  document.querySelectorAll('.portrait img').forEach(el=>{if(el.complete && !el.naturalWidth) el.remove();});
  if (!byId('ranking')) return;

  const inputs = ['query','country','industry','sort'].map(byId);
  const chips = Array.from(document.querySelectorAll('[data-group]'));
  const modal = byId('details');
  const url = new URL(location.href);
  let group='all', page=0, people, data, pages;
  function render() {
    const [q,country,industry,sort] = inputs.map(el=>el.value);
    const results = select(people,{q,country,industry,group,sort});
    const count = results.length;
    pages = Math.ceil(count/size);
    page = Math.max(0,Math.min(page,pages-1));
    const start = page*size;
    byId('entries').innerHTML = results.slice(start,start+size).map(p=>row(p,people[0].netWorthB)).join('');
    byId('summary').textContent = (count ? number(start+1)+'–'+number(Math.min(count,start+size))+' of '+number(count) : 'No matching')+' entries'+
      (group==='young' ? ' · Reported ages only' : '');
    byId('paging').hidden = pages<=1;
    byId('page').textContent = 'Page '+(page+1)+' of '+pages;
    byId('prev').disabled = !page;
    byId('next').disabled = page+1>=pages;
    byId('reset').hidden = !q && !country && !industry && group==='all' && sort==='rank';
    chips.forEach(chip=>chip.setAttribute('aria-pressed',chip.dataset.group===group));
  }
  function updatePage(delta) {
    page += delta;
    render();
    byId('ranking').scrollIntoView({block:'start'});
    byId('entries').firstElementChild?.focus({preventScroll:true});
  }
  function personFromURL() {
    const slug = new URL(location.href).searchParams.get('person');
    if (!slug) { if (modal.open) modal.close(); return; }
    const p = people.find(item=>item.slug===slug);
    if (!p) {
      warn.textContent='This person is absent from the current ranking. Search the latest list below.';
      warn.hidden=false;
      return;
    }
    if (p.bio) { location.replace(link(p)); return; }
    const rankWithin = key => {
      const group = people.filter(other=>other[key]===p[key]);
      return '#'+number(group.indexOf(p)+1)+' of '+number(group.length);
    };
    const metric = (label,value)=>'<div><dt>'+esc(label)+'</dt><dd>'+value+'</dd></div>';
    byId('detail-body').innerHTML = '<div class="eyebrow">World rank #'+number(p.rank)+'</div><h2 id="detail-name">'+esc(p.name)+'</h2>'+
      '<p>'+esc(p.country)+' · '+esc(p.industry)+'</p><div class="value"><span>Estimated net worth</span><strong>'+dollars(p.netWorthB)+'</strong>'+
      '<small>'+(p.changeB==null?'No weekly comparison':movement(p)+' '+movement(p,true)+' this week')+'</small></div>'+
      graph(p.history, p.name+' net worth')+
      '<details><summary>View dated estimates</summary><dl>'+p.history.slice().reverse().map(h=>metric(date(h.date),dollars(h.netWorthB))).join('')+'</dl></details><dl>'+
      metric('Source of wealth',esc(p.business))+metric(p.country,rankWithin('country'))+metric(p.industry,rankWithin('industry'))+
      metric('Rank last week',p.previousRank ? '#'+number(p.previousRank) : '—')+
      (p.age?metric('Age at snapshot',p.age):'')+'</dl>'+
      '<p class="credit">'+date(asOf)+' · <a href="'+esc(data.sourceUrl)+'">Wealth data ↗</a></p>'+
      '<div class="links"><button id="peers">Compare industry</button><button id="copy-link">Copy link</button>'+
      '<a href="/news/search?q='+encodeURIComponent(p.name.replace(/ & family$/i,''))+'">Search related news →</a></div>';
    byId('peers').onclick = ()=>{
      modal.close();
      byId('reset').click();
      byId('industry').value=p.industry;
      render();
      byId('ranking').scrollIntoView();
    };
    byId('copy-link').onclick = async event=>{
      const button=event.currentTarget;
      try { await navigator.clipboard.writeText(location.href); button.textContent='Link copied'; }
      catch { button.textContent='Copy the address in your browser'; }
    };
    if (!modal.open) modal.showModal();
  }
  function activate() {
    people = data.people;
    if (!data.previousAsOf) {
      for (const chip of chips) if (['gains','losses'].includes(chip.dataset.group)) chip.hidden=true;
      for (const option of byId('sort').options) if (!['rank','name'].includes(option.value)) option.disabled=true;
    }
    inputs.forEach(el=>el.addEventListener('input',()=>{page=0;render();}));
    for (const chip of chips) chip.addEventListener('click',()=>{
      group=chip.dataset.group;
      byId('sort').value=group==='gains'?'gain':group==='losses'?'loss':'rank';
      page=0;
      render();
    });
    byId('reset').onclick = ()=>{
      group='all';
      inputs.forEach(el=>el.value=el.id==='sort'?'rank':'');
      page=0;
      render();
    };
    byId('prev').onclick=()=>updatePage(-1);
    byId('next').onclick=()=>updatePage(1);
    byId('filters').hidden=false;
    modal.querySelector('.close').onclick=()=>modal.close();
    modal.addEventListener('close',()=>{
      const current=new URL(location.href);
      if (!current.searchParams.has('person')) return;
      current.searchParams.delete('person');
      history.replaceState(null,'',current);
    });
    window.addEventListener('popstate',personFromURL);
    main.addEventListener('click',event=>{
      const a=event.target.closest('a[href^="/billionaires/?person="]');
      if (!a || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      history.pushState(null,'',a.href);
      personFromURL();
    });
    byId('query').value=url.searchParams.get('q')?.slice(0,100)||'';
    render();
    personFromURL();
  }
  async function load() {
    try {
      const response=await fetch('/assets/data/billionaires.json?v='+asOf.slice(0,10),{signal:AbortSignal.timeout(15000)});
      if (!response.ok) throw Error('Snapshot unavailable');
      data=await response.json();
      if (data.asOf!==asOf || !data.people?.length || !data.sourceUrl.startsWith('https://github.com/komed3/rtb-api/')) throw Error('Mismatched edition');
      activate();
    } catch {
      warn.hidden=false;
      warn.textContent='The full directory could not load. The first '+size+' entries and business profiles remain available. ';
      const retry=document.createElement('button');
      retry.textContent='Retry';
      retry.onclick=()=>location.reload();
      warn.append(retry);
    }
  }
  load();
})();
