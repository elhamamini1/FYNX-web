/* Homepage studies use the same observations at build time, when the reader changes
   markets, and when they copy a finding with its source link. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api.mount(root.document);
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const pct = n => n.toFixed(1).replace('-', '−') + '%';
  const day = d => new Date(d + 'T00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'});
  const W = 320, H = 140, TOP = 18, BASE = 120;

  const events = {fed: 'Fed decision days', claims: 'US jobless claims days'};
  const count = n => n.toLocaleString('en-US');
  const interval = v => '95% confidence interval ' + pct(v.range[0]) + '–' + pct(v.range[1]);
  const finding = (kind, v) => v.label + ' moved at least 1% on ' + v.hits + ' of ' + v.total + ' ' + events[kind];
  function shareText(kind, item, v) {
    const comparison = kind === 'fed' && v.baseline > 0
      ? ' That’s ' + (v.rate / v.baseline).toFixed(1) + ' times as often as on other days.'
      : '';
    return 'FYNX Research · ' + item.kicker + '\n' + finding(kind, v) + ' (' + pct(v.rate) + ', ' + interval(v)
      + '), compared with ' + count(v.otherHits) + ' of ' + count(v.otherTotal) + ' other trading days (' + pct(v.baseline)
      + ').' + comparison + ' Moves are measured from close to close in either direction.\n'
      + new URL(v.href, 'https://fynxnews.com').href;
  }

  const draw = {
    fed(v) {
      const bar = (label, value, hits, total, cls) => '<div class="fn-bar"><span>' + label + '</span>'
        + '<small>' + count(hits) + ' of ' + count(total) + ' days</small>'
        + '<i><b class="' + cls + '" style="width:' + value.toFixed(1) + '%"></b></i><em>' + pct(value) + '</em></div>';
      return '<div class="fn-bars">' + bar('Fed days', v.rate, v.hits, v.total, 'fn-ink')
        + bar('Other days', v.baseline, v.otherHits, v.otherTotal, 'fn-soft') + '</div>';
    },
    // One square per release, grouped by move size.
    claims(v) {
      const cols = 28;
      let cells = '';
      for (let i = 0; i < v.total; i++) cells += '<rect x="' + (i % cols) * 12 + '" y="' + Math.floor(i / cols) * 12 + '" width="10" height="10" rx="1" class="' + (i < v.hits ? 'fn-ink' : 'fn-soft') + '"/>';
      return '<svg viewBox="0 0 ' + (cols * 12 - 2) + ' ' + (Math.ceil(v.total / cols) * 12 - 2) + '" role="img" aria-label="' + v.hits + ' of ' + v.total + ' releases with moves of at least 1%">' + cells + '</svg>'
        + '<p class="fn-key"><span><i class="fn-ink"></i>1% or more (' + v.hits + ')</span><span><i class="fn-soft"></i>Under 1% (' + (v.total - v.hits) + ')</span></p>';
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
    if (kind !== 'lab') {
      return '<div class="fn-big"><strong>' + pct(view.rate) + '</strong><h3><a href="' + view.href.replace(/&/g, '&amp;') + '">'
        + finding(kind, view) + '</a></h3></div><div class="fn-chart">' + d + '</div>'
        + '<p class="fn-note">' + interval(view) + (kind === 'claims' ? ' · Other days ' + pct(view.baseline) : '') + '</p>';
    }
    return '<p class="fn-big"><strong>' + d.big + '</strong><span>' + d.unit + '</span></p><div class="fn-chart">' + d.chart + '</div>'
      + '<h3><a href="' + view.href.replace(/&/g, '&amp;') + '">' + d.title + '</a></h3><p class="fn-note">' + d.note + '</p>';
  }
  function card(kind, item) {
    const action = kind === 'lab' ? '' : '<div class="fn-actions"><a data-fn-source href="' + item.views[item.start].href.replace(/&/g, '&amp;') + '">View study →</a>'
      + '<button type="button" data-fn-copy hidden><svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="7" y="7" width="10" height="11" rx="1"/><path d="M4 14H2V2h11v2"/></svg>Copy finding</button>'
      + '<span role="status"></span></div>';
    return '<article class="fw-study fn-card" data-fn="' + kind + '" aria-label="' + item.kicker + '"><div class="fn-head"><p class="fw-headline-source">' + item.kicker + '</p>'
      + '<div class="fn-tabs" role="group" aria-label="' + item.choose + ' for ' + item.kicker + '">' + item.views.map((v, i) => '<button type="button" data-fn-view="' + i + '" aria-pressed="' + (i === item.start) + '">' + v.tab + '</button>').join('') + '</div>'
      + '</div><div class="fn-body" aria-live="polite">' + body(kind, item.views[item.start]) + '</div>' + action + '</article>';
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
      const copy = el.querySelector('[data-fn-copy]'), status = el.querySelector('[role=status]');
      if (copy) {
        // A native menu leaves room for the sample dates on narrow screens.
        const picker = doc.createElement('select');
        picker.setAttribute('aria-label', 'Market for ' + data[kind].kicker);
        const buttons = el.querySelectorAll('[data-fn-view]');
        for (const view of views) picker.add(new doc.defaultView.Option(view.tab));
        picker.selectedIndex = current;
        picker.addEventListener('change', () => buttons[picker.selectedIndex].click());
        el.querySelector('.fn-head').append(picker);
        copy.hidden = false;
        copy.addEventListener('click', async () => {
          const selected = current, text = shareText(kind, data[kind], views[selected]);
          try {
            await doc.defaultView.navigator.clipboard.writeText(text);
            if (current === selected) status.textContent = 'Copied with link';
          } catch {
            if (current !== selected) return;
            const field = doc.createElement('textarea');
            field.readOnly = true;
            field.setAttribute('aria-label', 'Finding and study link');
            field.value = text;
            status.textContent = 'Copy the selected text';
            status.append(field);
            field.focus();
            field.select();
          }
        });
      }
      el.addEventListener('click', e => {
        const button = e.target.closest('[data-fn-view]');
        if (!button) return;
        current = Number(button.dataset.fnView);
        el.querySelectorAll('[data-fn-view]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
        box.innerHTML = body(kind, views[current]);
        if (copy) {
          el.querySelector('select').selectedIndex = current;
          el.querySelector('[data-fn-source]').href = views[current].href;
          status.replaceChildren();
        }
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
