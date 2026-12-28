'use strict';
// Editorial coverage is distinct from the daily quote screens. Figures and dates stay in the linked tools.
module.exports = (S, T) => ({
  'ai-stocks': {
    deck: 'Follow how AI spending reaches company results, from chip orders and data centers to software subscriptions.',
    points: [
      ['Who pays whom?', 'A large equipment order is spending for one company and potential sales for another. Check the delivery schedule on both sides.'],
      ['Find the reported figure', 'Some companies report a whole division together. If AI revenue is an analyst estimate, keep it separate from the total in the filing.'],
      ['Check the cost of growth', 'Compare cash from operations with spending on equipment. Servers can require replacement long before the building does.']
    ],
    terms: [
      ['Capital expenditure', 'Cash spent on long-lived assets such as servers.'],
      ['Depreciation', 'The part of an asset’s cost charged to a particular accounting period.'],
      ['Inference', 'Running a trained model to produce an output. More requests can increase computing costs.'],
      ['Customer concentration', 'The share of sales that depends on a small number of customers.']
    ],
    sources: [S.sec, S.bea, ['NIST AI resources', 'How AI systems are evaluated and measured.', 'https://www.nist.gov/artificial-intelligence']],
    tools: [T.financials, T.earnings, T.valuation]
  },
  'magnificent-seven': {
    deck: 'Track Alphabet, Amazon, Apple, Meta, Microsoft, Nvidia and Tesla. Compare their results with the broader market.',
    points: [
      ['Count the companies', 'Some indexes include two share classes of Alphabet. Treat them as one business when measuring exposure by company.'],
      ['Compare the weights', 'A market value weighted index gives more influence to larger companies. An equal investment in each company starts with a different mix.'],
      ['Look past the group', 'Check which firms contributed most to a move. Then look at how many other stocks rose or fell in the same session.']
    ],
    terms: [
      ['Market capitalization', 'The value of a company’s outstanding shares at the quoted price.'],
      ['Weight', 'A holding’s value divided by the combined value of the portfolio.'],
      ['Contribution', 'For a single period, the starting weight multiplied by the holding’s return.'],
      ['Breadth', 'How widely a market move is shared across individual securities.']
    ],
    sources: [S.sec, ['Nasdaq indexes', 'Index members, methodology and notices.', 'https://indexes.nasdaqomx.com/'],
      ['S&P Dow Jones Indices', 'Weighting methods and index factsheets.', 'https://www.spglobal.com/spdji/en/']],
    tools: [T.rankings, ['Market breadth', 'Compare the leaders with the rest of the market.', '/markets/breadth'], T.earnings]
  },
  software: {
    deck: 'Follow software companies, product releases, pricing and subscriptions across consumer and business applications.',
    points: [
      ['Who gets the update?', 'Read the release notes for supported versions and dates. A preview can be limited to just a few customers.'],
      ['Check the billing unit', 'A product can charge by seat, by usage or both. Compare the total cost for the same workload and contract length.'],
      ['Trace renewals to cash', 'An annual payment can reach the bank before the company records all of the revenue. Compare billings and revenue over several periods.']
    ],
    terms: [
      ['Seat', 'A license for one user.'],
      ['SaaS', 'Software delivered as an online service.'],
      ['Recurring revenue', 'Sales expected to repeat under ongoing agreements. Check how the company defines the measure.'],
      ['Churn', 'The customers or revenue lost in a period relative to the starting base.']
    ],
    sources: [S.sec, S.ftc, S.cisa],
    tools: [T.industry, T.financials, T.filings]
  }
});
