(function () {
  'use strict';
  const T = window.FynxTrade, {el, $, money, pct, stamp, store, getJSON} = window.FynxDesk;
  const q = new URLSearchParams(location.search), preferred = 'fynx.trade.market.v1';
  const select = $('#nt-symbol'), groups = $('#nt-classes'), series = $('#nt-series');
  const preference = () => window.FynxConsent?.allows('personalization') ? store.get(preferred) : null;
  let chosen = T.market(q.get('market')) || T.market(preference()) || T.markets[0];
  const provider = $('#nt-provider').textContent;
  const original = $('#nt-description').textContent;
  let explicit = !!(q.get('market') || preference());
  const links = (text, href) => el('a',{href},text,el('span',{'aria-hidden':true},' ↗'));
  for (const name of new Set(T.markets.map(m => m.group))) {
    groups.append(el('button',{type:'button',onclick:()=>choose(T.markets.find(m=>m.group === name),true)},name));
  }
  function choose(m, remember = false) {
    if (!m) return;
    chosen = m;
    if (remember) {
      explicit = true;
      if (window.FynxConsent?.allows('personalization')) store.set(preferred,m.code);
      const url = new URL(location.href);
      url.searchParams.set('market',m.code);
      history.replaceState(null,'',url);
    }
    const stock = m.group === 'Stocks', crypto = m.group === 'Crypto', fx = m.group === 'Forex';
    for (const button of groups.children) button.setAttribute('aria-pressed',String(m.group === button.textContent));
    select.replaceChildren(...T.markets.filter(r=>r.group===m.group).map(r=>new Option(r.code,r.code)));
    select.value = m.code;
    $('#nt-selected').textContent = m.label;
    $('#nt-type').textContent = stock ? 'Stock-linked contract' : fx ? 'Currency pair' : m.group + ' contract';
    $('#nt-demo').href = T.destination(m.code);
    const route = new URL(T.destination(m.code));
    $('#nt-login').href = route.origin+'/login?next='+encodeURIComponent(route.pathname+route.search);
    $('#nt-performance').href = route.href+'&panel=portfolio';
    $('#nt-chart').href = T.destination(m.code,'charts');
    $('#nt-paper').href = '/paper-trading' + (stock || crypto ? '?symbol='+m.code+'&kind='+(crypto?'crypto':'stock') : '');
    $('#nt-paper').textContent = stock || crypto ? 'Practice with '+m.code+' →' : 'Practice with shares →';
    const research = stock ? '/tools/research-score?symbol='+m.code : crypto ? '/crypto' : fx ? '/markets/currencies' : '/tools/research-desk';
    const plan = stock ? '/tools/stock' : crypto ? '/tools/crypto' : '/tools/position-size';
    $('#nt-learn-title').textContent = m.label + ' · Practice plan';
    $('#nt-lessons').replaceChildren(links('01  ·  Learn '+m.lesson,'/learn/'+m.lesson+'-howto'),links('02  ·  Research the market',research),links('03  ·  Plan your risk',plan),links('04  ·  Take the quiz','/learn/'+m.lesson+'-quizzes'));
  }
  select.onchange = () => choose(T.market(select.value),true);
  choose(chosen);
  const book = $('#nt-book');
  function showBook(a, type) {
    if (!a || !Number.isFinite(a.cash) || !a.positions || !Array.isArray(a.fills) || !Array.isArray(a.orders)) return false;
    book.replaceChildren(...[['Cash',money(a.cash)],['Holdings',Object.keys(a.positions).length],['Fills',a.fills.length],['Orders',a.orders.length]].map(([name,value])=>el('div',null,el('span',null,name),el('strong',null,value))));
    book.setAttribute('aria-label',type);
    book.prepend(el('small',null,type));
    return true;
  }
  const guest = () => {
    if (!showBook(store.get('fynx.desk.paper.v1'), 'Guest · this browser')) book.textContent = 'New portfolios start with $100,000 virtual cash.';
  };
  let guestVisible = false;
  window.addEventListener('storage',e=>{ if(guestVisible && e.key==='fynx.desk.paper.v1') guest(); });
  window.addEventListener('pageshow',e=>{ if(e.persisted) location.reload(); });
  window.addEventListener('fynx:consent',()=>{ if(!window.FynxConsent?.allows('personalization')) {try {localStorage.removeItem(preferred);} catch {}} });
  // Never forward credentials. Both hosts read the same verified user profile independently.
  import('./trade-account.js?v=20261229-trade-2').then(({observe}) => {
    let generation = 0, stopDemo;
    observe(async session => {
      stopDemo?.();
      accountChanged(session);
      const current = ++generation;
      $('#nt-description').textContent = original;
      $('#nt-provider').textContent = provider;
      $('#nt-balance').textContent = '$100,000';
      $('#nt-demo').textContent = 'Start with email ↗';
      if (!explicit) choose(T.markets[0]);
      guestVisible = !session;
      if (!session) { guest(); return; }
      book.textContent = 'Checking your saved paper account…';
      $('#nt-balance').textContent = 'Checking demo…';
      $('#nt-description').textContent = 'Checking for your saved practice account.';
      $('#nt-provider').textContent = 'Use the same FYNX account if the terminal on fynxfunded.com asks you to sign in. No deposits or withdrawals.';
      stopDemo = session.followDemo((raw,failed) => {
        if (current !== generation || !session.active()) return;
        const summary = T.demoSummary(raw);
        if (summary) {
          $('#nt-balance').textContent = money(summary.balance);
          const positions = summary.positions+(summary.positions===1?' position':' positions');
          const orders = summary.orders+(summary.orders===1?' order':' orders');
          $('#nt-description').textContent = 'Saved demo balance · '+positions+' · '+orders+'. Excludes open profit or loss. Saved '+stamp(new Date(summary.updated).toISOString())+'.';
          $('#nt-demo').textContent = 'Continue demo ↗';
          if (!explicit) {
            const watch = JSON.parse(raw).watch;
            if (Array.isArray(watch)) choose(T.markets.find(m=>watch.includes(m.id)));
          }
        } else if (failed || raw != null) {
          $('#nt-balance').textContent = 'Demo account';
          $('#nt-description').textContent = 'Saved balance unavailable here. Open the terminal to check your demo.';
          $('#nt-demo').textContent = 'Open demo ↗';
        } else {
          $('#nt-balance').textContent = '$100,000';
          $('#nt-description').textContent = 'Start a new demo with virtual cash. Use this same verified email on each device.';
          $('#nt-demo').textContent = 'Open demo ↗';
        }
      });
      try {
        const shares = await session.load();
        if (current !== generation || !session.active()) return;
        if (!showBook(shares?.account,'Saved paper portfolio')) book.textContent = 'Open a separate paper account with $100,000 virtual cash.';
      } catch {
        if (current === generation && session.active()) book.textContent = 'Could not load your account. Your saved balance is unchanged.';
      }
    });
  }).catch(()=>{ book.textContent='Open the paper portfolio to view saved practice trades.'; });
  const invite = T.challenge(location.hash);
  for (const [symbol,label] of Object.entries(T.series)) series.add(new Option(label,symbol));
  series.value = invite?.symbol || chosen.replay;
  let moves = '', bars, opponent, run = 0, symbol;
  const copy = $('#nt-copy'), result = $('#nt-result'), ledger = $('#nt-ledger'), buttons = $('#nt-moves');
  // Invite URLs carry only a random room id in the fragment. Scores are
  // recomputed from the same archive for all players, including the host.
  let account, room, pending = false, epoch = 0, inviteId = T.roomId(location.hash);
  const note = $('#nt-room-note'), rank = $('#nt-rank'), inviteField = $('#nt-room-url');
  const create = $('#nt-room-create'), submit = $('#nt-room-submit'), share = $('#nt-room-copy');
  const refresh = $('#nt-room-reload'), login = $('#nt-room-login');
  function paint(message) {
    const done = moves.length === T.rounds;
    login.hidden = !!account;
    create.hidden = !(account && done && !inviteId);
    refresh.hidden = !(account && inviteId);
    submit.hidden = !(room && bars && done && !room.player && room.entries.length<32);
    share.hidden = !room;
    for(const button of [create,submit,refresh,share,series,$('#nt-again')]) button.disabled=pending;
    rank.replaceChildren();
    if(room && bars && room.day===bars[T.lookback-1].time.slice(0,10) && room.symbol===symbol){
      const rows=T.standings(bars,room.entries);
      for(const p of rows) rank.append(el('div',{class:'nt-place'},
        el('b',null,'#'+p.rank),el(p.player===room.player?'b':'span',null,'Player '+p.player+(p.player===room.player?' · You':'')),el('strong',null,money(p.cents/100))));
      const expires = new Date(room.createdAt.toMillis()+7*86400000).toLocaleString();
      note.textContent=message || (room.player ? 'Your entry is locked. ' : room.entries.length>=32 ? 'The league is full. ' : done ? 'Enter this result once to rank it. ' : 'Complete this replay to compete. ')+rows.length+' of 32 · Ends '+expires+'.';
    } else note.textContent=message || (inviteId ? 'Sign in with a verified account, then return to this tab to play.' : !done ? 'Finish the ten sessions to create a league with your friends.' : account ? 'Create a league and enter your result, then share the link.' : 'Sign in and return to this tab to create a league, or use the challenge link above without signing in.');
  }
  async function playRoom(enter=false){
    if(!account || pending || (!enter && !inviteId)) return;
    const token=++epoch, current=account;
    pending=true;
    paint(enter?'Saving entry…':'Checking standings…');
    try {
      if(enter){
        if(!bars || moves.length!==10) throw Error('Incomplete.');
        const id=await current.enterLeague({id:inviteId,symbol,day:bars[T.lookback-1].time.slice(0,10),moves});
        if(token!==epoch || !current.active())return;
        inviteId=id;
        history.replaceState(null,'','#league/'+id);
      }
      const data=await current.league(inviteId);
      if(token!==epoch || !current.active()) return;
      if(!room && !enter){
        if(!Object.hasOwn(T.series,data.symbol)) throw Error('Invalid league.');
        series.value=data.symbol;
        await start({day:data.day,room:true});
        if(token!==epoch || !current.active())return;
        if(!bars)throw Error('Archive missing.');
        if(data.player) {moves=data.entries[data.player-1];draw();}
        $('#games').scrollIntoView();
      }
      room=data;
      pending=false;
      paint();
    }catch {
      if(token!==epoch)return;
      pending=false;
      paint(enter?'Entry could not be confirmed. Refresh the standings or try again.':'League unavailable. Check the link, connection and seven-day time limit.');
    }
  }
  function accountChanged(session) {
    ++epoch;
    account=session;
    pending=false;
    if(room || inviteId) {
      room=null;
      ++run;bars=null;moves='';
      buttons.hidden=copy.hidden=$('#nt-link').hidden=true;
      $('#nt-plot').replaceChildren(); ledger.replaceChildren();
      for (const key of ['period','value','last','share']) $('#nt-'+key).textContent='';
      result.textContent='Open this league with a verified account or choose New game.';
    }
    inviteField.hidden=true;inviteField.value='';
    paint();
    if(inviteId && session) playRoom();
  }
  function leaveRoom() {
    ++epoch; room=null; inviteId=null; pending=false;inviteField.hidden=true;inviteField.value='';
    if(location.hash.startsWith('#league/'))history.replaceState(null,'','#games');
  }
  create.onclick=submit.onclick=()=>playRoom(true);
  refresh.onclick=()=>playRoom();
  share.onclick=async()=>{
    if(!room) return;
    const link=location.origin+'/trade#league/'+room.id;
    try {await navigator.clipboard.writeText(link);note.textContent='League invite copied.';}
    catch {inviteField.value=link;inviteField.hidden=false;inviteField.select();note.textContent='Copy this link to invite players.';}
  };
  function drawChart(points) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 620 178');
    svg.setAttribute('role','img');
    svg.setAttribute('aria-label','Historical closing prices, '+points[0].time.slice(0,10)+' through '+points.at(-1).time.slice(0,10));
    const line = points.map(b=>b.close), min=Math.min(...line), max=Math.max(...line), range=max-min||1;
    const xy = i => [5+610*i/(line.length-1), 161-146*(line[i]-min)/range];
    const draw=(type,attrs)=>{
      const node=document.createElementNS(svg.namespaceURI,type);
      for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
      svg.append(node);
    };
    for(let y=15;y<175;y+=37) draw('path',{d:'M5 '+y+'H615',stroke:'var(--nt-rule)'});
    if(moves.length) draw('path',{d:'M'+xy(T.lookback-1)[0]+' 0v178',stroke:'var(--nt-muted)','stroke-dasharray':'4 5'});
    const d='M'+line.map((_,i)=>xy(i).join(',')).join('L');
    draw('path',{d:d+'V177H5Z',fill:'currentColor','fill-opacity':.055});
    draw('path',{d,fill:'none',stroke:'currentColor','stroke-width':2.5,'stroke-linejoin':'round'});
    const [cx,cy]=xy(line.length-1);
    draw('circle',{cx,cy,r:5,fill:'currentColor'});
    $('#nt-plot').replaceChildren(svg);
  }
  function draw() {
    const points = bars.slice(0,T.lookback + moves.length), now = points.at(-1), done = moves.length === T.rounds;
    const score = T.score(bars,moves), last = score.turns.at(-1);
    $('#nt-last').textContent = T.series[symbol]+'  ·  '+now.close.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:5});
    $('#nt-period').textContent = now.time.slice(0,10);
    $('#nt-progress').value = moves.length;
    $('#nt-round').textContent = done ? 'Final value' : 'Session '+(moves.length+1)+' of 10';
    $('#nt-value').textContent = money(score.equity);
    drawChart(points);
    buttons.hidden = done;
    copy.hidden = !done;
    result.textContent = last ? 'Market '+pct(last.change*100)+'. Your change '+money(last.gain)+'.' : (opponent?'Challenge accepted. ':'')+'Long if you expect a rise, short for a fall, or stay in cash.';
    paint();
    if (!done) return;
    const other = opponent ? T.score(bars,opponent) : null;
    result.textContent = (other ? 'Friend '+money(other.equity)+' · '+(Math.round(other.equity*100) === Math.round(score.equity*100)?'Tie':score.equity>other.equity?'You won':'Friend won')+'. ' : '')+'Holding throughout '+money(score.hold)+'. Largest decline from peak '+pct(score.drawdown).replace('+','')+'.';
    const names={L:'Long',S:'Short',C:'Cash'};
    ledger.replaceChildren(el('details',null,el('summary',null,'Review all ten sessions'),...score.turns.map((turn,i)=>el('div',{class:'nt-line'},el('span',null,turn.day),el('strong',null,names[turn.move]), el('span',null,money(turn.gain)),...(other?[el('small',null,'Friend · '+names[opponent[i]])]:[])))));
  }
  async function start(invited) {
    if (!invited?.room) leaveRoom();
    const id = ++run;
    symbol = series.value;
    moves=''; bars=null; opponent=invited?.moves;
    paint();
    copy.hidden=buttons.hidden=$('#nt-link').hidden=true;
    $('#nt-progress').value=0;
    $('#nt-round').textContent = 'Session 1 of 10';
    $('#nt-plot').replaceChildren(); ledger.replaceChildren();
    for(const key of ['period','value','share','last']) $('#nt-'+key).textContent='';
    result.textContent='Loading historical closes…';
    if (!invited && location.hash.startsWith('#games/')) history.replaceState(null,'','#games');
    try {
      const data=await getJSON('/assets/data/research/bars/'+symbol+'-D1.json',10000);
      if(id!==run) return;
      bars=T.sample(data,symbol,invited?.day);
      draw();
    } catch {
      if(id===run) result.textContent='Historical prices unavailable for this round. Choose another market or try a new game.';
    }
  }
  buttons.onclick=e=>{
    const move=e.target.dataset.move;
    if (!bars || moves.length >= T.rounds || !['L','S','C'].includes(move)) return;
    moves+=move;
    draw();
    if (moves.length===T.rounds) copy.focus({preventScroll:true});
  };
  copy.onclick=async()=>{
    if(!bars || moves.length!==T.rounds) return;
    const link=location.origin+'/trade#games/'+symbol+'/'+bars[T.lookback-1].time.slice(0,10)+'/'+moves;
    try { await navigator.clipboard.writeText(link); $('#nt-share').textContent='Link copied. It contains only this market, date and ten choices.'; }
    catch { const input=$('#nt-link');input.value=link;input.hidden=false;input.select();$('#nt-share').textContent='Copy this link to share your choices.'; }
  };
  $('#nt-again').onclick=series.onchange=()=>start();
  const showChallenge = () => {
    const incoming = T.roomId(location.hash);
    if(incoming){inviteId=incoming;accountChanged(account);return;}
    const match = T.challenge(location.hash);
    if (match) {series.value=match.symbol;start(match);$('#games').scrollIntoView();}
  };
  window.addEventListener('hashchange',showChallenge);
  if(inviteId) {accountChanged(null);$('#games').scrollIntoView();} else if(invite) showChallenge(); else start();
})();
