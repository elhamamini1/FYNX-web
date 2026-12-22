(function () {
  'use strict';
  const D = window.FynxDesk, C = window.FynxCme, {el, $} = D, form = $('#cme-form'), out = $('#cme-output'); if (!form) return;
  $('#cme-questions').append(...C.QUESTIONS.map((q, i) => el('fieldset', {class: 'dk-choice', 'aria-describedby': 'cme-h-' + q.id}, el('legend', null, `${i + 1}. ${q.ask}`), el('small', {id: 'cme-h-' + q.id}, q.help), el('div', null, [['yes', 'Yes'], ['no', 'No'], ['unsure', 'Not sure']].map(([v, l]) => el('label', null, el('input', {type: 'radio', name: q.id, value: v}), l))))));
  const TEXT = {nonprofessional: ['Likely non-professional', 'Your answers fit every condition in CME’s published definition. CME makes the final decision.'], professional: ['Likely professional', 'At least one answer does not fit CME’s non-professional definition. Ask your broker, data provider or prop firm who will pay the professional fee.'], unclear: ['Unclear: ask CME or your data provider', 'Nothing you answered rules you out, but some answers need checking.']};
  form.addEventListener('submit', e => {
    e.preventDefault(); const r = C.evaluate(Object.fromEntries(new FormData(form)));
    if (r.status === 'incomplete') { out.replaceChildren(el('p', {class: 'notice error', role: 'alert'}, `Answer all ${C.QUESTIONS.length} questions. ${r.missing.length} left.`)); form.elements[r.missing[0]][0].focus(); return; }
    out.replaceChildren(el('section', {class: 'card', tabindex: '-1'}, el('h3', null, TEXT[r.status][0]), el('p', null, TEXT[r.status][1]), r.failed.length ? el('ul', {class: 'dk-news'}, r.failed.map(q => el('li', null, q.fail, el('small', null, 'From: ' + q.ask)))) : '', r.unsure.length ? el('div', null, el('h3', null, 'Check these'), el('ul', {class: 'dk-news'}, r.unsure.map(q => el('li', null, q.ask, el('small', null, q.fail))))) : '', el('p', {class: 'method-note'}, 'This is an educational check, not a ruling, and not legal advice. Your answers stay on this page.')));
    out.firstChild.focus();
  });
  form.addEventListener('reset', () => out.replaceChildren());
})();
