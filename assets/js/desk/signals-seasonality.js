/* /markets/seasonality: how each month went over the past ten years, and this year against the average year. */
(function () {
  'use strict';
  const U = window.FynxSignalsUI; if (!U) return;
  const {S, D, el, finite} = U; let market = 'SPX500', compare = '';
  function grid(s) {
    const full = Math.max(3, S.median(s.cells.map(c => Math.abs(c.value))) * 2.5), cell = (y, m) => s.cells.find(c => c.year === y && c.month === m);
    const td = (v, extra) => el('td', {class: 'md-num', style: U.heat(v, full)}, finite(v) ? U.signed(v, 1, '') : '—', extra);
    return el('div', {class: 'md-scroll sg-table sg-season', tabindex: '0', role: 'region', 'aria-label': 'Monthly change by year'}, el('table', null, el('thead', null, el('tr', null, el('th', {scope: 'col'}, 'Year'), S.MONTHS.map(m => el('th', {scope: 'col', class: 'md-num'}, m)))),
      el('tbody', null, [...s.years].reverse().map(y => el('tr', null, el('th', {scope: 'row'}, String(y)), S.MONTHS.map((_, m) => { const c = cell(y, m); return td(c?.value, c?.partial ? el('small', null, 'so far') : null); })))),
      el('tfoot', null, el('tr', null, el('th', {scope: 'row'}, 'Average'), s.months.map(m => td(m.average))), el('tr', null, el('th', {scope: 'row'}, 'Rose'), s.months.map(m => el('td', {class: 'md-num'}, m.years ? `${m.up} of ${m.years}` : '—'))))));
  }
  function bars(s, now) {
    const top = Math.max(...s.months.map(m => Math.abs(m.average || 0)), .1);
    return el('div', {class: 'sg-months', role: 'img', 'aria-label': 'Average change by month: ' + s.months.map(m => m.name + ' ' + U.signed(m.average, 1)).join(', ')}, s.months.map((m, i) => el('div', {class: i === now ? 'now' : null}, el('span', {class: 'sg-up'}, m.average > 0 ? [el('small', null, U.signed(m.average, 1, '')), el('i', {style: `height:${(m.average / top * 78).toFixed(1)}%`})] : null), el('span', {class: 'sg-down'}, m.average < 0 ? [el('i', {style: `height:${(-m.average / top * 78).toFixed(1)}%`}), el('small', null, U.signed(m.average, 1, ''))] : null), el('b', null, m.name))));
  }
  function draw(s, file) {
    const now = new Date().getUTCMonth(), m = s.months[now], years = [...s.years].reverse().map(String).filter(y => y !== s.current), best = [...s.months].sort((a, b) => b.average - a.average);
    const y = s.paths[s.current], last = y.findLastIndex(finite), gap = last >= 0 ? y[last] - s.average[last] : null, clear = s.months.filter(x => x.clear);
    const fullName = i => new Date(Date.UTC(2024, i, 1)).toLocaleDateString('en-US', {month: 'long', timeZone: 'UTC'}), label = d => new Date('2024-' + d + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
    U.$('sg-body').replaceChildren(
      U.stats([[fullName(now), U.signed(m.average, 1), `Rose in ${m.up} of ${m.years} years`, U.tone(m.average)], ['Best month', fullName(s.months.indexOf(best[0])), U.signed(best[0].average, 1) + ' on average'], ['Weakest month', fullName(s.months.indexOf(best.at(-1))), U.signed(best.at(-1).average, 1) + ' on average'], [s.current + ' so far', U.signed(y[last], 1), finite(gap) ? `${U.signed(gap, 1, ' pts')} against the average year` : '', U.tone(y[last])]]),
      U.section('This year against the average year', null, U.chart({title: `${U.MARKETS[market]} through the year`, labels: s.days.map(label), zero: true, fmt: v => U.signed(v, 1), axis: v => U.signed(v, 0), lines: [{name: s.current, color: U.PALETTE[0], values: y}, {name: `Average of ${s.full[0]} to ${s.full.at(-1)}`, color: U.PALETTE[1], dash: true, values: s.average}, ...(compare && s.paths[compare] ? [{name: compare, color: U.PALETTE[2], values: s.paths[compare]}] : []), ...s.full.filter(k => k !== compare).map(k => ({name: k, muted: true, values: s.paths[k]}))]}),
        el('div', {class: 'md-tools sg-bar'}, U.select('Add one year', [['', 'None'], ...years.filter(k => s.paths[k]).map(k => [k, k])], compare, v => { compare = v; draw(s, file); })), el('p', {class: 'md-meta'}, 'Every line starts at zero on the last close of the year before. The faint lines are the single years.')),
      U.section('Average change by month', clear.length ? `${clear.map(x => fullName(s.months.indexOf(x))).join(', ')}: the average is large for how much ${clear.length > 1 ? 'these months vary' : 'this month varies'}. With twelve months tested, one is likely to look like this by luck.` : 'No month stands out once its ups and downs are counted. The averages below mostly reflect one or two big years.', bars(s, now)),
      U.section('Every month, every year', 'Percent change from the last close of one month to the last close of the next.', grid(s), el('p', {class: 'md-meta'}, `${U.credit(file)} daily prices, ${U.date(s.from)} to ${U.date(s.to)}. Price only, without dividends, interest or costs. The month in progress is left out of the averages. ${s.full.length} years is a short record.`)),
      el('div', {class: 'md-tools sg-bar'}, U.save(`fynx-seasonality-${market.toLowerCase()}.csv`, () => [['Year', ...S.MONTHS], ...s.years.map(k => [k, ...S.MONTHS.map((_, i) => s.cells.find(c => c.year === k && c.month === i)?.value?.toFixed(2) ?? '')]), ['Average', ...s.months.map(x => x.average?.toFixed(2))]])));
  }
  let turn = 0;
  async function load() {
    const id = market, mine = ++turn, file = await U.archive(id); if (mine !== turn) return; const s = S.seasonality(U.sessions(id, file.bars)); if (!s) throw new Error('empty');
    const st = U.$('sg-status'), old = Date.now() - Date.parse(s.to) > 6 * 864e5; st.textContent = 'Prices through ' + U.date(s.to) + (old ? ' · newer days not published yet' : ''); st.className = old ? 'md-meta md-warn' : 'md-meta'; draw(s, file);
  }
  U.boot(async () => {
    const want = U.param('symbol')?.toUpperCase();
    if (!U.$('sg-body')) { if (U.MARKETS[want]) market = want; U.show(el('div', {class: 'md-tools sg-bar'}, U.select('Market', Object.entries(U.MARKETS), market, async v => { market = v; compare = ''; U.$('sg-body').replaceChildren(D.loading('Reading ten years of prices…')); try { await load(); } catch { U.$('sg-body').replaceChildren(el('p', {class: 'md-empty', role: 'status'}, 'These prices could not be loaded. Choose another market or press Refresh.')); } })), el('div', {id: 'sg-body'}, D.loading('Reading ten years of prices…'))); }
    await load();
  });
})();
