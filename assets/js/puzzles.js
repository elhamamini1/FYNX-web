/* FYNX Puzzles & Games: a daily challenge, word clues, finance trivia, market math, sudoku and a crossword (crossword.js), with difficulty
   levels, scoring and progress saved in this browser. Everything is original; answers are checked locally. */
(function (root) {
  'use strict';
  const KEY = 'fynx.puzzles.v1';

  /* ---------- seeded randomness, so a day's puzzles are the same for everyone ---------- */
  function hash(text) { let h = 2166136261; for (const c of String(text)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) {
    let a = typeof seed === 'number' ? seed >>> 0 : hash(seed);
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const pick = (r, list) => list[Math.floor(r() * list.length)];
  function shuffle(r, list) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const localDay = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  function prevDay(day) { const d = new Date(day + 'T12:00:00'); d.setDate(d.getDate() - 1); return localDay(d); }

  // Original seeded word-search grid. Each word is placed horizontally, vertically or diagonally.
  function wordSearch(seed) {
    const random = rng(seed), size = 10, grid = Array(size * size).fill(''), placements = [];
    const words = shuffle(random, WORDS.filter(w => w.answer.length <= 9));
    const directions = [[0,1],[1,0],[1,1],[1,-1],[0,-1],[-1,0],[-1,-1],[-1,1]];
    for (const {answer} of words) {
      const candidates = [];
      for (let row=0; row<size; row++) for(let col=0; col<size; col++) for(const [dr,dc] of directions) {
        const cells = Array.from(answer, (_,i)=>[row+i*dr,col+i*dc]);
        if(cells.every(([y,x],i)=>y>=0&&y<size&&x>=0&&x<size&&(!grid[y*size+x]||grid[y*size+x]===answer[i]))) candidates.push(cells.map(([y,x])=>y*size+x));
      }
      if (!candidates.length) continue;
      const cells=pick(random,candidates);
      cells.forEach((cell,i)=>grid[cell]=answer[i]);
      placements.push({answer,cells});
      if(placements.length===6) break;
    }
    for(let i=0;i<grid.length;i++) if(!grid[i]) grid[i]=String.fromCharCode(65+Math.floor(random()*26));
    return {size,grid,placements};
  }
  function cipherPuzzle(seed) {
    const random=rng(seed), item=pick(random,WORDS);
    const shift=1+Math.floor(random()*25);
    return {...item,shift,encoded:Array.from(item.answer,c=>String.fromCharCode(65+(c.charCodeAt(0)-65+shift)%26)).join('')};
  }

  /* ---------- content ---------- */
  const WORDS = [
    ['BOND', 'A debt security issued by a company or government.'], ['YIELD', 'Income from an investment expressed as a percentage of its price.'],
    ['EQUITY', 'Ownership interest in a company.'], ['INDEX', 'A measure tracking the value of a basket of securities.'],
    ['ASSET', 'Something of value that is owned and can provide future benefit.'], ['SPREAD', 'The difference between the bid and ask prices.'],
    ['HEDGE', 'A position taken to offset the risk of another.'], ['TARIFF', 'A tax on imported goods.'],
    ['COUPON', 'The periodic interest payment on a bond.'], ['MARGIN', 'Collateral a trader deposits with a broker to open a leveraged position.'],
    ['BUDGET', 'A plan for income and spending over a period.'], ['PREMIUM', 'The price paid for an option contract.'],
    ['DEFICIT', 'When spending exceeds revenue over a period.'], ['CAPITAL', 'Money or assets used to fund a business or investment.'],
    ['DIVIDEND', 'A distribution of a company’s earnings to its shareholders.'], ['MATURITY', 'The date when a bond’s principal is repaid.'],
    ['LEVERAGE', 'Using borrowed money to increase the size of a position.'], ['SOLVENCY', 'The ability to meet long-term financial obligations.'],
    ['INFLATION', 'A sustained increase in the general price level.'], ['LIQUIDITY', 'How easily an asset can be traded without moving its price.'],
    ['RECESSION', 'A significant, widespread decline in economic activity lasting more than a few months.'],
    ['PORTFOLIO', 'The collection of investments someone holds.'], ['ARBITRAGE', 'Profiting from a price difference for the same asset in different markets.'],
    ['COLLATERAL', 'An asset pledged to secure a loan.'], ['VOLATILITY', 'How much a price moves up and down over time.']
  ].map(([answer, clue]) => ({answer, clue, level: answer.length <= 6 ? 'easy' : answer.length <= 8 ? 'medium' : 'hard'}));

  // [level, question, correct answer, wrong answers..., explanation]
  const TRIVIA = [
    ['easy', 'What does “IPO” stand for?', 'Initial public offering', ['Internal profit objective', 'Indexed portfolio option', 'International price order'], 'An IPO is the first sale of a company’s shares to the public.'],
    ['easy', 'What does “ETF” stand for?', 'Exchange-traded fund', ['Equity transfer fee', 'Estimated tax filing', 'Electronic trade feed'], 'An ETF is a fund whose shares trade on an exchange like a stock.'],
    ['easy', 'When interest rates rise, prices of existing fixed-rate bonds generally…', 'Fall', ['Rise', 'Stay the same', 'Double'], 'New bonds pay more, so older bonds with lower coupons are worth less.'],
    ['easy', 'Which institution sets US monetary policy?', 'The Federal Reserve', ['The US Treasury', 'The SEC', 'Congress’s budget office'], 'The Federal Reserve’s FOMC sets the federal funds rate target.'],
    ['easy', 'What is a dividend?', 'A payment of company earnings to shareholders', ['A fee charged by a broker', 'A type of government bond', 'A loan to a company'], 'Companies may pay part of their profits to shareholders as dividends.'],
    ['easy', 'What does diversification mean for an investor?', 'Spreading money across different investments to reduce risk', ['Buying only one stock you trust', 'Selling everything when prices fall', 'Borrowing to invest more'], 'Holding assets that do not all move together lowers the impact of any one loss.'],
    ['easy', 'A “bull market” describes…', 'Prices rising over a sustained period', ['Prices falling sharply', 'A market closed for a holiday', 'Trading in farm commodities'], 'Bull markets are long periods of rising prices; bear markets are the opposite.'],
    ['easy', 'What does GDP measure?', 'The value of goods and services an economy produces in a period', ['The government’s total debt', 'The number of people employed', 'The average stock price'], 'Gross domestic product is the broadest measure of economic output.'],
    ['easy', 'What is the currency of Japan?', 'Yen', ['Yuan', 'Won', 'Ringgit'], 'The yuan is China’s, the won is South Korea’s and the ringgit is Malaysia’s.'],
    ['easy', 'Which US index measures changes in prices paid by consumers?', 'Consumer Price Index', ['Purchasing Managers’ Index', 'Producer Volume Index', 'Retail Earnings Index'], 'The Bureau of Labor Statistics publishes the CPI every month.'],
    ['easy', 'A bear market is commonly defined as a fall of at least how much from a recent high?', '20%', ['5%', '10%', '50%'], 'A 10% drop is usually called a correction; 20% or more, a bear market.'],
    ['medium', 'How many scheduled meetings does the FOMC normally hold each year?', '8', ['4', '6', '12'], 'The Federal Open Market Committee meets eight times a year and can also meet unscheduled.'],
    ['medium', 'Which ratio divides a share price by earnings per share?', 'Price-to-earnings (P/E)', ['Debt-to-equity', 'Current ratio', 'Dividend payout ratio'], 'The P/E ratio shows how much investors pay for each dollar of earnings.'],
    ['medium', 'One basis point equals…', '0.01 percentage point', ['1 percentage point', '0.1 percentage point', '10 percentage points'], 'A move from 4.00% to 4.25% is 25 basis points.'],
    ['medium', 'If EUR/USD is quoted at 1.10, then…', 'One euro costs 1.10 US dollars', ['One dollar costs 1.10 euros', 'The euro fell 10%', 'The dollar rose 10%'], 'In a currency pair, the first currency is priced in units of the second.'],
    ['medium', 'Market capitalization equals…', 'Share price × shares outstanding', ['Revenue × profit margin', 'Assets − liabilities', 'Earnings × dividend'], 'Market cap is what the market values all of a company’s shares at.'],
    ['medium', 'Which US agency regulates securities markets?', 'The Securities and Exchange Commission', ['The Federal Deposit Insurance Corporation', 'The Internal Revenue Service', 'The Bureau of Labor Statistics'], 'The SEC oversees exchanges, brokers and public-company disclosure.'],
    ['medium', 'Short selling involves…', 'Selling borrowed shares and buying them back later', ['Holding shares for less than a day', 'Selling shares below their book value', 'Buying shares with a short-term loan'], 'A short seller profits if the price falls before the shares are bought back.'],
    ['medium', 'An inverted yield curve means…', 'Short-term yields are higher than long-term yields', ['Long-term yields are higher than short-term yields', 'All yields are negative', 'Bond prices are rising'], 'Normally longer loans pay more; an inversion reverses that.'],
    ['medium', 'In a price quote, the spread is…', 'The difference between the bid and ask', ['The day’s high minus its low', 'The broker’s annual fee', 'The change since yesterday'], 'You buy at the ask and sell at the bid, so the spread is a trading cost.'],
    ['medium', 'What does M2 measure?', 'A broad measure of the money supply', ['Two-month inflation', 'Mortgage approvals', 'Manufacturing output'], 'M2 includes cash, checking and savings deposits and other near-money.'],
    ['medium', 'What does EBITDA leave out of earnings?', 'Interest, taxes, depreciation and amortization', ['Revenue, costs and dividends', 'Salaries and rent', 'Inventory and receivables'], 'EBITDA approximates operating profit before financing and accounting charges.'],
    ['hard', 'Which price index does the Federal Reserve use for its 2% inflation goal?', 'PCE price index', ['CPI', 'PPI', 'GDP deflator'], 'The Fed states its goal in terms of the personal consumption expenditures price index.'],
    ['hard', 'Basel III sets standards for…', 'Bank capital and liquidity', ['Stock exchange listing rules', 'Corporate tax rates', 'Accounting for leases'], 'The Basel Committee’s framework sets minimum capital and liquidity for banks.'],
    ['hard', 'A bond’s duration measures…', 'How sensitive its price is to interest-rate changes', ['How long until its first coupon', 'Its credit rating', 'How often it trades'], 'Higher duration means larger price moves when rates change.'],
    ['hard', 'The Sharpe ratio measures…', 'Excess return per unit of volatility', ['Total return per year', 'Dividends per share', 'Debt per unit of equity'], 'It divides return above the risk-free rate by the standard deviation of returns.'],
    ['hard', 'In options, theta measures…', 'How an option’s value changes as time passes', ['Sensitivity to the underlying price', 'Sensitivity to volatility', 'Sensitivity to interest rates'], 'Delta, vega and rho cover price, volatility and rates.'],
    ['hard', 'Quantitative easing is when a central bank…', 'Buys large amounts of securities to lower longer-term rates', ['Raises reserve requirements', 'Sells gold reserves', 'Caps government spending'], 'QE expands the central bank’s balance sheet to ease financial conditions.'],
    ['hard', 'A covered call means…', 'Owning shares and selling call options on them', ['Buying calls and puts at the same strike', 'Selling calls without owning the shares', 'Buying a call with borrowed money'], 'The shares “cover” the obligation to deliver if the call is exercised.'],
    ['hard', 'A futures market is in contango when…', 'Later-dated contracts are priced above nearer ones', ['Later-dated contracts are priced below nearer ones', 'Trading is halted', 'Spot and futures prices are equal'], 'The opposite shape is called backwardation.'],
    ['hard', 'A stock’s beta measures…', 'Its sensitivity to moves in the overall market', ['Its dividend growth', 'Its share of index weight', 'Its price-to-book ratio'], 'A beta above 1 means the stock has tended to move more than the market.'],
    ['hard', 'The VIX volatility index is calculated from…', 'Prices of S&P 500 index options', ['Daily changes in the Dow', 'Treasury bond yields', 'Corporate earnings forecasts'], 'It reflects the market’s expectation of 30-day S&P 500 volatility.']
  ].map(([level, question, answer, wrong, why]) => ({level, question, answer, wrong, why}));

  /* ---------- market math: generated, with exact worked answers ---------- */
  const round1 = n => Math.round(n * 10) / 10;
  const money = n => '$' + n.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
  const MATH = {
    change(r, level) {
      const a = level === 'easy' ? 10 * (2 + Math.floor(r() * 9)) : 5 + Math.floor(r() * 95) + (level === 'hard' ? Math.floor(r() * 100) / 100 : 0);
      const pct = (level === 'easy' ? pick(r, [10, 20, 25, 50, -10, -20, -25]) : Math.round((r() * 60 - 25) * (level === 'hard' ? 10 : 1)) / (level === 'hard' ? 10 : 1)) || 5;
      const b = Math.round(a * (1 + pct / 100) * 100) / 100;
      const answer = round1((b - a) / a * 100);
      return {q: `A share moves from ${money(a)} to ${money(b)}. What is the percentage change?`, unit: '%', answer, tol: 0.1,
        why: `(${money(b)} − ${money(a)}) ÷ ${money(a)} × 100 = ${answer}%.`};
    },
    recover(r, level) {
      const loss = level === 'easy' ? pick(r, [10, 20, 25, 50]) : level === 'medium' ? pick(r, [15, 30, 40, 60, 75]) : 5 + Math.floor(r() * 80);
      const answer = round1(loss / (100 - loss) * 100);
      return {q: `After a ${loss}% loss, what gain is needed to get back to the starting value?`, unit: '%', answer, tol: 0.1,
        why: `You have ${100 - loss}% left, so you need ${loss} ÷ ${100 - loss} × 100 = ${answer}% to recover.`};
    },
    yieldOf(r, level) {
      // Realistic yields: about 0.5% to 6%.
      const price = level === 'easy' ? pick(r, [20, 25, 40, 50, 100]) : 15 + Math.floor(r() * 185) + (level === 'hard' ? Math.floor(r() * 100) / 100 : 0);
      const div = level === 'easy' ? pick(r, [0.5, 1, 2]) : Math.max(0.1, Math.round(price * (0.5 + r() * 5.5)) / 100);
      const answer = round1(div / price * 100);
      return {q: `A stock priced at ${money(price)} pays ${money(div)} in dividends a year. What is its dividend yield?`, unit: '%', answer, tol: 0.1,
        why: `${money(div)} ÷ ${money(price)} × 100 = ${answer}%.`};
    },
    compound(r, level) {
      const p = level === 'easy' ? pick(r, [1000, 2000, 5000]) : 500 * (1 + Math.floor(r() * 40));
      const rate = level === 'easy' ? pick(r, [5, 10]) : level === 'medium' ? 2 + Math.floor(r() * 9) : Math.round((1 + r() * 11) * 10) / 10;
      const years = level === 'easy' ? 2 : level === 'medium' ? 3 + Math.floor(r() * 5) : 5 + Math.floor(r() * 21);
      const answer = Math.round(p * Math.pow(1 + rate / 100, years));
      return {q: `${money(p)} grows at ${rate}% a year, compounded annually. What is it worth after ${years} years (to the nearest dollar)?`, unit: '$', answer, tol: 1,
        why: `${money(p)} × (1 + ${+(rate / 100).toFixed(4)})^${years} = $${answer.toLocaleString('en-US')}.`};
    },
    pe(r, level) {
      const eps = level === 'easy' ? pick(r, [1, 2, 4, 5]) : Math.round((0.5 + r() * 9.5) * 100) / 100;
      const pe = level === 'easy' ? pick(r, [10, 15, 20, 25]) : 6 + Math.floor(r() * 40);
      const price = Math.round(eps * pe * 100) / 100;
      const answer = round1(price / eps);
      return {q: `A company earns ${money(eps)} per share and its shares trade at ${money(price)}. What is its price-to-earnings ratio?`, unit: '×', answer, tol: 0.1,
        why: `${money(price)} ÷ ${money(eps)} = ${answer}.`};
    }
  };
  function mathProblem(r, level) { return MATH[pick(r, Object.keys(MATH))](r, level); }
  function checkNumber(text, problem) {
    const n = Number(String(text).replace(/[,$%×x\s]/g, ''));
    return Number.isFinite(n) && Math.abs(n - problem.answer) <= problem.tol + 1e-9;
  }

  /* ---------- sudoku ---------- */
  const BOX = i => Math.floor(Math.floor(i / 9) / 3) * 3 + Math.floor((i % 9) / 3);
  function candidates(grid, i) {
    const used = new Set(); const r = Math.floor(i / 9), c = i % 9, b = BOX(i);
    for (let k = 0; k < 81; k++) if (grid[k] && (Math.floor(k / 9) === r || k % 9 === c || BOX(k) === b)) used.add(grid[k]);
    return [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(d => !used.has(d));
  }
  // Count solutions up to `limit` (used to make sure a puzzle has exactly one).
  function countSolutions(grid, limit = 2) {
    const g = grid.slice(); let count = 0;
    (function solve() {
      let best = -1, bestC = null;
      for (let i = 0; i < 81; i++) if (!g[i]) { const c = candidates(g, i); if (!c.length) return; if (!bestC || c.length < bestC.length) { best = i; bestC = c; if (c.length === 1) break; } }
      if (best < 0) { count++; return; }
      for (const d of bestC) { g[best] = d; solve(); if (count >= limit) break; }
      g[best] = 0;
    })();
    return count;
  }
  function solved(r) {
    const g = new Array(81).fill(0);
    (function fill(i) {
      if (i === 81) return true;
      for (const d of shuffle(r, candidates(g, i))) { g[i] = d; if (fill(i + 1)) return true; }
      g[i] = 0; return false;
    })(0);
    return g;
  }
  const GIVENS = {easy: 40, medium: 32, hard: 27};
  function sudoku(seed, level = 'medium') {
    const r = rng(seed);
    const solution = solved(r);
    const puzzle = solution.slice();
    let givens = 81;
    for (const i of shuffle(r, [...Array(81).keys()])) {
      if (givens <= GIVENS[level]) break;
      const keep = puzzle[i]; puzzle[i] = 0;
      if (countSolutions(puzzle) !== 1) puzzle[i] = keep; else givens--;
    }
    return {puzzle, solution, level};
  }
  function conflicts(grid) {
    const bad = new Set();
    for (let i = 0; i < 81; i++) if (grid[i]) for (let k = i + 1; k < 81; k++)
      if (grid[k] === grid[i] && (Math.floor(k / 9) === Math.floor(i / 9) || k % 9 === i % 9 || BOX(k) === BOX(i))) { bad.add(i); bad.add(k); }
    return bad;
  }

  /* ---------- progress ---------- */
  function load(store) { try { const v = JSON.parse(store.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } }
  function save(store, data) { try { store.setItem(KEY, JSON.stringify(data)); return true; } catch { return false; } }
  function recordDaily(data, day, score, total) {
    const out = {...data, daily: {...(data.daily || {}), [day]: {score, total}}};
    const s = data.streak || {};
    if (s.last !== day) out.streak = {last: day, count: s.last === prevDay(day) ? (s.count || 0) + 1 : 1, best: Math.max(s.best || 0, s.last === prevDay(day) ? (s.count || 0) + 1 : 1)};
    // Keep 60 days of daily results.
    const days = Object.keys(out.daily).sort().slice(-60);
    out.daily = Object.fromEntries(days.map(d => [d, out.daily[d]]));
    return out;
  }
  function tally(data, game, correct) {
    const t = {...(data.totals || {})}; const g = {...(t[game] || {played: 0, correct: 0})};
    g.played++; if (correct) g.correct++; t[game] = g; return {...data, totals: t};
  }
  function dailySet(day) {
    const r = rng('fynx-daily-' + day);
    const levels = ['easy', 'medium', 'medium', 'hard', 'hard'];
    const trivia = shuffle(r, TRIVIA.filter(t => t.level !== 'easy'));
    return [
      {type: 'trivia', item: trivia[0]},
      {type: 'word', item: pick(r, WORDS.filter(w => w.level !== 'easy'))},
      {type: 'math', item: mathProblem(r, levels[2])},
      {type: 'trivia', item: trivia[1]},
      {type: 'math', item: mathProblem(r, levels[4])}
    ];
  }

  /* ---------- Annual forecast ----------
     Use only the two target months from the same published snapshot.
     Source collection and provider attribution live in scripts/refresh-finance-data.cjs. */
  const ANNUAL = [
    ['FEDFUNDS', 'Federal funds effective rate', '%'],
    ['UNRATE', 'US unemployment rate', '%'],
    ['RSXFS', 'US retail sales', 'USD millions'],
    ['IPMAN', 'US manufacturing output', 'index'],
    ['APU000072610', 'US city electricity price', 'USD a kWh']
  ];
  const DIRECTIONS = ['Lower', 'Unchanged', 'Higher'];
  const targetYear = date => date.getFullYear() + (date.getMonth() === 11 ? 1 : 0);

  function forecastResults(series, year, picks, date) {
    const month = localDay(date).slice(0, 7) + '-01';
    return ANNUAL.map(([id, title, unit]) => {
      const item = series?.[id];
      const points = item?.every === 'Monthly' && item.unit === unit && Array.isArray(item.points) ? item.points : [];
      const latest = points.findLast(p => Array.isArray(p) && /^\d{4}-(?:0[1-9]|1[0-2])-01$/.test(p[0]) && p[0] < month && Number.isFinite(p[1]));
      const exact = y => y < date.getFullYear() ? points.find(p => Array.isArray(p) && p[0] === y + '-12-01' && Number.isFinite(p[1]))?.[1] : undefined;
      const base = exact(year - 1), actual = exact(year), pick = DIRECTIONS.includes(picks?.[id]) ? picks[id] : null;
      const direction = !item?.stale && base != null && actual != null ? DIRECTIONS[1 + Math.sign(actual - base)] : null;
      return {id, title, unit, base, actual, latest, direction, pick, stale: !!item?.stale};
    });
  }
  async function annualData() {
    const response = await root.fetch('https://raw.githubusercontent.com/EA-LA/FYNX-web/finance-data/us.json',
      {credentials: 'omit', referrerPolicy: 'no-referrer', signal: root.AbortSignal?.timeout?.(12000)});
    if (!response.ok) throw Error('Snapshot unavailable');
    const snapshot = await response.json();
    if (typeof snapshot?.generatedAt !== 'string' || !Number.isFinite(Date.parse(snapshot.generatedAt)) || !ANNUAL.some(([id]) => Array.isArray(snapshot.series?.[id]?.points))) throw Error('Missing series');
    return snapshot;
  }

  /* ---------- interface ---------- */
  function mount(host, opts = {}) {
    let store = opts.storage;
    try { store ||= root.localStorage; } catch {}
    const now = opts.now || (() => new Date());
    const doc = host.ownerDocument;
    const el = (tag, text, cls) => { const n = doc.createElement(tag); if (text != null && text !== '') n.textContent = text; if (cls) n.className = cls; return n; };
    const btn = (text, fn, cls) => { const b = el('button', text, cls); b.type = 'button'; b.onclick = fn; return b; };
    let data = load(store);
    const commit = next => { data = next; save(store, data); stats(); };

    const app = el('div', '', 'pz'); host.replaceChildren(app);
    const statsBar = el('p', '', 'pz-stats'); statsBar.setAttribute('aria-live', 'polite');
    const tabs = el('div', '', 'pz-tabs'); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Games');
    const stage = el('section', '', 'pz-stage'); stage.setAttribute('aria-live', 'polite');
    app.append(statsBar, tabs, stage);

    function stats() {
      const day = localDay(now());
      const s = data.streak || {};
      const streak = s.last === day || s.last === prevDay(day) ? s.count || 0 : 0;
      const t = data.totals || {};
      const done = data.daily?.[day];
      const parts = [
        'Daily challenge: ' + (done ? done.score + '/' + done.total + ' today' : 'not played today'),
        'Streak: ' + streak + (streak === 1 ? ' day' : ' days') + (s.best ? ' (best ' + s.best + ')' : ''),
        ...['trivia', 'word', 'math', 'word-search', 'cipher'].filter(g => t[g]?.played).map(g => ({trivia: 'Trivia', word: 'Words', math: 'Math', 'word-search':'Word search', cipher:'Finance cipher'})[g] + ': ' + t[g].correct + '/' + t[g].played),
        ...(data.crossword?.best ? ['Best crossword: ' + clock(data.crossword.best)] : []),
        ...Object.entries(data.best || {}).map(([level, sec]) => 'Best sudoku (' + level + '): ' + clock(sec))
      ];
      statsBar.textContent = parts.join(' · ');
    }
    const clock = sec => Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');

    const GAMES = [['daily', 'Daily challenge'], ['word', 'Word clues'], ['trivia', 'Finance trivia'], ['math', 'Market math'], ['sudoku', 'Sudoku'], ['word-search', 'Word search'], ['cipher', 'Finance cipher'], ['forecast', 'Annual forecast'], ...(root.FynxCrossword ? [['crossword', 'Crossword']] : [])];
    let timer = 0;
    function open(id) {
      clearInterval(timer);
      [...tabs.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.game === id)));
      ({daily, word, trivia, math, sudoku: sudokuGame, crossword, 'word-search': searchGame, cipher: cipherGame, forecast})[id]();
      try { const u = new URL(root.location.href); u.hash = id === 'daily' ? '' : id; root.history.replaceState(root.history.state, '', u); } catch {}
    }
    GAMES.forEach(([id, label]) => { const b = btn(label, () => open(id)); b.dataset.game = id; tabs.append(b); });

    function levelPicker(current, onPick) {
      const wrap = el('div', '', 'pz-levels'); wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-label', 'Difficulty');
      ['easy', 'medium', 'hard'].forEach(level => { const b = btn(level[0].toUpperCase() + level.slice(1), () => onPick(level)); b.setAttribute('aria-pressed', String(level === current)); wrap.append(b); });
      return wrap;
    }

    // One question of any type; calls done(correct) once answered.
    function question(q, done, {once = false} = {}) {
      const box = el('div', '', 'pz-q');
      const out = el('p', '', 'pz-result'); out.setAttribute('role', 'status');
      let finished = false;
      const finish = correct => { if (finished) return; finished = true; done(correct); };
      if (q.type === 'trivia') {
        const t = q.item;
        box.append(el('h3', t.question));
        const options = el('div', '', 'pz-options');
        shuffle(rng(t.question), [t.answer, ...t.wrong]).forEach(option => options.append(btn(option, e => {
          if (finished) return;
          const right = option === t.answer;
          [...options.children].forEach(b => { b.disabled = true; if (b.textContent === t.answer) b.classList.add('is-right'); });
          if (!right) e.currentTarget.classList.add('is-wrong');
          out.textContent = (right ? 'Correct. ' : 'Not quite: the answer is ' + t.answer + '. ') + t.why;
          finish(right);
        })));
        box.append(options, out);
      } else {
        const isWord = q.type === 'word';
        const item = q.item;
        box.append(el('h3', isWord ? item.clue : item.q));
        const form = el('form', '', 'pz-form');
        const label = el('label', isWord ? 'Your answer · ' + item.answer.length + ' letters' : 'Your answer' + (item.unit === '$' ? ' (dollars)' : item.unit === '%' ? ' (percent, one decimal)' : ''));
        const input = el('input'); input.autocomplete = 'off'; input.required = true;
        if (isWord) { input.maxLength = item.answer.length; input.autocapitalize = 'characters'; input.spellcheck = false; }
        else { input.inputMode = 'decimal'; }
        label.append(input);
        const submit = el('button', 'Check'); submit.type = 'submit';
        form.append(label, submit);
        let hints = 0;
        if (isWord) form.append(btn('Hint', () => { hints = Math.min(hints + 1, item.answer.length - 1); out.textContent = 'Starts with ' + item.answer.slice(0, hints) + '…'; }));
        if (!once) form.append(btn('Reveal', () => { out.textContent = isWord ? 'The answer is ' + item.answer + '.' : 'Answer: ' + (item.unit === '$' ? '$' + item.answer.toLocaleString('en-US') : item.answer + (item.unit === '%' ? '%' : '')) + '. ' + item.why; input.disabled = submit.disabled = true; finish(false); }));
        form.onsubmit = e => {
          e.preventDefault(); if (finished) return;
          const right = isWord ? input.value.trim().toUpperCase() === item.answer : checkNumber(input.value, item);
          if (!right && !once) { out.textContent = isWord ? 'Not yet. Try again or use a hint.' : 'Not yet. Check your working and try again.'; return; }
          input.disabled = submit.disabled = true;
          out.textContent = right ? 'Correct. ' + (isWord ? item.answer : item.why) : 'Not quite. ' + (isWord ? 'The answer is ' + item.answer + '.' : 'Answer: ' + item.answer + (item.unit === '%' ? '%' : '') + '. ' + item.why);
          finish(right);
        };
        box.append(form, out);
      }
      return box;
    }

    function daily() {
      const day = localDay(now());
      const set = dailySet(day);
      const past = data.daily?.[day];
      stage.replaceChildren(el('h2', 'Daily challenge · ' + new Intl.DateTimeFormat('en-US', {weekday: 'long', month: 'long', day: 'numeric'}).format(now())));
      if (past) {
        stage.append(el('p', 'You scored ' + past.score + ' out of ' + past.total + ' today. A new challenge starts at midnight your time.', 'pz-lead'),
          el('p', 'Keep practising with word clues, trivia, market math, sudoku or the crossword.', 'pz-note'));
        return;
      }
      stage.append(el('p', 'Five questions: trivia, a word clue and market math. One try each; your score counts toward your streak.', 'pz-lead'));
      let i = 0, score = 0;
      const slot = el('div'); stage.append(slot);
      const progress = el('p', '', 'pz-progress'); stage.insertBefore(progress, slot);
      (function next() {
        progress.textContent = 'Question ' + (i + 1) + ' of ' + set.length + ' · Score ' + score;
        slot.replaceChildren(question(set[i], correct => {
          if (correct) score++;
          progress.textContent = 'Question ' + (i + 1) + ' of ' + set.length + ' · Score ' + score;
          i++;
          if (i < set.length) slot.append(btn('Next question', next, 'pz-next'));
          else {
            commit(recordDaily(data, day, score, set.length));
            slot.append(el('p', 'Done: ' + score + ' out of ' + set.length + '. Come back tomorrow to keep your streak.', 'pz-lead'));
          }
        }, {once: true}));
      })();
    }

    function word(level = 'medium') {
      const pool = WORDS.filter(w => w.level === level);
      let order = shuffle(rng(Date.now()), pool), i = 0;
      stage.replaceChildren(el('h2', 'Word clues'), levelPicker(level, word));
      const slot = el('div'); stage.append(slot);
      (function next() { slot.replaceChildren(question({type: 'word', item: order[i % order.length]}, correct => { commit(tally(data, 'word', correct)); i++; slot.append(btn('Next clue', next, 'pz-next')); })); })();
    }

    function trivia(level = 'easy') {
      const round = shuffle(rng(Date.now()), TRIVIA.filter(t => t.level === level)).slice(0, 8);
      let i = 0, score = 0;
      stage.replaceChildren(el('h2', 'Finance trivia'), levelPicker(level, trivia));
      const progress = el('p', '', 'pz-progress'); const slot = el('div'); stage.append(progress, slot);
      (function next() {
        progress.textContent = 'Question ' + (i + 1) + ' of ' + round.length + ' · Score ' + score;
        slot.replaceChildren(question({type: 'trivia', item: round[i]}, correct => {
          if (correct) score++; commit(tally(data, 'trivia', correct)); i++;
          progress.textContent = 'Question ' + i + ' of ' + round.length + ' · Score ' + score;
          slot.append(i < round.length ? btn('Next question', next, 'pz-next') : btn('Round complete: ' + score + '/' + round.length + ' · play again', () => trivia(level), 'pz-next'));
        }));
      })();
    }

    function math(level = 'easy') {
      const r = rng(Date.now());
      stage.replaceChildren(el('h2', 'Market math'), levelPicker(level, math), el('p', 'Percentages to one decimal place; dollar answers to the nearest dollar.', 'pz-note'));
      const slot = el('div'); stage.append(slot);
      (function next() { slot.replaceChildren(question({type: 'math', item: mathProblem(r, level)}, correct => { commit(tally(data, 'math', correct)); slot.append(btn('Next problem', next, 'pz-next')); })); })();
    }

    function sudokuGame(level = 'medium', seed = null) {
      const day = localDay(now());
      const daily = seed == null;
      const game = sudoku(daily ? 'fynx-sudoku-' + day + '-' + level : seed, level);
      const grid = game.puzzle.slice();
      let started = Date.now(), finished = false;
      stage.replaceChildren(el('h2', daily ? 'Daily sudoku' : 'Sudoku'), levelPicker(level, l => sudokuGame(l, daily ? null : Date.now())));
      const status = el('p', '', 'pz-progress'); status.setAttribute('role', 'status');
      const board = el('div', '', 'pz-sudoku'); board.setAttribute('role', 'grid'); board.setAttribute('aria-label', 'Sudoku, ' + level);
      const cells = [];
      for (let row = 0; row < 9; row++) {
        const tr = el('div', '', 'pz-row'); tr.setAttribute('role', 'row');
        for (let col = 0; col < 9; col++) {
          const i = row * 9 + col;
          const cell = el('input', '', 'pz-cell');
          cell.setAttribute('role', 'gridcell');
          cell.setAttribute('aria-label', 'Row ' + (row + 1) + ', column ' + (col + 1));
          cell.inputMode = 'numeric'; cell.maxLength = 1; cell.autocomplete = 'off';
          if (game.puzzle[i]) { cell.value = String(game.puzzle[i]); cell.readOnly = true; cell.classList.add('is-given'); }
          cell.addEventListener('input', () => {
            const v = cell.value.replace(/[^1-9]/g, '').slice(-1);
            cell.value = v; grid[i] = v ? Number(v) : 0; refresh();
          });
          cell.addEventListener('keydown', e => {
            const move = {ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1}[e.key];
            if (move) { const j = i + move; if (j >= 0 && j < 81) { e.preventDefault(); cells[j].focus(); } }
          });
          cells.push(cell); tr.append(cell);
        }
        board.append(tr);
      }
      function refresh() {
        const bad = conflicts(grid);
        cells.forEach((c, i) => { c.classList.toggle('is-bad', bad.has(i)); c.setAttribute('aria-invalid', String(bad.has(i))); });
        const filled = grid.filter(Boolean).length;
        if (!finished && filled === 81 && !bad.size && grid.every((v, i) => v === game.solution[i])) {
          finished = true; clearInterval(timer);
          const sec = Math.round((Date.now() - started) / 1000);
          const best = {...(data.best || {})}; const record = !best[level] || sec < best[level];
          if (record) best[level] = sec;
          commit(tally({...data, best}, 'sudoku', true));
          status.textContent = 'Solved in ' + clock(sec) + (record ? ' · new best for ' + level : '') + '.';
          cells.forEach(c => { c.readOnly = true; });
        }
      }
      timer = root.setInterval(() => { if (!finished) status.textContent = (81 - grid.filter(Boolean).length) + ' cells left · ' + clock(Math.round((Date.now() - started) / 1000)); }, 1000);
      status.textContent = (81 - grid.filter(Boolean).length) + ' cells left · 0:00';
      const actions = el('div', '', 'pz-actions');
      actions.append(
        btn('Check', () => { const wrong = grid.filter((v, i) => v && v !== game.solution[i]).length; status.textContent = wrong ? wrong + (wrong === 1 ? ' entry does' : ' entries do') + ' not match the solution.' : 'Everything so far is correct.'; }),
        btn('Clear entries', () => { cells.forEach((c, i) => { if (!game.puzzle[i]) { c.value = ''; grid[i] = 0; } }); refresh(); }),
        btn(daily ? 'Play a random puzzle' : 'New puzzle', () => sudokuGame(level, Date.now())),
        ...(daily ? [] : [btn('Back to the daily sudoku', () => sudokuGame(level))])
      );
      stage.append(el('p', 'Fill each row, column and 3×3 box with the digits 1 to 9. Use the arrow keys to move.', 'pz-note'), status, board, actions);
    }

    function searchGame(seed = 'search-' + localDay(now())) {
      const puzzle=wordSearch(seed), found=new Set(), cells=[], selected=new Set();
      let start=null, done=false;
      stage.replaceChildren(el('h2','Finance word search'), el('p','Select the first and last letter of a listed word in a straight line. Select a different starting cell to try again.', 'pz-note'));
      const status=el('p','Find '+puzzle.placements.length+' words.','pz-progress');status.setAttribute('role','status');
      const bank=el('ul','','pz-word-bank');
      const words=puzzle.placements.map(({answer})=>{const li=el('li',answer);bank.append(li);return li;});
      const grid=el('div','','pz-word-search');grid.setAttribute('role','group');grid.setAttribute('aria-label','Word search letter grid');
      function select(i) {
        if(done)return;
        if(start===null){start=i;cells[i].setAttribute('aria-pressed','true');status.textContent='Select the last letter.';return;}
        const a=start;start=null;
        const match=puzzle.placements.find(({cells:indices},j)=>!found.has(j)&&((indices[0]===a&&indices.at(-1)===i)||(indices[0]===i&&indices.at(-1)===a)));
        if(match){const j=puzzle.placements.indexOf(match);found.add(j);words[j].classList.add('is-found');words[j].textContent=match.answer+' ✓';match.cells.forEach(k=>selected.add(k));}
        cells.forEach((button,k)=>button.setAttribute('aria-pressed',String(selected.has(k))));
        done=found.size===puzzle.placements.length;
        status.textContent=done?'All words found!':(match?'Found '+match.answer+'. ':'No match. ')+found.size+' / '+puzzle.placements.length+' found.';
        if(done){commit(tally(data,'word-search',true));}
      }
      puzzle.grid.forEach((letter,i)=>{const b=btn(letter,()=>select(i));b.setAttribute('aria-label','Row '+(Math.floor(i/puzzle.size)+1)+', column '+(i%puzzle.size+1)+', '+letter);b.setAttribute('aria-pressed','false');b.addEventListener('keydown',e=>{const offset={ArrowUp:-puzzle.size,ArrowDown:puzzle.size,ArrowLeft:-1,ArrowRight:1}[e.key];if(offset===undefined)return;const j=i+offset;if(j>=0&&j<cells.length&&((Math.abs(offset)!==1)||Math.floor(i/puzzle.size)===Math.floor(j/puzzle.size))){e.preventDefault();cells[j].focus();}});cells.push(b);grid.append(b);});
      stage.append(status,bank,grid,btn('New word search',()=>searchGame('search-'+Date.now())),btn('Daily word search',()=>searchGame()));
    }
    function cipherGame(seed = 'cipher-' + localDay(now())) {
      const item=cipherPuzzle(seed);
      stage.replaceChildren(el('h2','Finance cipher'),el('p','Decode the finance term. Every letter was shifted forward by '+item.shift+' places, wrapping after Z. Shift back to solve.','pz-note'),el('h3',item.encoded));
      stage.append(question({type:'word',item},correct=>{commit(tally(data,'cipher',correct));}),btn('New cipher',()=>cipherGame('cipher-'+Date.now())),btn('Daily cipher',()=>cipherGame()));
    }

    let annualSnapshot;
    function forecast() {
      const year = targetYear(now());
      // A separate record per year keeps daily game saves from overwriting a forecast in another tab.
      const recordKey = y => 'fynx.puzzles.forecast.v1.' + y;
      const saved = y => {
        try {
          const entry = JSON.parse(store.getItem(recordKey(y)));
          if (entry && /^\d{4}-\d\d-\d\d$/.test(entry.date) && entry.date >= (y - 1) + '-12-01' && entry.date < y + '-12-01' &&
              ANNUAL.every(([id]) => DIRECTIONS.includes(entry.picks?.[id]))) return entry;
        } catch {}
        return null;
      };
      const current = saved(year);
      const picks = Object.fromEntries(ANNUAL.flatMap(([id]) => current ? [[id, current.picks[id]]] : []));
      const board = el('div', '', 'pz-forecast'), facts = el('p', '', 'pz-note');
      const status = el('p', '', 'pz-progress'), actions = el('div', '', 'pz-actions'), archive = el('div');
      status.setAttribute('role', 'status');
      const progress = () => ANNUAL.filter(([id]) => picks[id]).length;
      const submit = btn('Save my forecast', () => {
        if (year !== targetYear(now())) return forecast();
        if (progress() !== ANNUAL.length) return;
        try {
          store.setItem(recordKey(year), JSON.stringify({date: localDay(now()), picks}));
          if (!saved(year)) throw Error();
          status.textContent = 'Saved in this browser on ' + localDay(now()) + '. You can change your picks through November 30, ' + year + '.';
        } catch { status.textContent = 'Browser storage is unavailable. Your picks have not been saved.'; }
      });
      submit.disabled = progress() !== ANNUAL.length;
      status.textContent = current ? 'Saved in this browser on ' + current.date + '.' : 'Choose a direction for all five measures.';
      actions.append(submit);
      stage.replaceChildren(el('h2', year + ' forecast challenge'),
        el('p', 'How will December ' + year + ' compare with December ' + (year - 1) + '? Pick a direction for each US indicator.', 'pz-lead'),
        el('p', 'Save or update by November 30, ' + year + '. Return in ' + (year + 1) + ' for your score as the December figures arrive. Picks stay in this browser.', 'pz-note'),
        facts, board, status, actions, archive);
      const format = (n, unit) => {
        if (n == null) return 'pending';
        const amount = n.toLocaleString('en-US', {maximumFractionDigits: 6});
        if (unit === 'USD millions') return '$' + amount + ' million';
        if (unit === 'USD a kWh') return '$' + amount + '/kWh';
        return amount + (unit === '%' ? '%' : '');
      };
      const sources = new Map();
      function row({id, title}) {
        const line = el('div', '', 'pz-year-row'), label = el('div'), source = el('a', title + ' ↗');
        source.href = 'https://fred.stlouisfed.org/series/' + id;
        source.target = '_blank'; source.rel = 'noopener noreferrer';
        const value = el('small');
        label.append(source, value);
        line.append(label);
        return {line, value};
      }
      for (const [id, title] of ANNUAL) {
        const {line, value} = row({id, title});
        sources.set(id, value);
        const choices = el('div', '', 'pz-actions');
        choices.setAttribute('role', 'group');
        choices.setAttribute('aria-label', title);
        for (const choice of DIRECTIONS) {
          const b = btn(choice, () => {
            picks[id] = choice;
            for (const option of choices.children) option.setAttribute('aria-pressed', String(option === b));
            submit.disabled = progress() !== ANNUAL.length;
            status.textContent = progress() + ' of ' + ANNUAL.length + ' selected. Save to keep these picks.';
          });
          b.setAttribute('aria-pressed', String(picks[id] === choice));
          choices.append(b);
        }
        line.append(choices);
        board.append(line);
      }

      function draw(snapshot, failed) {
        facts.replaceChildren();
        if (snapshot) {
          facts.textContent = 'Monthly figures via FRED · FYNX snapshot ' + snapshot.generatedAt.slice(0, 10) + '. Scores use the latest published pair and can change with revisions.';
        } else if (failed) {
          facts.append('Figures unavailable. You can still make your picks. ', btn('Retry figures', refresh));
        } else {
          facts.textContent = 'Checking the FYNX snapshot of FRED data…';
        }
        for (const item of forecastResults(snapshot?.series, year, picks, now())) {
          const recent = item.latest && item.latest[0] !== (year - 1) + '-12-01'
            ? ' / ' + new Date(item.latest[0] + 'T12:00:00').toLocaleDateString('en-US', {month: 'short', year: 'numeric'}) + ' · ' + format(item.latest[1], item.unit) : '';
          sources.get(item.id).textContent = failed ? 'Figures unavailable'
            : 'Dec ' + (year - 1) + ' · ' + format(item.base, item.unit) + recent + (item.stale ? ' · stale' : '');
        }
        archive.replaceChildren();
        for (let y = year - 1; y >= year - 10; y--) {
          const prior = saved(y);
          if (!prior) continue;
          const results = forecastResults(snapshot?.series, y, prior.picks, now());
          const scored = results.filter(r => r.direction);
          const score = scored.filter(r => r.pick === r.direction).length;
          archive.append(el('h3', y + ' scorecard'), el('p', (scored.length ? score + ' correct out of ' + scored.length + ' scored' : 'No results scored yet')
            + ' · ' + (ANNUAL.length - scored.length) + ' pending · picks saved ' + prior.date, 'pz-note'));
          for (const result of results) {
            const {line, value} = row(result);
            value.textContent = failed ? 'Figures unavailable' : 'Dec ' + (y - 1) + ' · ' + format(result.base, result.unit) + ' → Dec ' + y + ' · ' + format(result.actual, result.unit);
            const answer = result.direction ? result.direction + (result.pick === result.direction ? ' · correct' : ' · missed') : result.stale ? 'Stale data · pending' : 'Pending';
            line.append(el('span', 'Your pick · ' + result.pick + ' / ' + answer));
            archive.append(line);
          }
        }
      }
      function refresh() {
        draw(null, false);
        annualSnapshot ||= annualData();
        annualSnapshot.then(snapshot => draw(snapshot, false), () => { annualSnapshot = null; draw(null, true); });
      }
      refresh();
    }

    // The daily crossword keeps its letters for the day; a random one does not.
    function crossword(seed = null) {
      const day = localDay(now()), today = seed == null, kept = data.crossword?.day === day ? data.crossword.letters : null;
      stage.replaceChildren(el('h2', today ? 'Daily crossword' : 'Crossword'), el('p', 'A small grid about money and markets, new every day. Tap a square twice to switch between across and down.', 'pz-note'));
      const tick = root.FynxCrossword.play(stage, today ? day : 'extra-' + seed, {el, btn, clock,
        saved: today ? kept : null,
        save: today ? letters => { data = {...data, crossword: {...data.crossword, day, letters}}; save(store, data); } : null,
        solved: sec => { if (today && data.crossword?.solved === day) return; const best = data.crossword?.best; commit(tally({...data, crossword: {...data.crossword, ...(today ? {solved: day} : {}), ...(sec && (!best || sec < best) ? {best: sec} : {})}}, 'crossword', true)); },
        another: [[today ? 'Play another' : 'New crossword', () => crossword(Date.now())], ...(today ? [] : [['Back to the daily crossword', () => crossword()]])]
      });
      timer = root.setInterval(tick, 1000);
    }

    stats();
    const start = (root.location?.hash || '').slice(1);
    open(GAMES.some(([id]) => id === start) ? start : 'daily');
    // A menu link to another game on this page changes only the address.
    root.addEventListener?.('hashchange', () => { const id = root.location.hash.slice(1) || 'daily'; if (host.contains(app) && GAMES.some(([g]) => g === id) && tabs.querySelector('[aria-pressed=true]')?.dataset.game !== id) open(id); });
    return {open};
  }

  const api = {mount, WORDS, TRIVIA, MATH, mathProblem, checkNumber, sudoku, countSolutions, conflicts, dailySet, recordDaily, tally, rng, localDay, wordSearch, cipherPuzzle, forecastResults, targetYear};
  root.FynxPuzzles = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
