/* DOTS and the meeting view of WIRP. The Fed publishes participant counts.
 * Market estimates use the terminal's own delayed CBOT data, never dot counts. */
(window.FynxTerminalPlugins = window.FynxTerminalPlugins || []).push((T, PG) => {
  'use strict';
  const K = T.ProDesk;
  if (!PG || !K) return;
  const {el, svg, S, M} = T, {sourceNote: note, section} = PG;
  const CALENDAR = 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm';
  const METHOD = 'https://www.cmegroup.com/articles/2023/understanding-the-cme-group-fedwatch-tool-methodology.html';
  const DAY = 86400000, finite = Number.isFinite;
  const fmt = (v, digits = 1) => finite(v) ? v.toFixed(digits) + '%' : '—';
  const dateOK = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && finite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s;
  const bp = v => (v > 0 ? '+' : '') + v.toFixed(1) + ' bp';
  const labels = ['Cut 50+', 'Cut 25', 'Hold', 'Hike 25', 'Hike 50+'];
  const colors = ['#5093ed','#8cd2ff','#b5beb9','#ffb126','#ed6956'];
  const policy = () => S.schedule?.banks?.find(b => b.area === 'US');
  const target = e => finite(e?.targetFrom) && finite(e?.targetTo) && e.targetTo >= e.targetFrom
    ? (e.targetFrom + e.targetTo) / 2 : null;

  // Two adjacent 25 bp moves have the specified expectation. The two outer
  // columns also include larger outcomes. No precision about actual tails is inferred.
  function split(change) {
    const steps = Math.abs(change) / 25, whole = Math.floor(steps);
    const odds = [0,0,0,0,0], bucket = n => 2 + Math.sign(change) * Math.min(2,n);
    odds[bucket(whole)] += (1 - (steps-whole)) * 100;
    odds[bucket(whole+1)] += (steps-whole) * 100;
    return odds;
  }

  function decisions(fed, bank, now = Date.now()) {
    const effr = fed?.effr, midpoint = target(effr), out = [];
    if (!finite(effr?.value) || !dateOK(effr.date) || !Array.isArray(bank?.decisions) ||
        Date.parse(effr.date) < now - 7*DAY || Date.parse(effr.date) > now) return out;
    const dates = bank.decisions.filter(dateOK).sort();
    const future = dates.filter(d => M.zonedToUTC(d, bank.time || '14:00', bank.timeZone || 'America/New_York') > now);
    // Wait for a new effective rate after an announcement. Never accidentally
    // apply the previous meeting's move to the next one.
    if (dates.some(d => !future.includes(d) && d >= effr.date) || (fed.odds?.meeting && fed.odds.meeting !== future[0])) return out;
    const quotes = new Map();
    for (const p of Array.isArray(fed.path) ? fed.path : []) {
      if (finite(p?.rate) && Date.parse(p.asOf) >= now - 5*DAY && Date.parse(p.asOf) <= now + 60000) quotes.set(p.month, p);
    }
    for (const c of fed.odds?.contracts || []) {
      const m = /^ZQ([FGHJKMNQUVXZ])(\d\d)\.CBT$/.exec(c.symbol);
      if (!m || !finite(c.price) || !(Date.parse(c.asOf) >= now - 5*DAY && Date.parse(c.asOf) <= now + 60000)) continue;
      const month = '20' + m[2] + '-' + String('FGHJKMNQUVXZ'.indexOf(m[1]) + 1).padStart(2,'0');
      if (!quotes.has(month)) quotes.set(month, {...c, rate: 100-c.price, previousRate: finite(c.previousClose) ? 100-c.previousClose : null});
    }
    let start = effr.value, priorStart = start;
    for (const [i, date] of future.entries()) {
      const [year, month, day] = date.split('-').map(Number), size = new Date(Date.UTC(year,month,0)).getUTCDate();
      const key = date.slice(0,7), next = new Date(Date.UTC(year,month,1)).toISOString().slice(0,7);
      const monthQuote = quotes.get(key), nextQuote = quotes.get(next);
      // Recover the post-decision rate from the monthly average using calendar
      // days. At late meetings a short residual is noisy. Use the next clean
      // full month only when the official calendar covers it and it has no decision.
      const anchor = (size-day < 7 || !monthQuote) && nextQuote && future[i+1]?.slice(0,7) > next;
      const q = anchor ? nextQuote : monthQuote;
      if (!q || (!anchor && day === size)) break;
      const endRate = (avg, start) => !finite(avg) ? null : anchor ? avg :
        finite(start) ? (size*avg-day*start)/(size-day) : null;
      const end = endRate(q.rate, start), priorEnd = endRate(q.previousRate, priorStart);
      if (!finite(end) || end < 0 || end > 20) break;
      const change = (end - start)*100;
      const previous = finite(priorStart) && finite(priorEnd) && priorEnd >= 0 && priorEnd <= 20 ? split((priorEnd-priorStart)*100) : null;
      out.push({date, asOf: q.asOf, symbol: q.symbol, change, volume: q.volume, volumeDate: q.volumeDate, end, previous,
        odds: split(change), midpoint: finite(midpoint) ? midpoint + end - effr.value : null});
      start = end; priorStart = priorEnd;
    }
    return out;
  }

  function label(s, x, y, text, anchor = 'middle') {
    const item = svg('text', {x, y, 'text-anchor': anchor});
    item.textContent = text; s.append(item); return item;
  }

  function plot(title, values, draw, h) {
    const host = el('div', 'pd-plot fed-plot');
    const hi = Math.max(...values) + 0.075, lo = Math.min(...values) - 0.075;
    host.setAttribute('role','img'); host.setAttribute('aria-label', title);
    return K.responsive(host, w => {
      const width = w - 55, y = v => 14 + (hi-v)/(hi-lo)*(h-48);
      const s = svg('svg', {viewBox: '0 0 ' + w + ' ' + h, height:h, 'aria-hidden': 'true'});
      for (const v of K.ticks(lo,hi,6)) {
        s.append(svg('line',{x1:0, x2:width, y1:y(v), y2:y(v), stroke:'var(--ln)'}));
        label(s,width+6,y(v)+4,fmt(v,2),'start');
      }
      draw(s,width,h,y);
      host.replaceChildren(s);
    });
  }

  function stairs(rows, start) {
    const points = [start, ...rows.map(r => r.midpoint ?? r.end)];
    return plot('Implied rates, one step per meeting. Exact values are in the meeting table.', points, (s,w,h,y) => {
      const step = w / points.length;
      let path = '';
      points.forEach((p,i) => {
        const x = step*i;
        path += i ? 'V' + y(p) : 'M0 ' + y(p);
        path += 'H' + (x + step);
        const at = x + step/2;
        if (step > 46 || i === points.length-1 || (!i || (i % 2 === 0 && i < points.length-2 && step > 25))) {
          label(s,at,y(p)-9,fmt(p,2)).classList.add('pd-lab');
        }
        if (step > 26 || i === points.length-1 || i % 2 === 0 && i < points.length-2)
          label(s,at,h-10,i ? K.mon(rows[i-1].date).slice(0,3) : 'Base');
      });
      s.append(svg('path',{d:path, fill:'none',stroke:K.AMBER,'stroke-width':2.4}));
      points.forEach((p,i) => s.append(svg('circle',{cx:step*(i+0.5),cy:y(p),r:3,fill:K.AMBER})));
    },260);
  }

  function meetings(host) {
    const fed = S.desk?.fed, bank = policy(), rows = decisions(fed,bank);
    const box = el('div','fed-policy'), tools = el('div','pd-bar');
    tools.append(PG.go('Fed dot plot','dots'), PG.go('Economic calendar','cal'), K.ext('FOMC calendar',CALENDAR));
    box.append(tools); host.append(box);
    if (!rows.length) {
      box.append(note('Meeting estimates unavailable. They require recent futures, the published Fed calendar and an effective rate from after the last decision.'));
      return;
    }
    const first = rows[0], last = rows.at(-1), e = fed.effr, mid = target(e);
    const leading = Math.max(...first.odds), winning = first.odds.indexOf(leading);
    const grid = el('div','fed-grid'), bars = section('Estimated move at each meeting · basis points');
    const chart = section(finite(mid) ? 'Implied target midpoint' : 'Implied effective rate');
    const cards = PG.cards([
      [K.day(first.date).toUpperCase(), labels[winning] + ' · ' + fmt(leading,0),'','Largest model weight'],
      ['TARGET RANGE', finite(mid) ? e.targetFrom.toFixed(2)+'–'+fmt(e.targetTo,2) : '—','', 'NY Fed · '+e.date],
      ['CHANGE TO '+last.date, bp((last.end-e.value)*100),'','Cumulative estimate'],
      ['CONTRACT VOLUME', finite(first.volume) ? first.volume.toLocaleString('en-US') : '—','', first.symbol + ' · ' + (first.volumeDate || (finite(first.volume) ? 'session' : 'unavailable'))]
    ]);
    bars.append(K.legend(labels.map((name,i)=>({name,color:colors[i]}))));
    const table = [];
    for (const r of rows) {
      const row = el('div','fed-bar'), track = el('div','fed-track');
      for (const [i,weight] of r.odds.entries()) {
        if (!(weight > 0)) continue;
        const segment = el('span','',weight >= 22 ? fmt(weight,0) : '');
        segment.style.width = weight+'%'; segment.style.background = colors[i];
        segment.title = labels[i] + ' · ' + fmt(weight);
        track.append(segment);
      }
      row.append(el('span','',r.date), track, el('b','',bp(r.change)));
      row.setAttribute('aria-hidden','true'); bars.append(row);
      table.push([r.date, ...r.odds.map((v,i) => {
        const diff = r.previous ? v-r.previous[i] : null;
        return {t:fmt(v), c: v === Math.max(...r.odds) ? K.AMBER : '', small: finite(diff) && Math.abs(diff) >= 0.05 ? (diff>0?'+':'') + diff.toFixed(1)+' pp' : ''};
      }),bp(r.change),fmt(r.midpoint ?? r.end,3),r.symbol,new Date(r.asOf).toISOString().slice(0,16).replace('T',' ')]);
    }
    chart.append(stairs(rows,mid ?? e.value)); grid.append(bars,chart);
    box.append(cards,grid, K.table(['Meeting', ...labels,'Move',mid == null ? 'EFFR' : 'Midpoint','Input','Quote UTC'],table,{stick:true,caption:'Estimated meeting outcomes and rate path'}));
    const method = note('FYNX estimates from delayed CBOT futures via Yahoo Finance and NY Fed effective rates. Each move is relative to the preceding meeting. Weights split the move between adjacent 25 bp increments. Small figures show changes in percentage points against prior closes when available.');
    const details = el('details');
    details.append(el('summary','','How the estimates work'),note('The meeting-month average weights the previous rate through decision day and the new rate thereafter. If fewer than seven days remain or that quote is missing, we use the following month when it has no meeting. The target midpoint assumes a constant spread to the effective rate. The path stops at the first unsupported meeting. These model weights are distinct from traded probabilities and official forecasts.'),K.ext('Fed funds futures methodology', METHOD));
    box.append(method,details);
  }

  function valid(r) {
    const n = r?.years?.length;
    return dateOK(r?.date) && [4,5].includes(n) && Array.isArray(r.years) && r.years.at(-1) === 'Longer run' &&
      ['medians','central','range','pce','core','jobs','gdp'].every(k => Array.isArray(r[k]) && r[k].length === n) &&
      r.medians.every(finite) && Array.isArray(r.dots) && r.dots.length > 0 && r.dots.length < 100 &&
      r.dots.every(row => Array.isArray(row) && row.length === n+1 && finite(row[0]) && row.slice(1).every(v => Number.isInteger(v) && v >= 0 && v <= 19));
  }

  function dots(r, mid, implied) {
    const values = [...r.dots.map(row => row[0]),...r.medians,mid,...implied].filter(finite);
    return plot('Each dot represents one participant. The distribution table gives exact counts.', values, (s,w,h,y) => {
      const step = w/r.years.length;
      if (finite(mid)) s.append(svg('line',{x1:0,x2:w,y1:y(mid),y2:y(mid),stroke:K.GREY,'stroke-dasharray':'4 3'}));
      r.years.forEach((year,i) => {
        const x = step*(i+0.5), ym = y(r.medians[i]);
        if (i) s.append(svg('line',{x1:i*step,x2:i*step,y1:8,y2:h-26,stroke:'var(--ln)'}));
        label(s,x,h-10,year === 'Longer run' && step < 78 ? 'Long' : year);
        s.append(svg('line',{x1:x-step*0.44,x2:x+step*0.44,y1:ym,y2:ym,stroke:K.AMBER,'stroke-width':2.7}));
        for (const row of r.dots) {
          const count = row[i+1];
          if (!count) continue;
          const spacing = Math.min(11,step*0.88/count), g = svg('g',{'class':'fed-points'});
          const t = svg('title');
          t.textContent = year + ' · ' + fmt(row[0],3) + ' · ' + count + (count===1?' participant':' participants');
          g.append(t);
          for (let j=0; j<count; ++j) g.append(svg('circle',{cx:x+(j-(count-1)/2)*spacing,cy:y(row[0]),r:Math.min(4.6,spacing*0.41),fill:'#91d9ff'}));
          s.append(g);
        }
        if (finite(implied[i])) s.append(svg('rect',{x:x-4,y:y(implied[i])-4,width:8,height:8,stroke:'#ec94fa','stroke-width':2, fill:'none'}));
      });
    },368);
  }

  async function projections(host, arg, alive) {
    const w = K.page(host,'DOTS','Fed dot plot','Federal Reserve · Summary of Economic Projections');
    w.classList.add('fed-policy');
    const status = K.status(w,'Reading published projections…');
    const bundled = () => K.once('fed-sep',()=>T.getJSON('/assets/data/terminal-fed.json',{timeout:9000}));
    const feed = S.desk?.projections;
    const snapshot = Array.isArray(feed?.releases) && feed.releases.length && feed.releases.every(valid)
      ? feed : await bundled().catch(() => null);
    if (!alive()) return;
    const releases = Array.isArray(snapshot?.releases) ? snapshot.releases.filter(valid) : [];
    status.remove();
    if (!releases.length) {
      w.append(note('Projection data unavailable.'), K.ext('See the official Fed releases', CALENDAR),
        T.btn('Retry','fx-chip',()=>PG.rerender()));
      return;
    }
    const r = releases.find(v => v.date === arg) || releases[0], current = r === releases[0];
    const nav = el('div','pd-bar');
    nav.append(PG.pageTabs(releases.map(v => [v.date, K.day(v.date)]),r.date,d=>PG.replaceTopArg(d)),
      PG.go('Rate expectations','wirp'), PG.go('Calendar','cal'),
      K.ext('Federal Reserve source','https://www.federalreserve.gov/monetarypolicy/fomcprojtabl'+r.date.replaceAll('-','')+'.htm'));
    w.append(nav, note((snapshot === feed ? 'Macro Desk snapshot' : 'Packaged snapshot') + ' · Fed calendar checked ' + snapshot.checked + '. Dots show individual policy views. The committee can change course.'));
    const e = S.desk?.fed?.effr, mid = current ? target(e) : null;
    const estimates = current ? decisions(S.desk?.fed,policy()) : [];
    const implied = r.years.map(year => estimates.find(row => row.date.startsWith(year+'-12'))?.midpoint ?? null);
    const cards = r.years.map((year,i) => [year.toUpperCase(), fmt(r.medians[i]), '', 'Median projection']);
    if (finite(mid)) cards.unshift(['TARGET RANGE',e.targetFrom.toFixed(2)+'–'+fmt(e.targetTo,2),'',e.date]);
    w.append(PG.cards(cards));
    const grid = el('div','fed-grid'), plotBox = section('Federal funds rate · year-end'), metrics = section('Published projections · percent');
    const series = [{name:'Participant',color:'#91d9ff'},{name:'Median',color:K.AMBER}];
    if (finite(mid)) series.push({name:'Target midpoint',color:K.GREY,dash:true});
    if (implied.some(finite)) series.push({name:'WIRP midpoint',color:'#ec94fa'});
    plotBox.append(K.legend(series),dots(r,mid,implied));
    const total = r.years.map((_,i)=>r.dots.reduce((sum,row)=>sum+row[i+1],0));
    const rows = [
      {em:true,cells:['Fed funds', ...r.medians.map(v=>fmt(v))]},
      ['Central tendency', ...r.central],['Full range',...r.range],['Participants', ...total],
      ...(implied.some(finite) ? [['WIRP midpoint',...implied.map(v=>fmt(v,2))]] : []),
      ['PCE inflation',...r.pce.map(v=>fmt(v))],['Core PCE',...r.core.map(v=>fmt(v))],
      ['Unemployment',...r.jobs.map(v=>fmt(v))],['Real GDP growth',...r.gdp.map(v=>fmt(v))]
    ];
    metrics.append(K.table(['Measure',...r.years],rows,{stick:true,caption:'Policy projections and economic medians'}),
      note('Central tendency excludes the three highest and three lowest projections. Dots are rounded to the nearest eighth of a point. The Fed publishes medians to one decimal place.'));
    if (implied.some(finite)) metrics.append(note('WIRP uses delayed futures to estimate the midpoint after a covered December meeting. See Rate expectations for quote times.'));
    grid.append(plotBox,metrics);
    const detail = el('details');
    detail.append(el('summary','','Participant counts by rate'),K.table(['Rate',...r.years],r.dots.map(row=>[fmt(row[0],3),...row.slice(1)]),{stick:true,caption:'Number of participants projecting each rate'}));
    w.append(grid,detail, K.csvBtn('fynx-fed-'+r.date+'.csv',()=>[['Release',r.date],['Measure, %',...r.years],...rows.map(row=>row.cells||row),[],['Rate, %',...r.years],...r.dots],'Export projections and counts'));
  }
  PG.add('dots','Fed dot plot',projections);
  T.PAGE_NAMES.push('DOTS');
  T.FedPolicy = {meetings, decisions};
});
