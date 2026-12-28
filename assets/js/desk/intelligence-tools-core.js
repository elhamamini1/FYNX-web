/* Browser-only research models. All percentages enter as percentage points. */
(function(root,make) {
  if (typeof module==='object' && module.exports) module.exports=make();
  else root.FynxResearchModels=make();
})(globalThis,function(){
  'use strict';
  function number(v,label,min=0,max=1e12) {
    if (!['number','string'].includes(typeof v) || !/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(String(v).trim()) ||
        !Number.isFinite(+v) || +v<min || +v>max)
      throw Error(label+' must be between '+min+' and '+max+'.');
    return +v;
  }
  function power(values) {
    const get=(key,...bounds)=>number(values[key],key,...bounds);
    const load=get('IT capacity',0.001,1e6)*get('Average load',0.01,100)/100;
    const energy=load*8760*get('PUE',1,10), price=get('Grid price',0,1e6);
    const carbon=energy*get('Grid intensity',0,20000)/1000;
    const capacity=get('Plant size',0.001,1e6);
    const output=capacity*8760*get('Capacity factor',0.01,100)/100;
    const capex=capacity*1000*get('Capital cost',0,1e7);
    const opex=capacity*1000*get('Fixed cost',0,1e6)+output*get('Variable cost',0,1e6);
    const years=get('Life',1,100), rate=get('Discount rate',0,100)/100;
    if (!Number.isInteger(years)) throw Error('Project life must be a whole number of years.');
    // Year-end flows, constant real costs and generation. No credit for excess generation.
    const pv=rate ? -Math.expm1(-years*Math.log1p(rate))/rate : years;
    const lcoe=(capex/pv+opex)/output, used=Math.min(energy,output);
    const annual=used*price-opex;
    return {energy,carbon,grid:energy*price,output,capex,opex,lcoe,coverage:100*used/energy,
      excess:output-used,netGrid:energy-used,annual,npv:pv*annual-capex,breakEven:(capex/pv+opex)/used};
  }
  const columns=['Holding','Invested','Distributions','Ownership %','EBITDA','EV/EBITDA','Debt','Cash','Debt limit ×'];
  function portfolio(records,growth,delta) {
    if (!records.length || records.length>200) throw Error('Enter 1 to 200 holdings.');
    const factor=1+number(growth,'Earnings change',-100,1000)/100;
    const turn=number(delta,'Multiple change',-100,100);
    const names=new Set();
    const items=records.map((row,i)=>{
      const name=String(row[0]||'').trim();
      if (row.length!==columns.length || !name || name.length>90) throw Error('Row '+(i+1)+' needs a short name and all eight financial inputs.');
      if (names.has(name.toLowerCase())) throw Error('Give each holding a unique name. Check row '+(i+1)+'.');
      names.add(name.toLowerCase());
      const [cost,paid,pct,ebitda,multiple,debt,cash,limit]=row.slice(1).map((v,j)=>
        number(v,'Row '+(i+1)+' · '+columns[j+1],[0,2].includes(j)?0.000001:0,[2,4,7].includes(j)?100:1e12));
      if (multiple+turn<0) throw Error('The stressed multiple is negative for row '+(i+1)+'. Reduce the shock.');
      const net=debt-cash;
      const nav=(earnings,m)=>Math.max(0,earnings*m-net)*pct/100;
      const base=nav(ebitda,multiple), stressed=nav(ebitda*factor,multiple+turn);
      const headroom=ebitda*factor*limit-net;
      return {name,cost,paid,base,stressed,headroom,baseRoom:ebitda*limit-net,moic:(paid+stressed)/cost};
    });
    const sum=k=>items.reduce((n,r)=>n+r[k],0);
    const stressed=sum('stressed'), paid=sum('paid'), cost=sum('cost'), base=sum('base');
    return {items,base,stressed,cost,paid,moic:(paid+stressed)/cost,original:(paid+base)/cost,
      largest:stressed?Math.max(...items.map(x=>x.stressed))/stressed*100:null,
      breaches:items.filter(x=>x.headroom<0).length};
  }
  // Quoted spreadsheet fields, doubled quotes and CRLF, with no formula evaluation.
  function parseRows(text) {
    if (text.length>100000) throw Error('The input exceeds 100,000 characters.');
    const data=text.trim().replace(/^\uFEFF/,''), sep=data.includes('\t')?'\t':',';
    let cell='',row=[],quoted=false,end=false;
    const rows=[];
    for(let i=0;i<=data.length;i++) {
      const c=data[i]??'\n';
      if (quoted) {
        if(c!=='"') cell+=c;
        else if(data[i+1]==='"'){cell+='"';i++;}
        else {quoted=false;end=true;}
      } else if(c===sep || c==='\n' || c==='\r') {
        row.push(cell.trim());cell='';end=false;
        if (c!==sep) {if(row.some(Boolean)) rows.push(row); row=[];}
      } else if(c==='"' && !cell && !end) quoted=true;
      else if(end || c==='"') throw Error('Check quotation marks in your table.');
      else cell+=c;
    }
    if (quoted) throw Error('Unclosed quotation mark in your table.');
    if (rows[0]?.join('|')===columns.join('|')) rows.shift();
    return rows;
  }
  function compare(before,after,query) {
    const terms=[...new Set(query.toLowerCase().split(',').map(k=>k.trim().replace(/\s+/g,' ')).filter(Boolean))];
    if (!terms.length || terms.length>10 || terms.some(k=>k.length>100)) throw Error('Enter 1 to 10 phrases, each up to 100 characters.');
    function lines(text) {
      if (!text.trim() || text.length>1000000 || text.includes('\0')) throw Error('Provide two plain text reports of up to 1 million characters each.');
      const data=text.split(/\r\n?|\n/);
      if(data.length>60000) throw Error('Use at most 60,000 lines per report.');
      return data.map((line,i)=>({line:i+1,text:line,key:line.trim().replace(/\s+/g,' ').toLowerCase()}));
    }
    const a=lines(before), b=lines(after);
    return terms.map(term=>{
      const extract=rows=>rows.filter(r=>r.key.includes(term));
      const left=extract(a), right=extract(b);
      const occurrences=rows=>rows.reduce((n,r)=>n+r.key.split(term).length-1,0);
      const unmatched=new Map();
      for(const r of left) unmatched.set(r.key,(unmatched.get(r.key)||0)+1);
      const added=right.filter(r=>{
        const n=unmatched.get(r.key);
        if(!n)return true;
        unmatched.set(r.key,n-1);
        return false;
      });
      const removed=left.filter(r=>{
        const n=unmatched.get(r.key);
        if(!n)return false;
        unmatched.set(r.key,n-1);
        return true;
      });
      return {term,old:occurrences(left),current:occurrences(right),removed,added,left,right};
    });
  }
  function identifiers(rows,text,venue='') {
    const key=t=>t.trim().toUpperCase().replace(/\s+/g,' ');
    const tick=t=>t.replace(/\./g,'-');
    const names=rows.filter(r=>!venue || venue===(r[3]||'Unknown'));
    const terms=[...new Set(text.split(/[\n,;]+/).map(key).filter(Boolean))];
    if (terms.length>100 || text.length>8000) throw Error('Look up at most 100 names, tickers or CIKs at once.');
    const match=t=>{
      if (!t) return names;
      if (/^\d{1,10}$/.test(t))return names.filter(r=>r[0]===Number(t));
      const exact=names.filter(r=>tick(r[2])===tick(t));
      return exact.length ? exact : names.filter(r=>key(r[1]).includes(t) || tick(r[2]).startsWith(tick(t)));
    };
    let n=0;
    return (terms.length?terms:['']).map(t=>{
      const matches=match(t);
      n+=matches.length;
      if (n>25000) throw Error('Too many possible matches. Use fewer, more specific terms.');
      return {term:t,matches};
    });
  }
  function industries(stocks,sector) {
    const groups=new Map();
    for(const item of stocks) {
      if (sector && item.sector!==sector) continue;
      const group=sector ? item.industry||'Unclassified' : item.sector;
      if(!groups.has(group)) groups.set(group,[]);
      groups.get(group).push(item);
    }
    return [...groups].map(([name,items])=>{
      const priced=items.filter(r=>Number.isFinite(r.change));
      const up=priced.filter(r=>r.change>0).length;
      const caps=items.filter(r=>r.cap>0);
      return {name,items,count:items.length,observed:priced.length,up,
        change:priced.length ? priced.reduce((a,r)=>a+r.change,0)/priced.length : null,
        cap:caps.length ? caps.reduce((a,r)=>a+r.cap,0) : null};
    }).sort((a,b)=>b.count-a.count || a.name.localeCompare(b.name));
  }
  return {power,columns,parseRows,portfolio,compare,identifiers,industries};
});
