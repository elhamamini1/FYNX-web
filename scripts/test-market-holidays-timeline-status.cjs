'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const root=path.join(__dirname,'..'),html=fs.readFileSync(process.env.HOLIDAY_PAGE||path.join(root,'tools/market-holidays.html'),'utf8');
for(const empty of [false,true]) test(empty?'empty filtered month does not imply open markets':'monthly summary tracks rendered events, not annual total',()=>{
 const suffix=empty?'&market=Crypto&status=early':'';
 const d=new JSDOM(html,{url:'https://example.invalid/tools/market-holidays?year=2026'+suffix,runScripts:'outside-only'});
 try{
  const w=d.window,g=id=>w.document.getElementById(id);
  w.eval(fs.readFileSync(path.join(root,'assets/js/exchange-holidays.js'),'utf8'));
  w.eval([...w.document.scripts].find(script=>script.textContent.includes('function renderTimeline(items)')).textContent);
  g('viewTimeline').click();
  const s=g('timelineStatus');a.equal(s?.getAttribute('role'),'status');a.equal(s.getAttribute('aria-atomic'),'true');
  for(const month of ['January','February','March']){
   const count=g('timelineGrid').querySelectorAll('.dayEvent').length;
   a.equal(s.textContent,count?`${count} matching event${count===1?'':'s'} in ${month} 2026.`:`No published events match your filters in ${month} 2026. This does not mean markets are open.`);
   if(empty)a.equal(count,0);
   else a.ok(Number(g('count').textContent)>count);
   g('nextMonth').click();
  }
 }finally{d.window.close();}
});

test('holiday toolbar exposes named filter, export and view groups',()=>{
 const d=new JSDOM(html);
 try {
  const doc=d.window.document;
  for (const [id,label,controls] of [
   ['holidayFilterLabel','Market filters',['impactBtn','upcomingHolidayBtn','clearHolidayFilters']],
   ['holidayExportLabel','Export filtered events',['downloadHolidays','downloadHolidaysCsv']],
   ['holidayViewLabel','View',['viewList','viewTimeline','viewHeatmap']]
  ]) {
   const group=doc.querySelector('[role="group"][aria-labelledby="'+id+'"]');
   a.ok(group,label+' group exists');
   const title=doc.getElementById(id);
   a.equal(title.tagName,'SPAN');
   a.equal(title.textContent,label);
   a.deepEqual([...group.querySelectorAll('button')].map(button=>button.id),controls);
  }
  for (const id of ['regionSel','marketSel','holidayStatusSel','yearSel'])
   a.equal(doc.querySelector('label[for="'+id+'"]').control,doc.getElementById(id));
 } finally {d.window.close();}
});
