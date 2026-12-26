# FYNX Data licensing register

The register lives in code: `backend/data/sources.cjs`. Tests fail if a display, restricted, review or private source is given an external channel, or if a restricted source has no replacement plan. The public view is data.fynxfinanceworld.com/sources.

This register is an engineering control. It is not legal advice. Before FYNX sells data commercially, have counsel review the open questions below.

## Rules enforced in software

1. Unknown sources and unknown channels are denied (`license.decide`).
2. Developer API data routes must map to a source cleared for `api`, or the request is refused with 403.
3. Every external data response carries a `license` block with the source, class, attribution and terms.
4. FRED is checked per series. Copyrighted series (VIXCLS, UMCSENT) are never external. Public-domain series are taken from the agency that publishes them.
5. A dataset is external only if every one of its sources is cleared for that channel.

## Verified terms (checked Dec 17, 2026)

| Source | Finding |
|---|---|
| SEC EDGAR | Public; fair access is limited to 10 requests/second with a declared User-Agent |
| ECB | Free reuse, commercial or not, if the source is quoted and the statistics are not modified |
| BIS | Unrestricted if BIS is cited, use is not misleading, and the data adds no extra charge in a commercial product |
| FRED | Personal and non-commercial use; third-party series need the owner's permission for commercial redistribution |
| NY Fed | Reference rates may be republished with the required notice |
| GDELT | Unrestricted, including commercial; redistribution allowed with a citation and link |
| CoinGecko Demo | Attribution required; no commercial license (paid plans add one; redistribution needs Enterprise) |
| Bitview (checked Dec 26, 2026) | Data under CC BY 4.0; commercial use allowed with credit, a license link and a note of changes |
| Hyperliquid (checked Dec 26, 2026) | Public API with rate limits; terms do not address commercial display. Website only until reviewed |
| DefiLlama (checked Dec 26, 2026) | Not used. Terms allow personal, non-commercial use only |
| alternative.me | Commercial use allowed with attribution next to the data |
| ExchangeRate-API open | Commercial conversion use with attribution; no redistribution |
| Twelve Data | Display with attribution; redistribution needs an Enterprise agreement or add-on |
| Coinbase | Market Data Terms restrict redistribution, display and derived works |
| Cboe | Proprietary; external redistribution prohibited without a data agreement |
| Yahoo | API terms bar earning income from the APIs without written permission |

## Open questions (owner or counsel)

1. **BIS pricing:** BIS data may appear in a paid product only if it adds no charge. Should BIS routes be free and unmetered, or stay internal?
2. **Bank of England, GDACS, Dukascopy:** confirm reuse terms with each provider.
3. **Website use of restricted sources** (Yahoo, Nasdaq.com, ForexFactory, CoinGecko Demo, Coinbase, Cboe, UMich, Google News): the website keeps them unchanged on your instruction. Phase 3 replaces the ones with free official alternatives. The rest need a paid license or removal; your decision.
4. **open.er-api.com in iOS:** it requires a visible "Rates By Exchange Rate API" credit where its rates are shown. The app is not changed in this phase; the fallback is now used only when FYNX Data is unreachable.
5. **alternative.me via the API:** commercial display is allowed; redistribution through an API is not addressed. Ask them before enabling.
