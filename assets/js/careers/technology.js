export default [
  {
    title: 'AI Engineer', category: 'Technology',
    goal: 'Build a local AI search assistant that finds repair instructions, cites the correct manual edition and flags unsupported questions.',
    resource: ['Sentence Transformers · Usage', 'https://www.sbert.net/docs/sentence_transformer/usage/usage.html'],
    access: 'Use Python and a small public model on your own computer. Download the model once, then run on CPU without an API key.',
    reference: ['Semantic search examples', 'https://github.com/huggingface/sentence-transformers/tree/main/examples/sentence_transformer/applications/semantic-search'],
    months: [
      ['A searchable manual', 'Python dictionaries, JSON and text normalization', 'Invent a manual for a fictional desk lamp. Give each operation its own section ID, heading and steps.', 'A script loads 12 distinct sections and rejects a repeated ID.', 'Manual file and Python loader'],
      ['A fair test', 'Relevance labels and held-out examples', 'Write exact, paraphrased and unrelated questions. Label acceptable section IDs before building search.', 'Split 30 questions evenly between development and final evaluation, with all three types in each.', 'Two labeled question sets'],
      ['Word matching', 'Token overlap and ranking ties', 'Rank sections by the number of distinct words shared with a query. Break ties by ID.', 'Run the development set and record the top three matches for every question.', 'Baseline search command and scorecard'],
      ['Meaning beyond words', 'Sentence embeddings and cosine similarity', 'Encode the same sections with a small local sentence model. Find the nearest passages for a query.', 'Explain two cases where the word and vector rankings disagree.', 'Vector search notebook'],
      ['Passage boundaries', 'Context length and chunking', 'Add a long troubleshooting chapter. Compare paragraph windows against sections, retaining parent IDs.', 'Measure the fraction of answerable development questions with a correct top-three result under both splits.', 'Chunking comparison table'],
      ['Two search signals', 'Reciprocal rank fusion', 'Combine word and vector ranks using a sum of reciprocal ranks. Include part numbers in the manual.', 'Trace one part-number query and one paraphrase through both lists and the combined ranking.', 'Hybrid search function and worked traces'],
      ['Source cards', 'Provenance and extractive answers', 'Show a matching excerpt with its heading, manual edition and section link.', 'Each displayed quote occurs verbatim at the linked location in five trials.', 'Clickable answer cards'],
      ['When to pass', 'Score thresholds and false matches', 'Use the top vector score to decide when to show a suggestion to rephrase instead of an excerpt.', 'Compare three cutoffs on development questions and count false matches and missed answers separately.', 'Abstention rule and error table'],
      ['Revision control', 'Index updates and document versions', 'Change a repair step in a new edition and remove a discontinued part. Refresh affected passages.', 'A query finds the updated step and no active result links to the retired part.', 'Versioned index and regression tests'],
      ['Response time', 'Batch encoding and caching', 'Cache section vectors by model and edition. Time fresh starts and repeat searches separately.', 'Report median latency for 20 repeat lookups and verify the cached and fresh rankings agree.', 'Timing report and cache test'],
      ['Blind evaluation', 'Retrieval metrics by query type', 'Freeze model, cutoff and chunking. Open the held-out set and compare against the word baseline.', 'Account for every question, separating top-three hits from correct refusals.', 'Evaluation report with three annotated outcomes'],
      ['Search handoff', 'Reproducibility and model limitations', 'Package the demo with setup steps, model identifier, usage terms and a walkthrough of a known failure.', 'A fresh installation reproduces a cited result, a refusal and a documented limitation.', 'Runnable assistant and model notes']
    ]
  },
  {
    title: 'Software Engineer', category: 'Technology',
    goal: 'Deliver a Python lending desk for a neighborhood tool library, with persistent loans, overdue reports and a recoverable data store.',
    resource: ['The Python Tutorial', 'https://docs.python.org/3/tutorial/'],
    access: 'Python 3 and its standard library are enough. Use fictional borrowers and a local database throughout.',
    reference: ['Python sqlite3 tutorial and examples', 'https://docs.python.org/3/library/sqlite3.html'],
    months: [
      ['Inventory basics', 'Variables, functions and dictionaries', 'Build an inventory of drills, clamps and saws. Identify each physical copy by a short code.', 'Look up two identically named tools independently and handle an unknown code.', 'Inventory script and sample records'],
      ['Desk commands', 'Argument parsing and exit status', 'Offer add, list and find commands with help text and a consistent response format.', 'A missing argument prints usage and returns a failure status without a traceback.', 'Command-line entry point'],
      ['Durable records', 'File handling and exceptions', 'Save the inventory to JSON. Load it before each operation and validate the shape of each record.', 'Restarting preserves a new item. A malformed file stays untouched after a failed read.', 'File adapter and corrupt-file fixture'],
      ['Loan rules', 'Classes and state transitions', 'Represent a loan with item code, borrower alias and due date. Add checkout and return operations.', 'A second checkout is refused until the first loan closes.', 'Loan module and state diagram'],
      ['Regression tests', 'Fixtures and Python unittest', 'Move business rules into functions independent of the terminal. Exercise valid and invalid transitions.', 'At least six automated tests pass, including a return against the wrong copy.', 'Repeatable test suite'],
      ['Relational storage', 'SQLite tables, constraints and parameters', 'Create tables for items and loans. Import the original JSON inventory using bound parameters.', 'Imported row counts match the input and a duplicate item cannot be inserted.', 'Schema and migration command'],
      ['Atomic changes', 'Transactions and rollback', 'Add a bulk checkout for workshop kits. Treat the whole kit as one transaction.', 'If the final tool is unavailable, every earlier tool in the kit remains available.', 'Bulk operation with rollback test'],
      ['Due dates', 'Calendar arithmetic and injected dates', 'Write an overdue report for a supplied date, excluding closed loans and sorting oldest first.', 'Verify yesterday, today, tomorrow and a leap-day boundary against hand-computed results.', 'Date tests and sample report'],
      ['Friendly search', 'String normalization and pagination', 'Search names without case sensitivity and page through matches in stable order.', 'Two pages with tied names contain no repeated or missing item codes.', 'Search command and expected output'],
      ['Backup drill', 'The SQLite backup API', 'Create a dated backup. Restore it into a separate directory and run the lending desk against that copy.', 'Open loans and overdue totals match the original store on the same date.', 'Restore guide and comparison log'],
      ['Distributable tool', 'Packages, modules and isolated environments', 'Organize the code as an installable package. Include sample data behind an explicit demo command.', 'A clean environment runs the help command without creating or modifying a library file.', 'Installable package and setup notes'],
      ['First release', 'Acceptance testing and change logs', 'Rehearse an entire desk shift, from inventory import through kit returns and the closing report.', 'The walkthrough can be repeated from an empty directory with matching final counts.', 'Versioned release and desk handbook']
    ]
  },
  {
    title: 'Cybersecurity Analyst', category: 'Technology',
    goal: 'Prepare a risk register and lead a simulated recovery exercise for a fictional community arts center after a scheduling outage.',
    resource: ['NIST Cybersecurity Framework', 'https://www.nist.gov/cyberframework'],
    access: 'Free public reading. Use a spreadsheet and invented records only. All exercises take place on paper or in a local mock-up.',
    reference: ['NIST small business quick-start guide', 'https://csrc.nist.gov/pubs/sp/1300/final'],
    months: [
      ['Operating context', 'The six NIST CSF functions', 'Sketch the center’s class calendar, booking desk and public schedule. Describe who relies on each service.', 'Map one practical question to each of the six framework functions.', 'One-page service overview'],
      ['Ownership', 'Governance and accountability', 'Assign fictional staff roles to booking, support, recovery and public communications.', 'Every critical decision has one accountable role and a substitute.', 'Responsibility matrix'],
      ['What needs care', 'Asset and dependency inventories', 'List the data, devices and service providers needed to publish a weekly timetable.', 'Trace each of three public services back to its owner and upstream dependencies.', 'Asset register and dependency map'],
      ['Data boundaries', 'Classification and minimum necessary access', 'Separate public class details from fictional attendance lists. Define what each role needs to see.', 'Explain each permission and identify two fields unnecessary for a public schedule.', 'Data-handling and access matrix'],
      ['Priorities', 'Likelihood, impact and uncertainty', 'Describe five operational risks, including stale schedules and incomplete backups. Rank them using a defined scale.', 'Each rating cites a scenario assumption and records a reason it could change.', 'Risk register with review dates'],
      ['Protective routines', 'Safeguards and evidence', 'Write a weekly checklist for reviewing staff access, maintenance status and recovery copies.', 'Each check names an owner, expected evidence and a next action for an exception.', 'Control checklist with sample results'],
      ['Routine monitoring', 'Normal service behavior and exceptions', 'Create a fictional month of daily backup and publication reports. Label missing records separately from failed jobs.', 'A spreadsheet distinguishes success, failure and missing data in three worked examples.', 'Monitoring worksheet'],
      ['Triage practice', 'Impact assessment and escalation', 'Review five invented help-desk tickets. Rank urgency by affected classes, fallback options and time remaining.', 'State the first decision, responsible role and next update time for each ticket.', 'Annotated triage queue'],
      ['Response plan', 'Continuity and incident coordination', 'Draft a response plan for a schedule that stops updating before a weekend event. Include a manual fallback.', 'A reader can identify who starts the fallback and when normal service may resume.', 'Response guide and decision log'],
      ['Clear updates', 'Audience-specific communications', 'Write internal and public drafts for the outage using fictional times. Keep unconfirmed causes separate from observed facts.', 'Both drafts agree on impact and update time, and the public draft contains no attendance data.', 'Two unsent notices'],
      ['Recovery rehearsal', 'Restore validation and reconciliation', 'Compare a mock backup with a paper list of late bookings. Rebuild the schedule in a fresh sheet.', 'All valid bookings appear once and every discrepancy has a documented resolution.', 'Reconciled schedule and recovery checklist'],
      ['Tabletop review', 'Lessons learned and residual risk', 'Run the full scenario with a second complication, such as an unavailable coordinator. Record decisions on a timeline.', 'Identify three improvements, assign owners and revise two risk ratings with reasons.', 'After-action report and revised risk register']
    ]
  },
  {
    title: 'Data Scientist', category: 'Technology',
    goal: 'Use a fictional library’s lending records to investigate weekend demand, separate patterns from noise and present a staffing study.',
    resource: ['pandas introductory tutorials', 'https://pandas.pydata.org/docs/getting_started/intro_tutorials/'],
    access: 'Use local Python, pandas, seaborn and a notebook. Generate synthetic data so no borrower records or hosted services are needed.',
    reference: ['seaborn visualization gallery', 'https://seaborn.pydata.org/examples/index.html'],
    months: [
      ['A precise question', 'Units of analysis and denominators', 'Turn a request for more weekend staff into a question about checkouts per open hour. Define the comparison period.', 'Specify the branch, observation unit, numerator, denominator and one quantity the study cannot measure.', 'Analysis brief'],
      ['Sample data', 'Python DataFrames and reproducible simulation', 'Generate 12 weeks of daily counts and opening hours for three imaginary branches. Add planned closures.', 'A fixed seed recreates 252 branch-day rows and the same closure dates.', 'Generator and field dictionary'],
      ['Quality checks', 'Duplicates and null values', 'Plant a duplicate day, a missing count and a negative opening time in a test copy. Flag each defect.', 'The audit finds all three issues and leaves the source table unchanged.', 'Validation notebook and issue log'],
      ['Calendar joins', 'Date parsing and merge validation', 'Join each branch-day to a calendar marking weekends and invented events.', 'Each original row matches exactly one date. A duplicated calendar key fails validation.', 'Joined table and join tests'],
      ['Fair comparisons', 'Grouped sums and weighted rates', 'Divide total checkouts by total open hours within branch and day type. Compare with the mean of daily rates.', 'Explain a difference using two days with unequal hours and exclude zero-hour days from daily division.', 'Rate table and worked calculation'],
      ['Distributions', 'Medians, spread and outliers', 'Plot daily checkout rates for each branch. Annotate unusually busy days against the event calendar.', 'Every plot labels units and shows how many open days contributed.', 'Small-multiple plots and captions'],
      ['Mix effects', 'Stratification and confounding', 'Compare the pooled weekday gap with the gap inside each branch. Investigate how hours shift the branch mix.', 'Reconstruct both pooled rates from branch totals and identify the largest contributor.', 'Branch decomposition chart'],
      ['Uncertainty', 'Clustered bootstrap samples', 'Resample whole weeks with replacement to estimate a range for the weekend gap. Preserve all branches within each sampled week.', 'Report the middle 95% of 1,000 resampled gaps and explain why 12 weeks limit confidence.', 'Seeded resampling notebook'],
      ['Sensitivity', 'Alternative inclusion rules', 'Repeat the comparison without event days, then without the busiest week. Keep the original calculation visible.', 'Report the magnitude and direction of the change for both exclusions.', 'Three-scenario results table'],
      ['A second measure', 'Proxy variables and measurement limits', 'Add simulated help-desk requests. Check whether branches with more checkouts also need more assistance.', 'Identify where the two measures agree or diverge and explain why neither measures waiting time.', 'Annotated comparison plot'],
      ['Decision memo', 'Evidence and causal limits', 'Recommend a small staffing trial for the fictional library. Define a wait-time measure and a comparison schedule.', 'The memo distinguishes simulated findings from the evidence a real trial would need.', 'One-page proposal and trial outline'],
      ['Reproducible study', 'Notebook execution and provenance', 'Rebuild all tables and plots from a clean environment. Document assumptions and the generated nature of the observations.', 'A fresh run matches both headline rates and the reported sample sizes.', 'Analysis folder and illustrated briefing']
    ]
  },
  {
    title: 'Robotics Engineer', category: 'Technology',
    goal: 'Program a simulated two-wheel courier to visit marked stops, wait for a clear route and return to its starting bay in Webots.',
    resource: ['Webots simulation tutorials', 'https://cyberbotics.com/doc/guide/tutorials'],
    access: 'Install the free Webots desktop simulator. Basic programming helps. Work entirely in simulation with the included robot models.',
    reference: ['Webots sample worlds and controllers', 'https://github.com/cyberbotics/webots/tree/master/projects/samples'],
    months: [
      ['The first world', 'Webots tutorial 1 and simulation time', 'Place an e-puck robot in a flat arena. Run, pause and reset a simple controller.', 'Three resets reproduce the initial position and heading within the simulator display precision.', 'World file and setup diagram'],
      ['A measured course', 'World coordinates and transforms', 'Mark a starting bay and two stops along an L-shaped corridor. Record distances in meters.', 'The diagram agrees with the scene coordinates for all three markers.', 'Annotated arena and waypoint table'],
      ['Motor commands', 'Differential drive and wheel speeds', 'Send equal wheel speeds for a fixed time, then turn in place using opposing speeds.', 'Three trials record forward displacement and turning angle with consistent units.', 'Motion controller and trial log'],
      ['Distance estimates', 'Wheel encoders and odometry', 'Estimate distance from wheel rotation and radius. Compare each estimate with displacement measured in the world.', 'Report absolute error for three straight runs of different lengths.', 'Encoder calculations and error plot'],
      ['Repeatable turns', 'Axle width and heading changes', 'Implement a quarter turn using wheel travel. Test clockwise and counterclockwise turns.', 'Measure final heading error for five turns in each direction and explain any bias.', 'Turn routine and calibration notes'],
      ['Seeing a barrier', 'Proximity readings and sampling intervals', 'Place a simulated box at five measured gaps. Record front sensor readings at each distance.', 'Select a stopping threshold justified by a plotted reading range and state its limits.', 'Calibration chart and threshold choice'],
      ['Wait and resume', 'State machines and hysteresis', 'Switch from moving to waiting when the route is blocked. Require several clear readings before restarting.', 'A brief clear reading does not restart motion. Sustained clearance does.', 'Controller with state-transition trace'],
      ['First delivery', 'Waypoint sequencing and dwell time', 'Join forward motion, turning and waiting into a route with a two-second pause at each stop.', 'The robot visits both markers in order and logs arrival and departure times.', 'Outbound route and event log'],
      ['The return leg', 'Accumulated position error', 'Program the reverse route to the bay. Measure the difference between estimated and actual final position.', 'Five round trips report both position error in meters and heading error in degrees.', 'Round-trip controller and drift report'],
      ['Independent scoring', 'Webots tutorial 8 and Supervisor measurements', 'Use a separate Supervisor to track waypoint entry, route time and final error without steering the robot.', 'A deliberately shortened route fails the waypoint check even when the robot returns home.', 'Automated route scorer'],
      ['Robustness trials', 'Controlled parameter sweeps', 'Vary initial heading and simulated blockage duration across a grid of test runs.', 'Tabulate successes and missed checkpoints for at least nine settings using the same tolerance.', 'Trial matrix and failure analysis'],
      ['Courier demonstration', 'Simulation reproducibility', 'Package the arena, controller and scorer with a replay of a blocked route and a clear route.', 'Fresh runs report stop order, waiting time and final bay error for both scenarios.', 'Webots project and narrated test report']
    ]
  },
  {
    title: 'Machine Learning Engineer', category: 'Technology',
    goal: 'Build and evaluate a one-hour-ahead bike rental forecast with a reproducible training process and a local monitoring report.',
    resource: ['scikit-learn user guide', 'https://scikit-learn.org/stable/user_guide.html'],
    access: 'Use local Python with hour.csv from Hadi Fanaee-T’s UCI dataset. Credit the source and its CC BY 4.0 license in your report.',
    reference: ['UCI Bike Sharing dataset', 'https://archive.ics.uci.edu/dataset/275/bike+sharing+dataset'],
    months: [
      ['Prediction contract', 'Time series and feature availability in Python', 'Define a forecast made just before each hour begins. List which observations are available and when.', 'Every candidate input has an availability time and all future measurements are excluded.', 'Forecast specification'],
      ['Hourly history', 'Timestamp construction and missing intervals', 'Combine dteday and hr into a time index for the rental count, cnt. Reinsert absent hours as unknown counts and inspect duplicate timestamps.', 'A time difference audit finds no gaps in the rebuilt index and no missing value is silently turned into zero.', 'Prepared series and coverage report'],
      ['A simple benchmark', 'Seasonal persistence and mean absolute error', 'Predict demand using the count from the same hour one week earlier. Reserve the latest month for a final test.', 'Report errors on an earlier validation month and count rows missing the weekly lag.', 'Benchmark script and date boundaries'],
      ['Features with a clock', 'Shifted lags and rolling summaries', 'Add prior-hour demand, past-day average and calendar indicators. Shift observations before calculating averages.', 'Changing a target and all later counts leaves features at that target hour unchanged.', 'Feature builder and leakage test'],
      ['First trained model', 'Regression and preprocessing pipelines', 'Fit a regularized linear model with numeric scaling and categorical hour encoding on past rows.', 'Compare against the weekly benchmark on the exact same validation timestamps.', 'Training pipeline and paired scores'],
      ['Nonlinear behavior', 'Gradient boosting and tree depth', 'Train a shallow boosted tree model. Compare its errors against the linear model during morning rush hours.', 'Show full-day and rush-hour errors for each model with the sample counts.', 'Model comparison notebook'],
      ['Rolling evaluation', 'TimeSeriesSplit and expanding windows', 'Evaluate both models on three successive validation windows before the reserved month.', 'Each training window ends before its validation window and preprocessing is refitted per fold.', 'Fold diagram and score table'],
      ['Useful tuning', 'Validation budgets and selection rules', 'Choose a small parameter grid and a tie-breaking rule favoring simpler models. Track runtime per setting.', 'Every candidate has three fold scores and a documented selection decision.', 'Experiment ledger with frozen settings'],
      ['Likely ranges', 'Quantile regression and coverage', 'Estimate lower and upper demand quantiles around each prediction. Inspect intervals that miss rush-hour peaks.', 'Report observed coverage and average interval width by time of day on validation data.', 'Forecast band plot and calibration notes'],
      ['Local inference', 'Model persistence and input schemas', 'Save your own fitted pipeline with library versions and run it from a local command. Validate required history first.', 'A saved model reproduces five original predictions within a stated tolerance and handles missing history clearly.', 'Prediction command and example input'],
      ['Final test', 'Out-of-time evaluation', 'Evaluate the frozen pipeline on the untouched last month, advancing one hour at a time as actual counts arrive.', 'Report comparable errors, missing predictions and worst hours for the selected model and benchmark.', 'Held-out evaluation report'],
      ['Monitoring replay', 'Delayed labels and distribution shifts', 'Replay the final month as daily batches. Track changes in demand and error as actual counts become available.', 'A missing day triggers a data warning distinct from a high-error warning. Both have documented responses.', 'Monitoring report and retraining guide']
    ]
  },
  {
    title: 'Frontend Developer', category: 'Technology',
    goal: 'Build a responsive museum guide with accessible exhibit pages, shareable filters and a personal tour that stays on the device.',
    resource: ['MDN Learn web development', 'https://developer.mozilla.org/en-US/docs/Learn_web_development'],
    access: 'Use a text editor, a modern browser and a local web server. Create your own sample exhibits or credit openly licensed material.',
    reference: ['W3C accessible interface patterns', 'https://www.w3.org/WAI/ARIA/apg/patterns/'],
    months: [
      ['An exhibit story', 'HTML landmarks and headings', 'Write a museum home page and three short exhibit pages. Include a skip link and clear return paths.', 'With styles disabled, all three exhibits are reachable and each page has a descriptive title.', 'Linked HTML pages'],
      ['Visual hierarchy', 'CSS cascade, custom properties and type', 'Define a small palette, spacing scale and type hierarchy. Use them for captions, room labels and navigation.', 'Normal text has at least 4.5 to 1 contrast and links remain identifiable without color.', 'Stylesheet and component samples'],
      ['A flexible gallery', 'Grid, intrinsic sizing and media queries', 'Lay out exhibit cards in a grid that adapts to the available width and handles long names.', 'At 320, 768 and 1440 pixels, no title is clipped and no page scrolls sideways.', 'Responsive gallery and viewport captures'],
      ['Artwork in context', 'Responsive images and alternative text', 'Add two image sizes per exhibit with captions and reserved image dimensions. Distinguish decorative details from meaningful art.', 'An image load failure leaves each exhibit understandable and the card layout stable.', 'Image manifest and annotated exhibit page'],
      ['Render from records', 'JavaScript arrays and DOM methods', 'Move 12 fictional exhibits into structured records and render cards using text nodes and stable IDs.', 'A title containing angle brackets displays literally and every detail link opens the correct exhibit.', 'Record-driven gallery'],
      ['Find a room', 'Forms, filtering and live regions', 'Add title search, a room selector and a clear action. Announce result counts without moving focus.', 'Combined filters return the expected subset and a zero-match state offers a keyboard-accessible reset.', 'Filter controls and interaction tests'],
      ['A link worth sharing', 'URLSearchParams and browser history', 'Encode the active room and search text in the URL. Restore both on page load and history navigation.', 'Opening a copied URL shows the same results and Back restores the prior selection.', 'Shareable gallery route'],
      ['A closer look', 'Dialog semantics and keyboard focus', 'Add an exhibit preview that opens from a real button and includes a full-page link.', 'Escape closes the preview, keyboard focus stays inside while open and returns to the opener.', 'Accessible preview and keyboard checklist'],
      ['Plan a visit', 'Browser storage and resilient state', 'Let visitors add, remove and reorder stops with buttons. Handle storage refusal with an in-memory tour.', 'A saved tour reloads in order. With storage blocked, edits still work and the limitation is visible.', 'Tour editor and persistence tests'],
      ['Unreliable connections', 'Fetch, response status and recovery', 'Load supplemental exhibit notes on demand. Show loading, empty and retry states while leaving the original page readable.', 'Simulated offline and missing-file responses both allow recovery without duplicate notes.', 'Notes panel and failure-state screenshots'],
      ['Accessibility review', 'Zoom, motion preferences and focus order', 'Walk the tour builder with a keyboard, enlarged text and reduced motion. Fix the first three barriers or document successful checks.', 'All actions remain reachable at 200% zoom and no task depends on animation.', 'Before-and-after review log'],
      ['A visitor walkthrough', 'Browser compatibility and performance profiling', 'Run a full visit from a shared link to a saved tour in two browser engines. Measure image transfer before and after optimization.', 'The same stops survive a reload in both engines and the report shows actual bytes transferred.', 'Static site bundle and visitor demo']
    ]
  },
  {
    title: 'Backend Developer', category: 'Technology',
    goal: 'Implement a local bakery order API that accepts reservations, enforces batch capacity and produces a reliable pickup list.',
    resource: ['FastAPI tutorial', 'https://fastapi.tiangolo.com/tutorial/'],
    access: 'Use Python, FastAPI and SQLite on localhost. Work with fictional orders and pickup codes only. Hosting and payments are unnecessary.',
    reference: ['FastAPI tutorial source examples', 'https://github.com/fastapi/fastapi/tree/master/docs_src'],
    months: [
      ['Order vocabulary', 'HTTP methods, paths and status codes', 'Sketch requests for listing batches, placing an order and looking up a pickup code. Define capacities in whole loaves.', 'Each request has a sample response and at least one documented error condition.', 'Endpoint contract'],
      ['The first service', 'FastAPI path and query parameters', 'Serve sample batches from memory. Add an optional pickup date filter and a single-batch endpoint.', 'A known date returns only its batches, a date without batches returns an empty list and an unknown ID returns 404.', 'Runnable read-only service'],
      ['Order validation', 'Pydantic models in Python', 'Accept a batch ID, quantity and fictional pickup code. Require positive integer quantities and exclude internal notes from replies.', 'Tests reject zero, fractional and missing quantities and verify the public response fields.', 'Order route and validation tests'],
      ['Lasting records', 'SQLite keys and relationships', 'Store batches and orders in related tables. Enable foreign key enforcement and provide a seed command.', 'Restarting the service preserves orders and an order for a missing batch cannot be stored.', 'Schema and seeded database setup'],
      ['The last loaf', 'Transactions and conditional updates', 'Reserve available quantity and insert the order in one transaction. Simulate two customers requesting the last loaf.', 'Exactly one request succeeds, inventory reaches zero and the other receives a conflict response.', 'Capacity guard and concurrency test'],
      ['Safe retries', 'Idempotency keys', 'Associate a client request key with its submitted fields and resulting order. Handle a repeated submission.', 'A matching retry returns the same order without reducing stock twice. Changed fields produce a conflict.', 'Retry contract and replay tests'],
      ['Pickup lifecycle', 'Resource state machines', 'Support cancellation and collection with explicit allowed transitions. Restore stock only on a valid cancellation.', 'Duplicate cancellations leave stock unchanged and a collected order cannot be cancelled.', 'Transition table and endpoint tests'],
      ['Counter view', 'Filtering, ordering and pagination', 'Provide a pickup list grouped by time slot with a stable order ID tie-breaker.', 'A fixed set of 23 orders is returned exactly once across pages of ten.', 'Paginated endpoint and example queries'],
      ['Kitchen totals', 'SQL aggregates and reconciliation', 'Summarize reserved, collected and available quantities per batch. Keep cancelled orders in a separate count.', 'The three active quantities add up to initial capacity after a mixed sequence of requests.', 'Kitchen report and reconciliation test'],
      ['Useful diagnostics', 'Structured logs and request identifiers', 'Assign a request ID to each response. Log route, outcome and elapsed time without recording pickup codes.', 'One validation error and one stock conflict can be traced by ID without revealing request bodies.', 'Diagnostic middleware and sample logs'],
      ['Repeatable checks', 'TestClient and isolated dependencies', 'Give each test its own temporary database. Exercise successful orders, invalid retries and transaction failures.', 'The suite passes in two different execution orders and leaves the development database unchanged.', 'Isolated API test suite'],
      ['Opening morning', 'OpenAPI examples and service setup', 'Document a fresh start, a sold-out batch, a cancellation and a successful replacement order. Include exact example requests.', 'Following the guide on a clean database produces the expected pickup list and final stock totals.', 'Service package and operator walkthrough']
    ]
  },
  {
    title: 'DevOps Engineer', category: 'Technology',
    goal: 'Turn a static site build into a repeatable local release process with automated checks, versioned artifacts and a rehearsed rollback.',
    resource: ['GitHub Actions documentation', 'https://docs.github.com/en/actions'],
    access: 'Use Git, Python and local tools. Write and lint workflow files locally and run each command yourself. Hosted runners and a GitHub account are optional.',
    reference: ['Starter workflows for continuous integration', 'https://github.com/actions/starter-workflows/tree/main/ci'],
    months: [
      ['The build input', 'Git history and project structure', 'Create a small event listing site generated from a CSV file. Keep source records separate from generated HTML.', 'A new checkout produces the expected three listings with a documented command.', 'Versioned sample project'],
      ['One build command', 'Build scripts and exit codes', 'Automate environment checks, input validation and HTML generation. Write output to a dedicated directory.', 'A missing CSV stops the build with a useful message before replacing a working site.', 'Build script and error transcript'],
      ['Quality gates', 'Automated tests and assertions', 'Check dates, duplicate event IDs and broken local links before packaging. Add one failing fixture per rule.', 'All three invalid fixtures stop the pipeline and the clean fixture passes.', 'Test command and fixture collection'],
      ['A workflow file', 'GitHub Actions jobs, steps and triggers', 'Write a workflow for changes to the site. Use the same build and test commands as local development.', 'The local actionlint tool accepts the file and each shell command succeeds from a clean checkout.', 'Workflow YAML and local verification log'],
      ['Parallel work', 'Job dependencies and failure propagation', 'Separate record checks from link checks. Make the packaging job depend on both successful results.', 'A local test harness skips packaging when either check fails independently.', 'Job graph and failure matrix'],
      ['Repeatable builds', 'Dependency pins and deterministic output', 'Record interpreter and tool versions. Sort the event list consistently and remove volatile build times from served pages.', 'Two fresh builds of the same inputs produce byte-for-byte identical HTML.', 'Environment specification and comparison output'],
      ['Reusable assets', 'Caching and invalidation', 'Cache resized event images by source content and requested dimensions. Log cache hits and rebuilds.', 'An unchanged build reuses all images and editing one image refreshes only its derivatives.', 'Cache script and two build logs'],
      ['Release artifacts', 'Archives and manifests', 'Package checked HTML and assets with a version, source revision and file list. Extract the archive in a new directory.', 'The extracted site loads locally and its files match the manifest with no source-only records.', 'Release archive and manifest'],
      ['Local promotion', 'Staging and smoke tests', 'Serve a candidate release locally. Check its home page, a detail page and a missing route before marking it ready.', 'A broken candidate fails the smoke test while the previous local version remains available.', 'Preview script and promotion checklist'],
      ['Returning to service', 'Rollback and recovery targets', 'Keep two local releases side by side. Simulate a faulty layout and switch back to the earlier version.', 'Record recovery time and verify that both the displayed version and event count return to the baseline.', 'Rollback command and drill report'],
      ['Pipeline health', 'Step timing and failure classification', 'Capture elapsed time and status for each step over ten local builds. Include failed builds in the log.', 'Report the slowest median step and separate validation failures from environment errors.', 'Build history and performance chart'],
      ['A release rehearsal', 'Runbooks and release criteria', 'Rehearse a new event release, a rejected invalid update and a rollback using only the written guide.', 'Each case ends with the expected served version. Distinguish local checks from any hosted workflow runs.', 'Release runbook and three-case evidence log']
    ]
  },
  {
    title: 'Data Engineer', category: 'Technology',
    goal: 'Construct a local DuckDB pipeline that turns daily transit logs into auditable route reports and handles late corrections without double counting.',
    resource: ['DuckDB guides', 'https://duckdb.org/docs/stable/guides/overview'],
    access: 'Install DuckDB and its Python client locally. Invent stop and trip records and store the inputs and results on disk.',
    reference: ['DuckDB Python examples', 'https://duckdb.org/docs/stable/clients/python/overview'],
    months: [
      ['Define a stop event', 'Table grain and natural keys', 'Specify route, trip, service day, stop sequence, expected time and observed time for each arrival.', 'Two trips sharing a stop remain distinct, and a return visit on the same trip has a separate key.', 'Event contract and sample rows'],
      ['Daily deliveries', 'CSV ingestion and explicit column types', 'Generate a week of fictional logs including overnight arrivals and a route code with a leading zero. Read them into DuckDB.', 'Row counts match each file, route codes keep their formatting and overnight times retain the correct date.', 'Daily files and ingestion SQL'],
      ['Trace each row', 'Raw tables and load metadata', 'Attach a source filename, row number and batch ID to every imported event. Keep original field values available.', 'Three records chosen from different dates can be traced to their exact source lines.', 'Raw table and lineage query'],
      ['Quarantine errors', 'Safe casts and validation rules', 'Add a malformed time, missing trip code and negative stop sequence. Write rejected rows to a table with reasons.', 'Accepted plus rejected rows equal the original count and all three defects are classified.', 'Validation SQL and rejection report'],
      ['One current record', 'Window functions and version order', 'Rank repeated events by revision and source order. Keep the latest valid observation while preserving earlier rows.', 'Two corrected events each appear once in the current view and their earlier values remain queryable.', 'Current-event view and revision tests'],
      ['Connected tables', 'Dimension keys and join cardinality', 'Create route and stop lookup tables. Join descriptive names to arrivals and flag missing mappings.', 'Enrichment preserves row counts and an unknown stop remains visible in an exception report.', 'Dimension tables and joined view'],
      ['Delay measures', 'Interval arithmetic and percentiles', 'Calculate observed minus scheduled time in minutes. Summarize median and 90th percentile delays by route.', 'Check early, late and overnight arrivals by hand and report missing observations separately.', 'Route metrics SQL and calculation examples'],
      ['Safe replays', 'Idempotent batch processing', 'Write a Python command that registers incoming files, applies transformations and records completion in one transaction.', 'Loading the same batch twice leaves current counts and route metrics unchanged.', 'Loader command and replay test'],
      ['Late corrections', 'Incremental updates and backfills', 'Deliver a correction for a prior service day. Recompute the affected route-day summary without rebuilding unrelated dates.', 'The revised figures match a full recomputation and all unaffected summaries remain identical.', 'Backfill command and comparison table'],
      ['On-disk layout', 'Parquet partitions and query plans', 'Write curated events to Parquet by service date. Compare an all-week query with a one-day filter using EXPLAIN ANALYZE.', 'Both queries agree with database totals and the report records the files scanned for each.', 'Partitioned dataset and plan notes'],
      ['Freshness checks', 'Data quality thresholds', 'Simulate a missing delivery, an empty file and a sharp rise in rejected records. Design a distinct check for each.', 'Each scenario produces a specific warning with a batch date and recommended operator action.', 'Daily quality summary and test logs'],
      ['Recover and hand over', 'Rebuilds and downstream contracts', 'Regenerate the database from the original files in an empty directory. Document how an analyst retrieves a route history.', 'A clean run matches the accepted counts, rejection reasons and corrected route-day metrics.', 'Pipeline package, data dictionary and operator guide']
    ]
  },
  {
    title: 'iOS Developer', category: 'Technology',
    goal: 'Make an offline SwiftUI field journal for observing garden plants, comparing changes over time and exporting a chosen set of notes.',
    resource: ['Apple · Introducing SwiftUI', 'https://developer.apple.com/tutorials/swiftui'],
    access: 'Reading is free. Building requires a compatible Mac and Xcode. Use the iOS Simulator and bundled pictures without a paid developer membership.',
    reference: ['Apple SwiftUI sample apps', 'https://developer.apple.com/tutorials/sample-apps'],
    months: [
      ['First plant card', 'Swift values and SwiftUI views', 'Display a plant name, variety, observation date and bundled illustration in a reusable view.', 'Three distinct sample plants render from the same view in previews and in the simulator.', 'Xcode project with plant cards'],
      ['A garden model', 'Structs, optionals and stable identity', 'Represent plants and dated observations as separate types. Allow a plant to have no observations yet.', 'Two plants sharing a common name retain independent notes and unique identifiers.', 'Model types and preview fixtures'],
      ['Moving between screens', 'Lists and NavigationStack', 'Build a garden list with a detail screen for each plant. Include an empty journal state.', 'Selecting each row opens its matching plant and Back returns to the same list.', 'Navigable journal prototype'],
      ['Capture a note', 'State, bindings and forms', 'Add a sheet for observation date, leaf count and notes. Keep draft values separate until Save.', 'Cancel leaves the journal unchanged and a negative count cannot be saved.', 'Observation editor and validation cases'],
      ['Remember the garden', 'Codable and local file storage', 'Store the journal in the app’s documents directory. Display an actionable error if decoding fails.', 'Relaunching preserves an entry and an unreadable test file remains intact after a failed load.', 'Storage service and recovery test'],
      ['Browse by date', 'Calendar grouping and sorting', 'Group observations by month and order entries newest first. Format dates using the device locale.', 'Entries spanning December and January land in the correct year and month in two locales.', 'Grouped timeline and date fixtures'],
      ['A useful comparison', 'Derived state and missing values', 'Compare the latest two leaf counts for a plant and show the time between them.', 'Increasing, decreasing and unchanged counts read correctly. A single entry explains why a comparison needs two counts.', 'Comparison view and calculation tests'],
      ['Find and favorite', 'Searchable lists and state ownership', 'Add search and a favorites filter. Allow favorite changes from list and detail screens.', 'Both screens reflect each change immediately and favorites survive a relaunch.', 'Filtered garden with synchronized controls'],
      ['A readable journal', 'Dynamic Type and VoiceOver labels', 'Support large accessibility sizes, meaningful reading order and descriptive button labels. Check with Accessibility Inspector.', 'The largest tested size keeps every action reachable and the inspector exposes plant names with their counts.', 'Accessibility audit and revised views'],
      ['Selective export', 'File export and data minimization', 'Offer a preview and export of observations for one plant over a selected date range.', 'Reopening the export shows only selected records, including notes with line breaks and quotation marks.', 'Export action and round-trip fixture'],
      ['Protect the workflow', 'XCTest and UI automation', 'Test persistence and date grouping with temporary files. Automate adding a plant, recording a count and returning to the garden.', 'Two clean runs on the simulator produce the same final count without using existing journal data.', 'Unit and UI test targets'],
      ['Portfolio build', 'Release configuration and device sizing', 'Prepare a self-contained garden demo and test it on small and large simulator profiles with networking unavailable.', 'The walkthrough covers a first entry, a comparison, a relaunch and a selective export on both profiles.', 'Runnable source, simulator recording and feature guide']
    ]
  },
  {
    title: 'Android Developer', category: 'Technology',
    goal: 'Create an offline Android packing planner with reusable trip templates, durable checklists and accessible progress summaries.',
    resource: ['Android Basics with Compose', 'https://developer.android.com/courses/android-basics-compose/course'],
    access: 'Use Android Studio with a supported emulator or an Android device. The course is public and the project needs no Play Store release.',
    reference: ['Official Jetpack Compose samples', 'https://github.com/android/compose-samples'],
    months: [
      ['A packing row', 'Kotlin functions and Compose layouts', 'Build a reusable item row with a name, quantity and checkbox. Preview long labels and larger font sizes.', 'Three item variants display readable quantities and a clear checked state.', 'Compose screen and previews'],
      ['Packing lists', 'Kotlin data classes and collections', 'Represent trips, sections and items with distinct IDs. Populate two example trips with some shared item names.', 'Checking a tent on one trip has no effect on the tent on the other trip.', 'Trip models and sample data'],
      ['Progress that adds up', 'State hoisting and recomposition', 'Display a packed-item count above a scrolling checklist. Derive totals from the item collection.', 'Toggling the last item reaches full completion and an empty list displays a clear starting action.', 'Interactive list and progress display'],
      ['Separate screens', 'Navigation in Compose', 'Navigate from trip list to checklist to item editor by ID. Define a fallback when a trip has been removed.', 'Back returns to the expected trip and an unknown ID shows a recovery action.', 'Navigation graph and route tests'],
      ['Edit without surprises', 'Text fields and form validation', 'Add name and quantity editing with inline error feedback. Keep changes local until confirmation.', 'Blank names and zero quantities cannot be saved. Cancel restores the original item.', 'Validated item form'],
      ['Rotation and drafts', 'ViewModel and saved state', 'Move screen state into a ViewModel and preserve an unfinished item draft during recreation.', 'Rotating mid-edit keeps the draft and saving after rotation creates only one item.', 'State holder and recreation test'],
      ['A durable checklist', 'Room entities, keys and queries', 'Store trips and items in a local Room database. Read items by trip ID and update packed status.', 'Closing and reopening the app restores the correct two trips and packed flags.', 'Room schema and persistence tests'],
      ['Responsive updates', 'Coroutines and Flow', 'Expose database changes as a stream of screen states. Handle loading, empty and error cases separately.', 'Adding an item from the editor refreshes the visible count without a manual reload.', 'Repository and state-transition tests'],
      ['Templates', 'Database transactions and copying records', 'Turn an existing list into a reusable trip template. Start each new trip with fresh IDs and cleared checkmarks.', 'Editing a generated trip leaves the template and the original trip unchanged.', 'Template picker and independence tests'],
      ['Every screen size', 'Adaptive layouts and window size', 'Show a trip list and detail pane together on wide screens. Preserve selection when returning to a narrow screen.', 'Resize the emulator across two layouts without losing the chosen trip or packing status.', 'Two layouts and resize walkthrough'],
      ['Screen reader access', 'Compose semantics and TalkBack', 'Group each checkbox with its label and announce the packed state. Offer visible alternatives to swipe actions.', 'Using TalkBack, a tester can select a trip, pack an item and correct an entry without guessing icons.', 'Accessibility test script and fixes'],
      ['Ready for a trip', 'Instrumented tests and debug builds', 'Rehearse an entire trip setup in airplane mode, including template creation, packing and a restart.', 'The same workflow passes on two device or emulator profiles and ends with identical stored counts.', 'Debug build, automated checks and demo guide']
    ]
  },
  {
    title: 'Cloud Engineer', category: 'Technology',
    goal: 'Operate a small exhibition website on a local Kubernetes cluster, measure its behavior under change and practice recovering a failed rollout.',
    resource: ['Kubernetes Basics', 'https://kubernetes.io/docs/tutorials/kubernetes-basics/'],
    access: 'Use a local cluster such as minikube with a supported container runtime and kubectl. The labs need local memory and disk space but no cloud subscription.',
    reference: ['Kubernetes example applications', 'https://github.com/kubernetes/examples'],
    months: [
      ['A local cluster', 'Nodes, namespaces and contexts', 'Start a disposable single-node cluster and create a dedicated exhibit namespace. Record the context before making changes.', 'A status check identifies the intended local node, namespace and available resources.', 'Cluster setup guide and architecture sketch'],
      ['A first workload', 'Pods and Deployments', 'Serve a small page from a versioned web server image through a Deployment. Access it on localhost with port forwarding.', 'The page loads and the requested and ready replica counts match.', 'Deployment manifest and local preview'],
      ['A stable address', 'Services, labels and selectors', 'Expose the pods internally with a ClusterIP Service. Route a test request through the Service to the page.', 'The Service selects the intended pods and a replacement pod becomes reachable through the same Service name.', 'Service manifest and routing diagram'],
      ['Configuration changes', 'ConfigMaps and volume mounts', 'Mount a fictional exhibit timetable from a ConfigMap. Roll out a second schedule without rebuilding the image.', 'The served timetable changes after the update and the image identifier stays the same.', 'Configuration files and update procedure'],
      ['Traffic readiness', 'Readiness probes and endpoints', 'Add an HTTP readiness check for a required page. In a test copy, point the check at a missing file.', 'The bad copy stays out of ready endpoints and joins them after the file path is corrected.', 'Probe manifest and endpoint timeline'],
      ['Capacity planning', 'Resource requests and limits', 'Record node capacity and assign modest CPU and memory requests to the web pods. Estimate room for additional copies.', 'Calculate the combined requests for one, two and three replicas and compare with allocatable capacity.', 'Capacity worksheet and resource settings'],
      ['Scale out', 'Replica counts and scheduling', 'Scale the local Deployment up and down within the calculated budget. Record pod readiness during each transition.', 'The Service endpoint count follows the ready replicas and returns to its original value.', 'Scaling log and operator commands'],
      ['A staged update', 'Rolling updates and availability', 'Run two replicas and update the page version gradually. Send low-rate requests to the local Service during the change.', 'Record old and new version responses, any failed requests and rollout duration.', 'Release timeline and observations'],
      ['Find the signal', 'Events, status conditions and logs', 'Diagnose a staged configuration with an incorrect mount name. Compare the observed status with a working deployment.', 'Identify the precise mismatch from events and confirm normal readiness after the correction.', 'Annotated troubleshooting record'],
      ['Roll back', 'Revision history and recovery objectives', 'Introduce an invalid readiness path in a new Deployment revision. Revert to the last healthy revision.', 'Both replicas serve the previous version again and a timed recovery check meets or explains the chosen target.', 'Rollback playbook and timing results'],
      ['Rebuild from files', 'Declarative configuration and drift', 'Recreate the exhibit in a second local namespace from versioned manifests. Compare it with the original installation.', 'Both copies return the same schedule and an intentional replica difference is detected in review.', 'Reusable manifests and drift checklist'],
      ['Operations handoff', 'Service objectives and lab cleanup', 'Run a complete local installation, update and recovery drill. Document how to stop the disposable cluster and reclaim its resources.', 'A fresh rehearsal verifies the correct page after each phase and ends with the lab stopped.', 'Operations portfolio and measured service report']
    ]
  },
  {
    title: 'Blockchain Developer', category: 'Technology',
    goal: 'Create a simulated exhibition registry that records fictional objects, tracks gallery transfers and reconstructs a timeline from events.',
    resource: ['Solidity · Introduction to smart contracts', 'https://docs.soliditylang.org/en/stable/introduction-to-smart-contracts.html'],
    access: 'Use the in-browser Remix VM and its simulated accounts only. Keep all records fictional. No external wallet, token purchase or live network is needed.',
    reference: ['Remix deployment and interaction guide', 'https://remix-ide.readthedocs.io/en/latest/run.html'],
    months: [
      ['When a ledger helps', 'Shared state and ordinary databases', 'Compare a registry shared between imaginary galleries with a single curator’s spreadsheet. Identify which facts still require human confirmation.', 'Explain two tradeoffs and one case where a simple database is sufficient.', 'Design memo with scope limits'],
      ['A simulated record', 'Solidity state variables and view functions', 'In Remix VM, compile a tiny registry that stores and returns one fictional exhibit code. Record compiler settings.', 'A read returns the initial code and a subsequent update is visible in the same simulation.', 'Contract source and local run notes'],
      ['Object catalog', 'Structs, mappings and identifiers', 'Represent each exhibit with an ID, short label and current gallery code. Distinguish unknown entries from valid records.', 'Two items can share a label but a duplicate ID is refused without altering the first record.', 'Registration functions and test cases'],
      ['Curator roles', 'Application roles and caller identity', 'Use two simulated curator accounts and one observer. Specify who can register an object and who may read its record.', 'The observer can view a record while only the designated curator can register a new object.', 'Role table and simulated interaction log'],
      ['Transfer requests', 'Enums and state transitions', 'Allow the current gallery to propose a destination. Keep current and proposed locations separate until acceptance.', 'A pending move preserves the original location and a second proposal cannot replace it silently.', 'Transfer state diagram and proposal function'],
      ['Delivery confirmation', 'Function preconditions and cancellation', 'Let the named recipient confirm receipt or the sender cancel an outstanding request. Clear pending fields in either case.', 'One accepted and one cancelled transfer end with the correct gallery codes and no pending request.', 'Acceptance and cancellation scenarios'],
      ['Event history', 'Event fields and transaction receipts', 'Emit a record for registration, proposal, cancellation and acceptance. Include the object ID and relevant gallery codes.', 'A reader can reconstruct a two-gallery journey from the simulated receipts in order.', 'Event schema and annotated receipts'],
      ['An exhibit viewer', 'Contract interfaces and read calls', 'Use the compiled interface in a local Remix script to look up an object. Present its label, current location and pending destination.', 'The viewer distinguishes an absent object, a stationary object and one awaiting receipt.', 'Lookup script and three sample outputs'],
      ['Repeatable scenarios', 'Contract tests and independent fixtures', 'Write tests for registration, successful transfers, cancellations and ordinary invalid requests using a fresh registry for each scenario.', 'At least six checks pass in any order and each starts from a documented state.', 'Local test suite and results'],
      ['Storage choices', 'Transaction cost estimates and data modeling', 'Compare storing a short exhibit code with storing a longer title in a separate test version. Observe simulated gas use.', 'Use identical compiler settings and report the units for three example lengths without assigning a cash price.', 'Measurement table and design decision'],
      ['Reconcile the archive', 'Event replay and state comparisons', 'Rebuild the current location of each exhibit from a saved event list. Compare with direct reads from the contract.', 'All five example objects reconcile, and a deliberately incomplete event list produces a visible discrepancy.', 'Reconciliation script and exception report'],
      ['Gallery handoff', 'Reproducibility and provenance limits', 'Recreate the gallery demo in a fresh Remix VM session. Explain why recording a transfer cannot independently prove physical delivery.', 'The walkthrough registers an item, cancels one move, completes another and verifies the resulting timeline.', 'Local demonstration project and limitations note']
    ]
  },
  {
    title: 'Game Developer', category: 'Technology',
    goal: 'Create Lantern Garden, an original top-down game where a beetle carries light between flowers before the garden falls dark.',
    resource: ['Godot · Your first 2D game', 'https://docs.godotengine.org/en/stable/getting_started/first_2d_game/index.html'],
    access: 'Use the free Godot editor and GDScript. Draw original shapes and use visual cues throughout. A desktop build needs matching export templates.',
    reference: ['Godot 2D demo projects', 'https://github.com/godotengine/godot-demo-projects/tree/master/2d'],
    months: [
      ['A light delivery', 'Scenes, nodes and the game loop', 'Sketch one garden, a beetle, a lantern and three flowers. Assemble the first scene from simple original shapes.', 'A player can identify the starting point, light source and three destinations from a still frame.', 'Scene tree and one-page rules'],
      ['Steer the beetle', 'Input actions and physics steps', 'Add eight-direction movement using normalized input and a configurable speed. Support arrows and a second key layout.', 'Straight and diagonal movement cover the same distance over equal time within a declared tolerance.', 'Player scene and movement test'],
      ['Garden boundaries', 'Collision shapes and layers', 'Add pond edges, stones and the outer wall. Leave at least two routes to the farthest flower.', 'The beetle cannot cross solid scenery and reaches all destinations from spawn.', 'Playable garden and collision map'],
      ['Carry a spark', 'Area signals and state flags', 'Make the lantern grant one spark. Delivering it lights a flower and returns the beetle to an empty state.', 'Repeated overlap cannot award two sparks or light a flower twice.', 'Pickup and delivery scenes'],
      ['A complete round', 'Timers and win conditions', 'Count remaining flowers and daylight. End the round when every flower is lit or daylight runs out.', 'A win and a timeout each display the correct outcome once and freeze play.', 'Round controller and outcome screens'],
      ['A moving shadow', 'Path following and predictable behavior', 'Create a drifting shadow that dims a carried spark. Preview its route with a visible ground pattern.', 'A player can anticipate the crossing and use an alternate route without losing the spark.', 'Shadow scene and route sketch'],
      ['Visual feedback', 'Tween animation and redundant cues', 'Change the beetle silhouette while carrying light. Give lit flowers a distinct shape and an optional glow animation.', 'A grayscale capture and a reduced-motion run both communicate carrying and delivery states.', 'State illustrations and motion toggle'],
      ['Teach by playing', 'Onboarding and level sequencing', 'Build a first garden that teaches pickup and delivery before introducing shadows in the next garden.', 'A fresh playthrough reaches the second level without opening an instruction screen and offers a hint after delay.', 'Two linked levels and onboarding notes'],
      ['Fair difficulty', 'Playtesting and level metrics', 'Record route times, spark losses and missed turns across five trial runs. Adjust one obstacle or timer at a time.', 'Compare before and after runs and justify one change using the recorded observations.', 'Playtest log and revised level'],
      ['Pause and retry', 'Scene lifecycle and input focus', 'Support keyboard pause, resume, restart and return to the garden selector. Reset round-specific state on restart.', 'Ten consecutive restarts leave one active timer and no previously lit flowers.', 'Menu scenes and restart checklist'],
      ['Save a garden', 'Local save files and settings', 'Store unlocked gardens, preferred controls and reduced-motion settings. Handle a missing or unreadable save gracefully.', 'A relaunch restores progress and a broken test file offers a clear recovery choice.', 'Save manager and recovery test'],
      ['A playable release', 'Export presets and playability checks', 'Export a desktop build with controls, original art credits and a short challenge mode. Test outside the editor.', 'A clean launch supports starting, winning, losing, restarting and quitting without the editor running.', 'Playable build, source project and test notes']
    ]
  }
];
