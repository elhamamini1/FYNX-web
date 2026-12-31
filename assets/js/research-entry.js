// In narrow views, keep the current tool or filter visible without moving the page.
(() => {
  const rows = document.querySelectorAll('#desk-nav, #heatmap-groups, .discovery-filters');
  for (const row of rows) {
    let previous;
    function reveal() {
      const active = row.querySelector('[aria-current="page"], [aria-pressed="true"]');
      previous = active;
      if (!active || !row.clientWidth || row.scrollWidth <= row.clientWidth) return;
      const link = active.getBoundingClientRect();
      const bounds = row.getBoundingClientRect();
      if (link.left < bounds.left || link.right > bounds.right) {
        row.scrollLeft += (link.left + link.right - bounds.left - bounds.right) / 2;
      }
    }
    const observer = new MutationObserver(() => {
      if (previous !== row.querySelector('[aria-current="page"], [aria-pressed="true"]')) reveal();
    });
    observer.observe(row, {subtree: true, attributeFilter: ['aria-current', 'aria-pressed']});
    if ('ResizeObserver' in window) new ResizeObserver(reveal).observe(row);
    reveal();
  }
})();
