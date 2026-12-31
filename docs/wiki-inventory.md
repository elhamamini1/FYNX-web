# Existing reference inventory

Run `node scripts/wiki-inventory.cjs` to regenerate this summary and `node scripts/wiki-inventory.cjs --check` to detect drift. Use `node scripts/wiki-inventory.cjs --json` for every source title, slug, definition, alias, Map placement, relation, tool, path, anchor and duplicate mapping. This is a build-time inventory of English source material. It is independent of publication decisions in the Wiki review logs.

## Coverage

The two Finance Map trees have 855 named placements leading to 691 explanation pages. The existing loader already shares 164 repeat placements. Across all reference pages there are **821 source records and 800 distinct browse entries**. The registry retains 21 overlapping records as secondary links across 20 entries. No pages or routes are retired.

| Source | Records | New entries | Secondary links |
| --- | ---: | ---: | ---: |
| Finance Map | 691 | 691 | 0 |
| Trading Glossary | 58 | 46 | 12 |
| Bonds Glossary | 8 | 8 | 0 |
| Crypto Glossary | 8 | 7 | 1 |
| Economy Glossary | 8 | 8 | 0 |
| Forex Glossary | 8 | 4 | 4 |
| Funds Glossary | 8 | 7 | 1 |
| Futures Glossary | 8 | 8 | 0 |
| Indices Glossary | 8 | 8 | 0 |
| Options Glossary | 8 | 8 | 0 |
| Stocks Glossary | 8 | 5 | 3 |

The Map has 691 tool or product associations. The glossary cards add 6 example links. Together these use 179 distinct destinations including query strings and fragments. All 797 source and supporting paths are in the clean URL manifest. This checks path registration only. Tools may resolve tab fragments in JavaScript, require a plan or rely on live providers. Verify each action in a browser before recommending it in an article.

## Consolidation decisions

The Map keeps its existing slug and detailed explanation. Trading cards retain their search query and alphabet section. Market glossaries retain their term anchors. New slug collisions fail the build pending a decision in `lib/wiki/catalog.cjs`. A shared word alone is insufficient evidence to combine entries. Bond yield spread and bid–ask spread have different definitions, as do overnight FX financing and swap contracts. Current account and margin searches can have multiple meanings.

| Primary slug | Primary source | Other appearances |
| --- | --- | --- |
| leverage | Finance Map | Trading Glossary |
| hedging | Finance Map | Trading Glossary |
| fundamental-analysis | Finance Map | Trading Glossary |
| technical-analysis | Finance Map | Trading Glossary |
| trading-volume | Finance Map | Trading Glossary |
| technical-indicators | Finance Map | Trading Glossary |
| rebalancing | Finance Map | Funds Glossary |
| drawdown | Finance Map | Trading Glossary, Stocks Glossary |
| scalping | Finance Map | Trading Glossary |
| swing-trading | Finance Map | Trading Glossary |
| position-sizing | Finance Map | Trading Glossary |
| futures | Finance Map | Trading Glossary |
| options | Finance Map | Trading Glossary |
| atr | Trading Glossary | Stocks Glossary |
| correlation | Trading Glossary | Forex Glossary |
| gap | Trading Glossary | Stocks Glossary |
| lot-size | Trading Glossary | Forex Glossary |
| pip | Trading Glossary | Forex Glossary |
| slippage | Trading Glossary | Crypto Glossary |
| spread | Trading Glossary | Forex Glossary |

## Existing quality and gaps

- The Map reader enforces a definition, mechanics, rationale, example and caution for every topic. All records have a tree placement. Its source format lacks claim citations and individual review records. The renderer uses a shared date. Do not infer a review date for a Wiki article from it.
- The Trading Glossary finder reads only cards inside alphabet groups. The empty flashcard shell is excluded. The Learn glossaries supply concise terms and definitions. These formats do not establish primary-source support. Check scope and wording before adaptation, particularly the Trading Glossary description of earnings as a reporting period and MOIC as realized proceeds only.
- The separate Assistant and Home lookup file has 137 rows at `assets/data/forex_glossary.json`. It provides no standalone term routes and is excluded from browse counts. The `i18n/glossary.json` file contains 5 translation checks, not translated articles. These sources provide no reviewed localized Wiki equivalents.
- Existing tooltips are built from a deliberately filtered subset. Continue using their own exclusions for ambiguous everyday words. The Wiki directory uses the full source records.

## Expansion backlog

Each row is a proposed research assignment awaiting source review. Counts refer to primary browse classifications before any Wiki enrichment. P1 prioritizes subjects with common calculation or jurisdiction errors. P2 broadens coverage. Reconcile each proposal with existing slugs and current article decisions before starting a draft.

| Category | Entries | Priority | Assignment | Evidence needed |
| --- | ---: | --- | --- | --- |
| accounting | 12 | P1 | Revenue recognition and deferred revenue | IFRS 15 and ASC 606, separately scoped |
| banking | 69 | P2 | Deposit insurance limits and exclusions | Local deposit insurers and effective dates |
| business | 12 | P2 | Customer acquisition cost and payback | Issuer reconciliations and unit economics |
| corporate | 54 | P1 | Share dilution and employee stock compensation | SEC filings and issuer award terms |
| economics | 35 | P1 | Real versus nominal GDP | BEA national accounts methodology |
| fintech | 25 | P2 | Stablecoin reserves and redemption | Issuer disclosures and local regulators |
| insurance | 24 | P2 | Loss reserves and claim development | NAIC statutory accounting guidance |
| investing | 73 | P2 | Time-weighted portfolio return | GIPS calculation methodology |
| markets | 211 | P1 | Yield to maturity and reinvestment assumptions | FINRA and US Treasury examples |
| mathematics | 20 | P2 | Geometric versus arithmetic return | Peer-reviewed statistics and worked calculations |
| personal | 42 | P1 | APR versus effective borrowing cost | CFPB Regulation Z, jurisdiction and date |
| private | 12 | P1 | Carried interest waterfalls and clawbacks | ILPA principles and specimen agreements |
| public | 71 | P2 | Primary balance and interest expense | IMF Government Finance Statistics Manual |
| real-estate | 9 | P2 | Net operating income and cap rates | Public REIT filings and valuation standards |
| risk | 103 | P1 | Beneficial ownership checks | FATF recommendations and current local rules |
| specialized | 28 | P2 | Sustainability disclosure materiality | ISSB standards and adoption status |
