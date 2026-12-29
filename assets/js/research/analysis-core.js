// Pure transformations shared by the chart, source table and export.
export const operators = {pct:'As % of', ratio:'Divide by', minus:'Subtract', plus:'Add'};
export function calculate(a, op, b) {
  if (!a || !b || !Number.isFinite(a.value) || !Number.isFinite(b.value) ||
      !a.end || a.end !== b.end || a.start !== b.start || a.unit !== b.unit || a.accession !== b.accession ||
      !Object.hasOwn(operators,op)) return null;
  const x=a.value, y=b.value;
  if ((op==='pct' && y<=0) || (op==='ratio' && y===0)) return null;
  const result=op==='pct' ? x/y*100 : op==='ratio' ? x/y : op==='minus' ? x-y : x+y;
  return Number.isFinite(result) ? result : null;
}

// A screen evaluates the displayed filing only, with no carry-forward of old data.
export function thresholdState(value, prior, side, threshold) {
  if (![value,threshold].every(Number.isFinite) || !['above','below'].includes(side)) return 'Unavailable';
  const meets=n=>side==='above' ? n>threshold : n<threshold;
  if (!meets(value)) return 'Outside range';
  return Number.isFinite(prior) && !meets(prior) ? 'New match' : 'In range';
}

export function seriesFromCSV(text) {
  if (!text || text.length>500000) throw Error('Use a CSV up to 500 KB.');
  const lines=text.trim().split(/\r?\n/);
  if (!/^date,a,b$/i.test(lines.shift().trim()) || lines.length<2 || lines.length>5000)
    throw Error('Use the header date,a,b followed by 2 to 5,000 rows.');
  let previous='';
  return lines.map((line,i)=>{
    const parts=line.split(',').map(s=>s.trim()), [end,x,y]=parts;
    const date=new Date(end+'T00:00:00Z');
    if (parts.length!==3 || !/^\d{4}-\d\d-\d\d$/.test(end) || !(date.getTime()<=Date.now()) ||
        date.toISOString().slice(0,10)!==end || end<=previous ||
        ![x,y].every(n=>/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(n) && Math.abs(Number(n))<=1e20))
      throw Error('Check line '+(i+2)+'. Use increasing YYYY-MM-DD dates through today and two plain decimal numbers.');
    previous=end;
    return {end,a:{end,value:Number(x)},b:{end,value:Number(y)}};
  });
}

// The words are literal. Results point into the original document, including when
// there are blank lines or when several speakers share a single long paragraph.
export function excerpts(raw, query) {
  const terms=[...new Set(query.toLowerCase().trim().split(/\s+/).filter(Boolean))];
  if (!terms.length || !raw.trim()) return [];
  if (terms.length>8 || query.length>100 || raw.length>500000) throw Error('Use up to eight keywords and 500,000 characters of source text.');
  const hits=[];
  const lines=raw.split(/\r\n?|\n/);
  for (let i=0; i<lines.length && hits.length<30; i++) {
    const text=lines[i], lower=text.toLowerCase();
    if (!terms.every(t=>lower.includes(t))) continue;
    const start=Math.max(0,lower.indexOf(terms[0])-150);
    hits.push({line:i+1,text:(start?'…':'')+text.slice(start,start+580).trim()+(text.length>start+580?'…':'')});
  }
  return hits;
}

// A local shortcut, never an AI answer. Only recognized metrics and resolved
// directory symbols can turn into navigation. No user question goes into a URL.
export function chartIntent(query, companies, current) {
  const metric=[
    [/\b(free cash flow|fcf)\b/,'freeCash'],[/\b(operating cash|cash flow)\b/,'operatingCash'],
    [/\b(operating income|operating profit)\b/,'operatingIncome'],[/\b(net )?margin(s)?\b/,'margin'],
    [/\b(net income|profit|profits)\b/,'income'],[/\b(revenue|sales)\b/,'revenue'],
    [/\b(eps|earnings per share)\b/,'eps'],[/\bassets\b/,'assets'],[/\bequity\b/,'equity'],[/\bcash\b/,'cash']
  ].find(([re])=>re.test(query.toLowerCase()))?.[1];
  const symbols=new Set(companies.flatMap(c=>c.symbol.split(', ')));
  const tokens=query.match(/\$?[A-Za-z][A-Za-z.-]{0,10}/g)||[];
  const tickers=[];
  for (const word of tokens) {
    const token=word.replace(/^\$/,'').replace(/\.$/,'');
    if (!word.startsWith('$') && token!==token.toUpperCase() && token.length<2) continue;
    if (!word.startsWith('$') && /^(a|as|vs|and|of|show|over|last|for|compare|plot|graph|chart|to|on|per|growth|sales|cash|net|profit|income|eps|fcf|index|in|or|at|it|with|years?|how|did|the|is|margin|equity|assets|flow|revenue|change)$/i.test(token)) continue;
    const upper=token.toUpperCase();
    if (symbols.has(upper)) tickers.push(upper);
    else if (word.startsWith('$') || /^[A-Z][A-Z.-]{1,9}$/.test(token)) throw Error('Ticker '+upper+' could not be matched. Check the symbol or try the company directory.');
  }
  if (!metric) throw Error('Include a metric such as revenue, net margin, EPS, assets or free cash flow.');
  const selected=[...new Set(tickers)];
  if (!selected.length) throw Error('Include a ticker, for example $'+current.split(', ')[0]+'.');
  if (selected.length>6) throw Error('Compare up to six symbols at once.');
  const basis=/\b(growth|yoy|change)\b/i.test(query)?'growth':/\b(index|indexed|rebase)\b/i.test(query)?'index':'level';
  return {symbols:selected.join(','),metric,basis};
}
