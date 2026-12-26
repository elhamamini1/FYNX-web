'use strict';
/* Company results, investing styles, work, defense and city topics. Same format and rules as content/topic-sections.cjs,
 * which merges this file: original FYNX writing, no prices, office holders or figures that change. */
module.exports = (S, T) => {
  const investor = ['Investor.gov', 'Plain explanations of investing from the SEC.', 'https://www.investor.gov/'];
  const travel = ['State Department travel', 'Advice and entry rules by country.', 'https://travel.state.gov/'];
  const osha = ['OSHA', 'Workplace safety rules and how to report a hazard.', 'https://www.osha.gov/'];
  const rankings = ['Company rankings', 'Order US-listed companies by size, sales or profit.', '/markets/rankings'];
  const compare = ['Compare investments', 'Put returns and risk side by side.', '/markets/compare'];
  const screener = ['Screener', 'Search every US stock and ETF.', '/screener'];
  const notes = ['Closing Note', 'The day in markets, after the bell.', '/research/closing-note'];
  const calendar = ['Economic calendar', 'Scheduled releases and policy events.', '/calendar'];
  const budget = ['Budget planner', 'Give each cost a monthly limit.', '/personal-finance/budgeting'];
  const following = ['Your News', 'Follow this topic and save the stories you want to keep.', '/news/your-news'];
  const weather = ['Weather', 'Forecasts for the place you are going.', '/weather'];
  return {
    'earnings-news': {
      deck: 'Company results as they are reported: sales, profit, forecasts and how investors reacted.',
      points: [['Beat what?', 'A “beat” compares results with analysts’ estimates, not with last year. Check both.'],
        ['Look past the adjusted number', 'Companies may leave out costs they call unusual. Compare the adjusted figure with the one under standard accounting rules.'],
        ['The forecast can matter more', 'Shares often move on what managers expect next, even after a good quarter.']],
      terms: [['Earnings per share', 'Profit divided by the number of shares.'], ['Guidance', 'A company’s own forecast of its results.'],
        ['GAAP', 'The standard accounting rules used by US companies.'], ['Year over year', 'A comparison with the same period a year earlier.']],
      sources: [S.sec, investor, ['Nasdaq earnings calendar', 'Expected report dates and estimates.', 'https://www.nasdaq.com/market-activity/earnings']],
      tools: [T.earnings, T.financials, T.filings]
    },
    'wall-street': {
      deck: 'Banks, brokers, exchanges and fund managers: the firms that run the markets, and the mood on the trading floor.',
      points: [['Who gains if you agree?', 'A bank may own, trade or sell what it recommends. The disclosures at the end of a report say so.'],
        ['One firm’s view is one view', 'Strategists at large banks often disagree. A headline usually quotes the boldest.'],
        ['A record is common in a rising market', 'New highs happen in most growing years. Compare the size of the move, not only the word.']],
      terms: [['Investment bank', 'A firm that helps companies raise money, buy rivals and trade.'], ['Market maker', 'A firm that always quotes a price to buy and to sell.'],
        ['Short seller', 'Someone who borrows and sells shares, hoping to buy them back for less.'], ['Prime broker', 'The bank that lends to and clears trades for a hedge fund.']],
      sources: [['New York Stock Exchange', 'Hours, holidays and market notices.', 'https://www.nyse.com/'], S.finra, S.sec],
      tools: [notes, ['Market breadth', 'How many shares rose or fell.', '/markets/breadth'], rankings]
    },
    'stock-picks': {
      deck: 'Stocks that writers and analysts at other publishers are recommending. These are their views, not advice from FYNX.',
      points: [['Does the writer own it?', 'Many articles say at the end whether the author or the publisher holds the shares.'],
        ['What would prove it wrong?', 'A useful case names the risk and the number to watch. A list of good news does not.'],
        ['Check the earlier picks', 'Winners get repeated and losers are forgotten. Look for a full record, compared with an index.']],
      terms: [['Buy rating', 'An analyst’s view that a share should do better than its rivals or the market.'], ['Valuation', 'What a share costs compared with profit, sales or assets.'],
        ['Conviction', 'How sure someone is of an idea. It is not evidence.'], ['Position size', 'How much of your money goes into one investment.']],
      sources: [investor, S.finra, S.sec],
      tools: [screener, T.valuation, compare]
    },
    'income-investing': {
      deck: 'Dividends, bonds, funds and other ways to be paid while you hold an investment.',
      points: [['A very high yield can be a warning', 'Yield rises when the price falls. The market may expect the payment to be cut.'],
        ['Is it income or your own money?', 'Some funds pay out part of what you put in. The notice calls it a return of capital.'],
        ['Count the tax', 'Interest and dividends can be taxed differently. Compare what you keep, not only what you are paid.']],
      terms: [['Dividend yield', 'Yearly dividends divided by the share price.'], ['Payout ratio', 'The share of profit paid out as dividends.'],
        ['Ex-dividend date', 'The first day a buyer no longer gets the next dividend.'], ['Bond ladder', 'Bonds that mature in different years, to spread the risk.']],
      sources: [investor, ['TreasuryDirect', 'Buy US savings bonds and Treasury securities.', 'https://www.treasurydirect.gov/'], ['FINRA bond data', 'Prices and yields for US bonds.', 'https://www.finra.org/finra-data/fixed-income']],
      tools: [['Screener', 'Find companies by yield, then check the reason.', '/screener'], ['Bond calculator', 'Work out yield, price and duration.', '/tools/bond-calculator'], ['Compare funds', 'Put fees and returns side by side.', '/tools/fund-comparison']]
    },
    'financial-planning': {
      deck: 'Goals, budgets, emergency savings and big decisions, one step at a time.',
      points: [['Begin with the next emergency', 'Even one month of costs set aside keeps a surprise from becoming a debt.'],
        ['Rules of thumb are averages', 'Advice such as “save 15%” cannot know your rent, health or family. Use it as a starting point.'],
        ['Ask how the advice is paid for', 'A planner paid by commission and one paid by a fee have different reasons to recommend a product.']],
      terms: [['Net worth', 'What you own minus what you owe.'], ['Emergency fund', 'Savings kept for sudden costs.'],
        ['Fiduciary', 'Someone legally required to act in your best interest.'], ['Time horizon', 'How long before you need the money.']],
      sources: [['Consumer Financial Protection Bureau', 'Guides, worksheets and a way to complain.', 'https://www.consumerfinance.gov/'], S.adviser, ['Consumer.gov', 'US government basics on money, credit and scams.', 'https://consumer.gov/']],
      tools: [budget, T.savings, T.networth]
    },
    military: {
      deck: 'Armed forces, bases, equipment and defense decisions around the world.',
      points: [['Who released the information?', 'Armies share what helps them. Look for a second source, especially during a conflict.'],
        ['Ordered, built or in service?', 'New equipment can take ten years or more from a contract to daily use.'],
        ['Protect people who serve', 'Do not repost troop movements or the names of casualties before the families are told.']],
      terms: [['Deployment', 'Sending forces to a place for a mission.'], ['Deterrence', 'Preventing an attack by making its cost clear.'],
        ['Reserve', 'Part-time forces who can be called up.'], ['Procurement', 'How a military buys equipment and services.']],
      sources: [['Government Accountability Office', 'Audits of US weapons programs and military spending.', 'https://www.gao.gov/'], ['NATO', 'Statements, exercises and spending by member.', 'https://www.nato.int/'], ['SIPRI', 'Independent data on military spending and arms sales.', 'https://www.sipri.org/databases']],
      tools: [T.world, ['Aerospace & Defense', 'The companies behind the equipment.', '/news/aerospace-defense'], ['Geopolitics', 'Alliances, sanctions and disputes.', '/news/geopolitics']]
    },
    'workplace-culture': {
      deck: 'Managers, colleagues, office rules and remote work: what makes a job good or hard to bear.',
      points: [['Who answered the survey?', 'Many workplace studies are paid for by firms that sell office software. Check who asked and how many replied.'],
        ['One company is not every company', 'A rule at a famous firm makes news because it is unusual.'],
        ['Write things down', 'If you face harassment or unsafe work, keep dates and messages. Your rights depend on where you work.']],
      terms: [['Hybrid work', 'Splitting time between home and the office.'], ['Engagement', 'How involved people feel in their work.'],
        ['Attrition', 'People leaving a company over a period.'], ['Psychological safety', 'Being able to speak up without fear of punishment.']],
      sources: [['EEOC', 'US rules on discrimination and harassment.', 'https://www.eeoc.gov/'], osha, ['Gallup Workplace', 'Long-running surveys of workers.', 'https://www.gallup.com/workplace/']],
      tools: [['Future of Work', 'AI, skills and new ways of working.', '/news/future-of-work'], ['Careers & Jobs', 'Hiring, pay and changing jobs.', '/news/careers'], T.income]
    },
    'asia-tech': {
      deck: 'Chips, phones, AI and online platforms from China, Taiwan, Japan, South Korea, India and Southeast Asia.',
      points: [['Where is it listed?', 'The same company may trade in Hong Kong, New York or only at home, with different rules for shareholders.'],
        ['Check the export rules', 'Limits on advanced chips change what can be sold and to whom. Read the date and the scope.'],
        ['Time zones move the news', 'Asian markets close before New York opens. An overnight headline may already be in the price.']],
      terms: [['Foundry', 'A factory that makes chips designed by other companies.'], ['Super app', 'One app for messages, payments, shopping and more.'],
        ['ADR', 'A US-traded certificate that stands for shares of a foreign company.'], ['Export control', 'A government limit on selling certain technology abroad.']],
      sources: [['Taiwan Stock Exchange', 'Company notices and monthly sales.', 'https://www.twse.com.tw/en/'], ['HKEXnews', 'Filings by companies listed in Hong Kong.', 'https://www.hkexnews.hk/'], ['Bureau of Industry and Security', 'US export rules.', 'https://www.bis.gov/']],
      tools: [['Asia news', 'Headlines and facts for the region.', '/news/region-asia'], ['Overnight Desk', 'See how markets moved while New York slept.', '/markets/overnight'], ['World indexes', 'Tokyo, Hong Kong, Mumbai and more.', '/markets/indexes']]
    },
    'tech-regulation': {
      deck: 'Rules for AI, social media, app stores, privacy and big technology companies.',
      points: [['Bill, law or rule?', 'Many bills never pass. A law may still need detailed rules before anything changes for you.'],
        ['The fine is often not final', 'Companies usually appeal, and the amount can be cut or thrown out years later.'],
        ['Which country?', 'A service may change in Europe and stay the same elsewhere.']],
      terms: [['Antitrust', 'Laws against abuse of market power.'], ['Gatekeeper', 'A large platform with extra duties under EU law.'],
        ['Age verification', 'Checking how old a user is before showing content.'], ['Consent', 'A clear yes to the use of your data.']],
      sources: [S.ftc, ['European Commission digital policy', 'EU rules, investigations and decisions.', 'https://digital-strategy.ec.europa.eu/en'], ['Congress.gov', 'Bills, votes and the status of US laws.', 'https://www.congress.gov/']],
      tools: [['Policy & Regulation', 'New rules in every sector.', '/news/policy'], ['Artificial Intelligence', 'Models, chips and the companies behind them.', '/news/artificial-intelligence'], T.filings]
    },
    'press-releases': {
      deck: 'Announcements written by companies and organizations: deals, products, results and appointments.',
      points: [['The company wrote it', 'A press release is one side of the story. Look for reporting that asked questions.'],
        ['Read the warning at the end', 'The paragraph about forward-looking statements lists what could go wrong.'],
        ['Small company, big claim', 'Be careful when a little-known stock announces a huge partnership. Check that the partner says so too.']],
      terms: [['Forward-looking statement', 'A claim about the future that may not come true.'], ['Letter of intent', 'An early agreement that is often not binding.'],
        ['Private placement', 'Selling shares or debt to chosen investors.'], ['Boilerplate', 'The standard paragraph that describes the company.']],
      sources: [S.sec, ['PR Newswire', 'Announcements from companies and agencies.', 'https://www.prnewswire.com/'], ['Business Wire', 'Announcements and regulatory news.', 'https://www.businesswire.com/']],
      tools: [T.filings, T.symbol, ['Submit a tip', 'Tell the newsroom what you know.', '/submit-a-tip']]
    },
    conferences: {
      deck: 'Summits, trade shows and forums where leaders, companies and investors meet.',
      points: [['A stage is a sales pitch', 'New products shown at a trade fair may ship late or never. Look for a price and a date.'],
        ['What was agreed?', 'Photos and speeches come easily. Read the final statement for commitments.'],
        ['Check the organizer before you pay', 'Fake conferences sell tickets and stands. Book from the official site.']],
      terms: [['Keynote', 'The main speech of an event.'], ['Side event', 'A smaller meeting held around the main one.'],
        ['Communiqué', 'The statement published after an official meeting.'], ['Investor day', 'A company’s meeting with shareholders and analysts.']],
      sources: [['World Economic Forum', 'Program and recordings from Davos and other meetings.', 'https://www.weforum.org/'], ['CES', 'The yearly technology show in Las Vegas.', 'https://www.ces.tech/'], ['UN Climate Change', 'Dates and documents of the climate summits.', 'https://unfccc.int/']],
      tools: [['Events and Q&A', 'What is coming up in the markets.', '/events'], calendar, ['Video', 'Reports, live channels and documentaries.', '/video']]
    },
    'city-guides': {
      deck: 'Where to eat, stay and walk, and what is on this week in cities around the world.',
      points: [['When was it written?', 'Restaurants close and hours change. Check the place’s own page before you go.'],
        ['Was the trip free?', 'Good guides say when a hotel or tourist board paid.'],
        ['Look up local rules', 'Visitor taxes, booking times and transport passes differ from city to city.']],
      terms: [['Shoulder season', 'The weeks between busy and quiet, often cheaper.'], ['Tourist tax', 'A local charge per night or per visit.'],
        ['City pass', 'One ticket for transport and several sights.'], ['Timed entry', 'A ticket for a fixed arrival time.']],
      sources: [travel, ['UNESCO World Heritage', 'Protected places to visit.', 'https://whc.unesco.org/'], ['CDC Travelers’ Health', 'Vaccines and health notices by country.', 'https://wwwnc.cdc.gov/travel']],
      tools: [weather, ['Exchange rates', 'See what your money buys abroad.', '/markets/exchange-rates'], T.savings]
    }
  };
};
