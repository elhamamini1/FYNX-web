(function(){
  const print=document.getElementById('print-modeling');
  if(print)print.onclick=()=>window.print();
  const filter=document.getElementById('seminar-filter'),list=document.getElementById('seminar-list');
  if(!list)return;
  const date=t=>new Date(t).toISOString().replace(/[-:]/g,'').replace('.000','');
  const safe=s=>typeof s==='string'&&/^https:\/\//.test(s);
  const field=s=>s.replace(/[\r\n]/g,' ').replace(/[\\,;]/g,'\\$&');
  const node=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;return e;};
  fetch('/assets/data/seminars.json').then(r=>{if(!r.ok)throw Error();return r.json();}).then(rows=>{
    const draw=()=>{
      list.replaceChildren();
      const past=filter.value==='past',seen=new Set();
      for(const r of rows.slice().sort((a,b)=>(past?-1:1)*(Date.parse(a.start)-Date.parse(b.start)))){
        const at=Date.parse(r.start),end=Date.parse(r.end);
        if(!r.verified||!r.title||!r.id||!r.host||!r.subject||seen.has(r.id)||!(end>at)||past!==(end<Date.now())||(!past&&r.status!=='confirmed'))continue;
        seen.add(r.id);
        const block=node('article','');
        block.append(node('h3',r.title),node('p',[r.host,r.subject,r.status,new Date(at).toLocaleString(undefined,{timeZoneName:'short'}),r.speakers,r.points].filter(Boolean).join(' · ')));
        if(r.status!=='cancelled'){
          for(const k of past?['slides','recording','exercise','tool']:['registration']){
            if(!safe(r[k]))continue;
            const a=node('a',k);a.href=r[k];block.append(a,' ');
          }
          if(!past){
            const a=node('a','Add to calendar');
            a.download='FYNX.ics';
            const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//FYNX//Education//EN','BEGIN:VEVENT','UID:'+field(r.id)+'@fynxnews.com','DTSTAMP:'+date(Date.now()),'DTSTART:'+date(at),'DTEND:'+date(end),'SUMMARY:'+field(r.title),'END:VEVENT','END:VCALENDAR',''];
            a.href='data:text/calendar;charset=utf-8,'+encodeURIComponent(lines.join('\r\n'));block.append(a);
          }
        }
        list.append(block);
      }
      if(!list.childElementCount)list.textContent=past?'No archived educational sessions are available.':'No confirmed educational sessions are scheduled.';
    };
    filter.onchange=draw;draw();
  }).catch(()=>{list.textContent='The session calendar could not load. Please reload to retry.';});
})();
const slides=document.getElementById('teach-slides');
if(slides)slides.onclick=async()=>{
  try{
    const r=await fetch('/assets/teaching/harbor.txt');if(!r.ok)throw Error();
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([await r.text()],{type:'text/html'}));
    a.download='Harbor-Tools.html';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  }catch{slides.textContent='Retry teaching slides';}
};
