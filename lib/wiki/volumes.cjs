'use strict';

const {maps, deeper} = require('../../content/finance-map.cjs');
const {load} = require('../../scripts/finance-terms.cjs');

// Keep the reading order and definitions in the Finance Map. These short prompts
// give readers a problem to work through as they move from one branch to the next.
const introductions = {
  'personal-finance': 'Start with a month of household bills. Work out what comes in, what can wait and what might go wrong. Then look further ahead to retirement and the people who depend on you.',
  'corporate-finance': 'Follow a manufacturer deciding whether to open a second factory. The investment decision leads to questions about funding, daily cash needs, ownership and the value of the whole company.',
  'public-finance': 'Read a public budget through the example of a new rail line. Trace the money from taxpayers and lenders to construction, daily service and the bills future budgets may have to cover.',
  'investment-and-trading': 'Follow an investment idea from the first piece of evidence to a position in a portfolio. At each step, ask what would change your mind and how much a mistake could cost.',
  'financial-system': 'Follow money from a bank account through a market transaction. Learn who is involved, what the buyer actually owns, how the transaction settles and where to look for oversight.',
  'specialized-fields': 'Take an exporter planning its first overseas sale. Explore the currency, modeling and human decisions behind a price, then ask how technology and social goals change the terms of the deal.'
};

const prompts = {
  'personal-finance': {
    'income-and-budget': 'A household earns enough over the month but runs short before payday. Put each receipt and bill on a calendar, then compare the cash left on Friday with the value of everything the household owns.',
    saving: 'The car needs repairs just as a tuition payment comes due. Separate the expense you could plan for from the surprise, then check when each pool of savings can be withdrawn.',
    borrowing: 'Two car loans have the same monthly payment. What changes if one runs for longer or requires an asset as security? Compare the repayment obligations with the consequences of missing a payment.',
    protection: 'Imagine a sudden illness interrupts a regular paycheck. Identify the bills that continue, the losses a policy might cover and the gaps a household would still face.',
    'personal-investing': 'One saver needs a deposit for a home and another is investing for retirement. Compare when each needs cash and what a fall in the value of the same investment would mean for each goal.',
    'long-term-planning': 'Build a timeline from the last paycheck through retirement. Mark when income could start, which tax rules need local confirmation and who should have a claim on the assets left behind.'
  },
  'corporate-finance': {
    'capital-budgeting': 'Would the factory still make sense if orders arrived a year late? Compare how quickly the project repays its cost with the value today of all the cash it could generate.',
    'capital-structure': 'The owners could borrow for construction or bring in new shareholders. Follow the claims on future earnings under each choice and ask who has a say in the business afterward.',
    'working-capital': 'Suppliers want payment before a retailer pays for the first shipment. Track cash from the purchase of materials through production, delivery and collection to find the funding gap.',
    'payout-policy': 'Once the factory starts generating cash, the board must decide how much to keep. Compare funding another project, distributing cash and buying back shares from willing sellers.',
    'valuation-and-deals': 'A competitor offers to buy the factory. Compare the value of the assets, the price of similar businesses and the cash the plant could earn. Which assumptions explain the biggest differences?',
    'control-and-treasury': 'The cost of imported materials jumps after the board approves its budget. Trace the effect through the forecast, upcoming payments and financing plans, then identify who can authorize a hedge.'
  },
  'public-finance': {
    'government-revenue': 'A city is considering taxes, user charges and a land sale to fund a rail line. Who pays under each proposal, and which sources could still provide money after the opening ceremony?',
    'government-spending': 'Separate the cost of building a station from the cost of staffing it, paying interest and supporting passengers who need a discounted fare. Where would each appear in the accounts?',
    budget: 'Compare the approved construction plan with the year-end accounts. Did lower spending reflect a cheaper project or delayed work? Trace who approved the money and who checks what happened.',
    'public-debt': 'Suppose the first bonds mature before the line opens. Identify who lent the money, when it must be repaid and what changes if the next loan carries a higher interest rate.',
    'fiscal-policy': 'During a slowdown, tax receipts fall and officials consider speeding up construction. Separate the budget changes that happen automatically from the decisions that require a new policy.',
    'levels-and-funds': 'The national government offers a grant, the city owns the land and a private operator proposes to run the trains. Trace who pays for construction and who bears a shortfall in fares.'
  },
  'investment-and-trading': {
    'asset-classes': 'An energy company sells shares and bonds, owns property and buys fuel. Compare what an investor could own in each market and which changes in price or income would matter.',
    analysis: 'A company reports rising sales while its shares fall. Compare the evidence in its accounts, the trading record and a statistical study. What could each source leave out?',
    'portfolio-management': 'An investment doubles in value while the rest of a portfolio stands still. Trace how the weights change, then compare the risks of leaving the new mix in place and restoring the original allocation.',
    'trading-styles': 'Two traders react to the same announcement. One plans to close before the end of the day and the other can wait months. Compare how timing, execution and decision rules shape their trades.',
    strategies: 'A sudden price jump could invite a bet on continuation or reversal. State what each strategy expects to happen next, then ask which events would make it lose money.',
    'risk-management': 'Suppose prices move against a position just as buyers disappear. Estimate the possible loss, identify what could prevent an exit and test whether the position size still fits the risk limit.'
  },
  'financial-system': {
    markets: 'A company needs cash for payroll next week and a new building next year. Follow those two needs into different markets and identify the investors who might supply the money.',
    institutions: 'Trace the organizations behind a savings account, an investment fund and a pension. For each, identify who holds the assets, who manages them and who bears a loss.',
    instruments: 'A statement lists a deposit, a bond and a fund unit. For each line, write down what the owner can claim, from whom and under what conditions.',
    services: 'Break a share purchase into separate jobs, from moving money and routing the order to recording ownership. Which service would you contact if one step went wrong?',
    regulators: 'A firm takes deposits, sells investments and arranges insurance. Start with the activity and the jurisdiction, then identify which authority could answer a question about it.',
    'monetary-policy': 'A central bank announces a rate change. Follow the tools it can use, then ask what else you would need to know before predicting the effect on a household loan or a savings account.'
  },
  'specialized-fields': {
    'international-finance': 'An exporter quotes a price in a foreign currency today and expects payment in three months. Trace the sale through the exchange rate, the payment arrangements and the risks in the buyer’s country.',
    'quantitative-finance': 'How much could the exporter pay for protection against a currency move? Compare different ways of modeling future prices and identify which assumptions you would test against observed data.',
    'behavioral-finance': 'The exchange rate moves against the exporter. The manager wants to wait until it returns to the original quote. What evidence would help separate a reasoned forecast from reluctance to accept a loss?',
    'finance-theory': 'A buyer offers a larger payment next year instead of cash today. Consider the waiting time, the risk of nonpayment and whether the person choosing the terms shares the owner’s incentives.',
    'fintech-and-digital': 'The buyer suggests a new digital payment service. Trace where the balance is recorded, who verifies the transaction and what recourse each side would have if the payment failed.',
    'ethical-and-social': 'A lender asks how export proceeds will support local producers. Compare the financing terms, the intended beneficiaries and the evidence needed to judge whether the project achieved its stated goals.'
  }
};

// In the expanded system tree a short label can be ambiguous without its parent.
// Supply a full chapter title as well as a reading prompt for these branches.
const systemChapters = {
  'system.financial-markets': {
    'money-market': ['Short-term funding', 'A bank needs funds overnight while a company needs them for a quarter. Compare the borrowers, the collateral each could offer and the dates on which the money changes hands.'],
    'capital-market': ['Raising capital and trading securities', 'Follow a company from its first share offering to a later trade between investors. When does the company receive cash? Compare that route with borrowing from bondholders.'],
    'forex-market': ['Foreign exchange', 'A buyer must pay an overseas supplier in ninety days. Compare exchanging currency now, agreeing on a future price and buying the right to choose later.'],
    'derivatives-market': ['Trading derivatives', 'Two businesses want protection against the same change in prices. Compare a standardized contract on an exchange with one negotiated directly, including who stands behind each promise.'],
    'commodity-market': ['Commodities and delivery', 'A bakery needs wheat at a particular mill in September. Compare the grade, location and delivery date it needs with the terms of a contract traded in a commodity market.'],
    'other-markets': ['Private capital and other markets', 'Compare selling a stake in a private business, transferring disaster risk and buying a carbon allowance. For each transaction, identify the right being transferred and the likely buyer.']
  },
  'system.financial-institutions': {
    'central-and-multilateral': ['International financial institutions', 'A country faces an immediate payment problem and a long-term need for transport investment. Compare which institutions it could approach and what each institution was set up to do.'],
    'deposit-taking': ['Banks and member institutions', 'A family wants a current account and a small business needs a loan. Compare institutions by the customers they serve, who owns them and how they deliver their services.'],
    funds: ['How investment funds are organized', 'An investor wants to pool money with others. Compare who can join a fund, what the manager can hold and how an investor could leave.'],
    'insurance-and-pension': ['Insurers and pension funds', 'Compare a claim on an insurance policy with a promise of retirement income. Which events determine the payment, and who is responsible for meeting it?'],
    'other-intermediaries': ['Traders, lenders and intermediaries', 'A manufacturer wants cash before a customer pays an invoice. Trace how a lender or a buyer of invoices could help, then compare their role with that of a securities dealer.'],
    'auxiliary-and-captive': ['Financial infrastructure and dedicated entities', 'A fund owns shares on behalf of many investors. Identify who maintains ownership records, safeguards the holdings and calculates their value. Then look at entities designed to serve one group.']
  },
  'system.financial-instruments': {
    'cash-and-deposits': ['Currency, deposits and reserves', 'Sort a banknote, a checking balance and a fixed deposit by how quickly the holder can use them. Then consider which assets serve a different purpose in a central bank’s reserves.'],
    debt: ['Interest and repayment terms', 'Two loans have the same principal. Compare the payments when one rate stays fixed and the other resets. Then look for the features that determine when principal comes due.'],
    'equity-and-fund-units': ['Ownership and participation rights', 'A portfolio holds shares, a fund unit and a right to buy more shares. Identify the underlying company or portfolio, then check which rights involve another payment.'],
    'hybrid-and-structured': ['Hybrid and structured securities', 'Sketch the possible outcomes for a security that can convert into shares. Compare those outcomes with a note tied to a pool of loans, including who absorbs losses first.'],
    derivatives: ['Option and swap payoffs', 'A borrower is worried about rising rates. Compare putting a ceiling on interest costs with exchanging floating payments for fixed payments. What changes if rates fall instead?'],
    'insurance-pension-digital': ['Policy benefits, guarantees and digital claims', 'A policy, a guarantee and a token can each appear in a financial account. Identify the evidence of ownership and the event, if any, that entitles the holder to a payment.']
  },
  'system.financial-services': {
    'banking-and-payments': ['Moving money across accounts', 'Track an invoice paid from a bank account to a supplier abroad. At what point is currency converted, and what proof of payment does each side receive?'],
    'lending-and-credit': ['Arranging credit', 'A shop needs stock today and a larger building next year. Compare different lending arrangements by purpose, repayment schedule and the assets a lender could claim.'],
    'investment-banking': ['Financing and advising companies', 'A business plans to acquire a competitor. Separate advising on the purchase from raising the funds and distributing newly issued securities to investors.'],
    'trading-and-broking': ['From an order to a trade', 'An investor asks a broker to buy shares. Follow the instructions to the trading venue, then compare the decisions a person and an automated execution system might make along the way.'],
    'asset-and-wealth': ['Managing investments and family wealth', 'Compare choosing the holdings in a portfolio with planning a family’s retirement and estate. Identify which decisions the client keeps and which a manager may take on.'],
    'insurance-and-support': ['Claims, settlement and financial records', 'A policyholder reports damage and a fund discovers a missing trade. Follow each problem to the people who check the claim, reconcile the records or complete the transfer.']
  },
  'system.regulators': {
    'global-standard-setters': ['International financial standards', 'Choose a topic such as bank capital, accounting or payment safety. Find the international body that develops standards, then ask where to verify how your jurisdiction applies them.'],
    'united-states': ['Financial oversight in the United States', 'A customer has questions about a bank deposit, a brokerage account and an insurance policy. Trace the different routes to federal, state and industry bodies before checking the relevant official register.'],
    'uk-and-europe': ['The United Kingdom, European Union and Switzerland', 'A firm advertises services in London, Paris and Zurich. Locate the legal entity serving each customer before comparing which national or regional authorities might oversee it.'],
    'middle-east': ['Financial oversight in the Middle East', 'An investment firm gives a city as its address. What else do you need to know about its license, activity and financial zone to find the correct regulatory register?'],
    'asia-pacific': ['Financial oversight in Asia-Pacific', 'Compare how two jurisdictions divide responsibility for banks, insurers and securities firms. Use the firm’s legal name and the service it offers to guide a check of current official records.'],
    india: ['Financial oversight in India', 'A household uses a bank, a broker and a retirement product. Trace the oversight of each activity, then consider what else you would check for a provider operating in GIFT City.']
  }
};

const key = node => node.id.split('.').at(-1);

function volumes() {
  const {terms, page} = load();
  const finance = maps.find(tree => tree.key === 'finance');
  const system = maps.find(tree => tree.key === 'system');
  const divisions = new Map(system.divisions.map(node => [node.id, node]));

  return finance.divisions.map(division => {
    const slug = division.id;
    const chapters = [];
    const seen = new Set();
    const pending = [];
    if (slug === 'personal-finance') pending.push(finance.id);
    pending.push(division.id);
    if (deeper[slug] === system.id) pending.push(system.id);

    function chapter(node, title, intro) {
      if (!intro || !introductions[slug]) throw new Error('Missing reading guide for ' + node.id);
      const entries = [];
      function include(id) {
        const topic = page.get(id);
        if (seen.has(topic)) return;
        seen.add(topic);
        const {title, definition, how, why, example, watch} = terms.get(topic);
        entries.push({slug: topic, title, definition, how, why, example, watch});
      }
      function visit(branch) {
        for (const name of branch.names) include(name.id);
        branch.children.forEach(visit);
      }
      // Put each volume's broader terms before its first lesson. In the expanded
      // tree the overview may already contain some of a later chapter's topics.
      pending.splice(0).forEach(include);
      visit(node);
      if (!entries.length) throw new Error('Empty reading chapter for ' + node.id);
      chapters.push({slug:key(node), title, intro, terms:entries});
    }

    for (const node of division.children) {
      const expanded = divisions.get(deeper[node.id]);
      if (expanded) pending.push(expanded.id);
      chapter(node, node.names[0].name, prompts[slug]?.[key(node)]);
      if (!expanded) continue;
      for (const child of expanded.children) {
        const guide = systemChapters[expanded.id]?.[key(child)];
        if (!guide) throw new Error('Missing reading guide for ' + child.id);
        chapter(child, ...guide);
      }
    }
    return {slug, title:division.names[0].name, intro:introductions[slug], chapters};
  });
}

const numerals = ['I','II','III','IV','V','VI','VII'];
const bookURL = b => '/wiki/book/' + b.slug;
const chapterURL = (b,i) => bookURL(b) + (i ? '/' + b.chapters[i].slug : '');

// A concept can appear in several volumes. Prefer its primary Map division.
function readingIndex() {
  const entries = new Map();
  volumes().forEach((book, n) => book.chapters.forEach((chapter, i) => {
    for (const term of chapter.terms) {
      const reading = {book:book.title, division:book.slug, volume:n + 1, chapter:chapter.title,
        href:chapterURL(book, i) + '#term-' + term.slug};
      if (!entries.has(term.slug)) entries.set(term.slug, []);
      entries.get(term.slug).push(reading);
    }
  }));
  return (slug, division) => {
    const options = entries.get(slug);
    return options.find(item => item.division === division) || options[0];
  };
}

module.exports = {volumes, bookURL, chapterURL, numerals, readingIndex};
