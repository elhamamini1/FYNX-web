'use strict';

// Country notes use institutional sources independently of the World Bank data.
// Verify the linked explanation and the scope of its claims before each revision.
const notes = {
  AE: [
    {
      title: "How EIBOR reaches households",
      text: "The Emirates Interbank Offered Rate is a benchmark for loans between banks in UAE dirhams. Lenders can also use it as a reference when setting the interest on mortgages or car loans.",
      publisher: "Central Bank of the UAE",
      url: "https://centralbank.ae/en/forex-eibor/eibor-rates/"
    },
    {
      title: "Settlement through UAEFTS",
      text: "The Central Bank of the UAE operates UAEFTS, a system for transfers between financial institutions. Each payment settles individually in real time through the institutions’ accounts at the central bank.",
      publisher: "Central Bank of the UAE",
      url: "https://centralbank.ae/en/our-operations/payments-and-settlements/uae-fund-transfer-system-uaefts/"
    }
  ],
  AU: [
    {
      title: "What the cash rate measures",
      text: "The Reserve Bank of Australia calculates the cash rate from overnight loans between banks in the domestic market. These loans are unsecured, meaning the borrower provides no collateral.",
      publisher: "Reserve Bank of Australia",
      url: "https://www.rba.gov.au/mkt-operations/resources/cash-rate-methodology/index.html"
    },
    {
      title: "How interbank payments become final",
      text: "The Reserve Bank Information and Transfer System settles high-value payments individually in real time. The central bank debits one institution’s settlement account and credits the other at the same instant.",
      publisher: "Reserve Bank of Australia",
      url: "https://www.rba.gov.au/payments-and-infrastructure/rits/about.html"
    }
  ],
  BR: [
    {
      title: "How a Pix payment starts",
      text: "A customer can initiate a Pix transfer with a recipient’s registered alias or a QR code. This avoids manually entering account details. The system processes transfers individually within seconds, including outside banking hours.",
      publisher: "Banco Central do Brasil",
      url: "https://www.bcb.gov.br/en/financialstability/pix_en"
    },
    {
      title: "Consent in Open Finance",
      text: "A customer who wants to share banking data starts with the institution that will receive it. The customer then authenticates with the bank holding the data and confirms the request. Consent covers a specific purpose.",
      publisher: "Banco Central do Brasil",
      url: "https://www.bcb.gov.br/en/financialstability/open_banking"
    }
  ],
  CA: [
    {
      title: "What backs CORRA",
      text: "The Canadian Overnight Repo Rate Average measures the cost of borrowing Canadian dollars overnight against collateral. The underlying repo transactions use Government of Canada bonds and Treasury bills as security.",
      publisher: "Bank of Canada",
      url: "https://www.bankofcanada.ca/rates/interest-rates/corra/methodology-calculating-corra/"
    },
    {
      title: "Why Lynx matters to markets",
      text: "Canada’s high-value payment system, Lynx, settles obligations arising in other financial systems. It also gives the Bank of Canada a channel to supply funds to financial institutions during a crisis.",
      publisher: "Bank of Canada",
      url: "https://www.bankofcanada.ca/core-functions/monetary-policy/lynx/"
    }
  ],
  CH: [
    {
      title: "How SARON is calculated",
      text: "The Swiss Average Rate Overnight reflects secured borrowing in Swiss francs. It draws on both completed transactions and prices at which dealers are prepared to trade in the interbank repo market.",
      publisher: "Swiss National Bank",
      url: "https://www.snb.ch/en/services-events/digital-services/glossary"
    },
    {
      title: "How the central bank supplies liquidity",
      text: "In a liquidity-providing repo, the Swiss National Bank buys securities and credits the counterparty’s sight deposit account in Swiss francs. The parties agree to reverse the trade at a later date.",
      publisher: "Swiss National Bank",
      url: "https://www.snb.ch/en/services-events/digital-services/faq-overview/qas_repos"
    }
  ],
  CN: [
    {
      title: "Stock Connect trading limits",
      text: "Stock Connect lets investors trade eligible Shanghai and Shenzhen shares through Hong Kong. The daily quota limits net buying across the boundary, so completed sales can restore room for new buy orders.",
      publisher: "Hong Kong Exchanges and Clearing",
      url: "https://www.hkex.com.hk/Mutual-Market/Connect-Hub/Stock-Connect?sc_lang=en"
    },
    {
      title: "Holding bonds through Hong Kong",
      text: "Under Northbound Bond Connect, overseas investors can hold mainland interbank bonds through custodians. The Hong Kong Monetary Authority’s Central Moneymarkets Unit acts as nominee holder and connects to mainland clearing houses.",
      publisher: "Hong Kong Monetary Authority",
      url: "https://www.hkma.gov.hk/media/eng/publication-and-research/quarterly-bulletin/qb202109/fa1.pdf#page=2"
    }
  ],
  DE: [
    {
      title: "Germany’s green twin bonds",
      text: "Germany pairs a green federal security with a conventional bond that has the same coupon and maturity date. Matching those features makes it easier to compare how the two bonds trade.",
      publisher: "German Finance Agency",
      url: "https://www.deutsche-finanzagentur.de/en/federal-securities/types-of-federal-securities/green-federal-securities/twin-bond-concept"
    },
    {
      title: "What a Bund futures contract delivers",
      text: "A Euro-Bund futures contract on Eurex calls for delivery of an eligible German federal bond. The contract specifies a range of remaining maturities, so different bonds can qualify for delivery.",
      publisher: "German Finance Agency",
      url: "https://www.deutsche-finanzagentur.de/en/federal-securities/trading/futures-market"
    }
  ],
  FR: [
    {
      title: "Why France reopens bond issues",
      text: "France can raise funds by selling more units of an existing Treasury bond, known as an OAT. Investors can trade the new and earlier units interchangeably, which concentrates trading in a smaller number of bonds.",
      publisher: "Agence France Trésor",
      url: "https://www.aft.gouv.fr/en/oat-characteristics"
    },
    {
      title: "Two measures of inflation",
      text: "French inflation-linked bonds use two different price measures. OATi bonds follow French consumer prices, while OAT€i bonds follow euro area prices. Both measures exclude tobacco.",
      publisher: "Agence France Trésor",
      url: "https://www.aft.gouv.fr/en/oatis-characteristics"
    }
  ],
  GB: [
    {
      title: "Conventional and index-linked gilts",
      text: "A gilt is a sterling bond issued by the UK government. A conventional gilt pays a fixed coupon. For an index-linked gilt, the Retail Prices Index affects both the interest payments and the principal due at redemption.",
      publisher: "UK Debt Management Office",
      url: "https://dmo.gov.uk/responsibilities/gilt-market/about-gilts/"
    },
    {
      title: "How SONIA works",
      text: "The Sterling Overnight Index Average reflects what banks pay to borrow sterling overnight from other financial institutions and institutional investors. Some floating-rate notes use this benchmark to calculate interest.",
      publisher: "Bank of England",
      url: "https://www.bankofengland.co.uk/markets/sonia-benchmark"
    }
  ],
  IN: [
    {
      title: "Who issues government securities",
      text: "India’s central government issues short-term Treasury bills as well as longer-term bonds. State governments borrow in the bond market through securities called State Development Loans.",
      publisher: "Reserve Bank of India",
      url: "https://www.rbi.org.in/commonperson/English/Scripts/FAQs.aspx?Id=711"
    },
    {
      title: "Retail bids at government auctions",
      text: "A Retail Direct investor can bid for Treasury bills in a primary auction by specifying the amount without naming a price. This is a non-competitive bid. The portal also provides a separate market for trading securities already issued.",
      publisher: "Reserve Bank of India",
      url: "https://www.rbi.org.in/scripts/FS_FAQs.aspx?Id=145"
    }
  ],
  JP: [
    {
      title: "Settlement of government bonds",
      text: "The Bank of Japan links the transfer of government securities to the transfer of funds through BOJ-NET. This arrangement, called delivery versus payment, limits the risk of one party handing over an asset without receiving payment.",
      publisher: "Bank of Japan",
      url: "https://www.boj.or.jp/en/about/education/oshiete/kess/i17.htm"
    },
    {
      title: "Inflation-linked government bonds",
      text: "Japan adjusts the principal of its inflation-indexed bonds using consumer prices excluding fresh food. Bonds issued from 2013 onward have a floor at maturity that protects the original principal during deflation.",
      publisher: "Ministry of Finance, Japan",
      url: "https://www.mof.go.jp/english/policy/jgbs/topics/bond/10year_inflation/index.htm"
    }
  ],
  SA: [
    {
      title: "Issuing domestic sukuk",
      text: "Saudi Arabia’s Ministry of Finance issues sukuk in Saudi riyals to help finance the government. The National Debt Management Center arranges the program in monthly installments called tranches.",
      publisher: "National Debt Management Center",
      url: "https://www.ndmc.gov.sa/en/-local-sukuk-issuance-program-in-saudi-riyal"
    },
    {
      title: "The role of primary dealers",
      text: "Appointed financial institutions collect investor applications for new domestic government securities. These primary dealers submit the applications to the National Debt Management Center on the scheduled issuance cycle.",
      publisher: "National Debt Management Center",
      url: "https://www.ndmc.gov.sa/en/primary-dealers"
    }
  ],
  SG: [
    {
      title: "An exchange rate policy band",
      text: "Singapore manages its currency against a trade-weighted basket of currencies. The Monetary Authority of Singapore can buy or sell currencies to keep the Singapore dollar’s value against that basket within a policy band.",
      publisher: "Bank for International Settlements",
      url: "https://www.bis.org/committees/mc/compendium/currencies"
    },
    {
      title: "How intervention affects reserves",
      text: "When the Monetary Authority of Singapore buys foreign currencies to manage the exchange rate, it accumulates foreign assets. Selling those assets to support the Singapore dollar can reduce its reserves.",
      publisher: "Monetary Authority of Singapore, published by the BIS",
      url: "https://www.bis.org/speeches/20190313-how-singapore-manages-its-reserves"
    }
  ],
  TW: [
    {
      title: "How the exchange sets opening and closing prices",
      text: "The Taiwan Stock Exchange brings orders together in a single auction at each end of its regular session. Between those auctions, the exchange matches compatible orders continuously.",
      publisher: "Taiwan Stock Exchange",
      url: "https://www.twse.com.tw/en/products/system/trading.html"
    },
    {
      title: "Central bank certificates of deposit",
      text: "Taiwan’s central bank can issue negotiable certificates of deposit to absorb excess funds from the banking system. Buying securities has the opposite effect and releases funds into the market.",
      publisher: "Central Bank of the Republic of China (Taiwan)",
      url: "https://www.cbc.gov.tw/en/cp-475-846-A2FD4-2.html"
    },
    {
      title: "Deposit protection across currencies",
      text: "The insurance limit applies per depositor at each insured institution. Eligible foreign currency deposits share that limit with New Taiwan dollar deposits. The insurer makes payouts in New Taiwan dollars.",
      publisher: "Central Deposit Insurance Corporation",
      url: "https://www.cdic.gov.tw/main_en/faq.aspx"
    }
  ],
  US: [
    {
      title: "How the Federal Reserve steers borrowing costs",
      text: "The Federal Reserve sets a target range for the federal funds rate, a measure of overnight borrowing costs for banks. To guide short-term rates toward that range, the Fed adjusts the interest it pays on reserve balances and the rate it offers on overnight reverse repurchase agreements.",
      publisher: "Federal Reserve Board",
      url: "https://www.federalreserve.gov/aboutthefed/fedexplained/monetary-policy.htm"
    },
    {
      title: "What FDIC insurance covers",
      text: "As of December 2026, the standard FDIC deposit insurance limit is $250,000 per depositor at each insured bank for each ownership category. One person’s checking and savings accounts at the same bank share that limit if both fall in the same category. Stocks and mutual funds remain uninsured by the FDIC even when a bank sells them.",
      publisher: "Office of the Comptroller of the Currency",
      url: "https://helpwithmybank.gov/help-topics/bank-accounts/fdic-deposit-insurance/fdic-na-fsa.html"
    },
    {
      title: "How Treasury bills pay interest",
      text: "The U.S. Treasury sells bills at face value or at a discount. For a bill bought at a discount and held to maturity, the difference between the purchase price and the face value paid at maturity is the interest.",
      publisher: "U.S. Treasury, TreasuryDirect",
      url: "https://treasurydirect.gov/marketable-securities/treasury-bills/"
    },
    {
      title: "Inflation protection at maturity",
      text: "The principal of Treasury Inflation-Protected Securities moves with consumer prices. Even if deflation reduces that balance, the Treasury repays at least the original principal at maturity.",
      publisher: "U.S. Treasury, TreasuryDirect",
      url: "https://www.treasurydirect.gov/marketable-securities/tips/"
    }
  ],
  VA: [
    {
      title: "Vatican euro coins",
      text: "A monetary agreement with the European Union allows Vatican City to issue a limited quantity of euro coins with its own design on the national side. The agreement gives it no authority to issue euro banknotes.",
      publisher: "European Commission",
      url: "https://economy-finance.ec.europa.eu/euro/use-euro/euro-outside-euro-area_en"
    },
    {
      title: "Custody of religious and charitable assets",
      text: "The Institute for the Works of Religion has its registered office in Vatican City. Its statute assigns it the custody and administration of assets entrusted to it for religious or charitable purposes.",
      publisher: "Institute for the Works of Religion",
      url: "https://www.ior.va/wp-content/uploads/2025/03/Statuto-ENG_20230307.pdf#page=1"
    },
    {
      title: "Financial supervision",
      text: "The Supervisory and Financial Information Authority (ASIF) oversees professional financial activity in the jurisdiction. It examines financial positions and how institutions are organized, using document reviews and on-site inspections.",
      publisher: "Supervisory and Financial Information Authority",
      url: "https://www.asif.va/en/prudential-supervision-regulation"
    }
  ],
  ZA: [
    {
      title: "Measuring overnight rand borrowing",
      text: "The South African Rand Overnight Index Average, or ZARONIA, draws on unsecured overnight wholesale deposits at commercial banks. The calculation trims extreme rates and weights the remaining trades by size.",
      publisher: "South African Reserve Bank",
      url: "https://www.resbank.co.za/en/home/what-we-do/financial-markets/south-african-overnight-index-average"
    },
    {
      title: "Where rand payments settle",
      text: "The South African Multiple Option Settlement system handles individual high-value transfers and batches of retail payments. Banks use accounts at the central bank to settle obligations, including those arising from bond and equity trades.",
      publisher: "South African Reserve Bank",
      url: "https://www.resbank.co.za/en/home/what-we-do/payments-and-settlements/settlement-services"
    }
  ]
};

module.exports = {notes};
