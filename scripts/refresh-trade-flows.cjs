#!/usr/bin/env node
'use strict';
/* FYNX trade flow publisher → trade.json (trade-data branch), for the Terminal's Trade flows chart.
 * Source: CEPII BACI, yearly goods trade between about 230 economies by product, reconciled from UN Comtrade reports.
 * Licence: Etalab Open Licence 2.0 (any use, commercial included, with credit to CEPII-BACI).
 * CEPII publishes one release a year, in January. This adds up every product for each pair of countries and keeps
 * exporter → importer totals in millions of US dollars. Pairs that never reached $1M in a year are left out of the
 * pair list, and stay inside each country's total. Nothing is estimated or filled in.
 * Usage: node scripts/refresh-trade-flows.cjs <output-dir>      needs curl, unzip and awk */
const fs = require('node:fs'), path = require('node:path'), {execFileSync, spawnSync} = require('node:child_process');
const PAGE = 'https://www.cepii.fr/DATA_DOWNLOAD/baci/doc/baci_webpage.html', DATA = 'https://www.cepii.fr/DATA_DOWNLOAD/baci/data/', HS = 'HS17';
// Shorter or clearer names than the source's own.
const NAMES = {USA: 'United States', KOR: 'South Korea', RUS: 'Russia', VNM: 'Vietnam', IRN: 'Iran', BOL: 'Bolivia', VEN: 'Venezuela', TZA: 'Tanzania', MDA: 'Moldova', LAO: 'Laos', SYR: 'Syria', PRK: 'North Korea', COD: 'DR Congo', CAF: 'Central African Rep.', DOM: 'Dominican Rep.', BIH: 'Bosnia and Herzegovina', HKG: 'Hong Kong', MAC: 'Macao', S19: 'Other Asia (mostly Taiwan)', ARE: 'UAE', GBR: 'United Kingdom', CHE: 'Switzerland', NLD: 'Netherlands', TUR: 'Türkiye', FRA: 'France', NOR: 'Norway', CIV: 'Côte d’Ivoire'};

const latestRelease = html => [...String(html).matchAll(new RegExp(`/baci/data/BACI_${HS}_V(\\d{6})\\.zip`, 'g'))].map(m => m[1]).sort().at(-1) || null;
function csv(line) { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const c = line[i]; if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out.map(s => s.trim()); }
function countries(text) {
  const [head, ...rows] = String(text).replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).map(csv), at = n => head.indexOf(n), c = at('country_code'), n = at('country_name'), i = at('country_iso3');
  if (c < 0 || n < 0 || i < 0) throw new Error('Unexpected country file: ' + head.join());
  return Object.fromEntries(rows.map(r => [r[c], {iso: r[i], name: NAMES[r[i]] || r[n]}]));
}
/* years: [2023, 2024]; sums: {2024: Map('842,156' → thousands of dollars)} */
function build({release, years, sums, names, now = new Date()}) {
  const pairs = new Map(), totals = {}, mil = v => Math.round(v / 100) / 10;
  years.forEach((y, k) => { for (const [key, v] of sums[y]) { const [i, j] = key.split(','); if (i === j || !(v > 0)) continue;
    for (const [c, side] of [[i, 0], [j, 1]]) ((totals[c] ||= years.map(() => [0, 0]))[k][side] += v);
    if (!pairs.has(key)) pairs.set(key, years.map(() => 0)); pairs.get(key)[k] = v; } });
  const used = new Set(), flows = [];
  for (const [key, v] of pairs) if (Math.max(...v) >= 1000) { const [i, j] = key.split(','); used.add(i); used.add(j); flows.push([Number(i), Number(j), v.map(mil)]); }
  flows.sort((a, b) => b[2].at(-1) - a[2].at(-1));
  const list = {}; for (const c of used) { if (!names[c]) throw new Error('No name for country ' + c); list[c] = {...names[c], totals: totals[c].map(t => t.map(mil))}; }
  return {version: 1, generatedAt: now.toISOString(), release, source: 'CEPII, BACI ' + release.slice(0, 4), sourceURL: PAGE, licence: 'Etalab Open Licence 2.0', unit: 'million US dollars', years, countries: list, flows};
}
// A release that lost years, countries or most of its value must not replace a good file.
function check(d) {
  const world = d.years.map((_, k) => Object.values(d.countries).reduce((s, c) => s + c.totals[k][0], 0) / 1e6), usa = Object.values(d.countries).find(c => c.iso === 'USA');
  if (d.years.length < 5 || Object.keys(d.countries).length < 180 || d.flows.length < 5000 || !usa || world.some(w => w < 12 || w > 45)) throw new Error(`Rejected: ${d.years.length} years, ${Object.keys(d.countries).length} countries, ${d.flows.length} pairs, world trade ${world.map(w => w.toFixed(1)).join()} trillion`);
  return world;
}
function main(out) {
  if (!out) throw new Error('Usage: refresh-trade-flows.cjs <output-dir>');
  fs.mkdirSync(out, {recursive: true}); const big = {encoding: 'utf8', maxBuffer: 256e6}, curl = (...a) => { try { return execFileSync('curl', ['-fsSL', '--retry', '4', '--retry-delay', '10', ...a], big); } catch (e) { throw Object.assign(new Error('CEPII did not answer this request: ' + String(e.stderr || e.message).trim().split('\n').at(-1)), {sourceDown: true}); } };
  const release = latestRelease(curl('--max-time', '60', PAGE)); if (!release) throw new Error('No BACI release found on ' + PAGE);
  const zip = path.join(out, 'baci.zip'); curl('--max-time', '2400', '-o', zip, `${DATA}BACI_${HS}_V${release}.zip`);
  const files = execFileSync('unzip', ['-Z1', zip], big).split('\n').filter(Boolean), names = countries(execFileSync('unzip', ['-p', zip, files.find(f => /country_codes/.test(f))], big)), sums = {}, years = [];
  for (const f of files.filter(f => /_Y\d{4}_/.test(f)).sort()) {
    const y = Number(/_Y(\d{4})_/.exec(f)[1]);
    const awk = 'NR==1{for(k=1;k<=NF;k++){gsub(/[ "\\r]/,"",$k);c[$k]=k} if(!c["i"]||!c["j"]||!c["v"])exit 3;next}{s[$c["i"]","$c["j"]]+=$c["v"]}END{for(k in s)printf "%s,%.3f\\n",k,s[k]}';
    const r = spawnSync('bash', ['-c', 'set -o pipefail; unzip -p "$1" "$2" | awk -F, "$3"', '_', zip, f, awk], big); if (r.status) throw new Error(`${f}: ${r.stderr || 'awk ' + r.status}`);
    sums[y] = new Map(r.stdout.split('\n').filter(Boolean).map(l => { const [i, j, v] = l.split(',').map(s => s.trim()); return [Number(i) + ',' + Number(j), Number(v)]; })); years.push(y); console.log(`[trade] ${y}: ${sums[y].size} pairs`);
  }
  fs.rmSync(zip); const d = build({release, years, sums, names}), world = check(d);
  fs.writeFileSync(path.join(out, 'trade.json'), JSON.stringify(d)); console.log(`[trade] release ${release}: ${Object.keys(d.countries).length} countries, ${d.flows.length} pairs, world exports ${world.map(w => w.toFixed(1)).join(', ')} trillion`);
}
module.exports = {latestRelease, countries, build, check};
if (require.main === module) { try { main(process.argv[2]); } catch (e) {
  // The source refusing or being offline is not a fault in this job: 75 tells the workflow to keep the last published file.
  console.error(e.message); process.exit(e.sourceDown ? 75 : 1);
} }
