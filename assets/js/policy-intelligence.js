/* FYNX Global Monetary Policy Intelligence (newsroom "Policy moves" section, beside the Central Bank Monitor).
 * Complements the monitor's rate cards with what it does not show:
 *   - the next scheduled decision for every major central bank (official calendars, assets/data/macro/central-banks.json),
 *     plus the People's Bank of China's monthly Loan Prime Rate fixing
 *   - the outcome of each bank's latest decision, derived only from published policy-rate observations
 *     (BIS daily series in macro-data/desk.json against the BIS month-end series in terminal-data/policy.json)
 *   - the previous rate level and each bank's official inflation target
 *   - scheduled central bank speeches and press events from the FYNX economic calendar snapshot
 * Nothing is estimated: a result that is not in the data yet says so and links to the bank's own statement. */
(function (root) {
  'use strict';
  const SCHEDULE = '/assets/data/macro/central-banks.json';
  const POLICY = 'https://raw.githubusercontent.com/EA-LA/FYNX-web/terminal-data/policy.json';
  const DESK = 'https://raw.githubusercontent.com/EA-LA/FYNX-web/macro-data/desk.json';
  const DAY = 86400000;
  // Official inflation objectives, checked 2026-12-20 against each institution's published framework.
  const TARGETS = {
    US: {text: '2% (PCE, longer run)', url: 'https://www.federalreserve.gov/monetarypolicy.htm'},
    XM: {text: '2% (HICP, medium term)', url: 'https://www.ecb.europa.eu/mopo/strategy/html/index.en.html'},
    GB: {text: '2% (CPI)', url: 'https://www.bankofengland.co.uk/monetary-policy'},
    JP: {text: '2% (CPI)', url: 'https://www.boj.or.jp/en/mopo/index.htm'},
    CA: {text: '2% (CPI, 1–3% range)', url: 'https://www.bankofcanada.ca/core-functions/monetary-policy/'},
    AU: {text: '2–3% (CPI)', url: 'https://www.rba.gov.au/inflation/inflation-target.html'},
    NZ: {text: '1–3% (CPI, 2% midpoint)', url: 'https://www.rbnz.govt.nz/monetary-policy'},
    CH: {text: 'Below 2% (CPI)', url: 'https://www.snb.ch/en/the-snb/mandates-goals/monetary-policy'},
    CN: {text: 'Around 2% (CPI, 2026 government target)', url: 'https://english.shanghai.gov.cn/en-Latest-WhatsNew/20260305/9a66991969a5454d99efe5e8f40fa976.html'}
  };
  const REGION = {US: 'us', CA: 'us', XM: 'europe', GB: 'europe', CH: 'europe', JP: 'japan', AU: 'asia', NZ: 'asia', CN: 'asia'};
  const PBOC = {area: 'CN', short: 'PBoC', name: "People's Bank of China", instrument: '1-year Loan Prime Rate', time: '09:00', timeZone: 'Asia/Shanghai',
    calendarURL: 'https://www.chinamoney.com.cn/english/bmklpr', monthly: true};
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const isoDay = t => new Date(t).toISOString().slice(0, 10);
  const fmtDay = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', {weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC'});
  const fmtMonth = ym => new Date(ym + '-15T12:00:00Z').toLocaleDateString('en-US', {month: 'short', year: 'numeric', timeZone: 'UTC'});
  const pct = v => (Math.abs(v * 100 - Math.round(v * 100)) > 1e-9 ? v.toFixed(3) : v.toFixed(2)) + '%';

  async function getJSON(url) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => controller?.abort(), 10000);
    try {
      const res = await fetch(url, {cache: 'no-cache', credentials: 'omit', signal: controller?.signal});
      return res.ok ? await res.json() : null;
    } catch (_) { return null; } finally { clearTimeout(timer); }
  }
  // The local clock time of a decision in the reader's own time zone, from the bank's local time.
  function zoned(dateISO, time, timeZone) {
    if (!time || !timeZone) return null;
    const [h, m] = time.split(':').map(Number);
    const guess = Date.UTC(+dateISO.slice(0, 4), +dateISO.slice(5, 7) - 1, +dateISO.slice(8, 10), h, m);
    try {
      const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'}).formatToParts(new Date(guess)).map(p => [p.type, p.value]));
      const asUTC = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
      return new Date(guess - (asUTC - guess));
    } catch (_) { return null; }
  }
  // PBoC: the LPR is published at 09:00 Beijing time on the 20th of each month, postponed when that day is a holiday.
  // A 20th on a weekend moves to the Monday; public holidays can move it further (shown in the note).
  function lprDates(now) {
    const d = new Date(now), out = [];
    for (let i = -1; i <= 1; i++) {
      const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + i, 20));
      while (x.getUTCDay() === 0 || x.getUTCDay() === 6) x.setUTCDate(x.getUTCDate() + 1);
      out.push(isoDay(x));
    }
    return out;
  }
  function decisionsFor(bank, now) {
    const today = isoDay(now);
    const all = bank.monthly ? lprDates(now) : [bank.previous, ...(bank.decisions || [])].filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d || '')).sort();
    return {last: all.filter(d => d <= today).pop() || null, next: all.find(d => d > today) || null};
  }
  // Outcome of the latest decision from published rate observations only.
  function outcome(area, lastDecision, policy, desk) {
    const series = policy?.areas?.[area]?.history;
    const daily = desk?.rates?.rows?.find(r => r.area === area && Number.isFinite(r.value) && /^\d{4}-\d{2}-\d{2}$/.test(r.observationDate || ''));
    if (!Array.isArray(series) || !series.length) return null;
    const monthly = series.filter(p => Array.isArray(p) && /^\d{4}-\d{2}$/.test(p[0]) && Number.isFinite(p[1]));
    const latestMonthly = monthly[monthly.length - 1];
    const current = daily && daily.observationDate.slice(0, 7) > latestMonthly[0] ? {value: daily.value, asOf: daily.observationDate} : {value: latestMonthly[1], asOf: latestMonthly[0]};
    // Rate in force before the latest decision: the month-end value of the month before the decision.
    let previous = null, change = null;
    if (lastDecision) {
      const before = monthly.filter(p => p[0] < lastDecision.slice(0, 7)).pop();
      // A daily observation must be on or after the decision day; a month-end value covers decisions in that month.
      const observedAfter = current.asOf.length === 10 ? current.asOf >= lastDecision : current.asOf >= lastDecision.slice(0, 7);
      if (before && observedAfter) { previous = before[1]; change = Math.round((current.value - before[1]) * 100); }
    }
    // Last level different from today's, for the "previous rate" column.
    let prior = null;
    for (let i = monthly.length - 1; i >= 0; i--) if (monthly[i][1] !== current.value) { prior = {value: monthly[i][1], month: monthly[i][0]}; break; }
    return {current, change, previous, prior};
  }
  function speeches(desk, now) {
    const events = desk?.events?.events;
    if (!Array.isArray(events)) return [];
    const words = /\b(speaks|speech|testif(?:y|ies)|press conference|monetary policy (?:statement|report|summary)|minutes|policy decision|rate statement|governor|chair)\b/i;
    return events.filter(e => e && typeof e.title === 'string' && words.test(e.title) && Number.isFinite(Date.parse(e.time)) && Date.parse(e.time) > now - 3600000)
      .sort((a, b) => Date.parse(a.time) - Date.parse(b.time)).slice(0, 6);
  }
  const api = {decisionsFor, outcome, zoned, lprDates, speeches, pct};
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.FynxPolicyIntel = api;
  const host = root.document?.querySelector('[data-policy-intel]');
  if (!host) return;
  let region = 'all', model = null;
  function draw() {
    if (!model) return;
    const now = Date.now();
    const rows = model.banks.filter(b => region === 'all' || REGION[b.area] === region || (region === 'us' && b.area === 'CA'));
    const upcoming = rows.map(b => ({b, ...decisionsFor(b, now)})).filter(r => r.next).sort((a, b) => a.next.localeCompare(b.next));
    const local = d => d ? d.toLocaleString(undefined, {hour: 'numeric', minute: '2-digit', timeZoneName: 'short'}) : '';
    const nextRows = upcoming.map(({b, next}) => {
      const at = zoned(next, b.time, b.timeZone), days = Math.ceil((Date.parse(next + 'T00:00:00Z') - Date.parse(isoDay(now) + 'T00:00:00Z')) / DAY);
      const when = b.monthly ? '09:00 Beijing · moves if a holiday' : at ? `${b.time} ${b.timeZone.split('/').pop().replace('_', ' ')}` : 'time set by the bank';
      const detail = b.monthly ? 'Loan Prime Rate fixing, 20th of each month (next business day after a weekend or holiday)' : at ? `${local(at)} your time` : (b.timeNote || '');
      return `<li title="${esc(b.name + (detail ? ' · ' + detail : ''))}"><span class="pi-code">${esc(b.short)}</span><span class="pi-when"><b>${esc(fmtDay(next))}</b> <span class="pi-time">${esc(when)}</span></span><span class="pi-in">${days <= 0 ? 'today' : days === 1 ? 'tomorrow' : days + 'd'}</span><a href="${esc(b.calendarURL)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(b.name)} official calendar (opens the bank's site)">↗</a></li>`;
    }).join('');
    const rateRows = rows.map(b => {
      const {last} = decisionsFor(b, now), o = outcome(b.area, last, model.policy, model.desk), t = TARGETS[b.area];
      const shortDay = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
      const result = !last ? '—' : o?.change == null ? `<a href="${esc(b.calendarURL)}" target="_blank" rel="noopener noreferrer" title="No published rate observation after this meeting yet">Pending data ↗</a>`
        : o.change === 0 ? 'Held' : `${o.change > 0 ? 'Raised' : 'Cut'} ${o.change > 0 ? '+' : ''}${o.change} bp`;
      const usRange = b.area === 'US' && Number.isFinite(model.desk?.fed?.effr?.targetFrom) && Number.isFinite(model.desk?.fed?.effr?.targetTo) && o?.current?.asOf?.length === 10
        ? `${model.desk.fed.effr.targetFrom.toFixed(2)}–${model.desk.fed.effr.targetTo.toFixed(2)}%` : null;
      const asOf = o ? (o.current.asOf.length === 10 ? 'as of ' + fmtDay(o.current.asOf) : 'month-end ' + fmtMonth(o.current.asOf)) : '';
      return `<tr><th scope="row" title="${esc(b.name + ' · ' + (b.instrument || ''))}"><span class="pi-code">${esc(b.short)}</span></th>
        <td title="${esc(asOf)}">${o ? `<b>${esc(usRange || pct(o.current.value))}</b>` : '<small>Unavailable</small>'}</td>
        <td title="${esc(o?.prior ? 'Level until ' + fmtMonth(o.prior.month) : '')}">${o?.prior ? esc(pct(o.prior.value)) : '—'}</td>
        <td>${last ? `<span class="pi-result">${result}</span> <span class="pi-date">${esc(shortDay(last))}</span>` : '—'}</td>
        <td>${t ? `<a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">${esc(t.text)}</a>` : '—'}</td></tr>`;
    }).join('');
    const talks = speeches(model.desk, now);
    const talkRows = talks.map(e => `<li><time datetime="${esc(e.time)}">${esc(new Date(e.time).toLocaleString(undefined, {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}))}</time><span>${esc(e.title)}</span><small>${esc(e.currency || '')}${e.impact ? ' · ' + esc(e.impact) + ' impact' : ''}</small></li>`).join('');
    const updated = [model.schedule?.verifiedAt && `schedules verified ${fmtDay(model.schedule.verifiedAt)}`, model.desk?.rates?.retrievedAt && `daily rates retrieved ${new Date(model.desk.rates.retrievedAt).toLocaleString(undefined, {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'})}`, model.policy?.generatedAt && `month-end series updated ${new Date(model.policy.generatedAt).toLocaleDateString(undefined, {month: 'short', day: 'numeric'})}`].filter(Boolean).join(' · ');
    host.innerHTML = `<div class="pi-head"><p class="pi-kicker">Monetary policy intelligence</p><h3 id="fnPolicyIntelTitle">Next decisions, latest outcomes and targets</h3></div>
      <section class="pi-block" aria-label="Upcoming central bank decisions"><h4>Next scheduled decisions</h4>${nextRows ? `<ol class="pi-next">${nextRows}</ol>` : '<p class="pi-note">No scheduled decision in the published calendars for this region.</p>'}</section>
      <section class="pi-block" aria-label="Policy rates, latest decisions and inflation targets"><h4>Rates, latest decision and target</h4>
        <div class="pi-table-wrap"><table class="pi-table"><thead><tr><th scope="col">Bank</th><th scope="col">Policy rate</th><th scope="col">Previous</th><th scope="col">Latest decision</th><th scope="col">Inflation target</th></tr></thead><tbody>${rateRows}</tbody></table></div></section>
      <section class="pi-block" aria-label="Scheduled central bank speeches and statements"><h4>Speeches and statements this week</h4>${talkRows ? `<ol class="pi-talks">${talkRows}</ol>` : '<p class="pi-note">No central bank speech or statement is in this week’s calendar snapshot.</p>'}</section>
      <p class="pi-source">Sources: official meeting calendars (${esc(updated || 'schedules')}); BIS central bank policy rates (daily and month-end); FYNX economic calendar snapshot of ${esc(model.desk?.events?.source || 'scheduled events')}. A decision result appears once a published rate observation follows the meeting. Banks can move between meetings; confirm on each official calendar. <a href="/macro-desk">Macro Desk →</a> <a href="/calendar">Economic calendar →</a></p>`;
  }
  async function start() {
    host.innerHTML = '<p class="pi-note" aria-busy="true">Loading central bank calendars…</p>';
    const [schedule, policy, desk] = await Promise.all([getJSON(SCHEDULE), getJSON(POLICY), getJSON(DESK)]);
    const banks = Array.isArray(schedule?.banks) ? schedule.banks.filter(b => b && /^[A-Z]{2}$/.test(b.area) && typeof b.calendarURL === 'string') : [];
    if (!banks.length) { host.innerHTML = '<p class="pi-note" role="alert">Central bank calendars are unavailable right now. <button type="button" data-pi-retry>Retry</button></p>'; return; }
    model = {schedule, policy, desk, banks: [...banks, ...(policy?.areas?.CN ? [PBOC] : [])]};
    draw();
  }
  document.addEventListener('click', e => {
    if (e.target.closest?.('[data-pi-retry]') && host.contains(e.target)) { start(); return; }
    const b = e.target.closest?.('.fn-world-panel [data-region]');
    if (b) { region = b.dataset.region; draw(); }
  });
  // Countdowns stay correct for a page left open across midnight.
  setInterval(() => { if (document.visibilityState !== 'hidden') draw(); }, 30 * 60000);
  start();
})(typeof window === 'undefined' ? globalThis : window);
