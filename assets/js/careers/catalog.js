import technology from './technology.js?v=20261228-1';
import finance from './finance.js?v=20261228-1';
import business from './business.js?v=20261228-1';
import creative from './creative.js?v=20261228-1';

const featured = [
  'Quant Trader', 'AI Engineer', 'Startup Founder', 'Cybersecurity Analyst',
  'Data Scientist', 'Investment Banker', 'Product Designer', 'Software Engineer',
  'Film Director', 'Robotics Engineer', 'Product Manager', '3D Artist',
  'Machine Learning Engineer', 'Risk Analyst', 'Operations Manager', 'Frontend Developer'
];
const colors = [
  '#a83221', '#173f78', '#ac5015', '#164f40', '#59416f', '#1b5770', '#874055', '#232b36',
  '#89500f', '#782b2a', '#354e87', '#245e60', '#694436', '#733453', '#9f3c1b', '#264332'
];
const reading = {
  'Quant Trader': ['How markets work', 'learn/lessons/stocks/a-beginners-guide-to-stock-market-structure'],
  'Investment Banker': ['Mergers and buyouts', 'corporate-finance/mergers-and-lbo'],
  'Financial Analyst': ['Working capital', 'corporate-finance/working-capital'],
  'Economist': ['Building a macro dashboard', 'learn/lessons/economy/macro-dashboard-for-traders'],
  'Accountant': ['Building a business budget', 'corporate-finance/business-budget'],
  'Risk Analyst': ['Risk and governance', 'corporate-finance/risk-and-governance'],
  'Portfolio Manager': ['How ETFs work', 'learn/lessons/funds/etf-basics-for-new-traders'],
  'Startup Founder': ['Startup funding', 'corporate-finance/startup-funding'],
  'Venture Capital Analyst': ['Company valuation', 'corporate-finance/company-valuation'],
  'Business Analyst': ['Investment appraisal', 'corporate-finance/investment-appraisal']
};
export const categories = ['All careers', 'Technology', 'Finance', 'Business', 'Creative'];
const rank = book => featured.includes(book.title) ? featured.indexOf(book.title) : featured.length;
const normalize = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const catalog = [...technology, ...finance, ...business, ...creative].sort((a,b) => rank(a) - rank(b))
  .map((book, i) => ({
    ...book, slug: normalize(book.title).replaceAll(' ', '-'), number: i + 1,
    color: colors[i % colors.length], reading: reading[book.title],
    keywords: normalize([book.title, book.category, book.goal, book.resource[0], book.reference[0],
      ...book.months.flatMap(month => month.slice(0,2))].join(' '))
  }));

export const pad = n => String(n).padStart(2,'0');
export const count = (book, records) => book.months.filter((_,i) => records[book.slug]?.['m'+i] === true).length;
export const next = (book, records) => book.months.findIndex((_,i) => records[book.slug]?.['m'+i] !== true);
export function matches({category, saved, query, sort}, records) {
  const term = normalize(query), words = term.split(' ');
  const exact = catalog.find(book => normalize(book.title) === term);
  const list = catalog.filter(b => (!category || b.category === categories[category]) &&
    (!saved || records[b.slug]?.saved === true) && (exact ? b === exact : words.every(word =>
      word.length === 2 ? b.keywords.split(' ').some(token=>token.startsWith(word)) : b.keywords.includes(word))));
  if (sort === 'az') list.sort((a,b) => a.title.localeCompare(b.title, 'en'));
  if (sort === 'progress') list.sort((a,b) => count(b,records) - count(a,records));
  return list;
}

const challenges = {
  Technology: [
    'Define a surprising but valid input. Predict the outcome before testing it, then reconcile any difference.',
    'Remove a dependency in a local copy. Document the failure mode and a safe recovery path.',
    'Compare two implementations against the same test. Measure a trade-off beyond speed.',
    'Hand the work to a fresh reviewer with only your instructions. Turn their first point of confusion into a repeatable check.'
  ],
  Finance: [
    'Reproduce a key figure or relationship independently. Document units, assumptions and where rounding changes the result.',
    'Change one hypothetical assumption at a time. Identify which change has the largest effect and explain why.',
    'Design a counterexample to your main inference. Show which conclusion survives and which needs a narrower claim.',
    'Write a skeptical review from a different stakeholder’s perspective. Name a missing piece of evidence that could reverse your conclusion.'
  ],
  Business: [
    'Write the strongest competing explanation for the problem. Identify a cheap, ethical way to tell the explanations apart.',
    'Cut the available time or budget in half. Defend what you would keep and what you would drop.',
    'Find a way the headline metric could improve while the actual outcome gets worse. Add a second measure to catch it.',
    'Draft a short pre-mortem. Identify a leading warning sign, the owner of the response and a threshold for changing direction.'
  ],
  Creative: [
    'Try a contrasting interpretation of the same brief. Describe how one deliberate choice changes what an audience notices.',
    'Make a second version under a strict material, time or format constraint. Compare its strengths with the original.',
    'Review the work from the perspective of someone with a different access need. Test one improvement and preserve both versions.',
    'Prepare a handoff for another creator. Record one decision they could reinterpret, then revise your directions to protect the intent.'
  ]
};
export function challenge(book,i) {
  return challenges[book.category][Math.floor(i/3)] + ' Attach your evidence to “' + book.months[i][4] + '”.';
}

export function prompt(book, i, honors) {
  const [title,study,task,test,artifact] = book.months[i];
  return [
    `Coach me on my FYNX Learn project for ${book.title}, month ${i+1} of 12. Topic: ${title}.`,
    `Year goal: ${book.goal}`, `Focus: ${study}. Reading: ${book.resource.join(' — ')}`,
    `Assignment: ${task}`, `Deliverable: ${artifact}. Acceptance test: ${test}`,
    'Start with one question to gauge my understanding and wait for my answer. Then teach with a small worked example distinct from my project and help me plan four weeks of practice. Let me do the work.',
    honors
      ? 'Honors review: evaluate this additional assignment. ' + challenge(book,i) + ' Score evidence, execution and judgment separately from 0 to 4. Identify a specific revision for each gap and withhold a pass until every criterion has evidence.'
      : 'When I show my work, check it against the acceptance test. Point out one strength, one gap and a concrete next revision.',
    'Never invent results or sources. Ask for anonymized examples only. Use fictional scenarios for financial exercises and keep security exercises defensive.'
  ].join('\n');
}

export function workbook(book, records) {
  const lines = [`# FYNX Learn · ${book.title}`, book.goal, book.resource.join(' — '), book.access,
    book.reference.join(' — '), 'Self-study record. Progress is self-reported.'];
  for (const [i,[title,study,project,test,artifact]] of book.months.entries()) {
    lines.push(`## Month ${i+1} · ${title}`, study, project, `- [${records[book.slug]?.['m'+i] === true ? 'x' : ' '}] ${test}`,
      `Deliverable: ${artifact}`, 'Evidence / link:', 'What I would change:');
  }
  return lines.join('\n\n');
}
