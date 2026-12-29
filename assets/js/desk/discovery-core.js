/* Date alignment, ranking and breadth calculations. No DOM or network access. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FynxDiscoveryCore = api;
})(globalThis, function () {
  'use strict';
  const finite = Number.isFinite;
  const move = (last, first) => finite(last) && finite(first) && first > 0 ? (last / first - 1) * 100 : null;
  // Wilder smoothing. Restart after a gap, require 14 consecutive price changes.
  function rsi(values){
    let pos=0,neg=0,n=0;
    for(let i=1;i<values.length;i++){
      if(!finite(values[i])||!finite(values[i-1])){n=pos=neg=0;continue;}
      const diff=values[i]-values[i-1],g=Math.max(0,diff),l=Math.max(0,-diff);
      if(n<14){
        pos+=g;neg+=l;
        if(++n===14){pos/=14;neg/=14;}
      }else{pos=(pos*13+g)/14;neg=(neg*13+l)/14;}
    }
    return n<14||!(pos+neg)?null:100*pos/(pos+neg);
  }
  function filingActivity(doc){
    const records=new Map();
    for(const entries of Object.values(doc.days)){
      for(const [cik,,,,accession] of entries){
        if(!doc.tickers[cik])continue;
        if(!records.has(cik))records.set(cik,new Set());
        records.get(cik).add(accession);
      }
    }
    const bySymbol=new Map();
    for(const [cik,set] of records)for(const sym of doc.tickers[cik])bySymbol.set(sym.replace('-','.'),{filings:set.size,issuer:cik});
    return bySymbol;
  }
  function technical(values) {
    const last = values.at(-1);
    if (!finite(last)) return {};
    function window(n) {
      const v = values.slice(-n);
      return v.length === n && v.every(finite) ? v : null;
    }
    const mean = v => v && v.reduce((a,b) => a+b,0) / v.length;
    const band = window(20), m50 = mean(window(50)), m200 = mean(window(200));
    return {last,rsi:rsi(values), day:move(last,values.at(-2)), week:move(last,values.at(-6)), month:move(last,values.at(-22)),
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
  // Use the same definitions, validity checks and supported tags as Company financials.
  // Align peers by calendar year of fiscal end only. Keep actual dates in every row.
  function peerMetrics(research, desk) {
    return [
      ...research.metrics.map(({id,title,unit})=>({id,title,unit,inputs:[id]})),
      {id:'margin',title:'Net margin',unit:'%',inputs:['income','revenue'],metric:desk.METRIC.netMargin},
      {id:'operatingMargin',title:'Operating margin',unit:'%',inputs:['operatingIncome','revenue'],metric:desk.METRIC.operatingMargin},
      {id:'cashMargin',title:'Operating cash margin',unit:'%',inputs:['operatingCash','revenue']},
      {id:'leverage',title:'Liabilities / assets',unit:'%',inputs:['liabilities','assets']},
      {id:'freeCash',title:'Free cash flow',unit:'USD',inputs:['operatingCash','capex']},
      {id:'freeMargin',title:'Free cash flow margin',unit:'%',inputs:['operatingCash','capex','revenue'],metric:desk.METRIC.fcfMargin}
    ];
  }
  function peerHistory(research, report, metric, now=Date.now()) {
    const values=new Map(), excluded=new Set();
    if(!Number.isSafeInteger(report?.cik)||!Array.isArray(report.periods))return values;
    for(const date of new Set(report.periods)) {
      const end=research.day(date);
      if(end===null||end>now)continue;
      const items=metric.inputs.map(id=>report.annual?.[date]?.[id]);
      if(!items.every((fact,i)=>{
        if(!fact||!finite(fact.value)||fact.end!==date||!secLinks(report.cik,fact.accession))return false;
        const field=research.metrics.find(m=>m.id===metric.inputs[i]);
        const filed=research.day(fact.filed), start=research.day(fact.start);
        return field?.unit===fact.unit && field.tags.includes(fact.tag) &&
          filed!==null && filed>=end && filed<=now &&
          (field.instant ? fact.start==null : start!==null && (end-start)/research.DAY>=330 && (end-start)/research.DAY<=400);
      }))continue;
      if(items.some(item=>item.start!==items[0].start))continue;
      const [a,b,c]=items.map(item=>item.value);
      const free=metric.id==='freeCash'||metric.id==='freeMargin';
      if(free && b<0)continue;
      const base=free?c:b;
      const numerator=free?a-b:a;
      let value=numerator;
      if(metric.unit==='%'){
        if(!(base>0))continue;
        const inputs=Object.fromEntries(metric.inputs.map((id,i)=>[id,items[i].value]));
        const ratio=metric.metric?metric.metric.f({...inputs,netIncome:inputs.income,fcf:numerator}):numerator/base;
        value=finite(ratio)?ratio*100:null;
      }
      if(!finite(value))continue;
      const year=date.slice(0,4);
      // A fiscal-year change may produce two valid annual observations in one year.
      // Do not choose a winner silently.
      if(values.has(year))excluded.add(year);
      values.set(year,{year,date,value,items});
    }
    for(const year of excluded)values.delete(year);
    return values;
  }
  function peerSeries(research, peers, metric, basis='level', periods=10) {
    const byCompany=peers.map(({symbol,report})=>{
      const history=peerHistory(research,report,metric);
      const observations=[];
      for(const row of history.values()) {
        let value=row.value, items=row.items;
        if(basis==='growth') {
          const prior=history.get(String(+row.year-1));
          if(!prior)continue;
          const days=(research.day(row.date)-research.day(prior.date))/research.DAY;
          const start=research.day(items[0].start), prev=research.day(prior.items[0].start);
          if(days<350||days>380||(start!==null && Math.abs((start-prev)/research.DAY-days)>10)||
            items.some((item,i)=>item.tag!==prior.items[i].tag))continue;
          value=metric.unit==='%'?value-prior.value:move(value,prior.value);
          items=items.concat(prior.items);
        }
        if(finite(value))observations.push({...row,value,items,symbol,cik:report.cik});
      }
      return {symbol,observations};
    });
    const last=Math.max(...byCompany.flatMap(p=>p.observations.map(r=>+r.year)));
    const first=last-periods+1;
    const series=byCompany.map(({symbol,observations})=>({
      name:symbol,data:observations.filter(r=>+r.year>=first).map(r=>[r.year,r.value])
    })).filter(s=>s.data.length>=2);
    const lines=common(series,basis==='index'?'index':'level');
    const rows=byCompany.flatMap(p=>p.observations.filter(r=>+r.year>=first)).sort((a,b)=>b.year-a.year);
    const unit=basis==='index'?'index':basis==='growth'?(metric.unit==='%'?'pp':'%'):metric.unit;
    const stats=lines.map(({name,data})=>{
      const mean=data.reduce((sum,[,v])=>sum+v,0)/data.length;
      const sd=Math.sqrt(data.reduce((sum,[,v])=>sum+(v-mean)**2,0)/data.length);
      return {name,mean,sd,last:data.at(-1)[1],n:data.length};
    });
    return {lines,rows,unit,stats,missing:byCompany.filter(p=>!series.some(s=>s.name===p.symbol)).map(p=>p.symbol)};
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
  function parseFred(text){
    const lines=text.trim().split(/\r?\n/);
    const split=line=>line.split(',').map(x=>x.trim().replace(/^"([^"]*)"$/,'$1'));
    const [date,...headers]=split(lines.shift());
    if(!/^(?:observation_)?date$/i.test(date)||!headers.length||headers.length>12||new Set(headers).size!==headers.length||headers.some(h=>!/^[a-z0-9][a-z0-9._ ()%-]{0,79}$/i.test(h)))
      throw Error('Select a FRED CSV with a DATE or observation_date column and unique series codes.');
    if(lines.length>40000)throw Error('Select a shorter file with up to 40,000 observations.');
    const items=headers.map((name,i)=>({id:String(i),name,data:[]}));
    const dates=new Set();
    for(const line of lines){
      if(!line.trim())continue;
      const [day,...values]=split(line);
      if(!/^\d{4}-\d\d-\d\d$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day||dates.has(day)||values.length!==items.length)
        throw Error('Check the ISO dates, duplicate rows and number of columns in the file.');
      dates.add(day);
      values.forEach((v,i)=>{
        if(v===''||v==='.'||v==='NA')return;
        if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v)||!Number.isFinite(+v))throw Error('The file contains a non-numeric observation.');
        items[i].data.push([day,+v]);
      });
    }
    const valid=items.filter(s=>s.data.length>=2);
    if(!valid.length)throw Error('At least two numeric observations are required.');
    return valid;
  }
  return {filingActivity,rsi,parseFred,tileLayout,move,technical,breadth,issuers,common,transform,secLinks,peerMetrics,peerHistory,peerSeries,portfolio};
});
