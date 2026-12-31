'use strict';

// Releases have written the same branded story title in three ways. Reuse only the exact existing translation
// of that headline, without treating changed headlines or missing article copy as translated.
const parse5 = require('parse5');
const BRAND = 'FYNX Finance World';
const FORMATS = [
  {prefix: `${BRAND} | `, suffix: ''},
  {prefix: `${BRAND} — `, suffix: ''},
  {prefix: '', suffix: ' | FYNX'}
];
const unwrap = (text, {prefix, suffix}) => text.startsWith(prefix) && text.endsWith(suffix) && text.length > prefix.length + suffix.length
  ? text.slice(prefix.length, text.length - suffix.length) : null;

function withStoryTitles(page, C, dict, code) {
  if (page.kind !== 'story' || !/^\/intelligence\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(page.route)) return dict;
  let extended;
  C.walk(parse5.parse(page.html), segment => {
    if (segment.kind !== 'title' && !(segment.kind === 'meta' && ['og:title', 'twitter:title', 'og:image:alt', 'twitter:image:alt'].includes(segment.id))) return;
    const en = C.norm(segment.text), key = C.key(en), format = FORMATS.find(f => unwrap(en, f));
    if (!format || (dict[key]?.en === en && dict[key].t)) return;
    const headline = unwrap(en, format);
    for (const other of FORMATS) {
      if (other === format) continue;
      const alternate = other.prefix + headline + other.suffix, cached = dict[C.key(alternate)];
      const translated = cached?.en === alternate && cached.t ? unwrap(cached.t, other) : null;
      if (!translated) continue;
      const t = format.prefix + translated + format.suffix;
      if (C.validate(en, t, code).length) continue;
      (extended ||= Object.create(dict))[key] = {en, t, src: 'equivalent-story-title', at: cached.at};
      return;
    }
  });
  return extended || dict;
}
module.exports = {withStoryTitles};
