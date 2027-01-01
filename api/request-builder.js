// Runs the published examples in the browser with the server's own calculation code (live-engine.js).
// Never accepts or submits a credential, and makes no API request.
(() => {
  'use strict';
  const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
  const FynxSnippets = window.FynxSnippets = {
    json: (url, body) => JSON.stringify(body, null, 2),
    curl: (url, body) => [
      'curl --fail-with-body -X POST ' + quote(url),
      '  -H "Authorization: Bearer $FYNX_API_KEY"',
      "  -H 'Content-Type: application/json'",
      '  --data ' + quote(JSON.stringify(body, null, 2))
    ].join(' ' + String.fromCharCode(92, 10)),
    python: (url, body) => [
      'import json, os, requests', '',
      'response = requests.post(',
      '    ' + JSON.stringify(url) + ',',
      '    headers={"Authorization": "Bearer " + os.environ["FYNX_API_KEY"]},',
      '    json=json.loads(' + JSON.stringify(JSON.stringify(body)) + '),',
      '    timeout=30,',
      ')', 'response.raise_for_status()', 'print(response.json())'
    ].join('\n'),
    js: (url, body) => [
      'const response = await fetch(' + JSON.stringify(url) + ', {',
      "  method: 'POST',", '  headers: {',
      "    Authorization: 'Bearer ' + process.env.FYNX_API_KEY,",
      "    'Content-Type': 'application/json'", '  },',
      '  body: JSON.stringify(' + JSON.stringify(body, null, 2).replaceAll('\n', '\n  ') + ')',
      '});', 'if (!response.ok) throw new Error(String(response.status));',
      'console.log(await response.json());'
    ].join('\n')
  };

  const section = document.getElementById('request-builder');
  if (!section) return;
  const get = id => document.getElementById(id);
  const picker = get('operation'), input = get('operation-input'), problem = get('operation-error');
  const runButton = get('run-operation'), feedback = get('request-feedback'), code = get('operation-code');
  const tabs = section.querySelectorAll('[data-code]');
  const note = get('request-note');
  const groupOf = route => route.split('/')[0];
  const canRun = route => !!window.FynxLive?.routes.includes(route);
  let view = 'response', current, response = null, timer;

  function render() {
    clearTimeout(timer);
    feedback.textContent = '';
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.code === view));
    if (view !== 'response') { code.textContent = FynxSnippets[view](current.url, current.body); return; }
    if (response) code.textContent = JSON.stringify(response, null, 2);
    else if (!canRun(current.route)) code.textContent = 'This route reads a live source, so it needs a key.\nOpen it in your workspace to run it, or copy the request from the tabs above.';
    else code.textContent = 'Select Run request to see the response.';
  }
  function show(next) { view = next; render(); }
  // Returns true when the editor holds a JSON object. Invalid text keeps the last valid snippets.
  function readBody() {
    let error = '';
    try {
      const value = JSON.parse(input.value);
      if (!value || typeof value !== 'object' || Array.isArray(value)) error = 'The request body must be a JSON object.';
      else current.body = value;
    } catch (e) { error = 'This is not valid JSON yet. ' + e.message; }
    problem.hidden = !error;
    problem.textContent = error;
    input.setAttribute('aria-invalid', String(!!error));
    runButton.disabled = !!error || !canRun(current.route);
    return !error;
  }
  function run(announce) {
    if (!readBody() || !canRun(current.route)) return;
    const started = performance.now();
    response = window.FynxLive.run(current.route, current.body);
    const took = Math.max(1, Math.round(performance.now() - started));
    show('response');
    code.parentElement.scrollTop = 0;
    if (announce) feedback.textContent = response.status + (response.status === 200 ? ' OK' : ' error') + ', calculated in ' + took + ' ms';
  }

  async function setup() {
    const res = await fetch('/api/openapi.json', {signal: AbortSignal.timeout(12000)});
    if (!res.ok) throw Error('OpenAPI unavailable');
    const spec = await res.json();
    const entries = new Map(), groups = new Map();
    for (const [path, ops] of Object.entries(spec.paths)) {
      const op = ops.post, content = op?.requestBody?.content?.['application/json'];
      // The rule-set/account lifecycle has its own workspace and requires multiple steps.
      if (!content?.example || !/^\/v1\/[a-z-]+\/[a-z-]+$/.test(path) || path.startsWith('/v1/propfirm/')) continue;
      const route = path.slice(4), group = op.tags[0];
      if (!groups.has(group)) {
        const el = document.createElement('optgroup');
        el.label = group; groups.set(group, el); picker.append(el);
      }
      groups.get(group).append(new Option('POST ' + path, route));
      entries.set(route, {op, route, example: content.example, required: content.schema.required || [], url: spec.servers[0].url + path});
    }
    if (!entries.size) throw Error('Empty specification');
    const requested = new URLSearchParams(location.search).get('endpoint');
    if (entries.has(requested)) picker.value = requested;
    const live = [...entries.keys()].filter(canRun).length;
    const info = live
      ? 'Edit the body and run it here, no key needed. ' + live + ' of ' + entries.size + ' examples calculate in your browser. The rest read live sources and need a key.'
      : entries.size + ' request examples from the published OpenAPI document. Use a test key in your workspace to run them.';
    note.textContent = requested && !entries.has(requested) ? 'That route has no standalone example. Select another endpoint below.' : info;
    function choose(update) {
      const entry = entries.get(picker.value), {route, op} = entry, group = groupOf(route);
      current = {...entry, body: entry.example};
      response = null;
      const preview = /preview until/i.test(op.description);
      const dataset = window.FynxCoverage?.find(d => d.routes.includes(route));
      get('operation-name').textContent = op.summary;
      get('operation-scope').textContent = op['x-fynx-scope'];
      get('operation-fields').textContent = entry.required.join(', ') || 'No required fields';
      get('operation-state').textContent = preview ? 'Preview. Check access in your workspace first.' : '';
      get('open-operation').textContent = preview ? 'Check workspace access' : 'Use my key';
      get('open-operation').href = '/api/workspace?endpoint=' + encodeURIComponent(route) + '#playground';
      get('operation-docs').href = '/api/docs#' + (preview ? 'reference' : (['plan', 'simulation', 'journal'].includes(group) ? 'trader' : group) + '-reference');
      get('operation-data').hidden = !dataset;
      if (dataset) get('operation-data').href = 'https://data.fynxfinanceworld.com/catalog?q=' + encodeURIComponent(dataset.name);
      get('operation-team').href = '/enterprise/?operation=' + encodeURIComponent(route) + (dataset ? '&datasets=' + encodeURIComponent(dataset.id) : '') + '#capacity';
      if (update) {
        const url = new URL(location.href); url.searchParams.set('endpoint', route); url.hash = 'request-builder';
        history.replaceState(null, '', url); note.textContent = info;
      }
      input.value = JSON.stringify(entry.example, null, 2);
      readBody();
      // Show an answer straight away. Simulations wait for the button because they take longer.
      if (view === 'response' && canRun(route) && group !== 'simulation') run(false);
      else render();
    }
    picker.addEventListener('change', () => choose(true));
    input.addEventListener('input', () => { response = null; if (readBody()) render(); });
    input.addEventListener('keydown', event => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); run(true); } });
    runButton.addEventListener('click', () => run(true));
    get('reset-operation').addEventListener('click', () => choose(false));
    for (const tab of tabs) tab.addEventListener('click', () => show(tab.dataset.code));
    get('copy-operation').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(code.textContent); feedback.textContent = 'Copied'; }
      catch {
        const range = document.createRange(); range.selectNodeContents(code);
        const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
        feedback.textContent = 'Text selected. Use Copy.';
      }
      clearTimeout(timer); timer = setTimeout(() => { feedback.textContent = ''; }, 3000);
    });
    choose(false);
    section.querySelector('.request-layout').hidden = false;
    section.querySelector('.request-fallback').hidden = true;
    if (location.hash === '#request-builder') section.scrollIntoView({block: 'start', behavior: 'instant'});
  }
  setup().catch(() => { note.textContent = 'The request examples could not load. Open the API documentation or reload to retry.'; });
})();
