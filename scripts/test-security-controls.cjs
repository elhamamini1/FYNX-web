'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {checkEntry, checkTree} = require('./public-file-policy.cjs');
const {privateFile, reviewed} = require('./scan-secrets.cjs');
const assistant = require('../fn/assistant.js');

test('only approved files ship, including the SDK and association file', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'fynx-release-'));
  t.after(() => fs.rmSync(root, {recursive:true, force:true}));
  const write = name => {
    const target = path.join(root,name);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target,'test');
    return target;
  };
  for (const name of ['index.html','assets/config/satellite.json','api/sdk/fynx.py','.well-known/apple-app-site-association','profile/security/index.html']) write(name);
  assert.equal(checkTree(root),5);
  for (const name of ['assets/.env.local','assets/credentials.json','auth/form.test.js','assets/backup.sql',
    'api/service-account.json','news/article.html.bak','tools/debug.js','assets/nested/.git/config',
    'assets/vendor/script.js.map','scripts/example.js','assets/package-lock.json']) {
    const target=write(name);
    assert.throws(()=>checkEntry(root,target,true),/Unexpected/,name);
  }
  assert.equal(checkEntry(root,write('assets/README.md'),true),false);
  const link=path.join(root,'assets/link.js');
  fs.symlinkSync(path.join(root,'index.html'),link);
  assert.throws(()=>checkEntry(root,link,true),/Non-regular/);
});

test('unknown credentials require review even in files with public identifiers', () => {
  for (const file of ['.env','auth/.env.test','server/app.p12','backend/serviceAccountKey.json','client/.npmrc']) assert.ok(privateFile(file));
  for (const file of ['.env.example','scripts/membership-public.pem','auth/firebase.js']) assert.ok(!privateFile(file));
  assert.equal(reviewed({File:'auth/firebase.js', RuleID:'gcp-api-key', Secret:'unreviewed'}),false);
  assert.equal(reviewed({File:'assets/js/intelligence.js', RuleID:'generic-api-key', Secret:'fynx_intel_saved_v1'}),true);
});

test('assistant validates configuration, origin, JSON, size and request quota without provider traffic', async t => {
  const previous = {...process.env};
  t.after(()=>{ for (const k of ['NODE_ENV','VERCEL','VERCEL_URL','GEMINI_API_KEY','GROQ_API_KEY']) {
    if (previous[k] === undefined) delete process.env[k]; else process.env[k] = previous[k];
  } });
  process.env.NODE_ENV='production';
  process.env.VERCEL='1';
  delete process.env.VERCEL_URL;
  delete process.env.GEMINI_API_KEY;
  process.env.GROQ_API_KEY=' ';
  const outbound=t.mock.method(global,'fetch',async()=>Response.json({choices:[{message:{content:'test'}}]}));
  async function call(options={}) {
    const res={headers:{}, setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(v){this.value=v;},end(){}};
    await assistant({method:options.method || 'POST',headers:{origin:'https://fynxnews.com','content-type':'application/json',
      'x-vercel-forwarded-for':'192.0.2.1', ...options.headers},body:options.body ?? {question:'test'}},res);
    return res;
  }
  assert.equal((await call({method:'GET'})).value.enabled,false);
  assert.equal((await call()).code,503);
  for(const origin of ['http://localhost:8080','https://other.example','null']) {
    const denied = await call({headers:{origin}});
    assert.equal(denied.code,403); assert.equal(denied.headers['Access-Control-Allow-Origin'],undefined);
  }
  for(const origin of ['https://www.fynxfinanceworld.com','https://fynxnews.com']) {
    const r=await call({method:'OPTIONS',headers:{origin}});
    assert.equal(r.code,204); assert.equal(r.headers['Access-Control-Allow-Origin'],origin);
  }
  assert.equal((await call({headers:{'content-type':'text/plain'}})).code,415);
  process.env.GROQ_API_KEY='local-fixture';
  assert.equal((await call({body:{question:'é'.repeat(33000)}})).code,413);
  assert.equal((await call({body:{question:{}}})).code,400);
  assert.equal(outbound.mock.callCount(),0);
  for(let i=0;i<12;i++) assert.equal((await call({headers:{'x-vercel-forwarded-for':'192.0.2.2'}})).code,200);
  const limited = await call({headers:{'x-vercel-forwarded-for':'192.0.2.2'}});
  assert.equal(limited.code,429); assert.equal(limited.headers['Retry-After'],'60');
  assert.equal(outbound.mock.callCount(),12);
});

test('notification debugging requires a local host and explicit developer flag', () => {
  const source=fs.readFileSync(path.join(__dirname,'../assets/js/auto-news-ingest.js'),'utf8');
  assert.doesNotMatch(source,/debug=1/);
  assert.match(source,/test\(location.hostname\) && window.__fynxDebug === true/);
});

test('release scan only permits the expected map key in the generated browser file', () => {
  const crypto = require('node:crypto');
  const item = {RuleID:'generic-api-key',File:'dist/assets/config/satellite.json',Secret:crypto.randomBytes(15).toString('hex')};
  const expected=crypto.createHash('sha256').update(item.Secret).digest('hex');
  assert.equal(reviewed(item),false);
  assert.equal(reviewed(item,expected),true);
  assert.equal(reviewed({...item,Secret:'unexpected'},expected),false);
  assert.equal(reviewed({...item,File:'dist/assets/data/other.json'},expected),false);
  assert.equal(reviewed({...item,RuleID:'private-key'},expected),false);
});
