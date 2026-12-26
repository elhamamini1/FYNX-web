/* The FYNX daily crossword: a small crossword about money and markets, built in the browser from the word list below.
   The day decides the puzzle, so everyone gets the same one. Clues are original. Used by assets/js/puzzles.js. */
(function (root) {
  'use strict';
  const SIZE = 10, TARGET = 11;
  const WORDS = Object.entries({
    TAX: 'Money a government collects', ETF: 'Fund that trades like a share', IPO: 'A company’s first sale of shares to the public', GDP: 'Value of all a country produces', CPI: 'Index that tracks consumer prices',
    FED: 'US central bank, for short', BID: 'Highest price a buyer offers', ASK: 'Lowest price a seller will take', LOT: 'Standard amount in a trade', PIP: 'Tiny move in a currency pair', YEN: 'Money in Tokyo', OIL: 'It is sold by the barrel',
    BULL: 'Investor who expects prices to rise', BEAR: 'Investor who expects prices to fall', BOND: 'Loan you can trade', CASH: 'Notes and coins', DEBT: 'What you owe', LOAN: 'Borrowed money', RATE: 'Interest, as a percentage', GOLD: 'Metal that investors buy in a scare', RISK: 'Chance of losing money',
    FUND: 'Pool of many people’s money', CALL: 'Option to buy', EURO: 'Money in Paris and Berlin', COST: 'What you give up to get something', SAVE: 'Set money aside', RENT: 'Monthly payment to a landlord', WAGE: 'Pay for work', GAIN: 'Opposite of a loss', LOSS: 'Result of selling below cost', SHORT: 'Bet that a price will fall',
    STOCK: 'Share of a company', YIELD: 'Income as a share of price', ASSET: 'Something of value that you own', INDEX: 'It tracks a group of prices', HEDGE: 'Protect against a loss', TRADE: 'Buy or sell', PRICE: 'What a buyer pays', MONEY: 'It is said not to grow on trees', POUND: 'Money in London', LEASE: 'Contract to use a car or a flat', AUDIT: 'Official check of the accounts',
    CHART: 'Picture of prices over time', TREND: 'General direction of a market', SPLIT: 'It turns one share into several', FLOAT: 'Shares the public can trade', ISSUE: 'Sell new bonds or shares', CLAIM: 'Request to an insurer', MERGE: 'Join two companies into one', QUOTA: 'Limit on how much may be imported', TRUST: 'It holds property for someone else',
    BUDGET: 'Plan for spending', CREDIT: 'Buy now with this, pay later', EQUITY: 'Ownership in a company', TARIFF: 'Tax on imports', BROKER: 'It places your orders', MARGIN: 'Money borrowed to trade', PROFIT: 'What is left after costs', MARKET: 'Where buyers and sellers meet', SALARY: 'Fixed yearly pay', SPREAD: 'Gap between two prices', FUTURE: 'Contract to trade at a later date',
    LENDER: 'Bank, to a borrower', INCOME: 'Money coming in', SECTOR: 'Part of the economy, such as energy', RETURN: 'What an investment earns', SUPPLY: 'Demand’s partner', DEMAND: 'Supply’s partner', EXPORT: 'Sell goods abroad', COUPON: 'Interest paid by a bond', CRYPTO: 'Bitcoin and its rivals', WALLET: 'It holds cards, cash or coins', ESCROW: 'Money held by a third party until a deal closes',
    DEFICIT: 'Spending above income', SURPLUS: 'Income above spending', PENSION: 'Income after a working life', SAVINGS: 'Money put by', PREMIUM: 'Price of an insurance policy', DEFAULT: 'Fail to repay', CAPITAL: 'Money used to start or grow a business', FUTURES: 'Contracts on oil, wheat or an index', AUCTION: 'Sale to the highest bidder', REVENUE: 'Sales, before any costs', INVOICE: 'Bill sent to a customer', STARTUP: 'Young company', DEPOSIT: 'Put money in the bank', FINANCE: 'The study and business of money',
    DIVIDEND: 'Share of profit paid to owners', INTEREST: 'Cost of borrowing', MORTGAGE: 'Loan for a home', CURRENCY: 'Dollar, euro or yen', EXCHANGE: 'Place where shares are listed', TREASURY: 'US department that borrows for the government', LEVERAGE: 'Using borrowed money to go bigger', RECOVERY: 'What follows a slump', TAXPAYER: 'Person who funds the state',
    INFLATION: 'Rise in the general level of prices', PORTFOLIO: 'All your investments', LIQUIDITY: 'How easily something turns into cash', RECESSION: 'Long, broad fall in the economy', INSURANCE: 'Cover for things that go wrong', BENCHMARK: 'Yardstick for a fund'
  }).map(([answer, clue]) => ({answer, clue}));

  function hash(text) { let h = 2166136261; for (const c of String(text)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function random(seed) { let a = hash(seed); return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* Place words one by one where they cross what is there. A letter may touch another only inside a word, so every run
     of two or more letters is an answer with a clue. */
  function attempt(r) {
    const grid = new Array(SIZE * SIZE).fill(''), placed = [], at = (row, col) => row < 0 || col < 0 || row >= SIZE || col >= SIZE ? '' : grid[row * SIZE + col];
    const pool = WORDS.map(w => [w, w.answer.length + r() * 5]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    function crossings(word, row, col, down) {
      const dr = down ? 1 : 0, dc = down ? 0 : 1, n = word.length;
      if (row < 0 || col < 0 || row + dr * (n - 1) >= SIZE || col + dc * (n - 1) >= SIZE) return -1;
      if (at(row - dr, col - dc) || at(row + dr * n, col + dc * n)) return -1;
      let hits = 0;
      for (let i = 0; i < n; i++) {
        const y = row + dr * i, x = col + dc * i, there = at(y, x);
        if (there) { if (there !== word[i]) return -1; hits++; } else if (at(y + dc, x + dr) || at(y - dc, x - dr)) return -1;
      }
      return hits === n ? -1 : hits;
    }
    function put(w, row, col, down) { for (let i = 0; i < w.answer.length; i++) grid[(row + (down ? i : 0)) * SIZE + col + (down ? 0 : i)] = w.answer[i]; placed.push({...w, row, col, down}); }
    const first = pool.find(w => w.answer.length <= SIZE); put(first, Math.floor(SIZE / 2) - 1, Math.floor((SIZE - first.answer.length) / 2), false);
    for (const w of pool) {
      if (placed.length >= TARGET) break; if (placed.some(p => p.answer.includes(w.answer) || w.answer.includes(p.answer))) continue;
      let best = null, score = 0;
      for (const down of [true, false]) for (let row = 0; row < SIZE; row++) for (let col = 0; col < SIZE; col++) { const hits = crossings(w.answer, row, col, down); if (hits > 0 && hits + r() * .9 > score) { score = hits + r() * .9; best = [row, col, down]; } }
      if (best) put(w, ...best);
    }
    return {grid, placed};
  }
  function build(seed) {
    const r = random('fynx-crossword-' + seed); let best = null;
    for (let i = 0; i < 40; i++) { const g = attempt(r), filled = g.grid.filter(Boolean).length; if (!best || g.placed.length * 100 + filled > best.value) best = {...g, value: g.placed.length * 100 + filled}; }
    // Trim empty edges, then number the squares where an answer starts, left to right and top to bottom.
    const rows = best.placed.flatMap(w => [w.row, w.row + (w.down ? w.answer.length - 1 : 0)]), cols = best.placed.flatMap(w => [w.col, w.col + (w.down ? 0 : w.answer.length - 1)]);
    const top = Math.min(...rows), left = Math.min(...cols), height = Math.max(...rows) - top + 1, width = Math.max(...cols) - left + 1;
    const cells = Array.from({length: height * width}, (_, i) => best.grid[(Math.floor(i / width) + top) * SIZE + i % width + left]);
    const words = best.placed.map(w => ({answer: w.answer, clue: w.clue, down: w.down, start: (w.row - top) * width + w.col - left})).sort((a, b) => a.start - b.start || a.down - b.down);
    const numbers = {}; let n = 0; for (const w of words) { if (!numbers[w.start]) numbers[w.start] = ++n; w.number = numbers[w.start]; w.cells = [...w.answer].map((_, i) => w.start + i * (w.down ? width : 1)); }
    return {width, height, cells, words, numbers};
  }

  /** Draw a crossword into `stage`. tools: {el, btn, clock, saved, save(letters), solved(seconds), day, another()} */
  function play(stage, seed, tools) {
    const {el, btn, clock} = tools, game = build(seed), letters = game.cells.map((c, i) => c ? tools.saved?.[i] || '' : ''), revealed = new Set();
    let word = game.words[0], finished = false; const started = Date.now();
    const status = el('p', '', 'pz-progress'); status.setAttribute('role', 'status');
    const now = el('p', '', 'pz-clue'), board = el('div', '', 'pz-cross'); board.style.setProperty('--cols', game.width); board.setAttribute('role', 'group'); board.setAttribute('aria-label', 'Crossword, ' + game.words.length + ' answers');
    const inputs = game.cells.map((letter, i) => {
      if (!letter) { board.append(el('span', '', 'pz-block')); return null; }
      const box = el('span', '', 'pz-square'), input = el('input'); if (game.numbers[i]) box.append(el('small', String(game.numbers[i])));
      input.maxLength = 2; input.autocomplete = 'off'; input.autocapitalize = 'characters'; input.spellcheck = false; input.value = letters[i];
      const mine = game.words.filter(w => w.cells.includes(i));
      input.setAttribute('aria-label', mine.map(w => w.number + (w.down ? ' down' : ' across') + ', letter ' + (w.cells.indexOf(i) + 1) + ' of ' + w.answer.length).join('; '));
      input.addEventListener('focus', () => { if (!word.cells.includes(i)) word = mine[0]; mark(); });
      // Tapping a square twice switches between across and down.
      let had = false; input.addEventListener('pointerdown', () => { had = root.document.activeElement === input; });
      input.addEventListener('click', () => { if (had && mine.length > 1) { word = mine.find(w => w !== word) || word; mark(); } input.select?.(); });
      input.addEventListener('input', () => { const v = input.value.toUpperCase().replace(/[^A-Z]/g, '').slice(-1); input.value = v; letters[i] = v; input.classList.remove('is-wrong'); if (v) step(i, 1); change(); });
      input.addEventListener('keydown', e => {
        const move = {ArrowUp: [-game.width, true], ArrowDown: [game.width, true], ArrowLeft: [-1, false], ArrowRight: [1, false]}[e.key];
        if (move) { e.preventDefault(); const other = mine.find(w => w.down === move[1]); if (other) word = other; let j = i + move[0]; while (j >= 0 && j < inputs.length && !inputs[j] && (move[1] || Math.floor(j / game.width) === Math.floor(i / game.width))) j += move[0]; if (inputs[j] && (move[1] || Math.floor(j / game.width) === Math.floor(i / game.width))) inputs[j].focus(); mark(); }
        else if (e.key === 'Backspace' && !input.value) { e.preventDefault(); step(i, -1, true); }
      });
      box.append(input); board.append(box); return input;
    });
    function step(i, by, wipe) { const next = word.cells[word.cells.indexOf(i) + by]; if (next == null) return; if (wipe && !finished) { inputs[next].value = letters[next] = ''; change(); } inputs[next].focus(); }
    const lists = el('div', '', 'pz-clues'), buttons = new Map();
    for (const down of [false, true]) {
      const group = el('div'), list = el('ol'); group.append(el('h3', down ? 'Down' : 'Across'), list); lists.append(group);
      for (const w of game.words.filter(x => x.down === down)) { const li = el('li'), b = btn(w.number + '. ' + w.clue + ' (' + w.answer.length + ')', () => { word = w; (inputs[w.cells.find(c => !letters[c]) ?? w.start]).focus(); mark(); }); buttons.set(w, b); li.append(b); list.append(li); }
    }
    function mark() {
      inputs.forEach((n, i) => n?.classList.toggle('is-word', word.cells.includes(i)));
      buttons.forEach((b, w) => { b.toggleAttribute('data-now', w === word); b.classList.toggle('is-done', w.cells.every(c => letters[c])); });
      now.textContent = word.number + (word.down ? ' down: ' : ' across: ') + word.clue + ' (' + word.answer.length + ')';
    }
    const left = () => game.cells.filter((c, i) => c && !letters[i]).length, seconds = () => Math.round((Date.now() - started) / 1000);
    function change() {
      tools.save?.(letters.slice()); mark(); if (finished || left()) return tick();
      if (game.cells.every((c, i) => !c || c === letters[i])) { finished = true; inputs.forEach(n => { if (n) n.readOnly = true; }); const sec = seconds(); status.textContent = revealed.size ? 'Finished with ' + revealed.size + (revealed.size === 1 ? ' letter' : ' letters') + ' shown.' : 'Solved in ' + clock(sec) + '.'; tools.solved?.(revealed.size ? null : sec); }
      else status.textContent = 'The grid is full, but something is wrong. Press Check to see where.';
    }
    function tick() { if (!finished) { const n = left(); if (n) status.textContent = n + (n === 1 ? ' square' : ' squares') + ' left · ' + clock(seconds()); } }
    const actions = el('div', '', 'pz-actions');
    actions.append(
      btn('Check', () => { let wrong = 0; inputs.forEach((n, i) => { const bad = !!n && !!letters[i] && letters[i] !== game.cells[i]; n?.classList.toggle('is-wrong', bad); if (bad) wrong++; }); status.textContent = wrong ? wrong + (wrong === 1 ? ' letter is' : ' letters are') + ' wrong.' : 'Everything so far is correct.'; }),
      btn('Show a letter', () => { const i = word.cells.find(c => letters[c] !== game.cells[c]); if (i == null || finished) return; letters[i] = inputs[i].value = game.cells[i]; inputs[i].classList.remove('is-wrong'); revealed.add(i); change(); }),
      btn('Clear', () => { if (finished) return; inputs.forEach((n, i) => { if (n) { n.value = letters[i] = ''; n.classList.remove('is-wrong'); } }); change(); }),
      ...(tools.another || []).map(([label, run]) => btn(label, run))
    );
    const layout = el('div', '', 'pz-cross-layout'), side = el('div'); side.append(now, board, actions); layout.append(side, lists);
    stage.append(status, layout); mark(); if (tools.saved && !left()) change(); else tick();
    return tick;
  }
  const api = {WORDS, build, play};
  root.FynxCrossword = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
