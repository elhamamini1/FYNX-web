/* Interactive companion to the public studies. Only a date, focus and filters are saved, on explicit request. */
(function () {
  'use strict';
  const S = window.FynxStudies,
    $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const remote = 'https://raw.githubusercontent.com/EA-LA/FYNX-web/research-data/assets/data/research/';
  const local = '/assets/data/research/';
  const signed = (n) => (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  const rate = (n) => n.toFixed(1) + '%';
  const date = (d) =>
    new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  const groups = {
    fed: 'Fed decision',
    hike: 'Fed rate hike',
    cut: 'Fed rate cut',
    hold: 'Fed hold',
    claims: 'US jobless claims'
  };
  let prices, calendar, report, pointer, market, threshold, group;
  const key = 'fynx.publicStudies.v1';
  function preferences() {
    try {
      const data = JSON.parse(localStorage.getItem(key)) || {};
      const saved = Array.isArray(data.saved)
        ? data.saved
            .filter(
              (r) =>
                r &&
                Object.hasOwn(groups, r.group) &&
                [0, 1, 2].includes(r.market) &&
                [0.5, 1, 2].includes(r.threshold) &&
                typeof r.omit === 'boolean'
            )
            .slice(0, 10)
        : [];
      const b = data.brief;
      return {
        saved,
        brief: b && S.validDate(b.d) && [0, 1, 2].includes(b.focus) && [20, 60, 120].includes(b.size) ? b : null
      };
    } catch {
      return { saved: [], brief: null };
    }
  }
  function store(data) {
    try {
      if (!data.saved.length && !data.brief) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }
  function download(name, content, type = 'text/csv') {
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([content], { type }));
    link.download = 'fynx-' + name;
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
  async function read(url) {
    const cancel = new AbortController(),
      timer = setTimeout(() => cancel.abort(), 12000);
    try {
      const res = await fetch(url, { signal: cancel.signal });
      if (!res.ok) throw Error('Unavailable');
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }
  async function historyFrom(base) {
    const feeds = await Promise.all(S.keys.map((k) => read(base + 'bars/' + k + '-D1.json')));
    const matched = S.matched(
      feeds.map((f, i) => {
        if (f.symbol !== S.keys[i] || f.timeframe !== 'D1' || !Array.isArray(f.bars) || f.bars.length > 10000)
          throw Error('Invalid archive');
        return window.FynxMarketMemory.series(f.bars);
      })
    );
    if (matched.length < 121) throw Error('Short history');
    return { matched, sources: feeds.map((f) => String(f.source || 'Source unspecified').slice(0, 80)) };
  }
  function release(d) {
    return group === 'claims'
      ? 'https://oui.doleta.gov/press/' + d.slice(0, 4) + '/' + d.slice(5, 7) + d.slice(8) + d.slice(2, 4) + '.pdf'
      : 'https://www.federalreserve.gov/newsevents/pressreleases/monetary' + d.replaceAll('-', '') + 'a.htm';
  }
  function select(i) {
    const list = report.events;
    $('bars').children[pointer]?.classList.remove('rs-selected');
    pointer = Math.max(0, Math.min(i, list.length - 1));
    const row = list[pointer];
    $('point').value = pointer;
    $('value').textContent = date(row.d) + ' · ' + signed(row.values[market]);
    $('point').setAttribute('aria-valuetext', $('value').textContent);
    $('source').href = release(row.d);
    $('back').disabled = !pointer;
    $('forward').disabled = pointer === list.length - 1;
    $('bars').children[pointer].classList.add('rs-selected');
  }
  function chart(list) {
    const values = list.map((r) => r.values[market]);
    const axis = Math.max(threshold + 1, Math.ceil(Math.max(...values.map(Math.abs))));
    $('scale').innerHTML = [axis, threshold, 0, -threshold, -axis]
      .map(
        (t) =>
          '<span class="' +
          (t === 0 ? 'zero' : Math.abs(t) === threshold ? 'threshold' : '') +
          '" style="top:' +
          (50 - (50 * t) / axis) +
          '%"><small>' +
          t +
          '%</small></span>'
      )
      .join('');
    $('bars').innerHTML = values
      .map((v) => {
        const h = (Math.abs(v) * 50) / axis;
        return (
          '<div><i class="' +
          (Math.abs(v) >= threshold ? 'hit' : '') +
          '" style="height:' +
          h +
          '%;top:' +
          (v > 0 ? 50 - h : 50) +
          '%"></i></div>'
        );
      })
      .join('');
    $('years').innerHTML = [...new Set(list.map((r) => r.d.slice(0, 4)))]
      .map((y) => {
        const n = list.filter((r) => r.d.startsWith(y)).length;
        return '<span style="flex:' + n + '">' + (n / list.length > 0.085 ? y : '') + '</span>';
      })
      .join('');
    $('point').max = list.length - 1;
    select(values.map(Math.abs).indexOf(Math.max(...values.map(Math.abs))));
  }
  function render() {
    group = $('group').value;
    market = $('market').selectedIndex;
    threshold = parseFloat($('threshold').value);
    $('omit').disabled = group === 'claims';
    if ($('omit').disabled) $('omit').checked = false;
    report = S.compare(prices, calendar, group, threshold, $('omit').checked);
    const { events, stats } = report,
      s = stats[market];
    $('period').textContent =
      group === 'claims' ? 'January 2023–October 2026' : $('omit').checked ? '2017–2025 excluding 2020' : '2017–2025';
    $('study-title').textContent =
      'How often did ' +
      ['gold', 'the US 500 CFD', 'EUR/USD'][market] +
      ' move at least ' +
      threshold +
      '% on ' +
      groups[group] +
      ' days?';
    $('finding').innerHTML =
      '<strong>' +
      s.hits +
      ' of ' +
      s.total +
      ' event days (' +
      rate(s.rate) +
      ')</strong> saw a move that large in either direction, compared with ' +
      rate(s.baseline) +
      ' of other days (' +
      s.otherHits +
      ' of ' +
      s.otherTotal.toLocaleString('en-US') +
      ').';
    $('direction').textContent =
      (s.hits
        ? s.up + ' gains and ' + (s.hits - s.up) + ' losses met the threshold. '
        : 'No event met the threshold. ') +
      'With ' +
      s.total +
      ' dates, the 95% range for this rate is ' +
      rate(s.range[0]) +
      ' to ' +
      rate(s.range[1]) +
      (s.range[0] <= s.otherRange[1] && s.otherRange[0] <= s.range[1]
        ? ', which overlaps the range for other days, so the difference may be chance. '
        : ', which does not overlap the range for other days. ') +
      'One event represents ' +
      (100 / s.total).toFixed(1) +
      ' percentage points of this sample.';
    $('memory').href =
      '/market-memory?market=' +
      S.keys[market] +
      '&event=' +
      (group === 'claims' ? 'claims' : group === 'fed' ? 'fomc' : 'fomc-' + group);
    chart(events);
    $('dates-label').textContent = 'All ' + events.length + ' dates and original releases';
    $('dates').innerHTML = events
      .slice()
      .reverse()
      .map(
        (r) =>
          '<tr><td><a href="' +
          release(r.d) +
          '" target="_blank" rel="noopener noreferrer">' +
          r.d +
          ' ↗</a></td>' +
          r.values.map((v) => '<td>' + signed(v) + '</td>').join('') +
          '</tr>'
      )
      .join('');
    const meter = (v) => '<div><i style="width:' + v + '%"></i></div><span>' + rate(v) + '</span>';
    $('rates').innerHTML = stats
      .map(
        (r, i) =>
          '<button data-market="' +
          i +
          '" aria-pressed="' +
          (market === i) +
          '" aria-label="' +
          r.name +
          ' on event days ' +
          rate(r.rate) +
          ', on other days ' +
          rate(r.baseline) +
          '">' +
          r.name +
          '<small>' +
          r.hits +
          ' / ' +
          r.total +
          '</small><span class="rs-meter">' +
          meter(r.rate) +
          meter(r.baseline) +
          '</span></button>'
      )
      .join('');
  }
  function saved() {
    const box = $('saved');
    box.replaceChildren();
    preferences().saved.forEach((r) => {
      const row = document.createElement('div'),
        link = document.createElement('a'),
        remove = document.createElement('button');
      row.className = 'rs-line';
      const query = new URLSearchParams({
        event: r.group,
        market: S.keys[r.market],
        threshold: r.threshold,
        omit: +r.omit
      });
      link.href = '/research/studies?' + query + '#events';
      link.textContent =
        S.names[r.market] +
        ' · ' +
        groups[r.group] +
        ' · ' +
        r.threshold +
        '%' +
        (r.omit ? ' · excluding 2020' : '');
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', 'Remove ' + link.textContent);
      remove.onclick = () => {
        const data = preferences();
        data.saved = data.saved.filter((x) => JSON.stringify(x) !== JSON.stringify(r));
        $('save-note').textContent = store(data) ? 'Removed from this browser.' : 'Storage unavailable.';
        saved();
        $('save').focus({ preventScroll: true });
      };
      row.append(link, remove);
      box.append(row);
    });
  }
  function setupStudy() {
    if (Object.hasOwn(groups, params.get('event'))) $('group').value = params.get('event');
    $('market').selectedIndex = Math.max(0, S.keys.indexOf(params.get('market')));
    if ([0.5, 1, 2].includes(+params.get('threshold')))
      $('threshold').value = Number(params.get('threshold')) + '%';
    $('omit').checked = params.get('omit') === '1';
    for (const id of ['group', 'market', 'threshold', 'omit']) $(id).onchange = render;
    $('rates').onclick = (e) => {
      const button = e.target.closest('button');
      if (!button) return;
      $('market').selectedIndex = Number(button.dataset.market);
      render();
      $('rates').children[market].focus({ preventScroll: true });
    };
    $('point').oninput = (e) => select(+e.target.value);
    $('point').onpointermove = (e) => {
      if (e.pointerType !== 'mouse') return;
      const rect = e.target.getBoundingClientRect();
      select(Math.floor(((e.clientX - rect.left) * report.events.length) / rect.width));
    };
    $('back').onclick = () => select(pointer - 1);
    $('forward').onclick = () => select(pointer + 1);
    $('export').onclick = () => {
      const set = new Set(report.events.map((v) => v.d));
      const lines = report.rows.map((r) =>
        [
          r.d,
          r.prev,
          set.has(r.d) ? group : 'other',
          ...r.values,
          ...r.values.map((v) => Number(Math.abs(v) >= threshold))
        ].join(',')
      );
      download(
        group + '-' + threshold + 'pct' + ($('omit').checked ? '-ex2020' : '') + '.csv',
        'date,previous_date,group,gold_pct,us500_cfd_pct,eurusd_pct,' +
          S.keys.map((k) => k + '_abs_ge_' + threshold + 'pct').join(',') +
          '\r\n' +
          lines.join('\r\n')
      );
    };
    $('save').onclick = () => {
      const data = preferences(),
        r = { group, market, threshold, omit: $('omit').checked };
      const message = $('save-note');
      if (data.saved.some((x) => JSON.stringify(x) === JSON.stringify(r))) {
        message.textContent = 'Already saved in this browser.';
        return;
      }
      if (data.saved.length >= 10) {
        message.textContent = 'Remove a comparison to save another. This browser holds ten.';
        return;
      }
      data.saved.unshift(r);
      message.textContent = store(data) ? 'Saved in this browser.' : 'Unable to save. Check browser storage.';
      saved();
    };
    render();
    saved();
    $('interactive').hidden = false;
  }

  async function agenda() {
    try {
      const cal = await read(remote + 'calendar.json');
      const future = [...(cal.all || cal.events || []), ...(cal.nextWeek || [])]
        .filter(
          (e) =>
            e?.impact === 'high' &&
            typeof e.title === 'string' &&
            e.currency === 'USD' &&
            !e.estimated &&
            !e.allDay &&
            (!e.timing || e.timing === 'scheduled') &&
            Date.parse(e.time) > Date.now() &&
            Date.parse(e.time) < Date.now() + 7 * 86400000
        )
        .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
      if (
        !future.length ||
        !Number.isFinite(Date.parse(cal.updatedAt)) ||
        Math.abs(Date.now() - Date.parse(cal.updatedAt)) > 2 * 86400000
      )
        throw Error();
      $('agenda').textContent =
        'Upcoming high-impact USD events · Forex Factory schedule as of ' +
        new Date(cal.updatedAt).toLocaleString() +
        '. Times are local and may change.';
      for (const item of future.slice(0, 3)) {
        const p = document.createElement('p'),
          a = document.createElement('a');
        const id = [item.stableEventID, item.id].find((v) => /^[a-f0-9]{64}$/.test(v));
        a.href = id ? '/tools/economic-calendar?event=' + id : '/calendar';
        a.textContent = item.title.slice(0, 90);
        p.append(a, document.createTextNode(' · ' + new Date(item.time).toLocaleString()));
        $('releases').append(p);
      }
    } catch {
      $('agenda').textContent =
        'No recent schedule with confirmed upcoming USD times in this archive. Check the calendar for updates.';
    }
  }
  async function setupBrief(bundled) {
    renderBrief(bundled, bundled);
    let touched = false;
    const touch = () => {
      touched = true;
    };
    const area = $('daily');
    for (const type of ['input', 'click', 'keydown']) area.addEventListener(type, touch);
    let data = bundled;
    try {
      const current = await historyFrom(remote);
      if (current.matched.at(-1).d > data.matched.at(-1).d) data = current;
    } catch {
      /* Keep the dated local archive. */
    }
    for (const type of ['input', 'click', 'keydown']) area.removeEventListener(type, touch);
    if (!touched && data !== bundled) renderBrief(data, bundled);
  }
  function renderBrief(data, bundled) {
    const series = data.matched,
      last = series.at(-1).d,
      saved = preferences().brief;
    const requested = params.get('date');
    const choices = series.slice(120).map((p) => p.d);
    const picker = $('asof');
    picker.min = choices[0];
    picker.max = last;
    picker.value = choices.includes(requested) ? requested : last;
    $('focus').selectedIndex = S.keys.includes(params.get('focus'))
      ? S.keys.indexOf(params.get('focus'))
      : saved?.focus || 0;
    $('window').value = [20, 60, 120].includes(+params.get('window')) ? +params.get('window') : saved?.size || 20;
    const status =
      (data === bundled ? 'Bundled history' : 'Published archive') +
      ' through ' +
      date(last) +
      ' · ' +
      [...new Set(data.sources)].join(', ') +
      (data.sources.some((v) => v.includes('Yahoo'))
        ? ' · Recent Yahoo observations scaled to the Dukascopy series.'
        : '') +
      (Date.now() - Date.parse(last) > 4 * 86400000 ? ' Older archive.' : '') +
      ' Historical closes only.';
    $('freshness').textContent =
      (requested && !choices.includes(requested)
        ? 'Requested date unavailable. Showing the latest available close. '
        : '') + status;
    let previous = picker.value;
    function update(e) {
      if (e?.target === picker) {
        const chosen = picker.value;
        picker.value = picker.validity.valid ? choices.findLast((item) => item <= chosen) || previous : previous;
        $('freshness').textContent =
          (chosen !== picker.value ? 'No shared close on that date. Showing ' + date(picker.value) + '. ' : '') +
          status;
      }
      previous = picker.value;
      const position = choices.indexOf(previous);
      $('earlier').disabled = !position;
      $('later').disabled = position === choices.length - 1;
      const d = previous,
        size = +$('window').value,
        focus = $('focus').selectedIndex;
      const b = S.brief(series, d, size),
        m = b.markets[focus];
      $('summary').textContent =
        m.name +
        ' moved ' +
        signed(m.last) +
        ' from ' +
        date(b.prev) +
        ' to ' +
        date(d) +
        '. ' +
        m.rank +
        ' of the last ' +
        size +
        ' moves were at least this large in either direction, including this one. ' +
        b.up +
        ' of the three markets rose.';
      $('corr').textContent = 'Correlation to ' + m.name;
      $('metrics').innerHTML = b.markets
        .map(
          (row) =>
            '<tr><td>' +
            row.name +
            '</td><td>' +
            signed(row.last) +
            '</td><td>' +
            signed(row.change) +
            '</td><td>' +
            rate(row.volatility) +
            '</td><td>' +
            signed(row.belowHigh) +
            '</td><td>' +
            (row.correlations[focus]?.toFixed(2) ?? '—') +
            '</td></tr>'
        )
        .join('');
      $('comparison').textContent =
        date(b.start) +
        ' – ' +
        date(d) +
        ' · ' +
        size +
        ' shared weekday intervals. Weekends, holidays and gaps can extend an interval.';
      $('asset').href = '/market-memory?market=' + S.keys[focus] + '&event=fomc';
      $('permalink').href = '/research/studies?date=' + d + '&window=' + size + '&focus=' + S.keys[focus] + '#brief';
      $('snapshot').onclick = () =>
        download(
          'brief-' + d + '.json',
          JSON.stringify(
            {
              date: d,
              intervals: size,
              symbols: S.keys,
              sources: data.sources,
              method: 'https://www.fynxfinanceworld.com/research/studies#methods',
              ...b
            },
            null,
            2
          ),
          'application/json'
        );
      const box = $('since'),
        prior = preferences().brief;
      box.replaceChildren();
      if (prior) {
        const from = series.find((r) => r.d === prior.d),
          to = series.find((r) => r.d === d);
        const note = document.createElement('p'),
          forget = document.createElement('button');
        note.textContent =
          from && from.d < d
            ? 'Since your saved close on ' +
              date(from.d) +
              ' · ' +
              S.names.map((name, i) => name + ' ' + signed(100 * (to.closes[i] / from.closes[i] - 1))).join(' · ')
            : 'Saved ' +
              S.names[prior.focus] +
              ' on ' +
              date(prior.d) +
              '. Select a later close with coverage for both dates to compare.';
        forget.textContent = 'Forget saved close';
        forget.onclick = () => {
          if (store({ ...preferences(), brief: null })) update();
          else note.textContent = 'Storage unavailable.';
        };
        box.append(note, forget);
      }
      $('remember').onclick = () => {
        if (store({ ...preferences(), brief: { d, size, focus } })) update();
        else box.textContent = 'Browser storage unavailable. The brief still works without saving.';
      };
    }
    for (const [id, offset] of [
      ['earlier', -1],
      ['later', 1]
    ])
      $(id).onclick = () => {
        picker.value = choices[choices.indexOf(previous) + offset] || previous;
        $('freshness').textContent = status;
        update();
      };
    for (const id of ['asof', 'window', 'focus']) $(id).onchange = update;
    update();
    $('daily').hidden = false;
  }
  function setupLab() {
    const form = $('scenario'),
      out = $('results');
    for (const id of ['start', 'end']) {
      $(id).min = prices[0].d;
      $(id).max = prices.at(-1).d;
    }
    form.hidden = false;
    form.oninput = () => {
      out.textContent = 'Inputs changed. Run the scenario to update the results.';
      $('path').hidden = true;
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      $('path').hidden = true;
      const rows = prices.filter((r) => r.d >= $('start').value && r.d <= $('end').value);
      const weights = [0, 1, 2].map((i) => +$('w' + i).value),
        cost = +$('cost').value,
        loss = +$('loss').value;
      try {
        const result = S.stress(rows, weights, cost, loss);
        const recovery =
          result.recovery < 0
            ? 'No recovery by the end of this sample.'
            : 'Recovered on ' + date(rows[result.recovery].d) + '.';
        out.innerHTML =
          '<h3>' +
          date(rows[0].d) +
          ' – ' +
          date(rows.at(-1).d) +
          ' · ' +
          result.daily.length +
          ' intervals</h3>' +
          '<p>Compounded result <strong>' +
          signed(result.change) +
          '</strong>. Deepest drawdown <strong>' +
          signed(result.drawdown) +
          '</strong> from ' +
          date(rows[result.from].d) +
          ' to ' +
          date(rows[result.bottom].d) +
          '. ' +
          (result.drawdown < 0 ? recovery : '') +
          '</p>' +
          '<p>Lowest daily return <strong>' +
          signed(result.min) +
          '</strong> on ' +
          date(result.worst) +
          '. Contributions in percentage points before costs were ' +
          result.parts.map((v, i) => S.names[i] + ' ' + v.toFixed(2)).join(', ') +
          '.</p>' +
          '<h3>20-interval simulation</h3><p>' +
          result.breaches +
          ' of 1,000 simulated paths ended down at least ' +
          loss +
          '%. The 5th, 50th and 95th percentile returns were ' +
          [result.low, result.median, result.high].map(signed).join(', ') +
          '. These are resampled results, not forecasts.</p>';
        $('path').hidden = false;
        $('path').onclick = () =>
          download(
            'scenario-' + rows[0].d + '.csv',
            'date,return_pct,index,gold_weight,us500_weight,eurusd_weight,cost_bps\r\n' +
              rows
                .map((r, i) =>
                  [r.d, i ? result.daily[i - 1] : '', 100 * result.curve[i], ...weights, cost].join(',')
                )
                .join('\r\n')
          );
      } catch (err) {
        out.textContent = err.message;
      }
    };
    form.requestSubmit();
  }
  function practice() {
    const tasks = [
      [
        'Excluding 2020, did the 1% gold move occur more frequently on Fed days?',
        ['Yes', 'No'],
        0,
        '20 ÷ 64 is 31.25%, compared with 378 ÷ 2,007, about 18.8%.'
      ],
      [
        'A 10-day sample has three large moves. If one more of those ten qualifies, how much does the frequency rise?',
        ['1 percentage point', '10 percentage points', '4 percentage points'],
        1,
        'The frequency goes from 30% to 40%. Small samples make individual observations influential.'
      ],
      [
        'A hypothetical index falls from 100 to 80. What gain takes it back to its peak?',
        ['20%', '80%', '25%'],
        2,
        'The recovery starts from 80. Restoring 20 points requires 20 ÷ 80, or 25%.'
      ]
    ];
    const score = document.createElement('p'),
      done = new Set();
    score.setAttribute('role', 'status');
    tasks.forEach(([question, answers, correct, reason], i) => {
      const section = document.createElement('fieldset'),
        legend = document.createElement('legend'),
        result = document.createElement('p');
      legend.textContent = question;
      result.setAttribute('role', 'status');
      section.append(legend);
      answers.forEach((answer, j) => {
        const b = document.createElement('button');
        b.textContent = answer;
        b.onclick = () => {
          if (j === correct) done.add(i);
          else done.delete(i);
          result.textContent = (j === correct ? 'Correct. ' : 'Try again. ') + reason;
          score.textContent = done.size + ' of ' + tasks.length + ' correct this session.';
          section.querySelectorAll('button').forEach((btn) => btn.setAttribute('aria-pressed', btn === b));
        };
        section.append(b);
      });
      section.append(result);
      $('quiz').append(section);
    });
    $('quiz').append(score);
  }

  const instruments = {
    XAUUSD: 'Gold',
    XAGUSD: 'Silver',
    SPX500: 'US 500 CFD',
    NAS100: 'US Tech 100 CFD',
    US30: 'US 30 CFD',
    EURUSD: 'EUR/USD',
    GBPUSD: 'GBP/USD',
    USDJPY: 'USD/JPY',
    AUDUSD: 'AUD/USD',
    USDCAD: 'USD/CAD',
    USDCHF: 'USD/CHF',
    NZDUSD: 'NZD/USD',
    EURJPY: 'EUR/JPY',
    GBPJPY: 'GBP/JPY',
    EURGBP: 'EUR/GBP',
    BTCUSD: 'Bitcoin',
    ETHUSD: 'Ethereum'
  };
  function plot(pair) {
    const curves = pair.map((p) => p.curve.map((v) => 100 * v));
    const top = Math.ceil(Math.max(...curves.flat())),
      low = Math.floor(Math.min(...curves.flat()));
    const y = (n) => 10 + (160 * (top - n)) / (top - low || 1);
    const guides = [top, low, ...(top > 110 && low < 90 ? [100] : [])].map(
      (n) =>
        '<text x="2" y="' +
        (y(n) + 5) +
        '" fill="currentColor" font-size="15">' +
        n +
        '</text><path stroke="currentColor" opacity=".25" d="M47 ' +
        y(n) +
        'H699"/>'
    );
    const lines = curves.map(
      (arr, j) =>
        '<polyline stroke="' +
        (j ? 'currentColor' : 'var(--green)') +
        '" ' +
        (j ? 'stroke-dasharray="6 3"' : '') +
        ' stroke-width="2.3" fill="none" points="' +
        arr.map((v, i) => (47 + (652 * i) / (arr.length - 1)).toFixed(2) + ',' + y(v).toFixed(2)).join(' ') +
        '"/>'
    );
    $('pair-chart').innerHTML = guides.concat(lines).join('');
  }
  function pairs() {
    const form = $('pair'),
      box = $('pair-output'),
      note = $('pair-note');
    const [left, right] = ['left', 'right'].map((id, i) => {
      const el = $(id),
        selected = params.get(id);
      el.replaceChildren(...Object.entries(instruments).map(([k, v]) => new Option(v, k)));
      el.value = Object.hasOwn(instruments, selected) ? selected : S.keys[i];
      return el;
    });
    if (['20', '60', '252', '756'].includes(params.get('length'))) $('length').value = params.get('length');
    form.hidden = false;
    let version = 0;
    form.onchange = () => {
      version++;
      box.hidden = true;
      note.textContent = 'Settings changed. Select Compare to update both series.';
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const token = ++version,
        ids = [left.value, right.value],
        n = +$('length').value;
      box.hidden = true;
      if (ids[0] === ids[1]) {
        note.textContent = 'Choose two different instruments.';
        return;
      }
      note.textContent = 'Matching dates for both markets…';
      try {
        const data = await Promise.all(ids.map((k) => read(local + 'bars/' + k + '-D1.json')));
        if (token !== version) return;
        const series = data.map((f, i) => {
          if (f.symbol !== ids[i] || f.timeframe !== 'D1') throw Error();
          return window.FynxMarketMemory.series(f.bars);
        });
        const rows = S.matched(series, Date.now(), 2).slice(-n - 1);
        const result = S.pairStats(rows, n);
        const { paths, corr } = result;
        note.textContent =
          'Dukascopy · Bundled FYNX archive · ' +
          date(rows[0].d) +
          ' – ' +
          date(rows.at(-1).d) +
          ' · ' +
          n +
          ' intervals';
        const label = ids.map((k) => instruments[k]);
        $('first').textContent = label[0] + ' (solid)';
        $('second').textContent = label[1] + ' (dashed)';
        $('pair-story').textContent =
          label[0] +
          ' returned ' +
          signed(paths[0].change) +
          ' and ' +
          label[1] +
          ' returned ' +
          signed(paths[1].change) +
          '. Daily return correlation was ' +
          (corr == null ? 'unavailable' : corr.toFixed(2)) +
          '.';
        $('paths').innerHTML = paths
          .map((p, i) => {
            const when = (idx) => (p.drawdown === 0 ? '—' : idx < 0 ? 'Unrecovered' : rows[idx].d);
            return (
              '<tr><td><a href="/market-memory?market=' +
              ids[i] +
              '&amp;event=fomc">' +
              label[i] +
              '</a></td><td>' +
              signed(p.change) +
              '</td><td>' +
              signed(p.drawdown) +
              '</td><td>' +
              when(p.from) +
              '</td><td>' +
              when(p.bottom) +
              '</td><td>' +
              when(p.recovery) +
              '</td></tr>'
            );
          })
          .join('');
        $('pair-link').href = '/research/studies?left=' + ids[0] + '&right=' + ids[1] + '&length=' + n + '#markets';
        $('pair-file').onclick = () =>
          download(
            ids.join('-') + '-' + n + '.csv',
            'date,' +
              ids.join(',') +
              '\r\n' +
              rows.map((r, i) => [r.d, ...paths.map((p) => 100 * p.curve[i])].join(',')).join('\r\n')
          );
        plot(paths);
        box.hidden = false;
      } catch {
        if (token === version)
          note.textContent = 'Could not load enough matched observations. Check the connection and try again.';
      }
    };
    const show = () => {
      if (location.hash === '#markets' && !version) form.requestSubmit();
    };
    window.addEventListener('hashchange', show);
    if (params.has('left')) form.requestSubmit();
    else show();
  }
  async function newsroom() {
    const note = $('brief-news-note');
    try {
      const response = await window.FynxTerminalData.loadBriefing({ edition: window.FynxEdition?.get() || 'us' });
      const articles = response.items
        .filter(
          (item) =>
            item.title &&
            Number.isFinite(Date.parse(item.publishedAt)) &&
            Date.parse(item.publishedAt) <= Date.now() &&
            Date.now() - Date.parse(item.publishedAt) < 86400000 * 7
        )
        .slice(0, 3);
      if (!articles.length || response.status === 'unavailable') throw Error();
      note.textContent =
        (response.status === 'fresh' && !response.stale ? 'Current feed' : 'Saved coverage') +
        ' · Publication times are local. These articles are separate from the selected historical close.';
      for (const item of articles) {
        const a = document.createElement('a'),
          line = document.createElement('p');
        a.href = window.FynxCoverage?.href(item) || window.FYNXNewsReaderData.href(item);
        a.textContent = item.title;
        line.append(
          a,
          document.createTextNode(
            ' · ' + (item.source ? item.source + ' · ' : '') + new Date(item.publishedAt).toLocaleString()
          )
        );
        $('brief-news').append(line);
      }
    } catch {
      note.textContent = 'The latest headlines are unavailable in this view. Open Your News to check coverage.';
    }
  }

  async function start() {
    practice();
    pairs();
    const status = $('loading');
    status.hidden = false;
    try {
      const [archive, events] = await Promise.all([historyFrom(local), read('/assets/data/decision-dates.json')]);
      prices = archive.matched;
      calendar = events;
      setupStudy();
      setupLab();
      status.hidden = true;
      agenda();
      newsroom();
      const briefReady = setupBrief(archive);
      if (['#brief', '#lab', '#practice', '#methods', '#markets'].includes(location.hash) && !interacted)
        document.querySelector(location.hash).scrollIntoView();
      await briefReady;
    } catch {
      status.hidden = false;
      status.textContent =
        'The interactive archive could not load. The published findings and sources remain available. ';
      const retry = document.createElement('button');
      retry.textContent = 'Reload';
      retry.onclick = () => location.reload();
      status.append(retry);
    }
    if (['#events', '#brief', '#markets', '#lab', '#practice', '#methods'].includes(location.hash) && !interacted)
      document.querySelector(location.hash).scrollIntoView();
  }
  let interacted = false;
  for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart'])
    window.addEventListener(
      type,
      () => {
        interacted = true;
      },
      { once: true, passive: true }
    );
  start();
})();
