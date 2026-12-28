'use strict';
/* Reference material for the topic sections in assets/js/public-sections.js (built by scripts/build-sections.cjs).
 * Everything here is original FYNX writing and does not go out of date with the news: no prices, thresholds or rankings.
 * Changing figures come from the data panels (assets/js/desk-modules.js), which show their source and date.
 * slug: {deck, points: [[title, text] x3], terms: [[term, meaning] x4], sources: [[name, what it holds, url]], tools: [[title, detail, path]]} */
const S = {
  sec: ['SEC EDGAR', 'Company filings, ownership reports and proxy statements.', 'https://www.sec.gov/search-filings'],
  bls: ['Bureau of Labor Statistics', 'US jobs, pay, prices and productivity.', 'https://www.bls.gov/'],
  census: ['US Census Bureau', 'Retail sales, business formation, trade and construction.', 'https://www.census.gov/economic-indicators/'],
  fed: ['Federal Reserve', 'Household wealth, bank lending, consumer credit and industrial output.', 'https://www.federalreserve.gov/data.htm'],
  ftc: ['Federal Trade Commission', 'Competition cases, consumer protection and business guidance.', 'https://www.ftc.gov/news-events'],
  sba: ['Small Business Administration', 'Loan programs, counseling and size standards.', 'https://www.sba.gov/'],
  doj: ['Department of Justice', 'Antitrust, fraud and enforcement announcements.', 'https://www.justice.gov/news'],
  cisa: ['CISA', 'Alerts, known exploited vulnerabilities and security guidance.', 'https://www.cisa.gov/news-events/cybersecurity-advisories'],
  bea: ['Bureau of Economic Analysis', 'GDP, investment, spending and income by industry.', 'https://www.bea.gov/data'],
  finra: ['FINRA BrokerCheck', 'Registration and disciplinary records of brokers and firms.', 'https://brokercheck.finra.org/'],
  adviser: ['SEC adviser search', 'Form ADV: fees, conflicts and disciplinary history of advisers.', 'https://adviserinfo.sec.gov/'],
  aid: ['Federal Student Aid', 'Loans, repayment plans, forgiveness and the FAFSA.', 'https://studentaid.gov/']
};
const T = {
  financials: ['Company financials', 'Reported revenue, profit and cash flow from SEC filings.', '/tools/company-financials'],
  screener: ['Company screener', 'Compare the financials of the companies you select.', '/tools/company-screener'],
  symbol: ['Symbol news search', 'Follow one company into related reporting.', '/tools/symbol-news'],
  filings: ['SEC filings', 'Open the original documents behind a headline.', '/markets/filings'],
  insiders: ['Insider trades', 'Purchases and sales reported by executives and directors.', '/insiders'],
  earnings: ['Earnings calendar', 'Upcoming and recent company results.', '/earnings'],
  rankings: ['Company rankings', 'Listed companies ordered by size and reported results.', '/markets/rankings'],
  networth: ['Net worth tracker', 'List what you own and owe in one place.', '/personal-finance/net-worth'],
  budget: ['Business budget', 'Plan revenue, costs and cash month by month.', '/corporate-finance/business-budget'],
  captable: ['Startup cap table', 'See how each funding round changes ownership.', '/corporate-finance/startup-funding'],
  raise: ['Raising capital', 'Compare the cost of debt and equity.', '/corporate-finance/raising-capital'],
  valuation: ['Company valuation', 'Build a discounted cash flow estimate.', '/corporate-finance/company-valuation'],
  risk: ['Risk register', 'Score business risks and record who owns them.', '/corporate-finance/risk-and-governance'],
  capital: ['Working capital', 'Measure stock, receivables and payables in days.', '/corporate-finance/working-capital'],
  industry: ['Industry analysis', 'Assess rivals, suppliers, buyers and concentration.', '/tools/industry-analysis'],
  income: ['Income and spending', 'Track pay, side income and monthly costs.', '/personal-finance/income-and-expenses'],
  loan: ['Loan calculator', 'Payments, total interest and an amortization table.', '/personal-finance/loan-calculator'],
  data: ['Economic data explorer', 'Chart the official series behind the story.', '/markets/economic-data'],
  commodity: ['Commodity prices', 'Energy, metals and farm prices over time.', '/financial-system/commodity-prices'],
  world: ['World Monitor', 'Ships, ports, hazards and events on one map.', '/world'],
  savings: ['Savings goals', 'Turn a target and a date into a monthly amount.', '/personal-finance/savings-goals']
};
module.exports = {
  ...require('./topic-sections-equities.cjs')(S, T),
  "asean-business": {
    "deck": "Follow trade, investment and economic developments across Southeast Asia.",
    "points": [
      [
        "Compare country exposure",
        "A regional headline may affect only one country or trading partner."
      ],
      [
        "Use comparable measures",
        "Compare growth rates using the same period and currency basis."
      ],
      [
        "Read the underlying release",
        "Check the issuer and publication date before acting."
      ]
    ],
    "terms": [
      [
        "ASEAN",
        "Association of Southeast Asian Nations."
      ],
      [
        "FDI",
        "Investment in business assets in another economy."
      ],
      [
        "Trade balance",
        "Exports less imports."
      ],
      [
        "Exchange rate",
        "Price of one currency in another."
      ]
    ],
    "sources": [
      [
        "ASEAN",
        "Regional economic and policy information.",
        "https://asean.org/"
      ],
      [
        "World Bank Data",
        "Country-level economic indicators.",
        "https://data.worldbank.org/"
      ],
      [
        "Asian Development Bank",
        "Regional development and economic research.",
        "https://www.adb.org/"
      ]
    ],
    "tools": [
      [
        "Singapore",
        "Read country coverage.",
        "/news/country-singapore"
      ],
      [
        "Vietnam",
        "Read country coverage.",
        "/news/country-vietnam"
      ],
      [
        "Country news",
        "Browse all available country desks.",
        "/news/country-news"
      ]
    ]
  },
  "credit-unions": {
    "deck": "Track cooperative lenders, member services, credit union regulation and consolidation.",
    "points": [
      [
        "Ownership matters",
        "Credit unions are member-owned cooperatives; membership criteria vary."
      ],
      [
        "Separate rates from fees",
        "Compare total borrowing costs and deposit terms rather than headline rates alone."
      ],
      [
        "Check the institution",
        "Look up charter, insurance and financial disclosures with the relevant regulator."
      ]
    ],
    "terms": [
      [
        "Member share",
        "A member’s ownership interest in a credit union."
      ],
      [
        "Net worth ratio",
        "Capital relative to total assets."
      ],
      [
        "Delinquency",
        "A loan payment that is past due."
      ],
      [
        "Share insurance",
        "Protection for qualifying deposits, subject to applicable limits."
      ]
    ],
    "sources": [
      [
        "NCUA",
        "Credit union research and supervision.",
        "https://ncua.gov/"
      ],
      [
        "CFPB",
        "Consumer financial education and protection.",
        "https://www.consumerfinance.gov/"
      ],
      [
        "Federal Reserve",
        "Financial sector data.",
        "https://www.federalreserve.gov/data.htm"
      ]
    ],
    "tools": [
      [
        "Bank comparison",
        "Compare banking institutions.",
        "/financial-system/bank-comparison"
      ],
      [
        "Loan calculator",
        "Estimate repayment costs.",
        "/personal-finance/loan-calculator"
      ],
      [
        "Banking indicators",
        "Explore financial-sector measures.",
        "/financial-system/banking-indicators"
      ]
    ]
  },
  "bank-regulation": {
    "deck": "Follow prudential oversight, capital requirements, risk management and bank supervision.",
    "points": [
      [
        "Distinguish drafts from rules",
        "A proposal is not yet a binding requirement."
      ],
      [
        "Watch the reporting scope",
        "Capital measures differ across jurisdictions and institution types."
      ],
      [
        "Read the official decision",
        "Use the regulator’s original publication for requirements and dates."
      ]
    ],
    "terms": [
      [
        "Capital buffer",
        "Capital above a regulatory minimum."
      ],
      [
        "Risk-weighted assets",
        "Assets adjusted for regulatory risk weights."
      ],
      [
        "Liquidity coverage",
        "A measure of short-term liquidity resilience."
      ],
      [
        "Stress test",
        "A model of performance under adverse scenarios."
      ]
    ],
    "sources": [
      [
        "Federal Reserve supervision",
        "US bank supervision information.",
        "https://www.federalreserve.gov/supervisionreg.htm"
      ],
      [
        "FDIC",
        "Banking supervision and research.",
        "https://www.fdic.gov/"
      ],
      [
        "OCC",
        "National bank supervision.",
        "https://www.occ.gov/"
      ]
    ],
    "tools": [
      [
        "Banking indicators",
        "Explore system-level measures.",
        "/financial-system/banking-indicators"
      ],
      [
        "Risk register",
        "Record and score business risks.",
        "/corporate-finance/risk-and-governance"
      ],
      [
        "Bank comparison",
        "Compare reported banking indicators.",
        "/financial-system/bank-comparison"
      ]
    ]
  },
  "payments-industry": {
    "deck": "Follow payment infrastructure, processing, settlement and cross-border money movement.",
    "points": [
      [
        "Distinguish authorization and settlement",
        "An approved transaction is not necessarily settled."
      ],
      [
        "Measure the full cost",
        "Compare exchange-rate markup, fees and settlement time."
      ],
      [
        "Check provider disclosures",
        "Availability and terms depend on the payment provider and jurisdiction."
      ]
    ],
    "terms": [
      [
        "Settlement",
        "Final exchange of funds."
      ],
      [
        "Acquirer",
        "Institution processing merchant card payments."
      ],
      [
        "Interchange",
        "A fee paid between parties in card processing."
      ],
      [
        "Payment rail",
        "Infrastructure used to move funds."
      ]
    ],
    "sources": [
      [
        "BIS payments",
        "International payment and settlement research.",
        "https://www.bis.org/cpmi/"
      ],
      [
        "Federal Reserve payments",
        "US payment system information.",
        "https://www.federalreserve.gov/paymentsystems.htm"
      ],
      [
        "CFPB",
        "Consumer payment information.",
        "https://www.consumerfinance.gov/"
      ]
    ],
    "tools": [
      [
        "Transfer cost",
        "Compare money transfer costs.",
        "/tools/money-transfer-cost"
      ],
      [
        "Financial system",
        "Explore the financial infrastructure.",
        "/financial-system"
      ],
      [
        "Currency converter",
        "Compare exchange-rate scenarios.",
        "/tools/currency"
      ]
    ]
  },
  "mortgage-origination": {
    "deck": "Follow home-loan applications, underwriting, lending volumes and mortgage origination.",
    "points": [
      [
        "Compare like loans",
        "Rates depend on loan term, loan type, borrower profile and fees."
      ],
      [
        "Separate applications from closings",
        "An application count is not completed lending."
      ],
      [
        "Review costs",
        "Compare annual percentage rates and upfront charges using written disclosures."
      ]
    ],
    "terms": [
      [
        "Origination",
        "Creating and closing a new loan."
      ],
      [
        "Underwriting",
        "Assessment of borrower and collateral risks."
      ],
      [
        "Loan-to-value",
        "Loan amount relative to collateral value."
      ],
      [
        "APR",
        "Annualized borrowing cost including applicable fees."
      ]
    ],
    "sources": [
      [
        "CFPB mortgage resources",
        "Consumer mortgage information.",
        "https://www.consumerfinance.gov/owning-a-home/"
      ],
      [
        "FHFA",
        "Housing finance data.",
        "https://www.fhfa.gov/"
      ],
      [
        "HUD",
        "Housing resources.",
        "https://www.hud.gov/"
      ]
    ],
    "tools": [
      [
        "Mortgage rates",
        "Read rate coverage.",
        "/news/mortgage-rates"
      ],
      [
        "Loan calculator",
        "Compare payments.",
        "/personal-finance/loan-calculator"
      ],
      [
        "Budget planner",
        "Estimate household monthly cash flow.",
        "/personal-finance/budgeting"
      ]
    ]
  },
  "mortgage-servicing": {
    "deck": "Follow loan servicing, payment administration, delinquency and servicing rights.",
    "points": [
      [
        "Identify the servicer",
        "The company collecting a payment can differ from the loan owner."
      ],
      [
        "Separate servicing changes from loan changes",
        "A transfer does not automatically alter the loan contract."
      ],
      [
        "Check official help",
        "Borrowers should review notices and speak to their servicer about available options."
      ]
    ],
    "terms": [
      [
        "Servicer",
        "Company that administers a loan."
      ],
      [
        "Escrow",
        "Funds held for specified obligations."
      ],
      [
        "Forbearance",
        "Temporary permitted change to payment obligations."
      ],
      [
        "Servicing rights",
        "Contractual rights to service loans."
      ]
    ],
    "sources": [
      [
        "CFPB mortgage resources",
        "Mortgage payment and servicing information.",
        "https://www.consumerfinance.gov/consumer-tools/mortgages/"
      ],
      [
        "HUD",
        "Housing counseling resources.",
        "https://www.hud.gov/"
      ],
      [
        "FHFA",
        "Housing finance data.",
        "https://www.fhfa.gov/"
      ]
    ],
    "tools": [
      [
        "Debt planner",
        "Model repayment scenarios.",
        "/personal-finance/debt-planner"
      ],
      [
        "Housing news",
        "Read property and lending context.",
        "/news/housing-market"
      ],
      [
        "Loan calculator",
        "Model payment scenarios.",
        "/personal-finance/loan-calculator"
      ]
    ]
  },
  "financial-fraud": {
    "deck": "Track financial scams, fraud prevention and consumer protection reporting.",
    "points": [
      [
        "Verify independently",
        "Contact a financial provider through its established official channel."
      ],
      [
        "Protect access",
        "Never share passwords or one-time security codes with an unsolicited caller."
      ],
      [
        "Act on suspicious activity",
        "Contact the provider promptly and follow official reporting instructions."
      ]
    ],
    "terms": [
      [
        "Account takeover",
        "Unauthorized control of another person’s account."
      ],
      [
        "Phishing",
        "Deceptive attempts to obtain sensitive information."
      ],
      [
        "Chargeback",
        "A payment dispute processed through a card system."
      ],
      [
        "Identity theft",
        "Unauthorized use of another person’s identity."
      ]
    ],
    "sources": [
      [
        "FTC ReportFraud",
        "Official fraud reporting.",
        "https://reportfraud.ftc.gov/"
      ],
      [
        "IdentityTheft.gov",
        "Recovery information.",
        "https://www.identitytheft.gov/"
      ],
      [
        "SEC Investor.gov",
        "Investor protection education.",
        "https://www.investor.gov/"
      ]
    ],
    "tools": [
      [
        "Fraud checkup",
        "Review your account security.",
        "/personal-finance/security-checkup"
      ],
      [
        "Cybersecurity",
        "Read security coverage.",
        "/news/cybersecurity"
      ],
      [
        "Credit score planner",
        "Review credit factors.",
        "/personal-finance/credit-score"
      ]
    ]
  },
  "cfo-briefing": {
    "deck": "Track corporate finance leadership, treasury, cash management and financial operations.",
    "points": [
      [
        "Look beyond profit",
        "Cash flow and working capital explain how operations are funded."
      ],
      [
        "Compare reporting periods",
        "Check whether movements are seasonal or structural."
      ],
      [
        "Read disclosures",
        "Review management commentary against official statements and filings."
      ]
    ],
    "terms": [
      [
        "Working capital",
        "Current assets less current liabilities."
      ],
      [
        "Treasury",
        "Management of an organization’s funds and financial risk."
      ],
      [
        "Free cash flow",
        "Cash remaining after relevant operating and investment outflows."
      ],
      [
        "Cash conversion cycle",
        "Time between funding inventory and collecting cash."
      ]
    ],
    "sources": [
      [
        "SEC EDGAR",
        "Public company filings.",
        "https://www.sec.gov/search-filings"
      ],
      [
        "BEA",
        "Corporate profit and economic accounts.",
        "https://www.bea.gov/"
      ],
      [
        "Federal Reserve",
        "Financial accounts.",
        "https://www.federalreserve.gov/data.htm"
      ]
    ],
    "tools": [
      [
        "Business budget",
        "Plan operating cash.",
        "/corporate-finance/business-budget"
      ],
      [
        "Working capital",
        "Model cash conversion.",
        "/corporate-finance/working-capital"
      ],
      [
        "Company valuation",
        "Estimate valuation scenarios.",
        "/corporate-finance/company-valuation"
      ]
    ]
  },
  "medicare": {
    "deck": "Follow Medicare enrollment, coverage policy, premiums and household cost developments.",
    "points": [
      [
        "Check enrollment information",
        "Eligibility and enrollment depend on individual circumstances and program rules."
      ],
      [
        "Compare total costs",
        "Premiums are only one part of possible out-of-pocket costs."
      ],
      [
        "Verify the plan year",
        "Benefits and costs may change; consult the official program."
      ]
    ],
    "terms": [
      [
        "Premium",
        "Recurring payment for coverage."
      ],
      [
        "Deductible",
        "Amount paid before certain coverage starts."
      ],
      [
        "Copayment",
        "Specified charge for a covered service."
      ],
      [
        "Enrollment period",
        "A period when qualifying coverage changes may be made."
      ]
    ],
    "sources": [
      [
        "Medicare",
        "Official US Medicare information.",
        "https://www.medicare.gov/"
      ],
      [
        "CMS",
        "Medicare program administration.",
        "https://www.cms.gov/"
      ],
      [
        "Social Security",
        "Medicare enrollment information.",
        "https://www.ssa.gov/"
      ]
    ],
    "tools": [
      [
        "Retirement accounts",
        "Plan your savings separately from insurance coverage.",
        "/personal-finance/retirement-accounts"
      ],
      [
        "Insurance manager",
        "Organize policies and costs.",
        "/personal-finance/insurance"
      ],
      [
        "Income and spending",
        "Organize monthly household costs.",
        "/personal-finance/income-and-expenses"
      ]
    ]
  },
  "inflation-prices": {
    "deck": "Follow consumer and producer prices, inflation releases and purchasing-power trends.",
    "points": [
      [
        "Distinguish price levels and growth",
        "Slower inflation does not mean prices have fallen."
      ],
      [
        "Check frequency",
        "Month-on-month and year-on-year readings measure different intervals."
      ],
      [
        "Compare the basket",
        "Headline and core measures exclude or include different categories."
      ]
    ],
    "terms": [
      [
        "CPI",
        "Consumer price index."
      ],
      [
        "PPI",
        "Producer price index."
      ],
      [
        "Core inflation",
        "Inflation excluding selected volatile components."
      ],
      [
        "Real return",
        "Return adjusted for changes in purchasing power."
      ]
    ],
    "sources": [
      [
        "BLS CPI",
        "Official US consumer price statistics.",
        "https://www.bls.gov/cpi/"
      ],
      [
        "BEA",
        "US economic accounts and price measures.",
        "https://www.bea.gov/data"
      ],
      [
        "Federal Reserve",
        "Monetary policy and economic data.",
        "https://www.federalreserve.gov/"
      ]
    ],
    "tools": [
      [
        "Economic data",
        "Explore released data.",
        "/markets/economic-data"
      ],
      [
        "Calendar",
        "See scheduled releases.",
        "/calendar"
      ],
      [
        "Money and rates",
        "Explore monetary indicators.",
        "/financial-system/money-and-rates"
      ]
    ]
  },
  'white-house': {
    deck: 'Executive orders, appointments, tariffs and the decisions that move markets. Follow what was announced and what has taken legal effect.',
    points: [['Separate the statement from the document', 'A remark, a post and a signed order carry different weight. Look for the published text before treating a policy as decided.'],
      ['Find the effective date', 'Orders and tariffs often start weeks after they are announced, and can be paused, amended or blocked by a court.'],
      ['See who must act next', 'Many directions tell an agency to write a rule, and spending needs Congress. The next step shows how certain the outcome is.']],
    terms: [['Executive order', 'A signed directive to federal agencies. It must rest on the Constitution or an existing law.'], ['Proclamation', 'A formal announcement, often used for tariffs and national observances.'],
      ['Veto', 'The president’s refusal to sign a bill. Congress can override it with two-thirds of both chambers.'], ['Continuing resolution', 'A short-term law that keeps the government funded when full budgets are not passed.']],
    sources: [['White House', 'Statements, orders and proclamations.', 'https://www.whitehouse.gov/news/'], ['Federal Register', 'The official text of orders, rules and notices.', 'https://www.federalregister.gov/'], ['Congress.gov', 'Bills, votes and the status of legislation.', 'https://www.congress.gov/']],
    tools: [['US debt and deficit', 'Federal receipts, spending and borrowing.', '/public-finance/us-government'], ['Economic calendar', 'Scheduled releases and policy events.', '/calendar'], T.data]
  },
  billionaires: {
    deck: 'The people behind the largest fortunes: how they were built, where the money is invested and how it changes hands.',
    points: [['A fortune is mostly shares', 'Most very large fortunes are stakes in one company. A daily gain or loss is usually a change in share price, not cash earned or spent.'],
      ['Ask how it was estimated', 'Public stakes can be checked in filings. Private companies, property and debt are estimated, so two lists can disagree by billions.'],
      ['Follow control as well as money', 'Special voting shares, trusts and family holding companies can keep control with someone who owns a small part of the business.']],
    terms: [['Net worth', 'Everything owned minus everything owed, at a stated date.'], ['Dual-class shares', 'Two kinds of stock with different voting power, often used by founders.'],
      ['Family office', 'A private firm that manages one family’s investments and affairs.'], ['Beneficial owner', 'The person who controls or profits from shares, even when another name holds them.']],
    sources: [S.sec, S.fed, ['World Inequality Database', 'Research series on wealth and income by country.', 'https://wid.world/']],
    tools: [T.insiders, T.rankings, T.networth]
  },
  'wealth-management': {
    deck: 'Advisers, private banks, family offices and estate planning. What the services cost, what they promise and how the industry is changing.',
    points: [['Know how the adviser is paid', 'A percentage of assets, a flat fee and commissions create different incentives. Ask for the total cost in money, not only in percent.'],
      ['Check the record first', 'Registration, fees and disciplinary history are public. Look up both the firm and the person before you sign.'],
      ['Plan the handover', 'Wills, beneficiary forms and trusts decide who receives assets. Account beneficiary forms usually override a will.']],
    terms: [['Fiduciary', 'Someone legally bound to act in the client’s interest.'], ['Assets under management', 'The total value a firm manages, and the base for many fees.'],
      ['Form ADV', 'The disclosure document US investment advisers file with regulators.'], ['Asset allocation', 'How a portfolio is divided among stocks, bonds, cash and other assets.']],
    sources: [S.adviser, S.finra, S.fed],
    tools: [['Cost of advice', 'See what a yearly fee takes over time.', '/personal-finance/advisor-costs'], ['Investment allocation', 'Compare your mix with a target.', '/personal-finance/investment-allocation'], ['Estate records', 'Organize documents, accounts and contacts.', '/personal-finance/estate-planner']]
  },
  'money-politics': {
    deck: 'Campaign finance, lobbying, donors and disclosure. Follow the money with the records that candidates, companies and lobbyists must file.',
    points: [['Check who received it', 'A donation to a candidate, a party and an independent group follow different rules and limits.'],
      ['Match the dates', 'Reports cover fixed periods and arrive later. A large total may include money raised months earlier.'],
      ['Money shows access, not proof', 'A donation followed by a decision is a reason to ask questions. It does not show on its own that one caused the other.']],
    terms: [['Super PAC', 'A group that can raise unlimited sums for independent spending but may not give to candidates.'], ['Lobbying disclosure', 'Quarterly US reports naming clients, issues and spending.'],
      ['Dark money', 'Political spending by groups that do not have to name their donors.'], ['Recusal', 'Stepping aside from a decision because of a personal interest.']],
    sources: [['Federal Election Commission', 'Contributions and spending in federal races.', 'https://www.fec.gov/data/'], ['Senate lobbying database', 'Registrations and quarterly lobbying reports.', 'https://lda.senate.gov/system/public/'], ['USAspending.gov', 'Federal contracts, grants and loans by recipient.', 'https://www.usaspending.gov/']],
    tools: [T.insiders, T.filings, ['Compare governments', 'Budgets, taxes and debt by country.', '/public-finance']]
  },
  'crypto-news': {
    deck: 'Bitcoin, stablecoins, tokens and regulation. Current reporting, with the custody, liquidity and legal details that decide the risk.',
    points: [['Say which risk you mean', 'A coin can fall in price, an exchange can fail and a wallet can be emptied. Each has a different protection.'],
      ['Compare the same hour', 'Crypto trades all day, every day. Percentage moves depend on the start time, so check the period before comparing sources.'],
      ['Read what backs a stablecoin', 'Look at the reserve report, who holds the assets and who has the right to redeem at face value.']],
    terms: [['Stablecoin', 'A token designed to hold a steady value, usually one dollar.'], ['Self-custody', 'Holding your own keys. Nobody can restore them if they are lost.'],
      ['Gas fee', 'The payment for processing a transaction on a blockchain.'], ['Spot ETF', 'A listed fund that holds the asset itself, not futures contracts.']],
    sources: [['SEC crypto resources', 'Statements, rules and enforcement actions.', 'https://www.sec.gov/newsroom'], ['CFTC digital assets', 'Derivatives oversight and customer advisories.', 'https://www.cftc.gov/digitalassets/index.htm'], ['European Securities and Markets Authority', 'EU rules for crypto-asset markets.', 'https://www.esma.europa.eu/']],
    tools: [['Crypto markets', 'Prices, volume and market size.', '/markets/crypto'], ['Crypto calculator', 'Work out position size, profit and fees.', '/tools/crypto'], ['Crypto yield calculator', 'Compare staking, lending and pool returns.', '/tools/defi-calculator']]
  },
  etfs: {
    deck: 'Exchange-traded funds, mutual funds and index investing. Launches, flows and fees, and what each fund really holds.',
    points: [['Read the holdings, not the name', 'Two funds with similar names can own very different companies. The holdings file shows how concentrated a fund is.'],
      ['Add up every cost', 'The expense ratio is charged each year. Trading spreads, taxes and tracking difference also lower your return.'],
      ['Be careful with leveraged funds', 'Funds that multiply a daily move reset each day. Over longer periods the result can differ widely from the multiple.']],
    terms: [['Expense ratio', 'The yearly cost of running a fund, as a share of its assets.'], ['Tracking difference', 'The gap between a fund’s return and its index.'],
      ['Net asset value', 'The value of a fund’s holdings per share.'], ['Fund flows', 'Money moving into or out of a fund, separate from price changes.']],
    sources: [S.sec, ['FINRA Fund Analyzer', 'Compare fund costs and share classes.', 'https://tools.finra.org/fund_analyzer/'], ['Investor.gov', 'SEC guides to funds and fees.', 'https://www.investor.gov/']],
    tools: [['Compare funds', 'Costs, growth and overlap side by side.', '/tools/fund-comparison'], ['Performance and risk', 'Return, volatility and drawdown.', '/tools/performance-analytics'], ['Compare investments', 'Chart several assets on one scale.', '/markets/compare']]
  },
  fintech: {
    deck: 'Payments, digital banks, lending apps and financial infrastructure. Who holds the money, who carries the risk and how the companies earn.',
    points: [['Find the bank behind the app', 'Many apps are not banks. Deposit insurance depends on the partner bank and how accurately it records each customer.'],
      ['Look for the revenue', 'Card fees, interest, subscriptions and selling order flow are different businesses, even when the apps look alike.'],
      ['Watch losses with growth', 'Fast loan growth hides bad debts for a while. Compare new lending with later missed payments.']],
    terms: [['Interchange', 'The fee a merchant’s bank pays the card issuer on each purchase.'], ['Buy now, pay later', 'Short installment loans offered at checkout.'],
      ['Banking as a service', 'A licensed bank providing accounts through another company’s app.'], ['Open banking', 'Sharing account data with other services when the customer agrees.']],
    sources: [['Consumer Financial Protection Bureau', 'Rules, complaints and consumer credit research.', 'https://www.consumerfinance.gov/'], ['FDIC BankFind', 'Confirm that a bank is insured.', 'https://banks.data.fdic.gov/bankfind-suite/'], ['Bank for International Settlements', 'Payment statistics and research.', 'https://www.bis.org/']],
    tools: [['Compare banks', 'Size, safety and profit of every insured US bank.', '/financial-system/bank-comparison'], ['Money transfer cost', 'See the fee and the exchange rate margin.', '/tools/money-transfer-cost'], T.financials]
  },
  'private-equity': {
    deck: 'Buyouts, private credit and hedge funds. The deals, the borrowed money behind them and how investors are paid.',
    points: [['Find the debt', 'A buyout usually places new debt on the company that is bought. Interest cover shows how much room is left if sales fall.'],
      ['Question reported values', 'Private assets are valued by their managers, less often than public markets move. Smooth returns can hide real swings.'],
      ['Count cash returned', 'A high internal rate of return can come from early sales or credit lines. Distributions show what investors have received.']],
    terms: [['Leveraged buyout', 'Buying a company mostly with borrowed money.'], ['Dry powder', 'Money investors have promised that is not yet invested.'],
      ['Carried interest', 'The manager’s share of profit, usually above a set return.'], ['Prime broker', 'A bank that lends to, and holds assets for, hedge funds.']],
    sources: [['SEC private fund statistics', 'Totals from the reports private funds file.', 'https://www.sec.gov/data-research'], ['Office of Financial Research', 'Hedge fund leverage and exposure.', 'https://www.financialresearch.gov/hedge-fund-monitor/'], S.adviser],
    tools: [['Hedge funds and private credit', 'Size and borrowing over time.', '/financial-system/hedge-funds-and-private-credit'], ['Private fund returns', 'IRR, multiple and distributions.', '/tools/private-fund-returns'], ['Mergers and buyouts', 'Model price, debt and return.', '/corporate-finance/mergers-and-lbo']]
  },
  leadership: {
    deck: 'How organizations are run: decisions, culture, succession and the lessons people take from them.',
    points: [['Look for the result', 'Advice is easy to publish. Check staff turnover, customer results or cash flow before copying a method.'],
      ['Mind the survivors', 'Stories follow the companies that lasted. Others used the same approach and failed, and are rarely interviewed.'],
      ['Notice the size and stage', 'A practice that suits forty people can fail at four thousand. Compare organizations of a similar size.']],
    terms: [['Succession plan', 'A prepared answer to who takes over, and when.'], ['Span of control', 'The number of people who report directly to one manager.'],
      ['OKRs', 'Objectives and key results: a goal paired with measures of progress.'], ['Psychological safety', 'A shared belief that people can raise problems without being punished.']],
    sources: [S.bls, ['National Bureau of Economic Research', 'Working papers on management and productivity.', 'https://www.nber.org/papers'], ['OECD', 'Research on skills, management and work.', 'https://www.oecd.org/en/topics.html']],
    tools: [T.risk, T.budget, T.industry]
  },
  ceos: {
    deck: 'Appointments, departures, pay and board decisions at the top of companies: chief executives, finance, technology, marketing and people officers.',
    points: [['Read the departure notice', 'US listed companies must report senior changes in a filing. The wording, the date and the interim plan say more than the announcement.'],
      ['Separate granted pay from received pay', 'Headline pay often counts shares at their grant value. What an executive receives depends on later prices and targets.'],
      ['Check who oversees whom', 'Look at whether the chief executive also chairs the board, and how many directors are independent.']],
    terms: [['Proxy statement', 'The yearly filing with executive pay, board nominees and votes.'], ['Form 8-K', 'A filing for major events, including changes of senior officers.'],
      ['Clawback', 'A rule that takes back pay after errors or misconduct.'], ['Independent director', 'A board member with no material tie to the company.']],
    sources: [S.sec, ['SEC executive compensation guide', 'How to read pay disclosures.', 'https://www.investor.gov/introduction-investing/investing-basics/glossary/executive-compensation'], ['OECD corporate governance', 'Principles for boards and shareholders.', 'https://www.oecd.org/en/topics/corporate-governance.html']],
    tools: [T.insiders, T.filings, T.earnings]
  },
  'women-in-business': {
    deck: 'Founders, executives and investors, with the data on pay, funding and board seats.',
    points: [['Check what the pay gap measures', 'A raw gap compares all workers. An adjusted gap compares similar jobs and hours. Both are useful, and they answer different questions.'],
      ['Read funding totals by count and value', 'One very large round can lift the yearly total while the number of funded companies falls.'],
      ['Look past the first appointment', 'A first is news. The share of senior roles over several years shows whether the change lasted.']],
    terms: [['Gender pay gap', 'The difference between typical earnings of women and men.'], ['Participation rate', 'The share of a group that is working or looking for work.'],
      ['Women-owned business', 'A firm at least 51 percent owned and controlled by women, under US certification rules.'], ['Pay transparency', 'Rules that require employers to publish pay ranges or gaps.']],
    sources: [S.bls, ['SBA women-owned businesses', 'Certification, contracting and training.', 'https://www.sba.gov/business-guide/grow-your-business/women-owned-businesses'], ['World Bank Women, Business and the Law', 'Laws affecting women’s work by country.', 'https://wbl.worldbank.org/']],
    tools: [T.captable, T.raise, T.income]
  },
  careers: {
    deck: 'Hiring, layoffs, pay and job searches. What the labor market is doing and what it means for your next move.',
    points: [['Read jobs data as a set', 'Unemployment, job openings and quits describe different sides of the market. A low quits rate often means workers see fewer options.'],
      ['Compare the whole offer', 'Add health cover, retirement contributions, bonus terms, leave and travel before you compare two salaries.'],
      ['Check an offer is real', 'Real employers do not ask for payment, bank logins or gift cards. Confirm the contact on the company’s own site.']],
    terms: [['Quits rate', 'The share of workers who left a job by choice in a month.'], ['Real wages', 'Pay after allowing for price increases.'],
      ['Severance', 'Pay or benefits offered when a job ends.'], ['Vesting', 'Earning ownership of shares or employer contributions over time.']],
    sources: [S.bls, ['Occupational Outlook Handbook', 'Pay, training and growth for hundreds of jobs.', 'https://www.bls.gov/ooh/'], ['Department of Labor', 'Wage, leave and unemployment rules.', 'https://www.dol.gov/']],
    tools: [T.income, ['401(k), IRA and pension', 'Compare retirement accounts and matches.', '/personal-finance/retirement-accounts'], T.data]
  },
  'future-of-work': {
    deck: 'Remote and hybrid work, automation, skills and human resources. How jobs are changing and what the evidence shows.',
    points: [['Tasks change before jobs do', 'Automation usually takes over parts of a job first. Ask which tasks were replaced and what the worker does now.'],
      ['Check who was studied', 'Remote work findings differ by job, experience and team. One company’s result may not fit another.'],
      ['Test the stated reason', 'Companies may credit AI for cuts that also follow slow sales or earlier over-hiring. Look at the results and the hiring plan.']],
    terms: [['Hybrid work', 'Splitting time between a workplace and another location.'], ['Reskilling', 'Training for a different role, not a better version of the current one.'],
      ['Productivity', 'Output for each hour worked.'], ['Contingent worker', 'Someone in temporary, contract or on-call work.']],
    sources: [S.bls, ['International Labour Organization', 'Global research on jobs and automation.', 'https://www.ilo.org/'], ['Equal Employment Opportunity Commission', 'US rules on hiring and workplace fairness.', 'https://www.eeoc.gov/']],
    tools: [T.income, T.savings, T.data]
  },
  colleges: {
    deck: 'Admissions, tuition, funding and graduate outcomes. Compare what a degree costs with what it leads to.',
    points: [['Use net price, not sticker price', 'The published price is before grants. The net price for your family’s income is the number to compare.'],
      ['Compare the program, not only the school', 'Earnings and debt vary more between subjects than between many colleges.'],
      ['Check completion', 'Debt without a degree is the hardest to repay. Graduation rates show how many students finish.']],
    terms: [['Net price', 'Cost of attendance minus grants and scholarships.'], ['Endowment', 'Invested gifts that support a college’s budget.'],
      ['Need-blind admission', 'Deciding on applicants without looking at their ability to pay.'], ['Accreditation', 'Outside approval that a school meets set standards. Federal aid depends on it.']],
    sources: [['College Scorecard', 'Cost, debt, completion and earnings by school and program.', 'https://collegescorecard.ed.gov/'], ['National Center for Education Statistics', 'College Navigator and enrollment data.', 'https://nces.ed.gov/collegenavigator/'], S.aid],
    tools: [T.savings, T.loan, ['Budget planner', 'Plan costs for a term or a year.', '/personal-finance/budgeting']]
  },
  cybersecurity: {
    deck: 'Breaches, ransomware, software flaws and digital defense. What happened, who is affected and what to do next.',
    points: [['Separate a claim from a confirmed breach', 'Criminals exaggerate. Look for a statement from the company, a regulator or a listed company’s filing.'],
      ['Find out what was taken', 'A leaked email address, a password and a national ID number need different responses.'],
      ['Act on your own accounts', 'Change reused passwords, turn on two-step sign-in and freeze your credit if identity data was exposed.']],
    terms: [['Ransomware', 'Software that locks or steals data and demands payment.'], ['Zero-day', 'A flaw attackers use before a fix exists.'],
      ['Phishing', 'A message that imitates someone you trust to get data or money.'], ['Passkey', 'A sign-in method that replaces passwords and resists phishing.']],
    sources: [S.cisa, ['National Vulnerability Database', 'Details and severity scores of known flaws.', 'https://nvd.nist.gov/'], ['IdentityTheft.gov', 'Recovery steps from the FTC.', 'https://www.identitytheft.gov/']],
    tools: [['Fraud checkup', 'Review the security of your money accounts.', '/personal-finance/security-checkup'], T.risk, T.symbol]
  },
  'cloud-computing': {
    deck: 'Cloud providers, data centers and the infrastructure behind AI. Follow the spending, the power and the contracts.',
    points: [['Compare spending with revenue', 'Data center investment is paid now and earned back over years. Watch cloud growth, margins and depreciation together.'],
      ['Follow the electricity', 'Power supply and grid connections can limit a project more than chips. Local approvals are worth reading.'],
      ['Check announced against built', 'A plan, a signed lease and a running site are different stages. Large totals often combine all three.']],
    terms: [['Hyperscaler', 'A company running very large, worldwide cloud data centers.'], ['Capital expenditure', 'Money spent on long-lived assets such as buildings and servers.'],
      ['Megawatt', 'The usual measure of a data center’s size: the power it can draw.'], ['Latency', 'The delay before data starts to arrive.']],
    sources: [S.sec, ['Energy Information Administration', 'Electricity demand, prices and generation.', 'https://www.eia.gov/electricity/'], ['NIST cloud computing', 'Definitions and security standards.', 'https://www.nist.gov/programs-projects/nist-cloud-computing-program-nccp']],
    tools: [T.financials, T.screener, T.earnings]
  },
  'enterprise-tech': {
    deck: 'Business software, AI agents, IT services and digital transformation. What companies buy, what works and who profits.',
    points: [['A pilot is not a rollout', 'Many projects start small and stop. Look for the number of paying users and renewals.'],
      ['Read recurring revenue closely', 'Check how much growth comes from new customers, from price rises and from acquisitions.'],
      ['Count the switching cost', 'Moving data, retraining staff and rebuilding connections can cost more than the license.']],
    terms: [['SaaS', 'Software rented by subscription and run by the provider.'], ['Net revenue retention', 'Revenue from last year’s customers now, compared with a year ago.'],
      ['AI agent', 'Software that plans and carries out several steps toward a goal.'], ['Technical debt', 'The future cost of quick fixes in software.']],
    sources: [S.sec, S.bea, ['NIST AI Risk Management Framework', 'Guidance for using AI responsibly.', 'https://www.nist.gov/itl/ai-risk-management-framework']],
    tools: [T.financials, T.screener, T.symbol]
  },
  'consumer-tech': {
    deck: 'Phones, computers, wearables and home devices. New products, software updates and what is worth knowing before you buy.',
    points: [['Know a leak from a launch', 'Early details often come from suppliers and can change. Wait for the maker’s own specifications.'],
      ['Check how long it is supported', 'Security updates decide how long a device is safe to use. The support date matters more than small speed gains.'],
      ['Price the full cost', 'Add storage, accessories, repairs and subscriptions. Compare trade-in offers with a private sale.']],
    terms: [['Refresh rate', 'How many times a second a screen updates, in hertz.'], ['Trade-in', 'Credit for an old device toward a new one.'],
      ['Right to repair', 'Laws that give owners access to parts, tools and manuals.'], ['On-device AI', 'AI that runs on the device, not on a remote server.']],
    sources: [['Consumer Product Safety Commission', 'Recalls, including batteries and chargers.', 'https://www.cpsc.gov/Recalls'], ['FCC', 'Device approvals and phone rules.', 'https://www.fcc.gov/consumers'], S.ftc],
    tools: [T.symbol, T.earnings, T.savings]
  },
  gaming: {
    deck: 'Video games, consoles, studios and esports. Releases, sales and the business of play.',
    points: [['Compare the same measure', 'Units sold, players and downloads are different counts. A free game can have many players and little revenue.'],
      ['Watch the release date', 'Delays move revenue from one year to the next, and can change a publisher’s whole forecast.'],
      ['Set limits on spending', 'Add-ons, passes and random rewards add up. Consoles and phones have spending controls for children’s accounts.']],
    terms: [['Live service game', 'A game kept going with regular paid or free updates.'], ['Microtransaction', 'A small purchase inside a game.'],
      ['First-party studio', 'A developer owned by a console maker.'], ['Loot box', 'A paid random reward. Some countries regulate it.']],
    sources: [['Entertainment Software Rating Board', 'Age ratings and content details.', 'https://www.esrb.org/'], S.sec, S.ftc],
    tools: [T.symbol, T.financials, ['Puzzles & Games', 'Play the daily FYNX challenges.', '/news/puzzles']]
  },
  'social-media': {
    deck: 'Platforms, creators, regulation and online safety. How the networks earn, what they change and who checks them.',
    points: [['Check the account before the claim', 'Screenshots are easy to fake. Open the original post and look at the account’s history.'],
      ['Read what “users” means', 'Daily, monthly and logged-in users are different measures. Platforms change definitions over time.'],
      ['Follow the penalty to the end', 'Fines and bans are often appealed. The final amount can be much smaller, or arrive years later.']],
    terms: [['Algorithmic feed', 'Posts ordered by predicted interest, not by time.'], ['Engagement', 'Likes, comments, shares and time spent.'],
      ['Content moderation', 'The rules and work of removing or limiting posts.'], ['Digital Services Act', 'EU law that sets duties for large online platforms.']],
    sources: [['European Commission digital policy', 'Platform rules and decisions.', 'https://digital-strategy.ec.europa.eu/en/policies/digital-services-act-package'], S.ftc, S.sec],
    tools: [T.financials, T.symbol, T.earnings]
  },
  'creator-economy': {
    deck: 'Video, podcasts, newsletters and influence as a business. Deals, platforms and how creators are paid.',
    points: [['Look for income after costs', 'Editors, equipment, managers and tax come out of the headline number.'],
      ['Spot the advertisement', 'Paid posts must be disclosed. A missing label is a reason for doubt, not a sign of honesty.'],
      ['Notice who owns the audience', 'An email list belongs to the creator. Followers belong to the platform, which can change its rules.']],
    terms: [['CPM', 'The price an advertiser pays for a thousand views.'], ['Affiliate link', 'A link that pays a commission when someone buys.'],
      ['Usage rights', 'Permission for a brand to reuse a creator’s work.'], ['Quarterly estimated tax', 'US tax self-employed people pay during the year.']],
    sources: [['FTC endorsement guides', 'How paid posts must be disclosed.', 'https://www.ftc.gov/influencers'], ['IRS self-employed center', 'Tax rules for independent work.', 'https://www.irs.gov/businesses/small-businesses-self-employed/self-employed-individuals-tax-center'], ['US Copyright Office', 'Registration and fair use.', 'https://www.copyright.gov/']],
    tools: [T.income, ['Tax Center', 'Self-employment tax and quarterly estimates.', '/news/taxes'], T.budget]
  },
  'venture-capital': {
    deck: 'Startup funding, investors and exits. Who raised, on what terms and what the numbers leave out.',
    points: [['Valuation is not cash', 'A company can raise ten million dollars at a value of one hundred million. Only the first number is in the bank.'],
      ['Ask about the terms', 'Preferred shares are often repaid before founders and staff. A high valuation can hide strict terms.'],
      ['Compare rounds of the same stage', 'Seed, Series A and later rounds answer different questions about the business.']],
    terms: [['Seed round', 'Early money to build a product and find customers.'], ['Liquidation preference', 'The order and amount investors receive in a sale.'],
      ['Dilution', 'Owning a smaller share after new shares are issued.'], ['Runway', 'How many months of cash a company has left.']],
    sources: [['SEC Form D filings', 'Notices of private fundraising.', 'https://www.sec.gov/search-filings'], ['SEC small business capital raising', 'Rules for raising private money.', 'https://www.sec.gov/resources-small-businesses'], S.census],
    tools: [T.captable, T.raise, T.valuation]
  },
  'small-business': {
    deck: 'Owners, local shops and growing firms. Funding, costs, rules and the reporting that affects them.',
    points: [['Cash runs out before profit does', 'A profitable firm can fail while it waits to be paid. Plan the next thirteen weeks of money in and out.'],
      ['Compare the yearly cost of funding', 'Advances quoted as a factor can cost far more than a bank loan. Convert every offer to a yearly rate.'],
      ['Check a grant before you apply', 'Government grants for starting a business are rare. Nobody genuine asks for a fee to release one.']],
    terms: [['SBA 7(a) loan', 'A bank loan partly guaranteed by the US government.'], ['Working capital', 'Short-term assets minus short-term bills.'],
      ['Gross margin', 'Sales minus direct costs, as a share of sales.'], ['Personal guarantee', 'A promise to repay a business loan from your own assets.']],
    sources: [S.sba, ['SCORE', 'Free mentoring from experienced owners.', 'https://www.score.org/'], ['IRS small business center', 'Employer IDs, payroll and filing.', 'https://www.irs.gov/businesses/small-businesses-self-employed']],
    tools: [T.budget, T.capital, T.loan]
  },
  entrepreneurs: {
    deck: 'Founders, new companies and side businesses. Ideas, setbacks and the steps between a plan and a paying customer.',
    points: [['Test demand first', 'A paid order tells you more than a survey. Try to sell a small version before you build the large one.'],
      ['Know your break-even', 'Fixed costs divided by the profit on each sale gives the number you must sell to stop losing money.'],
      ['Keep business and personal money apart', 'A separate account makes tax simpler and helps protect your own assets.']],
    terms: [['Minimum viable product', 'The simplest version that real customers will use.'], ['LLC', 'A US business form that separates the owner’s assets from the company’s debts.'],
      ['Bootstrapping', 'Growing from your own money and sales, without investors.'], ['Break-even point', 'The sales level where income equals costs.']],
    sources: [['SBA business guide', 'Plan, launch and manage a business.', 'https://www.sba.gov/business-guide'], ['US Patent and Trademark Office', 'Search and register names and inventions.', 'https://www.uspto.gov/'], S.census],
    tools: [T.captable, T.budget, ['NPV and IRR', 'Test whether a project pays back.', '/corporate-finance/investment-appraisal']]
  },
  'aerospace-defense': {
    deck: 'Aircraft makers, defense contractors and military budgets. Orders, deliveries and the programs behind them.',
    points: [['Orders are not deliveries', 'Aircraft makers are paid mostly on delivery. A large order can take many years to become revenue.'],
      ['Read the contract type', 'With a fixed price the company carries overruns. With cost-plus the government does.'],
      ['Follow the budget steps', 'A request, an authorization and an appropriation are separate. Only the last one provides money.']],
    terms: [['Backlog', 'Signed orders not yet delivered.'], ['Foreign Military Sales', 'US government sales of equipment to other countries.'],
      ['Airworthiness directive', 'A regulator’s order to inspect or repair an aircraft type.'], ['Prime contractor', 'The company responsible for a whole program and its suppliers.']],
    sources: [['Department of Defense contracts', 'Daily contract announcements.', 'https://www.defense.gov/News/Contracts/'], ['Federal Aviation Administration', 'Safety directives and certification.', 'https://www.faa.gov/newsroom'], ['SIPRI', 'World military spending and arms transfers.', 'https://www.sipri.org/databases']],
    tools: [T.financials, T.symbol, ['US debt and deficit', 'Federal spending and borrowing.', '/public-finance/us-government']]
  },
  manufacturing: {
    deck: 'Factories, supply chains, automation and industrial output. What is being made, where and at what cost.',
    points: [['Know a survey from output', 'A purchasing managers’ index counts how many firms report growth. It does not measure how much was made.'],
      ['Check whether prices are removed', 'Orders in dollars can rise because prices did. Industrial production counts volume.'],
      ['Watch the inputs', 'Metals, energy, freight and tariffs reach factory margins before they reach store prices.']],
    terms: [['PMI', 'A monthly survey where a reading above 50 means more firms report growth than decline.'], ['Capacity utilization', 'Output as a share of what factories could make.'],
      ['Reshoring', 'Bringing production back to the home country.'], ['Lead time', 'The wait between placing and receiving an order.']],
    sources: [S.fed, S.census, ['NIST manufacturing', 'Support and research for US manufacturers.', 'https://www.nist.gov/manufacturing']],
    tools: [T.commodity, T.data, T.capital]
  },
  retail: {
    deck: 'Stores, e-commerce and consumer spending. Sales, openings, closures and what shoppers are paying.',
    points: [['Use same-store sales', 'Total sales grow when a chain opens shops. Same-store sales show whether existing ones are doing better.'],
      ['Adjust for prices', 'Retail sales are reported in dollars. If prices rose faster than sales, shoppers bought less.'],
      ['Look at stock', 'Inventory growing faster than sales often leads to discounts and lower margins.']],
    terms: [['Same-store sales', 'Sales at locations open for at least a year.'], ['Shrink', 'Stock lost to theft, damage or errors.'],
      ['Omnichannel', 'Selling through stores, sites and apps as one service.'], ['Private label', 'Goods sold under the retailer’s own brand.']],
    sources: [S.census, S.bls, S.ftc],
    tools: [T.financials, T.earnings, T.industry]
  },
  transportation: {
    deck: 'Airlines, railways, shipping, trucking and public transport. Routes, costs and disruptions.',
    points: [['Freight turns early', 'Goods move before they are sold. Falling freight can point to weaker orders, or to stock bought earlier.'],
      ['Fuel changes the result', 'Fuel is one of the largest costs for airlines and trucks. Check whether a company fixed its price in advance.'],
      ['Know your rights on a canceled trip', 'If an airline cancels a US flight and you choose not to travel, you are owed a refund, even on a nonrefundable ticket.']],
    terms: [['Load factor', 'The share of seats or space that is filled.'], ['TEU', 'The size of one 20-foot container, used to count shipping.'],
      ['Intermodal', 'Moving one container by ship, rail and truck.'], ['Spot rate', 'The price to move freight today, outside a long contract.']],
    sources: [['Bureau of Transportation Statistics', 'Traffic, delays and freight.', 'https://www.bts.gov/'], ['DOT aviation consumer protection', 'Refund rules and complaints.', 'https://www.transportation.gov/airconsumer'], ['UN Trade and Development', 'World shipping and ports.', 'https://unctad.org/topic/transport-and-trade-logistics']],
    tools: [T.world, T.commodity, T.data]
  },
  'food-business': {
    deck: 'Food makers, restaurants, drinks and farm prices. What shapes the bill at the store and at the table.',
    points: [['Farm prices are a small part of the bill', 'Labor, packaging, transport and rent make up most of what you pay. Store prices follow farm prices slowly.'],
      ['Compare size as well as price', 'A smaller package at the same price is an increase. Use the price per ounce or per 100 grams.'],
      ['Read the recall notice', 'Check the brand, lot code and date before you throw food away.']],
    terms: [['Food at home', 'Groceries, as measured in the consumer price index.'], ['Shrinkflation', 'Less product for the same price.'],
      ['Franchise', 'A location run by an owner who pays to use the brand.'], ['Commodity hedge', 'A contract that fixes the future price of an ingredient.']],
    sources: [['USDA Economic Research Service', 'Food price outlook and farm data.', 'https://www.ers.usda.gov/data-products/food-price-outlook'], ['FDA recalls', 'Food, drug and product recalls.', 'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts'], S.bls],
    tools: [T.commodity, T.financials, ['Budget planner', 'See how food costs change your month.', '/personal-finance/budgeting']]
  },
  'media-industry': {
    deck: 'Broadcasters, streaming, publishing and news organizations. Deals, audiences and the business behind what you watch and read.',
    points: [['Check what counts as a subscriber', 'Bundles, trials and ad-supported plans are counted differently. Revenue per user makes companies easier to compare.'],
      ['Follow the rights', 'Sports and film rights are often the largest cost. A lost contract can matter more than lost viewers.'],
      ['See who owns the outlet', 'Ownership can shape coverage of a deal. Good reports disclose it.']],
    terms: [['Cord-cutting', 'Ending a pay-TV subscription in favor of streaming.'], ['ARPU', 'Average revenue per user.'],
      ['Carriage fee', 'What a TV provider pays to show a channel.'], ['Must-carry', 'A rule that cable systems carry local stations.']],
    sources: [['Federal Communications Commission', 'Broadcast licenses and ownership rules.', 'https://www.fcc.gov/media'], S.sec, S.doj],
    tools: [T.financials, T.symbol, T.industry]
  },
  advertising: {
    deck: 'Campaigns, agencies, brands and digital advertising. What companies spend, where it goes and whether it works.',
    points: [['Ask what the result was', 'Views and awards do not show sales. Look for a comparison with people who did not see the campaign.'],
      ['Watch a few large sellers', 'Search, social and retail platforms take most digital spending. Their results are an early signal of demand.'],
      ['Expect cycles', 'Advertising is among the first costs companies cut. Elections and major sports lift it in certain years.']],
    terms: [['Return on ad spend', 'Sales credited to advertising divided by its cost.'], ['Impression', 'One display of an advertisement.'],
      ['First-party data', 'Information a company collects directly from its customers.'], ['Brand safety', 'Keeping advertisements away from harmful content.']],
    sources: [['FTC advertising guidance', 'Rules on claims, labels and reviews.', 'https://www.ftc.gov/business-guidance/advertising-marketing'], S.sec, S.census],
    tools: [T.budget, T.financials, T.industry]
  },
  law: {
    deck: 'Courts, antitrust, corporate lawsuits and regulation. What was decided, what is only alleged and what happens next.',
    points: [['An accusation is not a finding', 'A complaint states one side. Note whether a court has ruled, a jury has decided or the parties have settled.'],
      ['Check the level of court', 'A district ruling can be appealed and paused. Only some decisions bind other courts.'],
      ['Read the settlement terms', 'Many settlements include no admission of fault. Insurance and tax can change the real cost.']],
    terms: [['Injunction', 'A court order to do something or to stop.'], ['Class action', 'One lawsuit on behalf of many people with similar claims.'],
      ['Consent decree', 'A settlement that a court supervises.'], ['Discovery', 'The stage where both sides must share evidence.']],
    sources: [['Supreme Court of the United States', 'Opinions, orders and the calendar.', 'https://www.supremecourt.gov/'], S.doj, ['US Courts', 'How federal courts work and case records.', 'https://www.uscourts.gov/']],
    tools: [T.filings, T.risk, T.symbol]
  },
  'student-loans': {
    deck: 'Repayment plans, forgiveness, interest and college costs. Follow the rule changes and check them against your own loans.',
    points: [['Know who holds your loan', 'Federal and private loans have different rights. Most forgiveness and income-based plans cover federal loans only.'],
      ['Think before refinancing', 'Moving a federal loan to a private lender ends federal protections for good.'],
      ['Do not pay for free help', 'Your servicer can change your plan at no charge. Firms that promise fast forgiveness for a fee are a warning sign.']],
    terms: [['Income-driven repayment', 'A federal plan with payments based on income and family size.'], ['Public Service Loan Forgiveness', 'Cancellation after 120 qualifying payments in public service work.'],
      ['Forbearance', 'A pause in payments while interest usually continues.'], ['Default', 'A long period of missed payments, with collection and credit damage.']],
    sources: [S.aid, ['CFPB student loan help', 'Guides and complaints.', 'https://www.consumerfinance.gov/consumer-tools/student-loans/'], ['Department of Education', 'Rules and announcements.', 'https://www.ed.gov/']],
    tools: [T.loan, ['Debt planner', 'Order your debts and set a payoff date.', '/personal-finance/debt-planner'], ['Debt payoff calculator', 'See what an extra payment saves.', '/tools/debt-payoff']]
  },
  beauty: {
    deck: 'Skin care, makeup, fragrance and hair. New launches, trends, safety and the companies behind the brands.',
    points: [['Read the ingredient list', 'Names on the front are marketing. Ingredients are listed by amount, largest first.'],
      ['Know what is approved', 'In the US, cosmetics do not need approval before sale. Sunscreens and acne treatments follow drug rules.'],
      ['Test new products', 'Try a small patch first, and see a clinician if a reaction does not settle.']],
    terms: [['SPF', 'A measure of protection against UVB rays, the main cause of sunburn.'], ['Broad spectrum', 'Sunscreen that covers both UVA and UVB rays.'],
      ['Active ingredient', 'The part of a product meant to produce the effect.'], ['Dupe', 'A cheaper product made to resemble a well-known one.']],
    sources: [['FDA cosmetics', 'Safety, labels and recalls.', 'https://www.fda.gov/cosmetics'], ['American Academy of Dermatology', 'Skin, hair and nail advice.', 'https://www.aad.org/public'], S.ftc],
    tools: [T.symbol, T.financials, ['Budget planner', 'Set a monthly amount and keep to it.', '/personal-finance/budgeting']]
  },
  watches: {
    deck: 'Watches, jewelry and gems. New releases, auctions, craft and the prices collectors pay.',
    points: [['An auction record is one sale', 'Rare pieces with famous owners set records. They say little about what an ordinary model is worth.'],
      ['Ask for papers', 'Original box, service history and a recognized gem report affect the price and help prove a piece is genuine.'],
      ['Treat it as a purchase first', 'Dealer margins, insurance and servicing reduce any gain. Resale prices can fall for years.']],
    terms: [['Automatic movement', 'A mechanical watch wound by the motion of the wrist.'], ['Complication', 'Any function beyond telling the time.'],
      ['Carat', 'A unit of gem weight equal to 0.2 grams.'], ['Lab-grown diamond', 'A real diamond made in a laboratory, usually sold for much less.']],
    sources: [['Gemological Institute of America', 'Gem grading and report checks.', 'https://www.gia.edu/'], ['Federation of the Swiss Watch Industry', 'Monthly export figures.', 'https://www.fhs.swiss/eng/homepage.html'], ['FTC jewelry guides', 'How jewelry must be described.', 'https://www.ftc.gov/business-guidance/advertising-marketing/jewelry']],
    tools: [T.commodity, ['Currency converter', 'Compare prices across countries.', '/tools/currency'], ['Insurance manager', 'Record what you own and how it is covered.', '/personal-finance/insurance']]
  },
  spirits: {
    deck: 'Wine, whisky, beer and cocktails. Producers, regions, tastings and the business of drinks.',
    points: [['Read the label', 'Region, grape, age statement and alcohol content are regulated. Words such as “reserve” often are not.'],
      ['Scores are opinions', 'Ratings differ between critics and bottles. A tasting note close to your taste is more useful than a number.'],
      ['Know your limits', 'Health agencies agree that drinking less is better than drinking more. Some people should not drink at all.']],
    terms: [['Proof', 'In the US, twice the alcohol percentage by volume.'], ['Vintage', 'The year the grapes were harvested.'],
      ['Single malt', 'Whisky made from malted barley at one distillery.'], ['Appellation', 'A legally defined growing region.']],
    sources: [['Alcohol and Tobacco Tax and Trade Bureau', 'US label rules and industry statistics.', 'https://www.ttb.gov/'], ['International Organisation of Vine and Wine', 'World wine production and trade.', 'https://www.oiv.int/'], ['CDC alcohol', 'Health effects and guidance.', 'https://www.cdc.gov/alcohol/']],
    tools: [T.symbol, T.financials, T.commodity]
  },
  'yachts-jets': {
    deck: 'Yachts, sailing, private aviation and air taxis. New models, races, charter and the cost of ownership.',
    points: [['Buying is the smaller cost', 'Crew, berths, fuel, insurance and maintenance continue every year whether or not it is used.'],
      ['Compare charter, shares and ownership', 'The right choice depends on hours used. Ask for the full hourly cost, including repositioning flights.'],
      ['Check certification', 'New electric aircraft need approval of the design, the factory and the operator before they can carry paying passengers.']],
    terms: [['Fractional ownership', 'Buying a share of an aircraft with a set number of hours.'], ['Empty leg', 'A flight without passengers to position an aircraft, sometimes sold at a discount.'],
      ['Gross tonnage', 'A measure of a vessel’s internal volume, not its weight.'], ['eVTOL', 'An electric aircraft that takes off and lands vertically.']],
    sources: [['Federal Aviation Administration', 'Aircraft registry and certification.', 'https://www.faa.gov/'], ['US Coast Guard boating safety', 'Safety rules and accident statistics.', 'https://uscgboating.org/'], ['World Sailing', 'Racing rules and events.', 'https://www.sailing.org/']],
    tools: [T.loan, T.symbol, T.commodity]
  },
  'medical-devices': {
    deck: 'Implants, monitors, robots and digital health. Approvals, recalls and research, with the evidence behind them.',
    points: [['Cleared and approved are different', 'Most US devices are cleared because they are similar to one already sold. Approval needs clinical evidence of safety and benefit.'],
      ['Read the recall class', 'Class I is the most serious. Do not stop using a device without speaking to your clinician.'],
      ['Ask how it was tested', 'A laboratory result or a small trial is an early step. Look for the number of patients and the comparison group.']],
    terms: [['510(k)', 'The FDA process for devices similar to one already on the market.'], ['Premarket approval', 'The stricter FDA process for high-risk devices.'],
      ['Remote monitoring', 'Sending readings from home to a care team.'], ['Reimbursement', 'Whether insurers agree to pay for a device, and how much.']],
    sources: [['FDA medical devices', 'Clearances, approvals and safety notices.', 'https://www.fda.gov/medical-devices'], ['ClinicalTrials.gov', 'Registered studies and results.', 'https://clinicaltrials.gov/'], ['Medicare coverage database', 'What Medicare covers.', 'https://www.cms.gov/medicare-coverage-database/search.aspx']],
    tools: [T.financials, T.symbol, T.industry]
  },
  deals: {
    deck: 'Mergers, takeovers, share sales and spin-offs. Check whether a deal is agreed or only proposed, and who still has to approve it.',
    points: [['Agreed or only proposed?', 'An offer can be rejected, raised or withdrawn. Look for a signed agreement and the date it was signed.'], ['Cash, shares or both?', 'A cash price is fixed. A price paid in shares moves with the buyer’s stock until the deal closes.'], ['Who can stop it?', 'Shareholders, competition authorities and national security reviews can delay or block a deal.']],
    terms: [['Premium', 'How much the offer is above the share price before the news.'], ['Due diligence', 'The buyer’s inspection of the target before it commits.'], ['Break fee', 'Money one side pays if it walks away.'], ['Spin-off', 'Turning part of a company into a separate one owned by the same shareholders.']],
    sources: [S.sec, S.ftc, S.doj],
    tools: [T.valuation, T.raise, T.filings]
  },
  'fixed-income': {
    deck: 'Government and company bonds, yields and credit. When yields rise, the prices of existing bonds fall.',
    points: [['Price or yield?', 'They move in opposite directions. A headline that says bonds fell usually means yields rose.'], ['Which maturity?', 'Two-year yields follow expected policy rates. Thirty-year yields also reflect inflation and borrowing far ahead.'], ['Who is borrowing?', 'A government, a strong company and a weak company pay different rates. The gap between them shows how lenders see the risk.']],
    terms: [['Basis point', 'One hundredth of a percentage point.'], ['Duration', 'How strongly a bond’s price reacts when yields change.'], ['Credit spread', 'The extra yield over a government bond of similar length.'], ['Auction', 'A sale in which investors bid for new government bonds.']],
    sources: [['TreasuryDirect', 'Auction calendar, results and savings bonds.', 'https://www.treasurydirect.gov/'], ['US Treasury interest rates', 'Daily yields for every maturity.', 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates'], ['FINRA bond data', 'Trades and prices of corporate bonds.', 'https://www.finra.org/finra-data/fixed-income']],
    tools: [['Rates and bonds', 'Treasury yields, bond futures and bond funds.', '/markets/rates-bonds'], ['Bond calculator', 'Price, yield and duration of a bond.', '/tools/bond-calculator'], ['Money and rates', 'Fed, money supply and bill rates over time.', '/financial-system/money-and-rates']]
  },
  cities: {
    deck: 'Housing, transport and planning in the places where people live and work.',
    points: [['Plan, vote or shovel?', 'A proposal can take years to fund and approve. Check which stage a project has reached.'], ['Who pays?', 'Look for the split between local taxes, fares, national grants and private money.'], ['Which boundary?', 'A city, its metro area and its region can have very different numbers for the same subject.']],
    terms: [['Zoning', 'Rules about what may be built and where.'], ['Affordable housing', 'Homes priced for a set share of local income. The definition differs by place.'], ['Transit-oriented development', 'Building homes and shops close to stations.'], ['Municipal bond', 'Debt a city or state sells to pay for roads, schools or water.']],
    sources: [S.census, ['US Department of Housing', 'Housing programs, rents and vouchers.', 'https://www.hud.gov/'], ['Federal Transit Administration', 'Transit funding, projects and ridership.', 'https://www.transit.dot.gov/']],
    tools: [['Local News', 'Headlines, weather and facts for each US state.', '/news/local-news'], ['Budget tracker', 'Public budgets and property tax.', '/public-finance/budget-tracker'], ['Housing Market', 'Prices, rates and supply.', '/news/housing-market']]
  },
  equality: {
    deck: 'Pay, rights and access to opportunity. Check who was counted and what was compared.',
    points: [['Raw or adjusted?', 'A raw pay gap compares everyone. An adjusted gap compares similar jobs and hours. Both can be true at once.'], ['Law, policy or proposal?', 'A bill, a company policy and a court ruling have different effects. Check which one the story describes.'], ['How large was the sample?', 'A survey of one company or city may not describe a country.']],
    terms: [['Pay gap', 'The difference between typical earnings of two groups.'], ['Gini coefficient', 'A measure of income inequality from zero, fully equal, to one.'], ['Protected characteristic', 'A trait, such as race or disability, that the law shields from discrimination.'], ['Median', 'The middle value, which very high or low figures do not pull.']],
    sources: [S.bls, ['Equal Employment Opportunity Commission', 'US workplace discrimination rules and cases.', 'https://www.eeoc.gov/'], ['ILO statistics', 'Work and pay data by country and group.', 'https://ilostat.ilo.org/']],
    tools: [T.data, ['Compare governments', 'Public spending and debt by country.', '/public-finance'], T.income]
  },
  investigations: {
    deck: 'Inquiries, whistleblowers and court cases. An investigation is not a finding of guilt.',
    points: [['What stage is it?', 'An inquiry, a charge and a conviction are different things. Most inquiries end without a charge.'], ['Where is the document?', 'Look for the filing, the judgment or the official report behind the headline.'], ['Did they reply?', 'Fair reporting gives the people named a chance to answer. Read what they said.']],
    terms: [['Indictment', 'A formal charge that starts a criminal case.'], ['Whistleblower', 'Someone who reports wrongdoing from inside an organization.'], ['Consent order', 'A settlement with an authority, often without admitting fault.'], ['Subpoena', 'A legal order to hand over records or give evidence.']],
    sources: [S.doj, ['SEC litigation releases', 'Civil cases brought by the securities regulator.', 'https://www.sec.gov/enforcement-litigation/litigation-releases'], ['Government Accountability Office', 'Audits and reports for the US Congress.', 'https://www.gao.gov/']],
    tools: [['Submit a tip', 'Tell the newsroom what you know.', '/submit-a-tip'], T.filings, ['Fraud checkup', 'Check how well your own accounts are protected.', '/personal-finance/security-checkup']]
  },
  ...require('./topic-sections-markets.cjs')(S, T),
  ...require('./topic-sections-life.cjs')(S, T),
  ...require('./topic-sections-money.cjs')(S, T),
  ...require('./topic-sections-world.cjs')(S, T)
};
