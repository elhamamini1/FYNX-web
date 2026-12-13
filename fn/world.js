/* Public metadata only. No user-selected upstream URLs, account tokens or publisher
   page scraping. Each resource has its own cache and may fail independently. */
'use strict';
const agent = 'FYNXFinanceWorld/1.0 (+https://www.fynxfinanceworld.com/contact)';
const DAY = 86400000;
const pending = new Map(), cache = new Map();
function check(ok) { if (!ok) throw Object.assign(new Error('Invalid parameters'),{status:400}); }
function get(url, seconds) {
  if (cache.get(url)?.until > Date.now()) return Promise.resolve(cache.get(url).value);
  if (pending.has(url)) return pending.get(url);
  const task = (async () => {
    const r = await fetch(url,{headers:{'User-Agent':agent,Accept:'application/json'},signal:AbortSignal.timeout(8500)});
    if (!r.ok) throw new Error('Source unavailable');
    const raw = await r.text();
    if (raw.length > 5e6) throw new Error('Response too large');
    const value = JSON.parse(raw);
    const until = Math.max(Date.now()+seconds*1000,Date.parse(r.headers.get('expires')) || 0);
    if (cache.size >= 64) cache.delete(cache.keys().next().value);
    cache.set(url,{value,until});
    return value;
  })().finally(()=>pending.delete(url));
  pending.set(url,task);
  return task;
}
async function football({league='bl1'}) {
  check(['bl1','bl2','bl3'].includes(league));
  const base='https://api.openligadb.de/';
  const matchday=await get(base+'getmatchdata/'+league,60);
  const season=Number(matchday[0]?.leagueSeason);
  if (!Number.isInteger(season)) throw new Error('Season unavailable');
  const [table,schedule]=await Promise.all(['getbltable','getmatchdata'].map(path=>get(base+path+'/'+league+'/'+season,600).catch(()=>[])));
  const games = new Map();
  for(const m of [...schedule,...matchday]){
    const date=Date.parse(m.matchDateTimeUTC);
    if (!Number.isFinite(date) || !m.team1?.teamName || !m.team2?.teamName) continue;
    const score=m.matchResults?.find(r=>r.resultTypeID===2);
    const goals=m.goals?.at(-1);
    const pair=score?[score.pointsTeam1,score.pointsTeam2]:!m.matchIsFinished&&goals?[goals.scoreTeam1,goals.scoreTeam2]:null;
    games.set(m.matchID,{date,home:m.team1.teamName,away:m.team2.teamName,finished:m.matchIsFinished===true,
      score:pair?.every(Number.isInteger)?pair:null});
  }
  return {competition:matchday[0].leagueName,games:[...games.values()].sort((a,b)=>a.date-b.date),
    table:table.map(t=>[t.teamName,t.matches,t.won,t.draw,t.lost,t.goalDiff,t.points]),asOf:new Date().toISOString()};
}
async function weather({lat,lon,date,kind}) {
  const coord = (s,n) => typeof s==='string' && /^-?\d{1,3}(\.\d{1,4})?$/.test(s) && Math.abs(Number(s))<=n;
  check(coord(lat,90)&&coord(lon,180));
  const base='https://api.met.no/weatherapi/';
  const point='?lat='+Number(lat)+'&lon='+Number(lon);
  if(kind==='sun'){
    check(/^\d{4}-\d\d-\d\d$/.test(date)&&Math.abs(Date.parse(date)-Date.now())<3*DAY);
    return (await get(base+'sunrise/3.0/sun'+point+'&date='+date,21600)).properties;
  }
  if(kind==='alerts'){
    const result=await get('https://api.weather.gov/alerts/active?point='+Number(lat)+','+Number(lon),120);
    return result.features.map(({properties:p})=>({headline:p.headline,description:p.description,expires:p.expires}));
  }
  const {properties:p}=await get(base+'locationforecast/2.0/complete'+point,600);
  const hours=p.timeseries.map(({time,data})=>{
    const current=data.instant.details, period=data.next_1_hours||data.next_6_hours||data.next_12_hours;
    return {time,temp:current.air_temperature,humidity:current.relative_humidity,wind:current.wind_speed,
      icon:period?.summary?.symbol_code,rain:period?.details?.probability_of_precipitation};
  });
  return {hours,updated:p.meta.updated_at};
}
module.exports=async (req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','*');
  if(req.method!=='GET')return res.status(405).end();
  try{
    const q=req.query, kind=q.kind;
    check(['forecast','sun','alerts','football'].includes(kind) && Object.values(q).every(v=>typeof v==='string'&&v.length<50));
    const result=kind==='football'?await football(q):await weather(q);
    const ttl={forecast:600,sun:21600,alerts:120,football:60}[kind];
    res.setHeader('Cache-Control','public, max-age='+Math.min(ttl,60)+', s-maxage='+ttl);
    res.status(200).json(result);
  }catch(e){
    res.setHeader('Cache-Control','no-store');
    res.status(e.status===400?400:503).json({error:e.status===400?'Invalid request':'Source unavailable'});
  }
};
