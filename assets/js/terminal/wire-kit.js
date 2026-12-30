/* Shared controls for the two Professional monitoring workspaces. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T,PG)=>{
  'use strict';
  const K=T.ProDesk;
  if (!PG || !K) return;
  const {el,btn,svg}=T;
  const num=(v,d=2)=>Number.isFinite(v) ? v.toLocaleString('en-US',{maximumFractionDigits:d}) : '—';
  const stamp=v=>Number.isFinite(Date.parse(v)) ? new Date(v).toISOString().slice(0,16).replace('T',' ')+' UTC' : 'unavailable';
  const note=t=>el('p','wm-note',t);
  function bar(...items) {
    const b=el('div','pd-bar wm-bar'); b.append(...items.filter(Boolean)); return b;
  }
  function badge(t,kind='') { return el('span','wm-tag '+kind,t); }
  function panel(title,total,action) {
    const c=el('section','wm-panel'), h=el('div','wm-head');
    h.append(el('h3','',title));
    if(total!=null) h.append(el('span','wm-number',num(total)));
    if(action) h.append(action);
    c.append(h); return c;
  }
  function input(label,value,on) {
    const i=el('input','grow');
    i.type='search'; i.placeholder=label; i.value=value || ''; i.maxLength=100;
    i.setAttribute('aria-label',label); i.addEventListener('input',()=>on(i.value.trim())); return i;
  }
  function nav(list,key,choose,label='View') {
    const n=el('div','wm-nav');
    for(const [id,label] of list) {
      const b=btn(label,'',()=>choose(id)); b.setAttribute('aria-pressed',String(id===key)); n.append(b);
    }
    const container=el('div','wm-switch'), mobile=bar(K.select(label,list,String(key),v=>choose(list.find(x=>String(x[0])===v)[0])));
    mobile.classList.add('wm-small-nav'); container.append(mobile,n);
    return container;
  }
  function spark(values,label) {
    const valid=values.filter(Number.isFinite);
    if (valid.length<2) return el('span','wm-dim','Collecting');
    const high=Math.max(...valid), low=Math.min(...valid);
    const s=svg('svg',{viewBox:'0 0 116 28',class:'wm-spark',role:'img','aria-label':label+' · '+valid.map(v=>num(v)).join(', ')});
    let path='', prev=false;
    values.forEach((v,i)=>{
      if(!Number.isFinite(v)){prev=false;return;}
      const x=2+i*112/(values.length-1), y=high===low ? 14 : 25-22*(v-low)/(high-low);
      path+=(prev?'L':'M')+x+' '+y; prev=true;
      if(i===values.length-1 || values.length<=8) s.append(svg('circle',{cx:x,cy:y,r:1.8,fill:'currentColor'}));
    });
    s.append(svg('path',{d:path,fill:'none',stroke:'currentColor','stroke-width':1.6})); return s;
  }
  // A column has a raw value for sorting/export and an optional DOM renderer.
  function table(title,rows,cols,{limit=60,sort=true,empty='No matching observations.',file}={}) {
    const wrap=el('div','wm-list'), scroll=el('div','pd-scroll'), t=el('table','pd-tbl wm-table');
    const head=el('thead'), tr=el('tr'), body=el('tbody'), foot=bar();
    t.setAttribute('aria-label',title); scroll.setAttribute('aria-label',title); scroll.tabIndex=0;
    let key=-1, dir=1, n=limit, ordered=rows;
    const more=btn('','fx-ql-btn',()=>{ n+=limit; draw(); });
    const draw=()=>{
      body.replaceChildren();
      for(const item of ordered.slice(0,n)) {
        const row=el('tr');
        for(const [,read,render,cls] of cols) {
          const cell=el('td',cls || ''), raw=read(item);
          cell.append((render ? render(item,raw) : raw) ?? '—');
          row.append(cell);
        }
        body.append(row);
      }
      more.hidden=n>=ordered.length;
      more.textContent='More · '+num(Math.max(0,ordered.length-n))+' left';
    };
    cols.forEach(([name,read,,cls],i)=>{
      const h=el('th',cls || ''); h.scope='col';
      if (sort) {
        const b=btn(name,'',()=>{
          dir=key===i ? -dir : 1; key=i;
          ordered=rows.slice().sort((a,b)=>{
            const x=read(a), y=read(b);
            if(x==null || y==null) return Number(x==null)-Number(y==null);
            return dir*(typeof x==='number' ? x-y : String(x).localeCompare(String(y)));
          });
          for(const c of tr.children) c.removeAttribute('aria-sort');
          h.setAttribute('aria-sort',dir===1?'ascending':'descending'); scroll.scrollTop=0; draw();
        });
        b.setAttribute('aria-label','Sort by '+name); h.append(b);
      } else h.textContent=name;
      tr.append(h);
    });
    if (!rows.length) { wrap.append(note(empty)); return wrap; }
    head.append(tr); t.append(head,body); scroll.append(t); wrap.append(scroll);
    foot.append(more);
    if(file) foot.append(K.csvBtn('fynx-'+file+'.csv',()=>[cols.map(c=>c[0]),...ordered.map(r=>cols.map(c=>c[1](r)))],'Export '+num(rows.length)+(rows.length===1?' row':' rows')));
    if(file || rows.length>limit) wrap.append(foot);
    draw(); return wrap;
  }
  function page(host,code,title,sub) {
    const w=K.page(host,code,title,sub); w.classList.add('wm'); return w;
  }
  function poll(host,alive,fn,minutes) {
    const timer=setInterval(()=>{if(!document.hidden && alive())fn();},minutes*60000);
    const observer=new MutationObserver(()=>{
      if(!alive()){clearInterval(timer);observer.disconnect();}
    });
    observer.observe(host,{childList:true});
  }
  T.WireKit={poll,num,stamp,note,bar,badge,panel,input,nav,spark,table,page};
});
