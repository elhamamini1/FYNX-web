'use strict';
// Opens a calculator page in jsdom with its own scripts, so tests can compare printed examples with the calculator.
const fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom'), root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const SKIP = /site-theme-init|journal-theme|discovery|company-products|adsbygoogle|account-sync|html2canvas|scenario-link|api-calculator-pilot/;
function openCalculator(file, {button = 'calculateBtn'} = {}) {
  const html = read(file), dom = new JSDOM(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ''), {url: 'https://fynxnews.com/' + file.replace(/\.html$/, ''), runScripts: 'outside-only', pretendToBeVisual: true}), {window} = dom, doc = window.document;
  window.Element.prototype.scrollIntoView = () => {}; window.matchMedia ||= () => ({matches: false, addEventListener() {}, addListener() {}}); window.AbortSignal.timeout ||= () => undefined; window.fetch = async () => { throw new Error('offline'); };
  // One evaluation, so scripts share top-level names as they do in a browser.
  const parts = [];
  for (const [, attributes, code] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const src = attributes.match(/src="([^"?]+)/)?.[1]; if (/type="(?:module|application)/.test(attributes) || src && (SKIP.test(src) || !src.startsWith('/'))) continue;
    if (src) parts.push(read(src.slice(1))); else if (!/journal-theme|theme-color/.test(code.slice(0, 200))) parts.push(code.replace(/import\('[^']*'\)/g, 'new Promise(() => {})'));
  }
  window.eval(parts.join('\n;\n'));
  doc.dispatchEvent(new window.Event('DOMContentLoaded'));
  const set = values => { for (const [id, value] of Object.entries(values)) { const input = doc.getElementById(id); if (!input) throw new Error('No field ' + id); input.value = value; if (input.value !== String(value)) throw new Error(`Field ${id} refused ${value}`); for (const type of ['input', 'change']) input.dispatchEvent(new window.Event(type, {bubbles: true})); } };
  return {doc, window, set, run(values) { set(values); doc.getElementById(button).click(); return this; }, text: id => doc.getElementById(id)?.textContent.replace(/\s+/g, ' ').trim(), close: () => window.close()};
}
const rows = table => [...table.querySelectorAll('tbody tr')].map(row => [...row.cells].map(cell => cell.textContent.trim()));
module.exports = {openCalculator, rows, read};
