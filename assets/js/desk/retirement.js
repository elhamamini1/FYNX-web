(function () {
  'use strict';
  const D = window.FynxDesk, R = window.FynxRetirement, {el, $} = D, form = $('#retire-form'), out = $('#retire-output'), status = $('#retire-status'), NS = 'http://www.w3.org/2000/svg';
  if (!form) return;
  const read = () => Object.fromEntries(Object.keys(R.FIELDS).map(k => [k, form.elements[k].value.trim() === '' ? NaN : Number(form.elements[k].value)]));
  function chart(rows, input) {
    const W = 760, H = 260, L = 64, B = 30, svg = document.createElementNS(NS, 'svg'), top = Math.max(...rows.map(r => r.real), input.savings, 1), x = a => L + (a - input.age) / (input.endAge - input.age) * (W - L - 10), y = v => 10 + (1 - v / top) * (H - B - 10);
    const add = (n, a, t) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); if (t != null) e.textContent = t; svg.append(e); };
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Savings by age in today’s dollars. The year-by-year table below has the same figures.');
    for (const f of [0, .5, 1]) { add('line', {x1: L, x2: W - 10, y1: y(top * f), y2: y(top * f), stroke: 'var(--fynx-line)'}); add('text', {x: L - 8, y: y(top * f) + 4, 'text-anchor': 'end'}, '$' + D.compact(top * f)); }
    add('line', {x1: x(input.retireAge), x2: x(input.retireAge), y1: 10, y2: H - B, stroke: 'var(--fynx-muted)', 'stroke-dasharray': '4 4'}); const late = x(input.retireAge) > W * .7; add('text', {x: x(input.retireAge) + (late ? -6 : 6), y: H - B - 8, 'text-anchor': late ? 'end' : 'start'}, 'Retire at ' + input.retireAge);
    add('polyline', {points: [[input.age, input.savings], ...rows.map(r => [r.age, r.real])].map(([a, v]) => `${x(a).toFixed(1)},${y(v).toFixed(1)}`).join(' '), fill: 'none', stroke: 'var(--desk-positive)', 'stroke-width': 2.5});
    for (const a of [input.age, Math.round((input.age + input.endAge) / 2), input.endAge]) add('text', {x: x(a), y: H - 8, 'text-anchor': a === input.age ? 'start' : a === input.endAge ? 'end' : 'middle'}, 'Age ' + a);
    return el('div', {class: 'equity-chart dk-chart'}, el('p', {class: 'chart-title'}, 'Savings by age, in today’s dollars'), svg);
  }
  function run() {
    const input = read(), r = R.project(input);
    if (r.error) { status.textContent = r.error; out.replaceChildren(); return; }
    const lasts = r.lastsUntil === null ? `Past age ${input.endAge}` : `Until age ${r.lastsUntil}`;
    status.textContent = r.lastsUntil === null ? `With these numbers, savings last past age ${input.endAge}.` : `With these numbers, savings run short at age ${r.lastsUntil}.`;
    out.replaceChildren(
      D.metrics([['Money lasts', lasts, r.lastsUntil === null ? `${D.money(r.left.real, 0)} left in today’s dollars` : `Short by ${D.money(r.shortfallToday, 0)} in today’s dollars by age ${input.endAge}`, r.lastsUntil === null ? 'positive' : 'negative'], ['Savings at retirement', D.money(r.atRetirement.real, 0), `Today’s dollars. ${D.money(r.atRetirement.nominal, 0)} in future dollars`], ['First-year withdrawal', r.withdrawalRate === null ? '—' : D.num(r.withdrawalRate, 1) + '%', 'Share of savings spent in the first year']]),
      chart(r.rows, input), el('div', {class: 'table-caption'}, el('h3', null, 'What changes the answer')),
      D.table('What changes the answer', [{label: 'If…', cell: s => s.label}, {label: 'Money lasts', cell: s => s.lastsUntil === null ? 'Past age ' + input.endAge : 'Until age ' + s.lastsUntil}, {label: 'At retirement (today’s dollars)', num: true, cell: s => D.money(s.atRetirement.real, 0)}], R.scenarios(input)),
      el('details', {class: 'method-details'}, el('summary', null, 'Year-by-year table'), D.table('Savings by age', [{label: 'Age', cell: x => String(x.age)}, {label: 'Today’s dollars', num: true, cell: x => D.money(x.real, 0)}, {label: 'Future dollars', num: true, cell: x => D.money(x.nominal, 0)}], r.rows)),
      el('div', {class: 'actions'}, el('button', {type: 'button', class: 'secondary', onclick: () => D.download('fynx-retirement-projection.csv', D.csv([['Age', 'Balance in today\'s dollars', 'Balance in future dollars'], ...r.rows.map(x => [x.age, x.real.toFixed(2), x.nominal.toFixed(2)])]))}, 'Download table (CSV)')));
  }
  form.addEventListener('submit', e => { e.preventDefault(); run(); });
  form.addEventListener('reset', () => setTimeout(run)); run();
})();
