'use strict';
/* Long books for the topic shelf and the opening pages of the library volumes.
 * Text: content/wiki-books/<slug>.txt. Charts are drawn here from content/wiki-books/charts.cjs.
 * Syntax: "Label | value" facts, "## heading", "- item", "| table | row |", "@chart key", "@photo key", "? question", "> note",
 * [[slug|words]] for another entry and [^key] for a source. Anything unknown stops the build. */
const fs = require('node:fs'), path = require('node:path');
const {SOURCES, CHECKED} = require('../../content/wiki-books/sources.cjs');
const charts = require('../../content/wiki-books/charts.cjs');
const DIR = path.join(__dirname, '../../content/wiki-books');
const PHOTOS = {
  nyse: ['markets0', 'The New York Stock Exchange at Broad and Wall Streets, New York', 'Arild Vågen · CC BY-SA 4.0'],
  traders: ['markets1', 'Traders at the Chicago Board of Trade, 1949', 'Stanley Kubrick / Library of Congress'],
  wall: ['markets2', 'The Wall Street sign in New York', 'JSquish · CC BY-SA 3.0'],
  nasdaq: ['markets3', 'The Nasdaq market display', 'bfishadow · CC BY 2.0'],
  floor: ['markets4', 'A stock exchange trading floor', 'S.aderogba · CC BY-SA 4.0'],
  fed: ['fed0', 'The Federal Reserve Board building in Washington, D.C.', 'AgnosticPreachersKid · CC BY-SA 3.0'],
  fomc: ['fed1', 'The entrance to the Federal Reserve’s board room', 'Federal Reserve · Public domain'],
  ecb: ['finance1', 'The European Central Bank and the Frankfurt skyline', 'Daniel Vorndran · CC BY-SA 4.0'],
  canary: ['finance0', 'Canary Wharf, one of London’s financial districts', 'King of Hearts · CC BY-SA 4.0'],
  docklands: ['finance3', 'Homes and offices on the Thames at Canary Wharf, London', 'Bex Walton · CC BY 2.0'],
  port: ['economics0', 'Container cranes at the Port of Oakland, California', 'Jim Heaphy · CC BY-SA 4.0'],
  ships: ['economics1', 'Container ships at San Francisco', 'Public domain'],
  capitol: ['politics0', 'The U.S. Capitol in Washington, D.C.', 'Architect of the Capitol · Public domain'],
  wafer: ['technology0', 'A silicon wafer, the base of computer chips', 'Peellden · CC BY-SA 3.0'],
  robots: ['industries1', 'Industrial robots assembling car bodies', 'Mixabest · CC BY-SA 3.0'],
  refinery: ['energy2', 'An oil refinery at Anacortes, Washington', 'Walter Siegmund · CC BY-SA 3.0'],
  earth: ['world0', 'Earth’s Eastern Hemisphere, a NASA composite image', 'NASA / Reto Stöckli · Public domain'],
  bitcoin: ['crypto0', 'Novelty coins with the bitcoin symbol. Real bitcoins exist only as records', 'Jorge Franganillo · CC BY 2.0'],
  handshake: ['/assets/img/wiki/deal.webp', 'An agreement between two parties. Artwork made for FYNX', 'FYNX']
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const key = s => s.toLowerCase().replace(/&/g, ' and ').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// A pipe inside [[slug|words]] belongs to the link, not to the table.
const cells = line => line.replace(/^\||\|$/g, '').replace(/\[\[[^\]]+\]\]/g, m => m.replace('|', '\u0001')).split('|').map(c => c.trim().replace(/\u0001/g, '|'));

function parse(file, text) {
  const book = {facts: [], sections: []}; let section = null, block = null;
  const fail = m => { throw Error('Wiki book ' + file + ': ' + m); };
  const add = b => { if (!section) fail('text before the first heading'); section.blocks.push(b); return b; };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) { block = null; continue; }
    if (/[<>]/.test(line.replace(/^> /, ''))) fail('no markup: ' + line.slice(0, 60));
    if (line.startsWith('## ')) { section = {title: line.slice(3), id: 'book-' + key(line.slice(3)), blocks: []}; book.sections.push(section); block = null; }
    else if (!section) { const [label, value] = line.split(' | '); if (!value) fail('fact needs a value: ' + line); book.facts.push([label, value]); }
    else if (line.startsWith('- ')) { if (block?.type !== 'list') block = add({type: 'list', items: []}); block.items.push(line.slice(2)); }
    else if (line.startsWith('| ')) { if (block?.type !== 'table') block = add({type: 'table', rows: []}); block.rows.push(cells(line)); }
    else if (line.startsWith('@')) { const [type, name] = line.slice(1).split(' '); if (!(type === 'chart' ? charts : type === 'photo' ? PHOTOS : {})[name]) fail('unknown ' + line); add({type, name}); block = null; }
    else if (line.startsWith('? ')) block = add({type: 'question', q: line.slice(2), a: []});
    else if (line.startsWith('> ')) { add({type: 'note', text: line.slice(2)}); block = null; }
    else if (block?.type === 'question') block.a.push(line);
    else { add({type: 'p', text: line}); block = null; }
  }
  if (!book.sections.length) fail('no sections');
  if (new Set(book.sections.map(s => s.id)).size !== book.sections.length) fail('two sections share a name');
  for (const s of book.sections) for (const b of s.blocks) if (b.type === 'table' && b.rows.some(r => r.length !== b.rows[0].length)) fail('uneven table in ' + s.title);
  book.words = text.split(/\s+/).length;
  return book;
}

const short = (v, unit, prefix = '') => {
  const money = unit === '$', a = Math.abs(v), sign = v < 0 ? '−' : '';
  const digits = a < 100 && a % 1 ? (money ? 0 : a % 1 && +a.toFixed(1) !== +a.toFixed(3) ? 2 : 1) : 0;
  return sign + (money ? '$' : prefix) + a.toLocaleString('en-US', {maximumFractionDigits: digits}) + (money ? '' : unit);
};
const tick = (v, unit) => unit === '$' && Math.abs(v) >= 10000 ? '$' + v / 1000 + 'K' : short(v, unit);
function scale(lo, hi) {
  const raw = (hi - lo) / 4, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= raw);
  const out = []; for (let v = Math.floor(lo / step) * step; v < hi + step * .999; v += step) out.push(+v.toFixed(6)); return out;
}
function numbers(headers, rows, label) {
  return `<details class="wb-data"><summary>See the numbers</summary><div class="wb-scroll" role="region" aria-label="${esc(label)}" tabindex="0"><table><thead><tr>${headers.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(([h, ...c]) => `<tr><th scope="row">${esc(h)}</th>${c.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}
function drawBars(c) {
  const max = Math.max(...c.rows.map(r => r[1])), size = v => c.log ? 100 * Math.log10(v / 100) / Math.log10(max / 100) : 100 * v / max;
  return `<div class="wb-bars" role="img" aria-label="${esc(c.title + '. ' + c.rows.map(([n, v]) => n + ', ' + short(v, c.unit, c.prefix)).join('. '))}">${c.rows.map(([n, v]) => `<div title="${esc(n + ': ' + short(v, c.unit, c.prefix))}"><span>${esc(n)}</span><i><b style="width:${size(v).toFixed(1)}%"></b></i><em>${esc(short(v, c.unit, c.prefix))}</em></div>`).join('')}</div>`;
}
function drawLines(c) {
  const W = 360, H = 236, L = 44, R = 10, T = 10, B = 40, all = c.series.flatMap(s => s[1]);
  const ticks = scale(c.zero === false ? Math.min(...all) : 0, Math.max(...all)), lo = ticks[0], hi = ticks.at(-1);
  const x = v => L + (W - L - R) * (v - c.x[0]) / (c.x.at(-1) - c.x[0]), y = v => T + (H - T - B) * (hi - v) / (hi - lo);
  const every = Math.ceil(c.x.length / 7), labels = c.x.filter((_, i) => i % every === 0);
  return `${c.series.length > 1 ? `<p class="wb-key">${c.series.map(([n], i) => `<span class="c${i + 1}">${esc(n)}</span>`).join('')}</p>` : ''}
  <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(c.title + '. ' + c.series.map(([n, v]) => `${n} goes from ${short(v[0], c.unit)} to ${short(v.at(-1), c.unit)}`).join('. '))}">
  ${ticks.map(v => `<path class="grid${v === 0 ? ' base' : ''}" d="M${L} ${y(v).toFixed(1)}H${W - R}"/><text x="${L - 6}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end">${esc(tick(v, c.unit))}</text>`).join('')}
  ${labels.map(v => `<text x="${x(v).toFixed(1)}" y="${H - B + 16}" text-anchor="middle">${v}</text>`).join('')}<text x="${(L + W - R) / 2}" y="${H - 5}" text-anchor="middle">${esc(c.xName)}</text>
  ${c.series.map(([n, v], i) => `<g class="c${i + 1}"><path class="line" d="M${v.map((p, j) => x(c.x[j]).toFixed(1) + ' ' + y(p).toFixed(1)).join('L')}"/><circle class="end" cx="${x(c.x.at(-1)).toFixed(1)}" cy="${y(v.at(-1)).toFixed(1)}" r="4"/></g>`).join('')}</svg>`;
}
function drawChart(name) {
  const c = charts[name];
  const table = c.rows ? numbers(['Item', 'Value'], c.rows.map(([n, v]) => [n, short(v, c.unit, c.prefix)]), c.title)
    : numbers([c.xName, ...c.series.map(s => s[0])], c.x.map((v, i) => [v, ...c.series.map(s => short(s[1][i], c.unit))]), c.title);
  return `<figure class="wb-chart"><figcaption>${esc(c.title)}</figcaption>${c.rows ? drawBars(c) : drawLines(c)}${c.note ? `<p class="wb-small">${esc(c.note)}</p>` : ''}${table}</figure>`;
}
function drawPhoto(name) {
  const [file, alt, credit] = PHOTOS[name], own = file.startsWith('/');
  return `<figure class="wb-photo${own ? ' wb-art' : ''}"><img src="${own ? file : '/assets/img/context/' + file + '.jpg'}" width="${own ? 680 : 960}" height="${own ? 680 : 600}" alt="${esc(alt)}" loading="lazy" decoding="async"><figcaption>${esc(alt)}. ${own ? '' : `<a href="/data-sources#photo-${file}">${esc(credit)}</a>`}</figcaption></figure>`;
}

let links;
function href(slug) {
  links ||= (() => {
    const {load, url} = require('../../scripts/finance-terms.cjs'), {essentials} = require('./essentials.cjs');
    return new Map([...[...load().terms.keys()].map(s => [s, url(s)]), ...[...essentials().values()].map(t => [t.slug, t.href])]);
  })();
  return links.get(slug);
}
const made = new Map();
function book(slug) {
  if (made.has(slug)) return made.get(slug);
  const file = path.join(DIR, slug + '.txt');
  if (!fs.existsSync(file)) { made.set(slug, null); return null; }
  const b = parse(slug, fs.readFileSync(file, 'utf8')), cited = [];
  const inline = (text, bold) => esc(text)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g, (_, s, words) => { const to = href(s); if (!to) throw Error('Wiki book ' + slug + ' links to ' + s); return s === slug ? words || s : `<a href="${to}">${words || s.replace(/-/g, ' ')}</a>`; })
    .replace(/ ?\[\^([a-z0-9-]+)\]/g, (_, k) => { if (!SOURCES[k]) throw Error('Wiki book ' + slug + ' cites ' + k); let n = cited.indexOf(k) + 1; if (!n) n = cited.push(k); return `<sup><a href="#book-source-${n}" aria-label="Source ${n}">${n}</a></sup>`; });
  const draw = {
    p: x => `<p>${inline(x.text)}</p>`, note: x => `<p class="wb-note">${inline(x.text)}</p>`,
    list: x => `<ul>${x.items.map(i => `<li>${inline(i)}</li>`).join('')}</ul>`,
    table: ({rows: [head, ...rows]}) => `<div class="wb-scroll" role="region" aria-label="${esc(head.join(', '))}" tabindex="0"><table><thead><tr>${head.map(h => `<th scope="col">${inline(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(([h, ...c]) => `<tr><th scope="row">${inline(h)}</th>${c.map(v => `<td>${inline(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`,
    chart: x => drawChart(x.name), photo: x => drawPhoto(x.name),
    question: x => `<div class="wb-question"><h3>${esc(x.q)}</h3>${x.a.map(t => `<p>${inline(t)}</p>`).join('')}</div>`
  };
  const facts = b.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${inline(v)}</dd></div>`).join('');
  const body = b.sections.map(s => `<section id="${s.id}"><h2>${esc(s.title)}</h2>${s.blocks.map(x => draw[x.type](x)).join('\n')}</section>`).join('\n');
  const minutes = Math.max(1, Math.round(b.words / 220));
  const result = {
    slug, words: b.words, minutes, sections: b.sections.map(({id, title}) => ({id, title})), cited,
    facts: facts ? `<dl class="wb-facts">${facts}</dl>` : '',
    contents: extra => `<nav class="wb-contents" id="book-contents" aria-label="Contents"><strong>Contents</strong><span>${minutes} minute read</span><ol>${[...b.sections.map(s => [s.id, s.title]), ...extra].map(([id, t]) => `<li><a href="#${id}">${esc(t)}</a></li>`).join('')}</ol></nav>`,
    body,
    jump: '<a class="wb-jump" href="#book-contents">Contents</a>',
    sources: cited.length ? `<section id="book-sources" class="wb-sources"><h2>Sources</h2><ol>${cited.map((k, i) => { const [who, title, url, when] = SOURCES[k]; return `<li id="book-source-${i + 1}">${esc(who)}. <a href="${esc(url)}" rel="noreferrer">${esc(title)}</a>${when ? ', ' + esc(when) : ''}.</li>`; }).join('')}</ol><p class="wb-small">Sources checked <time datetime="${CHECKED}">January 1, 2027</time>. Drafted with AI assistance from the sources listed. It has not been through the Wiki’s signed expert review. <a href="/wiki/suggest">Suggest a correction</a>.</p></section>` : ''
  };
  made.set(slug, result);
  return result;
}
// The cover from the shelf, so the page opens with the same picture the reader just tapped.
function plate(slug) {
  const t = require('./topics.cjs').bySlug.get(slug);
  return t ? `<div class="wb-plate${t.light ? ' pale' : ''}" style="--cloth:${t.cloth}" aria-hidden="true"><small>FYNX WIKI</small><img src="${t.art}" width="448" height="448" alt="" decoding="async"><b>${esc(t.name)}</b></div>` : '';
}
const slugs = () => fs.readdirSync(DIR).filter(f => f.endsWith('.txt')).map(f => f.slice(0, -4)).sort();
module.exports = {book, plate, slugs, parse, charts, PHOTOS, CHECKED};
