'use strict';

module.exports = `
<div id="desk-tool" class="bs" tabindex="-1">
  <div class="md-between bs-top">
    <div class="md-tabs" role="group" aria-label="Business degree">
      <button type="button" data-bs-degree="masters" aria-pressed="true">Master’s</button>
      <button type="button" data-bs-degree="bachelors" aria-pressed="false">Bachelor’s</button>
    </div>
    <p class="md-meta">U.S. Department of Education · College Scorecard · Fall 2026 releases</p>
  </div>
  <p id="bs-field">Business Administration, Management and Operations (CIP 52.02). Master’s figures can combine MBA and other graduate programs in this field.</p>
  <div class="md-tools" id="bs-controls" hidden>
    <label><span>Earnings after graduation</span><select id="bs-year">
      <option value="1">1 year</option><option value="4" selected>4 years</option><option value="5">5 years</option><option value="7">7 years</option>
    </select></label>
    <label><span>Find a school or city</span><input type="search" id="bs-search" placeholder="Name, city or school ID" autocomplete="off" maxlength="90"></label>
    <label><span>Main campus</span><select id="bs-state"><option value="">All states and DC</option></select></label>
    <label><span>Institution type</span><select id="bs-type">
      <option value="">All institutions</option><option value="1">Public</option><option value="2">Private nonprofit</option><option value="3">Private for-profit</option>
    </select></label>
    <label><span>Earnings coverage</span><select id="bs-min">
      <option value="0">All records</option><option value="1">Median reported</option><option value="30">30+ graduates</option><option value="100">100+ graduates</option>
    </select></label>
    <label><span>Order by</span><select id="bs-sort">
      <option value="name">School A–Z</option><option value="earn">Higher median earnings</option><option value="debt">Lower median debt</option><option value="count">Larger earnings cohort</option>
    </select></label>
  </div>
  <p class="md-meta" id="bs-cohort"></p>
  <div id="bs-actions" class="md-between" hidden>
    <div class="md-tools">
      <button type="button" class="md-primary" id="bs-view" disabled>Compare offers (0)</button>
      <button type="button" id="bs-reset">Reset filters</button>
      <button type="button" id="bs-save">Download CSV</button>
    </div>
    <p id="bs-count" role="status" class="md-meta"></p>
  </div>
  <div id="bs-picked" class="md-commands" aria-label="Selected schools"></div>
  <div id="bs-output" tabindex="-1"><p role="status">Loading published outcomes…</p></div>
  <noscript>Enable JavaScript to filter and compare schools, or use the public data links below.</noscript>
</div>
<section class="md-notes" aria-label="About the business school data">
  <div><h2>What the figures cover</h2>
    <p>Each record covers one credential in the same federal field of study. We match the <a href="https://collegescorecard.ed.gov/data/">College Scorecard</a> field release of October 15, 2026 to operating main campuses in the November 2, 2026 institution release for the 50 states and DC.</p>
    <p>Outcomes can include multiple campuses under one federal school ID. School names open institution-wide profiles. Their headline figures cover a different population. Confirm current offerings with each school.</p>
  </div>
  <div><h2>Read the cohorts separately</h2>
    <p>Earnings cover federal aid recipients who worked and were out of school in the measurement year. Each time horizon uses different graduates. All earnings use 2022 and 2023 records adjusted to 2024 dollars.</p>
    <p>Debt covers borrowers who completed in 2022–23 or 2023–24. It includes Stafford and Grad PLUS disbursements at the awarding school for that level of study. It excludes private debt, Parent PLUS and accrued interest. Borrowing can differ substantially from tuition.</p>
  </div>
  <div><h2>Limits and sources</h2>
    <p>The department adjusts counts and earnings for privacy and withholds some small groups. A dash means the source did not report a value. Differences reflect many factors, including students’ previous experience and local wages. Sorting does not measure school quality or predict your pay.</p>
    <nav aria-label="Business education sources">
      <a href="https://collegescorecard.ed.gov/files/FieldOfStudyDataDocumentation.pdf">Methodology (PDF)</a>
      <a href="https://collegescorecard.ed.gov/files/CollegeScorecardDataDictionary.xlsx">Cohort map (Excel)</a>
      <a href="/news/business-schools">Business school news</a>
      <a href="/personal-finance/loan-calculator">Loan calculator</a>
    </nav>
  </div>
</section>`;
