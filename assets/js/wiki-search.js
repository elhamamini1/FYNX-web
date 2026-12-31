/* Shared, entirely local search for Wiki suggestions and results. */
(function () {
  'use strict';

  function fold(text) {
    const normalized = String(text || '').toLowerCase().normalize('NFKD')
      .replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC')
      .replace(/\b[a-z](?:[.\s]+[a-z]\b)+/g, word => word.replace(/[.\s]+/g, ''))
      .replace(/['’]/g, '').replace(/\s+&\s+/g, ' and ');
    // M&A and P/E are individual terms, not prefixes for unrelated words.
    return (normalized.match(/\b[a-z]{1,2}[&/][a-z]{1,2}\b|[\p{L}\p{N}\p{M}]+/gu) || []).join(' ');
  }

  // One insertion, deletion, substitution or adjacent transposition. Never
  // autocorrect short symbols and acronyms into unrelated financial terms.
  function near(a, b) {
    if (a.length < b.length) return near(b, a);
    let i = 0;
    while (i < b.length && a[i] === b[i]) i++;
    if (a.length !== b.length) return a.slice(i + 1) === b.slice(i);
    return a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }

  function createIndex(rows) {
    const collator = new Intl.Collator('en', {sensitivity:'base', numeric:true});
    const bySlug = new Map();
    for (const row of rows) if (!bySlug.has(row.slug)) bySlug.set(row.slug, row);
    const entries = [...bySlug.values()].sort((a, b) => collator.compare(a.title, b.title));
    const slugs = new Map(entries.map((row, i) => [row.slug, i]));
    const postings = new Map(), spelling = new Map();
    const names = entries.map((row, id) => {
      const title = fold(row.title);
      const aliases = (row.aliases || []).map(fold);
      // Store a document once per token, in its highest-ranked field.
      const seen = new Set();
      const fields = [title, aliases.join(' '), fold(row.definition), fold(row.body)];
      fields.forEach((text, field) => {
        for (const word of text.split(' ')) {
          if (!word || seen.has(word)) continue;
          seen.add(word);
          if (!postings.has(word)) postings.set(word, [[], [], [], []]);
          postings.get(word)[field].push(id);
          if (field < 2 && word.length >= 3 && word.length <= 33) {
            if (!spelling.has(word.length)) spelling.set(word.length, new Set());
            spelling.get(word.length).add(word);
          }
        }
      });
      return [title, ...aliases];
    });
    const vocabulary = [...postings.keys()].sort();

    function matches(term) {
      // Binary search puts all completions in a contiguous vocabulary range.
      let low = 0, high = vocabulary.length;
      while (low < high) {
        const mid = (low + high) >>> 1;
        if (vocabulary[mid] < term) low = mid + 1;
        else high = mid;
      }
      const result = new Map();
      let named = false;
      function add(ids, score) {
        for (const id of ids) if ((result.get(id) || 0) < score) result.set(id, score);
      }
      for (let i = low; i < vocabulary.length && vocabulary[i].startsWith(term); i++) {
        const word = vocabulary[i];
        const [titles, aliases, definitions, bodies] = postings.get(word);
        const exact = word === term;
        add(titles, exact ? 16 : 14);
        add(aliases, exact ? 13 : 11);
        if (titles.length || aliases.length) named = true;
        if (exact || term.length >= 3) {
          add(definitions, exact ? 5 : 4);
          add(bodies, exact ? 3 : 2);
        }
      }
      if (!named && term.length >= 4 && term.length <= 32) {
        for (let length = term.length - 1; length <= term.length + 1; length++) {
          for (const word of spelling.get(length) || []) {
            if (!near(term, word)) continue;
            const [titles, aliases] = postings.get(word);
            add(titles, 9);
            add(aliases, 8);
          }
        }
      }
      return result;
    }

    return function search(query, {category = '', kind = '', level = '', language = '', limit = 50} = {}) {
      const allowed = row => (!category || row.categories.includes(category)) &&
        (!kind || row.kind === kind) && (!level || row.level === level) && (!language || (row.language || 'en') === language);
      if (!(limit > 0)) return [];
      const raw = String(query || '').trim().slice(0, 240);
      if (!raw) return entries.filter(allowed).slice(0, limit);
      // Remove a question frame only at word boundaries. Preserve names
      // such as Bank of England and short initialisms such as P/E.
      let phrase = fold(raw)
        .replace(/^(?:what is|what are|whats|what does|how does|explain|define|meaning of|definition of|show me|find me|how (?:can|do) i) (?:an? |the )?/, '')
        .replace(/ (?:stand for|mean|work|in simple terms|in plain english)$/, '');
      const calculation = /^(?:calculate|calculator for|compute) | calculator$/.test(phrase);
      if (calculation) phrase = phrase.replace(/^(?:calculate|calculator for|compute) | calculator$/g,'') || 'calculator';
      const intent = !kind && calculation && entries.some(r=>r.kind==='tool');
      if (!phrase) return [];
      // Require all distinct words. Keep the shared index immutable.
      let scores;
      for (const word of new Set(phrase.split(' '))) {
        const found = matches(word);
        if (!scores) scores = found;
        else for (const [id, score] of scores) {
          if (!found.has(id)) scores.delete(id);
          else scores.set(id, score + found.get(id));
        }
        if (!scores.size) return [];
      }
      const results = [];
      const neighbors = new Set();
      for (const [id, score] of scores) {
        const exact = names[id].indexOf(phrase);
        // Keep an exact place name in a longer query ("UK finance") ahead of
        // unrelated name prefixes. Exact concept and acronym matches still win.
        const place = entries[id].source === 'Country finance atlas' &&
          names[id].some(n=>phrase.startsWith(n+' ') || phrase.endsWith(' '+n));
        const prefix = names[id].some(n => n.startsWith(phrase));
        const type = entries[id].kind;
        const supporting = type && !['term','book','country','institution'].includes(type);
        const tier = (exact === 0 ? 3 : exact > 0 ? 2 : prefix || place ? 1 : 0)
          + (intent && type === 'tool' ? 5 : supporting ? -1.25 : 0);
        if (exact !== -1) {
          for (const slug of entries[id].related || []) if (slugs.has(slug)) neighbors.add(slugs.get(slug));
        }
        // When an abbreviation has many senses, show the in-depth articles
        // ahead of equal-scoring short definitions.
        const article = exact !== -1 && entries[id].source === 'FYNX Wiki';
        const book = exact === 0 && entries[id].source === 'Finance library';
        if (allowed(entries[id])) results.push({id, tier, score: score + (article ? 2 : book ? 1 : 0)});
      }
      for (const id of neighbors) {
        if (!scores.has(id) && allowed(entries[id])) results.push({id, tier:-1, score:0});
      }
      results.sort((a, b) => b.tier - a.tier || b.score - a.score || a.id - b.id);
      return results.slice(0, limit).map(({id}) => entries[id]);
    };
  }

  const api = {createIndex};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.WikiSearch = api;
})();
