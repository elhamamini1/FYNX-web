# FYNX Wiki front page and dictionary · 31 December 2026

## What was added
- **Front page** (`lib/wiki/directory.cjs`, `lib/wiki/topics.cjs`, `assets/css/wiki-shelf.css`, `assets/js/wiki-home.js`): a turning featured book, a 26-book topic shelf, term and question of the day, comparisons, the seven volumes, tools and a suggestion box. Every book is a plain link without JavaScript. Motion stops for people who ask for reduced motion, and there is a Pause button.
- **Covers** (`assets/img/wiki/covers`): original drawings made for FYNX. 3D shapes are rendered in code and redrawn as engraved lines. No photographs, portraits or third-party art.
- **Dictionary** (`content/wiki-terms/*.txt`, `/wiki/term/<slug>`): 133 everyday words the Finance Map did not name, such as inflation, P/E ratio, EPS, 401(k) and recession. They use the Map's five-line form and are labeled as short references, not reviewed articles.
- **Comparisons** (`content/wiki-comparisons.cjs`, `/wiki/compare`): 47 pairs, each with a table and a way to remember. Indexed by search engines. Comparisons generated from unsigned drafts stay excluded.
- **Formulas** (`assets/js/wiki-formulas.js`, `/wiki/formulas`): 40 formulas. The build prints each example with the same functions the page uses, and tests match them to the worked examples in the entries.
- **Practice** (`assets/js/wiki-practice.js`, `/wiki/practice`): five questions a day built from published definitions, plus flashcards. Answers are not stored or sent.
- Finance Map pages gain a "Compare and calculate" section where a comparison or formula exists.

## What was left out on purpose
- "Most read", "trending" and live edit counts, because no such data is published.
- "Fact-checked" labels, reviewer names and bylines. They need real people and signatures (see `wiki-editorial.md`).
- An email newsletter, which needs a mail service and recorded consent.
- Broker and product star ratings, which need independent testing.

## Checks
`npm run test:wiki`, `node scripts/test-wiki-release.cjs`, `node scripts/test-wiki-shelf-browser.cjs` (set `WIKI_AXE=1` with axe-core installed for the accessibility scan).
