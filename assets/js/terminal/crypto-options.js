/* OVME extends the existing pricing lab to BTC and ETH. Public snapshots only.
 * Calculations use a USD forward, one coin per unit, zero discounting and a fixed
 * premium in USD. Inverse settlement and revaluation of the premium coin differ. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  if (!PG || !T.OptLab || !T.ProDesk) return;
  const {el, btn, svg, finite, OptLab: {black}, QuantLab: {erfc, kpis}, ProDesk: K} = T;
  const {card, note} = T.QuantResearch.ui;
  const {AMBER, UP, DOWN, GREY, px, num, pct} = K;
  const DAY = 86400000, months = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
  const decimal = (x, d = 2) => finite(x) ? x.toFixed(d) : '—';
  const coinSize = x => !finite(x) ? '—' : x > 0 && x < .000001 ? '<0.000001' : x.toLocaleString('en-US',{maximumFractionDigits:6});
  const cdf = x => 0.5 * erfc(-x / Math.SQRT2);
  function chain(data, coin, now) {
    const groups = new Map();
    for (const r of Array.isArray(data) ? data : []) {
      const m = /^(BTC|ETH)-(\d{1,2})([A-Z]{3})(\d\d)-(\d+(?:\.\d+)?)-([CP])$/.exec(r?.instrument_name);
      if (!m || m[1] !== coin || months.indexOf(m[3]) < 0 || !(+m[5] > 0)) continue;
      const expiry = Date.UTC(2000 + +m[4], months.indexOf(m[3]), +m[2], 8), strike = +m[5], at = r.creation_timestamp;
      if (new Date(expiry).getUTCDate() !== +m[2] || expiry <= now || !finite(at) || at > now + 60000 ||
          !finite(r.underlying_price) || r.underlying_price <= 0 || !finite(r.mark_iv) || r.mark_iv <= 0) continue;
      if (!groups.has(expiry)) groups.set(expiry, new Map());
      const group = groups.get(expiry);
      if (!group.has(strike)) group.set(strike, {strike});
      const row = group.get(strike), type = m[6];
      if (row[type]?.at >= at) continue;
      row[type] = {at, forward: r.underlying_price, iv: r.mark_iv, oi: finite(r.open_interest) && r.open_interest >= 0 ? r.open_interest : null,
        mark: finite(r.mark_price) && r.mark_price >= 0 ? r.mark_price : null};
    }
    return [...groups].sort(([a],[b]) => a-b).map(([expiry, group]) => ({expiry, rows: [...group.values()].sort((a,b) => a.strike-b.strike)}));
  }
  function distribution(rows) {
    if (!rows.length || rows.some(r => !finite(r.C?.oi) || !finite(r.P?.oi))) return {};
    let calls = 0, puts = 0, min = Infinity, pain;
    for (const r of rows) {
      calls += r.C.oi; puts += r.P.oi;
      const loss = rows.reduce((sum, q) => sum + (r.strike > q.strike ? q.C.oi : q.P.oi) * Math.abs(r.strike - q.strike), 0);
      if (loss < min) { pain = r.strike; min = loss; }
    }
    return {ratio: calls ? puts / calls : null, pain: calls + puts ? pain : null};
  }
  function model({forward: f, strike: k, days, iv, qty, side, type}) {
    if (![f,k,days,iv,qty].every(v => finite(v) && v > 0) || !['C','P'].includes(type) || ![1,-1].includes(side)) return null;
    const t = days / 365, vol = iv / 100, v = vol * Math.sqrt(t), call = type === 'C', sign = call ? 1 : -1;
    const d1 = Math.log(f / k) / v + v / 2, d2 = d1 - v, pdf = Math.exp(-0.5*d1*d1) / Math.sqrt(2*Math.PI);
    const price = (x, time = t) => black(x, k, time, vol, 1, call);
    const premium = price(f), units = side * qty;
    return {premium, cost: qty * premium, even: k + sign * premium, delta: units * (cdf(d1) - (call ? 0 : 1)),
      gamma: units * pdf / (f * v), vega: units * f * pdf * Math.sqrt(t) / 100,
      theta: units * (price(f, Math.max(0, t - 1 / 365)) - premium), itm: cdf(sign * d2),
      now: x => units * (price(x) - premium), expiry: x => units * (price(x, 0) - premium)};
  }

  // Both charts share an inspectable horizontal scale and keyboard cursor.
  function plot({points, lines, bars, refs = [], label, fmt, choose, height = 238}) {
    const host = el('div', 'pd-plot co-plot'), tip = K.tipBox(host);
    host.tabIndex = 0; host.setAttribute('role', choose ? 'group' : 'img');
    host.setAttribute('aria-label', label + '. Arrow keys inspect points.' + (choose ? ' Enter selects a strike.' : ''));
    const values = lines.flatMap(l => points.map(l.y)).filter(finite);
    const bottom = bars && values.length ? Math.min(...values) : Math.min(0, ...values), top = Math.max(0,...values);
    const pad = (top-bottom)*0.09 || 1, lo = bottom-pad, hi = top+pad;
    const maxOI = bars && (Math.max(0,...bars.flatMap(l => points.map(l.y)).filter(finite)) || 1);
    const xs = points.map(p => p.strike);
    return K.responsive(host, W => {
      const w = W-78, h = height-42, min = xs[0], span = xs.at(-1)-min || 1;
      const X = x => 10 + w*(x-min)/span, Y = y => 16 + h*(hi-y)/(hi-lo);
      const s = svg('svg',{viewBox:'0 0 '+W+' '+height,height,'aria-hidden':true});
      const put = (tag, at, text) => { const e = svg(tag, at); if (text != null) e.textContent = text; s.append(e); return e; };
      for (const v of K.ticks(lo,hi,4)) {
        put('line',{x1:10,x2:w+10,y1:Y(v),y2:Y(v),stroke:v === 0 ? GREY : 'var(--ln2)'});
        put('text',{x:w+15,y:Y(v)+4},fmt(v));
      }
      for (const x of K.ticks(min,min+span,Math.max(2, Math.floor(w/78)))) {
        put('text',{x:Math.max(25,X(x)),y:height-5,'text-anchor':'middle'},num(x));
      }
      if (bars) {
        const bw = Math.max(1,Math.min(8,w/points.length*0.37));
        for (const p of points) bars.forEach((l,i) => {
          const v = l.y(p);
          if (finite(v)) put('rect',{x:X(p.strike)+(i-1)*bw,y:16+h*(1-v/maxOI),width:bw,height:h*v/maxOI,fill:l.color,opacity:0.65});
        });
      } else {
        for (const [fn,color] of [[Math.max,UP],[Math.min,DOWN]]) {
          const area = points.map(p => X(p.strike)+','+Y(fn(0,lines[0].y(p))));
          put('polygon',{points:[X(min)+','+Y(0),...area,X(xs.at(-1))+','+Y(0)].join(' '),fill:color,opacity:0.2});
        }
      }
      for (const [v,color] of refs) if (v >= min && v <= min+span) put('line',{x1:X(v),x2:X(v),y1:12,y2:16+h,stroke:color,'stroke-dasharray':'3 4'});
      for (const l of lines) {
        let path = '', pen = false;
        for (const p of points) { const v = l.y(p); if (!finite(v)) { pen = false; continue; } path += (pen?'L':'M')+X(p.strike)+','+Y(v); pen = true; }
        put('path',{d:path,stroke:l.color,'stroke-width':2,fill:'none','stroke-dasharray':l.dash?'4 4':''});
      }
      const cursor = put('line',{y1:10,y2:h+16,stroke:GREY,visibility:'hidden'});
      let index = Math.floor(points.length/2);
      const show = i => {
        index = Math.max(0,Math.min(points.length-1,i)); const p = points[index], x = X(p.strike);
        cursor.setAttribute('x1',x); cursor.setAttribute('x2',x); cursor.setAttribute('visibility','visible');
        tip.show(x,6,px(p.strike),[...lines,...(bars||[])].map(l=>[l.color,(l.fmt||fmt)(l.y(p)),l.name]),W);
      };
      const read = e => { const x = e.clientX-s.getBoundingClientRect().left; show(xs.reduce((i,v,j) => Math.abs(X(v)-x)<Math.abs(X(xs[i])-x)?j:i,0)); };
      s.onpointermove = read; s.onpointerleave = host.onblur = () => { tip.hide(); cursor.setAttribute('visibility','hidden'); };
      if (choose) s.onclick = e => { read(e); choose(points[index]); };
      host.onkeydown = e => {
        if (e.key === 'Enter' && choose) choose(points[index]);
        else if (['ArrowLeft','ArrowRight'].includes(e.key)) { e.preventDefault(); show(index+(e.key === 'ArrowLeft'?-1:1)); }
      };
      host.querySelector('svg')?.remove(); host.prepend(s);
    });
  }

  async function options(host, arg, alive) {
    const coin = String(arg || 'BTC').toUpperCase().replace(/[-\/]?USD$/, '');
    const w = K.page(host,'OVME','Crypto options','Deribit · Black-76 scenarios in USD');
    w.classList.add('co-page');
    const nav = el('div','pd-bar');
    nav.append(PG.pageTabs([['BTC','Bitcoin'],['ETH','Ether']],coin,c => PG.replaceTopArg(c)),
      btn('Refresh chain','fx-ql-btn',() => PG.rerender()),PG.go('Equity options','options'), PG.go('Pricing lab','optlab'));
    w.append(nav);
    if (!['BTC','ETH'].includes(coin)) return K.status(w,'Choose BTC or ETH to load a listed chain.');
    const status = K.status(w,'Reading the '+coin+' option chain from Deribit…');
    let groups;
    try {
      const response = await T.getJSON('https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency='+coin+'&kind=option',{timeout:15000});
      groups = chain(response.result,coin,Date.now());
    } catch(e) { T.report('deribit-chain',e); }
    if (!alive()) return;
    if (!groups?.length) { status.textContent = 'No usable '+coin+' chain from Deribit. Check availability and refresh.'; return; }
    const date = t => new Date(t).toISOString().slice(0,10);
    let group = groups.reduce((a,b) => Math.abs(b.expiry-Date.now()-30*DAY) < Math.abs(a.expiry-Date.now()-30*DAY) ? b : a);
    const state = {qty:1,side:1,type:'C'};
    const fields = el('div','pd-bar co-fields'), metrics = el('div'), grid = el('div','co-grid'), plots = el('div','co-plots'), ladder = el('div','co-chain');
    grid.append(plots,ladder); w.append(fields,metrics,grid);
    const payoff = el('div'), smile = el('div');
    plots.append(payoff,smile);
    let row, inputs, table;
    const nearest = () => group.rows.reduce((a,b) => Math.abs(b.strike-(b.C||b.P).forward) < Math.abs(a.strike-(a.C||a.P).forward) ? b : a);
    function selectRow(r, type = state.type) {
      row = r; state.type = type;
      table.querySelectorAll('button').forEach((b,i) => b.setAttribute('aria-pressed', String(group.rows[i] === r)));
      if (!r[type]) {
        fields.querySelector('select[data-type]').value = type;
        inputs.strike.value=String(r.strike);
        inputs.forward.value=inputs.iv.value='';
        metrics.replaceChildren(); payoff.replaceChildren();
        status.textContent='No '+(type==='C'?'call':'put')+' quote at '+px(r.strike)+'. Choose another strike or type.';
        return;
      }
      const quote = row[state.type];
      Object.assign(state,{forward:quote.forward,strike:row.strike,iv:quote.iv,days:Math.max(0,(group.expiry-Date.now())/DAY)});
      for (const [k,i] of Object.entries(inputs)) i.value = String(+state[k].toFixed(k==='days'?4:6));
      fields.querySelector('select[data-type]').value = state.type;
      const b = table.querySelector('[aria-pressed=true]');
      requestAnimationFrame(() => { if (b?.isConnected) table.scrollTop += b.getBoundingClientRect().top - table.getBoundingClientRect().top - table.clientHeight/2; });
      render();
    }
    function render() {
      const q = row[state.type], m = model(state);
      if(!q) return;
      status.textContent = 'Deribit · '+coin+' · '+date(group.expiry)+' 08:00 UTC · '+state.type+' '+num(row.strike)+' · snapshot '+new Date(q.at).toISOString().slice(0,19).replace('T',' ')+' UTC · open interest delayed 8 h';
      metrics.replaceChildren(); payoff.replaceChildren();
      if (!m) return K.status(metrics,'Use a positive number in each scenario field.');
      const side = state.side > 0 ? 'PAY' : 'RECEIVE';
      kpis(metrics,[[side,px(m.cost),state.qty+' '+coin+' · model'],['UNIT VALUE',px(m.premium),decimal(m.premium/state.forward,6)+' '+coin+' at forward'],
        ['DERIBIT MARK',decimal(q.mark,6),coin+' per unit · listed strike'],['BREAK-EVEN',px(m.even),'expiry'],
        ['DELTA',decimal(m.delta,4),'per $1'],['GAMMA',decimal(m.gamma*1000,5),'per $1k'],
        ['VEGA',px(m.vega),'+1 IV point'],['THETA',px(m.theta),'next day or expiry'],['IN THE MONEY',pct(m.itm),'model probability']]);
      const f = state.forward, k = state.strike, width = Math.min(0.85,Math.max(0.12,2*state.iv/100*Math.sqrt(state.days/365)));
      const lo = Math.max(0.001,Math.min(k,f,m.even)* (1-width)), hi = Math.max(k,f,m.even)*(1+width);
      const points = [...new Set([...Array.from({length:121},(_,i)=>lo+(hi-lo)*i/120),f,k,m.even].filter(v=>v>0))].sort((a,b)=>a-b).map(strike=>({strike}));
      const lines = [{name:'At expiry',color:AMBER,y:p=>m.expiry(p.strike)},{name:'Today',color:'#e4ecea',dash:true,y:p=>m.now(p.strike)}];
      payoff.append(card('PROFIT AND LOSS · USD',K.legend([...lines,{name:'Forward',color:'#5aa2ff'},{name:'Strike',color:GREY},{name:'Break-even',color:'#dd8cff'}]),
        plot({points,lines,refs:[[k,GREY],[f,'#5aa2ff'],[m.even,'#dd8cff']],label:'Profit and loss by forward price',fmt:K.usd})));
    }
    function drawExpiry() {
      const {rows} = group;
      const stats = distribution(rows);
      table = K.table(['Call OI','Call IV','Strike','Put IV','Put OI'],rows.map(r => [
        coinSize(r.C?.oi),decimal(r.C?.iv,1),btn(num(r.strike),'fx-ql-btn',()=>selectRow(r),'Load strike '+r.strike),
        decimal(r.P?.iv,1),coinSize(r.P?.oi)]),{caption:coin+' listed strikes, IV in percent and open interest in coins'});
      [...table.querySelectorAll('tbody tr')].forEach((tr,i) => { tr.onclick = e => { if (!e.target.closest('button')) selectRow(rows[i],e.target.cellIndex < 2 ? 'C':'P'); }; });
      ladder.replaceChildren(card('CHAIN · '+coin+' · '+date(group.expiry),note('Put/call OI '+decimal(stats.ratio)+' · Max pain '+px(stats.pain)),table));
      const lines = [{name:'Mark IV',color:AMBER,y:r=>{const f=(r.C||r.P).forward;return (r.strike<f?r.P:r.C)?.iv;}}];
      const bars = [{name:'Call OI',color:UP,y:r=>r.C?.oi,fmt:coinSize},{name:'Put OI',color:DOWN,y:r=>r.P?.oi,fmt:coinSize}];
      smile.replaceChildren(card('VOLATILITY SMILE · SELECT A STRIKE',K.legend([...lines,...bars]),
        plot({points:rows,lines,bars,fmt:x=>finite(x)?decimal(x,1)+'%':'—',label:'Out-of-the-money volatility and relative open interest',choose:selectRow}),
        note('Bars scale to the largest open interest. Max pain minimizes aggregate intrinsic payout across listed strikes. Incomplete OI hides both summary measures.')));
      const best=nearest();
      selectRow(best,best[state.type]?state.type:best.C?'C':'P');
    }
    const typeSelect = K.select('Type',[['C','Call'],['P','Put']],state.type,v=>selectRow(row,v));
    typeSelect.querySelector('select').dataset.type = 'option';
    fields.append(K.select('Expiry',groups.map(g=>[g.expiry,date(g.expiry)]),group.expiry,v=>{group=groups.find(g=>g.expiry===+v);drawExpiry();}),
      typeSelect,K.select('Side',[[1,'Buy'],[-1,'Sell']],1,v=>{state.side=+v;render();}));
    inputs = {};
    for (const [key,label,max] of [['qty','Coins',1e6],['strike','Strike $',1e9],['forward','Forward $',1e9],['iv','IV %',5000],['days','Days',3650]]) {
      const l = el('label','',label), i = inputs[key] = el('input');
      Object.assign(i,{type:'number',min:'0.000001',max:String(max),step:'any',required:true});
      i.oninput = () => { state[key]=i.validity.valid?i.valueAsNumber:NaN; render(); }; l.append(i); fields.append(l);
    }
    fields.append(btn('Reset to market','fx-ql-btn',()=>{state.qty=1;selectRow(row);}));
    drawExpiry();
    w.append(note('The chain stays at the last snapshot while you change the scenario. Black-76 uses a flat zero rate, constant volatility and a fixed USD premium. Greeks reflect the signed quantity. Actual coin settlement and fees can change the result. No orders are sent.'),
      K.ext('Deribit data definitions','https://docs.deribit.com/api-reference/market-data/public-get_book_summary_by_currency'));
  }
  T.CryptoOptions = {chain,distribution,model,coinSize};
  PG.add('ovme','Crypto options',options); T.PAGE_NAMES.push('OVME');
});
