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
  function readMarks() {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || '[]');
      return new Set(Array.isArray(saved) ? saved.filter(id => valid.has(id)) : []);
    } catch { return null; }
  }
  let marked = readMarks() || new Set();
  // Keep edits usable in this tab if a browser permits reads but blocks writes.
  const unsaved = new Map();
  function latestMarks() {
    const saved = readMarks();
    if (!saved) return new Set(marked);
    for (const [id, present] of unsaved) {
      if (present) saved.add(id); else saved.delete(id);
    }
    return saved;
  }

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

  function render(keepDefinition = false) {
    if (!keepDefinition) showDefinition(false);
    updateReviewControls();
    progress.textContent = `${deck[index].topic} · Term ${index + 1} of ${deck.length}`;
    term.textContent = deck[index].term;
    back.disabled = next.disabled = deck.length === 1;
    if (shuffle) shuffle.disabled = deck.length === 1;
    back.textContent = index === 0 && deck.length > 1 ? 'Go to last term' : 'Previous term';
    next.textContent = index === deck.length - 1 && deck.length > 1 ? 'Start deck over' : 'Next term';
  }

  function refreshReviewDeck() {
    if (select.value !== reviewValue) { updateReviewControls(); return false; }
    const current = deck[index], existing = new Set(deck.map(identity));
    deck = deck.filter(item => marked.has(identity(item)));
    deck.push(...core.filter(item => marked.has(identity(item)) && !existing.has(identity(item))));
    if (!deck.length) {
      select.value = '';
      deck = core;
      index = 0;
      render();
      return true;
    }
    const unchanged = deck.indexOf(current);
    index = unchanged >= 0 ? unchanged : index % deck.length;
    render(unchanged >= 0);
    return false;
  }

  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    try { if (event.storageArea !== localStorage) return; } catch { return; }
    marked = latestMarks();
    reviewStatus.textContent = '';
    refreshReviewDeck();
  });

  select.addEventListener('change', () => {
    marked = latestMarks();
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
    // Apply the action the button offered onto current storage, rather than
    // toggling a fresh value that may have changed before the click arrived.
    marked = latestMarks();
    unsaved.set(id, !wasMarked);
    if (wasMarked) marked.delete(id); else marked.add(id);
    let persisted = true;
    try {
      localStorage.setItem(key, JSON.stringify([...marked]));
      unsaved.clear();
    } catch { persisted = false; }

    const empty = refreshReviewDeck();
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
  // A snapshot lets readers quiz their current topic or marked deck without changing the cards.
  window.FynxGlossaryStudy = {cards: (current = false) => (current ? deck : core).map(card => ({...card}))};
  study.hidden = false;
  byId('glossary-study-link').hidden = false;
})();
