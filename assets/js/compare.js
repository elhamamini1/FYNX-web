/* Compare public U.S. product terms with reader-supplied quotes.
 * Snapshot APYs are base rates only. Update the date together with every
 * yield and minimum below after checking the linked first-party disclosures. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const M = node ? require('./money/core.js') : root.FynxMoney;
  const P = node ? require('./property-calc.js') : root.FynxPropertyCalc;
  const {checked, expires, ratesValid, rateFor, terms} = node ? require('./compare-rates.js') : root.FynxCompareRates;
  const source = (id, name, url, feature, check, terms = {}) =>
    ({id, name, url, feature, check, observed: '2026-12-29', ...terms});
  // Keep static product observations separate from expiring deposit yields.
  // Never apply example, promotional, tiered or quote-only fees to a reader's scenario.
  const profile = (id, name, url, feature, check, minimumAssets) =>
    source(id, name, url, feature, check, {observed: '2026-12-31', minimumAssets});
  const providers = {
    business: [
      profile('bofa', 'Bank of America', 'https://www.bankofamerica.com/smallbusiness/business-financing/unsecured-business-loans/',
        'The unsecured business loan has equal monthly payments over one to five years. The listed origination fee is $150.',
        'Check the credit criteria. The bank lists two years under current ownership and $100,000 in prior-year business revenue as minimums.'),
      profile('usbank', 'U.S. Bank', 'https://www.usbank.com/business-banking/business-lending/business-loans.html',
        'Quick Loans include unsecured borrowing up to $50,000. The bank also lists larger business term loans.',
        'Ask a banker which product fits the amount. Confirm a fixed monthly schedule, any guarantee and all closing fees.')
    ],
    'business-banking': [
      profile('chase', 'Chase', 'https://www.chase.com/business/banking/checking/business-complete-banking',
        'Business Complete Banking includes digital invoicing and check monitoring. A $2,000 minimum daily ending balance is one way to waive the $15 monthly fee.',
        'Ask the branch about other waivers and check separate card processing and wire fees.'),
      profile('wells', 'Wells Fargo', 'https://www.wellsfargo.com/biz/checking/',
        'Initiate Business Checking includes mobile deposit and bill pay. A $2,000 minimum daily balance is one way to waive the $15 monthly fee.',
        'Check the fee period and combined balance rules. Price cash deposits and transactions above any allowance.')
    ],
    payments: [
      profile('square', 'Square', 'https://squareup.com/us/en/pricing',
        'Square Free lists online processing at 3.3% plus $0.30 per payment. The advertised plan has no monthly location charge.',
        'In-person payments use different pricing. Check the plan and sales channel for each location.'),
      profile('stripe', 'Stripe', 'https://stripe.com/us/pricing',
        'Standard online processing for a successful domestic card payment lists a 2.9% fee plus $0.30.',
        'Ask about custom pricing, foreign cards and optional services. Reconcile disputes and refunds separately.')
    ],
    software: [
      profile('intuit', 'Intuit QuickBooks', 'https://quickbooks.intuit.com/pricing/',
        'QuickBooks plans include income and expense tracking. The number of users and access to priority support vary by plan.',
        'Check whether the people handling payroll, reports and invoices need extra access. Price payment processing separately.'),
      profile('xero', 'Xero', 'https://www.xero.com/us/pricing-plans/',
        'U.S. plans list no per-user license fees. The pricing page links to Xero Central for help.',
        'Check invoice and bill limits on the chosen tier and the monthly charge after any introductory discount.')
    ],
    platforms: [
      profile('schwab', 'Schwab thinkorswim', 'https://www.schwab.com/trading/thinkorswim',
        'The charting tools include technical studies and drawing tools. The paperMoney simulation runs across thinkorswim platforms.',
        'Compare web and desktop features. Confirm account permissions and data subscriptions before relying on a simulated workflow.'),
      profile('fidelity', 'Fidelity Trader+', 'https://www.fidelity.com/investing/trading-platforms',
        'Fidelity Trader+ includes customizable layouts, real-time quotes and options research. Platforms include mobile, web and desktop.',
        'The desktop version requires a Windows or Mac download. Check trading fees separately.')
    ],
    exchanges: [
      profile('coinbase', 'Coinbase', 'https://help.coinbase.com/en/coinbase/trading-and-funding/pricing-and-fees/fees',
        'Simple orders include a spread. The U.S. trade details show the fee and spread before you submit an order.',
        'Check the preview for your funding method and region. Sending funds off the platform may add a network charge.'),
      profile('kraken', 'Kraken', 'https://www.kraken.com/features/fee-schedule',
        'The fee schedule separates instant purchases from other order types. Instant purchase prices include a variable spread.',
        'Check the small-order fee, funding charge and state availability. A trading fee waiver can still leave a spread.')
    ],
    wallets: [
      profile('metamask', 'MetaMask', 'https://metamask.io/',
        'The wallet offers token swaps across multiple networks. Some services depend on region.',
        'Confirm the network and token contract independently. Check both the swap quote and network cost before signing.'),
      profile('trust', 'Trust Wallet', 'https://trustwallet.com/',
        'The self-custody wallet runs on mobile and in a browser. Its site links to a support center.',
        'Check the recovery process and third-party charges. Never share recovery words with anyone offering support.')
    ],
    ira: [
      profile('schwab', 'Charles Schwab', 'https://www.schwab.com/ira/traditional-ira',
        'The traditional IRA has no minimum opening deposit. Schwab offers retirement planning calculators.',
        'Check investment minimums and the conditions on commission-free online equity trades.'),
      profile('fidelity', 'Fidelity', 'https://www.fidelity.com/retirement-ira/traditional-ira',
        'The self-directed traditional IRA has no opening fee or minimum. A managed option is also available.',
        'Confirm which service you are pricing. Managed accounts can add advisory fees.')
    ],
    robo: [
      profile('fidelity', 'Fidelity Go', 'https://www.fidelity.com/managed-accounts/fidelity-go/overview',
        'Automated mutual fund investing starts at $10. At $25,000 the service adds financial coaching.',
        'The advisory fee moves from zero below $25,000 to 0.35% per year at or above that balance. Check the tier for your full account.', 10),
      profile('schwab', 'Schwab Intelligent Portfolios', 'https://www.schwab.com/intelligent-portfolios',
        'The program automatically rebalances and lists a $5,000 starting minimum. It charges no advisory fee.',
        'Include ETF expenses. A required cash allocation can also affect returns and generates revenue for Schwab Bank.', 5000)
    ],
    wealth: [
      profile('fidelity', 'Fidelity Wealth Services', 'https://www.fidelity.com/wealth-management/overview',
        'The program offers financial planning with professional portfolio management. The listed account investment minimum is $50,000.',
        'Access to a dedicated advisor has separate criteria. Confirm the managed assets, fees and which decisions remain yours.', 50000),
      profile('schwab', 'Schwab Wealth Advisory', 'https://www.schwab.com/wealth-advisory',
        'A team supports the advisory relationship. The program is non-discretionary, so you retain investment decisions.',
        'Ask a financial consultant for the current minimum, fee schedule and a list of services outside the agreement.')
    ],
    advisors: [
      profile('merrill', 'Merrill Guided Investing', 'https://www.merrilledge.com/investing/merrill-guided-investing',
        'The advisor version includes individual planning and an online dashboard. Its investment minimum is $20,000 for growth and $50,000 for income strategies.',
        'The advisor version lists a 0.85% annual program fee. Check strategy minimums, fund costs and any other charges.', 20000),
      profile('vanguard', 'Vanguard Personal Advisor Select', 'https://investor.vanguard.com/advice/personal-financial-advisor',
        'A dedicated financial planner helps develop the investment strategy. The listed minimum is $500,000 in enrolled assets.',
        'The published annual advisory charge is $30 per $10,000. Check eligible assets and add underlying fund expenses separately.', 500000)
    ],
    savings: [
      source('marcus', 'Marcus', 'https://www.marcus.com/us/en/savings/high-yield-savings',
        'Online Savings has no minimum deposit or account fees.', 'The APY can change. Check balance limits and transfer timing.'),
      source('sallie', 'Sallie Mae', 'https://www.salliemae.com/savings/high-yield-savings-account/',
        'High-Yield Savings has no minimum balance or monthly maintenance fee.', 'The rate can change. Outgoing wires cost $20 each.'),
      source('bask', 'Bask Bank', 'https://baskbank.com/products/interest-savings-account',
        'Interest Savings has no monthly account fee or minimum balance.', 'This base rate excludes bonuses. Check funding deadlines.'),
      source('ally', 'Ally', 'https://www.ally.com/bank/online-savings-account/',
        'Separate savings goals into buckets while earning interest together.', 'Ally limits certain withdrawals and transfers to ten per statement cycle.'),
      source('capital', 'Capital One', 'https://www.capitalone.com/bank/savings-accounts/online-performance-savings-account/',
        '360 Performance Savings compounds monthly with no minimum balance.', 'Check the variable APY before each deposit.')
    ],
    cd: [
      source('marcus', 'Marcus', 'https://www.marcus.com/us/en/savings/high-yield-cds',
        'High-Yield CD requires at least $500 to earn the quoted APY.', 'Verify the rate when funding. Early principal withdrawals incur penalties.', {min: 500}),
      source('sallie', 'Sallie Mae', 'https://www.salliemae.com/savings/certificates-of-deposit/',
        'CDs earn interest daily and credit it monthly. Maintain $2,500 or more.', 'An early withdrawal can cost you interest.', {min: 2500}),
      source('bask', 'Bask Bank', 'https://baskbank.com/products/certificates-of-deposit',
        'Bask requires an opening deposit of at least $1,000 within ten business days.', 'Review early withdrawal penalties and rollover rates.', {min: 1000}),
      source('ally', 'Ally', 'https://www.ally.com/bank/high-yield-cd/',
        'High Yield CDs compound daily with no minimum opening deposit.', 'Review automatic renewal and the penalty for your specific term.'),
      source('capital', 'Capital One', 'https://www.capitalone.com/bank/cds/online-cds/',
        '360 CDs fix the rate for the selected term with no minimum deposit.', 'Check the early withdrawal rules if you may need the money sooner.')
    ],
    'money-market': [
      source('sallie', 'Sallie Mae', 'https://www.salliemae.com/savings/money-market-account/',
        'Check writing with no minimum balance or monthly maintenance fee.', 'Confirm the variable APY and which transfers have fees.'),
      source('ally', 'Ally', 'https://www.ally.com/bank/money-market-account/',
        'A debit card, checks and unlimited ATM withdrawals offer flexibility.', 'Certain other withdrawals and transfers have a combined limit of ten per statement cycle.'),
      source('synchrony', 'Synchrony', 'https://www.synchrony.com/banking/products/money-market-account',
        'No opening minimum, monthly fee or minimum balance.', 'Check available withdrawal methods and any limits before moving funds.')
    ],
    checking: [
      source('ally', 'Ally', 'https://www.ally.com/bank/interest-checking-account/',
        'Spending Account reimburses up to $10 in eligible U.S. ATM fees each statement cycle.', 'No branches. Check cash deposit options and ATM locations.'),
      source('capital', 'Capital One', 'https://www.capitalone.com/bank/checking-accounts/online-checking-account/',
        '360 Checking offers a debit card and fee-free withdrawals at participating ATMs.', 'Check network coverage near your home and work.')
    ],
    cards: [
      source('capital', 'Capital One', 'https://www.capitalone.com/credit-cards/quicksilver/',
        'Quicksilver earns 1.5% on purchases with no annual fee.', 'Confirm the exact card version and the interest rate after promotions.', {base: 1.5, dining: 1.5}),
      source('chase', 'Chase', 'https://creditcards.chase.com/cash-back-credit-cards/freedom/unlimited',
        'Freedom Unlimited earns 3% on eligible dining and 1.5% on ordinary purchases with no annual fee.', 'Check category eligibility. We omit bonus rates on travel and drugstores.', {base: 1.5, dining: 3})
    ],
    mortgage: [
      source('chase', 'Chase', 'https://www.chase.com/personal/mortgage/mortgage-rates',
        'The published purchase example identifies the ZIP code, loan size and discount points.', 'Ask for the same quote without points and compare cash due at closing.'),
      source('wells', 'Wells Fargo', 'https://www.wellsfargo.com/mortgage/rates/',
        'Request a personalized rate and payment estimate.', 'Match the lock date, term and points before comparing two loan estimates.')
    ],
    personal: [
      source('happen', 'Happen Bank', 'https://www.happen.com/personal-loan',
        'Checking the rate uses a soft credit inquiry.', 'Review the origination fee. It can change how much cash you receive.'),
      source('wells', 'Wells Fargo', 'https://www.wellsfargo.com/personal-loans/',
        'Fixed rates with no origination fee or prepayment penalty.', 'Personal loans are for existing customers. Check eligibility for autopay discounts.')
    ],
    student: [
      source('sallie', 'Sallie Mae', 'https://www.salliemae.com/student-loans/undergraduate-student-loans/',
        'Private undergraduate loans include an in-school interest payment option.', 'Deferral can increase the balance due after the grace period.'),
      source('sofi', 'SoFi', 'https://www.sofi.com/private-student-loans/undergraduate-loans/',
        'Private student loan options include partial payments and deferral.', 'Check unpaid interest and the conditions for releasing a cosigner.')
    ],
    auto: [
      source('bofa', 'Bank of America', 'https://www.bankofamerica.com/auto-loans/',
        'Review financing for a new or used car and search the authorized dealer network.', 'Confirm that the vehicle and dealer qualify.'),
      source('capital', 'Capital One', 'https://www.capitalone.com/cars/',
        'Auto Navigator combines prequalification with vehicle and dealer search.', 'Match the final vehicle price, down payment and any dealer extras.')
    ],
    insurance: [
      source('geico', 'GEICO', 'https://www.geico.com/auto-insurance/',
        'Get a personalized auto quote and check bundling discounts.', 'Verify limits and whether a discount lasts after renewal.'),
      source('progressive', 'Progressive', 'https://www.progressive.com/auto/',
        'Snapshot can take driving habits into account when pricing coverage.', 'Check which driving data is collected and how it affects your rate.')
    ],
    life: [
      source('state', 'State Farm', 'https://www.statefarm.com/insurance/life/term-life',
        'Select Term offers 10, 20 and 30 years of coverage.', 'Keeping the policy after the initial term can raise the premium.'),
      source('progressive', 'Progressive', 'https://www.progressive.com/life-insurance/term-life-insurance/',
        'Some states offer flexible term coverage with benefit adjustments.', 'Confirm state availability, qualifying events, insurer and policy limits.')
    ],
    debt: [
      source('greenpath', 'GreenPath', 'https://www.greenpath.com/resources-tools/faq/',
        'The debt management program combines repayment with financial education. Rate reductions require creditor approval.', 'Ask about fees and what happens to interest rates if a debt leaves the plan.'),
      source('mmi', 'Money Management International', 'https://www.moneymanagement.org/debt-management/faq',
        'A counselor reviews income, spending and debts to build a repayment schedule.', 'Request setup and monthly fees for your state and debt amount. Confirm which creditors will participate.')
    ],
    credit: [
      source('annualcreditreport', 'AnnualCreditReport.com', 'https://www.annualcreditreport.com/gettingReports.action',
        'Request free weekly reports from Equifax, Experian and TransUnion in one place.', 'You review the reports yourself. Check each bureau separately for errors.', {monthly: 0}),
      source('experian', 'Experian', 'https://www.experian.com/credit/credit-monitoring/',
        'Free monitoring alerts you to new inquiries and account changes on your Experian credit file.', 'Check the other bureaus separately. A lender may use a different scoring model.', {monthly: 0}),
      source('myfico', 'myFICO', 'https://www.myfico.com/products/fico-score-plans',
        'Subscription plans offer credit monitoring and FICO score updates.', 'Check bureau coverage, update frequency, monthly renewal and cancellation terms for the tier you choose.')
    ],
    tax: [
      source('irs', 'IRS Free File', 'https://www.irs.gov/file-your-taxes-for-free',
        'Eligible filers can prepare federal returns through a Free File partner. State filing depends on the partner.', 'Check current filing dates and income, age and state requirements. Start through the IRS site.', {federal: 0}),
      source('freetaxusa', 'FreeTaxUSA', 'https://www.freetaxusa.com/pro/',
        'Self-preparation includes federal filing. Optional Pro Support adds access to tax professionals.', 'Check state return fees and add the support upgrade only if you want it.', {federal: 0}),
      source('hrblock', 'H&R Block', 'https://www.hrblock.com/online-tax-filing/',
        'Online filing has different levels of support and form coverage.', 'Confirm your return qualifies for the chosen tier and check state fees before submitting.')
    ],
    home: [
      source('state', 'State Farm', 'https://www.statefarm.com/insurance/homeowners/home-insurance-coverage',
        'Coverage can include dwelling repairs, belongings and extra living costs after a covered loss.', 'Review rebuilding limits and report renovations that change replacement cost.'),
      source('progressive', 'Progressive', 'https://www.progressive.com/homeowners/',
        'The quote includes options for the structure, personal property and loss of use.', 'An affiliate or another insurer may provide coverage. Check whose contract applies.')
    ],
    renters: [
      source('state', 'State Farm', 'https://www.statefarm.com/insurance/renters/coverage-options',
        'Coverage can extend to belongings temporarily kept away from the rental.', 'Check storage restrictions and item limits for valuables.'),
      source('progressive', 'Progressive', 'https://www.progressive.com/renters-insurance/',
        'Personal property and loss of use are separate parts of a renters policy.', 'Check how belongings are valued and how long temporary housing expenses are covered.')
    ],
    pet: [
      source('embrace', 'Embrace', 'https://www.embracepetinsurance.com/coverage/faq',
        'The deductible is annual. The maximum reimbursement applies to a policy year.', 'Ask what medical history is needed and which conditions or treatments are excluded.'),
      source('aspca', 'ASPCA Pet Health Insurance', 'https://www.aspcapetinsurance.com/research-and-compare/pet-insurance-basics/how-does-pet-insurance-work/',
        'Accident and illness plans combine a deductible, reimbursement percentage and annual limit.', 'Check preventive care separately. Confirm the order used to apply the deductible and reimbursement percentage.')
    ],
    travel: [
      source('allianz', 'Allianz Travel Insurance', 'https://www.allianztravelinsurance.com/travel/trip-cancellation/covered-reasons-explained.htm',
        'Trip cancellation coverage depends on the reasons listed in your plan.', 'Check time limits for purchasing coverage and any waiver for pre-existing conditions.'),
      source('travelguard', 'Travel Guard', 'https://www.travelguard.com/travel-insurance/benefits/trip-cancellation-insurance',
        'Some plans offer a separate option to cancel for any reason.', 'Check the cancellation deadline, evidence needed and reimbursement percentage for the event you are modeling.')
    ],
    warranty: [
      source('ahs', 'American Home Shield', 'https://www.ahs.com/plans/shieldgold/',
        'ShieldGold includes kitchen and laundry appliances as well as home systems.', 'Read the service fee, coverage limits and exclusions for modifications.'),
      profile('firstam', 'First American', 'https://www.firstam.com/',
        'Home warranty coverage can include heating, plumbing and appliances. See Home Warranty on the provider site.',
        'Ask for a local sample contract. Check which appliances require a separate add-on and confirm the service fee before ordering.')
    ],
    brokers: [
      source('schwab', 'Charles Schwab', 'https://www.schwab.com/pricing',
        'Online listed stock and ETF commissions are $0. Standard online options cost $0.65 per contract.', 'Over-the-counter shares and broker assistance have separate charges.', {contract: 0.65}),
      source('fidelity', 'Fidelity', 'https://www.fidelity.com/trading/commissions-margin-rates',
        'Online U.S. equity trades have $0 commission. Certain small buy-to-close options orders have no fee.', 'Confirm contract fees for your specific order and any margin interest.')
    ]
  };

  const types = {savings: 'deposit', checking: 'checking', cd: 'deposit', 'money-market': 'deposit', cards: 'cards',
    business: 'loan', 'business-banking': 'businessBank', payments: 'processing', software: 'software',
    platforms: 'brokers', exchanges: 'exchange', wallets: 'wallet', ira: 'management', robo: 'management',
    wealth: 'management', advisors: 'management',
    mortgage: 'loan', personal: 'loan', student: 'loan', auto: 'loan', insurance: 'insurance', life: 'life', brokers: 'brokers',
    debt: 'debt', credit: 'credit', tax: 'tax', home: 'property', renters: 'property', travel: 'travel', pet: 'pet', warranty: 'warranty'};
  const guides = {
    business: ['Compare fixed-rate, fully amortizing business term loans only. Exclude credit lines, balloon payments and revenue-based repayment.', 'Review ways to raise capital', '/corporate-finance/raising-capital'],
    'business-banking': ['Price the same year of account activity. Count the months you expect to miss the fee waiver on each account.', 'Review working capital', '/corporate-finance/working-capital'],
    payments: ['Use the same online domestic card sales and transaction count. Enter a fixed charge of thirty cents as 0.30. Leave out discounts that will expire.', 'Plan a business budget', '/corporate-finance/business-budget'],
    software: ['Match the same number of users and features. Include migration, payroll, integrations and extra support in the other fees.', 'Plan software spending', '/corporate-finance/business-budget'],
    platforms: ['Match listed U.S. stocks and options activity. Add platform subscriptions, data and estimated slippage under other monthly costs.', 'Check trading costs', '/tools/trading-costs'],
    exchanges: ['Compare quotes for the same asset and trade size at the same time. Count a spread only once. Never enter an account number or credential.', 'Review trading costs', '/tools/trading-costs'],
    wallets: ['Compare the same network and transfer type. Use a USD estimate of network and service charges. Never enter an address, private key or recovery phrase.', 'Check account security', '/personal-finance/security-checkup'],
    ira: ['Compare traditional IRAs using the same investment mix. Include trading and account fees. The worksheet excludes tax effects and contribution rules.', 'Explore retirement accounts', '/personal-finance/retirement-accounts'],
    robo: ['Confirm the balance tier, cash allocation and coaching access. Use the advisory rate for the full balance and the weighted fund expense ratio.', 'Project long-term costs', '/personal-finance/advisor-costs'],
    wealth: ['Check which accounts are under management and who authorizes trades. Use the effective annual fee across all tiers on the same balance.', 'Model long-term fees', '/personal-finance/advisor-costs'],
    advisors: ['Match the scope of advice and meeting frequency. Enter flat or hourly charges for the year under other fees. Confirm investment minimums first.', 'Compare advice over time', '/personal-finance/advisor-costs'],
    savings: ['Compare annual percentage yields (APYs) on the same balance. Exclude temporary bonuses.', 'Set a savings goal', '/personal-finance/savings-goals'],
    checking: ['Include charges for the ATMs you use and deductions for reimbursements. This comparison covers fees only.', 'Plan a monthly budget', '/personal-finance/budgeting'],
    cd: ['Match the CD term and plan for the whole holding period. Only matching terms fill the APY fields automatically.', 'Model a deposit', '/personal-finance/deposit-calculator'],
    'money-market': ['Compare bank deposit accounts. Money market mutual funds have different risks and are excluded.', 'Review deposit plans', '/personal-finance/deposit-calculator'],
    cards: ['Model paid-in-full spending. Separate eligible dining from everyday purchases. Omit welcome bonuses, special categories and interest.', 'Check card utilization', '/personal-finance/credit-score'],
    mortgage: ['Enter the note rate and add points and lender fees in dollars. The annual percentage rate (APR) may already include fees. Escrow and insurance are excluded.', 'Estimate housing costs', '/news/real-estate#calculators'],
    personal: ['Compare fixed interest rates and separately paid fees for the same principal. If fees come out of the proceeds, check how much cash you will actually receive.', 'Compare payoff plans', '/personal-finance/debt-planner'],
    student: ['Enter the balance when repayment begins, including any capitalized interest. This fixed-rate model excludes deferment and forgiveness. Check federal aid separately.', 'Plan repayment', '/personal-finance/loan-calculator'],
    auto: ['Start with the amount financed after taxes, add-ons, trade-in and down payment. Include only fees still payable separately.', 'Test early payments', '/personal-finance/loan-calculator'],
    insurance: ['Match drivers, vehicles, coverage and limits. Estimate one covered repair within both policies’ limits. Use zero to compare a claim-free year.', 'Compare other insurance', '/personal-finance/insurance#compare-car'],
    life: ['Match the insured person, death benefit, term and riders. Enter level monthly premiums. Renewal, policy changes and the time value of money are excluded.', 'Estimate coverage needs', '/personal-finance/insurance#compare-life'],
    debt: ['Compare two full repayment plans for the same debts. Enter the average amount sent to creditors each month before agency fees. Debt settlement involves different risks and is excluded.', 'Plan a payoff yourself', '/personal-finance/debt-planner'],
    credit: ['Compare manual report access and alerts. Check which bureaus each service covers. Use the recurring monthly price after any trial. FYNX does not request your report.', 'Understand credit scores', '/personal-finance/credit-score'],
    tax: ['Compare the same federal forms and state returns for one filing season. Verify eligibility for a free tier before entering zero. Include state filing and any expert review you want.', 'Plan for annual costs', '/personal-finance/budgeting'],
    home: ['Model one covered loss at the same rebuilding cost. Convert percentage deductibles into dollars and use the limit for this event. Check separate wind and flood terms.', 'Review home coverage', '/personal-finance/insurance#compare-home'],
    renters: ['Use one covered loss at a value both policies accept. Check depreciation and caps for individual belongings. Temporary housing and liability are separate.', 'Review renters coverage', '/personal-finance/insurance#compare-renters'],
    pet: ['Compare a full policy year with an annual deductible taken before reimbursement. Use only eligible bills. If uncapped, enter the bill total as the maximum payout. Check exclusions and waiting periods.', 'Review pet coverage', '/personal-finance/insurance#compare-pet'],
    travel: ['Choose one cancellation reason. Subtract refunds and travel credits from the prepaid cost. Enter 0% for an excluded event. Check purchase and cancellation deadlines.', 'Review travel coverage', '/personal-finance/insurance#compare-travel'],
    warranty: ['Compare service contracts on the same appliance over one year. Include any add-ons and count only visits that incur a fee. Enter zero for the payment limit if the repair is excluded.', 'Review warranty coverage', '/personal-finance/insurance#compare-warranty'],
    brokers: ['Use online U.S. listed stock orders and options contracts billed per side. Include expected spreads, data, regulatory fees and slippage under other costs.', 'Model spreads and slippage', '/tools/trading-costs']
  };
  const field = (label, min = 0, max = 1e9, whole = false, initial = '') => ({label, min, max, whole, initial});
  const fee = label => field(label, 0, 1e8, false, 0);
  const percent = label => field(label, 0, 100);
  const count = label => field(label, 0, 1e6, true, 0);
  const term = initial => field('Term in months', 1, 600, true, initial);
  const subscription = {
    common: {months: field('Months of access', 1, 120, true, 12)},
    offer: {monthly: field('Monthly subscription ($)'), other: fee('Other fees over this period ($)')},
    metric: 'Cost for the period',
    run: ({months}, {monthly, other}) => [monthly * months + other, ['Subscription', monthly * months], ['Other fees', other]]
  };
  // Common inputs are shared so both columns always represent the same scenario.
  const models = {
    businessBank: {
      common: {transactions: count('Transactions per month')},
      offer: {monthly: field('Monthly fee ($)'), charged: field('Months charged per year', 0, 12, true, 12),
        included: count('Included per month'), excess: field('Per excess transaction ($)', 0, 10000), other: fee('Other yearly fees ($)')},
      metric: 'Annual banking costs', detail: 'For each month, only transactions beyond the allowance incur a charge. Fee waivers reduce the service charge alone. Include wires and cash handling in yearly fees.',
      run: ({transactions}, {monthly, charged, included, excess, other}) => {
        const service = monthly * charged, usage = 12 * Math.max(0, transactions - included) * excess;
        return [service + usage + other, ['Service fees', service], ['Excess activity', usage], ['Other fees', other]];
      }
    },
    processing: {
      common: {sales: field('Monthly sales ($)', 0.01), transactions: field('Payments per month', 1, 1e6, true)},
      offer: {rate: percent('Processing rate (%)'), fixed: field('Per payment ($)', 0, 10000), monthly: fee('Monthly plan ($)')},
      metric: 'Monthly processing costs', detail: 'Percentage of gross sales plus a fixed charge per successful payment and one monthly plan. Excludes refunds, disputes and per-payment rounding differences.',
      run: ({sales, transactions}, {rate, fixed, monthly}) => {
        const processing = sales * rate / 100 + transactions * fixed;
        return [processing + monthly, ['Payment fees', processing], ['Plan', monthly], ['Sales after fees', sales - processing - monthly]];
      }
    },
    exchange: {
      common: {trade: field('Value per order ($)', 0.01), orders: field('Orders per month', 1, 1e6, true)},
      offer: {rate: percent('Trading fee (%)'), spread: percent('One-way spread cost (%)'), fixed: field('Other fees per order ($)', 0, 10000), monthly: fee('Other monthly costs ($)')},
      metric: 'Monthly trading costs', detail: 'Both percentages use the same order value. For a flat quoted fee, set the matching percentage to zero. Include funding or withdrawal charges separately. Excludes market moves.',
      run: ({trade, orders}, {rate, spread, fixed, monthly}) => {
        const fees = (trade * rate / 100 + fixed) * orders, cost = trade * spread / 100 * orders;
        return [fees + cost + monthly, ['Trading and order fees', fees], ['Spread', cost], ['Other costs', monthly]];
      }
    },
    wallet: {
      common: {transfers: field('Transfers per month', 1, 10000, true)},
      offer: {network: field('Network per transfer ($)'), service: field('Service per transfer ($)'), setup: fee('Initial costs ($)')},
      metric: 'First-year transfer costs', detail: 'Twelve months of identical transfers plus one setup cost. Network fees and token values can change. Include swaps or conversion spreads only if part of every transfer.',
      run: ({transfers}, {network, service, setup}) => [12 * transfers * (network + service) + setup,
        ['Network', 12 * transfers * network], ['Service', 12 * transfers * service], ['Setup', setup]]
    },
    management: {
      common: {balance: field('Invested balance ($)', 0.01)},
      offer: {advisory: percent('Advisory fee per year (%)'), funds: percent('Fund expenses per year (%)'), other: fee('Other annual fees ($)')},
      metric: 'One year of fees', detail: 'Assume the opening balance stays constant for a year. Apply the effective advisory rate and weighted fund expenses separately. Enter zero where inapplicable. Excludes performance, taxes and the cost of holding cash.',
      run: ({balance}, {advisory, funds, other}) => [balance * (advisory + funds) / 100 + other,
        ['Advisory', balance * advisory / 100], ['Fund expenses', balance * funds / 100], ['Other fees', other]]
    },
    deposit: {
      common: {amount: field('Starting balance ($)', 0.01), months: term(12)},
      offer: {apy: percent('APY (%)'), fee: fee('Monthly fee ($)')},
      metric: 'Net earnings', higher: true,
      detail: 'Constant APY with interest reinvested. Monthly fees are paid separately. No withdrawals or additional deposits.',
      run: ({amount, months}, {apy, fee}) => {
        const interest = amount * Math.expm1(Math.log1p(apy / 100) * months / 12);
        return [interest - fee * months, ['Interest', interest], ['Fees', fee * months]];
      }
    },
    checking: {
      common: {withdrawals: count('Monthly out-of-network withdrawals')},
      offer: {fee: fee('Monthly fee ($)'), atm: field('Cost per withdrawal ($)'), refund: fee('Monthly refund cap ($)')},
      metric: 'Annual fees', detail: 'One statement per month. Refunds cover eligible ATM fees only. Excludes interest and overdrafts.',
      run: ({withdrawals}, {fee, atm, refund}) => {
        const costs = withdrawals * atm, credit = Math.min(costs, refund);
        return [12 * (fee + costs - credit), ['ATM fees', 12 * costs], ['Refunds', 12 * credit]];
      }
    },
    cards: {
      common: {spend: field('Monthly everyday spend ($)'), diningSpend: fee('Monthly dining ($)')},
      offer: {base: percent('Everyday (%)'), dining: percent('Dining (%)'), fee: fee('Annual fee ($)')},
      metric: 'Net annual rewards', higher: true, detail: 'Monthly spend repeats for twelve months. Cash back less the annual fee.',
      run: ({spend, diningSpend}, {base, dining, fee}) => {
        const cash = (spend * base + diningSpend * dining) * 12 / 100;
        return [cash - fee, ['Cash back', cash], ['Annual fee', fee]];
      }
    },
    loan: {
      common: {amount: field('Amount borrowed ($)', 0.01), months: term('')},
      offer: {rate: percent('Interest per year (%)'), fee: fee('Upfront fees ($)')},
      metric: 'Interest and fees', detail: 'Equal monthly payments at a fixed note rate over the full term. Upfront fees are paid separately. Excludes early payoff and late fees.',
      run: ({amount, months}, {rate, fee}) => {
        const payment = P.payment(amount, rate, months / 12);
        const interest = Math.max(0, payment * months - amount);
        return [interest + fee, ['Monthly payment', payment], ['Total paid', amount + interest + fee]];
      }
    },
    insurance: {
      common: {repair: field('One covered repair ($)')},
      offer: {premium: field('Annual premium ($)'), deductible: field('Deductible ($)')},
      metric: 'Annual cost', detail: 'Annual premium plus the smaller of the repair bill and deductible. Excludes other claims, limits and uncovered damage.',
      run: ({repair}, {premium, deductible}) => [premium + Math.min(repair, deductible), ['Premium', premium], ['Your repair cost', Math.min(repair, deductible)]]
    },
    life: {
      common: {years: field('Term in years', 1, 50, true), benefit: field('Death benefit ($)', 1)},
      offer: {premium: field('Monthly premium ($)', 0.01)},
      metric: 'Total term premiums', detail: 'Monthly premium × 12 × years. Unit cost shows the annual premium per $100,000 of coverage.',
      run: ({years, benefit}, {premium}) => [premium * 12 * years, ['Annual premium', premium * 12], ['Unit cost', premium * 12 * 100000 / benefit]]
    },
    debt: {
      common: {balance: field('Debt in the plan ($)', 0.01)},
      offer: {payment: field('To creditors per month ($)', 0.01), months: term(''), setup: field('Setup fee ($)'), fee: field('Monthly agency fee ($)')},
      metric: 'Total paid over the plan', detail: 'Average creditor payment times the term plus setup and monthly agency fees. Use a written schedule including interest and any smaller final payment.',
      check: ({balance}, {payment, months}) => payment * months + 0.005 * months < balance ? 'Creditor payments fall short of the balance. Check the schedule and term.' : '',
      run: ({balance}, {payment, months, setup, fee}) => {
        const fees = setup + months * fee, paid = Math.max(balance, payment * months) + fees;
        return [paid, ['Monthly outlay', payment + fee], ['Agency fees', fees], ['Above principal', paid - balance]];
      }
    },
    credit: {...subscription, detail: 'Monthly price throughout the period plus any separate charges. An alert service may cover fewer bureaus than a manual report request.'},
    software: {...subscription, detail: 'Full monthly price for the selected team times months of access, plus one total for extras. Divide yearly prices by twelve and check cancellation terms.'},
    tax: {
      common: {states: field('State returns', 0, 60, true)},
      offer: {federal: field('Federal filing ($)'), state: field('Average per state return ($)'), support: fee('Support and other fees ($)')},
      metric: 'Filing costs', detail: 'One federal filing plus the cost of all state returns and selected extras. Enter zero per state if filing only federally. Excludes taxes owed, refunds and penalties.',
      run: ({states}, {federal, state, support}) => [federal + state * states + support, ['Federal', federal], ['State returns', state * states], ['Extras', support]]
    },
    property: {
      common: {loss: field('One covered loss ($)')},
      offer: {premium: field('Annual premium ($)'), deductible: field('Deductible ($)'), limit: field('Maximum payout for this loss ($)')},
      metric: 'Annual cost with this loss', detail: 'Subtract the deductible before capping the insurer payment. Include the annual premium and your share of the loss. Use zero loss to see a claim-free year.',
      run: ({loss}, {premium, deductible, limit}) => coverage(loss, premium, deductible, limit, 100)
    },
    pet: {
      common: {bills: field('Eligible vet bills this year ($)')},
      offer: {premium: field('Monthly premium ($)'), deductible: field('Annual deductible ($)'), rate: percent('Reimbursement (%)'), limit: field('Annual payout limit ($)')},
      metric: 'Annual cost including care', detail: 'Apply the reimbursement percentage after one annual deductible and cap the payout. Add your remaining bill to twelve monthly premiums. Per-condition deductibles and wellness plans are excluded.',
      run: ({bills}, {premium, deductible, rate, limit}) => coverage(bills, premium * 12, deductible, limit, rate)
    },
    travel: {
      common: {loss: field('Nonrefundable trip cost ($)')},
      offer: {premium: field('Trip premium ($)'), deductible: fee('Deductible ($)'), rate: percent('Reimbursement (%)'), limit: field('Cancellation limit ($)')},
      metric: 'Cost if you cancel', detail: 'Apply the coverage percentage after the deductible, up to the cancellation limit. Add the premium to your unreimbursed costs. Excludes medical and interruption claims.',
      run: ({loss}, {premium, deductible, rate, limit}) => coverage(loss, premium, deductible, limit, rate)
    },
    warranty: {
      common: {repair: field('Repair cost ($)'), calls: field('Billable visits for this repair', 0, 100, true, 1)},
      offer: {price: field('Annual contract cost ($)'), visit: field('Fee per visit ($)'), limit: field('Maximum payment for repair ($)')},
      metric: 'Annual cost with this repair', detail: 'Annual contract price plus service charges and the repair amount above the payment limit. Assume the listed visit fee applies each time.',
      run: ({repair, calls}, {price, visit, limit}) => {
        const excess = Math.max(0, repair - limit);
        return [price + calls * visit + excess, ['Visit fees', calls * visit], ['Uncovered cost', excess], ['Contract pays', repair - excess]];
      }
    },
    brokers: {
      common: {orders: count('Stock orders a month'), contracts: count('Option contracts a month')},
      offer: {stock: fee('Per order ($)'), contract: field('Per contract ($)'), other: fee('Other monthly costs ($)')},
      metric: 'Annual costs', detail: 'Twelve identical months. Excludes returns and any charges you leave out. Use zero for contract charges when trading stocks alone.',
      run: ({orders, contracts}, {stock, contract, other}) => [12 * (orders * stock + contracts * contract + other), ['Order fees', 12 * orders * stock], ['Contract fees', 12 * contracts * contract]]
    }
  };

  function coverage(loss, premium, deductible, limit, rate) {
    const paid = M.cents(Math.min(limit, Math.max(0, loss - deductible) * rate / 100));
    const own = Math.max(0, loss - paid);
    return [premium + own, ['Premium', premium], ['Insurer pays', paid], ['Your share', own]];
  }
  const modelFor = key => models[types[key]];
  function nationalRate(key, months) {
    // FDIC monthly national rates via FRED, December 2026. Historical reference only.
    if (key === 'cd') return ({1: 0.23, 3: 1.13, 6: 1.40, 12: 1.84, 24: 1.64, 36: 1.47, 48: 1.39, 60: 1.49014})[months];
    return {savings: 0.43, 'money-market': 0.64}[key];
  }
  function parse(raw, f) {
    const n = M.numeric(raw);
    if (!Number.isFinite(n) || n < f.min || n > f.max || (f.whole && !Number.isInteger(n))) return null;
    return n;
  }
  const usd = new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'});
  const money = n => usd.format(M.cents(n));
  // Use only single, explicitly selected USD balances. Never sum money that
  // might appear both in a savings goal and in a cash account.
  function balances(product, store) {
    if (store.settings.currency !== 'USD') return [];
    const choices = [];
    const append = (type, row, amount) => {
      if (parse(amount, modelFor(product).common.amount) !== null) choices.push({label: type + ' · ' + row.name, amount});
    };
    if (types[product] === 'deposit') {
      for (const x of store.list('assets')) if (x.kind === 'cash') append('Cash', x, x.value);
      for (const x of store.list('goals')) append('Saved', x, x.saved);
    }
    if (types[product] === 'loan') {
      for (const x of store.list('debts')) if (x.kind === product) append('Amount owed', x, x.balance);
    }
    return choices;
  }

  function comparison(key, common, sides) {
    const model = modelFor(key);
    const values = sides.map(offer => model.run(common, offer).map((value, i) => i ? [value[0], M.cents(value[1])] : M.cents(value)));
    const difference = M.cents(values[0][0] - values[1][0]);
    const lead = !difference ? '' : ((difference > 0) === !!model.higher ? 'A' : 'B');
    return {values, lead, difference: Math.abs(difference)};
  }
  const synonyms = {
    savings: 'banks high yield hysa apy', checking: 'banks', cd: 'banks cds', 'money-market': 'banks mma',
    brokers: 'brokerage accounts', ira: 'retirement accounts', robo: 'robo advisors advisers automated',
    advisors: 'advisers financial planning', wealth: 'platforms', wallets: 'cryptocurrency', exchanges: 'cryptocurrency',
    software: 'accounting invoicing', business: 'small business', 'business-banking': 'banks business checking'
  };
  const normalize = value => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  function profiles(titles, product = '', query = '', order = 'name') {
    const words = normalize(query).split(' ');
    const rows = Object.entries(titles).flatMap(([key, title]) => {
      if (product && key !== product) return [];
      return providers[key].filter(p => {
        const text = normalize([title, synonyms[key], p.name, p.feature, p.check].join(' '));
        return words.every(word => text.includes(word));
      }).map(p => ({key, title, p}));
    });
    const byName = (a, b) => a.p.name.localeCompare(b.p.name, 'en') || a.title.localeCompare(b.title, 'en');
    return rows.sort((a, b) => {
      if (order === 'product') return a.title.localeCompare(b.title, 'en') || byName(a, b);
      if (order === 'date') return b.p.observed.localeCompare(a.p.observed) || byName(a, b);
      return byName(a, b);
    });
  }
  if (node) { module.exports = {ratesValid, rateFor, nationalRate, balances, providers, guides, models, modelFor, comparison, parse, profiles}; return; }

  const {el, link} = root.FynxDesk, {Store, KEY} = root.FynxMoneyStore;
  const host = document.getElementById('desk-tool');
  if (!host) return;
  let storage;
  try { storage = root.localStorage; } catch { /* Calculation works with storage blocked. */ }
  const store = new Store({storage});
  const nav = document.querySelector('.cmp-nav');
  const links = [...nav.querySelectorAll('a')];
  const productOf = a => new URL(a.href).searchParams.get('product');
  const titles = Object.fromEntries(links.map(a => [productOf(a), a.textContent]));
  const action = (title, onclick, cls = '') => el('button', {type: 'button', class: cls, onclick}, title);
  const option = (value, label) => el('option', {value}, label);
  const select = (label, items, current) => {
    const input = el('select', {'aria-label': label}, items.map(([id, text]) => option(id, text)));
    input.value = current;
    return input;
  };
  const mobileNav = select('Financial product', Object.entries(titles), 'savings');
  const label = el('label', {class: 'cmp-mobile'}, 'Financial product', mobileNav);
  nav.after(label);
  const available = id => Object.hasOwn(providers, id);
  const current = () => {
    const id = new URL(location.href).searchParams.get('product');
    return available(id) ? id : 'savings';
  };
  const own = {id: 'custom', name: 'My own quote', feature: 'Use the figures on your statement or offer.', check: 'Check that both offers cover the same period.'};
  const provider = (key, id) => providers[key].find(p => p.id === id) || own;
  const sideIDs = ['A', 'B'];
  const drafts = new Map();
  let expiryTimer, showingSnapshots = false;
  let key, renderControls, owner = root.FynxIdentity?.uid || null;
  const slot = () => 'compare.' + key;
  const scoped = () => store.mode === 'account' ? store.remote.sync.uid : null;
  const stamp = () => new Date().toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'});
  const emptyInputs = fields => Object.fromEntries(Object.entries(fields).map(([name, f]) => [name, String(f.initial)]));
  function startingSide(product, p) {
    const raw = emptyInputs(modelFor(product).offer);
    if (p !== own) {
      for (const field of Object.keys(raw)) if (field !== 'apy' && Number.isFinite(p[field])) raw[field] = String(p[field]);
      if (product === 'checking' && p.id === 'ally') raw.refund = '10';
    }
    return {id: p.id, raw, manualAPY: false};
  }
  function fresh(product) {
    const common = emptyInputs(modelFor(product).common);
    if (product === 'cd') common.months = '18';
    return {v: 1, common, sides: providers[product].slice(0, 2).map(p => startingSide(product, p))};
  }
  // Only known fields and provider identifiers may enter the page from a saved record.
  function restore(entry) {
    const data = JSON.parse(entry.data);
    if (data?.v !== 1 || data?.sides?.length !== 2) throw Error();
    const clean = (fields, raw) => Object.fromEntries(Object.entries(fields).map(([name, f]) => {
      const n = parse(raw?.[name], f);
      if (n === null) throw Error();
      return [name, String(n)];
    }));
    const model = modelFor(key);
    return {v: 1, common: clean(model.common, data.common), sides: data.sides.map(s => {
      const p = provider(key, s.id);
      if (p.id !== s.id) throw Error();
      return {id: p.id, raw: clean(model.offer, s.raw), manualAPY: s.manualAPY === true};
    })};
  }
  function openProduct() {
    key = current();
    mobileNav.value = key;
    for (const a of links) {
      if (productOf(a) === key) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    if (!drafts.has(key)) drafts.set(key, fresh(key));
    paint(drafts.get(key));
  }
  function navigate(id) {
    if (id !== key && available(id)) {
      const url = new URL(location.href);
      url.searchParams.set('product', id);
      url.hash = '';
      history.pushState(null, '', url);
      openProduct();
    }
  }
  mobileNav.addEventListener('change', () => navigate(mobileNav.value));
  nav.addEventListener('click', e => {
    const a = e.target.closest('a');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    e.preventDefault();
    navigate(productOf(a));
    if (host.getBoundingClientRect().top < 0) host.scrollIntoView({block: 'start'});
  });
  root.addEventListener('popstate', openProduct);

  // Find documented providers without persisting queries or adding personal inputs to URLs.
  function providerDirectory() {
    const directory = document.getElementById('provider-directory');
    if (!directory) return;
    const search = el('input', {type: 'search', autocomplete: 'off', maxlength: 96, placeholder: 'Try “IRA” or “high yield”'});
    const product = select('Product type', [['', 'All products'], ...Object.entries(titles).sort((a, b) => a[1].localeCompare(b[1], 'en'))], '');
    const order = select('Sort profiles', [['name', 'Provider A–Z'], ['product', 'Product A–Z'], ['date', 'Recently checked']], 'name');
    const status = el('p', {role: 'status', class: 'cmp-guide'});
    const list = el('ul', {class: 'cmp-profile-list'});
    const more = action('More profiles', () => {
      const start = list.children.length;
      append();
      list.children[start]?.querySelector('a')?.focus();
    }, 'secondary');
    const controls = el('div', {class: 'cmp-filters'},
      el('label', null, 'Provider or feature', search), el('label', null, 'Product type', product), el('label', null, 'Sort profiles', order),
      action('Clear filters', () => {
        search.value = product.value = '';
        order.value = 'name';
        refresh();
        search.focus();
      }, 'secondary'));
    let rows = [];
    function choose(id, p, i) {
      const state = drafts.get(id) || fresh(id), side = state.sides[i];
      if (side.id !== p.id) {
        const original = startingSide(id, provider(id, side.id));
        const edited = side.manualAPY || Object.keys(side.raw).some(field => field !== 'apy' && side.raw[field] !== original.raw[field]);
        if (edited && !confirm('Replace your inputs for ' + titles[id] + ' in column ' + sideIDs[i] + '?')) return;
        state.sides[i] = startingSide(id, p);
      }
      drafts.set(id, state);
      if (key === id) paint(state);
      else navigate(id);
      directory.open = false;
      host.scrollIntoView({block: 'start'});
      host.querySelectorAll('.cmp-provider select')[i].focus({preventScroll: true});
    }
    function append() {
      const start = list.children.length;
      for (const {key: id, title, p} of rows.slice(start, start + 6)) {
        const buttons = sideIDs.map((column, i) => {
          const button = action('Use ' + column, () => choose(id, p, i), 'secondary');
          button.setAttribute('aria-label', 'Use ' + column + ' · ' + p.name + ' · ' + title);
          return button;
        });
        list.append(el('li', null,
          el('div', null, link(p.name, p.url, true), el('span', null, title), observed(p)),
          el('p', null, p.feature, el('span', null, p.check)),
          el('div', {class: 'cmp-profile-actions'}, buttons)));
      }
      status.textContent = rows.length ? 'Showing ' + list.children.length + ' of ' + rows.length + ' matching profiles.' :
        'No profiles match. Try another provider or clear the product filter.';
      more.hidden = list.children.length >= rows.length;
    }
    function refresh() {
      rows = profiles(titles, product.value, search.value, order.value);
      list.replaceChildren();
      append();
    }
    search.addEventListener('input', refresh);
    product.addEventListener('change', refresh);
    order.addEventListener('change', refresh);
    directory.append(el('p', {class: 'cmp-guide'}, 'Choose A or B to set the provider in that column. Enter your verified quote for any blank costs. Compare providers within the same product. ',
      link('How we compare', '#comparison-method')), controls, status, list, more);
    directory.hidden = false;
    // Populate before the first toggle. Keep filters and expanded results when reopening.
    refresh();
    function followFragment() {
      if (location.hash !== '#provider-directory') return;
      directory.open = true;
      directory.scrollIntoView({block: 'start'});
    }
    root.addEventListener('hashchange', followFragment);
    followFragment();
  }
  function observed(p) {
    return el('time', {datetime: p.observed}, 'Checked ' + p.observed);
  }

  // Show the same published weekly survey as the property calculators without
  // treating a national average as a mortgage quote for either provider.
  async function mortgageBenchmarks(box) {
    const sources = ['https://raw.githubusercontent.com/elhamamini1/FYNX-web/world-data/housing.json', '/assets/world/housing.json'];
    for (const url of sources) {
      try {
        const data = await root.FynxDesk.getJSON(url, 6500);
        const rows = [];
        for (const years of [15, 30]) {
          const id = 'MORTGAGE' + years + 'US', series = data?.series?.[id], last = series?.points?.at(-1);
          if (!Array.isArray(last) || !M.isDate(last[0]) || Date.parse(last[0]) > Date.now() ||
            !Number.isFinite(last[1]) || last[1] < 0 || last[1] > 100) continue;
          const archived = url.startsWith('/') || series.stale || Date.now() - Date.parse(last[0]) > 14 * 86400000;
          rows.push(el('span', null, link(years + '-year fixed', 'https://fred.stlouisfed.org/series/' + id, true),
            ' · ' + last[1].toFixed(2) + '% · ' + last[0] + (archived ? ' · Saved data' : '')));
        }
        if (!rows.length) continue;
        box.replaceChildren(el('strong', null, 'Freddie Mac national survey via FRED'), ...rows);
        return;
      } catch { /* Try the packaged copy. */ }
    }
    box.replaceChildren('Mortgage benchmarks unavailable. ', link('Check Freddie Mac', 'https://www.freddiemac.com/pmms', true));
  }

  function paint(state) {
    // Removing a focused input can fire blur after navigation has already changed the active product.
    const product = key, model = modelFor(product), [guide, tool, path] = guides[product];
    clearTimeout(expiryTimer);
    showingSnapshots = types[product] === 'deposit' && ratesValid();
    if (showingSnapshots) expiryTimer = setTimeout(openProduct, Math.max(0, expires - Date.now() + 1));
    const title = el('div', {class: 'cmp-title'}, el('h2', null, titles[product]), el('span', null, 'U.S. · USD'));
    const inputs = [], sideHosts = [], reviewHosts = [];
    const summary = el('div', {class: 'cmp-result', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true'});
    const message = el('p', {class: 'cmp-message', role: 'status'});
    const saved = el('div', {class: 'cmp-save'});
    const notes = el('div', {class: 'cmp-terms'});
    const bankRates = el('details', {class: 'cmp-rates'});
    const benchmark = el('p', {class: 'cmp-benchmark'});
    if (types[product] === 'deposit') {
      bankRates.append(el('summary', null, 'Browse all rates and terms'));
      if (showingSnapshots) {
        const list = el('div');
        for (const p of providers[product]) {
          const snapshots = (product === 'cd' ? terms(p.id) : ['']).map(term => [term, rateFor(product, p, term)]).filter(pair => pair[1] !== undefined);
          for (const [months, apy] of snapshots) {
            const pick = i => {
              const old = state.sides[i];
              if (old.manualAPY && !confirm('Replace your APY and fee in ' + sideIDs[i] + '?')) return;
              if (months && months !== state.common.months && state.sides.some(s => s.manualAPY)) {
                if (!confirm('This changes the term for both offers. Check any manually entered APY again.')) return;
              }
              if (months) state.common.months = months;
              state.sides[i] = startingSide(product, p);
              paint(state);
              host.querySelectorAll('.cmp-provider select')[i].focus();
            };
            list.append(el('div', {class: 'cmp-quote'},
              link(p.name, p.url, true), el('span', null, months ? months + ' mo' : 'Variable'),
              el('b', null, apy.toFixed(2) + '%'),
              sideIDs.map((id, i) => {
                const btn = action('Use ' + id, () => pick(i), 'secondary');
                btn.setAttribute('aria-label', 'Use ' + p.name + (months ? ' ' + months + ' months' : '') + ' in column ' + id);
                return btn;
              })));
          }
        }
        bankRates.append(el('p', null, 'Advertised base APYs observed ' + checked + '. Choosing a rate resets that column. CD terms apply to both columns.'), list);
      } else {
        bankRates.append(el('p', null, 'No recent APY snapshots. Check a provider and enter the rate you find.'),
          el('div', {class: 'cmp-related'}, providers[product].map(p => link(p.name, p.url, true))));
      }
    }
    const errors = el('div', {class: 'cmp-warnings'});
    const form = el('div', {class: 'cmp-form', role: 'group', 'aria-label': titles[product] + ' comparison'});
    const say = text => { message.textContent = text; };
    function inputGroup(fields, raw, side) {
      return el('div', {class: side ? 'cmp-fields' : 'cmp-common'}, Object.entries(fields).map(([name, f]) => {
        const input = el('input', {type: 'text', inputmode: f.whole ? 'numeric' : 'decimal', maxlength: 18, autocomplete: 'off',
          'aria-label': (side ? side + ' · ' : '') + f.label, required: true, placeholder: f.whole ? 'Enter number' : 'Enter value'});
        input.value = raw[name];
        const problem = el('small', {id: 'cmp-' + (side || 'shared') + '-' + name, hidden: true});
        input.setAttribute('aria-describedby', problem.id);
        inputs.push({input, raw, name, side, f, problem});
        input.addEventListener('input', () => {
          raw[name] = input.value;
          if (name === 'apy') state.sides[sideIDs.indexOf(side)].manualAPY = true;
          say('');
          calculate();
        });
        input.addEventListener('blur', () => { input.dataset.touched = '1'; calculate(); });
        return el('label', null, f.label, input, problem);
      }));
    }
    function sideBox(id, i) {
      const side = state.sides[i], p = provider(product, side.id);
      const chooser = select(id + ' · Provider', [...providers[product], own].map(p => [p.id, p.name]), side.id);
      chooser.addEventListener('change', () => {
        state.sides[i] = startingSide(product, provider(product, chooser.value));
        paint(state);
        host.querySelectorAll('.cmp-provider select')[i].focus({preventScroll: true});
      });
      const sourceDetails = el('div', {class: 'cmp-provider'},
        el('label', null, el('span', null, el('b', null, id), ' Provider'), chooser));
      const note = el('div', {class: 'cmp-source'});
      sideHosts.push(note);
      reviewHosts.push(el('section', {class: 'cmp-review'}, el('h3', null, id + ' · ' + p.name),
        el('p', null, el('strong', null, p.url ? 'Feature ' : 'Quote '), p.feature),
        el('p', null, el('strong', null, 'Check '), p.check),
        p.url ? el('div', null, link('Provider terms', p.url, true), observed(p)) : null));
      return el('section', {'aria-label': id + ' · ' + p.name}, sourceDetails, note, inputGroup(model.offer, side.raw, id));
    }
    const common = inputGroup(model.common, state.common);
    const pair = el('div', {class: 'cmp-pair'}, sideIDs.map(sideBox));
    function updateYields() {
      const months = model.common.months && parse(state.common.months, model.common.months);
      const rate = nationalRate(product, months);
      if (types[product] === 'deposit' && benchmark.dataset.rate !== String(rate)) {
        benchmark.dataset.rate = String(rate);
        benchmark.replaceChildren(rate ? 'December 2026 U.S. national rate' + (product === 'cd' ? ' (' + months + ' months)' : '') + ' · ' + rate.toFixed(2) + '% · ' : '',
          link('FDIC data via FRED', 'https://fred.stlouisfed.org/release/tables?eid=1217866&rid=317', true));
      }
      state.sides.forEach((side, i) => {
        const p = provider(product, side.id);
        const rate = rateFor(product, p, months);
        const text = [];
        if (types[product] === 'deposit') {
          const field = inputs.find(item => item.side === sideIDs[i] && item.name === 'apy');
          if (!side.manualAPY) {
            side.raw.apy = rate === undefined ? '' : rate.toFixed(2);
            if (field.input.value !== side.raw.apy) field.input.value = side.raw.apy;
          }
          if (rate !== undefined) text.push(el('strong', null, rate.toFixed(2) + '% APY'), el('span', null, 'Snapshot · ' + checked));
          else text.push(el('span', null, 'Enter your quoted APY'));
          if (side.manualAPY && rate !== undefined) text.push(el('span', null, 'Using your input'));
        }
        if (p.min) text.push(el('span', null, money(p.min) + ' minimum'));
        if (p.minimumAssets) text.push(el('span', null, money(p.minimumAssets) + ' to invest'));
        if (p.url) text.push(link('Check terms', p.url, true));
        const target = sideHosts[i];
        const token = text.map(node => node.textContent).join('|');
        if (target.dataset.content !== token) {
          target.replaceChildren(...text);
          target.dataset.content = token;
        }
      });
    }
    function calculate(required = false) {
      updateYields();
      const shared = {}, sides = [{}, {}], missing = [];
      for (const {input, raw, side, name, problem, f} of inputs) {
        const v = parse(raw[name], f);
        const issue = v === null && (raw[name] !== '' || required || input.dataset.touched);
        problem.hidden = !issue;
        input.setAttribute('aria-invalid', issue ? 'true' : 'false');
        problem.textContent = issue ? (f.whole ? 'Whole number ' : 'Number ') + f.min + ' to ' + f.max.toLocaleString('en-US') : '';
        if (v === null) missing.push(input);
        else (side ? sides[sideIDs.indexOf(side)] : shared)[name] = v;
      }
      const below = state.sides.map(s => provider(product, s.id)).filter(p => shared.amount < p.min || shared.balance < p.minimumAssets);
      errors.replaceChildren(...below.map(p => el('p', null, p.name + ' requires ' + money(p.min || p.minimumAssets) + ' or more. Adjust the balance or choose another provider.')));
      const warnings = missing.length || !model.check ? [] : sides.map((side, i) => {
        const problem = model.check(shared, side);
        return problem && sideIDs[i] + ' · ' + problem;
      }).filter(Boolean);
      if (warnings.length) {
        errors.replaceChildren(...warnings.map(warning => el('p', null, warning)));
        summary.replaceChildren(el('strong', null, model.metric), el('p', null, 'Check the repayment amounts above.'));
        if (required) inputs.find(item => item.name === 'payment' && item.side === warnings[0][0]).input.focus();
        return false;
      }
      if (missing.length || below.length) {
        summary.replaceChildren(el('strong', null, model.metric), el('p', null, below.length ? 'A product minimum is unmet.' :
          'Complete the fields to compare both offers. Use 0 when a fee does not apply.'));
        if (required) (missing[0] || inputs[0].input).focus();
        return false;
      }
      const {values, lead, difference} = comparison(product, shared, sides);
      const top = Math.max(...values.map(row => Math.abs(row[0])));
      const result = lead ? lead + ' is ' + money(difference) + (model.higher ? ' higher' : ' lower') : 'Equal for this scenario';
      const groups = values.map(([value, ...detail], i) => el('section', null,
        el('span', null, sideIDs[i] + ' · ' + provider(product, state.sides[i].id).name),
        el('strong', null, money(value)),
        el('div', {class: 'cmp-track', 'aria-hidden': 'true'}, el('i', {class: value < 0 ? 'negative' : '', style: 'width:' + (top ? 100 * Math.abs(value) / top : 0) + '%'})),
        detail.map(([label, n]) => el('div', {class: 'cmp-item'}, el('span', null, label), el('span', null, money(n))))));
      summary.replaceChildren(el('div', {class: 'cmp-line'}, el('strong', null, model.metric), el('b', null, result)),
        el('div', {class: 'cmp-values'}, groups));
      return true;
    }
    const related = el('div', {class: 'cmp-related'}, link(tool, path));
    if (product === 'brokers') related.append(link('Broker directory · Possible affiliate links', '/partners#brokers'), link('Open FYNX Practice Trading', 'https://www.fynxfunded.com/trade/demo'));
    if (product === 'debt') related.append(link('CFPB guide to debt relief options', 'https://www.consumerfinance.gov/ask-cfpb/what-is-the-difference-between-credit-counseling-and-debt-settlement-debt-consolidation-or-credit-repair-en-1449/', true));
    if (product === 'credit') related.append(link('Dispute a credit report error', 'https://www.consumerfinance.gov/ask-cfpb/how-do-i-dispute-an-error-on-my-credit-report-en-314/', true));
    if (product === 'tax') related.append(link('Find free volunteer tax help', 'https://www.irs.gov/individuals/free-tax-return-preparation-for-qualifying-taxpayers', true));
    if (product === 'warranty') related.append(link('FTC guide to service contracts', 'https://consumer.ftc.gov/articles/warranties-new-homes', true));
    if (['insurance', 'life'].includes(product)) {
      related.append(link('Health insurance', 'https://www.healthcare.gov/see-plans/', true), link('Medicare plans', 'https://www.medicare.gov/plan-compare/', true));
      for (const name of ['Home', 'Renters', 'Pet', 'Travel', 'Warranty']) related.append(link(name, '/personal-finance/insurance#compare-' + name.toLowerCase()));
    }
    notes.append(el('h3', null, 'How to read the estimate'), el('p', null, model.detail), el('p', null,
      'All numbers are editable. Check the dated terms below and enter your own figures. Changing a provider resets that column. ',
      link('How we compare', '#comparison-method')));
    const modeInfo = el('p', {class: 'cmp-storage'});
    const personal = el('div', {class: 'cmp-personal'});
    function offerBalances(location) {
      personal.replaceChildren();
      if (location === 'browser' && (owner || store.signedIn)) return;
      const choices = balances(product, store);
      if (!choices.length) return;
      const choose = action('Use a saved balance from My Money', () => {
        const picker = select('My Money balance in ' + location, [['', 'Choose one balance'], ...choices.map((c, i) => [String(i), c.label + ' · ' + money(c.amount)])], '');
        picker.addEventListener('change', () => {
          if (!picker.value) return;
          const row = choices[Number(picker.value)];
          const amount = inputs.find(field => !field.side && field.name === 'amount').input;
          amount.value = String(row.amount);
          amount.dispatchEvent(new Event('input'));
          personal.replaceChildren(choose);
          amount.focus();
        });
        personal.replaceChildren(el('label', null, 'My Money · ' + location + ' · USD', picker), action('Cancel', () => {
          personal.replaceChildren(choose);
          choose.focus();
        }, 'secondary'));
        picker.focus();
      }, 'secondary');
      personal.append(choose);
    }
    renderControls = () => {
      const location = store.mode === 'account' ? 'account' : 'browser';
      // Never expose a previous account’s slot during a sign-in transition.
      if (location === 'account' && root.FynxIdentity && owner !== scoped()) {
        saved.replaceChildren();
        personal.replaceChildren();
        modeInfo.textContent = 'Waiting for your account…';
        return;
      }
      offerBalances(location);
      const previous = store.get('projects', slot());
      const pending = location === 'account' && store.remote.sync.pending.some(item => item.id === 'money.projects.compare');
      modeInfo.replaceChildren('Save one comparison per category in ' + (location === 'account' ? 'your My Money account.' : 'this browser. Anyone using this browser can reopen it.'),
        ' ', link('Manage storage', '/personal-finance#records'), pending ? ' · Sync pending' : '');
      const save = action(previous ? 'Replace saved comparison' : 'Save to ' + location, async () => {
        if (!calculate(true)) return;
        if (previous && !confirm('Replace the saved ' + titles[product].toLowerCase() + ' comparison in your ' + location + '?')) return;
        try {
          await store.save([{kind: 'projects', id: slot(), data: {name: titles[product] + ' · ' + stamp(), data: JSON.stringify(state)}}]);
          say('Saved in your ' + location + '.');
        } catch { say('Unable to save. Check your My Money storage settings.'); }
      }, 'primary');
      const restoreBtn = action('Reopen saved', () => {
        try {
          drafts.set(product, restore(previous));
          openProduct();
          host.querySelector('.cmp-message').textContent = 'Opened ' + previous.name + '. Check rates before relying on this estimate.';
        } catch { say('Could not read this comparison. The saved copy is unchanged.'); }
      }, 'secondary');
      const remove = action('Delete saved', async () => {
        if (!confirm('Delete this comparison from your ' + location + '?')) return;
        try { await store.save([{kind: 'projects', id: slot(), remove: true}]); say('Saved comparison deleted.'); }
        catch { say('Could not delete this comparison. Check My Money storage.'); }
      }, 'secondary');
      saved.replaceChildren(save, ...(previous ? [restoreBtn, remove] : []),
        action('Print / PDF', () => { if (calculate(true)) root.print(); }, 'secondary'),
        action('Reset inputs', () => { drafts.delete(product); openProduct(); host.focus(); }, 'secondary'));
    };
    if (types[product] === 'deposit') form.append(bankRates);
    form.append(personal, common, pair, errors, summary);
    if (types[product] === 'deposit') form.append(benchmark);
    if (product === 'mortgage') {
      benchmark.textContent = 'Checking dated national mortgage averages…';
      form.append(benchmark);
      mortgageBenchmarks(benchmark);
    }
    form.append(saved, modeInfo, message);
    host.replaceChildren(title, el('p', {class: 'cmp-guide'}, guide), form, notes,
      el('h2', {class: 'cmp-review-head'}, 'Provider details'), el('div', {class: 'cmp-reviews'}, reviewHosts), related);
    calculate();
    renderControls();
  }
  // Personal comparisons follow the storage location chosen in My Money.
  // Never move guest inputs into an account when its records finish loading.
  let scope = scoped();
  function clearDrafts() {
    drafts.clear(); openProduct();
  }
  store.subscribe(() => {
    const next = scoped();
    if (next !== scope) { scope = next; clearDrafts(); }
    else renderControls?.();
  });
  root.addEventListener('fynx:identity', () => {
    const uid = root.FynxIdentity?.uid || null;
    if (uid !== owner) { owner = uid; clearDrafts(); }
    else renderControls?.();
  });
  root.addEventListener('storage', e => {
    if (!e.key || e.key === KEY) { store.readDevice(); store.emit(); }
  });
  const connect = () => { if (!store.remote && root.FynxAccountSync) store.connect(root.FynxAccountSync); };
  root.addEventListener('fynx:account-sync', connect);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && types[key] === 'deposit' && showingSnapshots !== ratesValid()) openProduct();
  });
  root.addEventListener('pageshow', event => {
    if (event.persisted) {
      store.readDevice();
      store.emit();
      clearDrafts();
    }
  });
  openProduct();
  providerDirectory();
  connect();
})(typeof window === 'undefined' ? globalThis : window);
