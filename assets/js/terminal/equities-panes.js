(window.FynxTerminalPlugins ||= []).push((T, PG) => {
  'use strict';
  if (!PG) return;
  const {el, btn, finite, signed, fmt, tone, Studio: X, ProDesk: K, S} = T,
    E = window.FynxEquityCore;
  const list = (o) => Object.fromEntries(o.map((s) => [s, s]));
  const ext = (text, url) => T.link(text, url, 'eq-source');
  const go = (text, page, arg) => btn(text, 'eq-btn', () => PG.open(page, arg));
  const field = (label, placeholder = 'Filter') => {
    const f = el('input', 'eq-input');
    f.type = 'search';
    f.placeholder = placeholder;
    f.maxLength = 80;
    f.setAttribute('aria-label', label);
    return f;
  };
  const unavailable = (c, message) => c.body.append(c.note(message), c.button('Retry', c.retry));
  const px = (v) => (finite(v) ? fmt(v, 2) : '—');
  async function watch(c) {
    const {body, button, box, p, sym, update, select, stamp, pct} = c;
    const {wl, editItem, addFlow} = X.watchTools;
    const w = wl(),
      l = w.lists[w.cur],
      symbols = l.items.map((x) => x.s);
    const groups = Object.fromEntries(w.lists.map((x, i) => [i, x.name]));
    const choose = select('Watchlist', groups, w.cur, (key) => {
      w.cur = Number(key);
      X.write('mywl', w);
      T.R('mywl');
      c.retry();
    });
    const rows = box('watch'),
      hint = c.note('');
    const sort = select(
      'Order watchlist',
      {manual: 'List order', name: 'Ticker', chg: 'Change %', price: 'Price'},
      p.sort,
      (s) => {
        p.sort = sort.value = s;
        c.save();
        draw();
      }
    );
    body.append(
      box(
        'controls',
        choose,
        button('+', addFlow, 'Add symbol'),
        button(p.tiles ? 'Rows' : 'Tiles', () => update({tiles: !p.tiles})),
        go('Manage', 'mywl')
      ),
      box('controls', sort, hint),
      rows
    );
    function draw() {
      if (!c.valid()) return;
      const values = symbols.map((s) => ({s, q: E.latest(X.quote(s), S.symQuotes[s])}));
      const dates = values.map((r) => Date.parse(r.q?.asOf)).filter(finite);
      hint.textContent = dates.length ? 'Oldest · ' + stamp(new Date(Math.min(...dates)).toISOString()) : 'Delayed quotes';
      rows.replaceChildren();
      rows.classList.toggle('eq-tiles', p.tiles);
      if (!p.tiles) rows.append(box('qrow', ...['Ticker', 'Last', 'Change', '%', ''].map((x) => el('span', '', x))));
      if (sort.value === 'name') values.sort((a, b) => a.s.localeCompare(b.s));
      else if (sort.value !== 'manual') {
        const k = sort.value === 'chg' ? 'changePercent' : 'price';
        values.sort((a, b) => (b.q?.[k] ?? -Infinity) - (a.q?.[k] ?? -Infinity));
      }
      for (const {s, q} of values) {
        const pick = button(T.shortOf(s), () => c.pick(s), 'Link ' + s);
        const delta = X.chgAbs(q),
          dir = tone(q?.changePercent);
        const item = box(
          'qrow',
          pick,
          el('b', '', q ? X.fmtPx(s, q.price) : '—'),
          el('span', tone(delta), signed(delta, X.dp(s))),
          el('strong', dir, pct(q?.changePercent)),
          button('⋯', () => editItem(s), 'Edit ' + s)
        );
        item.classList.toggle('eq-selected', s === sym);
        const text = q ? (q.source || 'Terminal quote') + ' · ' + stamp(q.asOf) : 'Quote unavailable';
        pick.setAttribute('aria-description', text);
        item.title = text;
        pick.title = s + ' · ' + text;
        item.onclick = (e) => {
          if (!e.target.closest('button')) c.pick(s);
        };
        rows.append(item);
      }
      if (!values.length) rows.append(c.note('This list is empty. Add a market with +.'));
      rows.append(c.note('Delayed quotes · select a row to link it.'));
    }
    draw();
    // Reuse the linked chart request. A late snapshot must not put the
    // selected watchlist row back on an older price.
    if (symbols.includes(sym)) c.getBars(sym).then(draw, () => {});
    const ticks = () => {
      if (c.valid() && !body.contains(document.activeElement)) draw();
    };
    window.addEventListener('fynx:ticks', ticks);
    c.onCleanup(() => window.removeEventListener('fynx:ticks', ticks));
    for (let i = 0; i < symbols.length; i += 20) {
      await X.wantQuotes(symbols.slice(i, i + 20));
      if (!c.valid()) return;
      draw();
    }
  }
  async function movers(c) {
    const {body, box, p, sym, update, compact, pct, button, select} = c;
    const mode = select('Rank movers', list(['Gainers', 'Losers', 'Active']), p.mode, (v) => update({mode: v}));
    const floor = select('Minimum price', {0: 'All prices', 1: '$1+', 5: '$5+', 10: '$10+'}, p.floor || 0, (v) =>
      update({floor: +v})
    );
    const out = box('list', c.note('Loading Nasdaq listings…'));
    body.append(box('controls', mode, floor, go('Scan', 'scan')), out);
    const data = await c.scan();
    if (!c.valid()) return;
    const ranked = E.rank(
      data.rows.filter((x) => x.price >= (p.floor || 0)),
      p.mode
    );
    out.replaceChildren(
      c.note('Nasdaq · ' + data.time),
      box('mrow', ...['Symbol', 'Last', 'Change', 'Volume'].map((s) => el('span', '', s)))
    );
    for (const r of ranked.slice(0, 60)) {
      const b = button('', () => c.pick(r.symbol), 'Link mover ' + r.symbol);
      b.title = r.name + ' · ' + r.sector;
      b.classList.add('eq-mrow');
      b.classList.toggle('eq-selected', sym === r.symbol);
      b.append(
        el('strong', '', r.symbol),
        el('span', '', px(r.price)),
        el('b', tone(r.change), pct(r.change)),
        el('span', '', compact(r.volume))
      );
      out.append(b);
    }
    if (!ranked.length) out.append(c.note('No matching Nasdaq listings.'));
  }
  async function filings(c) {
    const {body, sym, button, select, box, note, p, update} = c;
    const q = field('Search filings', 'Form or text');
    const options = {
      all: 'All forms',
      reports: 'Annual & quarterly',
      current: 'Current reports',
      insider: 'Insiders',
      ownership: '13D / 13G',
      proxy: 'Proxies',
      registration: 'Offerings',
      letters: 'SEC letters'
    };
    const menu = select('Filing type', options, p.form || 'all', (v) => {
      menu.value = v;
      p.form = v;
      c.save();
      draw();
    });
    const description = (f) => {
      const name = T.Filings.descOf(f);
      if (f.form === '144') return 'Proposed sale of securities';
      if (f.form === '4' && /^FORM 4$/i.test(name)) return 'Insider ownership change';
      if (f.form === '3' && /^FORM 3$/i.test(name)) return 'Initial insider ownership';
      return name;
    };
    const out = box('list', note('Loading SEC EDGAR…'));
    body.append(box('controls', menu, q, go('All', 'filings', sym)), out);
    let d,
      limit = 40;
    function draw() {
      if (!d) return;
      const filter = q.value.trim().toLowerCase(),
        key = menu.value;
      const matches = d.filings.filter(
        (f) =>
          (key === 'all' ||
            key === f.group ||
            (key === 'reports' && ['annual', 'quarterly'].includes(f.group)) ||
            (key === 'letters' && /^(CORRESP|UPLOAD)$/.test(f.form))) &&
          [f.form, description(f), f.filed, ...(f.items || []).map((x) => x.code + ' ' + x.title)]
            .join(' ')
            .toLowerCase()
            .includes(filter)
      );
      out.replaceChildren(
        box(
          'controls',
          note('CIK ' + String(d.cik).padStart(10, '0') + ' · ' + matches.length + ' matches'),
          ext('EDGAR ↗', d.secURL)
        )
      );
      for (const f of matches.slice(0, limit)) {
        const a = ext('', f.url || f.index);
        a.classList.add('eq-filing');
        a.append(
          el('time', '', f.filed),
          el('b', '', f.form),
          el(
            'span',
            '',
            (f.items || [])
              .map((x) => x.title)
              .filter(Boolean)
              .join(', ') || description(f)
          )
        );
        out.append(a);
      }
      if (matches.length > limit)
        out.append(
          button('Show more', () => {
            limit += 40;
            draw();
          })
        );
      if (!matches.length) out.append(note('No matches in these recent filings.'));
      out.append(note('SEC EDGAR · ' + d.filings.length + ' recent filings. Open EDGAR for the full archive.'));
    }
    q.oninput = () => {
      limit = 40;
      draw();
    };
    try {
      d = await T.Filings.load(sym);
    } catch (err) {
      if (c.valid()) {
        out.replaceChildren();
        unavailable(c, err.notFound ? 'No matching SEC company in the directory.' : 'SEC filing index unavailable.');
      }
      return;
    }
    if (c.valid()) draw();
  }
  async function news(c) {
    const {body, box, sym, select, p, update, note, stamp} = c;
    const feed = select(
      'News coverage',
      {company: sym, stocks: 'Stocks', all: 'Market wire', technology: 'Technology', finance: 'Finance', macro: 'Macro'},
      p.feed,
      (v) => update({feed: v})
    );
    const q = field('Filter news', 'Find a headline');
    const out = box('list', note('Checking the news wire…'));
    body.append(box('controls', feed, q, go('Wire', 'wire')), out);
    const linked = p.feed === 'company';
    const [wire, result] = await Promise.all([
      T.loadNews(linked ? 'stocks' : p.feed).catch(() => null),
      linked ? K.once('eq:search:' + sym, () => T.fnMarket({op: 'search', q: sym}), 120000).catch(() => null) : null
    ]);
    if (!c.valid()) return;
    const name = (result?.quotes?.find((r) => r.symbol === sym)?.name || T.nameOf(sym))
      .split(/[,]|\s+(?:Inc|Corp|Co\.|plc|Holdings|Limited|Ltd|Class)\b/i)[0]
      .trim();
    const mentions = (h) => {
      const text = (h.title || '').toUpperCase();
      return (
        (name.length >= 4 && text.includes(name.toUpperCase())) ||
        (text.split(/[^A-Z0-9.-]+/).includes(sym) && sym.length > 2) ||
        text.includes('$' + sym + ' ')
      );
    };
    const all = [
      ...(wire?.items || []).filter((h) => !linked || mentions(h)),
      ...(result?.news || []).map((h) => ({...h, source: h.publisher || 'Yahoo Finance'}))
    ];
    const dedup = new Map();
    for (const h of all) if (h.title && !dedup.has(h.title.toLowerCase())) dedup.set(h.title.toLowerCase(), h);
    const items = [...dedup.values()].sort((a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0));
    function draw() {
      out.replaceChildren();
      if (linked) out.append(note('Company mentions and related Yahoo Finance results'));
      for (const h of items) {
        if (!(h.title + ' ' + h.source).toLowerCase().includes(q.value.toLowerCase())) continue;
        const b = btn('', 'eq-story', () => PG.open('article', h));
        b.append(el('span', '', h.title), el('small', '', (h.source || 'FYNX') + ' · ' + stamp(h.publishedAt)));
        const row = box('article', b);
        if (/^https:\/\//i.test(h.url || '')) {
          const a = ext('↗', h.url);
          a.setAttribute('aria-label', 'Original source · ' + h.title);
          row.append(a);
        }
        out.append(row);
      }
      if (!out.querySelector('.eq-story'))
        out.append(
          note(!wire && !result ? 'News temporarily unavailable.' : 'No matching headlines.'),
          c.button('Retry', c.retry)
        );
    }
    q.oninput = draw;
    draw();
  }
  async function chart(c) {
    const {p, body, box, button, sym, select, update, note} = c;
    body.classList.add('eq-chart');
    const controls = box('controls'),
      holder = box('graph', note('Loading ' + sym + ' price history…'));
    const settings = el('details', 'eq-indicators'),
      summary = el('summary', 'eq-btn', 'Studies'),
      options = box('studies');
    const lower = select('Lower study', E.lower, p.lower);
    const find = field('Search studies', 'Search studies');
    const header = box('controls'),
      favoritesPreference = 'equities-favorites-v1',
      stored = X.read(favoritesPreference, []);
    const favorites = new Set(
      Array.isArray(stored)
        ? stored.filter((id) => [...Object.keys(E.overlays), ...Object.keys(E.lower), 'volume'].includes(id))
        : []
    );
    let starred = false;
    const anchor = select(
      'VWAP reset',
      {visible: 'Visible', day: 'Session', week: 'Weekly', month: 'Monthly', quarter: 'Quarterly', year: 'Yearly'},
      p.anchor
    );
    const average = select('Average type', {MA: 'MA', EMA: 'EMA'}, p.average);
    const period = el('input', 'eq-input');
    period.type = 'number';
    period.min = 2;
    period.max = 500;
    period.value = p.period;
    period.required = true;
    period.setAttribute('aria-label', 'Average period');
    const bands = el('input');
    bands.type = 'checkbox';
    bands.checked = p.bands;
    const bandLabel = el('label');
    bandLabel.append(bands, '±1σ');
    const star = (id, label) => {
      const b = button(
        '',
        () => {
          if (favorites.has(id)) favorites.delete(id);
          else favorites.add(id);
          X.write(favoritesPreference, [...favorites]);
          paint();
          filter();
        },
        'Favorite ' + label
      );
      const paint = () => {
        b.textContent = favorites.has(id) ? '★' : '☆';
        b.setAttribute('aria-pressed', String(favorites.has(id)));
      };
      paint();
      return b;
    };
    const favoriteOnly = button(
      '★',
      () => {
        starred = !starred;
        favoriteOnly.setAttribute('aria-pressed', String(starred));
        filter();
      },
      'Show favorite studies'
    );
    header.append(find, favoriteOnly);
    const row = box('study', lower);
    const lowerStar = () => {
      if (row.lastChild !== lower) row.lastChild.remove();
      if (lower.value !== 'none') row.append(star(lower.value, E.lower[lower.value]));
    };
    lower.onchange = lowerStar;
    lowerStar();
    options.append(row);
    const entries = {volume: 'Volume', ...E.overlays};
    const set = new Set(p.indicators);
    for (const [id, label] of Object.entries(entries)) {
      const lab = el('label'),
        check = el('input');
      check.type = 'checkbox';
      check.checked = id === 'volume' ? p.volume : set.has(id);
      check.onchange = () => {
        if (check.checked) set.add(id);
        else set.delete(id);
      };
      lab.append(check, el('span', '', label));
      const group = box('study', lab, star(id, label));
      group.dataset.study = id;
      const extra =
        id === 'vwap' ? box('parameters', anchor, bandLabel) : id === 'custom' ? box('parameters', average, period) : null;
      if (extra) {
        group.append(extra);
        extra.hidden = !check.checked;
        check.addEventListener('change', () => {
          extra.hidden = !check.checked;
        });
      }
      options.append(group);
    }
    function filter() {
      const match = (id, label) =>
        label.toLowerCase().includes(find.value.trim().toLowerCase()) && (!starred || favorites.has(id));
      let count = 0;
      for (const n of options.querySelectorAll('[data-study]')) {
        n.hidden = !match(n.dataset.study, entries[n.dataset.study]);
        if (!n.hidden) count++;
      }
      for (const opt of lower.options) {
        const hit = match(opt.value, opt.text) && opt.value !== 'none';
        opt.hidden = !hit && opt.value !== lower.value && opt.value !== 'none';
        if (hit) count++;
      }
      find.setAttribute('aria-description', count + ' studies. Lower studies are in the first dropdown.');
      empty.hidden = count > 0;
    }
    const empty = note('No matching studies.');
    empty.hidden = true;
    options.append(empty);
    find.oninput = filter;
    if (p.volume) set.add('volume');
    settings.append(
      summary,
      box(
        'options',
        header,
        options,
        box(
          'controls',
          button('Apply studies', () => {
            if (set.has('custom') && !period.reportValidity()) return;
            update({
              volume: set.has('volume'),
              indicators: [...set].filter((k) => k !== 'volume'),
              lower: lower.value,
              anchor: anchor.value,
              bands: bands.checked,
              average: average.value,
              period: period.valueAsNumber || p.period
            });
          }),
          button('Cancel', () => c.retry())
        )
      )
    );
    const ranges = select('Chart range', list(Object.keys(E.ranges)), p.range, (v) => update({range: v}));
    const style = select('Chart style', list(['Candles', 'Line', 'Area', 'OHLC']), p.style, (v) => update({style: v}));
    const compare = button(
      p.compare ? p.compare + ' ×' : '+ Compare',
      () =>
        p.compare
          ? update({compare: ''})
          : T.openFinder({
              title: 'Compare with ' + sym,
              onPick: (m) => {
                if (c.valid()) update({compare: E.ticker(m.symbol)});
              }
            }),
      p.compare ? 'Remove comparison' : 'Compare symbol'
    );
    controls.append(ranges, style, settings, compare);
    body.append(controls, holder);
    const range = E.ranges[p.range];
    const [data, other] = await Promise.all([
      c.getBars(sym, range),
      p.compare ? c.getBars(p.compare, range).catch(() => null) : null
    ]);
    if (!c.valid()) return;
    const rows = E.bars(data);
    if (rows.length < 2) {
      holder.replaceChildren(note('No chart history available for ' + sym + '.'), button('Retry', c.retry));
      return;
    }
    const source = [data.source || 'Yahoo Finance · delayed', rows.at(-1).date].join(' · ');
    T.equityChart(holder, rows, p, controls, {
      ...c,
      source,
      fallback: data.fallback,
      other: E.bars(other),
      options: S.opts?.underlyings?.[sym]
    });
  }
  T.equityPanes = {watch, movers, filings, news, chart, company: (c) => T.equityCompany(c)};
});
