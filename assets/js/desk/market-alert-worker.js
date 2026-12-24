/* Dedicated opt-in scope. Never intercept navigation or subscribe to push. */
'use strict';
const task='fynx-market-levels';
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
function settings(action){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(task,1);
    req.onupgradeneeded=()=>req.result.createObjectStore('settings');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result,tx=db.transaction('settings','readwrite'),store=tx.objectStore('settings');
      const get=store.get('alerts');
      let result;
      tx.oncomplete=()=>{db.close();resolve(result);};
      tx.onabort=()=>{db.close();reject(tx.error);};
      get.onsuccess=()=>{
        const old=get.result||{rules:{},state:{}};
        result=action(old);
        if(result!==old)store.put(result,'alerts');
      };
    };
  });
}
async function configure(input){
  const rules={};
  for(const [symbol,t] of Object.entries(input||{})){
    if(/^[A-Z0-9.-]{1,16}$/.test(symbol)&&Number.isFinite(t?.price)&&t.price>0&&['above','below'].includes(t.side))rules[symbol]={price:t.price,side:t.side};
  }
  await settings(old=>{
    const state={};
    for(const [s,t] of Object.entries(rules))if(t.price===old.rules[s]?.price&&t.side===old.rules[s]?.side)state[s]=old.state[s];
    return {rules,state};
  });
}
async function check(){
  if(Notification.permission!=='granted')return {denied:true};
  const before=await settings(s=>s);
  if(!Object.keys(before.rules).length)return {idle:true};
  const response=await fetch('https://raw.githubusercontent.com/elhamamini1/FYNX-web/terminal-data/scanner.json',
    {credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(25000)});
  if(!response.ok)throw Error('Snapshot unavailable');
  const scan=await response.json(),matches=[];
  let checked=0;
  const current=await settings(old=>{
    const state={...old.state};
    for(const pool of [scan.stocks,scan.etfs]){
      const at=Date.parse(pool?.asOf),age=Date.now()-at;
      if(!Number.isFinite(at)||age<0||age>36*3600000)continue;
      for(const [s,,price] of pool.rows||[]){
        const t=Object.hasOwn(old.rules,s)&&old.rules[s];
        if(!t||!Number.isFinite(price)||price<=0)continue;
        checked++;
        if(state[s]?.at>=at)continue;
        const met=t.side==='above'?price>=t.price:price<=t.price;
        if(met&&!state[s]?.met)matches.push({s,at,price});
        state[s]={met,at};
      }
    }
    return {rules:old.rules,state};
  });
  if(matches.length){
    const first=matches[0];
    const summary=matches.length===1?first.s+' · $'+first.price+' · '+new Date(first.at).toLocaleString():matches.slice(0,5).map(x=>x.s).join(', ')+(matches.length>5?' and '+(matches.length-5)+' more':'');
    await self.registration.showNotification('FYNX · '+matches.length+' price '+(matches.length===1?'target':'targets')+' met',{
      body:summary+' · Delayed snapshot',tag:task,renotify:true,icon:'/favicon.ico'
    });
  }
  return {checked,total:Object.keys(current.rules).length,alerts:matches.length};
}
self.addEventListener('message',event=>{
  const {type,rules}=event.data||{};
  if(!event.ports[0]||event.origin!==self.location.origin||!['configure','check','stop'].includes(type))return;
  event.waitUntil((async()=>{
    if(type==='stop'){
      await configure({});
      for(const n of await self.registration.getNotifications({tag:task}))n.close();
      return {idle:true};
    }
    if(type==='configure')await configure(rules);
    return check();
  })().then(result=>event.ports[0].postMessage(result),()=>event.ports[0].postMessage({error:true})));
});
self.addEventListener('periodicsync',event=>{if(event.tag===task)event.waitUntil(check());});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/markets/watchlist'));
});
