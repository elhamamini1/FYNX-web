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

// Keep previously registered users' privacy and removal information accessible.
// These two entry points deliberately have no scripts, API calls or forms.
function pausedPage(owner) {
  const metadata = owner ? '<meta name="robots" content="noindex,nofollow">' :
    '<link rel="canonical" href="https://www.fynxfinanceworld.com/wallet/">';
  return Buffer.from(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'">
${metadata}
<title>Wallet temporarily paused | FYNX Finance World</title>
<link rel="icon" href="/wallet/favicon.svg">
<style>
*{box-sizing:border-box}body{margin:0;background:#090909;color:#fafafa;font:16px/1.55 system-ui,sans-serif}
main{width:min(90%,42rem);margin:0 auto;padding:clamp(3rem,15vh,9rem) 0 3rem}
header{font-weight:800;letter-spacing:-.04em;font-size:1.4rem}
header span{margin-left:.7rem;padding-left:.9rem;border-left:1px solid #555;color:#bbb;font-size:1rem;letter-spacing:0;font-weight:500}
h1{font-size:clamp(2.25rem,7vw,4rem);line-height:1.05;letter-spacing:-.055em;margin:3.5rem 0 1rem}
p{color:#c7c7c7;max-width:35rem}a{color:inherit;text-underline-offset:.24em}a:focus-visible{outline:2px solid #fff;outline-offset:5px}
.home{display:inline-block;margin:1rem 0 3.6rem;padding:.8rem 1.25rem;border-radius:.4rem;background:#fff;color:#111;text-decoration:none;font-weight:650}
nav{display:flex;gap:.9rem 1.7rem;flex-wrap:wrap;font-size:.9rem;color:#ccc;border-top:1px solid #333;padding:1.3rem 0}
#privacy{display:none;overflow-wrap:anywhere}#privacy:target{display:block}
</style></head><body>
<main>
<header>FYNX<span>Wallet</span></header>
<h1>Wallet is paused</h1>
<p>Sign-in, alerts and waitlist registration are paused. Existing waitlist members can still request removal. <a href="/contact">Contact FYNX support</a> with questions.</p>
<a class="home" href="/home">Open the web workspace &rarr;</a>
<nav aria-label="Privacy"><a href="#privacy">Waitlist privacy</a><a href="/wallet/wallet-privacy.html">Workspace privacy</a></nav>
<section id="privacy" tabindex="-1">
<h2>Waitlist privacy</h2>
<p>FYNX Finance World stores your email, consent, notice version, registration time, source, status and expiry in Google Cloud Firestore in the United States for Wallet availability updates. Registrations expire 365 days after signup. Deletion normally follows within 24 hours. Restricted backups may retain records until they expire.</p>
<p>To withdraw consent or request removal, email <a href="mailto:fynxteam5@gmail.com?subject=FYNX%20Finance%20World%20Wallet%20waitlist%20removal">fynxteam5@gmail.com</a> from your registered address. Please leave out passwords, keys and identity documents.</p>
</section>
</main></body></html>`);
}

function packageWallet(source, target, {paused = false} = {}) {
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
  if (paused) {
    // Publish only the notice and the pinned privacy page's static dependencies.
    // Never publish the interactive bundles or an inaccurate release manifest.
    const keep = new Set(['wallet-privacy.html', 'wallet-route.js', 'wallet-assets/styles.css',
      'favicon.svg', 'favicon-32.png', 'apple-touch-icon.png']);
    for (const name of assets.keys()) if (!keep.has(name)) assets.delete(name);
    assets.set('index.html', pausedPage(false));
    assets.set('owner.html', pausedPage(true));
  }
  for (const [name, bytes] of assets) {
    const file = path.join(target, name);
    fs.mkdirSync(path.dirname(file), {recursive:true});
    fs.writeFileSync(file, bytes);
  }
  console.log(paused ? 'Packaged Wallet pause notice' : 'Packaged wallet release ' + revision);
}
// Whether the public page is open is the owner's decision (reopened Dec 25, 2026 in 79461480f).
// Set paused to true to show the notice instead. Wallet accounts, transactions, alerts and
// scheduled services are controlled separately and stay off either way.
module.exports = (source, target) => packageWallet(source, target, {paused: false});
module.exports.packageWallet = packageWallet;
if (require.main === module) packageWallet(path.resolve(process.argv[2]), path.resolve(__dirname,'../wallet'));
