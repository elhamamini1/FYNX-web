(function () {
  'use strict';
  const byId = id => document.getElementById(id);
  const study = byId('glossary-study');
  if (!study) return;

  const core = Array.from(document.querySelectorAll('.glossary-grid > .term-card'), card => ({
    term: card.querySelector('h3')?.textContent.trim(),
    topic: card.querySelector('.badge')?.textContent.trim(),
    definition: card.querySelector('p')?.textContent.trim()
  })).filter(item => item.term && item.topic && item.definition);
  if (!core.length) return;
  // Keep the full combined deck available, and include its terms in each subject
  // shown on the badge (the same subject membership as the glossary finder).
  const topicKeys = topic => [...new Set([topic, ...topic.split('/').map(part => part.trim()).filter(Boolean)])];

  const select = byId('glossary-study-topic');
  const term = byId('glossary-study-term');
  const progress = byId('glossary-study-position');
  const definition = byId('glossary-study-definition');
  const reveal = byId('glossary-study-reveal');
  const back = byId('glossary-study-back');
  const next = byId('glossary-study-next');
  const shuffle = byId('glossary-study-shuffle');

  for (const topic of [...new Set(core.flatMap(item => topicKeys(item.topic)))].sort()) {
    const option = document.createElement('option');
    option.value = topic;
    option.textContent = topic;
    select.append(option);
  }

  const reviewValue = '__review__';
  const reviewOption = document.createElement('option');
  reviewOption.value = reviewValue;
  select.append(reviewOption);

  const mark = document.createElement('button');
  mark.type = 'button';
  mark.className = 'btn secondary';
  mark.id = 'glossary-study-mark';
  next.after(mark);
  const reviewStatus = document.createElement('p');
  reviewStatus.id = 'glossary-study-review-status';
  reviewStatus.setAttribute('role', 'status');
  mark.parentElement.after(reviewStatus);

  const key = 'fynx:glossary-review:v1:' + (document.documentElement.lang || 'en').toLowerCase();
  const identity = item => JSON.stringify([item.term, item.topic]);
  const valid = new Set(core.map(identity));
  let marked = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '[]');
    if (Array.isArray(saved)) marked = new Set(saved.filter(id => valid.has(id)));
  } catch { /* Study still works with browser storage disabled. */ }

  function updateReviewControls() {
    reviewOption.disabled = !marked.size;
    reviewOption.textContent = `Marked for review (${marked.size})`;
    mark.textContent = marked.has(identity(deck[index])) ? 'Remove from review' : 'Mark for review';
  }

  let deck = core;
  let index = 0;
  function showDefinition(show) {
    if (show) {
      definition.hidden = false;
      definition.textContent = deck[index].definition;
    } else {
      definition.hidden = true;
      definition.textContent = '';
    }
    reveal.setAttribute('aria-expanded', String(show));
    reveal.textContent = show ? 'Hide definition' : 'Reveal definition';
  }

  function render() {
    showDefinition(false);
    updateReviewControls();
    progress.textContent = `${deck[index].topic} · Term ${index + 1} of ${deck.length}`;
    term.textContent = deck[index].term;
    back.disabled = next.disabled = deck.length === 1;
    if (shuffle) shuffle.disabled = deck.length === 1;
    back.textContent = index === 0 && deck.length > 1 ? 'Go to last term' : 'Previous term';
    next.textContent = index === deck.length - 1 && deck.length > 1 ? 'Start deck over' : 'Next term';
  }

  select.addEventListener('change', () => {
    reviewStatus.textContent = '';
    deck = select.value === reviewValue ? core.filter(item => marked.has(identity(item)))
      : select.value ? core.filter(item => topicKeys(item.topic).includes(select.value)) : core;
    if (!deck.length) {
      select.value = '';
      deck = core;
    }
    index = 0;
    render();
  });
  mark.addEventListener('click', () => {
    const item = deck[index], id = identity(item), wasMarked = marked.has(id);
    if (wasMarked) marked.delete(id); else marked.add(id);
    let persisted = true;
    try { localStorage.setItem(key, JSON.stringify([...marked])); } catch { persisted = false; }

    let empty = false;
    if (wasMarked && select.value === reviewValue) {
      deck = deck.filter(entry => identity(entry) !== id);
      empty = !deck.length;
      if (empty) { select.value = ''; deck = core; index = 0; }
      else index %= deck.length;
      render();
    } else updateReviewControls();
    reviewStatus.textContent = (wasMarked ? 'Removed from review.' : 'Marked for review.') +
      (empty ? ' No marked terms left. Showing all core terms.' : '') +
      (persisted ? ' Review list is saved in this browser.' : ' Changes are available until this page reloads.');
  });
  // Shuffle a copy so the original core order and topic membership stay intact.
  shuffle?.addEventListener('click', () => {
    if (deck.length < 2) return;
    deck = deck.slice();
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    index = 0;
    render();
  });
  reveal.addEventListener('click', () => showDefinition(definition.hidden));
  back.addEventListener('click', () => {
    index = (index + deck.length - 1) % deck.length;
    render();
  });
  next.addEventListener('click', () => {
    index = (index + 1) % deck.length;
    render();
  });

  render();
  study.hidden = false;
  byId('glossary-study-link').hidden = false;
})();
