/* Company research for one linked instrument. Use the same SEC, scanner,
 * Cboe and price adapters as the full pages. Keep their access checks there. */
(window.FynxTerminalPlugins ||= []).push((T, PG) => {
  'use strict';
  const {el, btn, finite, fmt, signed, tone, ProDesk: K, S} = T,
    E = window.FynxEquityCore,
    F = window.FynxProDesk;
  const px = (v) => (finite(v) ? fmt(v, 2) : '—');
  const pc = (v) => (finite(v) ? fmt(v, 2) + '%' : '—');
  const multiple = (v) => (finite(v) ? fmt(v, 2) + '×' : '—');
  const go = (label, id, sym) => btn(label + ' ›', 'eq-btn', () => PG.open(id, sym));
  const source = (label, url) => T.link(label + ' ↗', url, 'eq-source');
  function table(cols, rows) {
    const t = el('table', 'eq-table'),
      head = el('tr');
    for (const title of cols) head.append(el('th', '', title));
    t.append(head);
    for (const row of rows) {
      const tr = el('tr');
      for (const v of row) {
        const td = el('td');
        td.append(v ?? '—');
        tr.append(td);
      }
      t.append(tr);
    }
    return t;
  }
  function metrics(items) {
    const block = el('dl', 'eq-metrics');
    for (const [name, value] of items) block.append(el('dt', '', name), el('dd', '', value ?? '—'));
    return block;
  }
  const title = (s) => el('div', 'eq-subtitle', s);
  const nasdaq = (sym, q) =>
    K.once(
      'eq:' + q + ':' + sym,
      () => K.research({action: 'equity', symbol: sym, q}, (d) => d.symbol === sym && d.read),
      q === 'summary' ? 120000 : 3600000
    );
  async function overview(c, out) {
    const {sym, box, stamp, compact, money, pct, note} = c;
    const quote = box('quote', note('Loading ' + sym + '…')),
      depth = box('depth'),
      market = box('market'),
      summary = box('summary');
    out.append(quote, depth, market, summary);
    const info = nasdaq(sym, 'summary').catch(() => null),
      scanner = c.scan().catch(() => null);
    const d = await c.getBars(sym).catch(() => null);
    if (!c.valid()) return;
    const q = E.latest(d, XQuote(sym));
    const r = q?.changePercent;
    quote.replaceChildren(
      el('div', 'eq-name', [d?.name || q?.name || T.nameOf(sym), q?.exchange].filter(Boolean).join(' · '))
    );
    if (finite(q?.price)) {
      const line = box(
        'price',
        el('strong', '', px(q.price)),
        el('span', tone(r), signed(T.Studio.chgAbs(q), 2) + '  ' + pct(r))
      );
      quote.append(
        line,
        note([q.currency, q.source || 'Yahoo Finance · delayed', stamp(q.asOf)].filter(Boolean).join(' · '))
      );
      for (const [label, a, b] of [
        ['Day', q.dayLow, q.dayHigh],
        ['52W', q.low52, q.high52]
      ]) {
        if (!finite(a) || !finite(b) || b < a) continue;
        const track = box('track'),
          pin = el('i');
        pin.style.left = E.clamp((100 * (q.price - a)) / (b - a || 1), 0, 100) + '%';
        track.append(pin);
        quote.append(box('range', el('span', '', label), el('span', '', px(a)), track, el('span', '', px(b))));
      }
    } else quote.append(note('Quote unavailable.'));
    const returns = box('returns'),
      bars = E.bars(d);
    for (const range of ['1M', '3M', '6M', '1Y']) {
      const value = E.returns(bars, range);
      returns.append(box('return', el('small', '', range), el('b', tone(value), pct(value))));
    }
    quote.append(
      returns,
      note((d?.fallback ? 'Fallback returns · ' : 'Adjusted returns · ') + (d?.rows?.at(-1)?.date || 'history unavailable'))
    );
    const [snap, data] = await Promise.all([info, scanner]);
    if (!c.valid()) return;
    const item = data?.map.get(sym),
      s = snap?.summary,
      u = S.opts?.underlyings?.[sym];
    const validBook = (bid, ask) => finite(bid) && finite(ask) && bid > 0 && ask >= bid;
    const useN = validBook(s?.bid?.price, s?.ask?.price);
    const bid = useN ? s.bid.price : u?.bid,
      ask = useN ? s.ask.price : u?.ask;
    if (validBook(bid, ask)) {
      const side = (v, n) => px(v) + (finite(n) ? ' × ' + fmt(n, 0) : '');
      depth.append(
        table(
          ['Bid × size', 'Ask × size', 'Spread'],
          [
            [
              side(bid, useN ? s.bid.size : u.bidSize),
              side(ask, useN ? s.ask.size : u.askSize),
              px(ask - bid) + ' · ' + pc((200 * (ask - bid)) / (ask + bid))
            ]
          ]
        ),
        note((useN ? 'Nasdaq · retrieved ' + stamp(snap.read.summary) : 'Cboe · ' + stamp(u.asOf)) + ' · delayed')
      );
    } else depth.append(note('Bid and ask unavailable.'));
    market.append(
      title(item?.sector || 'Market data'),
      metrics([
        ['Prev. close', px(q?.previousClose)],
        ['Volume', compact(q?.volume)],
        ['Market cap', money(s?.marketCap ?? item?.cap)],
        ['Dividend yield', pc(s?.yieldPct)],
        ['Ex-dividend', s?.exDate || '—']
      ])
    );
    if (s || item) market.append(note('Nasdaq · ' + (s ? 'retrieved ' + stamp(snap.read.summary) : data.time)));
    summary.append(note('Reading SEC statements…'));
    const result = await statements(sym);
    if (!c.valid()) return;
    if (result) {
      const {head: h, doc} = result;
      const pe = h?.eps > 0 && q?.price > 0 && q.currency === 'USD' ? q.price / h.eps : null;
      const cap = s?.marketCap ?? item?.cap;
      summary.replaceChildren(
        title((h.ttm ? 'Trailing year' : 'Fiscal year') + ' · ' + h.end),
        metrics([
          ['Revenue', money(h.revenue)],
          ['Net income', money(h.netIncome)],
          ['Free cash flow', money(h.fcf)],
          ['Operating margin', K.pct(F.div(h.operatingIncome, h.revenue))],
          ['Profit margin', K.pct(F.div(h.netIncome, h.revenue))],
          ['Diluted EPS' + (h.ttm ? ' (calc.)' : ''), px(h.eps)],
          ['P/E', multiple(pe)],
          ['Market cap + net debt', money(finite(cap) && finite(h.netDebt) ? cap + h.netDebt : null)],
          ['Shares outstanding', compact(doc.coverShares?.value)]
        ]),
        note('SEC EDGAR · filed ' + h.known + (doc.coverShares ? ' · shares at ' + doc.coverShares.asOf : ''))
      );
    } else summary.replaceChildren(note('No SEC figures available for this symbol.'));
  }
  const XQuote = (sym) => E.latest(T.Studio.quote(sym), S.symQuotes[sym]);
  async function statements(sym) {
    const [doc, ac] = await Promise.all([K.loadStatements(sym).catch(() => null), K.loadActions(sym).catch(() => null)]);
    if (!doc) return null;
    const quarters = F.columns(doc.quarterly, ac?.splits || []),
      annual = F.columns(doc.annual, ac?.splits || []);
    const head = F.trailing(quarters, quarters.length - 1) || annual.at(-1);
    return head ? {doc, head, annual, quarters} : null;
  }
  async function company(c) {
    const {sym, body, p, box, select, button, update, note, compact, money, stamp, pct} = c;
    const tab = p.tab;
    const fundSearch = () =>
      source('SEC funds reporting ' + sym, '/markets/funds?holding=' + encodeURIComponent(sym) + '#holdings');
    const choices = select('Company view', E.tabs, tab, (v) => update({tab: v}));
    const out = box('company', note('Loading ' + sym + '…'));
    const jump = (label, k) => button(label, () => update({tab: k}));
    body.append(box('controls', choices, go('Full', 'des', sym), jump('Tools', 'research')), out);
    const fail = (message) => out.replaceChildren(note(message), button('Retry', c.retry));
    const section = (...nodes) => out.replaceChildren(...nodes);
    const ns = 'https://www.nasdaq.com/market-activity/stocks/' + encodeURIComponent(sym.toLowerCase());
    if (tab === 'overview') {
      section();
      return overview(c, out);
    }
    if (tab === 'congress') {
      section(
        title('Congressional disclosures'),
        note(
          'Search by member in the official filing portals. FYNX has no automatic congressional trade feed for ' + sym + '.'
        ),
        box(
          'tools',
          source('House reports', 'https://disclosures-clerk.house.gov/FinancialDisclosure/'),
          source('Senate reports', 'https://efdsearch.senate.gov/search/')
        ),
        note('Company officers and reporting owners file separately with the SEC.'),
        go('SEC insider transactions', 'insiders', sym)
      );
      return;
    }
    if (tab === 'research') {
      section(title('Company research'));
      const entries = [
        ['Statements', 'stmt'],
        ['KPIs', 'fchart'],
        ['Peer valuation', 'relval'],
        ['Dividends', 'dvd'],
        ['P/E bands', 'bands'],
        ['Reverse DCF', 'value'],
        ['Earnings preview', 'earnprev'],
        ['Risk factors', 'risks'],
        ['SEC filings', 'filings'],
        ['Insider trades', 'insiders'],
        ['Chart tools', 'chart'],
        ['Company report', 'report']
      ];
      const tools = box(
        'tools',
        ...entries.filter(([, id]) => T.PAGE_NAMES.includes(id.toUpperCase())).map(([label, id]) => go(label, id, sym))
      );
      tools.append(go('News', 'news', {q: sym}), source('Price alerts', '/tools/price-alerts'), fundSearch());
      tools.append(jump('Congress filings', 'congress'));
      out.append(tools);
      return;
    }
    if (tab === 'accounts' || tab === 'debt') {
      const data = await statements(sym);
      if (!c.valid()) return;
      if (!data) return fail('SEC financial statements unavailable.');
      const {doc, annual, quarters} = data;
      if (tab === 'debt') {
        const m = doc.maturities;
        if (!m) return fail('No long-term principal schedule in the available SEC facts.');
        const names = ['Next 12 months', 'Year 2', 'Year 3', 'Year 4', 'Year 5', 'After year 5'];
        section(
          title('Principal due from ' + m.end),
          metrics(names.map((k, i) => [k, money(m.buckets[i])])),
          note('USD · SEC 10-K filed ' + m.filed + ' · missing buckets excluded.'),
          source(
            'Filing',
            'https://www.sec.gov/Archives/edgar/data/' +
              doc.cik +
              '/' +
              m.accession.replace(/-/g, '') +
              '/' +
              m.accession +
              '-index.htm'
          )
        );
      } else {
        section(go('Full statements & ratios', 'stmt', sym));
        for (const [label, series] of [
          ['Quarterly', quarters],
          ['Annual', annual]
        ]) {
          out.append(
            title(label + ' · USD'),
            table(
              ['Ended', 'Revenue', 'Profit', 'FCF'],
              series
                .slice(-8)
                .reverse()
                .map((h) => [h.end, money(h.revenue), money(h.netIncome), money(h.fcf)])
            )
          );
        }
        out.append(note('SEC EDGAR · includes derived quarters. See statements for filing dates and calculations.'));
      }
      return;
    }
    if (tab === 'analysts' || tab === 'estimates') {
      const d = await nasdaq(sym, 'analysts').catch(() => null);
      if (!c.valid()) return;
      if (!d) return fail('Nasdaq analyst data unavailable.');
      const {ratings, target, estimates} = d;
      section(box('controls', jump('Analysts', 'analysts'), jump('EPS forecasts', 'estimates')));
      if (tab === 'analysts') {
        out.append(
          title('Analyst consensus'),
          metrics([
            ['Recommendation', ratings?.consensus],
            ['Target · USD', px(target?.mean)],
            ['Low / high', px(target?.low) + ' / ' + px(target?.high)]
          ])
        );
        if (target) {
          out.append(
            title('Recommendations'),
            table(
              ['Date', 'Buy', 'Hold', 'Sell'],
              [
                ['Current', target.buy, target.hold, target.sell],
                ...target.history
                  .slice()
                  .reverse()
                  .map((h) => [h.date, h.buy, h.hold, h.sell])
              ]
            )
          );
        }
        if (ratings?.brokers?.length) out.append(title('Contributors'), note(ratings.brokers.join(' · ')));
        out.append(
          note('Nasdaq · ratings and target coverage may differ. Retrieved ' + stamp(d.read.target || d.read.ratings)),
          source('Nasdaq analysts', ns + '/analyst-research')
        );
      } else if (estimates) {
        const quote = await c.getBars(sym).catch(() => null);
        if (!c.valid()) return;
        const next = estimates.annual.find(
          (x) =>
            Number.isFinite(Date.parse('1 ' + x.period)) &&
            Date.parse('1 ' + x.period + ' UTC') >= Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)
        );
        if (next?.eps > 0 && quote?.price > 0 && quote.currency === 'USD')
          out.append(
            metrics([['P/E · ' + next.period + ' forecast', multiple(quote.price / next.eps)]]),
            note('Price · ' + stamp(quote.asOf))
          );
        for (const [text, rows] of [
          ['Quarterly', estimates.quarterly],
          ['Fiscal year', estimates.annual]
        ]) {
          if (rows.length)
            out.append(
              title(text + ' · EPS in USD'),
              table(
                ['Period', 'Low', 'Mean', 'High', 'N', '↑ / ↓'],
                rows.map((r) => [
                  r.period,
                  px(r.low),
                  px(r.eps),
                  px(r.high),
                  r.analysts,
                  (r.up ?? '—') + ' / ' + (r.down ?? '—')
                ])
              )
            );
        }
        out.append(
          note('N = estimates · revisions over four weeks. Nasdaq · retrieved ' + stamp(d.read.estimates)),
          source('Nasdaq forecasts', ns + '/earnings')
        );
      } else out.append(note('No EPS forecasts returned.'));
      return;
    }
    if (tab === 'owners' || tab === 'short') {
      const d = await nasdaq(sym, 'positions').catch(() => null);
      if (!c.valid()) return;
      if (!d) return fail('Nasdaq ownership and short interest unavailable.');
      const {owners, short} = d;
      section(box('controls', jump('Institutions', 'owners'), jump('Short interest', 'short')));
      if (tab === 'owners' && owners)
        out.append(
          metrics([['Institutional ownership', pc(owners.percent)]]),
          table(
            ['Institution', 'Report', 'Shares', 'Δ'],
            owners.holders.map((r) => [r.name, r.date, compact(r.shares), compact(r.change)])
          ),
          note('Dates vary by holder. Nasdaq · retrieved ' + stamp(d.read.owners)),
          source('All institutions', ns + '/institutional-holdings')
        );
      else if (tab === 'short' && short)
        out.append(
          table(
            ['Settled', 'Short', 'Avg vol', 'Days'],
            short.map((r) => [r.date, compact(r.shares), compact(r.volume), px(r.days)])
          ),
          note('Shares short, average daily volume and days to cover. Nasdaq · retrieved ' + stamp(d.read.short)),
          source('Nasdaq short interest', ns + '/short-interest')
        );
      else out.append(note('No data for this selection.'));
      return;
    }
    if (tab === 'funds') {
      const d = await K.once(
        'eq:funds:' + sym,
        async () => {
          const result = await K.research(
            {action: 'equity', symbol: sym, q: 'funds'},
            (d) => d?.symbol === sym && Array.isArray(d.funds)
          );
          if (!result.funds.some((f) => f.date)) throw Error('No fund holdings available.');
          return result;
        },
        3600000
      ).catch(() => null);
      if (!c.valid()) return;
      if (!d) return section(note('iShares holdings unavailable.'), button('Retry', c.retry), fundSearch());
      section(
        title('Selected ETFs · ' + sym),
        table(
          ['Fund', 'As of', 'Shares', 'Weight'],
          d.funds.map((f) => [
            source(f.fund, f.url),
            f.date || '—',
            f.status === 'held' ? compact(f.shares) : f.status,
            pc(f.pct)
          ])
        ),
        note(
          'iShares · five US equity funds. Weights are rounded by the issuer. A missing ticker match does not establish zero exposure.'
        ),
        fundSearch(),
        note('SEC N-PORT · searches historical top-ten holdings by ticker.')
      );
      return;
    }
    if (tab === 'people') {
      const co = await K.company(sym),
        d = await K.once('eq:insiders:' + co.cik, () =>
          K.research({action: 'insiders', cik: co.cik}, (d) => d.cik === co.cik && Array.isArray(d.forms))
        );
      if (!c.valid()) return;
      const seen = new Set(),
        people = [];
      for (const f of d.forms)
        for (const owner of f.owners || [])
          if (owner.name && !seen.has(owner.name)) {
            seen.add(owner.name);
            people.push([owner.name, owner.role, f.filed]);
          }
      section(
        title('Reporting insiders'),
        note('SEC Form 4 · people named in recent filings. Coverage is limited to reporting owners.'),
        people.length ? table(['Name', 'Role', 'Filed'], people) : note('No reporting owners found.'),
        go('Insider transactions', 'insiders', sym)
      );
      return;
    }
    if (tab === 'sales') {
      const doc = await K.once('eq:geography', () => T.getJSON('/assets/data/company-exposures.json'));
      let data = doc?.companies?.find((x) => x.ticker === sym);
      if (!data) {
        const co = await K.company(sym);
        data = await K.once('eq:exposure:' + co.cik, () =>
          K.research({action: 'exposure', cik: co.cik}, (x) => x.cik === co.cik)
        );
      }
      if (!c.valid()) return;
      const y = data?.years?.[0];
      if (!y?.rows?.length) return fail('No geographic revenue breakdown in the available annual report.');
      section(
        title('Revenue by geography · ' + y.end),
        table(
          ['Region', 'Sales', 'Share'],
          y.rows.map((r) => [r.name, money(r.value), pc((100 * r.value) / y.total)])
        ),
        note(
          (y.complete ? 'Reconciles to total revenue.' : 'Selected disclosures may overlap or omit regions.') +
            ' SEC · filed ' +
            data.filed
        ),
        source('Annual filing', data.url),
        go('Compare regions', 'exposure')
      );
      return;
    }
    if (tab === 'events') {
      const ac = await K.loadActions(sym).catch(() => null);
      if (!c.valid()) return;
      const events = (S.earn?.events || []).filter(
        (x) => x.symbol === sym && x.date >= new Date().toISOString().slice(0, 10)
      );
      section(
        title('Earnings calendar'),
        events.length
          ? table(
              ['Date', 'Time', 'Est. EPS'],
              events.map((r) => [r.date, r.time, px(r.epsForecast)])
            )
          : note('No upcoming report in the current Nasdaq calendar.'),
        go('Earnings preview', 'earnprev', sym),
        title('Dividends & splits')
      );
      const past = [
        ...(ac?.dividends || []).map((x) => [x.date, 'Dividend', px(x.amount)]),
        ...(ac?.splits || []).map((x) => [x.date, 'Split', x.ratio + '×'])
      ].sort((a, b) => b[0].localeCompare(a[0]));
      out.append(
        past.length ? table(['Ex-date', 'Event', ac.currency || 'Amount'], past.slice(0, 24)) : note('No events available.'),
        note('Yahoo Finance · ' + stamp(ac?.asOf)),
        go('Dividend history', 'dvd', sym)
      );
      return;
    }
    if (tab === 'options') {
      const u = S.opts?.underlyings?.[sym];
      if (!u) return fail('No Cboe snapshot for ' + sym + '.');
      section(
        title('Implied volatility & positioning'),
        metrics([
          ['IV 30', pc(u.iv30)],
          ['Call volume', compact(u.callVolume)],
          ['Put volume', compact(u.putVolume)],
          ['Call open interest', compact(u.callOI)],
          ['Put open interest', compact(u.putOI)],
          ['Call wall', px(u.flow?.callWall)],
          ['Put wall', px(u.flow?.putWall)],
          ['Gamma flip', px(u.flow?.flip)]
        ]),
        table(
          ['Expiry', 'ATM IV', 'Straddle', 'Move'],
          u.expiries.map((r) => [r.date, finite(r.atmIV) ? pc(r.atmIV * 100) : '—', px(r.straddle), pc(r.movePercent)])
        ),
        note('Cboe · delayed · ' + stamp(u.asOf)),
        go('Option chain', 'options', sym),
        go('Volatility surfaces', 'surfaces', sym)
      );
      return;
    }
    if (tab === 'risk') {
      const [d, b] = await Promise.all([T.dailyChartHistory(sym), c.getBars('SPY').catch(() => null)]);
      if (!c.valid()) return;
      const bars = E.bars(d),
        risk = T.riskStats(bars, E.bars(b));
      if (!risk) return fail('Fewer than 30 daily returns available.');
      section(
        title(d.fallback ? 'Fallback returns' : 'Adjusted returns'),
        metrics(['1M', '3M', '6M', '1Y', '3Y', '5Y'].map((r) => [r, pct(E.returns(bars, r))])),
        title(risk.days + ' sessions · daily returns'),
        metrics([
          ['Realized volatility (ann.)', pc(risk.vol)],
          ['Max drawdown', pc(risk.mdd)],
          ['Beta vs SPY', px(risk.beta)],
          ['Correlation', px(risk.corr)]
        ]),
        note(d.source || 'Yahoo Finance · ' + bars.at(-1).date)
      );
      return;
    }
    const d = await (tab === 'season' ? T.dailyChartHistory(sym) : c.getBars(sym, tab === 'intraday' ? '1d' : '2y')),
      rows = E.bars(d);
    if (!c.valid()) return;
    if (!rows.length) return fail('Price history unavailable.');
    section(note([d.source || 'Yahoo Finance', d.currency, rows.at(-1).date].filter(Boolean).join(' · ')));
    if (tab === 'season') {
      const returns = E.months(rows);
      out.append(
        title(d.fallback ? 'Completed months · fallback' : 'Completed months · adjusted'),
        table(
          ['Month', 'Mean', 'Positive', 'N'],
          returns.map((a, i) => [
            'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[i],
            pct(a.reduce((s, v) => s + v, 0) / a.length),
            pc((100 * a.filter((v) => v > 0).length) / a.length),
            a.length
          ])
        )
      );
    } else {
      const intraday = tab === 'intraday';
      const cols = [intraday ? 'Exchange time' : 'Date', 'Open', 'High', 'Low', 'Close', 'Volume'];
      out.append(
        K.csvBtn(sym + (intraday ? '-intraday.csv' : d.fallback ? '-history.csv' : '-adjusted.csv'), () => [
          cols,
          ...rows.map((r) => [r.date, r.open, r.high, r.low, r.close, r.volume])
        ]),
        title(
          intraday
            ? '5 min · ' + (d.timezone || 'exchange time')
            : d.fallback
              ? 'Fallback price history'
              : 'Adjusted price history'
        ),
        table(
          cols,
          rows
            .slice()
            .reverse()
            .map((r) => [r.date, px(r.open), px(r.high), px(r.low), px(r.close), compact(r.volume)])
        )
      );
    }
  }
  T.equityCompany = company;
});
