'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {parse} = require('parse5');
const {authScripts} = require('../cloudflare/domains/security.mjs');

// Pin inline scripts only from the trusted build. Never authorize scripts by
// inspecting a live HTTP response. The edge adds framing and cache controls.
function inlineHashes(html) {
  const hashes = new Set();
  function visit(node) {
    if (node.tagName === 'script' && !node.attrs.some(a => a.name === 'src' || a.name === 'type' && a.value.includes('json'))) {
      const text = node.childNodes.map(n=>n.value).join('');
      if (text.trim()) hashes.add("'sha256-" + createHash('sha256').update(text).digest('base64') + "'");
    }
    for (const child of node.childNodes || []) visit(child);
  }
  visit(parse(html));
  return [...hashes];
}
function screens(dir) {
  return ['account-settings.html','security.html','profile.html','app-return.html','open-app.html',
    'api/workspace.html','enterprise/console.html', ...['auth','profile'].flatMap(folder =>
      fs.readdirSync(path.join(dir,folder),{recursive:true}).filter(f => f.endsWith('.html')).map(f => folder+'/'+f))];
}
function protectScreens(dir) {
  for (const file of screens(dir)) {
    const target=path.join(dir,file);
    const html=fs.readFileSync(target,'utf8');
    const hashes=inlineHashes(html);
    if (file.includes('/') && hashes.length) throw Error('Expected external account scripts only in '+file);
    const policy = [authScripts,...hashes].join(' ') + "; script-src-attr 'none'; object-src 'none'; base-uri 'self'; form-action 'self'";
    const head = /<head\b[^>]*>/i;
    if (!head.test(html)) throw Error('Missing head in '+file);
    const tag = '<meta http-equiv="Content-Security-Policy" content="' + policy + '">';
    fs.writeFileSync(target,html.replace(head,match=>match+tag));
  }
}
module.exports={inlineHashes,screens,protectScreens};
