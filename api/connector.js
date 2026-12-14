(() => {
  const names={'eod':'Daily prices (OHLCV)','bars':'Intraday & cross-asset bars','quotes':'Delayed quotes','financials/statements':'Financial statements','snapshot':'Market snapshot','movers':'Market movers','calendar':'Exchange calendar','crypto/assets':'Crypto assets','analytics/risk':'Risk analytics','ratings/esg':'ESG ratings'};
  function label(path){
    const title=path.replace(/\/\{[^}]+\}\//g,'/').replace(/\/\{[^}]+\}/g,' by ID').replaceAll('-',' ').replaceAll('/',' · ');
    return names[path]||title[0].toUpperCase()+title.slice(1);
  }
  const mount=async root=>{
    let sdk;
    try{sdk=await import('/api/sdk/market-data.mjs?v=20261213-platform-2');}
    catch{root.textContent='The catalog did not load. Reload this page or check your connection.';return;}
    if(!root.isConnected)return;
    root.innerHTML='<div class="data-picker"><label>Dataset group<select id="group"></select></label><label>Operation<select id="operation"></select></label></div>'+
      '<div class="data-builder"><div><label>Parameters · JSON<textarea id="params" spellcheck="false"></textarea></label><p id="param-guide"></p><details><summary>All parameters</summary><p id="fields"></p></details></div>'+
      '<div class="data-snippet"><div><span>Node.js · Server only</span><button type="button" id="copy-request">Copy</button></div><pre tabindex="0"><code></code></pre><p id="data-status" role="status"></p></div></div>';
    const get=s=>root.querySelector(s);
    const group=get('#group'),operation=get('#operation'),params=get('#params'),code=get('code'),copy=get('#copy-request'),status=get('#data-status');
    root.insertAdjacentHTML('beforeend',
      '<details class="stream-guide"><summary>Stream quote snapshots with Node.js 22+</summary><p>Streaming requires an eligible provider plan. Exchange quotes are delayed at least 15 minutes. Currency and crypto snapshots may also be stale. Set OHLC_API_KEY on your server.</p><pre></pre><a href="https://ohlc.io/docs/streaming" target="_blank" rel="noopener">Stream limits ↗</a></details>');
    get('.stream-guide pre').textContent="import { streamQuotes } from './market-data.mjs';\nconst socket = streamQuotes(['XNAS:AAPL'], frame => console.log(frame));\nsocket.addEventListener('error', () => console.error('Stream unavailable'));\nprocess.once('SIGINT', () => socket.close());";
    const {catalog,buildMarketRequest}=sdk;
    const add=(select,value,text)=>{const opt=document.createElement('option');opt.value=value;opt.textContent=text;select.add(opt);};
    add(group,'','All groups · '+catalog.length+' operations');
    for(const name of [...new Set(catalog.map(o=>o.category))].sort())add(group,name,name);
    function render(){
      status.textContent='';
      try{
        const values=JSON.parse(params.value);
        const {options}=buildMarketRequest(operation.value,values);
        const download=operation.value.endsWith('/download')||values.download||values.format==='csv';
        code.textContent="import { marketData } from './market-data.mjs';\n\nconst response = await marketData("+JSON.stringify(operation.value)+", "+JSON.stringify(values,null,2)+");\n"+
        (download?"const { writeFile } = await import('node:fs/promises');\nawait writeFile('market-export', response.body, { flag: 'wx' });":"console.log(await response.json());");
        copy.disabled=false;
        status.textContent=options.method==='POST'?'This request uses provider credits when run on your server.':'Set OHLC_API_KEY on your server. Never paste a key here.';
      }catch(e){copy.disabled=true;code.textContent='';status.textContent=e instanceof SyntaxError?'Enter valid JSON to generate the request.':e.message;}
    }
    function select(){
      const item=catalog.find(o=>o.path===operation.value);
      params.value=JSON.stringify(item.example,null,2);
      get('#param-guide').textContent=item.method+' /v2/'+item.path+(item.path.includes('{')||item.path.startsWith('options/')?' · Replace example identifiers with your own.':'');
      get('#fields').textContent=item.fields.map(k=>k+(item.required.includes(k)?' (required)':'')).join(', ')||'No parameters.';
      render();
    }
    function filter(){
      operation.replaceChildren();
      for(const item of catalog.filter(o=>!group.value||o.category===group.value))add(operation,item.path,label(item.path));
      if(!group.value)operation.value='eod';
      select();
    }
    copy.onclick=async()=>{try{await navigator.clipboard.writeText(code.textContent);status.textContent='Server example copied.';}catch{const range=document.createRange();range.selectNodeContents(code);window.getSelection().removeAllRanges();window.getSelection().addRange(range);status.textContent='Copy the selected code manually.';}};
    params.oninput=render;
    group.onchange=filter;
    operation.onchange=select;
    filter();
  };
  const root=document.getElementById('datasets');
  if(root){
    const details=root.closest('details');
    if(details&&!details.open)details.addEventListener('toggle',()=>mount(root),{once:true});
    else mount(root);
  }
})();
