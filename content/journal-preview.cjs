'use strict';
// Build public examples from fictional, fixed inputs. No account calls or
// user-entered journal data are needed on these pages.
const samples = [
  {name:'All six trades', trades:[80,-40,60,-90,40,-20], note:'The last three trades lost $70 together. A positive average can hide a decline from the peak.'},
  {name:'First three trades',trades:[80,-40,60],note:'The first three trades made $100. Ending the review here would omit the largest loss.'}
];
const usd = value => value.toLocaleString('en-US',{style:'currency',currency:'USD'});
function report({name,trades,note},index){
  let running=0,peak=0,loss=0,gains=0,drawdown=0;
  for(const amount of trades){
    running+=amount;
    peak=Math.max(peak,running);
    drawdown=Math.max(drawdown,peak-running);
    if(amount>0)gains+=amount;else loss-=amount;
  }
  const metrics=[['Net result',usd(running)],['Expectancy',usd(running/trades.length)],['Profit factor',loss?(gains/loss).toFixed(2):'Undefined'],['Max. drawdown',usd(drawdown)]];
  return `<details ${index?'':'open'}><summary>${name}</summary>
    <p>Net results in order (USD) · ${trades.map(n=>(n>0?'+':'−')+'$'+Math.abs(n)).join('  /  ')}</p>
    <dl>${metrics.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('')}</dl>
    <p>Expectancy is ${usd(running)} divided by ${trades.length} trades. Profit factor divides ${usd(gains)} in gains by ${usd(loss)} in losses. Drawdown measures the largest drop from a running peak.</p><p>${note}</p>
  </details>`;
}
const preview=`<!-- sample-report:start -->
<section id="sample-report" class="tool-explainer" aria-labelledby="sample-title">
  <style>
    #sample-report{scroll-margin-top:6rem;margin-block:1.5rem;line-height:1.55;overflow-wrap:anywhere}
    #sample-report summary{min-height:44px;padding-block:.7rem;cursor:pointer;font-weight:700}
    #sample-report details{border-block-start:1px solid var(--line,#88979875);margin-block:.8rem}
    #sample-report dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:1px;margin-block:1rem}
    #sample-report dl div{padding:1rem;background:rgba(76,151,131,.12)}
    #sample-report dd{margin:0;font-weight:700;font-size:1.5rem;font-variant-numeric:tabular-nums}
    #sample-report p{margin-block:.65rem;max-width:75ch}
    #sample-report a{text-decoration:underline;text-underline-offset:.2rem;color:inherit}
  </style>
  <span class="discovery-kicker">FREE PREVIEW · FICTIONAL DATA</span>
  <h2 id="sample-title">Journal and process report</h2>
  <p>Compare the same journal at two points in time. These invented trades illustrate the calculation. They are not customer results.</p>
  ${samples.map(report).join('')}
  <h3>Process review · Trade 4</h3>
  <p><strong>3 of 5 checks complete · 60%</strong></p>
  <p>The sample trader recorded an entry plan, a loss budget and the event calendar. The journal shows a $90 loss. Two checks remain open.</p>
  <ol><li>Compare the actual exit with the planned stop. Was the order filled at a different price?</li><li>Record the outcome and one rule to check before the next trade.</li></ol>
  <p>The score measures checklist completion. The loss alone cannot tell us whether the trader followed the plan.</p>
  <p><a href="/tools/trading-journal#worked-example">Try a sample entry</a> · <a href="/pro#plans">Compare plans for your own records</a></p>
  <details><summary>Share a Journal story for review</summary><p>Tell us which habit changed and how you measured it. Leave out balances, broker details and other personal information. We’ll ask for permission before publishing an example.</p><a href="mailto:fynxteam5@gmail.com?subject=Journal%20story%20for%20review">Email a story to FYNX</a></details>
</section>
<!-- sample-report:end -->`;
function addPreview(html,file){
  if(!['tools/journal-analytics.html','tools/trading-process-review.html'].includes(file))return html;
  html=html.replace(/<!-- sample-report:start -->[\s\S]*?<!-- sample-report:end -->/,'');
  const start='<article class="tool-profile-article">';
  if(!html.includes(start))throw Error('Missing guide article in '+file);
  if(!html.includes('href="#sample-report"'))html=html.replace('<div class="tool-profile-actions">','$&<a class="discovery-textlink" href="#sample-report">View free sample report ↓</a>');
  return html.replace(start,()=>start+preview);
}
module.exports={addPreview};
