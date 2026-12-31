// Enhance the rendered lessons, answer key and glossary without needing a second data source.
(() => {
  const root = document.querySelector('#contentRoot');
  const markets = document.querySelector('#topicChips');
  if (!root || !markets) return;

  function make(tag, className, label) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (label) element.textContent = label;
    if (tag === 'button') element.type = 'button';
    return element;
  }

  document.querySelectorAll('.study-layout .chip.active').forEach(link => link.setAttribute('aria-current', 'page'));
  const active = markets.querySelector('.active');
  function positionMarket() {
    if (!active || markets.scrollWidth <= markets.clientWidth) return;
    const rect = active.getBoundingClientRect();
    const row = markets.getBoundingClientRect();
    markets.scrollLeft += (rect.left + rect.right - row.left - row.right) / 2;
  }
  positionMarket();
  window.addEventListener('resize', positionMarket);
  const metrics = document.querySelectorAll('#kpis .kpi');
  document.querySelectorAll('.study-sections a').forEach((link, i) => {
    const metric = metrics[i + 2];
    if (!metric) return;
    const count = make('span', 'study-count', metric.querySelector('.value').textContent);
    link.append(count);
    metric.hidden = true;
  });

  // cloud-learning creates one panel and owns all account and progress state.
  document.addEventListener('DOMContentLoaded', () => {
    const progress = document.querySelector('#learningSyncStatus')?.closest('section');
    if (progress) document.querySelector('.study-meta').append(progress);
  }, {once: true});

  const notes = root.querySelector('.study-notes');
  if (notes) root.append(notes);

  const lessons = [...root.querySelectorAll('.read-lesson')];
  if (lessons.length) {
    const toggle = make('button', 'study-action');
    function update() {
      const open = lessons.every(lesson => lesson.open);
      toggle.textContent = open ? 'Collapse all' : 'Expand all';
      toggle.setAttribute('aria-expanded', String(open));
    }
    toggle.addEventListener('click', () => {
      const open = !lessons.every(lesson => lesson.open);
      lessons.forEach(lesson => { lesson.open = open; });
      update();
    });
    lessons.forEach(lesson => lesson.addEventListener('toggle', update));
    update();
    root.querySelector('.panel').append(toggle);
  }

  const questions = [...root.querySelectorAll('.quiz-card[data-answer]')];
  if (questions.length) {
    const toolbar = make('div', 'study-toolbar');
    const status = make('span', 'study-status');
    status.setAttribute('role', 'status');
    const review = make('button', 'study-action', 'Show answers');
    const reset = make('button', 'study-action', 'Start over');
    toolbar.append(status, review, reset);
    root.querySelector('.quiz-wrap').before(toolbar);
    const answers = new Map();
    function report() {
      const correct = [...answers.values()].filter(Boolean).length;
      const completed = [...answers.values()].filter(value => value != null).length;
      status.textContent = answers.size
        ? completed + ' of ' + questions.length + ' answered · ' + correct + ' correct'
        : 'Practice only · Results stay on this page';
      reset.hidden = answers.size === 0;
    }
    function reveal(card, selected) {
      const correct = Number(card.dataset.answer);
      const feedback = card.querySelector('.answer');
      const result = card.querySelector('.study-result');
      const buttons = card.querySelectorAll('.opt');
      buttons.forEach((button, i) => {
        button.classList.toggle('is-correct', i === correct);
        button.classList.toggle('is-wrong', i === selected && i !== correct);
        button.setAttribute('aria-disabled', 'true');
        button.setAttribute('aria-describedby', feedback.id);
      });
      result.textContent = selected == null ? 'Review' : selected === correct ? 'Correct' : 'Incorrect';
      feedback.hidden = false;
      answers.set(card, selected == null ? null : selected === correct);
      report();
      review.hidden = answers.size === questions.length;
    }
    questions.forEach((card, number) => {
      const feedback = card.querySelector('.answer');
      feedback.hidden = true;
      feedback.id = 'study-answer-' + number;
      feedback.prepend(make('strong', 'study-result'));
      feedback.setAttribute('role', 'status');
      const heading = card.querySelector('h3');
      heading.id = 'study-question-' + number;
      const group = card.querySelector('.options');
      group.setAttribute('role', 'group');
      group.setAttribute('aria-labelledby', heading.id);
      card.querySelectorAll('.opt').forEach((option, i) => {
        const button = make('button', 'opt');
        button.append(...option.childNodes);
        button.addEventListener('click', () => {
          if (!answers.has(card)) reveal(card, i);
        });
        option.replaceWith(button);
      });
    });
    review.addEventListener('click', () => {
      questions.forEach(card => { if (!answers.has(card)) reveal(card, null); });
      reset.focus({preventScroll: true});
    });
    reset.addEventListener('click', () => {
      answers.clear();
      questions.forEach(card => {
        card.querySelector('.answer').hidden = true;
        card.querySelectorAll('.opt').forEach(button => {
          button.classList.remove('is-correct', 'is-wrong');
          button.removeAttribute('aria-disabled');
          button.removeAttribute('aria-describedby');
        });
      });
      review.hidden = false;
      report();
      root.querySelector('.opt').focus();
    });
    report();
  }

  const glossary = root.querySelector('.glossary');
  if (glossary) {
    const terms = [...glossary.querySelectorAll('.term')];
    terms.sort((a, b) => a.querySelector('strong').textContent.localeCompare(b.querySelector('strong').textContent));
    glossary.append(...terms);
    const toolbar = make('div', 'study-toolbar');
    const search = make('input', 'study-filter');
    search.type = 'search';
    search.placeholder = 'Search terms and definitions';
    search.setAttribute('aria-label', search.placeholder);
    const status = make('span', 'study-status');
    status.setAttribute('role', 'status');
    const reset = make('button', 'study-action', 'Clear');
    toolbar.append(search, reset, status);
    glossary.before(toolbar);
    const normalize = value => value.toLocaleLowerCase().trim();
    const filter = () => {
      const value = normalize(search.value);
      terms.forEach(term => { term.hidden = !normalize(term.textContent).includes(value); });
      const shown = terms.filter(term => !term.hidden).length;
      status.textContent = shown ? shown + ' of ' + terms.length + ' terms' : 'No matches. Try another term.';
      reset.hidden = !search.value;
    };
    search.addEventListener('input', filter);
    reset.addEventListener('click', () => { search.value = ''; filter(); search.focus(); });
    terms.forEach(term => {
      const link = make('a', '', term.querySelector('strong').textContent);
      link.href = '#' + term.id;
      term.querySelector('strong').replaceChildren(link);
    });
    window.addEventListener('hashchange', () => {
      const target = document.getElementById(location.hash.slice(1));
      if (!target?.hidden || !glossary.contains(target)) return;
      search.value = '';
      filter();
      target.scrollIntoView({block: 'center'});
    });
    filter();
  }
})();
