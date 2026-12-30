/* The page name beside the FYNX wordmark: "FYNX Business", "FYNX Markets". One source for the desktop
   masthead, the compact masthead and the iPhone bar. The landing page keeps the wordmark alone. */
import './public-sections.js?v=20261229-trade-2';
const CSS = `
html body:not(#x):not(#y):not(#z) .fx-named{display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:flex-start!important;gap:6px!important;
  max-width:min(440px,34vw)!important;min-width:0!important;white-space:nowrap;overflow:hidden;text-decoration:none}
html body:not(#x):not(#y):not(#z) .fx-named > strong{flex:none!important}
html body:not(#x):not(#y):not(#z) .fx-named .fx-page{display:block!important;position:static!important;flex:none;max-width:none!important;margin:0!important;padding:2px 0 0!important;
  font:500 22px/1.15 Arial,sans-serif!important;letter-spacing:-.55px!important;text-transform:none!important;color:#fff!important;-webkit-text-fill-color:#fff!important;background:none!important;opacity:1!important}
html body:not(#x):not(#y):not(#z) .fx-named .fx-page.fx-page-compact{display:none!important}
html body:not(#x):not(#y):not(#z) .fx-named .fx-page.fx-page-wrap{flex:0 1 auto;white-space:normal;line-height:1.1!important;letter-spacing:-.2px!important}
@media(max-width:760px){html body:not(#x):not(#y):not(#z) .fx-named{max-width:calc(100vw - 124px)!important}
  html body:not(#x):not(#y):not(#z) .fx-named .fx-page{font-size:20px!important}}
`;
function styles() {
  if (document.getElementById('fx-page-name')) return;
  const style = document.createElement('style');
  style.id = 'fx-page-name';
  style.textContent = CSS;
  document.head.append(style);
}
const fitted = new Map();
// Shrink a long name until it fits beside the menu and account buttons, then let it wrap to a second line.
function fit(brand, name) {
  name.style.removeProperty('font-size');
  const size = value => name.style.setProperty('font-size', value + 'px', 'important');
  name.classList.remove('fx-page-wrap', 'fx-page-compact');
  if (!brand.clientWidth || !name.offsetWidth) return;
  const full = parseFloat(getComputedStyle(name).fontSize);
  const over = () => brand.scrollWidth > brand.clientWidth + 1;
  if (!over()) return;
  // Fit from the measured label width instead of forcing layout for each
  // intervening font size on resize, font load and translation.
  const width = name.offsetWidth;
  const room = width - (brand.scrollWidth - brand.clientWidth);
  size(Math.max(14, Math.floor(full * room / width)));
  if (!over()) return;
  name.classList.add('fx-page-wrap');
  size(13);
  // Keep the full accessible name even when an unbroken word or a third
  // line cannot fit next to Trade and the account control.
  if (over() || name.offsetHeight > 2 * parseFloat(getComputedStyle(name).lineHeight) + 3) {
    name.classList.add('fx-page-compact');
  }
}
let queued;
function refit() {
  cancelAnimationFrame(queued);
  queued = requestAnimationFrame(() => { for (const [brand, name] of fitted) brand.isConnected ? fit(brand, name) : fitted.delete(brand); });
}
export function pageName(pathname = location.pathname) {
  // Language editions live under a first path segment (/es/news/business).
  const path = document.querySelector('meta[name="fynx-page-language"]') ? pathname.replace(/^\/[^/]+/, '') || '/' : pathname;
  return window.FynxSections.nameFor(path);
}
/** Put the page name after the wordmark in `brand`, a link that already reads FYNX. */
export function namePage(brand) {
  const label = pageName();
  if (!brand || !label || brand.querySelector('.fx-page')) return;
  styles();
  const name = document.createElement('span');
  name.className = 'fx-page';
  name.textContent = label;
  brand.append(name);
  brand.classList.add('fx-named');
  brand.setAttribute('aria-label', 'FYNX ' + label + ', go to the homepage');
  if (!fitted.size) {
    window.addEventListener('resize', refit, {passive:true});
    // The masthead stylesheet can arrive after this module.
    document.addEventListener('fynx:masthead-ready', refit);
    document.fonts?.ready.then(refit);
  }
  fitted.set(brand, name);
  // A translated name can be longer than the English one.
  new MutationObserver(refit).observe(name, {childList:true, characterData:true, subtree:true});
  refit();
}
