// "Fill in an example" under calculators that start empty. Offered only while the listed fields are blank,
// so it never replaces a number the visitor typed.
(function () {
  'use strict';
  for (const line of document.querySelectorAll('[data-calc-example]')) {
    const run = document.getElementById(line.dataset.calcRun), button = line.querySelector('button');
    const values = Object.entries(JSON.parse(line.dataset.calcExample)).map(([id, value]) => [document.getElementById(id), value]);
    if (!run || !button || values.some(([field]) => !field)) continue;
    const blank = () => values.every(([field]) => field.value.trim() === '');
    // Keep the line's space, so the page does not jump while someone types.
    const sync = () => { line.style.visibility = blank() ? '' : 'hidden'; };
    line.hidden = false;
    button.addEventListener('click', () => {
      if (!blank()) return;
      for (const [field, value] of values) { field.value = value; field.dispatchEvent(new Event('input', {bubbles: true})); }
      run.click();
      sync();
      run.focus({preventScroll: true});
    });
    for (const [field] of values) for (const type of ['input', 'change']) field.addEventListener(type, sync);
    // Clear, shared links and the calculator's own buttons change fields without an input event.
    document.addEventListener('click', () => setTimeout(sync));
    window.addEventListener('pageshow', sync);
    for (const wait of [0, 400]) setTimeout(sync, wait);
  }
})();
