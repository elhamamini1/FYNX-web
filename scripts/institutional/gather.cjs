#!/usr/bin/env node
'use strict';
/* Puts the newest valid copy of every input file into one folder: gather.cjs <data folder> <fresh folder> <branches folder>
 * Fresh files come from the refresh scripts in the same run. A script that failed leaves the last published copy in use. */
const fs = require('node:fs'), path = require('node:path');
const {FILES} = require('./facts.cjs');
const when = v => Date.parse(v?.generatedAt || v?.updatedAt || v?.updated || 0) || 0;
function newest(files) { return files.map(file => { try { const text = fs.readFileSync(file, 'utf8'), value = JSON.parse(text); return {file, text, at: when(value)}; } catch { return null; } }).filter(Boolean).sort((a, b) => b.at - a.at)[0] || null; }
function gather(out, fresh, branches) {
  fs.mkdirSync(out, {recursive: true}); const report = [];
  for (const [name, [branch, file]] of Object.entries(FILES)) { const best = newest([path.join(fresh, path.basename(file)), path.join(fresh, branch, path.basename(file)), path.join(branches, branch, file)]); if (best) fs.writeFileSync(path.join(out, name + '.json'), best.text); report.push({name, from: best ? path.relative(process.cwd(), best.file) : null, at: best?.at ? new Date(best.at).toISOString() : null}); }
  return report;
}
if (require.main === module) { const [out, fresh, branches] = process.argv.slice(2); if (!branches) { console.error('Usage: gather.cjs <data folder> <fresh folder> <branches folder>'); process.exit(1); } console.table(gather(out, fresh, branches)); }
module.exports = {gather, newest};
