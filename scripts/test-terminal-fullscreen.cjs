/* Terminal full screen: the icon hides the bars, Esc and the browser's own exit bring them back, and a video going full
 * screen by itself changes nothing. */
'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const root = path.join(__dirname, '..');
function boot(native) {
  const w = new JSDOM('<!doctype html><body class="fx-terminal"><header class="fx-top"><a id="fx-classic"></a></header><iframe id="v"></iframe></body>', {runScripts: 'outside-only', pretendToBeVisual: true}).window, d = w.document;
  const svg = (t, a) => { const n = d.createElementNS('http://www.w3.org/2000/svg', t); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); return n; };
  const btn = (t, c, on, l) => { const b = d.createElement('button'); b.className = c; b.setAttribute('aria-label', l); b.addEventListener('click', on); return b; };
  let el = null; const fire = n => { el = n; d.dispatchEvent(new w.Event('fullscreenchange')); };
  Object.defineProperty(d, 'fullscreenElement', {get: () => el});
  if (native) { d.documentElement.requestFullscreen = async () => fire(d.documentElement); d.exitFullscreen = async () => fire(null); }
  w.eval(fs.readFileSync(path.join(root, 'assets/js/terminal/fullscreen.js'), 'utf8')); w.FynxTerminalPlugins.forEach(p => p({btn, svg}, {isOpen: () => false}));
  return {w, d, fire, full: () => d.body.classList.contains('fx-full'), go: () => d.getElementById('fx-full-btn').click()};
}
test('the icon enters full screen and the browser’s own exit restores the bars', () => { const s = boot(true); s.go(); assert.ok(s.full()); assert.equal(s.d.fullscreenElement, s.d.documentElement); s.fire(null); assert.ok(!s.full()); s.w.close(); });
test('without the browser API the bars still hide, and Esc brings them back', () => { const s = boot(false); s.go(); assert.ok(s.full()); s.d.dispatchEvent(new s.w.KeyboardEvent('keydown', {key: 'Escape', bubbles: true})); assert.ok(!s.full()); s.w.close(); });
test('a video going full screen on its own leaves the Terminal alone', () => { const s = boot(true); s.fire(s.d.getElementById('v')); assert.ok(!s.full()); s.fire(null); assert.ok(!s.full()); s.w.close(); });
test('terminal.html links the script before app.js, and its styles', () => { const h = fs.readFileSync(path.join(root, 'terminal.html'), 'utf8'), i = h.indexOf('/assets/js/terminal/fullscreen.js'); assert.ok(i > 0 && i < h.indexOf('/assets/js/terminal/app.js')); assert.ok(h.includes('/assets/css/terminal-fullscreen.css')); });
