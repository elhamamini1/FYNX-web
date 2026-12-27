'use strict';
const fs=require('node:fs');
const path=require('node:path');
const guides=require('../content/tool-guides.cjs');
const {esc}=require('./intelligence/render.cjs');
// Practical checks complement the existing guides and use the tool's own units.
const checks = {
  widgets:['After embedding, try the same example at a narrow screen width. Check that the result and the link to the full calculator stay reachable with a keyboard.','portfolio-weights'],
  'basic-calculator':['Percentage changes use a new base each time. A 20% fall from 100 leaves 80. Recovering 20 units takes 25% of 80.','inflation-cash'],
  margin:['Subtract used margin only once. At 20×, a $500 collateral requirement represents $10,000 of exposure. A 1% price change on that exposure is $100 before conversion and fees.','oil-fx'],
  'position-size':['Round down to your broker’s lot increment. If the budget supports 0.037 lots and the step is 0.01, 0.04 would exceed the budget. Check commission separately.','oil-fx'],
  pip:['For 10,000 units and a 0.0001 pip, each pip is one unit of the quote currency. Do the currency conversion before comparing that amount with your account balance. A fifth decimal can represent a tenth of a pip.','oil-fx'],
  'risk-reward':['Calculate both outcomes after costs. A $6 target and $2 loss with $0.50 in round-trip costs become $5.50 and $2.50. The ratio falls from 3 to 2.2. It does not estimate a win rate.','portfolio-weights'],
  'atr-stop':['Keep ATR and the entry price in the same units. A 3-unit stop on 20 shares implies $60 of planned price risk. A fill one unit beyond the stop raises that to $80.','portfolio-weights'],
  breakeven:['For a long position, add total costs divided by pip value to the entry in pips. If a broker quotes commission per side, count both sides. Avoid charging the same spread twice.','oil-fx'],
  compound:['For annual decimal rate r and n compounds a year, the monthly growth factor is (1 + r/n)^(n/12). For end-of-month deposits, multiply the prior balance by that factor, then add the deposit. Separate deposits from earned growth.','inflation-cash'],
  correlation:['Divide the sum of paired deviations multiplied together by the square root of the product of their two sums of squared deviations. A constant series makes that denominator zero. A missing day should not shift all the later pairs.','portfolio-weights'],
  crypto:['This calculator adds the buy fee on top of your investment. Some exchanges take it out of the order instead. Then a 0.1% fee leaves $2,997 of a $3,000 order to buy coins, and the $30,000 to $31,000 trade nets $93.80 rather than $93.90. Funding and liquidation require different models.','portfolio-weights'],
  currency:['Check the units by converting back. If $275 buys €250, the return leg divides by 1.10. A different bid, a fixed charge or rounding can change the round trip.','oil-fx'],
  fibonacci:['Anchor the direction before interpreting the result. A 61.8% pullback from 120 toward 100 removes 12.36. Measuring from the opposite end instead gives 112.36.','portfolio-weights'],
  pivot:['Check the closing timestamp. Two venues can produce different pivots for one date. Under the standard formula, first resistance is twice the pivot minus the low and first support is twice the pivot minus the high.','rates-curve'],
  options:['At a stock price of 102, the 100-strike call has 2 of intrinsic value. A premium of 3 leaves a loss of 1 per unit at expiration. In the money can still mean a net loss.','earnings-cash'],
  'debt-payoff':['For a nominal APR expressed as a decimal, multiply the balance by (1 + APR/12), then subtract the payment. If the result does not fall, check the payment against that month’s interest. The final installment can be smaller.','inflation-cash'],
  'profit-loss':['Compare capital required with cash available. The example uses $2,500 of buying power to model $100 at risk. A gap through the stop can produce a larger loss.','earnings-cash'],
  stock:['A $75 budget buys 50 units of $1.50 price risk. Buying 50 shares at $40 still takes $2,000. Check this separate cash constraint before interpreting the share count.','earnings-cash'],
  forex:['Multiply pip value per lot by lots and stop distance in pips. For $10 per pip per lot, 0.1 lots and 30 pips, the loss is $30 before costs. Omitting the lot fraction overstates it tenfold.','oil-fx'],
  'liquidation-guard':['The simplified long threshold is entry × (1 − 1/leverage + maintenance fraction). Reverse both signs for a short. At 10× and 0.5% maintenance, a 100 long entry gives 90.50. A venue may use a mark price or tiered collateral.','portfolio-weights']
};
const labels={'inflation-cash':'Inflation and household cash flow','oil-fx':'Exchange rates and import costs','portfolio-weights':'Portfolio risk and weights','earnings-cash':'Earnings and cash flow','rates-curve':'Rate changes and bond prices'};
function build(root){
  for (const [slug,[check,lesson]] of Object.entries(checks)) {
    const file=path.join(root,'tools',slug+'.html');
    const [title,formula,example,how,limits,related]=guides[slug];
    const links=related.slice(0,2).map(name=>`<a href="/tools/${name}">${esc(guides[name][0])}</a>`);
    const guide=`<!-- tool-guide:start --><section class="tool-explainer" aria-labelledby="tool-guide-title">
      <div class="discovery-kicker">HOW TO USE THIS TOOL</div><h2 id="tool-guide-title">${esc(title)}</h2>
      <div class="tool-explainer-grid"><div><h3>Start with your inputs</h3><p>${esc(how)}</p><h3>The calculation or concept</h3><p>${esc(formula)}</p></div>
      <div class="tool-example"><h3>Worked example</h3><p>${esc(example)}</p><small>Hypothetical example, not a current quote.</small></div></div>
      <h3>Check your result</h3><p>${esc(check)}</p><details><summary>Assumptions and limitations</summary><p>${esc(limits)}</p></details>
      <p><a href="/learn#${lesson}">${labels[lesson]}</a> · ${links.join(' · ')}</p>
    </section><!-- tool-guide:end -->`;
    let html=fs.readFileSync(file,'utf8');
    const marker=/<!-- tool-guide:start -->[\s\S]*?<!-- tool-guide:end -->/;
    if (marker.test(html)) html=html.replace(marker,()=>guide);
    else if(['profit-loss','widgets'].includes(slug) && html.includes('</main>')) html=html.replace('</main>',()=>guide+'\n</main>');
    else throw Error('Missing calculator guide for '+slug);
    if(!html.includes('/assets/discovery.css')) html=html.replace('</head>','<link rel="stylesheet" href="/assets/discovery.css"></head>');
    fs.writeFileSync(file,html);
  }
}
module.exports={checks,build};
