// Run against a packaged, membership-protected dist. No real Firebase, billing or email calls.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium,webkit} = require('playwright-core');
const {createServer} = require('./serve-static-preview.cjs');
const output = process.env.FYNX_DEMO_SCREENSHOTS;
const engine = process.env.FYNX_DEMO_WEBKIT ? webkit : chromium;

async function exercise(browser,base,width,theme) {
  const page = await browser.newPage({viewport:{width,height:width<700?844:940},reducedMotion:'reduce'});
  const errors = [], requests = [];
  page.setDefaultTimeout(20000);
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(theme=>{
    localStorage.setItem('fynx_theme',theme);
    localStorage.setItem('fx-term-portfolio','[{"symbol":"PRIVATE","qty":2}]');
    localStorage.setItem('fynx.consent.v1',JSON.stringify({v:1,at:new Date().toISOString(),analytics:false,personalization:false}));
  },theme);
  await page.route('**/*',route=>{
    const request=route.request(), url=new URL(request.url());
    requests.push(decodeURIComponent(url.href)+' '+(request.postData()||''));
    if(url.origin===base || (output && ['fonts.gstatic.com','fonts.googleapis.com'].includes(url.hostname)))return route.continue();
    return route.abort();
  });
  const el = selector=>page.locator(selector);
  const click = selector=>el(selector).click();
  const snap = async name=>{
    if(!output)return;
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:path.join(output,name+'-'+width+'-'+theme+'.png')});
  };
  const fit = selector=>el(selector).evaluate(n=>n.scrollWidth<=n.clientWidth+1);
  try {
    await page.goto(base+'/terminal');
    await el('[data-tape] button').first().waitFor();
    assert(await fit('.ftg-cover'));
    assert(await fit('.ftg-cover>header'));
    assert(await el('.ftg-film video').evaluate(v=>v.muted&&v.paused));
    await snap('home');
    // Every tab swaps in its own video and poster, and only that tab is selected.
    for(const [index,name] of [[1,'terminal/markets'],[2,'terminal/world'],[3,'terminal/ai-lab'],[4,'terminal/builder'],[0,'fynx-terminal-tour']]){
      await click('[data-view="'+index+'"]');
      const shown=await el('.ftg-film video').evaluate(v=>({src:new URL(v.src).pathname,poster:new URL(v.poster).pathname,muted:v.muted,tabs:[...document.querySelectorAll('[data-view]')].map(b=>b.getAttribute('aria-pressed')).join()}));
      assert.equal(shown.src,'/assets/media/'+name+(width<=680?'-720':'')+'.mp4');
      assert.equal(shown.poster,'/assets/media/'+name+'.webp');
      for(const file of [name+'.mp4',name+'-720.mp4',name+'.webp'])assert(fs.existsSync(path.join(__dirname,'../assets/media',file)),file);
      assert(shown.muted&&shown.tabs.split(',').every((on,i)=>(on==='true')===(i===index)));
    }
    await click('.ftg-intro [data-try]');
    await snap('entry');
    await el('#ftg-email').fill('desk@invalid');
    await click('.ftg-entry [type=submit]');
    assert(await el('#ftg-email').evaluate(e=>!e.validity.valid));
    await el('#ftg-email').fill('desk@example.com');
    await click('.ftg-entry [type=submit]');
    await el('.fd-plot').waitFor();
    assert(await fit('.ftd') && await fit('.fd-body') && await fit('.fd-nav'),'demo width '+width);
    assert.equal(await el('#fx-main,#fx-command').count(),0);
    assert.equal(await el('.fd-quote').count(),17);
    assert(!(await el('.ftd').textContent()).includes('PRIVATE'));
    assert(!(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))).includes('desk@example.com'));
    await snap('markets');
    const previous=await el('.fd-price').textContent();
    await click('[data-step="-1"]');
    assert.notEqual(await el('.fd-price').textContent(),previous);
    await click('[data-step="1"]');
    await click('[data-pin=BTCUSD]');
    assert.equal(await el('.fd-quote b').first().textContent(),'BTCUSD');
    await el('.fd-search input').fill('bitcoin');
    await click('[data-results] [data-symbol=BTCUSD]');
    assert.match(await el('.fd-graph strong').first().textContent(),/BTCUSD/);
    await el('.fd-search input').fill('gold');
    await el('.fd-search input').press('Enter');
    assert.match(await el('.fd-graph strong').first().textContent(),/XAUUSD/);
    await el('.fd-plot').press('Home');
    assert.equal(await el('.fd-plot').getAttribute('aria-valuenow'),'0');
    await click('[data-wire=news]');
    await el('.fd-filter').fill('invalid-nonexistent-string');
    assert.equal(await el('.fd-wire details:visible').count(),0);
    const headline=await el('.fd-wire summary span').first().textContent();
    await el('.fd-filter').fill(headline.slice(0,16));
    await el('.fd-wire summary').first().click();
    const story=await el('.fd-wire a').first().getAttribute('href');
    assert.match(story,/^\/intelligence\/[a-z0-9-]+\/$/);
    assert.equal((await page.request.get(base+story)).status(),200);
    await click('[data-wire=moves]');
    await click('[data-period="21"]');
    assert.match(await el('.fd-heat small').textContent(),/21/);
    await click('[data-desk="1"]');
    await click('[data-fx=AUD]');
    assert.equal(await el('.fd-graph svg circle').count(),5);
    await click('[data-filter=high]');
    assert.equal(await el('.fd-calendar i:not(.hot)').count(),0);
    await el('.fd-calendar summary').first().click();
    assert(await el('.fd-calendar details[open]').isVisible());
    await el('.fd-body').evaluate(n=>n.scrollTop=0);
    await snap('macro');
    const linked = el('.fd-calendar details[open] [data-session]').first();
    const linkedSymbol = await linked.getAttribute('data-symbol');
    await linked.click();
    assert((await el('.fd-graph strong').first().textContent()).includes(linkedSymbol));
    await click('[data-desk="2"]');
    const stats=await el('.fd-key').textContent();
    await click('[data-average="10"]');
    assert.notEqual(await el('.fd-key').textContent(),stats);
    await snap('lab');
    await click('[data-desk="3"]');
    await click('[data-shot="4"]');
    await el('.fd-gallery img').evaluate(i=>i.decode());
    await snap('desks');
    await click('[data-offer=pro]');
    await el('.member-next').waitFor();
    assert.equal(await el('.member-next').getAttribute('href'),'/pro?plan=pro#plans');
    assert(await fit('.ftg-cover'));
    await snap('plans');
    if(width>=1024){
      for(const extension of ['url','webloc']){
        const [item]=await Promise.all([page.waitForEvent('download'),click('.ftg-files a[href$=".'+extension+'"]')]);
        assert(item.suggestedFilename().endsWith('.'+extension));
        assert(fs.readFileSync(await item.path(),'utf8').includes('https://fynxnews.com/terminal'));
      }
    }
    await click('.ftg-intro [data-try]');
    await el('.fd-gallery').waitFor();
    await click('[data-shot="7"]');
    await click('[data-offer=plus]');
    assert.equal(await el('.member-next').getAttribute('href'),'/pro?plan=plus#plans');
    await click('.ftg-intro [data-try]');
    await click('[data-upgrade]');
    await el('.member-next').waitFor();
    await click('.ftg-intro [data-try]');
    await click('[data-exit]');
    await click('.member-actions a[href^="/auth/signup"]');
    await el('.fx-auth-terminal').waitFor({state:'attached'});
    assert.equal(await el('.fx-card-brand span').textContent(),'TERMINAL');
    assert.equal(await el('input[name=email]').inputValue(),'desk@example.com');
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('fynx.terminal.signup')),null);
    assert(!requests.some(r=>r.includes('desk@example.com')||/\/assets\/(markets|terminal)-[a-f0-9]{16}\.json/.test(r)));
    await page.goto(base+'/auth/login?returnTo=%2Fterminal');
    await el('.fx-terminal-downloads').waitFor();
    assert(await fit('body'));
    await page.goto(base+'/auth/login?returnTo=%2Fprofile');
    await el('.fx-card').waitFor();
    assert.equal(await el('.fx-terminal-shot').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Passed', engine.name(),width,theme);
  } catch (error) {
    console.error('Failure on', page.url(), width, errors);
    throw error;
  } finally { await page.close(); }
}
async function run(){
  const server=createServer();
  const browser=await engine.launch(engine===webkit ? {executablePath:process.env.FYNX_WEBKIT_PATH} : {channel:'chrome'});
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    for(const [width,theme] of [[1440,'light'],[390,'light'],[320,'dark'],[1024,'dark']])
      await exercise(browser,'http://127.0.0.1:'+server.address().port,width,theme);
  }finally{ server.close(); await browser.close(); }
}
run().catch(err=>{console.error(err);process.exitCode=1;});
