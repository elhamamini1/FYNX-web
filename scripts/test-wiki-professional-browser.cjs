'use strict';
// Test the real page renderer, downloads and workbook writer without needing a
// running service, private sessions or requests to external sites.
const {chromium,webkit}=require('playwright-core');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {page}=require('../lib/wiki/layout.cjs');
const {professional}=require('../lib/wiki/professional.cjs');
const {createServer}=require('node:http');
const root=path.resolve(__dirname,'..');
const html=page(professional(),{
  theme:'/assets/js/site-theme-init.js',css:'/assets/css/wiki.css',ui:'/assets/js/wiki.js',
  search:'/assets/js/wiki-search.js',discovery:'/assets/js/discovery.js',index:'/assets/data/wiki.json'
},false);
async function run(engine) {
  const browser=await ({chromium,webkit})[engine].launch({executablePath:process.env['FYNX_'+engine.toUpperCase()+'_PATH']});
  let server;
  try {
    const p=await browser.newPage({viewport:{width:1440,height:1060},serviceWorkers:'block'});
    const errors=[];
    let unavailable=false;
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(18000);
    server=createServer((req,res)=>{
      const u=new URL(req.url,'http://127.0.0.1/');
      if (u.pathname==='/wiki/professional') {
        res.writeHead(200,{'Content-Type':'text/html'});
        return res.end(html);
      }
      if (unavailable && u.pathname==='/assets/vendor/exceljs.min.js') {
        res.writeHead(503);
        return res.end();
      }
      const file=path.join(root,u.pathname);
      if (!/^\/assets\/(?:js|vendor|css|fonts|docs|img)\/[a-zA-Z0-9_./-]+$/.test(u.pathname) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        res.writeHead(404);
        return res.end();
      }
      const mime={'.js':'application/javascript','.css':'text/css','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.webp':'image/webp'};
      res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});
      res.end(fs.readFileSync(file));
    });
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base='http://127.0.0.1:'+server.address().port;
    await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
    await p.goto(base+'/wiki/professional');
    await p.evaluate(()=>document.fonts.ready);
    for(const width of [1440,768,390,320]) {
      await p.setViewportSize({width,height:width<640?860:1060});
      await p.evaluate(dark=>document.documentElement.dataset.theme=dark?'dark':'light',width<640);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width);
      if(engine==='chromium' && [1440,390].includes(width))
        await p.screenshot({path:'output/playwright/wiki-professional-'+width+'.png'});
    }
    const files=p.locator('a[download]');
    assert.equal(await files.count(),6);
    for(const link of await files.all()) {
      const [file]=await Promise.all([p.waitForEvent('download'),link.click()]);
      const original=path.join(root,await link.getAttribute('href'));
      assert.equal(file.suggestedFilename(),await link.getAttribute('download'));
      assert.deepEqual(fs.readFileSync(await file.path()),fs.readFileSync(original));
    }
    const button=p.locator('#wiki-workbook button');
    const [file]=await Promise.all([p.waitForEvent('download'),button.click()]);
    assert.equal(file.suggestedFilename(),'FYNX-Practice.xlsx');
    const bytes=fs.readFileSync(await file.path());
    const check=await p.evaluate(async base64=>{
      const book=new window.ExcelJS.Workbook();
      await book.xlsx.load(Uint8Array.from(atob(base64),s=>s.charCodeAt(0)));
      return {rows:book.getWorksheet('Exercises').rowCount,formula:book.getWorksheet('Financing').getCell('B13').formula,
        active:book.worksheets.map(sheet=>sheet.name)};
    },bytes.toString('base64'));
    assert.ok(check.rows>30 && check.active.includes('Decisions'));
    assert.match(check.formula,/B2\*B10/);
    unavailable=true;
    await p.reload();
    await button.click();
    await p.waitForFunction(()=>document.querySelector('#wiki-workbook [role=status]').textContent.includes('could not'));
    assert.ok(await button.isEnabled());
    assert.deepEqual(errors,[]);
    console.log('PASS',engine,browser.version(),'six byte-matched templates, workbook reopened with '+check.active.length+' tabs, retry state and four widths');
  } finally {server?.close();await browser.close();}
}
(async()=>{
  for(const engine of (process.env.BROWSERS||'chromium').split(',')) await run(engine);
})().catch(e=>{console.error(e);process.exitCode=1;});
