/* Welcome / thank-you page. Shows the celebration and tour only after the membership service confirms a paid plan.
   A plan query parameter never decides what is unlocked. Membership status does not confirm a new payment. */
(function () {
  'use strict';
  const P = window.FYNXPlan;
  const $ = id => document.getElementById(id);
  const show = id => { for (const s of ['wlChecking', 'wlPending', 'wlGuest', 'wlWelcome']) $(s).hidden = s !== id; };
  if (!P) { show('wlPending'); return; }
  const TOURS = {
    starter: [
      ['Your Pro workspace', 'Journal intelligence, the position risk planner, scenario comparison, trading process review, CSV export and research watchlists are now open in Pro tools. Save up to 25 workspaces.', 'Open Pro tools', '/pro?tool=analytics#workbench', 'PRO TOOLS'],
      ['Read Intelligence', 'Follow a headline through reported facts, market data and the next events to watch.', 'Read Intelligence', '/intelligence/', 'READING'],
      ['Plan every trade', 'Size positions from your stop and account risk before you enter, then compare scenarios side by side.', 'Open position risk', '/pro?tool=risk#workbench', 'RISK'],
      ['Review your process', 'Your Journal now feeds analytics and process reviews. Record trades, then let the review show what is working.', 'Open the Journal', '/journal', 'JOURNAL']
    ],
    plus: [
      ['Terminal Markets', 'Pin your markets, compare price moves and change the SPY chart window.', 'Open Markets', '/terminal', 'MARKETS'],
      ['FYNX Intelligence', 'Read the full market context behind the headlines.', 'Explore Intelligence', '/intelligence/', 'READING'],
      ['Stress test your portfolio', 'Your seventh Pro tool shows how separate positions affect the whole account under price shocks.', 'Open stress testing', '/pro?tool=portfolio#workbench', 'PRO TOOLS']
    ],
    pro: [
      ['No more limits', 'Every analysis, backtest and AI forecast in the Terminal is unlimited. Run as many ideas as you can think of.', 'Open the STRATEGY desk', '/terminal?desk=strategy', 'UNLIMITED'],
      ['The QUANT desk', 'Live order flow, the panic detector, Monte Carlo VaR, volatility, seasonality, factor and momentum labs on one screen.', 'Open the QUANT desk', '/terminal?desk=quant', 'QUANT LAB'],
      ['Drawdown simulation', 'Your eighth Pro tool runs 500 simulated paths to show the drawdowns your rules could produce before you commit risk.', 'Open drawdown simulation', '/pro?tool=simulation#workbench', 'PRO TOOLS'],
      ['Unlimited Kronos AI forecasts', 'Run the open-source Kronos foundation model on any market as often as you like, including the larger Kronos-small and 32-path forecast ranges.', 'Open Kronos', '/terminal#kronos', 'AI'],
      ['Strategy research loop', 'Backtest in plain English, optimise portfolios and check forecasts out of sample, as often as you like.', 'Open the backtester', '/terminal#btest', 'BACKTEST'],
      ['Keep everything', 'Save up to 500 workspaces and come back to any analysis from any device you sign in on.', 'Open Pro tools', '/pro?tool=analytics#workbench', 'WORKSPACES']
    ]
  };
  const LEADS = {
    starter: 'Your Essential plan is active. Your FYNX briefs, Intelligence and six Pro tools are ready.',
    plus: 'Your Plus plan is active. Explore Terminal Markets, your reading membership and seven Pro tools.',
    pro: 'Your Professional plan is active. You can now use the full web Terminal and all eight Pro tools.'
  };
  let step = 0, steps = [], activeMembership = null;
  function paintAllowance() {
    const tier = activeMembership?.tier;
    $('wlToday').textContent = tier === 'pro' ? 'Full Terminal' : tier === 'plus' ? 'Terminal Markets' : 'Reading and six Pro tools';
  }
  function renderStep() {
    const host = $('wlSteps'); host.replaceChildren();
    host.setAttribute('role', 'tabpanel');
    host.setAttribute('aria-labelledby', 'wlStepTab' + step);
    host.tabIndex = 0;
    const [title, text, cta, href, tag] = steps[step];
    const d = document.createElement('div'); d.className = 'wl-step';
    const num = document.createElement('div'); num.className = 'num'; const nb = document.createElement('b'); nb.textContent = String(step + 1).padStart(2, '0'); num.append(nb, '/' + String(steps.length).padStart(2, '0'));
    const body = document.createElement('div');
    const t = document.createElement('span'); t.className = 'tag'; t.textContent = tag;
    const h = document.createElement('h3'); h.textContent = title;
    const p = document.createElement('p'); p.textContent = text;
    const a = document.createElement('a'); a.className = 'wl-btn'; a.href = href; a.textContent = cta + ' →';
    body.append(t, h, p, a); d.append(num, body); host.append(d);
    $('wlDots').querySelectorAll('button').forEach((b, i) => { b.classList.toggle('on', i === step); b.setAttribute('aria-selected', String(i === step)); b.tabIndex = i === step ? 0 : -1; });
    $('wlPrev').disabled = step === 0;
    $('wlNext').textContent = step === steps.length - 1 ? $('wlStart').textContent : 'Next →';
  }
  function paintMembership(membership) {
    const owner = membership.tier === 'pro' && membership.owner === true;
    $('wlPlan').textContent = owner ? P.OWNER_LABEL : P.NAMES[membership.tier];
    $('wlPrice').textContent = owner ? 'Lifetime · complimentary' : membership.tester ? 'Complimentary test access' : membership.subscription?.cents ? '$'+(membership.subscription.cents/100).toFixed(2)+' / '+membership.subscription.interval : P.PRICES[membership.tier] + (membership.tier==='starter'?' / week':' / month');
  }
  function welcome(membership) {
    const {tier, uid} = membership;
    activeMembership = {tier, uid};
    show('wlWelcome');
    const name = P.NAMES[tier];
    document.title = `FYNX Finance World | Welcome to ${name}`;
    $('wlKick').textContent = `${name.toUpperCase()} MEMBERSHIP ACTIVE`;
    $('wlTitle').textContent = `Thank you. Welcome to FYNX ${name}.`;
    $('wlLead').textContent = LEADS[tier];
    paintMembership(membership);
    paintAllowance();
    const perks = $('wlPerks'); perks.replaceChildren();
    P.PERKS[tier].forEach((x, i) => { const li = document.createElement('li'); li.textContent = x; li.style.animationDelay = (i * 90) + 'ms'; perks.append(li); });
    $('wlStart').href = tier === 'starter' ? '/pro?tool=analytics#workbench' : tier === 'pro' ? '/terminal?desk=strategy' : '/terminal';
    $('wlStart').textContent = tier === 'starter' ? 'Open your Pro workspace →' : 'Open your Terminal →';
    // Only offer the page that led to checkout once the member is verified.
    try {
      const item = JSON.parse(sessionStorage.getItem('fynx.plan.return'));
      sessionStorage.removeItem('fynx.plan.return');
      if (item?.path && Number.isFinite(item.at) && item.at <= Date.now() && Date.now()-item.at < 3600000) {
        const url = new URL(item.path, location.origin);
        const terminal = /^\/terminal(?:\.html)?$/.test(url.pathname) && tier !== 'starter';
        const story = /^\/(?:[a-z]{2}(?:-[A-Za-z]+)?\/)?(?:intelligence\/|news\/article(?:\.html)?$)/.test(url.pathname);
        if (url.origin === location.origin && (terminal || story)) {
          $('wlStart').href = url.pathname + url.search + url.hash;
          $('wlStart').textContent = story ? 'Continue reading →' : 'Return to Terminal →';
        }
      }
    } catch {}
    steps = TOURS[tier]; step = 0;
    const dots = $('wlDots'); dots.replaceChildren();
    dots.setAttribute('aria-label', 'Membership tour steps');
    steps.forEach(([title], i) => { const b = document.createElement('button'); b.type = 'button'; b.id = 'wlStepTab' + i; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'wlSteps'); b.setAttribute('aria-label', 'Tour step ' + (i + 1) + ': ' + title); b.addEventListener('click', () => { step = i; renderStep(); }); dots.append(b); });
    renderStep();
    try { localStorage.setItem('fynx.welcome.seen', tier); } catch (_) {}
  }
  // Tour step tabs: Left/Right/Home/End move between steps (standard tab-list keys).
  $('wlDots').addEventListener('keydown', e => {
    if (!steps.length) return;
    const to = {ArrowLeft: step - 1, ArrowRight: step + 1, Home: 0, End: steps.length - 1}[e.key];
    if (to === undefined) return;
    e.preventDefault(); step = (to + steps.length) % steps.length; renderStep();
    $('wlDots').querySelectorAll('button')[step].focus();
  });
  $('wlPrev').addEventListener('click', () => { if (step > 0) { step--; renderStep(); } });
  $('wlNext').addEventListener('click', () => { if (step < steps.length - 1) { step++; renderStep(); } else location.href = $('wlStart').href; });
  $('wlTourBtn').addEventListener('click', () => $('wlTour').scrollIntoView({behavior: 'smooth', block: 'start'}));
  // Usage synchronization completes after membership verification. Track identity
  // even while checking: an old response must not reopen a tour after an auth change.
  let latest = null, verification = null;
  const identity = s => s?.signedIn && typeof s.uid === 'string' && s.uid ? s.uid : null;
  const membershipView = s => s?.signedIn ? 'wlPending' : 'wlGuest';
  P.onChange(s => {
    const previous = latest;
    latest = s;
    if (verification?.bound && identity(s) !== verification.uid) {
      verification = null;
      show(membershipView(s));
      return;
    }
    if (!activeMembership) {
      if (!verification && previous && identity(previous) !== identity(s)) show(membershipView(s));
      return;
    }
    if (!s.signedIn || s.verified !== true || s.uid !== activeMembership.uid || s.tier !== activeMembership.tier) {
      activeMembership = null;
      show(membershipView(s));
      return;
    }
    // Owner access and a paid Professional subscription share the same tier.
    // Refresh the displayed billing label even when the tier and account stay the same.
    paintMembership(s);
    paintAllowance();
  });
  async function check() {
    const attempt = {bound: false, uid: null};
    verification = attempt;
    activeMembership = null;
    show('wlChecking');
    const current = () => verification === attempt;
    const finish = id => {
      if (!current()) return;
      verification = null;
      show(id);
    };
    try {
      const initial = await P.ready();
      if (!current()) return;
      // ready() is a cached promise; a newer auth event takes precedence on retry.
      const s = latest || initial;
      if (!latest) latest = s;
      if (!s?.signedIn) { finish('wlGuest'); return; }
      const uid = identity(s);
      if (!uid) { finish('wlPending'); return; }
      attempt.uid = uid;
      attempt.bound = true;
      for (let i = 0; i < 6; i++) {
        if (!current()) return;
        const before = latest;
        const r = await P.refresh();
        if (!current()) return;
        if (!r?.signedIn) { finish('wlGuest'); return; }
        if (identity(r) !== uid) { finish('wlPending'); return; }
        // If an event arrived during the request, its membership must agree with
        // the response. Never use a stale paid result after a newer revocation.
        const confirmed = latest !== before ? latest : r;
        if (r.verified === true && confirmed?.verified === true &&
            identity(confirmed) === uid && confirmed.tier === r.tier &&
            (confirmed.owner === true) === (r.owner === true) &&
            ['starter', 'plus', 'pro'].includes(r.tier)) {
          welcome(confirmed);
          verification = null;
          return;
        }
        await new Promise(res => setTimeout(res, 2500));
      }
      finish('wlPending');
    } catch (_) {
      finish('wlPending');
    }
  }
  $('wlRetry').addEventListener('click', check);
  check();
})();
