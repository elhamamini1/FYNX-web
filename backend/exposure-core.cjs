'use strict';
// EDGAR's companyfacts API omits geography and customer dimensions. Read a narrow
// subset of inline XBRL from the issuer's original annual filing instead.
const {htmlToLines} = require('./investor-kit-core.cjs');
const revenue = /^(?:us-gaap:(?:Revenues|SalesRevenueNet|RevenueFromContractWithCustomer(?:Ex|In)cludingAssessedTax|RevenuesNetOfInterestExpense)|ifrs-full:Revenue)$/;
const day = 86400000;
const attrs = text => Object.fromEntries([...text.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(([,k,a,b])=>[k.toLowerCase(),a??b]));
const tag = (s,name) => s.match(new RegExp('<xbrli:'+name+'\\b[^>]*>\\s*([^<]+?)\\s*</xbrli:'+name+'>','i'))?.[1];
const iso = x => /^\d{4}-\d\d-\d\d$/.test(x) && Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0,10) === x;
const display = new Intl.DisplayNames('en',{type:'region'});
function label(member) {
  if (/^country:[A-Z]{2}$/.test(member)) return display.of(member.slice(-2));
  return member.split(':').pop().replace(/(?:Member)+$/,'').replace(/Chinaincluding/i,'ChinaIncluding')
    .replace(/NonUs$/,'Non-US').replace(/Pacificand/,'PacificAnd').replace('U.S.Government','U.S. Government').replace('USCanada','US and Canada').replace(/([A-Z]+)([A-Z][a-z])/g,'$1 $2').replace(/([a-z])([A-Z])/g,'$1 $2').trim();
}
function figure(a, raw) {
  if (a.sign || a['xsi:nil'] || a.continuedat || (a.format && !/:(num-dot-decimal|numdotdecimal)$/i.test(a.format))) return null;
  const text = raw.replace(/<[^>]*>/g,'').trim();
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(text) || !/^-?\d{1,2}$/.test(a.scale||'0')) return null;
  const value = Number(text.replaceAll(',','')+'e'+(a.scale||'0'));
  return Number.isFinite(value) && value <= Number.MAX_SAFE_INTEGER ? value : null;
}
function contexts(html,cik,period) {
  const contexts = new Map(), units = new Map();
  for (const [,a,s] of html.matchAll(/<xbrli:unit\b([^>]*)>([\s\S]*?)<\/xbrli:unit>/gi)) {
    const id = attrs(a).id, unit=tag(s,'measure');
    if (id && !/<xbrli:divide/i.test(s) && (s.match(/<xbrli:measure\b/gi)||[]).length===1) units.set(id,unit);
  }
  for (const [,a,s] of html.matchAll(/<xbrli:context\b([^>]*)>([\s\S]*?)<\/xbrli:context>/gi)) {
    const id=attrs(a).id, start=tag(s,'startDate'), end=tag(s,'endDate');
    if (!id || Number(tag(s,'identifier')) !== cik || !iso(start) || !iso(end) || /typedMember|scenario/i.test(s)) continue;
    const length=(Date.parse(end)-Date.parse(start))/day, lag=(Date.parse(period)-Date.parse(end))/day;
    if (length<345 || length>380 || !(lag===0 || lag>=346 && lag<=380)) continue;
    const dimensions=[...s.matchAll(/<xbrldi:explicitMember\b([^>]*)>\s*([\w.:-]+)\s*<\/xbrldi:explicitMember>/gi)].map(([,a,m])=>[attrs(a).dimension,m]);
    if (dimensions.length !== (s.match(/<xbrldi:explicitMember\b/gi)||[]).length || (!dimensions.length && /<xbrli:segment/i.test(s))) continue;
    contexts.set(id,{start,end,dimensions});
  }
  return {contexts,units};
}
function remember(map,key,fact) {
  // Multiple appearances of the same fact are common. Suppress disagreements.
  if (!map.has(key)) map.set(key,fact);
  else if (map.get(key)?.value!==fact.value) map.set(key,null);
}
function concentration(dims) {
  if (dims.length!==3) return;
  const map=new Map(dims);
  const type=map.get('us-gaap:ConcentrationRiskByTypeAxis'), base=map.get('us-gaap:ConcentrationRiskByBenchmarkAxis');
  if (type==='us-gaap:CustomerConcentrationRiskMember' && base==='us-gaap:SalesRevenueNetMember' && map.has('srt:MajorCustomersAxis'))
    return {basis:'Revenue',member:map.get('srt:MajorCustomersAxis')};
  const supplier=map.get('us-gaap:ShareBasedGoodsAndNonemployeeServicesTransactionBySupplierAxis');
  if (type==='us-gaap:SupplierConcentrationRiskMember' && /:(?:PurchasesTotal|TotalPurchases|Purchases)Member$/.test(base) && supplier)
    return {basis:'Purchases',member:supplier};
}
function extract(html,cik,period) {
  if (!iso(period) || !Number.isSafeInteger(cik) || cik<1) throw Error('Invalid annual filing identity');
  const {contexts:cx,units}=contexts(html,cik,period);
  if (!cx.size) throw Error('No supported annual reporting contexts for this issuer');
  const periods=new Map(), customers=new Map();
  for (const match of html.matchAll(/<ix:nonFraction\b([^>]*)>([\s\S]*?)<\/ix:nonFraction>/gi)) {
    const a=attrs(match[1]), ctx=cx.get(a.contextref);
    if (!ctx || !(revenue.test(a.name) || a.name==='us-gaap:ConcentrationRiskPercentage1')) continue;
    const {start,end,dimensions:dims}=ctx, value=figure(a,match[2]), unit=units.get(a.unitref);
    if (value==null) continue;
    const anchor=a.id && /^[\w.-]{1,100}$/.test(a.id)?a.id:null;
    if (a.name==='us-gaap:ConcentrationRiskPercentage1') {
      const who=concentration(dims);
      if (who && unit==='xbrli:pure' && end===period && value>0 && value<=1)
        remember(customers,who.basis+who.member,{name:label(who.member),basis:who.basis,value,anchor});
      continue;
    }
    if (unit!=='iso4217:USD' || dims.length>1 || dims.length===1 && !/^(?:srt|us-gaap):StatementGeographicalAxis$/.test(dims[0][0])) continue;
    const key=[a.name,start,end].join('/');
    if (!periods.has(key)) periods.set(key,{tag:a.name,start,end,facts:new Map()});
    const member=dims[0]?.[1] || '';
    let name=label(member);
    // Keep the issuer's row label when a standardized member is less specific.
    // Example: Amazon uses NonUsMember for "Rest of world" after listing DE, GB, JP.
    if (member) {
      const prefix=html.slice(Math.max(0,match.index-18000),match.index);
      const fragment=prefix.slice(prefix.lastIndexOf('<tr'));
      const row=fragment.split(/<ix:nonFraction/i)[0];
      if (row.startsWith('<tr') && !/<\/tr>/i.test(fragment)) {
        const title=htmlToLines(row).replace(/\s+/g,' ').replace(/\s*\$\s*$/,'').replace(/\s*\([0-9a-z]\)\s*$/,'').trim();
        if (member==='us-gaap:NonUsMember' && /^(rest of (?:the )?world|other countries|foreign countries|international|non-u\.s\. operations)$/i.test(title)) name=title;
        if (member==='country:CN' && /^.{0,12}China \((?:including|excluding) Hong Kong\)$/i.test(title)) name=title;
      }
    }
    remember(periods.get(key).facts,member,{name,value,anchor});
  }
  const results=[];
  const combined=new Map();
  for (const p of periods.values()) {
    const amount=p.facts.get('')?.value;
    if (Number.isFinite(amount)) combined.set(p.start+'/'+p.end,Math.max(combined.get(p.start+'/'+p.end)||0,amount));
  }
  for (const record of periods.values()) {
    const {tag,start,end,facts}=record;
    // Some issuers use the contract tag for geography, then a broader tag for
    // consolidated revenue. Use only the largest supported same-period total.
    const total=combined.get(start+'/'+end);
    if (facts.has('') && !facts.get('')) continue;
    if (!(total>0)) continue;
    const rows=[...facts].filter(([id,f])=>id && f?.name && f.value<=total).map(([member,f])=>({member,...f})).sort((a,b)=>b.value-a.value);
    if (rows.length) {
      const complete=Math.abs(rows.reduce((sum,r)=>sum+r.value,0)-total)<1;
      results.push({tag,start,end,total,rows,complete});
    }
  }
  const latest=results.filter(p=>p.end===period).sort((a,b)=>Number(b.complete)-Number(a.complete) || b.rows.length-a.rows.length || b.total-a.total)[0];
  const prior=latest && results.find(p=>p.end<period && p.tag===latest.tag && Date.parse(latest.start)-Date.parse(p.end)===day);
  const years=latest?[latest,...(prior?[prior]:[])]:[];
  return {years,concentrations:[...customers.values()].filter(Boolean).sort((a,b)=>b.value-a.value)};
}
module.exports={extract};
