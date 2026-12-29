'use strict';
// Use deterministic responses for third-party feeds and prevent accidental requests to production.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createServer}=require('./serve-static-preview.cjs');
const root=process.env.TEST_SITE_ROOT||require('node:path').resolve(__dirname,'..');
const server=createServer({root});
const asOf=new Date().toISOString(), cik=1, symbol='NVDA', accession='0000000001-26-000001';
const fact=value=>({value,accession});
const quote={symbol,price:100,previousClose:98,type:"EQUITY",currency:'USD',changePercent:2,asOf};
const fixtures={
  fulltext:{fetchedAt:asOf,hits:[
    {cik,accession,form:'10-Q',date:'2025-08-01',url:'https://www.sec.gov/Archives/edgar/data/1/test.htm'},
    {cik,accession,form:'10-Q',date:'2025-08-01',url:'https://www.sec.gov/Archives/edgar/data/1/exhibit.htm'},{cik:22,form:'10-K',url:'https://www.sec.gov/Archives/edgar/data/22/wrong.htm'}]},
  filings:{cik,fetchedAt:asOf,filings:[
    {form:'4',filed:'2026-01-01',accession,url:'https://example.org/untrusted'},
    {form:'10-K',filed:'2025-12-01',accession:'0000000001-25-000010'},
    {form:'10-K',filed:'2024-12-01',accession:'bad/path'}]},
  directory:{companies:[{cik,name:'Example company',symbol:'TEST, NVDA'}]},
  financials:{cik,fetchedAt:asOf,periods:['2025-12-31','2024-12-31'],annual:{'2025-12-31':{revenue:fact(1000),income:fact(50)},'2024-12-31':{revenue:fact(500),income:fact(100)}}},
  insiders:{cik,forms:[{filed:'2026-01-01',owners:[{name:'Sample insider'}],trades:[{code:'P',date:'2025-12-30',value:200}]}]},
  earnings:{cik,fetchedAt:asOf,releases:[{filed:'2026-01-01',accession,eps:{eps:1},tone:{guidance:'maintained'}}]},
  risks:{cik,previous:{filed:'2024'},latest:{filed:'2025'},diff:{added:1,removed:0,rewritten:2,topicsBefore:{},topicsNow:{supply:2}}},
  chart:{...quote,rows:Array.from({length:22},(_,i)=>({
    date:new Date(Date.UTC(2025,11,10+i)).toISOString().slice(0,10),close:i===21?100:80,volume:i===21?200:100
  }))},
  quotes:{quotes:{NVDA:quote}},
  symbol:{items:[{title:'Quarterly update',link:'https://example.org/story',pubDate:asOf},{title:'Invalid link',link:'javascript:void(0)',pubDate:asOf}]}
};
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch(process.env.CHROMIUM_PATH || process.env.FYNX_CHROMIUM_PATH
    ? {executablePath:process.env.CHROMIUM_PATH || process.env.FYNX_CHROMIUM_PATH} : {channel:'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:1366,height:950}});
    page.setDefaultTimeout(6500);
    const errors=[],requests=[];let offline=false, failure='';
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(!offline&&url.pathname.endsWith('/investors.json')){
        const position={t:'NVDA',s:20,v:2000,w:5,c:12};
        const fund={id:1,name:'Test manager',period:'2026-09-30',filed:'2026-11-16',before:'2026-06-30',
          url:'https://www.sec.gov/Archives/edgar/data/1/000000000126000001/0000000001-26-000001-index.htm',
          top:[position],added:[position]};
        return route.fulfill({json:{source:'SEC Form 13F-HR',generatedAt:asOf,funds:[fund]},
          headers:{'access-control-allow-origin':'*'}});
      }
      if(url.origin===origin)return route.continue();
      const q=url.searchParams, name=q.get('action')||q.get('op')||q.get('kind');
      requests.push([url.hostname,name]);
      const respond=(status,json)=>route.fulfill({status,json,headers:{'access-control-allow-origin':'*'}});
      if(failure && ['insiders','risks'].includes(name)){
        if(failure==='legacy' && url.hostname.endsWith('vercel.app'))return respond(400,{error:'Choose a supported research action.'});
        if(failure==='invalid')return respond(400,{error:'Choose a valid SEC company.'});
        if(failure!=='legacy')return respond(502,{error:'Parser unavailable'});
      }
      if(!offline&&Object.hasOwn(fixtures,name))return route.fulfill({json:fixtures[name],headers:{'access-control-allow-origin':'*'}});
      return route.abort();
    });
    const go=path=>page.goto(origin+path,{waitUntil:'domcontentloaded'});
    const show=async (selector,pattern)=>{await page.locator(selector).filter({hasText:pattern}).first().waitFor();};
    const picture=async name=>{if(process.env.CI_PICTURES)await page.screenshot({path:'/tmp/'+name+'.png'});};
    const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),page.url());
    await go('/');await show('#home','Check the source');await picture('front');
    await go('/company?symbol=nvda');
    await show('#casebook','Revenue rose');await show('#casebook','Net income fell');await show('#headlines','Quarterly update');
    await show('#history','+25.00%');assert(!await page.getByText('Invalid link').count());
    await show('#history','exceeded 20 of the prior 20 daily moves');
    await show('#history','2.00× the prior 20-session average');
    assert.equal(await page.locator('#history a[href="#headlines"]').count(),1);
    await page.click('#all-reports');
    await show('#earnings','maintained');await show('#insiders','Sample insider');await show('#risks','2 mentions');
    assert.equal(await page.locator('#ticker-tools a[href="/tools/fair-value?symbol=NVDA"]').count(),1);
    await page.fill('#supply-form input','Example');
    await page.click('#supply-form button');await show('#supply-results','10-Q');
    assert.equal(await page.locator('#supply-results a').count(),1);
    await page.fill('#supply-form input','Changed');
    assert.equal(await page.locator('#supply-results a').count(),0);
    await page.evaluate(()=>window.scrollTo(0,0));
    await picture('company');await fits();
    await page.setViewportSize({width:360,height:800});await fits();await picture('small');
    // The same holding occurs in two legacy shortlists. Keep one manager row.
    await show('#managers','Test manager');
    assert.equal(await page.locator('#managers tbody tr').count(),1);
    await show('#managers','selected changes only');
    // Use the actual shipped filing to verify geography, grouped partners and offline fallback.
    fixtures.directory.companies[0].cik=1045810;
    await go('/company?symbol=NVDA');
    await show('#geography','Taiwan');
    assert.equal(await page.locator('#geography meter').count(),4);
    await page.getByLabel('Revenue year').selectOption('2025-01-26');
    const [csv]=await Promise.all([page.waitForEvent('download'),page.getByText('Export revenue CSV').click()]);
    const values=fs.readFileSync(await csv.path(),'utf8');
    assert(values.includes('77482000000')&&!values.includes('149617000000'));
    await page.getByLabel('Filter supply chain').fill('Samsung');
    assert.equal(await page.locator('#partners .ci-row').count(),1);
    await show('#partners','Memory');await show('#partners','Wafer fabrication');
    await page.getByText('Check latest filing').click();
    await show('#exposure-actions','saved report remains');await show('#geography','Taiwan');
    await fits();
    fixtures.directory.companies[0].cik=cik;
    await go('/research/notebook?symbol=NVDA');
    assert.equal(await page.inputValue('#symbol'),'NVDA');
    await page.fill('#units','10');await page.click('#add-position button');
    await show('#positions','Price move on 10 shares · $20.00');
    await show('#positions','Quarterly update');await show('#positions','displayed quote');
    await page.getByLabel('Return per +100').fill('-8');
    await show('#scenario','980.00');await fits();await picture('notebook');
    await page.getByText('Two-condition alert',{exact:true}).click();
    await page.getByLabel('Alert price').fill('95');await page.getByLabel('Minimum absolute').fill('2');
    await show('#positions','Both conditions met');await page.getByLabel('Minimum absolute').fill('3');
    await show('#positions','Conditions not both met');
    await page.getByText('Thesis, evidence and forecast').click();
    await page.getByLabel('Investment thesis').fill('<em>Private note</em>');
    await page.getByLabel('Forecast price').fill('110');
    await page.getByLabel('Review date').fill('2099-01-01');
    await page.click('#archive-save');
    await show('#archive-status','Account connection unavailable');
    // Account stub exercises save, record filtering and account switching, without a login.
    await page.evaluate(()=>{
      const records=[];
      window.FynxAccountSync={sync:{uid:'sample',ready:true,records:()=>records},
        subscribe:fn=>{window.onAccountChange=fn;return ()=>{};},
        saveMany:async entries=>{records.push(...entries);}};
    });
    await page.click('#archive-save');
    await show('#archive','110.00');
    const saved=await page.evaluate(()=>window.FynxAccountSync.sync.records()[0]);
    assert.equal(saved.domain,'researchNotes');
    assert.equal(saved.data.forecast.symbol,'NVDA');
    assert(!('units' in saved.data.forecast));
    const download=async id=>{
      const [d]=await Promise.all([page.waitForEvent('download'),page.click(id)]);
      return JSON.parse(fs.readFileSync(await d.path(),'utf8'));
    };
    const review=await download('#share-file');
    assert.deepEqual(Object.keys(review.items[0]).sort(),['counter','due','relation','symbol','target','thesis']);
    const full=await download('#save-file');assert.equal(full.items[0].units,10);
    const upload=obj=>page.setInputFiles('#open-file',{name:'report.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))});
    await upload(full);await show('#file-status','already exists');
    await page.evaluate(()=>window.onAccountChange({uid:null}));
    assert.equal(await page.locator('#positions section').count(),0);
    assert.equal(await page.locator('#archive details').count(),0);
    await go('/research/notebook');
    await upload(review);await show('#file-status','Imported 1');
    await page.getByText('Investment committee review',{exact:true}).click();
    await page.getByLabel('Reviewer name').fill('Analyst A');
    await page.getByLabel('Review stance').selectOption('Challenge');
    await page.getByLabel('Reason and evidence').fill('<b>Check costs</b>');
    await fits();
    const response=await download('button:text("Download response")');
    assert.deepEqual(Object.keys(response).sort(),['draft','format','reply']);
    assert.deepEqual(response.draft,review.items[0]);
    await go('/research/notebook');await upload(full);await show('#scenario','980.00');
    await upload({...response,draft:{...response.draft,target:99}});
    await show('#file-status','matching NVDA');
    await upload(response);await show('#positions','Challenge 1');
    await show('#positions','<b>Check costs</b>');
    await upload(response);await show('#file-status','one response per reviewer');
    const reviewed=await download('#save-file');
    assert.equal(reviewed.items[0].round.replies.length,1);assert.equal(reviewed.items[0].units,10);
    assert.deepEqual((await download('#share-file')).items,review.items);
    await go('/research/notebook');await upload(reviewed);
    await page.getByText('Investment committee review',{exact:true}).click();await show('#positions','Challenge 1');
    await page.getByText('Thesis, evidence and forecast').click();
    await page.getByLabel('Forecast price').fill('111');await show('#positions','earlier draft');
    await page.getByText('Thesis, evidence and forecast').click();
    await page.fill('#symbol','BTC-USD');await page.click('#add-position button');
    await show('#notice','crypto pairs are unsupported');
    await page.getByText('Thesis, evidence and forecast').click();
    assert.equal(await page.getByLabel('Investment thesis').inputValue(),'<em>Private note</em>');
    await page.fill('#symbol','AAPL');await page.fill('#units','3');await page.click('#add-position button');
    await show('#scenario','1 of 2');await show('#positions','USD quote unavailable');
    await page.getByLabel('My price (USD)').last().fill('50');await page.getByLabel('Return per +100').last().fill('4');
    await show('#scenario','1,131.50');
    offline=true;await go('/company?symbol=NVDA');await show('#history','unavailable');await show('#annual','unavailable');
    offline=false;fixtures.chart.rows[0].date=fixtures.chart.rows[1].date;
    await page.click('#history button');await show('#history','Daily comparisons unavailable');
    fixtures.chart.rows[0].date='2025-12-10';fixtures.chart.rows[7].volume=null;
    await go('/company?symbol=NVDA');await show('#history','Volume comparison unavailable');
    await show('#history','+25.00%');
    // A known shortened session is complete at 1 p.m. New York time. Earlier prints stay provisional.
    await page.clock.setFixedTime(new Date('2026-12-26T20:30:00Z'));
    fixtures.chart.timezone='America/New_York';
    fixtures.chart.asOf='2026-12-24T18:00:00Z';
    fixtures.chart.rows.at(-1).date='2026-12-24';fixtures.chart.rows[7].volume=100;
    failure='legacy';requests.length=0;
    await go('/company?symbol=NVDA');await show('#history','2.00× the prior 20-session average');
    await page.click('#all-reports');await show('#insiders','Sample insider');await show('#risks','2 mentions');
    assert.deepEqual(requests.filter(([,name])=>name==='risks').map(([host])=>host),
      ['fynxfinanceworld.vercel.app','us-central1-fynx-c7a28.cloudfunctions.net']);
    fixtures.chart.asOf='2026-12-24T17:59:00Z';
    failure='unavailable';requests.length=0;
    await go('/company?symbol=NVDA');await show('#history','closing price is unconfirmed');
    await page.click('#all-reports');await show('#insiders','Form 4 · 2026-01-01');await show('#risks','10-K · 2025-12-01');
    assert.equal(requests.filter(([,name])=>name==='filings').length,1);
    assert.equal(await page.locator('#risks a').count(),1);
    assert.equal(await page.locator('#insiders a').getAttribute('href'),
      'https://www.sec.gov/Archives/edgar/data/1/000000000126000001/0000000001-26-000001-index.htm');
    failure='';await page.click('#risks button');await show('#risks','2 mentions');
    fixtures.filings.cik=999;failure='invalid';requests.length=0;
    await go('/company?symbol=NVDA');await page.click('#all-reports');
    await show('#insiders','Retry Insider filings');await show('#risks','Retry Risk factors');
    assert.equal(await page.locator('#insiders a[href*="Archives"], #risks a[href*="Archives"]').count(),0);
    assert.equal(requests.filter(([,name])=>name==='insiders').length,1);
    await go('/company?symbol=!!');await show('#company-message','Enter a US ticker');
    if(errors.length)console.log(errors.slice(0,5));
    assert.deepEqual(errors,[]);
    console.log('Company, disclosures, ownership, SEC reports, news, notebook, review files, scenarios, alerts and offline recovery passed.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
