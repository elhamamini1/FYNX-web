'use strict';
// The iCalendar feed is public but does not support cross-origin browser requests.
// Retain only the fight names, dates and links, respecting its six-hour refresh interval.
const fs=require('node:fs');
const source='https://www.cageside.nl/calendar/boxing.ics';
function parse(calendar) {
  const events=[];
  for(const event of calendar.replace(/\r?\n[ \t]/g,'').split('BEGIN:VEVENT').slice(1)){
    const title=event.match(/^SUMMARY:(.+)$/m)?.[1]?.trim().replaceAll('\\,',',');
    const url=event.match(/^URL:(https:\/\/www\.cageside\.nl\/event\/[a-z0-9-]+)$/m)?.[1];
    const parts=event.match(/^DTSTART(?:;VALUE=DATE)?:(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)Z)?$/m);
    if(!title || !url || !parts || /^STATUS:CANCELLED/m.test(event))continue;
    const [,y,m,d,h,min,s]=parts;
    const date=y+'-'+m+'-'+d+(h?'T'+h+':'+min+':'+s+'Z':'');
    if(Number.isFinite(Date.parse(date)))events.push({title,date,url});
  }
  return events.slice(0,80);
}
async function refresh(target,previous) {
  let saved;
  try { saved=JSON.parse(fs.readFileSync(previous,'utf8')); } catch { /* first run */ }
  if(!saved?.events?.length || !(Date.now()-Date.parse(saved.fetchedAt)<21600000)) {
    try {
      const response=await fetch(source,{signal:AbortSignal.timeout(10000)});
      if(!response.ok)throw Error('Calendar unavailable');
      const events=parse(await response.text());
      if(!events.length)throw Error('No scheduled fights returned');
      saved={source,fetchedAt:new Date().toISOString(),events};
    } catch(error) { console.warn(error.message); }
  }
  if(saved?.events?.length)fs.writeFileSync(target,JSON.stringify(saved,null,2)+'\n');
  else throw Error('No boxing calendar available');
}
if(require.main===module)refresh(...process.argv.slice(2));
module.exports={parse};
