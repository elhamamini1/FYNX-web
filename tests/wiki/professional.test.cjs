'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const {professional}=require('../../lib/wiki/professional.cjs');
const {checkEntry}=require('../../scripts/public-file-policy.cjs');
const root=path.resolve(__dirname,'../..');
const routes=new Set(Object.values(require('../../assets/config/url-routes.json')));
const page=professional();
const content=JSDOM.fragment(page.content);

test('professional materials provide six independent offline workpapers and the existing valuation exporter',()=>{
  assert.equal(page.route,'/wiki/professional');
  assert.equal(page.resource,true);
  assert.equal(content.querySelectorAll('h1').length,1);
  const docs=[...content.querySelectorAll('a[download]')];
  assert.equal(docs.length,6);
  assert.equal(new Set(docs.map(link=>link.download)).size,6);
  for(const link of docs) {
    const url=link.getAttribute('href');
    assert.match(url,/^\/assets\/docs\/wiki\/[a-z-]+\.txt$/);
    const file=path.join(root,url);
    assert.ok(checkEntry(root,file));
    const text=fs.readFileSync(file,'utf8');
    assert.match(text,/^FYNX Wiki/);
    assert.match(text,/Educational/);
    assert.ok(text.includes('_____') && text.length>900);
  }
  const modulePath=content.querySelector('script').getAttribute('src').split('?')[0];
  const js=fs.readFileSync(path.join(root,modulePath),'utf8');
  assert.match(js,/import\('\.\/valuation-export\.js'\)/);
  assert.match(js,/practice\(window\.FynxAcademy\.cases\)/);
  assert.doesNotMatch(js,/fetch\(|localStorage|sessionStorage/);
});

test('professional page has named sections, local routes and official qualification links',()=>{
  for(const link of content.querySelectorAll('a:not([download])')) {
    const href=link.getAttribute('href');
    if(href.startsWith('#')) assert.ok(content.getElementById(href.slice(1)),href);
    else if(href.startsWith('/')) assert.ok(href.startsWith('/wiki/suggest?article=')||routes.has(href.split('#')[0]),href);
    else {
      const u=new URL(href);
      assert.equal(u.protocol,'https:');
      assert.ok(['www.finra.org','brokercheck.finra.org','adviserinfo.sec.gov','www.cfainstitute.org'].includes(u.hostname),href);
    }
  }
  assert.ok(fs.readFileSync(path.join(root,'learn/paths.html'),'utf8').includes('id="modeling"'));
  assert.match(content.textContent,/course completion only/);
});
