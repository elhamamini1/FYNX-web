'use strict';
/* World markets, law, sustainability, opinion and work topics. Same format and rules as content/topic-sections.cjs,
 * which merges this file: original FYNX writing, no prices, office holders or figures that change. */
module.exports = (S, T) => {
  const investor = ['Investor.gov', 'Plain explanations of investing from the SEC.', 'https://www.investor.gov/'];
  const imf = ['International Monetary Fund', 'Country reports, forecasts and loan programs.', 'https://www.imf.org/'];
  const bis = ['Bank for International Settlements', 'Policy rates, credit and currency data from central banks.', 'https://data.bis.org/'];
  const iea = ['International Energy Agency', 'Energy supply, demand and investment by country.', 'https://www.iea.org/'];
  const unfccc = ['UN Climate Change', 'Climate agreements, national plans and meeting documents.', 'https://unfccc.int/'];
  const eeoc = ['EEOC', 'US rules on fair hiring and how to file a charge.', 'https://www.eeoc.gov/'];
  const courts = ['US Courts', 'How federal courts work, and where to find a case.', 'https://www.uscourts.gov/'];
  const spj = ['SPJ Code of Ethics', 'Principles journalists use to separate fact and opinion.', 'https://www.spj.org/spj-code-of-ethics/'];
  const indexes = ['World indexes', 'The main share index of each large market.', '/markets/indexes'];
  const rates = ['Exchange rates', 'Major and emerging currencies on one page.', '/markets/exchange-rates'];
  const bonds = ['Rates & Bonds', 'Government bond yields and policy rates.', '/markets/rates-bonds'];
  const overnight = ['Overnight Desk', 'What moved in Asia and Europe before the US open.', '/markets/overnight'];
  const hours = ['Market hours', 'When each exchange opens, in your time zone.', '/tools/market-hours'];
  const compare = ['Compare investments', 'Put returns and risk side by side.', '/markets/compare'];
  const calendar = ['Economic calendar', 'Scheduled releases and policy events.', '/calendar'];
  const flows = ['Capital flows', 'Money moving between countries.', '/financial-system/capital-flows'];
  const money = ['Money and rates', 'Central bank balance sheets, money and interest rates.', '/financial-system/money-and-rates'];
  const esg = ['Company emissions', 'Work out and compare a company’s emissions.', '/tools/carbon-and-esg'];
  const map = ['Finance Map', 'A short page on each subject in finance.', '/finance-map'];
  const following = ['Your News', 'Follow this topic and save the stories you want to keep.', '/news/your-news'];
  const factcheck = ['Fact Checks', 'Claims that reporters have tested.', '/news/fact-check'];
  const paths = ['Learn Paths', 'Free courses in finance, one step at a time.', '/learn/paths'];
  const energy = ['Energy prices', 'Oil, gas and fuel futures.', '/markets/energy'];
  return {
    // World affairs
    'iran-conflict': {
      deck: 'Attacks, talks, sanctions and shipping in the conflict with Iran, and what they mean for energy and trade.',
      points: [['Who is making the claim?', 'Each side announces its own strikes and losses. Look for a second, independent source before you accept a number.'],
        ['A warning is not an order', 'Threats and plans are reported daily. Check whether anything has been signed, launched or stopped.'],
        ['Oil reacts to risk', 'Prices can jump on a headline and fall back when ships keep moving. Look at the next few days too.']],
      terms: [['Strait of Hormuz', 'The narrow sea passage between Iran and Oman. Much of the world’s traded oil goes through it.'], ['Enrichment', 'Raising the share of uranium-235. Low levels run power plants, and very high levels can be used in weapons.'],
        ['Sanctions', 'Legal limits on trade, banking or travel meant to put pressure on a country, company or person.'], ['Proxy', 'An armed group that is backed by a state but is not part of its army.']],
      sources: [['International Atomic Energy Agency', 'Inspection reports and statements on nuclear sites.', 'https://www.iaea.org/'], ['UN News', 'Security Council meetings and humanitarian reports.', 'https://news.un.org/en/'], ['US sanctions lists', 'Who is under US sanctions, and why.', 'https://ofac.treasury.gov/']],
      tools: [energy, T.world, ['Country page: Iran', 'Headlines, weather and key facts.', '/news/country-iran']]
    },
    'us-economy': {
      deck: 'Growth, prices, jobs, trade and household spending in the United States.',
      points: [['Monthly or yearly?', 'A 0.3% monthly rise and a 3% yearly rise can describe the same prices. Compare like with like.'],
        ['First numbers get revised', 'Jobs and growth figures are updated for months. A small surprise can disappear in the next release.'],
        ['An average hides a lot', 'Income, rent and jobs differ by state and by household. A strong total can sit beside real hardship.']],
      terms: [['GDP', 'The value of everything produced in the country in a period.'], ['PCE', 'The price measure the Federal Reserve uses for its inflation goal.'],
        ['Payrolls', 'The number of paid jobs, from a monthly survey of employers.'], ['Trade deficit', 'When a country buys more from abroad than it sells.']],
      sources: [S.bea, S.bls, S.census],
      tools: [T.data, calendar, ['US debt and deficit', 'Federal receipts, spending and borrowing.', '/public-finance/us-government']]
    },
    // World markets
    'asian-markets': {
      deck: 'Shares, currencies and central banks from Tokyo, Hong Kong, Shanghai, Mumbai, Seoul and Sydney.',
      points: [['Which day is it?', 'Asia trades first. A “Friday” fall in Tokyo may be a reaction to Thursday in New York.'],
        ['Check the currency', 'An index can rise while its currency falls. A foreign investor may still lose money.'],
        ['Mainland and Hong Kong differ', 'The same Chinese company can trade at two prices, with different investors and rules.']],
      terms: [['Nikkei 225', 'An index of 225 large Japanese companies, weighted by share price.'], ['Hang Seng', 'The main index of companies listed in Hong Kong.'],
        ['Nifty 50', 'Fifty of the largest companies on India’s National Stock Exchange.'], ['Yuan fixing', 'The daily midpoint China sets for its currency against the dollar.']],
      sources: [['Japan Exchange Group', 'Prices, holidays and listed companies in Japan.', 'https://www.jpx.co.jp/english/'], ['Hong Kong Exchanges', 'Market data and company announcements.', 'https://www.hkex.com.hk/?sc_lang=en'], ['National Stock Exchange of India', 'Indian prices, indexes and filings.', 'https://www.nseindia.com/']],
      tools: [indexes, overnight, hours]
    },
    'european-markets': {
      deck: 'Shares, bonds and currencies in London, Frankfurt, Paris, Milan and the rest of Europe.',
      points: [['Local index, global companies', 'Many FTSE 100 and DAX companies earn most of their money abroad. The index is not a report on the home economy.'],
        ['One currency, many borrowers', 'Euro countries share an interest rate but not their debts. Watch the gap between their bond yields.'],
        ['The US open matters', 'European shares often change direction in the afternoon, when New York starts trading.']],
      terms: [['STOXX 600', 'An index of 600 companies from 17 European countries.'], ['Bund', 'A German government bond. Other euro bonds are compared with it.'],
        ['Gilt', 'A British government bond.'], ['Spread', 'The difference between two yields. A wider spread means more perceived risk.']],
      sources: [['European Central Bank', 'Rate decisions, speeches and euro area data.', 'https://www.ecb.europa.eu/'], ['Bank of England', 'Rate decisions, minutes and UK data.', 'https://www.bankofengland.co.uk/'], ['Eurostat', 'Prices, jobs and growth across the EU.', 'https://ec.europa.eu/eurostat']],
      tools: [indexes, bonds, hours]
    },
    'emerging-markets': {
      deck: 'Fast-changing economies in Asia, Africa, Latin America, Eastern Europe and the Middle East: their growth, debts and currencies.',
      points: [['They are not one place', 'Brazil, Vietnam and Nigeria have little in common except the label. Read the country, not the group.'],
        ['The dollar decides a lot', 'Many governments and companies borrow in dollars. A stronger dollar makes those debts heavier.'],
        ['Can you get your money out?', 'Some countries limit how fast investors can sell or move cash. Check before the yield tempts you.']],
      terms: [['Eurobond', 'A bond sold abroad, often in dollars. It has nothing to do with the euro.'], ['Debt restructuring', 'A deal to pay lenders later, or pay them less.'],
        ['Remittances', 'Money that workers abroad send home.'], ['Frontier market', 'A country with a smaller, harder-to-trade stock market.']],
      sources: [imf, ['World Bank data', 'Income, growth and poverty by country.', 'https://data.worldbank.org/'], bis],
      tools: [['Compare governments', 'Debt, revenue and deficits by country.', '/public-finance'], flows, rates]
    },
    'central-banks': {
      deck: 'Interest rate decisions and signals from central banks around the world.',
      points: [['Read the vote and the statement', 'The rate may stay the same while the wording changes. Markets often react to the words.'],
        ['Real rate or headline rate?', 'Take inflation away from the interest rate. A 10% rate is loose if prices rise by 15%.'],
        ['It takes time to work', 'A rate change can need a year or more to reach jobs and prices.']],
      terms: [['Policy rate', 'The short-term rate a central bank sets.'], ['Basis point', 'One hundredth of a percentage point. A 25-point move is 0.25%.'],
        ['Hawkish and dovish', 'Hawks worry more about inflation. Doves worry more about jobs and growth.'], ['Forward guidance', 'What a central bank says about its likely next steps.']],
      sources: [bis, ['Federal Reserve', 'Decisions, minutes and projections.', 'https://www.federalreserve.gov/monetarypolicy.htm'], ['European Central Bank', 'Rate decisions, speeches and euro area data.', 'https://www.ecb.europa.eu/']],
      tools: [money, ['Interest rates', 'Compare rates and what they cost.', '/tools/interest-rates'], calendar]
    },
    'carbon-markets': {
      deck: 'Trading in pollution permits and carbon credits: prices, rules and doubts about what a credit is worth.',
      points: [['A permit or a promise?', 'A government permit is a legal right to emit. A voluntary credit is a claim that someone cut or stored carbon.'],
        ['Would it have happened anyway?', 'A credit is worth little if the forest was never in danger. Look for an independent check.'],
        ['Who pays in the end?', 'A carbon price can reach power bills and imports. Check whether the money is returned to households.']],
      terms: [['Cap and trade', 'A limit on total emissions, with permits companies can buy and sell.'], ['Offset', 'A credit for cutting emissions somewhere else.'],
        ['Border carbon tax', 'A charge on imports made with high emissions.'], ['Additionality', 'Proof that a cut would not have happened without the money.']],
      sources: [['World Bank carbon pricing', 'Carbon taxes and trading systems around the world.', 'https://carbonpricingdashboard.worldbank.org/'], ['EU Emissions Trading System', 'Rules and data for Europe’s carbon market.', 'https://climate.ec.europa.eu/eu-action/carbon-markets_en'], ['ICAP', 'How each emissions trading system works.', 'https://icapcarbonaction.com/en']],
      tools: [esg, ['Commodity futures', 'Energy, metals and farm contracts.', '/markets/commodities'], ['Carbon finance', 'The subject in one short page.', '/finance-map/carbon-finance']]
    },
    'asset-management': {
      deck: 'The firms that invest other people’s money: funds, pensions, fees and results.',
      points: [['What does it cost each year?', 'A 1% fee is taken in good years and bad ones. Over decades it can use up a large part of the gain.'],
        ['Compare with the right index', 'A fund of small companies should be measured against small companies, not the S&P 500.'],
        ['Closed funds leave no trace', 'Weak funds are often merged or shut. The ones that remain make the average look better.']],
      terms: [['Assets under management', 'The total value a firm invests for its clients.'], ['Expense ratio', 'A fund’s yearly cost as a share of the money in it.'],
        ['Active and passive', 'Active managers choose investments. Passive funds copy an index.'], ['Fiduciary', 'Someone who must put the client’s interest first.']],
      sources: [S.adviser, investor, ['Investment Company Institute', 'Industry data on funds and ETFs.', 'https://www.ici.org/']],
      tools: [['Compare funds', 'Put fees and returns side by side.', '/tools/fund-comparison'], ['Advisor costs', 'See what a yearly fee adds up to.', '/personal-finance/advisor-costs'], ['Performance and risk', 'Measure a return against its risk.', '/tools/performance-analytics']]
    },
    // Companies and industries
    'us-companies': {
      deck: 'Large American companies: results, deals, products, jobs and lawsuits.',
      points: [['Start with the filing', 'A press release shows what the company likes. The filing with the SEC must also show risks and losses.'],
        ['Is it the company or the market?', 'A share that falls 2% on a day when its whole industry falls 2% has not told you much.'],
        ['Plans can change', 'Announced factories, jobs and investments run over many years. Check later how much was built.']],
      terms: [['10-K', 'The full yearly report a US company files with the SEC.'], ['8-K', 'A quick filing about an important event.'],
        ['Buyback', 'A company buying its own shares.'], ['Market value', 'The share price multiplied by the number of shares.']],
      sources: [S.sec, S.ftc, ['Nasdaq', 'Company pages, prices and calendars.', 'https://www.nasdaq.com/']],
      tools: [T.financials, T.rankings, T.filings]
    },
    telecom: {
      deck: 'Phone and internet networks: carriers, prices, spectrum, cables and satellites.',
      points: [['“Up to” is a best case', 'Advertised speeds are reached in good conditions. Look for measured speeds in your area.'],
        ['Count subscribers who left', 'New customers get the headline. The share that cancels shows whether people are happy.'],
        ['Heavy spending, slow return', 'Networks cost billions before they earn. Check the debt as well as the sales.']],
      terms: [['Spectrum', 'The radio frequencies that carry wireless signals. Governments license them.'], ['Churn', 'The share of customers who leave in a period.'],
        ['ARPU', 'Average revenue per user.'], ['Net neutrality', 'The idea that providers should treat all internet traffic alike.']],
      sources: [['Federal Communications Commission', 'US rules, licenses and coverage maps.', 'https://www.fcc.gov/'], ['International Telecommunication Union', 'Internet and phone use by country.', 'https://www.itu.int/'], ['GSMA', 'The mobile industry’s own data and reports.', 'https://www.gsma.com/']],
      tools: [T.industry, T.financials, compare]
    },
    'professional-services': {
      deck: 'Consultants, auditors, accountants and outsourcing firms: their contracts, pay and mistakes.',
      points: [['Who is the client?', 'A report paid for by a company or a ministry may answer the question the client wanted asked.'],
        ['Audit and advice can clash', 'A firm that sells advice to a company may find it harder to criticize its accounts.'],
        ['An audit is not a guarantee', 'Auditors check samples and give an opinion. Fraud can still be missed.']],
      terms: [['Big Four', 'Deloitte, EY, KPMG and PwC, the largest accounting networks.'], ['Partner', 'A senior member who shares in the firm’s profit.'],
        ['Billable hours', 'Time that is charged to a client.'], ['Outsourcing', 'Paying another firm to do work once done inside.']],
      sources: [['PCAOB', 'Inspections and penalties for US auditors.', 'https://pcaobus.org/'], ['USAspending', 'US government contracts, by firm and agency.', 'https://www.usaspending.gov/'], ['Financial Reporting Council', 'The UK’s regulator of auditors.', 'https://www.frc.org.uk/']],
      tools: [T.financials, T.industry, T.risk]
    },
    'business-travel': {
      deck: 'Flights, lounges, hotels, visas and loyalty programs for people who travel for work.',
      points: [['Check who may change the ticket', 'A fare booked by an agency or employer often has to be changed there, not at the airline.'],
        ['Points lose value', 'A program can raise its prices without warning. Use points instead of saving them for years.'],
        ['Work can need a visa', 'A meeting may be allowed on a visitor entry while paid work is not. Ask the embassy.']],
      terms: [['Open-jaw', 'A trip that lands in one city and leaves from another.'], ['Codeshare', 'One airline sells seats on another airline’s flight.'],
        ['Per diem', 'A fixed daily amount for meals and costs.'], ['Status match', 'When a program gives you the level you hold with a rival.']],
      sources: [['State Department travel', 'Advice and entry rules by country.', 'https://travel.state.gov/'], ['US DOT refunds', 'When an airline owes you your money back.', 'https://www.transportation.gov/individuals/aviation-consumer-protection/refunds'], ['TSA', 'Security rules and PreCheck.', 'https://www.tsa.gov/travel']],
      tools: [['Currency converter', 'Change a price into your own money.', '/tools/currency'], T.income, ['Weather', 'Forecasts for the place you are going.', '/weather']]
    },
    // Law
    'supreme-court': {
      deck: 'Cases, arguments and rulings at the Supreme Court of the United States.',
      points: [['Taking a case decides nothing', 'When the court agrees to hear an appeal, the earlier ruling may stand for months.'],
        ['Find out how narrow it is', 'Many rulings settle one small question and send the case back to a lower court.'],
        ['Questions are not votes', 'Justices often test both sides at argument. Predictions from their questions can be wrong.']],
      terms: [['Certiorari', 'The court’s agreement to review a case. Four justices must want it.'], ['Majority opinion', 'The ruling and its reasons. Lower courts must follow it.'],
        ['Dissent', 'A justice’s written disagreement. It has no legal force.'], ['Emergency docket', 'Quick orders made without a full hearing.']],
      sources: [['Supreme Court', 'Opinions, the calendar and live argument audio.', 'https://www.supremecourt.gov/'], ['Oyez', 'Recordings and plain summaries of cases.', 'https://www.oyez.org/'], ['Constitution Annotated', 'What each part of the Constitution has been held to mean.', 'https://constitution.congress.gov/']],
      tools: [following, ['Congress', 'Bills, votes and hearings.', '/news/congress'], ['Policy & Regulation', 'New rules and who they affect.', '/news/policy']]
    },
    litigation: {
      deck: 'Lawsuits, settlements, verdicts and appeals involving companies, governments and individuals.',
      points: [['A complaint is one side', 'Anyone can file a claim. It is not proof until a court tests it.'],
        ['Verdicts are often cut', 'Judges and appeal courts can reduce or cancel a large award. The first number may never be paid.'],
        ['Settling is not admitting', 'Most settlements say that nobody admits blame. Read the terms, not only the amount.']],
      terms: [['Plaintiff', 'The person or company that brings the case.'], ['Class action', 'One lawsuit for many people with the same complaint.'],
        ['Injunction', 'A court order to do something or to stop.'], ['Discovery', 'The stage when each side must hand over evidence.']],
      sources: [courts, ['CourtListener', 'Free search of court opinions and filings.', 'https://www.courtlistener.com/'], S.doj],
      tools: [T.filings, T.symbol, T.risk]
    },
    'legal-industry': {
      deck: 'Law firms, lawyers’ pay, law schools, ethics and the technology changing legal work.',
      points: [['Check the license', 'Every US state lets you look up a lawyer and see public discipline.'],
        ['Ask how the fee works', 'Hourly, fixed and “no win, no fee” deals can lead to very different bills.'],
        ['AI makes things up', 'Courts have punished lawyers for citing cases that do not exist. Someone has to check every citation.']],
      terms: [['Associate', 'A lawyer employed by a firm who is not a partner.'], ['Contingency fee', 'A fee paid only if the client wins money.'],
        ['Pro bono', 'Legal work done for free.'], ['General counsel', 'The top lawyer inside a company.']],
      sources: [['American Bar Association', 'Ethics rules, law school data and legal help.', 'https://www.americanbar.org/'], ['Legal Services Corporation', 'Find free legal aid in the United States.', 'https://www.lsc.gov/'], courts],
      tools: [['Careers & Jobs', 'Hiring and pay across professions.', '/news/careers'], T.industry, following]
    },
    'deal-law': {
      deck: 'The legal side of business deals: mergers, contracts, competition rules and foreign investment checks.',
      points: [['Signed is not closed', 'A deal can wait a year for regulators and shareholders. Some never finish.'],
        ['What happens if it fails?', 'The agreement may include a fee for walking away. The filing says who would pay it.'],
        ['Several countries may decide', 'A large merger can need approval in the US, the EU, the UK and China.']],
      terms: [['Due diligence', 'Checking a company’s accounts, contracts and risks before buying.'], ['Antitrust', 'Laws that stop companies from limiting competition.'],
        ['Breakup fee', 'Money paid if one side ends the deal.'], ['Remedy', 'A change, such as selling a unit, that lets a merger go ahead.']],
      sources: [S.ftc, ['European Commission competition', 'Merger decisions and cases in the EU.', 'https://competition-policy.ec.europa.eu/'], S.sec],
      tools: [['Deal structures', 'Cash, shares and earn-outs compared.', '/corporate-finance/deal-structures'], ['Mergers and buyouts', 'Test whether a deal pays.', '/corporate-finance/mergers-and-lbo'], T.filings]
    },
    // Sustainability
    'energy-transition': {
      deck: 'The move from coal, oil and gas to cleaner power: projects, costs, minerals and the electric grid.',
      points: [['Capacity is not output', 'A solar farm rated at 100 megawatts makes far less over a full day. Compare the electricity produced.'],
        ['Is it built yet?', 'Announced projects often wait years for permits, money or a grid connection.'],
        ['Count the whole system', 'A cheap plant may still need new lines and storage. Ask what is included in the cost.']],
      terms: [['Megawatt', 'A measure of power at one moment. Energy used over time is measured in megawatt-hours.'], ['Capacity factor', 'Actual output as a share of the maximum.'],
        ['Critical minerals', 'Materials such as lithium, cobalt and rare earths that are needed for batteries and motors.'], ['Green hydrogen', 'Hydrogen made with renewable electricity.']],
      sources: [iea, ['US Energy Information Administration', 'US power, fuel and price data.', 'https://www.eia.gov/'], ['IRENA', 'Renewable capacity and cost by country.', 'https://www.irena.org/']],
      tools: [energy, T.commodity, esg]
    },
    'sustainable-finance': {
      deck: 'Green bonds, ESG funds, climate reporting and the rules that decide what may be called sustainable.',
      points: [['Read what the fund holds', 'A green name does not tell you which companies are inside. The holdings list does.'],
        ['Two ratings can disagree', 'ESG scores measure different things. One company can be a leader on one list and last on another.'],
        ['Where does the money go?', 'A green bond should say which projects it pays for and report on them later.']],
      terms: [['ESG', 'Environmental, social and governance: three kinds of risk beyond the accounts.'], ['Green bond', 'A bond whose money is meant for environmental projects.'],
        ['Greenwashing', 'Making something look better for the environment than it is.'], ['Taxonomy', 'An official list of activities that count as sustainable.']],
      sources: [['ISSB standards', 'The global rules for sustainability reports.', 'https://www.ifrs.org/groups/international-sustainability-standards-board/'], ['Climate Bonds Initiative', 'Definitions and data on green bonds.', 'https://www.climatebonds.net/'], investor],
      tools: [esg, ['Bond calculator', 'Work out yield, price and duration.', '/tools/bond-calculator'], ['Sustainable finance', 'The subject in one short page.', '/finance-map/sustainable-finance']]
    },
    'corporate-governance': {
      deck: 'Company boards, executive pay, shareholder votes and the rules that keep managers honest.',
      points: [['How independent is the board?', 'A director may be a friend, a former manager or a supplier. The proxy statement lists the links.'],
        ['Look at what bonuses reward', 'Pay tied only to the share price can encourage short-term moves.'],
        ['Some votes only advise', 'Shareholders can reject a pay plan and the board may still go ahead.']],
      terms: [['Proxy statement', 'The document sent before a shareholder meeting, with pay and director details.'], ['Activist investor', 'A shareholder who pushes a company to change.'],
        ['Clawback', 'Taking back pay after a mistake or misconduct.'], ['Poison pill', 'A defense that makes a hostile takeover more expensive.']],
      sources: [S.sec, ['OECD corporate governance', 'International principles and country comparisons.', 'https://www.oecd.org/en/topics/corporate-governance.html'], ['Harvard governance forum', 'Articles by lawyers, investors and researchers.', 'https://corpgov.law.harvard.edu/']],
      tools: [T.insiders, T.filings, ['Corporate governance', 'The subject in one short page.', '/finance-map/corporate-governance']]
    },
    'land-biodiversity': {
      deck: 'Forests, farms, wetlands and wildlife habitat: how land is used, lost and restored.',
      points: [['Planted is not the same as saved', 'New trees take decades to replace an old forest, and some die in the first years.'],
        ['Over what period?', 'Forest loss jumps around from year to year. Look at five or ten years.'],
        ['Who lives there?', 'Protecting land can help or harm the people who depend on it. Look for their view.']],
      terms: [['Biodiversity', 'The variety of living things in a place.'], ['Rewilding', 'Letting land return to a more natural state.'],
        ['Protected area', 'Land or sea with legal limits on use.'], ['Regenerative farming', 'Farming that aims to rebuild the soil.']],
      sources: [['Global Forest Watch', 'Maps and data on tree cover loss.', 'https://www.globalforestwatch.org/'], ['IUCN Red List', 'The risk of extinction for each species.', 'https://www.iucnredlist.org/'], ['FAO', 'Data on forests, farms and food.', 'https://www.fao.org/']],
      tools: [T.world, T.commodity, ['Wildlife', 'News about animals and their protection.', '/news/wildlife']]
    },
    'climate-summits': {
      deck: 'UN climate conferences, national pledges and the money promised to poorer countries.',
      points: [['Everyone must agree', 'Close to 200 countries have to accept the final text, so the wording is often weak.'],
        ['A target is not a law', 'Countries write their own plans. The agreement sets no penalty for missing one.'],
        ['Grant or loan?', 'Climate finance totals can include loans that must be repaid. Ask how much is new money.']],
      terms: [['COP', 'Conference of the Parties, the yearly UN climate meeting.'], ['Paris Agreement', 'The deal to keep warming well below 2°C and try for 1.5°C.'],
        ['NDC', 'A country’s own climate plan.'], ['Loss and damage', 'Help for harm that countries can no longer avoid.']],
      sources: [unfccc, ['IPCC', 'Reports by the UN’s climate science panel.', 'https://www.ipcc.ch/'], ['Climate Action Tracker', 'Independent scores of national plans.', 'https://climateactiontracker.org/']],
      tools: [esg, ['Development aid', 'Who gives aid and who receives it.', '/public-finance/development-aid'], ['Climate Solutions', 'Projects and technology that cut emissions.', '/news/climate-solutions']]
    },
    // Technology
    semiconductors: {
      deck: 'Computer chips: who designs them, who makes them, export rules and the race to build more.',
      points: [['Designer, maker or supplier?', 'Some firms design chips, others manufacture them, and others sell the machines. A headline can help one and hurt another.'],
        ['A boom can end quickly', 'Factories take years to build, so shortages have often turned into gluts.'],
        ['Read the rule itself', 'Export limits depend on the chip, the buyer and the country. Many exceptions are in the text.']],
      terms: [['Foundry', 'A factory that makes chips designed by other companies.'], ['Wafer', 'The thin silicon disc that chips are cut from.'],
        ['Nanometer', 'Used to name a generation of chips. It no longer measures one real part.'], ['GPU', 'A chip that does many calculations at once, used for graphics and AI.']],
      sources: [['Semiconductor Industry Association', 'Monthly sales and industry reports.', 'https://www.semiconductors.org/'], ['Bureau of Industry and Security', 'US export rules.', 'https://www.bis.gov/'], ['NIST CHIPS program', 'US funding for chip plants.', 'https://www.nist.gov/chips']],
      tools: [T.financials, T.symbol, compare]
    },
    'startup-hubs': {
      deck: 'Cities, parks and programs where new companies start: funding, incubators and local talent.',
      points: [['Follow the companies, not the building', 'A hub succeeds when firms stay and hire. Opening day tells you little.'],
        ['What does the program take?', 'Many accelerators ask for a share of the company. Compare that cost with the cash and advice.'],
        ['One big round can mislead', 'A single deal can double a city’s yearly total. Count the number of deals too.']],
      terms: [['Incubator', 'A place that helps very new companies with space and advice.'], ['Accelerator', 'A short program that ends with a pitch to investors.'],
        ['Seed round', 'The first real outside money.'], ['Unicorn', 'A private company valued at $1 billion or more.']],
      sources: [['Startup Genome', 'Rankings and reports on startup cities.', 'https://startupgenome.com/'], S.sba, ['European Innovation Council', 'EU grants and investment for new companies.', 'https://eic.ec.europa.eu/']],
      tools: [T.captable, T.raise, T.budget]
    },
    // Opinion and letters
    columns: {
      deck: 'Columns and guest essays from newspapers and magazines. The views belong to their authors.',
      points: [['Find the argument', 'Say the main claim in one sentence. If you cannot, the column may be all feeling.'],
        ['Check one fact', 'Opinion writers choose their evidence. Look up the number that matters most.'],
        ['Read someone who disagrees', 'A second column on the same subject shows what the first one left out.']],
      terms: [['Column', 'A regular piece in which a writer gives an opinion.'], ['Op-ed', 'An opinion piece by an outside writer.'],
        ['Byline', 'The name of the person who wrote it.'], ['Conflict of interest', 'A reason, such as a job or an investment, that could affect the view.']],
      sources: [spj, ['AllSides', 'The same story from left, center and right.', 'https://www.allsides.com/'], ['Pew Research Center', 'Surveys on what people think and why.', 'https://www.pewresearch.org/']],
      tools: [['Opinion', 'How to read an opinion piece about money.', '/opinion'], factcheck, following]
    },
    editorials: {
      deck: 'What newspapers say as institutions: positions agreed by an editorial board, separate from the newsroom.',
      points: [['It speaks for the paper', 'An editorial has no single author. Reporters usually have no part in it.'],
        ['See what it asks for', 'Good editorials name a decision and who should make it.'],
        ['Look at who owns the paper', 'Owners can shape the editorial line. Many papers publish their policy.']],
      terms: [['Editorial board', 'The group that decides a paper’s official position.'], ['Endorsement', 'When a paper says which candidate or proposal it supports.'],
        ['Masthead', 'The list of a paper’s owners and editors.'], ['House view', 'The official position of an organization.']],
      sources: [spj, ['Poynter', 'Training and research on journalism and its ethics.', 'https://www.poynter.org/'], ['Ballotpedia', 'Neutral information about ballots and candidates.', 'https://ballotpedia.org/']],
      tools: [['Columns', 'Pieces by single writers.', '/news/columns'], factcheck, following]
    },
    letters: {
      deck: 'Letters to the editor: readers answering the news in their own words.',
      points: [['A letter is one person’s view', 'Papers print a selection. It is not a survey of public opinion.'],
        ['The facts may not be checked', 'Editors correct some mistakes, not all of them. Look up a claim before you repeat it.'],
        ['Want to write one?', 'Keep it short, make one point and name the article you are answering.']],
      terms: [['Letters page', 'The space a paper gives to its readers.'], ['Open letter', 'A letter to one person that is meant for everyone.'],
        ['Right of reply', 'The chance to answer a claim made about you.'], ['Correction', 'A published fix for a mistake.']],
      sources: [spj, ['The OpEd Project', 'Advice on writing and sending an argument.', 'https://www.theopedproject.org/'], ['Pew Research Center', 'Surveys that show what the wider public thinks.', 'https://www.pewresearch.org/']],
      tools: [['Submit a tip', 'Tell FYNX about a story or a mistake.', '/submit-a-tip'], ['Columns', 'Pieces by regular writers.', '/news/columns'], factcheck]
    },
    pictures: {
      deck: 'Photo galleries and picture essays from publishers around the world.',
      points: [['When was it taken?', 'Old pictures come back with new captions. Check the date and the photographer.'],
        ['What is outside the frame?', 'A close-up can make a small crowd look large. Look for a second angle.'],
        ['Real, edited or generated?', 'Search for the image and see who published it first.']],
      terms: [['Photo essay', 'A set of pictures that tells one story.'], ['Caption', 'The text that says who, where and when.'],
        ['Reverse image search', 'Searching with a picture to find earlier copies.'], ['Handout', 'A photo supplied by a company, an army or a government.']],
      sources: [['World Press Photo', 'Prize-winning photo stories and their background.', 'https://www.worldpressphoto.org/'], ['Library of Congress photos', 'Historic pictures, many free to use.', 'https://www.loc.gov/pictures/'], ['NASA images', 'Free photos of Earth and space.', 'https://images.nasa.gov/']],
      tools: [['Video', 'Interviews, documentaries and live channels.', '/video'], ['Graphics', 'Markets drawn as charts and maps.', '/graphics'], T.world]
    },
    // Work and careers
    'people-moves': {
      deck: 'New chief executives, directors and partners: who is joining, leaving and moving up.',
      points: [['Why did the last one go?', '“To pursue other interests” explains little. Look at results and the notice period.'],
        ['Inside or outside?', 'A promotion often means the same plan. An outsider may be hired to change it.'],
        ['Interim means unfinished', 'A temporary leader keeps things running while the board searches.']],
      terms: [['Succession plan', 'How an organization prepares its next leader.'], ['Garden leave', 'Paid time away before starting at a rival.'],
        ['Golden parachute', 'Money promised to a manager who loses the job.'], ['Interim', 'In the job until a permanent choice is made.']],
      sources: [S.sec, ['Companies House', 'Directors of every UK company.', 'https://www.gov.uk/government/organisations/companies-house'], S.finra],
      tools: [T.insiders, T.filings, ['CEOs & Boardrooms', 'The people who run companies.', '/news/ceos']]
    },
    'business-schools': {
      deck: 'MBA programs, admissions, rankings, costs and what graduates earn.',
      points: [['How is the list made?', 'Rankings weigh pay, research and surveys differently. One school can hold very different places.'],
        ['Count the pay you give up', 'Two years without a salary can cost more than the tuition.'],
        ['Ask about the whole class', 'Average pay may leave out people who found no job or did not reply.']],
      terms: [['Executive MBA', 'A part-time degree for people who keep working.'], ['GMAT', 'An admission test used by many business schools.'],
        ['Accreditation', 'An outside check that a school meets standards.'], ['Yield', 'The share of admitted students who enroll.']],
      sources: [['AACSB', 'Business schools it has accredited.', 'https://www.aacsb.edu/'], ['College Scorecard', 'Cost, debt and pay by US program.', 'https://collegescorecard.ed.gov/'], ['mba.com', 'Admission tests and program search.', 'https://www.mba.com/']],
      tools: [T.loan, T.savings, paths]
    },
    'skills-training': {
      deck: 'Apprenticeships, short courses, workplace training and other ways to learn a job.',
      points: [['Do employers know it?', 'Ask two or three employers whether they value the certificate before you pay.'],
        ['Earn while you learn', 'An apprenticeship pays a wage. Compare it with a course that charges you.'],
        ['Be careful with job promises', 'No course can guarantee work. Ask for the share of students who finished and were hired.']],
      terms: [['Apprenticeship', 'A paid job with planned training.'], ['Upskilling', 'Learning more for the work you already do.'],
        ['Reskilling', 'Learning a different kind of work.'], ['Microcredential', 'A certificate for one short course or skill.']],
      sources: [['Apprenticeship.gov', 'Find registered US apprenticeships.', 'https://www.apprenticeship.gov/'], ['CareerOneStop', 'Training, pay and jobs near you.', 'https://www.careeronestop.org/'], ['O*NET', 'The skills each occupation uses.', 'https://www.onetonline.org/']],
      tools: [paths, ['Trading quizzes', 'Check what you know.', '/trading-quizzes'], T.income]
    },
    recruitment: {
      deck: 'Hiring plans, vacancies, staff shortages and how employers choose people.',
      points: [['Never pay to get a job', 'Real employers do not ask for a fee, gift cards or a bank transfer.'],
        ['A posting is not a job yet', 'Some vacancies stay online after they are filled or before the money is approved.'],
        ['Check it on the employer’s own site', 'Copies of real job ads are used to collect personal details.']],
      terms: [['Applicant tracking system', 'Software that sorts applications before a person reads them.'], ['Headhunter', 'A recruiter paid to find people who are not looking.'],
        ['Notice period', 'The time between resigning and leaving.'], ['Contract to hire', 'Temporary work that may become permanent.']],
      sources: [S.bls, eeoc, ['FTC job scams', 'How to recognize and report a fake job.', 'https://consumer.ftc.gov/articles/job-scams']],
      tools: [T.income, ['Employment', 'Jobs data and the labor market.', '/news/employment'], T.data]
    },
    'business-books': {
      deck: 'Books about money, companies, work and the economy, and the business of publishing them.',
      points: [['One success is not a rule', 'A founder’s story leaves out the people who did the same and failed.'],
        ['Check the year', 'Advice on tax, apps or markets ages quickly. Ideas about people last longer.'],
        ['Who is selling what?', 'Some books are long advertisements for a course or a fund.']],
      terms: [['Survivorship bias', 'Learning only from the winners, because the losers are not seen.'], ['Advance', 'Money paid to an author before the book sells.'],
        ['Bestseller list', 'A ranking of sales. Bulk orders can lift a title.'], ['Backlist', 'Older books that keep selling.']],
      sources: [['Library of Congress', 'Search almost any published book.', 'https://catalog.loc.gov/'], ['Open Library', 'Borrow digital books for free.', 'https://openlibrary.org/'], ['WorldCat', 'Find a book in a library near you.', 'https://search.worldcat.org/']],
      tools: [paths, map, ['Trading glossary', 'Words you may meet in a finance book.', '/trading-glossary']]
    }
  };
};
