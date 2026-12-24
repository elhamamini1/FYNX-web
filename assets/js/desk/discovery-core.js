/* Date alignment, ranking and breadth calculations. No DOM or network access. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FynxDiscoveryCore = api;
})(globalThis, function () {
  'use strict';
  const finite = Number.isFinite;
  const move = (last, first) => finite(last) && finite(first) && first > 0 ? (last / first - 1) * 100 : null;
  function technical(values) {
    const last = values.at(-1);
    if (!finite(last)) return {};
    function window(n) {
      const v = values.slice(-n);
      return v.length === n && v.every(finite) ? v : null;
    }
    const mean = v => v && v.reduce((a,b) => a+b,0) / v.length;
    const band = window(20), m50 = mean(window(50)), m200 = mean(window(200));
    return {last, day:move(last,values.at(-2)), week:move(last,values.at(-6)), month:move(last,values.at(-22)),
      ma50:move(last,m50), ma200:move(last,m200), high:band && last === Math.max(...band) && last > Math.min(...band),
      low:band && last === Math.min(...band) && last < Math.max(...band)};
  }
  function breadth(rows,key) {
    const result={up:0,down:0,flat:0,total:0};
    for(const row of rows) {
      if(!finite(row[key])) continue;
      result[row[key]>0?'up':row[key]<0?'down':'flat']++;
      result.total++;
    }
    return result;
  }
  function issuers(rows) {
    const best=new Map();
    for (const row of rows) {
      const id=row.facts?.cik || row.symbol;
      const old=best.get(id);
      if (!old || (row.cap || 0) > (old.cap || 0)) best.set(id,row);
    }
    return [...best.values()];
  }
  function common(lines, mode='level', since='') {
    if (!lines.length) return [];
    const maps=lines.map(line=>new Map(line.data.filter(([d,v])=>d>=since && finite(v))));
    const dates=[...maps[0].keys()].filter(d=>maps.every(m=>m.has(d))).sort();
    if (dates.length<2 || (mode!=='level' && maps.some(m=>m.get(dates[0])<=0))) return [];
    return lines.map((line,i)=>{
      const m=maps[i], base=m.get(dates[0]);
      return {...line,data:dates.map(date=>[date,mode==='return'?move(m.get(date),base):mode==='index'?m.get(date)/base*100:m.get(date)])};
    });
  }
  // Use the actual previous calendar month/year, even if a release is absent.
  function transform(series, mode) {
    if (mode==='level' || mode==='index') return series;
    const daily=series.frequency==='Daily';
    const byMonth = new Map(series.data.map(([d,v])=>[d.slice(0,7),v]));
    const data=[];
    for (let i=1;i<series.data.length;i++) {
      const [date,value]=series.data[i];
      const prev=new Date(date.slice(0,7)+'-01T00:00:00Z');
      prev.setUTCMonth(prev.getUTCMonth()-(mode==='year'?12:1));
      const base=daily ? series.data[i-1][1] : byMonth.get(prev.toISOString().slice(0,7));
      const delta=mode==='year' ? move(value,base) : finite(base)?value-base:null;
      if(finite(delta)) data.push([date,delta]);
    }
    return {...series,data};
  }
  function secLinks(cik,acc) {
    if(!Number.isSafeInteger(+cik) || +cik<1 || !/^\d{10}-\d\d-\d{6}$/.test(acc)) return null;
    const path=`https://www.sec.gov/Archives/edgar/data/${+cik}/${acc.replace(/-/g,'')}/${acc}`;
    return {index:path+'-index.htm',text:path+'.txt'};
  }
  function portfolio(rows,holdings) {
    const positions=[];
    for(const r of rows) {
      const p=Object.hasOwn(holdings,r.symbol) && holdings[r.symbol];
      if(!p || !finite(p.units) || !finite(p.cost) || p.units<=0 || p.cost<0 || !finite(r.price) || r.price<=0) continue;
      const market=p.units*r.price, basis=p.units*p.cost;
      if(!finite(market) || !finite(basis)) continue;
      positions.push({...r,...p,market,basis,gain:market-basis});
    }
    const market=positions.reduce((t,r)=>t+r.market,0), basis=positions.reduce((t,r)=>t+r.basis,0);
    return {positions,market,basis,gain:market-basis,change:move(market,basis)};
  }
  // Keep each tile proportional to capitalization. Reduce the displayed
  // prefix of a descending ranking until all labels and tap targets fit.
  function tileLayout(ranked,width,height) {
    if(!(width>0 && height>0))return [];
    function split(rows,x,y,w,h) {
      if(rows.length===1)return [{row:rows[0],x,y,w,h}];
      const total=rows.reduce((sum,r)=>sum+r.cap,0);
      let i=1,sum=rows[0].cap;
      while(i<rows.length-1 && Math.abs(sum+rows[i].cap-total/2)<Math.abs(sum-total/2))sum+=rows[i++].cap;
      const share=sum/total, a=rows.slice(0,i),b=rows.slice(i);
      return w>=h
        ? [...split(a,x,y,w*share,h),...split(b,x+w*share,y,w*(1-share),h)]
        : [...split(a,x,y,w,h*share),...split(b,x,y+h*share,w,h*(1-share))];
    }
    for(let n=ranked.length;n>0;n--){
      const tiles=split(ranked.slice(0,n),0,0,width,height);
      if(n===1 || tiles.every(t=>t.w>=Math.max(38,t.row.symbol.length*8+5) && t.h>=36))return tiles;
    }
    return [];
  }
  return {tileLayout,move,technical,breadth,issuers,common,transform,secLinks,portfolio};
});
