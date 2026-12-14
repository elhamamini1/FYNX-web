'use strict';
// Copy only the pinned FYNX-Wallet release. Never run the website's HTML or
// script transformations on these pages. The dashboard has a strict CSP hash.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const allowed = [
  'index.html', 'owner.html', 'wallet-privacy.html', 'wallet-route.js',
  'favicon.svg', 'favicon-32.png', 'apple-touch-icon.png',
  'public-site/app.js', 'public-site/firebase-config.js', 'public-site/styles.css',
  'wallet-assets/app.js', 'wallet-assets/app.js.LEGAL.txt', 'wallet-assets/styles.css',
];
function packageWallet(source, target) {
  function read(name) {
    let file = source;
    for (const part of name.split('/')) {
      file = path.join(file, part);
      if (fs.lstatSync(file).isSymbolicLink()) throw Error('Symlink in wallet release: ' + name);
    }
    return fs.readFileSync(file);
  }
  const raw = read('release-manifest.json');
  const {repository, revision, files} = JSON.parse(raw);
  if (repository !== 'elhamamini1/FYNX-Wallet' || !/^[a-f0-9]{40}$/.test(revision) ||
      Object.keys(files).length !== allowed.length) throw Error('Unexpected wallet release manifest');
  const assets = new Map([['release-manifest.json', raw]]);
  for (const name of allowed) {
    const bytes = read(name);
    if (createHash('sha256').update(bytes).digest('hex') !== files[name]) throw Error('Wallet hash mismatch: ' + name);
    assets.set(name, bytes);
  }
  if (!assets.get('index.html').includes('rel="canonical" href="https://www.fynxfinanceworld.com/wallet/"') ||
      !assets.get('owner.html').includes('name="robots" content="noindex,nofollow"')) throw Error('Wallet metadata is invalid');
  for (const [name, bytes] of assets) {
    const file = path.join(target, name);
    fs.mkdirSync(path.dirname(file), {recursive:true});
    fs.writeFileSync(file, bytes);
  }
  console.log('Packaged wallet release ' + revision);
}
module.exports = packageWallet;
if (require.main === module) packageWallet(path.resolve(process.argv[2]), path.resolve(__dirname,'../wallet'));
