'use strict';
const {before,after,test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {chromium,devices} = require('playwright');
const {createServer} = require('./serve-static-preview.cjs');
let browser, server, origin;
before(async()=>{
  server = createServer({root:process.env.FYNX_LEARN_ROOT || path.resolve(__dirname,'..')});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin = 'http://127.0.0.1:'+server.address().port;
  browser = await chromium.launch({executablePath:process.env.FYNX_CHROMIUM_PATH});
});
after(async()=>{ await browser?.close(); server?.close(); });

async function boot(t, hash='',phone=false) {
  const ctx = await browser.newContext({...(phone ? devices['iPhone 13'] : {viewport:{width:1340,height:900}}),serviceWorkers:'block'});
  t.after(()=>ctx.close());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin ? r.continue() : r.abort());
  await page.goto(origin+'/learn'+hash);
  return {page,errors,ctx};
}

test('Learn, Quizzes and Careers work together on a phone, including saved filters and resuming a project', async t=>{
  const {page:p, errors} = await boot(t,'',true);
  const get = selector=>p.locator(selector);
  assert.equal(await get('#learn-content article').count(),9);
  await get('#quizzes-toggle').tap();
  assert.equal(await get('#quiz-content article:visible').count(),10);
  await get('#learning-toggle').tap();
  await get('.career-feature').tap();
  await get('.cl-volume').first().waitFor();
  assert.equal(await get('.cl-volume').count(),50);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await get('[data-category="2"]').tap();
  assert.equal(await get('.cl-volume').count(),7);
  await get('[data-category="0"]').tap();
  await get('.cl-search input').fill('AI Engineer');
  assert.equal(await get('.cl-volume').count(),1);
  await get('.cl-volume [data-save]').tap();
  await get('[data-saved]').tap();
  await get('.cl-search input').fill('');
  assert.equal(await get('.cl-volume').count(),1);
  await get('.cl-volume a').tap();
  await get('[data-next]').tap();
  await get('[data-complete="0"]').tap();
  assert.equal(await get('.cl-progress progress').getAttribute('value'),'1');
  await p.reload();
  await get('#cl-book-title').waitFor();
  assert.equal(await get('.cl-mini .cl-imprint span').first().textContent(),'1 / 12 DONE');
  await get('aside [data-save]').waitFor();
  assert.equal(await get('aside [data-save]').getAttribute('aria-pressed'),'true');
  await get('dialog[open] [data-close]').tap();
  await get('.cl-resume a').tap();
  await p.waitForURL(origin+'/learn#careers/ai-engineer/2');
  assert.ok(await get('[data-month="1"]').evaluate(n=>n.open));
  await p.goBack();
  await get('#quizzes-toggle').tap();
  assert.equal(await get('#quiz-content').isVisible(),true);
  assert.deepEqual(errors,[]);
});

test('all 50 volumes open and render 600 complete projects without horizontal clipping', async t=>{
  const {page:p,errors} = await boot(t,'#careers');
  await p.locator('.cl-volume').first().waitFor();
  const problems = await p.evaluate(async()=>{
    const failures = [];
    const links = [...document.querySelectorAll('.cl-volume > a')];
    if (links.length!==50) failures.push('volume count');
    for (const link of links) {
      const name = link.dataset.book;
      location.hash = link.hash;
      await new Promise(resolve=>window.addEventListener('hashchange',resolve,{once:true}));
      const modal = document.querySelector('.cl-dialog[open]');
      if (!modal || !link.getAttribute('aria-label').startsWith(modal.querySelector('h2').textContent)) { failures.push(name); continue; }
      const rows = modal.querySelectorAll('[data-month]');
      if (rows.length!==12 || modal.scrollWidth>modal.clientWidth+1 || !modal.querySelector('.cl-materials').open) failures.push(name+' layout');
      for (const row of rows) {
        if (!row.querySelector('.cl-reading')?.textContent || row.querySelectorAll('dd').length!==2 ||
            !row.querySelector('[data-complete]') || !row.querySelector('[data-prompt]')) failures.push(name+' project');
      }
    }
    return failures;
  });
  assert.deepEqual(problems,[]);
  assert.deepEqual(errors,[]);
});

test('a shared month opens directly, supports manual copying, honors, downloads and choosing a new track', async t=>{
  const {page:p,errors} = await boot(t,'#careers/quant-trader/4');
  const get = selector=>p.locator(selector);
  await get('[data-month="3"][open]').waitFor();
  await get('[data-honors]').check();
  await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}));
  await get('[data-prompt="3"]').click();
  assert.match(await get('.cl-copy textarea').inputValue(),/Honors review/);
  await get('.cl-copy [data-close]').click();
  await get('[data-link="3"]').click();
  assert.equal(await get('.cl-copy textarea').inputValue(),origin+'/learn#careers/quant-trader/4');
  await get('.cl-copy [data-close]').click();
  async function file(selector) {
    const [download] = await Promise.all([p.waitForEvent('download'),get(selector).click()]);
    return fs.readFileSync(await download.path());
  }
  assert.match((await file('[data-workbook]')).toString(),/## Month 12/);
  await get('.cl-plan summary').click();
  await get('.cl-plan input').fill('2028-01-31');
  assert.match((await file('.cl-plan button')).toString(),/DTSTART;VALUE=DATE:20280229/);
  await get('aside [data-pass]').click();
  await get('.cl-pass input[type=search]').fill('sound designer');
  await get('.cl-pass input[type=text]').fill('Test Learner');
  const png = await file('[data-download]');
  assert.deepEqual([png.toString('ascii',1,4),png.readUInt32BE(16),png.readUInt32BE(20)],['PNG',1200,720]);
  const share = new URL(await get('.cl-pass a').getAttribute('href'));
  assert.equal(share.searchParams.get('url'),origin+'/learn#careers/sound-designer');
  assert.ok(!share.searchParams.get('text').includes('Test Learner'));
  await get('.cl-pass [data-open]').click();
  assert.equal(p.url(),origin+'/learn#careers/sound-designer');
  await p.keyboard.press('Escape');
  await get('dialog[open]').waitFor({state:'hidden'});
  assert.equal(p.url(),origin+'/learn#careers');
  assert.deepEqual(errors,[]);
});

test('full-year completion, Undo, browser history, search shortcut and manual clipboard controls', async t=>{
  const {page:p,errors} = await boot(t,'#careers');
  const get = selector=>p.locator(selector);
  await get('.cl-search input').waitFor();
  await p.keyboard.press('/');
  assert.ok(await get('.cl-search input').evaluate(n=>n===document.activeElement));
  await p.keyboard.type('zzzunknown');
  await get('[data-reset]').click();
  await get('.cl-shelf [data-book="data-scientist"]').click();
  await get('.cl-months').waitFor();
  await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText: async text=>{window.copied=text;}}}));
  await get('[data-prompt="0"]').click();
  assert.match(await p.evaluate(()=>window.copied),/Data Scientist, month 1 of 12/);
  for (let i=0; i<12; i++) {
    await get('[data-next="'+i+'"]').click();
    await get('[data-complete="'+i+'"]').click();
  }
  assert.equal(await get('.cl-progress strong').textContent(),'100%');
  assert.ok(await get('.cl-continue [data-pass]').isVisible());
  await get('[data-complete="11"]').click();
  assert.equal(await get('.cl-progress progress').getAttribute('value'),'11');
  await p.goBack();
  await get('.cl-resume a').waitFor();
  await p.goForward();
  await get('[data-month="11"][open]').waitFor();
  assert.equal(await get('.cl-progress progress').getAttribute('value'),'11');
  assert.deepEqual(errors,[]);
});

test('all lesson and quiz covers load locally and the credits open from both quiz views', async t=>{
  const {page:p,errors} = await boot(t,'',true);
  const paths = new Set();
  async function pictures(selector,expected) {
    const covers = p.locator(selector);
    await covers.first().waitFor();
    assert.equal(await covers.count(),expected);
    const sources = await covers.evaluateAll(async images=>Promise.all(images.map(async image=>{
      image.loading='eager';
      await image.decode();
      if (!image.naturalWidth || getComputedStyle(image).objectFit!=='cover') throw Error(image.src);
      return image.src;
    })));
    assert.equal(new Set(sources).size, expected);
    for (const src of sources) {
      assert.equal(new URL(src).origin,origin);
      assert.match(new URL(src).pathname,/^\/assets\/img\/learn\/[a-z]+\.webp$/);
      paths.add(src);
    }
  }
  await pictures('#learn-content .learning-art',9);
  await p.locator('#quizzes-toggle').tap();
  await pictures('#quiz-content .learning-art',10);
  await p.locator('.learn-image-info').tap();
  await p.locator('#learn-photo-credits[open]').waitFor();
  assert.equal(await p.locator('#learn-photo-credits li').count(),11);
  await p.goto(origin+'/trading-quizzes');
  await pictures('#categories .quiz-art',11);
  assert.equal(paths.size,11);
  await p.locator('.quiz-photo-link').tap();
  await p.locator('#learn-photo-credits[open]').waitFor();
  assert.deepEqual(errors,[]);
});
