'use strict';
const {relatedCoverage}=require('./coverage.cjs');

const {esc, icon} = require('./layout.cjs');
const {product} = require('../../content/topic-products.cjs');
const {volumes,bookURL,chapterURL,numerals} = require('./volumes.cjs');
const {countries} = require('./atlas-data.cjs');
const {atlas, countryRows} = require('./atlas.cjs');
const {book:longBook} = require('./books.cjs');

const categories = ['personal','corporate','public','investing','banking','specialized','economics'];
const num = n => String(n).padStart(2, '0');
const shelfURL = '/wiki#library';
const signature = '<i class="fw" aria-hidden="true">FW</i>';

// The illustration, binding, page edges and reverse are separate layers so a
// turn can be interrupted without hiding the link or blocking navigation.
function cover(book) {
  return `<span class="jacket v${book.number}" aria-hidden="true">
    <span class="binding">
      <span class="reverse">${signature}</span>
      <span class="backbone">${esc(book.title)}</span><span class="leaves"></span>
      <span class="front"><span class="imprint">FYNX WIKI <b>·</b> ${book.roman}</span>
        <span class="engraving"></span><span class="jacket-title">${esc(book.title)}</span>
        <span class="seal">${signature}</span>
      </span>
    </span>
  </span>`;
}

function shelf(books) {
  return `<section id="library" aria-labelledby="library-title">
    <div class="section-title"><h2 id="library-title">The finance library</h2>
      <div class="browse" hidden>
        <button type="button" aria-label="Previous book">${icon('arrow')}</button>
        <span class="volume-count" aria-hidden="true">01 / ${num(books.length)}</span>
        <button type="button" aria-label="Next book">${icon('arrow')}</button>
      </div>
    </div>
    <div class="collection">
      <div class="showcase" aria-live="polite" aria-atomic="true">
      ${books.map((book,i)=>`<a href="${bookURL(book)}" class="selection"${i?' hidden':''}>
        ${cover(book)}
        <div class="blurb"><small>Volume ${book.roman} <span>·</span> ${book.stat}</small>
          <h3>${esc(book.title)}</h3><p>${esc(book.intro)}</p>
          <strong>${book.chapters?'Open book':'Open atlas'} ${icon('arrow')}</strong>
        </div>
      </a>`).join('')}
      </div>
      <nav class="shelf" aria-label="All seven books">
        ${books.map(book=>`<a class="spine v${book.number}" href="${bookURL(book)}">
          <span aria-hidden="true">${book.roman}</span><strong>${esc(book.title)}</strong>${signature}
        </a>`).join('')}
      </nav>
    </div>
  </section>`;
}

const {fields}=require('./subjects.cjs');
function concept(t,position) {
  const field=fields.find(f=>f.keys.includes(t.slug));
  const tool = product(t.slug);
  return `<section class="concept" id="term-${t.slug}">
    <h3><span class="topic-number" aria-hidden="true">${num(position+1)}</span><a href="#term-${t.slug}">${esc(t.title)}</a></h3>
    <p>${esc(t.definition)}</p><p>${esc(t.how)}</p><p>${esc(t.why)}</p>
    <div class="case-note"><strong>Example</strong><p>${esc(t.example)}</p></div>
    <p><b>Watch for</b> · ${esc(t.watch)}</p>
    <div class="reading-links">
      <a class="ref-link" href="/finance-map/${t.slug}">${longBook(t.slug)?`Read the full ${esc(t.title.replace(/ \(.*\)$/,''))} book`:`${esc(t.title)} in the Finance Map`} ${icon('external')}</a>
      ${field?`<a class="ref-link" href="/wiki/subjects#${field.slug}">${esc(field.title)} reading order ${icon('arrow')}</a><a class="ref-link" href="/news/${field.desk}">${esc(field.desk.replace(/-/g,' '))} coverage ${icon('arrow')}</a>`:''}
      ${tool?`<a class="ref-link" href="${esc(tool.url)}">${esc(tool.action)} ${icon('arrow')}</a>`:''}
    </div>
    ${relatedCoverage(t.slug)}
  </section>`;
}

function chapterPage(book,i,nextBook) {
  const {chapters,roman,title} = book;
  const chapter = chapters[i];
  const long = i ? null : longBook('volume-'+book.slug);
  const previous = i ? chapterURL(book,i-1) : shelfURL;
  const next = chapters[i+1] ? chapterURL(book,i+1) : bookURL(nextBook);
  const crumbs = [['Library',shelfURL]];
  if (i) crumbs.push([title,bookURL(book)]);
  const titleText = i ? chapter.title+' · '+title : title+' · Book '+roman;
  return {
    route:chapterURL(book,i), title:titleText, crumbs, description:i?chapter.intro:book.intro,
    // These guided readings reuse published Map text. Index one entry per book.
    noindex:!!i, book:!i, long:!!long,
    content:`<div class="wrap reader">
      <aside class="contents">
        <details open><summary>${icon('book')} Chapters</summary>
        <nav aria-label="Chapters of ${esc(title)}">
          ${chapters.map((c,j)=>`<a href="${chapterURL(book,j)}"${j===i?' aria-current="page"':''}><small>${num(j+1)}</small>${esc(c.title)}</a>`).join('')}
        </nav></details>
      </aside>
      <article class="leaf">
        <div class="folio"><small>Book ${roman} <span>·</span> ${i?esc(title):book.stat}</small>
          <button id="copy">${icon('copy')} Copy link</button></div>
        <h1>${esc(i?chapter.title:title)}</h1>
        ${i?'':`<p class="lede">${esc(book.intro)}</p>`}
        ${long?`<div class="wb wb-body">${long.facts}${long.contents([])}${long.body}</div>`:''}
        <div class="chapter-open"><small>Chapter ${num(i+1)} of ${num(chapters.length)} <span>·</span> ${chapter.terms.length} topics</small>
        ${i?'<h2 class="sr">Chapter topics</h2>':`<h2>${esc(chapter.title)}</h2>`}<p>${esc(chapter.intro)}</p></div>
        <details class="local-topics"><summary>In this chapter · ${chapter.terms.length} topics</summary>
          ${chapter.terms.map(t=>`<a href="#term-${t.slug}">${esc(t.title)}</a>`).join('')}
        </details>
        ${chapter.terms.map(concept).join('')}
        ${long?`<div class="wb">${long.sources}</div>`:''}
        <p class="edition">These readings draw on the <a href="/finance-map">FYNX Finance Map</a>. Examples illustrate the concepts. Rules and financial products vary by jurisdiction. <a href="/wiki/suggest?article=${book.slug}">Suggest a correction</a>.</p>
        <nav class="page-turn" aria-label="Continue reading">
          <a href="${previous}">${icon('arrow')} ${i?'Previous chapter':'Library'}</a>
          <a href="${next}">${esc(chapters[i+1]?.title || nextBook.title)} ${icon('arrow')}</a>
        </nav>
      </article>
      <aside class="marginalia">
        <div class="miniature">${cover(book)}</div>
        <nav aria-label="In this chapter"><strong>In this chapter</strong>
        ${chapter.terms.map((t,k)=>`<a href="#term-${t.slug}"><small aria-hidden="true">${num(k+1)}</small>${esc(t.title)}</a>`).join('')}
        </nav>
      </aside>
    </div>`
  };
}

function library() {
  const profiles = countries();
  const books = [...volumes(), {
    slug:'countries',title:'Country finance atlas',stat:profiles.length+' economies',
    intro:'Travel from one economy to the next. Look up currencies, compare growth and inflation, and see how trade, debt and financial institutions shape each country.'
  }].map((b,i)=>({...b, number:i+1,roman:numerals[i],stat:b.stat||b.chapters.length+' chapters'}));
  const rows = books.map((b,i)=>({
    slug:'book-'+b.slug,title:b.title,aliases:b.chapters?['Book '+(i+1),'Book '+numerals[i]]:['Countries','World atlas','Country profiles','Book 7','Book VII'],
    categories:[categories[i]], label:'Book '+b.roman,definition:b.intro,href:bookURL(b),source:'Finance library',language:'en',
    body:b.chapters?.map(c=>c.title).join(' ')
  }));
  const pages = books.slice(0,6).flatMap((b,i)=>b.chapters.map((_,j)=>chapterPage(b,j,books[i+1])));
  const last = books.at(-1);
  return {
    shelf:shelf(books),
    pages:[...pages,...atlas(profiles,last,cover(last))],
    rows:[...rows,...countryRows(profiles)]
  };
}

module.exports = {library};
