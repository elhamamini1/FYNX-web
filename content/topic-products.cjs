'use strict';
/* What a reader can do with each Finance Map topic. Used for the button on every topic page (scripts/build-finance-terms.cjs) and for
 * the coverage matrix (docs/FINANCE-COVERAGE.md, written by scripts/build-coverage.cjs).
 * `live` lists only pages that work today: [address, words on the button, topics]. Several topics may share one product.
 * `planned` is what is still missing: [phase, product, what it needs first, topics or map branches]. A branch ends with a dot.
 * A topic in neither list, or in a "reference" row, is explained on its own page and needs no tool. */
const P = '/personal-finance';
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
  [P + '/investment-allocation', 'See what fees cost', 'mutual-funds index-fund publicly-offered-funds'],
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
  ['/world', 'Explore government debt', 'public-debt debt-sustainability'],
  ['/world', 'Compare current accounts', 'current-account-balance balance-of-payments'],
  ['/tools/economic-indicators-heatmap', 'Compare inflation and jobs', 'price-stability employment'],
  ['/tools/interest-rates', 'Compare policy rates', 'policy-rate monetary-policy monetary-policy-goals monetary-policy-tools'],
  ['/macro-desk', 'See central bank decisions', 'central-banks federal-reserve european-central-bank bank-of-england'],
  ['/macro-desk', 'See yield curves', 'bonds fixed-income government-bonds'],
  ['/macro-desk', 'Research currency pairs', 'exchange-rates forex-market major-currency-pairs currency-pairs floating-exchange-rate carry-trade global-macro'],
  ['/markets/economic-data', 'Explore US rates and prices', 'treasury-bills'],
  ['/tools/currency', 'Convert a currency', 'foreign-exchange-services currency'],
  // Markets and trading
  ['/terminal', 'Open the Terminal', 'investment-and-trading financial-markets technical-analysis technical-indicators price trading-volume market-data trading financial-information-services'],
  ['/paper-trading', 'Practice with pretend money', 'trading-styles day-trading swing-trading position-trading discretionary-trading trade-execution'],
  ['/tools/strategy-backtester', 'Backtest a strategy', 'backtesting trend-following'],
  ['/quant-analyst', 'Test a strategy', 'trading-strategies systematic-trading algorithmic-trading quantitative-analysis mean-reversion monte-carlo-simulation drawdown investment-performance'],
  ['/tools/correlation', 'Measure correlation', 'statistics-in-finance'],
  ['/tools/position-size', 'Calculate a position size', 'position-sizing risk-management risk-management-tools retail-forex'],
  ['/tools/portfolio-stress-test', 'Stress test a portfolio (Plus plan)', 'stress-test market-risk'],
  ['/tools/options', 'Model an option', 'options options-strategies call-option put-option'],
  ['/markets/volatility', 'Check volatility', 'volatility-trading'],
  ['/tools/margin', 'Calculate margin', 'margin-loan contract-for-difference'],
  ['/edge-radar/', 'Research a market', 'commodity-market commodities'],
  ['/edge-radar/xauusd/', 'Research gold', 'gold precious-metals'],
  ['/edge-radar/btcusd/', 'Research Bitcoin', 'digital-assets cryptocurrency'],
  ['/markets/cot', 'See futures positioning', 'futures'],
  ['/markets/compare', 'Compare with a benchmark', 'market-index']
].map(([url, action, terms]) => ({url, action, terms: terms.split(' ')}));

const PHASES = ['', 'Personal finance', 'Corporate finance', 'Public finance', 'Investment and trading', 'Financial system', 'Specialized fields'];
const planned = [
  [1, 'Credit score guide with a utilization and payment-history planner', 'Educational only. Reading a real score needs a bureau agreement.', 'credit-score'],
  [1, 'Fraud and account-security checkup', 'None', 'fraud-protection'],
  [1, 'Risk profile questionnaire', 'Must stay educational; matching products to a person is regulated advice.', 'risk-profile'],
  [1, 'Pension, 401(k), IRA and annuity planner', 'Yearly contribution limits from the IRS and other official sources', 'pension provident-fund annuity pension-management defined-benefit-pension defined-contribution-pension pension-rights'],
  [1, 'Estate organizer: documents, beneficiaries and FYNX Legacy', 'Legal review. Documents are more sensitive than any record kept today.', 'estate-planning will trust nomination'],
  [2, 'Investment appraisal: NPV, IRR, payback, profitability index and scenarios', 'None', 'corporate-finance capital-budgeting. capital-budgeting capital-budgeting-methods'],
  [2, 'Cost of capital and capital structure model', 'Risk-free rate and beta sources, or typed values', 'cost-of-capital wacc cost-of-equity cost-of-debt capital-structure. capital-structure leverage'],
  [2, 'Working capital dashboard', 'None', 'working-capital. working-capital liquidity-management corporate-treasury corporate-funding cash-management working-capital-loan trade-credit'],
  [2, 'Dividend and buyback analyzer', 'Existing SEC filings data', 'payout-policy. payout-policy'],
  [2, 'Company valuation: DCF, multiples and asset value', 'Existing SEC filings data', 'valuation-and-deals.valuation. business-valuation valuation-and-deals'],
  [2, 'Deal model: merger, LBO and restructuring', 'None', 'valuation-and-deals.deals. valuation-and-deals.restructuring. corporate-deals corporate-restructuring leveraged-finance'],
  [2, 'Corporate budget, forecast and hedging planner', 'None', 'control-and-treasury. fp-and-a control-and-treasury corporate-governance hedging'],
  [3, 'Government budget and debt explorer', 'Treasury Fiscal Data, IMF and World Bank datasets, with licenses checked', 'public-finance public-finance.'],
  [4, 'Performance and risk analytics: Sharpe, Sortino, alpha, beta, VaR', 'Price history license for the chosen markets', 'sharpe-ratio sortino-ratio alpha beta value-at-risk conditional-value-at-risk factor-investing modern-portfolio-theory capm risk-and-return'],
  [4, 'Bond calculator: price, yield and duration', 'None', 'fixed-rate-bond floating-rate-note zero-coupon-bond inflation-linked-bonds perpetual-bond corporate-bonds municipal-bonds agency-bonds coupon-types covered-bonds convertible-bond'],
  [4, 'Fund comparison', 'A licensed fund data source, which costs money', 'investment-funds fund-units money-market-funds reit hedge-funds private-equity'],
  [5, 'Institution and regulator directory', 'Official regulator pages, reviewed on a schedule', 'financial-institutions. institutions. regulators. financial-regulators financial-institutions global-standard-setters'],
  [5, 'Money market and funding rates dashboard', 'New York Fed and FRED data', 'money-market. money-market monetary-policy.tools. money-supply overnight-lending term-money interbank-market repo reverse-repo'],
  [5, 'Commodity and energy dashboard', 'EIA and USDA data, with licenses checked', 'commodity-market.'],
  [5, 'Futures, swap and forward pricing', 'None', 'derivatives forward-contract swaps derivatives-market. financial-instruments.derivatives. forex-market.'],
  [6, 'Quantitative lab: Black-Scholes, binomial and simulation', 'None', 'pricing-models black-scholes binomial-model stochastic-calculus time-series-analysis exotic-options'],
  [6, 'Balance of payments and capital flows explorer', 'IMF data, with license checked', 'international-finance capital-account capital-flows parity-theories fixed-exchange-rate'],
  [6, 'Bias self-check for traders', 'None', 'behavioral-finance behavioral-biases loss-aversion overconfidence-bias herding']
].map(([phase, product, needs, terms]) => ({phase, product, needs, terms: terms.split(' ')}));

const byTerm = new Map(); for (const p of live) for (const t of p.terms) { if (byTerm.has(t)) throw Error(`Topic listed twice: ${t}`); byTerm.set(t, p); }
/* Coverage of one topic: {status: 'live' | 'planned' | 'reference', ...}. `places` are its positions on the map. */
function coverage({slug, places}) {
  if (byTerm.has(slug)) return {status: 'live', ...byTerm.get(slug)};
  const hit = planned.find(p => p.terms.includes(slug)) || planned.find(p => p.terms.some(t => t.endsWith('.') && places.some(id => ('.' + id + '.').includes('.' + t))));
  return hit ? {status: 'planned', ...hit} : {status: 'reference'};
}
module.exports = {live, planned, PHASES, coverage, product: slug => byTerm.get(slug) || null};
