/* Companion controls for CHART. No new account lists. The chart's date, volume
 * and percentage change always refer to the same instrument and observations. */
(() => {
  'use strict';
  const positive=v=>Number.isFinite(v)&&v>0;
  const date=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
  function bars(d) {
    if (d?.interval!=='1d'||!Array.isArray(d.day)||!Array.isArray(d.c)||d.c.length!==d.day.length) return null;
    const rows=[];
    for (let i=0;i<d.day.length;i++) {
      if (!date(d.day[i]) || (i && d.day[i]<=d.day[i-1]) || !positive(d.c[i])) return null;
      const field=arr=>positive(arr?.[i])?arr[i]:null;
      rows.push({date:d.day[i],open:field(d.o),high:field(d.h),low:field(d.l),close:d.c[i],volume:field(d.v)});
    }
    return rows.length>1 ? rows : null;
  }
  function sessions(rows,range) {
    const moves=[];
    for (let i=Math.max(1,rows.length-range);i<rows.length;i++) {
      const p=rows[i-1],r=rows[i];
      if (!positive(p.close)||!positive(r.close)||!date(p.date)||!date(r.date)||r.date<=p.date) continue;
      moves.push({...r,previous:p.date,move:(r.close/p.close-1)*100});
    }
    return moves.sort((a,b)=>Math.abs(b.move)-Math.abs(a.move)||b.date.localeCompare(a.date)).slice(0,5);
  }
  function matching(filings,day) {
    return filings.filter(f=>f?.filed===day && /^(?:8-K|10-[KQ]|20-F|6-K)(?:\/A)?$/.test(f.form) &&
      /^\d{10}-\d\d-\d{6}$/.test(f.accession));
  }
  if (typeof module!=='undefined' && module.exports) { module.exports={bars,sessions,matching}; return; }
  (window.FynxTerminalPlugins=window.FynxTerminalPlugins||[]).push((T,PG)=>{
    const {el,btn,fmt,tone,signed,ProDesk:K,Studio:X}=T;
    if (!K||!PG||!X) return;
    // op=chart&range=5y serves weekly bars. CHART's range buttons count trading
    // sessions. Keep the weekly series for other desks and request daily here.
    const history=new Map();
    T.dailyChartHistory=async sym=>{
      const hit=history.get(sym);
      if (hit && Date.now()-hit.at<300000) return hit.pending;
      const pending=load(sym);
      history.delete(sym);
      history.set(sym,{at:Date.now(),pending});
      if (history.size>32) history.delete(history.keys().next().value);
      const data=await pending;
      if (!data && history.get(sym)?.pending===pending) history.delete(sym);
      return data;
    };
    async function load(sym) {
      try {
        const d=await T.fnMarket({op:'bars',symbol:sym,interval:'1d'},20000);
        const rows=d?.symbol && d.symbol!==sym ? null : bars(d);
        if (!rows) throw Error('Daily prices unavailable');
        return {rows,source:'Yahoo Finance · adjusted daily bars through '+rows.at(-1).date+' (delayed)'};
      } catch {
        const d=await T.symHistory(sym,'2y').catch(()=>null);
        if (d?.rows?.length) return {...d,source:(d.source||'FYNX')+' · fallback through '+d.rows.at(-1).date};
        return null;
      }
    };
    const recent=[];
    function watch(host,alive,sym) {
      const box=el('details','cb-stories'), bar=el('div','cb-bar'), quotes=el('div','cb-quote-list');
      box.append(el('summary','','Switch chart · Watchlists and recent symbols'),bar,quotes);
      host.append(box);
      if (/^[A-Za-z0-9.^&=-]{1,24}$/.test(sym)) {
        const at=recent.indexOf(sym); if (at>=0) recent.splice(at,1);
        recent.unshift(sym); recent.length=Math.min(12,recent.length);
      }
      let version=0, page=0;
      const draw=async ()=>{
        const serial=++version;
        if (!box.open) return;
        const lists=X.watchSymbols?.()||[];
        const picker=el('select','cb-sel');
        picker.setAttribute('aria-label','Chart quote list');
        lists.forEach((l,i)=>picker.append(new Option(l.name,i)));
        picker.append(new Option('Recently charted','recent'));
        if (T.portfolioHoldings) picker.append(new Option('Tracked portfolio','portfolio'));
        picker.value=bar.querySelector('select')?.value || (lists.length?'0':'recent');
        picker.onchange=()=>{page=0;draw();};
        const symbols=[...new Set(picker.value==='recent'?recent:picker.value==='portfolio'?
          T.portfolioHoldings().map(h=>h.symbol):lists[+picker.value]?.syms||[])];
        const size=10;
        page=Math.min(page,Math.max(0,Math.ceil(symbols.length/size)-1));
        const visible=symbols.slice(size*page,size*(page+1));
        const prev=btn('←','cb-btn',()=>{page--;draw();},'Previous quotes');
        const next=btn('→','cb-btn',()=>{page++;draw();},'Next quotes');
        prev.disabled=page===0;next.disabled=(page+1)*size>=symbols.length;
        bar.replaceChildren(picker);
        if (symbols.length>size) bar.append(prev,el('span','',page+1+' / '+Math.ceil(symbols.length/size)),next);
        bar.append(el('span','cb-meta','Delayed quotes · select a symbol to switch'));
        quotes.replaceChildren(el('p','cb-meta',visible.length?'Checking quotes…':'This list is empty.'));
        if (!visible.length) return;
        await X.wantQuotes(visible).catch(()=>false);
        if (version!==serial||!alive()||!box.open) return;
        quotes.replaceChildren();
        for (const s of visible) {
          const b=btn('','cb-btn',()=>PG.replaceTopArg(s),'Switch chart to '+s),q=X.quote(s);
          const when=Number.isFinite(Date.parse(q?.asOf))?new Date(q.asOf).toISOString().slice(0,16).replace('T',' ')+' UTC':'Time unavailable';
          b.disabled=s===sym; b.setAttribute('aria-current',String(b.disabled));
          b.append(el('b','',s),el('span',tone(q?.changePercent),signed(q?.changePercent,2,'%')),
            el('span','',q?X.fmtPx(s,q.price):'—'),el('span','',q?.currency||''),el('small','',q?when:'Quote unavailable'));
          b.title=q?.source || 'FYNX market snapshot'; quotes.append(b);
        }
      };
      box.ontoggle=draw;
    }
    T.chartContext=(host,alive,sym)=>{
      watch(host,alive,sym);
      const box=el('details','cb-stories'), out=el('div');
      box.append(el('summary','','Largest moves and same-day filings'),out);
      box.hidden=true;host.append(box);
      let current=[],rev=0;
      const show=async()=>{
        const token=++rev;
        if (!box.open||box.hidden) return;
        const t=el('table','cb-mat cb-moves'), head=el('tr'), wrap=el('div','cb-scroll');
        for (const h of ['Session','Change','Close','Volume','SEC filings on this date']) head.append(el('th','',h));
        t.append(head);
        const cells=current.map(r=>{
          const tr=el('tr'), cell=el('td','','Checking…');
          tr.append(el('th','',r.date),el('td',tone(r.move),signed(r.move,2,'%')),el('td','',fmt(r.close,T.digitsOf(sym))),
            el('td','',positive(r.volume)?fmt(r.volume,0):'—'),cell);
          tr.title='Previous close · '+r.previous;
          t.append(tr); return {cell,r};
        });
        wrap.tabIndex=0;wrap.setAttribute('role','region'); wrap.setAttribute('aria-label','Largest price moves and filings');
        wrap.append(t);
        out.replaceChildren(wrap,el('p','cb-meta','Largest absolute changes from the preceding close in this range. SEC filings may have arrived after the close. Matching dates do not establish a cause.'));
        if (!cells.length) {out.replaceChildren(el('p','cb-meta','No comparable sessions.')); return;}
        let sub=null;
        const eligible=/^[A-Za-z][A-Za-z.-]{0,9}$/.test(sym);
        try {
          if (eligible) {
            const cik=Number((await K.company(sym)).cik);
            if (token!==rev||!alive()||!box.open) return;
            if (Number.isSafeInteger(cik)&&cik>0) sub=await K.once('issuer:'+cik,
              ()=>K.research({action:'filings',cik},d=>d?.cik===cik&&Array.isArray(d.filings)));
          }
        } catch { /* Prices stay available when the SEC directory or filing service is down. */ }
        if (token!==rev||!alive()||!box.open) return;
        const earliest=sub?.filings.map(f=>f?.filed).filter(date).sort()[0];
        for (const {cell,r} of cells) {
          const matches=matching(sub?.filings||[],r.date);
          cell.replaceChildren();
          if (!matches.length) cell.textContent=!eligible?'Not applicable':!sub?'Filings unavailable':r.date<earliest?'Outside filing history':'No match in recent reports';
          for (const f of matches) {
            const title=Array.isArray(f.items)?f.items.map(x=>x.title).filter(Boolean).join(' · '):'';
            cell.append(T.link(f.form+(title?' · '+title:'')+' ↗',window.FynxProDesk.filingURL(sub.cik,f.accession)));
          }
        }
        if (sub) out.append(el('p','cb-meta','SEC EDGAR · recent 8-K, 10-Q, 10-K, 6-K and 20-F filings and amendments.'),PG.go('All filings','filings',String(sub.cik)));
      };
      box.ontoggle=show;
      return (rows,range,mode)=>{
        current=sessions(rows,range); box.hidden=mode!=='price'; show();
      };
    };
  });
})();
