/* Shared UI for the seven public market pages. */
(() => {
  'use strict';
  const D=window.FynxDesk, C=window.FynxDiscoveryCore, {el,$,finite}=D;
  const nav=$('.md-nav'), selected=nav.querySelector('[aria-current]');
  if(selected) nav.scrollLeft=selected.offsetLeft-nav.offsetLeft-(nav.clientWidth-selected.offsetWidth)/2;
  const page=$('[data-market-page]').dataset.marketPage, host=$('#desk-tool');
  const div=(cls,...children)=>el('div',{class:cls},...children);
  const p=(text,cls='md-meta')=>el('p',{class:cls},text);
  const btn=(label,onclick,cls='',props={})=>el('button',{type:'button',class:cls,onclick,...props},label);
  const link=(label,href,external=false)=>el('a',{href,...(external?{target:'_blank',rel:'noopener noreferrer'}:{})},label);
  const field=(label,control)=>el('label',null,el('span',null,label),control);
  const count=n=>n.toLocaleString('en-US');
  const get=(key,def='')=>new URLSearchParams(location.search).get(key)?.slice(0,140) || def;
  function set(changes) {
    const u=new URL(location.href);
    for(const [k,v] of Object.entries(changes)) {
      if(v==null || v==='') u.searchParams.delete(k); else u.searchParams.set(k,v);
    }
    history.replaceState(null,'',u);
  }
  const status=text=>{ $('#md-notice').textContent=text; };
  $('#md-share').onclick=async()=>{
    try { await navigator.clipboard.writeText(location.href); status('Link copied. Private holdings and watchlists stay in this browser.'); }
    catch { status('Select the address in your browser to copy this view.'); }
  };
  $('#md-refresh').onclick=()=>location.reload();
  function select(options,value,onchange) {
    const s=el('select',{onchange:()=>onchange(s.value)},options.map(o=>{
      const [v,label]=Array.isArray(o)?o:[o,o];
      return el('option',{value:v,selected:v===value},label);
    }));
    return s;
  }
  function search(placeholder,value,fn) {
    const input=el('input',{type:'search',placeholder,value,autocomplete:'off',maxlength:90});
    let timer;
    input.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>fn(input.value.trim()),120);};
    return input;
  }
  const tools=(...items)=>div('md-tools',...items);
  function chipBar(label,items,active,change) {
    const wasFocused=document.activeElement?.closest('.md-tabs')?.getAttribute('aria-label')===label;
    const bar=el('div',{class:'md-tabs',role:'group','aria-label':label},
      items.map(([k,l])=>btn(l,()=>change(k),'',{'aria-pressed':String(k===active)})));
    // Filters redraw the group. Keep the selected option visible without
    // scrolling the page to a chart or market table below the viewport.
    queueMicrotask(()=>{
      const current=bar.querySelector('[aria-pressed=true]');
      if(!current || !bar.isConnected)return;
      if(wasFocused)current.focus({preventScroll:true});
      if(bar.scrollWidth<=bar.clientWidth)return;
      const box=bar.getBoundingClientRect(),item=current.getBoundingClientRect();
      if(item.left<box.left || item.right>box.right)bar.scrollLeft+=(item.left+item.right-box.left-box.right)/2;
    });
    return bar;
  }
  const amount=v=>!finite(v)?'—':(v<0?'−$':'$')+D.compact(Math.abs(v),2);
  const tone=v=>finite(v)?v>0?'md-up':v<0?'md-down':'':'';
  const pct=v=>el('span',{class:tone(v)},D.pct(v));
  function note(label,stamp,stale,age=36) {
    const old=!Number.isFinite(Date.parse(stamp)) || Date.now()-Date.parse(stamp)>age*3600000;
    return el('span',{class:stale||old?'md-warn':''},label+' · '+D.stamp(stamp)+(stale||old?' · older snapshot':''));
  }
  function csv(name,rows) {
    D.download('fynx-'+name+'.csv',D.csv(rows.map(row=>row.map(v=>typeof v==='string' && /^\s+[=+\-@]/.test(v)?"'"+v:v))));
  }
  function table(columns,rows,title,opts={}) {
    const wrap=div('md-grid'), size=opts.size || 30;
    let k=opts.sort, dir=opts.dir||-1, offset=0;
    function draw(action) {
      const col=columns.find(c=>c.key===k);
      const sorted=col?[...rows].sort((a,b)=>{
        const x=a[k],y=b[k], empty=v=>v==null||v===''||typeof v==='number'&&!finite(v);
        if(empty(x)||empty(y)) return +empty(x)- +empty(y);
        return dir*(typeof x==='number'?x-y:String(x).localeCompare(String(y)));
      }):rows;
      opts.onOrder?.(sorted,k,dir);
      const head=el('tr',null,columns.map(c=>{
        const active=k && k===c.key;
        return el('th',{scope:'col',class:c.num?'md-num':'','aria-sort':active?(dir<0?'descending':'ascending'):null},
          c.key && !c.fixed ? btn(c.label+(active?(dir<0?' ↓':' ↑'):''),()=>{
            dir=active?-dir:c.num?-1:1; k=c.key; offset=0; draw(c.key);
          },'',{'data-column':c.key}) : c.label);
      }));
      const body=sorted.slice(offset,offset+size).map((r,i)=>el('tr',null,columns.map(c=>
        el('td',{class:c.num?'md-num':''},c.show?c.show(r,offset+i):r[c.key]??'—'))));
      const scroller=el('div',{class:'md-scroll',tabindex:0,role:'region','aria-label':title},
        el('table',{'aria-label':title},el('thead',null,head),el('tbody',null,body)));
      const previous=btn('Previous',()=>{offset-=size; draw('page');},'',{disabled:offset===0});
      const next=btn('Next',()=>{offset+=size; draw('page');},'',{disabled:offset+size>=rows.length});
      const pager=div('md-pager',p(`${count(offset+1)}–${count(Math.min(rows.length,offset+size))} of ${count(rows.length)}`),previous,next);
      const left=wrap.querySelector('.md-scroll')?.scrollLeft || 0;
      wrap.replaceChildren(scroller);
      if(rows.length>size) wrap.append(pager);
      scroller.scrollLeft=left;
      if(action==='page') {scroller.focus({preventScroll:true}); scroller.scrollIntoView({block:'start'});}
      else if(action) wrap.querySelector('[data-column="'+action+'"]')?.focus({preventScroll:true});
    }
    draw();return wrap;
  }
  function svgEl(tag,attrs={},content) {
    const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs)) e.setAttribute(k,v);
    if(content!=null) e.textContent=content;
    return e;
  }
  const palette=['#008d6a','#4777e5','#c16b00','#a75ada','#cd4565','#198ca7'];
  function spark(values) {
    const a=values.filter(finite);
    if(a.length<2) return '—';
    const lo=Math.min(...a), range=Math.max(...a)-lo;
    const node=svgEl('svg',{viewBox:'0 0 108 34',class:'md-spark '+tone(a.at(-1)-a[0]),'aria-hidden':true});
    let pen=false;
    const d=values.map((v,i)=>{
      if(!finite(v)){pen=false;return '';}
      const op=pen?'L':'M';pen=true;
      return op+(i*104/(values.length-1)+2).toFixed(1)+' '+(range?31-(v-lo)/range*28:17).toFixed(1);
    }).join('');
    node.append(svgEl('path',{d,stroke:'currentColor','stroke-width':1.8,fill:'none'}));
    return node;
  }
  // Input contains matching dates and no imputed values. Use calendar spacing.
  function chart(lines,unit,title) {
    if(!lines.length || lines[0].data.length<2) return p('There are too few shared observations for this chart. Try a longer period or remove a series.');
    const dates=lines[0].data.map(r=>r[0]), times=dates.map(Date.parse);
    const vals=lines.flatMap(l=>l.data.map(r=>r[1]));
    let min=Math.min(...vals),max=Math.max(...vals);
    const pad=(max-min)*.1||1; min-=pad; max+=pad;
    const container=div('md-chart'), legend=div('md-legend');
    const svg=svgEl('svg',{role:'img','aria-label':title});
    const range=el('input',{type:'range',min:0,max:dates.length-1,value:dates.length-1,'aria-label':'Inspect observation date'});
    const stamp=el('strong');
    const labels=lines.map((l,i)=>{
      const name=el('span',null,l.name),v=el('b');
      name.style.setProperty('--series',palette[i]);
      legend.append(div('md-key',name,v));return v;
    });
    const annual=dates.every(d=>/^\d{4}$/.test(d));
    const fmt=v=>annual && Math.abs(v)>=1e6 ? D.compact(v,2)+' '+unit : D.num(v,Math.abs(v)<10 && unit!=='%'?3:2)+(unit==='%'?'%':unit?' '+unit:'');
    let x,y,w,cursor,dots;
    function inspect(index) {
      const i=Math.max(0,Math.min(dates.length-1,index));
      range.value=i;stamp.textContent=dates[i];
      labels.forEach((l,j)=>{l.textContent=fmt(lines[j].data[i][1]);});
      range.setAttribute('aria-valuetext',dates[i]+' '+lines.map((l,j)=>l.name+' '+labels[j].textContent).join(', '));
      if(!cursor) return;
      cursor.setAttribute('x1',x(i)); cursor.setAttribute('x2',x(i));
      dots.forEach((dot,j)=>{dot.setAttribute('cx',x(i));dot.setAttribute('cy',y(lines[j].data[i][1]));});
    }
    function layout() {
      const width=Math.max(260,Math.floor(container.clientWidth)-2);
      if(w===width)return;
      w=width;
      const h=w<520?235:295, left=w<520?59:88, right=w-12;
      svg.setAttribute('viewBox',`0 0 ${w} ${h}`);svg.replaceChildren();
      x=i=>left+(times[i]-times[0])/(times.at(-1)-times[0])*(right-left);
      y=v=>12+(max-v)/(max-min)*(h-45);
      const text=(xx,yy,anchor,value)=>svgEl('text',{x:xx,y:yy,'text-anchor':anchor},value);
      for(let k=0;k<5;k++) {
        const v=min+(max-min)*k/4;
        svg.append(svgEl('line',{x1:left,x2:right,y1:y(v),y2:y(v),class:'md-gridline'}),text(left-7,y(v)+4,'end',D.compact(v,2)+(unit==='%'?'%':'')));
      }
      if(min<0&&max>0) svg.append(svgEl('line',{x1:left,x2:right,y1:y(0),y2:y(0),class:'md-zero'}));
      const ticks=Math.min(dates.length,w<540?2:Math.min(7,Math.floor(w/120)));
      for(let i=0;i<ticks;i++){
        const j=Math.round(i*(dates.length-1)/(ticks-1));
        svg.append(text(x(j),h-8,i===0?'start':i===ticks-1?'end':'middle',dates[j]));
      }
      lines.forEach((l,j)=>{
        const d=l.data.map((r,i)=>(i&&(!annual || +dates[i]===+dates[i-1]+1)?'L':'M')+x(i).toFixed(2)+' '+y(r[1]).toFixed(2)).join('');
        svg.append(svgEl('path',{d,fill:'none',stroke:palette[j],'stroke-width':2.1,'stroke-linejoin':'round'}));
        if(annual)l.data.forEach((r,i)=>svg.append(svgEl('circle',{cx:x(i),cy:y(r[1]),r:3,fill:palette[j]})));
      });
      cursor=svgEl('line',{y1:6,y2:h-27,class:'md-cursor'});
      dots=lines.map((l,i)=>svgEl('circle',{r:4,fill:palette[i]}));
      svg.append(cursor,...dots);inspect(+range.value);
    }
    range.oninput=()=>inspect(+range.value);
    svg.onpointermove=e=>{
      if(!x)return;
      const rect=svg.getBoundingClientRect(), pos=(e.clientX-rect.left)*w/rect.width;
      let low=0,high=times.length-1;
      while(low<high){const mid=(low+high)>>1; if(x(mid)<pos)low=mid+1;else high=mid;}
      inspect(low && x(low)-pos>pos-x(low-1)?low-1:low);
    };
    container.append(div('md-charthead',stamp,legend),svg,range);
    inspect(dates.length-1);
    const observer=new ResizeObserver(()=>{
      if(!container.isConnected)observer.disconnect();
      else requestAnimationFrame(()=>{if(container.isConnected)layout();});
    });
    observer.observe(container);
    return container;
  }
  const source=(key)=>D.getJSON(['https://raw.githubusercontent.com/elhamamini1/FYNX-web/market-discovery-data/'+key+'.json',
    'https://cdn.jsdelivr.net/gh/elhamamini1/FYNX-web@market-discovery-data/'+key+'.json'],15000);
  function boot(load) {
    load().catch(e=>{
      console.warn('Market data unavailable',e.message);
      host.replaceChildren(p('We couldn’t load this source. Check your connection or try again.'),btn('Try again',()=>location.reload(),'md-primary'));
    });
  }
  // Translate only interface labels. Never send names, holdings or file data to a translator.
  async function localize(){
    let lang=get('lang')||window.FynxTranslate?.language||document.querySelector('meta[name="fynx-page-language"]')?.content;
    if(!lang)try{lang=localStorage.getItem('fynx-lang');}catch{}
    if(!lang||lang==='en')return;
    const labels=await D.getJSON('/assets/config/market-labels.json');
    if(!Object.hasOwn(labels,lang))return;
    const row=labels[lang],dict=new Map(labels.en.map((v,i)=>[v,row[i]]));
    const use=(node,label)=>{
      if(!node||node.childElementCount||node.textContent===label)return;
      node.textContent=label;node.lang=lang;node.dir='auto';
    };
    const main=$('main.md');
    for(const [i,a] of Array.from(nav.querySelectorAll('a')).entries()){
      use(a,row[i]);
      const u=new URL(a.href);u.searchParams.set('lang',lang);a.href=u;
      if(a.hasAttribute('aria-current')&&!get('market')&&!get('source')&&!get('chart'))use($('.md-title h1'),row[i]);
    }
    use($('#md-share'),row[7]);use($('#md-refresh'),row[8]+' ↻');
    if(selected)nav.scrollLeft=selected.offsetLeft-nav.offsetLeft-(nav.clientWidth-selected.offsetWidth)/2;
    const selector='.md-tools>button,.md-tools>label>span,.md-pager>button,.md-tools>form>button,.md-graph>button';
    function apply(root){
      if(root.nodeType!==1)return;
      const controls=[...root.querySelectorAll(selector)];
      if(root.matches(selector))controls.push(root);
      for(const control of controls)if(!control.closest('tbody')&&dict.has(control.textContent))use(control,dict.get(control.textContent));
    }
    apply(main);
    new MutationObserver(mutations=>{for(const m of mutations)for(const n of m.addedNodes)apply(n);}).observe(host,{childList:true,subtree:true});
  }
  const explanations={
    watchlist:['On this device','Positions and price levels stay in this browser. You can make an encrypted backup or turn on device notifications. Gains exclude dividends, taxes, fees and realized trades.'],
    rankings:['US company rankings','Each SEC identifier counts once, using the largest listing. Unmatched listings remain separate. Country follows the Nasdaq classification. For local listings use International stocks.'],
    filings:['EDGAR coverage','Recent filings include five daily indexes and up to 400 records per company. Search the quarterly archive from 2001 by filer or accession. Document text searches open at the SEC.']
  };
  if(Object.hasOwn(explanations,page)){
    const [title,text]=explanations[page];
    $('.md-notes>div:first-child').replaceChildren(el('h2',null,title),p(text));
  }
  localize().catch(()=>{});
  window.FynxDiscovery={D,C,el,$,finite,div,p,btn,link,field,count,get,set,status,select,search,tools,chipBar,amount,tone,pct,note,csv,table,spark,chart,source,boot,page,host};
})();
