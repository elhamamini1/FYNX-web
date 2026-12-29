import fs from 'node:fs';
import assert from 'node:assert/strict';
import {inlineHashes, screens} from './account-script-policy.cjs';
import {rewrite} from '../cloudflare/domains/worker.mjs';
import {businessHTML} from '../cloudflare/domains/sections.mjs';

const files=screens('dist');
for (const file of files) {
  const html=fs.readFileSync('dist/'+file,'utf8');
  for (const page of [html,rewrite(html),businessHTML(html)]) {
    const meta=page.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/i);
    assert.ok(meta && meta.index < page.indexOf('<script'),file);
    assert.match(meta[1],/script-src 'self'/);
    assert.doesNotMatch(meta[1],/unsafe-inline|unsafe-eval/);
    for(const hash of inlineHashes(page)) assert.ok(meta[1].includes(hash),file);
    assert.doesNotMatch(page,/\s(?:onclick|onerror|onsubmit|onload)=/i,file);
  }
}
console.log(files.length+' private screens passed script policy checks on both domains.');
