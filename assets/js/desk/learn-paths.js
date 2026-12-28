(function () {
  'use strict';
  const D = window.FynxDesk, L = window.FynxPaths, {el, $} = D, KEY = 'fynx.desk.paths.v1', BIG = 'fynx.desk.large-text', list = $('#path-list'), view = $('#path-view'), live = $('#path-status'), big = $('#path-large');
  if (!list) return;
  const load = () => { const s = D.store.get(KEY, {}); return s && typeof s === 'object' && !Array.isArray(s) ? s : {}; };
  let state = load(), open = null;
  const mine = p => state[p.id] = {steps: [], ...state[p.id]};
  const save = () => { if (!D.store.set(KEY, state)) live.textContent = 'This browser is blocking storage, so progress will be lost when you close the page.'; };
  const bar = pr => el('div', {class: 'dk-progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pr.percent), 'aria-label': 'Course progress'}, el('i', {style: `width:${pr.percent}%`}));
  function drawList() {
    list.replaceChildren(...L.PATHS.map(p => { const pr = L.progress(p, state); return el('article', {class: 'card'}, el('h3', null, p.title), el('p', {class: 'muted small'}, p.about), bar(pr), el('p', {class: 'muted small'}, pr.complete ? '★ Badge earned' : `${pr.done} of ${p.steps.length} steps done${pr.passed ? ', quiz passed' : ''}`), el('button', {type: 'button', class: 'secondary', 'aria-label': `${pr.percent ? 'Continue' : 'Start'} ${p.title}`, onclick: () => show(p, true)}, pr.complete ? 'Open again' : pr.percent ? 'Continue' : 'Start')); }));
  }
  function show(p, focus) {
    open = p; const s = mine(p), pr = L.progress(p, state), title = el('h2', {tabindex: '-1'}, p.title);
    view.hidden = false; view.replaceChildren(el('div', {class: 'panel-heading'}, el('div', null, el('p', {class: 'eyebrow'}, 'COURSE'), title, el('p', null, p.about)), el('button', {type: 'button', class: 'text-button', onclick: () => { open = null; view.hidden = true; history.replaceState(null, '', location.pathname); list.querySelector('button').focus(); }}, 'All courses')), bar(pr),
      el('ol', {class: 'dk-steps'}, p.steps.map((x, i) => { const done = s.steps.includes(x.id);
        return el('li', null, el('div', null, el('h4', null, `${i + 1}. ${x.title}`), x.about ? el('p', null, x.about) : null, x.href ? D.link('Open', x.href) : null),
          el('button', {type: 'button', class: 'secondary', 'data-step': x.id, 'aria-pressed': String(done), 'aria-label': `${x.title}: ${done ? 'done, mark as not done' : 'mark as done'}`, onclick: () => { s.steps = done ? s.steps.filter(k => k !== x.id) : [...s.steps, x.id]; save(); drawList(); show(p); view.querySelector(`[data-step="${x.id}"]`).focus(); live.textContent = `${x.title}: ${done ? 'not done' : 'done'}.`; }}, done ? 'Done ✓' : 'Mark as done'), x.body ? el('details', {open: !done}, el('summary', null, 'Read this step'), x.body.map(t => el('p', null, t)), x.compute ? window.FynxExercises.caseView(x) : null, x.url ? D.link(x.action, x.url, x.url.startsWith('https://')) : null) : null); })), quiz(p, s), certificate(p));
    if (p.steps.some(x=>x.compute)) window.FynxExercises.attach(view,p);
    if (focus) { history.replaceState(null, '', '#' + p.id); title.focus(); view.scrollIntoView({block: 'start'}); }
  }
  function quiz(p, s) {
    const result = el('div', {role: 'status'}), form = el('form', {class: 'dk-quiz card', novalidate: true}, el('h3', null, 'Check what you learned'), el('p', {class: 'muted small'}, `${p.quiz.length} questions. ${Math.ceil(p.quiz.length * L.PASS)} right answers pass the course.${s.passed ? ' You have passed.' : ''}`),
      p.quiz.map((x, i) => el('fieldset', null, el('legend', null, x.ask), x.options.map((o, n) => el('label', null, el('input', {type: 'radio', name: 'q' + i, value: String(n)}), o)), el('p', {class: 'muted small', 'data-why': String(i), hidden: true}))), el('button', {type: 'submit', class: 'primary'}, 'Check answers'), result);
    form.addEventListener('submit', e => {
      e.preventDefault(); const data = new FormData(form), answers = p.quiz.map((_, i) => data.has('q' + i) ? Number(data.get('q' + i)) : null);
      const blank = answers.indexOf(null); if (blank >= 0) { result.textContent = `Answer question ${blank + 1} first.`; form.elements['q' + blank][0].focus(); return; }
      p.quiz.forEach((x, i) => { const why = form.querySelector(`[data-why="${i}"]`); why.hidden = false; why.textContent = (answers[i] === x.answer ? 'Right. ' : `Not quite. The answer is “${x.options[x.answer]}”. `) + x.why; });
      const g = L.grade(p, answers); result.textContent = `${g.right} of ${g.total} right. ${g.passed ? 'You passed.' : 'Read the notes above and try again.'}`;
      if (g.passed) { const had = s.passed; s.passed = true; s.passedAt = s.passedAt || new Date().toISOString(); save(); drawList(); if (!had) { view.querySelector('[data-cert]')?.remove(); view.append(certificate(p)); } }
    });
    return form;
  }
  function certificate(p) {
    const pr = L.progress(p, state); if (!pr.passed) return el('div', {'data-cert': ''});
    if (!pr.complete) return el('p', {class: 'notice', 'data-cert': ''}, 'Quiz passed. Mark every step as done to get your certificate.');
    const name = el('input', {type: 'text', maxlength: '60', autocomplete: 'name'}), shown = el('h3', null, 'Your name'); name.addEventListener('input', () => { shown.textContent = name.value.trim() || 'Your name'; });
    return el('section', {'data-cert': ''}, el('div', {class: 'table-caption'}, el('h3', null, '★ Badge earned: ' + p.title)), el('label', null, 'Name for your certificate', name),
      el('div', {class: 'dk-certificate'}, el('p', {class: 'eyebrow'}, 'FYNX FINANCE WORLD'), el('p', null, 'This certifies that'), shown, el('p', null, 'completed the course'), el('h3', null, p.title), el('p', null, new Date(mine(p).passedAt).toLocaleDateString(undefined, {dateStyle: 'long'})), el('p', {class: 'muted small'}, 'For personal learning. Not a professional qualification or licence.')),
      el('button', {type: 'button', class: 'secondary', onclick: () => { document.body.classList.add('dk-print'); print(); document.body.classList.remove('dk-print'); }}, 'Print certificate'), el('p', {class: 'muted small'}, 'Your name is not saved or sent anywhere.'));
  }
  const size = on => { document.documentElement.classList.toggle('dk-large', on); big.setAttribute('aria-pressed', String(on)); };
  size(D.store.get(BIG, false) === true); big.addEventListener('click', () => { const on = big.getAttribute('aria-pressed') !== 'true'; size(on); D.store.set(BIG, on); });
  // A step may open in another tab, which can also change progress: keep the newest saved copy.
  window.addEventListener('storage', e => { if (e.key === KEY) { state = load(); drawList(); if (open) show(open); } });
  function followCourseLink() {
    const [course, step] = location.hash.slice(1).split('/');
    const path = L.PATHS.find(p => p.id === course);
    if (!path) return;
    show(path);
    const i = path.steps.findIndex(x => x.id === step);
    const row = view.querySelectorAll('.dk-steps > li')[i];
    const text = row?.querySelector('details');
    if (text) text.open = true;
    const heading = row?.querySelector('h4') || view.querySelector('h2');
    heading.tabIndex = -1;
    heading.focus({preventScroll:true});
    heading.scrollIntoView({block:'center'});
  }
  drawList();
  followCourseLink();
  window.addEventListener('hashchange', followCourseLink);
})();
