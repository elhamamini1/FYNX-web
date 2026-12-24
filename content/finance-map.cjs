'use strict';
/* The FYNX Finance Map: every branch on /finance-map, as an indented outline.
 * Two spaces = one level: division > box > topic > topic. "A, B" on a topic line is one row with two separate names,
 * so each name keeps its own link and can get its own page later. A box name is never split.
 * After an edit: npm run build:map, then npm run test:desk. */
const finance = `
Personal finance
  Income and budget
    Income
      Salary, business
      Rent, interest
      Dividends
    Budgeting
      Spending plan
      Cash flow
    Net worth
      Assets
      Liabilities
  Saving
    Emergency fund
    Goal saving
      Short-term
      Long-term
    Bank deposits
      Savings account
      FD, RD
  Borrowing
    Secured loans
      Home, auto
      Gold, property
    Unsecured loans
      Personal
      Credit card
    Education loan
    Credit score
    Debt repayment
  Protection
    Insurance
      Life
      Health
      Disability
      Property, motor
      Liability
    Fraud protection
  Personal investing
    Risk profile
    Asset allocation
    Products
      Stocks, bonds
      Mutual funds, ETF
      Gold
      Real estate
    Portfolio review
  Long-term planning
    Retirement
      Pension
      Provident fund
      Annuity
    Tax planning
      Deductions
      Capital gains
    Estate planning
      Will
      Trust
      Nomination
Corporate finance
  Capital budgeting
    Methods
      NPV, IRR
      Payback
      Profitability index
      Real options
    Project risk
      Sensitivity
      Scenarios
    Cost of capital
      WACC
      Cost of equity
      Cost of debt
  Capital structure
    Equity funding
      Angel, VC
      IPO
      Rights issue
    Debt funding
      Loans
      Bonds
      Commercial paper
    Hybrid funding
    Leverage
      Operating
      Financial
  Working capital
    Cash
    Inventory
    Receivables
    Payables
    Short-term funding
  Payout policy
    Cash dividend
    Stock dividend
    Share buyback
    Retained earnings
  Valuation and deals
    Valuation
      DCF
      Multiples
      Asset-based
    Deals
      M&A
      LBO
      Joint venture
      Spin-off
    Restructuring
      Debt
      Bankruptcy
  Control and treasury
    Planning (FP&A)
      Forecast
      Budget
    Analysis
      Ratios
      Cash flow
    Treasury
      Liquidity
      Funding
    Hedging
      FX, rates
      Commodity
    Governance
Public finance
  Government revenue
    Direct tax
      Income tax
      Corporate tax
      Property tax
    Indirect tax
      GST, VAT
      Customs
      Excise
    Non-tax
      Fees, fines
      PSU dividends
      Asset sales
  Government spending
    Revenue spending
      Salaries
      Interest
      Subsidies
    Capital spending
      Infrastructure
      Defense assets
    Transfers
      Welfare
      Grants
  Budget
    Balance
      Surplus
      Balanced
      Deficit
    Process
      Planning
      Approval
      Execution
    Public audit
  Public debt
    Domestic debt
      Bonds
      T-bills
    External debt
      Multilateral
      Foreign bonds
    Debt sustainability
    Sovereign default
  Fiscal policy
    Expansionary
    Contractionary
    Automatic stabilizers
    Fiscal rules
  Levels and funds
    Levels
      Central
      State
      Local
    Public funds
      Sovereign wealth
      Social security
    Public-private (PPP)
    Privatization
Investment and trading
  Asset classes
    Equity
    Fixed income
    Cash
    Currency
    Commodities
    Real estate
    Alternatives
      Hedge funds
      Private equity
      Private credit
      Venture capital
    Digital assets
  Analysis
    Fundamental
      Company
      Industry
      Economy
    Technical
      Price, volume
      Indicators
    Quantitative
      Statistics
      Backtesting
    Alternative data
  Portfolio management
    Diversification
    Asset allocation
    Active, passive
    Factor investing
    Rebalancing
    Performance
      Sharpe, Sortino
      Alpha, beta
      Drawdown
  Trading styles
    Scalping
    Intraday
    Swing
    Position
    Systematic
      Algorithmic
      High-frequency
    Discretionary
  Strategies
    Long-short
    Arbitrage
    Trend following
    Mean reversion
    Market making
    Event-driven
    Global macro
    Volatility, options
    Carry
  Risk management
    Risk types
      Market
      Credit
      Liquidity
      Operational
      Model
    Tools
      VaR, CVaR
      Stress test
      Position sizing
      Hedging
Financial system
  Markets
    Money
    Capital: equity
    Capital: debt
    Forex
    Derivatives
    Commodity
    Private markets
    Insurance
    Digital assets
  Institutions
    Central banks
    Multilateral bodies
    Deposit-taking
    Funds
    Insurance, pension
    Intermediaries
    Infrastructure
    Captives, SPVs
  Instruments
    Cash, deposits
    Debt, loans
    Equity
    Fund units
    Hybrid
    Securitized
    Structured
    Derivatives
      Forwards
      Futures
      Options
      Swaps
    Insurance claims
  Services
    Banking
    Payments
    Lending
    Investment bank
    Trading, broking
    Asset, wealth
    Insurance
    Clearing, custody
    Ratings, data
  Regulators
    Global standards
    Banking
    Securities
    Derivatives
    Insurance
    Pension
    Self-regulatory
  Monetary policy
    Goals
      Price stability
      Growth, jobs
    Tools
      Policy rate
      Open market ops
      Reserve ratios
      QE, QT
    Money supply
Specialized fields
  International finance
    Exchange rates
      Fixed, floating
      Parity theories
    Payments balance
      Current account
      Capital account
    Capital flows
    Trade finance
    Country risk
  Quantitative finance
    Pricing models
      Black-Scholes
      Binomial
      Monte Carlo
    Stochastic calculus
    Time series
    Machine learning
    Microstructure
  Behavioral finance
    Biases
      Loss aversion
      Overconfidence
      Herding
    Market anomalies
    Bubbles, crashes
  Finance theory
    Time value (TVM)
    Risk and return
    Portfolio theory
    CAPM, APT
    Market efficiency
    Agency theory
  Fintech and digital
    Digital payments
    Digital lending
    Robo-advisory
    Blockchain
      DeFi
      Tokenization
    CBDC
    Insurtech
    Regtech
  Ethical and social
    Islamic finance
      Sukuk
      Takaful
    Sustainable
      ESG
      Green bonds
      Carbon finance
    Microfinance
    Impact investing
    Development aid
`;
const system = `
Financial markets
  Money market
    Government
      Treasury bills
    Interbank
      Overnight, term
      Offshore (Eurodollar)
    Bank paper
      Certificate of deposit
      Bankers' acceptance
    Corporate
      Commercial paper
    Secured
      Repo, reverse repo
  Capital market
    Equity
      Primary
        IPO, follow-on
        Rights issue
        Private placement
      Secondary
        Exchange, OTC
        Dark pools
    Debt
      Sovereign
      Agency, municipal
      Corporate
      Eurobond, foreign
      Sukuk
      Syndicated loans
      Securitized
  Forex market
    Segment
      Spot
      Outright forward
      FX swap
      Currency swap
      FX options
      NDF
    Pairs
      Major, cross, exotic
    Level
      Interbank
      Institutional
      Retail
  Derivatives market
    Exchange-traded
      Futures
      Options
    OTC
      Forwards
      Swaps
      Exotic options
    Underlying
      Equity, rates
      Currency, credit
      Commodity, volatility
  Commodity market
    Metals
      Precious
      Base
    Energy
      Oil, products
      Gas, LNG
      Power, coal
    Agriculture
      Grains, softs
      Livestock
    Trading type
      Physical, paper
  Other markets
    Private markets
      Private equity
      Venture capital
      Private credit
    Insurance
      Reinsurance
      Cat bonds (ILS)
    Real estate
    Carbon, freight
    Digital assets
Financial institutions
  Central and multilateral
    Central banks
    Global bodies
      IMF
      World Bank Group
      BIS
    Development banks
      Multilateral
      National
  Deposit-taking
    Commercial banks
      Retail, corporate
      Universal
    Savings banks
    Cooperative
      Coop banks
      Credit unions
    Building societies
    Islamic banks
    Digital banks
    Private banks
  Funds
    Money market funds
    Public funds
      Mutual, index
      ETF
      REIT
    Private funds
      Hedge funds
      Private equity
      Venture capital
      Private credit
    Fund of funds
  Insurance and pension
    Life insurers
    Non-life insurers
    Health insurers
    Reinsurers
    Pension funds
      Defined benefit
      Defined contribution
  Other intermediaries
    Investment banks
    Trading
      Broker-dealers
      Market makers
      Prop, HFT firms
    Lenders
      Finance companies
      Leasing, factoring
      Microfinance
      P2P, fintech
    Securitization vehicles
    Clearing houses (CCP)
  Auxiliary and captive
    Infrastructure
      Exchanges
      Depositories
      Payment systems
    Support
      Asset managers
      Brokers, advisors
      Custodians
      Fund admins
      Rating agencies
    Captive
      Holding companies
      SPVs
      Family offices
    Sovereign funds
Financial instruments
  Cash and deposits
    Currency
      Notes, coins
    Demand deposits
      Current
      Savings
    Time deposits
      Fixed (FD)
      Recurring (RD)
      Notice deposit
    Reserve assets
      Monetary gold
      SDR (IMF)
  Debt
    Short-term
      Treasury bills
      Commercial paper
      CD
    Bonds
      Government, municipal
      Corporate, covered
      Eurobond, Sukuk
      Green
    Coupon type
      Fixed, floating
      Zero, inflation-linked
    Loans
      Term, revolving
      Mortgage
      Syndicated
      Repo
    Trade credit
  Equity and fund units
    Shares
      Common
      Preference
    Unlisted equity
    Depository receipts
      ADR, GDR
    Entitlements
      Rights, warrants
    Fund units
      Mutual fund, ETF
      REIT
      Hedge fund
  Hybrid and structured
    Hybrid
      Convertible
      Exchangeable
      Perpetual
      CoCo (AT1)
    Securitized
      RMBS, CMBS
      ABS
      CDO, CLO
    Structured
      Equity-linked
      Credit-linked
      Principal protected
      ETN
  Derivatives
    Forwards
      FX, FRA
    Futures
    Options
      Call, put
      Exotic
      Swaption
      Cap, floor
    Swaps
      Interest rate
      Currency
      Credit default
      Total return
      Variance
    CFD
    Employee options
  Insurance, pension, digital
    Insurance claims
      Life policy
      Non-life policy
      Annuity
    Pension rights
    Guarantees
    Digital
      Crypto
      Stablecoins
      Tokenized assets
Financial services
  Banking and payments
    Deposit taking
      Savings, current
      FD, RD
    Payments
      Cards, wallets
      Bank transfer
      Cross-border
    Trade finance
      Letter of credit
      Guarantee
    FX, remittance
    Cash management
  Lending and credit
    Retail
      Mortgage, auto
      Personal
      Credit card
    Business
      Working capital
      Term loan
      Project finance
    Asset-based
      Leasing
      Factoring
    Securities-based
      Margin
      Lombard loan
  Investment banking
    Capital raising
      ECM, DCM
      Loan syndication
    Underwriting
    Advisory
      M&A
      Restructuring
    Securitization
    Leveraged finance
  Trading and broking
    Broking
      Full service
      Discount
      Prime brokerage
    Execution
      DMA, algo
      Market making
    Securities lending
    Research
  Asset and wealth
    Asset management
      Active, passive
      Alternatives
    Wealth management
      Portfolio
      Estate, tax planning
    Advisory
      Human, robo
    Pension management
  Insurance and support
    Insurance
      Underwriting
      Claims, broking
    Post-trade
      Clearing
      Settlement
      Custody
    Fund services
      Administration
      Audit
    Information
      Ratings, index
      Market data
    Risk, compliance
Regulators
  Global standard setters
    Stability
      FSB
    Banking
      Basel Committee
    Securities
      IOSCO
    Insurance
      IAIS
    Payments
      CPMI
    Anti-money laundering
      FATF
    Accounting
      IASB (IFRS)
  United States
    Banking
      Federal Reserve
      OCC, FDIC
      NCUA
    Securities
      SEC
      FINRA (self-reg.)
    Derivatives
      CFTC
      NFA (self-reg.)
    Consumer
      CFPB
    Insurance
      State regulators
  UK and Europe
    UK
      Bank of England, PRA
      FCA
      PSR (to join FCA)
      Pensions Regulator
    European Union
      ECB (banks)
      EBA
      ESMA (securities)
      EIOPA (insurance)
      AMLA
    Switzerland
      FINMA
  Middle East
    UAE federal
      Central Bank (CBUAE)
      CMA (earlier SCA)
    Dubai DIFC
      DFSA
    Abu Dhabi ADGM
      FSRA
    Dubai crypto
      VARA
    Saudi Arabia
      SAMA, CMA
  Asia-Pacific
    Singapore
      MAS
    Hong Kong
      HKMA, SFC, IA
    Japan
      FSA, SESC
    China
      PBOC
      NFRA, CSRC
    Australia
      ASIC, APRA
  India
    Banking
      RBI
    Securities
      SEBI
    Insurance
      IRDAI
    Pension
      PFRDA
    GIFT City
      IFSCA
`;
const slug = s => s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function parse(text, prefix) {
  const top = [], stack = [];
  for (const line of text.split('\n').filter(l => l.trim())) {
    const depth = line.match(/^ */)[0].length / 2, label = line.trim(), parent = stack[depth - 1];
    if (!Number.isInteger(depth) || (depth && !parent)) throw new Error('Finance map: bad indent at "' + label + '"');
    const base = parent ? parent.id : prefix, names = depth < 2 ? [label] : label.split(', ');
    const node = {names: names.map(name => ({name, id: [base, slug(name)].filter(Boolean).join('.')})), children: []};
    node.id = node.names[0].id;
    (parent ? parent.children : top).push(node); stack.length = depth; stack[depth] = node;
  }
  return top;
}
module.exports = {
  name: 'FYNX Finance Map', path: '/finance-map', slug,
  maps: [
    {key: 'finance', id: 'finance', root: 'Finance', tab: 'All of finance', divisions: parse(finance, '')},
    {key: 'system', id: 'system', root: 'Global financial system', tab: 'Financial system, deeper', divisions: parse(system, 'system')}
  ],
  // Names on the first map that open a whole branch of the deeper one.
  deeper: {
    'financial-system': 'system', 'financial-system.markets': 'system.financial-markets', 'financial-system.institutions': 'system.financial-institutions',
    'financial-system.instruments': 'system.financial-instruments', 'financial-system.services': 'system.financial-services', 'financial-system.regulators': 'system.regulators',
    'financial-system.markets.capital-equity': 'system.financial-markets.capital-market.equity', 'financial-system.markets.capital-debt': 'system.financial-markets.capital-market.debt'
  },
  alias: {'system.financial-markets.capital-market.equity': 'the stock market', 'financial-system.markets.capital-equity': 'the stock market', 'system.financial-markets.capital-market.debt': 'the bond market', 'financial-system.markets.capital-debt': 'the bond market'}
};
