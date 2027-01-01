'use strict';
/* Reads content/wiki-terms/*.txt: short references for everyday finance words the Finance Map does not name.
 * They use the Map's five-line form (definition, how, why, example, watch). They are not the signed long articles. */
const fs = require('node:fs'), path = require('node:path');
const DIR = path.join(__dirname, '../../content/wiki-terms');
const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
const url = slug => '/wiki/term/' + slug;
let cache;
function essentials() {
  if (cache) return cache;
  const terms = new Map(), problems = [];
  for (const file of fs.readdirSync(DIR).filter(f => f.endsWith('.txt')).sort()) {
    for (const block of fs.readFileSync(path.join(DIR, file), 'utf8').trim().split(/\n\s*\n/)) {
      const lines = block.trim().split('\n'), head = lines[0].slice(2).split(' | ');
      const [slug, title, aliases, category, level, related] = head;
      if (lines.length !== 6 || head.length !== 6 || !lines[0].startsWith('# ') || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || !LEVELS.includes(level)) { problems.push(`${file}: "${lines[0]}" needs six fields and five lines`); continue; }
      if (terms.has(slug)) problems.push(slug + ' is written twice');
      if (lines.some(l => l.trim() !== l || /[<>]/.test(l))) problems.push(slug + ' has stray spacing or markup');
      terms.set(slug, {slug, title, category, level, aliases: aliases.split('; '), related: related.split(', '),
        definition: lines[1], how: lines[2], why: lines[3], example: lines[4], watch: lines[5], href: url(slug)});
    }
  }
  if (problems.length) throw Error('Wiki terms:\n' + problems.join('\n'));
  return cache = terms;
}
module.exports = {essentials, url};
