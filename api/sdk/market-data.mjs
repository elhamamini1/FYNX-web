// FYNX server SDK · OHLC v2 connector (Node 20+). No third-party dependencies.
// Operation identifiers and parameters checked against https://ohlc.io/specs/ohlc-v2-openapi.json
// Provider plan and usage rules apply. Your OHLC key stays on your server.
// Each tuple holds the resource, method, category, inputs, required fields and example.
const definitions = [
  ["analyst-consensus","GET","Company data",["company_ids","instrument_ids","symbols","symbol_at","from","to","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["analytics/risk","GET","Specialist data",["instrument_ids","symbols","symbol_at","from","to","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["bars","GET","Market prices",["instrument_ids","symbols","symbol_at","from","to","interval","session","adjustment","as_of","order","limit","cursor","format","date"],["interval"],{"symbols":"XNAS:AAPL","limit":5,"interval":"1d"}],
  ["bonds","GET","Funds and indices",["company_ids","instrument_ids","symbols","symbol_at","q","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["bonds/yields","GET","Funds and indices",["instrument_ids","symbols","symbol_at","from","to","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["calendar","GET","Reference data",["limit","cursor","exchanges","date","format"],[],{"limit":5}],
  ["companies","GET","Company data",["company_ids","instrument_ids","symbols","symbol_at","countries","q","effective_date","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["companies/{id}","GET","Company data",["effective_date","as_of","id","format"],["id"],{"id":"01M35H2KDW9VT69S5ZCEGMCPAX"}],
  ["conditions","GET","Reference data",["types","data_types","limit","cursor","format"],[],{"limit":5}],
  ["congressional-trades","GET","Specialist data",["company_ids","instrument_ids","symbols","symbol_at","from","to","chamber","official_ids","type","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["corporate-actions","GET","Company data",["limit","cursor","symbols","instrument_ids","exchanges","symbol_at","as_of","from","to","known_from","known_to","order","types","effective_from","effective_to","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["crypto/assets","GET","Reference data",["instrument_ids","effective_date","as_of","known_from","known_to","order","limit","cursor","format"],[],{"limit":5}],
  ["datasets","GET","Delivery",["as_of","limit","cursor","format"],[],{"limit":5}],
  ["datasets/{dataset}/coverage","GET","Delivery",["dataset","instrument_ids","symbols","symbol_at","countries","series_ids","as_of","limit","cursor","format"],["dataset"],{"symbols":"XNAS:AAPL","limit":5,"dataset":"eod"}],
  ["dividends","GET","Company data",["limit","cursor","symbols","instrument_ids","exchanges","symbol_at","as_of","from","to","known_from","known_to","order","types","effective_from","effective_to","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["earnings","GET","Company events",["company_ids","instrument_ids","symbols","symbol_at","from","to","status","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["economic/events","GET","Economics",["countries","series_ids","from","to","as_of","known_from","known_to","order","limit","cursor","format"],[],{"limit":5}],
  ["economic/observations","GET","Economics",["series_ids","from","to","as_of","known_from","known_to","order","limit","cursor","format"],["series_ids"],{"limit":5,"series_ids":["us.cpi.all_items"]}],
  ["economic/series","GET","Economics",["countries","category","q","as_of","known_from","known_to","order","limit","cursor","format"],[],{"limit":5}],
  ["economic/sovereign-ratings","GET","Economics",["countries","agency","from","to","as_of","known_from","known_to","order","limit","cursor","format"],[],{"limit":5}],
  ["eod","GET","Market prices",["limit","cursor","symbols","instrument_ids","symbol_at","as_of","adjustment","revisions","date","exchanges","types","from","to","order","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["estimates","GET","Company data",["company_ids","instrument_ids","symbols","symbol_at","metric","period","from","to","effective_date","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["exchanges","GET","Reference data",["limit","exchanges","format"],[],{"limit":5}],
  ["exports","POST","Delivery",["resource","parameters","format","compression"],["resource","parameters"],{"resource":"/v2/eod","parameters":{"symbols":"XNAS:AAPL","from":"2026-01-05","to":"2026-01-09"},"format":"csv"}],
  ["exports/{id}","GET","Delivery",["id","download"],["id"],{"id":"00000000-0000-4000-8000-000000000001"}],
  ["exports/{id}/download","GET","Delivery",["id"],["id"],{"id":"00000000-0000-4000-8000-000000000001"}],
  ["filings","GET","Company data",["limit","cursor","symbols","instrument_ids","symbol_at","as_of","from","to","known_from","known_to","order","forms","period_from","period_to","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["filings/{filing_id}/exhibits","GET","Company data",["filing_id","as_of","known_from","known_to","order","limit","cursor","format"],["filing_id"],{"limit":5,"filing_id":"0000320193-24-000123"}],
  ["filings/{filing_id}/sections","GET","Company data",["filing_id","as_of","known_from","known_to","order","limit","cursor","format"],["filing_id"],{"limit":5,"filing_id":"0000320193-24-000123"}],
  ["financials/concepts","GET","Financials",["statement","as_of","known_from","known_to","order","limit","cursor","format"],[],{"limit":5}],
  ["financials/facts","GET","Financials",["limit","cursor","symbols","instrument_ids","symbol_at","as_of","from","to","known_from","known_to","order","concepts","taxonomy","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["financials/metric-definitions","GET","Financials",["as_of","known_from","known_to","order","limit","cursor","format"],[],{"limit":5}],
  ["financials/metrics","GET","Financials",["company_ids","instrument_ids","symbols","symbol_at","metrics","from","to","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["financials/segments","GET","Financials",["company_ids","instrument_ids","symbols","symbol_at","dimension","from","to","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["financials/statements","GET","Financials",["company_ids","instrument_ids","symbols","symbol_at","statement","period","from","to","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["flat-files","GET","Delivery",["market","dataset","from","to","limit","cursor"],[],{"limit":5}],
  ["flat-files/{dataset}/{date}","GET","Delivery",["dataset","date","market","download"],["dataset","date"],{"dataset":"eod","date":"2026-09-25"}],
  ["funds","GET","Funds and indices",["instrument_ids","symbols","symbol_at","fund_type","countries","effective_date","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["funds/returns","GET","Funds and indices",["instrument_ids","symbols","symbol_at","effective_date","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["funds/{instrument_id}/allocations","GET","Funds and indices",["instrument_id","effective_date","dimension","as_of","known_from","known_to","order","limit","cursor","format"],["instrument_id"],{"limit":5,"instrument_id":"01M35ZNRDCZSWM3GGGF5HDGJ80"}],
  ["funds/{instrument_id}/holdings","GET","Funds and indices",["instrument_id","effective_date","as_of","known_from","known_to","order","limit","cursor","format"],["instrument_id"],{"limit":5,"instrument_id":"01M35ZNRDCZSWM3GGGF5HDGJ80"}],
  ["health","GET","Delivery",[],[],{}],
  ["indicators","GET","Analytics",["instrument_ids","symbols","symbol_at","indicator","from","to","interval","period","fast_period","slow_period","signal_period","adjustment","session","as_of","order","limit","cursor","format"],["indicator","interval"],{"symbols":"XNAS:AAPL","limit":5,"period":14,"indicator":"sma","interval":"1d"}],
  ["indicators/definitions","GET","Analytics",["as_of","known_from","known_to","order","limit","cursor","format"],[],{"limit":5}],
  ["indices","GET","Funds and indices",["instrument_ids","symbols","symbol_at","effective_date","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["indices/{instrument_id}/constituents","GET","Funds and indices",["instrument_id","effective_date","as_of","known_from","known_to","order","limit","cursor","format"],["instrument_id"],{"limit":5,"instrument_id":"32JE5160MJ9WHR6YT4Q1B11BBC"}],
  ["insider-transactions","GET","Ownership and trading",["company_ids","instrument_ids","symbols","symbol_at","from","to","side","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["instruments","GET","Reference data",["instrument_ids","symbols","symbol_at","asset_type","status","countries","exchanges","q","identifier_type","identifier","effective_date","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["instruments/{id}","GET","Reference data",["effective_date","as_of","id","format"],["id"],{"id":"01M35H2KE2ZJHXFY5C3E7FPC66"}],
  ["instruments/{instrument_id}/events","GET","Reference data",["instrument_id","from","to","as_of","order","limit","cursor","format"],["instrument_id"],{"limit":5,"instrument_id":"01M35H2KE2ZJHXFY5C3E7FPC66"}],
  ["instruments/{instrument_id}/identifiers","GET","Reference data",["instrument_id","effective_date","as_of","known_from","known_to","order","limit","cursor","format"],["instrument_id"],{"limit":5,"instrument_id":"01M35H2KE2ZJHXFY5C3E7FPC66"}],
  ["instruments/{instrument_id}/symbols","GET","Reference data",["instrument_id","from","to","as_of","known_from","known_to","order","limit","cursor","format"],["instrument_id"],{"limit":5,"instrument_id":"01M35H2KE2ZJHXFY5C3E7FPC66"}],
  ["ipos","GET","Company events",["from","to","exchanges","status","as_of","known_from","known_to","order","limit","cursor","format"],[],{"limit":5}],
  ["market-status","GET","Reference data",["exchanges","limit","cursor","format"],[],{"limit":5}],
  ["movers","GET","Market prices",["direction","limit","exchanges","min_price","min_volume","date","format"],[],{"limit":5}],
  ["news","GET","News and sentiment",["instrument_ids","symbols","symbol_at","from","to","q","topics","languages","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["news/sentiment","GET","News and sentiment",["instrument_ids","symbols","symbol_at","from","to","interval","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["news/{id}","GET","News and sentiment",["as_of","id","format"],["id"],{"id":"record_511343eefdd551d912e9c754070d1e1f4da00d278c69c21621de40094e8e8dc6"}],
  ["options/bars","GET","Options",["contract_ids","from","to","as_of","known_from","known_to","order","limit","cursor","format"],["contract_ids"],{"limit":5,"contract_ids":["inst_example_option"]}],
  ["options/contracts","GET","Options",["underlying_ids","contract_ids","type","expiration_from","expiration_to","strike_min","strike_max","status","effective_date","as_of","known_from","known_to","order","limit","cursor","format"],[],{"limit":5}],
  ["options/contracts/{id}","GET","Options",["effective_date","as_of","id","format"],["id"],{"id":"record_example_1"}],
  ["options/quotes","GET","Options",["contract_ids","underlying_ids","expiration","as_of","known_from","known_to","order","limit","cursor","format"],[],{"limit":5,"contract_ids":"YOUR_CONTRACT_ID"}],
  ["ownership","GET","Ownership and trading",["instrument_ids","symbols","symbol_at","holder_ids","holder_type","effective_date","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["peers","GET","Company data",["instrument_ids","symbols","symbol_at","effective_date","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["quotes","GET","Market prices",["limit","cursor","symbols","instrument_ids","symbol_at","as_of","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["ratings/esg","GET","Specialist data",["instrument_ids","symbols","symbol_at","from","to","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["sanctions","GET","Specialist data",["q","countries","entity_type","status","effective_date","as_of","known_from","known_to","order","limit","cursor","format"],[],{"limit":5}],
  ["screener","POST","Analytics",["filters","currency","as_of","sort","limit","cursor"],["filters"],{"filters":[{"field":"volume","operator":"gte","value":"1000000"}],"limit":5}],
  ["share-statistics","GET","Ownership and trading",["instrument_ids","symbols","symbol_at","from","to","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["short-interest","GET","Ownership and trading",["instrument_ids","symbols","symbol_at","from","to","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["short-volume","GET","Ownership and trading",["instrument_ids","symbols","symbol_at","from","to","as_of","known_from","known_to","order","limit","cursor","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["snapshot","GET","Market prices",["symbols","instrument_ids","symbol_at","as_of","format"],[],{"symbols":"XNAS:AAPL"}],
  ["splits","GET","Company data",["limit","cursor","symbols","instrument_ids","exchanges","symbol_at","as_of","from","to","known_from","known_to","order","format"],[],{"symbols":"XNAS:AAPL","limit":5}],
  ["ticker-types","GET","Reference data",["limit","cursor","format"],[],{"limit":5}],
  ["tickers","GET","Reference data",["q","types","asset_types","exchanges","countries","active","date","cik","figi","order","limit","cursor","format"],[],{"limit":5}],
  ["trades","GET","Market prices",["instrument_ids","symbols","symbol_at","from","to","as_of","known_from","known_to","order","limit","cursor","format"],["from","to"],{"symbols":"XNAS:AAPL","limit":5,"from":"2026-09-18","to":"2026-09-18"}],
  ["usage","GET","Delivery",[],[],{}]
];

export const catalog = Object.freeze(definitions.map(([path,method,category,fields,required,example]) =>
  Object.freeze({path,method,category,fields:Object.freeze(fields),required:Object.freeze(required),example})));

export function buildMarketRequest(resource, values={}) {
  const spec = catalog.find(item => item.path === resource);
  if (!spec) throw new TypeError('Unknown market data resource.');
  if (!values || Array.isArray(values) || typeof values !== 'object') throw new TypeError('Provide a parameter object.');
  for (const key of Object.keys(values)) {
    if (!spec.fields.includes(key)) throw new TypeError('Unsupported parameter: ' + key);
  }
  for (const key of spec.required) {
    if (!Object.hasOwn(values,key) || values[key]==null || !String(values[key]).trim()) throw new TypeError('Missing parameter: ' + key);
  }
  const query = {...values};
  const path = resource.replace(/\{(\w+)\}/g, (_,name) => {
    const value = query[name];
    if (typeof value!=='string' || !/^[a-zA-Z0-9_-][\w.:-]{0,255}$/.test(value)) throw new TypeError('Invalid identifier: '+name);
    delete query[name];
    return encodeURIComponent(value);
  });
  const url = new URL('/v2/'+path,'https://api.ohlc.io');
  const options = {method:spec.method,redirect:'manual',headers:{accept:'*/*'}};
  if (spec.method==='GET') {
    for (const [key,value] of Object.entries(query)) {
      if (value != null) url.searchParams.set(key,Array.isArray(value)?value.join(','):String(value));
    }
  } else {
    options.headers['content-type']='application/json';
    options.body=JSON.stringify(values);
  }
  return {url:url.href,options};
}

function requireProviderKey(apiKey){
  if (typeof window !== 'undefined') throw new Error('Use marketData on your server only.');
  if (!apiKey || typeof apiKey!=='string' || /\s/.test(apiKey) || /^fynx_/i.test(apiKey)) throw new Error('Set your OHLC_API_KEY separately from the FYNX gateway key.');
}

export async function marketData(resource, values, {apiKey=globalThis.process?.env?.OHLC_API_KEY, signal=AbortSignal.timeout(60000)}={}) {
  requireProviderKey(apiKey);
  const {url,options} = buildMarketRequest(resource,values);
  options.headers.authorization='Bearer '+apiKey;
  let response=await fetch(url,{...options,signal});
  // A signed flat-file download must never receive the OHLC bearer token.
  if (response.status===302 && resource==='flat-files/{dataset}/{date}' && response.headers.has('location')) {
    const target=new URL(response.headers.get('location'),url);
    if(target.protocol!=='https:'||target.username||target.password)throw Error('Invalid download location.');
    response=await fetch(target,{signal,redirect:'error'});
  }
  if(!response.ok) {
    const error=Error('OHLC request failed ('+response.status+'). Check your parameters, provider plan and credits.');
    error.status=response.status;
    error.retryAfter=response.headers.get('retry-after');
    error.response=response;
    throw error;
  }
  return response;
}

// Delayed snapshots. Node 22+ provides a native WebSocket client. Consumers
// decide whether to reconnect and how to handle provider errors or plan limits.
export function streamQuotes(symbols, onFrame, {apiKey=globalThis.process?.env?.OHLC_API_KEY}={}) {
  requireProviderKey(apiKey);
  if (!Array.isArray(symbols) || !symbols.length || symbols.length>100 ||
      symbols.some(s=>typeof s!=='string'||!s.trim()) || typeof onFrame!=='function') {
    throw new TypeError('Provide 1–100 symbols and a frame handler.');
  }
  const requested=[...new Set(symbols)];
  const socket=new WebSocket('wss://api.ohlc.io/v1/stream');
  const send=frame=>socket.send(JSON.stringify(frame));
  let timer;
  socket.addEventListener('open',()=>send({type:'authenticate',key:apiKey}),{once:true});
  socket.addEventListener('message',event=>{
    let frame;
    try{frame=JSON.parse(event.data);}
    catch{socket.close(4000,'Malformed frame');return;}
    if(frame?.type==='authenticated' && !timer){
      send({type:'subscribe',symbols:requested});
      timer=setInterval(()=>{if(socket.readyState===1)send({type:'ping'});},60000);
    }
    onFrame(frame);
  });
  socket.addEventListener('close',()=>clearInterval(timer),{once:true});
  return socket;
}
