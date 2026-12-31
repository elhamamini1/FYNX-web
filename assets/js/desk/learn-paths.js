(function () {
  'use strict';
  const D = window.FynxDesk, L = window.FynxPaths, {el, $} = D, KEY = 'fynx.desk.paths.v1', BIG = 'fynx.desk.large-text', list = $('#path-list'), view = $('#path-view'), live = $('#path-status'), big = $('#path-large');
  if (!list) return;
  const load = () => { const s = D.store.get(KEY, {}); return s && typeof s === 'object' && !Array.isArray(s) ? s : {}; };
  let state = load(), open = null;
  const mine = p => state[p.id] = {steps: [], ...state[p.id]};
  function save(message = '') {
    const stored = D.store.set(KEY, state);
    live.classList.toggle('path-saved', stored);
    live.textContent = stored ? message : 'This browser is blocking storage, so progress will be lost when you close the page.';
  }
  const bar = pr => el('div', {class: 'dk-progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pr.percent), 'aria-label': 'Course progress'}, el('i', {style: `width:${pr.percent}%`}));
  const cards = new Map();
  const level=el('select',{id:'course-level'},el('option',{value:''},'All levels'),
    [...new Set(L.PATHS.map(p=>p.level))].map(name=>el('option',{value:name},name)));
  const summary=el('p',{role:'status',class:'muted small'});
  const saved=el('details',{hidden:true});
  const recommendations=el('div',{class:'actions'});
  list.before(el('div',{class:'actions'},el('label',null,'Reading level ',level),summary),recommendations,saved);
  function dashboard() {
    const selected=L.PATHS.filter(p=>!level.value||p.level===level.value);
    const complete=selected.filter(p=>L.progress(p,state).complete);
    const ongoing=selected.find(p=>L.progress(p,state).percent>0&&!complete.includes(p));
    const next=ongoing || selected.find(p=>!complete.includes(p));
    for (const [p,card] of cards) card.hidden=!selected.includes(p);
    summary.textContent=complete.length+' of '+selected.length+' courses complete on this browser';
    recommendations.replaceChildren();
    if (next) {
      const step=next.steps.find(x=>!state[next.id]?.steps?.includes(x.id));
      recommendations.append(D.link((ongoing?'Resume ':'Suggested next · ')+next.title,'#'+next.id+(step?'/'+step.id:'')));
    }
    const items=L.PATHS.flatMap(p=>p.steps.filter(x=>state[p.id]?.saved?.includes(x.id))
      .map(x=>el('li',null,D.link(p.title+' · '+x.title,'#'+p.id+'/'+x.id))));
    saved.hidden=!items.length;
    saved.replaceChildren(el('summary',null,'Saved lessons ('+items.length+')'),el('ul',null,items));
  }
  level.onchange=dashboard;
  function bookmark(p,step) {
    const b=el('button',{type:'button',class:'text-button','data-bookmark':step.id});
    b.onclick=()=>{
      const s=mine(p), ids=new Set(s.saved||[]);
      if (ids.has(step.id)) ids.delete(step.id); else ids.add(step.id);
      s.saved=[...ids];
      save(ids.has(step.id)?'Lesson saved on this browser.':'Lesson removed from saved lessons.');
      updateBookmark(b,p,step);
      dashboard();
    };
    updateBookmark(b,p,step);
    return b;
  }
  function updateBookmark(b,p,step) {
    const active=state[p.id]?.saved?.includes(step.id)===true;
    b.textContent=active?'Saved':'Save lesson';
    b.setAttribute('aria-pressed',String(active));
    b.setAttribute('aria-label','Save lesson · '+step.title);
  }
  function flashcards(p) {
    let i=0;
    const label=el('p',{class:'eyebrow'}), prompt=el('p'), answer=el('p',{hidden:true});
    const reveal=el('button',{type:'button',class:'secondary'},'Reveal answer');
    const next=el('button',{type:'button',class:'secondary'},'Next card');
    function draw() {
      const item=p.quiz[i];
      label.textContent='Card '+(i+1)+' of '+p.quiz.length;
      prompt.textContent=item.ask;
      answer.textContent=item.options[item.answer]+' · '+item.why;
      answer.hidden=true;
      reveal.textContent='Reveal answer';
      reveal.setAttribute('aria-expanded','false');
    }
    next.onclick=()=>{ i=(i+1)%p.quiz.length;draw(); };
    reveal.onclick=()=>{
      answer.hidden=!answer.hidden;
      reveal.textContent=answer.hidden?'Reveal answer':'Hide answer';
      reveal.setAttribute('aria-expanded',String(!answer.hidden));
    };
    draw();
    return el('details',{class:'card','data-flashcards':''},el('summary',null,'Review with flashcards'),
      el('div',{'aria-live':'polite'},label,prompt,answer),el('div',{class:'actions'},reveal,next));
  }
  function drawCard(p) {
    const pr = L.progress(p, state), action = pr.complete ? 'Open again' : pr.percent ? 'Continue' : 'Start';
    const card = el('article', {class: 'card',hidden:!!level.value&&level.value!==p.level}, el('p',{class:'eyebrow'},p.level), el('h3', null, p.title), el('p', {class: 'muted small'}, p.about), bar(pr),
      el('p', {class: 'muted small'}, pr.complete ? '★ Badge earned' : `${pr.done} of ${p.steps.length} steps done${pr.passed ? ', quiz passed' : ''}`),
      el('button', {type: 'button', class: 'secondary', 'aria-label': `${action} ${p.title}`, onclick: () => show(p, true)}, action));
    if (cards.has(p)) cards.get(p).replaceWith(card);
    else list.append(card);
    cards.set(p, card);
  }
  function updateStep(button, step, done) {
    button.setAttribute('aria-pressed', String(done));
    button.setAttribute('aria-label', `${step.title}: ${done ? 'done, mark as not done' : 'mark as done'}`);
    button.textContent = done ? 'Done ✓' : 'Mark as done';
  }
  // Retain the exercise inputs, quiz selections, disclosure states and video player.
  function updateProgress(p, previous) {
    const pr = L.progress(p, state);
    view.querySelector('.dk-progress').replaceWith(bar(pr));
    view.querySelector('[data-passed]').hidden = !pr.passed;
    if (previous.complete !== pr.complete || previous.passed !== pr.passed) {
      view.querySelector('[data-cert]').replaceWith(certificate(p));
    }
  }
  function toggleStep(p, step, button) {
    const previous = L.progress(p, state), s = mine(p), done = s.steps.includes(step.id);
    s.steps = done ? s.steps.filter(k => k !== step.id) : [...s.steps, step.id];
    save(`${step.title}: ${done ? 'not done' : 'done'}.`);
    drawCard(p);
    updateStep(button, step, !done);
    updateProgress(p, previous);
    dashboard();
  }
  function show(p, focus) {
    if (open === p) {
      if (focus) focusCourse(p);
      return;
    }
    open = p;
    const s = mine(p), pr = L.progress(p, state), title = el('h2', {tabindex: '-1'}, p.title);
    view.hidden = false;
    view.replaceChildren(el('div', {class: 'panel-heading'}, el('div', null, el('p', {class: 'eyebrow'}, 'COURSE'), title, el('p', null, p.about)),
      el('button', {type: 'button', class: 'text-button', onclick: () => {
        open = null;
        view.hidden = true;
        history.replaceState(null, '', location.pathname);
        if(cards.get(p).hidden){level.value='';dashboard();}
        cards.get(p).querySelector('button').focus();
      }}, 'All courses')), bar(pr),
      el('ol', {class: 'dk-steps'}, p.steps.map((x, i) => {
        const done = s.steps.includes(x.id);
        const button = el('button', {type: 'button', class: 'secondary', 'data-step': x.id, onclick: () => toggleStep(p, x, button)});
        updateStep(button, x, done);
        return el('li', null, el('div', null, el('h4', null, `${i + 1}. ${x.title}`), bookmark(p,x), x.about ? el('p', null, x.about) : null, x.href ? D.link('Open', x.href) : null),
          button, x.body ? el('details', {open: !done}, el('summary', null, 'Read this step'), x.body.map(t => el('p', null, t)), x.compute ? window.FynxExercises.caseView(x) : null, x.url ? D.link(x.action, x.url, x.url.startsWith('https://')) : null) : null);
      })), flashcards(p), quiz(p, pr), certificate(p));
    if (p.steps.some(x=>x.compute)) window.FynxExercises.attach(view,p);
    if (focus) focusCourse(p);
  }
  function focusCourse(p) {
    history.replaceState(null, '', '#' + p.id);
    view.querySelector('h2').focus({preventScroll:true});
    view.scrollIntoView({block:'start'});
  }
  function quiz(p, pr) {
    const result = el('div', {role: 'status'}), form = el('form', {class: 'dk-quiz card', novalidate: true}, el('h3', null, 'Check what you learned'),
      el('p', {class: 'muted small'}, `${p.quiz.length} questions. ${Math.ceil(p.quiz.length * L.PASS)} right answers pass the course.`, el('span', {'data-passed': '', hidden: !pr.passed}, ' You have passed.')),
      p.quiz.map((x, i) => el('fieldset', null, el('legend', null, x.ask), x.options.map((o, n) => el('label', null, el('input', {type: 'radio', name: 'q' + i, value: String(n)}), o)), el('p', {class: 'muted small', 'data-why': String(i), hidden: true}))), el('button', {type: 'submit', class: 'primary'}, 'Check answers'), result);
    form.addEventListener('submit', e => {
      e.preventDefault(); const data = new FormData(form), answers = p.quiz.map((_, i) => data.has('q' + i) ? Number(data.get('q' + i)) : null);
      const blank = answers.indexOf(null); if (blank >= 0) { result.textContent = `Answer question ${blank + 1} first.`; form.elements['q' + blank][0].focus(); return; }
      p.quiz.forEach((x, i) => { const why = form.querySelector(`[data-why="${i}"]`); why.hidden = false; why.textContent = (answers[i] === x.answer ? 'Right. ' : `Not quite. The answer is “${x.options[x.answer]}”. `) + x.why; });
      const g = L.grade(p, answers); result.textContent = `${g.right} of ${g.total} right. ${g.passed ? 'You passed.' : 'Read the notes above and try again.'}`;
      if (g.passed) {
        const previous = L.progress(p, state), s = mine(p);
        s.passed = true;
        s.passedAt = s.passedAt || new Date().toISOString();
        save();
        drawCard(p);
        updateProgress(p, previous);
        dashboard();
      }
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
  window.addEventListener('storage', e => {
    if (e.key !== KEY) return;
    const previous = open && L.progress(open, state);
    state = load();
    L.PATHS.forEach(drawCard);
    dashboard();
    if (!open) return;
    const s = mine(open);
    view.querySelectorAll('[data-step]').forEach((button, i) => updateStep(button, open.steps[i], s.steps.includes(button.dataset.step)));
    view.querySelectorAll('[data-bookmark]').forEach((button,i)=>updateBookmark(button,open,open.steps[i]));
    updateProgress(open, previous);
  });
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
    // On a cold WebKit load the course cards change height on first layout.
    // Let that layout finish before positioning a direct course or lesson link.
    const reveal = () => {
      if (document.activeElement === heading) heading.scrollIntoView({block:'center'});
    };
    if (document.readyState === 'interactive' && window.requestAnimationFrame) requestAnimationFrame(reveal);
    else reveal();
  }
  L.PATHS.forEach(drawCard);
  dashboard();
  followCourseLink();
  window.addEventListener('hashchange', followCourseLink);
})();
