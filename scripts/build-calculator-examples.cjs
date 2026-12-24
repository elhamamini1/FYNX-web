'use strict';
// Writes the example table on each calculator page from the calculator's own results. Run after changing the words in
// content/calculator-examples.cjs or a formula: node scripts/build-calculator-examples.cjs   (--check only compares)
const fs = require('node:fs'), path = require('node:path'), {openCalculator} = require('./calculator-page.cjs'), examples = require('../content/calculator-examples.cjs'), root = path.resolve(__dirname, '..');
const START = '<!-- calculator-example:start -->', END = '<!-- calculator-example:end -->', esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function section(slug) {
  const e = examples[slug], page = openCalculator(`tools/${slug}.html`, {button: e.button || 'calculateBtn'}); let rows;
  try { page.trends = [...page.doc.querySelectorAll('#trendDirection option')].map(o => o.value); rows = e.rows(page); } finally { page.close(); }
  if (rows.length < 4 || rows.some(r => r.length !== e.head.length || r.some(c => !c || /undefined|NaN|null|--/.test(c)))) throw new Error(`${slug}: incomplete example ${JSON.stringify(rows)}`);
  const id = `example-${slug}`;
  return `${START}<section class="tool-explainer worked-example" aria-labelledby="${id}"><div class="discovery-kicker">${esc(e.kicker)}</div><h2 id="${id}">${esc(e.title)}</h2><p>${esc(e.intro)}</p><div class="worked-table-wrap" role="region" tabindex="0" aria-labelledby="${id}"><table class="worked-table"><thead><tr>${e.head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr><th scope="row">${esc(r[0])}</th>${r.slice(1).map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="worked-note">${e.note} Example numbers, not a quote or advice.</p></section>${END}`;
}
function apply(html, block) {
  const at = html.indexOf(START), end = html.indexOf(END); if (at >= 0) return html.slice(0, at) + block + html.slice(end + END.length);
  const marker = '<!-- tool-guide:start -->'; if (html.split(marker).length !== 2) throw new Error('No single place for the example'); return html.replace(marker, () => block + '\n  ' + marker);
}
if (require.main === module) for (const slug of Object.keys(examples)) {
  const file = path.join(root, 'tools', slug + '.html'), html = fs.readFileSync(file, 'utf8'), next = apply(html, section(slug));
  if (process.argv.includes('--check')) { if (next !== html) { console.error(slug + ': example differs from the calculator'); process.exitCode = 1; } } else fs.writeFileSync(file, next);
}
module.exports = {section, apply, examples, START, END};
