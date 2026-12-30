'use strict';
// Exercise the real Terminal packagers in a disposable directory. Only the
// unrelated Intelligence article is a fixture. No subscription or network.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const vm = require('node:vm');
const {protect} = require('./protect-membership.cjs');
const buildDemo = require('./terminal-demo-bundle.cjs');
const {unlock} = require('../backend/web-access.cjs');
const pins = require('./release-asset-overrides/terminal-perps.json');
const root = path.join(__dirname,'..');

test('Perpetuals modules ship together only in the full Terminal bundle', t => {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(),'fynx-perp-package-'));
  t.after(() => fs.rmSync(stage,{recursive:true,force:true}));
  const read = file => fs.readFileSync(path.join(stage,file),'utf8');
  const write = (file,text) => {
    fs.mkdirSync(path.dirname(path.join(stage,file)),{recursive:true});
    fs.writeFileSync(path.join(stage,file),text);
  };
  const copy = file => write(file,fs.readFileSync(path.join(root,file)));
  copy('terminal.html');
  copy('assets/js/markets-desk.js');
  const html = read('terminal.html');
  for (const match of html.matchAll(/src="\/(assets\/js\/terminal\/[\w-]+\.js)\b/g)) copy(match[1]);
  const preview = 'assets/img/previews/terminal-demo';
  // A sparse source checkout may not include preview photographs. The demo
  // generator still builds the exact script declarations with an empty gallery.
  fs.mkdirSync(path.join(stage,preview),{recursive:true});
  if (fs.existsSync(path.join(root,preview))) fs.cpSync(path.join(root,preview),path.join(stage,preview),{recursive:true});
  const files = Object.keys(pins).filter(file => file.endsWith('.js'));
  assert.ok(files.includes('assets/js/terminal/perps.js'));
  for (const [file,version] of Object.entries(pins)) {
    assert.equal(html.split('/'+file+'?v='+version+'"').length,2,file+' must have one pinned URL');
    if (file.endsWith('.css')) copy(file);
  }
  const sources = files.map(read);
  sources.forEach((source,i) => new vm.Script(source,{filename:files[i]}));
  const demo = read(buildDemo(stage));
  assert.doesNotMatch(demo,/FynxPerp|api\.hyperliquid\.xyz|stats-data\.hyperliquid\.xyz/);
  assert.match(demo,/\['PERPS',/);
  if (fs.existsSync(path.join(root,preview))) assert.match(demo,/terminal-demo\/perps\.jpg\?v=[a-f0-9]{16}/);
  write('intelligence/data/articles.json',JSON.stringify({articles:[{id:'fixture'}]}));
  write('intelligence/fixture.html','<head></head><article data-intel-id="fixture"><section id="overview"><div id="analysis"></div></section><section id="sources"></section></article>');
  const {publicKey,privateKey} = crypto.generateKeyPairSync('rsa',{modulusLength:3072});
  protect(stage,publicKey);
  const packaged = read('terminal.html');
  assert.doesNotMatch(packaged,/assets\/js\/terminal\/perp|FynxPerp/);
  for (const file of files) assert.equal(fs.existsSync(path.join(stage,file)),false,file+' exposed in static output');

  function bundle(scope,tier) {
    const attr = scope === 'terminal' ? 'full' : 'markets';
    const file = packaged.match(new RegExp('data-'+attr+'="([^"]+)"'))[1];
    const {wrapped,payload} = JSON.parse(read(file));
    const key = unlock({tier},{scope,wrapped},{FYNX_WEB_CONTENT_KEY:privateKey});
    if (!key) return null;
    const bytes = Buffer.from(payload,'base64');
    const decoder = crypto.createDecipheriv('aes-256-gcm',Buffer.from(key,'base64'),bytes.subarray(0,12));
    decoder.setAuthTag(bytes.subarray(-16));
    return JSON.parse(Buffer.concat([decoder.update(bytes.subarray(12,-16)),decoder.final()]).toString('utf8'));
  }
  for (const tier of [null,'free','starter','plus']) assert.equal(bundle('terminal',tier),null);
  const markets = bundle('markets','plus');
  assert.match(markets.code.join('\n'),/\['PERPS',/);
  assert.match(markets.code.join('\n'),/terminal-demo\/perps\.jpg/);
  assert.doesNotMatch(markets.code.join('\n'),/FynxPerp|api\.hyperliquid\.xyz|stats-data\.hyperliquid\.xyz/);
  const full = bundle('terminal','pro');
  const entry = full.code.indexOf(sources[files.indexOf('assets/js/terminal/perps.js')]);
  assert.ok(entry >= 0 && entry < full.code.indexOf(fs.readFileSync(path.join(root,'assets/js/terminal/app.js'),'utf8')));
  sources.forEach((source,i) => {
    assert.equal(full.code.filter(s => s === source).length,1,files[i]);
    assert.ok(full.code.indexOf(source) <= entry,files[i]+' loaded after workspace registration');
    assert.ok(!markets.code.includes(source),files[i]+' in Markets');
  });
});
