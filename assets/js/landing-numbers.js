/* "What the numbers show" on the homepage: three published findings as small charts a reader can switch.
   Every figure is computed from the research archive by scripts/build-landing-numbers.cjs with the same functions as
   /research/studies, and drawn here both at build time and in the browser. Historical results, not forecasts. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api.mount(root.document);
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const pct = n => n.toFixed(1).replace('-', '−') + '%';
  const day = d => new Date(d + 'T00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
  const W = 320, H = 140, TOP = 18, BASE = 120;

  // The likely range says plainly how much a sample this size can tell.
  const sample = v => 'With ' + v.total + ' days in the sample, the 95% range is ' + pct(v.range[0]) + ' to ' + pct(v.range[1]) + '.';

  const draw = {
    // Two bars on one scale: event days against every other day.
    fed(v) {
      const top = 50, bar = (label, value, hits, total, cls) => '<div class="fn-bar"><span>' + label + '</span><i><b class="' + cls + '" style="width:' + (100 * value / top).toFixed(1) + '%"></b><em>' + pct(value) + '</em></i><small>'
        + hits.toLocaleString('en-US') + ' of ' + total.toLocaleString('en-US') + ' days</small></div>';
      return {
        big: pct(v.rate), unit: 'of Fed decision days had a move of 1% or more',
        chart: '<div class="fn-bars">' + bar('Fed days', v.rate, v.hits, v.total, 'fn-ink') + bar('Other days', v.baseline, v.otherHits, v.otherTotal, 'fn-soft') + '</div>',
        title: v.label + ' moved at least 1% on ' + v.hits + ' of ' + v.total + ' Fed decision days',
        note: 'That is ' + (v.rate / v.baseline).toFixed(1) + ' times as often as on other days. ' + sample(v)
      };
    },
    // One square per release, so a rare move looks rare.
    claims(v) {
      const cols = 25;
      let cells = '';
      for (let i = 0; i < v.total; i++) cells += '<rect x="' + (i % cols) * 12.8 + '" y="' + Math.floor(i / cols) * 12.8 + '" width="10.4" height="10.4" rx="2" class="' + (i < v.hits ? 'fn-ink' : 'fn-soft') + '"/>';
      const unclear = v.range[0] <= v.otherRange[1] && v.otherRange[0] <= v.range[1];
      return {
        big: v.hits + ' of ' + v.total, unit: 'jobless claims days had a move of 1% or more',
        chart: '<svg viewBox="0 0 ' + (cols * 12.8 - 2.4) + ' ' + (Math.ceil(v.total / cols) * 12.8 - 2.4) + '" role="img" aria-label="' + v.hits + ' of ' + v.total + ' release days had a move of at least 1%">' + cells + '</svg>'
          + '<p class="fn-key"><span><i class="fn-ink"></i>Moved 1% or more</span><span><i class="fn-soft"></i>Smaller move</span></p>',
        title: v.label + ' moved at least 1% on ' + pct(v.rate) + ' of US jobless claims days',
        note: 'On other days it was ' + pct(v.baseline) + (unclear ? ', a difference that may be chance.' : v.rate > v.baseline ? ', so big moves were more common on release days.' : ', so big moves were less common on release days.') + ' ' + sample(v)
      };
    },
    // Distance below the previous high through 2020.
    lab(v) {
      const floor = -30, x = i => (W * i / (v.path.length - 1)).toFixed(1), y = p => (TOP + (BASE - TOP) * p / floor).toFixed(1);
      const line = v.path.map((p, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(p)).join('');
      return {
        big: v.sessions + ' trading days', unit: 'from the low back to the old high',
        chart: '<svg class="fn-line" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Portfolio value below its previous high in 2020. Lowest point ' + pct(v.drawdown) + ' on ' + day(v.low) + '.">'
          + [0, -10, -20].map(p => '<line x1="0" x2="' + W + '" y1="' + y(p) + '" y2="' + y(p) + '" class="fn-grid"/><text x="' + W + '" y="' + (Number(y(p)) + (p ? 11 : -6)) + '" text-anchor="end">' + (p ? '−' + -p : 'High') + (p ? '%' : '') + '</text>').join('')
          + '<path d="' + line + 'L' + W + ' ' + y(0) + 'L0 ' + y(0) + 'Z" class="fn-area"/><path d="' + line + '" class="fn-stroke"/>'
          + '<circle cx="' + x(v.lowAt) + '" cy="' + y(v.path[v.lowAt]) + '" r="4.5" class="fn-dot"/>'
          + ['Jan', 'Apr', 'Jul', 'Oct'].map((m, i) => '<text x="' + W * i / 4 + '" y="' + (H - 4) + '">' + m + '</text>').join('')
          + '<line class="fn-cursor" y1="' + TOP + '" y2="' + BASE + '" hidden/></svg><p class="fn-read" data-fn-read>Lowest point: ' + pct(v.drawdown) + ' on ' + day(v.low) + ', 2020</p>',
        title: 'This mix fell ' + pct(Math.abs(v.drawdown)) + ' in 2020, then recovered by ' + day(v.back).replace(' ', '\u00a0'),
        note: v.mix + '. Rebalanced daily, before costs.'
      };
    }
  };

  function body(kind, view) {
    const d = draw[kind](view);
    return '<p class="fn-big"><strong>' + d.big + '</strong><span>' + d.unit + '</span></p><div class="fn-chart">' + d.chart + '</div>'
      + '<h3><a href="' + view.href.replace(/&/g, '&amp;') + '">' + d.title + '</a></h3><p class="fn-note">' + d.note + '</p>';
  }
  function card(kind, item) {
    return '<article class="fw-study fn-card" data-fn="' + kind + '"><p class="fw-headline-source">' + item.kicker + '</p>'
      + '<div class="fn-tabs" role="group" aria-label="' + item.choose + '">' + item.views.map((v, i) => '<button type="button" data-fn-view="' + i + '" aria-pressed="' + (i === item.start) + '">' + v.tab + '</button>').join('') + '</div>'
      + '<div class="fn-body" aria-live="polite">' + body(kind, item.views[item.start]) + '</div></article>';
  }

  function mount(doc) {
    const source = doc.getElementById('landing-numbers-data');
    if (!source) return;
    let data;
    try { data = JSON.parse(source.textContent); } catch { return; }
    for (const el of doc.querySelectorAll('[data-fn]')) {
      const kind = el.dataset.fn, views = data[kind]?.views, box = el.querySelector('.fn-body');
      if (!views) continue;
      let current = data[kind].start;
      el.addEventListener('click', e => {
        const button = e.target.closest('[data-fn-view]');
        if (!button) return;
        current = Number(button.dataset.fnView);
        el.querySelectorAll('[data-fn-view]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
        box.innerHTML = body(kind, views[current]);
      });
      if (kind !== 'lab') continue;
      // Move across the line to read any day.
      box.addEventListener('pointermove', e => {
        const svg = e.target.closest('.fn-line');
        if (!svg) return;
        const v = views[current], r = svg.getBoundingClientRect(), i = Math.max(0, Math.min(v.path.length - 1, Math.round((e.clientX - r.left) / r.width * (v.path.length - 1))));
        const cursor = svg.querySelector('.fn-cursor'), at = W * i / (v.path.length - 1);
        cursor.setAttribute('x1', at); cursor.setAttribute('x2', at); cursor.removeAttribute('hidden');
        box.querySelector('[data-fn-read]').textContent = day(data.lab.days[i]) + ', 2020: ' + (v.path[i] ? pct(Math.abs(v.path[i])) + ' below the previous high' : 'at a new high');
      });
      box.addEventListener('pointerleave', () => {
        const v = views[current], read = box.querySelector('[data-fn-read]');
        box.querySelector('.fn-cursor')?.setAttribute('hidden', '');
        if (read) read.textContent = 'Lowest point: ' + pct(v.drawdown) + ' on ' + day(v.low) + ', 2020';
      });
    }
  }
  return {card, mount};
});
