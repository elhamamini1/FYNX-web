'use strict';
/* World affairs, government, industry, retirement and everyday-life topics. Same format and rules as
 * content/topic-sections.cjs, which merges this file: original FYNX writing, no prices, office holders or figures that
 * change. S and T are its shared sources and tools. */
module.exports = (S, T) => {
  const cdc = ['CDC', 'Plain health guidance and US data.', 'https://www.cdc.gov/'];
  const nih = ['MedlinePlus', 'Health information from the US National Library of Medicine.', 'https://medlineplus.gov/'];
  const fda = ['Food and Drug Administration', 'Approvals, warnings and recalls.', 'https://www.fda.gov/'];
  const un = ['UN News', 'Statements, meetings and field reports.', 'https://news.un.org/en/'];
  const ocha = ['UN humanitarian office', 'Reports on needs, access and people displaced.', 'https://www.unocha.org/'];
  const icrc = ['International Committee of the Red Cross', 'The laws of war and work with civilians.', 'https://www.icrc.org/en'];
  const loc = ['Library of Congress', 'Newspapers, photographs, maps and letters.', 'https://www.loc.gov/'];
  const dot = ['Department of Transportation', 'Passenger rights, complaints and airline data.', 'https://www.transportation.gov/airconsumer'];
  const cpsc = ['Consumer Product Safety Commission', 'Recalls and safety warnings for household products.', 'https://www.cpsc.gov/Recalls'];
  const irs = ['IRS', 'Contribution limits, forms and rules.', 'https://www.irs.gov/retirement-plans'];
  const investor = ['Investor.gov', 'Plain explanations of investing from the SEC.', 'https://www.investor.gov/'];
  const calendar = ['Economic calendar', 'Scheduled releases and policy events.', '/calendar'];
  const macro = ['Macro Desk', 'Central banks, rates and economic data.', '/macro-desk'];
  const governments = ['Compare governments', 'Revenue, debt and deficits by country.', '/public-finance'];
  const usdebt = ['US debt and deficit', 'Federal receipts, spending and borrowing.', '/public-finance/us-government'];
  const following = ['Your News', 'Follow this topic and save the stories you want to keep.', '/news/your-news'];
  const video = ['Video', 'Reports, live channels and documentaries.', '/video'];
  const weather = ['Weather', 'Forecasts for the place you are going.', '/weather'];
  const rates = ['Exchange rates', 'See what your money buys abroad.', '/markets/exchange-rates'];
  const spend = ['Budget planner', 'Give each cost a monthly limit.', '/personal-finance/budgeting'];
  const retire = ['Retirement Planner', 'Test savings, age and spending together.', '/tools/retirement'];
  const accounts = ['401(k), IRA and pension', 'Keep every retirement account in one list.', '/personal-finance/retirement-accounts'];
  const estate = ['Estate records', 'List documents, accounts and people to contact.', '/personal-finance/estate-planner'];
  const fraud = ['Fraud checkup', 'Check how well your own accounts are protected.', '/personal-finance/security-checkup'];
  const audio = ['Audio', 'Podcasts and spoken reports.', '/audio'];
  const puzzles = ['Puzzles & Games', 'A daily set of word, number and trivia games.', '/news/puzzles'];
  return {
    elections: {
      deck: 'Campaigns, candidates, ballots and results, from local races to national votes around the world.',
      points: [['Early counts can mislead', 'Places count in a different order. A lead with few votes counted may only show which areas reported first.'],
        ['A projection is not the result', 'News organizations project winners. Election officials certify them, often days or weeks later.'],
        ['Check voting rules at the source', 'Dates, ID rules and polling places change. Use your state or local election office, not a post or a message.']],
      terms: [['Turnout', 'The share of eligible or registered voters who voted. Check which one is used.'], ['Runoff', 'A second vote when no candidate reaches the share required to win.'],
        ['Electoral College', 'The body that formally elects the US president, with electors chosen state by state.'], ['Redistricting', 'Redrawing the lines of voting districts, usually after a census.']],
      sources: [['Vote.gov', 'Register, and find your state election office.', 'https://vote.gov/'], ['Federal Election Commission', 'Money raised and spent by candidates.', 'https://www.fec.gov/data/'], ['Election Assistance Commission', 'How US elections are run and secured.', 'https://www.eac.gov/']],
      tools: [following, calendar, governments]
    },
    polls: {
      deck: 'Surveys of voters, customers and households, and how much weight each one can carry.',
      points: [['Look at the average', 'One poll can be an outlier. Several polls that ask the same thing in the same weeks tell you more.'],
        ['Who was asked?', 'All adults, registered voters and likely voters give different answers to the same question.'],
        ['Read the question', 'Small changes in wording can move an answer by several points. A good poll publishes its full questions.']],
      terms: [['Margin of error', 'The range that random sampling alone could explain. It does not cover a badly chosen sample.'], ['Weighting', 'Adjusting answers so the sample matches the population.'],
        ['Likely voter', 'Someone the pollster expects to vote, based on its own test.'], ['Approval rating', 'The share who say they approve of how someone does a job.']],
      sources: [['Pew Research Center', 'Surveys with full methods and questions.', 'https://www.pewresearch.org/'], ['Gallup', 'Long-running series on opinion and work.', 'https://news.gallup.com/'], ['AAPOR', 'The polling profession’s standards and guides.', 'https://aapor.org/']],
      tools: [following, T.data, ['Prediction markets', 'See how traders price the same events.', '/news/prediction-markets']]
    },
    'fact-check': {
      deck: 'Claims tested against evidence, along with hoaxes, altered images and how they spread.',
      points: [['Find the first version', 'A quote or clip often loses its context when it is shared. Look for the full speech, study or video.'],
        ['Open a second tab', 'Search for the claim and see who else reports it. This works faster than studying the page itself.'],
        ['Check the date and place', 'Real photos of old events are often passed off as new. An image search can show the first use.']],
      terms: [['Misinformation', 'False information, whatever the intention.'], ['Disinformation', 'False information spread on purpose.'],
        ['Deepfake', 'Audio, video or an image made or altered with AI to look real.'], ['Primary source', 'The original document, recording or data behind a report.']],
      sources: [['International Fact-Checking Network', 'Standards that member fact-checkers sign.', 'https://www.poynter.org/ifcn/'], ['Snopes', 'A long archive of rumors and their origins.', 'https://www.snopes.com/'], ['Full Fact', 'UK claims checked with links to evidence.', 'https://fullfact.org/']],
      tools: [['Submit a tip', 'Send us a claim you want checked.', '/submit-a-tip'], ['Explainers', 'Background on subjects in the news.', '/explainers'], fraud]
    },
    immigration: {
      deck: 'Visas, asylum, borders and citizenship, with the court rulings and rules that decide them.',
      points: [['Announced or in force?', 'Many changes are challenged in court or need a formal rule first. Check the effective date.'],
        ['Which group is counted?', 'Border encounters, asylum claims and visas issued measure different things and should not be added together.'],
        ['Get advice from someone licensed', 'A mistake on a form can have lasting effects. Use a lawyer or an accredited representative.']],
      terms: [['Asylum', 'Protection for people already in a country, or at its border, who fear persecution at home.'], ['Refugee', 'A person given protection after fleeing their country, usually approved before travel.'],
        ['Green card', 'Proof of lawful permanent residence in the United States.'], ['Removal', 'The legal term for deportation from the United States.']],
      sources: [['USCIS', 'Forms, fees and the status of a case.', 'https://www.uscis.gov/'], ['State Department visas', 'Visa types, waiting times and bulletins.', 'https://travel.state.gov/content/travel/en/us-visas.html'], ['UN refugee agency', 'Figures on people forced to leave home.', 'https://www.unhcr.org/']],
      tools: [following, ['Money transfer cost', 'Compare fees and rates for sending money home.', '/tools/money-transfer-cost'], ['Country News', 'Headlines and facts for each country.', '/news/country-news']]
    },
    'crime-justice': {
      deck: 'Courts, policing, sentencing and public safety. People who are charged are presumed innocent.',
      points: [['What stage is the case at?', 'An arrest, a charge, a conviction and an appeal are different things. Say which one you mean.'],
        ['One year is not a trend', 'Crime figures jump around in small places. Compare several years and use rates per 100,000 people.'],
        ['Read the ruling', 'A court may decide a narrow point of procedure while the headline suggests a wider result.']],
      terms: [['Indictment', 'A formal accusation by a grand jury.'], ['Plea agreement', 'A deal in which a defendant admits some charges in return for terms.'],
        ['Precedent', 'A past ruling that guides or binds later cases.'], ['Parole', 'Release from prison before the full term, under conditions.']],
      sources: [S.doj, ['US Supreme Court', 'Opinions, orders and argument calendars.', 'https://www.supremecourt.gov/'], ['Bureau of Justice Statistics', 'National data on crime, courts and prisons.', 'https://bjs.ojp.gov/']],
      tools: [fraud, ['Law & Courts', 'Legal news for companies and firms.', '/news/law'], following]
    },
    'government-spending': {
      deck: 'Budgets, deficits, shutdowns and contracts: what governments plan to spend and what they actually pay.',
      points: [['Over how many years?', 'A US budget figure often covers ten years. Divide it before you compare it with a yearly total.'],
        ['Proposed, approved or paid?', 'A budget request is a wish list. Lawmakers approve money later, and agencies spend it later still.'],
        ['A cut to what?', 'A “cut” may mean less than last year, or only less growth than expected.']],
      terms: [['Deficit', 'The gap when spending is higher than revenue in one year.'], ['National debt', 'What a government owes in total after years of borrowing.'],
        ['Mandatory spending', 'Money set by existing law, such as Social Security.'], ['Discretionary spending', 'Money lawmakers must approve each year.']],
      sources: [['USAspending', 'Federal contracts, grants and loans.', 'https://www.usaspending.gov/'], ['Congressional Budget Office', 'Independent cost estimates and forecasts.', 'https://www.cbo.gov/'], ['Fiscal Data', 'Debt and deficit records from the US Treasury.', 'https://fiscaldata.treasury.gov/']],
      tools: [usdebt, governments, ['Property tax and budgets', 'Follow where local money goes.', '/public-finance/budget-tracker']]
    },
    geopolitics: {
      deck: 'Alliances, sanctions, summits and disputes between states, and what they mean for trade and security.',
      points: [['Words or commitments?', 'A joint statement can be vague by design. Look for dates, sums and who must act.'],
        ['What does each side say?', 'Governments describe the same meeting differently. Read both accounts and note what is missing from each.'],
        ['Does it change trade?', 'Tariffs, export controls and shipping rules reach companies long before treaties do.']],
      terms: [['Sanctions', 'Limits on trade, money or travel used to put pressure on a government, company or person.'], ['Bilateral', 'Between two countries.'],
        ['Deterrence', 'Preventing an attack by making its cost clear.'], ['Communiqué', 'The statement published after an official meeting.']],
      sources: [un, ['State Department', 'US statements, travel advice and treaties.', 'https://www.state.gov/'], ['Council on Foreign Relations', 'Background papers and a conflict tracker.', 'https://www.cfr.org/']],
      tools: [T.world, ['Country News', 'Headlines and facts for each country.', '/news/country-news'], ['Exchange rates', 'See how currencies react.', '/markets/exchange-rates']]
    },
    'world-economy': {
      deck: 'Growth, inflation, debt and trade across countries, from the largest economies to emerging markets.',
      points: [['Compared with when?', 'Growth may be measured on the last quarter, on a year earlier or at a yearly pace. The numbers differ a lot.'],
        ['Total or per person?', 'A growing population can lift total output while the average person is no better off.'],
        ['First figures get revised', 'Early estimates use partial data. The direction matters more than the decimal.']],
      terms: [['GDP', 'The value of everything produced in a country over a period.'], ['Purchasing power parity', 'A comparison that adjusts for what money buys in each country.'],
        ['Current account', 'A country’s trade, income and transfers with the rest of the world.'], ['Emerging market', 'A middle-income economy with developing financial markets.']],
      sources: [['International Monetary Fund', 'Forecasts and country reports.', 'https://www.imf.org/en/Home'], ['World Bank data', 'Development and economic data by country.', 'https://data.worldbank.org/'], ['OECD', 'Comparable statistics and outlooks.', 'https://www.oecd.org/']],
      tools: [macro, governments, T.data]
    },
    'ukraine-war': {
      deck: 'The war in Ukraine: the front line, talks, aid, and the effect on energy, food and security.',
      points: [['Who says so?', 'Both sides release claims that cannot be checked at once. Good reports name the source and say what is unconfirmed.'],
        ['Look at the date on the map', 'Control of land changes. Use maps that show when they were updated and how they were made.'],
        ['Promised or delivered?', 'Aid is announced, approved and shipped at different times. The three totals are not the same.']],
      terms: [['Ceasefire', 'An agreement to stop fighting. It is not a peace treaty.'], ['Front line', 'Where opposing forces face each other.'],
        ['Security guarantee', 'A promise by other states to help if a country is attacked again.'], ['Frozen assets', 'Money that an owner cannot move because of sanctions.']],
      sources: [un, ocha, icrc],
      tools: [['Ukraine', 'Headlines, weather and key facts.', '/news/country-ukraine'], T.world, T.commodity]
    },
    'middle-east-war': {
      deck: 'Conflict, ceasefire talks, humanitarian access and shipping across the Middle East.',
      points: [['Check who is speaking', 'Armies, governments, armed groups and aid agencies all release figures. Note which one a report relies on.'],
        ['Numbers change', 'Early casualty counts are often corrected. Look for the latest total and the source that produced it.'],
        ['Watch the shipping lanes', 'Fighting near the Strait of Hormuz or the Red Sea can affect oil, insurance and delivery times worldwide.']],
      terms: [['Ceasefire', 'An agreement to stop fighting, often for a set time and with conditions.'], ['Humanitarian corridor', 'A route agreed for moving aid or civilians safely.'],
        ['Proxy', 'A group that fights with support from another state.'], ['International humanitarian law', 'The rules that limit how wars may be fought and protect civilians.']],
      sources: [un, ocha, icrc],
      tools: [['Middle East news', 'Headlines and facts for the region.', '/news/region-middle-east'], T.world, ['Energy prices', 'Oil, gas and fuel futures.', '/markets/energy']]
    },
    'year-ahead': {
      deck: 'What to expect next year: scheduled events, forecasts and the questions people are asking.',
      points: [['Scheduled or guessed?', 'An election date is known. A market forecast is an opinion. Keep the two apart.'],
        ['Check last year’s forecast', 'See how the same person did a year ago before you lean on the new one.'],
        ['Ask what would change it', 'A useful forecast says what it assumes and what would prove it wrong.']],
      terms: [['Forecast', 'An estimate of what will happen, ideally with a range.'], ['Scenario', 'One possible path, used to plan and not to predict.'],
        ['Base case', 'The outcome a forecaster thinks is most likely.'], ['Tail risk', 'An unlikely event with a large effect.']],
      sources: [['IMF World Economic Outlook', 'Global growth and inflation forecasts.', 'https://www.imf.org/en/Publications/WEO'], ['Federal Reserve projections', 'Forecasts from US policymakers.', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'], ['NASA', 'Upcoming missions and sky events.', 'https://www.nasa.gov/']],
      tools: [calendar, ['Weekly outlook', 'The next few days in markets.', '/research/weekly-outlook'], T.savings]
    },
    employment: {
      deck: 'Hiring, unemployment, pay and strikes: who is working, who is looking and what employers offer.',
      points: [['Two surveys, two answers', 'The US jobs report asks employers and households separately. They can point in different directions for months.'],
        ['Read the revisions', 'Past months are updated in each report. A strong month may look weaker later.'],
        ['Who is not counted?', 'People who stopped looking for work are not in the main unemployment rate.']],
      terms: [['Unemployment rate', 'The share of the labor force without a job and looking for one.'], ['Labor force', 'Everyone working or actively looking for work.'],
        ['Nonfarm payrolls', 'US jobs outside farming, private homes and a few other groups.'], ['Jobless claims', 'Weekly requests for unemployment benefits.']],
      sources: [S.bls, ['Weekly unemployment claims', 'Published by the Department of Labor.', 'https://www.dol.gov/ui/data.pdf'], ['International Labour Organization', 'Jobs data and standards across countries.', 'https://www.ilo.org/']],
      tools: [T.income, calendar, T.data]
    },
    bankruptcy: {
      deck: 'Companies, cities and people who cannot pay their debts, and what happens to jobs, orders and savings.',
      points: [['Closing or reorganizing?', 'Many companies stay open while they cut debt. Others sell everything. The filing says which.'],
        ['Use gift cards and claim refunds early', 'Customers usually stand behind lenders in line. Waiting makes recovery less likely.'],
        ['Shareholders are paid last', 'Old shares often end up worth nothing, even when the business survives.']],
      terms: [['Chapter 11', 'US process that lets a business reorganize while it keeps operating.'], ['Chapter 7', 'US process in which assets are sold to repay debts.'],
        ['Administration', 'UK process that puts a company under an insolvency expert.'], ['Creditor', 'A person or company that is owed money.']],
      sources: [['US Courts', 'How each type of bankruptcy works.', 'https://www.uscourts.gov/court-programs/bankruptcy'], ['US Trustee Program', 'Approved credit counselors and fraud reports.', 'https://www.justice.gov/ust'], S.sec],
      tools: [T.financials, T.filings, ['Debt planner', 'Order your debts and see the payoff date.', '/personal-finance/debt-planner']]
    },
    airlines: {
      deck: 'Airlines, airports and aircraft makers: routes, fares, safety and your rights when plans change.',
      points: [['Canceled or delayed?', 'Refund rules differ. In the US, you can refuse a new flight after a cancellation and ask for your money back.'],
        ['Wait for the investigators', 'Early explanations of an accident are often wrong. A final report can take a year or more.'],
        ['Fuel and seats drive fares', 'Prices follow fuel costs, demand and how many planes are flying the route.']],
      terms: [['Load factor', 'The share of seats filled by paying passengers.'], ['Codeshare', 'One flight sold under the names of several airlines.'],
        ['Slot', 'Permission to take off or land at a busy airport at a set time.'], ['Airworthiness directive', 'A required safety fix from a regulator.']],
      sources: [dot, ['Federal Aviation Administration', 'Airport delays, safety rules and notices.', 'https://www.faa.gov/'], ['NTSB', 'Accident investigations and reports.', 'https://www.ntsb.gov/']],
      tools: [weather, T.commodity, T.financials]
    },
    'electric-vehicles': {
      deck: 'Electric and hybrid cars, batteries and charging, and the companies and rules behind them.',
      points: [['Compare the whole cost', 'Add purchase price, charging, insurance, tires and resale value. The cheapest car to buy may not be the cheapest to own.'],
        ['Tested range is not your range', 'Cold weather, speed and heating all reduce it. Look for tests at highway speed.'],
        ['Check today’s incentives', 'Tax credits and grants change often and can depend on where a car was built.']],
      terms: [['kWh', 'Kilowatt-hour, the unit for battery size and electricity used.'], ['DC fast charging', 'High-power charging for long trips.'],
        ['Plug-in hybrid', 'A car with a battery you can charge and a fuel engine.'], ['Solid-state battery', 'A design with a solid material in place of liquid, still being developed for cars.']],
      sources: [['Alternative Fuels Data Center', 'Charging stations, laws and running costs.', 'https://afdc.energy.gov/'], ['FuelEconomy.gov', 'Official range and efficiency by model.', 'https://www.fueleconomy.gov/'], ['International Energy Agency', 'Global sales, batteries and policy.', 'https://www.iea.org/']],
      tools: [T.loan, spend, T.screener]
    },
    biotech: {
      deck: 'New medicines from the lab to the pharmacy, with trial results, approvals and company news.',
      points: [['Which phase?', 'Early trials test safety in a few people. Most drugs that enter trials are never approved.'],
        ['Relative or absolute?', '“Halves the risk” can mean a fall from two in a thousand to one. Look for the actual numbers.'],
        ['Is it published?', 'A press release picks the good news. A peer-reviewed paper shows methods and side effects.']],
      terms: [['Clinical trial', 'A study that tests a treatment in people.'], ['Phase 3', 'A large trial that compares a treatment with a placebo or usual care.'],
        ['Biosimilar', 'A close copy of an approved biological medicine.'], ['Fast track', 'A US process that speeds up review for serious conditions.']],
      sources: [['ClinicalTrials.gov', 'Registered studies and their results.', 'https://clinicaltrials.gov/'], fda, S.sec],
      tools: [T.financials, T.filings, ['Medical Research', 'New studies and what they found.', '/news/medical-research']]
    },
    casinos: {
      deck: 'Casino operators, sports betting and the rules that govern them.',
      points: [['Revenue is what players lose', 'Gaming revenue is the money kept after winnings are paid. It is not the total amount bet.'],
        ['Rules stop at the border', 'A legal bet in one state or country can be illegal next door. Check the local regulator.'],
        ['The house has the edge', 'Every casino game is priced so the operator earns over time. If it stops being fun, free help is available.']],
      terms: [['House edge', 'The average share of each bet the casino keeps.'], ['Handle', 'The total amount wagered.'],
        ['Hold', 'The share of the handle kept by the operator.'], ['Self-exclusion', 'A program that bars you from gambling at your own request.']],
      sources: [['National Council on Problem Gambling', 'Free, confidential help in the US.', 'https://www.ncpgambling.org/'], ['Nevada Gaming Control Board', 'Monthly revenue and enforcement.', 'https://gaming.nv.gov/'], S.sec],
      tools: [T.financials, spend, T.screener]
    },
    streaming: {
      deck: 'What to watch, and the business behind it: subscriptions, rights, prices and new releases.',
      points: [['Ads or no ads?', 'Services sell several plans. Compare the price of the one you would really use.'],
        ['Titles come and go', 'Shows leave when a license ends. A series you follow may move to another service.'],
        ['Whose numbers?', 'Each service counts views in its own way, so two hits are hard to compare.']],
      terms: [['Churn', 'The share of customers who cancel in a period.'], ['Bundle', 'Several services sold together for one price.'],
        ['Licensing', 'Paying to show a program that someone else owns.'], ['Ad tier', 'A cheaper plan that includes advertising.']],
      sources: [['Federal Communications Commission', 'US media rules and consumer guides.', 'https://www.fcc.gov/'], S.ftc, S.sec],
      tools: [spend, video, T.financials]
    },
    cruises: {
      deck: 'Cruise lines, new ships, ports and health notices, with what to check before you book.',
      points: [['Add the extras', 'Tips, drinks, Wi-Fi, port fees and excursions can add a lot to the fare shown.'],
        ['Ports can change', 'Weather and safety can alter a route. Most contracts let the line skip a port.'],
        ['Check your insurance', 'Care on board and medical evacuation are costly, and many health plans do not cover them.']],
      terms: [['Repositioning cruise', 'A one-way trip that moves a ship between regions, often at a lower price.'], ['Port of call', 'A stop on the route.'],
        ['Gross tonnage', 'A measure of a ship’s inside volume, not its weight.'], ['Tender', 'A small boat that takes passengers ashore.']],
      sources: [['CDC cruise ship inspections', 'Inspection scores and outbreaks.', 'https://www.cdc.gov/vessel-sanitation/'], ['Federal Maritime Commission', 'Help with refunds and disputes.', 'https://www.fmc.gov/'], ['State Department travel', 'Advice and entry rules by country.', 'https://travel.state.gov/']],
      tools: [T.savings, weather, rates]
    },
    hotels: {
      deck: 'Hotels, resorts and short-term rentals: openings, prices, rules and the companies that run them.',
      points: [['Compare the final price', 'Resort fees, cleaning fees and local taxes may appear only at checkout.'],
        ['Read the cancellation line', 'The cheapest rate is often the one you cannot change.'],
        ['Is the rental allowed?', 'Many cities limit short stays. An illegal listing can be canceled at short notice.']],
      terms: [['Occupancy rate', 'The share of rooms sold.'], ['RevPAR', 'Revenue per available room, the industry’s main yardstick.'],
        ['Franchise', 'A hotel owned by one company that uses another’s brand.'], ['Resort fee', 'A daily charge added to the room rate.']],
      sources: [S.ftc, ['State Department travel', 'Advice and entry rules by country.', 'https://travel.state.gov/'], S.sec],
      tools: [rates, T.savings, weather]
    },
    'future-tech': {
      deck: 'Robots, quantum computers, fusion, flying taxis and other ideas on their way out of the lab.',
      points: [['Demo or product?', 'A staged video proves little. Ask who can buy it, at what price and when.'],
        ['Has it been repeated?', 'A record in one lab matters more when another team gets the same result.'],
        ['What is still missing?', 'Cost, safety approval and power supply hold back more ideas than the science does.']],
      terms: [['Quantum computer', 'A machine that uses quantum effects to solve some kinds of problem.'], ['Humanoid robot', 'A robot built with a body like a person’s.'],
        ['Fusion', 'Joining light atoms to release energy, as the Sun does.'], ['Prototype', 'An early working model used for testing.']],
      sources: [['National Institute of Standards and Technology', 'Standards and research on new technology.', 'https://www.nist.gov/'], ['DARPA', 'US defense research programs.', 'https://www.darpa.mil/'], ['Department of Energy', 'Fusion, batteries and grid research.', 'https://www.energy.gov/']],
      tools: [T.screener, ['Artificial Intelligence', 'Models, chips and the companies behind them.', '/news/artificial-intelligence'], video]
    },
    'health-tech': {
      deck: 'Digital care, AI in medicine, wearables and medical records.',
      points: [['Was it tested on people like you?', 'A tool trained on one group may work less well for another.'],
        ['Cleared or only launched?', 'Some health software needs a regulator’s clearance. Wellness apps often do not.'],
        ['Where does the data go?', 'Many apps are outside medical privacy law. Read who can see and sell your information.']],
      terms: [['Telehealth', 'Care by phone or video.'], ['Wearable', 'A device worn on the body that records health data.'],
        ['HIPAA', 'The US law that protects records held by care providers and insurers.'], ['Clinical validation', 'Proof that a tool works for real patients.']],
      sources: [fda, ['HealthIT.gov', 'Records, privacy and your right to your data.', 'https://www.healthit.gov/'], ['World Health Organization', 'Global guidance on digital health.', 'https://www.who.int/']],
      tools: [fraud, ['Medical Devices', 'New equipment and safety notices.', '/news/medical-devices'], T.financials]
    },
    'after-hours': {
      deck: 'How the trading day ended, and what moved after the closing bell.',
      points: [['Fewer traders, bigger jumps', 'After 4 p.m. Eastern there are fewer orders. A price can jump on very few shares.'],
        ['Wait for the call', 'A stock may react one way to results and the other way after managers answer questions.'],
        ['The opening price may differ', 'An evening move often fades or grows by the next regular session.']],
      terms: [['Closing price', 'The official last price of the regular session.'], ['Extended hours', 'Trading before the open or after the close.'],
        ['Closing auction', 'The final matching of orders that sets the official close.'], ['Spread', 'The gap between the best buying and selling prices.']],
      sources: [['Nasdaq Trader', 'Trading halts, notices and market hours.', 'https://www.nasdaqtrader.com/'], ['New York Stock Exchange', 'Hours, holidays and market notices.', 'https://www.nyse.com/'], S.sec],
      tools: [['Closing Note', 'The day in markets, after the bell.', '/research/closing-note'], T.earnings, ['Market hours', 'Which exchanges are open, in your time zone.', '/tools/market-hours']]
    },
    'mutual-funds': {
      deck: 'Funds that pool savings: performance, fees, flows and the firms that manage them.',
      points: [['Start with the fee', 'A cost taken every year adds up. Compare the expense ratio before past returns.'],
        ['Compared with which index?', 'A fund that returned 8% did poorly if its index returned 12%.'],
        ['Closed funds disappear', 'Weak funds are often shut or merged, which makes the average of the survivors look better.']],
      terms: [['Expense ratio', 'The yearly cost of a fund as a share of the money in it.'], ['Net asset value', 'The value of one fund share, worked out after the market closes.'],
        ['Active fund', 'A fund whose managers choose investments to try to beat an index.'], ['Load', 'A sales charge paid when buying or selling some funds.']],
      sources: [investor, ['FINRA Fund Analyzer', 'Compare the cost of funds over time.', 'https://tools.finra.org/fund_analyzer/'], S.sec],
      tools: [['Compare funds', 'Put fees and returns side by side.', '/tools/fund-comparison'], ['Advisor costs', 'See what a yearly fee takes over time.', '/personal-finance/advisor-costs'], ['Investment allocation', 'Check the mix you hold.', '/personal-finance/investment-allocation']]
    },
    'product-recalls': {
      deck: 'Food, medicine, cars, toys and household goods pulled from sale, and what to do if you own one.',
      points: [['Match the exact item', 'Check the lot number, model or VIN. A recall often covers only some units of a product.'],
        ['Follow the instructions given', 'You may be told to throw it away, return it or have it repaired free. Medicine is different: ask a pharmacist before you stop.'],
        ['Confirm on the official page', 'Scammers copy recall notices. Go to the agency’s site instead of tapping a link in a message.']],
      terms: [['Class I recall', 'The most serious US food or drug recall, when there is a reasonable chance of grave harm.'], ['Lot number', 'A code that shows when and where a batch was made.'],
        ['VIN', 'The 17-character number that identifies a vehicle.'], ['Undeclared allergen', 'An ingredient that can cause a reaction and is missing from the label.']],
      sources: [['Recalls.gov', 'US recalls from six federal agencies.', 'https://www.recalls.gov/'], cpsc, ['NHTSA recall lookup', 'Check a vehicle by its VIN.', 'https://www.nhtsa.gov/recalls']],
      tools: [['Public Health', 'Outbreaks, warnings and guidance.', '/news/public-health'], following, ['Shopping & Deals', 'Prices, returns and buying advice.', '/news/shopping']]
    },
    shopping: {
      deck: 'Sales, gift ideas, prices and return rules, with ways to tell a real saving from a loud one.',
      points: [['Was it ever the higher price?', 'A “was” price may be old or never charged. A price-history tool shows the usual price.'],
        ['Know the return date', 'Holiday return windows vary, and final-sale items often cannot go back.'],
        ['Unknown store, unusual payment', 'Do not pay by bank transfer, gift card or crypto. A credit card is easier to dispute.']],
      terms: [['Price match', 'A store’s promise to meet a rival’s lower price.'], ['Restocking fee', 'A charge taken from your refund.'],
        ['Buy now, pay later', 'A short loan split into payments, with fees if you miss one.'], ['Doorbuster', 'A limited offer meant to bring people in early.']],
      sources: [S.ftc, ['Consumer Financial Protection Bureau', 'Cards, payment plans and disputes.', 'https://www.consumerfinance.gov/'], cpsc],
      tools: [spend, T.savings, fraud]
    },
    'product-reviews': {
      deck: 'Tested phones, appliances, cars and gear, and buying guides from publishers around the web.',
      points: [['Was it tested?', 'Look for how long it was used and how it was measured. A list of features is not a test.'],
        ['Who pays the reviewer?', 'Many sites earn money when you buy through a link. Honest ones say so near the top.'],
        ['Read the middle reviews', 'Three-star reviews often give the most useful detail about flaws.']],
      terms: [['Affiliate link', 'A link that pays the publisher when you buy.'], ['Review unit', 'A product lent or given by its maker for testing.'],
        ['Refurbished', 'Returned, checked and sold again, often with a shorter warranty.'], ['MSRP', 'The price a manufacturer suggests.']],
      sources: [['ENERGY STAR', 'Energy use and running costs of appliances.', 'https://www.energystar.gov/'], ['FTC on fake reviews', 'How to spot them and report them.', 'https://consumer.ftc.gov/'], cpsc],
      tools: [spend, ['Consumer Tech', 'Phones, laptops and home devices.', '/news/consumer-tech'], T.savings]
    },
    '401k-ira': {
      deck: 'Workplace plans and personal retirement accounts: limits, withdrawals, rollovers and rule changes.',
      points: [['Take the full match first', 'An employer match adds to your savings straight away. Check when it becomes yours to keep.'],
        ['Tax now or tax later?', 'A traditional account usually saves tax today. A Roth account usually saves it in retirement.'],
        ['Move money directly', 'A direct transfer between providers avoids tax being held back and a missed deadline.']],
      terms: [['Vesting', 'When employer contributions become fully yours.'], ['Rollover', 'Moving savings from one retirement account to another.'],
        ['Required minimum distribution', 'The amount you must withdraw each year from many accounts after a set age.'], ['Catch-up contribution', 'Extra saving allowed for older workers.']],
      sources: [irs, ['Employee Benefits Security Administration', 'Your rights in a workplace plan.', 'https://www.dol.gov/agencies/ebsa'], investor],
      tools: [accounts, retire, ['Compound growth', 'See regular saving build over time.', '/tools/compound']]
    },
    'social-security': {
      deck: 'Benefits, claiming ages, yearly increases and the future of Social Security and state pensions.',
      points: [['When you claim changes the amount', 'In the US you can start at 62, but the monthly payment is larger if you wait, up to age 70.'],
        ['A raise can be partly taken back', 'Medicare premiums are often deducted from the payment, so the net increase may be smaller.'],
        ['Real officials do not threaten you', 'Social Security will not demand gift cards or say you will be arrested. Hang up and call the official number.']],
      terms: [['Full retirement age', 'The age at which you receive your full benefit, based on your birth year.'], ['COLA', 'The yearly cost-of-living adjustment.'],
        ['Credits', 'Units earned by working and paying in. Most people need 40.'], ['Spousal benefit', 'A payment based on a husband’s or wife’s record.']],
      sources: [['Social Security Administration', 'Your record, estimates and claims.', 'https://www.ssa.gov/'], ['Medicare', 'Enrollment dates, premiums and coverage.', 'https://www.medicare.gov/'], ['UK State Pension', 'Forecasts and rules for the UK.', 'https://www.gov.uk/browse/working/state-pension']],
      tools: [retire, accounts, spend]
    },
    'estate-planning': {
      deck: 'Wills, trusts, inheritance and tax: how to pass on what you own and spare your family trouble.',
      points: [['The form can beat the will', 'Retirement accounts and life insurance usually go to the person named on the form. Update it after a marriage or divorce.'],
        ['Plan for illness too', 'A power of attorney and a health care directive let someone act if you cannot.'],
        ['Rules depend on where you live', 'Tax and family rights differ by state and country. Ask a qualified lawyer about your own case.']],
      terms: [['Probate', 'The court process that settles a person’s affairs after death.'], ['Trust', 'A legal arrangement in which someone holds property for others.'],
        ['Executor', 'The person who carries out a will.'], ['Beneficiary', 'Someone named to receive money or property.']],
      sources: [['IRS estate and gift taxes', 'Federal rules, forms and thresholds.', 'https://www.irs.gov/businesses/small-businesses-self-employed/estate-and-gift-taxes'], ['American Bar Association', 'Plain guides to wills and trusts.', 'https://www.americanbar.org/groups/real_property_trust_estate/resources/estate-planning/'], ['UK inheritance tax', 'Thresholds and rules for the UK.', 'https://www.gov.uk/inheritance-tax']],
      tools: [estate, T.networth, ['Insurance manager', 'Keep policies and renewal dates together.', '/personal-finance/insurance']]
    },
    sleep: {
      deck: 'Research and advice on sleep: habits, insomnia, sleep apnea and the products that promise rest.',
      points: [['A link is not a cause', 'Poor sleepers may be ill already. A study that follows people over time says more than a single survey.'],
        ['A tracker makes an estimate', 'Watches guess sleep stages from movement and pulse. Use the trend, not one night’s score.'],
        ['Know when to see a doctor', 'Ask about loud snoring with pauses in breathing, or trouble sleeping that lasts for weeks.']],
      terms: [['Insomnia', 'Regular trouble falling asleep, staying asleep or both.'], ['Sleep apnea', 'A condition in which breathing stops and starts during sleep.'],
        ['Circadian rhythm', 'The body’s clock, which runs for about 24 hours.'], ['REM sleep', 'The stage with rapid eye movements and most vivid dreams.']],
      sources: [cdc, ['National Heart, Lung, and Blood Institute', 'Sleep disorders and healthy sleep.', 'https://www.nhlbi.nih.gov/health/sleep'], nih],
      tools: [['Mental Health', 'Research, care and where to find support.', '/news/mental-health'], ['Fitness', 'Exercise news and studies.', '/news/fitness'], audio]
    },
    mindfulness: {
      deck: 'Meditation, yoga, breathing and ways to handle stress, with what the research does and does not show.',
      points: [['Compared with what?', 'Doing something calm often helps. Good studies compare a method with another activity, not with nothing.'],
        ['Small steps last longer', 'A few minutes most days is easier to keep up than one long session.'],
        ['It does not replace treatment', 'If distress lasts or gets worse, speak to a doctor or a mental health professional.']],
      terms: [['Mindfulness', 'Paying attention to the present moment without judging it.'], ['Breathwork', 'Exercises that change the pace or depth of breathing.'],
        ['Burnout', 'Exhaustion linked to long-lasting stress at work.'], ['Placebo effect', 'Feeling better because you expect to.']],
      sources: [['National Center for Complementary and Integrative Health', 'What studies say about meditation and yoga.', 'https://www.nccih.nih.gov/'], ['National Institute of Mental Health', 'Stress, anxiety and finding help.', 'https://www.nimh.nih.gov/'], nih],
      tools: [['Mental Health', 'Research, care and where to find support.', '/news/mental-health'], puzzles, audio]
    },
    relationships: {
      deck: 'Dating, marriage, friendship and family, from advice columns to new studies.',
      points: [['Advice fits one story', 'A columnist answers one letter. Your situation may differ in ways that matter.'],
        ['Talk about money early', 'Debts, savings and goals affect both people. A calm talk now is easier than a surprise later.'],
        ['Safety comes first', 'Control, threats or violence are not normal conflict. Trained advocates can help in confidence.']],
      terms: [['Attachment style', 'A pattern in how people seek closeness, used in psychology.'], ['Prenuptial agreement', 'A contract signed before marriage about money and property.'],
        ['Mediation', 'Talks led by a neutral person to settle a dispute.'], ['Romance scam', 'A fake relationship used to get money.']],
      sources: [['National Domestic Violence Hotline', 'Free, confidential support in the US.', 'https://www.thehotline.org/'], ['American Psychological Association', 'Research on couples, families and friendship.', 'https://www.apa.org/topics'], ['FTC on romance scams', 'Warning signs and how to report one.', 'https://consumer.ftc.gov/']],
      tools: [spend, T.networth, fraud]
    },
    celebrity: {
      deck: 'Actors, musicians, royals and other public figures: work, appearances and family news.',
      points: [['Who confirmed it?', 'Look for a statement from the person or their representative. “A source says” is weaker.'],
        ['Check the picture', 'AI images of famous people are common. See whether a known agency published the photo.'],
        ['Famous faces in ads', 'Scammers use fake endorsements for investments. Do not send money because of a celebrity video.']],
      terms: [['Publicist', 'Someone paid to handle a person’s press.'], ['Exclusive', 'A story or interview given to one publisher.'],
        ['Endorsement', 'Paid support for a product.'], ['Paparazzi', 'Photographers who follow famous people.']],
      sources: [['The Royal Family', 'Official statements and engagements.', 'https://www.royal.uk/'], ['Academy of Motion Picture Arts and Sciences', 'Awards, nominees and film history.', 'https://www.oscars.org/'], ['Recording Academy', 'Grammy nominees and winners.', 'https://www.grammy.com/']],
      tools: [video, ['Entertainment', 'Film, music and television news.', '/news/entertainment'], following]
    },
    television: {
      deck: 'New series, finales, reality shows and awards, plus who is watching.',
      points: [['Renewed or only hoped for?', 'A cast member’s remark is not a renewal. Wait for the network.'],
        ['Live and later viewing', 'Same-day ratings miss people who watch later. Seven-day totals can look very different.'],
        ['Watch out for spoilers', 'Headlines on finale nights often give the ending away.']],
      terms: [['Showrunner', 'The person in charge of a series, usually its lead writer.'], ['Pilot', 'A first episode made to test an idea.'],
        ['Syndication', 'Selling a program to many channels.'], ['Limited series', 'A story told in a set number of episodes.']],
      sources: [['Television Academy', 'Emmy nominees and winners.', 'https://www.televisionacademy.com/'], ['Nielsen', 'US audience measurement.', 'https://www.nielsen.com/'], ['Paley Center for Media', 'An archive of television and radio.', 'https://www.paleycenter.org/']],
      tools: [video, ['Streaming', 'Services, prices and new releases.', '/news/streaming'], ['FYNX TV', 'Watch live news and business channels.', '/video']]
    },
    'home-garden': {
      deck: 'Repairs, decorating, cleaning and growing things, with costs and safety in mind.',
      points: [['Get three quotes', 'Ask for the same work in writing and check each contractor’s license and insurance.'],
        ['Do you need a permit?', 'Electrical, gas and structural work often does. Unapproved work can cause problems when you sell.'],
        ['Match the plant to the place', 'Check your climate zone, light and soil before you follow a tip from somewhere else.']],
      terms: [['Hardiness zone', 'A map area based on winter lows that shows which plants survive.'], ['Load-bearing wall', 'A wall that holds up the structure above it.'],
        ['R-value', 'How well insulation resists heat. Higher is better.'], ['Perennial', 'A plant that lives for several years.']],
      sources: [['USDA plant hardiness map', 'Find your growing zone.', 'https://planthardiness.ars.usda.gov/'], ['EPA lead safety', 'Rules for work on older homes.', 'https://www.epa.gov/lead'], ['Energy Saver', 'Insulation, heating and lower bills.', 'https://www.energy.gov/energysaver/energy-saver']],
      tools: [T.savings, spend, weather]
    },
    outdoors: {
      deck: 'Hiking, camping, fishing, skiing and parks: places to go, conditions and rule changes.',
      points: [['Check conditions that morning', 'Trails, roads and snow change quickly. Use the park or resort page and the local forecast.'],
        ['Tell someone your plan', 'Leave your route and return time. Phones often have no signal.'],
        ['Look for permits and dates', 'Popular parks may need a booking. Fishing and hunting need a license and have set seasons.']],
      terms: [['Trailhead', 'The place where a trail starts.'], ['Backcountry', 'Areas without roads, services or patrols.'],
        ['Leave No Trace', 'Principles for reducing harm to nature.'], ['Avalanche rating', 'A scale from low to extreme for the risk on snow slopes.']],
      sources: [['National Park Service', 'Alerts, permits and maps.', 'https://www.nps.gov/'], ['Recreation.gov', 'Bookings for US federal lands.', 'https://www.recreation.gov/'], ['Avalanche.org', 'Avalanche forecasts and training.', 'https://avalanche.org/']],
      tools: [weather, T.world, T.savings]
    },
    pets: {
      deck: 'Dogs, cats and other animals at home: health, rescue stories, costs and new rules.',
      points: [['Ask a vet, not a forum', 'Some human foods and medicines are dangerous for pets. If you think yours ate one, call at once.'],
        ['Meet the animal first', 'A seller who will not show you the puppy and its mother is a warning sign.'],
        ['Plan for the full cost', 'Food, vaccines and one emergency visit can cost more than the pet did.']],
      terms: [['Microchip', 'A tiny ID tag under the skin. It works only if your contact details are up to date.'], ['Spay or neuter', 'Surgery that prevents breeding.'],
        ['No-kill shelter', 'Usually a shelter that saves about 90% or more of its animals.'], ['Pre-existing condition', 'A problem present before insurance starts, often not covered.']],
      sources: [['American Veterinary Medical Association', 'Care, safety and finding a vet.', 'https://www.avma.org/resources-tools/pet-owners'], ['ASPCA Poison Control', 'What is toxic and who to call.', 'https://www.aspca.org/pet-care/animal-poison-control'], ['FDA animal health', 'Pet food recalls and medicines.', 'https://www.fda.gov/animal-veterinary']],
      tools: [spend, T.savings, ['Product recalls', 'Pet food and other items pulled from sale.', '/news/product-recalls']]
    },
    archaeology: {
      deck: 'Finds from ancient cities, shipwrecks, tombs and fossil beds, and what they may tell us.',
      points: [['How was it dated?', 'Good reports name the method, such as radiocarbon, and give a range of years.'],
        ['Found or interpreted?', 'The object is a fact. Its meaning is a proposal that other experts may question.'],
        ['Who owns it?', 'Many countries claim everything found in their soil. Buying objects without papers can break the law.']],
      terms: [['Radiocarbon dating', 'Measuring carbon in once-living material to estimate its age.'], ['Artifact', 'An object made or changed by people.'],
        ['Stratigraphy', 'Reading layers of soil, where deeper usually means older.'], ['Provenance', 'The record of where an object was found and who has owned it.']],
      sources: [['Smithsonian National Museum of Natural History', 'Fossils, human origins and collections.', 'https://naturalhistory.si.edu/'], ['UNESCO World Heritage', 'Protected sites and those in danger.', 'https://whc.unesco.org/'], ['Archaeological Institute of America', 'Digs, lectures and field news.', 'https://www.archaeological.org/']],
      tools: [['Science', 'New research across every field.', '/news/science'], T.world, video]
    },
    history: {
      deck: 'Anniversaries, archives and new research about the past, and why it still matters.',
      points: [['Go back to the document', 'Letters, photos and records carry more weight than a later retelling.'],
        ['Whose account is missing?', 'Records were kept by those with power. Look for the people who were not asked.'],
        ['Beware neat lessons', 'Two events can look alike and have very different causes.']],
      terms: [['Primary source', 'Material from the time, such as a letter or a photograph.'], ['Archive', 'A place that keeps original records.'],
        ['Declassified', 'Released to the public after being secret.'], ['Oral history', 'Recorded memories of people who were there.']],
      sources: [['US National Archives', 'Founding documents, service records and films.', 'https://www.archives.gov/'], loc, ['UK National Archives', 'A thousand years of British records.', 'https://www.nationalarchives.gov.uk/']],
      tools: [['Market history lab', 'Look back at past market moves.', '/tools/market-history-lab'], puzzles, ['Documentaries', 'Longer films about people and places.', '/video']]
    },
    obituaries: {
      deck: 'Lives remembered: artists, leaders, scientists, athletes and others whose deaths were reported.',
      points: [['Wait for confirmation', 'False death reports spread quickly. Look for word from the family, a representative or a major news agency.'],
        ['Read more than one', 'Writers weigh a life differently. A second obituary may tell you about work the first left out.'],
        ['Protect the family', 'Thieves use details from death notices. Families can leave out birth dates and addresses.']],
      terms: [['Obituary', 'An account of a person’s life, written after death.'], ['Death notice', 'A short paid announcement, usually from the family.'],
        ['Eulogy', 'A speech in praise of someone who has died.'], ['Posthumous', 'Happening or awarded after a person’s death.']],
      sources: [['USA.gov on a death', 'Who to notify and in what order.', 'https://www.usa.gov/death-loved-one'], loc, ['Social Security after a death', 'Reporting a death and survivor benefits.', 'https://www.ssa.gov/survivor']],
      tools: [estate, ['Culture', 'Arts, ideas and the people behind them.', '/news/culture'], following]
    }
  };
};
