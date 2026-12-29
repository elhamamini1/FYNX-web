// Each month pairs a study topic with a project, a test and a portfolio artifact.
export default [
  {
    title: 'Quant Trader', category: 'Finance',
    goal: 'Test whether a simple rule survives a change of sample and trading costs. Publish a reproducible paper experiment, even if the rule fails.',
    resource: ['QuantEcon · Python Programming for Economics and Finance', 'https://python-programming.quantecon.org/'],
    access: 'Read online and run the examples in a local Python notebook. Use simulated series throughout. No trading account is needed.',
    reference: ['QuantEcon lecture notebooks and source', 'https://github.com/QuantEcon/lecture-python-programming'],
    months: [
      ['A testable claim', 'Python variables and functions', 'Write a rule that holds one hypothetical asset only after a positive prior return. Define what evidence would disprove its usefulness.', 'Two people can compute the same next position for a gain, a loss and a flat day.', 'Rule card and three worked examples'],
      ['A market in miniature', 'NumPy random generators', 'Simulate 500 daily moves under two scenarios, one independent and one with persistence. Record the parameters.', 'Reusing the seed reproduces both paths exactly.', 'Notebook with two indexed series'],
      ['Clean inputs', 'pandas indexes and missing values', 'Inject a duplicate date and a missing observation. Quarantine both before computing signals.', 'Your report identifies each altered row and explains how the next day is handled.', 'Input checks and a repair log'],
      ['Compounding', 'Arrays, ratios and cumulative products', 'Build balance curves for holding the asset and holding cash at a stipulated zero rate.', 'A 10% rise followed by a 10% fall takes a starting 100 to 99.', 'Two curves and a hand calculation'],
      ['Time alignment', 'Lagged series and timestamps', 'Apply the rule with each position fixed before its return is known. Draw a trade timeline.', 'Changing a future move leaves every earlier position intact.', 'Position table with signal and payoff dates'],
      ['Friction', 'Absolute differences and basis points', 'Deduct a hypothetical fee on each unit traded. Compare three fee assumptions.', 'An unchanged position costs zero and a buy followed by a sale incurs two charges.', 'Turnover ledger and cost sensitivity table'],
      ['Loss episodes', 'Running peaks and drawdowns', 'Track each decline from the previous peak and identify when the balance first recovers.', 'A path of 100, 80, 90 ends in an open decline with a 20% maximum loss from peak.', 'Annotated drawdown plot'],
      ['Freeze the design', 'Time series validation', 'Lock the rule and costs before generating a fresh evaluation path. Set a primary score and benchmark.', 'The evaluation seed and decision rule are recorded before you inspect results.', 'Dated experiment protocol'],
      ['Out-of-sample test', 'Grouped summary statistics', 'Run the frozen comparison once on the reserved simulation and contrast it with development results.', 'Both periods use the same accounting, fees and scoring window.', 'Two-period scorecard'],
      ['Luck versus signal', 'Repeated simulation and percentiles', 'Repeat the experiment on 100 independent paths. Count how often the rule trails the benchmark.', 'The count matches a direct comparison of the saved final balances.', 'Distribution chart and results file'],
      ['Model review', 'Assertions and reproducible functions', 'Ask a reviewer or a fresh notebook to rebuild the result using only your instructions.', 'A clean run reproduces the score and catches a deliberately shifted signal.', 'Runbook and regression tests'],
      ['Research defense', 'Interpreting simulation evidence', 'Explain which assumption mattered most and where the experiment stops representing a real market.', 'Separate simulated findings from conjecture and include one result against the rule.', 'Research memo, notebook and reproducible inputs']
    ]
  },
  {
    title: 'Investment Banker', category: 'Finance',
    goal: 'Prepare a board briefing on a fictional acquisition, from price range to financing needs and reasons to walk away.',
    resource: ['Aswath Damodaran · Valuation Online', 'https://pages.stern.nyu.edu/~adamodar/New_Home_Page/webcastvalonline.htm'],
    access: 'The NYU course materials are public. Use a spreadsheet and fictional companies. Some lectures are hosted on video services.',
    reference: ['NYU Stern valuation and acquisition spreadsheets', 'https://pages.stern.nyu.edu/~adamodar/New_Home_Page/spreadsh.htm'],
    months: [
      ['The mandate', 'Acquisition motives and alternatives', 'Invent a regional distributor and a smaller supplier. Explain why a purchase could beat a supply contract.', 'Specify one measurable objective and one deal breaker for the buyer.', 'One-page mandate'],
      ['Financial history', 'Operating income and reinvestment', 'Create three years of explicitly fictional sales, margins, working capital and equipment spending.', 'Each derived figure links back to a labeled assumption with consistent units.', 'Historical input sheet'],
      ['Normalized earnings', 'Recurring versus unusual expenses', 'Isolate a one-off relocation cost and a recurring lease cost. Build a bridge from reported to adjusted earnings.', 'Every adjustment reverses cleanly and the lease remains in recurring costs.', 'Earnings bridge'],
      ['Peer selection', 'Relative valuation and multiples', 'Design four fictional peers with different growth rates and debt levels. Pick two and defend the exclusions.', 'Each multiple matches the type of earnings and date used in its denominator.', 'Comparable company table'],
      ['Operating forecast', 'Growth, margins and capacity', 'Project unit sales and gross profit for five years. Tie additional capacity to a stated spending rule.', 'Demand cannot exceed capacity without incremental investment.', 'Linked operating model'],
      ['Cash generation', 'Unlevered free cash flow', 'Bridge operating profit to cash after hypothetical taxes, noncash costs, equipment and working capital.', 'Higher inventory reduces cash in the build year and no interest expense enters twice.', 'Annual cash flow bridge'],
      ['Value range', 'Discounting and terminal assumptions', 'Value the forecast across three discount rates and three perpetual growth assumptions.', 'Flag growth at or above the discount rate and identify the terminal share of value.', 'Sensitivity grid with invalid cases blocked'],
      ['Offer mechanics', 'Enterprise to equity value', 'Translate the range into equity value using cash and debt. Model a different cash balance at close.', 'Reversing the bridge recovers the original enterprise value in both cases.', 'Offer range and reconciliation'],
      ['Funding plan', 'Sources and uses of capital', 'Fund the offer and transaction fees with a mix of buyer cash, borrowing and shares.', 'Sources equal uses at both endpoints and stated cash reserves stay intact.', 'Closing funds schedule'],
      ['Integration costs', 'Incremental value and timing', 'Compare the present value of delayed purchasing savings with upfront migration and retraining costs.', 'Show the first break-even period or explicitly record that none occurs.', 'Integration timeline and value bridge'],
      ['Diligence meeting', 'Counterparty and concentration risks', 'Simulate losing the largest customer after close. Draft questions for the seller and identify evidence needed.', 'The lost volume flows through cash, valuation and the walk-away condition.', 'Diligence register and downside case'],
      ['Board presentation', 'Decision framing and uncertainty', 'Present the purchase, contract alternative and no-deal case to a skeptical board.', 'Every number traces to a model cell and at least one unresolved issue is visible.', 'Six-slide board pack with model appendix']
    ]
  },
  {
    title: 'Financial Analyst', category: 'Finance',
    goal: 'Build a forecast workbook and explain why a profitable fictional company might still run short of cash.',
    resource: ['OpenStax · Principles of Finance', 'https://openstax.org/details/books/principles-finance'],
    access: 'Use the online textbook and a spreadsheet. The linked annual report is a historical presentation example. Keep the forecast fictional.',
    reference: ['Microsoft 2025 annual report', 'https://www.microsoft.com/investor/reports/ar25/index.html'],
    months: [
      ['Reading a filing', 'Financial statements and notes', 'Locate revenue, operating income and cash from operations in the reference report. Record the year and reporting units.', 'A reader can find all three entries from your section references.', 'Source map'],
      ['Driver tree', 'Price, volume and product mix', 'Design two product lines for a fictional retailer. Build monthly sales from units, prices and discounts.', 'The annual total matches an independent sum by product.', 'Sales driver workbook'],
      ['Unit economics', 'Fixed and variable costs', 'Classify rent, packaging and delivery costs. Find the unit count needed to cover fixed costs for one product.', 'Check the profit sign one unit below and one unit above the threshold.', 'Break-even chart'],
      ['Income model', 'Gross profit and operating margin', 'Build a monthly income statement from the sales and cost sheets. Include seasonal staffing.', 'A single price edit updates revenue, profit and margin without manual changes.', 'Monthly income statement'],
      ['Cash collections', 'Receivables and credit terms', 'Compare immediate payment with collection one month later. Carry unpaid invoices across year end.', 'Opening receivables plus credit sales less collections equal closing receivables.', 'Collections schedule'],
      ['Stock on hand', 'Inventory and supplier credit', 'Plan a pre-season purchase, then delay the supplier payment. Identify the month of maximum cash pressure.', 'Stock never goes negative and purchase and payment dates remain distinct.', 'Inventory and payables schedules'],
      ['Equipment decision', 'Capital spending and depreciation', 'Add a packing machine paid for upfront. Spread its cost over a stated useful life using straight-line depreciation.', 'Total depreciation equals cost less residual value over that life.', 'Fixed asset roll-forward'],
      ['Three statements', 'Balance sheet and cash flow links', 'Connect income to retained earnings, roll cash forward and construct the closing balance sheet.', 'Assets equal liabilities plus equity every month without a balancing adjustment.', 'Integrated workbook with monthly checks'],
      ['Budget variance', 'Price and volume attribution', 'Create a separate simulated actuals sheet. Explain the revenue gap using price and volume effects.', 'The effects sum to the full difference with the interaction counted once.', 'Variance waterfall'],
      ['Cash runway', 'Liquidity scenarios', 'Stress collection delays and input costs together. Identify the smallest opening reserve that avoids a cash shortfall.', 'Reducing that reserve by one currency unit breaks the minimum in the binding month.', 'Liquidity sensitivity table'],
      ['Forecast update', 'Rolling forecasts', 'Freeze three months of simulated results, then update the remaining nine months using new assumptions.', 'Prior months stay unchanged and a version log explains the revised outlook.', 'Forecast revision bridge'],
      ['Management review', 'Communicating financial drivers', 'Write a briefing that explains the gap between profit and cash and compares two operational responses.', 'Each response includes a downside, an owner and a metric to monitor.', 'One-page briefing with auditable model']
    ]
  },
  {
    title: 'Economist', category: 'Finance',
    goal: 'Investigate how employment and prices moved together in a chosen period. Deliver a reproducible data brief with a clear account of uncertainty.',
    resource: ['CORE Econ · Doing Economics', 'https://books.core-econ.org/doing-economics/index.html'],
    access: 'Use the free web edition and download series manually from FRED. Review the source notes and reuse terms before publishing data.',
    reference: ['St. Louis Fed · FRED data and metadata', 'https://fred.stlouisfed.org/'],
    months: [
      ['A narrow question', 'Descriptive and causal questions', 'Choose a five-year US window. Write a descriptive question about unemployment and consumer prices before plotting either series.', 'The scope fixes the geography, interval and outcome definitions.', 'Pre-analysis note'],
      ['Source register', 'Data dictionaries and release timing', 'Find UNRATE and CPIAUCSL in FRED and note the producing agency, frequency, adjustment and units.', 'Each series has its own retrieval date, URL and unit label.', 'Two-entry data dictionary'],
      ['A common calendar', 'Joining monthly observations', 'Download both series plus a prior year for calculations. Join on month and flag missing or duplicate dates.', 'The five-year window contains 60 distinct month slots, including any gaps.', 'Dated panel and exceptions log'],
      ['Inflation measures', 'Index levels and rates of change', 'Compute year-over-year CPI changes using values twelve months apart. Check one month by hand.', 'The manual check agrees within rounding and chart labels distinguish index points from percent.', 'Inflation worksheet'],
      ['Labor market change', 'Rates and percentage points', 'Calculate monthly changes in unemployment. Compare the change in points with a relative change for one observation.', 'Both calculations use the same pair of months and different unit labels.', 'Worked comparison'],
      ['Visual explanation', 'Time plots and annotation', 'Draw aligned small multiples for inflation and unemployment. Annotate the largest movement in each.', 'Axes remain readable in grayscale and annotations identify exact dates.', 'Two-panel figure with source line'],
      ['Co-movement', 'Scatterplots and correlation', 'Plot unemployment levels against inflation. Recalculate correlation without the largest inflation observation.', 'Report both coefficients, sample sizes and the rule for identifying ties.', 'Scatterplot and sensitivity note'],
      ['Timing matters', 'Lags and sample alignment', 'Compare current inflation with unemployment three months earlier. Recompute the baseline on the identical dates.', 'No unmatched row contributes to either comparison.', 'Paired lag table'],
      ['Competing stories', 'Confounding and identification', 'Sketch two plausible explanations for a shared movement. Propose another series that could distinguish them.', 'Each story predicts an observable difference and identifies one limitation.', 'Two annotated causal sketches'],
      ['Changing the window', 'Robustness and unusual observations', 'Extend the window by a year on each side where available. Explain any change in direction or strength.', 'The original specification remains visible next to the alternative.', 'Robustness appendix'],
      ['Replication', 'Data revisions and provenance', 'Repeat the calculations from archived downloads. Log any difference from a new download separately.', 'A second run from the archive produces identical plotted observations.', 'Replication instructions and version log'],
      ['Public data brief', 'Evidence and accessible writing', 'Answer the original question for a general reader with one graphic and an alternative explanation.', 'The headline describes an association and the footnote gives the period, transformations and missing data.', 'Two-page economic brief']
    ]
  },
  {
    title: 'Accountant', category: 'Finance',
    goal: 'Close a fictional bicycle repair shop’s books for a quarter and leave a clear trail from each source document to the statements.',
    resource: ['OpenStax · Principles of Accounting, Financial Accounting', 'https://openstax.org/details/books/principles-financial-accounting'],
    access: 'Read online and use a blank spreadsheet. Create fictional receipts and invoices with no personal information.',
    reference: ['Berkshire Hathaway · Annual and interim reports', 'https://www.berkshirehathaway.com/reports.html'],
    months: [
      ['Set up the books', 'The accounting equation', 'Design a chart of accounts for the shop. Record opening cash, tools, a loan and owner capital.', 'Opening assets equal liabilities plus equity and each account has a unique code.', 'Chart of accounts and opening balances'],
      ['Document trail', 'Source records and journal entries', 'Write ten mock receipts, bills and invoices. Post each as a dated entry with a document number.', 'Every entry balances and each source appears once.', 'Source folder and journal'],
      ['Posting', 'General ledger and trial balance', 'Group journal lines by account. Calculate running balances and prepare the first trial balance.', 'Ledger movements reconcile with the journal and total debits match credits.', 'Ledger and trial balance'],
      ['Bank reconciliation', 'Timing differences and errors', 'Make a sample statement with a bank fee, an outstanding payment and a deposit in transit. Reconcile the cash balance.', 'Adjusted bank and book balances agree and only book-side corrections are posted.', 'Reconciliation and correcting entry'],
      ['Customer balances', 'Credit sales and collections', 'Post a partial payment and a credit for a returned part. Group open balances by invoice age.', 'The sum of outstanding invoices agrees with the receivables control account.', 'Aging schedule'],
      ['Parts inventory', 'Perpetual inventory and cost flow', 'Track two batches of brake pads bought at different prices. Issue six from available stock using FIFO.', 'Ending units reconcile and issued cost plus closing cost equals goods available.', 'Stock card and cost entry'],
      ['Long-lived tools', 'Depreciation and disposal', 'Make a straight-line schedule for a repair stand. Simulate selling it halfway through its useful life.', 'Remove original cost and accumulated depreciation and reconcile the gain or loss to proceeds.', 'Asset register and disposal entry'],
      ['Period cutoffs', 'Deferrals and accruals', 'Recognize one month of prepaid insurance and accrue an unpaid electricity bill at quarter end.', 'The adjusted balances reflect only the period used and the amount still owed.', 'Adjustment worksheet'],
      ['Statement assembly', 'Income, equity and financial position', 'Build linked statements from the adjusted trial balance. Show owner withdrawals separately from expenses.', 'Closing equity rolls forward and agrees with the balance sheet.', 'Quarterly statements'],
      ['Cash flow review', 'Operating, investing and financing activities', 'Classify every cash movement and reconcile the quarter’s change with opening and closing cash.', 'The cash report excludes noncash charges and agrees with the reconciled ledger.', 'Cash flow statement'],
      ['Closing the period', 'Temporary and permanent accounts', 'Close revenues, expenses and withdrawals. Prepare an opening trial balance for the next quarter.', 'Temporary accounts are zero and permanent balances carry forward intact.', 'Closing journal and carryover sheet'],
      ['Review file', 'Internal controls and supporting evidence', 'Trace a repair sale and a parts purchase in both directions. Add a check that flags a duplicated bill.', 'A reviewer can trace both transactions and the duplicate test fails as expected.', 'Indexed close binder and control checklist']
    ]
  },
  {
    title: 'Risk Analyst', category: 'Finance',
    goal: 'Build a stress-testing workbook for a fictional loan pool and explain how a risk committee should interpret the results.',
    resource: ['NIST/SEMATECH · e-Handbook of Statistical Methods', 'https://www.itl.nist.gov/div898/handbook/'],
    access: 'Use the public handbook and a spreadsheet. The Fed examples illustrate reporting practice. All portfolio assumptions are hypothetical.',
    reference: ['Federal Reserve · Stress tests and scenarios', 'https://www.federalreserve.gov/supervisionreg/stress-tests-capital-planning.htm'],
    months: [
      ['Risk inventory', 'Measurement objectives and boundaries', 'Design a fictional lender with three customer segments. Describe a loss event, exposure and possible control for each.', 'Each risk has an owner, horizon and numerical measure.', 'Risk register'],
      ['Build the sample', 'Data quality and outliers', 'Create 30 synthetic loans with balances, segments and due dates. Add one duplicate and one negative balance for testing.', 'Both errors are flagged and the clean portfolio contains 30 unique rows.', 'Synthetic ledger and validation report'],
      ['Concentration', 'Frequency tables and weighted shares', 'Rank segments by total exposure and by number of loans. Explain a case where the rankings differ.', 'Exposure shares sum to 100% and the denominator is stated.', 'Concentration report'],
      ['Loss model', 'Probability and expected values', 'Assign a one-year default probability and loss fraction to each segment. Multiply by balances and aggregate.', 'A zero probability gives zero expected loss and a single loan ties to hand arithmetic.', 'Expected loss worksheet'],
      ['Recovery assumptions', 'Sensitivity analysis', 'Vary recoveries while keeping default probabilities fixed. Rank the impact by segment.', 'Higher recovery cannot increase modeled loss under the stated assumptions.', 'One-way sensitivity chart'],
      ['Shared shocks', 'Dependence and conditional outcomes', 'Build a scenario affecting two segments at once. Compare the joint impact with each shock in isolation.', 'The baseline is counted once and affected loans can be traced by ID.', 'Scenario matrix'],
      ['Tail outcomes', 'Empirical distributions and quantiles', 'Simulate 1,000 independent default trials of the pool and estimate the 95th percentile of total loss.', 'Record the seed, percentile convention and how ties change the exceedance count.', 'Loss histogram with marked threshold'],
      ['Model limitations', 'Sampling variability', 'Repeat the trial with five seeds and compare the spread of the estimates. Explain one dependence risk.', 'The range of results is visible and no percentile is presented as a maximum possible loss.', 'Model limitations note'],
      ['Reverse stress', 'Thresholds and monotonicity', 'Choose a fictional reserve. Increase a common loss assumption until the reserve is exhausted or the assumption reaches its limit.', 'Show the two nearest cases around breach or explain why no breach is possible.', 'Breach table'],
      ['Early warnings', 'Monitoring and false alarms', 'Create a simulated monthly delinquency series. Define a trigger and count warnings that precede a loss event.', 'A dated table shows hits, false alarms and misses for a fixed lead window.', 'Monitoring dashboard'],
      ['Independent checks', 'Boundary cases and review', 'Test an empty pool, total default with no recovery and a portfolio with one large loan.', 'Results match known limits and invalid probabilities are rejected.', 'Validation log with expected results'],
      ['Committee review', 'Scenario communication', 'Brief the committee on the dominant risk, the reserve threshold and one proposed mitigation. Rerun the stress with it.', 'Separate model estimates from assumptions and disclose the cost of the mitigation.', 'Stress workbook and two-page decision memo']
    ]
  },
  {
    title: 'Portfolio Manager', category: 'Finance',
    goal: 'Run a simulated investment mandate, measure it against a benchmark and write a transparent end-of-year client letter.',
    resource: ['MIT OpenCourseWare · Finance Theory I', 'https://ocw.mit.edu/courses/15-401-finance-theory-i-fall-2008/'],
    access: 'Use free course materials and a spreadsheet. Work with hypothetical holdings and returns. The data library is an optional research reference.',
    reference: ['Kenneth R. French · Data Library', 'https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html'],
    months: [
      ['Investment policy', 'Objectives and constraints', 'Write a mandate for a fictional scholarship fund. Set a withdrawal calendar, liquidity floor and review cadence.', 'Each constraint has a unit and a test for a breach.', 'Investment policy statement'],
      ['Return inputs', 'Simple versus cumulative returns', 'Construct 24 months of hypothetical returns for three asset classes. Include a month where all three decline.', 'Cumulative returns match a hand-built balance for the first quarter.', 'Scenario dataset and data dictionary'],
      ['The benchmark', 'Weighted returns', 'Set constant benchmark weights before testing other allocations. Rebalance monthly for the comparison.', 'Weights sum to one and the first month can be reproduced by hand.', 'Benchmark specification and return series'],
      ['Diversification', 'Covariance and correlation', 'Estimate pairwise correlations and compare the volatility of two combinations with identical cash weights.', 'Each correlation uses the same dates and the covariance matrix is symmetric.', 'Correlation table and mix comparison'],
      ['Portfolio construction', 'Allocation constraints', 'Build three candidate mixes. Screen each against the mandate, including the next scheduled withdrawal.', 'A rejected mix has a documented reason and the chosen mix passes each screen.', 'Allocation decision sheet'],
      ['Weight drift', 'Buy-and-hold accounting', 'Roll holdings through six months without trades. Calculate end-of-month weights and compare with target.', 'Holdings sum to portfolio value and drift is measured in percentage points.', 'Weights chart and holdings ledger'],
      ['Rebalancing', 'Threshold and calendar rules', 'Compare scheduled and threshold-based resets on identical paths. Apply an explicit hypothetical transaction cost.', 'Each trade has a trigger and the cash account covers fees.', 'Trade log and turnover comparison'],
      ['Withdrawals', 'Liquidity and sequence of returns', 'Pay a fixed scholarship on two return paths with reversed month order. Explain the difference in remaining assets.', 'Both paths use identical withdrawals and report any funding failure.', 'Cash calendar and sequence chart'],
      ['Attribution', 'Contributions to active return', 'Explain one month of relative performance using start weights and asset class returns. Reconcile fees separately.', 'Contributions and fees sum to the difference from the benchmark before withdrawals.', 'Attribution bridge'],
      ['Downside review', 'Recovery and drawdown', 'Measure declines on a unitized series that excludes external flows. Compare the worst episode with the benchmark.', 'A withdrawal alone cannot create an investment drawdown in the test case.', 'Drawdown and recovery table'],
      ['Policy review', 'Stress cases and governance', 'Apply a simultaneous loss and an early withdrawal. Draft the action sequence if the liquidity floor breaks.', 'Every action names a decision maker and the revised cash balance.', 'Committee decision record'],
      ['Client letter', 'Reporting performance and costs', 'Summarize the final twelve simulated months, the largest miss and one lesson for the next review.', 'Disclose the simulated basis, benchmark, fees and cash flows alongside the result.', 'Annual letter and reproducible mandate ledger']
    ]
  }
];
