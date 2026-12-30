/* Professional SEC monitor. Preserve accession identity when pivoting between
 * wires, issuer history and the original EDGAR document. */
(function(root) {
  'use strict';
  const current = r=>/^[86]-K/.test(r.form);
  const reg = r=>/^[SF]-[13]/.test(r.form);
  const notice = r=>reg(r) || /^(EFFECT|RW|POS AM)/.test(r.form);
  const prospectus = r=>/^(424B|FWP)/.test(r.form);
  const flag = r=>r.tags?.some(t=>['Equity line','Variable conversion','Warrants','Convertible'].includes(t));
  const types = {
    secw:['Current reports',current],
    offr:['Offerings',r=>notice(r) && r.form!=='EFFECT' || prospectus(r) || current(r) && (r.items.includes('3.02') || r.tags?.length)],
    efct:['Registrations',notice],
    '13dg':['Ownership',r=>/^SCHEDULE 13[DG]/.test(r.form)],
    f144:['Proposed sales',r=>/^144/.test(r.form)],
    shlf:['Shelf history',r=>/^[SF]-3/.test(r.form)],
    dlst:['Listing notices',r=>/^25/.test(r.form) || r.items.includes('3.01')],
    toxf:['Financing terms',flag]
  };
  const notes = {
    secw:'8-K items come from EDGAR. Foreign issuer reports on Form 6-K may have no item codes.',
    offr:'Offering documents and current reports with matched terms or item 3.02. Prices, gross amounts and limits are text matches. Verify the security and terms in the filing.',
    efct:'An EFFECT notice records effectiveness. RW is a withdrawal request. A missing notice leaves status unconfirmed.',
    '13dg':'One row per reporting person where available. Co-filers can report overlapping shares. A filing alone does not establish intent.',
    f144:'One row per proposed sale lot where available. A Form 144 notice does not confirm execution.',
    dlst:'Item 3.01 includes compliance issues and transfers. Form 25 can also cover a matured or redeemed security.',
    toxf:'Text matches in the opening of filings. Check conversion formulas, rights and outstanding amounts in the linked source.'
  };
  function valid(r) {
    return r && Number.isInteger(r.cik) && r.cik>0 && r.cik<1e10 && /^\d{10}-\d{2}-\d{6}$/.test(r.acc)
      && /^\d{4}-\d\d-\d\d$/.test(r.day) && typeof r.form==='string' && typeof r.name==='string'
      && Array.isArray(r.items) && Array.isArray(r.symbols);
  }
  function indexFallback(d) {
    const rows=[];
    for (const [day,entries] of Object.entries(d.days || {})) {
      const groups=new Map();
      for (const [cik,name,form,,acc] of entries) {
        if(!/^(8-K|6-K|SCHEDULE 13[DG]|144|[SF]-[13]|424B|EFFECT|RW|FWP|POS AM|25)/.test(form)) continue;
        if(!groups.has(acc)) groups.set(acc,[]);
        groups.get(acc).push({cik,name,form,acc,day,symbols:d.tickers?.[cik] || [],items:[]});
      }
      for (const parties of groups.values()) {
        // The daily index does not specify issuer vs reporting owner. Leave
        // ambiguous joint filings unassigned instead of guessing by CIK order.
        const listed=parties.filter(p=>p.symbols.length), r=listed.length===1 ? listed[0] : parties[0];
        if (parties.length>1 && listed.length!==1) {
          r.name=parties.map(p=>p.name).join(' / '); r.symbols=[]; r.ambiguous=true;
        }
        if (!r.ambiguous && /^(144|SCHEDULE)/.test(r.form)) r.party=parties.filter(p=>p!==r).map(p=>p.name).join(', ');
        rows.push(r);
      }
    }
    return {generatedAt:d.generatedAt,rows,fallback:true};
  }
  const newest=(a,b)=>b.day.localeCompare(a.day) || (b.accepted || '').localeCompare(a.accepted || '') || b.acc.localeCompare(a.acc);
  function registrations(rows) {
    const groups=new Map();
    for(const r of rows.slice().sort(newest).reverse()) {
      if (!r.file || !/^333-\d+(?:-\d+)?$/.test(r.file) || !notice(r) && !prospectus(r)) continue;
      const id=r.cik+'|'+r.file;
      if(!groups.has(id)) groups.set(id,{file:r.file,cik:r.cik,docs:[],amendments:0,supplements:0});
      const g=groups.get(id); g.docs.unshift(r);
      if(reg(r)) {
        if(!g.reg || g.reg.form.endsWith('/A')) g.reg=r;
        if(r.form.endsWith('/A')) g.amendments++;
        if(r.form.endsWith('ASR') && g.reg===r) g.effective=r.day;
      }
      if (r.form==='POS AM') g.amendments++;
      if (r.form==='EFFECT' && r.registration!=='POS AM') {
        g.hasEffect=true;
        if(!g.effective && r.effective) g.effective=r.effective;
      }
      if (r.form==='RW') g.request=r.day;
      if (r.form.startsWith('424B')) g.supplements++;
    }
    return [...groups.values()].map(g=>{
      g.status=g.request ? 'RW filed' : g.effective || g.hasEffect ? (g.reg?.form.endsWith('ASR') ? 'Automatic' : 'EFFECT') : 'Unconfirmed';
      if(g.effective && /^[SF]-3/.test(g.reg?.form)) {
        const d=new Date(g.effective+'T00:00:00Z');
        d.setUTCFullYear(d.getUTCFullYear()+3);
        if(d.getUTCDate()!==Number(g.effective.slice(-2))) d.setUTCDate(0);
        g.review=d.toISOString().slice(0,10);
      }
      return g;
    }).sort((a,b)=>newest(a.docs[0],b.docs[0]));
  }
  function expand(rows,key) {
    return rows.filter(types[key][1]).flatMap(r=>{
      if (key==='13dg' && r.persons?.length) return r.persons.map(p=>({...r,...p}));
      if (key==='f144' && r.lots?.length) return r.lots.map(p=>({...r,...p,percent:p.outstanding>0 && Number.isFinite(p.shares) ? p.shares/p.outstanding*100 : null}));
      return [r];
    });
  }
  function match(r,q,cap,unknown) {
    if(cap && !(r.cap>0 ? r.cap<cap : unknown)) return false;
    if(!q) return true;
    const text=[...r.symbols,r.name,r.cik,r.party,r.broker,r.file,r.form,r.acc,...r.items,...(r.tags || []),
      ...(r.persons || []).map(p=>p.party),...(r.lots || []).map(l=>l.broker)].join(' ').toLowerCase();
    return text.includes(q.toLowerCase());
  }
  const core={valid,indexFallback,registrations,expand,match};
  if (typeof module!=='undefined' && module.exports) { module.exports=core; return; }
  (root.FynxTerminalPlugins=root.FynxTerminalPlugins || []).push((T,PG)=>{
    const K=T.ProDesk, U=T.WireKit;
    if(!PG || !U) return;
    const {el,btn}=T, {num,stamp,note,bar,badge,panel,input,nav,table,page}=U;
    const code=k=>k.toUpperCase(), label=r=>r.symbols[0] || 'CIK '+r.cik;
    const link=r=>root.FynxProDesk.filingURL(r.cik,r.acc);
    const company=r=>r.ambiguous ? 'Joint filing' : K.goLink(label(r),'shlf',String(r.cik),'Shelf history for '+r.name);
    const money=v=>Number.isFinite(v)?'$'+num(v,5):'—';
    const pct=v=>Number.isFinite(v)?num(v,4)+'%':'—';
    const source=['Source',link,r=>K.ext('EDGAR',link(r),'Open '+r.form+' · '+r.name)];
    const filed=['Filed',r=>r.day,(r,v)=>{const t=el('span','wm-date',v); if(r.accepted) t.title='Accepted '+r.accepted+' ET';return t;},'l'];
    const form=['Form',r=>r.form,r=>K.ext(r.form.replace('SCHEDULE ',''),link(r)),'l'];
    const issuer=['Issuer',r=>r.name,(r,v)=>{const n=el('span','wm-name',v);n.title=v;return n;},'l'];
    const symbol=['Ticker',label,company,'l'];
    const usd=(name,k)=>[name,r=>r[k],(_,v)=>money(v)];
    const info=(name,k)=>[name,r=>r[k],null,['broker','security','relationship'].includes(k)?'l wm-wrap':'l'];
    const amount=(name,k)=>[name,r=>r[k],(_,v)=>num(v)];
    const ratio=(name,k)=>[name,r=>r[k],(_,v)=>pct(v)];
    const tags=r=>r.tags?.join(' · ') || (r.items.includes('3.02')?'Unregistered sale':r.description || '');
    const phase=r=>r.form==='EFFECT'?'EFFECT':r.form==='RW'?'RW filed':r.form.endsWith('ASR')?'Automatic':r.form.endsWith('/A') || r.form==='POS AM'?'Amendment':'Filed';
    const state=r=>[r.blocker?'Blocker':null,r.exit?'Exit language':null,r.pct!=null && r.pct<=5?'≤5%':null].filter(Boolean).join(' · ');
    function detail(k,r,titles) {
      switch(k) {
        case 'secw':return r.items.map(i=>[i,titles[i]].filter(Boolean).join(' ')).join(' · ') || (/^6/.test(r.form)?'Foreign report':'No item data');
        case '13dg':case 'f144':return r.party || 'See filing';
        case 'efct':return [phase(r),r.registration,r.file].filter(Boolean).join(' · ');
        case 'dlst':return r.items.includes('3.01')?'3.01 Listing notice':r.form.includes('NSE')?'Exchange notice':'Issuer notice';
        case 'shlf':return r.file || 'Open history';
        default:return tags(r) || (/^424B/.test(r.form)?'Prospectus':r.form==='FWP'?'Free writing prospectus':phase(r));
      }
    }
    const describe=(k,titles)=>[({'13dg':'Reported by',f144:'Seller',secw:'Items',efct:'Notice',dlst:'Event',shlf:'File number'})[k] || 'Terms',r=>detail(k,r,titles),
      (r,v)=>{const n=el('span','wm-detail',v); n.title=v; if (r.items.includes('3.01') || r.items.includes('4.02') || r.tags?.includes('Variable conversion')) n.classList.add('wm-warn');return n;},'l'];
    const offerCols=[usd('Offer','price'),info('Unit','unit'),['vs last',r=>r.unit==='share' && r.symbols.length===1 && r.price>0 && r.last>0 ? 100*(r.price/r.last-1) : null,(_,v)=>pct(v)],usd('Gross stated','gross'),usd('Limit stated','limit')];
    const extras={
      offr:offerCols,toxf:offerCols,efct:[info('Effective','effective'),info('File number','file'),['Amended',r=>r.form.endsWith('/A')?'Yes':'—']],
      '13dg':[ratio('% class','pct'),amount('Shares','shares'),info('Event','event'),['Flags',state],info('Class','security')],
      f144:[info('Relationship','relationship'),amount('Units','shares'),usd('Value','value'),ratio('% out','percent'),info('Proposed','saleDate'),info('Broker','broker'),info('Class','security')]
    };
    const moreCols=[usd('Last','last'),ratio('Day','change'),amount('Volume','volume'),usd('Cap','cap'),info('Accepted ET','accepted'),info('CIK','cik'),source];
    function filterOptions(k,titles) {
      const all=['','All'];
      if (k==='secw') return [all,...Object.entries(titles).sort().map(([i,t])=>[i,i+' '+t]),['6-K','6-K']];
      if (k==='efct') return [all,...['EFFECT','Automatic','Filed','Amendment','RW filed'].map(t=>[t,t])];
      if (k==='offr' || k==='toxf') return [all,...['Prospectuses','Registrations','Current reports','ATM','Equity line','Variable conversion','PIPE','Warrants','Convertible','Resale','Private placement','Registered direct'].map(v=>[v,v])];
      if (k==='13dg') return [all,['13D','13D'],['13G','13G'],['flags','Blocker or exit'],['small','At or below 5%']];
      if (k==='dlst') return [all,['3.01','Item 3.01'],['25','Form 25'],['25-NSE','Exchange notice']];
      return [all,['144','Form 144'],['144/A','Amendments']];
    }
    function filter(k,r,v) {
      if (!v) return true;
      if (k==='efct') return phase(r)===v;
      if (k==='13dg') return v==='flags'? r.blocker || r.exit : v==='small'?r.pct!=null && r.pct<=5:r.form.includes(v);
      if (v==='Prospectuses') return prospectus(r);
      if (v==='Registrations') return notice(r);
      if (v==='Current reports') return current(r);
      return r.items.includes(v) || r.form===v || v==='6-K' && r.form==='6-K/A' || r.tags?.includes(v);
    }
    async function issuerHistory(id){
      const cik=/^\d{1,10}$/.test(id) ? +id : Number((await K.company(id)).cik);
      return K.once('capital:'+cik,()=>K.research({action:'capital',cik},a=>a?.cik===cik && Array.isArray(a.rows)),600000);
    }
    function lookup(value) {
      const field=input('Ticker or CIK',value,()=>{}); field.type='text'; field.required=true;
      field.pattern='[A-Za-z0-9.\\-]{1,10}'; field.autocapitalize='characters';
      const f=el('form','pd-bar wm-lookup'), submit=el('button','fx-ql-btn','Shelf history');
      submit.type='submit'; f.append(field,submit);
      f.onsubmit=e=>{e.preventDefault();PG.open('shlf',field.value.trim().toUpperCase());};return f;
    }
    async function snapshot() {
      const url=T.TDATA.replace('/terminal-data/','/sec-wires-data/')+'wires.json';
      try {
        const d=await T.getJSON(url,{timeout:15000,bust:true});
        if(d?.version===1 && d.rows?.some(valid) && Number.isFinite(Date.parse(d.generatedAt))) return d;
      } catch(_) { /* Older deployments can still show the EDGAR index. */ }
      const d=await K.branch('market-discovery-data','filings.json');
      if (!d?.days) throw Error('Missing index');
      return indexFallback(d);
    }
    function quotes(data) {
      const map=new Map(), s=data?.stocks;
      if(!Array.isArray(s?.fields)) return map;
      const ix=Object.fromEntries(s.fields.map((f,i)=>[f,i]));
      for(const row of s.rows || []) map.set(String(row[ix.symbol]).replace('.', '-'),{last:row[ix.price],change:row[ix.changePct],volume:row[ix.volume],cap:row[ix.marketCap]});
      return map;
    }
    const tabs=[['wall','Six panels'],...Object.keys(types).map(k=>[k,code(k)])];
    async function render(host,arg,alive,key) {
      const w=page(host,code(key),key==='secw'?'SEC filing monitor':types[key][0],'EDGAR · public companies');
      const s=PG.pageState(key) || {};
      if (!s.tab) Object.assign(s,{tab:key==='secw'?'wall':key,days:3,cap:0,unknown:true,q:String(arg || ''),filter:''});
      s.details ||= {};
      const controls=bar(), views=el('div'), status=K.status(w,'Reading SEC filings…'), out=el('div','wm-stack');
      controls.classList.add('wm-controls'); w.prepend(controls,views); w.append(out);
      let data, rows=[], dates=[], busy=false;
      const query=input('Ticker, issuer or filer',s.q,v=>{s.q=v; draw();});
      // A command argument or Enter is explicit. Never submit partial search text to the issuer service.
      const ticker=v=>/^[a-z0-9][a-z0-9.-]{0,9}$/i.test(v) ? v.toUpperCase() : '';
      if(s.pinned===undefined)s.pinned=ticker(s.q);
      query.onkeydown=e=>{
        if(e.key==='Enter' && s.tab==='wall'){e.preventDefault();s.pinned=ticker(s.q);draw();}
      };
      function issuerTile(grid,id){
        const c=panel('SHLF · '+id,null,K.goLink('Open ↗','shlf',id,'Open shelf history for '+id));
        const box=el('div');box.append(note('Reading issuer history…'));c.append(box);grid.append(c);
        issuerHistory(id).then(d=>{
          if(!alive() || !c.isConnected)return;
          const regs=registrations(d.rows.filter(r=>valid(r) && r.cik===d.cik)).filter(g=>types.shlf[1](g.reg || {}));
          box.replaceChildren(table('Issuer shelf history',regs,[
            ['File number',g=>g.file,g=>K.ext(g.file,link(g.reg)),'l'],['Filed',g=>g.reg.form.endsWith('/A')?null:g.reg.day],info('Effective','effective'),amount('424B','supplements')
          ],{sort:false,empty:'No S-3 or F-3 registration found in recent history.'}),note(d.name+' · '+num(d.count)+' filings checked'));
        }).catch(e=>{if(alive() && c.isConnected)box.replaceChildren(note(K.why(e)));});
      }
      const refresh=btn('Refresh','fx-ql-btn',()=>load(true));
      function toolbar(){
        const keep=el('label','','Keep unknown caps'), box=el('input'); box.type='checkbox';box.checked=s.unknown;
        box.onchange=()=>{s.unknown=box.checked;draw();};keep.prepend(box);
        controls.replaceChildren(query,K.select('Filing days',[1,3,5,10].map(n=>[n,n+'D']),s.days,v=>{s.days=+v;draw();}),
          K.select('Cap',[[0,'All'],[2e9,'Under $2B'],[1e10,'Under $10B']],s.cap,v=>{s.cap=+v;toolbar();draw();}),
          ...(s.cap ? [keep] : []),refresh,lookup(''));
        views.replaceChildren(nav(tabs,s.tab,k=>{
          if(k==='shlf') return PG.open(k);
          s.tab=k; s.filter=''; toolbar(); draw();
        }));
      }
      function draw(){
        if(!data) return;
        const from=dates[Math.min(s.days,dates.length)-1];
        const list=rows.filter(r=>r.day>=from && match(r,s.q,s.cap,s.unknown));
        out.replaceChildren();
        if(s.tab==='wall') {
          const grid=el('div','wm-six');out.append(grid);
          for(const k of Object.keys(types).slice(0,6)) {
            if(k==='shlf' && s.pinned && s.pinned===ticker(s.q)){issuerTile(grid,s.pinned);continue;}
            const group=list.filter(types[k][1]), action=btn('Open ↗','pd-link',()=>{
              if(k==='shlf') return PG.open(k,group[0] ? String(group[0].cik):undefined);
              s.tab=k; s.filter='';toolbar();draw();
            },'Open '+types[k][0]);
            const c=panel(code(k)+' · '+(k==='shlf'?'Recent shelf filings':types[k][0]),group.length,action);
            const cols=[symbol,form,describe(k,data.titles || {}),['ET / date',r=>r.accepted || r.day,(r,d)=>d.length>10 && d.startsWith(dates[0]) ? d.slice(11,16) : r.day.slice(5)]];
            c.append(table(types[k][0],group,cols,{sort:false,limit:12,empty:'No filings in this selection.'}));
            if(k==='shlf')c.append(note('Filter by ticker and press Enter for issuer history.'));
            grid.append(c);
          }
        } else {
          const k=s.tab, hits=expand(list,k).filter(r=>filter(k,r,s.filter));
          const c=panel(types[k][0],hits.length,K.select('Show',filterOptions(k,data.titles || {}),s.filter,v=>{s.filter=v;draw();}));
          const inspect=r=>{
            if(r.read || r.ambiguous) return r.read ? 'Read' : '—';
            const b=btn('Read','pd-link',async()=>{
              b.disabled=true;b.textContent='Reading…';
              try {
                const result=await K.once('terms:'+r.cik+':'+r.acc,()=>K.research({action:'terms',cik:r.cik,accession:r.acc},
                  a=>a?.acc===r.acc && a.cik===r.cik && a.form===r.form && a.read));
                const row=rows.find(x=>x.acc===r.acc && x.cik===r.cik);
                if(row && alive()){s.details[r.acc]=result;Object.assign(row,result);draw();}
              } catch(_){b.textContent='Retry';b.disabled=false;}
            },'Read details for '+r.name);return b;
          };
          const cols=[symbol,filed,form,issuer,describe(k,data.titles || {}),['Detail',r=>r.read?'Read':'',inspect],...(extras[k] || []),...moreCols];
          c.append(note(notes[k]),table(types[k][0],hits,cols,{file:k,empty:'No matches in this selection. Try more filing days or clear the filters.'}));out.append(c);
        }
        out.append(bar(PG.go('Full-text search','fsearch'),PG.go('Insider buys','insiders'),PG.go('IPO calendar','ipocal'),PG.go('Deals','deals')),
          note('Filing days count available SEC dates. Prices are delayed scanner snapshots for the first listed symbol. Only single-symbol, per-share offers are compared. A dash means unavailable.'));
      }
      async function load(manual){
        if(busy || !alive())return;
        busy=true; refresh.disabled=true;
        try {
          const [d,sc]=await Promise.all([snapshot(),Promise.resolve().then(()=>T.loadScanner()).catch(()=>null)]);
          if(!alive())return;
          const prices=quotes(sc);
          const next=d.rows.filter(valid).sort(newest);
          if(!next.length || data && (next[0].day<dates[0] || d.fallback && !data.fallback || Date.parse(data.generatedAt)>Date.parse(d.generatedAt))) throw Error('No newer data');
          const changed=data?.generatedAt!==d.generatedAt || data?.fallback!==d.fallback || s.priceDate!==sc?.stocks?.asOf;
          s.priceDate=sc?.stocks?.asOf;
          data=d;
          dates=[...new Set(next.map(r=>r.day))];
          rows=next.map(r=>{
            const local=s.details[r.acc];
            const cached=!r.read && local?.cik===r.cik && local.form===r.form ? local : null;
            return {...r,...cached,...prices.get(r.symbols[0]?.replace('.','-'))};
          });
          const age=Date.now()-Date.parse(d.generatedAt);
          status.textContent=[d.fallback?'Daily index only · terms, item codes and filing times unavailable':d.paused?'SEC refresh paused':d.incomplete?.length?'Partial SEC search · '+d.incomplete.length+' dates incomplete':age>3600000?'Cached SEC snapshot':'SEC snapshot',
            stamp(d.generatedAt),dates.at(-1)+' – '+dates[0],num(rows.length)+' filings',d.remaining?num(d.remaining)+' awaiting detail':null,
            'Prices '+stamp(sc?.stocks?.asOf)+(sc?.stocks?.stale?' · cached':'')].filter(Boolean).join('  ·  ');
          if(changed || manual) draw();
        } catch(_) {
          if(alive()) status.textContent=data?'Refresh unavailable. Showing saved results from '+stamp(data.generatedAt):'SEC files unavailable. Retry or use the company filing search.';
          if(alive() && !data) out.replaceChildren(PG.go('Company filings','filings'));
        } finally {busy=false;refresh.disabled=false;}
      }
      toolbar(); await load();
      if(!alive())return;
      U.poll(host,alive,()=>load(),5);
    }

    async function shelf(host,arg,alive) {
      const w=page(host,'SHLF','Issuer financing history','SEC file numbers · registration documents and prospectuses');
      const id=String(arg || 'MARA').trim().toUpperCase(), s=PG.pageState('shlf') || {};
      w.append(bar(lookup(id),PG.go('SEC monitor','secw'),PG.go('Offerings','offr')));
      const st=K.status(w,'Reading issuer submissions…');
      let d,cik;
      try {
        d=await issuerHistory(id);cik=d.cik;
      } catch(e) {
        if(alive()){
          st.textContent=K.why(e); w.append(PG.go('View company filings','filings',id),btn('Retry','fx-ql-btn',()=>PG.rerender()));
        }
        return;
      }
      if(!alive())return;
      const sym=d.symbols?.[0], title=(sym || 'CIK '+cik)+' · '+d.name;
      PG.setHead('SHLF',title,'Issuer financing history');
      st.textContent=`SEC submissions · ${num(d.count)} filings checked since ${d.since || 'unknown'} · ${stamp(d.fetchedAt)}${d.older?' · Earlier history excluded':''}`;
      const rows=d.rows.filter(r=>valid(r) && r.cik===cik).sort(newest);
      const groups=registrations(rows), shelves=groups.filter(g=>types.shlf[1](g.reg || {}));
      const other=groups.filter(g=>!shelves.includes(g));
      const tabs=el('div'), out=el('div','wm-stack');
      w.append(bar(sym && PG.go('Security','des',sym),sym && PG.go('Price chart','chart',sym),PG.go('All filings','filings',String(cik)),
        K.ext('SEC profile','https://www.sec.gov/edgar/browse/?CIK='+cik)),tabs,out);
      const labels=[['shelf','Shelf & other registrations'],['offr','Offerings'],['atm','ATM'],['warrant','Warrants'],['convert','Convertibles'],['sources','Sources']];
      s.view ||= 'shelf'; s.file ||= (shelves[0] || other[0])?.file;
      s.scenarios ||= {}; s.terms ||= {};
      let run=0;
      function scenario(g) {
        const box=panel('Capacity worksheet · '+g.file), fields=bar(), result=el('strong','wm-result');
        const model=s.scenarios[g.file] ||= {};
        const update=()=>{
          const {limit,used}=model;
          result.textContent=limit && used && +limit>=0 && +used>=0 && Number.isFinite(+limit-+used)
            ? (+used>+limit?'Over stated limit · '+money(used-limit):'Remaining · '+money(limit-used)) : 'Enter both amounts';
        };
        for(const [key,name] of [['limit','Registered USD'],['used','Confirmed use USD']]) {
          const l=el('label','',name), f=el('input'); f.type='number'; f.min='0'; f.step='any';f.inputMode='decimal';f.value=model[key] || '';
          f.oninput=()=>{model[key]=f.value; update();};l.append(f); fields.append(l);
        }
        update(); fields.append(result);box.append(fields,note('Use confirmed amounts from the linked filings. Program ceilings may overlap. This worksheet stays in this visit and does not infer sales from prospectuses.'));
        return box;
      }
      function docs(list,name) {
        const view=list.map(r=>({...r,...s.terms[r.acc]}));
        const inspect=r=>{
          if(r.read) return badge('Read');
          const b=btn('Read terms','pd-link',async()=>{
            b.disabled=true; b.textContent='Reading…';
            try {
              s.terms[r.acc]=await K.once('terms:'+cik+':'+r.acc,()=>K.research({action:'terms',cik,accession:r.acc},
                a=>a?.acc===r.acc && a.cik===cik && a.form===r.form && a.read));
              if(alive() && b.isConnected) draw();
            } catch(_) {b.textContent='Retry terms'; b.disabled=false;}
          });return b;
        };
        return table(name,view,[filed,form,info('File number','file'),['Review',r=>r.read?'Read':'',inspect],['Matched terms',r=>tags(r) || '—',null,'l'],
          usd('Offer','price'),info('Unit','unit'),usd('Gross stated','gross'),usd('Limit stated','limit'),source],{file:'issuer-'+cik+'-'+name});
      }
      const groupTable=(name,list)=>{
        const c=panel(name,list.length);
        c.append(table(name,list,[
          ['File number',g=>g.file,g=>btn(g.file,'pd-link'+(g.file===s.file?' wm-active':''),()=>{s.file=g.file;draw();out.querySelector('.wm-selected')?.scrollIntoView({block:'nearest'});})],
          ['Form',g=>g.reg?.form],['Filed',g=>g.reg && !g.reg.form.endsWith('/A') ? g.reg.day:null],info('Effective','effective'),info('3Y review','review'),
          ['Notice',g=>g.status,(g,v)=>badge(v,g.request?'caution':g.review && g.review<new Date().toISOString().slice(0,10)?'wm-dim':g.effective?'good':'')],amount('Amended','amendments'),amount('424B','supplements'),
          ['Latest',g=>g.docs[0].day],['Source',g=>link(g.reg || g.docs[0]),(g,url)=>K.ext('EDGAR',url)]],{file:'registrations-'+cik+'-'+(list===shelves?'shelf':'other')}));
        return c;
      };
      async function draw(){
        const turn=++run;
        tabs.replaceChildren(nav(labels,s.view,v=>{s.view=v;draw();}));out.replaceChildren();
        if(s.view==='shelf') {
          const selected=groups.find(g=>g.file===s.file);
          out.append(note('Choose a file number to review matching documents. A three-year review date is a reminder only. Extensions, replacement shelves and other rules can affect availability.'),
            groupTable('S-3 / F-3 registrations',shelves));
          if(selected) {
            const c=panel('Linked filings · '+selected.file,selected.docs.length); c.classList.add('wm-selected');
            c.append(docs(selected.docs,'linked'),note('Read terms scans the start of the primary filing. Matched limits and proceeds may refer to different transactions. Check EDGAR before using any amount.'));
            out.append(c,scenario(selected));
          }
          if(other.length)out.append(groupTable('Other registrations and unmatched notices',other));
        } else if (s.view==='offr') {
          out.append(docs(rows.filter(r=>prospectus(r) || reg(r) || r.items.includes('3.02')),'offers'));
        } else if (s.view==='sources') {
          out.append(note('Rows join on issuer CIK and the complete 333 file number. Amendments and supplements count documents. An RW filing is a request. A missing EFFECT notice can reflect limited history.'),
            docs(rows,'sources'));
        } else {
          const q={atm:'"at-the-market"',warrant:'warrants',convert:'convertible'}[s.view];
          const msg=K.status(out,'Searching SEC filings for '+q+'…');
          try {
            const h=await K.once('sec-text:'+cik+q,()=>K.research({action:'fulltext',q,cik,forms:'8-K,6-K,S-1,S-3,F-1,F-3,424B3,424B5,FWP'},a=>Array.isArray(a?.hits)));
            if(!alive() || turn!==run)return;
            const matches=new Map(h.hits.map(a=>[a.accession,a]));
            const results=[...matches].map(([acc,a])=>rows.find(r=>r.acc===acc) || {cik,acc,day:a.date,name:d.name,form:a.form,items:[],symbols:d.symbols || []}).filter(valid).sort(newest);
            msg.textContent=`SEC full-text matches for ${q} · first ${h.hits.length} of ${num(h.total)}${h.capped?'+':''} documents, grouped by filing. Mentions may include past transactions or exhibits.`;
            out.append(docs(results,s.view));
          } catch(_) {if(alive() && run===turn) msg.textContent='Text search unavailable. Open Sources to inspect individual filings.';}
        }
      }
      draw();
    }
    for(const [key,[name]] of Object.entries(types)) {
      PG.add(key,key==='secw'?'SEC monitor':name,key==='shlf'?shelf:(host,arg,alive)=>render(host,arg,alive,key));
      T.PAGE_NAMES.push(code(key));
    }
  });
})(typeof window!=='undefined'?window:globalThis);
