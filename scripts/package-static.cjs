// Publish browser assets only. The Firebase backend is deployed separately.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const directories = ['.well-known', 'api', 'assets', 'edge-radar', 'profile', 'auth', 'home', 'learn', 'markets', 'news', 'resources', 'tools', 'intelligence', 'enterprise'];
for (const dir of directories) if (fs.existsSync(path.join(root, dir))) fs.cpSync(path.join(root, dir), path.join(out, dir), { recursive: true });
for (const file of fs.readdirSync(root, { withFileTypes: true })) {
  if (file.isFile() && (/\.(html|css|js|png|ico|svg|xml)$/.test(file.name) || ['robots.txt', 'ads.txt', 'CNAME', '.nojekyll'].includes(file.name))) {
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
// Local News city desks: until the hourly collector publishes them, derive them from the packaged snapshot with
// the same place rules (assets/js/local-news.js), so city pages show the dated local stories the snapshot holds.
const localDesks=(()=>{
  const {CITIES,accepts}=require('../assets/js/local-news.js'),desks={};
  const order=snapshot.reports.map((row,i)=>[row,i]).filter(([row])=>row[3]==='en').sort((a,b)=>String(b[0][0]).localeCompare(String(a[0][0])));
  for(const c of CITIES){
    const key='local-'+c.id;
    if(snapshot.desks[key])continue;
    desks[key]=order.filter(([row])=>accepts({title:row[1],url:row[2]},c.id)).slice(0,80).map(([,i])=>i);
  }
  if(!snapshot.desks['local-news'])desks['local-news']=[...new Set(Object.values(desks).flat())].sort((a,b)=>String(snapshot.reports[b][0]).localeCompare(String(snapshot.reports[a][0]))).slice(0,120);
  return desks;
})();
for(const [desk,indices] of [...Object.entries(snapshot.desks),...Object.entries(localDesks)]){
  if(!/^[a-z0-9-]+$/.test(desk))throw Error('Invalid news desk');
  const reports=indices.map(i=>{
    const row=snapshot.reports[i];
    return [...row,require('node:crypto').createHash('sha256').update(row[2]).digest('hex')];
  });
  fs.writeFileSync(path.join(newsDir,'news-'+desk+'.json'),JSON.stringify({source:snapshot.source,fetchedAt:snapshot.fetchedAt,reports}));
}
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
console.log('Packaged static website in dist; Firebase server source is excluded.');
