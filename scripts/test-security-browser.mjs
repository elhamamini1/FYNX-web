// Offline browser smoke test against the packaged account pages and both Workers.
// Never contact identity providers or use a saved browser profile.
import {chromium} from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {handle} from '../cloudflare/domains/worker.mjs';
import {legacy} from '../cloudflare/domains/legacy.mjs';

const news='https://fynxnews.com', business='https://www.fynxfinanceworld.com';
const root=path.resolve('dist');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'};
function pages(req) {
  const base=path.resolve(root,'.'+new URL(req.url).pathname);
  assert.ok(base.startsWith(root+path.sep));
  const file=[base,base+'.html',path.join(base,'index.html')].find(f=>fs.statSync(f,{throwIfNoEntry:false})?.isFile());
  if(!file)return new Response(null,{status:404});
  return new Response(fs.readFileSync(file),{headers:{'Content-Type':types[path.extname(file)]||'application/octet-stream'}});
}
const browser=await chromium.launch({executablePath:process.env.FYNX_CHROMIUM_PATH,headless:true});
try {
  const ctx=await browser.newContext({serviceWorkers:'block'});
  await ctx.route('**/*',async route=>{
    const target=new URL(route.request().url());
    if(![news,business].includes(target.origin)||route.request().method()!=='GET') return route.abort();
    const req=new Request(target);
    const response=target.origin===news ? await handle(req,{MOVE:'enabled'},r=>legacy(r,pages)):await legacy(req,pages);
    await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
  });
  const page=await ctx.newPage();
  await page.addInitScript(()=>{
    window.violations=[];
    document.addEventListener('securitypolicyviolation',event=>window.violations.push(event.effectiveDirective));
  });
  for(const url of [news+'/auth/login',news+'/auth/signup',news+'/auth/forgot',business+'/auth/login?returnTo=%2Fapi%2Fworkspace']) {
    const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
    assert.equal(response.status(),200);
    assert.equal(response.headers()['x-frame-options'],'SAMEORIGIN');
    await page.locator('.fx-card #email').waitFor({state:'visible'});
    assert.equal(await page.locator('.fx-alt a').count(),1);
    assert.deepEqual(await page.evaluate(()=>window.violations),[],url);
  }
  console.log('Chromium rendered login, signup, reset and business login with no reported CSP violations.');
} finally { await browser.close(); }
