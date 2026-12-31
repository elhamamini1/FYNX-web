#!/usr/bin/env node
'use strict';

// Offline audit of the existing reference products, independent of the Wiki
// approval pipeline. The complete machine-readable report goes to stdout only.
const fs = require('node:fs');
const path = require('node:path');
const {inventory} = require('../lib/wiki/catalog.cjs');
const routes = new Set(Object.values(require('../assets/config/url-routes.json')));
const assistant = require('../assets/data/forex_glossary.json');
const terminology = require('../i18n/glossary.json');
const target = path.resolve(__dirname, '../docs/wiki-inventory.md');

const backlog = {
  accounting: ['P1', 'Revenue recognition and deferred revenue', 'IFRS 15 and ASC 606, separately scoped'],
  banking: ['P2', 'Deposit insurance limits and exclusions', 'Local deposit insurers and effective dates'],
  business: ['P2', 'Customer acquisition cost and payback', 'Issuer reconciliations and unit economics'],
  corporate: ['P1', 'Share dilution and employee stock compensation', 'SEC filings and issuer award terms'],
  economics: ['P1', 'Real versus nominal GDP', 'BEA national accounts methodology'],
  fintech: ['P2', 'Stablecoin reserves and redemption', 'Issuer disclosures and local regulators'],
  insurance: ['P2', 'Loss reserves and claim development', 'NAIC statutory accounting guidance'],
  investing: ['P2', 'Time-weighted portfolio return', 'GIPS calculation methodology'],
  markets: ['P1', 'Yield to maturity and reinvestment assumptions', 'FINRA and US Treasury examples'],
  mathematics: ['P2', 'Geometric versus arithmetic return', 'Peer-reviewed statistics and worked calculations'],
  personal: ['P1', 'APR versus effective borrowing cost', 'CFPB Regulation Z, jurisdiction and date'],
  private: ['P1', 'Carried interest waterfalls and clawbacks', 'ILPA principles and specimen agreements'],
  public: ['P2', 'Primary balance and interest expense', 'IMF Government Finance Statistics Manual'],
  'real-estate': ['P2', 'Net operating income and cap rates', 'Public REIT filings and valuation standards'],
  risk: ['P1', 'Beneficial ownership checks', 'FATF recommendations and current local rules'],
  specialized: ['P2', 'Sustainability disclosure materiality', 'ISSB standards and adoption status']
};

function report({rows, concepts, placements}) {
  const bySource = [...new Set(rows.map(row => row.source))];
  const overlaps = concepts.filter(c => c.links.length);
  const tools = new Set(rows.flatMap(row => row.tools.map(t => t.href)));
  const map = rows.filter(row => row.places);
  const targets = new Set([...rows.map(row => row.href), ...tools].map(href => href.split(/[?#]/)[0]));
  for (const route of targets) if (!routes.has(route)) throw Error('Missing registered path ' + route);
  const categoryIds = [...new Set(concepts.map(c => c.category))].sort();
  const missing = categoryIds.filter(id => !Object.hasOwn(backlog, id));
  if (missing.length) throw Error('Add source guidance for ' + missing.join(', '));

  return `# Existing reference inventory

Run \`node scripts/wiki-inventory.cjs\` to regenerate this summary and \`node scripts/wiki-inventory.cjs --check\` to detect drift. Use \`node scripts/wiki-inventory.cjs --json\` for every source title, slug, definition, alias, Map placement, relation, tool, path, anchor and duplicate mapping. This is a build-time inventory of English source material. It is independent of publication decisions in the Wiki review logs.

## Coverage

The two Finance Map trees have ${placements} named placements leading to ${map.length} explanation pages. The existing loader already shares ${placements - map.length} repeat placements. Across all reference pages there are **${rows.length} source records and ${concepts.length} distinct browse entries**. The registry retains ${rows.length - concepts.length} overlapping records as secondary links across ${overlaps.length} entries. No pages or routes are retired.

| Source | Records | New entries | Secondary links |
| --- | ---: | ---: | ---: |
${bySource.map(source => {
  const entries = rows.filter(r => r.source === source);
  const secondary = entries.filter(r => r.equivalent).length;
  return `| ${source} | ${entries.length} | ${entries.length - secondary} | ${secondary} |`;
}).join('\n')}

The Map has ${map.filter(t => t.tools.length).length} tool or product associations. The glossary cards add ${rows.filter(t => !t.places && t.tools.length).length} example links. Together these use ${tools.size} distinct destinations including query strings and fragments. All ${targets.size} source and supporting paths are in the clean URL manifest. This checks path registration only. Tools may resolve tab fragments in JavaScript, require a plan or rely on live providers. Verify each action in a browser before recommending it in an article.

## Consolidation decisions

The Map keeps its existing slug and detailed explanation. Trading cards retain their search query and alphabet section. Market glossaries retain their term anchors. New slug collisions fail the build pending a decision in \`lib/wiki/catalog.cjs\`. A shared word alone is insufficient evidence to combine entries. Bond yield spread and bid–ask spread have different definitions, as do overnight FX financing and swap contracts. Current account and margin searches can have multiple meanings.

| Primary slug | Primary source | Other appearances |
| --- | --- | --- |
${overlaps.map(t => `| ${t.slug} | ${t.source} | ${t.links.map(x => x.source).join(', ')} |`).join('\n')}

## Existing quality and gaps

- The Map reader enforces a definition, mechanics, rationale, example and caution for every topic. All records have a tree placement. Its source format lacks claim citations and individual review records. The renderer uses a shared date. Do not infer a review date for a Wiki article from it.
- The Trading Glossary finder reads only cards inside alphabet groups. The empty flashcard shell is excluded. The Learn glossaries supply concise terms and definitions. These formats do not establish primary-source support. Check scope and wording before adaptation, particularly the Trading Glossary description of earnings as a reporting period and MOIC as realized proceeds only.
- The separate Assistant and Home lookup file has ${assistant.length} rows at \`assets/data/forex_glossary.json\`. It provides no standalone term routes and is excluded from browse counts. The \`i18n/glossary.json\` file contains ${terminology.length} translation checks, not translated articles. These sources provide no reviewed localized Wiki equivalents.
- Existing tooltips are built from a deliberately filtered subset. Continue using their own exclusions for ambiguous everyday words. The Wiki directory uses the full source records.

## Expansion backlog

Each row is a proposed research assignment awaiting source review. Counts refer to primary browse classifications before any Wiki enrichment. P1 prioritizes subjects with common calculation or jurisdiction errors. P2 broadens coverage. Reconcile each proposal with existing slugs and current article decisions before starting a draft.

| Category | Entries | Priority | Assignment | Evidence needed |
| --- | ---: | --- | --- | --- |
${categoryIds.map(id => `| ${id} | ${concepts.filter(t => t.category === id).length} | ${backlog[id].join(' | ')} |`).join('\n')}
`;
}

if (require.main === module) {
  const result = inventory();
  const markdown = report(result);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({...result, backlog}, null, 2));
  } else if (process.argv.includes('--check')) {
    if (fs.readFileSync(target, 'utf8') !== markdown) throw Error('Run node scripts/wiki-inventory.cjs');
    console.log('Wiki reference inventory matches source');
  } else {
    fs.writeFileSync(target, markdown);
    console.log('Wrote docs/wiki-inventory.md');
  }
}
module.exports = {report};
