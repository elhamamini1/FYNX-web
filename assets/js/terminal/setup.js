/* FYNX Terminal plugin: the start-up screen.
 * While the first data loads, six small panels fill in with the real numbers as each feed answers, then the Terminal opens.
 * It never waits longer than nine seconds, can be skipped, and stays away when a link opens a page directly. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push(T => {
  'use strict';
  const main = document.getElementById('fx-main'), S = T.S; if (!main || !S || main.getAttribute('aria-busy') !== 'true' || location.hash.length > 1 || document.getElementById('fx-setup')) return;
  const {el, btn, finite} = T, calm = matchMedia('(prefers-reduced-motion:reduce)').matches, MAX = 9000, born = performance.now();
  const count = (n, one, many = one + 's') => n ? `${n.toLocaleString('en-US')} ${n === 1 ? one : many}` : '';
  const size = v => Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0;
  const pct = s => { const q = T.quoteFor?.(s)?.changePercent; return finite(q) ? T.signed(q, 2, '%') : ''; };
  const ten = () => { const q = S.desk?.liveUS?.quotes?.find(x => x.tenor === '10Y')?.price; return finite(q) ? `US 10-year ${q.toFixed(2)}%` : ''; };
  // [feeds, name, what to show when it arrives]. The text is a real number from the feed, or nothing.
  const STEPS = [
    [['markets', 'quotes'], 'Market prices', () => (p => p ? `S&P 500 ${p}` : count(size(S.mk?.quotes), 'market'))(pct('^GSPC') || pct('SPY'))],
    [['rates'], 'Interest rates', ten],
    [['news'], 'Headlines', () => count(size(S.briefing), 'headline')],
    [['calendar'], 'Economic calendar', () => count(size(S.calendar?.events || S.calendar), 'event')],
    [['options'], 'Options', () => count(size(S.opts?.underlyings || S.opts?.symbols), 'market')],
    [['edge'], 'Currencies', () => (p => p ? `EUR/USD ${p}` : '')(pct('EURUSD=X'))]
  ];
  const box = el('div'); box.id = 'fx-setup'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); if (calm) box.classList.add('calm');
  const card = el('div', 'fxs-in'), logo = document.createElement('img'); logo.src = '/apple-touch-icon.png'; logo.alt = ''; logo.width = logo.height = 44;
  const first = String(window.FynxTerminalUser || '').trim().split(/\s+/)[0].slice(0, 24), h = el('h1', '', first ? `Welcome, ${first}` : 'Welcome to FYNX Terminal'), p = el('p', '', 'Setting up your Terminal');
  const grid = el('div', 'fxs-grid'); grid.setAttribute('aria-hidden', 'true');
  const tiles = STEPS.map(([, name]) => { const t = el('div', 'fxs-t'), v = el('b', '', ''), g = el('i'); t.append(el('span', '', name), v, g); grid.append(t); return {t, v}; });
  const bar = el('div', 'fxs-bar'), fill = el('i'); bar.append(fill); const skip = btn('Open now', 'fxs-skip', () => finish()); skip.style.visibility = 'hidden';
  card.append(logo, h, p, grid, bar, skip); box.append(card); document.body.append(box); document.body.classList.add('fx-setting');
  let over = false, timer = 0;
  function finish() { if (over) return; over = true; clearInterval(timer); document.removeEventListener('keydown', esc, true); document.body.classList.remove('fx-setting'); box.classList.add('out'); setTimeout(() => box.remove(), calm ? 0 : 480); }
  // Someone who starts typing is ready to work: step aside and let the key do its usual job.
  const esc = e => { if (!['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key) && !box.contains(e.target)) finish(); else if (e.key === 'Escape') finish(); }; document.addEventListener('keydown', esc, true);
  function step() {
    const age = performance.now() - born; let n = 0;
    STEPS.forEach(([feeds, , text], i) => {
      const st = feeds.map(f => S.feeds?.[f]), ok = st.some(v => v === true), off = !ok && st.every(v => v === false); if (ok || off) n++;
      const {t, v} = tiles[i]; t.classList.toggle('on', ok); t.classList.toggle('off', off);
      let s = ''; if (ok) try { s = text() || 'Ready'; } catch { s = 'Ready'; } if (off) s = 'Will retry'; if (v.textContent !== s) v.textContent = s;
    });
    const ready = main.getAttribute('aria-busy') === 'false'; fill.style.transform = `scaleX(${ready ? 1 : Math.max(.04, n / STEPS.length * .92)})`;
    if (age > 1800) skip.style.visibility = '';
    if (ready && age > 900) { p.textContent = 'Your Terminal is ready'; skip.style.visibility = 'hidden'; clearInterval(timer); setTimeout(finish, calm ? 0 : 420); }
    else if (age > MAX) finish();
  }
  timer = setInterval(step, 120); step();
});
