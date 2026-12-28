/* Structured courses. "read" steps are short plain-language lessons; "link" steps open a FYNX lesson, tool or glossary. */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxPaths = api; })(typeof globalThis === 'undefined' ? this : globalThis, function () {
  'use strict';
  const read = (id, title, ...body) => ({id, title, body}), link = (id, title, about, href) => ({id, title, about, href});
  const q = (ask, options, answer, why) => ({ask, options, answer, why});
  const practice = (id, title, text, action, url) => ({...read(id, title, text), action, url});
  const PATHS = [
    {id: 'investing', title: 'Investing for Beginners', about: 'What you own when you invest, and how to start without rushing.', steps: [
      read('what', 'What investing means', 'When you invest, you put money into something that may grow over years. A share is a small piece of a company. A bond is a loan that pays you interest. A fund holds many shares or bonds at once.', 'Prices move every day, and any of them can fall. Money you will need soon, such as rent or an emergency fund, does not belong in investments that can drop just when you need it.'),
      read('risk', 'Risk, reward and spreading out', 'Investments that can grow faster can usually fall further too. No one can offer high returns with no risk. Someone who promises that may be running a scam.', 'Owning many companies means one bad result hurts less. This is called diversification. It lowers the damage from a single company, but it does not protect you when the whole market falls.'),
      link('market', 'How the stock market is organized', 'Exchanges, brokers, orders and who does what.', '/learn/lessons/stocks/a-beginners-guide-to-stock-market-structure'),
      link('etf', 'Funds for new investors', 'How exchange-traded funds work and what they cost.', '/learn/lessons/funds/etf-basics-for-new-traders'),
      link('compound', 'See growth over time', 'Change the return and the years, and watch what a small difference does.', '/tools/compound'),
      link('practice', 'Practice with pretend money', 'Place your first order in the simulator.', '/paper-trading')],
      quiz: [q('What is a share?', ['A small piece of a company', 'A loan to a company', 'A bank account that pays interest'], 0, 'A share makes you a part owner. A loan to a company is a bond.'),
        q('What does diversification do?', ['Guarantees a profit', 'Softens the damage when one company does badly', 'Stops your account falling in a crash'], 1, 'It spreads company risk. A broad market fall still affects you.'),
        q('Someone offers 5% a month, guaranteed. What is the best reading?', ['A good chance to act quickly', 'Normal for shares', 'A warning sign of a scam'], 2, 'High returns with no risk do not exist. A guarantee like this is a classic warning sign.'),
        q('Which money fits long-term investing best?', ['Next month’s rent', 'Money you will not need for many years', 'Your only emergency savings'], 1, 'Time lets you wait out falls instead of selling at a bad moment.')]},
    {id: 'stock-practice', title: 'Stock investing in 12 steps', about: 'Research a company, rehearse an order and review the result. Use one step a day or work at your own pace.', steps: [
      practice('question', 'Set a research question', 'Start with a business you can explain in one sentence. Write down who pays it, what customers receive and what could cause them to leave. Choose one result you can check in the next report.', 'Find a company', '/company'),
      practice('filing', 'Read past the headline', 'In a US annual report, start with the business description, risks and management discussion. Find the largest source of sales. Check the cash flow statement to see how much cash the company actually collected.', 'Search filings', '/markets/filings'),
      practice('compare', 'Pick a fair comparison', 'Compare two competitors over the same dates and in the same currency. Look for differences in debt and margins. A lower share price alone tells you little about the value of the business.', 'Compare companies', '/markets/compare'),
      practice('charts', 'Read a stock chart', 'Check the interval and scale first. On a candlestick chart the body spans the open and close. The wicks mark the high and low. Pause a replay before a large move and describe only what was visible at that moment.', 'Open chart replay', '/markets/chart-replay'),
      practice('trend', 'Track a market trend', 'Compare the index move with the number of rising stocks and the share above their moving averages. A few large companies can lift the index while most shares decline. Record a date and compare again next week.', 'Check market breadth', '/markets/breadth'),
      practice('timing', 'Test market timing', 'Mark the first date you would have acted, then advance a replay without looking ahead. Compare the outcome with holding throughout the same window. Include the trade back in, the spread and fees. Try several starting dates.', 'Try a replay', '/markets/chart-replay'),
      practice('buy', 'How to buy stocks', 'In the practice account, confirm the symbol, side, shares and estimated total. Compare a market order with a buy limit below the displayed price. A market order can fill at a different price. A limit caps the price you pay but may never fill.', 'Practice an order', '/paper-trading'),
      practice('plan', 'Write an investing action plan', 'Record your reason, time horizon, review date and what evidence would change your mind. Set a loss budget. Compare a planned exit with an overnight gap below it. A stop order cannot guarantee a particular exit price.', 'Check position size', '/tools/position-size'),
      practice('swing', 'Understand swing trading', 'A swing trade aims to capture a move over several sessions. Check the next earnings date, then examine how the shares opened after past announcements. A gap can pass straight through an intended exit while the market is closed.', 'Check earnings dates', '/earnings'),
      practice('short', 'Understand short selling', 'A short seller borrows shares, sells them and must return them. In a hypothetical sale at $40 and repurchase at $65, the loss is $25 per share before borrowing fees and other costs. The price can keep rising, so the potential loss has no fixed upper limit.', 'Read about short sales', 'https://www.investor.gov/introduction-investing/investing-basics/glossary/short-sales'),
      practice('sell', 'When to review a sale', 'Check whether the original reason still holds, how large the position has become and when you need the money. Compare keeping, trimming and closing it. Include fees, any relevant taxes and what would replace the holding.', 'Review concentration', '/tools/portfolio-checkup'),
      practice('review', 'Review the decision', 'Compare your initial notes with the result. Separate the change in the business from a broad market move. Identify one thing you could have known beforehand and one thing that only became clear later.', 'Review the week', '/markets/stock-lists?list=weekly')],
      quiz: [
        q('A buy limit is below the available price. What can happen?', ['It must fill immediately', 'It may never fill', 'It converts to a market order'], 1, 'The limit sets a maximum purchase price. A seller may never offer that price.'),
        q('An index rises while most members fall. What could explain it?', ['A few heavily weighted stocks rose', 'Every member has the same return', 'Trading has stopped'], 0, 'A large holding can outweigh losses in many smaller ones.'),
        q('Shares sold short at $40 are bought back at $65. What is the result per share before costs?', ['$25 profit', '$65 loss', '$25 loss'], 2, 'The repurchase costs $25 more than the short sale brought in.'),
        q('What keeps a replay exercise free of hindsight?', ['Picking only winning examples', 'Writing the rule before advancing the chart', 'Ignoring fees'], 1, 'A dated decision lets you compare what you knew then with what happened later.')]},
    {id: 'retirement', title: 'Retirement Basics', about: 'Saving, inflation and making money last, in plain words.', steps: [
      read('three', 'Where retirement money comes from', 'Most people rely on a mix: government benefits such as Social Security, a workplace plan or pension, and their own savings. Knowing the size of each piece shows how much the savings have to cover.', 'In the United States, you can see your own estimated benefit by signing in at ssa.gov. Starting benefits earlier means a smaller monthly amount. Waiting, up to age 70, means a larger one.'),
      read('inflation', 'Why inflation matters so much', 'Inflation makes prices rise over time. At 3% a year, something that costs $100 today costs about $181 in 20 years. A plan that ignores inflation will look better than it is.', 'That is why the FYNX planner shows results in today’s dollars.'),
      read('order', 'The danger of a bad start', 'Two retirees can earn the same average return and end up in different places. The one who meets big losses in the first years, while also taking money out, has less left to recover when markets rise.', 'People prepare for this by keeping some money in safer places, staying flexible about spending, or both. Which mix suits you is a good question for a licensed adviser.'),
      link('plan', 'Try the retirement planner', 'Enter your own numbers and see how long savings may last.', '/tools/retirement'),
      link('bonds', 'How bonds behave', 'Why bond prices fall when interest rates rise.', '/learn/lessons/bonds/bond-prices-and-yields-explained'),
      link('taxes', 'Tax guides', 'General information about tax and savings accounts.', '/news/taxes')],
      quiz: [q('At 3% inflation, roughly what does a $100 basket cost in 20 years?', ['$103', '$160', '$181'], 2, '100 × 1.03 to the power of 20 is about 181.'),
        q('What usually happens to monthly Social Security if you start it early?', ['It is smaller', 'It is larger', 'It does not change'], 0, 'Starting early means a lower monthly amount for life.'),
        q('Why are losses in the first years of retirement so harmful?', ['They cancel Social Security', 'You are taking money out while the balance is down', 'Markets never recover'], 1, 'Withdrawals during a fall leave less money to grow later.'),
        q('What does “today’s dollars” mean?', ['The figure has inflation taken out', 'The money must be spent today', 'The figure has tax taken out'], 0, 'It shows what the amount would buy at today’s prices.')]},
    {id: 'economy', title: 'Understanding the Economy', about: 'Growth, inflation, jobs and interest rates, and why markets care.', steps: [
      read('gdp', 'Growth, prices and jobs', 'Gross domestic product, or GDP, is the value of everything a country produces. Inflation is how fast prices rise. Unemployment is the share of people looking for work who cannot find it.', 'Together they show whether an economy is speeding up, slowing down or overheating.'),
      read('banks', 'What central banks do', 'A central bank, such as the Federal Reserve, sets a key interest rate. Raising it makes borrowing dearer and tends to cool prices. Cutting it makes borrowing cheaper and tends to support growth.', 'Effects take months, so central banks act on where they think the economy is heading.'),
      link('world', 'Compare countries', 'See growth, inflation, debt and rates on one map.', '/world'),
      link('surprise', 'Why markets move on data', 'Prices react to the gap between the number and what people expected.', '/learn/lessons/economy/how-markets-react-to-data-surprises'),
      link('cycle', 'Follow the policy cycle', 'How rate rises and cuts tend to unfold.', '/learn/lessons/economy/policy-cycle-mapping'),
      link('calendar', 'Find the next release', 'Upcoming economic events in your time zone.', '/calendar')],
      quiz: [q('What does GDP measure?', ['Government debt', 'The value of what a country produces', 'The price of shares'], 1, 'GDP adds up the goods and services produced.'),
        q('Why might a central bank raise its rate?', ['To cool rising prices', 'To make loans cheaper', 'To lift share prices'], 0, 'Dearer borrowing slows spending, which can ease inflation.'),
        q('Inflation comes in exactly as expected. What is most likely?', ['A huge market move', 'A smaller reaction than a surprise would cause', 'Markets close'], 1, 'Expected news is mostly in the price already.'),
        q('Inflation falls from 6% to 3%. What happened to prices?', ['They fell by half', 'They stayed the same', 'They still rose, but more slowly'], 2, 'Lower inflation means slower rises. Prices fall only when inflation is negative.')]},
    {id: 'daytrading', title: 'Day Trading Risk', about: 'What to understand before you trade within a single day.', steps: [
      read('odds', 'The hard part', 'Day traders open and close positions on the same day. Studies of real accounts in several countries have found that most people who do it lose money after costs.', 'Every trade pays a cost, through the spread, a commission or both. Ten trades a day pay it ten times, before any skill shows up.'),
      read('borrow', 'Trading with borrowed money', 'Leverage lets you control a position larger than your cash. With 10 times leverage, a 1% move against you costs 10% of the money you put up.', 'Losses can pass the amount you planned to risk, because prices can jump past a stop order. Brokers also set margin rules for frequent day traders. Ask yours which apply to you.'),
      link('size', 'Size a position', 'Work out how many units fit the loss you can accept.', '/learn/lessons/stocks/position-sizing-without-guesswork'),
      link('stops', 'Stops in fast markets', 'What a stop order can and cannot do.', '/learn/lessons/futures/stop-management-in-fast-markets'),
      link('ruin', 'Know your limits', 'Practical risk management rules.', '/risk-management'),
      link('mind', 'The psychology', 'Revenge trading, overconfidence and how to spot them.', '/trading-psychology'),
      link('paper', 'Practice first', 'Finish the beginner challenges with pretend money.', '/paper-trading')],
      quiz: [q('With 10 times leverage, what does a 1% move against you cost?', ['1% of your money', '10% of your money', 'Nothing until you close'], 1, 'Leverage multiplies the move: 10 × 1% = 10%.'),
        q('Can a stop order fill at a worse price than you set?', ['Yes, if the price jumps past it', 'No, never', 'Only on weekends'], 0, 'A stop becomes a market order, so a gap can fill it at a worse price.'),
        q('What have studies of day traders’ accounts mostly found?', ['Most made steady money', 'Results matched bank interest', 'Most lost money after costs'], 2, 'Costs and competition leave most day traders with losses.'),
        q('You just lost twice your planned amount. What is the safer next step?', ['Double the next trade', 'Stop and review what happened', 'Remove your stop'], 1, 'Trying to win it back quickly often turns one loss into several.')]},
    {id: 'options', title: 'Options 101', about: 'Calls, puts and the ways an option can lose value.', steps: [
      read('contract', 'What an option is', 'A call gives the buyer the right to buy at a set price, called the strike, up to a set date. A put gives the right to sell. The buyer pays a price called the premium.', 'A standard US stock option covers 100 shares. A premium quoted at $2 therefore costs $200, plus fees.'),
      read('lose', 'How buyers and sellers lose', 'A buyer can lose the whole premium if the option ends worthless. The share has to move the right way, far enough, before the date.', 'A seller collects the premium but takes on the duty. Selling a call without owning the shares can, in theory, lose an unlimited amount.'),
      link('basics', 'Contract basics', 'Strikes, expiry and moneyness with worked numbers.', '/learn/lessons/options/options-contract-basics'),
      link('greeks', 'Read the Greeks', 'What moves an option’s price, and by how much.', '/learn/lessons/options/reading-the-greeks-in-real-time'),
      link('defined', 'Limit the damage', 'Strategies where the largest loss is known at the start.', '/learn/lessons/options/defined-risk-strategies'),
      link('calc', 'Try the numbers', 'Price an option and see its payoff.', '/tools/options')],
      quiz: [q('A standard US option is quoted at $2. What does one contract cost before fees?', ['$2', '$20', '$200'], 2, 'One contract covers 100 shares, so 2 × 100 = $200.'),
        q('What is the most a buyer of one call can lose?', ['The premium paid, plus fees', 'An unlimited amount', 'The strike price'], 0, 'The buyer has a right, not a duty, so the loss stops at what was paid.'),
        q('What does a put give its buyer?', ['The duty to buy', 'The right to sell at the strike', 'A dividend'], 1, 'A put is the right to sell at the strike price.'),
        q('The share does not move for a month. What usually happens to an option you bought?', ['It gains value', 'It loses value as time runs out', 'It is refunded'], 1, 'With less time left, the option is worth less. This is time decay.')]},
    {id: 'statements', title: 'Reading a Financial Statement', about: 'The three reports every public company files, and what to look for.', steps: [
      read('income', 'The income statement', 'It covers a period, such as a year. Revenue is what customers paid. Take away all costs and you reach net income, the profit. Net margin is profit divided by revenue.', 'Example: revenue of $200 million and net income of $20 million give a net margin of 10%.'),
      read('balance', 'The balance sheet', 'It is a photo of one day. Assets are what the company owns. Liabilities are what it owes. What is left is equity. Assets always equal liabilities plus equity.', 'Compare debt with equity, and cash with bills due within a year.'),
      read('cash', 'The cash flow statement', 'Profit is not cash. A company can book a sale today and be paid months later. This statement shows real money moving in and out.', 'Operating cash flow minus spending on buildings and equipment is often called free cash flow. Profits that never turn into cash deserve a closer look.'),
      link('real', 'Open a real company', 'Read annual figures and follow each one to its SEC filing.', '/tools/company-financials'),
      link('score', 'See how the pieces combine', 'Twelve factors with every input shown.', '/tools/research-score'),
      link('earnings', 'Follow results day', 'See who reports next and what they filed.', '/earnings')],
      quiz: [q('Revenue is $50 million and net income is $5 million. What is the net margin?', ['5%', '10%', '45%'], 1, '5 ÷ 50 = 10%.'),
        q('Assets are $90 million and liabilities are $60 million. What is equity?', ['$30 million', '$150 million', '$60 million'], 0, 'Equity is assets minus liabilities: 90 − 60 = 30.'),
        q('Which statement shows one day, not a period?', ['Income statement', 'Cash flow statement', 'Balance sheet'], 2, 'The balance sheet is a snapshot on one date.'),
        q('Profit rises each year but operating cash flow keeps falling. What does it suggest?', ['A guaranteed good investment', 'A reason to look closer', 'The company has no debt'], 1, 'Profit that does not become cash can point to slow-paying customers or aggressive accounting.')]}];
  const academy = typeof module==='object' && module.exports ? require('./academy.js') : rootAcademy();
  function rootAcademy() { return typeof window === 'object' ? window.FynxAcademy : null; }
  for (const [id,title,about,ordered,task] of academy?.routes || []) {
    const steps=ordered.split(' ').map(key=>academy.cases[key]);
    const quiz=steps.slice(0,4).map((x,i)=>{
      const value=x.compute(x.initial),fmt=n=>n.toFixed(2);
      const options=[fmt(value+1),fmt(value-2),fmt(value+3)];options.splice(i,0,fmt(value));
      return q(x.title+' '+x.label+' = '+x.initial+'. Find '+x.result+'.',options,i,x.formula+' = '+fmt(value)+'. '+x.body[1]);
    });
    PATHS.push({id,title,about,steps:[...steps,read('decision','Decision memo',task)],quiz});
  }
  const PASS = 0.75;
  const progress = (path, state) => { const s = state?.[path.id] || {}, done = path.steps.filter(x => s.steps?.includes(x.id)).length, total = path.steps.length + 1, passed = s.passed === true; return {done, passed, total, percent: Math.round((done + (passed ? 1 : 0)) / total * 100), complete: passed && done === path.steps.length}; };
  function grade(path, answers) { const right = path.quiz.filter((x, i) => answers[i] === x.answer).length; return {right, total: path.quiz.length, passed: right / path.quiz.length >= PASS}; }
  return {PATHS, PASS, progress, grade};
});
