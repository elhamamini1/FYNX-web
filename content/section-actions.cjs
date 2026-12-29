'use strict';
// Place practical links next to the coverage that explains them. These are static links, never fabricated feeds.
const local = (label, url) => '<a href="' + url + '">' + label + '</a>';
const outside = (label, url) => '<a href="' + url + '" target="_blank" rel="noopener noreferrer">' + label + ' ↗</a>';
const links = (...items) => '<div class="world-resources">' + items.join('') + '</div>';
const drawer = (id, title, body) => '<details class="world-tools section-action" id="' + id + '"><summary>' + title + '</summary>' + body + '</details>';
const faq = (q, a, label, href) => '<details><summary>' + q + '</summary><p>' + a + ' ' + local(label,href) + '</p></details>';
module.exports = {
  billionaires: links(local('Billionaire rankings and business profiles','/billionaires/'),local('Company rankings','/lists')),
  'business-schools': links(local('Compare business degrees, earnings and borrowing','/learn/business-schools'),local('Finance courses','/learn/paths')),
  'startup-hubs': drawer('europe','European startup hubs',
    '<div class="world-briefs"><section><h2 class="dm-h">Find a local program</h2><p>Look up a European Digital Innovation Hub by region and technical focus. Ask which facilities you can test, how long you can use them and what co-funding you need.</p>' +
    outside('European hub directory','https://european-digital-innovation-hubs.ec.europa.eu/edih-catalogue') +
    '</section><section><h2 class="dm-h">Compare funding terms</h2><p>Check eligibility, milestones, the funding mix and any ownership terms. Use an actual offer to model dilution and operating runway.</p>' +
    links(outside('EIC Accelerator','https://eic.ec.europa.eu/eic-funding-opportunities/eic-accelerator_en'),outside('STEP Scale Up','https://eic.ec.europa.eu/eic-funding-opportunities/step-scale_en'),
      local('Startup cap table','/corporate-finance/startup-funding'),local('Business budget','/corporate-finance/business-budget'))+'</section></div>'),
  'ai-stocks': links(local('Screen AI stocks','/screener?theme=ai'),local('AI news','/news/artificial-intelligence'),local('Compare earnings','/earnings')),
  'magnificent-seven': links(local('Compare all seven stocks','/markets/stock-lists?list=seven'),local('Market breadth','/markets/breadth')),
  software: links(local('Screen software companies','/screener?theme=software'),local('Enterprise technology','/news/enterprise-tech')),
  'press-releases': drawer('newswires','Newswires and agency sources',
    '<p>Check a report with the agency that published it. These links open the agencies’ sites. Some require a subscription. The company announcements below come from the FYNX press release index.</p>' +
    links(outside('AFP News','https://www.afp.com/en/our-offer/afp-news'),outside('Associated Press','https://apnews.com/'),outside('Reuters','https://www.reuters.com/')) +
    '<p class="world-note">For the issuer’s own statements, compare the announcement with the document filed with the regulator.</p>' +
    links(local('Search SEC filings','/markets/filings'),outside('Business Wire','https://www.businesswire.com/'),outside('PR Newswire','https://www.prnewswire.com/'))),
  'financial-advisors': drawer('advisor-careers','Careers in financial advice',
    '<div class="world-briefs"><section><h2 class="dm-h">Explore the work</h2><p>Compare a job that focuses on preparing plans with one that involves selling products. Ask how the firm pays trainees, who supervises client meetings and how it measures progress.</p>' +
    outside('US career outlook and training','https://www.bls.gov/ooh/business-and-financial/personal-financial-advisors.htm') +
    '</section><section><h2 class="dm-h">Check a prospective firm</h2><p>Find the firm’s legal name and review its services, fees and disciplinary record. Check the registration requirements for the specific job and jurisdiction.</p>' +
    outside('SEC adviser search','https://adviserinfo.sec.gov/') + outside('FINRA BrokerCheck','https://brokercheck.finra.org/') +
    '</section><section><h2 class="dm-h">Practice a client conversation</h2><p>Compare a flat charge with an annual percentage fee. Explain which costs change with the account balance, then ask what services each fee covers.</p>' +
    local('Compare advice costs','/personal-finance/advisor-costs') + local('Practice reading accounts','/learn/paths#statements') + '</section></div>'),
  'personal-finance': drawer('money-questions','Money questions',
    faq('We earn different amounts. How can we split rent?', 'Compare an equal split with a split based on take-home pay. For the second, divide each income by combined income and multiply by rent. Check what each person has left for other bills.', 'Try a monthly budget','/personal-finance/budgeting') +
    faq('What would helping family cost me?', 'Work out how long you could cover your own bills if the money never came back. Agree whether the transfer is a gift or a loan before making it.', 'Check savings goals','/personal-finance/savings-goals') +
    faq('Would refinancing actually save us money?', 'Compare interest and fees through the date you expect to move. A smaller payment can come from extending the loan. Include the balance you would still owe on that date.', 'Compare mortgage scenarios','/news/real-estate#calculators') +
    faq('How do we compare two insurance quotes?', 'Start with the same limits and exclusions. Compare premiums over the same term, then check what you would pay after a claim under each deductible.', 'Compare quotes','/personal-finance/insurance#compare') +
    faq('How can I check a financial professional?', 'Look up the person and the firm in the official registries. Ask for the full fee schedule, conflicts and services in writing.', 'Check an adviser','/news/financial-advisors') +
    '<p class="world-note">These are general examples. For US consumer resources see ' + outside('Ask CFPB','https://www.consumerfinance.gov/ask-cfpb/') + '.</p>'),
  residential: drawer('listings','Find and compare US home listings',
    '<p>Open current listings on the provider’s site. Bring two asking prices back here to compare the cost per square foot.</p>' +
    '<form class="world-form" id="listing-search" action="https://www.realtor.com/" target="_blank" rel="noopener noreferrer"><label>US ZIP code<input id="listing-zip" inputmode="numeric" pattern="[0-9]{5}" required maxlength="5" title="Enter five digits" autocomplete="off"></label><button type="submit">Search Realtor.com ↗</button>' +
    outside('US government listings','https://www.usa.gov/real-estate-sales/') + '</form>' +
    '<form id="listing-compare" autocomplete="off">' + ['A','B'].map(x => '<div class="world-form"><label>Home ' + x + ' · price ($)<input type="number" min="0.01" step="0.01" id="price' + x + '" required></label><label>Living area (sq ft)<input type="number" min="1" step="any" id="area' + x + '" required aria-label="Home ' + x + ' living area in square feet"></label></div>').join('') +
    '<button type="submit" disabled>Compare asking prices</button><output aria-live="polite"></output></form>' +
    '<p class="world-note">Compare similar properties. Condition, taxes, repairs and fees can change the total. Only the ZIP code goes to Realtor.com when you search. Your comparison stays on this page.</p>' +
    links(local('Mortgage calculator','/news/real-estate#calc-mortgage'), outside('Mortgage shopping guide','https://www.consumerfinance.gov/consumer-tools/mortgages/shopping-for-a-mortgage/')))
};
