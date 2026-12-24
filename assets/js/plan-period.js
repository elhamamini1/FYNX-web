/* Monthly / yearly choice on the plans page. Prices are already in the page; this shows one of the two and tells the
 * subscribe buttons which one was chosen. Yearly is never preselected. */
(function () {
  'use strict';
  const group = document.querySelector('[data-period-choice]'); if (!group) return;
  const show = (period, remember) => {
    group.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.period === period)));
    document.querySelectorAll('[data-price]').forEach(x => { x.hidden = x.dataset.price !== period; });
    document.querySelectorAll('[data-plan][data-interval]').forEach(b => { b.dataset.interval = b.dataset.yearly === 'true' ? period : 'month'; });
    if (remember) { const url = new URL(location.href); period === 'year' ? url.searchParams.set('billing', 'year') : url.searchParams.delete('billing'); history.replaceState(history.state, '', url); }
  };
  group.addEventListener('click', e => { const b = e.target.closest('button[data-period]'); if (b) show(b.dataset.period, true); });
  show(new URLSearchParams(location.search).get('billing') === 'year' ? 'year' : 'month', false);
})();
