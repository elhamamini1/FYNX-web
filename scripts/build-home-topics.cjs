'use strict';
/* Writes assets/data/home-topics.json: the subjects a reader can follow on Home, with the same headline rules the
 * hourly collector uses (scripts/news-topics.txt), so a topic means the same thing in a desk and on Home.
 *   node scripts/build-home-topics.cjs          write the file
 *   node scripts/build-home-topics.cjs --check  fail when the file is out of date */
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), OUT = path.join(root, 'assets/data/home-topics.json');
const {desks} = require('../assets/js/public-sections.js');
// Not subjects: formats, editions and roundups that would follow everything.
const SKIP = new Set(['breaking', 'live-coverage', 'pictures', 'letters', 'columns', 'press-releases', 'obituaries', 'year-ahead', 'united-states', 'success', 'opportunity', 'cities']);
// Broad desk rules catch loose words ("bank on", "deposit"). A strict follow needs the subject itself.
const PRECISE = {
  banking: ['banks?|banking|bankers?|central bank\\w*|lenders?|credit unions?|bank deposits?|loans?|bancos?|banques?', 'west bank|food banks?|blood banks?|river ?banks?|banks? on|power banks?|left bank|right bank|bank holiday|piggy bank|bank robber\\w*|bank heist'],
  housing: ['housing\\w*|homes? (?:sales?|prices?|values?|buyers?|builders?|market|listings?)|new homes?|affordable homes?|homebuyers?|homebuilders?|homeowners?|house prices?|rents?|renters?|rentals?|apartments?|tenants?|landlords?|evictions?|mortgages?|real estate|zoning|subdivisions?|vivienda|logement', 'rent[- ]free|car rentals?|rental cars?|mortgage-backed']
};
const LABELS = {crypto: 'Cryptocurrency', forex: 'Forex', macro: 'Economy'};
const EXTRA = [['housing', 'Housing', ['housing-market', 'renting', 'residential']], ['sports', 'Sports', ['sports']], ['real-estate', 'Real Estate', ['real-estate']], ['health', 'Health', ['health']], ['culture', 'Culture', ['culture']]];
const CHILDREN = {
  sports: 'soccer american-football basketball baseball tennis golf hockey boxing mma formula-1 cricket olympics college-sports motorsport wnba athletics cycling',
  'real-estate': 'housing-market residential commercial-real-estate renting property-investment real-estate-companies reits', health: 'medical-research nutrition fitness mental-health healthcare-industry public-health', culture: 'arts books movies music entertainment'
};
function build() {
  const rules = Object.fromEntries(fs.readFileSync(path.join(__dirname, 'news-topics.txt'), 'utf8').trim().split('\n').map(l => { const i = l.indexOf(': '); return [l.slice(0, i), l.slice(i + 2)]; }));
  const topics = {};
  const add = (id, label, list, source) => { const p = PRECISE[id]; topics[id] = {label, desks: list, match: p ? p[0] : source, ...(p?.[1] ? {not: p[1]} : {})}; new RegExp(topics[id].match, 'i'); };
  for (const [id, source] of Object.entries(rules)) if (!SKIP.has(id)) add(id, desks[id]?.label || LABELS[id] || id.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' '), [id], source);
  for (const [id, label, list] of EXTRA) add(id, label, list, CHILDREN[id] ? CHILDREN[id].split(' ').map(k => rules[k]).join('|') : '');
  return JSON.stringify({version: 1, topics: Object.fromEntries(Object.entries(topics).sort(([a], [b]) => a < b ? -1 : 1))}) + '\n';
}
if (require.main === module) {
  const text = build();
  if (process.argv.includes('--check')) { if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8') !== text) { console.error('home-topics.json is out of date. Run node scripts/build-home-topics.cjs'); process.exit(1); } console.log('home-topics.json is current.'); }
  else { fs.writeFileSync(OUT, text); console.log('Wrote', Object.keys(JSON.parse(text).topics).length, 'topics,', text.length, 'bytes'); }
}
module.exports = {build, OUT};
