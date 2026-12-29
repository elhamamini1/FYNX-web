// Pure, session-only analysis. Never reads an account, writes a position or calls a provider.
export const layouts = {
  accounts: 'account,symbol,value_usd',
  funds: 'fund,symbol,weight_pct',
  models: 'model,symbol,weight_pct',
  returns: 'month,symbol,return_pct',
  benchmark: 'benchmark,symbol,weight_pct'
};
const symbolPattern = /^[A-Z0-9][A-Z0-9./:_-]{0,34}$/;
const sum = values => [...values].reduce((s,v)=>s+v,0);
const validNumber = value => /^(?:\d+(?:\.\d{1,8})?|\.\d{1,8})$/.test(value);
const add = (map,key,value) => map.set(key,(map.get(key)||0)+value);

function parse(raw,kind){
  const text = (raw || '').trim(), groups = new Map();
  if (!text) return groups;
  const rows = text.split(/\r\n?|\n/);
  const limit = kind === 'funds' || kind === 'returns' ? 10000 : 1000;
  if (text.length > 512000 || rows.length > limit+1) throw Error('Reduce '+kind+' to '+limit+' rows and 512 KB.');
  for (let i=0; i<rows.length; i++){
    if (!rows[i].trim()) continue;
    const cells = rows[i].split(',').map(s=>s.trim().replace(/^"([^"]*)"$/,'$1').trim());
    if (!i && cells.join(',').toLowerCase() === layouts[kind]) continue;
    const [name,symbol,amount] = cells.map(v=>v.toUpperCase());
    const fail = message=>{throw Error(kind+' · row '+(i+1)+' · '+message);};
    if (kind==='returns'){
      const currentMonth=new Date().toISOString().slice(0,7);
      if (cells.length!==3 || !symbolPattern.test(symbol) || !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(name) || name>=currentMonth) fail('Use a completed YYYY-MM, symbol and return %.');
      if (!validNumber(amount.replace(/^-/,'') ) || +amount < -100 || +amount > 10000) fail('Return must be between −100 and 10000%.');
      if (!groups.has(name)) groups.set(name,new Map());
      if (groups.get(name).has(symbol)) fail('Duplicate monthly return for '+symbol+'.');
      groups.get(name).set(symbol,+amount);
      continue;
    }
    if (cells.length!==3 || !symbolPattern.test(symbol) ||
        !(kind==='funds' ? symbolPattern.test(name) && name!=='USD.CASH' : /^[A-Z0-9][A-Z0-9 _.-]{0,31}$/.test(name))) {
      fail('Use '+layouts[kind]+'. Enter short labels and one unique symbol per group.');
    }
    if (!validNumber(amount) || +amount<=0 || +amount>(kind==='accounts'?1e15:100)) fail('Enter a positive '+(kind==='accounts'?'USD amount':'percentage up to 100')+' without separators.');
    if (!groups.has(name)) groups.set(name,new Map());
    if (groups.size>({accounts:20,funds:32,models:4,benchmark:1})[kind]) fail('Too many '+kind+'.');
    if (groups.get(name).has(symbol)) fail('Combine duplicate '+symbol+' rows in '+name+'.');
    groups.get(name).set(symbol,+amount);
  }
  if (!groups.size) throw Error('Add rows to '+kind+' or clear the field.');
  for (const [name,assets] of groups){
    const weight = sum(assets.values());
    if ((kind==='models' || kind==='benchmark') && Math.abs(weight-100)>1e-7) throw Error(name+' must total 100%. Use USD.CASH for cash.');
    if (kind==='funds' && weight>100+1e-7) throw Error(name+' exceeds 100%.');
    if (kind==='funds' && [...assets.keys()].some(s=>groups.has(s))) throw Error('Use one level of holdings. Remove nested or circular funds in '+name+'.');
  }
  return groups;
}

function annualFee(text,total){
  const rate=String(text??'').trim();
  if (!rate) return null;
  if (!validNumber(rate) || +rate>100) throw Error('Enter an annual fee from 0 to 100% or leave blank.');
  return {pct:+rate,usd:+rate*total/100};
}

function matrix(name,positions,fee,funds,knownFunds,total){
  const rows=new Map(),unmapped=new Map();
  function record(symbol,amount,fund){
    if (!rows.has(symbol)) rows.set(symbol,{symbol,direct:0,via:new Map(),amount:0});
    const r=rows.get(symbol);
    if (fund) add(r.via,fund,amount);
    else r.direct+=amount;
    r.amount+=amount;
  }
  for (const [symbol,amount] of positions){
    const constituents=funds.get(symbol);
    if (!constituents && !knownFunds.has(symbol)){record(symbol,amount);continue;}
    let coverage=0;
    for (const [asset,weight] of constituents||[]){
      coverage+=weight;
      record(asset,amount*weight/100,symbol);
    }
    if (coverage<100-1e-7) unmapped.set(symbol,amount*(100-coverage)/100);
  }
  const ranking=[...rows.values()].sort((a,b)=>b.amount-a.amount || a.symbol.localeCompare(b.symbol));
  return {name,positions,fee,ranking,rows,unmapped,unknown:sum(unmapped.values()),total};
}

export function analyzeExposure(input){
  const accounts=parse(input.accounts,'accounts'), funds=parse(input.funds,'funds'), models=parse(input.models,'models');
  const knownFunds=new Set(input.knownFunds||[]);
  if (input.include){
    const p=input.portfolio;
    if (!p?.complete) throw Error('Refresh missing marks or deselect the tracked portfolio and use a complete USD snapshot.');
    const current=new Map();
    for (const r of p.rows){
      if (!Number.isFinite(r.value) || r.value<=0 || !symbolPattern.test(r.symbol)) throw Error('Check the price and symbol of each tracked position.');
      add(current,r.symbol,r.value);
    }
    if (p.cash>0) current.set('USD.CASH',p.cash);
    if (current.size) accounts.set('• TRACKED',current);
  }
  if (!accounts.size) throw Error('Add tracked positions, cash or an account snapshot before comparing.');
  if (accounts.size>1 && !input.reviewed) throw Error('Check for duplicate accounts before combining values.');
  const combined=new Map();
  for (const positions of accounts.values()) for (const [s,v] of positions) add(combined,s,v);
  const total=sum(combined.values());
  if (!(total>0 && Number.isFinite(total))) throw Error('Check total USD value.');
  const active=new Set([...combined.keys(),...[...models.values()].flatMap(m=>[...m.keys()])]);
  for (const name of funds.keys()) if (!active.has(name)) throw Error('Fund '+name+' is absent from these accounts and models. Check its symbol.');
  const current=matrix('Current',combined,annualFee(input.currentFee,total),funds,knownFunds,total);
  const comparisons=[current];
  for (const [name,weights] of models){
    const positions=new Map([...weights].map(([s,w])=>[s,total*w/100]));
    comparisons.push(matrix(name,positions,annualFee(input.modelFee,total),funds,knownFunds,total));
  }
  const pairs=[];
  for (const [a,first] of funds) for (const [b,second] of funds){
    if (a>=b) continue;
    let overlap=0,count=0;
    for (const [symbol,pct] of first) if (second.has(symbol)){
      count++;overlap+=Math.min(pct,second.get(symbol));
    }
    pairs.push({a,b,count,overlap,partial:sum(first.values())<100-1e-7 || sum(second.values())<100-1e-7});
  }
  const symbols=[...new Set(comparisons.flatMap(c=>c.ranking.map(r=>r.symbol)))];
  const history=histories(input,comparisons);
  return {accounts,funds,comparisons,pairs,symbols,total,current,history};
}

// Fixed top-level weights rebalanced at each month start. Inputs must share one return basis.
function histories(input,comparisons){
  const benchmark=parse(input.benchmark,'benchmark'),monthly=parse(input.returns,'returns');
  if (!monthly.size){
    if (benchmark.size) throw Error('Supply monthly returns for the benchmark and portfolios.');
    return [];
  }
  if (monthly.size>360) throw Error('Use up to 360 complete months.');
  const dates=[...monthly.keys()].sort();
  const ordinal=date=>Number(date.slice(0,4))*12+Number(date.slice(-2));
  for (let i=1;i<dates.length;i++) if (ordinal(dates[i])!==ordinal(dates[i-1])+1) throw Error('Missing month after '+dates[i-1]+'.');
  const definitions=comparisons.map(c=>[c.name,new Map([...c.positions].map(([s,v])=>[s,v/c.total*100]))]);
  for (const [name,weights] of benchmark) definitions.unshift(['Benchmark · '+name,weights]);
  const results=[];
  for (const [name,weights] of definitions){
    const contribution=new Map(),periods=[];
    let wealth=1,peak=1,worst=0;
    for (const month of dates){
      let rate=0;
      for (const [symbol,weight] of weights){
        const change=monthly.get(month).get(symbol);
        if (change===undefined) throw Error('Missing '+symbol+' return for '+month+'.');
        const effect=weight*change/100;
        // Link each monthly contribution to starting wealth so the total reconciles to cumulative return.
        add(contribution,symbol,wealth*effect);
        rate+=effect;
      }
      wealth*=Math.max(0,1+rate/100);
      if (!Number.isFinite(wealth) || wealth>1e12) throw Error('Growth out of range. Check monthly percentages.');
      peak=Math.max(peak,wealth);
      const drawdown=(wealth/peak-1)*100;
      worst=Math.min(worst,drawdown);
      const excess=benchmark.size&&results.length?rate-results[0].periods[periods.length].rate:null;
      periods.push({month,rate,growth:wealth*100,drawdown,excess});
    }
    const mean=sum(periods.map(p=>p.rate))/periods.length;
    const volatility=periods.length>=12?Math.sqrt(sum(periods.map(p=>(p.rate-mean)**2))/(periods.length-1)*12):null;
    results.push({name,periods,total:wealth*100-100,worst,volatility,contribution});
  }
  return results;
}
