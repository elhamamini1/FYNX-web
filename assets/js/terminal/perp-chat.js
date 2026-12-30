/* Terminal member rooms. Drafts exist in this panel only. No profile data or
 * automatic posts. Membership, account identity and ownership are checked server-side. */
window.FynxPerpChat = ctx => {
  'use strict';
  const {host,T,coin} = ctx, {el,btn} = T, plan = window.FYNXPlan;
  const note = text => el('div','pp-note',text);
  const loading = 'Checking room access…', unavailable = 'Member chat is unavailable. Refresh to try again.';
  host.replaceChildren(note(loading));
  if (!plan?.server || !plan.ready) { host.replaceChildren(note('Sign in with full Terminal access to use chat.')); return; }
  const here = el('span');
  const controls = el('div','pp-tools'), votes = el('div','pp-tools'), status = note('');
  const list = el('div','pp-chat-list'), composer = el('div','pp-tools');
  status.setAttribute('role','status'); list.setAttribute('role','log');
  list.style.cssText = 'flex:1 0 75px;min-height:75px;overflow:auto;overflow-wrap:anywhere';
  const prompt = (label, max) => {
    const field = el('input',''); field.type = 'text'; field.maxLength = max;
    field.placeholder = label; field.setAttribute('aria-label',label); field.autocomplete = 'off';
    field.style.minWidth = '8ch'; return field;
  };
  const alias = prompt('Nickname',18), text = prompt('Discuss a market · $BTC links to its chart',280);
  alias.style.width = '13ch'; text.style.flex = '1 1 22ch';
  const button = (caption, click, active) => {
    const b = btn(caption,active ? 'pp-on' : '',click);
    if (active !== undefined) b.setAttribute('aria-pressed',String(active)); return b;
  };
  let room = ctx.state.chatMain ? 'main' : 'perp:' + coin, uid, closed = false, busy = false, version = 0, automatic = false, next = 0;
  function select(selected) {
    if (busy || selected === room) return;
    automatic = false; here.textContent = ''; room = selected; ctx.state.chatMain = room === 'main'; text.value = ''; votes.replaceChildren(); list.replaceChildren(); request('read');
  }
  function toolbar() {
    controls.replaceChildren(button('Main',() => select('main'),room === 'main'),button(coin,() => select('perp:' + coin),room !== 'main'),
      button('Refresh',() => request('read')),button(automatic ? 'Leave' : 'Join',() => request(automatic ? 'leave' : 'join'),automatic),here);
  }
  // Attach only current streaming marks. Retain clickable symbols when a quote goes stale.
  const format = new Intl.NumberFormat('en-US',{maximumSignificantDigits:6});
  function marks() {
    const fresh = ctx.feed.status()==='Streaming';
    for (const b of list.querySelectorAll('[data-chat-symbol]')) {
      const symbol=b.dataset.chatSymbol, price=fresh && ctx.feed.get(symbol)?.price;
      const caption=b.dataset.ticker+(price>0?' · '+format.format(price):'');
      if(b.textContent!==caption)b.textContent=caption;
    }
  }
  function display(result) {
    here.textContent = result.active + ' active · last 2 min';
    const count = result.counts.bull + result.counts.bear;
    votes.replaceChildren(el('span','',room === 'main' ? 'Market' : coin));
    for (const choice of ['bull','bear']) {
      const selected = result.vote === choice, total = result.counts[choice];
      const title = (choice === 'bull' ? 'Bull' : 'Bear') + (count ? ' ' + Math.round(100 * total/count) + '%' : '');
      const b = button(title,() => request('vote',{vote:selected ? null : choice}), selected);
      b.title = selected ? 'Remove your vote' : 'Vote ' + choice; votes.append(b);
    }
    votes.append(el('span','',count + (count === 1 ? ' vote' : ' votes') + ' · ' + result.day + ' UTC'));
    const atEnd = list.scrollTop + list.clientHeight >= list.scrollHeight - 15;
    list.setAttribute('aria-label','Messages in ' + room);
    list.replaceChildren();
    if (!result.messages.length) list.append(note('No messages in this room in the past day.'));
    for (const m of result.messages) {
      const line = el('div',''), time = el('time','',new Date(m.at).toISOString().slice(11,16));
      line.style.cssText = 'padding:5px 7px;line-height:1.6;border-bottom:1px solid var(--pp-line);white-space:normal';
      time.dateTime = new Date(m.at).toISOString(); time.title = time.dateTime; time.style.color = 'var(--pp-muted)';
      line.append(time,' ',el('b',m.mine ? 'pp-up' : '',m.by),' ');
      for (const token of m.text.split(/(\$[A-Za-z0-9][A-Za-z0-9&_:.-]{0,46})/g)) {
        const ticker = token.replace(/[.:-]+$/,'');
        const symbol = ticker.startsWith('$') && ctx.resolve(ticker.slice(1));
        if (symbol) {
          const quote=button(ticker,() => ctx.open('GP',symbol));
          quote.dataset.chatSymbol=symbol; quote.dataset.ticker=ticker; quote.title=symbol+' perpetual mark · Open chart';
          line.append(quote,token.slice(ticker.length));
        }
        else line.append(token);
      }
      if (m.mine) line.append(' ',button('Remove',() => request('delete',{id:m.id})));
      list.append(line);
    }
    marks();
    if (atEnd) list.scrollTop = list.scrollHeight;
    status.textContent = 'Updated ' + new Date(result.asOf).toISOString().slice(11,19) + ' UTC · member opinions';
  }
  async function request(op, extra = {}) {
    if (closed || !uid || busy) return;
    busy = true;
    const revision = version;
    toolbar();
    for (const b of host.querySelectorAll('button,input')) b.disabled = true;
    status.textContent = op === 'post' ? 'Posting…' : 'Updating…';
    try {
      const result = await plan.server({action:'terminalRoom', accountUid:uid, room, op, ...extra});
      if (closed || version !== revision || result?.room !== room) return;
      if (op === 'post') text.value = '';
      if (op === 'leave' || op === 'join') { automatic = op === 'join'; toolbar(); }
      display(result);
    } catch (error) {
      if (closed || version !== revision) return;
      if (['unauthenticated','permission-denied'].includes(error.code)) { reset(); host.replaceChildren(note('Reopen chat with a verified full Terminal membership.')); return; }
      status.textContent = ['resource-exhausted','invalid-argument','failed-precondition'].includes(error.code) &&
        !/unknown action/i.test(error.message) ? error.message : unavailable;
      if (op === 'post') status.textContent += ' Check the room before posting again.';
      automatic = false; toolbar();
    } finally {
      if (!closed && version === revision) {
        busy = false; next = Date.now() + 60000;
        for (const b of host.querySelectorAll('button,input')) b.disabled = false;
      }
    }
  }
  const send = button('Post',() => {
    if (!text.value.trim() || !alias.value.trim()) { status.textContent = 'Enter a nickname and a message to post.'; return; }
    request('post',{alias:alias.value,text:text.value,publish:true});
  });
  composer.append(alias,text,send);
  // Refresh is opt-in, bounded and paused in hidden tabs. Never resend a write.
  const untick = ctx.onTick(() => {
    if (closed || document.hidden || !host.isConnected || !host.getClientRects().length) return;
    marks();
    if (automatic && Date.now() >= next) request('join');
  });
  function reset() {
    version++; uid = null; busy = automatic = false; text.value = alias.value = '';
    votes.replaceChildren(); list.replaceChildren(); controls.replaceChildren(); status.textContent = here.textContent = '';
  }
  function account(account) {
    if (closed) return;
    if (!account?.uid || !account.verified || account.access?.terminal !== 'full') {
      reset(); host.replaceChildren(note(account?.checking ? loading : 'Sign in with a verified full Terminal membership to use chat.')); return;
    }
    if (account.uid === uid) return;
    reset(); uid = account.uid;
    host.replaceChildren(controls,votes,list,status,composer,
      note('Join to count as active and refresh every minute. Post shares your nickname and message with members. The latest 50 posts from 24h are visible. No links, personal details or wallet addresses.'));
    request('read');
  }
  let updated = false;
  const stop = plan.onChange?.(value => { updated = true; account(value); });
  plan.ready().then(value => { if (!updated) account(value); }).catch(() => { if (!closed) host.replaceChildren(note(unavailable)); });
  return () => { closed = true; stop?.(); untick?.(); reset(); };
};
