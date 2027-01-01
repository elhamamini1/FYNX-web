'use strict';
// The API and Enterprise pages calculate with the same code the FYNX API runs on the server.
// This bundles backend/developer-*.cjs and the enterprise role rules for the browser, unchanged.
//   node scripts/build-live-engine.cjs          write api/live-engine.js
//   node scripts/build-live-engine.cjs --check  fail when the committed file is out of date
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const target = path.join(root, 'api/live-engine.js');
function bundle() {
  const out = require('esbuild').buildSync({
    absWorkingDir: root, entryPoints: ['lib/live-engine/index.cjs'], bundle: true, write: false, minify: true,
    platform: 'browser', format: 'iife', globalName: 'FynxLive', target: 'es2020', legalComments: 'none',
    banner: {js: '/* Built from backend/developer-*.cjs and backend/enterprise-core.cjs by scripts/build-live-engine.cjs. Do not edit. */'}
  });
  return out.outputFiles[0].text;
}
module.exports = {bundle, target};
if (require.main === module) {
  const code = bundle();
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== code) {
      console.error('api/live-engine.js is out of date. Run: npm run build:live-engine');
      process.exit(1);
    }
    console.log('api/live-engine.js matches the server engine.');
  } else {
    fs.writeFileSync(target, code);
    console.log('Built api/live-engine.js, ' + Math.round(code.length / 1024) + ' KB.');
  }
}
