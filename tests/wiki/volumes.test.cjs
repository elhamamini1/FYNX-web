'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {maps} = require('../../content/finance-map.cjs');
const {load} = require('../../scripts/finance-terms.cjs');
const {volumes} = require('../../lib/wiki/volumes.cjs');

const {terms, page} = load();
const books = volumes();
const entries = book => book.chapters.flatMap(chapter => chapter.terms);

test('Every Finance Map division has a volume, with distinct routes and reading prompts', () => {
  const finance = maps.find(tree => tree.key === 'finance');
  assert.deepEqual(books.map(b => b.slug), finance.divisions.map(d => d.id));
  const guides = new Set();
  for (const book of books) {
    const chapterSlugs = new Set();
    for (const node of [book, ...book.chapters]) {
      assert.match(node.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      assert.ok(node.title.trim());
      assert.ok(node.intro.trim());
      assert.ok(!guides.has(node.intro), 'Repeated reading prompt for ' + node.slug);
      guides.add(node.intro);
    }
    for (const chapter of book.chapters) {
      assert.ok(!chapterSlugs.has(chapter.slug), 'Duplicate chapter in ' + book.slug);
      chapterSlugs.add(chapter.slug);
      assert.ok(chapter.terms.length, 'Empty chapter ' + chapter.slug);
    }
  }
});

test('Each volume covers its own branches including the full expanded system tree, once per concept', () => {
  const finance = maps.find(tree => tree.key === 'finance');
  const system = maps.find(tree => tree.key === 'system');
  for (const book of books) {
    const expected = new Set();
    const roots = [book.slug];
    if (book.slug === 'personal-finance') expected.add(page.get(finance.id));
    if (book.slug === 'financial-system') roots.push(system.id);
    for (const [id, slug] of page) {
      if (roots.some(root => id === root || id.startsWith(root + '.'))) expected.add(slug);
    }
    const slugs = entries(book).map(term => term.slug);
    assert.equal(slugs.length, new Set(slugs).size, book.slug + ' repeats a concept');
    assert.deepEqual(new Set(slugs), expected, book.slug);
  }
  assert.deepEqual(new Set(books.flatMap(entries).map(t => t.slug)), new Set(terms.keys()));
});

test('Definitions, explanations, examples and caveats come directly from the Finance Map', () => {
  for (const term of books.flatMap(entries)) {
    const {places, ...expected} = terms.get(term.slug);
    assert.deepEqual(term, expected, term.slug);
    for (const value of Object.values(term)) assert.ok(value.trim(), term.slug);
  }
});

test('The detailed system chapters follow each overview in Map order', () => {
  const system = maps.find(tree => tree.key === 'system');
  const book = books.find(b => b.slug === 'financial-system');
  const slugs = book.chapters.map(c => c.slug);
  assert.equal(slugs.at(-1), 'monetary-policy');
  for (const branch of system.divisions) {
    const overview = book.chapters.find(c => c.terms.some(t => t.slug === page.get(branch.id)));
    const first = slugs.indexOf(overview.slug) + 1;
    assert.deepEqual(slugs.slice(first, first + branch.children.length),
      branch.children.map(node => node.id.split('.').at(-1)));
  }
});
