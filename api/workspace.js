// Clickjacking guard: GitHub Pages cannot send frame-ancestors, so refuse to render API key controls inside a frame.
if(window.top!==window.self){document.documentElement.style.display='none';try{window.top.location.replace(window.location.href);}catch(e){}throw new Error('FYNX workspace cannot run inside a frame.');}
import {emailProblem,passwordProblem,lockedSeconds,clearFailedSignIns,noteFailedSignIn,sendVerification} from '/assets/js/account-security.js?v=20261206-clean-urls-1';
import {withMfa} from '/assets/js/mfa.js?v=20261206-clean-urls-1';
import {app,auth,authPersistenceReady,prepareSignIn} from '/auth/firebase.js?v=20261206-clean-urls-1';
import {onAuthStateChanged,GoogleAuthProvider,OAuthProvider,signInWithPopup,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,updateProfile,signOut,reload} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-functions.js';
const $=s=>document.querySelector(s),escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Firebase loaded: from here on, slow or failed steps are explained by this module, not by the boot fallback.
window.__fynxWorkspaceReady=true;
const funcs=getFunctions(app,'us-central1');let state=null,env='test',busy=false,loadVersion=0,selectedRecord=null;
const endpoint='https://us-central1-fynx-c7a28.cloudfunctions.net/developerGateway';
const call=async(action,data={})=>{const uid=auth.currentUser?.uid;const r=(await httpsCallable(funcs,'developerWorkspace',{timeout:60000})({action,environment:env,...data})).data;if(uid!==auth.currentUser?.uid)throw Error('Account changed.');if(action==='run'&&r.status>=400&&data.route?.startsWith('/v1/propfirm/'))throw new Error(r.error?.message||'Event rejected.');return r;};
const bill=async(action,extra={})=>{
 const uid=auth.currentUser?.uid;
 const response=await httpsCallable(funcs,'developerBilling',{timeout:60000})({action,...extra});
 if(!uid||uid!==auth.currentUser?.uid)throw Error('Account changed.');
 return response.data;
};
// Plan catalog shown in Billing. Must match backend/developer-plans.cjs (checked by scripts/test-openapi.cjs).
const PLANS=[['free','Free',0,1000,10,null],['developer','Developer',19,25000,20,0.5],['business','Business',99,250000,50,0.3]];
function navigateBilling(value){const url=new URL(value);if(url.username||url.password||url.port||url.protocol!=='https:'||!['checkout.stripe.com','billing.stripe.com'].includes(url.hostname))throw Error('Invalid billing destination.');location.assign(url.href);}
function notice(text,bad=false){$('#notice').textContent=text;$('#notice').className=bad?'error':'';}
async function task(fn){
 if(busy)return;
 busy=true;
 const controls=[...document.querySelectorAll('#workspace button:enabled,#environment,#signout,#mobile-page')];
 controls.forEach(b=>b.disabled=true);
 try{await fn();}catch(e){notice(authMessages[e.code]||(e instanceof SyntaxError?'Check the JSON input. The request was not sent.':e.message)||'Request failed. Please retry.',true);}
 finally{busy=false;controls.forEach(b=>b.disabled=false);}
}
const date=v=>v?new Date(v).toLocaleString():'—';
const json=v=>'<pre tabindex="0">'+escape(JSON.stringify(v,null,2))+'</pre>';
const table=(cols,rows)=>'<div class="table-wrap" tabindex="0"><table><thead><tr>'+cols.map(c=>'<th>'+escape(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const empty=s=>'<p class="empty">'+escape(s)+'</p>';
const field=(name,label,value='',type='text')=>`<label>${escape(label)}<input name="${name}" type="${type}" value="${escape(value)}" required></label>`;
const select=(name,label,opts)=>`<label>${label}<select name="${name}">${opts.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></label>`;
const formData=f=>Object.fromEntries(new FormData(f));
// API key scopes. Must match backend/developer-access.cjs (checked by scripts/test-openapi.cjs).
const SCOPES=[['risk:calculate','Risk calculations'],['indicators:calculate','Indicators & screening'],['markets:read','Market hours & public records'],['portfolio:calculate','Portfolio analytics'],['finance:calculate','Finance tools'],['options:calculate','Options pricing & greeks'],['journal:calculate','Trade journal analytics'],['simulation:calculate','Strategy Lab simulations'],['plan:calculate','Pre-trade check'],['propfirm:read','Prop firm: read accounts'],['propfirm:write','Prop firm: create & update']];
const scopeLabel=k=>Array.isArray(k.scopes)?(k.scopes.length===SCOPES.length?'All products':k.scopes.map(s=>escape(s)).join('<br>')):'All products (legacy key)';
// Older backend releases do not advertise capabilities. Keep their six products
// usable and reveal preview products only after the server confirms activation.
const PREVIEW={'finance:calculate':'Finance Tools','options:calculate':'Options','journal:calculate':'Trade Journal Analytics','simulation:calculate':'Strategy Lab','plan:calculate':'Pre-Trade Check'};
const LEGACY_SCOPES=SCOPES.filter(([scope])=>!PREVIEW[scope]).map(([scope])=>scope);
const GROUP_SCOPE={risk:'risk:calculate',indicators:'indicators:calculate',markets:'markets:read',portfolio:'portfolio:calculate',finance:'finance:calculate',options:'options:calculate',journal:'journal:calculate',simulation:'simulation:calculate',plan:'plan:calculate'};
function availableScopes(){const supported=Array.isArray(state?.supported_scopes)?state.supported_scopes:LEGACY_SCOPES;return SCOPES.filter(([scope])=>supported.includes(scope));}
function scopeAvailable(scope){return availableScopes().some(([s])=>s===scope);}
const recordTypes={fx:'ECB reference rates',companies:'Company search',filings:'SEC filings',financials:'Annual financials',revenue:'Quarterly revenue'};
function presetAvailable(route){
 const [product,name]=route.split('/');
 if(product==='markets'){
  if(name==='treasury'&&!state.treasury)return false;
  if(Object.hasOwn(recordTypes,name)&&!state.referenceRoutes?.includes(name))return false;
 }
 const scope=GROUP_SCOPE[product];
 return !scope||scopeAvailable(scope);
}
function pendingProducts(){return Object.entries(PREVIEW).filter(([scope])=>!scopeAvailable(scope)).map(([,name])=>name);}
function chosenScopes(form){const supported=new Set(availableScopes().map(([scope])=>scope));const picked=[...form.querySelectorAll('input[name=scope]:checked')].map(i=>i.value).filter(scope=>supported.has(scope));return picked.length===SCOPES.length?undefined:picked;}
const presets={
 'risk/position-size':{instrument_type:'forex',symbol:'EURUSD',account_currency:'USD',contract_size:'100000',quote_to_account_rate:'1',lot_step:'0.01',minimum_lot:'0.01',account_balance:'10000',risk_percent:'1',entry_price:'1.0850',stop_loss_price:'1.0820',direction:'long'},
 'risk/risk-reward':{entry_price:'1.0850',stop_loss_price:'1.0820',take_profit_price:'1.0940',direction:'long',estimated_win_rate:'0.40'},
 'risk/pip-value':{instrument_type:'forex',symbol:'EURUSD',account_currency:'USD',contract_size:'100000',quote_to_account_rate:'1',pip_size:'0.0001',lot_size:'1'},
 'risk/margin':{instrument_type:'forex',symbol:'EURUSD',account_currency:'USD',contract_size:'100000',quote_to_account_rate:'1',lot_size:'1',entry_price:'1.0850',leverage:'30'},
 'risk/break-even':{instrument_type:'forex',symbol:'EURUSD',account_currency:'USD',contract_size:'100000',quote_to_account_rate:'1',pip_size:'0.0001',entry_price:'1.0850',direction:'long',entry_basis:'spread_excluded',spread_pips:'1.2',round_trip_commission_per_lot:'7'},
 'risk/atr-stop':{entry_price:'1.0850',atr_value:'0.0045',multiplier:'2',direction:'long'},
 'indicators/sma':{values:[1,2,3,4,5],period:3},
 'indicators/ema':{values:['1','2','3','4','5','6'],period:3},
 'indicators/stochastic':{candles:[{high:10,low:8,close:9},{high:11,low:9,close:11},{high:12,low:10,close:10}],k_period:2,d_period:2},
 'indicators/vwap':{candles:[{high:11,low:9,close:10,volume:100},{high:13,low:11,close:12,volume:300}]},
 'indicators/rsi':{values:['1.0812','1.0820','1.0835','1.0829','1.0861','1.0858','1.0874','1.0869','1.0881','1.0877','1.0890','1.0902','1.0895','1.0910','1.0921','1.0915'],period:14,decimals:2},
 'indicators/macd':{values:['100','101.2','100.8','102.5','103.1','102.4','104','105.2','104.8','106','107.1','106.5','108','109.2','108.7','110','111.4','110.9','112','113.1','112.6','114','115.2','114.8','116','117.3','116.9','118','119.1','118.6','120','121.2','120.8','122','123.1'],fast_period:12,slow_period:26,signal_period:9,decimals:4},
 'indicators/bollinger':{values:['2','4','4','4','5','5','7','9'],period:8,std_dev:'2'},
 'indicators/atr':{candles:[{high:'1.0850',low:'1.0810',close:'1.0832'},{high:'1.0871',low:'1.0825',close:'1.0866'},{high:'1.0880',low:'1.0848',close:'1.0851'},{high:'1.0862',low:'1.0815',close:'1.0820'}],period:3,decimals:5},
 'indicators/screen':{series:[{symbol:'EURUSD',values:['1.0812','1.0820','1.0835','1.0829','1.0861']},{symbol:'GBPUSD',values:['1.2710','1.2702','1.2695','1.2688','1.2680']}],conditions:[{left:{indicator:'close'},operator:'>',right:{indicator:'sma',period:3}}],match:'all'},
 'markets/status':{exchanges:['NYSE','LSE','HKEX','TSE']},
 'markets/holidays':{exchange:'NYSE',year:2026},
 'markets/sessions':{},
 'markets/exchanges':{},
 'markets/fx':{quote:'USD',limit:20},
 'markets/companies':{query:'AAPL'},
 'markets/filings':{cik:320193,group:'annual',limit:5},
 'markets/financials':{cik:320193,limit:3},
 'markets/revenue':{cik:320193,limit:8},
 'markets/treasury':{dataset:'debt',limit:10},
 'portfolio/performance':{trades:[{pnl:'250',r_multiple:'2'},{pnl:'-125',r_multiple:'-1'},{pnl:'310',r_multiple:'2.5'},{pnl:'-125',r_multiple:'-1'}],starting_balance:'10000'},
 'portfolio/drawdown':{equity:['10000','10250','10125','10435','10310','10600'],periods_per_year:252},
 'portfolio/exposure':{account_equity:'50000',account_currency:'USD',positions:[{symbol:'EURUSD',side:'long',quantity:'1',contract_size:'100000',price:'1.08',asset_class:'forex'},{symbol:'AAPL',side:'long',quantity:'100',price:'200',asset_class:'stock'}]},
 'finance/compound-growth':{principal:'10000',annual_rate_percent:'7',years:10,compounds_per_year:12,contribution_per_period:'200',include_schedule:false},
 'finance/loan-payment':{principal:'25000',annual_rate_percent:'6.5',term_months:60},
 'finance/cagr':{start_value:'10000',end_value:'18500',years:'5'},
 'finance/kelly':{win_rate_percent:'45',payoff_ratio:'2',kelly_fraction:'0.5',account_balance:'10000'},
 'finance/drawdown-recovery':{drawdown_percent:'20',peak_balance:'100000',monthly_return_percent:'2'},
 'finance/trade-pnl':{direction:'long',entry_price:'1.0850',exit_price:'1.0910',quantity:'1',contract_size:'100000',fees:'7',risk_amount:'300'},
 'finance/real-return':{nominal_return_percent:'8',inflation_percent:'3',amount:'10000'},
 'options/price':{option_type:'call',spot:'42',strike:'40',days_to_expiry:'182.5',volatility_percent:'20',risk_free_rate_percent:'10',contracts:'1'},
 'options/implied-volatility':{option_type:'call',spot:'42',strike:'40',days_to_expiry:'182.5',risk_free_rate_percent:'10',option_price:'4.76'},
 'options/payoff':{legs:[{type:'call',side:'long',strike:'100',premium:'5'},{type:'call',side:'short',strike:'110',premium:'2'}]},
 'options/probability':{spot:'100',days_to_expiry:'30',volatility_percent:'25',target_prices:['110','90']},
 'options/expected-move':{spot:'100',days_to_expiry:'30',volatility_percent:'25'},
 'journal/summary':{trades:[{symbol:'EURUSD',pnl:'240',fees:'4',risk_amount:'100',opened_at:'2026-11-02T08:05:00Z',closed_at:'2026-11-02T09:10:00Z'},{symbol:'XAUUSD',pnl:'-110',fees:'4',risk_amount:'100',opened_at:'2026-11-02T13:40:00Z',closed_at:'2026-11-02T14:30:00Z'},{symbol:'EURUSD',pnl:'180',fees:'4',risk_amount:'100',opened_at:'2026-11-03T08:20:00Z',closed_at:'2026-11-03T09:00:00Z'}],starting_balance:'10000'},
 'journal/breakdown':{trades:[{symbol:'EURUSD',pnl:'240',opened_at:'2026-11-02T08:05:00Z'},{symbol:'XAUUSD',pnl:'-110',opened_at:'2026-11-02T13:40:00Z'},{symbol:'EURUSD',pnl:'180',opened_at:'2026-11-03T16:20:00Z'}],by:'session'},
 'journal/behavior':{trades:[{pnl:'-120',risk_amount:'100',opened_at:'2026-11-02T09:00:00Z',closed_at:'2026-11-02T09:40:00Z'},{pnl:'-260',risk_amount:'250',opened_at:'2026-11-02T09:48:00Z',closed_at:'2026-11-02T10:30:00Z'},{pnl:'150',risk_amount:'100',opened_at:'2026-11-02T11:00:00Z',closed_at:'2026-11-02T11:20:00Z'}]},
 'simulation/monte-carlo':{win_rate_percent:'45',average_win_r:'2',risk_percent:'1',starting_balance:'10000',trades:200,simulations:2000},
 'simulation/risk-of-ruin':{win_rate_percent:'45',average_win_r:'2',trades:200,simulations:1000,risk_percents:['0.5','1','2','3','5'],max_acceptable_ruin_percent:'1'},
 'simulation/streaks':{win_rate_percent:'50',trades:100},
 'plan/evaluate':{direction:'long',account_balance:'10000',risk_percent:'1',entry_price:'1.0850',stop_loss_price:'1.0820',take_profit_price:'1.0940',value_per_point:'100000',lot_step:'0.01',rules:{max_risk_percent:'2',min_reward_risk:'1.5'}}
};
async function load(forPage){if(!auth.currentUser)return;const version=++loadVersion,uid=auth.currentUser.uid,requestedEnv=env;const next=await call('bootstrap');if(version!==loadVersion||uid!==auth.currentUser?.uid||requestedEnv!==env||(forPage&&forPage!==location.hash))return;state=next;$('#auth-panel').hidden=true;$('#app').hidden=false;$('#signout').hidden=false;$('#verification').hidden=state.emailVerified;notice('');render();}
const mobilePage=$('#mobile-page');
document.querySelectorAll('.ws-nav a').forEach(link=>{
 const item=document.createElement('option');item.textContent=link.textContent;item.value=link.hash.slice(1);mobilePage.add(item);
});
mobilePage.onchange=()=>{location.hash=mobilePage.value;};
function render(){
 if(!state)return;
 $('#ws-name').textContent=state.profile.name||'My workspace';
 $('#app').dataset.environment=env;
 const page=location.hash.slice(1)||'overview';document.querySelectorAll('.ws-nav a').forEach(a=>{if(a.hash==='#'+page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});const panel=$('#panel');
 const titles={overview:'Workspace overview',keys:'API keys',playground:'Request playground',history:'Request history',rules:'Rule sets',accounts:'Accounts & events',billing:'Billing & invoices',profile:'Developer profile',data:'Market data',settings:'Settings & support'};
 panel.innerHTML=`<p class="eyebrow">${escape(env.toUpperCase())} ENVIRONMENT <span class="pill">${escape(state.limits.unlimited?'FYNX Owner — Lifetime Unlimited Access':state.limits.plan)}</span></p><h1>${titles[page]||titles.overview}</h1>`;
 const pending=pendingProducts();if(['keys','playground'].includes(page)&&pending.length)panel.innerHTML+=`<p class="notice">${escape(typeof Intl!=='undefined'&&Intl.ListFormat?new Intl.ListFormat('en',{type:'conjunction'}).format(pending):pending.join(' and '))} ${pending.length>1?'are':'is'} in preview and awaiting activation. Existing products remain available.</p>`;
 mobilePage.value=page;document.title=(titles[page]||titles.overview)+' | FYNX API';
 if(page==='overview'){
 overviewView(panel);
 }else if(page==='profile'){
 profileView(panel);
 }else if(page==='data'){
 panel.insertAdjacentHTML('beforeend','<p>Choose a dataset to prepare a request. You can edit the input before running it in the playground.</p><div id="market-requests"></div>');
 const list=$('#market-requests');
 function collection(title,items){
  const available=items.filter(([name])=>presetAvailable('markets/'+name));
  if(!available.length)return;
  const group=document.createElement('section');
  group.className='public-records';
  const heading=document.createElement('h2');
  heading.textContent=title;
  const actions=document.createElement('div');
  actions.className='actions';
  for(const [name,label,dataset] of available){
   const button=document.createElement('button');button.textContent=label;
   button.onclick=()=>{
    const route='markets/'+name;
    selectedRecord={route,input:dataset?{dataset,limit:10}:presets[route]};
    location.hash='playground';
   };
   actions.append(button);
  }
  group.append(heading,actions);list.append(group);
 }
 collection('Trading hours',[['status','Exchange status'],['sessions','Forex sessions'],['holidays','Holidays'],['exchanges','Exchanges']].filter(([key])=>presets['markets/'+key]));
 collection('Reference rates and company data',Object.entries(recordTypes));
 collection('U.S. Treasury',[['treasury','Auction yields','auctions'],['treasury','Reporting FX rates','fx'],['treasury','Interest rates','rates'],['treasury','Federal debt','debt']]);
 if(!state.referenceRoutes?.length||!state.treasury){
  const waiting=[...(!state.referenceRoutes?.length?['ECB and SEC']:[]),...(!state.treasury?['Treasury']:[])];
  list.insertAdjacentHTML('beforeend','<section class="public-records"><div class="ws-caption">Preview</div><h2>'+waiting.join(' · ')+' datasets</h2><p>Requests will appear here when these sources are enabled for this workspace.</p><a href="/finance-api">Review the integration examples →</a></section>');
 }
 list.insertAdjacentHTML('afterend','<p><a href="/api/markets#reference">Reference data coverage and availability ↗</a></p><p><a href="/api/docs#external-sdk">Optional third-party market feeds ↗</a></p>');
 }else if(page==='keys'){
 panel.innerHTML+='<p>Keys are scoped to this environment. Secrets are displayed only once. Rotation immediately revokes the old key.</p><form id="key-form">'+field('label','Key label','My integration')+'<fieldset class="scopes"><legend>Products this key can call</legend>'+availableScopes().map(([v,t])=>`<label><input type="checkbox" name="scope" value="${v}" checked> ${t} <code>${v}</code></label>`).join('')+'<p class="help">Grant only what the integration needs. Scopes cannot be changed later; create a new key instead. Rotation keeps the same scopes.</p></fieldset><button class="button primary">Create API key</button></form>'+(state.keys.length?table(['Label','Key prefix','Scopes','Created','Status','Actions'],state.keys.map(k=>[escape(k.label),'<code>'+escape(k.prefix)+'</code>',scopeLabel(k),escape(date(k.createdAt)),k.revokedAt?'Revoked':'Active',k.revokedAt?'—':`<button data-rotate="${escape(k.id)}">Rotate</button> <button data-revoke="${escape(k.id)}">Revoke</button>`])):empty('No keys in this environment. Create one after verifying your email.'));
 const scopeTools=document.createElement('div');
 scopeTools.className='actions';
 scopeTools.innerHTML='<button type="button" id="select-all-scopes">Select all</button><button type="button" id="clear-scopes">Clear selection</button>';
 $('#key-form legend').after(scopeTools);
 scopeTools.onclick=e=>{if(e.target.tagName==='BUTTON')panel.querySelectorAll('[name=scope]').forEach(input=>input.checked=e.target.id==='select-all-scopes');};
 if(state.emailVerified===false){$('#key-form .primary').disabled=true;panel.querySelectorAll('[data-revoke],[data-rotate]').forEach(b=>b.disabled=true);}
 $('#key-form').onsubmit=e=>{e.preventDefault();const scopes=chosenScopes(e.target);if(scopes&&!scopes.length){notice('Choose at least one product for this key.',true);return;}task(async()=>{const result=await call('createKey',{label:new FormData(e.target).get('label'),...(scopes?{scopes}:{})});showKey(result.key,scopes);await load();});};
 panel.querySelectorAll('[data-rotate],[data-revoke]').forEach(b=>b.onclick=()=>{const rotate=!!b.dataset.rotate;if(!confirm(rotate?'Rotate this key? The old key will stop working immediately.':'Revoke this key? Requests using it will stop working immediately.'))return;task(async()=>{const old=state.keys.find(k=>k.id===(b.dataset.rotate||b.dataset.revoke));const r=await call(rotate?'rotateKey':'revokeKey',{id:b.dataset.rotate||b.dataset.revoke,label:'Rotated key'});if(r.key)showKey(r.key,old?.scopes);await load();});});
 }else if(page==='playground'){
 playgroundView(panel);
 }else if(page==='history'){
 panel.innerHTML+='<button id="reload-history">Refresh requests</button><p>Browse recent authenticated requests and validation errors in this environment.</p><div class="form-grid"><label>Search loaded requests<input type="search" id="request-search" placeholder="Endpoint or request ID"></label><label>Response<select id="status-filter"><option value="all">All statuses</option><option value="ok">Successful</option><option value="error">Errors</option></select></label></div><button id="export-requests">Export matching records</button><div id="history-list" aria-live="polite"></div><button id="older">Load older requests</button><h2>Workspace audit</h2><p>Key changes and settings changes in this environment.</p><div id="audit-list"></div><button id="audit-load">Load audit records</button>';
 $('#reload-history').onclick=()=>task(()=>load());
 const items=[...state.requests],list=$('#history-list'),older=$('#older');
 const filterRequests=()=>{
  const text=$('#request-search').value.toLowerCase().trim(),show=$('#status-filter').value;
  const matches=items.filter(r=>[r.route,r.id,r.request_id].join(' ').toLowerCase().includes(text)&&(show==='all'||(show==='error'?r.status>=400:r.status<400)));
  const download=$('#export-requests');
  download.disabled=!matches.length;
  download.onclick=()=>{
   const records=matches.map(r=>({id:r.id||r.request_id,route:r.route,at:r.at,status:r.status,duration_ms:r.duration_ms,source:r.source}));
   const link=document.createElement('a');
   link.href=URL.createObjectURL(new Blob([JSON.stringify(records,null,2)],{type:'application/json'}));
   link.download='fynx-'+env+'-request-metadata.json';link.click();
   setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  };
  list.innerHTML=items.length&&!matches.length?empty('No loaded requests match your filters.'):historyMarkup(matches);
 };
 $('#request-search').oninput=filterRequests;
 $('#status-filter').onchange=filterRequests;
 filterRequests();
 let auditLast;$('#audit-load').onclick=()=>task(async()=>{const r=await call('history',{audit:true,...(auditLast?{before:auditLast.at,beforeId:auditLast.id}:{})});$('#audit-list').insertAdjacentHTML('beforeend',r.items.map(a=>'<details><summary>'+escape(date(a.at))+' · '+escape(a.action)+'</summary>'+json(a)+'</details>').join('')||empty('No more audit records.'));auditLast=r.items.at(-1);if(!auditLast)$('#audit-load').hidden=true;});
 older.hidden=!items.length;
 older.onclick=()=>task(async()=>{
  const last=items.at(-1);
  const r=await call('history',{before:last.at,beforeId:last.id});
  if(!list.isConnected)return;
  items.push(...r.items);filterRequests();
  older.hidden=r.items.length<25;
  if(!r.items.length)notice('No more requests.');
 });
 }else if(page==='rules'){
 panel.innerHTML+='<p>Rule sets are immutable. Create a new version for changed policies. This release uses USD, boundary-balance daily loss and an explicit UTC reset hour.</p><form id="rule-form"><div class="form-grid">'+field('name','Rule set name','Evaluation phase 1')+field('starting_balance','Starting balance','100000')+field('daily_loss_percent','Daily loss %','5')+field('max_loss_percent','Maximum loss %','10')+field('profit_target_percent','Profit target %','8')+field('consistency_percent','Consistency %','40')+field('min_trading_days','Minimum trading days','5','number')+field('reset_hour_utc','Daily reset hour UTC (0–23)','22','number')+select('max_loss_type','Maximum loss model',[['static','Static'],['trailing','Trailing equity'],['trailing_locked','Trailing, capped at initial balance']])+'</div><label><input name="breach_on_touch" type="checkbox"> Breach when equity touches the floor</label><button class="button primary">Create rule set</button></form><h2>Saved rule sets</h2>'+ (state.rules.length?state.rules.map(r=>'<details><summary>'+escape(r.name)+' · '+escape(r.id)+'</summary>'+json(r)+'</details>').join(''):empty('No rule sets yet.'));
 $('#rule-form').onsubmit=e=>{e.preventDefault();task(async()=>{const input=formData(e.target);input.breach_on_touch=input.breach_on_touch==='on';await call('run',{route:'/v1/propfirm/rule-sets',input});await load();notice('Rule set saved.');});};
 }else if(page==='accounts'){
 panel.innerHTML+='<p>Each account is a separate phase ledger. Status reflects submitted events; it is not a payout approval or proof of complete broker history.</p>'+(state.rules.length?'<form id="account-form">'+field('name','Account name','Evaluation account')+select('rule_set_id','Rule set',state.rules.map(r=>[escape(r.id),escape(r.name)]))+'<button class="button primary">Create account</button></form>':empty('Create a rule set first.'))+'<h2>Your accounts</h2>'+(state.accounts.length?table(['Account','Balance / equity','Status','Events'],state.accounts.map(a=>[escape(a.name),escape(a.balance)+' / '+escape(a.equity),escape(a.status),`<button data-account="${escape(a.id)}">Open account</button>`])):empty('No accounts in this environment.'))+'<div id="account-detail"></div>';
 if($('#account-form'))$('#account-form').onsubmit=e=>{e.preventDefault();task(async()=>{await call('run',{route:'/v1/propfirm/accounts',input:formData(e.target)});await load();notice('Account created.');});};
 panel.querySelectorAll('[data-account]').forEach(b=>b.onclick=()=>task(async()=>{const a=state.accounts.find(x=>x.id===b.dataset.account);const h=await call('history',{accountId:a.id});$('#account-detail').innerHTML='<h2>'+escape(a.name)+'</h2>'+json({account_id:a.id,status:a.status,metrics:a.metrics||{},breach:a.breach,last_timestamp:a.last_timestamp,sequence:a.sequence})+'<p>For overnight positions, submit a <code>boundary_snapshot</code> at each UTC reset before later events. Keep the position count unchanged and provide unrealized P&amp;L at that instant. Never estimate missing boundary values.</p><form id="event-form"><label>Ordered account event<textarea id="event-input"></textarea></label><button class="button primary">Submit event</button></form><h3>Event history</h3>'+h.items.map(ev=>'<details><summary>'+escape(date(ev.at))+' · '+escape(ev.id)+'</summary>'+json(ev)+'</details>').join('');const older=document.createElement('button');older.textContent='Load older events';$('#account-detail').append(older);let lastEvent=h.items.at(-1);older.onclick=()=>task(async()=>{if(!lastEvent){notice('No more events.');return;}const more=await call('history',{accountId:a.id,before:lastEvent.at,beforeId:lastEvent.id});older.insertAdjacentHTML('beforebegin',more.items.map(ev=>'<details><summary>'+escape(date(ev.at))+' · '+escape(ev.id)+'</summary>'+json(ev)+'</details>').join(''));lastEvent=more.items.at(-1);if(!lastEvent)older.hidden=true;});$('#event-input').value=JSON.stringify({idempotency_key:crypto.randomUUID(),source_event_id:crypto.randomUUID(),sequence:a.sequence+1,event_type:'closed_trade',timestamp:new Date().toISOString(),realized_pnl:'0.00',unrealized_pnl_after:'0.00',open_position_count:0},null,2);$('#event-form').onsubmit=e=>{e.preventDefault();task(async()=>{const r=await call('run',{route:'/v1/propfirm/accounts/'+a.id+'/events',input:JSON.parse($('#event-input').value)});await load();notice('Event saved. Account status: '+r.result.status);});};}));
 }else if(page==='billing'){
 panel.innerHTML+='<p>Billing applies to your workspace’s live environment. Test calls are unbilled.</p><div class="stats plan-cards">'+PLANS.map(([k,n,price,calls,rps,over])=>`<div class="stat" data-plan="${k}"><span>${n.toUpperCase()}</span><strong>$${price}${price?'/mo':''}</strong><span>${calls.toLocaleString()} live calls/month · ${rps}/sec</span><span>${over===null?'No extra calls':`Extra calls $${over.toFixed(2)} per 1,000, only if you raise your cap`}</span>${k==='free'?'':`<button class="plan-buy" data-buy="${k}" hidden>Choose ${n}</button><span class="plan-soon" data-soon="${k}" hidden>Opening soon — not on sale yet</span>`}</div>`).join('')+'</div><p>Paid plans stop at their included calls unless you raise your monthly request cap in Settings (up to 10× the plan). Extra calls are billed per started block of 1,000 on your next invoice. Usage resets on the first of each month at 00:00 UTC; invoices follow your purchase date. Enterprise: <a href="mailto:support@fynxfunded.com?subject=FYNX%20API%20enterprise">contact us</a>.</p><p id="legacy-pro" hidden>You are on API Pro (legacy, $49/month, 50,000 calls, 30/sec). Your plan stays as it is until you cancel.</p><div class="actions"><button id="billing-refresh">Refresh billing & invoices</button><button id="upgrade" hidden>Subscribe to API Pro — $49/month</button><button id="portal">Manage billing / cancel</button></div><div id="billing-data"></div>';
 if(!state.emailVerified||state.limits.unlimited){$('#portal').hidden=!state.emailVerified||!state.profile.stripeLiveCustomer;$('#portal').onclick=()=>task(async()=>navigateBilling((await bill('portal')).url));$('#billing-refresh').hidden=true;$('#billing-data').innerHTML=empty(state.limits.unlimited?'Owner access is complimentary.':'Verify your email to manage billing.');return;}
 if(state.billing_mode==='test'){$('#upgrade').hidden=false;panel.insertAdjacentHTML('afterbegin','<p class="notice">Paid plans are on the waitlist while Stripe is in test mode. No payment details or charges are collected.</p>');$('#upgrade').textContent=state.profile.proWaitlist?'You’re on the Pro waitlist':'Join Pro waitlist — no payment';$('#portal').hidden=true;}
 $('#portal').hidden=true;
 if(state.billing_mode==='live'){$('#portal').hidden=!state.profile.stripeLiveCustomer;const plan=state.profile.plan||'free';$('#legacy-pro').hidden=plan!=='pro';document.querySelectorAll('.plan-cards [data-plan]').forEach(c=>c.classList.toggle('current',c.dataset.plan===plan));
 // Ask the server which plans are on sale now; only those get a buy button.
 const target=$('#billing-data');
 target.textContent='Loading subscription and invoices…';
 bill('summary').then(r=>{
 if(!target.isConnected)return;
 target.innerHTML=billingSummary(r);
 if(plan!=='free'||r.plan!=='free')return;
 if(r.billingPending){
  target.insertAdjacentHTML('afterbegin','<p class="notice">A subscription needs attention. Check Manage billing before starting another purchase.</p>');
  return;
 }
 if(r.checkout_available===false||!Array.isArray(r.pricing?.purchasable)||!r.pricing.purchasable.length){
  target.insertAdjacentHTML('afterbegin','<p class="notice">Checkout is temporarily unavailable. Your free workspace is still active.</p>');
  return;
 }
 const offered=r.pricing.purchasable;
 if(offered.includes('pro')){
   const card=document.createElement('div');
   card.className='stat';
   card.innerHTML='<span>API PRO</span><strong>$49/mo</strong><span>50,000 live calls/month · 30/sec</span><span>No extra calls</span>';
   card.append($('#upgrade'));$('.plan-cards').append(card);
 }
 document.querySelectorAll('[data-soon]').forEach(t=>{t.hidden=offered.includes(t.dataset.soon);});document.querySelectorAll('[data-buy]').forEach(b=>{b.hidden=!offered.includes(b.dataset.buy);b.onclick=()=>task(async()=>{const p=PLANS.find(x=>x[0]===b.dataset.buy);if(!confirm(`Continue to Stripe Checkout for ${p[1]} at $${p[2]}/month? Extra calls are only billed if you raise your monthly cap. No charge is made until you complete Checkout.`))return;navigateBilling((await bill('checkout',{plan:b.dataset.buy})).url);});});$('#upgrade').hidden=!offered.includes('pro');}).catch(()=>{target.textContent='Could not load available plans and invoices. Refresh billing to try again.';});panel.insertAdjacentHTML('beforeend','<p>After payment, choose the Live environment and create or use a live API key in API keys. Your existing live keys share the upgraded allowance.</p>');}
 $('#billing-refresh').onclick=()=>task(()=>load());
 $('#upgrade').onclick=()=>task(async()=>{if(state.billing_mode==='live'&&!confirm('Continue to Stripe Checkout for a $49/month subscription? No charge is made until you complete Checkout.'))return;const r=await bill('checkout',{plan:'pro'});if(r.waitlist){await load();notice(r.message);}else navigateBilling(r.url);});
 $('#portal').onclick=()=>task(async()=>{const r=await bill('portal');navigateBilling(r.url);});
 }else if(page==='settings'){
 const live=state.liveLimits|| (env==='live'?state.limits:null);
 const limits=live||state.limits;
 panel.innerHTML+='<h2>Appearance</h2><p>Choose white or dark green for FYNX on this browser.</p><button class="profile-appearance-control" data-theme-control data-journal-theme>Switch theme · <span data-theme-label>'+escape(document.documentElement.dataset.theme||'light')+'</span></button><h2>Workspace limits</h2>';
 if(!live)panel.innerHTML+='<p class="notice">Switch to Live to review and edit the shared cap. Test calls are always unbilled.</p>';

 panel.innerHTML+='<form id="settings-form">'+field('name','Workspace name',state.profile.name)+field('requestCap','Monthly cap applied separately to test and live',state.profile.requestCap||limits.monthlyCalls,'number')+'<p class="help">'+(limits.overage?`Your plan includes ${limits.monthlyCalls.toLocaleString()} calls. Set a higher cap (up to ${(limits.monthlyCalls*10).toLocaleString()}) to allow extra calls, billed at $${(limits.overageBlockCents/100).toFixed(2)} per started block of 1,000. Set it at or below your allowance to never pay for extra calls.`:'This cap can lower your included allowance. Your plan does not sell extra calls.')+'</p><button class="button primary">Save settings</button></form><h2>Account</h2><p>'+escape(auth.currentUser.email)+'</p><p><a href="#profile">Manage your profile and sign-in options →</a></p><h2>Support</h2><p>Submit an internal support ticket or email <a href="mailto:support@fynxfunded.com">support@fynxfunded.com</a>. Do not include API keys or personal trader records.</p><form id="support-form">'+field('subject','Subject')+'<label>Message<textarea name="message" minlength="10" maxlength="4000" required></textarea></label><button class="button">Save support ticket</button></form>';
 const capField=$('#settings-form [name=requestCap]');
 if(live){
  const price=document.createElement('output');
  capField.after(price);
  capField.oninput=()=>{
   const extra=Math.max(0,capField.valueAsNumber-limits.monthlyCalls);
   price.textContent=capField.validity.valid?'Maximum extra live charges at this cap · $'+(Math.ceil(extra/1000)*(limits.overageBlockCents||0)/100).toFixed(2)+'/month':'Enter a whole number within your plan limits.';
  };
 }
 capField.min=1;capField.max=limits.monthlyCalls*(limits.overage?10:1);
 if(live)capField.oninput();
 if(!live){capField.disabled=true;$('#settings-form button').disabled=true;}
 $('#settings-form').onsubmit=e=>{e.preventDefault();task(async()=>{const settings=formData(e.target);
 if(!live)return;
 if(Number(settings.requestCap)>limits.monthlyCalls&&!confirm('This cap allows paid extra live requests. The maximum extra cost per month is $'+(Math.ceil((settings.requestCap-limits.monthlyCalls)/1000)*limits.overageBlockCents/100).toFixed(2)+'. Save this cap?'))return;
 await call('settings',settings);await load();notice('Settings saved.');});};$('#support-form').onsubmit=e=>{e.preventDefault();task(async()=>{const r=await call('support',formData(e.target));e.target.reset();notice('Support ticket saved: '+r.ticket_id);});};
 }else {location.hash='overview';}
}
function profileView(panel){
 const user=auth.currentUser;
 const providers=(user.providerData||[]).map(p=>({'google.com':'Google','apple.com':'Apple',password:'Email and password'}[p.providerId]||p.providerId));
 panel.innerHTML+='<section class="profile-summary"><span class="ws-avatar" aria-hidden="true">'+escape((user.displayName||user.email||'F').slice(0,1).toUpperCase())+'</span><div><strong>'+escape(user.email)+'</strong><p>'+(state.emailVerified?'Verified email':'Pending verification')+' · '+escape(providers.join(', ')||'FYNX account')+'</p></div></section>'+
 '<form id="profile-form">'+field('name','Display name',user.displayName||'')+'<p class="help">This name appears across your FYNX account. Rename your API workspace in <a href="#settings">Settings</a>.</p><button class="button primary">Save profile</button></form>'+
 '<h2>Account security</h2><p>Manage your account and sign-in options on your <a href="/profile">FYNX profile ↗</a>.</p>'+
 (providers.includes('Email and password')?'<button id="profile-reset">Email a password reset link</button>':'');
 $('#profile-form input').maxLength=80;
 $('#profile-form').onsubmit=e=>{e.preventDefault();task(async()=>{
  const displayName=formData(e.target).name.trim();
  if(!displayName)throw Error('Enter a display name.');
  await updateProfile(user,{displayName});
  notice('Profile saved.');
 });};
 if($('#profile-reset'))$('#profile-reset').onclick=()=>task(async()=>{
  await sendPasswordResetEmail(auth,user.email,{url:workspaceUrl});notice('Check your email for a reset link.');
 });
}
// Generate server-side examples from the same validated object that is sent.
// Serialize it as data, even if a developer has pasted shell or JS syntax.
function serverExample(language,route,input){
 const url=endpoint+route,body=JSON.stringify(input);
 if(language==='js')return `const key = process.env.FYNX_API_KEY;
if (!key) throw new Error("Set FYNX_API_KEY");
const res = await fetch(${JSON.stringify(url)}, {
  method: "POST",
  headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
  body: ${JSON.stringify(body)},
  signal: AbortSignal.timeout(15000)
});
const data = await res.json();
if (!res.ok) throw new Error(data.error?.message || String(res.status));
console.log(data);`;
 if(language==='py')return `import json, os, urllib.request, urllib.error

request = urllib.request.Request(
    ${JSON.stringify(url)},
    data=${JSON.stringify(body)}.encode("utf-8"),
    headers={"Authorization": "Bearer " + os.environ["FYNX_API_KEY"],
             "Content-Type": "application/json"}
)
try:
    with urllib.request.urlopen(request, timeout=15) as response:
        print(json.load(response))
except urllib.error.HTTPError as error:
    print(error.code, error.read().decode("utf-8"))
    raise`;
 return ['curl --fail-with-body -sS --max-time 15 -X POST "'+url+'"',
  '  -H "Authorization: Bearer $FYNX_API_KEY"',
  "  -H 'Content-Type: application/json'",
  "  --data-raw '"+body.replace(/'/g,"'\\''")+"'"].join(' \\\n');
}

function playgroundView(panel){
 const routes=Object.keys(presets).filter(presetAvailable);
 if(!routes.length){panel.insertAdjacentHTML('beforeend',empty('No endpoints are enabled for this workspace. Check Settings & support.'));return;}
 panel.insertAdjacentHTML('beforeend',`
  <div class="ws-split"><p>${env==='test'?'Test calls are unbilled.':'Live calls can incur charges above your allowance.'} Successful calls count toward your cap.</p>
   <a id="route-docs" href="/api/docs">Endpoint reference ↗</a></div>
  <form id="run-form">
   <div class="ws-split run-bar">
    <span class="verb">POST</span>${select('endpoint','Endpoint',routes.map(x=>[x,x]))}
    <button class="button primary">Run request →</button>
   </div>
   <div class="ws-split route-meta"><code id="route-path"></code><code id="route-scope"></code></div>
   <div class="workbench">
    <div class="editor">
     <div class="ws-split"><label for="request-input">JSON input</label><div><button type="button" id="format">Format</button> <button type="button" id="reset-body">Reset</button></div></div>
     <textarea id="request-input" aria-describedby="input-note" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea>
     <div id="input-note" aria-live="polite"></div>
    </div>
    <div class="editor">
     <div class="ws-split"><strong>Response</strong><button type="button" id="copy-response" disabled>Copy response</button></div>
     <div id="response" aria-live="polite"></div>
    </div>
   </div>
  </form>
  <div class="ws-box snippet">
   <div class="ws-split"><h2>Run on your server</h2>
    <div class="language" role="group" aria-label="Example language">
     <button data-language="curl">cURL</button><button data-language="js">Node.js</button><button data-language="py">Python</button>
    </div><button id="copy-code">Copy code</button></div>
   <p class="help">Set <code>FYNX_API_KEY</code> on your server with a ${escape(env)} key and the scope above. Keep secrets out of this editor and client apps.</p>
   <pre tabindex="0" id="sample-code" translate="no"></pre>
   <a href="#keys">Manage keys →</a>
  </div>
  <p class="help">Calculation examples use sample inputs. Market records include their own source dates. Check the <a href="/api/docs#errors">error guide</a> for failed requests.</p>`);
 const form=$('#run-form'),picker=form.querySelector('select'),input=$('#request-input'),out=$('#response');
 const copy=$('#copy-response'),code=$('#sample-code'),copyCode=$('#copy-code'),note=$('#input-note');
 let language='curl',resultText='',sample;
 const copyValue=async(button,value)=>{
  try{await navigator.clipboard.writeText(value);button.textContent='Copied';}
  catch{button.textContent='Select text to copy';}
 };
 copy.onclick=()=>copyValue(copy,resultText);
 copyCode.onclick=()=>copyValue(copyCode,code.textContent);
 function validate(){
  try{
   const body=JSON.parse(input.value);
   if(!body||Array.isArray(body)||typeof body!=='object')throw Error('Enter one JSON object.');
   const bytes=new Blob([JSON.stringify(body)]).size;
   if(bytes>20000)throw Error('Reduce the request to 20,000 bytes or fewer.');
   if(/fynx_(test|live)_[a-f0-9]{64}/i.test(input.value))throw Error('Remove your API key. The playground signs requests for you.');
   note.textContent=bytes.toLocaleString()+' / 20,000 bytes · Ctrl or ⌘ + Enter to run';
   input.removeAttribute('aria-invalid');
   return body;
  }catch(error){
   note.textContent=error instanceof SyntaxError?'Check the JSON syntax before running.':error.message;
   input.setAttribute('aria-invalid','true');
   return null;
  }
 }
 function preview(){
  const body=validate();
  copyCode.disabled=!body;copyCode.textContent='Copy code';
  code.textContent=body?serverExample(language,'/v1/'+picker.value,body):'Fix the input to generate code.';
  panel.querySelectorAll('[data-language]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.language===language)));
  return body;
 }
 function clearResult(){
  resultText='';copy.disabled=true;copy.textContent='Copy response';
  out.innerHTML='<div class="response-hint"><b>{ }</b><p>Run a request to see its status, timing and JSON response.</p></div>';
 }
 function fill(custom){
  const group=picker.value.split('/')[0];
  sample=custom||presets[picker.value];
  input.value=JSON.stringify(sample,null,2);
  $('#route-path').textContent='/v1/'+picker.value;
  $('#route-scope').textContent='Scope · '+GROUP_SCOPE[group];
  $('#route-docs').href='/api/docs#'+(['journal','plan','simulation'].includes(group)?'trader':group)+'-reference';
  clearResult();preview();
 }
 const requested=selectedRecord?.route||params.get('endpoint');
 const allowed=routes.includes(requested);
 if(allowed)picker.value=requested;
 fill(allowed?selectedRecord?.input:null);selectedRecord=null;
 if(requested&&!allowed)notice('That endpoint is unavailable here. Choose an enabled endpoint below.',true);
 picker.onchange=()=>fill();
 $('#reset-body').onclick=()=>fill(sample);
 $('#format').onclick=()=>{const value=preview();if(value)input.value=JSON.stringify(value,null,2);else input.focus();};
 input.oninput=()=>{clearResult();preview();};
 input.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();if(!busy)form.requestSubmit();}};
 panel.querySelectorAll('[data-language]').forEach(b=>b.onclick=()=>{language=b.dataset.language;preview();});
 form.onsubmit=e=>{
  e.preventDefault();
  const body=preview();
  if(!body){input.focus();return;}
  task(async()=>{
   const route='/v1/'+picker.value,workspace=state;
   notice('');out.textContent='Running request…';picker.disabled=true;input.readOnly=true;
   copy.textContent='Copy response';copy.disabled=true;
   const started=performance.now();
   try{
    const result=await call('run',{route,input:body});
    if(state!==workspace)return;
    if(!Number.isInteger(result?.status))throw Error('No response status returned. Check request history before retrying.');
    const elapsed=Math.round(performance.now()-started);
    resultText=JSON.stringify(result,null,2);
    out.innerHTML=`<div class="result-meta"><strong>${result.status}</strong> · ${elapsed} ms round trip${Number.isFinite(result.remaining)?' · '+result.remaining.toLocaleString()+' left':''}</div>`+json(result);
    copy.disabled=false;
    if(result.status===200&&!result.duplicate)state.usage.calls++;
    if(result.request_id&&!result.duplicate){
     state.requests.unshift({route,id:result.request_id,at:Date.now(),status:result.status,source:'playground',...(result.error?{error:result.error}:{})});
    }
   }catch(error){out.textContent='Request failed. '+error.message;throw error;}
   finally{picker.disabled=false;input.readOnly=false;}
  });
 };
}

function activityView(host, records){
 const selector=host.querySelector('select');
 const show=()=>{
  const days=Number(selector.value),day=86400000;
  const today=Math.floor(Date.now()/day),first=today-days+1;
  const bins=Array.from({length:days},(_,i)=>({date:new Date((first+i)*day).toISOString().slice(0,10),ok:0,failed:0}));
  const counts=new Map(),durations=[];
  let ok=0,failed=0;
  for(const row of records){
   const bin=bins[Math.floor(Number(row.at)/day)-first];
   if(!bin)continue;
   if(row.status>=200&&row.status<300){bin.ok++;ok++;}
   else{bin.failed++;failed++;}
   if(Number.isFinite(row.duration_ms))durations.push(row.duration_ms);
   counts.set(row.route,(counts.get(row.route)||0)+1);
  }
  const average=durations.length?Math.round(durations.reduce((sum,n)=>sum+n,0)/durations.length):null;
  const total=ok+failed,max=Math.max(1,...bins.map(b=>b.ok+b.failed));
  const bars=bins.map(b=>{
   const label=`${b.date} UTC · ${b.ok} succeeded · ${b.failed} failed`;
   return `<div class="activity-day" role="img" title="${label}" aria-label="${label}">
    <i class="failure" style="height:${b.failed/max*100}%"></i><i style="height:${b.ok/max*100}%"></i></div>`;
  }).join('');
  const routes=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,4);
  host.querySelector('.activity-body').innerHTML=total?`
   <div>
    <div class="activity-numbers"><strong>${total} calls</strong><span>${ok} succeeded</span><span>${failed} failed</span><span>${average===null?"":average+" ms avg · "+durations.length+" timed"}</span></div>
    <div class="activity-bars">${bars}</div>
    <div class="chart-axis"><span>${bins[0].date}</span><span>Today UTC</span></div>
   </div><div><div class="ws-caption">Top endpoints</div>${routes.map(([route,count])=>`<div class="route-row"><code>${escape(route)}</code><b>${count}</b></div>`).join('')}</div>`:
   `<div class="first-run"><div><strong>${records.length?'No calls in this period':'Start with a sample request'}</strong>
     <p>${records.length?'Choose a longer range or open request history.':'Try the risk calculator with sample inputs. No API key is needed in the playground.'}</p></div>
     <a class="button" href="${records.length?'#history':'#playground'}">${records.length?'Open history':'Try a request'} →</a></div>`;
 };
 selector.onchange=show;show();
}

function overviewView(panel){
 const {limits,usage,profile,requests,keys}=state;
 const included=limits.monthlyCalls;
 const cap=state.effectiveCap??Math.min(profile.requestCap||included,limits.overage&&profile.requestCapExplicit?included*10:included);
 const allowance=state.limits.unlimited?'Unlimited':included.toLocaleString();
 const noCap=limits.unlimited&&cap===included;
 const quotaText=noCap?allowance+' monthly requests':Math.max(0,cap-usage.calls).toLocaleString()+' of '+cap.toLocaleString()+' requests left';
 const activeKeys=keys.filter(k=>!k.revokedAt).length;
 const stat=(label,value,note)=>`<div class="stat"><span>${escape(label)}</span><strong>${escape(value)}</strong><small>${escape(note)}</small></div>`;
 const sampled=requests.slice(0,25);
 panel.insertAdjacentHTML('beforeend',`
  <div class="ws-split intro"><p>${escape(profile.name)} · ${escape(state.month)} · Resets on the first of each month at 00:00 UTC</p>
    <a class="button primary" href="#keys">${activeKeys?'Manage API keys':'Create an API key'} →</a></div>
  <div class="stats">
   ${stat('Successful requests',usage.calls.toLocaleString(),'This calendar month')}
   ${stat('Active keys',activeKeys,keys.length===50?'Among the latest 50 keys':'In this environment')}
   ${stat('Requests / second',limits.rps,'Environment rate limit')}
  </div>
  <section class="quota">
   <div class="ws-split"><strong>${quotaText}</strong><a href="#settings">Manage cap →</a></div>
   ${noCap?'':`<progress aria-label="Monthly request usage" max="${cap}" value="${Math.min(usage.calls,cap)}"></progress>`}
   <p>${env==='test'?'Test calls are unbilled.':limits.unlimited?'Complimentary owner access.':allowance+' calls included. '+(limits.overage&&cap>included?'Extra calls are billed up to the saved cap.':'No extra calls will be billed.')}</p>
  </section>
  <section class="ws-box" id="activity">
   <div class="ws-split"><h2>Request activity</h2>
    <select aria-label="Activity period"><option value="7">Last 7 days</option><option value="14">Last 14 days</option><option value="30">Last 30 days</option></select></div>
   <p class="help">${sampled.length?'Based on the latest '+sampled.length+' records (up to 25), including errors.':'Your first call will start the activity chart. It shows up to 25 recent records.'}</p>
   <div class="activity-body" aria-live="polite"></div>
  </section>
  <div class="ws-split"><h2>Recent requests</h2><a href="#history">Full history →</a></div>
  ${sampled.length?historyMarkup(sampled.slice(0,5)):'<p>No recorded requests yet.</p>'}
  <div class="ws-split"><h2>Gateway URL</h2><a href="/api/docs#quickstart">Developer quickstart ↗</a></div>
  <p>Append an endpoint path and pass your API key as a Bearer token from your server.</p>
  <div class="endpoint"><code>${escape(endpoint)}</code><button id="copy-base">Copy</button></div>`);
 $('#copy-base').onclick=async()=>{try{await navigator.clipboard.writeText(endpoint);notice('Gateway URL copied.');}catch{notice('Select the gateway URL and copy it manually.');}};
 activityView($('#activity'),sampled);
}

function billingSummary(summary){
 const sub=summary.subscription;
 const rows=(summary.invoices||[]).map(i=>{
  let link='Pending';
  try{
   const u=new URL(i.url);
   if(u.origin==='https://invoice.stripe.com'&&!u.username&&!u.password)link='<a href="'+escape(u.href)+'" target="_blank" rel="noopener noreferrer">View invoice ↗</a>';
  }catch{}
  return [escape(i.number||i.id),escape(i.status),escape((i.amount_due/100).toFixed(2)+' '+i.currency),link];
 });
 return '<h2>Subscription</h2><p>'+escape(summary.plan)+' · '+escape(sub?.status||'No active subscription')+
 (sub?.current_period_end?' · '+(sub.cancel_at_period_end?'Ends ':'Current period ends ')+escape(date(sub.current_period_end*1000)):'')+'</p>'+
 (summary.metering?.error?'<p class="notice">Usage reporting is delayed. Refresh later.</p>':'')+
 '<h2>Invoices</h2>'+(rows.length?table(['Invoice','Status','Amount due','Receipt'],rows):empty('No invoices returned for this workspace.'));
}
function clearWorkspace(){
 loadVersion++;state=null;selectedRecord=null;env='test';$('#environment').value=env;
 $('#app').hidden=$('#verification').hidden=true;
 $('#panel').replaceChildren();$('#ws-name').textContent='';
 if($('#key-dialog').open)$('#key-dialog').close();
 $('#new-key').value=$('#first-call').textContent=$('#password').value='';
}

function historyMarkup(items){return items.length?items.map(r=>'<details><summary>'+escape(date(r.at))+' · '+escape(r.status)+' · '+escape(r.route)+'</summary>'+json(r)+'</details>').join(''):empty('No recorded requests yet. Try the playground.');}
// First request shown with a brand-new key: the first product the key may call, with a tiny valid body.
const FIRST_CALL=[
 ['risk:calculate','POST','/v1/risk/risk-reward',{entry_price:'1.0850',stop_loss_price:'1.0820',take_profit_price:'1.0940',direction:'long'}],
 ['markets:read','POST','/v1/markets/status',{exchanges:['NYSE','LSE']}],
 ['indicators:calculate','POST','/v1/indicators/sma',{values:['1.0812','1.0820','1.0835','1.0829','1.0861'],period:3}],
 ['portfolio:calculate','POST','/v1/portfolio/performance',{trades:[{pnl:'250',r_multiple:'2'},{pnl:'-125',r_multiple:'-1'}],starting_balance:'10000'}],
 ['finance:calculate','POST','/v1/finance/cagr',{start_value:'10000',end_value:'18500',years:'5'}],
 ['options:calculate','POST','/v1/options/expected-move',{spot:'100',days_to_expiry:'30',volatility_percent:'25'}],
 ['journal:calculate','POST','/v1/journal/summary',presets['journal/summary']],
 ['simulation:calculate','POST','/v1/simulation/streaks',presets['simulation/streaks']],
 ['plan:calculate','POST','/v1/plan/evaluate',presets['plan/evaluate']],
 ['propfirm:read','GET','/v1/propfirm/accounts/ACCOUNT_ID/status',null],
 ['propfirm:write','POST','/v1/propfirm/rule-sets',{name:'Evaluation phase 1',starting_balance:'100000',daily_loss_percent:'5',max_loss_percent:'10',profit_target_percent:'8',max_loss_type:'static',consistency_percent:'40',min_trading_days:5,reset_hour_utc:22,breach_on_touch:false}]
];
function firstCall(key,scopes){
 const allowed=Array.isArray(scopes)?scopes:SCOPES.map(([s])=>s),pick=FIRST_CALL.find(([s])=>allowed.includes(s)&&scopeAvailable(s))||FIRST_CALL[0];
 const [,method,path,body]=pick,q=s=>"'"+String(s).replace(/'/g,"'\\''")+"'";
 return ['curl -sS'+(method==='GET'?'':' -X POST')+' '+q(endpoint+path),'  -H '+q('Authorization: Bearer '+key),...(body?['  -H '+q('Content-Type: application/json'),'  -d '+q(JSON.stringify(body))]:[])].join(' \\\n');
}
async function copyText(text,label){
 const status=$('#copy-key-status');
 try{await navigator.clipboard.writeText(text);status.textContent=label+' copied.';}
 catch(e){status.textContent='Copy is blocked here. Select the text and copy it manually.';}
}
function showKey(key,scopes){
 const command=firstCall(key,scopes);
 $('#new-key').value=key;
 $('#first-call').textContent=command;
 $('#first-call-label').textContent=command.includes('ACCOUNT_ID')?
  'Replace ACCOUNT_ID with an account from Accounts & events in this environment.':
  command.includes('/propfirm/rule-sets')?'Running this command creates a sample rule set in this environment.':
  'This command contains your key. Run it only in a private terminal.';
 $('#copy-key-status').textContent='';
 $('#key-dialog').showModal();
}
$('#copy-key').onclick=()=>copyText($('#new-key').value,'Key');
$('#copy-first-call').onclick=()=>copyText($('#first-call').textContent,'Command');
$('#close-key').onclick=()=>$('#key-dialog').close();$('#key-dialog').addEventListener('close',()=>{$('#new-key').value='';$('#first-call').textContent='';$('#copy-key-status').textContent='';});
const params = new URLSearchParams(location.search);
let mode;
const authMessages = {
  'auth/invalid-email':'Enter a valid email address.',
  'auth/invalid-credential':'Check your email and password or use the provider you signed up with.',
  'auth/invalid-login-credentials':'Check your email and password or use your original provider.',
  'auth/wrong-password':'Check your email and password or reset your password.',
  'auth/user-not-found':'Check your sign-in details or create an account.',
  'auth/too-many-requests':'Too many attempts. Wait a few minutes before trying again.',
  'auth/popup-blocked':'Allow pop-ups for FYNX and try again, or sign in by email.',
  'auth/popup-closed-by-user':'The sign-in window closed. Try a regular tab or sign in by email.',
  'auth/missing-initial-state':'Allow site data and start again in a regular tab, or sign in by email.',
  'auth/cancelled-popup-request':'Sign-in was cancelled. Try again when you’re ready.',
  'auth/account-exists-with-different-credential':'Sign in with the provider you used when creating your account.',
  'auth/unauthorized-domain':'Use the official FYNX website to sign in with this provider.',
  'auth/network-request-failed':'Check your connection and allow the sign-in service, then retry.',
  'auth/email-already-in-use':'An account already uses that address. Sign in or reset your password.',
  'auth/web-storage-unsupported':'Allow browser storage for FYNX to keep your session.',
  22: 'FYNX couldn’t save this session. Allow site data and try signing in again.'
};
function displayMode(next){
 mode=['signup','reset'].includes(next)?next:'login';
 const signup=mode==='signup',reset=mode==='reset';
 $('#auth-title').textContent=signup?'Create account':reset?'Reset password':'Sign in';
 $('#auth-description').textContent=signup?'Start with a free workspace. No card required.':reset?'Enter your account email to request a reset link.':'Use your FYNX Finance World account.';
 $('#auth-submit').textContent=reset?'Send reset link':signup?'Create free account':'Sign in';
 $('#signup').textContent=signup||reset?'Back to sign in':'Create account';
 $('#switch-label').textContent=signup?'Already have an account?':reset?'':'New to FYNX?';
 $('#name-field').hidden=$('#password-hint').hidden=!signup;
 $('#display-name').required=signup;
 $('#password-group').hidden=$('#providers').hidden=reset;
 $('#reset-password').hidden=signup;
 $('#password').required=!reset;
 $('#password').autocomplete=signup?'new-password':'current-password';
 $('#password').value='';
 $('#password').type='password';
 $('#show-password').textContent='Show';
 $('#auth-message').hidden=true;
}
displayMode(params.get('mode'));
function changeMode(next){
 displayMode(next);
 const url=new URL(window.location.href);
 if(mode==='login')url.searchParams.delete('mode');else url.searchParams.set('mode',mode);
 window.history.replaceState(null,'',url);
 $(mode==='signup'?'#display-name':'#email').focus();
}
$('#signup').onclick=()=>changeMode(mode==='login'?'signup':'login');
$('#reset-password').onclick=()=>changeMode('reset');
$('#show-password').onclick=()=>{
 const reveal=$('#password').type==='password';
 $('#password').type=reveal?'text':'password';
 $('#show-password').textContent=reveal?'Hide':'Show';
};
function authMessage(text,bad=false){
 const node=$('#auth-message');
 node.textContent=text;node.className=bad?'error':'notice';node.hidden=!text;
}
async function authenticate(action,popup=false){
 if(busy)return;
 busy=true;
 const panel=$('#auth-panel');
 panel.setAttribute('aria-busy','true');
 const buttons=panel.querySelectorAll('button');
 buttons.forEach(b=>b.disabled=true);
 authMessage(mode==='reset'?'Requesting reset link…':'Connecting…');
 try{
  if(mode!=='reset'&&lockedSeconds())throw Error('Too many attempts. Wait '+lockedSeconds()+' seconds or reset your password.');
  if(mode!=='reset')await prepareSignIn({popup});
  await action();
  if(mode!=='reset')clearFailedSignIns();
 }catch(e){
  if(['auth/invalid-credential','auth/wrong-password','auth/user-not-found'].includes(e?.code))noteFailedSignIn();
  authMessage(authMessages[e?.name==='QuotaExceededError'?22:e?.code] || (e.code?'Sign-in failed. Try again or contact support.':e.message),true);
 }finally{busy=false;buttons.forEach(b=>b.disabled=false);panel.removeAttribute('aria-busy');}
}
const workspaceUrl='https://www.fynxfinanceworld.com/api/workspace';
$('#auth-form').onsubmit=e=>{
 e.preventDefault();
 authenticate(async()=>{
  const email=$('#email').value.trim(),password=$('#password').value;
  if(mode==='reset'){
   try{await sendPasswordResetEmail(auth,email,{url:workspaceUrl});}
   catch(e){if(e.code!=='auth/user-not-found')throw e;}
   authMessage('If an account exists, check your inbox and spam folder for the reset link.');
  }else if(mode==='signup'){
   const name=$('#display-name').value.trim();
   const issue=emailProblem(email)||passwordProblem(password,email);
   if(!name||issue)throw Error(issue||'Enter your display name.');
   const {user}=await createUserWithEmailAndPassword(auth,email,password);
   try{await updateProfile(user,{displayName:name});}
   catch{notice('Account created. Set your display name in Profile.',true);}
   try{await sendVerification({sendEmailVerification},user,workspaceUrl);}
   catch{notice('Account created. Use Send verification email to try again.',true);}
  }else await withMfa(()=>signInWithEmailAndPassword(auth,email,password));
 });
};
// Call the provider directly in the click handler, while Safari still has user activation.
$('#google-signin').onclick=()=>authenticate(()=>withMfa(()=>signInWithPopup(auth,new GoogleAuthProvider())),true);
$('#apple-signin').onclick=()=>authenticate(()=>withMfa(()=>signInWithPopup(auth,new OAuthProvider('apple.com'))),true);
$('#verify-email').onclick=()=>task(async()=>{
 const result=await sendVerification({sendEmailVerification},auth.currentUser,workspaceUrl);
 notice(result.sent?'Verification email sent.':'Check your inbox or resend in '+result.wait+' seconds.');
});
$('#refresh-verification').onclick=()=>task(async()=>{const user=auth.currentUser;await reload(user);await user.getIdToken(true);await load();notice(user.emailVerified?'Email verified.':'Your email is still unverified. Open the link in your email first.',!user.emailVerified);});
$('#signout').onclick=()=>task(async()=>{
 await signOut(auth);changeMode('login');
});
$('#environment').onchange=()=>task(async()=>{
 const previous=env;
 $('#panel').inert=true;
 env=$('#environment').value;
 try{await load();}catch(e){env=previous;$('#environment').value=env;throw e;}finally{$('#panel').inert=false;}
});
window.addEventListener('hashchange',()=>{
 if(state&&auth.currentUser){
  notice('');render();
  if(!busy&&location.hash==='#overview')load(location.hash).catch(e=>notice(friendly(e),true));
  $('#panel').focus({preventScroll:true});window.scrollTo(0,0);
 }
});
const friendly=e=>/deadline|timeout|unavailable|network|internal/i.test(String(e?.code||'')+' '+String(e?.message||''))?'The workspace service did not answer in time. Check your connection and select Retry.':(e?.message||'Something went wrong.');
function retryNotice(text){notice(text,true);const b=document.createElement('button');b.type='button';b.className='text-button';b.textContent='Retry';b.onclick=()=>{notice('Opening your workspace…');load().catch(e=>retryNotice(friendly(e)));};$('#notice').append(' ',b);}
// If the saved sign-in cannot be read (private browsing, blocked storage), show the sign-in form instead of waiting forever.
let authSettled=false,slowTimer=0;const initialTimer=setTimeout(()=>{if(!authSettled&&!auth.currentUser){$('#auth-panel').hidden=false;$('#app').hidden=true;notice('');}},8000);
await authPersistenceReady;
onAuthStateChanged(auth,user=>{clearTimeout(initialTimer);authSettled=true;clearWorkspace();
 if(user)(async()=>{
 $('#auth-panel').hidden=true;$('#signout').hidden=false;$('#email').value=$('#display-name').value='';
 $('#auth-message').hidden=true;

 notice('Opening your workspace…');
 clearTimeout(slowTimer);slowTimer=setTimeout(()=>{if(state===null&&auth.currentUser&&$('#notice').className!=='error')notice('Opening your workspace… The first request after a quiet period can take up to 30 seconds.');},7000);
 const returning=params.get('checkout')==='complete',cancelled=params.get('checkout')==='cancelled';
 params.delete('checkout');
 if((returning||cancelled)&&window.location?.href){
  const current=new URL(window.location.href);current.searchParams.delete('checkout');
  window.history.replaceState(null,'',current);
 }
 if(returning){env='live';$('#environment').value='live';}
 await load();
 if(cancelled)notice('Checkout closed. Check Billing & invoices for the current subscription status.');
 if(returning){let summary;for(let attempt=0;attempt<4;attempt++){summary=await bill('summary');if(summary.plan&&summary.plan!=='free')break;if(attempt<3)await new Promise(resolve=>setTimeout(resolve,2000));}await load();if(!auth.currentUser)return;notice(summary.plan&&summary.plan!=='free'?`Payment confirmed. ${(PLANS.find(p=>p[0]===summary.plan)||[0,'API Pro'])[1]} is active in your live environment${summary.plan==='pro'?' with 50,000 live calls per month':''}. Create or use a live API key in API keys.`:'Payment is not confirmed yet. Refresh billing to check again; contact support if you were charged.');}
 })().catch(e=>retryNotice(friendly(e))).finally(()=>clearTimeout(slowTimer));else{$('#auth-panel').hidden=false;$('#app').hidden=true;$('#signout').hidden=true;$('#verification').hidden=true;notice('');}});
