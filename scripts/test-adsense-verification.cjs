const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const { build, publicPages, publisher, seller, block } = require('./build-adsense-verification.cjs');
const root = path.resolve(__dirname, '..');

for (const file of publicPages(root)) {
  const html = fs.readFileSync(path.join(root, file), 'utf8');
  const dom = new JSDOM(html), doc = dom.window.document;
  // The checked-in HTML is generator input. Exercise the same migration of
  // legacy markers in a temporary tree without editing the checkout.
  assert.doesNotMatch(html.replace(require('./build-adsense-verification.cjs').marker,''), /adsbygoogle|data-ad-slot|googlesyndication|google-adsense-account/i);
  assert.equal(doc.querySelectorAll('ins.adsbygoogle, [data-ad-slot]').length, 0, `${file}: no placements`);
  assert(!/adsbygoogle[^<]*\.push\(|pauseAdRequests\s*=\s*0/.test(html), `${file}: no ad requests or resume`);
  dom.window.close();
}
assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'config/advertising.json'))).enabled, false);
assert.equal(fs.readFileSync(path.join(root,'ads.txt'),'utf8').trim(),seller);
for (const file of ['journal.html', 'home.html', 'auth.html', 'directory.html']) {
  if (fs.existsSync(path.join(root, file))) assert(!fs.readFileSync(path.join(root, file), 'utf8').includes(publisher), `${file}: excluded`);
}

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'fynx-verification-'));
try {
  fs.mkdirSync(path.join(temp, 'config'));
  fs.copyFileSync(path.join(root,'ads.txt'),path.join(temp,'ads.txt'));
  fs.writeFileSync(path.join(temp, 'config/advertising.json'), '{"enabled":false}');
  fs.writeFileSync(path.join(temp, 'sitemap.xml'), '<urlset><url><loc>https://www.fynxfinanceworld.com/</loc></url></urlset>');
  fs.writeFileSync(path.join(temp, 'index.html'), '<html><head><title>FYNX</title></head><body>Calculator</body></html>');
  build(temp);
  const first = fs.readFileSync(path.join(temp, 'index.html'), 'utf8');
  build(temp);
  assert.equal(fs.readFileSync(path.join(temp, 'index.html'), 'utf8'), first, 'Idempotent generation');
  assert(first.includes(block));
  const head = new JSDOM(first).window.document.head;
  assert.equal(head.querySelector('meta[name="google-adsense-account"]').content,'ca-pub-8416444551809049');
  assert.equal(head.querySelectorAll('script').length,0);
  fs.writeFileSync(path.join(temp,'ads.txt'),'invalid');
  assert.throws(() => build(temp), /mismatch/);
  fs.copyFileSync(path.join(root,'ads.txt'),path.join(temp,'ads.txt'));
  fs.writeFileSync(path.join(temp, 'config/advertising.json'), '{"enabled":true}');
  assert.throws(() => build(temp), /enabled=false/);
  fs.writeFileSync(path.join(temp, 'config/advertising.json'), '{"enabled":false}');
  fs.writeFileSync(path.join(temp, 'sitemap.xml'), '<loc>https://www.fynxfunded.com/</loc>');
  assert.throws(() => build(temp), /Unexpected public URL/);
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
console.log('PASS exact verification code in public heads, script-free verification, disabled placements, excluded private pages, idempotence and domain guard.');
