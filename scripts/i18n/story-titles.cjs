'use strict';

// Packaging and Intelligence releases can format the same branded title with
// different separators. Reuse only the exact existing Spanish translation of
// that title, without treating changed headlines or missing article copy as translated.
const parse5 = require('parse5');
const BRAND = 'FYNX Finance World';
const TITLE = /^FYNX Finance World (\||—) (.+)$/u;

function withSpanishStoryTitles(page, C, dict) {
  if (page.kind !== 'story' || !/^\/intelligence\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(page.route)) return dict;
  let extended;
  C.walk(parse5.parse(page.html), segment => {
    if (segment.kind !== 'title' && !(segment.kind === 'meta' && ['og:title', 'twitter:title', 'og:image:alt', 'twitter:image:alt'].includes(segment.id))) return;
    const en = C.norm(segment.text), key = C.key(en), match = TITLE.exec(en);
    if (!match || (dict[key]?.en === en && dict[key].t)) return;
    const [, separator, headline] = match, other = separator === '|' ? '—' : '|';
    const prefix = `${BRAND} ${other} `, alternate = prefix + headline;
    const cached = dict[C.key(alternate)];
    if (cached?.en !== alternate || !cached.t?.startsWith(prefix)) return;
    const t = `${BRAND} ${separator} ${cached.t.slice(prefix.length)}`;
    if (C.validate(en, t, 'es').length) return;
    (extended ||= Object.create(dict))[key] = {en, t, src: 'equivalent-story-title', at: cached.at};
  });
  return extended || dict;
}
module.exports = {withSpanishStoryTitles};
