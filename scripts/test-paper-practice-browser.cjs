'use strict';
// Isolated component test on the checked-in HTML, desk scripts and shared styles.
// No Firebase or provider calls. Set PAPER_SNAPSHOT to a current public scanner.json
// for a second run with dated data and optional desktop / phone captures.
const assert = require('node:assert/strict'), fs = require('node:fs');
const engines = require('playwright-core');
const base = 'http://127.0.0.1:8961';
const source = process.env.PAPER_SNAPSHOT && JSON.parse(fs.readFileSync(process.env.PAPER_SNAPSHOT,'utf8'));
const scanner = () => source || {stocks:{asOf:new Date().toISOString(), rows:[['NVDA','Fixture only',100,1]]}};
async function check(engine) {
  const browser = await engines[engine].launch({executablePath:process.env['FYNX_'+engine.toUpperCase()+'_PATH']});
  try {
    const p = await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
    const errors = [];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(25000);
    let missing = false;
    await p.route('**/*',route=>{
      const u = new URL(route.request().url()), path = u.pathname.slice(1);
      if (u.hostname === 'raw.githubusercontent.com' && path.endsWith('/terminal-data/scanner.json'))
        return route.fulfill({json:missing ? {} : scanner(),headers:{'access-control-allow-origin':'*'}});
      if (u.origin !== base) return route.abort();
      if (path === 'paper-trading') return route.fulfill({path:'paper-trading.html'});
      if (path === 'assets/js/trade-account.js') return route.fulfill({contentType:'application/javascript',body:
        'export function observe(cb){window.switchPortfolio=cb;cb(null)}'});
      if (/^assets\/(?:js\/desk\/[a-z-]+\.js|[a-zA-Z0-9/-]+\.css)$/.test(path) && fs.existsSync(path)) return route.fulfill({path});
      if (path.endsWith('.js')) return route.fulfill({contentType:'application/javascript', body:''});
      return route.abort();
    });
    const fits = async width => {
      await p.setViewportSize({width,height:900});
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), 'page overflow '+width);
    };
    const order = async (side,qty) => {
      await p.selectOption('#paper-form [name=side]',side);
      await p.fill('#paper-form [name=qty]',String(qty));
      await p.click('#paper-form button[type=submit]');
      await p.waitForFunction(()=>document.querySelector('#paper-status').textContent.includes('Practice order filled'));
    };
    await p.goto(base+'/paper-trading?symbol=NVDA&kind=stock',{waitUntil:'domcontentloaded'});
    await p.waitForFunction(()=>document.querySelector('#paper-sync').textContent.includes('Guest') && document.querySelector('#paper-form [name=search]').value==='NVDA');
    assert.match(await p.textContent('#paper-model'), /100,000/);
    await p.click('#paper-config summary');
    await p.fill('#paper-reset [name=initial]','0');
    await p.click('#paper-reset button');
    assert.equal(await p.locator('#paper-reset').evaluate(el=>el.checkValidity()), false);
    for (const [name,value] of Object.entries({initial:25000,spread:20,fee:5})) await p.fill('#paper-reset [name='+name+']',String(value));
    for (const width of [320,390,768,1440]) await fits(width);
    p.once('dialog',d=>d.dismiss());
    await p.click('#paper-reset button');
    assert.match(await p.textContent('#paper-model'), /100,000/);
    p.once('dialog',d=>d.accept());
    await p.click('#paper-reset button');
    assert.match(await p.textContent('#paper-model'), /25,000.*20 bp.*5 bp/);
    await p.click('#paper-size');
    assert.match(await p.textContent('#paper-estimate'), /Buying power/);
    assert.equal(await p.inputValue('#paper-form [name=qty]'),'');
    await order('buy',10);
    await order('sell',3);
    await p.locator('#paper-account svg[role=img]').waitFor();
    assert.match(await p.textContent('#paper-account'), /Largest holding.*NVDA/);
    assert.equal(await p.locator('[aria-label="Last 20 simulated fills"] tbody tr').count(),2);
    const [download] = await Promise.all([p.waitForEvent('download'), p.getByText('Download closed trades for the Journal',{exact:true}).click()]);
    assert.equal(download.suggestedFilename(),'fynx-paper-trades.csv');
    const csv = fs.readFileSync(await download.path(),'utf8');
    assert.match(csv,/PAPER-\d+-P1,NVDA/);
    if (!source) assert.match(csv,/100\.1,99\.9,-0\.3,0,-0\.60/);
    await p.reload();
    await p.locator('#paper-account svg[role=img]').waitFor();
    assert.equal(await p.inputValue('#paper-reset [name=initial]'),'25000');
    for (const width of [320,390,768,1440]) {
      await p.evaluate(dark=>document.documentElement.dataset.theme=dark?'dark':'light',width<700);
      await fits(width);
      if (source && (width===390 || width===1440) && engine==='chromium') {
        await p.locator('#paper-account').screenshot({path:'output/playwright/paper-'+width+'.png'});
      }
    }
    // A rejected save must leave only the last confirmed private state visible.
    await p.evaluate(()=>window.switchPortfolio({active:()=>true,load:async()=>null,commit:async()=>{throw new Error('Changed on another device.');}}));
    assert.match(await p.textContent('#paper-model'), /100,000/);
    assert.equal(await p.locator('#paper-account svg[role=img]').count(),0);
    await p.fill('#paper-form [name=qty]','1');
    await p.click('#paper-form button[type=submit]');
    await p.waitForFunction(()=>document.querySelector('#paper-sync').textContent.includes('not confirmed'));
    assert.ok(await p.isDisabled('#paper-form button[type=submit]'));
    await p.evaluate(()=>window.switchPortfolio(null));
    await p.locator('#paper-account svg[role=img]').waitFor();
    assert.match(await p.textContent('#paper-model'),/25,000/);
    missing = true;
    await p.reload();
    await p.waitForFunction(()=>document.querySelector('#paper-status').textContent.includes('unavailable'));
    assert.ok(await p.isDisabled('#paper-form button[type=submit]'));
    assert.match(await p.textContent('#paper-account'), /Weights need/);
    assert.deepEqual(errors,[]);
    console.log('PASS', engine, browser.version(), source ? source.stocks.asOf : 'test fixture', 'settings, estimates, guest fills, history, chart, export, reload, rejected private write, guest restore, missing data and layouts');
  } finally {await browser.close();}
}
(async()=>{for (const engine of (process.env.BROWSERS||'chromium').split(',')) await check(engine);})().catch(e=>{console.error(e);process.exitCode=1;});
