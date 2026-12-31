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
  // Reuse the existing path state, grading and print flow. Each step pairs a
  // task in an existing FYNX product with a check and its worked answer.
  const levels=['Beginner','Intermediate','Advanced','Professional'];
  const existing={
    investing:0, 'stock-practice':1, retirement:0, economy:0, daytrading:1,
    options:1, statements:0, corporate:2, valuation:2, philosophies:2,
    'capital-decisions':3, 'price-decisions':3
  };
  for(const path of PATHS) path.level=levels[existing[path.id]];
  function workshop(id,level,title,about,rows) {
    PATHS.push({id,level:levels[level],title,about,
      steps:rows.map(([key,label,url,task])=>practice(key,label,task,'Open the exercise resource',url)),
      quiz:rows.map(([,,,task,ask,answers,correct,why])=>q(task+' '+ask,answers,correct,why))});
  }
  const money='/personal-finance/',company='/corporate-finance/',tools='/tools/',map='/finance-map/';
  workshop('literacy',0,'Financial literacy','Build a monthly plan and distinguish cash on hand from wealth.',[
    ['cash','Reconcile the month',money+'budgeting','Use a fictional budget. Start with 2,600 in take-home pay. Split 2,150 of spending between essentials and flexible costs. Work out what remains.','What is the monthly surplus?',['450','2,150','4,750'],0,'Take-home pay minus spending is 2,600 − 2,150 = 450.'],
    ['reserve','Plan for an interruption',money+'savings-goals','Set a sample goal of three months of essential bills at 1,400 each. Subtract 900 already set aside.','What remains to save?',['4,200','3,300','500'],1,'Three months cost 4,200. The existing reserve covers 900 of it.'],
    ['borrowing','Test a loan',money+'loan-calculator','Compare a loan at two terms. For a separate zero-interest example divide 1,200 among 12 equal payments with no charges.','What is each payment in the zero-interest case?',['12','120','100'],2,'Divide 1,200 by 12. Any interest or fees would change the comparison.'],
    ['balance','Prepare a balance sheet',money+'net-worth','List assets and debts as of one date. Compare 7,000 in assets with 2,500 in debt. Keep monthly income out of this snapshot.','What is net worth?',['4,500','9,500','2,500'],0,'Assets less outstanding liabilities give 4,500.']
  ]);
  workshop('forex',1,'Forex trading','Read a currency quote, measure spread and identify shared exposure in a simulation.',[
    ['quote','Read the pair','/learn/lessons/forex/understanding-currency-pair-behavior','Write EUR/USD 1.10 as dollars per euro. Convert a hypothetical 200 euros before costs.','How many dollars?',['181.82','220','200'],1,'The quote is USD per EUR. Multiply 200 by 1.10.'],
    ['spread','Check both sides',tools+'forex','Compare a bid of 1.1000 with an ask of 1.1003. For this pair, one pip is 0.0001.','What is the displayed spread?',['30 pips','0.3 pip','3 pips'],2,'The difference of 0.0003 divided by 0.0001 is 3.'],
    ['risk','Measure a price change',map+'currency-pairs','Use a hypothetical long position of 1,000 euros. Compare 1.10 with 1.09 and exclude costs.','What is the change in USD?',['−10','+10','−100'],0,'The position loses 0.01 dollar per euro on 1,000 euros.'],
    ['basket','Look through the positions','/learn/lessons/forex/correlation-and-basket-exposure','Identify which currency is sold in both a long EUR/USD and a long GBP/USD position.','Which currency is shared on the short side?',['GBP','USD','EUR'],1,'Both purchases of the base currency are funded by selling the quoted dollar.']
  ]);
  workshop('crypto',1,'Cryptocurrency markets','Compare custody, trading costs and downside across spot and leveraged exposure.',[
    ['spot','Distinguish the instruments','/learn/lessons/crypto/spot-vs-perpetual-futures','Compare buying an asset directly with taking a price-linked position in a contract. Identify which requires checking funding terms.','Which can have periodic funding payments?',['A cash deposit','A spot purchase alone','A perpetual futures position'],2,'Funding is a feature of many perpetual contracts. Check the actual venue rules.'],
    ['custody','Review custody',map+'digital-wallets','List who controls signing access for each custody arrangement. Do this on paper without entering credentials.','What should stay private?',['A recovery phrase','A public product guide','A fee schedule'],0,'Someone with a recovery phrase may be able to move the assets.'],
    ['cost','Reconcile units',map+'cryptocurrency','Assume an order costs 500 before a 0.4% cash fee. Calculate total cash required.','What is the fee?',['20','2','0.20'],1,'Multiply 500 by 0.004. Total outlay is 502.'],
    ['stress','Model a drawdown','/learn/lessons/crypto/risk-during-high-volatility-regimes','Stress an unleveraged position from 80 to 60. Express the loss relative to the starting value.','What is the loss percentage?',['20%','33.3%','25%'],2,'The 20 loss is one quarter of the initial 80.']
  ]);
  workshop('futures',2,'Futures trading','Translate contract specifications into position exposure and loss scenarios.',[
    ['size','Read the multiplier','/learn/lessons/futures/contract-specs-every-trader-must-know','Use an illustrative index at 2,000 and a multiplier of 5 dollars per point.','What is one contract’s notional exposure?',['10,000','2,000','400'],0,'Multiply the index by the contract multiplier.'],
    ['tick','Convert ticks to cash',map+'futures','A tick is 0.25 points. The multiplier is 5 dollars per point. Calculate an eight-tick move for one long contract.','What is the loss on eight ticks down?',['40','10','2'],1,'Eight times 0.25 is two points, worth 10 dollars.'],
    ['margin','Separate margin from exposure','/learn/lessons/futures/futures-margin-and-leverage-101','Compare an assumed 800 of margin with 10,000 of notional. List what happens if losses exceed posted funds.','What is notional divided by margin?',['8×','1.25×','12.5×'],2,'10,000 ÷ 800 = 12.5. Posted margin does not cap loss.'],
    ['gap','Stress execution','/learn/lessons/futures/stop-management-in-fast-markets','Compare a sell stop at 100 with a fill at 98 after a gap. Use 5 dollars per point and one contract.','How much worse was the fill?',['10 dollars','2 dollars','5 dollars'],0,'The price gap was two points times five. Stops do not guarantee a price.']
  ]);
  workshop('investment-banking',3,'Investment banking','Prepare a simple financing and acquisition memo from hypothetical deal terms.',[
    ['raise','Size the issue',company+'raising-capital','Model 2 million new shares at 15 each. Separate cash paid to selling shareholders from proceeds to the issuer.','Gross primary proceeds?',['15 million','30 million','17 million'],1,'The company issues 2 million shares at 15 each.'],
    ['fees','Bridge to net proceeds',map+'equity-capital-markets','Deduct a hypothetical 4% issuance cost from gross proceeds of 30 million. Ignore all other costs.','Net proceeds?',['28.8 million','30 million','26 million'],0,'Fees are 1.2 million. Deduct them once.'],
    ['bridge','Value the equity',company+'company-valuation','Bridge an operating value of 150 to equity using debt of 40 and excess cash of 8. Assume no other claims.','Equity value?',['182','102','118'],2,'150 minus debt of 40 plus excess cash of 8 gives 118.'],
    ['deal','Challenge the premium',company+'mergers-and-lbo','Compare an offer of 24 per share with an unaffected price of 20. Write down which expected savings would justify the difference.','What premium is offered?',['4%','20%','16.7%'],1,'Divide the difference of 4 by the unaffected price of 20.']
  ]);
  workshop('private-equity',2,'Private equity','Trace a buyout from sources of funds through an exit and a fund distribution.',[
    ['entry','Reconcile sources',company+'mergers-and-lbo','Assume a purchase price of 120 funded with 70 in debt and the balance in equity. Exclude fees.','Equity invested?',['50','70','190'],0,'The sponsor supplies 120 minus 70.'],
    ['exit','Check exit proceeds',map+'leveraged-buyout','At exit the enterprise is worth 135 with debt of 45 and zero excess cash. Assume no other claims.','Exit equity?',['180','45','90'],2,'The debt claim absorbs 45 of the 135.'],
    ['multiple','Compare cash multiples',tools+'private-fund-returns','Invest 50 and receive 90 with no interim distributions. Compare the multiple with two holding periods.','Gross multiple?',['0.56×','1.8×','2.8×'],1,'90 ÷ 50 = 1.8. The multiple alone says nothing about time.'],
    ['timing','Check the holding period',company+'investment-appraisal','Compare 50 today for 90 after three years versus five. Use a single initial investment and one exit.','Which has the higher annualized return?',['Three years','Five years','Equal'],0,'The same gain compounds over fewer years in the first case.']
  ]);
  workshop('venture',2,'Venture capital','Build a two-round ownership table and distinguish valuation from runway.',[
    ['round','Price a primary round',company+'startup-funding','A venture raises 2 million on an 8 million pre-money valuation. Assume no conversions, fees or option pool changes.','Post-money valuation?',['6 million','8 million','10 million'],2,'Add the 2 million primary investment to 8 million.'],
    ['stake','Read the cap table',map+'venture-capital','Model one share class. Compare the 2 million invested with 10 million post-money.','What percentage belongs to the new investor?',['20%','25%','80%'],0,'Divide new money by post-money value.'],
    ['next','Apply dilution',map+'equity-funding','A second investor takes 25% of the expanded share count. Earlier holders do not participate.','What remains of a prior 20% stake?',['5%','15%','20%'],1,'The earlier holder retains 20% times 75%.'],
    ['cash','Check the runway',map+'cash-management','Divide 1.2 million in available cash by a constant monthly net outflow of 100,000. Assume no financing.','How many months are funded?',['10','120','12'],2,'1,200,000 divided by 100,000 gives 12 months.']
  ]);
  workshop('wealth',3,'Wealth management','Document goals, model fees and review allocations using a fictional household.',[
    ['goal','Separate time horizons',map+'wealth-management','Compare a tuition bill in six months with retirement in 20 years. Identify the nearer liquidity need.','Which goal requires cash sooner?',['Tuition','Retirement','Same date'],0,'The tuition deadline is earlier.'],
    ['allocation','Measure concentration',money+'investment-allocation','Place 30,000 of a 120,000 hypothetical portfolio in one company.','What is that weight?',['30%','25%','40%'],1,'Divide the holding by total assets.'],
    ['fees','Price a mandate',money+'advisor-costs','Compare annual asset fees assuming a constant 100,000 balance and no other costs.','What is 0.70% annually?',['70','7,000','700'],2,'100,000 × 0.007 = 700.'],
    ['review','Measure drift',map+'portfolio-review','Compare a 55% equity weight with a 50% policy target. Record the reason before deciding whether to act.','How far above target?',['5 percentage points','55 percentage points','10 percentage points'],0,'Subtract the target weight from the observed weight.']
  ]);
  workshop('risk',2,'Risk management','Move from a loss budget to correlated exposure, gaps and a post-trade review.',[
    ['budget','Set a scenario budget',tools+'position-risk-planner','Use fictional capital of 20,000. Test a loss of 1% without treating it as a recommended limit.','Loss in currency units?',['2,000','200','20'],1,'20,000 times 0.01 equals 200.'],
    ['size','Check position units',tools+'position-size','Assume a modeled loss of 4 per unit and a total loss budget of 200, ignoring costs and gaps.','How many whole units fit?',['800','25','50'],2,'Divide 200 by 4. Real fills can exceed the model.'],
    ['joint','Stress two positions',tools+'correlation','Assume two positions lose 120 and 140 in the same scenario. Compare the combined loss with 200.','How much over budget?',['60','20','260'],0,'Combined loss is 260, exceeding the budget by 60.'],
    ['review','Reconcile a fill','/journal','On paper, compare a modeled exit of 50 with a sale at 49 for 40 units. Exclude commissions.','Adverse price difference in cash?',['1','40','49'],1,'Each unit received one less than expected.']
  ]);
  workshop('entrepreneurship',1,'Entrepreneurship','Test unit economics and identify when a growing firm needs cash.',[
    ['unit','Calculate contribution',map+'business-income','A product sells for 40 with variable costs of 24. List which costs change with each extra unit.','Contribution per unit?',['16','24','40'],0,'Price less variable costs gives 16 before fixed costs.'],
    ['volume','Check break-even',map+'operating-leverage','Assume monthly fixed costs of 1,600 and contribution of 16 per unit.','Units to break even?',['40','64','100'],2,'Divide fixed costs by contribution per unit.'],
    ['collections','Trace a credit sale',company+'working-capital','Invoice a customer for 400 and collect 150. Assume no prior balance or write-off.','Remaining receivable?',['150','250','400'],1,'The unpaid balance is 400 minus 150.'],
    ['funding','Compare financing',company+'startup-funding','Model a founder giving up 15% of a wholly owned company in a primary round with no other changes.','Founder share afterward?',['85%','15%','100%'],0,'The two holders must own 100% in total.']
  ]);
  workshop('careers',0,'Financial careers','Compare role responsibilities and prepare a source-backed interview exercise.',[
    ['roles','Compare assignments',map+'investment-research','Describe how a company analyst might investigate a change in cash flow. Contrast that with processing a payment.','Which is an issuer research task?',['Clearing a wire','Comparing operating cash flow across filings','Resetting a password'],1,'Issuer analysis uses financial disclosures to test changes in the business.'],
    ['source','Check a filing','/markets/filings','Choose a company filing. Write down the reporting period, filing date and unit on one financial statement.','What makes a figure reproducible?',['A ticker alone','A rounded estimate alone','The filing, period, unit and statement line'],2,'A reader needs the reference, scope and unit to trace the number.'],
    ['interview','Explain a margin',tools+'company-financials','Explain to an interviewer how to check 12 of net profit on revenue of 80 in the same units.','Net profit margin?',['15%','12%','6.67%'],0,'12 divided by 80 equals 0.15.'],
    ['credentials','Distinguish qualifications','/learn/business-schools','List any role-specific requirements separately from course completion. Verify requirements with the local regulator or credential issuer.','What does this course award?',['A regulated licence','A learning certificate','Professional registration'],1,'A FYNX learning certificate records completion only.']
  ]);
  const PASS = 0.75;
  const progress = (path, state) => { const s = state?.[path.id] || {}, done = path.steps.filter(x => s.steps?.includes(x.id)).length, total = path.steps.length + 1, passed = s.passed === true; return {done, passed, total, percent: Math.round((done + (passed ? 1 : 0)) / total * 100), complete: passed && done === path.steps.length}; };
  function grade(path, answers) { const right = path.quiz.filter((x, i) => answers[i] === x.answer).length; return {right, total: path.quiz.length, passed: right / path.quiz.length >= PASS}; }
  return {PATHS, PASS, progress, grade};
});
