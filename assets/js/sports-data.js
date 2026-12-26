/* Public sports directory and provider adapters. A missing score is never a zero. */
(function (root) {
  'use strict';
  const leagues = {
    nba:['NBA','basketball/nba'], wnba:['WNBA','basketball/wnba'],
    ncaam:['College basketball · Men','basketball/mens-college-basketball'],
    ncaaw:['College basketball · Women','basketball/womens-college-basketball'],
    nfl:['NFL','football/nfl'], ncaaf:['College football','football/college-football'],
    mlb:['MLB','baseball/mlb'], ncaaBaseball:['College baseball','baseball/college-baseball'],
    nhl:['NHL','hockey/nhl'], collegeHockey:['College hockey','hockey/mens-college-hockey'],
    epl:['Premier League','soccer/eng.1'], mls:['MLS','soccer/usa.1'],
    nwsl:['NWSL','soccer/usa.nwsl'], ucl:['Champions League','soccer/uefa.champions'],
    spain:['La Liga','soccer/esp.1'], italy:['Serie A','soccer/ita.1'], france:['Ligue 1','soccer/fra.1'],
    bl1:['Bundesliga'], bl2:['2. Bundesliga'], bl3:['3. Liga'],
    international:['International friendlies','soccer/fifa.friendly'], fifa:['FIFA World Cup','soccer/fifa.world'],
    atp:['ATP','tennis/atp'], wta:['WTA','tennis/wta'],
    pga:['PGA Tour','golf/pga'], lpga:['LPGA','golf/lpga'],
    ufc:['UFC','mma/ufc'], pfl:['PFL','mma/pfl'], f1:['Formula 1','racing/f1'],
    tests:['World Test Championship','cricket/19430'], ipl:['Indian Premier League','cricket/8048'],
    boxing:['Boxing calendar'], olympics:['Olympic calendar']
  };
  // The example searches are navigation, never prewritten profiles or simulated results.
  const desks = {
    sports:['Scores, schedules and results across sports.',Object.keys(leagues),'Lionel Messi','LeBron James'],
    soccer:['Fixtures, results and club news from domestic and international competitions.',
      ['epl','mls','nwsl','ucl','spain','italy','france','bl1','bl2','bl3','international','fifa'],'Lionel Messi','Alexia Putellas'],
    'american-football':['NFL and college matchups, injuries and roster moves.',['nfl','ncaaf'],'Patrick Mahomes','Josh Allen'],
    basketball:['NBA, WNBA and college games, player news and highlights.',['nba','wnba','ncaam','ncaaw'],'LeBron James','Caitlin Clark'],
    baseball:['Major league and college games, pitching and trades.',['mlb','ncaaBaseball'],'Shohei Ohtani','Aaron Judge'],
    tennis:['Tour draws, match scores and results by set.',['atp','wta'],'Coco Gauff','Carlos Alcaraz'],
    golf:['Tour events, leaderboards and player coverage.',['pga','lpga'],'Rory McIlroy','Nelly Korda'],
    hockey:['NHL and college games, scores and team updates.',['nhl','collegeHockey'],'Connor McDavid','Auston Matthews'],
    boxing:['Selected fight dates, title bouts and ringside reporting.',['boxing'],'Oleksandr Usyk','Katie Taylor'],
    mma:['Fight cards, results and news from the cage.',['ufc','pfl'],'Alex Pereira','Valentina Shevchenko'],
    'formula-1':['Grand Prix weekends, session results and driver news.',['f1'],'Max Verstappen','Lewis Hamilton'],
    motorsport:['Races, teams and drivers from Formula 1 to NASCAR, IndyCar, MotoGP and endurance racing.',['f1'],'Max Verstappen','Kyle Larson'],
    wnba:['Scores, trades and player news from the women’s league.',['wnba'],'A’ja Wilson','Caitlin Clark'],
    cricket:['Test matches, IPL fixtures and innings scores.',['tests','ipl'],'Virat Kohli','Ben Stokes'],
    athletics:['Track, field, marathons and road running, from local races to world championships.',[],'Noah Lyles','Faith Kipyegon'],
    cycling:['Road, track, mountain and cyclo-cross racing, with teams, riders and results.',[],'Tadej Pogačar','Demi Vollering'],
    olympics:['Upcoming Games, athletes and Olympic qualifying news.',['olympics'],'Simone Biles','Katie Ledecky'],
    'college-sports':['College games, postseason results and campus reporting.',['ncaaf','ncaam','ncaaw','ncaaBaseball','collegeHockey'],'Arch Manning','JuJu Watkins'],
    'international-sports':['National teams, global competitions and individual events.',['tests','international','fifa','olympics','atp','wta','f1'],'Kylian Mbappé','Virat Kohli'],
    'sports-business':['Broadcast deals, sponsorships, stadiums and league finances.',[],'NBA','Premier League'],
    transfers:['Trades, signings, loans and free agency. Check the source for confirmation.',[],'Real Madrid','Los Angeles Lakers'],
    'teams-players':['Roster changes, injuries and player profiles across sports.',Object.keys(leagues),'Stephen Curry','Shohei Ohtani'],
    'sports-investment':['Team sales, ownership changes and stadium investment.',[],'Manchester United','Boston Celtics']
  };
  const terms = {
    soccer:/soccer|association football|footballer|football club|football manager/i,
    'american-football':/american football|gridiron|quarterback|wide receiver|running back|nfl/i,
    basketball:/basketball|wnba|nba\b/i, baseball:/baseball|mlb\b/i,
    tennis:/tennis/i, golf:/golf/i, hockey:/ice hockey|nhl\b/i, boxing:/boxer|boxing/i,
    mma:/mixed martial|ufc\b|mma fight/i, 'formula-1':/racing driver|formula (?:1|one)|auto racing|motorsport/i,
    cricket:/cricket/i,
    athletics:/sprinter|runner|marathon|hurdler|track and field|long jump|high jump|pole vault|athletics compet/i, cycling:/cyclist|cycling|bicycle rac/i,
    motorsport:/racing driver|race car driver|formula (?:1|one)|auto racing|motorsport|motorcycle rac|stock car/i, wnba:/basketball|wnba/i
  };
  const normalize = value => String(value || '').normalize('NFKD').replace(/\p{M}/gu,'')
    .toLowerCase().replace(/['’’.]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  function matches(text,query) {
    const key=normalize(query);
    return !!key && (' '+normalize(text)+' ').includes(' '+key+' ');
  }
  function nameMatches(name,query) {
    if(matches(name,query))return true;
    // Allow a shortened given name only alongside the complete surname.
    const [given,...family]=normalize(query).split(' ');
    const [first,...last]=normalize(name).split(' ');
    return given.length>=3 && family.length>0 && first.startsWith(given) && family.join(' ')===last.join(' ');
  }
  function fits(description,desk) {
    return terms[desk] ? terms[desk].test(description) :
      Object.values(terms).some(pattern=>pattern.test(description)) ||
      /sport|athlet|olympi|gymnast|swimmer|wrestler|sprinter|skater|skier|rugby|volleyball|football/i.test(description);
  }
  function safe(value,domains) {
    try {
      const u=new URL(value);
      if(u.protocol==='https:' && !u.username && !u.password && !u.port &&
         domains.some(d=>u.hostname===d || u.hostname.endsWith('.'+d)))return u.href;
    } catch { /* Invalid provider link. */ }
    return '';
  }
  const espnURL = value => safe(value,['espn.com','espn.in','espn.co.uk','espncricinfo.com','cricinfo.com']);
  const athlete = t => t?.team?.displayName || t?.athlete?.displayName;
  function scoreboard(data,key) {
    if(!Array.isArray(data?.events))throw Error('Missing schedule');
    const rows=[];
    for(const event of data.events) {
      const url=espnURL(event.links?.[0]?.href);
      const sport=leagues[key][1].split('/')[0];
      const games=sport==='tennis' ? (event.groupings||[]).flatMap(g=>g.competitions||[]) : event.competitions;
      for(const game of games?.length ? games : [event]) {
        const date=game.date || event.date;
        const state=game.status || event.status || {}, status=state.type || {};
        if(!event.name || !Number.isFinite(Date.parse(date)))continue;
        const done=status.completed===true || (status.state==='post' && status.completed==null);
        const live=status.state==='in' && !done;
        const scheduled=!live && !done;
        const label=status.shortDetail || status.description;
        const phase=scheduled && /^(?:STATUS_SCHEDULED|STATUS_TIME_TBD)$/.test(status.name) ?
          (game.timeValid===false?'Time TBD':'Scheduled') : label || (done?'Final':live?'In progress':'');
        const teams=game.competitors || [];
        const row={date,url,live,phase,lines:[],title:event.name,note:state.summary || '',time:game.timeValid!==false};
        if(sport==='golf' || sport==='racing'){
          if(sport==='racing')row.title+=' · '+(game.type?.abbreviation || 'Race');
          if(sport==='golf')row.time=false;
          if(!scheduled)row.lines=teams.filter(athlete).slice(0,3).map(t=>[athlete(t),sport==='golf'?t.score:t.order?'P'+t.order:'']);
        } else if(teams.length===2 && teams.every(athlete)) {
          row.title=sport==='tennis'||sport==='mma'?event.name:'';
          row.lines=teams.map(t=>{
            let score=t.score;
            if(sport==='tennis')score=t.linescores?.map(s=>s.value).join('  ');
            if(sport==='mma')score=t.winner?'Win':'';
            return [athlete(t), scheduled?'':score,t.winner===true && done];
          });
          if(sport==='mma')row.note=game.type?.abbreviation || '';
          if(sport==='cricket' && !row.note)row.note=game.description;
        }
        // Providers use midnight Eastern as a placeholder when only the date is known.
        if(!row.time)row.date=date.slice(0,10);
        rows.push(row);
      }
    }
    // Keep current contests first, followed by the nearest start or finish.
    return rows.sort((a,b)=>Number(b.live)-Number(a.live) ||
      Math.abs(Date.parse(a.date)-Date.now())-Math.abs(Date.parse(b.date)-Date.now()));
  }
  const olympics=[
    ['Los Angeles 2028','2028-07-14','2028-07-30','https://la28.org/en/games-plan/olympics.html'],
    ['French Alps 2030','2030-02-01','2030-02-17'],
    ['Brisbane 2032','2032-07-23','2032-08-08'],
    ['Salt Lake City 2034','2034-02-10','2034-02-26']
  ].map(([title,date,end,url])=>({title,date,end,url:url||'https://www.olympics.com/ioc/faq/sports-programme-and-results/where-will-the-next-olympic-games-be-held/',phase:'Games dates',lines:[]}));
  // Manually verified ICC archive links supplement the player search where
  // ESPN has no indexed cricket clips. Dates refer to the video publication.
  const cricketClips=[
    ['Virat Kohli','Boundaries from the 2025 Champions Trophy','2025-03-11','tournaments/champions-trophy-2025/videos/every-virat-kohli-boundary-champions-trophy-2025'],
    ['Virat Kohli','Australia vs India','2025-06-04','videos/virat-kohli-wicket-australia-vs-india-x9142'],
    ['Ben Stokes','2022 T20 World Cup highlights','2023-11-15','videos/the-best-of-ben-stokes-icc-men-s-t20wc-2022'],
    ['Ben Stokes','Batting against Australia in 2019','2023-11-10','videos/cwc19-eng-v-aus-ben-stokes-batting-highlights'],
    ['Jasprit Bumrah','Wickets from the 2026 T20 World Cup','2026-03-09','tournaments/mens-t20-world-cup-2026/videos/every-jasprit-bumrah-wicket-t20-world-cup-2026'],
    ['Rohit Sharma','Memories of past T20 World Cups','2026-03-02','tournaments/mens-t20-world-cup-2026/videos/rohit-reveals-his-fondest-memories-of-past-t20-wo'],
    ['Babar Azam','England vs Pakistan','2026-02-24','tournaments/mens-t20-world-cup-2026/videos/babar-azam-wicket-england-vs-pakistan-x5508'],
    ['Ellyse Perry','2026 Women’s T20 World Cup highlights','2026-07-05','tournaments/womens-t20-worldcup-2026/videos/best-of-ellyse-perry-at-women-s-t20wc-2026-aramc']
  ];
  function archivedClips(query,desk) {
    if(terms[desk] && desk!=='cricket')return [];
    return cricketClips.filter(([name])=>matches(name,query)).map(([name,event,publishedAt,path])=>({
      title:name+' · '+event,publishedAt,source:'ICC',url:'https://www.icc-cricket.com/'+path
    }));
  }
  const api={archivedClips,desks,leagues,terms,normalize,matches,nameMatches,fits,safe,espnURL,scoreboard,olympics};
  if(typeof module==='object')module.exports=api;
  else root.FynxSportsData=api;
})(globalThis);
