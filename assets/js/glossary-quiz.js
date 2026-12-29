// Reuse the card deck and verified market glossaries. Answers stay on this page unless the reader opts in.
(function () {
  'use strict';
  const by = id => document.getElementById('gq-' + id);
  const host = document.getElementById('glossary-quiz');
  const study = window.FynxGlossaryStudy, markets = window.FynxGlossaryMarkets;
  if (!host || !study?.cards) return;
  const el = (tag, text = '') => Object.assign(document.createElement(tag), {textContent:text});
  const button = (title, action, primary = false) => {
    const b = el('button', title);
    b.type = 'button';
    b.className = 'btn ' + (primary ? 'primary' : 'secondary');
    b.addEventListener('click', action);
    return b;
  };
  const line = (...items) => {
    const row = el('div');
    row.className = 'gq-line';
    row.append(...items);
    return row;
  };
  const core = study.cards().map(card => ({...card, href:'/trading-glossary?q=' + encodeURIComponent(card.term) + '#glossary-search'}));
  const all = new Map(core.map(c => [c.href,c]));
  const marketLink = /^\/learn\/(stocks|funds|forex|futures|indices|options|bonds|crypto|economy)-glossary#term-[a-z0-9-]+$/;
  const isMarket = href => typeof href === 'string' && marketLink.test(href);
  const source = href => {
    const link = el('a', (all.get(href)?.term || href.split('#term-').pop().replaceAll('-', ' ')) + ' ↗');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  };
  const deck = by('deck'), home = by('home'), round = by('round'), start = by('start'), note = by('note');
  if (markets) for (const name of markets.names) deck.add(new Option(name + ' glossary', name));
  const scoreStorageName = 'fynx.glossary.quiz.v1.' + (document.documentElement.lang || 'en').toLowerCase();
  const allowed = () => window.FynxConsent?.allows('personalization') === true;
  let scores = new Map(), saving = false, error = '', intent = 0;
  function read() {
    const raw = localStorage.getItem(scoreStorageName);
    if (!raw) return null;
    const rows = JSON.parse(raw);
    if (!Array.isArray(rows)) throw Error('Invalid quiz data');
    return new Map(rows.slice(0,500).filter(row => Array.isArray(row) && row.length === 2 &&
      (all.has(row[0]) || isMarket(row[0])) && typeof row[1]?.right === 'boolean' &&
      Number.isSafeInteger(row[1].at) && row[1].at > 0 && row[1].at <= Date.now()));
  }
  function persist() {
    try {
      if (saving && allowed()) localStorage.setItem(scoreStorageName, JSON.stringify([...scores]));
      else localStorage.removeItem(scoreStorageName);
      error = '';
    } catch {
      error = saving ? 'Could not save changes. ' : 'Could not remove saved progress. ';
      saving = false;
    }
  }
  function restore() {
    if (!allowed()) {
      error = '';
      if (saving) { scores.clear(); if (!round.hidden) exit(); }
      saving = false;
      if (window.FynxConsent?.decided?.() && !error) persist();
    } else {
      try {
        const stored = read();
        if (stored) { scores = stored; saving = true; }
        else if (saving) { scores.clear(); saving = false; }
      } catch { error = 'Could not read saved progress. '; saving = false; }
    }
    stats();
  }
  function missed() { return [...scores].filter(([,v]) => !v.right).map(([id]) => id); }
  function stats() {
    const wrong = missed();
    by('score').textContent = scores.size + (scores.size === 1 ? ' term tried · ' : ' terms tried · ') + (scores.size - wrong.length) + ' correct · ' + wrong.length + ' to review';
    by('save').hidden = !allowed();
    by('save').textContent = saving ? 'Stop saving and erase saved copy' : 'Remember progress here';
    by('settings').hidden = allowed() || !window.FynxConsent?.open;
    by('clear').hidden = !scores.size;
    by('storage').textContent = error + (saving ?
      'Saved in this browser, visible to anyone using it. No account sync.' :
      'Quiz progress lasts until this page reloads.' + (!allowed() && window.FynxConsent?.open ? ' Enable personalization to see the save option.' : ''));
    const review = by('review');
    review.replaceChildren();
    if (!wrong.length) return;
    const more = el('details'), list = el('ul');
    for (const href of wrong) {
      const item = el('li');
      item.append(source(href));
      list.append(item);
    }
    more.append(el('summary', 'Review missed terms (' + wrong.length + ')'),list);
    review.append(more,button('Retry missed terms', () => { deck.value = 'missed'; begin(); }));
  }
  function exit() {
    intent++;
    round.hidden = true;
    round.replaceChildren();
    home.hidden = false;
    start.disabled = false;
    note.textContent = '';
    start.focus();
  }
  by('save').onclick = () => {
    if (!allowed()) return restore();
    saving = !saving;
    persist();
    stats();
  };
  by('clear').onclick = () => {
    if (!confirm('Clear all quiz results and missed terms? Your marked flashcards will stay.')) return;
    scores.clear();
    if (saving || error) persist();
    exit();
    stats();
  };
  window.addEventListener('fynx:consent', restore);
  window.addEventListener('storage', event => {
    if (event.key === scoreStorageName || event.key === null || event.key === 'fynx.consent.v1') restore();
  });
  function shuffled(items) {
    const list = [...items];
    for (let i = list.length-1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i],list[j]] = [list[j],list[i]];
    }
    return list;
  }
  // Last misses first, then unseen terms, then the oldest correct answers.
  function rank(card) {
    const last = scores.get(card.href);
    return !last ? 0 : last.right ? last.at : -1;
  }
  async function begin() {
    const token = ++intent, choice = deck.value, size = Number(by('size').value);
    start.disabled = true;
    let pool = core, warning = '';
    if (choice === 'cards') {
      const names = new Set(study.cards(true).map(c => c.term));
      pool = core.filter(c => names.has(c.term));
    } else if (choice !== 'core') {
      const retry = choice === 'missed';
      if (!retry || missed().some(id => !all.has(id))) {
        note.textContent = 'Checking the market glossaries…';
        try {
          const result = await markets.load();
          if (token !== intent) return;
          for (const item of result.items) if (isMarket(item.href)) all.set(item.href,item);
          if (result.unavailable) warning = 'Some market glossaries are unavailable. ';
        } catch { warning = 'Could not load the market glossaries. '; }
      }
      if (token !== intent) return;
      pool = retry ? missed().map(id => all.get(id)).filter(Boolean) :
        [...all.values()].filter(c => isMarket(c.href) && c.topic === choice);
    }
    start.disabled = false;
    if (!pool.length) {
      note.textContent = choice === 'missed' && !missed().length ? 'No missed terms yet. Try another deck.' :
        warning + 'No terms available in this deck. Retry or choose core terms.';
      return;
    }
    const questions = shuffled(pool).sort((a,b) => rank(a)-rank(b)).slice(0,size);
    home.hidden = true;
    round.hidden = false;
    ask(questions, [], warning);
  }
  function ask(questions, answers, warning) {
    const index = answers.length, card = questions[index];
    const total = questions.length, points = answers.filter(Boolean).length;
    const heading = el('h3', card ? card.definition : points + ' of ' + total + ' correct');
    heading.tabIndex = -1;
    const progress = el('progress');
    progress.setAttribute('aria-label', 'Questions answered');
    progress.max = total;
    progress.value = index;
    const status = el('p', warning + (card ? card.topic + ' · Question ' + (index + 1) + ' of ' + total + ' · ' + points + ' correct' : 'Round complete'));
    round.replaceChildren(status,progress,heading);
    if (!card) {
      const list = el('ol');
      questions.forEach((q,i) => {
        const li = el('li', answers[i] ? 'Correct · ' : 'Review · ');
        li.append(source(q.href), ' — ' + q.definition);
        list.append(li);
      });
      const actions = line(button('Choose a deck', exit));
      if (points < total) actions.append(button('Retry this round’s misses', () => ask(questions.filter((q,i) => !answers[i]), [], ''), true));
      round.append(list,actions);
      heading.focus();
      return;
    }
    const group = el('div'), feedback = el('div'), controls = line(button('End round',exit));
    group.className = 'gq-answers';
    feedback.setAttribute('role','status');
    const picks = new Map([[card.term.toLowerCase(),card]]);
    for (const c of shuffled(all.values()).sort((a,b) => Number(b.topic === card.topic)-Number(a.topic === card.topic))) {
      if (picks.size === 4) break;
      if (c.definition !== card.definition && !picks.has(c.term.toLowerCase())) picks.set(c.term.toLowerCase(),c);
    }
    let answered = false;
    const choices = shuffled(picks.values());
    for (const choice of choices) {
      const option = button(choice.term, () => {
        if (answered || !round.contains(option)) return;
        answered = true;
        const right = choice === card;
        answers.push(right);
        if (saving) {
          restore();
          if (round.hidden) return;
        }
        scores.set(card.href, {right,at:Date.now()});
        if (saving) persist();
        stats();
        progress.value = index + 1;
        status.textContent = card.topic + ' · Question ' + (index + 1) + ' of ' + total + ' · ' + (points + Number(right)) + ' correct';
        [...group.children].forEach((node,i) => {
          node.disabled = true;
          if (choices[i] === card) { node.className = 'gq-correct'; node.prepend('✓ '); }
          else if (node === option) { node.className = 'gq-wrong'; node.prepend('✕ '); }
        });
        feedback.append(right ? 'Correct. ' : 'The answer is ', source(card.href));
        if (!right) {
          const explanation = el('p');
          explanation.append(source(choice.href), ' — ' + choice.definition);
          feedback.append(explanation);
        }
        const next = button(index+1 === total ? 'See results' : 'Next question', () => ask(questions, answers, warning), true);
        controls.append(next);
        next.focus();
      });
      option.className = '';
      group.append(option);
    }
    round.append(group,feedback,controls);
    heading.focus();
  }
  start.onclick = begin;
  deck.onchange = by('size').onchange = () => { intent++; start.disabled = false; note.textContent = ''; };
  const quiz = button('Quiz this deck', () => {
    deck.value = 'cards';
    host.scrollIntoView({block:'start'});
    begin();
  });
  document.getElementById('glossary-study-shuffle')?.after(quiz);
  host.hidden = document.getElementById('glossary-quiz-link').hidden = false;
  restore();
})();
