/* Rule Guard page. Everything runs on the page. Numbers are kept on this device only if the visitor asks, and never go in the address. */
(function () {
  'use strict';
  const D = window.FynxDesk, G = window.FynxRuleGuard, form = document.getElementById('rg-form'), out = document.getElementById('rg-output'); if (!D || !G || !form) return;
  const {el} = D, f = form.elements, KEY = 'fynx-rule-guard', PROGRAMS = JSON.parse(document.getElementById('rg-programs').textContent);
  const usd = v => (v < 0 ? '−\u2060' : '') + '$' + Math.abs(v).toLocaleString('en-US', {maximumFractionDigits: Math.abs(v) < 100 && v % 1 ? 2 : 0}), pct = v => Math.round(v * 100) + '%';
  const LABEL = {size: 'account size', dayStart: 'balance at the start of the day', equity: 'equity now', peak: 'highest balance (it cannot be below the account size or your equity)', dailyPct: 'daily loss limit', maxPct: 'maximum loss limit', targetPct: 'profit target', riskPct: 'risk per trade', stop: 'stop distance', perUnit: 'value per unit', reservePct: 'safety reserve', reward: 'reward for each 1 of risk'};
  const NUM = Object.keys(LABEL), STATUS = {ok: ['Inside your limits', 'Less than half of each loss limit is used.'], careful: ['Careful', 'At least half of one loss limit is used.'], stop: ['Stop here', 'One more loss at this risk would reach a limit.'], reached: ['Limit reached', 'Your equity is at or below a loss limit. Check with your firm before you trade.']};
  const read = () => { const v = {trailing: f.type.value === 'trailing'}; for (const k of NUM) v[k] = f[k].value.trim() === '' ? NaN : Number(f[k].value); return v; };
  function meter(label, left, used, limit, floor, on) {
    return el('div', {class: 'tt-room' + (on ? ' is-near' : '')}, el('div', {class: 'tt-room-top'}, el('span', {}, label), el('strong', {}, usd(left))), el('div', {class: 'tt-meter', 'aria-hidden': 'true'}, el('i', {style: `width:${(used * 100).toFixed(1)}%`})), el('small', {}, `${pct(used)} of ${usd(limit)} used. Limit is at ${usd(floor)}.`));
  }
  /* Where the account stands between the loss limits and the target. */
  function map(r, v) {
    const lo = Math.min(r.maxFloor, r.dayFloor), hi = Math.max(r.target, v.equity, v.size), pad = (hi - lo) * .04 || 1, x = n => ((n - lo + pad) / (hi - lo + pad * 2) * 100), mark = (n, cls, name) => { const at = x(n); return el('div', {class: 'tt-mark ' + cls, style: `left:${at.toFixed(2)}%`}, el('span', {style: `transform:translateX(${-Math.max(2, Math.min(98, at)).toFixed(0)}%)`}, name, el('b', {}, usd(n)))); };
    const near = Math.max(r.maxFloor, r.dayFloor), far = Math.min(r.maxFloor, r.dayFloor);
    const nodes = [mark(near, 'limit', near === r.dayFloor ? 'Daily limit' : 'Maximum limit'), mark(v.equity, 'now', 'You are here')]; if (r.target > v.equity && v.targetPct > 0) nodes.push(mark(r.target, 'target', 'Target'));
    if (Math.abs(near - far) > (hi - lo) * .001) nodes.push(mark(far, 'limit far', far === r.dayFloor ? 'Daily limit' : 'Maximum limit'));
    return el('div', {class: 'tt-map', role: 'img', 'aria-label': `Equity ${usd(v.equity)}. Nearest loss limit ${usd(near)}. Target ${usd(r.target)}.`}, el('div', {class: 'tt-line'}, el('i', {class: 'danger', style: `width:${x(near).toFixed(2)}%`}), el('i', {class: 'room', style: `left:${x(near).toFixed(2)}%;width:${Math.max(0, x(v.equity) - x(near)).toFixed(2)}%`})), ...nodes);
  }
  function draw() {
    f.peak.closest('label').hidden = f.type.value !== 'trailing'; f.perUnit.closest('label').hidden = f.market.value !== 'custom'; document.getElementById('rg-unit').textContent = G.MARKETS[f.market.value].unit;
    const v = read(), r = G.evaluate(v); for (const k of NUM) r.invalid.includes(k) ? f[k].setAttribute('aria-invalid', 'true') : f[k].removeAttribute('aria-invalid');
    if (r.invalid.length) { out.replaceChildren(el('p', {class: 'notice'}, 'Check this number: ' + r.invalid.map(k => LABEL[k]).join(', ') + '.')); return; }
    const [title, text] = STATUS[r.status], none = r.lots <= 0;
    out.replaceChildren(
      el('div', {class: 'tt-status is-' + r.status}, el('strong', {}, title), el('span', {}, text)), map(r, v),
      el('div', {class: 'tt-rooms'}, meter('Left to lose today', r.roomDay, r.usedDay, r.dailyLimit, r.dayFloor, r.binding === 'day'), meter('Left to lose in total', r.roomMax, r.usedMax, r.maxLimit, r.maxFloor, r.binding === 'max')),
      el('div', {class: 'tt-next-trade'}, el('div', {}, el('span', {class: 'metric-label'}, 'Largest size for your next trade'), el('strong', {}, none ? 'No trade' : r.lots.toFixed(2) + ' lots')), el('p', {}, r.status === 'reached' ? 'There is no room left under your limits.' : none ? 'Even 0.01 lots would risk more than you allowed. Use a closer stop or a smaller market.' : `Loses ${usd(r.lotLoss)} if your stop is hit. ` + (r.capped ? `Your usual ${usd(r.risk)} risk was cut so ${v.reservePct}% of your room stays in reserve.` : `That fits your ${usd(r.risk)} risk per trade.`))),
      el('div', {class: 'metric-grid'}, ...[['Full losses you can still take', String(r.losses), `At ${usd(r.risk)} each, before a limit`], ['Left after one more loss', usd(r.afterLoss), 'Until the nearest limit'], ['Profit still needed', usd(r.toTarget), v.targetPct > 0 ? `Target is ${usd(r.target)}` : 'No target set'], ['Wins needed', String(r.wins), `Full wins at ${v.reward} to 1, with no losses`]].map(([a, b, c]) => el('div', {class: 'metric'}, el('span', {class: 'metric-label'}, a), el('div', {class: 'metric-value'}, b), el('span', {class: 'metric-foot'}, c)))));
  }
  const note = document.getElementById('rg-source');
  function program(reset) {
    const p = PROGRAMS[f.program.value]; if (!p) { note.textContent = 'Enter the limits from your own agreement.'; return; }
    f.dailyPct.value = p.daily; f.maxPct.value = p.maximum; f.targetPct.value = p.targets[f.phase.value === '2' ? 1 : 0] ?? p.targets[0]; f.type.value = 'fixed';
    note.replaceChildren(`Limits read on the firm’s own page on ${p.checked}. `, el('a', {href: p.source, target: '_blank', rel: 'noopener noreferrer'}, 'Open the source ↗︎'), '. Rules change, so compare them with your agreement.');
  }
  const market = () => { const m = G.MARKETS[f.market.value]; f.stop.value = m.stop; f.perUnit.value = m.perUnit; };
  const status = document.getElementById('rg-save-status'), names = [...NUM, 'program', 'phase', 'type', 'market'];
  function save() { try { if (f.keep.checked) localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(names.map(n => [n, f[n].value])))); else localStorage.removeItem(KEY); } catch { status.textContent = 'This browser does not allow saving.'; } }
  form.addEventListener('submit', e => e.preventDefault());
  form.addEventListener('input', e => {
    const n = e.target.name; status.textContent = '';
    if (n === 'program' || n === 'phase') program(); else if (n === 'market') market(); else if (['dailyPct', 'maxPct', 'type'].includes(n) && f.program.value) { f.program.value = ''; program(); }
    if (n === 'size') { for (const k of ['dayStart', 'equity', 'peak']) f[k].value = f.size.value; }
    if (n === 'keep') status.textContent = f.keep.checked ? 'Saved in this browser only.' : 'Removed from this browser.';
    draw(); save();
  });
  form.addEventListener('reset', () => setTimeout(() => { status.textContent = ''; program(); draw(); save(); }));
  try { const old = JSON.parse(localStorage.getItem(KEY)); if (old && typeof old === 'object') { for (const n of names) if (typeof old[n] === 'string') f[n].value = old[n]; f.keep.checked = true; } } catch { /* start with the example */ }
  if (!f.keep.checked) program(); else { const p = f.program.value; const keep = {dailyPct: f.dailyPct.value, maxPct: f.maxPct.value, targetPct: f.targetPct.value, type: f.type.value}; program(); for (const k in keep) f[k].value = keep[k]; f.program.value = p; }
  draw();
})();
