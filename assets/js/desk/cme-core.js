/* CME non-professional data user check, for the definition that applies from March 1, 2027.
 * Any one failed condition means CME treats the person as a professional; "not sure" is never counted as a pass. */
(function (root, factory) { const api = factory(); if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxCme = api; })(typeof globalThis === 'undefined' ? this : globalThis, function () {
  'use strict';
  const QUESTIONS = [
    {id: 'person', ask: 'Is the data subscription in your own name, as a person?', help: 'A company, LLC, partnership or institutional trust does not count, even one you own yourself.', pass: 'yes', fail: 'The subscriber must be an individual person, not a legal entity.'},
    {id: 'capital', ask: 'Do you trade only your own money?', help: 'Answer no if any capital belongs to a firm, a client, a friend or an investor.', pass: 'yes', fail: 'Trading capital must come only from you.'},
    {id: 'share', ask: 'Do you share trading profits with anyone, or have a deal to?', help: 'A funded account that pays you a profit split is a profit-sharing arrangement.', pass: 'no', fail: 'There can be no arrangement to share profits.'},
    {id: 'paid', ask: 'Does anyone pay you to trade?', help: 'Salary, commission, performance fees or any other reward for trading.', pass: 'no', fail: 'You cannot be paid for trading.'},
    {id: 'fees', ask: 'Do you pay the data fee yourself?', help: 'Answer no if a firm pays it or includes it in an account you were given.', pass: 'yes', fail: 'The data fee must come only from you.'},
    {id: 'business', ask: 'Do you use the data for any business purpose?', help: 'Running a signal service, teaching for money, or building a product, for example.', pass: 'no', fail: 'The data must be for private, personal, non-commercial use.'},
    {id: 'job', ask: 'Does the data inform decisions in your job at a financial firm?', help: 'People who work as traders, risk managers or analysts are screened. Personal use must be fully separate from work.', pass: 'no', fail: 'Personal use must be entirely separate from a job in finance.'}];
  function evaluate(answers) {
    const missing = QUESTIONS.filter(q => !['yes', 'no', 'unsure'].includes(answers[q.id])); if (missing.length) return {status: 'incomplete', missing: missing.map(q => q.id)};
    const failed = QUESTIONS.filter(q => answers[q.id] !== 'unsure' && answers[q.id] !== q.pass), unsure = QUESTIONS.filter(q => answers[q.id] === 'unsure');
    return {status: failed.length ? 'professional' : unsure.length ? 'unclear' : 'nonprofessional', failed, unsure};
  }
  return {QUESTIONS, evaluate};
});
