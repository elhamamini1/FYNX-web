/* MODEL · An operating-company exercise for the Terminal course. Only the two
 * scenarios in the current page entry are used. No account or market data. */
(() => {
  'use strict';

  // Key, label, allowed range and two fictional practice cases (USD thousands).
  const fields = [
    ['sales', 'Annual sales', 0.01, 1e8, 1200, 1200],
    ['cash', 'Cash', 0, 1e8, 90, 90],
    ['ar', 'Receivables', 0, 1e8, 100, 100],
    ['ppe', 'Net fixed assets', 0, 1e8, 300, 300],
    ['debt', 'Debt', 0, 1e8, 200, 200],
    ['growth', 'Sales growth %', -99, 100, 8, 8],
    ['margin', 'EBITDA margin %', -100, 100, 18, 15],
    ['days', 'Collection days', 0, 365, 30, 60],
    ['capex', 'Capex / sales %', 0, 100, 6, 6],
    ['dep', 'Depreciation %', 0, 100, 10, 10],
    ['rate', 'Debt rate %', 0, 100, 5, 5],
    ['tax', 'Tax rate %', 0, 100, 25, 25]
  ];
  const sample = index => Object.fromEntries(fields.map(f => [f[0], f[4 + index]]));
  const valid = v => fields.every(([k, , lo, hi]) => Number.isFinite(v[k]) && v[k] >= lo && v[k] <= hi);
  const money = n => (Math.abs(n) < 0.005 ? 0 : n).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});

  function project(v) {
    if (!valid(v)) return null;
    const years = [{...v, equity: v.cash + v.ar + v.ppe - v.debt}];
    for (let t = 1; t <= 3; t++) {
      const prev = years[t - 1];
      const sales = prev.sales * (1 + v.growth / 100), ebitda = sales * v.margin / 100;
      const depreciation = prev.ppe * v.dep / 100, ebit = ebitda - depreciation;
      const interest = v.debt * v.rate / 100, pretax = ebit - interest;
      const tax = Math.max(0, pretax) * v.tax / 100, income = pretax - tax;
      const ar = sales * v.days / 365, release = prev.ar - ar, operating = income + depreciation + release;
      const investing = -sales * v.capex / 100, change = operating + investing, cash = prev.cash + change;
      const ppe = prev.ppe - depreciation - investing, assets = cash + ar + ppe;
      const debt = v.debt, equity = prev.equity + income, check = assets - debt - equity;
      years.push({sales, ebitda, depreciation, ebit, interest, pretax, tax, income,
        opening: prev.cash, release, operating, investing, change, cash, ar, ppe, assets, debt, equity, check});
    }
    return years.slice(1);
  }

  // With debt and spending fixed, closing cash rises with margin and falls with
  // collection days. Bisection also handles years on either side of a tax loss.
  function seek(v, driver, target) {
    if (!valid(v) || !['margin', 'days'].includes(driver) || !Number.isFinite(target)) return null;
    const [, , lo, hi] = fields.find(f => f[0] === driver);
    const closing = n => project({...v, [driver]: n})[2].cash;
    let [a, b] = driver === 'days' ? [hi, lo] : [lo, hi];
    const min = closing(a), max = closing(b);
    if (target < min || target > max) return {min, max};
    if (Math.abs(closing(v[driver]) - target) < 1e-7) return {value: v[driver]};
    for (let n = 0; n < 64; n++) {
      const mid = (a + b) / 2;
      if (closing(mid) < target) a = mid;
      else b = mid;
    }
    for (let precision = 4; precision <= 12; precision++) {
      const rounded = Number(b.toFixed(precision));
      if (Math.abs(closing(rounded) - target) < 0.0001) return {value: rounded};
    }
    return {value: b};
  }

  function cashGrid(v) {
    const axis = (base, step, min, max) => [-2, -1, 0, 1, 2].map(n => base + n * step)
      .filter(n => n >= min && n <= max);
    const columns = axis(v.days, 10, 0, 365);
    const rows = axis(v.margin, 2, -100, 100).reverse().map(margin => ({
      margin, values: columns.map(days => project({...v, days, margin})[2].cash)
    }));
    return {columns, rows};
  }

  // Spreadsheet range paste is atomic. Ignore rich text and never interpret
  // formulas, localized thousands separators or ambiguous blanks as numbers.
  function pasteRange(text, row, column) {
    if (!text || text.length > 4096 || row < 0 || column < 0) return null;
    const rows = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').map(line => line.split('\t'));
    const width = rows[0].length;
    if (column + width > 2 || row + rows.length > fields.length) return null;
    const changes = [];
    for (const [i, values] of rows.entries()) {
      if (values.length !== width) return null;
      const [, , lo, hi] = fields[row + i];
      for (const [j, cell] of values.entries()) {
        const n = Number(cell);
        if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(cell.trim()) || n < lo || n > hi) return null;
        changes.push({row: row + i, column: column + j, value: n});
      }
    }
    return changes;
  }

  // The same three statement sections feed the screen and the workbook.
  // Formulas use only authored row addresses. User inputs are numeric cells.
  const sections = [
    ['Income statement', [
      ['sales', 'Sales', (c, p) => (p === 'B' ? '$B$3' : p + '16') + '*(1+$B$8/100)'],
      ['ebitda', 'EBITDA', c => c + '16*$B$9/100'],
      ['depreciation', 'Depreciation', (c, p) => (p === 'B' ? '$B$6' : p + '34') + '*$B$12/100'],
      ['ebit', 'Operating profit', c => c + '17-' + c + '18'],
      ['interest', 'Interest', () => '$B$7*$B$13/100'],
      ['pretax', 'Pretax income', c => c + '19-' + c + '20'],
      ['tax', 'Income tax', c => 'MAX(0,' + c + '21)*$B$14/100'],
      ['income', 'Net income', c => c + '21-' + c + '22']
    ]],
    ['Cash flow', [
      ['opening', 'Opening cash', (c, p) => p === 'B' ? '$B$4' : p + '30'],
      ['release', 'Receivables released', (c, p) => (p === 'B' ? '$B$5' : p + '33') + '-' + c + '33'],
      ['operating', 'Operating cash flow', c => c + '23+' + c + '18+' + c + '26'],
      ['investing', 'Investing cash flow', c => '-' + c + '16*$B$11/100'],
      ['change', 'Net change', c => c + '27+' + c + '28'],
      ['cash', 'Closing cash', c => c + '25+' + c + '29']
    ]],
    ['Balance sheet', [
      ['cash', 'Cash before funding', c => c + '30'],
      ['ar', 'Receivables', c => c + '16*$B$10/365'],
      ['ppe', 'Net fixed assets', (c, p) => (p === 'B' ? '$B$6' : p + '34') + '-' + c + '18-' + c + '28'],
      ['assets', 'Total assets', c => 'SUM(' + c + '32:' + c + '34)'],
      ['debt', 'Debt', () => '$B$7'],
      ['equity', 'Equity', (c, p) => (p === 'B' ? 'SUM($B$4:$B$6)-$B$7' : p + '37') + '+' + c + '23'],
      ['check', 'Assets − debt − equity', c => c + '35-' + c + '36-' + c + '37']
    ]]
  ];
  const assumptions = [
    'USD thousands. The same annual assumptions apply in all three years.',
    'All sales are on credit. Receivables equal annual sales × collection days ÷ 365. Other operating costs are paid in cash.',
    'Depreciation applies to opening net fixed assets. Capex enters service at year end. Taxes apply only to positive pretax income.',
    'Debt stays fixed and all earnings are retained. Negative cash shows the funding gap before any additional financing.'
  ];
  function workbook(book, cases) {
    const summary = book.addWorksheet('Compare');
    const number = '#,##0.00;[Red](#,##0.00);0.00';
    const formula = (formula, result) => ({formula, result});
    const line = (s, values, header = false) => {
      const row = s.addRow(values);
      row.height = header ? 26 : 22;
      row.eachCell({includeEmpty: true}, cell => {
        const editable = typeof cell.value === 'number';
        cell.alignment = {vertical: 'middle', indent: 1};
        cell.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: header ? 'FF172520' : editable ? 'FFE5F2FF' : row.number % 2 ? 'FFF1F6F4' : 'FFFFFFFF'}};
        cell.font = {name: 'Arial', size: 11, bold: header, color: {argb: header ? 'FFFFFFFF' : editable ? 'FF095CAD' : 'FF14241E'}};
        if (!header) cell.numFmt = editable ? '#,##0.00####' : number;
      });
    };
    const [a, b] = cases.map((v, i) => {
      const s = book.addWorksheet('Case' + 'AB'[i], {views: [{state: 'frozen', ySplit: 2, xSplit: 1}]});
      s.columns = [34, 20, 21, 21, 21].map(width => ({width}));
      line(s, ['FYNX · Statement modeling', 'USD thousands', 'Year 1', 'Year 2', 'Year 3'], true);
      line(s, ['Blue cells are editable', 'Assumption', 'Minimum', 'Maximum'], true);
      fields.forEach(([key, name, lo, hi], j) => {
        line(s, [name, v[key], String(lo), String(hi)]);
        s.getCell('B' + (j + 3)).dataValidation = {type: 'decimal', operator: 'between', formulae: [lo, hi], showErrorMessage: true, error: 'Use the displayed range.'};
      });
      const years = project(v);
      sections.forEach(([title, rows]) => {
        line(s, [title, '', 'Year 1', 'Year 2', 'Year 3'], true);
        rows.forEach(([key, label, fx]) => line(s, [label, '', ...years.map((y, t) => formula(fx('CDE'[t], 'BCD'[t]), y[key]))]));
      });
      return years;
    });
    summary.columns = [34, 21, 21, 21, 21].map(width => ({width}));
    line(summary, ['FYNX · Training model', 'Year 3 · A', 'Year 3 · B', 'B − A'], true);
    for (const [k, name, row] of [['sales', 'Sales', 16], ['income', 'Net income', 23], ['operating', 'Operating cash flow', 27], ['cash', 'Closing cash', 30], ['check', 'Balance check', 38]]) {
      const r = summary.rowCount + 1;
      line(summary, [name, formula('CaseA!E' + row, a[2][k]), formula('CaseB!E' + row, b[2][k]), formula('C' + r + '-B' + r, b[2][k] - a[2][k])]);
    }
    line(summary, ['How to read the model'], true);
    for (const text of ['Edit the blue inputs on CaseA or CaseB. All results are hypothetical. A balanced model has a zero check in each year.', ...assumptions]) {
      const r = summary.addRow([text]);
      summary.mergeCells(r.number, 1, r.number, 5);
      r.height = 34;
      r.getCell(1).alignment = {wrapText: true, vertical: 'middle'};
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {fields, sample, project, seek, cashGrid, pasteRange, workbook};
    return;
  }

  (window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
    if (!PG) return;
    const {el, btn} = T;
    const block = (...children) => {
      const box = el('div', 'fm-row');
      box.append(...children);
      return box;
    };
    const title = text => el('h3', '', text);
    const note = text => el('p', 'fm-note', text);
    const status = () => {
      const n = note('');
      n.setAttribute('role', 'status');
      return n;
    };
    const input = (label, value = '', min, max) => {
      const n = el('input');
      n.type = 'number';
      n.step = 'any';
      if (min !== undefined) n.min = String(min);
      if (max !== undefined) n.max = String(max);
      n.inputMode = min >= 0 ? 'decimal' : 'text';
      n.autocomplete = 'off';
      n.setAttribute('aria-label', label);
      n.value = String(value);
      return n;
    };
    const tableHeader = (table, labels) => {
      const row = table.createTHead().insertRow();
      for (const label of labels) {
        const head = el('th', '', label);
        head.scope = 'col'; row.append(head);
      }
    };
    const labelledRow = (host, label) => {
      const row = host.insertRow(), head = el('th', '', label);
      head.scope = 'row'; row.append(head);
      return row;
    };
    function grid(v) {
      const box = el('section', 'fm-grid'), table = el('table'), scroll = el('div', 'fm-scroll');
      const {columns, rows} = cashGrid(v), base = project(v)[2].cash;
      box.append(title('Year 3 cash · Case B'), note('Rows change the EBITDA margin. Columns change collection days. The highlighted cell uses your inputs.'));
      table.setAttribute('aria-label', 'Year 3 cash by margin and collection days');
      const axisLabel = value => Number(value.toFixed(4)).toString();
      tableHeader(table, ['Margin', ...columns.map(d => axisLabel(d) + ' d')]);
      const body = table.createTBody();
      for (const {margin, values} of rows) {
        const tr = labelledRow(body, axisLabel(margin) + '%');
        values.forEach((n, i) => {
          const cell = tr.insertCell();
          cell.textContent = money(n);
          if (margin === v.margin && columns[i] === v.days) cell.className = 'fm-base';
          else if (n !== base) cell.className = n < base ? 'fm-below' : 'fm-above';
        });
      }
      scroll.tabIndex = 0;
      scroll.setAttribute('role', 'region');
      scroll.setAttribute('aria-label', 'Cash sensitivity table');
      scroll.append(table);
      box.append(scroll, note('Green is above the current case. Red is below it. The table omits values outside the allowed ranges.'));
      return box;
    }
    function practice(v, years) {
      const box = el('section', 'fm-practice');
      box.append(title('Check your work · Case B'), note('Enter USD thousands to two decimals. Scores stay here and do not affect course completion.'));
      const y = years[0], z = years[2], extra = v.days <= 355 ? 10 : -10;
      const questions = [
        ['How much of year 1 sales is still unpaid at year end?', y.ar,
          'Multiply year 1 sales by collection days and divide by 365.',
          money(y.sales) + ' × ' + v.days + ' ÷ 365'],
        ['How much cash did operations generate in year 1?', y.operating,
          'Add depreciation back to profit, then subtract the increase in receivables.',
          money(y.income) + ' + ' + money(y.depreciation) + ' + (' + money(v.ar) + ' − ' + money(y.ar) + ')'],
        ['If collections take 10 days ' + (extra > 0 ? 'longer' : 'less') + ' each year, what is the new year 3 closing cash?',
          z.cash - z.sales * extra / 365, 'Only the ending receivable balance changes cumulative cash. Profit is unaffected.',
          money(z.cash) + (extra > 0 ? ' − ' : ' + ') + money(z.sales) + ' × 10 ÷ 365']
      ];
      const answers = questions.map(([question, answer, hint, working], i) => {
        const label = el('label', '', (i + 1) + '. ' + question), value = input(question), feedback = note('');
        const show = el('details');
        show.append(el('summary', '', 'Hint'), note(hint));
        label.append(value);
        box.append(label, show, feedback);
        return {value, answer, feedback, working};
      });
      const score = status();
      const grade = btn('Check answers', 'fm-primary', () => {
        let correct = 0;
        for (const {value, answer, feedback, working} of answers) {
          const entered = value.valueAsNumber;
          const ok = Math.abs(entered - answer) <= 0.0100001;
          if (ok) correct++;
          feedback.classList.toggle('fm-ok', ok);
          feedback.textContent = !Number.isFinite(entered) ? 'Enter a number first.' :
            (ok ? 'Correct. ' : 'Review this step. ') + working + ' ≈ ' + money(answer) + ' (rounded).';
        }
        score.textContent = correct + ' of 3 correct. ' + (correct === 3 ? 'Try a new set of assumptions.' : 'Check the hints and try again.');
      });
      box.addEventListener('input', e => {
        const item = answers.find(o => o.value === e.target);
        if (item) { item.feedback.textContent = ''; score.textContent = ''; }
      });
      box.append(block(grade, score));
      return box;
    }

    function render() {
      const root = el('div', 'fm-model');
      const body = el('div', 'fm-body'), controls = el('section', 'fm-controls'), results = el('section', 'fm-results');
      const entries = [], error = status(), info = status(), seekInfo = status(), downloadInfo = status();
      const chart = el('div', 'fm-chart'), panel = el('div'), tabs = el('div', 'fm-tabs');
      let display = 'Case B', current = null, busy = false, exercise = null;
      async function download() {
        if (!current || exportBtn.disabled) return;
        const cases = current;
        busy = exportBtn.disabled = true; downloadInfo.textContent = 'Building workbook…';
        try {
          const {createWorkbook, save} = await import('/assets/js/valuation-export.js?v=20261229-model-1');
          const book = await createWorkbook('FYNX · Statement modeling');
          workbook(book, cases);
          await save(book, 'statement-model');
          downloadInfo.textContent = 'Workbook ready. Check your downloads.';
        } catch {
          downloadInfo.textContent = 'Workbook unavailable. Check your connection and try again.';
        } finally {
          busy = false;
          exportBtn.disabled = !current;
        }
      }
      const exportBtn = btn('Download Excel', 'fm-primary', download);
      const reset = btn('Reset practice', '', () => {
        if (!window.confirm('Replace both cases with the original practice values?')) return;
        entries.forEach(({cells, key}) => cells.forEach((field, i) => { field.value = sample(i)[key]; }));
        target.value = '';
        driver.value = 'days';
        exercise = null;
        update();
      });
      const actions = block(reset, exportBtn);
      const lead = el('div', 'fm-lead');
      lead.append(note('Fictional practice cases · USD thousands · Edits stay on this page. Download the workbook to keep both cases and formulas.'), actions);
      root.append(lead, downloadInfo, body);
      body.append(controls, results);

      const table = el('table', 'fm-inputs');
      table.setAttribute('aria-label', 'Scenario assumptions');
      tableHeader(table, ['Starting figures', 'Case A', 'Case B']);
      const tbody = table.createTBody();
      fields.forEach(([key, name, lo, hi], row) => {
        if (row === 5) {
          const sub = el('th', 'fm-heading', 'Annual assumptions');
          sub.colSpan = 3; tbody.insertRow().append(sub);
        }
        const tr = labelledRow(tbody, name);
        const cells = [0, 1].map(i => {
          const cell = input('Case ' + 'AB'[i] + ' · ' + name, sample(i)[key], lo, hi);
          tr.insertCell().append(cell);
          return cell;
        });
        entries.push({key, name, lo, hi, cells});
      });
      const copy = btn('Copy A to B', '', () => {
        entries.forEach(({cells}) => { cells[1].value = cells[0].value; });
        update();
      });
      const method = el('details');
      method.append(el('summary', '', 'Model assumptions'), ...assumptions.map(note));
      const pasteInfo = status();
      error.classList.add('fm-error');
      controls.append(block(title('Inputs'), copy), table, error, pasteInfo,
        note('Paste one or two columns of plain numbers from a spreadsheet into the first cell you want to change.'), method);
      table.addEventListener('input', update);
      table.addEventListener('paste', e => {
        const text = e.clipboardData?.getData('text/plain');
        if (!text || !/[\t\n\r]/.test(text)) return;
        const index = entries.findIndex(row => row.cells.includes(e.target));
        if (index < 0) return;
        e.preventDefault();
        const changes = pasteRange(text, index, entries[index].cells.indexOf(e.target));
        pasteInfo.classList.toggle('fm-error', !changes);
        if (!changes) {
          pasteInfo.textContent = 'Paste canceled. Check the range and use plain numbers within the input limits, without commas or % signs.';
          return;
        }
        for (const {row, column, value} of changes) entries[row].cells[column].value = value;
        update();
        pasteInfo.textContent = 'Pasted ' + changes.length + (changes.length === 1 ? ' cell.' : ' cells.');
      });

      const goal = el('section', 'fm-goal'), target = input('Target cash in year 3 for Case B'), driver = el('select');
      target.placeholder = 'Cash target';
      driver.setAttribute('aria-label', 'Change this input in Case B');
      for (const [k, text] of [['days', 'Collection days'], ['margin', 'EBITDA margin %']]) driver.append(new Option(text, k));
      const apply = btn('Solve for B', '', () => {
        if (!current) return;
        const result = seek(current[1], driver.value, target.valueAsNumber);
        if (!result) { seekInfo.textContent = 'Enter a cash target in USD thousands.'; target.focus(); return; }
        if (result.value === undefined) {
          seekInfo.textContent = 'Outside the possible range of ' + money(result.min) + ' to ' + money(result.max) + '. No inputs changed.';
          return;
        }
        const entry = entries.find(x => x.key === driver.value);
        entry.cells[1].value = result.value;
        update();
        seekInfo.textContent = 'Case B updated. ' + entry.name + ' ≈ ' + money(result.value) + '. Year 3 cash ≈ ' + money(project(current[1])[2].cash) + '.';
      });
      goal.append(title('Goal seek · Year 3 cash'), note('Set a cash target and choose which Case B input to change.'), block(target, driver, apply), seekInfo);
      goal.addEventListener('input', () => { seekInfo.textContent = ''; });
      target.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); apply.click(); } });
      const items = ['Case A', 'Case B', 'B − A', 'Cash grid', 'Practice'];
      items.forEach(name => tabs.append(btn(name, '', () => {
        if (display !== name) { display = name; details(); }
      })));
      tabs.setAttribute('role', 'group');
      tabs.setAttribute('aria-label', 'Statement view');
      results.append(title('Closing cash'), chart, info, goal, tabs, panel);

      function details() {
        const [a, b] = current.map(project);
        [...tabs.children].forEach((node, i) => node.setAttribute('aria-pressed', String(items[i] === display)));
        if (display === 'Practice') return panel.replaceChildren(exercise ||= practice(current[1], b));
        if (display === 'Cash grid') return panel.replaceChildren(grid(current[1]));
        const table = el('table', 'fm-statements');
        table.setAttribute('aria-label', 'Statements · ' + display);
        for (const [title, rows] of sections) {
          const body = table.createTBody(), banner = body.insertRow();
          [title, 'Year 1', 'Year 2', 'Year 3'].forEach(text => {
            const th = el('th', 'fm-heading', text);
            th.scope = 'col'; banner.append(th);
          });
          for (const [key, label] of rows) {
            const tr = labelledRow(body, label);
            for (let i = 0; i < 3; i++) {
              const value = display === 'B − A' ? b[i][key] - a[i][key] : (display === 'Case B' ? b : a)[i][key];
              const td = tr.insertCell();
              td.textContent = money(value);
              if (value <= -0.005) td.className = 'fm-down';
            }
          }
        }
        const scroll = el('div', 'fm-scroll');
        scroll.tabIndex = 0;
        scroll.setAttribute('role', 'region');
        scroll.setAttribute('aria-label', 'Three-year statements');
        scroll.append(table);
        panel.replaceChildren(scroll);
      }

      function update() {
        const cases = [{}, {}];
        let firstError = '';
        for (const {cells, key, name, lo, hi} of entries) {
          cells.forEach((field, i) => {
            const n = field.valueAsNumber;
            const invalid = !Number.isFinite(n) || n < lo || n > hi;
            field.setAttribute('aria-invalid', String(invalid));
            if (invalid && !firstError) firstError = 'Case ' + 'AB'[i] + ' · ' + name + ' must be between ' + lo + ' and ' + hi + '.';
            cases[i][key] = n;
          });
        }
        const invalid = !!firstError;
        if (!current || fields.some(([key]) => current[1][key] !== cases[1][key])) exercise = null;
        current = invalid ? null : cases;
        copy.disabled = !valid(cases[0]);
        exportBtn.disabled = invalid || busy;
        pasteInfo.textContent = '';
        seekInfo.textContent = '';
        error.textContent = firstError;
        results.hidden = invalid;
        if (invalid) return;
        const years = cases.map(project);
        const values = years.flat().map(y => y.cash);
        const min = Math.min(0, ...values), max = Math.max(0, ...values), span = max - min || 1;
        const delta = years[1][2].cash - years[0][2].cash;
        chart.replaceChildren();
        for (let t = 0; t < 3; t++) {
          const item = el('div', 'fm-pair');
          item.append(el('b', '', 'Year ' + (t + 1)));
          for (const [index, series] of years.entries()) {
            const value = series[t].cash, track = el('span', 'fm-track'), fill = el('i');
            fill.style.width = Math.abs(value) / span * 100 + '%';
            fill.style.left = (Math.min(0, value) - min) / span * 100 + '%';
            track.style.setProperty('--fm-axis', -min / span * 100 + '%');
            track.append(fill);
            item.append(el('span', '', 'AB'[index]), track, el('strong', value < 0 ? 'fm-down' : '', money(value)));
          }
          chart.append(item);
        }
        const balanced = years.flat().every(y => Math.abs(y.check) < 0.005);
        info.textContent = 'Year 3 · B − A = ' + money(delta) + ' · ' + (balanced ? 'All six periods balance.' : 'Check the balance sheet.') +
          (min < -0.005 ? ' Peak year-end funding gap across cases ' + money(-min) + '.' : '');
        details();
      }
      update();
      return root;
    }

    PG.add('model', 'Statement modeling', host => {
      PG.setHead('MODEL', 'Statement modeling', 'Compare three years of income, cash flow and balance sheets');
      const state = PG.pageState('model');
      host.append(state.root ||= render());
    });
    T.PAGE_NAMES.push('MODEL');
  });
})();
