/* Compare like-for-like geographic tags from the existing SEC issuer disclosures.
 * The scenario is a mechanical change to one line, with every other sale held fixed. */
(() => {
  'use strict';
  const finite=Number.isFinite;
  const day=v=>typeof v==='string' && /^\d{4}-\d\d-\d\d$/.test(v) && finite(Date.parse(v));
  const value=(y,r)=>finite(r?.value) && r.value>=0 && finite(y?.total) && y.total>0 && r.value<=y.total;
  const match=(y,key)=>y?.rows?.filter(r=>r.member+'|'+r.name===key && value(y,r))||[];
  function compare(companies,key,shock) {
    if (!finite(shock)||shock < -100 || shock > 100) return [];
    const result=[];
    for (const c of companies) {
      if (!/^[A-Z][A-Z0-9.-]{0,9}$/.test(c.ticker)||!Number.isSafeInteger(c.cik)||!day(c.filed)||
          !String(c.url).startsWith('https://www.sec.gov/Archives/edgar/data/'+c.cik+'/')||
          !/\/\d{18}\/[\w.-]+\.html?$/.test(c.url)) continue;
      const [y,prev]=c.years||[], latest=match(y,key), before=match(prev,key);
      if (latest.length!==1||!day(y?.end)||y.end>c.filed) continue;
      const r=latest[0], share=r.value/y.total*100;
      const delta=before.length===1 && day(prev.end) && prev.end<y.end ? share-before[0].value/prev.total*100 : null;
      const link=c.url+(r.anchor?'#'+encodeURIComponent(r.anchor):'');
      result.push({sym:c.ticker,end:y.end,filed:c.filed,amount:r.value,total:y.total,share,delta,link,
        impact:r.value*shock/100,percent:share*shock/100});
    }
    return result.sort((a,b)=>b.share-a.share || a.sym.localeCompare(b.sym));
  }
  if (typeof module!=='undefined' && module.exports) { module.exports={compare}; return; }
  (window.FynxTerminalPlugins=window.FynxTerminalPlugins||[]).push((T,PG)=>{
    if (!PG || !T.ProDesk) return;
    const {el,btn,fmt,signed,tone,ProDesk:K}=T;
    const cash=v=>Math.abs(v)>=1e9?'$'+fmt(v/1e9,2)+'B':'$'+fmt(v/1e6,1)+'M';
    PG.add('exposure','Revenue by country',async (host,arg,alive)=>{
      PG.setHead('EXPOSURE','Revenue by country','Compare geographic revenue reported in annual SEC filings');
      const root=el('section','cb-root'), bar=el('div','cb-bar'), out=el('div'), state=PG.pageState('exposure');
      host.append(root); root.append(el('p','cb-meta','Loading SEC annual disclosures…'));
      const doc=await T.getJSON('/assets/data/company-exposures.json',{timeout:12000}).catch(()=>null);
      if (!alive()) return;
      if (!Array.isArray(doc?.companies)) {
        root.replaceChildren(el('p','cb-meta','Annual disclosures unavailable.'),btn('Retry','cb-btn',()=>PG.rerender())); return;
      }
      const countries=new Map();
      for (const c of doc.companies) for (const r of c.years?.[0]?.rows||[]) {
        if (/^country:[A-Z]{2}$/.test(r.member)&&r.name) countries.set(r.member+'|'+r.name,r.name);
      }
      if (!countries.size) { root.replaceChildren(el('p','cb-meta','No country-level sales disclosed in this snapshot.')); return; }
      const region=el('select','cb-sel');
      region.setAttribute('aria-label','Sales geography');
      for (const [key,name] of [...countries].sort((a,b)=>a[1].localeCompare(b[1]))) region.append(new Option(name,key));
      const wanted='country:'+String(arg||'US').toUpperCase()+'|';
      region.value=countries.has(state.region)?state.region:([...countries.keys()].find(k=>k.startsWith(wanted))||region.options[0].value);
      const shock=el('input','cb-search'), label=el('label','','Hypothetical change in sales (%)');
      shock.type='number'; shock.min='-100'; shock.max='100'; shock.step='any'; shock.id='cb-shock';
      shock.value=state.shock??'0'; label.htmlFor=shock.id; shock.style.maxWidth='110px';
      bar.append(region,label,shock,btn('Reset','cb-btn',()=>{shock.value='0'; draw();}));
      root.replaceChildren(bar,out,PG.sourceNote('Saved SEC annual reports · USD. Each figure uses one country tag and its exact filing label. Companies may use customer, billing or shipping locations and different fiscal years. Missing disclosures are excluded. The scenario holds all other sales fixed and does not estimate profit or share price.'));
      const draw=()=>{
        const key=state.region=region.value;
        state.shock=shock.value;
        const n=shock.valueAsNumber;
        out.replaceChildren();
        shock.setAttribute('aria-invalid',String(!finite(n)||!shock.validity.valid));
        if (!finite(n)||!shock.validity.valid) { out.append(el('p','cb-meta','Enter a percentage from −100 to 100.')); return; }
        const rows=compare(doc.companies,key,n);
        const line=el('div','cb-bar'), meta=el('span','cb-meta',rows.length+' of '+doc.companies.length+' issuers report this geography · sorted by revenue share');
        meta.setAttribute('role','status'); line.append(meta); out.append(line);
        if (!rows.length) return;
        line.append(K.csvBtn('fynx-country-sales.csv',()=>[
          ['Ticker','Fiscal end','Country label','Revenue USD','Total USD','Share %','Change pp','Scenario %','Change USD','Total change %','Filed','SEC'],
          ...rows.map(r=>[r.sym,r.end,countries.get(key),r.amount,r.total,r.share,r.delta,n,r.impact,r.percent,r.filed,r.link])]));
        const t=el('table','cb-mat'), head=el('tr'), wrap=el('div','cb-scroll');
        for (const h of ['Issuer','Fiscal end','Sales','Share of total','YoY share','Scenario Δ','Total Δ','Filed · SEC']) head.append(el('th','',h));
        t.append(head);
        for (const r of rows) {
          const tr=el('tr'), th=el('th'), meter=el('span','cb-meter'), fill=el('i'), cell=el('td'), link=el('td');
          th.append(btn(r.sym,'cb-btn',()=>T.openPage('stmt',r.sym),'Statements for '+r.sym));
          fill.style.width=r.share+'%'; meter.append(fill);cell.append(meter,fmt(r.share,1)+'%');
          link.append(T.link(r.filed+' ↗',r.link));
          tr.append(th,el('td','',r.end),el('td','',cash(r.amount)),cell,el('td',tone(r.delta),signed(r.delta,1,' pp')),
            el('td',tone(r.impact),(r.impact<0?'−':r.impact>0?'+':'')+cash(Math.abs(r.impact))),el('td',tone(r.percent),signed(r.percent,2,'%')),link);
          t.append(tr);
        }
        wrap.tabIndex=0; wrap.setAttribute('aria-label','Reported sales and scenario changes'); wrap.setAttribute('role','region');
        wrap.append(t); out.append(wrap);
      };
      region.onchange=draw; shock.oninput=draw; draw();
    });
    T.PAGE_NAMES.push('EXPOSURE');
  });
})();
