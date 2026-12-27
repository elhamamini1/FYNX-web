# Competitor gap review — December 26, 2026

Scope: public navigation and accessible functionality; compare screenshots and public home/menu pages with FYNX main's 1,467-URL sitemap and the current public section registry. This is not an audit of private paid accounts or every deep page. No competitor branding, editorial content or proprietary games are copied.

| Platform | Existing FYNX equivalents (retain) | Added in this PR | Remaining investigation / dependencies |
| --- | --- | --- | --- |
| Morning Brew | News, topics, podcasts, video, events, newsletters, crossword, sudoku, trivia | Word search and finance cipher using original seeded content | Original mini crossword size, jigsaw, current-news quiz with verified reporting, referral program and actual email newsletter delivery |
| The Business Times | Regional/country pages, company and market news, technology, property, REITs, editions, podcasts, business review | Southeast Asia business newsroom with existing country links | Regional edition switching, country-specific datasets, group subscriptions and awards workflow |
| Kiplinger | Retirement, 401(k)/IRA, estate planner, Social Security calculator, tax center, investing, mutual funds, ETFs, bonds, saving, insurance, credit cards, quizzes | Medicare policy and costs newsroom | Verify exact annuity tool depth, state-tax/filing paths, verified coupon inventory and publication-specific newsletter delivery; don't duplicate existing tax/retirement tools |
| The Economic Times | Market data, daily edition, FYNX Pro, alerts, learning paths, AI, politics, small business, mutual funds, watchlists, video | Inflation and prices newsroom, corporate finance/CFO newsroom | Diaspora finance coverage, India-specific market and mutual-fund data entitlements, actual masterclass enrollment and awards workflow |
| Investor's Business Daily | Market research, stock lists, screeners, technical ratings, stock ideas, options, market breadth, market watchlist, video and learning | No duplicate product added | Compare proprietary-style market exposure controls and swing research workflow against existing Terminal functions; implement original scoring only using supported data |
| The Daily Upside | Finance, private equity, industries, semiconductors, social media, financial advisors, ETFs, income investing | CFO newsroom, inflation newsroom | Determine whether dedicated advisor/ETF/CFO newsletter subscriptions and delivery are already implemented |
| Real Vision | Market dashboard, heatmaps, research, trade ideas, AI assistant, watchlists, saved articles and subscription plans | No duplicate product added | Verify authenticated community, published user thesis tracking, moderation, evidence-based performance ranking and safe private data handling before implementing |
| American Banker | Banking indicators, bank comparison, fintech, financial advisors, mortgage rates, cyber, research and events | Credit unions, bank regulation and risk, payments, mortgage origination, mortgage servicing, financial fraud | Separate commercial/community bank desk scope, securitization coverage, qualified webinars, award nomination workflows and licensed banking research sources |

## Implementation

- New editorial routes are generated through the shared public newsroom builder and included in the source sitemap; each has a heading, description, precise topic relevance, three reading checks, four terms, three official sources and three existing FYNX tool links.
- The existing dated source index, edition selection, reader and fallback UI are reused. No invented headlines, prices, user performance or licensed source excerpts. Archived snapshots can have no qualifying headlines; the next collector refresh may populate them.
- Two new puzzle tabs use original finance vocabulary, deterministic daily seeds, keyboard-operable controls and browser-local scores. They are not replicas of competitor game assets.
- The new section registry contains 598 unique menu link destinations.
- Targeted tests passed locally using the fetched source. The complete CI, localized build, visual QA and deployed live feeds require verification before release.

## Public comparison sources

- https://www.morningbrew.com/
- https://www.businesstimes.com.sg/
- https://www.kiplinger.com/
- https://economictimes.indiatimes.com/
- https://www.investors.com/
- https://www.thedailyupside.com/
- https://www.realvision.com/
- https://www.americanbanker.com/
