'use strict';
// The full Terminal is a classic-script closure. Select individual UI declarations
// at package time. Never publish its startup, data loaders, router or account code.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {parse} = require('acorn');
const {JSDOM} = require('jsdom');
const {plusShell} = require('./protect-membership.cjs');

function declarations(source, names) {
  const tree = parse(source, {ecmaVersion:'latest'});
  const expression = tree.body[0].expression;
  const body = expression.type === 'CallExpression' ? expression.callee.body : expression.right.body;
  const wanted = new Set(names.split(/\s+/));
  const result = [];
  for (const node of body.body) {
    if (node.type === 'FunctionDeclaration' && wanted.delete(node.id.name))
      result.push(source.slice(node.start,node.end));
    if (node.type === 'VariableDeclaration') for (const d of node.declarations) {
      if (wanted.delete(d.id.name)) result.push('const '+source.slice(d.start,d.end)+';');
    }
  }
  if (wanted.size) throw Error('Missing Terminal view declarations: '+[...wanted].join(', '));
  const view = result.join('\n');
  if (/\b(?:fetch|XMLHttpRequest|localStorage|sessionStorage|indexedDB|FynxMembership|WebSocket|getJSON|import)\b/.test(view))
    throw Error('Only presentation code can be packaged for the demo');
  return view;
}

// Each destination uses a pre-rendered screenshot. Keep the URLs in the
// hashed view so replacing a capture also updates its cache key.
function previewUrls(out) {
  const dir = 'assets/img/previews/terminal-demo';
  const urls = {}, seen = new Map();
  for (const file of fs.readdirSync(path.join(out,dir)).sort()) {
    if (!/^[a-z0-9-]+\.jpg$/.test(file)) continue;
    const bytes = fs.readFileSync(path.join(out,dir,file));
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0,16);
    if (seen.has(hash)) throw Error('Duplicate Terminal previews: '+file+' and '+seen.get(hash));
    seen.set(hash,file);
    urls[path.basename(file,'.jpg')] = '/'+dir+'/'+file+'?v='+hash;
  }
  return urls;
}

module.exports = function buildDemo(out) {
  const read = name => fs.readFileSync(path.join(out,name),'utf8');
  const terminal = name => read('assets/js/terminal/'+name+'.js');
  const html = read('terminal.html');
  const shell = html.slice(html.indexOf('<a class="fx-skip"'),html.indexOf('<noscript>'));
  const fragment = JSDOM.fragment(shell);
  const markup = plusShell(shell) + ['fx-inspect','fx-finder','fx-picker'].map(id=>fragment.getElementById(id).outerHTML).join('')
    + '<div id="fx-editbar" hidden></div>';
  if (/<script|data-full|data-markets|id="fx-page"/.test(markup)) throw Error('Unexpected demo shell');
  const shared = declarations(terminal('app'), [
    '$ finite el btn signed tone clockFormat dayFormat hhmm day numberFormats fmt SVG svg link safeHref rowButton setText panel scratch empty',
    'tabs tabRows revealTabs kv inspect EDGE FX_TO_EDGE EDGE_TO_FX SESSIONS zoneState sessionState renderClocks',
    'PANELS LINK_LABEL TABBED slotId gridAreas buildGrid renderModeBar KEYS renderKeys renderStrip renderNews',
    'headlineRow renderTop renderHeat heatColor renderPerf WINDOW_DAYS barTime baseIndex periodReturn',
    'ecoKey ecoRow ecoEvents calendarView renderEco renderCorr renderRange renderSess sessionRows'
  ].join(' '));
  const navigation = declarations(read('assets/js/markets-desk.js'),'desks tools');
  const client = fs.readFileSync(path.join(__dirname,'terminal-demo-client.js'),'utf8');
  const marker = '// Insert shared Terminal declarations here.';
  if (!client.includes(marker)) throw Error('Missing demo entry point');
  const bundle = [
    '"use strict";',
    'document.body.insertAdjacentHTML("beforeend",'+JSON.stringify(markup)+');',
    terminal('market-panels'), terminal('fullscreen'), terminal('topbar'),
    'if (!/\\biPhone\\b/i.test(navigator.userAgent)) {',terminal('phone'),'}',
    client.replace(marker,()=>shared+'\n'+navigation+'\nconst captureUrls = '+JSON.stringify(previewUrls(out))+';')
  ].join('\n');
  parse(bundle,{ecmaVersion:'latest'});
  const file = 'assets/js/terminal-demo-view-'+createHash('sha256').update(bundle).digest('hex').slice(0,16)+'.js';
  fs.writeFileSync(path.join(out,file),bundle);
  return '/'+file;
};
