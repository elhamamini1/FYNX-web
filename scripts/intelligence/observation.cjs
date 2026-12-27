'use strict';
const {esc,when} = require('./render.cjs');
const {scenario} = require('../../assets/js/observation-range.js');
const signed = n => (n>0?'+':'')+n;
function chart(s, report, i) {
  const bp=s.unit==='bp', unit=bp?' bp':'%';
  const observed=scenario(s.price,s.low.value,s.high.value,bp,0);
  if (!observed) return '';
  const delta=Date.parse(s.asOf)-Date.parse(report.publishedAt);
  const minutes=Math.round(Math.abs(delta)/60000);
  const span=minutes>=60 ? Math.floor(minutes/60)+'h '+minutes%60+'m' : minutes+' min';
  const timing=minutes ? `${span} ${delta<0?'before':'after'} the report from ${esc(report.publisher)}` : 'within a minute of the report';
  const split=s.day*s.m1<0;
  const comparison=split ? 'The session moved against the longer trend.' :
    s.day*s.m1>0 ? 'The two changes point in the same direction.' : 'At least one change rounds to zero.';
  const id='shock-'+i;
  return `<details data-range-price="${s.price}" data-low="${s.low.value}" data-high="${s.high.value}" data-unit="${s.unit}"${i?'':' open'}>
    <summary>${esc(s.name)} · ${esc(s.priceText)} · ${esc(s.dayText)} on the session</summary>
    <p class="fx-fine">${esc(s.source)} · <time datetime="${esc(s.asOf)}">${esc(when(s.asOf))}</time> · ${timing}.</p>
    ${s.matchReason?`<p class="fx-fine">Why this instrument · ${esc(s.matchReason)}</p>`:''}
    <p>${signed(s.day)}${unit} for the session and ${signed(s.m1)}${unit} over 21 trading intervals. ${comparison} ${delta<0?'This quote predates the report and cannot show its effect.':'The session includes other news and cannot isolate the effect of this report.'}</p>
    <div class="range-labels"><span>Low · ${esc(s.low.text)}<br>${s.low.date}</span><span>High · ${esc(s.high.text)}<br>${s.high.date}</span></div>
    <div class="range-track" aria-hidden="true"><i style="left:${observed.rank.toFixed(3)}%"></i><i data-scenario hidden></i></div>
    <p>${observed.rank.toFixed(1)}% of the way from the recorded low to the high. The dot marks the observation.</p>
    <fieldset hidden><legend>Test a hypothetical move</legend>
      <label for="${id}">${bp?'Yield shift in basis points':'Change from the observation'} <b data-shift></b></label>
      <input id="${id}" type="range" min="-${bp?100:25}" max="${bp?100:25}" step="${bp?1:0.5}" value="0">
      <output for="${id}" aria-live="polite"></output>
      <button type="button" class="fx-btn">Reset move</button>
      <p class="fx-fine">${bp?'Add the shift divided by 100 to the yield in percent. Bond prices require a separate calculation.':'Multiply the observed level by one plus the percentage change divided by 100.'} The outline stops at the edge if the scenario goes outside the range.</p>
    </fieldset>
  </details>`;
}
function panel(r,row) {
  const rows = r.stats.map((s,i)=>chart(s,r.sources[0],i)).join('');
  const corrections=row.corrections.map(c=>`<p><strong>Correction · ${esc(when(c.at))}</strong> ${esc(c.text)}</p>`).join('');
  const report=r.sources[0];
  const attribution=`<p class="fx-fine">${esc(report.publisher)} · <time datetime="${esc(report.publishedAt)}">${esc(when(report.publishedAt))}</time> · <a href="#sources">Reporting credits</a></p>`;
  const status=row.status==='approved'?'Human review recorded':row.status==='rejected'?'This version was rejected in editorial review. See the dated sources below.':'Automated brief · No human approval recorded';
  return `<section class="fx-panel observation" id="observations" aria-labelledby="range-heading">
    <p class="fx-fine">${status}</p>${corrections}${attribution}
    ${row.issues?.includes('single source')?'<p>This brief cites one reporting source. The market data below cannot independently confirm the reported event.</p>':''}
    <h2 id="range-heading">Where did the market stand?</h2>
    ${rows || '<p>There is no measurable range in this snapshot.</p>'}
    <details><summary>How to read these comparisons</summary><p>FYNX divides the distance above the low by the full high-to-low range. Halfway means equal distances to both endpoints. It says nothing about how often a level occurred or how likely it is to return. The two periods overlap, so adding the changes would double-count the last session.</p><p>Each series uses its own saved observations, up to about a trading year. Markets close at different times. These endpoints are observations, not intraday extremes. A move to the high uses the scenario level as its base. Yield differences use 100 basis points per percentage point.</p><p><a href="/learn#worked-cases">Practice with worked examples</a> · <a href="/intelligence/method#m3">Sources and limits</a> · <a href="/calendar">Check upcoming releases</a></p></details>
  </section>`;
}
module.exports={panel};
