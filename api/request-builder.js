// Only static examples from the published spec. Never accept or submit a credential.
(() => {
  'use strict';
  const section = document.getElementById('request-builder');
  if (!section) return;
  const get = id => document.getElementById(id);
  const picker = get('operation');
  const feedback = get('request-feedback');
  const code = get('operation-code');
  const tabs = section.querySelectorAll('[data-code]');
  const note = get('request-note');
  const groupOf = route => route.split('/')[0];
  let language = 'curl', current, timer;
  const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
  function renderCode() {
    clearTimeout(timer);
    feedback.textContent = '';
    const {url,body} = current;
    const json = JSON.stringify(body,null,2);
    const compact = JSON.stringify(body);
    const snippets = {
      json,
      curl: [
        'curl --fail-with-body -X POST '+quote(url),
        '  -H "Authorization: Bearer $FYNX_API_KEY"',
        "  -H 'Content-Type: application/json'",
        '  --data '+quote(compact)
      ].join(' '+String.fromCharCode(92,10)),
      python: [
        'import json, os, requests','',
        'response = requests.post(',
        '    '+JSON.stringify(url)+',',
        '    headers={"Authorization": "Bearer " + os.environ["FYNX_API_KEY"]},',
        '    json=json.loads('+JSON.stringify(compact)+'),',
        '    timeout=30,',
        ')','response.raise_for_status()','print(response.json())'
      ].join('\n'),
      js: [
        'const response = await fetch('+JSON.stringify(url)+', {',
        "  method: 'POST',", '  headers: {',
        "    Authorization: 'Bearer ' + process.env.FYNX_API_KEY,",
        "    'Content-Type': 'application/json'",'  },',
        '  body: JSON.stringify('+json.replaceAll('\n','\n  ')+')',
        '});','if (!response.ok) throw new Error(String(response.status));',
        'console.log(await response.json());'
      ].join('\n')
    };
    code.textContent = snippets[language];
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.code===language));
  }
  async function setup() {
    const res = await fetch('/api/openapi.json',{signal:AbortSignal.timeout(12000)});
    if (!res.ok) throw Error('OpenAPI unavailable');
    const spec = await res.json();
    const entries = new Map(), groups = new Map();
    for (const [path,ops] of Object.entries(spec.paths)) {
      const op = ops.post, content = op?.requestBody?.content?.['application/json'];
      // The rule-set/account lifecycle has its own workspace and requires multiple steps.
      if (!content?.example || !/^\/v1\/[a-z-]+\/[a-z-]+$/.test(path) || path.startsWith('/v1/propfirm/')) continue;
      const route = path.slice(4), group = op.tags[0];
      if (!groups.has(group)) {
        const el = document.createElement('optgroup');
        el.label = group; groups.set(group,el); picker.append(el);
      }
      groups.get(group).append(new Option('POST '+path,route));
      entries.set(route,{op,body:content.example,required:content.schema.required || [],url:spec.servers[0].url+path});
    }
    if (!entries.size) throw Error('Empty specification');
    const requested = new URLSearchParams(location.search).get('endpoint');
    if (entries.has(requested)) picker.value=requested;
    const info = entries.size+' POST examples from OpenAPI. No request runs here. Use a test key in the playground when the selected route is enabled.';
    note.textContent = requested && !entries.has(requested) ? 'That route has no standalone example. Select another endpoint below.' : info;
    function choose(update) {
      const route=picker.value, group=groupOf(route);
      current=entries.get(route);
      const preview=/preview until/i.test(current.op.description);
      const dataset=window.FynxCoverage?.find(d=>d.routes.includes(route));
      get('operation-name').textContent=current.op.summary;
      get('operation-scope').textContent=current.op['x-fynx-scope'];
      get('operation-fields').textContent=current.required.join(', ') || 'No required fields';
      get('operation-state').textContent=preview ? 'Preview · Check access in your workspace first.' : 'Availability depends on your workspace and key scope.';
      get('open-operation').textContent=preview?'Check workspace access →':'Open in playground →';
      get('open-operation').href='/api/workspace?endpoint='+encodeURIComponent(route)+'#playground';
      get('operation-docs').href='/api/docs#'+(preview?'reference':(['plan','simulation','journal'].includes(group)?'trader':group)+'-reference');
      get('operation-data').hidden=!dataset;
      if (dataset) get('operation-data').href='https://data.fynxfinanceworld.com/catalog?q='+encodeURIComponent(dataset.name);
      get('operation-team').href='/enterprise/?operation='+encodeURIComponent(route)+(dataset?'&datasets='+encodeURIComponent(dataset.id):'')+'#capacity';
      if(update){
        const url=new URL(location.href);url.searchParams.set('endpoint',route);url.hash='request-builder';
        history.replaceState(null,'',url);note.textContent=info;
      }
      renderCode();
    }
    picker.addEventListener('change',()=>choose(true));
    for (const tab of tabs) tab.addEventListener('click',()=>{language=tab.dataset.code;renderCode();});
    get('copy-operation').addEventListener('click',async()=>{
      try {await navigator.clipboard.writeText(code.textContent);feedback.textContent='Copied';}
      catch {
        const range=document.createRange();range.selectNodeContents(code);
        const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
        feedback.textContent='Example selected. Use Copy.';
      }
      clearTimeout(timer);timer=setTimeout(()=>{feedback.textContent='';},3000);
    });
    choose(false);
    section.querySelector('.request-layout').hidden=false;
    section.querySelector('.request-fallback').hidden=true;
    if(location.hash==='#request-builder') section.scrollIntoView({block:'start',behavior:'instant'});
  }
  setup().catch(()=>{note.textContent='The request examples could not load. Open the API documentation or reload to retry.';});
})();
