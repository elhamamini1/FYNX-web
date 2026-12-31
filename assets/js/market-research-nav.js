// Keep the current section in view without moving the page or taking focus.
(() => {
  const strip = document.querySelector('.market-strip');
  if (!strip) return;
  const tabs = strip.querySelector('.tabbar') || strip.querySelector('nav');
  if (!tabs) return;
  if (!tabs.classList.contains('tabbar')) {
    const pages = [
      ['economic-calendar', 'Economic calendar'],
      ['market-holidays', 'Market holidays'],
      ['market-hours', 'Market hours'],
      ['interest-rates', 'Interest rates'],
      ['economic-indicators-heatmap', 'Economic indicators'],
      ['recent-topics-discussed', 'Research topics']
    ];
    const before = tabs.querySelector('a')?.nextElementSibling;
    for (const [slug, name] of pages) {
      const link = document.createElement('a');
      link.href = slug;
      link.textContent = name;
      if (slug === document.body.dataset.marketView) link.setAttribute('aria-current', 'page');
      tabs.insertBefore(link, before);
    }
  }
  const current = tabs.querySelector('[aria-current="page"]');
  if (!current) return;
  function revealCurrent() {
    const active = current.getBoundingClientRect();
    const box = tabs.getBoundingClientRect();
    if (active.left < box.left || active.right > box.right) {
      tabs.scrollLeft += active.left - box.left - (box.width - active.width) / 2;
    }
  }
  revealCurrent();
  if (typeof ResizeObserver === 'function') new ResizeObserver(revealCurrent).observe(tabs);
})();
