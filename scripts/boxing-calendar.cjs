'use strict';
// The iCalendar feed is public but does not support cross-origin browser requests.
// Retain only the fight names, dates and links, respecting its six-hour refresh interval.
const fs=require('node:fs');
const path=require('node:path');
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
function readCalendar(file) {
  try {
    const data=JSON.parse(fs.readFileSync(file,'utf8'));
    if(data.source===source && Number.isFinite(Date.parse(data.fetchedAt)) &&
       Array.isArray(data.events) && data.events.length && data.events.every(event=>
         typeof event.title==='string' && event.title.trim() && Number.isFinite(Date.parse(event.date)) &&
         /^https:\/\/www\.cageside\.nl\/event\/[a-z0-9-]+$/.test(event.url)))return data;
  } catch { /* A data branch may not have a previous copy yet. */ }
}
async function refresh(target,previous,request=fetch) {
  let saved=readCalendar(previous);
  if(!saved || Date.now()-Date.parse(saved.fetchedAt)>=21600000) {
    try {
      const response=await request(source,{
        headers:{Accept:'text/calendar','User-Agent':'FYNXNews/1.0 (+https://fynxnews.com/news/boxing)'},
        signal:AbortSignal.timeout(10000)
      });
      if(!response.ok)throw Error('Calendar returned HTTP '+response.status);
      const events=parse(await response.text());
      if(!events.length)throw Error('No scheduled fights returned');
      saved={source,fetchedAt:new Date().toISOString(),events};
    } catch(error) {
      // The first publication and recovery from an incomplete branch must
      // work even if the provider is unavailable to the scheduled runner.
      saved ??= readCalendar(path.join(__dirname,'../assets/world/boxing.json'));
      if(!saved)throw error;
      saved.stale=true;
      console.warn('::warning::'+error.message+'. Keeping boxing calendar from '+saved.fetchedAt);
    }
  }
  fs.writeFileSync(target,JSON.stringify(saved,null,2)+'\n');
  console.log('Boxing calendar:',saved.events.length,'entries from',saved.fetchedAt);
}
if(require.main===module)refresh(...process.argv.slice(2));
module.exports={parse,refresh};
