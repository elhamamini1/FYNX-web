/* The Personal Finance products. Each page mounts one function into <div data-money="…">; all of them read the same records. */
(function () {
  'use strict';
  const U = window.FynxMoneyUI, {M, D, S, el, store, money, short, pct, day, monthName, span, plural, button, heading, note, go, figures, table, replace, meter, bars, say, attempt, recordForm, calculator, field, records, chart, thin} = U;
  const host = document.querySelector('[data-money]'); if (!host) return;
  const today = M.today(), nowMonth = M.monthOf(today), list = k => store.list(k), P = '/personal-finance';
  const section = (title, ...more) => el('section', {class: 'mn-block'}, heading(title), more);
  const file = name => `fynx-${name}-${today}.csv`;
  const csvButton = (text, name, rows) => button(text, () => { const data = rows(); if (data.length < 2) return say('There is nothing to download yet.'); D.download(file(name), D.csv(data)); });
  const calendarButton = (text, name, events) => button(text, () => D.download(`fynx-${name}.ics`, M.calendar(events()), 'text/calendar;charset=utf-8'));
  const printButton = () => button('Print or save as PDF', () => window.print());
  function monthPicker(onchange) {
    let m = nowMonth; const input = el('input', {type: 'month', value: m, max: M.shiftMonth(nowMonth, 24), 'aria-label': 'Month', onchange: () => { if (/^\d{4}-\d{2}$/.test(input.value)) { m = input.value; onchange(); } else input.value = m; }}), step = n => () => { m = M.shiftMonth(m, n); input.value = m; onchange(); };
    return {node: el('div', {class: 'mn-month'}, el('button', {type: 'button', 'aria-label': 'Previous month', onclick: step(-1)}, '‹'), input, el('button', {type: 'button', 'aria-label': 'Next month', onclick: step(1)}, '›')), get value() { return m; }};
  }
  // Income for one month: what regular income adds up to, or the average of recent recorded months.
  function monthlyIncome() { const r = M.recurringMonthly(list('recurring')).income; if (r) return {value: r, from: 'your regular income'}; const past = [1, 2, 3].map(i => M.month(list('tx'), M.shiftMonth(nowMonth, -i)).income).filter(Boolean); return past.length ? {value: M.cents(past.reduce((a, b) => a + b, 0) / past.length), from: 'your recorded income'} : null; }
  // One point of net worth history a day, saved when a balance changes.
  const remember = () => { const n = M.netWorth(all()); return store.save([{kind: 'snapshots', id: M.today(), data: {assets: n.assets, debts: n.debts}}]).catch(() => {}); };
  const all = () => ({assets: list('assets'), holdings: list('holdings'), deposits: list('deposits'), debts: list('debts'), recurring: list('recurring'), policies: list('policies')});
  async function settle(r) { const changes = [{kind: 'recurring', id: r.id, data: {...r, next: M.next(r.next, r.every, r.day)}}, {kind: 'tx', data: {date: r.next > today ? today : r.next, type: r.type, amount: r.amount, cat: r.cat, note: r.name}}]; await attempt(() => store.save(changes), r.type === 'in' ? 'Added to your income.' : 'Marked as paid and added to your spending.'); }
  const txForm = (fixed = {}) => recordForm('tx', {value: {date: today, ...fixed}, fields: ['type', 'amount', 'cat', 'date', 'note'], submit: 'Add', onsave: {done: (data, form) => { say(data.type === 'in' ? 'Income added.' : 'Spending added.'); form.elements.amount.value = ''; form.elements.note.value = ''; form.elements.amount.focus(); }}});

  const pages = {};
  // ==== Overview ====================================================================================================
  pages.overview = root => {
    const top = el('div'), quick = el('div'), due = el('div'), flow = el('div'), state = el('div'), mine = recordsPanel();
    root.append(top, quick, due, flow, state, mine.node);
    quick.append(section('Add income or spending', txForm()));
    return () => {
      const a = all(), tx = list('tx'), net = M.netWorth(a), now = M.month(tx, nowMonth), up = M.upcoming(a), budgets = M.budget(list('budgets'), tx, nowMonth), goals = list('goals'), debts = a.debts.filter(d => d.balance > 0);
      const has = net.assets || net.debts;
      replace(top, store.empty ? el('div', {class: 'mn-start'}, el('h2', null, 'Start with one number'), el('p', null, 'Add something you spent today, or begin with the question you want answered.'), el('ul', null, [['What am I worth?', '/net-worth'], ['Where does my money go?', '/income-and-expenses'], ['How do I pay off my debts?', '/debt-planner'], ['How much should I save each month?', '/savings-goals']].map(([t, h]) => el('li', null, el('a', {href: P + h}, t)))))
        : figures([['Net worth', has ? money(net.net) : '—', has ? `${money(net.assets, true)} owned, ${money(net.debts, true)} owed` : go('Add what you own and owe', P + '/net-worth')], [`Income in ${monthName(nowMonth).split(' ')[0]}`, money(now.income)], ['Spending', money(now.spent)], ['Left over', money(now.left), now.rate === null ? null : `${pct(now.rate, 0)} of income`, now.left < 0 ? 'negative' : '']]));
      replace(due, up.length ? section('Coming up in 30 days', el('ul', {class: 'mn-due'}, up.map(x => { const r = x.kind === 'recurring' && a.recurring.find(i => i.id === x.id); return el('li', null, el('span', {class: 'mn-what'}, x.what), el('span', {class: 'mn-when'}, x.days < 0 ? `${plural(-x.days, 'day')} late` : x.days === 0 ? 'Today' : day(x.date)), el('span', {class: 'mn-num'}, x.amount ? (x.type === 'in' ? '+' : '') + money(x.amount) : ''), r ? button(r.type === 'in' ? 'Received' : 'Mark as paid', () => settle(r), 'text-button') : go('Open', P + (x.kind === 'policies' ? '/insurance' : '/deposit-calculator'))); })), el('div', {class: 'actions'}, calendarButton('Add reminders to my calendar', 'reminders', () => dueEvents(a)))) : null);
      const hist = M.history(tx, nowMonth, 6);
      replace(flow, hist.some(h => h.income || h.spent) ? section('Income and spending, last 6 months', chart({type: 'columns', labels: hist.map(h => monthName(h.month).split(' ')[0]), label: 'Month', series: [{name: 'Income', values: hist.map(h => h.income)}, {name: 'Spending', values: hist.map(h => h.spent)}], summary: 'Income and spending for each of the last 6 months'}), el('p', null, go('See every entry', P + '/income-and-expenses'))) : null);
      const plan = debts.length ? M.debtPlan(debts, 0, 'minimum') : null;
      replace(state, budgets.rows.length ? section('Budget this month', el('ul', {class: 'mn-progress'}, budgets.rows.slice(0, 4).map(r => el('li', null, el('span', null, r.cat), el('span', {class: 'mn-num'}, `${money(r.used)} of ${money(r.amount)}`), meter(r.cat, r.pct, r.left < 0)))), el('p', null, go('Open my budget', P + '/budgeting'))) : null,
        goals.length ? section('Savings goals', el('ul', {class: 'mn-progress'}, goals.slice(0, 4).map(g => { const x = M.goal(g); return el('li', null, el('span', null, g.name), el('span', {class: 'mn-num'}, `${money(g.saved)} of ${money(g.target)}`), meter(g.name, x.pct)); })), el('p', null, go('Open my goals', P + '/savings-goals'))) : null,
        debts.length ? section('Debts', el('p', null, `You owe ${money(net.debts)} across ${plural(debts.length, 'debt')}. `, plan.done ? `At your current payments, you could be debt free in ${span(plan.months)}, by ${monthName(M.addMonths(today, plan.months), true)}.` : 'At your current payments, at least one balance never clears.'), el('p', null, go('Compare payoff plans', P + '/debt-planner'))) : null);
      mine.render();
    };
  };
  const dueEvents = a => [...a.recurring.map(r => ({id: 'bill-' + r.id, date: r.next, what: `${r.name}: ${r.type === 'in' ? 'income due' : 'payment due'}`, every: r.every, day: r.day})), ...a.policies.filter(p => p.renews).map(p => ({id: 'policy-' + p.id, date: p.renews, what: `${p.name} insurance renews`, before: 30})), ...(a.deposits || []).map(d => ({id: 'deposit-' + d.id, date: M.addMonths(d.start, d.months), what: `${d.name} deposit matures`, before: 7})).filter(e => e.date >= today)];
  /* Where records are kept, with every control the owner of the data needs in one place. */
  function recordsPanel() {
    const box = el('section', {class: 'mn-block mn-records', id: 'records', tabindex: '-1'}), pick = el('input', {type: 'file', accept: '.json,application/json', hidden: true});
    pick.addEventListener('change', async () => { const f = pick.files[0]; pick.value = ''; if (!f) return; if (f.size > 8e6) return say('That file is too large to be a FYNX Money backup.'); const n = await attempt(async () => store.import(await f.text())); if (n) say(`${plural(n, 'record')} restored.`); });
    const currency = el('select', {id: 'mn-currency', onchange: () => attempt(() => store.save([{kind: 'settings', id: 'default', data: {...store.settings, currency: currency.value}}]), 'Currency changed.')}, M.CURRENCIES.map(c => el('option', {value: c}, c)));
    function render() {
      const account = store.mode === 'account', counts = Object.keys(M.KINDS).filter(k => k !== 'settings').map(k => [S.LABELS[k], list(k).length]).filter(x => x[1]); currency.value = store.settings.currency;
      if (!account && store.storageBlocked) return replace(box, heading('My records'), note('This browser blocks storage. You can use the calculators. Enable site storage and reload to save or restore records.'));
      const copy = button('Download a copy', () => !account && store.unreadable ? D.download('fynx-money-recovery.json', store.rawDevice(), 'application/json') : D.download(`fynx-money-${today}.json`, JSON.stringify(store.export(), null, 1), 'application/json')), del = button(account ? 'Delete from my account' : 'Delete all records', () => {
        if (!confirm(account ? 'Delete every FYNX Money record from your FYNX account, on every device? This cannot be undone. Download a copy first if you may want it back.' : 'Delete every FYNX Money record in this browser? This cannot be undone. Download a copy first if you may want it back.')) return;
        attempt(async () => { await store.deleteAll(); if (!account) for (const k of Object.keys(localStorage)) if (k.startsWith('fynx_money_calc_')) localStorage.removeItem(k); }, 'All records deleted.'); }, 'secondary mn-danger');
      const extra = account && !store.deviceEmpty() ? el('div', {class: 'notice subtle'}, el('p', null, 'This browser also holds records that are not in your account.'), button('Add them to my account', () => attempt(() => store.moveToAccount(), 'Added to your account.')), ' ', button('Delete them from this browser', () => { if (confirm('Delete the records kept only in this browser?')) { localStorage.removeItem(S.KEY); store.readDevice(); store.emit(); } })) : null;
      replace(box, heading('My records'), el('p', null, account ? 'Your records are saved in your FYNX account. Only you can open them, on any device where you are signed in.' : 'Your records are saved in this browser only. FYNX cannot see them. Anyone who uses this browser can, and clearing its data deletes them.'),
        extra, account ? null : store.signedIn ? el('div', {class: 'mn-consent'}, el('p', null, 'You can keep them in your FYNX account instead, so they open on your other devices. They will be stored on FYNX servers under your account. You can delete them there at any time.'), button('Save them to my FYNX account', () => attempt(() => store.moveToAccount().then(done => say(done ? 'Saved to your FYNX account.' : 'You seem to be offline. The records will be sent when you reconnect.'))), 'primary')) : el('p', null, go('Sign in', '/auth/login?returnTo=' + encodeURIComponent(P)), ' if you want to keep them in your FYNX account.'),
        counts.length ? table('Records by type', [['Type'], ['Records', true]], counts) : null, el('div', {class: 'mn-field mn-currency'}, el('label', {for: 'mn-currency'}, 'Currency'), currency), el('div', {class: 'actions'}, copy, button('Restore from a copy', () => pick.click()), counts.length ? del : null), pick,
        note('Changing the currency changes the symbol only. Amounts are not converted. FYNX never asks for a bank password, and these pages do not connect to a bank.'));
    }
    return {node: box, render};
  }

  // ==== Budget ======================================================================================================
  pages.budgeting = root => {
    const top = el('div'), out = el('div'), month = monthPicker(() => render()), limits = records('budgets', {title: 'My limits', add: 'Add a limit', saveId: d => 'b-' + d.cat.replace(/\W+/g, '-').toLowerCase(), fields: ['cat', 'amount', 'per'], defaults: () => ({cat: M.SPENDING.find(c => !list('budgets').some(b => b.cat === c)), per: 'month'}), intro: 'One limit for each category. A yearly limit suits costs that do not come every month, like travel.', columns: [{label: 'Category', cell: b => b.cat}, {label: 'Limit', num: true, cell: b => `${money(b.amount)} a ${b.per}`}, {label: 'A month', num: true, cell: b => money(b.per === 'year' ? b.amount / 12 : b.amount)}]});
    const spend = section('Add spending', txForm({type: 'out'}));
    const fill = button('Suggest limits from my spending', async () => { const past = [1, 2, 3].map(i => M.month(list('tx'), M.shiftMonth(nowMonth, -i))).filter(m => m.spent > 0), have = new Set(list('budgets').map(b => b.cat)), sums = {}; for (const m of past) for (const [c, v] of m.outBy) if (!have.has(c)) sums[c] = (sums[c] || 0) + v / past.length; const changes = Object.entries(sums).map(([cat, v]) => ({kind: 'budgets', id: 'b-' + cat.replace(/\W+/g, '-').toLowerCase(), data: {cat, amount: Math.ceil(v / 5) * 5, per: 'month'}})); if (!changes.length) return say(past.length ? 'Every category you spent on already has a limit.' : 'This needs at least one full past month of spending.'); await attempt(() => store.save(changes), `${plural(changes.length, 'limit')} added from your average of ${plural(past.length, 'month')}. Change any you like.`); });
    root.append(el('div', {class: 'mn-bar'}, month.node, printButton()), top, out, spend, limits.node, el('div', {class: 'actions'}, fill, csvButton('Download as CSV', 'budget', () => [['Category', 'Limit', 'Per', 'Used', 'Left'], ...M.budget(list('budgets'), list('tx'), month.value).rows.map(r => [r.cat, r.amount, r.per, r.used, r.left])])));
    const render = () => {
      const tx = list('tx'), m = M.month(tx, month.value), b = M.budget(list('budgets'), tx, month.value), income = monthlyIncome(), over = b.rows.filter(r => r.left < 0);
      const used = M.cents(b.rows.filter(r => r.per === 'month').reduce((s, r) => s + r.used, 0)), planned = M.cents(b.rows.filter(r => r.per === 'month').reduce((s, r) => s + r.amount, 0));
      replace(top, figures([['Left to spend this month', b.rows.length ? money(planned - used) : '—', b.rows.length ? `${money(used)} used of ${money(planned)} in monthly limits` : 'Add your first limit below', planned - used < 0 ? 'negative' : ''], ['All spending', money(m.spent)], ['Budget for a year', b.rows.length ? money(b.yearly, true) : '—'], ['Income not yet planned', income && b.rows.length ? money(income.value - b.monthly) : '—', income ? `a month, from ${income.from}` : go('Add regular income', P + '/income-and-expenses'), income && income.value < b.monthly ? 'negative' : '']]));
      replace(out, b.rows.length ? section('Where each limit stands', el('ul', {class: 'mn-progress'}, b.rows.map(r => el('li', null, el('span', null, r.cat, r.per === 'year' ? el('small', null, 'this year') : null), el('span', {class: 'mn-num'}, `${money(r.used)} of ${money(r.amount)}`), meter(r.cat, r.pct, r.left < 0), el('small', {class: r.left < 0 ? 'negative' : null}, r.left < 0 ? `${money(-r.left)} over the limit` : `${money(r.left)} left`)))), over.length ? note(`${plural(over.length, 'category', 'categories')} over the limit. Moving money from a category with room keeps the total on plan.`) : null) : null,
        b.unplanned.length ? section('Spending without a limit', bars(b.unplanned, m.spent)) : null);
      limits.render();
    };
    return render;
  };

  // ==== Income, spending, bills =====================================================================================
  function salaryConverter() {
    const out = el('div', {role: 'status'});
    // Pay scenarios are transient. They never create income entries or save a salary in browser storage.
    const form = calculator({
      basis: {label: 'Pay basis', t: 'c', options: {hour: 'Hourly', week: 'Per paid week', month: 'Monthly', year: 'Annual'}, value: 'hour'},
      amount: field('Gross pay on that basis', '25', {max: 1e9}),
      hours: field('Hours per paid week', '40', {min: 0.01, max: 168}),
      weeks: field('Paid weeks per year', '52', {min: 0.01, max: 52})
    }, values => {
      if (!values) return replace(out);
      const r = window.FynxFinance.salary(values);
      if (r.error) return replace(out, note(r.error));
      replace(out, figures([['Annual gross', money(r.annual)], ['Average per month', money(r.monthly), 'annual pay ÷ 12'],
        ['Per paid week', money(r.weekly), 'annual pay ÷ paid weeks'], ['Per paid hour', money(r.hourly), 'weekly pay ÷ hours']]));
    });
    const node = section('Salary and hourly pay',
      note('Change the example to compare gross earnings. Include paid leave in the weeks count. Assumes regular hours, with no overtime premium, bonuses, taxes or deductions.'),
      form, out, note('These figures stay separate from your recorded income. Use take-home pay in ', go('your budget', P + '/budgeting'), '.'));
    node.id = 'salary';
    return {node, render: () => form.run()};
  }

  pages.cashflow = root => {
    const top = el('div'), charts = el('div'), split = el('div'), entries = el('div'), month = monthPicker(() => render()); let q = '', type = '', cat = '', whole = false, shown = 50;
    const bills = records('recurring', {title: 'Bills and regular income', add: 'Add a bill or income', fields: ['type', 'name', 'amount', 'cat', 'every', 'next'], defaults: d => ({type: d?.type || 'in', every: 'month', next: today, cat: d?.type === 'out' ? 'Housing' : 'Salary'}), intro: 'Your salary, rent, subscriptions and other amounts that repeat. They feed your budget, your debt-to-income ratio and your reminders.', sort: (a, b) => a.next.localeCompare(b.next), actions: r => [el('button', {type: 'button', onclick: () => settle(r)}, r.type === 'in' ? 'Received' : 'Paid')], columns: [{label: 'Name', cell: r => el('span', null, r.name, el('small', null, `${M.EVERY[r.every][0]}, next ${day(r.next)}`))}, {label: 'Amount', num: true, cell: r => (r.type === 'in' ? '+' : '') + money(r.amount)}]});
    const editHost = el('div'), search = el('input', {type: 'search', 'aria-label': 'Search entries', placeholder: 'Search entries', oninput: () => { q = search.value.trim().toLowerCase(); shown = 50; draw(); }}), typeSel = el('select', {'aria-label': 'Type', onchange: () => { type = typeSel.value; draw(); }}, el('option', {value: ''}, 'Income and spending'), el('option', {value: 'in'}, 'Income'), el('option', {value: 'out'}, 'Spending')), catSel = el('select', {'aria-label': 'Category', onchange: () => { cat = catSel.value; draw(); }}, el('option', {value: ''}, 'All categories'), [...M.INCOME, ...M.SPENDING].map(c => el('option', {value: c}, c))), range = el('select', {'aria-label': 'Dates', onchange: () => { whole = range.value === 'all'; draw(); }}, el('option', {value: 'month'}, 'This month'), el('option', {value: 'all'}, 'All dates'));
    const listHost = el('div'); entries.append(el('section', {class: 'mn-block'}, heading('Entries', csvButton('Download as CSV', 'income-and-spending', () => [['Date', 'Type', 'Category', 'Description', 'Amount'], ...found().map(t => [t.date, t.type === 'in' ? 'Income' : 'Spending', t.cat, t.note || '', t.type === 'in' ? t.amount : -t.amount])])), el('div', {class: 'mn-filters'}, search, typeSel, catSel, range), editHost, listHost));
    const salary = salaryConverter();
    root.append(el('div', {class: 'mn-bar'}, month.node, printButton(), go('Convert salary or hourly pay', '#salary')), top, section('Add income or spending', txForm()), charts, split, bills.node, entries, statementImport(), salary.node);
    const found = () => list('tx').filter(t => (whole || q || M.monthOf(t.date) === month.value) && (!type || t.type === type) && (!cat || t.cat === cat) && (!q || `${t.note || ''} ${t.cat} ${t.amount}`.toLowerCase().includes(q))).sort((a, b) => b.date.localeCompare(a.date) || b.u - a.u);
    function edit(t) { const close = () => { editHost.replaceChildren(); }; editHost.replaceChildren(el('h3', null, 'Edit entry'), recordForm('tx', {value: t, id: t.id, fields: ['type', 'amount', 'cat', 'date', 'note'], submit: 'Save changes', oncancel: close, onremove: () => { close(); removeEntry(t); }, onsave: {done: () => { close(); say('Changes saved.'); }}})); editHost.querySelector('select').focus(); }
    async function removeEntry(t) { if (await attempt(() => store.save([{kind: 'tx', id: t.id, remove: true}]))) say('Deleted.', button('Undo', () => attempt(() => store.save([{kind: 'tx', id: t.id, data: t}]), 'Restored.'), 'text-button')); }
    function draw() {
      const rows = found(), total = M.cents(rows.reduce((s, t) => s + (t.type === 'in' ? t.amount : -t.amount), 0));
      if (!rows.length) return replace(listHost, note(list('tx').length ? 'No entries match.' : 'Nothing here yet. Add your first entry above, or bring in a bank statement below.'));
      replace(listHost, el('p', {class: 'mn-note', role: 'status'}, `${plural(rows.length, 'entry', 'entries')}, ${money(total)} in total`), table('Entries', [['Entry'], ['Amount', true], ['']], rows.slice(0, shown).map(t => [el('span', null, t.note || t.cat, el('small', null, `${t.note ? t.cat + ', ' : ''}${day(t.date)}`)), (t.type === 'in' ? '+' : '−') + money(t.amount), el('span', {class: 'mn-row-actions'}, el('button', {type: 'button', 'aria-label': `Edit ${t.note || t.cat}`, onclick: () => edit(t)}, 'Edit'))])), rows.length > shown ? button(`Show more (${rows.length - shown} left)`, () => { shown += 200; draw(); }) : null);
    }
    const render = () => {
      const tx = list('tx'), m = M.month(tx, month.value), r = M.recurringMonthly(list('recurring')), hist = M.history(tx, month.value, 12), start = hist.findIndex(h => h.income || h.spent), view = start < 0 ? [] : hist.slice(Math.min(start, 9));
      replace(top, figures([['Left over', money(m.left), m.rate === null ? 'Income minus spending' : `You kept ${pct(m.rate, 0)} of your income`, m.left < 0 ? 'negative' : ''], ['Income', money(m.income)], ['Spending', money(m.spent)], ['Regular bills', r.bills ? money(r.bills) : '—', 'a month on average']]));
      replace(charts, view.length ? section('Cash flow by month', chart({type: 'columns', labels: view.map(h => monthName(h.month)), label: 'Month', series: [{name: 'Income', values: view.map(h => h.income)}, {name: 'Spending', values: view.map(h => h.spent)}], summary: 'Income and spending by month'})) : null);
      replace(split, m.outBy.length ? section('Where the money went', bars(m.outBy)) : null, m.inBy.length > 1 ? section('Where the money came from', bars(m.inBy)) : null);
      bills.render(); salary.render(); draw();
    };
    return render;
  };
  /* A bank statement (CSV, OFX, QFX or QIF), read in the browser. Nothing is saved until the reader has seen the rows and confirmed. */
  function statementImport() {
    const input = el('input', {type: 'file', accept: '.csv,.ofx,.qfx,.qif,text/csv,text/plain,application/x-ofx,application/vnd.intu.qfx', id: 'mn-csv'}), out = el('div'), box = el('section', {class: 'mn-block'}, heading('Bring in a bank statement'), note('Download your entries from your bank’s website, then choose the file here. CSV, OFX, QFX (Quicken) and QIF files work. The file is read on this device and is never uploaded. Importing the same file twice does not create duplicates.'), el('label', {for: 'mn-csv', class: 'mn-file'}, 'Statement file', input), out);
    input.addEventListener('change', async () => {
      const f = input.files[0]; if (!f) return; if (f.size > 3e6) return replace(out, note('That file is larger than 3 MB. Download a shorter period from your bank.'));
      const {kind, rows} = M.parseBankFile(await f.text()); if (rows.length < 2 || rows[0].length < 2) return replace(out, note('No rows were found. The file needs a first row with column names, then one row for each entry.'));
      const g = M.guessColumns(rows), known = kind === 'OFX', cols = {'-1': 'Not in this file', ...Object.fromEntries(rows[0].map((h, i) => [i, h || `Column ${i + 1}`]))}, pick = (label, options, value) => ({label, t: 'c', options, value: String(value)}), preview = el('div');
      const form = calculator({date: pick('Date column', cols, g.date), order: pick('Date order', {mdy: 'Month / day / year', dmy: 'Day / month / year'}, g.order), note: pick('Description column', cols, g.note), amount: pick('Amount column', cols, g.amount), debit: pick('Money out column', cols, g.debit), credit: pick('Money in column', cols, g.credit), flip: pick('Amounts are', {no: 'Negative for spending', yes: 'Positive for spending'}, 'no')}, v => {
        const map = {date: +v.date, order: v.order, note: +v.note, amount: +v.amount, debit: +v.debit, credit: +v.credit, flip: v.flip === 'yes'}, {items, bad} = M.fromStatement(rows, map, list('tx')), have = new Set(list('tx').map(t => t.id)), fresh = items.filter(t => !have.has(t.id));
        replace(preview, el('p', {role: 'status'}, `${plural(fresh.length, 'new entry', 'new entries')}. ${items.length - fresh.length ? `${items.length - fresh.length} already here. ` : ''}${bad.length ? `${plural(bad.length, 'row')} could not be read and will be left out (first: line ${bad[0]}). ` : ''}`), g.sure || known ? null : note('Every day in this file is 12 or lower, so please check that the dates below are right.'),
          fresh.length ? table('Preview of the first entries', [['Entry'], ['Amount', true]], fresh.slice(0, 6).map(t => [el('span', null, t.note || '—', el('small', null, `${t.cat}, ${day(t.date)}`)), (t.type === 'in' ? '+' : '−') + money(t.amount)])) : null,
          fresh.length ? el('div', {class: 'actions'}, button(`Add ${plural(fresh.length, 'entry', 'entries')}`, async e => { e.target.disabled = true; const done = await attempt(() => store.save(fresh.map(t => ({kind: 'tx', id: t.id, data: t}))), `${plural(fresh.length, 'entry', 'entries')} added.`); if (done) { input.value = ''; replace(out); } else e.target.disabled = false; }, 'primary'), button('Cancel', () => { input.value = ''; replace(out); })) : null);
      });
      form.hidden = known; replace(out, form, preview); form.run();
    });
    return box;
  }

  // ==== Net worth ===================================================================================================
  const debtList = title => records('debts', {title, add: 'Add a debt', fields: ['name', 'kind', 'balance', 'apr', 'payment'], defaults: () => ({kind: 'card'}), after: remember, sort: (a, b) => b.balance - a.balance, columns: [{label: 'Debt', cell: d => el('span', null, d.name, el('small', null, `${M.DEBTS[d.kind]}, ${pct(d.apr, 2)}`))}, {label: 'Balance', num: true, cell: d => money(d.balance)}, {label: 'Payment', num: true, cell: d => money(d.payment)}]});
  pages.networth = root => {
    const top = el('div'), line = el('div'), split = el('div');
    const assets = records('assets', {title: 'What you own', add: 'Add an asset', fields: ['name', 'kind', 'value'], defaults: () => ({kind: 'cash'}), after: remember, sort: (a, b) => b.value - a.value, intro: 'Use what each item would sell for today, not what it cost.', columns: [{label: 'Asset', cell: a => el('span', null, a.name, el('small', null, M.ASSETS[a.kind]))}, {label: 'Value', num: true, cell: a => money(a.value)}]}), debts = debtList('What you owe');
    root.append(top, line, assets.node, el('p', {class: 'mn-note'}, 'Investments and fixed deposits are counted from their own pages: ', go('investments', P + '/investment-allocation'), ' and ', go('deposits', P + '/deposit-calculator'), '. Do not enter them twice.'), debts.node, split, el('div', {class: 'actions'}, csvButton('Download as CSV', 'net-worth', () => { const n = M.netWorth(all()); return [['Type', 'Group', 'Amount'], ...n.assetsBy.map(([a, v]) => ['Asset', a, v]), ...n.debtsBy.map(([a, v]) => ['Debt', a, -v]), ['Net worth', '', n.net]]; }), printButton()));
    return () => {
      const n = M.netWorth(all()), past = list('snapshots').sort((a, b) => a.id.localeCompare(b.id)), points = [...past.filter(s => s.id < today), ...(n.assets || n.debts ? [{id: today, assets: n.assets, debts: n.debts}] : [])], before = points.findLast(p => p.id <= M.addMonths(today, -1)) || (points.length > 1 ? points[0] : null), change = before ? n.net - (before.assets - before.debts) : null;
      replace(top, figures([['Your net worth', n.assets || n.debts ? money(n.net) : '—', change === null ? 'What you own minus what you owe' : `${change < 0 ? 'Down' : 'Up'} ${money(Math.abs(change))} since ${day(before.id)}`, n.net < 0 ? 'negative' : ''], ['You own', money(n.assets)], ['You owe', money(n.debts)], ['Debt compared with assets', n.ratio === null ? '—' : pct(n.ratio, 0)]]));
      replace(line, points.length > 1 ? section('Net worth over time', chart({labels: points.map(p => day(p.id)), series: [{name: 'Net worth', values: points.map(p => M.cents(p.assets - p.debts))}], summary: 'Net worth on each day a balance was saved'}), note('One point is saved on each day you change a balance. Points are evenly spaced, not to scale in time.')) : null);
      replace(split, n.assetsBy.length > 1 ? section('What it is made of', bars(n.assetsBy)) : null); assets.render(); debts.render();
    };
  };

  // ==== Debts =======================================================================================================
  pages.debts = root => {
    const top = el('div'), out = el('div'), ratio = el('div'), debts = debtList('Your debts'); let extra = 0;
    const form = calculator({extra: field('Extra you can pay each month', '100')}, v => { extra = v ? v.extra : null; draw(); }, {key: 'debt'});
    const share = calculator({income: field('Income before tax, a month', '', {over: true}), rent: field('Rent and housing costs not listed above, a month', '', {req: false})}, v => showRatio(v), {key: 'dti'});
    root.append(top, debts.node, el('section', {class: 'mn-block'}, heading('Compare payoff plans'), form, out), el('section', {class: 'mn-block'}, heading('Debt-to-income ratio'), note('The share of your income before tax that goes to debt payments. Fannie Mae, which buys many US mortgages, sets its limit at 36% for loans reviewed by hand, up to 45% with strong credit and savings, and 50% for loans its software reviews. Other lenders and countries differ.'), share, ratio), el('p', null, go('Plan one debt in detail', '/tools/debt-payoff'), ' · ', go('Compare loan offers or refinance', P + '/loan-calculator')));
    const NAMES = {avalanche: ['Avalanche', 'Highest rate first'], snowball: ['Snowball', 'Smallest balance first'], minimum: ['Current payments only', 'No extra, nothing moved to the next debt']};
    function draw() {
      const list_ = list('debts').filter(d => d.balance > 0); if (!list_.length || extra === null) return replace(out, note(list_.length ? 'Enter an amount to compare the plans.' : 'Add your debts above to compare the plans.'));
      const plans = Object.fromEntries(Object.keys(NAMES).map(k => [k, M.debtPlan(list_, k === 'minimum' ? 0 : extra, k)])), a = plans.avalanche, s = plans.snowball, m = plans.minimum, rows = Object.entries(plans).map(([k, p]) => [el('span', null, NAMES[k][0], el('small', null, NAMES[k][1])), p.done ? span(p.months) : 'Beyond projection', p.done ? monthName(M.addMonths(today, p.months)) : '—', p.done ? money(p.interest) : '—']);
      const complete = Object.entries(plans).filter(([, p]) => p.done);
      // A low payment can clear the higher-rate loan first yet leave it growing under snowball.
      // Never fill a truncated projection with zero balances or look up nonexistent payoff dates.
      const length = Math.max(a.points.length, s.points.length, m.done ? m.points.length : 0);
      const at = (p, i) => i < p.points.length ? p.points[i] : p.done ? 0 : null;
      const labels = Array.from({length}, (_, i) => i);
      const summary = [];
      if (a.done && m.done && m.interest - a.interest > .5) {
        summary.push(`Avalanche saves ${money(m.interest - a.interest)} in interest compared with current payments.`);
      }
      if (a.done && s.done) {
        const diff = M.cents(s.interest - a.interest);
        summary.push(Math.abs(diff) <= .5 ? 'Avalanche and snowball cost about the same here.' :
          `${diff > 0 ? 'Avalanche' : 'Snowball'} costs ${money(Math.abs(diff))} less in interest than ${diff > 0 ? 'snowball' : 'avalanche'}.`);
      }
      const order = a.done ? a.order : s.order;
      const dateFor = (plan, id) => {
        const debt = plan.order.find(x => x.id === id);
        return debt ? monthName(M.addMonths(today, debt.months)) : '—';
      };
      const chartPlans = complete.length === 3 ? [complete[0], complete[2]] : complete;
      const completedLength = Math.max(0, ...chartPlans.map(([, p]) => p.points.length));
      const samples = thin(labels.slice(0, completedLength));
      replace(out, table('Payoff plans', [['Plan'], ['Debt free in'], ['Date'], ['Interest', true]], rows),
        Object.entries(plans).filter(([, p]) => !p.done).map(([k, plan]) =>
          el('p', {class: 'notice'}, `${k === 'minimum' ? 'The current payment plan' : NAMES[k][0]} leaves a balance on ${plan.stuck.join(', ')} at the end of the projection.`)),
        summary.length ? el('p', null, summary.join(' ')) : null,
        complete.length ? chart({labels: samples.map(([, i]) => monthName(M.addMonths(today, i))),
          series: chartPlans.map(([k, plan]) => ({name: NAMES[k][0], values: samples.map(([, i]) => at(plan, i))})),
          summary: 'Total balances for plans with a projected payoff'}) : null,
        order.length ? el('details', {class: 'mn-data'}, el('summary', null, 'Order of payoff'),
          table('Order in which each debt is cleared', [['Debt'], ['Avalanche'], ['Snowball'], [a.done ? 'Interest, avalanche' : 'Interest, snowball', true]],
            order.map(d => [d.name, dateFor(a, d.id), dateFor(s, d.id), money(d.interest)]), true)) : null,
        el('div', {class: 'actions'}, csvButton('Download the plan as CSV', 'debt-plan', () => [['Month', 'Avalanche balance', 'Snowball balance', ...(m.done ? ['Current payments balance'] : [])], ...labels.map(i => [M.addMonths(today, i).slice(0, 7), at(a, i), at(s, i), ...(m.done ? [at(m, i)] : [])])]), printButton()), note('Estimate. It assumes fixed rates, no new borrowing and monthly interest. Card issuers usually add interest daily, so real figures differ slightly.'));
    }
    function showRatio(v) { if (!v) return replace(ratio); const r = M.dti(list('debts'), v.income, v.rent); replace(ratio, figures([['Debt-to-income ratio', pct(r.total, 1), r.total <= 36 ? 'Within 36%' : r.total <= 45 ? 'Above 36%, within 45%' : r.total <= 50 ? 'Above 45%, within 50%' : 'Above 50%'], ['Housing only', pct(r.housing, 1)]])); }
    let filled = false;
    return () => { const l = list('debts').filter(d => d.balance > 0), total = l.reduce((s, d) => s + d.balance, 0), cost = l.reduce((s, d) => s + d.balance * d.apr / 1200, 0); replace(top, figures([['You owe', l.length ? money(total) : '—', l.length ? plural(l.length, 'debt') : 'Add your debts below'], ['Interest a month, about', l.length ? money(cost) : '—'], ['Payments a month', l.length ? money(l.reduce((s, d) => s + d.payment, 0)) : '—'], ['Average rate', total ? pct(l.reduce((s, d) => s + d.balance * d.apr, 0) / total, 2) : '—']])); debts.render(); if (!filled) { filled = true; form.run(); const i = monthlyIncome(); if (!share.elements.income.value && i) share.elements.income.value = i.value; if (share.elements.income.value) share.run(); } else { draw(); if (share.elements.income.value) share.run(); } };
  };

  // ==== Goals and emergency fund ====================================================================================
  pages.goals = root => {
    const top = el('div'), cards = el('div'), fundOut = el('div'); let chosen = null;
    const goals = records('goals', {title: 'My goals', add: 'Add a goal', fields: ['name', 'kind', 'target', 'saved', 'monthly', 'apr', 'by'], defaults: () => ({kind: 'short'}), columns: [{label: 'Goal', cell: g => el('span', null, g.name, el('small', null, `${money(g.monthly)} a month${g.by ? `, by ${day(g.by)}` : ''}`))}, {label: 'Saved', num: true, cell: g => el('span', null, money(g.saved), el('small', null, `of ${money(g.target)}`))}], actions: g => [el('button', {type: 'button', 'aria-label': `Add money to ${g.name}`, onclick: () => add(g)}, 'Add money')]});
    const addHost = el('div'); function add(g) { const f = calculator({more: field(`Add to ${g.name}`, '', {over: true})}, () => {}), save = async () => { const values = f.run(true); if (!values) return; const n = values.more; if (await attempt(() => store.save([{kind: 'goals', id: g.id, data: {...store.get('goals', g.id), saved: M.cents(store.get('goals', g.id).saved + n)}}]), `${money(n)} added to ${g.name}.`)) replace(addHost); }; f.addEventListener('submit', save); f.append(el('div', {class: 'actions'}, el('button', {type: 'submit', class: 'primary'}, 'Add'), button('Cancel', () => replace(addHost)))); replace(addHost, f); f.elements.more.focus(); }
    const typical = () => M.typicalSpending(list('tx'));
    const fund = calculator({spending: field('Essential spending a month', '', {over: true}), months: field('Months to cover', '6', {max: 36, over: true}), saved: field('Already set aside', '0', {req: false}), monthly: field('You can add each month', '', {req: false})}, v => {
      if (!v) return replace(fundOut); const target = M.cents(v.spending * v.months), gap = Math.max(0, target - v.saved), g = M.goal({target, saved: v.saved, monthly: v.monthly});
      replace(fundOut, figures([['Emergency fund to aim for', money(target), `${v.months} months of essential spending`], ['Still to save', money(gap)], ['Covered today', `${D.num(v.saved / v.spending, 1)} months`], ['Ready in', gap ? v.monthly ? span(g.months) : '—' : 'Now', gap && g.date && v.monthly ? monthName(g.date, true) : null]]), el('div', {class: 'actions'}, button('Save as a goal', () => attempt(() => store.save([{kind: 'goals', id: 'emergency-fund', data: {name: 'Emergency fund', kind: 'emergency', target, saved: v.saved, monthly: v.monthly}}]), 'Saved to your goals.'), 'primary')));
    }, {key: 'fund'});
    root.append(top, el('section', {class: 'mn-block'}, heading('Emergency fund'), note('Money for a lost job, a repair or a medical bill. Three to six months of essential spending is a common aim. Someone with irregular income may want more.'), fund, fundOut), goals.node, addHost, cards, el('div', {class: 'actions'}, csvButton('Download as CSV', 'goals', () => [['Goal', 'Target', 'Saved', 'Monthly', 'Wanted by', 'Reached'], ...list('goals').map(g => [g.name, g.target, g.saved, g.monthly, g.by || '', M.goal(g).date || ''])])));
    let filled = false;
    return () => {
      const l = list('goals'), saved = l.reduce((s, g) => s + g.saved, 0), target = l.reduce((s, g) => s + g.target, 0), typ = typical();
      if (!filled) { filled = true; if (!fund.elements.spending.value && typ?.essential) { fund.elements.spending.value = typ.essential; fund.after(note(`Filled in from your last ${plural(typ.months, 'month')} of essential spending.`)); } if (fund.elements.spending.value) fund.run(); }
      replace(top, l.length ? figures([['Saved toward goals', money(saved), `${pct(saved / target * 100, 0)} of ${money(target)}`], ['Going in each month', money(l.reduce((s, g) => s + g.monthly, 0))], ['Goals', String(l.length)]]) : null);
      goals.render(); const pick = l.find(g => g.id === chosen) || l[0];
      replace(cards, l.length ? section('Am I on track?', el('ul', {class: 'mn-progress'}, l.map(g => { const x = M.goal(g); return el('li', null, el('span', null, g.name), el('span', {class: 'mn-num'}, pct(x.pct, 0)), meter(g.name, x.pct), el('small', null, x.months === 0 ? 'Reached.' : x.months === null ? 'Add a monthly amount to see a date.' : `Reached in ${span(x.months)}, ${monthName(x.date, true)}. `, g.by && x.months !== 0 ? x.onTrack ? `On track for ${day(g.by)}.` : `To make ${day(g.by)}, save ${money(x.needed)} ${x.monthsLeft ? 'a month' : 'now'}.` : null)); }))) : null,
        pick && M.goal(pick).months > 1 ? section('Projected balance', l.length > 1 ? el('div', {class: 'mn-field mn-pick'}, el('label', {for: 'mn-goal'}, 'Goal'), el('select', {id: 'mn-goal', onchange: e => { chosen = e.target.value; store.emit(); }}, l.map(g => el('option', {value: g.id, selected: g.id === pick.id}, g.name)))) : null, (() => { const p = thin(M.goal(pick).points); return chart({labels: p.map(([i]) => monthName(M.addMonths(today, i))), series: [{name: pick.name, values: p.map(x => x[1])}], summary: `Projected balance for ${pick.name}`}); })(), note('Estimate, using the monthly amount and interest rate you entered.')) : null);
    };
  };

  // ==== Loans =======================================================================================================
  pages.loans = root => {
    const out = el('div'), offers = el('div'), refi = el('div'), term = (l, v, o) => field(l, v, {max: 600, min: 1, whole: true, ...o}), rate = (l, v, o) => field(l, v, {max: 100, ...o});
    const kind = {label: 'Type of loan', t: 'c', options: M.DEBTS, value: 'mortgage'}, presets = {mortgage: [300000, 6.5, 360], auto: [30000, 7, 60], student: [30000, 6, 120], card: [5000, 22, 36], personal: [10000, 12, 36], secured: [20000, 9, 60], other: [10000, 10, 36]};
    const form = calculator({kind, amount: field('Loan amount', '300000', {over: true}), apr: rate('Interest rate, % a year', '6.5'), months: term('Term, months', '360'), extra: field('Extra each month', '0', {req: false}), fees: field('Fees paid up front', '0', {req: false})}, v => {
      if (!v) return replace(out); if (v.fees >= v.amount) return replace(out, note('Fees must be smaller than the loan.'));
      const r = M.loan(v);
      if (!r.rows.length) return replace(out, note('Enter a loan amount of at least 0.01.'));
      const first = r.rows[0].payment, actualExtra = Math.max(0, first - r.monthly);
      const years = Math.ceil(r.base.months / 12), bal = (rows, i) => i === 0 ? v.amount : rows[Math.min(i * 12, rows.length) - 1].balance, labels = Array.from({length: years + 1}, (_, i) => i);
      replace(out, figures([['Monthly payment', money(first), v.extra ? `${money(r.monthly)} plus ${money(actualExtra)} extra` : 'Principal and interest'], ['Total interest', money(r.interest)], ['Paid off in', span(r.months)], v.fees ? ['Rate with fees', pct(r.effective, 2), 'if kept to the end'] : ['Total paid', money(r.total)]]), v.extra ? el('p', null, `The extra saves ${money(r.savedInterest)} in interest and ends the loan ${span(r.savedMonths)} sooner.`) : null,
        years > 1 ? chart({labels: labels.map(i => `Year ${i}`), label: 'Year', series: [...(v.extra ? [{name: 'With extra payments', values: labels.map(i => M.cents(bal(r.rows, i)))}] : []), {name: v.extra ? 'Without extra' : 'Balance', values: labels.map(i => M.cents(bal(r.base.rows, i)))}], summary: 'Loan balance at the end of each year'}) : null,
        el('details', {class: 'mn-data'}, el('summary', null, 'Payment schedule, first 24 months'), table('Payment schedule', [['Month'], ['Payment', true], ['Interest', true], ['Principal', true], ['Balance', true]], r.rows.slice(0, 24).map(x => [String(x.month), money(x.payment), money(x.interest), money(x.principal), money(x.balance)]), true)),
        el('div', {class: 'actions'}, button('Add to my debts', () => attempt(() => store.save([{kind: 'debts', data: {name: M.DEBTS[v.kind], kind: v.kind, balance: v.amount, apr: v.apr, payment: M.cents(first)}}]).then(remember), 'Added to your debts and net worth.'), 'primary'), csvButton('Download full schedule as CSV', 'loan-schedule', () => [['Month', 'Payment', 'Interest', 'Principal', 'Balance'], ...r.rows.map(x => [x.month, ...[x.payment, x.interest, x.principal, x.balance].map(M.cents)])]), printButton()));
    }, {key: 'loan'});
    form.elements.kind.addEventListener('change', () => { const [a, r, m] = presets[form.elements.kind.value]; form.elements.amount.value = a; form.elements.apr.value = r; form.elements.months.value = m; form.run(); });
    const two = calculator({amount: field('Loan amount', '20000', {over: true}), ...Object.fromEntries([['a', 'Offer A', '8', '48', '0'], ['b', 'Offer B', '7', '60', '400']].flatMap(([k, group, r, m, f]) => [[k + 'Rate', rate('Interest rate, %', r, {group})], [k + 'Months', term('Term, months', m, {group})], [k + 'Fees', field('Fees', f, {req: false, group})]]))}, v => {
      if (!v) return replace(offers); if (Math.max(v.aFees, v.bFees) >= v.amount) return replace(offers, note('Fees for each offer must be smaller than the loan amount.')); const [a, b] = ['a', 'b'].map(k => M.loan({amount: v.amount, apr: v[k + 'Rate'], months: v[k + 'Months'], fees: v[k + 'Fees']})), d = M.cents(a.total - b.total);
      replace(offers, table('Two loan offers', [[''], ['Offer A', true], ['Offer B', true]], [['Monthly payment', money(a.monthly), money(b.monthly)], ['Interest', money(a.interest), money(b.interest)], ['Total cost with fees', money(a.total), money(b.total)], ['Rate with fees', pct(a.effective, 2), pct(b.effective, 2)]]), el('p', null, Math.abs(d) < 1 ? 'Both offers cost about the same in total.' : `Offer ${d > 0 ? 'B' : 'A'} costs ${money(Math.abs(d))} less in total.`, Math.abs(a.monthly - b.monthly) >= 1 && (a.monthly < b.monthly) !== (a.total < b.total) ? ` Offer ${a.monthly < b.monthly ? 'A' : 'B'} has the lower monthly payment.` : ''));
    }, {key: 'offers'});
    const change = calculator({balance: field('Balance today', '250000', {over: true}), apr: rate('Current rate, %', '7.25'), months: term('Months left', '324'), newApr: rate('New rate, %', '6.25'), newMonths: term('New term, months', '360'), fees: field('Cost to refinance', '5000', {req: false})}, v => {
      if (!v) return replace(refi); const r = M.refinance(v);
      replace(refi, figures([['Change in monthly payment', `${money(Math.abs(r.monthlySaving))} ${r.monthlySaving >= 0 ? 'less' : 'more'}`, `${money(r.oldMonthly)} now, ${money(r.newMonthly)} after`], ['Cost earned back in', r.breakEven === null ? 'Never' : span(r.breakEven)], ['Total cost over the loan', `${money(Math.abs(r.saving))} ${r.saving >= 0 ? 'less' : 'more'}`, 'with fees', r.saving < 0 ? 'negative' : '']]), r.monthlySaving > 0 && r.saving < 0 ? el('p', {class: 'notice'}, 'The payment falls but the loan costs more in total, because it runs longer.') : null);
    }, {key: 'refinance'});
    const flatOut = el('div'), flat = calculator({amount: field('Loan amount', '2000', {over: true}), rate: rate('Flat rate, % a year', '12'), months: term('Months', '12'), fees: field('Fees taken first', '40', {req: false})}, v => {
      if (!v) return replace(flatOut); if (v.fees >= v.amount) return replace(flatOut, note('Fees must be smaller than the loan amount.')); const r = window.FynxFinance.flatLoan(v);
      replace(flatOut, figures([['Real yearly rate', pct(r.real, 1), `not ${pct(v.rate, 1)}`], ['Monthly payment', money(r.payment)], ['Interest', money(r.interest)]]), note('A flat rate charges interest on the first amount for the whole term, even after you have repaid part of it. It is common in small loans, car loans and microfinance.'));
    }, {key: 'flat'});
    root.append(el('section', {class: 'mn-block'}, heading('Payment and payoff'), form, out), el('section', {class: 'mn-block'}, heading('Compare two offers'), two, offers), el('section', {class: 'mn-block'}, heading('Should I refinance?'), change, refi), el('section', {class: 'mn-block'}, heading('Is a flat rate a good deal?'), flat, flatOut), note('Numbers shown first are examples. Change them to yours. Results are estimates for a fixed rate with monthly payments. A mortgage payment also includes property tax and insurance: see the ', go('mortgage calculators', '/news/real-estate#calculators'), '.'));
    return () => { form.run(); two.run(); change.run(); flat.run(); };
  };

  // ==== Deposits ====================================================================================================
  function depositLadder() {
    const out = el('div', {role: 'status'});
    const form = calculator({
      total: field('Total principal', '10000', {min: 0.02, max: 1e9}),
      start: {...M.KINDS.deposits.start, label: 'Open all CDs on', value: today},
      cds: {t: 'g', label: 'Certificates of deposit', first: 'CD', min: 2, most: 12, keep: true, add: 'Add a CD',
        cols: {months: {label: 'Months', t: 'n', min: 1, max: 120}, apy: {label: 'APY, %', t: 'n', min: 0, max: 100}},
        rows: [3, 6, 12].map(months => ({months, apy: '3'}))}
    }, v => {
      if (!v) return replace(out);
      const n = v.cds.length, cents = Math.round(v.total * 100);
      if (cents / 100 !== v.total || cents < n)
        return replace(out, note('Use up to two decimal places and allow at least one cent for each CD.'));
      if (v.cds.some(c => !Number.isInteger(c.months)))
        return replace(out, note('Each CD term must be a whole number of months.'));
      // Keep allocation and aggregation in cents. APY is already an effective annual rate.
      const dates = new Map(), details = [];
      let proceeds = 0;
      for (const [i, c] of v.cds.entries()) {
        const principal = Math.floor(cents / n) + (i < cents % n ? 1 : 0);
        const d = M.deposit({kind: 'fixed', start: v.start, amount: principal / 100, months: c.months, apr: c.apy, comp: 'yearly'});
        const payout = Math.round(d.end * 100);
        const g = dates.get(d.matures) || {principal: 0, payout: 0, ids: []};
        g.ids.push(i + 1);
        g.principal += principal;
        g.payout += payout;
        proceeds += payout;
        dates.set(d.matures, g);
        details.push([i + 1, v.start, c.months, c.apy, d.matures, principal / 100, (payout - principal) / 100, payout / 100]);
      }
      const schedule = [...dates.keys()].sort();
      const format = new Intl.NumberFormat('en-US', {style: 'currency', currency: store.settings.currency,
        currencyDisplay: 'narrowSymbol', minimumFractionDigits: 2, maximumFractionDigits: 2});
      const amount = value => format.format(value / 100);
      replace(out,
        figures([['First payout', amount(dates.get(schedule[0]).payout), day(schedule[0])],
          ['Principal allocated', amount(cents), plural(n, 'CD')],
          ['Interest across all terms', amount(proceeds - cents)], ['Total paid out', amount(proceeds), 'across all maturity dates']]),
        schedule.length === 1 ? note('All CDs mature together. Use different terms to stagger your payouts.') : null,
        table('Estimated payouts by maturity date', [['Maturity'], ['Payout', true], ['CDs'], ['Principal', true], ['Interest', true]],
          schedule.map(date => {
            const g = dates.get(date);
            return [day(date), amount(g.payout), g.ids.join(', '), amount(g.principal), amount(g.payout - g.principal)];
          }), true),
        note('Estimated payout = principal × (1 + APY ÷ 100)', el('sup', null, '(months ÷ 12)'), '. Interest stays in each CD. Excludes taxes, fees and differences in bank day counts.'),
        csvButton('Download individual CDs as CSV', 'cd-ladder', () => [
          ['CD', 'Opened', 'Months', 'APY %', 'Maturity', 'Principal', 'Interest', 'Payout'], ...details]));
    });
    const node = section('CD ladder',
      note('Try 2 to 12 fixed-rate CDs. These example yields are hypothetical. Enter each annual percentage yield (APY) and term. Each CD receives an equal share, with any extra cents going to the first rows.'),
      form, out,
      note('The projection ends at maturity. Check automatic renewal terms and grace periods with the bank. Future rates are unknown. Early withdrawal may cost you a penalty. ',
        D.link('How CDs work · CFPB', 'https://www.consumerfinance.gov/ask-cfpb/what-is-a-certificate-of-deposit-cd-en-917/', true),
        ' · ', D.link('Renewals · CFPB', 'https://www.consumerfinance.gov/ask-cfpb/what-is-a-certificate-of-deposit-cd-rollover-or-renewal-en-923/', true),
        ' · ', go('Time deposits', '/finance-map/time-deposits')),
      note('This scenario stays separate from My deposits and your net worth.'));
    node.id = 'cd-ladder';
    return {node, render: () => form.run()};
  }

  pages.deposits = root => {
    const ladder = depositLadder();
    // A shortcut should open simple interest even if a saved compound scenario exists.
    // Use the same calculator without changing that scenario or creating a deposit.
    const simple = location.hash === '#simple-interest';
    const spec = M.KINDS.deposits, out = el('div'), cmp = el('div'), top = el('div');
    const form = calculator({kind: {...spec.kind, value: 'fixed'}, amount: field('Amount (each month for a recurring deposit)', '10000', {over: true}), apr: field('Interest rate, % a year', '4', {max: 100}), months: field('Term, months', '12', {min: 1, max: 600, whole: true}), comp: {...spec.comp, value: simple ? 'maturity' : 'monthly'}, tax: field('Tax on interest, %', '0', {req: false, max: 100}), inflation: field('Inflation, % a year', '0', {req: false, max: 100})}, v => {
      if (!v) return replace(out); const d = M.deposit(v), t = M.afterTax(d, v.tax, v.inflation, v.months), vals = Array.from({length: v.months + 1}, (_, i) => v.kind === 'recurring' ? i ? M.deposit({...v, months: i}).end : v.amount : i ? M.deposit({...v, months: i}).end : v.amount), p = thin(vals);
      replace(out, figures([['At the end you have', money(d.end), `${money(d.paid)} paid in`], ['Interest', money(d.interest)], ['Yearly yield (APY)', pct(d.apy, 2)], v.tax || v.inflation ? ['After tax and inflation', money(t.real), 'in today’s money'] : null]), v.months > 1 ? chart({labels: p.map(([i]) => `Month ${i}`), label: 'Month', series: [{name: 'Value', values: p.map(x => x[1])}], summary: 'Value of the deposit by month'}) : null,
        v.comp === 'maturity' ? note(v.kind === 'fixed' ? 'Simple interest = deposit × annual rate as a decimal × months ÷ 12.' :
          'Simple interest applies separately to each deposit for the remaining months.') : null);
    }, simple ? {} : {key: 'deposit'});
    const compare = calculator(Object.fromEntries(['A', 'B', 'C'].flatMap((n, i) => [[`r${n}`, field('Interest rate, %', ['4', '4.1', '3.9'][i], {max: 100, req: i < 2, group: 'Bank ' + n})], [`c${n}`, {...spec.comp, value: ['yearly', 'monthly', 'daily'][i], group: 'Bank ' + n}]]).concat([['amount', field('Amount', '10000', {over: true})], ['months', field('Term, months', '12', {min: 1, max: 600, whole: true})]])), v => {
      if (!v) return replace(cmp); const rows = ['A', 'B', 'C'].filter(n => n !== 'C' || compare.elements.rC.value.trim()).map(n => ({n, d: M.deposit({kind: 'fixed', amount: v.amount, apr: v['r' + n], comp: v['c' + n], months: v.months})})).sort((a, b) => b.d.end - a.d.end);
      replace(cmp, table('Deposit offers, best first', [['Bank'], ['Yield (APY)', true], ['Interest', true], ['At the end', true]], rows.map(r => ['Bank ' + r.n, pct(r.d.apy, 2), money(r.d.interest), money(r.d.end)])), rows[0].d.end === rows.at(-1).d.end ? el('p', null, 'The banks pay the same amount at the end of this term.') : el('p', null, `Bank ${rows[0].n} pays ${money(rows[0].d.end - rows.at(-1).d.end)} more than Bank ${rows.at(-1).n} over ${span(v.months)}.`));
    }, {key: 'deposit-offers'});
    const mine = records('deposits', {title: 'My deposits', add: 'Add a deposit', defaults: () => ({kind: 'fixed', comp: 'monthly', start: today}), after: remember, intro: 'Track what you hold and when it matures. Deposits count toward your net worth.', columns: [{label: 'Deposit', cell: d => el('span', null, d.name, el('small', null, `${pct(d.apr, 2)}, ${spec.kind.options[d.kind]}`), el('small', null, `Matures ${day(M.addMonths(d.start, d.months))}`))}, {label: 'Today, estimated', num: true, cell: d => el('span', null, money(M.deposit(d, today).now), el('small', null, `${money(M.deposit(d).end)} at the end`))}]});
    root.append(top, el('section', {class: 'mn-block', id: 'simple-interest'}, heading('What will it be worth?', go('Plan a CD ladder', '#cd-ladder')), form, out), el('section', {class: 'mn-block'}, heading('Compare banks'), compare, cmp), ladder.node, mine.node, el('div', {class: 'actions'}, calendarButton('Add maturity dates to my calendar', 'deposits', () => dueEvents({recurring: [], policies: [], deposits: list('deposits')}))), note('Rates shown first are examples, not offers. Banks may round or count days differently, and may charge a penalty for taking money out early. Check that your bank is covered by deposit insurance, such as ', D.link('FDIC in the US', 'https://www.fdic.gov/resources/deposit-insurance/understanding-deposit-insurance', true), '.'));
    let ran = false; return () => { if (!ran) ran = true; form.run(); compare.run(); ladder.render(); mine.render(); const l = list('deposits'); replace(top, l.length ? figures([['In deposits, estimated', money(l.reduce((s, d) => s + M.deposit(d, today).now, 0)), plural(l.length, 'deposit')], ['Next to mature', (() => { const n = l.map(d => M.addMonths(d.start, d.months)).filter(d => d >= today).sort()[0]; return n ? day(n) : '—'; })()]]) : null); };
  };

  // ==== Insurance ===================================================================================================
  pages.insurance = root => {
    const top = el('div'), lifeOut = el('div'), disOut = el('div'), healthOut = el('div');
    const policies = records('policies', {title: 'My policies', add: 'Add a policy', defaults: () => ({kind: 'auto', every: 'month'}), intro: 'Keep every policy in one list. Do not enter policy numbers, ID numbers or medical details.', actions: p => p.premium ? [el('button', {type: 'button', 'aria-label': `Add ${p.name} premium to my bills`, onclick: () => attempt(() => store.save([{kind: 'recurring', id: 'policy-' + p.id, data: {name: p.name + ' insurance', type: 'out', amount: p.premium, cat: 'Insurance', every: p.every, next: store.get('recurring', 'policy-' + p.id)?.next || M.next(today, p.every)}}]), 'Added to your bills. Check the next date there.')}, 'Add to bills')] : [], columns: [{label: 'Policy', cell: p => el('span', null, p.name, el('small', null, [M.POLICIES[p.kind], p.insurer].filter(Boolean).join(', ')), p.renews ? el('small', null, `Renews ${day(p.renews)}`) : null, p.note ? el('small', null, p.note) : null)}, {label: 'Cost a year', num: true, cell: p => el('span', null, money(M.perMonth(p.premium, p.every) * 12), p.cover ? el('small', null, `covers ${money(p.cover, true)}`) : null)}]});
    const life = calculator({income: field('Yearly income to replace', '60000'), years: field('For how many years', '10', {max: 60}), debts: field('Debts to clear', '0', {req: false}), education: field('Education costs to cover', '0', {req: false}), final: field('Funeral and final costs', '10000', {req: false}), savings: field('Savings your family could use', '0', {req: false}), cover: field('Life cover you have now', '0', {req: false})}, v => { if (!v) return replace(lifeOut); const r = M.lifeNeeds(v); replace(lifeOut, figures([[r.gap ? 'Extra cover to consider' : 'You look covered', r.gap ? money(r.gap, true) : money(0, true), r.gap ? 'needs minus what you already have' : 'on these numbers'], ['Your family’s needs', money(r.need, true)], ['Already in place', money(r.have, true)]])); }, {key: 'life'});
    const dis = calculator({spending: field('Essential spending a month', '3000', {over: true}), employer: field('Sick pay or employer cover a month', '0', {req: false}), other: field('Other income a month', '0', {req: false}), savings: field('Emergency savings', '0', {req: false})}, v => { if (!v) return replace(disOut); const r = M.disability(v); replace(disOut, figures([['Shortfall if you could not work', money(r.gap), 'a month'], ['Savings would last', r.months === null ? 'No shortfall' : `${D.num(r.months, 1)} months`]])); }, {key: 'disability'});
    const plans = ['A', 'B'], health = calculator({...Object.fromEntries(plans.flatMap((n, i) => [[`p${n}`, field('Premium a month', ['250', '420'][i], {group: 'Plan ' + n})], [`d${n}`, field('Deductible', ['5000', '1000'][i], {group: 'Plan ' + n})], [`s${n}`, field('Your share after that, %', ['30', '20'][i], {max: 100, group: 'Plan ' + n})], [`l${n}`, field('Out-of-pocket limit', ['8000', '4000'][i], {group: 'Plan ' + n})]])), care: field('Your medical bills in a year, before insurance', '6000')}, v => {
      if (!v) return replace(healthOut); const plan = n => ({premium: v['p' + n], deductible: v['d' + n], share: v['s' + n], limit: v['l' + n]}), at = c => plans.map(n => M.healthPlan(plan(n), c)), rows = [['No medical care', 0], ['Your estimate', v.care], ['A very bad year', 1e7]].map(([t, c]) => { const [a, b] = at(c); return [t, money(a.total), money(b.total), Math.abs(a.total - b.total) < 1 ? 'Same' : `Plan ${a.total < b.total ? 'A' : 'B'} by ${money(Math.abs(a.total - b.total))}`]; });
      let cross = null; for (let c = 0, s = Math.sign(at(0)[0].total - at(0)[1].total); c <= 100000 && s; c += 50) { const d = at(c), n = Math.sign(d[0].total - d[1].total); if (n && n !== s) { cross = c; break; } }
      replace(healthOut, table('Yearly cost of two health plans', [['Year'], ['Plan A', true], ['Plan B', true], ['Cheaper']], rows), cross ? el('p', null, `The cheaper plan changes at about ${money(cross, true)} of medical bills in a year.`) : null, plans.some(n => v['l' + n] < v['d' + n]) ? note('An out-of-pocket limit is normally at least as large as the deductible. Check that figure.') : null);
    }, {key: 'health'});
    root.append(top, policies.node, el('div', {class: 'actions'}, calendarButton('Add renewal dates to my calendar', 'renewals', () => dueEvents({recurring: [], policies: list('policies')})), csvButton('Download as CSV', 'policies', () => [['Policy', 'Kind', 'Insurer', 'Cover', 'Premium', 'Paid', 'Renews', 'Notes'], ...list('policies').map(p => [p.name, M.POLICIES[p.kind], p.insurer || '', p.cover || '', p.premium, M.EVERY[p.every][0], p.renews || '', p.note || ''])]), printButton()),
      el('section', {class: 'mn-block'}, heading('How much life insurance?'), life, lifeOut), el('section', {class: 'mn-block'}, heading('If you could not work'), dis, disOut), el('section', {class: 'mn-block'}, heading('Compare two health plans'), health, healthOut), note('Numbers shown first are examples. FYNX does not sell insurance, quote prices or recommend a policy. Read the policy document for what is and is not covered.'));
    return () => { const l = list('policies'), next = l.filter(p => p.renews && p.renews >= today).sort((a, b) => a.renews.localeCompare(b.renews))[0], missing = ['life', 'health', 'disability', 'home'].filter(k => !l.some(p => p.kind === k)); replace(top, l.length ? figures([['Insurance costs', money(l.reduce((s, p) => s + M.perMonth(p.premium, p.every) * 12, 0)), 'a year'], ['Policies', String(l.length)], ['Next renewal', next ? day(next.renews) : '—', next?.name]]) : null, l.length && missing.length ? note(`Not on your list: ${missing.map(k => M.POLICIES[k].toLowerCase()).join(', ')}. You may not need all of them, or may have them through work.`) : null); policies.render(); life.run(); dis.run(); health.run(); };
  };

  // ==== Investments =================================================================================================
  pages.investments = root => {
    const top = el('div'), out = el('div'), feeOut = el('div'); let fresh = 0;
    const holdings = records('holdings', {title: 'What you hold', add: 'Add an investment', fields: ['name', 'kind', 'value', 'fee'], defaults: () => ({kind: 'stocks'}), after: remember, sort: (a, b) => b.value - a.value, intro: 'Enter values from your own statements. They are not updated from the market. To track shares with public prices, use the portfolio tracker.', columns: [{label: 'Investment', cell: h => el('span', null, h.name, el('small', null, M.CLASSES[h.kind]))}, {label: 'Value', num: true, cell: h => money(h.value)}, {label: 'Yearly fee', num: true, cell: h => h.fee ? pct(h.fee, 2) : '—'}]});
    const targets = records('targets', {title: 'Your target mix', add: 'Add a target', saveId: d => 't-' + d.kind, fields: ['kind', 'pct'], defaults: () => ({kind: Object.keys(M.CLASSES).find(k => !list('targets').some(t => t.kind === k))}), intro: 'The share of your money you want in each kind of investment. Together they should reach 100%.', columns: [{label: 'Kind', cell: t => M.CLASSES[t.kind]}, {label: 'Target', num: true, cell: t => pct(t.pct, t.pct % 1 ? 1 : 0)}]});
    const cash = calculator({fresh: field('New money to invest', '0', {req: false})}, v => { fresh = v ? v.fresh : null; draw(); }, {key: 'rebalance'});
    const fees = calculator({value: field('Invested today', '10000'), monthly: field('Added each month', '200', {req: false}), growth: field('Assumed growth before fees, % a year', '6', {max: 30}), fee: field('Yearly fee, %', '1', {max: 20}), years: field('Years', '25', {min: 1, max: 60, whole: true})}, v => { if (!v) return replace(feeOut); const r = M.feeCost(v); replace(feeOut, figures([['Lost to fees', money(r.cost, true), `over ${plural(v.years, 'year')}`], ['Without the fee', money(r.without.at(-1), true)], ['With the fee', money(r.net.at(-1), true)]]), chart({labels: r.net.map((_, i) => `Year ${i}`), label: 'Year', series: [{name: 'Without the fee', values: r.without}, {name: 'With the fee', values: r.net}], summary: 'Growth with and without the yearly fee', format: x => money(x, true)}), note('Hypothetical. It assumes the same growth every year, which real markets do not deliver.')); }, {key: 'fees'});
    root.append(top, holdings.node, targets.node, el('section', {class: 'mn-block'}, heading('Back to your target'), cash, out), el('section', {class: 'mn-block'}, heading('What do fees cost?'), fees, feeOut), el('p', null, go('Track shares and prices', '/tools/portfolio-tracker'), ' · ', go('Test a price shock', '/tools/portfolio-stress-test'), ' · ', go('Plan retirement', '/tools/retirement')), note('Arithmetic on your own targets, not advice on what to hold. Selling can trigger tax and trading costs.'));
    function draw() {
      if (fresh === null) return replace(out);
      const h = list('holdings'), t = list('targets'), a = M.allocation(h, t, fresh); if (!h.length || !t.length) return replace(out, note('Add what you hold and your targets to see the difference.')); if (!a.ready) return replace(out, el('p', {class: 'notice'}, `Your targets add up to ${pct(a.set, a.set % 1 ? 1 : 0)}. Change them so they reach 100%.`));
      replace(out, el('ul', {class: 'mn-mix'}, a.rows.map(r => el('li', null, el('span', null, r.name), el('span', {class: 'mn-num'}, `${pct(r.pct)} now, ${pct(r.target, 0)} target`), el('span', {class: 'mn-track', 'aria-hidden': 'true'}, el('i', {style: `width:${Math.min(100, r.pct)}%`}), el('b', {style: `left:${Math.min(100, r.target)}%`}))))),
        table('Changes needed to reach your target', [['Kind'], ['Off target', true], ['Buy or sell', true], ...(fresh ? [['Put new money here', true]] : [])], a.rows.map(r => [r.name, `${r.drift > 0 ? '+' : r.drift < 0 ? '−' : ''}${D.num(Math.abs(r.drift), 1)} points`, Math.abs(r.trade) < 1 ? 'Nothing' : `${r.trade > 0 ? 'Buy' : 'Sell'} ${money(Math.abs(r.trade))}`, ...(fresh ? [r.add ? money(r.add) : '—'] : [])])), fresh ? note('The last column uses only the new money and sells nothing.') : null, el('div', {class: 'actions'}, csvButton('Download as CSV', 'rebalance', () => [['Kind', 'Value', 'Now %', 'Target %', 'Buy or sell'], ...a.rows.map(r => [r.name, r.value, M.cents(r.pct), r.target, r.trade])])));
    }
    let ran = false;
    return () => { const a = M.allocation(list('holdings'), list('targets')); replace(top, a.total ? figures([['Invested', money(a.total)], ['Fees', money(a.fees), `a year, ${pct(a.feeRate, 2)} on average`], ['Largest holding', pct(a.largest.value / a.total * 100, 0), a.largest.name]]) : null); holdings.render(); targets.render(); if (!ran) { ran = true; cash.run(); } else draw(); fees.run(); };
  };

  // ==== Start =======================================================================================================
  const bar = el('div', {class: 'mn-where'}), body = el('div'), render = pages[host.dataset.money](body);
  host.replaceChildren(bar, body);
  function draw() {
    replace(bar, el('span', null, store.unreadable && store.mode === 'device' ? 'The records in this browser cannot be read.' : store.mode === 'account' ? 'Saved in your FYNX account' : store.empty ? 'Free. No sign-in needed. Your numbers stay in this browser.' : 'Saved in this browser only'), go(store.mode === 'account' || store.empty ? 'My records' : store.signedIn ? 'Save to my account' : 'Keep a copy', host.dataset.money === 'overview' ? '#records' : P + '#records'));
    render();
  }
  // Leave a form alone while someone types in it: lists and results redraw, open forms do not.
  let queued = false; store.subscribe(() => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; draw(); }); } });
  const here = document.querySelector('#desk-nav [aria-current]'), strip = here?.parentElement; if (strip && strip.scrollWidth > strip.clientWidth) strip.scrollLeft = here.offsetLeft - strip.offsetLeft - 20;
  draw(); if (['#records', '#salary', '#simple-interest', '#cd-ladder'].includes(location.hash)) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  const connect = () => { if (window.FynxAccountSync && !store.remote) { store.connect(window.FynxAccountSync); return true; } return false; };
  if (!connect()) window.addEventListener('fynx:account-sync', connect);
})();
