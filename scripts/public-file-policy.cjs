'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Both regular packaging and the final localized output must satisfy this policy.
// Documents and licenses included in the API SDK and Wallet are intentional.
const publicType = /\.(?:avif|css|html?|ico|jpe?g|m?js|json|mp4|pdf|png|svg|ttf|txt|vtt|webmanifest|webp|woff2|xml)$/i;
const special = new Set(['CNAME', '.nojekyll', '.well-known/apple-app-site-association',
  'api/sdk/fynx.py', 'assets/terminal/FYNX-Terminal.url', 'assets/terminal/FYNX-Terminal.webloc']);
const privateDirectory = /^(?:backend|node_modules|scripts|ops|tests?|coverage|__pycache__|cloudflare|config\.local)$/i;
const reserved = /^(?:package(?:-lock)?|tsconfig|firebase|vercel|credentials?|secrets?|service[-_]?account.*|.*firebase-adminsdk.*)\.json$|(?:^|\.)(?:test|spec|backup|bak|orig|local|debug)\.|^test-.*\.[mc]?js$|~$/i;
function checkName(name, isDirectory) {
  if (special.has(name) && !isDirectory || name === '.well-known' && isDirectory) return;
  const leaf = path.basename(name);
  if (/^(?:security|docs)(?:\/|$)/i.test(name) || name.split('/').some(part => part.startsWith('.') || privateDirectory.test(part)) ||
      reserved.test(leaf) || (!isDirectory && !publicType.test(leaf) &&
      !(/^assets\/vendor\//.test(name) && /[/.]LICENSE$/.test(name)))) {
    throw new Error('Unexpected file or directory in public site: ' + name);
  }
}
function checkEntry(root, file, copying = false) {
  const name = path.relative(root, file).split(path.sep).join('/');
  const stat = fs.lstatSync(file);
  if (!stat.isDirectory() && !stat.isFile()) throw new Error('Non-regular entry in public site: ' + name);
  if (copying && stat.isFile() && /^(?:\.gitkeep|\.DS_Store|README\.md)$/i.test(path.basename(name))) return false;
  checkName(name, stat.isDirectory());
  return true;
}
function checkTree(root) {
  let count = 0;
  function visit(dir) {
    for (const entry of fs.readdirSync(dir, {withFileTypes:true})) {
      const file = path.join(dir, entry.name);
      checkEntry(root, file);
      if (entry.isDirectory()) visit(file);
      else count++;
    }
  }
  visit(root);
  return count;
}
module.exports = {checkEntry, checkTree};
