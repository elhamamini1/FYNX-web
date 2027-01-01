'use strict';
/* Pairs readers often mix up. [first slug, second slug, first name, second name, the difference in one line, rows, how to choose or remember] */
module.exports = [
  ['stocks','bonds','Stocks','Bonds','A stock makes you a part owner of a company. A bond makes you a lender.',[
    ['What you hold','A share of the business','A loan to a company or government'],['How you earn','Dividends and a higher price','Interest and repayment at the end'],['If the company fails','Paid last, often nothing','Paid before shareholders'],['Usual ups and downs','Larger','Smaller, though long bonds can swing']],
    'Stocks share in growth. Bonds promise set payments. Many people hold both because they behave differently.'],
  ['etf','mutual-funds','ETF','Mutual fund','Both pool money into many investments. An ETF trades all day like a share, while a mutual fund is priced once a day.',[
    ['Price','Changes through the day','Set after the market closes'],['Where you buy','On an exchange through a broker','From the fund company or a broker'],['Smallest purchase','One share, or less at some brokers','Some funds set a minimum'],['Extra costs','Bid-ask spread','Possible sales charge']],
    'Look at the yearly fee and what the fund holds first. Those usually matter more than the wrapper.'],
  ['index-fund','etf','Index fund','ETF','An index fund is a strategy, and an ETF is a type of fund. Many funds are both.',[
    ['What the name tells you','It copies an index','It trades on an exchange'],['Can it be active?','No','Yes, some are'],['Can it be a mutual fund?','Yes','No'],['What to check','How closely it follows the index','What it holds and the spread']],
    'Ask two questions. Does it follow an index? Does it trade during the day?'],
  ['active-investing','passive-investing','Active investing','Passive investing','Active investing tries to beat the market. Passive investing tries to match it.',[
    ['Goal','Beat a benchmark','Earn the benchmark return'],['Who decides','A manager picks','Index rules'],['Typical cost','Higher','Lower'],['Main risk','Picking wrong and paying more','Falling as far as the market does']],
    'Judge an active fund after fees and against the right benchmark, over many years.'],
  ['growth-stock','value-stock','Growth stock','Value stock','A growth stock is priced for a bigger future. A value stock is priced low for what it already earns or owns.',[
    ['What buyers pay for','Fast future growth','Current profit and assets'],['P/E ratio','Usually high','Usually low'],['Dividends','Often none','More common'],['What goes wrong','Growth slows','It is cheap for a good reason']],
    'The same company can move from one group to the other as it matures or its price changes.'],
  ['common-stock','preferred-stock','Common stock','Preferred stock','Common shares usually vote and share in growth. Preferred shares are paid first and act more like bonds.',[
    ['Votes','Usually yes','Usually no'],['Dividend','Can change or stop','Fixed, and paid first'],['Room to grow','Open ended','Limited'],['In a bankruptcy','Paid last','Paid before common stock']],
    'Choose by what you want from it, which is growth and a vote or steadier income.'],
  ['dividends','share-buyback','Dividend','Share buyback','Both return cash to shareholders. A dividend pays everyone, while a buyback pays those who sell.',[
    ['Who gets cash','Every shareholder','Shareholders who sell'],['Number of shares','Stays the same','Falls'],['Effect on EPS','None by itself','Rises if profit holds'],['How easy to stop','A cut is seen as bad news','Easier to pause quietly']],
    'A buyback helps the remaining owners only if the shares were bought at a fair price.'],
  ['bull-market','bear-market','Bull market','Bear market','A bull market is a lasting rise in prices. A bear market is a lasting fall.',[
    ['Direction','Up','Down'],['Rule of thumb','Up 20% or more from a low','Down 20% or more from a high'],['Mood','Confident','Fearful'],['Common mistake','Taking more risk than planned','Selling everything near the bottom']],
    'A bull thrusts its horns up. A bear swipes its paws down.'],
  ['sp-500','dow-jones','S&P 500','Dow Jones','Both follow large US companies. The S&P 500 holds about 500 weighted by size, and the Dow holds 30 weighted by share price.',[
    ['Companies','About 500','30'],['Weighting','Market value','Share price'],['What moves it most','The largest companies','The highest priced shares'],['Started','1957 in its current form','1896']],
    'Use the S&P 500 for a broad picture and the Dow for a long-running headline.'],
  ['market-order','limit-order','Market order','Limit order','A market order puts speed first. A limit order puts price first.',[
    ['Promises','A fast trade, not a price','A price, not a trade'],['Can go unfilled?','Rarely','Yes'],['Works best when','The share trades heavily','Prices are moving or few people trade it'],['Main risk','A worse price than expected','Missing the trade']],
    'If you would be upset by a price a little worse than the screen shows, use a limit.'],
  ['call-option','put-option','Call option','Put option','A call is the right to buy at a set price. A put is the right to sell at a set price.',[
    ['Gains when the price','Rises','Falls'],['Common use','Betting on a rise','Protecting shares you own'],['Most a buyer can lose','The premium','The premium'],['Seller’s duty','Sell the asset if asked','Buy the asset if asked']],
    'You call something toward you to buy it, and you put it onto someone else to sell it.'],
  ['futures','options','Futures','Options','A future binds both sides to trade. An option gives the buyer a choice.',[
    ['Duty to trade','Both sides','Only the seller'],['Cost to enter','A margin deposit','The premium'],['Most a buyer can lose','More than the deposit','The premium'],['Daily cash movements','Yes, gains and losses settle daily','Not for the buyer']],
    'With an option you can walk away. With a future you must close it or deliver.'],
  ['futures','forward-contract','Futures','Forward contract','Both fix a price today for a later trade. Futures are standard and traded on an exchange, while forwards are private deals.',[
    ['Where','Exchange','Directly between two parties'],['Terms','Standard','Made to order'],['Risk the other side fails','Low, a clearing house steps in','Depends on the other side'],['Settlement','Daily','Usually at the end']],
    'Choose standard and easy to exit, or an exact fit that is hard to exit.'],
  ['traditional-ira','roth-ira','Traditional IRA','Roth IRA','With a traditional IRA the tax break may come now. With a Roth IRA it comes when you withdraw.',[
    ['Tax going in','May be deductible','No deduction'],['Tax coming out','Taxed as income','Tax free if qualified'],['Required withdrawals','Yes, from a set age','Not for the original owner'],['Income limit to contribute','No, but it can limit the deduction','Yes']],
    'If you expect a higher tax rate later, a Roth looks better. If lower, traditional does. These are US accounts, so check current IRS rules.'],
  ['401k','traditional-ira','401(k)','Traditional IRA','A 401(k) comes through an employer. An IRA is one you open yourself.',[
    ['Who sets it up','Your employer','You'],['Yearly limit','Higher','Lower'],['Employer match','Often','No'],['Investment choice','The plan’s list','Almost anything your broker offers']],
    'Many people contribute enough to get the full employer match first, then compare fees and choices. These are US accounts.'],
  ['defined-benefit-pension','defined-contribution-pension','Defined benefit pension','Defined contribution pension','One promises a set income in retirement. The other promises only what goes in.',[
    ['What is promised','A monthly payment','A contribution'],['Who takes the investment risk','The employer','You'],['Income depends on','Pay and years of service','Savings and returns'],['When you change jobs','Harder to move','Usually easier to move']],
    'Ask who loses if the investments do badly. That is the real difference.'],
  ['apr','apy','APR','APY','APR shows what borrowing costs in a year. APY shows what saving earns in a year, with compounding.',[
    ['Used for','Loans and cards','Savings and deposits'],['Compounding','Usually not counted','Counted'],['Fees','Some are included','Not included'],['You want it','Low','High']],
    'R for the rate you pay, Y for the yield you get.'],
  ['simple-interest','compound-interest','Simple interest','Compound interest','Simple interest is earned on the original amount only. Compound interest is also earned on past interest.',[
    ['Worked out on','The first amount','The growing balance'],['Growth','A straight line','A curve that gets steeper'],['$1,000 at 5% for 10 years','$1,500','$1,628.89'],['Where you meet it','Some short loans and bonds','Savings, cards, investments']],
    'The gap is tiny in year one and huge after thirty.'],
  ['mortgage','adjustable-rate-mortgage','Fixed-rate mortgage','Adjustable-rate mortgage','A fixed rate stays the same for the whole loan. An adjustable rate can move after a first period.',[
    ['Payment','Steady for principal and interest','Can rise or fall'],['First rate','Often higher','Often lower'],['Who carries rate risk','The lender','You, up to the caps'],['May suit','A long stay','A short stay, or room for higher payments']],
    'Before you choose adjustable, check that you could pay the highest rate the caps allow.'],
  ['secured-loans','unsecured-loans','Secured loan','Unsecured loan','A secured loan is backed by something the lender can take. An unsecured loan relies on your promise and credit record.',[
    ['Backed by','A home, car or savings','Nothing specific'],['Usual rate','Lower','Higher'],['If you stop paying','You can lose the asset','Collections and possibly court'],['Examples','Mortgage, auto loan','Credit card, most personal loans']],
    'A lower rate is not worth it if you cannot afford to lose what backs it.'],
  ['term-life-insurance','whole-life-insurance','Term life','Whole life','Term life covers a set number of years. Whole life lasts for life and builds a cash value.',[
    ['Length','10 to 30 years is common','Your lifetime'],['Price for the same payout','Much lower','Much higher'],['Cash value','None','Grows slowly'],['Often used for','Children and mortgage years','Lifelong dependents, estate costs']],
    'Start with how long anyone would need the money.'],
  ['tax-credit','tax-deductions','Tax credit','Tax deduction','A credit cuts your tax bill. A deduction cuts the income that is taxed.',[
    ['Comes off','The tax itself','Taxable income'],['$1,000 is worth','$1,000','$1,000 × your tax rate'],['At a 22% rate','Saves $1,000','Saves $220'],['Can it bring a payment?','If refundable','No']],
    'Dollar for dollar, a credit wins.'],
  ['will','trust','Will','Trust','A will says who gets your property after death. A trust holds property for someone and can work while you are alive.',[
    ['Starts','At death','When it is set up and funded'],['Court process','Usually needed','Often avoided for what it holds'],['Private?','Usually becomes public','Usually private'],['Can name a guardian for children','Yes, in many places','No']],
    'Many people with a trust still need a will. Local law decides the details, so ask a lawyer.'],
  ['inflation','deflation','Inflation','Deflation','Inflation is a general rise in prices. Deflation is a general fall.',[
    ['Money buys','Less over time','More over time'],['People with fixed debts','Gain','Lose'],['People holding cash','Lose','Gain'],['Usual central bank response','Raise rates','Cut rates']],
    'If prices are rising more slowly than last year, that is still inflation. It is called disinflation.'],
  ['fiscal-policy','monetary-policy','Fiscal policy','Monetary policy','Governments run fiscal policy with taxes and spending. Central banks run monetary policy with interest rates and money.',[
    ['Who decides','Government and lawmakers','The central bank'],['Main tools','Taxes and spending','Interest rates and asset purchases'],['How quickly it is decided','Often slow','Usually faster'],['Shows up in','The budget and public debt','Borrowing costs and the currency']],
    'Fiscal comes from an old word for the public purse.'],
  ['fixed-exchange-rate','floating-exchange-rate','Fixed exchange rate','Floating exchange rate','A fixed rate is held by a government or central bank. A floating rate is set by the market.',[
    ['Set by','Policy','Buyers and sellers'],['Day-to-day movement','Very small','Constant'],['Needs large reserves','Yes','Less so'],['Main risk','A sudden break in the peg','Regular swings']],
    'Many countries sit in between, letting the rate move but stepping in at times.'],
  ['balance-sheet','income-statement','Balance sheet','Income statement','A balance sheet is a photo of one day. An income statement is a film of the whole period.',[
    ['Shows','What is owned and owed','What was earned and spent'],['Covers','One date','A quarter or a year'],['Key line','Shareholders’ equity','Net income'],['Best question','Can it pay its bills?','Is it making money?']],
    'Profit that is kept links them. It moves from the income statement into equity on the balance sheet.'],
  ['gross-profit','net-income','Gross profit','Net income','Gross profit takes off only the direct cost of what was sold. Net income takes off everything.',[
    ['Costs removed','Direct costs','All costs, interest and tax'],['Place on the statement','Near the top','The last line'],['Tells you','Whether each sale pays','Whether the company pays'],['Example on $200,000 of sales','$80,000','$20,000']],
    'A company can have strong gross profit and still lose money.'],
  ['revenue','net-income','Revenue','Net income','Revenue is all the money from sales. Net income is what is left after every cost.',[
    ['Also called','Sales, the top line','Net profit, the bottom line'],['Can it be negative?','Almost never','Yes, that is a net loss'],['Grows when','More is sold or prices rise','Sales grow faster than costs'],['Used for','Size and growth','Profit, EPS and dividends']],
    'Revenue shows how big a business is. Net income shows whether being big pays.'],
  ['free-cash-flow','net-income','Free cash flow','Net income','Net income follows accounting rules. Free cash flow counts actual cash after investment.',[
    ['Unpaid sales','Not counted','Counted as income'],['New equipment','Counted when paid for','Spread over years as depreciation'],['Harder to flatter?','Usually','Relies on more estimates'],['Used for','Paying debt and dividends','EPS and P/E']],
    'When profit rises for years and cash does not, find out why.'],
  ['ebitda','operating-income','EBITDA','Operating income','Operating income counts the cost of wearing out equipment. EBITDA adds it back.',[
    ['Depreciation and amortization','Added back','Already taken off'],['Usually','Higher','Lower'],['Defined by accounting rules?','No','Commonly reported, but not always defined'],['Best for','Comparing with enterprise value','Judging the running business']],
    'For a company with heavy machinery, look at operating income too, because machines need replacing.'],
  ['depreciation','amortization','Depreciation','Amortization','Both spread a cost over time. Depreciation is for things you can touch and amortization for things you cannot.',[
    ['Applies to','Vans, machines, buildings','Patents, licenses, software rights'],['Value at the end','Often some','Usually none'],['Uses cash?','No','No'],['Other meaning','A fall in a currency','Paying off a loan in installments']],
    'Land is the exception. It is normally not depreciated at all.'],
  ['return-on-equity','return-on-assets','ROE','ROA','ROE compares profit with owners’ money. ROA compares it with everything the company uses.',[
    ['Divide profit by','Shareholders’ equity','Total assets'],['Rises with debt?','Yes, often','No, not by itself'],['Best for','What owners earn','How well assets are used'],['Example','15%','5%']],
    'A big gap between them usually means a lot of borrowing.'],
  ['current-ratio','quick-ratio','Current ratio','Quick ratio','Both test whether short-term bills are covered. The quick ratio leaves out inventory.',[
    ['Counts inventory','Yes','No'],['Strictness','Easier','Tougher'],['Best for','A general check','Stock that sells slowly'],['Same company','1.5','0.8']],
    'If the two are far apart, the company’s safety depends on selling its stock.'],
  ['market-cap','enterprise-value','Market cap','Enterprise value','Market cap is the price of the shares. Enterprise value is the price of the whole business, debt included.',[
    ['Includes debt','No','Yes'],['Takes off cash','No','Yes'],['Pairs with','Net income, as in P/E','EBITDA, as in EV/EBITDA'],['Example','$500 million','$650 million']],
    'Buying a house with a mortgage on it works the same way. The seller’s share is not the whole price.'],
  ['gaap','ifrs','GAAP','IFRS','GAAP is the US rulebook for accounts. IFRS is used in more than 100 other countries.',[
    ['Issued by','FASB','IASB'],['Style','More detailed rules','More principles'],['LIFO inventory method','Allowed','Not allowed'],['Writing asset values up','Rarely allowed','Allowed for some assets']],
    'The same business can report different profit under each, so adjust before comparing.'],
  ['net-present-value','internal-rate-of-return','NPV','IRR','NPV gives the value a project adds in money. IRR gives its return as a percentage.',[
    ['Answer','Dollars','A yearly rate'],['Needs a discount rate first','Yes','Only to judge the result'],['Shows size','Yes','No'],['Can give several answers','No','Yes, with unusual cash flows']],
    'When the two disagree about which project to pick, NPV is normally the safer guide.'],
  ['debt-funding','equity-funding','Debt funding','Equity funding','Debt must be repaid with interest. Equity sells part of the company and is never repaid.',[
    ['Ownership','You keep it','You share it'],['Must be repaid','Yes','No'],['In a bad year','Payments are still due','No payments are owed'],['Interest and tax','Interest is often deductible','Dividends are not']],
    'Debt costs less when things go well. Equity is kinder when they do not.'],
  ['venture-capital','private-equity','Venture capital','Private equity','Venture capital backs young companies for a minority share. Private equity usually buys control of established ones.',[
    ['Stage','Early','Mature'],['Stake','Often a minority','Often a majority'],['Use of debt','Little','Often a lot'],['How returns arrive','A few big winners','Improvement, debt paydown and resale']],
    'Venture funds expect many failures. Buyout funds try hard to avoid any.'],
  ['private-equity','hedge-funds','Private equity','Hedge fund','Private equity buys companies and holds them for years. Hedge funds mostly trade in markets.',[
    ['Owns','Whole or controlling stakes','Shares, bonds, derivatives'],['Money locked up','About ten years','Months to a few years'],['How it gets paid','Management fee and share of profit','Management fee and share of gains'],['Skill it sells','Improving and reselling businesses','Finding mispriced trades']],
    'One changes the company. The other changes its position.'],
  ['commercial-banks','investment-banks','Commercial bank','Investment bank','A commercial bank takes deposits and makes loans. An investment bank helps raise money and arrange deals.',[
    ['Customers','People and businesses','Companies, governments, funds'],['Main income','Interest on loans','Fees and trading'],['Your deposits','Usually insured, up to a limit','Not its main business'],['Typical work','Accounts, mortgages, cards','Share sales, mergers, bonds']],
    'Some large groups do both under one roof.'],
  ['commercial-banks','credit-unions','Bank','Credit union','A bank belongs to its shareholders. A credit union belongs to its members.',[
    ['Owned by','Shareholders','Members'],['Profit goes to','Shareholders','Members, through rates and services'],['Who can join','Almost anyone','People who meet a membership rule'],['Branches and technology','Often larger','Often smaller, sometimes shared']],
    'In the United States both can carry federal deposit insurance. Check for the FDIC or NCUA sign.'],
  ['primary-market','secondary-market','Primary market','Secondary market','New securities are sold in the primary market. They change hands afterwards in the secondary market.',[
    ['Seller','The company or government','Another investor'],['Who gets the money','The issuer','The investor who sold'],['Example','An IPO','Buying shares on an exchange'],['Price','Set for the offer','Moves all day']],
    'When you buy a listed share, your money goes to another investor, not to the company.'],
  ['bitcoin','ethereum','Bitcoin','Ethereum','Bitcoin was built to be digital money. Ethereum was built to run programs.',[
    ['Coin','BTC','ETH'],['Supply limit','21 million coins','No fixed limit'],['How it is secured','Mining','Staking'],['Mostly used for','Holding and sending value','Tokens, lending and other apps']],
    'Both can lose much of their value quickly. The different purpose does not remove that risk.'],
  ['stablecoins','cbdc','Stablecoin','CBDC','Private companies issue most stablecoins. A central bank issues a CBDC.',[
    ['Issued by','A company or a protocol','A central bank'],['Backed by','Reserves, assets or code','The state, like cash'],['Can lose its value peg','Yes','It is the currency itself'],['Where it exists','Public blockchains','A few launches and many trials']],
    'Ask who owes you the money. That is the whole difference.'],
  ['alpha','beta','Alpha','Beta','Beta measures how much an investment moves with the market. Alpha measures what it earned beyond that.',[
    ['Measures','Extra return','Sensitivity to the market'],['Neutral value','0','1'],['Comes from','Skill, luck or hidden risk','The market’s own moves'],['Example','2% above what its risk explains','1.3, so it moves 30% more than the market']],
    'High returns in a rising market are often just high beta.'],
  ['black-swan','stress-test','Black swan','Stress test','A black swan is a shock nobody planned for. A stress test is planning for a shock on purpose.',[
    ['What it is','An event','An exercise'],['Known in advance','No','Yes, you choose the scenario'],['Main use','A reminder that models miss things','Finding weak points before trouble'],['Limit','Easy to name only afterwards','Only as good as the scenarios']],
    'Stress tests cannot catch every black swan, but they build the buffers that help you survive one.']
];
