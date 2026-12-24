'use strict';
/* Reads content/finance-terms/*.txt and decides which page each name on the Finance Map opens.
 * One meaning = one page: "Bonds" in four places shares a page, while "Personal" under loans is Personal Loan. */
const fs = require('node:fs'), path = require('node:path');
const map = require('../content/finance-map.cjs'), DIR = path.join(__dirname, '../content/finance-terms');
const KEEP = ['Insurance, pension, digital'];
function load() {
  const terms = new Map(), exact = new Map(), partial = [], named = new Map(), problems = [];
  const claim = (into, key, slug) => { if (into.has(key) && into.get(key) !== slug) problems.push(`"${key}" is claimed by ${into.get(key)} and ${slug}`); into.set(key, slug); };
  for (const file of fs.readdirSync(DIR).filter(f => f.endsWith('.txt')).sort()) for (const block of fs.readFileSync(path.join(DIR, file), 'utf8').split(/\n(?=# )/)) {
    const lines = block.trim().split('\n'), [slug, title, names] = lines[0].slice(2).split(' | ');
    if (lines.length !== 6 || !title || map.slug(slug) !== slug) { problems.push(`${file}: "${lines[0]}" needs a slug, a title and five lines`); continue; }
    if (terms.has(slug)) problems.push(`${slug} is written twice`);
    terms.set(slug, {slug, title, definition: lines[1], how: lines[2], why: lines[3], example: lines[4], watch: lines[5], places: []});
    for (const n of KEEP.includes(names) ? [names] : (names || title).split(', ')) if (n.startsWith('@=')) claim(exact, n.slice(2), slug); else if (n.startsWith('@')) partial.push([n.slice(1), slug]); else claim(named, n.toLowerCase(), slug);
  }
  const page = new Map(), nodes = new Map();
  const place = (id, name, parent, children) => {
    const hit = partial.filter(([k]) => id === k || id.endsWith('.' + k)).sort((a, b) => b[0].length - a[0].length)[0];
    const slug = exact.get(id) || hit?.[1] || named.get(name.toLowerCase()) || (terms.has(map.slug(name)) && map.slug(name));
    nodes.set(id, {id, name, parent, children});
    if (!slug) return problems.push(`no page for ${id}`);
    page.set(id, slug); terms.get(slug).places.push(id);
  };
  const walk = (node, parent) => { for (const n of node.names) place(n.id, n.name, parent, n === node.names[0] ? node.children : []); node.children.forEach(c => walk(c, node.id)); };
  for (const m of map.maps) { place(m.id, m.root, null, m.divisions); m.divisions.forEach(d => walk(d, m.id)); }
  for (const t of terms.values()) if (!t.places.length) problems.push(`${t.slug} is not on the map`);
  if (problems.length) throw new Error('Finance terms:\n' + problems.join('\n'));
  return {terms, page, nodes};
}
const url = slug => `${map.path}/${slug}`;
module.exports = {load, url};
