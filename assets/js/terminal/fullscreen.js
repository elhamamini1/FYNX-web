/* FYNX Terminal plugin: full screen. One icon in the header fills the screen with the desk or page that is open and
 * hides every bar and button around it. Esc, or the icon that appears when the mouse moves, brings them back.
 * Uses the browser's own full screen where it exists; elsewhere the bars still hide inside the window. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const exitLink = document.getElementById('fx-classic'); if (!exitLink) return;
  const {btn, svg} = T, root = document.documentElement, body = document.body;
  const ICON = {open: 'M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4', close: 'M6 2v4H2M14 6h-4V2M10 14v-4h4M2 10h4v4', back: 'M10 3L5 8l5 5'};
  const icon = name => { const s = svg('svg', {viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': 'true'}); s.append(svg('path', {d: ICON[name], fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'})); return s; };
  const button = (name, cls, on, label) => { const b = btn('', cls, on, label); b.title = label; b.append(icon(name)); return b; };
  const isFull = () => body.classList.contains('fx-full'), native = () => document.fullscreenElement === root;
  let hide = 0;
  // The two small buttons show while the mouse moves (or after a tap), then fade out.
  function peek() { if (!isFull()) return; back.hidden = !PG?.isOpen?.(); ctl.classList.add('show'); clearTimeout(hide); hide = setTimeout(() => { if (!ctl.contains(document.activeElement)) ctl.classList.remove('show'); }, 2200); }
  function set(on) {
    if (on === isFull()) return;
    body.classList.toggle('fx-full', on); ctl.hidden = !on; ctl.classList.remove('show'); if (on) peek(); else open.focus({preventScroll: true});
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize'))); // charts and the TV player fit the new size
  }
  function enter() { set(true); root.requestFullscreen?.({navigationUI: 'hide'})?.catch?.(() => {}); }
  function leave() { if (native()) document.exitFullscreen?.()?.catch?.(() => {}); set(false); }
  const open = button('open', 'fx-editbtn fx-fullbtn', enter, 'Full screen'); open.id = 'fx-full-btn'; exitLink.before(open);
  const ctl = document.createElement('div'); ctl.className = 'fx-fullctl'; ctl.hidden = true;
  const back = button('back', '', () => PG?.back?.(), 'Back'); ctl.append(back, button('close', '', leave, 'Exit full screen (Esc)')); body.append(ctl);
  // Esc or the browser's own exit. A video or map going full screen on its own is left alone.
  let was = false;
  document.addEventListener('fullscreenchange', () => { const now = native(); if (was && !document.fullscreenElement) set(false); was = now || (was && !!document.fullscreenElement); });
  document.addEventListener('keydown', e => { if (e.key !== 'Escape' || !isFull() || native() || document.querySelector('dialog[open]')) return; e.preventDefault(); e.stopImmediatePropagation(); leave(); }, true);
  // mouseover also covers the video: a frame keeps its own mouse moves to itself. After a click a page may have opened.
  for (const e of ['mousemove', 'mouseover', 'touchstart']) document.addEventListener(e, peek, {passive: true});
  document.addEventListener('click', () => setTimeout(peek, 60)); window.addEventListener('popstate', () => setTimeout(peek, 60)); ctl.addEventListener('focusin', peek);
  T.FullScreen = {enter, leave, get on() { return isFull(); }};
});
