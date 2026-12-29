'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {extract}=require('./exposure-core.cjs');
const {createResearchService}=require('./research-data.cjs');
const data=require('../assets/data/company-exposures.json');
const units='<xbrli:unit id="d"><xbrli:measure>iso4217:USD</xbrli:measure></xbrli:unit><xbrli:unit id="p"><xbrli:measure>xbrli:pure</xbrli:measure></xbrli:unit>';
const geo={'srt:StatementGeographicalAxis':'country:US'};
function context(id,dims={},year=2025,start='01-01',cik=42){
  return `<xbrli:context id="${id}"><xbrli:entity><xbrli:identifier>${cik}</xbrli:identifier>${Object.entries(dims).map(([k,v])=>`<xbrldi:explicitMember dimension="${k}">${v}</xbrldi:explicitMember>`).join('')}</xbrli:entity><xbrli:startDate>${year}-${start}</xbrli:startDate><xbrli:endDate>${year}-12-31</xbrli:endDate></xbrli:context>`;
}
const figure=(ref,v,unit='d')=>`<ix:nonFraction name="us-gaap:${unit==='p'?'ConcentrationRiskPercentage1':'Revenues'}" contextRef="${ref}" unitRef="${unit}" scale="${unit==='p'?-2:6}">${v}</ix:nonFraction>`;
const base=units+context('total')+context('us',geo)+figure('total','1,000')+figure('us','550');
const parse=html=>extract(html,42,'2025-12-31');

test('annual issuer, currency, period and one geographic axis must match',()=>{
  const wrong=context('q',geo,2025,'10-01')+context('other',geo,2025,'01-01',23)+context('local',{...geo,'srt:OtherAxis':'a:ProductMember'});
  const d=parse(base+wrong+figure('q',17)+figure('other',111)+figure('local',44)+figure('us',600,'eur')+figure('us',550));
  assert.equal(d.years.length,1);
  assert.equal(d.years[0].total,1e9);
  assert.equal(d.years[0].rows.length,1);
  assert.equal(d.years[0].rows[0].value,550e6);
  assert.equal(d.years[0].complete,false);
  assert.throws(()=>extract(base,100,'2025-12-31'),/contexts/);
});
test('deduplicates conflicting facts, excludes invalid values and preserves only comparable years',()=>{
  assert.equal(parse(base+figure('us',544)).years.length,0);
  assert.equal(parse(base+figure('total',995)).years.length,0);
  const prior=context('prev',{},2024)+context('prevUs',geo,2024)+figure('prev',900)+figure('prevUs',510);
  assert.equal(parse(base+prior+figure('us','—')+figure('us','abc')).years[1].rows[0].value,510e6);
  assert.equal(parse(base+prior.replaceAll('2024-','2023-')).years.length,1);
});
test('receivables and segment concentrations never become company revenue shares',()=>{
  const dims={'srt:MajorCustomersAxis':'abc:CustomerOneMember','us-gaap:ConcentrationRiskByTypeAxis':'us-gaap:CustomerConcentrationRiskMember','us-gaap:ConcentrationRiskByBenchmarkAxis':'us-gaap:SalesRevenueNetMember'};
  const d=parse(base+context('ok',dims)+context('ar',{...dims,'us-gaap:ConcentrationRiskByBenchmarkAxis':'us-gaap:AccountsReceivableMember'})+
    context('seg',{...dims,'us-gaap:StatementBusinessSegmentsAxis':'a:BusinessMember'})+figure('ok',25,'p')+figure('ar',56,'p')+figure('seg',35,'p'));
  assert.deepEqual(d.concentrations,[{name:'Customer One',basis:'Revenue',value:0.25,anchor:null}]);
});
test('issuer exposure is read from an SEC index and cached, with no caller-specified filing URL',async()=>{
  const sub={cik:'42',filings:{recent:{form:['10-K'],accessionNumber:['0000000042-26-000002'],primaryDocument:['annual.htm'],filingDate:['2026-02-02'],reportDate:['2025-12-31']}}};
  const calls=[],service=createResearchService({fetcher:async url=>{calls.push(url);return new Response(calls.length===1?JSON.stringify(sub):base)}});
  await assert.rejects(service.query({action:'exposure',cik:'../../'}),/valid SEC/);
  const a=await service.query({action:'exposure',cik:42,url:'https://example.com'});
  assert.equal(a,await service.query({action:'exposure',cik:'0000042'}));
  assert.deepEqual(calls,['https://data.sec.gov/submissions/CIK0000000042.json','https://www.sec.gov/Archives/edgar/data/42/000000004226000002/annual.htm']);
  assert.equal(a.years[0].rows.length,1);
});
test('saved disclosures have unique issuer, period, dimension and partner keys and SEC sources',()=>{
  const unique=items=>assert.equal(new Set(items).size,items.length);
  unique(data.companies.map(c=>c.cik));
  for(const c of data.companies){
    assert.ok(c.url.startsWith('https://www.sec.gov/Archives/edgar/data/'+c.cik+'/'));
    unique(c.years.map(y=>y.end));
    unique((c.links||[]).map(l=>[l.partner,l.role,l.product].join('/')));
    unique(c.concentrations.map(x=>[x.basis,x.name].join('/')));
    for(const y of c.years){
      unique(y.rows.map(r=>r.member));
      assert(y.rows.every(r=>r.name && r.value>=0 && r.value<=y.total));
      assert.equal(y.complete,Math.abs(y.rows.reduce((sum,r)=>sum+r.value,0)-y.total)<1);
    }
  }
  const nvda=data.companies.find(c=>c.ticker==='NVDA');
  assert(nvda.links.find(x=>x.symbol==='MU'));
  assert.equal(nvda.years[0].rows.find(r=>r.member==='country:TW').value,42345000000);
  assert.equal(data.companies.find(c=>c.ticker==='AMZN').years[0].rows.find(r=>r.member==='us-gaap:NonUsMember').name,'Rest of world');
});
