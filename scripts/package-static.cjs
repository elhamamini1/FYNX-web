// Publish browser assets only. The Firebase backend is deployed separately.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist');
const {checkEntry, checkTree} = require('./public-file-policy.cjs');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const directories = ['.well-known', 'api', 'assets', 'edge-radar', 'profile', 'auth', 'home', 'learn', 'markets', 'news', 'resources', 'tools', 'intelligence', 'enterprise', 'finance-map', 'wiki', 'personal-finance', 'corporate-finance', 'public-finance', 'financial-system', 'crypto', 'research', 'billionaires'];
// Wiki documents are generated in dist after verification. Never copy a stale preview tree.
if (fs.existsSync(path.join(root, 'wiki')) || fs.existsSync(path.join(root, 'wiki.html'))) {
  throw Error('Unexpected source Wiki output. Keep articles in content/wiki and previews under output/.');
}
for (const dir of directories) if (fs.existsSync(path.join(root, dir))) fs.cpSync(path.join(root, dir), path.join(out, dir), { recursive: true, filter: file => checkEntry(root, file, true) });
for (const file of fs.readdirSync(root, { withFileTypes: true })) {
  if (file.isFile() && (/\.(html|css|png|ico|svg|xml)$/.test(file.name) || ['demo-mode.js', 'firebase-messaging-sw.js', 'fynx-nav.js', 'fynx-usercard.js', 'script.js'].includes(file.name) || ['robots.txt', 'ads.txt', 'CNAME', '.nojekyll'].includes(file.name))) {
    fs.copyFileSync(path.join(root, file.name), path.join(out, file.name));
  }
}
require('./terminal-preview.cjs')(out);
require('./reader-discovery.cjs')(out);
// Keep old bookmarks on the styled FYNX credits page. A directory index also
// covers static hosting where the edge redirect is not yet installed.
const oldCredits=path.join(out,'assets/img/context/credits.txt');
fs.unlinkSync(oldCredits);
fs.mkdirSync(oldCredits);
fs.writeFileSync(path.join(oldCredits,'index.html'),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=/data-sources#photos"><title>Photo credits | FYNX</title></head><body><a href="/data-sources#photos">Photo credits on FYNX</a></body></html>');
// Split the source-backed fallback so a reader only downloads the selected desk.
const snapshot = require('./news-seed.json');
const newsDir = path.join(out, 'assets/world/news');
fs.mkdirSync(newsDir, {recursive:true});
const {newsDesks} = require('./news-desks.cjs');
function writeDesks(desks,{reports,source,fetchedAt}){
  for(const [desk,indices] of Object.entries(desks)){
    if(!/^[a-z0-9-]+$/.test(desk))throw Error('Invalid news desk');
    const rows=indices.map(i=>[...reports[i],require('node:crypto').createHash('sha256').update(reports[i][2]).digest('hex')]);
    fs.writeFileSync(path.join(newsDir,'news-'+desk+'.json'),JSON.stringify({source,fetchedAt,reports:rows}));
  }
}
writeDesks(newsDesks(snapshot),snapshot);
// Topics that the older snapshot has little or nothing for keep a newer one, with its own retrieval time.
const topicSnapshot = require('./news-seed-topics.json');
writeDesks(topicSnapshot.desks,topicSnapshot);
// Pages must publish these files verbatim, including the universal-link file.
fs.writeFileSync(path.join(out, '.nojekyll'), '');
for (const file of ['index.html', 'api/index.html', 'api/api.js', 'api/api.css', 'api/workspace.js', 'api/examples/quickstart.mjs', 'api/openapi.json', 'api/sdk/fynx.mjs', 'api/sdk/fynx.py']) {
  if (!fs.existsSync(path.join(out, file))) throw new Error(`Missing published asset: ${file}`);
}
for (const privatePath of ['backend', 'docs', 'ops', 'scripts', 'node_modules', '.git']) {
  if (fs.existsSync(path.join(out, privatePath))) throw new Error(`Non-public directory in output: ${privatePath}`);
}
require('./publisher-release.cjs').prepare(out);
require('./package-wallet.cjs')(path.join(root, 'wallet'), path.join(out, 'wallet'));
require('./account-script-policy.cjs').protectScreens(out);
// Only the release path can add Wiki routes to the clean Pages artifact.
require('./build-wiki.cjs').build(out);
checkTree(out);
console.log('Packaged static website in dist; Firebase server source is excluded.');
