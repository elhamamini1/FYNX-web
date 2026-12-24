'use strict';
/* What a reader can do with each Finance Map topic. Used for the button on every topic page (scripts/build-finance-terms.cjs) and for
 * the coverage matrix (docs/FINANCE-COVERAGE.md, written by scripts/build-coverage.cjs).
 * `live` lists only pages that work today: [address, words on the button, topics]. Several topics may share one product.
 * `planned` is what is still missing: [phase, product, what it needs first, topics or map branches]. A branch ends with a dot.
 * A topic in neither list, or in a "reference" row, is explained on its own page and needs no tool. */
const P = '/personal-finance', C = '/corporate-finance';
const live = [
  [P, 'Open My Money', 'personal-finance income-and-budget'],
  [P + '/budgeting', 'Create my budget', 'budgeting spending-plan'],
  [P + '/income-and-expenses', 'Track my income', 'income salary business-income rental-income interest-income dividends'],
  [P + '/income-and-expenses', 'Track my cash flow', 'personal-cash-flow'],
  [P + '/net-worth', 'Track my net worth', 'net-worth assets liabilities'],
  [P + '/savings-goals', 'Build my emergency fund', 'emergency-fund'],
  [P + '/savings-goals', 'Set a savings goal', 'saving goal-saving short-term-savings-goals long-term-savings-goals'],
  [P + '/deposit-calculator', 'Calculate my deposit', 'bank-deposits fixed-deposit recurring-deposit time-deposits notice-deposit certificate-of-deposit'],
  [P + '/deposit-calculator', 'Compare bank rates', 'savings-account'],
  [P + '/loan-calculator', 'Calculate a loan', 'borrowing secured-loans unsecured-loans education-loan auto-loan gold-loan loan-against-property personal-loan lending retail-lending loans term-loan business-loans'],
  ['/news/real-estate#calculators', 'Calculate a mortgage', 'mortgage'],
  [P + '/debt-planner', 'Plan my debt payoff', 'debt-repayment credit-card'],
  [P + '/insurance', 'Manage my policies', 'protection insurance property-insurance motor-insurance liability-insurance non-life-policy'],
  [P + '/insurance', 'Estimate my life cover', 'life-insurance'],
  [P + '/insurance', 'Compare two health plans', 'health-insurance'],
  [P + '/insurance', 'Check my income gap', 'disability-insurance'],
  [P + '/investment-allocation', 'Check my allocation', 'personal-investing asset-allocation investment-products diversification passive-investing'],
  [P + '/investment-allocation', 'Rebalance my portfolio', 'rebalancing portfolio-review'],
  ['/news/real-estate#calculators', 'Analyze a property', 'real-estate'],
  ['/tools/retirement', 'Build a retirement plan', 'long-term-planning retirement'],
  ['/news/taxes', 'Estimate US federal tax', 'tax-planning tax-deductions income-tax'],
  ['/news/taxes', 'Estimate US capital gains tax', 'capital-gains'],
  ['/tools/compound', 'Calculate compound growth', 'time-value-of-money'],
  ['/tools/portfolio-tracker', 'Track a portfolio', 'portfolio-management portfolio-service'],
  // Companies
  ['/screener', 'Screen stocks', 'stocks equity stock-market common-stock active-investing'],
  ['/screener', 'Screen ETFs', 'etf'],
  ['/tools/company-financials', 'Open company financials', 'fundamental-analysis company-analysis financial-analysis cash-flow-analysis cash'],
  ['/tools/research-score', 'Score a company', 'financial-ratios investment-research'],
  ['/markets/filings', 'Search SEC filings', 'sec initial-public-offering follow-on-offering'],
  // Economies and rates
  ['/world', 'Compare countries', 'economic-analysis economic-growth country-risk'],
  ['/tools/economic-indicators-heatmap', 'Compare inflation and jobs', 'price-stability employment'],
  ['/tools/interest-rates', 'Compare policy rates', 'policy-rate monetary-policy monetary-policy-goals monetary-policy-tools'],
  ['/macro-desk', 'See central bank decisions', 'central-banks federal-reserve european-central-bank bank-of-england'],
  ['/macro-desk', 'See yield curves', 'government-bonds'],
  ['/macro-desk', 'Research currency pairs', 'exchange-rates forex-market major-currency-pairs currency-pairs floating-exchange-rate carry-trade global-macro'],
  ['/markets/economic-data', 'Explore US rates and prices', 'treasury-bills'],
  ['/tools/currency', 'Convert a currency', 'foreign-exchange-services currency'],
  // Markets and trading
  ['/terminal', 'Open the Terminal', 'investment-and-trading financial-markets technical-analysis technical-indicators price trading-volume market-data trading financial-information-services'],
  ['/paper-trading', 'Practice with pretend money', 'trading-styles day-trading swing-trading position-trading discretionary-trading trade-execution'],
  ['/tools/strategy-backtester', 'Backtest a strategy', 'backtesting trend-following'],
  ['/quant-analyst', 'Test a strategy', 'trading-strategies systematic-trading algorithmic-trading quantitative-analysis mean-reversion'],
  ['/tools/correlation', 'Measure correlation', 'statistics-in-finance'],
  ['/tools/position-size', 'Calculate a position size', 'position-sizing risk-management risk-management-tools retail-forex'],
  ['/tools/portfolio-stress-test', 'Stress test a portfolio (Plus plan)', 'stress-test market-risk'],
  ['/tools/options', 'Model an option', 'options options-strategies'],
  ['/markets/volatility', 'Check volatility', 'volatility-trading'],
  ['/tools/margin', 'Calculate margin', 'margin-loan contract-for-difference'],
  ['/edge-radar/xauusd/', 'Research gold', 'gold precious-metals'],
  ['/edge-radar/btcusd/', 'Research Bitcoin', 'digital-assets cryptocurrency'],
  ['/markets/cot', 'See futures positioning', 'futures'],
  ['/markets/compare', 'Compare with a benchmark', 'market-index'],
  // Personal finance, second part
  [P + '/credit-score', 'Plan my credit use', 'credit-score'],
  [P + '/security-checkup', 'Check my security', 'fraud-protection'],
  [P + '/risk-profile', 'Find my risk profile', 'risk-profile'],
  [P + '/retirement-accounts', 'Judge a pension offer', 'pension defined-benefit-pension pension-rights'],
  [P + '/retirement-accounts', 'Check my 401(k) and IRA', 'provident-fund defined-contribution-pension pension-management'],
  [P + '/retirement-accounts', 'Check an annuity offer', 'annuity'],
  [P + '/estate-planner', 'Organize my estate papers', 'estate-planning will trust nomination'],
  // Corporate finance
  [C, 'Open the corporate finance models', 'corporate-finance'],
  [C + '/investment-appraisal', 'Calculate NPV and IRR', 'capital-budgeting capital-budgeting-methods net-present-value internal-rate-of-return payback-period profitability-index'],
  [C + '/investment-appraisal#sensitivity', 'Test what could go wrong', 'project-risk sensitivity-analysis scenario-analysis'],
  [C + '/cost-of-capital', 'Calculate WACC', 'cost-of-capital wacc cost-of-equity cost-of-debt capm'],
  [C + '/cost-of-capital#mix', 'Find the best debt level', 'capital-structure'],
  [C + '/leverage', 'Measure leverage', 'leverage operating-leverage financial-leverage'],
  [C + '/leverage#funding', 'Compare debt with shares', 'equity-funding debt-funding rights-issue leveraged-finance corporate-funding'],
  [C + '/leverage#recovery', 'See who gets paid', 'corporate-restructuring debt-restructuring bankruptcy'],
  [C + '/working-capital', 'Measure my cash cycle', 'working-capital accounts-payable short-term-funding liquidity-management cash-management working-capital-loan'],
  [C + '/working-capital#invoices', 'Sort unpaid invoices', 'accounts-receivable'],
  [C + '/working-capital#inventory', 'Size a stock order', 'inventory'],
  [C + '/working-capital#terms', 'Price an invoice advance', 'factoring trade-credit asset-based-lending'],
  [C + '/dividends-and-buybacks', 'Check a dividend', 'payout-policy cash-dividend retained-earnings'],
  [C + '/dividends-and-buybacks#buyback', 'Model a buyback', 'share-buyback'],
  [C + '/dividends-and-buybacks#split', 'Calculate a stock dividend', 'stock-dividend'],
  [C + '/company-valuation', 'Value a company', 'valuation-and-deals business-valuation discounted-cash-flow'],
  [C + '/company-valuation#peers', 'Compare with similar companies', 'valuation-multiples'],
  [C + '/company-valuation#assets', 'Value the assets', 'asset-based-valuation'],
  [C + '/mergers-and-lbo', 'Test a merger', 'corporate-deals mergers-and-acquisitions'],
  [C + '/mergers-and-lbo#lbo', 'Model a buyout', 'leveraged-buyout private-equity'],
  [C + '/business-budget', 'Forecast my cash', 'control-and-treasury fp-and-a financial-forecast corporate-budget corporate-treasury'],
  [C + '/business-budget#hedge', 'Test a hedge', 'hedging currency-hedging interest-rate-hedging commodity-hedging'],
  [C + '/startup-funding', 'Build a cap table', 'angel-investor venture-capital'],
  // Investing and specialized tools
  ['/tools/bond-calculator', 'Calculate a bond yield', 'bonds fixed-income corporate-bonds municipal-bonds agency-bonds coupon-types fixed-rate-bond zero-coupon-bond covered-bonds perpetual-bond foreign-bonds eurobond green-bonds floating-rate-note bond-market'],
  ['/tools/bond-calculator#linked', 'Compare with a fixed bond', 'inflation-linked-bonds'],
  ['/tools/bond-calculator#convertible', 'Check a convertible bond', 'convertible-bond exchangeable-bond'],
  ['/tools/performance-analytics', 'Measure risk and return', 'investment-performance sharpe-ratio sortino-ratio beta drawdown value-at-risk conditional-value-at-risk risk-and-return modern-portfolio-theory'],
  ['/tools/performance-analytics#capm', 'Calculate alpha', 'alpha'],
  ['/tools/fund-comparison', 'Compare funds', 'mutual-funds index-fund publicly-offered-funds investment-funds fund-units money-market-funds reit'],
  ['/tools/option-pricing', 'Price an option', 'black-scholes binomial-model pricing-models call-option put-option fx-options equity-derivatives stochastic-calculus'],
  ['/tools/option-pricing#monte-carlo', 'Run a simulation', 'monte-carlo-simulation exotic-options'],
  ['/tools/option-pricing#cap', 'Value a cap or swaption', 'interest-rate-cap interest-rate-floor swaption'],
  ['/tools/forwards-and-swaps', 'Calculate a fair price', 'forward-contract derivatives derivatives-market commodity-derivatives exchange-traded-derivatives underlying-asset'],
  ['/tools/forwards-and-swaps#currency', 'Price a currency forward', 'fx-forward fx-swap currency-swap non-deliverable-forward currency-derivatives parity-theories'],
  ['/tools/forwards-and-swaps#swap', 'Value a swap', 'swaps interest-rate-swap interest-rate-derivatives'],
  ['/tools/forwards-and-swaps#fra', 'Price a rate agreement', 'forward-rate-agreement'],
  ['/tools/forwards-and-swaps#cds', 'Read a credit spread', 'credit-default-swap credit-derivatives'],
  ['/tools/trading-bias-check', 'Check my habits', 'behavioral-finance behavioral-biases loss-aversion overconfidence-bias herding'],
  ['/tools/money-transfer-cost', 'Compare transfer costs', 'remittances cross-border-payments bank-transfer digital-payments payments banking-and-payments'],
  ['/tools/money-transfer-cost#cards', 'Calculate card fees', 'card-payments digital-wallets'],
  ['/tools/defi-calculator', 'Test a crypto yield', 'defi stablecoins blockchain'],
  ['/tools/islamic-finance', 'Compare Islamic contracts', 'islamic-finance islamic-banks'],
  ['/tools/islamic-finance#sukuk', 'Calculate a sukuk return', 'sukuk'],
  [P + '/loan-calculator', 'Check a flat-rate loan', 'microfinance finance-companies non-bank-lenders digital-lending peer-to-peer-lending'],
  // Public finance and the financial system
  ['/public-finance', 'Compare governments', 'public-finance levels-of-government central-government-finance fiscal-policy fiscal-rules budget-balance budget-surplus balanced-budget budget-deficit expansionary-fiscal-policy contractionary-fiscal-policy automatic-stabilizers'],
  ['/public-finance/government-debt', 'Explore government debt', 'public-debt domestic-debt sovereign-default external-debt multilateral-debt'],
  ['/public-finance/government-debt#path', 'Test a debt path', 'debt-sustainability'],
  ['/public-finance/government-budget', 'See where taxes come from', 'government-revenue direct-tax indirect-tax corporate-tax non-tax-revenue goods-and-services-tax value-added-tax customs-duty excise-tax government-grants'],
  ['/public-finance/government-budget', 'See where spending goes', 'government-spending government-budget revenue-expenditure capital-expenditure government-transfers public-sector-salaries government-interest-payments subsidies welfare public-infrastructure social-security'],
  ['/financial-system/banking-indicators', 'See banking indicators', 'banking deposit-taking-institutions commercial-banks retail-banking universal-banks savings-banks credit-risk'],
  ['/financial-system/money-and-rates', 'Follow money and rates', 'money-supply money-market overnight-lending term-money interbank-market bank-paper commercial-paper repo reverse-repo secured-money-market-funding quantitative-easing quantitative-tightening open-market-operations reserve-requirements short-term-debt financial-system'],
  ['/financial-system/capital-flows', 'Compare capital flows', 'international-finance balance-of-payments current-account-balance capital-account capital-flows fixed-exchange-rate reserve-assets trade-finance'],
  ['/financial-system/commodity-prices', 'See commodity prices', 'commodity-market commodities energy-market crude-oil refined-products natural-gas lng electricity-market coal-market metals-market base-metals agricultural-commodities grains livestock commodity-trading-types physical-commodity-trading paper-commodity-trading'],
  ['/financial-system', 'Find a regulator', 'financial-regulators global-standard-setters banking-regulation securities-regulation derivatives-regulation insurance-regulation pension-regulation self-regulatory-organizations multilateral-institutions financial-institutions consumer-financial-protection financial-stability anti-money-laundering payment-system-oversight accounting-standards financial-regulation-united-states financial-regulation-uk-and-europe financial-regulation-uk financial-regulation-european-union financial-regulation-switzerland financial-regulation-middle-east financial-regulation-uae financial-regulation-saudi-arabia financial-regulation-asia-pacific financial-regulation-singapore financial-regulation-hong-kong financial-regulation-japan financial-regulation-china financial-regulation-australia financial-regulation-india uae-capital-market-authority fsra dubai-crypto-regulation compliance occ fdic ncua finra cftc nfa cfpb state-insurance-regulators prudential-regulation-authority financial-conduct-authority payment-systems-regulator the-pensions-regulator european-banking-authority esma eiopa amla finma central-bank-of-the-uae difc dfsa adgm vara saudi-central-bank saudi-capital-market-authority monetary-authority-of-singapore hong-kong-monetary-authority securities-and-futures-commission insurance-authority financial-services-agency sesc-japan peoples-bank-of-china nfra-china csrc asic apra reserve-bank-of-india sebi irdai pfrda gift-city ifsca imf world-bank-group bank-for-international-settlements financial-stability-board basel-committee iosco iais cpmi fatf iasb']
].map(([url, action, terms]) => ({url, action, terms: terms.split(' ')}));

const PHASES = ['', 'Personal finance', 'Corporate finance', 'Public finance', 'Investment and trading', 'Financial system', 'Specialized fields'];
const planned = [
  [5, 'Bank by bank comparison', 'FDIC data for each insured bank, a new collector', 'credit-unions'],
  [6, 'ESG and carbon scores for companies and funds', 'A licensed ESG data source, which costs money', 'esg carbon-finance sustainable-finance'],
  [4, 'Hedge fund and private credit data', 'A licensed fund data source, which costs money', 'hedge-funds private-credit alternative-data']
].map(([phase, product, needs, terms]) => ({phase, product, needs, terms: terms.split(' ')}));

const byTerm = new Map(); for (const p of live) for (const t of p.terms) { if (byTerm.has(t)) throw Error(`Topic listed twice: ${t}`); byTerm.set(t, p); }
/* Coverage of one topic: {status: 'live' | 'planned' | 'reference', ...}. `places` are its positions on the map. */
function coverage({slug, places}) {
  if (byTerm.has(slug)) return {status: 'live', ...byTerm.get(slug)};
  const hit = planned.find(p => p.terms.includes(slug)) || planned.find(p => p.terms.some(t => t.endsWith('.') && places.some(id => ('.' + id + '.').includes('.' + t))));
  return hit ? {status: 'planned', ...hit} : {status: 'reference'};
}
module.exports = {live, planned, PHASES, coverage, product: slug => byTerm.get(slug) || null};
