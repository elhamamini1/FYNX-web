'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const {open, F} = require('./prodesk-browser.cjs');

// Use an isolated, dated snapshot with a known largest change. Leave missing
// volumes and SEC access explicit, with no network traffic in the browser.
function fixtures() {
  const syms = ['AAPL','MSFT','NVDA','TSLA','QQQ','ABC','DEF','GHI','JKL','MNO','PQR','STU'];
  const dates = [];
  for (let t=Date.UTC(2024,11,20); t<=Date.UTC(2025,11,23); t+=86400000) {
    const d=new Date(t);
    if (d.getUTCDay()%6) dates.push(d.toISOString().slice(0,10));
  }
  const indices = {ndx:syms,sp500:syms.slice(0,5),dow:[syms[0]]};
  const info = {}, prices = {};
  for (const [i,s] of syms.entries()) {
    info[s] = {n:'Company '+s, sec:i<3?'Technology':'Industrial'};
    prices[s] = dates.map((_,j)=>100+i+j/10);
  }
  prices.AAPL[dates.length-1]=175;
  const history = {version:1,dates,indices,prices,generatedAt:dates.at(-1)+'T22:00:00Z'};
  return {
    samples:{
      'market-discovery-data/history.json':history,
      'terminal-data/equities.json':{version:1,indices,info,closes:{}},
      'terminal-data/scanner.json':{version:1,generatedAt:history.generatedAt,sources:{stocks:'Test'},stocks:{
        asOf:history.generatedAt,
        fields:['symbol','name','price','changePct','volume','marketCap','sector','industry','country','ipoYear','themes'],
        rows:syms.map((s,i)=>[s,info[s].n,prices[s].at(-1),i,200000,1e9,info[s].sec,'Test','US',2011,[]])
      }}
    },
    market:{
      bars:q=>({symbol:q.symbol,interval:q.interval,day:dates,c:prices[q.symbol],v:dates.map((_,i)=>1000+i)}),
      closes:q=>F.closes10y(q.symbols.split(','))
    },
    research:{
      directory:()=>({companies:[{cik:123,symbol:'AAPL',name:'Apple'}]}),
      filings:q=>({cik:+q.cik,filings:[{accession:'0000000123-25-000001',filed:dates.at(-1),form:'8-K'}]})
    }
  };
}

for (const width of [1440,390]) {
  test('BROWSE · controls, exports, date cursor, comparisons and SEC context at '+width, async t=>{
    const {page,browser,errors,go,calls}=await open({width,height:900,touch:width<700,...fixtures()});
    t.after(()=>browser.close());
    page.setDefaultTimeout(7000);
    await page.locator('button:has-text("Reject optional")').first().click({timeout:2500}).catch(()=>{});
    const root=page.locator('#fx-page-body');
    const click=name=>root.getByRole('button',{name,exact:true}).click();
    const tiles=root.locator('.cb-tile');
    const label=name=>root.getByLabel(name,{exact:true});
    await page.evaluate(()=>window.__T.run('BROWSE ndx'));
    await tiles.first().waitFor();
    assert.equal(await tiles.count(),9);
    assert.equal(await root.locator('.cb-count').textContent(),'1–9 of 12');
    assert.equal(await root.locator('.cb-volume').count(),0);
    assert.equal(calls.filter(q=>q.op==='bars'&&q.symbol==='AAPL').length,0);
    if (width===1440) {
      await root.locator('.cb-plot').first().hover();
      const dates=await root.locator('.cb-name').allTextContents();
      assert.match(dates[0],/^2025-/);
      assert.equal(new Set(dates).size,1);
      await page.keyboard.press('ArrowRight');
    } else await click('Next page');
    assert.equal(await root.locator('.cb-count').textContent(),'10–12 of 12');
    await click('Previous page');
    if (width===390) await click('Chart filters and settings');
    await label('Sector').selectOption('Technology');
    assert.equal(await tiles.count(),3);
    await label('Moving average').selectOption('50');
    assert.match(await tiles.first().textContent(),/SMA 50/);
    await click('Show volume');
    await root.getByText('Volume · 3 / 3',{exact:true}).waitFor();
    assert.equal(await root.locator('.cb-volume').count(),3);
    await click('Show 10Y');
    await root.getByText(/adjusted daily closes via FYNX/).waitFor();
    assert.equal(await tiles.count(),3);
    assert.equal(calls.find(q=>q.op==='closes' && q.range==='10y' && q.symbols.includes('AAPL'))?.symbols.split(',').length,3);
    await click('Show 1M');
    await label('Chart or matrix').selectOption('returns');
    await click('Sort by Ticker');
    await click('Select AAPL for comparison');
    await click('Select MSFT for comparison');
    const [file]=await Promise.all([page.waitForEvent('download'),click('All results CSV')]);
    const csv=await readFile(await file.path(),'utf8');
    assert.match(csv,/Close date/);
    assert.equal(csv.trim().split(/\r?\n/).length,4);
    await label('Chart or matrix').selectOption('trend');
    assert.equal(await root.locator('[aria-label="Sort by RSI 14"]').count(),1);
    assert.equal(await root.evaluate(b=>b.scrollWidth-b.clientWidth),0);
    await click('Compare selected');
    await page.waitForURL(u=>u.searchParams.get('cmp')==='AAPL,MSFT');

    await go('chart','AAPL','.pg-pchart');
    await root.getByText('Largest moves and same-day filings').click();
    const link=root.locator('.cb-moves a');
    await link.waitFor();
    assert.match(await link.getAttribute('href'),/^https:\/\/www.sec.gov\/Archives\/edgar\/data\/123\/000000012325000001\//);
    assert.match(await root.locator('.cb-moves tr').nth(1).textContent(),/2025-12-23.*8-K/);
    await root.getByText(/Switch chart · Watchlists/).click();
    await click('Switch chart to MSFT');
    await root.locator('.pg-pchart').waitFor();
    await page.waitForFunction(()=>location.hash.toUpperCase().includes('MSFT'));
    await click('Show breadth');
    await root.getByText('SMA 200',{exact:true}).first().waitFor();
    await go('signals','ndx:all','.tsg-controls');
    await label('Find stocks in this universe').fill('Company MSFT');
    await click('Chart matches');
    await tiles.first().waitFor();
    assert.equal(await tiles.count(),1);
    assert.equal(await root.locator('.cb-ticker').textContent(),'MSFT');
    assert.equal(await label('Stock universe').inputValue(),'matches');
    assert.equal(await page.evaluate(()=>JSON.stringify(history.state).includes('Company MSFT')),false);
    assert.equal(new URL(page.url()).hash.toLowerCase(),'#browse/matches');
    await click('Show 3M');
    assert.equal(await label('Rank charts').inputValue(),'screenRank');
    await label('Stock universe').selectOption('ndx');
    assert.equal(await tiles.count(),9);
    await go('scan','stocks','.sc-bar');
    await click('Chart matches');
    await tiles.first().waitFor();
    assert.equal(await root.locator('.cb-ticker').first().textContent(),'STU');
    assert.equal(await root.locator('.cb-count').textContent(),'1–9 of 12');
    await go('mywl');
    await click('View charts');
    await tiles.first().waitFor();
    assert.equal(await label('Stock universe').inputValue(),'list:0');
    assert.equal(await tiles.count(),4);
    await go('charts','AAPL','.st-cgrid');
    assert.equal(await tiles.count(),0);
    await click('Browse index charts →');
    await tiles.first().waitFor();
    assert.equal(await label('Stock universe').inputValue(),'ndx');
    assert.deepEqual(errors,[]);
  });
}
