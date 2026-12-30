// Run against a packaged, membership-protected dist. No real Firebase, billing or email calls.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {chromium,webkit} = require('playwright-core');
const {createServer} = require('./serve-static-preview.cjs');
const output = process.env.FYNX_DEMO_SCREENSHOTS;
const engine = process.env.FYNX_DEMO_WEBKIT ? webkit : chromium;

// Navigate directly from lock to lock. Changing only the heading, leaving
// an old image in place or falling back to an unrelated board must all fail.
async function checkPreviews(frame) {
  const checked = await frame.locator('body').evaluate(async body=>{
    const lock = body.querySelector('.demo-locked'), main = body.querySelector('#fx-main');
    const ids = [];
    async function check(button,id) {
      const old = lock.querySelector('img');
      button.click();
      const img = lock.querySelector('img');
      if (lock.hidden || !main.hidden || img===old || !img.src.includes('/terminal-demo/'+id+'.jpg?'))
        throw Error('Wrong locked preview for '+id+': '+img.src);
      await img.decode();
      if (img.naturalWidth<1000 || img.naturalHeight<450) throw Error('Incomplete preview for '+id);
      ids.push(id);
    }
    for (const button of body.querySelectorAll('#fx-deskbar-list .demo-lock'))
      await check(button,button.textContent.trim().toLowerCase().replaceAll(' ','-'));
    for (const button of body.querySelectorAll('#tr-nav .tr-nav-btn')) await check(button,button.dataset.page);
    const shortcuts = ['news','mkts','macro','edge','intel','research','journal','calc','cal','option-chain','world','settings','menu','builder'];
    const keys = body.querySelectorAll('#fx-keys button');
    for (const [i,id] of shortcuts.entries()) await check(keys[i+1],id);
    const panels = {intel:'intel',pos:'cot',term:'vol',desks:'news',opt:'option-chain',tools:'calc'};
    for (const [slot,id] of Object.entries(panels)) await check(body.querySelector('#tp-'+slot+' .demo-tile'),id);
    lock.querySelector('[data-return]').click();
    return ids;
  });
  assert.equal(new Set(checked.slice(0,22)).size,22);
  assert.equal(checked[1],'perps');
  assert.equal(checked.length,22+11+14+6);
}

async function exercise(browser,base,width,theme) {
  const iphone = engine === webkit && width === 390;
  const page = await browser.newPage({
    viewport:{width,height:width<700?844:940}, reducedMotion:'reduce',
    ...(iphone ? {isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'} : {})
  });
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
    await page.waitForFunction(()=>typeof document.querySelector('.ftd iframe')?.contentWindow?.mountDemo === 'function');
    assert.equal(await page.frameLocator('.ftd iframe').locator('#fx-main .tp').count(),0,'no panels mounted before validation');
    await el('#ftg-email').fill('desk@invalid');
    await click('.ftg-entry [type=submit]');
    assert(await el('#ftg-email').evaluate(e=>!e.validity.valid));
    await el('#ftg-email').fill('desk@example.com');
    await click('.ftg-entry [type=submit]');
    const frame = page.frameLocator('.ftd iframe');
    const item = selector=>frame.locator(selector);
    const press = selector=>item(selector).first().click();
    await item('#b-focus .fx-chart').waitFor();
    assert(await fit('.ftd'));
    assert(await item('body').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
    assert.equal(await el('#fx-main,#fx-command').count(),0);
    assert.equal(await item('#fx-main .tp:not(.demo-preview):visible').count(),10);
    assert.equal(await item('.fx-editing,#fx-page,[data-full],[data-markets]').count(),0);
    assert.equal(await item('#fx-quotes .fx-q').count(),17);
    assert.equal(await item('#fx-deskbar-list .fx-desk').count(),23);
    assert.equal(await item('#fx-deskbar-list .demo-lock').count(),22);
    assert.equal(await item('#fx-course-btn.demo-lock,#fx-course-m.demo-lock').count(),2);
    if (width>760 || iphone) {
      if (iphone) {
        await press('#fx-mmenu');
        await press('#fi-tools');
      }
      await press(iphone?'#fx-course-m':'#fx-course-btn');
      assert.equal(await item('#demo-title').textContent(),'Terminal Course');
      await press('[data-return]');
    }
    assert.equal(await item('#fx-keys .fx-key').count(),15);
    assert.equal(await item('#tr-nav .tr-nav-btn').count(),11);
    assert.equal(await item('.tp-b:empty').count(),0);
    assert.equal(await item('.demo-preview .demo-tile').count(),6);
    if (width===1440) {
      await checkPreviews(frame);
      assert.equal(await item('#fx-main .tp:not(.demo-preview):visible').count(),10);
    }
    assert.equal(await item('#fx-main .tp-b').count(),10);
    assert(!(await item('body').textContent()).includes('PRIVATE'));
    assert(!(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))).includes('desk@example.com'));
    await snap('markets');
    const previous=await item('#b-focus .fx-stats b').first().textContent();
    await press('#demo-prev');
    assert.notEqual(await item('#b-focus .fx-stats b').first().textContent(),previous);
    await press('#demo-next');
    assert.equal(await item('#demo-date').textContent(),'2026-11-03');
    await press('#demo-play');
    assert.equal(await item('#demo-play').textContent(),'Pause');
    await press('#demo-play');
    await press('#demo-prev');
    await press('#demo-restart');
    assert.equal(await item('#demo-date').textContent(),'2026-11-03');
    assert.equal(await item('#demo-play').textContent(),'Play');
    await press('#b-heat button:nth-child(6)');
    await press('#b-focus .fx-chip');
    assert.match(await item('#b-mkts .fx-sym b').first().textContent(),/★ BTCUSD/);
    await press('#b-movers button');
    await press('#b-perf button');
    await press('#perf-tabs button:text-is("3M")');
    if (iphone) await press('#fx-mmenu');
    await item('#fx-command').fill('bitcoin');
    await press('.pd-sug [data-symbol=BTCUSD]');
    assert.match(await item('#t-focus').textContent(),/BTCUSD/);
    if (iphone) await press('#fx-mmenu');
    await item('#fx-command').fill('gold');
    await item('#fx-command').press('Enter');
    assert.match(await item('#t-focus').textContent(),/XAUUSD/);
    assert.match(await item('#t-range').textContent(),/Gold/);
    await press('#focus-tabs button:text-is("1M")');
    await item('#b-focus .fx-chart').press('Home');
    assert.equal(await item('#b-focus .fx-chart').getAttribute('aria-valuenow'),'1');
    await press('#corr-tabs button:text-is("30D")');
    await press('#b-corr .fx-cc:nth-of-type(2)');
    assert.match(await item('#fx-inspect-body').textContent(),/30 daily returns/);
    await press('#fx-inspect-close');
    await press('#eco-tabs button:text-is("High")');
    assert.equal(await item('#b-eco i:not(.imp-high)').count(),0);
    await press('#b-eco button');
    await press('#fx-inspect-close');
    await press('#b-top .fx-hrow');
    const story = new URL(await item('#fx-inspect-body a').getAttribute('href'));
    assert.equal(story.origin,base);
    assert.match(story.pathname,/^\/intelligence\/[a-z0-9-]+\/$/);
    assert.equal((await page.request.get(story.href)).status(),200);
    await press('#fx-inspect-close');
    await press('#fx-news-pause');
    assert.equal(await item('#fx-news-pause').textContent(),'Play');
    await press('#tp-intel .demo-tile');
    assert.equal(await item('#demo-title').textContent(),'Intelligence');
    await press('[data-return]');
    await press('#tp-focus .tp-link');
    await item('.demo-locked:visible').waitFor();
    assert.equal(await item('.tp:visible').count(),0);
    await press('[data-return]');
    if (iphone) await press('#fx-mmenu');
    await press('.fx-desk:text-is("WORLD")');
    await item('.demo-locked img').evaluate(i=>i.decode());
    await snap('locked');
    assert.equal(await item('#demo-title').textContent(),'World');
    await press('[data-return]');
    assert.equal(await item('#fx-main .tp:not(.demo-preview):visible').count(),10);
    assert.match(await item('#t-focus').textContent(),/XAUUSD/);
    assert.equal(await item('#focus-tabs button.on').textContent(),'1M');
    if (iphone) await press('#fx-mmenu');
    await item('#fx-command').fill('DESK QUANT');
    await item('#fx-command').press('Enter');
    assert.equal(await item('#demo-title').textContent(),'Quant');
    await press('[data-return]');
    if(width>=1024){
      await press('#fx-tb-research');
      await press('#fx-tb-research-menu button:has-text("AI Lab")');
    }else {
      if (iphone) await press('#fx-mmenu');
      await press('.fx-desk:text-is("AI LAB")');
    }
    assert.equal(await item('#demo-title').textContent(),'AI Lab');
    await press('.demo-locked [data-upgrade]');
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
    await item('#b-focus .fx-chart').waitFor();
    await press('.demo-upgrade');
    await el('.member-next').waitFor();
    await click('.ftg-intro [data-try]');
    await press('.demo-exit');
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
  const browser=await engine.launch(engine===webkit ? {executablePath:process.env.FYNX_WEBKIT_PATH} : process.env.FYNX_CHROMIUM_PATH ? {executablePath:process.env.FYNX_CHROMIUM_PATH} : {channel:'chrome'});
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    for(const [width,theme] of [[1440,'light'],[390,'light'],[320,'dark'],[1024,'dark']])
      await exercise(browser,'http://127.0.0.1:'+server.address().port,width,theme);
  }finally{ server.close(); await browser.close(); }
}
run().catch(err=>{console.error(err);process.exitCode=1;});
