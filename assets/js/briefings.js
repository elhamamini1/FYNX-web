/* A short, listenable reading list from the same sources and follows as Your News.
   Quick filters do not change the reader's saved topics. */
(function () {
  'use strict';
  const prompts = {
    stocks: {
      title:'What changed in the business?',
      check:'Compare a stock headline with the company’s filing. Find the period, the reported figure and what management expects next.',
      links:[['Research a company','/company'],['Learn to read stocks','/learn/stocks-howto'],['Model a position','/tools/stock'],['Practice in FYNX Practice Trading','https://www.fynxfunded.com/trade/demo']]
    },
    crypto: {
      title:'Which market moved?',
      check:'Identify the venue, time window and whether the report covers spot or perpetual contracts. Compare like with like.',
      links:[['Study crypto markets','/learn/crypto-howto'],['Check fees and risk','/tools/crypto'],['Practice BTC in FYNX Practice Trading','https://www.fynxfunded.com/trade/demo?m=HL%3ABTC']]
    },
    forex: {
      title:'Which currency strengthened?',
      check:'Write down the base and quote currency. Compare the timing of the move with the nearest economic release.',
      links:[['See the economic calendar','/calendar'],['Learn currency pairs','/learn/forex-howto'],['Calculate pip value','/tools/forex'],['Practice EUR/USD in FYNX Practice Trading','https://www.fynxfunded.com/trade/demo?m=FX%3AEURUSD']]
    },
    economics: {
      title:'Which period is being compared?',
      check:'Check whether the figure is monthly or annual, whether the previous figure changed and when the next release is due.',
      links:[['Find the release','/calendar'],['Explore economic indicators','/learn/economy-howto'],['Study past events','/research/studies']]
    },
    finance: {
      title:'Where does the cost show up?',
      check:'Compare the headline rate with the full terms. Look for fees, minimum balances, time limits and eligibility conditions.',
      links:[['Compare financial products','/compare'],['Model deposit interest','/personal-finance/deposit-calculator'],['Discuss fees','/advisor?guide=fees']]
    },
    other: {
      title:'What could change the story?',
      check:'Identify the original source and the period covered. Compare the evidence with a second account before drawing a conclusion.',
      links:[['Review the Morning Note','/research/morning-note'],['Find a market term','/trading-glossary'],['Explore learning paths','/learn/paths']]
    }
  };

  // Use only a supported, explicitly followed instrument. Never infer an order or position.
  function followedMarket(reasons, trade) {
    if (!trade) return null;
    for (const reason of reasons) {
      if (!reason.startsWith('company:')) continue;
      const raw = reason.slice('company:'.length);
      const code = raw === 'CHF=X' ? 'USDCHF' : raw === 'CAD=X' ? 'USDCAD' : raw.replace(/(-USD|=X)$/, '');
      const market = trade.market(code);
      if (market) return market;
    }
    return null;
  }
  function readerLink(href, id) {
    if (typeof href !== 'string' || href.length > 1024 || !/^[a-f0-9]{64}$/.test(id)) return false;
    if (/^\/intelligence\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(href)) return true;
    if (!href.startsWith('/news/article?id=') || href.includes('#')) return false;
    const params = new URLSearchParams(href.slice(href.indexOf('?') + 1));
    return params.get('id') === id && [...params.keys()].every(k =>
      ['id','category','edition','symbol'].includes(k) && params.getAll(k).length === 1);
  }
  function shortlist(rows, limit, now) {
    // Give each desk a place before taking a second report from the same one.
    const seen = new Set(), titles = new Set(), counts = new Map(), ranked = [];
    for (const row of rows.slice().sort((a, b) => a.rank - b.rank || b.time - a.time)) {
      const title = row.title.trim().toLowerCase();
      if (!title || !Number.isFinite(row.time) || row.time > now || now - row.time >= 86400000 ||
          seen.has(row.id) || titles.has(title) || !readerLink(row.href, row.id)) continue;
      seen.add(row.id);
      titles.add(title);
      const order = counts.get(row.desk) || 0;
      counts.set(row.desk, order + 1);
      ranked.push({order, row});
    }
    return ranked.sort((a, b) => a.order - b.order).slice(0, limit).map(r => r.row);
  }
  function reminder(time, now) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return '';
    const day = new Date(now), [hour,minute] = time.split(':').map(Number);
    day.setHours(hour,minute,0,0);
    while (day <= now || [0,6].includes(day.getDay())) day.setDate(day.getDate() + 1);
    const stamp = now.toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/, 'Z');
    const date = [day.getFullYear(), String(day.getMonth()+1).padStart(2,'0'), String(day.getDate()).padStart(2,'0')].join('');
    // Floating local time follows the user's calendar across daylight saving changes.
    return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//FYNX//Briefings//EN','BEGIN:VEVENT',
      'UID:weekday-briefing-' + time.replace(':','') + '@fynxnews.com','DTSTAMP:' + stamp,
      'DTSTART:' + date + 'T' + time.replace(':','') + '00','DURATION:PT10M','RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
      'SUMMARY:FYNX daily briefing','URL:https://fynxnews.com/briefings','DESCRIPTION:Read your briefing at https://fynxnews.com/briefings',
      'END:VEVENT','END:VCALENDAR',''].join('\r\n');
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = {prompts, followedMarket, readerLink, shortlist, reminder};
    return;
  }
  const byId = id => document.getElementById('br-' + id);
  const element = (tag, text) => {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    return el;
  };
  const link = (title, href) => {
    const el = element('a', title);
    el.href = href;
    return el;
  };
  const timestamp = value => new Date(value).toLocaleString([], {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'});
  const prefs = window.FYNXYourNews, feeds = window.FYNXMarketIntelligenceData, reader = window.FYNXNewsReaderData;
  const stories = byId('stories'), listen = byId('listen'), stop = byId('stop'), audioState = byId('audio');
  const synthesis = window.speechSynthesis;
  const localVoice = () => synthesis?.getVoices?.().find(v => v.localService && /^en(-|_|$)/i.test(v.lang));
  let run = 0, feed = 'personal', scope = '', rows = [], visible = [], speaking = null;
  const label = key => prefs.topics.find(t => t.id === key)?.label ||
    prefs.regions.find(t => 'region:' + t.id === key)?.label || prefs.companies.find(t => 'company:' + t.id === key)?.label;

  function listenState() {
    byId('refresh').disabled = !!speaking;
    listen.hidden = stories.getAttribute('aria-busy') === 'true' || !!speaking || !visible.length || !localVoice() || !window.SpeechSynthesisUtterance;
    stop.hidden = !speaking;
  }
  function cancel(message = '') {
    const active = speaking;
    speaking = null;
    if (active) synthesis.cancel();
    stories.querySelector('[aria-current]')?.removeAttribute('aria-current');
    audioState.textContent = message;
    listenState();
  }
  function speak(index) {
    if (index >= visible.length) { cancel('End of briefing.'); return; }
    const item = visible[index], voice = localVoice();
    if (!voice) { cancel('An English device voice is unavailable.'); return; }
    const line = new SpeechSynthesisUtterance(item.source + '. ' + item.title);
    line.voice = voice;
    line.lang = voice.lang;
    line.onend = () => { if (speaking === line) speak(index + 1); };
    line.onerror = () => { if (speaking === line) cancel('Audio stopped. Try again or read the headlines below.'); };
    speaking = line;
    stories.querySelector('[aria-current]')?.removeAttribute('aria-current');
    stories.children[index]?.setAttribute('aria-current','true');
    audioState.textContent = 'Reading headline ' + (index + 1) + ' of ' + visible.length + ' with your device voice.';
    listenState();
    try { synthesis.speak(line); } catch { cancel('Device speech unavailable.'); }
  }
  listen.addEventListener('click', () => speak(0));
  stop.addEventListener('click', () => cancel('Stopped.'));
  synthesis?.addEventListener?.('voiceschanged', listenState);
  window.addEventListener('pagehide', () => cancel());

  function paint() {
    visible = shortlist(rows, Number(byId('limit').value), Date.now());
    cancel();
    stories.replaceChildren(...visible.map(item => {
      const row = element('li'), title = element('h3'), info = element('p');
      title.append(link(item.title, item.href));
      const source = link(item.source + ' ↗', item.url);
      source.target = '_blank';
      source.rel = 'noopener noreferrer';
      const date = element('time', timestamp(item.time));
      date.dateTime = new Date(item.time).toISOString();
      info.append(date, source);
      if (item.cached) info.append(element('span', 'Saved coverage'));
      if (item.market) {
        const practice = link('Practice ' + item.market.code + ' →', window.FynxTrade.destination(item.market.code));
        practice.className = 'br-practice';
        info.append(practice);
      }
      if (item.reason) row.append(element('small', item.reason));
      row.append(title, info);
      return row;
    }));
    const topic = feed === 'personal' ? visible[0]?.desk || prefs?.coveragePlan()?.[0]?.category : feed;
    const prompt = prompts[topic] || prompts.other;
    byId('question').textContent = prompt.title;
    byId('check').textContent = prompt.check;
    byId('resources').replaceChildren(...prompt.links.map(([title, url]) => link(title + ' →', url)));
    byId('print').disabled = !visible.length;
  }

  let reportTurn = 0, horizon = 'day';
  async function recommend() {
    const request = ++reportTurn;
    const host = byId('reports');
    host.replaceChildren(element('li', 'Checking published reports…'));
    const index = await window.FynxResearch?.getIndex();
    if (request !== reportTurn) return;
    const reports = (Array.isArray(index?.reports) ? index.reports : []).filter(item =>
      item?.status === 'published' && typeof item.headline === 'string' && item.headline.trim() &&
      /^(?:morning-note|midday-brief|closing-note|weekly-outlook|monthly-strategy|special-reports)\/\d{4}-\d{2}-\d{2}(?:-[a-z]+)?$/.test(item.id) &&
      item.id.startsWith(item.product + '/') && Date.parse(item.publishedAt) <= Date.now() &&
      Array.isArray(item.symbols) && Array.isArray(item.sectors));
    const symbols = prefs?.getNewsSymbols() || [];
    const picks = window.FynxPersonalNote?.recommend(reports, {symbols, horizon}, 3) || [];
    host.replaceChildren(...picks.map(({r, why}) => {
      const item = element('li');
      const access = r.open ? 'Open report' : 'Member report';
      const date = new Date(r.publishedAt).toLocaleDateString([], {year:'numeric', month:'short', day:'numeric'});
      item.append(element('small', [date, access, why].join(' · ')), link(r.headline, '/research/' + r.id));
      return item;
    }));
    if (!picks.length) host.append(element('li', 'No published reports available. Try the research archive.'));
  }
  byId('period').addEventListener('click', event => {
    const control = event.target.closest('[data-horizon]');
    if (!control || horizon === control.dataset.horizon) return;
    horizon = control.dataset.horizon;
    for (const choice of byId('period').querySelectorAll('button')) choice.setAttribute('aria-pressed', String(choice === control));
    recommend();
  });
  // Load the existing account-aware poll only when requested. Results stay behind its vote gate.
  byId('open-poll').addEventListener('click', async event => {
    const host = document.getElementById('heVote');
    event.currentTarget.disabled = true;
    event.currentTarget.textContent = 'Opening poll…';
    try {
      await import('/assets/js/home-poll.js?v=20261210-vote-markets-1');
      host.querySelector('button')?.focus({preventScroll:true});
    } catch {
      host.replaceChildren(element('p', 'The poll could not load here.'), link('Try the poll in Workspace →', '/home#heVote'));
    }
  });

  async function refresh(force = false) {
    const edition = window.FynxEdition?.get() || 'us';
    const personalized = feed === 'personal';
    const plan = personalized ? prefs?.coveragePlan() || [] : [{category:feed}];
    const key = JSON.stringify([window.FynxAccountSync?.sync?.uid, edition, feed, plan,
      prefs?.getTopics(), prefs?.getRegions(), prefs?.getNewsSymbols()]);
    if (!force && scope === key) return;
    scope = key;
    recommend();
    const turn = ++run;
    const status = byId('status'), empty = byId('empty');
    rows = [];
    stories.setAttribute('aria-busy','false');
    paint();
    empty.hidden = true;
    if (!reader || !feeds || !prefs) {
      status.textContent = 'The newsroom could not load. Reload the page or open the daily edition below.';
      return;
    }
    if (!plan.length) {
      status.textContent = 'Add topics in Edit follows or choose a market above to read it for this visit.';
      return;
    }
    status.textContent = 'Checking sources…';
    stories.setAttribute('aria-busy','true');
    const queue = plan.slice();
    let failed = 0, saved = false, oldest = Infinity;
    const worker = async () => {
      while (queue.length && turn === run) {
        const task = queue.shift(), desk = task.category, requested = task.edition || edition;
        try {
          const result = await feeds.loadHeadlines(desk, {edition:requested, force});
          if (turn !== run) return;
          const checked = Date.parse(result?.fetchedAt);
          if (!['fresh','cached'].includes(result?.status) || !Number.isFinite(checked) || result.edition !== requested) {
            failed++;
            continue;
          }
          oldest = Math.min(oldest, checked);
          const cached = result.status === 'cached' || result.stale || result.partial;
          saved ||= cached;
          for (const item of result.items || []) {
            const url = feeds.safeURL(item.url);
            if (!url || !item.source || !item.title || item.edition !== requested) continue;
            const matches = personalized ? prefs.reasons(item) : [];
            const reasons = matches.map(label).filter(Boolean);
            if (personalized && !reasons.length) continue;
            saved ||= item.sourceCached === true;
            rows.push({id:item.articleId, market:followedMarket(matches, window.FynxTrade), href:reader.href(item), time:Date.parse(item.publishedAt), title:item.title, url,
              rank:item.rank || 1000, source:item.source, desk, reason:reasons.slice(0,3).join(' / '), cached:cached || item.sourceCached});
          }
          if (!visible.length && rows.length) paint();
        } catch { failed++; }
      }
    };
    await Promise.all(Array.from({length:Math.min(3, queue.length)}, worker));
    if (turn !== run) return;
    stories.setAttribute('aria-busy','false');
    paint();
    const total = plan.length;
    status.textContent = [
      failed === total ? 'Sources unavailable' : total === 1 ? 'Feed checked' : (total - failed) + ' of ' + total + ' feeds checked',
      Number.isFinite(oldest) ? (total > 1 ? 'Oldest check ' : '') + timestamp(oldest) : '',
      failed && failed < total ? 'Some sources unavailable' : '',
      saved ? 'Includes saved or partial coverage' : ''
    ].filter(Boolean).join(' · ');
    if (!visible.length) {
      empty.hidden = false;
      empty.textContent = failed === total ? 'Refresh to try again or open the daily edition below.' :
        'No matching verified headlines from the past 24 hours. Try a different topic.';
    }
  }
  byId('desks').addEventListener('click', event => {
    const button = event.target.closest('button[data-feed]');
    if (!button || feed === button.dataset.feed) return;
    feed = button.dataset.feed;
    for (const control of byId('desks').querySelectorAll('button')) control.setAttribute('aria-pressed', String(control === button));
    byId('title').textContent = feed === 'personal' ? 'Your headlines' : button.textContent + ' headlines';
    refresh();
  });
  byId('limit').addEventListener('change', paint);
  byId('refresh').addEventListener('click', () => refresh(true));
  byId('print').addEventListener('click', () => window.print());
  byId('calendar').addEventListener('click', () => {
    const field = byId('time');
    if (!field.reportValidity()) return;
    const body = reminder(field.value, new Date());
    if (!body) return;
    const url = URL.createObjectURL(new Blob([body], {type:'text/calendar;charset=utf-8'}));
    const file = link('Weekday briefing', url);
    file.download = 'fynx-weekday-briefing.ics';
    document.body.append(file);
    file.click();
    file.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  });
  document.addEventListener('fynx:news-preferences-change', () => refresh());
  document.addEventListener('fynx:edition-change', () => refresh());
  refresh();
})();
