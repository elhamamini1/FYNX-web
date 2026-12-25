'use strict';
/* Markets, government and money topics. Same format and rules as content/topic-sections.cjs, which merges this file:
 * original FYNX writing, no prices, office holders or figures that change. S and T are its shared sources and tools. */
module.exports = (S, T) => {
  const investor = ['Investor.gov', 'Plain explanations of investing from the SEC.', 'https://www.investor.gov/'];
  const nyse = ['New York Stock Exchange', 'Hours, holidays and market notices.', 'https://www.nyse.com/'];
  const cftc = ['Commodity Futures Trading Commission', 'The US regulator of exchanges that list event contracts.', 'https://www.cftc.gov/'];
  const cfpb = ['Consumer Financial Protection Bureau', 'Guides, sample letters and a way to complain.', 'https://www.consumerfinance.gov/'];
  const calendar = ['Economic calendar', 'Scheduled releases and policy events.', '/calendar'];
  const macro = ['Macro Desk', 'Central banks, rates and economic data.', '/macro-desk'];
  const governments = ['Compare governments', 'Revenue, debt and deficits by country.', '/public-finance'];
  const debts = ['Debt planner', 'Order your debts and see the payoff date.', '/personal-finance/debt-planner'];
  return {
    'pre-markets': {
      deck: 'What moved overnight, where stock futures point and what to check before the opening bell.',
      points: [['Futures show a lean, not a result', 'Index futures trade almost around the clock. They show how traders are positioned now, and the picture can change before the open.'],
        ['Early prices are thin', 'Fewer orders before the open mean wider gaps between buyers and sellers. A limit order sets the price you accept.'],
        ['Find the reason', 'A sharp early move usually follows results, an official release or news from Asia or Europe. Read that first.']],
      terms: [['Pre-market session', 'Trading before the regular session. Many brokers take orders from 4:00 a.m. Eastern, and regular trading starts at 9:30 a.m.'], ['Index futures', 'Contracts on the future level of an index such as the S&P 500.'],
        ['Gap', 'The space between one day’s closing price and the next opening price.'], ['Limit order', 'An order that trades only at your price or a better one.']],
      sources: [['Nasdaq Trader', 'Trading halts, notices and market hours.', 'https://www.nasdaqtrader.com/'], nyse, S.bls],
      tools: [['Overnight Desk', 'See how markets moved while New York slept.', '/markets/overnight'], ['Market hours', 'Which exchanges are open, in your time zone.', '/tools/market-hours'], T.earnings]
    },
    'prediction-markets': {
      deck: 'Contracts on elections, the economy and sport, and the rules being written around them.',
      points: [['A price is not a promise', 'A contract at 62 cents suggests odds of about 62%. With few traders, one large order can move it.'],
        ['Read how it settles', 'The exact wording and the named source decide who is paid. Two contracts on the same event can settle differently.'],
        ['Check whether it is allowed where you live', 'Federal and state officials disagree on sports contracts, and other countries have their own rules.']],
      terms: [['Event contract', 'A contract that pays a fixed amount if something happens and nothing if it does not.'], ['Implied probability', 'The chance suggested by a price, before fees.'],
        ['Settlement', 'The final decision on the result and the payment that follows.'], ['Liquidity', 'How easily you can trade without moving the price.']],
      sources: [cftc, ['National Council on Problem Gambling', 'Free and private help in the US.', 'https://www.ncpgambling.org/'], investor],
      tools: [calendar, ['Risk and reward', 'Compare what you can lose with what you can gain.', '/tools/risk-reward'], macro]
    },
    options: {
      deck: 'Options activity, volatility and strategy news, with the calculators to check a position first.',
      points: [['Unusual volume is not a signal by itself', 'A large trade can be a bet, a hedge or one part of a wider position. The report rarely shows which.'],
        ['Know the most you can lose', 'A buyer can lose the full premium. Some sold options have losses with no fixed limit.'],
        ['Watch volatility after the event', 'Option prices often rise before results and drop afterwards, even when the share moves the way you expected.']],
      terms: [['Call', 'The right to buy at a set price until a set date.'], ['Put', 'The right to sell at a set price until a set date.'],
        ['Implied volatility', 'The size of move that option prices suggest.'], ['Premium', 'The price of the option. A standard US stock option covers 100 shares.']],
      sources: [['Options Industry Council', 'Free lessons on options and their risks.', 'https://www.optionseducation.org/'], ['Cboe', 'Volatility indexes and options market data.', 'https://www.cboe.com/'], ['Options Clearing Corporation', 'Volume, expiry dates and the official risk document.', 'https://www.theocc.com/']],
      tools: [['Option pricing', 'Estimate a fair value and the Greeks.', '/tools/option-pricing'], ['Options payoff', 'Draw profit and loss at expiry.', '/tools/options-payoff'], ['Volatility', 'Follow volatility across markets.', '/markets/volatility']]
    },
    'analyst-calls': {
      deck: 'Upgrades, downgrades and price targets from research firms, with the publisher and date shown.',
      points: [['Read the firm’s own scale', 'Outperform, overweight and buy are close but not equal. Each firm explains its ratings in the report.'],
        ['A target is an opinion', 'It comes from a model, usually looks 12 months ahead and changes with its inputs.'],
        ['Look for ties', 'A bank may do business with a company it rates. US research must disclose this.']],
      terms: [['Price target', 'The price an analyst thinks a share could reach in a stated time.'], ['Consensus', 'The average or middle view of the analysts who cover a company.'],
        ['Initiation', 'The first report a firm publishes on a company.'], ['Downgrade', 'A move to a less positive rating.']],
      sources: [S.finra, S.sec, investor],
      tools: [T.financials, T.valuation, T.rankings]
    },
    'federal-reserve': {
      deck: 'Rate decisions, speeches and minutes from the US central bank, and what they change for savers and borrowers.',
      points: [['Compare the decision with what was expected', 'Markets move on the surprise, not only on the change. A cut that everyone expected can do little.'],
        ['Read the statement next to the last one', 'Small changes in wording often show how officials’ views are moving.'],
        ['One official is not the committee', 'Speeches give a single view, and not every regional president votes each year.']],
      terms: [['FOMC', 'The committee that sets US interest rates. It normally meets eight times a year.'], ['Federal funds rate', 'The overnight rate between banks that the Fed guides within a range.'],
        ['Dual mandate', 'The goals set by Congress: maximum employment and stable prices.'], ['Minutes', 'A fuller record of a meeting, published three weeks after the decision.']],
      sources: [['FOMC calendar and statements', 'Meeting dates, statements, projections and minutes.', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'], ['FRED', 'Free charts of US rates, inflation and jobs.', 'https://fred.stlouisfed.org/'], S.bls],
      tools: [macro, ['Market Memory', 'How markets moved on past Fed days.', '/market-memory'], ['Interest rates', 'Policy rates set by central banks.', '/tools/interest-rates']]
    },
    buffett: {
      deck: 'Reporting on Warren Buffett, Berkshire Hathaway and their way of investing.',
      points: [['Holdings reports are already old', 'Large US managers publish their positions up to 45 days after a quarter ends. They may have changed since.'],
        ['Ask who made the trade', 'A filing shows the company’s positions, not who inside the company chose them.'],
        ['Check a quote', 'Many sayings are repeated without a source. The shareholder letters are free to read.']],
      terms: [['Shareholder letter', 'A yearly letter that explains results in plain words. Berkshire’s go back to 1977.'], ['Form 13F', 'The quarterly list of US shares held by large managers.'],
        ['Margin of safety', 'Paying clearly less than a business seems worth, to leave room for mistakes.'], ['Insurance float', 'Premiums held and invested before claims are paid.']],
      sources: [['Berkshire Hathaway letters', 'The company’s own archive of shareholder letters.', 'https://www.berkshirehathaway.com/letters/letters.html'], S.sec, investor],
      tools: [T.filings, T.valuation, ['Compare investments', 'Put returns and risk side by side.', '/markets/compare']]
    },
    internet: {
      deck: 'Search, broadband, browsers and online platforms, and the rules that apply to them.',
      points: [['Ask which country’s rule', 'A platform can be ordered to change in one place and stay the same everywhere else.'],
        ['Outage or attack', 'Early reports often guess. Wait for the company or network operator to name the cause.'],
        ['Advertised speed is a maximum', 'Measure with a cable before you blame the provider. Weak Wi-Fi at home is a common reason.']],
      terms: [['Broadband', 'A fast, always-on internet connection.'], ['Content delivery network', 'Servers around the world that keep copies of sites close to readers.'],
        ['Net neutrality', 'The idea that providers should treat all internet traffic equally.'], ['Domain name', 'The address of a site, such as example.com.']],
      sources: [['FCC National Broadband Map', 'Which providers serve a US address.', 'https://broadbandmap.fcc.gov/'], S.ftc, ['ICANN', 'How internet names and addresses are managed.', 'https://www.icann.org/']],
      tools: [T.symbol, T.financials, T.industry]
    },
    mobile: {
      deck: 'Phone networks, carriers, apps and the companies behind them.',
      points: [['Work out the full cost', 'Add the plan, insurance and trade-in terms. A phone offered for free usually needs a long contract.'],
        ['Check support before you buy', 'Makers promise different numbers of years of security updates.'],
        ['Coverage maps are estimates', 'Try a short plan where you live and work before you change carrier.']],
      terms: [['5G', 'The fifth generation of mobile networks. Its fastest signals cover short distances.'], ['eSIM', 'A SIM built into the phone, which lets you change plan without a card.'],
        ['Spectrum', 'The radio frequencies that carriers pay to use.'], ['Unlocked phone', 'A phone that works with any compatible carrier.']],
      sources: [['Federal Communications Commission', 'US rules, spectrum and consumer guides.', 'https://www.fcc.gov/consumers'], ['GSMA', 'Data and reports from the mobile industry.', 'https://www.gsma.com/'], S.sec],
      tools: [T.financials, T.symbol, ['Budget planner', 'Fit a phone plan into your month.', '/personal-finance/budgeting']]
    },
    congress: {
      deck: 'Bills, votes, hearings and spending decisions in the US House and Senate.',
      points: [['Introduced is not passed', 'Thousands of bills are introduced and few become law. Check whether it has had a committee vote.'],
        ['Both chambers must agree', 'The House and Senate have to approve the same text before it goes to the president.'],
        ['See what the money line says', 'A law can approve a program without paying for it. Funding comes in a separate law.']],
      terms: [['Filibuster', 'Extended debate in the Senate. Ending it on most bills takes 60 votes.'], ['Committee', 'A smaller group of members that studies and changes bills first.'],
        ['Appropriation', 'A law that lets the government spend money.'], ['Shutdown', 'The closure of many federal offices when funding laws lapse.']],
      sources: [['Congress.gov', 'Bills, votes and the status of legislation.', 'https://www.congress.gov/'], ['Congressional Budget Office', 'Cost estimates and budget forecasts.', 'https://www.cbo.gov/'], ['Government Accountability Office', 'Audits and reports on federal programs.', 'https://www.gao.gov/']],
      tools: [['US debt and deficit', 'Federal receipts, spending and borrowing.', '/public-finance/us-government'], governments, calendar]
    },
    policy: {
      deck: 'Laws, regulation, tariffs and court rulings that change what people and companies can do.',
      points: [['Find the stage', 'A rule can be proposed, final, delayed or blocked in court. Only some of these change anything today.'],
        ['Ask who pays', 'The importer pays a tariff at the border. Part of the cost often reaches the shelf price.'],
        ['Look for the exceptions', 'Small firms, some products and some countries are often left out. The full text lists them.']],
      terms: [['Regulation', 'A detailed rule that an agency writes under a law.'], ['Comment period', 'The time when anyone can send views on a proposed rule.'],
        ['Tariff', 'A tax on goods that enter a country.'], ['Injunction', 'A court order that stops an action while a case continues.']],
      sources: [['Federal Register', 'The official text of orders, rules and notices.', 'https://www.federalregister.gov/'], ['Regulations.gov', 'Read proposed rules and send a comment.', 'https://www.regulations.gov/'], ['US Supreme Court', 'Opinions, orders and the court calendar.', 'https://www.supremecourt.gov/']],
      tools: [governments, ['Capital flows', 'Trade and investment between countries.', '/financial-system/capital-flows'], T.data]
    },
    opportunity: {
      deck: 'Jobs, training, housing and fair access to money: what helps people move up.',
      points: [['Income and wealth are different', 'Income is what you earn in a year. Wealth is what you have built up. Gaps between groups are usually wider for wealth.'],
        ['Check who can apply', 'Programs differ by state, income and age. Use the official page, and never pay to apply for a grant.'],
        ['Look for results', 'A program can report how many people joined or how many found work. The second number says more.']],
      terms: [['Economic mobility', 'How often people move to a higher or lower income than their parents.'], ['Apprenticeship', 'Paid work with training that ends in a recognized credential.'],
        ['Affordable housing', 'Homes that cost a set share of income, often about 30%.'], ['Financial inclusion', 'Access to useful and fair accounts, credit and insurance.']],
      sources: [S.aid, ['Apprenticeship.gov', 'Open apprenticeships and how to apply.', 'https://www.apprenticeship.gov/'], ['College Scorecard', 'Cost, debt and pay after US colleges.', 'https://collegescorecard.ed.gov/']],
      tools: [T.savings, T.loan, T.income]
    },
    success: {
      deck: 'How people build careers, businesses and good habits, told through reported stories.',
      points: [['Remember who is missing', 'We hear from the people who made it. Others did the same things with a different result.'],
        ['Ask what helped', 'Savings, family support and timing are easy to leave out of a story.'],
        ['Try one small step', 'A habit tied to something you already do each day is easier to keep than a large goal.']],
      terms: [['Survivorship bias', 'Drawing lessons only from those who succeeded.'], ['Side hustle', 'Paid work outside a main job.'],
        ['Mentor', 'Someone with more experience who gives advice. A specific question gets the best help.'], ['Compounding', 'Growth on earlier growth, in savings and in skills.']],
      sources: [['SCORE', 'Free mentoring for small businesses.', 'https://www.score.org/'], ['CareerOneStop', 'Training, pay and job tools from the US government.', 'https://www.careeronestop.org/'], S.sba],
      tools: [T.savings, T.networth, ['Trading psychology', 'Work on discipline and process.', '/trading-psychology']]
    },
    'financial-advisors': {
      deck: 'News about financial advice, and how to check an adviser before you trust them with money.',
      points: [['Look them up first', 'The two official searches below show licenses, past jobs, complaints and penalties. Check the person and the firm.'],
        ['Ask how they are paid', 'By the hour, a flat fee, a share of your money, or commission. Commission can favor some products.'],
        ['Get the duty in writing', 'Ask whether they act as a fiduciary at all times, not only for part of the advice.']],
      terms: [['Fiduciary', 'Someone legally bound to act in the client’s interest.'], ['Fee-only', 'Paid by clients, with no commission from products.'],
        ['Certified financial planner', 'A person who passed the CFP Board’s exam and must follow its standards.'], ['Robo-adviser', 'A service that builds and manages a portfolio with software.']],
      sources: [S.adviser, S.finra, ['CFP Board', 'Find and verify a certified financial planner.', 'https://www.cfp.net/']],
      tools: [['Cost of advice', 'See what a yearly fee takes over time.', '/personal-finance/advisor-costs'], ['Risk profile', 'Find how much risk you can accept.', '/personal-finance/risk-profile'], ['Retirement planner', 'Test savings and spending over time.', '/tools/retirement']]
    },
    loans: {
      deck: 'Personal, car and business loans: rates, rules and how to compare one offer with another.',
      points: [['Compare the APR', 'It includes most fees, so it is fairer than the interest rate alone. Compare loans of the same length.'],
        ['Look at the total', 'A longer loan lowers the monthly payment and raises the interest you pay in the end.'],
        ['Know what you could lose', 'If a car or home backs the loan, the lender can take it when payments stop.']],
      terms: [['APR', 'The yearly cost of a loan, with most fees included.'], ['Secured loan', 'A loan backed by something you own.'],
        ['Default', 'Failing to repay as agreed.'], ['Refinancing', 'Replacing a loan with a new one, usually to change the rate or length.']],
      sources: [cfpb, S.ftc, S.fed],
      tools: [T.loan, debts, ['Debt payoff', 'See what an extra payment saves.', '/tools/debt-payoff']]
    },
    'rebuilding-credit': {
      deck: 'Practical steps and reporting for anyone with a low score, missed payments or debt in collections.',
      points: [['Read your reports and fix mistakes', 'US residents can get free reports from Equifax, Experian and TransUnion at AnnualCreditReport.com. Dispute errors with the bureau, which usually has 30 days to investigate.'],
        ['Pay on time and use less of your limit', 'Payment history has the most weight in common scores. Set up automatic payment of the minimum, and try to stay under 30% of each card limit.'],
        ['Avoid quick fixes', 'No company can remove correct information. In the US, a credit repair company cannot charge you before it does the work.']],
      terms: [['Credit utilization', 'The share of your card limits that you are using.'], ['Secured card', 'A card backed by a deposit. It helps when the issuer reports your payments.'],
        ['Collections', 'When a lender passes or sells an unpaid debt to a company that collects it.'], ['Negative item', 'A late payment or default on a report. Most stay for seven years, and some bankruptcies for ten.']],
      sources: [['AnnualCreditReport.com', 'The official site for free US credit reports.', 'https://www.annualcreditreport.com/'], cfpb, ['National Foundation for Credit Counseling', 'Nonprofit credit counselors.', 'https://www.nfcc.org/']],
      tools: [['Credit score planner', 'See which steps matter most for you.', '/personal-finance/credit-score'], debts, ['Budget planner', 'Find money for payments each month.', '/personal-finance/budgeting']]
    }
  };
};
