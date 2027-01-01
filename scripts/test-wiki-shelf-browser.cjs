'use strict';
// Front page, topic books, dictionary, comparisons, formulas and practice, against the built package.
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium,firefox,webkit}=require('playwright-core');
const {createServer}=require('./serve-static-preview.cjs');
// WIKI_AXE=1 adds the accessibility scan. axe-core is not a project dependency.
const axe=process.env.WIKI_AXE&&require.resolve('axe-core/axe.min.js');
async function verify(engine,base) {
  const browser=await ({chromium,firefox,webkit})[engine].launch({executablePath:process.env['FYNX_'+engine.toUpperCase()+'_PATH']});
  const errors=[];
  const open=async(options,theme='dark')=>{
    const c=await browser.newContext({serviceWorkers:'block',...options});
    await c.addInitScript(t=>{try{localStorage.setItem('fynx_theme',t);}catch{}},theme);
    await c.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort());
    const p=await c.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));return p;
  };
  const phone={viewport:{width:390,height:844},hasTouch:true,...(engine==='firefox'?{}:{isMobile:true})};
  try {
    let p=await open(phone);
    await p.goto(base+'/wiki');
    // The book changes topic by button, and stops when asked.
    const title=()=>p.textContent('#stage-title'), before=await title();
    await p.tap('#stage-next'); assert.notEqual(await title(),before); assert.equal(await p.textContent('#stage-pause'),'Play');
    await p.tap('#stage-back'); assert.equal(await title(),before);
    const turn=()=>p.evaluate(()=>document.querySelector('.turntable').style.getPropertyValue('--turn'));
    await p.waitForTimeout(400); const still=await turn(); await p.waitForTimeout(400); assert.equal(await turn(),still);
    await p.tap('#stage-pause'); await p.waitForTimeout(400); assert.notEqual(await turn(),still);
    // One tap pulls a book out, Put back returns it, a second tap opens it.
    const book=p.locator('.stacks li a').nth(1);
    await book.scrollIntoViewIfNeeded(); await book.tap();
    await p.locator('#stacks-note h3',{hasText:'Inflation'}).waitFor();
    assert.equal(await p.locator('.stacks li.out').count(),1); assert(p.url().endsWith('/wiki'));
    await p.tap('#stacks-note button'); assert.equal(await p.locator('.stacks li.out').count(),0);
    await book.tap(); await p.waitForTimeout(800); await book.tap(); await p.waitForURL('**/wiki/term/inflation');
    // Question of the day
    await p.goto(base+'/wiki'); await p.locator('#quick').scrollIntoViewIfNeeded(); await p.locator('#quick .choices button').first().tap();
    assert.equal(await p.locator('#quick .right').count(),1); assert.equal(await p.locator('#quick .choices button:disabled').count(),4);
    await p.fill('.ask input','Bond ladder'); await p.tap('.ask button'); await p.waitForURL('**/wiki/suggest?topic=Bond+ladder'); assert.equal(await p.inputValue('[name=topic]'),'Bond ladder');
    // A full round
    await p.goto(base+'/wiki/practice');
    for (let i=0;i<5;i++) { await p.locator('#quiz .choices button').first().tap(); await p.locator('#quiz .after .button').tap(); }
    assert.match(await p.textContent('.score'),/^[0-5]\/5$/); await p.tap('#quiz .button'); assert.match(await p.textContent('#quiz .step'),/Extra round/);
    await p.tap('#tab-cards'); await p.tap('#flash'); assert(await p.locator('#flash.turned').count()); await p.tap('#flash-know'); assert.match(await p.textContent('#flash-count'),/^2 of/);
    await p.selectOption('#deck','insurance'); assert.match(await p.textContent('#flash-count'),/^1 of/);
    // Calculators
    await p.goto(base+'/wiki/term/price-to-earnings-ratio'); await p.fill('.calc input[name=p]','90'); assert.equal(await p.textContent('.calc output'),'22.5x');
    await p.fill('.calc input[name=e]','0'); assert.equal(await p.textContent('.calc output'),'—'); await p.tap('.calc button'); assert.equal(await p.textContent('.calc output'),'15x');
    await p.goto(base+'/finance-map/bonds'); assert.equal(await p.locator('[data-wiki-further] a[href="/wiki/compare/stocks-vs-bonds"]').count(),1);
    await p.goto(base+'/wiki/book/personal-finance'); await p.evaluate(()=>scrollTo(0,1600)); await p.tap('.pill'); await p.locator('.pill-sheet nav a').nth(1).tap(); assert(await p.isHidden('.pill-sheet'));
    await p.context().close();
    // Keyboard, and calm mode
    p=await open({viewport:{width:1440,height:900},reducedMotion:'reduce'},'light');
    await p.goto(base+'/wiki'); assert.equal(await p.textContent('#stage-pause'),'Play'); await p.waitForTimeout(300); const rest=await p.evaluate(()=>document.querySelector('.turntable').style.getPropertyValue('--turn')); await p.waitForTimeout(500);
    assert.equal(await p.evaluate(()=>document.querySelector('.turntable').style.getPropertyValue('--turn')),rest);
    await p.locator('.stacks li a').first().focus(); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await p.locator('#stacks-note h3',{hasText:'Inflation'}).waitFor();
    await p.keyboard.press('ArrowRight'); await p.locator('#stacks-note h3',{hasText:'Gold'}).waitFor(); await p.keyboard.press('Escape'); assert.equal(await p.locator('.stacks li.out').count(),0);
    await p.context().close();
    // Plain links without JavaScript
    p=await open({...phone,javaScriptEnabled:false}); await p.goto(base+'/wiki'); await p.locator('.stacks li a').first().tap(); await p.waitForURL('**/finance-map/stocks'); await p.context().close();
    for (const theme of ['dark','light']) for (const size of [phone,{viewport:{width:1366,height:900}}]) {
      p=await open({...size,reducedMotion:'reduce'},theme);
      for (const route of ['','/term/401k','/compare','/compare/apr-vs-apy','/formulas','/practice','/practice#cards']) {
        await p.goto(base+'/wiki'+route); await p.waitForTimeout(350);
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route);
        if (!axe) continue;
        await p.addScriptTag({path:axe});
        const found=await p.evaluate(()=>axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}).then(r=>[...(r.passes.length<8?['scan did not run']:[]),...r.violations.map(v=>v.id+' '+v.nodes.slice(0,3).map(n=>n.target.join(' ')+' '+(n.any[0]?.message||'')).join(' | '))]));
        if (found.length) errors.push(theme+' '+(size===phone?'phone':'desktop')+' /wiki'+route+': '+found.join('; '));
      }
      await p.context().close();
    }
    assert.deepEqual(errors,[]);
    console.log(engine,browser.version(),'topic shelf, practice, formulas and accessibility passed');
  } finally {await browser.close();}
}
(async()=>{
  const server=createServer({root:path.resolve(__dirname,'../dist')}); await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try {for (const engine of (process.env.BROWSERS||'chromium').split(',')) await verify(engine,'http://127.0.0.1:'+server.address().port);}
  finally {server.closeAllConnections();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
