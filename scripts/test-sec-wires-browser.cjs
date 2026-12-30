'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {open}=require('./prodesk-browser.cjs');
const day='2026-10-09',at=Date.parse(day+'T12:00:00Z'),generatedAt=new Date(at).toISOString();
function fixtures(){
  const base={name:'Example issuer',cik:123,day,items:[],symbols:['EXM']};
  const rows=['8-K','S-3','SCHEDULE 13D/A','144','EFFECT','424B5','8-K'].map((form,i)=>({...base,form,acc:'0000000123-26-00000'+i}));
  rows[0].items=['3.01','3.02'];rows[1].file=rows[4].file=rows[5].file='333-12345';
  rows[2].persons=[{party:'Reported holder',pct:4,shares:12500}];
  rows[3].lots=[{shares:1100,outstanding:110000,broker:'Example broker'}];rows[3].party='Selling shareholder';
  rows[5].tags=['Convertible'];rows[5].price=1.25;rows[5].unit='share';rows[6].items=['2.02'];rows[6].cik=456;rows[6].symbols=['BIG'];
  const samples={
    'sec-wires-data/wires.json':{version:1,generatedAt,rows,titles:{'3.01':'Listing notice','3.02':'Equity sale','2.02':'Earnings'}},
    'terminal-data/scanner.json':{version:1,generatedAt,stocks:{asOf:generatedAt,fields:['symbol','price','marketCap'],rows:[['EXM',1,1e9],['BIG',10,20e9]]}},
    'world-data/countries.json':{generatedAt,countries:{US:{news:{items:[{title:'China tariff update',url:'https://example.com',publishedAt:generatedAt}]}}}},
    'world-data/ships.json':{generatedAt,total:1,stale:true,vessels:[{name:'Sample tanker',kind:'tanker',mmsi:90909090,lat:26,lon:56,sog:5}]},
    'world-data/situations.json':{tfr:{at,items:[{id:'1/9999',title:'Test restriction',state:'FL'}]}},
    'world-data/aviation.json':{at,aircraft:[{type:'C17',flight:'TEST01',kind:'Transport',region:'Europe',lat:44,lon:14,seen:2}]}
  };
  return {samples,research:{directory:()=>({companies:[{symbol:'EXM',name:base.name,cik:123}]}),
    capital:()=>({...base,rows,count:rows.length,since:day,fetchedAt:generatedAt}),
    terms:q=>({...rows.find(r=>r.acc===q.accession),tags:['ATM'],read:true}),
    fulltext:()=>({hits:[{accession:rows[5].acc,date:day,form:'424B5'}],total:1})}};
}
for(const width of [1440,390])test('Terminal monitors, links, filters and export at '+width, async t=>{
  const {samples,research}=fixtures();
  const {browser,page,errors,spill}=await open({width,height:900,touch:width<600,samples,research});
  t.after(()=>browser.close());page.setDefaultTimeout(5000);
  const root=page.locator('#fx-page-body'), run=async cmd=>{
    await page.evaluate(c=>window.__T.run(c),cmd);
    await root.locator('.wm .wm-panel').first().waitFor();
    const result=await spill();assert.equal(result.doc,0);assert.deepEqual(result.bad,[]);
  };
  const select=name=>root.getByRole('combobox',{name,exact:true});
  const click=name=>root.getByRole('button',{name,exact:true}).first().click();
  await page.getByRole('button',{name:'Reject optional cookies',exact:true}).first().click({timeout:2000}).catch(()=>{});
  await run('SECW');
  assert.equal(await root.locator('.wm-six .wm-panel').count(),6);
  const search=root.getByLabel('Ticker, issuer or filer');
  await search.fill('EXM');await search.press('Enter');
  await root.getByRole('table',{name:'Issuer shelf history'}).waitFor();
  await search.fill('');
  await select('Cap').selectOption('2000000000');
  assert.equal(await root.getByText('BIG',{exact:true}).count(),0);
  await click('Open Current reports');
  await select('Show').selectOption('3.01');
  assert.match(await root.innerText(),/Listing notice/);
  assert.match(await root.locator('tbody a').first().getAttribute('href'),/^https:\/\/www.sec.gov\/Archives\/edgar\/data\/123\//);
  const [download]=await Promise.all([page.waitForEvent('download'),click('Export 1 row')]);
  assert.match(await readFile(await download.path(),'utf8'),/0000000123-26-000000/);
  await click('Shelf history for Example issuer');await root.locator('.wm-selected').waitFor();await page.goBack();
  await select('Show').waitFor();assert.equal(await select('Show').inputValue(),'3.01');
  await run('OFFR');assert.match(await root.innerText(),/25%/);
  await run('13DG');assert.match(await root.innerText(),/Reported holder/);
  await run('F144');assert.match(await root.innerText(),/Example broker/);
  await run('TOXF');assert.match(await root.innerText(),/25%/);
  await run('DLST');assert.match(await root.innerText(),/Listing notice/);
  await run('EFCT');assert.match(await root.innerText(),/333-12345/);
  await run('SHLF EXM');
  await root.getByLabel('Registered USD').fill('500');await root.getByLabel('Confirmed use USD').fill('30');
  assert.equal(await root.locator('.wm-result').innerText(),'Remaining · $470');
  await click('Read terms');await root.locator('.wm-selected tbody').getByText('ATM',{exact:true}).waitFor();
  if(width>650)await click('Warrants');else await select('View').selectOption('warrant');
  await root.getByText(/SEC full-text matches/).waitFor();
  await run('PRTS');await run('CHOK Hormuz');assert.match(await root.innerText(),/Sample tanker/);assert.match(await root.innerText(),/Cached/);
  await run('MIL');await select('Class').selectOption('Tanker');
  assert.match(await root.innerText(),/No matching reports/);
  await run('GEOR China');assert.match(await root.innerText(),/China tariff update/);
  await run('SITR ALL');assert.equal(await root.locator('.wm-six .wm-panel').count(),6);
  assert.equal(await root.locator('.wm-map').count(),3);
  await click('Open Chokepoints');
  await root.getByRole('cell',{name:'Sample tanker',exact:true}).waitFor();
  await run('SITR');await root.getByLabel('Air',{exact:true}).uncheck();
  assert.equal(await root.locator('.wm-map').count(),1);
  assert.match(await root.innerText(),/Test restriction/);
  await page.evaluate(()=>window.__T.run('BMAP'));
  await page.waitForFunction(()=>window.__T.S.deskKey==='world' && document.getElementById('fx-page').hidden);
  assert.deepEqual(errors,[]);
});

test('Daily SEC index fallback survives a missing scanner or wire',async t=>{
  const index={generatedAt,days:{[day]:[[123,'Example fallback','8-K',null,'0000000123-26-000111']]},tickers:{123:['EXM']}};
  const {browser,page,errors}=await open({samples:{'sec-wires-data/wires.json':null,'terminal-data/scanner.json':null,'market-discovery-data/filings.json':index}});
  t.after(()=>browser.close());
  await page.evaluate(()=>window.__T.run('SECW'));
  const root=page.locator('#fx-page-body');
  await root.getByText(/Daily index only/).waitFor({timeout:7000});
  assert.match(await root.innerText(),/EXM/);assert.match(await root.innerText(),/Prices unavailable/);
  assert.deepEqual(errors,[]);
});
