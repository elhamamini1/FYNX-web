import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rewrite,handle} from './worker.mjs';
import {legacy} from './legacy.mjs';
const env={MOVE:'enabled'},main='https://fynxnews.com';
test('Permanent links keep query and fold the document alias',async()=>{
 for(const h of ['https://www.fynxfinanceworld.com','http://fynxfinanceworld.com']){
 const r=await legacy(new Request(h+'/terminal.html?ref=go'));
 assert.equal(r.status,301);
 assert.equal(r.headers.get('Location'),main+'/terminal?ref=go');
 assert.match(r.headers.get('cache-control'),/no-store/);
 }
 assert.equal((await legacy(new Request('https://blog.fynxfinanceworld.com/journal/'))).headers.get('Location'),'https://blog.fynxnews.com/journal/');
 assert.equal(new URL((await legacy(new Request('https://www.fynxfinanceworld.com//external.example'))).headers.get('Location')).origin,main);
});
test('Do not redirect private traffic, files that prove ownership or service endpoints',async()=>{
 for(const p of ['/__/auth/handler','/api/private','/v1/results','/.well-known/apple-app-site-association','/google123.html','/fn/search.js']){
 const r=new Request('https://www.fynxfinanceworld.com'+p);
 assert.equal(await legacy(r,x=>x),r);
 }
 const r=new Request('https://www.fynxfinanceworld.com/',{method:'POST'});
 assert.equal(await legacy(r,x=>x),r);
});
test('Deliver public content without disclosing visitor credentials or forwarding personal query values',async()=>{
 const r=await handle(new Request(main+'/auth/action?oobCode=TEST',{headers:{Cookie:'test',Authorization:'test'}}),env,async q=>{
 assert.equal(q.url,'https://www.fynxfinanceworld.com/auth/action');
 assert.equal(q.headers.get('Cookie'),null);assert.equal(q.headers.get('Authorization'),null);
 return legacy(q,()=>new Response('FYNX Finance World https://www.fynxfinanceworld.com/terminal',{headers:{'content-type':'text/html','set-cookie':'not-needed','etag':'stale'}}));
 });
 assert.equal(r.status,200);assert.equal(r.headers.get('set-cookie'),null);assert.equal(r.headers.get('etag'),null);assert.equal(r.headers.get('X-Robots-Tag'),null);
 assert.match(r.headers.get('cache-control'),/no-store/);
 assert.equal(await r.text(),'FYNX '+main+'/terminal');
});
test('Keep support addresses, legal names, separate services and verification intact',()=>{
 const raw='support@fynxfinanceworld.com https://accounts.fynxfinanceworld.com FYNX Finance World LLC https://fynxfinanceworld.vercel.app';
 assert.equal(rewrite(raw),raw);
 assert.ok(JSON.parse(rewrite('["https://www.fynxfinanceworld.com","https://fynxfinanceworld.com"]')).includes(main));
});
test('New search files and non-public deployment',async()=>{
 const m=await handle(new Request('https://data.fynxnews.com/sitemap.xml'),env);
 assert.equal(m.headers.get('location'),'https://www.fynxfinanceworld.com/sitemap-data.xml');
 const r=await handle(new Request(main),{MOVE:'preview'},()=>new Response('page'));
 assert.equal(r.headers.get('x-robots-tag'),'noindex');
 assert.equal((await handle(new Request(main,{method:'POST'}),env)).status,405);
});
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {business,stays,sitemap,businessHTML} from './sections.mjs';
test('FYNX for teams stays an Enterprise link when the news site rewrites the menu', () => {
  const source = readFileSync(new URL('../../assets/js/public-sections.js', import.meta.url), 'utf8');
  for (const [script, expected] of [[source, '/enterprise/'], [rewrite(source), business + '/enterprise/']]) {
    const browser = {};
    runInNewContext(script, browser);
    const {groups, desks} = browser.FynxSections;
    const account = groups.find(group => group.title === 'My Account');
    const teams = account.entries.find(entry => entry.label === 'FYNX for teams');
    assert.equal(teams.path, expected);
    assert.equal(teams.build, false);
    assert.equal(desks.business.path, '/news/business');
    assert.equal(desks.business.build, true);
  }
});
test('Finance World services do not move. New aliases forward once. Auth return stays local.',async()=>{
  for(const path of ['/api/','/api/access','/enterprise/','/enterprise/console','/data-sources','/profile/accounts/','/auth/signup?returnTo=%2Fenterprise%2Fconsole']){
   const r=await handle(new Request(main+path),env);
   assert.equal(r.headers.get('location'),business+path);
   const original=await legacy(new Request(business+path),()=>new Response('ok'));
   assert.equal(original.status,200);
  }
  assert.equal((await handle(new Request('https://data.fynxnews.com/catalog?q=fx'),env)).headers.get('location'),'https://data.fynxfinanceworld.com/catalog?q=fx');
});
test('Each site has its own links, brand and search listing',async()=>{
 const input='<urlset><url><loc>'+business+'/api/</loc></url><url><loc>'+business+'/terminal</loc></url></urlset>';
 assert.equal(sitemap(input,true),'<urlset><url><loc>'+business+'/api/</loc></url></urlset>');
 assert.equal(rewrite(sitemap(input,false)),'<urlset><url><loc>'+main+'/terminal</loc></url></urlset>');
 assert.equal(rewrite('<a href="/api/">API</a>'),'<a href="'+business+'/api/">API</a>');
 assert.equal(rewrite('https://data.fynxfinanceworld.com/'),'https://data.fynxfinanceworld.com/');
 assert.equal(businessHTML('<a href="/terminal">Terminal</a>'),'<a href="'+main+'/terminal">Terminal</a>');
});
test('Wallet links reach the verified waitlist origin and keep the pinned files intact', async () => {
  const noFetch = () => assert.fail('Unexpected origin read');
  assert.equal(stays('/wallets'), false);
  assert.equal(stays('/tools/wallet'), false);
  assert.equal(rewrite('<a href="/wallet/#waitlist">Join</a>'), '<a href="'+business+'/wallet/#waitlist">Join</a>');
  assert.equal(rewrite(business+'/wallet/'), business+'/wallet/');
  for (const host of [main, 'https://www.fynxnews.com']) {
    for (const path of ['/wallet','/wallet/','/wallet/owner.html','/wallet/wallet-privacy.html','/wallet/public-site/app.js?v=2']) {
      const r = await handle(new Request(host+path), env, noFetch);
      assert.equal(r.status, 301);
      assert.equal(r.headers.get('location'), business+(path==='/wallet'?'/wallet/':path));
      assert.match(r.headers.get('cache-control'), /no-store/);
    }
  }
  const slash = await legacy(new Request(business+'/wallet'), noFetch);
  assert.equal(slash.headers.get('location'), business+'/wallet/');
  const files = JSON.parse(readFileSync(new URL('../../wallet/release-manifest.json', import.meta.url))).files;
  for (const file of ['', ...Object.keys(files), 'release-manifest.json']) {
    const html = !file || file.endsWith('.html');
    const body = readFileSync(new URL('../../wallet/'+(file || 'index.html'), import.meta.url));
    const res = new Response(body, {headers:{'Content-Type':html?'text/html; charset=utf-8':'application/octet-stream', 'Cache-Control':'max-age=600', etag:'pinned'}});
    const request = new Request(business+'/wallet/'+file);
    const served = await legacy(request, (q, options) => {
      assert.equal(q, request);
      const supportPage = ['owner.html', 'wallet-privacy.html'].includes(file);
      assert.deepEqual(options, supportPage ? {cf:{scrapeShield:false}} : undefined, file);
      return res;
    });
    assert.equal(served.headers.get('etag'), 'pinned');
    assert.equal(served.headers.get('cache-control'), html?'max-age=600, no-transform':'max-age=600');
    assert.deepEqual(Buffer.from(await served.arrayBuffer()), body);
  }
});

test('both domains protect HTML and private screens while keeping same-origin sign-in', async () => {
  const page = req => new Response(req.method==='HEAD' ? null : '<p>page</p>',{headers:{
    'Content-Type':'text/html; charset=utf-8', 'Access-Control-Allow-Origin':'*', 'X-Powered-By':'example'
  }});
  for (const method of ['GET','HEAD']) {
    for(const url of [main+'/auth/login', business+'/profile/security/', business+'/profile/accounts/admin/',
      business+'/api/workspace',business+'/enterprise/console',main+'/auth/action?mode=resetPassword']) {
      const req=new Request(url,{method});
      const response = url.startsWith(main) ? await handle(req,env,x=>legacy(x,page)) : await legacy(req,page);
      assert.equal(response.status,200,url);
      const h=response.headers;
      assert.equal(h.get('Referrer-Policy'),'no-referrer');
      assert.match(h.get('Cache-Control'),/no-store/);
      assert.match(h.get('Cache-Control'),/no-transform/);
      assert.equal(h.get('X-Content-Type-Options'),'nosniff');
      assert.equal(h.get('X-Frame-Options'),'SAMEORIGIN');
      assert.equal(h.get('Access-Control-Allow-Origin'),null);
      assert.equal(h.get('X-Powered-By'),null);
      assert.match(h.get('Permissions-Policy'),/camera=\(\)/);
      const csp=h.get('Content-Security-Policy');
      for (const part of ["object-src 'none'","script-src 'self'","frame-ancestors 'self'","form-action 'self'","base-uri 'self'"]) assert.ok(csp.includes(part),url);
      assert.doesNotMatch(csp,/unsafe-inline|unsafe-eval/);
    }
  }
  const widget=await handle(new Request(main+'/assets/widgets/calculator.htm'),env,page);
  assert.equal(widget.headers.has('X-Frame-Options'),false);
  assert.doesNotMatch(widget.headers.get('Content-Security-Policy'),/frame-ancestors/);
  const r=await handle(new Request(main+'/news/residential'),env,page);
  assert.match(r.headers.get('Content-Security-Policy'),/www\.realtor\.com/);
  const js=await handle(new Request(main+'/assets/js/basic.js'),env,()=>new Response('',{
    headers:{'Content-Type':'application/javascript','Access-Control-Allow-Origin':'*'}
  }));
  assert.equal(js.headers.get('Access-Control-Allow-Origin'),'*');
});

test('the app association document keeps its JSON type under nosniff on the legacy host',async()=>{
  const path='/.well-known/apple-app-site-association';
  const json='{"applinks":{"details":[]}}';
  for(const method of ['GET','HEAD']) {
    const r=await legacy(new Request(business+path,{method}),()=>new Response(method==='GET'?json:null,{
      headers:{'Content-Type':'application/octet-stream'}
    }));
    assert.equal(r.headers.get('Content-Type'),'application/json');
    assert.equal(r.headers.get('X-Content-Type-Options'),'nosniff');
    assert.equal(await r.text(),method==='GET'?json:'');
  }
  const error=await legacy(new Request(business+path),()=>new Response(null,{status:404,headers:{'Content-Type':'application/octet-stream'}}));
  assert.equal(error.headers.get('Content-Type'),'application/octet-stream');
});

test('Both mobile hostnames keep deep links on the public domain without redirect loops',async()=>{
  for (const [host,serve] of [['site.fynxnews.com',q=>handle(q,env)],['site.fynxfinanceworld.com',q=>legacy(q)]]) {
    for(const path of ['/','/index.html','/support.html?app=1','/assets/site.js']){
      const moved=await serve(new Request('https://'+host+path));
      const canonical=main+'/iphone'+(path==='/index.html'?'/':path);
      assert.equal(moved.status,301);
      assert.equal(moved.headers.get('location'),canonical);
      const page=await handle(new Request(canonical),env,q=>legacy(q,req=>{
        assert.equal(req.url,'https://site.fynxfinanceworld.com'+new URL(canonical).pathname.slice(7));
        return new Response('https://site.fynxfinanceworld.com/support.html',{headers:{'Content-Type':'text/html'}});
      }));
      assert.equal(page.status,200);
      assert.equal(await page.text(),main+'/iphone/support.html');
    }
  }
  const association=await handle(new Request('https://site.fynxnews.com/.well-known/apple-app-site-association'),env,()=>new Response('ok'));
  assert.equal(association.status,200);
});
