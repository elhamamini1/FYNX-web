'use strict';
const {esc,icon} = require('./layout.cjs');

const kits = [
  {
    title:'Planning and client conversations',
    brief:'Work in pairs with a fictional household. One person prepares the cash flow, the other explains a trade-off in ordinary language. Switch roles and compare the questions each person missed.',
    files:[
      ['financial-planning','Financial planning worksheet'],
      ['client-discussion','Client discussion guide']
    ],
    route:'/personal-finance/advisor-costs', action:'Compare fee structures'
  },
  {
    title:'Portfolio oversight',
    brief:'Set the objective and cash needs before choosing a benchmark. Review an existing case against its original policy, then explain any drift in percentage points. Record one reason the figures might be misleading.',
    files:[
      ['investment-policy-statement','Investment policy statement'],
      ['portfolio-review','Portfolio review checklist']
    ],
    route:'/learn/paths#philosophies', action:'Study portfolio decisions'
  },
  {
    title:'Issuer research and transactions',
    brief:'Choose two public reporting periods. Reconcile earnings to cash, identify an assumption that could change the value of the business and assign each open question to a reviewer.',
    files:[
      ['financial-analysis','Financial analysis workpaper'],
      ['due-diligence','Due diligence checklist']
    ],
    route:'/markets/filings',action:'Find company filings'
  }
];

function professional() {
  const content = `<article class="wrap reading prose">
    <small>Professional resources · Practice materials</small>
    <h1>Finance workpapers</h1>
    <p class="definition">Prepare a client meeting, review a portfolio or test the assumptions behind a deal.</p>
    <p class="scope">Use fictional cases or public records. These exercises do not provide regulated advice or confer qualifications. Downloads stay on your device. Do not enter confidential information.</p>
    <nav class="topics" aria-label="Workpaper sections">
      <a href="#planning">Planning</a><a href="#portfolio">Portfolio</a><a href="#research">Research</a>
      <a href="#valuation">Valuation</a><a href="#careers">Careers</a>
    </nav>
    ${kits.map(({title,brief,files,route,action},i)=>`
      <section id="${['planning','portfolio','research'][i]}">
        <h2>${esc(title)}</h2><p>${esc(brief)}</p>
        <div class="tools">${files.map(([slug,label])=>`
          <a download="fynx-${slug}.txt" href="/assets/docs/wiki/${slug}.txt">${esc(label)} <span>↓ TXT</span></a>`).join('')}
        </div>
        <a class="contrast" href="${route}">${esc(action)} ${icon('arrow')}</a>
      </section>`).join('')}
    <section id="valuation">
      <h2>Business valuation workbook</h2>
      <p>Use the editable FYNX modeling workbook to change a financing assumption and trace its effect on project value. The figures are fictional. Compare your result with the <a href="/corporate-finance/company-valuation">company valuation tool</a> and explain any difference in the cash flows or timing.</p>
      <div id="wiki-workbook" hidden>
        <button class="button" type="button">Download workbook ↓ XLSX</button>
        <p class="scope" role="status"></p>
      </div>
      <p class="scope">Excel export uses JavaScript. The <a href="/learn/paths#modeling">modeling academy</a> contains the same workbook and step-by-step exercises.</p>
      <script src="/assets/js/wiki-professional.js?v=20261231-1" defer></script>
    </section>
    <section id="careers">
      <h2>Prepare for a finance interview</h2>
      <p>Choose a role and give a two-minute answer. Name the evidence you used, distinguish an assumption from a reported fact and describe how you would check your conclusion.</p>
      <ul>
        <li><strong>Investment analyst.</strong> Revenue grew and operating cash flow fell. Which two filing notes would you read first, and why?</li>
        <li><strong>Portfolio manager.</strong> Your portfolio trailed its benchmark. How would you separate the effects of allocation, holdings and fees?</li>
        <li><strong>Financial advisor.</strong> A client expects a large bill next month. What would you ask before discussing longer-term goals?</li>
        <li><strong>Corporate finance associate.</strong> A project clears its hurdle rate by a narrow margin. Which assumption would you stress first?</li>
      </ul>
      <h2>Qualifications and oversight</h2>
      <p>For exam preparation, use the current <a href="https://www.finra.org/registration-exams-ce/qualification-exams/securities-industry-essentials-exam" rel="noreferrer">FINRA SIE outline</a> or the <a href="https://www.cfainstitute.org/programs/cfa-program" rel="noreferrer">CFA Institute program guide</a>. Pick a learning objective, write a practice question and explain why each alternative fails. Repeat the exercise without notes a week later.</p>
      <p>For a U.S. research exercise, compare the scope of <a href="https://adviserinfo.sec.gov/" rel="noreferrer">SEC adviser disclosures</a> and <a href="https://brokercheck.finra.org/" rel="noreferrer">FINRA BrokerCheck</a>. Record the date, jurisdiction and entity you searched. Check local requirements with the <a href="/financial-system">relevant regulator</a> before relying on a credential.</p>
      <p class="scope">FYNX learning certificates document course completion only. These materials are independent of the examining bodies.</p>
    </section>
    <a class="correction" href="/wiki/suggest?article=professional">Suggest a correction ${icon('arrow')}</a>
  </article>`;
  return {
    route:'/wiki/professional', resource:true,
    title:'Finance workpapers for advisors and analysts',
    description:'Download planning worksheets, a client discussion guide, investment policy and due diligence checklists, and the FYNX valuation practice workbook.',
    content
  };
}
module.exports={professional};
