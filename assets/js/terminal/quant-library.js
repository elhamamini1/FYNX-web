import {models, practice, simulate, symbolsFor} from './quant-library-engine.js?v=20261213-qlib-1';

const dataRoot = '/assets/data/terminal-quant/';
const origin = 'https://github.com/maxdeg0/awesome-astra-trading/tree/081fcf4bf0979dd0bc5545ea2c28581e76f8d699';
const quant101 = 'https://github.com/ruuOnChain/101-Quant-Strategies';
const groups = {
  trend: 'Trend following', momentum: 'Momentum', reversion: 'Mean reversion', statarb: 'Statistical arbitrage',
  rates: 'Rates & carry', seasonality: 'Calendar effects', allocation: 'Portfolio construction', learning: 'Statistical learning',
  equities: 'Equities', 'multi-asset': 'Multi-asset', commodities: 'Commodities', currencies: 'Currencies',
  'options-volatility': 'Options & volatility', crypto: 'Crypto', 'market-microstructure': 'Microstructure',
  'learning-map': 'Learning map', foundations: 'Foundations', backtesting: 'Validation', onchain: 'On-chain',
  risk: 'Risk', astra: 'AI workflows', tools: 'Data & tools', learn: 'Resources', 'glossary.md': 'Glossary',
  'interview-prep': 'Interviews'
};
const tabs = {strategies: 'Strategies', tests: 'Backtests', prompts: 'Prompts', study: 'Study', review: 'Risk review'};
const plan = 'learning-map/30-day-plan.md', checklist = 'backtesting/checklist.md';
const languages = {en: 'English', ja: '日本語', 'zh-CN': '简体中文'};
const category = key => groups[key.split('/')[+key.startsWith('strategies/')]];
const cache = new Map();
async function data(name) {
  if (!cache.has(name)) {
    const r = await fetch(dataRoot + name + '.json?v=' + (name === 'quant101' ? '20261225-quant101-1' : '20261213-qlib-1'));
    if (!r.ok) throw Error('Library data unavailable');
    cache.set(name, await r.json());
  }
  return cache.get(name);
}
const pct = n => (n * 100).toFixed(1) + '%';
const num = n => Number.isFinite(n) ? n.toFixed(2) : '—';

function download(name, value) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([value], {type: 'text/plain;charset=utf-8'}));
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

let account, observing = false;
const owner = state => state?.uid ? 'member-' + state.uid : 'guest';
function bindAccount(PG) {
  if (!window.FYNXPlan || observing) return;
  observing = true;
  const update = state => {
    const next = owner(state);
    if (account === next) return;
    if (!account && next === 'guest') { account = next; return; }
    account = next;
    PG.refresh('qlib');
  };
  window.FYNXPlan.onChange(update);
  window.FYNXPlan.ready().then(s => { if (!account) update(s); });
}

// Reuse the completed run's two growth series for the selected date window.
export function backtestChartView(result, holdoutOnly) {
  const {rows, cut, full, test, bench, benchTest} = result;
  return {
    dates: rows.slice(holdoutOnly ? cut : 0).map(r => r.day),
    strategy: (holdoutOnly ? test : full).curve,
    benchmark: (holdoutOnly ? benchTest : bench).curve,
    shade: holdoutOnly ? [] : [{from: cut, to: rows.length - 1, color: 'rgba(62,207,142,.1)'}]
  };
}

// Match the run's drawdown statistic: start at one unit and update each series' own peak.
export function backtestDrawdownCurve(curve) {
  let peak = 1;
  return curve.map(value => {
    peak = Math.max(peak, value);
    return value / peak - 1;
  });
}

// Report the first worst session and the first recovery to its prior peak.
export function backtestDrawdownEpisode(dates, values) {
  if (!dates.length || dates.length !== values.length) return null;
  let worst = -1;
  for (const [i, value] of values.entries()) {
    if (!Number.isFinite(value) || value < -1 || value > 0) return null;
    if (value < 0 && (worst === -1 || value < values[worst])) worst = i;
  }
  if (worst === -1) return {depth: 0};
  const recovered = values.findIndex((value, i) => i > worst && value === 0);
  return {depth: values[worst], trough: dates[worst], recovery: recovered < 0 ? null : dates[recovered]};
}

function drawdownEpisodeText(label, episode) {
  if (!episode) return label + ': drawdown dates unavailable.';
  if (!episode.depth) return label + ': no drawdown in this range.';
  const size = episode.depth > -.0005 ? 'less than 0.1% below its peak' : pct(-episode.depth) + ' below its peak';
  return label + ': worst drawdown was ' + size + ' on ' + episode.trough +
    (episode.recovery ? '; regained that peak on ' + episode.recovery + '.' : '; did not regain that peak in this range.');
}

// Reprice the same completed market run, without changing any fills or weights.
export function backtestCostReview(result, bps) {
  if (!Number.isFinite(bps) || bps < 0 || bps > 500) return null;
  const {rows, cut} = result;
  let full = 1, holdout = 1;
  for (let i = 0; i < rows.length; i++) {
    const {gross, turn} = rows[i];
    const multiple = 1 + (gross - turn * bps / 10000);
    if (!Number.isFinite(multiple) || multiple <= 0) return {unavailable: true};
    full *= multiple;
    if (i >= cut) holdout *= multiple;
    if (!Number.isFinite(full) || !Number.isFinite(holdout) || !full || !holdout) return {unavailable: true};
  }
  return {full: full - 1, holdout: holdout - 1};
}

function backtestSamples(result) {
  const {rows, cut, full, test, bench} = result, last = rows.length;
  return [
    ['Gross', result.gross, 0, last],
    [result.intraday ? 'Net overnight' : 'Net', full, 0, last],
    ['Before holdout', result.train, 0, cut],
    ['Holdout', test, cut, last],
    ['Net intraday', result.intraday, 0, last],
    ['Intraday holdout', result.intradayTest, cut, last],
    ['Benchmark', bench, 0, last],
    ['Benchmark holdout', result.benchTest, cut, last]
  ].filter(([, metrics]) => metrics);
}

// A compact record of the same completed run, independent of the chart view.
export function backtestSummaryCsv(result, {id, syms, opts, benchmark}) {
  const cell = value => {
    if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
    if (value == null) return '';
    const text = String(value).replace(/^[\s\x00-\x1f]*[=+\-@]/, match => "'" + match);
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const head = ['source','model','symbols','benchmark_no_fees','history_years_requested','cost_bps_per_side',
    'holdout_pct_requested','sessions_per_year','sample','first_date','last_date','observations',
    'total_return_fraction','cagr_fraction','annual_volatility_fraction','sharpe','t_stat','max_drawdown_fraction','up_days_fraction'];
  const lines = backtestSamples(result).map(([sample, m, start, end]) => [
    'Yahoo Finance daily history', id, syms.join(' '), benchmark, opts.years || 'All available', opts.bps,
    opts.holdout, result.ann, sample, result.rows[start].day, result.rows[end - 1].day, end - start,
    m.total, m.cagr, m.vol, m.sharpe, m.t, m.dd, m.hit
  ].map(cell).join(','));
  return [head.join(','), ...lines].join('\r\n');
}

export async function mount(T, PG, root, arg) {
  const {el, btn, store} = T;
  bindAccount(PG);
  const scope = account || 'guest';
  const localKey = key => 'qlib-' + scope + '-' + key;
  const live = () => root.isConnected && PG.isOpen() && (account || 'guest') === scope;
  const requested = store.get('qlib-language') || document.documentElement.lang;
  const lang = Object.hasOwn(languages, requested) ? requested : 'en';
  // The second collection is English only. The original library still opens if it cannot load.
  const [{docs: core, prompts}, added] = await Promise.all([data(lang), data('quant101').catch(() => null)]);
  const docs = {...core, ...added?.docs};
  const langOf = key => docs[key].set ? 'en' : lang;
  if (!live()) return;
  const guides = Object.keys(docs).filter(k => docs[k].idea);
  const lessons = Object.keys(docs).filter(k => !docs[k].idea);
  const selected = Object.hasOwn(docs, arg) ? arg : null;
  const model = String(arg || '').replace(/^run-/, '');
  const tab = selected ? (docs[selected].idea ? 'strategies' : 'study') :
    Object.hasOwn(tabs, arg) ? arg : Object.hasOwn(models, model) ? 'tests' : 'strategies';
  const go = dest => {
    if (dest === arg || (!arg && dest === 'strategies')) return;
    PG.open('qlib', dest);
  };
  const button = (text, click, cls = '') => btn(text, 'ql-button ' + cls, click);
  const route = (text, dest, cls) => button(text, () => go(dest), cls);
  const tool = (text, page) => button(text + ' ›', () => PG.open(page));
  const row = (...children) => { const node = el('div', 'ql-row'); node.append(...children); return node; };
  const note = text => el('p', 'ql-note', text);
  function external(text, url) {
    if (!/^https:\/\/[^/]/.test(url)) return el('span', '', text);
    const a = el('a', '', text + ' ↗');
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    return a;
  }
  function select(label, entries, current) {
    const s = el('select');
    s.setAttribute('aria-label', label);
    for (const [value, text] of Object.entries(entries)) s.add(new Option(text, value));
    if (current !== undefined) s.value = current;
    return s;
  }
  function field(text, node) {
    const label = el('label', 'ql-field', text);
    label.append(node);
    return label;
  }
  function input(type, label, value = '') {
    const node = el('input');
    node.type = type; node.setAttribute('aria-label', label); node.value = value;
    if (type === 'search') node.placeholder = label;
    return node;
  }
  const bar = el('nav', 'ql-nav');
  bar.setAttribute('aria-label', 'Quant library');
  for (const [id, label] of Object.entries(tabs)) {
    const b = route(label, id);
    if (tab === id) b.setAttribute('aria-current', 'page');
    bar.append(b);
  }
  const language = select('Reading language', languages, lang);
  language.onchange = () => { store.set('qlib-language', language.value); PG.rerender(); };
  bar.append(language);
  const main = el('div', 'ql-main');
  const footer = el('div', 'ql-foot');
  footer.append('Adapted and reformatted by FYNX from ', external('Awesome Astra Trading', origin),
    ' by @MAXdeg0 and ', external('awesome-claude-trading', 'https://github.com/RitOnchain/awesome-claude-trading'),
    ' by @RitOnchain · ', external('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'), ' · ');
  footer.append(external('101 Quant Strategies', quant101), ' by @RuuOnChain · ');
  const mit = el('a', '', 'MIT license');
  mit.href = dataRoot + 'LICENSE-quant101.txt'; mit.target = '_blank'; mit.rel = 'noopener';
  footer.append(mit, ' · ');
  const license = el('a', '', 'Code license and credits');
  license.href = dataRoot + 'LICENSE.txt'; license.target = '_blank'; license.rel = 'noopener';
  footer.append(license, '. Educational material. Results are hypothetical and do not predict returns.');
  root.replaceChildren(bar, main, footer);

  function draft(text) {
    const dialog = el('dialog', 'ql-dialog');
    dialog.setAttribute('aria-label', 'Edit research prompt');
    const editor = el('textarea');
    editor.setAttribute('aria-label', 'Research prompt'); editor.value = text;
    const feedback = note('Review before sharing. Leave out credentials and private account details.');
    feedback.setAttribute('role', 'status');
    const copy = button('Copy prompt', async () => {
      try { await navigator.clipboard.writeText(editor.value); feedback.textContent = 'Prompt copied.'; }
      catch { editor.select(); feedback.textContent = 'Select Copy from your device menu.'; }
    }, 'ql-primary');
    const actions = row(copy);
    if (window.FynxAssistant?.ask) actions.append(button('Ask FYNX', () => {
      if (!editor.value.trim() || editor.value.length > 500) {
        feedback.textContent = 'Ask FYNX accepts 1–500 characters. Edit your prompt or copy it in full.';
        return;
      }
      dialog.close();
      window.FynxAssistant.ask(editor.value);
    }));
    actions.append(button('Open in ChatGPT ↗', () => {
      if (editor.value.trim()) window.open('https://chatgpt.com/?q=' + encodeURIComponent(editor.value), '_blank', 'noopener,noreferrer');
    }), button('Close', () => dialog.close()));
    dialog.append(el('h2', '', 'Research prompt'), editor, feedback, actions);
    root.append(dialog);
    dialog.onkeydown = event => event.stopPropagation();
    dialog.onclose = () => dialog.remove();
    dialog.showModal();
  }

  const commands = {
    Explain: 'Explain the mechanism with one numerical example. Name a failure case and quiz me.',
    Critique: 'Review the assumptions, costs, data leakage, capacity, and selection bias. Give three falsification tests.',
    Backtest: 'Write a reproducible research specification and Python backtest with delayed fills, costs, a benchmark and an untouched holdout. Do not invent results.',
    Variations: 'Propose five testable variations, the reason for each, and a plan to control for multiple testing.',
    Learn: 'Ask about my background, then teach this topic one step at a time with exercises.',
    Quiz: 'Quiz me one question at a time, wait for each answer and explain any mistakes.'
  };
  const ask = (name, subject) => button(name, () => draft(subject + '\n\n' + commands[name] + '\nResearch only. No live orders.'));

  function reader(key) {
    const doc = docs[key], article = el('article', 'ql-article');
    article.lang = langOf(key);
    const actions = row();
    const title = el('h2', '', doc.title);
    const meta = [category(key), doc.level, doc.period, doc.origin, doc.markets].filter(Boolean).join('  /  ');
    article.append(el('div', 'ql-kicker', meta), title);
    if (doc.idea) {
      article.append(el('p', 'ql-idea', doc.idea));
      if (doc.model) actions.append(route('Test this model', 'run-' + doc.model, 'ql-primary'));
      actions.append(tool('Rule builder', 'btest'), route('Review risk', 'review'));
    }
    const subject = doc.title + (doc.idea ? ' — ' + doc.idea : '');
    const prompts = row(...(doc.idea ? ['Explain', 'Backtest', 'Critique', 'Variations', 'Quiz'] : ['Learn', 'Quiz'])
      .map(name => ask(name, subject)));
    prompts.prepend(el('span', 'ql-kicker', 'Draft prompt'));
    article.append(actions, prompts);

    const progress = el('div', 'ql-progress'), checks = [];
    const status = el('span');
    status.setAttribute('role', 'status');
    const meter = el('progress');
    meter.setAttribute('aria-label', 'Checklist completion');
    function update() {
      meter.max = checks.length;
      meter.value = checks.filter(b => b.checked).length;
      status.textContent = meter.value + ' / ' + meter.max + ' complete · This browser';
    }
    // Only create a small allowlist of elements. Source text cannot become HTML.
    function render(node) {
      if (typeof node === 'string') return document.createTextNode(node);
      const [tag, ...parts] = node;
      const text = x => Array.isArray(x) ? x.slice(['draft','external','page'].includes(x[0]) ? 2 : 1).map(text).join('') : x;
      if (tag === 'external') return external(parts.slice(1).map(text).join(''), parts[0]);
      if (tag === 'page') return route(parts.slice(1).map(text).join(''), parts[0], 'inline');
      if (tag === 'draft') return button(parts.slice(1).map(text).join('') || 'Prompt', () => draft(parts[0]), 'inline');
      const allowed = ['blockquote','h2','h3','h4','p','em','strong','li','ul','ol','table','thead','tbody','tr','th','td','code','pre'];
      const block = el(allowed.includes(tag) ? tag : 'span');
      if (tag === 'li' && typeof parts[0] === 'string' && parts[0].startsWith('[ ]')) {
        const value = localKey(key + '-' + checks.length);
        const check = input('checkbox', text(node).slice(4, 95));
        check.checked = store.get(value) === '1';
        check.onchange = () => {
          if (!live()) return;
          const v = check.checked ? '1' : '0';
          store.set(value, v);
          update();
          if (store.get(value) !== v) status.textContent += ' · Storage unavailable';
        };
        checks.push(check);
        parts[0] = parts[0].slice(3);
        block.className = 'ql-check';
        block.append(check);
      }
      block.append(...parts.map(render));
      if (tag !== 'table') return block;
      const frame = el('div', 'ql-scroll');
      frame.tabIndex = 0; frame.append(block);
      return frame;
    }
    const body = el('div', 'ql-copy');
    body.append(...doc.content.map(render));
    if (checks.length) {
      update();
      progress.append(meter, status);
      article.append(progress);
    }
    if (key === 'glossary.md') {
      const search = input('search', 'Find a term or definition');
      search.oninput = () => {
        for (const li of body.querySelectorAll('li')) li.hidden = !li.textContent.toLowerCase().includes(search.value.toLowerCase().trim());
        for (const h of body.querySelectorAll('h2')) h.hidden = !h.nextElementSibling?.querySelector('li:not([hidden])');
      };
      article.append(search);
    }
    article.append(body);
    if (key === 'astra/templates/AGENTS.md') article.append(button('Download reference template', () =>
      download('research-template.txt', body.innerText)));
    article.append(row(external('Original guide', doc.source || origin.replace('/tree/', '/blob/') + '/' + (lang === 'en' ? '' : lang + '/') + key)));
    return article;
  }

  const view = PG.pageState('qlib');
  if (view.scope && view.scope !== scope) {
    for (const k of Object.keys(view)) delete view[k];
  }
  view.scope = scope;
  function directory(study) {
    const first = study ? plan : 'strategies/multi-asset/time-series-momentum.md';
    const keys = (study ? lessons : guides).slice().sort((a, b) => {
      const order = study ? [plan, 'learning-map/README.md', 'glossary.md', checklist, 'astra/workflows.md'] : [first];
      return (order.includes(a) ? order.indexOf(a) : 99) - (order.includes(b) ? order.indexOf(b) : 99) ||
        Number(!!docs[b].model) - Number(!!docs[a].model) || docs[a].title.localeCompare(docs[b].title, lang);
    });
    const search = input('search', study ? 'Search lessons and terms' : 'Search strategies or markets', view.search);
    if (!study && arg && !selected && !Object.hasOwn(tabs, arg)) search.value = arg;
    const choices = [...new Set(keys.map(category))].sort();
    const filter = select('Topic', {'': 'All topics', ...Object.fromEntries(choices.map(s => [s, s]))}, view.filter);
    const extra = select('Strategy level', {'': 'All levels', run: 'With model', ...(!study && added && {quant101: '101 Quant set'}),
      ...Object.fromEntries([...new Set(keys.map(k => docs[k].level).filter(Boolean))].map(x => [x, x]))}, view.level);
    const wrap = el('div', 'ql-split' + (selected ? ' reading' : ''));
    const side = el('div', 'ql-index');
    const list = el('div', 'ql-list'), detail = el('div', 'ql-detail');
    const count = el('span', 'ql-kicker');
    count.setAttribute('role', 'status');
    side.append(count, search, row(filter, ...(study ? [] : [extra])), list);
    wrap.append(side, detail); main.append(wrap);
    function draw() {
      const query = search.value.trim().toLowerCase();
      const byTitle = k => docs[k].title.toLowerCase().includes(query);
      const matches = keys.filter(k => (!filter.value || category(k) === filter.value) &&
        (study || !extra.value || (extra.value === 'run' ? docs[k].model :
          extra.value === 'quant101' ? docs[k].set : docs[k].level === extra.value)) &&
        (!query || (category(k) + ' ' + JSON.stringify(study ? docs[k] :
          {...docs[k], content: docs[k].content.slice(0, -2)})).toLowerCase().includes(query)))
        .sort((a, b) => Number(byTitle(b)) - Number(byTitle(a)));
      count.textContent = matches.length + ' / ' + keys.length + (study ? ' lessons' : ' strategies');
      if (!study && !added) count.textContent += ' · 101 Quant set unavailable';
      list.replaceChildren();
      detail.replaceChildren();
      const current = matches.includes(selected) ? selected : matches[0];
      if (!current) {
        list.append(note('No matches. Clear a filter or try a different term.'));
        return;
      }
      for (const key of matches) {
        const d = docs[key], b = route('', key, 'ql-item');
        b.lang = langOf(key);
        b.append(el('b', '', d.title), el('span', '', [category(key), d.level, d.period, d.origin].filter(Boolean).join(' · ')));
        if (d.model) b.append(el('small', '', 'TEST'));
        if (current === key) b.setAttribute('aria-current', 'true');
        list.append(b);
      }
      detail.append(route(study ? '‹ All lessons' : '‹ All strategies', tab, 'ql-return'), reader(current));
      list.scrollTop = view.scroll || 0;
      if (selected && !view.scroll) {
        const active = list.querySelector('[aria-current]');
        if (active) list.scrollTop = active.offsetTop - list.offsetTop - 40;
      }
    }
    list.onscroll = () => { view.scroll = list.scrollTop; };
    search.oninput = filter.onchange = extra.onchange = () => {
      Object.assign(view, {search: search.value, filter: filter.value, level: extra.value, scroll: 0});
      draw();
    };
    draw();
  }

  function promptLibrary() {
    const box = el('section', 'ql-section');
    const groups = [...new Set(prompts.map(p => p[0]))];
    const search = input('search', 'Search 100 prompts', view.query);
    const group = select('Prompt category', {'': 'All categories', ...Object.fromEntries(groups.map(k => [k, k]))});
    if (groups.includes(view.group)) group.value = view.group;
    const shortcuts = ['Explain', 'Critique', 'Backtest', 'Learn', 'Quiz'];
    const launch = (name, topic) => draft((topic || '[Enter a topic or research idea]') +
      '\n\n' + commands[name] + '\nResearch only. No live orders.');
    const results = el('div', 'ql-prompts'), count = el('span', 'ql-kicker');
    count.setAttribute('role', 'status');
    box.append(row(el('h2', '', 'Research prompts'), route('Seven-step workflow', 'astra/workflows.md'),
      route('Desk rules template', 'astra/templates/AGENTS.md')), note('Choose a question to edit or copy. Sharing is optional.'),
      row(el('span', 'ql-kicker', 'Command bar'), ...shortcuts.map(name =>
        button('/' + name.toLowerCase(), () => launch(name)))),
      row(search, group, count), results);
    const request = view.draft;
    delete view.draft;
    const name = shortcuts.find(x => x.toLowerCase() === request?.command);
    if (name) launch(name, request.topic);
    function draw() {
      view.group = group.value; view.query = search.value;
      results.replaceChildren();
      prompts.forEach(([topic, text], i) => {
        if ((group.value && topic !== group.value) || !(topic + ' ' + text).toLowerCase().includes(search.value.toLowerCase().trim())) return;
        const b = button('', () => draft(text), 'ql-prompt');
        b.lang = lang;
        b.append(el('span', 'ql-kicker', String(i + 1).padStart(3, '0') + '  /  ' + topic), el('span', '', text));
        results.append(b);
      });
      count.textContent = results.childElementCount + ' / 100 prompts';
      if (!results.childElementCount) results.append(note('No matching prompts. Try another category or term.'));
    }
    search.oninput = group.onchange = draw;
    draw();
    main.append(box);
  }

  function review() {
    const box = el('section', 'ql-section');
    box.append(el('h2', '', 'Paper trade limits'), note('Check a hypothetical position against your own limits. Use one currency for all values. Inputs stay on this page.'));
    const fields = el('div', 'ql-fields'), output = el('div', 'ql-verdict');
    output.setAttribute('role', 'status');
    const inputs = ['Account equity', 'Risk budget (%)', 'Entry price', 'Stop price', 'Units', 'Max order value',
      'Loss today', 'Daily loss limit', 'Current drawdown (%)', 'Drawdown limit (%)'].map(label => {
      const node = input('number', label);
      node.step = 'any'; node.min = '0'; node.inputMode = 'decimal';
      fields.append(field(label, node));
      return node;
    });
    const side = select('Side', {long: 'Long', short: 'Short'});
    const pause = input('checkbox', 'Pause simulation');
    const stop = el('label', 'ql-pause');
    stop.append(pause, ' Pause simulation');
    function check() {
      const a = inputs.map(i => i.valueAsNumber);
      const [equity, percent, entry, exit, qty, cap, loss, limit, dd, max] = a;
      output.classList.add('blocked');
      if (pause.checked) { output.textContent = 'Paused · Simulation blocked'; return; }
      if (a.some((v, i) => !Number.isFinite(v) || v < 0 || (!v && ![6, 8].includes(i))) ||
        Math.max(percent, dd, max) > 100 || (side.value === 'long' ? exit >= entry : exit <= entry)) {
        output.textContent = 'Enter all limits and a valid stop below a long entry or above a short entry.';
        return;
      }
      const risk = Math.abs(entry - exit) * qty, value = entry * qty;
      const issues = [];
      if (!Number.isFinite(risk + value + equity * percent)) issues.push('invalid amount');
      if (risk > equity * percent / 100) issues.push('risk budget');
      if (value > cap) issues.push('order value');
      if (loss + risk >= limit) issues.push('daily loss');
      if (dd >= max || (1 - (1 - dd / 100) * (1 - risk / equity)) * 100 >= max) issues.push('drawdown');
      output.classList.toggle('blocked', !!issues.length);
      output.textContent = (issues.length ? 'Blocked by ' + issues.join(', ') : 'Within the entered limits') +
        ' · Planned loss ' + num(risk) + ' · Order value ' + num(value);
    }
    fields.oninput = side.onchange = pause.onchange = check;
    box.append(row(side, stop), fields, output, note('Assumes one unit earns or loses one currency unit per price point. Ignores gaps, fees and slippage. Actual losses can exceed a stop.'));
    check();
    box.append(row(route('AI guardrails', 'astra/guardrails.md'), route('Sizing', 'risk/position-sizing.md'),
      route('Kelly', 'risk/kelly.md'), route('Drawdowns', 'risk/drawdowns-and-crashes.md'),
      tool('Portfolio risk', 'mcvar'), tool('Journal', 'journal')));
    main.append(box, reader(checklist));
  }

  function tests() {
    const entries = Object.fromEntries(Object.keys(models).map(id => [id, docs[guides.find(k => docs[k].model === id)].title]));
    const id = Object.hasOwn(models, model) ? model : 'time_series_momentum';
    const guide = guides.find(k => docs[k].model === id);
    const [symbols, , , method] = models[id];
    const box = el('section', 'ql-section');
    const picker = select('Backtest model', entries, id);
    picker.onchange = () => go('run-' + picker.value);
    const source = select('Data source', {market: 'Market history', practice: 'Practice · synthetic'}, view.source);
    const names = input('text', 'Symbols', view.names ?? symbols);
    names.autocomplete = 'off';
    const bps = input('number', 'One-way cost (bp)', view.bps ?? (id === 'crypto_trend' ? 20 : 10));
    bps.min = 0; bps.max = 500; bps.step = 'any';
    const years = select('Lookback', {0: 'All available', 5: '5 years', 3: '3 years'}, view.years ?? 0);
    const split = select('Holdout', {20: 'Last 20%', 30: 'Last 30%', 40: 'Last 40%'}, view.split ?? 30);
    const results = el('div', 'ql-output');
    const status = note('');
    status.setAttribute('role', 'status');
    const fields = el('div', 'ql-fields');
    fields.append(field('Price source', source), field('Lookback', years), field('One-way cost (bp)', bps), field('Holdout', split));
    const start = button('Run backtest', run, 'ql-primary');
    const py = button('Download Python', async () => {
      try {
        const scripts = await data('python');
        if (live()) download(id + '.py', scripts[id]);
      } catch { status.textContent = 'Could not load the Python file. Try again.'; }
    });
    const info = el('details', 'ql-python');
    info.append(el('summary', '', 'Running the Python example'),
      note('Use Python 3.10+ with pandas and NumPy. Install yfinance for historical prices and matplotlib for plots. For an offline example, run the command below. Use --help for model parameters.'),
      el('code', '', 'python3 ' + id + '.py --synthetic'),
      note('The Python examples use their original universes, target weights and reporting conventions. The browser tracks position drift and uses the settings above. Results can differ.'));
    const desc = note('');
    box.append(row(el('h2', '', 'Model backtest'), route('Read guide', guide), tool('Custom rules', 'btest'), tool('Optimize', 'optim')),
      field('Model · 13 available', picker), note(method), field('Symbols in model order', names), fields, desc,
      row(start, py, route('Validation checklist', checklist)), info, status);
    main.append(box, results);
    let request = 0;
    function reset() {
      request++; start.disabled = false;
      results.replaceChildren(); status.textContent = '';
      const demo = source.value === 'practice';
      desc.textContent = demo ? 'Practice uses seeded random prices for the selected number of assets. Symbols are labels only. No market data is used.' :
        'Daily prices via Yahoo Finance. Each new market test uses the Terminal backtest allowance. Use symbols on the same trading calendar.';
      Object.assign(view, {source: source.value, names: names.value, bps: bps.value, years: years.value, split: split.value});
    }
    for (const node of [source, names, years, bps, split]) node.oninput = reset;
    reset();

    async function run() {
      const token = ++request;
      const active = () => token === request && live();
      results.replaceChildren();
      start.disabled = true;
      try {
        const syms = symbolsFor(id, names.value);
        const demo = source.value === 'practice';
        const opts = {bps: bps.valueAsNumber, years: +years.value, holdout: +split.value,
          ann: syms.every(s => /-USD$/.test(s)) ? 365 : 252};
        if (!(opts.bps >= 0 && opts.bps <= 500)) throw Error('Enter a one-way cost from 0 to 500 basis points.');
        status.textContent = demo ? 'Creating practice series…' : 'Loading daily market history…';
        const series = demo ? practice(syms.length, opts.ann === 365) : await Promise.all(syms.map(async s => {
          try {
            const bars = await T.QuantResearch.loadBars(s, '1d');
            if (!bars?.day?.length || bars.symbol && bars.symbol.toUpperCase() !== s) throw Error();
            // Exclude a possible partial session at the end of the feed.
            const today = new Date().toISOString().slice(0, 10);
            const n = bars.day.findIndex(d => d >= today);
            return n === -1 ? bars : {day: bars.day.slice(0, n), o: bars.o.slice(0, n), c: bars.c.slice(0, n)};
          } catch { throw Error('Daily history unavailable for ' + s + '. Check the symbol or try again.'); }
        }));
        if (!active()) return;
        const result = simulate(id, series, opts);
        if (!demo && T.gate) {
          const key = ['QLIB', id, opts.years, opts.bps, opts.holdout, ...syms].join('|');
          const lock = el('div');
          results.append(lock);
          if (!await T.gate('backtest', key, lock, 'Model backtest')) {
            if (active()) status.textContent = 'Daily backtest allowance reached.';
            return;
          }
        }
        if (!active()) return;
        status.textContent = '';
        const label = demo ? 'SYNTHETIC PRACTICE' : 'YAHOO FINANCE · DAILY';
        const {rows, cut, ann, full, test, turnover} = result;
        const report = el('section', 'ql-section');
        report.append(el('div', 'ql-kicker', label + '  /  ' + syms.join(' · ')),
          el('h2', '', entries[id]), note(rows[0].day + ' – ' + rows.at(-1).day + ' · ' + rows.length +
            ' sessions · Holdout starts ' + rows[cut].day + ' · ' + opts.bps + ' bp per side · ' + num(turnover) + '× annual turnover'));
        const metrics = el('div', 'ql-metrics');
        for (const [name, value] of [['Net CAGR', pct(full.cagr)], ['Holdout CAGR', pct(test.cagr)],
          ['Holdout Sharpe', num(test.sharpe)], ['Worst drawdown', pct(full.dd)]]) {
          const m = el('div', 'ql-kicker', name); m.append(el('strong', '', value)); metrics.append(m);
        }
        const chart = el('div', 'ql-chart');
        const chartWindow = select('Chart date range', {full:'Full run', holdout:'Holdout only'}, 'full');
        const chartMetric = select('Chart metric', {growth:'Growth', drawdown:'Drawdown from peak'}, 'growth');
        const chartNote = note('');
        chartNote.setAttribute('aria-live','polite');
        const episodeNote = demo ? null : note('');
        if (episodeNote) {
          episodeNote.hidden = true;
          episodeNote.setAttribute('role', 'status');
          episodeNote.setAttribute('aria-atomic', 'true');
        }
        const base = ['betting_against_beta','dual_momentum'].includes(id) || syms.length === 1 ? syms[0] : 'equal-weight universe';
        function paintChart() {
          if (!active()) return;
          const heldOut = chartWindow.value === 'holdout';
          const view = backtestChartView(result, heldOut);
          const drawdown = chartMetric.value === 'drawdown';
          chartNote.textContent = (drawdown
            ? 'Each line shows the percentage below its own peak. ' + (heldOut
              ? 'Peaks reset to 1 unit before ' + view.dates[0] + ' (the first holdout return).'
              : 'Peaks start at 1 unit. Shading marks the holdout.')
            : heldOut
              ? 'Holdout ' + view.dates[0] + ' to ' + view.dates.at(-1) + '. Both lines start from 1 unit before the first holdout return.'
              : 'Growth of 1 unit. Shading marks the holdout.') + ' Benchmark uses ' + base + ' without fees. Table and CSV are unchanged.';
          const transform = drawdown ? backtestDrawdownCurve : values => values;
          const net = transform(view.strategy), benchmark = transform(view.benchmark);
          if (episodeNote) {
            episodeNote.hidden = !drawdown;
            episodeNote.textContent = drawdown
              ? [drawdownEpisodeText('Net strategy', backtestDrawdownEpisode(view.dates, net)),
                drawdownEpisodeText('Benchmark', backtestDrawdownEpisode(view.dates, benchmark))].join(' ')
              : '';
          }
          T.QuantResearch.ui.lineChart(chart, {series: [{v:net, name:'Net', color:'#ffb000'},
            {v:benchmark, name:'Benchmark', color:'#72a2f9'}], xs:view.dates, shade:view.shade,
            yfmt:drawdown ? pct : v => num(v) + '×', aria:drawdown
              ? (heldOut ? 'Holdout drawdown compared with benchmark' : 'Full run drawdown compared with benchmark')
              : (heldOut ? 'Holdout net growth compared with benchmark' : 'Net growth compared with benchmark')});
        }
        chartWindow.addEventListener('change', paintChart);
        chartMetric.addEventListener('change', paintChart);
        report.append(metrics, row(field('Chart metric', chartMetric), field('Chart date range', chartWindow)), chart, chartNote);
        if (episodeNote) report.append(episodeNote);
        const scroll = el('div', 'ql-scroll'), table = el('table');
        scroll.tabIndex = 0;
        const tr = table.insertRow();
        for (const key of ['Sample', 'Total', 'CAGR', 'Vol.', 'Sharpe', 't-stat', 'Max DD', 'Up days']) tr.append(el('th', '', key));
        for (const [label, m] of backtestSamples(result)) {
          const r = table.insertRow();
          for (const v of [label, pct(m.total), pct(m.cagr), pct(m.vol), num(m.sharpe), num(m.t), pct(m.dd), pct(m.hit)]) r.insertCell().textContent = v;
        }
        scroll.append(table);
        report.append(scroll, note((result.intraday ? 'Overnight is the primary leg. Both legs are scheduled in advance.' :
          'Decide after the close, fill at the next close, earn returns thereafter. Costs apply to traded weights.') +
          ' Shared dates only. ' + ann + ' sessions per year. Cash yield, financing, borrow and taxes excluded. The t-statistic assumes independent returns. Repeated tests can overfit the holdout.'));
        if (!turnover) report.append(note('No exposure during this window. Check the data and model requirements.'));
        if (!demo && turnover) {
          const review = el('details', '');
          const alternative = document.createElement('input');
          Object.assign(alternative, {type:'number', min:'0', max:'500', step:'any',
            value: String(opts.bps <= 495 ? opts.bps + 5 : opts.bps - 5)});
          const outcome = note('');
          outcome.setAttribute('role', 'status');
          const change = n => Math.abs(n * 100) < 0.05 && n !== 0 ? (n < 0 ? 'down <0.1' : 'up <0.1') :
            (n > 0 ? '+' : '') + (n * 100).toFixed(1);
          function reprice() {
            if (!active()) return;
            const value = alternative.valueAsNumber;
            const revised = backtestCostReview(result, value);
            alternative.setAttribute('aria-invalid', String(!revised));
            outcome.textContent = !revised ? 'Enter a one-way cost from 0 to 500 basis points.' :
              revised.unavailable ? 'No return shown: capital was exhausted or out of range at this cost.' :
              'Full run: ' + pct(revised.full) + ' (' + change(revised.full - full.total) + ' pp). Holdout: ' +
              pct(revised.holdout) + ' (' + change(revised.holdout - test.total) + ' pp).';
          }
          alternative.addEventListener('input', reprice);
          review.append(el('summary', '', 'Compare a different trading cost'),
            note('Uses the same dates and trades. Changes only the one-way cost for the strategy’s primary return, not the benchmark. Changes in parentheses are percentage points vs. the completed run. No new run or credit.'),
            field('Compare one-way cost (bp)', alternative), outcome);
          report.append(review);
          reprice();
        }
        const exportCsv = () => {
          const head = ['source','model','symbols','cost_bps','date','holdout','gross','cost','net','turnover','benchmark','intraday_net'];
          const csv = rows.map(x => [demo ? 'synthetic' : 'market', id, syms.join(' '), opts.bps, x.day, x.day >= rows[cut].day,
            x.gross, x.cost, x.net, x.turn, x.bench, x.intraday].join(','));
          download(id + (demo ? '-practice' : '-daily') + '.csv', [head.join(','), ...csv].join('\r\n'));
        };
        const exports = [button('Download daily CSV', exportCsv)];
        if (!demo) exports.push(button('Download summary CSV', () => {
          if (!active()) return;
          download(id + '-run-summary.csv', backtestSummaryCsv(result, {id, syms, opts, benchmark:base}));
        }));
        report.append(row(...exports, route('Check risk', 'review'),
          ask('Critique', [label, entries[id], syms.join(', '), 'Holdout ' + opts.holdout + '%',
            'Net CAGR ' + pct(full.cagr), 'Holdout CAGR ' + pct(test.cagr), 'Drawdown ' + pct(full.dd), opts.bps + ' bp'].join(' · '))));
        results.append(report);
        requestAnimationFrame(() => {
          if (!active()) return;
          paintChart();
          report.scrollIntoView({block: 'nearest'});
        });
      } catch (e) {
        if (active()) status.textContent = e.message || 'Backtest unavailable. Check your inputs.';
      } finally { if (active()) start.disabled = false; }
    }
  }

  if (tab === 'tests') tests();
  else if (tab === 'review') review();
  else if (tab === 'prompts') promptLibrary();
  else directory(tab === 'study');
}
