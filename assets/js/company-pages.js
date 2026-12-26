/* Small helpers for the help, tip, events and graphics pages. Nothing typed here is sent to FYNX by this script. */
(function () {
  'use strict';
  const page = document.querySelector('[data-company-page]')?.dataset.companyPage, $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const read = async url => { const r = await fetch(url, {credentials: 'omit', signal: AbortSignal.timeout(12000)}); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
  const RAW = 'https://raw.githubusercontent.com/elhamamini1/FYNX-web/';

  function help() {
    const input = $('cp-help'), count = $('cp-help-count'), all = [...document.querySelectorAll('#cp-help-list .cp-faq')];
    input.addEventListener('input', () => {
      const terms = input.value.toLowerCase().split(/\s+/).filter(Boolean); let n = 0;
      for (const d of all) { const hit = terms.every(t => d.textContent.toLowerCase().includes(t)); d.hidden = !hit; d.open = hit && terms.length > 0; if (hit) n++; }
      for (const s of document.querySelectorAll('#cp-help-list .cp-section')) s.hidden = !s.querySelector('.cp-faq:not([hidden])');
      count.textContent = !terms.length ? '' : n ? n + (n === 1 ? ' answer' : ' answers') : 'No answer matches. Try another word, or write to us below.';
    });
  }

  function topics() {
    const input = $('cp-topic'), count = $('cp-topic-count'), all = [...document.querySelectorAll('#cp-topic-list li')], letters = document.querySelector('.cp-letters');
    input.addEventListener('input', () => {
      const terms = input.value.toLowerCase().split(/\s+/).filter(Boolean); let n = 0;
      for (const row of all) { const hit = terms.every(t => row.textContent.toLowerCase().includes(t)); row.hidden = !hit; if (hit) n++; }
      for (const s of document.querySelectorAll('#cp-topic-list .cp-section')) s.hidden = !s.querySelector('li:not([hidden])');
      letters.hidden = terms.length > 0;
      count.textContent = !terms.length ? '' : n ? n + (n === 1 ? ' result' : ' results') : 'Nothing matches. Try another word, or use the search at the top of the page.';
    });
  }

  function tip() {
    const form = $('cp-tip'), text = $('tip-text'), link = $('tip-link'), error = $('tip-error'), status = $('tip-status');
    const compose = () => [text.value.trim(), link.value.trim() && 'Link: ' + link.value.trim()].filter(Boolean).join('\n\n');
    function valid() {
      const problem = text.value.trim().length < 20 ? [text, 'Write a sentence or two about what happened.'] : link.value.trim() && !/^https?:\/\/\S+\.\S+/i.test(link.value.trim()) ? [link, 'Check the link. It should start with https://'] : null;
      error.textContent = problem ? problem[1] : ''; for (const f of [text, link]) f.toggleAttribute('aria-invalid', problem?.[0] === f); problem?.[0].focus(); return !problem;
    }
    form.addEventListener('submit', e => {
      e.preventDefault(); if (!valid()) return;
      location.href = 'mailto:fynxteam5@gmail.com?subject=' + encodeURIComponent('Tip: ' + $('tip-topic').value) + '&body=' + encodeURIComponent(compose());
      status.textContent = 'Your email app should open now. If it does not, copy the text and send it to fynxteam5@gmail.com.';
    });
    $('tip-copy').addEventListener('click', async () => {
      if (!valid()) return;
      try { await navigator.clipboard.writeText(compose()); status.textContent = 'Copied. Paste it into an email to fynxteam5@gmail.com.'; } catch { text.select(); status.textContent = 'Select the text and copy it, then send it to fynxteam5@gmail.com.'; }
    });
  }

  async function events() {
    const list = $('cp-events'), status = $('cp-events-status'), now = Date.now(), rows = [];
    const calendar = read(RAW + 'research-data/assets/data/research/calendar.json').catch(() => read('/assets/data/research/calendar.json'));
    const [c, r] = await Promise.allSettled([calendar, read(RAW + 'terminal-data/earnings.json')]);
    if (c.status === 'fulfilled') for (const e of [...(c.value.all || []), ...(c.value.nextWeek || [])]) { const at = Date.parse(e.time); if (at > now && e.impact !== 'low' && e.title) rows.push({at, day: false, tag: String(e.currency || ''), title: e.title, note: [e.forecast && 'Forecast ' + e.forecast, e.previous && 'Previous ' + e.previous].filter(Boolean).join(' · ')}); }
    const today = new Date().toISOString().slice(0, 10);
    if (r.status === 'fulfilled') for (const e of (r.value.events || []).filter(x => x.date >= today).slice(0, 40)) rows.push({at: Date.parse(e.date + 'T12:00:00Z'), day: true, tag: e.symbol, title: e.name + ' reports results', note: e.time === 'Not set' ? '' : e.time});
    const seen = new Set(), next = rows.sort((a, b) => a.at - b.at).filter(x => { const k = x.at + x.tag + x.title; return !seen.has(k) && seen.add(k); }).slice(0, 14);
    const failed = c.status === 'rejected' && r.status === 'rejected';
    status.textContent = failed ? 'The calendar could not be loaded. Open the full calendar below.' : next.length ? 'Times are in your time zone. Dates can change.' : 'Nothing important is listed for the rest of this week. Next week’s dates appear when the sources publish them.';
    list.replaceChildren(...next.map(x => { const li = el('li'), t = el('time', '', new Date(x.at).toLocaleString([], x.day ? {weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC'} : {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'})); t.dateTime = x.day ? new Date(x.at).toISOString().slice(0, 10) : new Date(x.at).toISOString(); li.append(t, el('b', '', x.tag), el('span', '', x.title), el('small', '', x.note)); return li; }));
  }

  function bars(host, rows) {
    if (!rows.length) { host.replaceChildren(el('p', '', 'These figures are not available right now.')); return; }
    const low = Math.min(0, ...rows.map(r => r.value)), high = Math.max(0, ...rows.map(r => r.value)), span = high - low || 1, zero = -low / span * 100;
    host.replaceChildren(...rows.map(r => {
      const row = el('div'), track = el('i'), bar = el('b', r.value < 0 ? 'down' : ''), size = Math.abs(r.value) / span * 100;
      track.setAttribute('aria-hidden', 'true'); track.style.setProperty('--zero', zero + '%'); bar.style.left = (r.value < 0 ? zero - size : zero) + '%'; bar.style.width = size + '%'; track.append(bar);
      row.append(el('span', '', r.name), track, el('strong', r.value > 0 ? 'md-up' : r.value < 0 ? 'md-down' : '', (r.value > 0 ? '+' : r.value < 0 ? '−' : '') + Math.abs(r.value).toFixed(2) + '%')); return row;
    }));
  }
  async function graphics() {
    const C = window.FynxBoardCore, sectors = $('cp-sectors'), year = $('cp-year');
    try {
      const d = await read(RAW + 'terminal-data/boards.json').catch(() => read(RAW + 'terminal-data/markets.json')), rows = Array.isArray(d.items) ? d.items : C.snapshot(d.quotes);
      const pick = (list, key) => list.filter(r => C.finite(r[key])).map(r => ({name: r.name, value: r[key]})).sort((a, b) => b.value - a.value);
      bars(sectors, pick(rows.filter(r => r.group === 'Sector funds'), 'changePercent'));
      bars(year, pick(['^GSPC', '^IXIC', '^FTSE', '^GDAXI', '^N225', '^HSI', 'GC=F', 'CL=F', 'BTC-USD', 'DX-Y.NYB'].map(s => rows.find(r => r.symbol === s)).filter(Boolean), 'ytd'));
    } catch { for (const h of [sectors, year]) h.replaceChildren(el('p', '', 'The figures could not be loaded. Reload the page to try again.')); }
  }
  const tabs = document.querySelector('.md-nav'), here = tabs?.querySelector('[aria-current]');
  if (here) tabs.scrollLeft = here.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - here.offsetWidth) / 2;
  ({help, topics, 'submit-a-tip': tip, events, graphics})[page]?.();
})();
