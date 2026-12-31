// Load the same cases and exporter as the modeling academy on explicit request.
(() => {
  'use strict';
  const panel=document.getElementById('wiki-workbook');
  if (!panel) return;
  const button=panel.querySelector('button');
  const status=panel.querySelector('[role="status"]');
  panel.hidden=false;
  button.addEventListener('click',async()=>{
    if (button.disabled) return;
    button.disabled=true;
    status.textContent='Preparing the workbook…';
    try {
      const [{practice}]=await Promise.all([
        import('./valuation-export.js'),
        import('./desk/academy.js')
      ]);
      await practice(window.FynxAcademy.cases);
      status.textContent='Workbook prepared. Check your browser downloads for FYNX-Practice.xlsx.';
    } catch {
      status.textContent='The workbook could not be prepared. Check your connection and reload to try again.';
    } finally {
      button.disabled=false;
    }
  });
})();
