/* EQUITIES [ticker] · One terminal page, multiple independently linked instruments.
 * Routing, watchlists, settings, research and reading stay with their existing owners. */
(window.FynxTerminalPlugins ||= []).push((T, PG) => {
  'use strict';
  const E = window.FynxEquityCore,
    X = T.Studio,
    K = T.ProDesk;
  if (!PG || !X || !K || !E) return;
  const {el, btn, finite, signed} = T,
    key = 'equities-v1',
    savedKey = 'equities-layouts-v1';
  const box = (cls, ...nodes) => {
    const n = el('div', 'eq-' + cls);
    n.append(...nodes);
    return n;
  };
  const note = (s) => el('div', 'eq-note', s);
  const button = (text, fn, label = text) => {
    const b = btn(text, 'eq-btn', fn, label);
    b.title = label;
    return b;
  };
  function select(label, options, current, change) {
    const s = el('select', 'eq-select');
    s.setAttribute('aria-label', label);
    s.title = label;
    for (const [k, l] of Object.entries(options)) s.add(new Option(l, k, false, k === String(current)));
    if (change)
      s.onchange = () => {
        const value = s.value;
        s.value = String(current);
        change(value);
      };
    return s;
  }
  const stamp = (value) => {
    const t = Date.parse(value);
    if (!finite(t)) return 'time unavailable';
    return (
      new Date(t).toISOString().slice(0, 16).replace('T', ' ') +
      ' UTC' +
      (Date.now() - t > 36e5 * 24 ? ' · older snapshot' : '')
    );
  };
  const compact = (n) => (finite(n) ? n.toLocaleString('en-US', {notation: 'compact', maximumFractionDigits: 2}) : '—');
  const money = (n) => (finite(n) ? '$' + compact(n) : '—');
  const pct = (n) => signed(n, 2, '%');
  const getBars = (sym, range = '2y') =>
    range === '2y'
      ? T.symHistory(sym, range).then((d) => (E.matchesHistory(d, sym, range) ? d : null))
      : K.once(
          'eq:chart:' + sym + ':' + range,
          async () => {
            const data = await T.fnMarket({op: 'chart', symbol: sym, range});
            if (!E.matchesHistory(data, sym, range)) throw Error('Unexpected price history for ' + sym + ' ' + range);
            return data;
          },
          range === '1d' ? 60000 : 300000
        );
  const scan = async () => {
    const d = await T.loadScanner();
    if (!d?.stocks?.rows) throw Error('Scanner unavailable');
    if (d !== cachedScan?.d) {
      const rows = E.scan(d);
      cachedScan = {
        d,
        rows,
        map: new Map(rows.map((r) => [r.symbol, r])),
        time: stamp(d.stocks.asOf || d.generatedAt) + (d.stocks.stale ? ' · cached' : '')
      };
    }
    return cachedScan;
  };
  let cachedScan;
  const helpers = {box, note, button, select, stamp, compact, money, pct, getBars, scan};
  const groups = ['A', 'B', 'C', 'D'];
  const current = (p) => (p.group === 'pin' ? p.pin : null);
  const groupChoices = Object.fromEntries(groups.map((g) => [g, 'Group ' + g]));
  function page(host, arg, alive) {
    const state = PG.pageState('equities');
    let layout = E.layout(X.read(key, null));
    const route = E.ticker(arg);
    if (route) layout.groups.A = route;
    if (arg && !route) T.say('Invalid ticker. Showing ' + layout.groups.A);
    state.undo ||= [];
    state.redo ||= [];
    state.active ||= 'A';
    const root = box('root'),
      bar = box('toolbar'),
      board = box('board'),
      jump = box('jump');
    const dismiss = [],
      mounted = new Map();
    const narrowed = matchMedia('(max-width: 1080px)');
    const single = matchMedia('(max-width: 730px)');
    const symOf = (p) => current(p) || layout.groups[p.group];
    const active = () => alive() && root.isConnected;
    const status = el('span', 'eq-status');
    status.setAttribute('role', 'status');
    const library = box('library');
    library.hidden = true;
    root.append(bar, library, jump, board);
    host.append(root);
    function title() {
      PG.setHead('EQUITIES', layout.groups.A + ' · Equities', 'Delayed quotes · linked research');
      if (location.hash !== '#equities/' + layout.groups.A) PG.replaceTopArg(layout.groups.A, {redraw: false});
    }
    function save() {
      if (!active()) return;
      X.write(key, layout);
      if (T.store.get(key) !== JSON.stringify(layout)) status.textContent = 'Layout could not be saved on this device.';
    }
    function remember(before = structuredClone(layout)) {
      state.undo.push(before);
      if (state.undo.length > 30) state.undo.shift();
      state.redo.length = 0;
    }
    function change(fn) {
      remember();
      fn();
      save();
      draw();
    }
    function history(from, to) {
      if (!from.length) return;
      to.push(structuredClone(layout));
      layout = E.layout(from.pop());
      state.full = null;
      save();
      draw();
    }
    function choose(raw, group = state.active, pane) {
      const sym = E.ticker(raw);
      if (!sym || !active()) {
        status.textContent = 'Choose a valid symbol.';
        return;
      }
      if (group === 'pin' && pane) {
        change(() => {
          pane.pin = sym;
        });
        return;
      }
      state.active = group;
      if (layout.groups[group] === sym) {
        toolbar();
        return;
      }
      remember();
      layout.groups[group] = sym;
      save();
      title();
      toolbar();
      for (const [p, m] of mounted) if (p.group === group) m.render();
      status.textContent = group + ' · ' + sym;
    }
    function move(i, j) {
      if (j < 0 || j >= layout.panes.length || j === i) return;
      change(() => {
        layout.panes.splice(j, 0, ...layout.panes.splice(i, 1));
      });
    }
    function showLibrary(message = '') {
      const raw = T.store.get(savedKey),
        presets = E.presets(X.read(savedKey, []));
      const form = el('form', 'eq-controls'),
        name = el('input', 'eq-input');
      name.placeholder = 'Name this layout';
      name.maxLength = 32;
      name.required = true;
      name.setAttribute('aria-label', 'Layout name');
      const notice = note(message || 'Save the panes, groups and studies in this view.');
      notice.setAttribute('role', 'status');
      function persist(next, success) {
        if (raw !== T.store.get(savedKey))
          return showLibrary('Layouts changed on another device. Check the list and try again.');
        const data = JSON.stringify(next);
        if (data.length > X.SYNC_LIMIT) {
          notice.textContent = 'Layout storage is full. Remove a saved layout first.';
          return;
        }
        X.write(savedKey, next);
        showLibrary(T.store.get(savedKey) === data ? success : 'Could not save on this device.');
      }
      const create = el('button', 'eq-btn', 'Save layout');
      create.type = 'submit';
      form.append(name, create, notice);
      form.onsubmit = (e) => {
        e.preventDefault();
        const value = name.value.trim();
        if (!value) return;
        if (presets.length >= 6) {
          notice.textContent = 'Six layouts saved. Remove one first.';
          return;
        }
        if (presets.some((p) => p.name.toLowerCase() === value.toLowerCase())) {
          notice.textContent = 'Choose a different layout name.';
          return;
        }
        persist([...presets, {name: value, layout: E.layout(layout)}], value + ' saved.');
      };
      library.replaceChildren(form);
      for (const [i, preset] of presets.entries()) {
        const open = button(
          preset.name,
          () => {
            library.hidden = true;
            state.full = null;
            state.active = 'A';
            state.edit = false;
            change(() => {
              layout = E.layout(preset.layout);
            });
            status.textContent = 'Opened ' + preset.name;
          },
          'Open layout ' + preset.name
        );
        const close = button(
          '×',
          () => {
            const confirm = button('Confirm removal', () =>
              persist(
                presets.filter((_, j) => i !== j),
                preset.name + ' removed.'
              )
            );
            close.replaceWith(
              confirm,
              button('Cancel', () => showLibrary())
            );
            confirm.focus();
          },
          'Remove layout ' + preset.name
        );
        library.append(
          box('controls', open, note(preset.layout.groups.A + ' · ' + preset.layout.panes.length + ' panes'), close)
        );
      }
    }
    function toolbar() {
      const g = state.active,
        sym = layout.groups[g];
      const symbol = button(
        sym + ' ⌕',
        () => T.openFinder({title: 'Link group ' + g, onPick: (m) => choose(m.symbol, g)}),
        'Find ticker for group ' + g
      );
      symbol.classList.add('eq-primary');
      const group = select('Active group', groupChoices, g, (v) => {
        state.active = v;
        toolbar();
      });
      group.dataset.group = g;
      const add = select('Add pane', {'': '+ Pane', ...E.kinds}, '', (kind) => {
        if (!kind) return;
        const p = E.layout({panes: [{kind, group: g}]}).panes[0];
        state.full = null;
        change(() => layout.panes.push(p));
        mounted.get(p)?.pane.scrollIntoView({block: 'nearest'});
      });
      add.disabled = layout.panes.length >= 12;
      const undo = button('↶', () => history(state.undo, state.redo), 'Undo workspace change'),
        redo = button('↷', () => history(state.redo, state.undo), 'Redo workspace change');
      undo.disabled = !state.undo.length;
      redo.disabled = !state.redo.length;
      const edit = button(
        state.edit ? 'Done' : 'Layout',
        () => {
          state.edit = !state.edit;
          state.full = null;
          draw();
        },
        'Edit pane layout'
      );
      edit.setAttribute('aria-pressed', String(!!state.edit));
      const share = button(
        'Copy link',
        async () => {
          const url = new URL(location.pathname, location.origin);
          url.hash = 'equities/' + sym;
          try {
            await navigator.clipboard.writeText(url.href);
            status.textContent = sym + ' link copied';
          } catch {
            T.inspect('Share ' + sym + ' only', (out) => {
              const field = el('input', 'eq-input');
              field.value = url.href;
              field.readOnly = true;
              out.append(field);
              field.select();
            });
          }
        },
        'Copy ticker link without private settings'
      );
      const refresh = button(
        '↻',
        () => {
          for (const {render} of mounted.values()) render();
          status.textContent = 'Checked feeds · timestamps shown in panes';
        },
        'Check feeds using terminal caches'
      );
      const hidden = state.full != null;
      const layouts = button('Saved layouts', () => {
        library.hidden = !library.hidden;
        layouts.setAttribute('aria-expanded', String(!library.hidden));
        if (!library.hidden) {
          showLibrary();
          library.querySelector('input').focus();
        }
      });
      layouts.setAttribute('aria-expanded', String(!library.hidden));
      bar.replaceChildren(
        group,
        symbol,
        button('Research', () => PG.open('des', sym), 'Security page for ' + sym),
        button('Compare', () =>
          T.openFinder({
            title: 'Compare with ' + sym,
            onPick: (m) => {
              const p = layout.panes.find((p) => p.kind === 'chart' && p.group === g);
              if (p)
                change(() => {
                  p.compare = E.ticker(m.symbol);
                });
              else T.setCompare([sym, m.symbol]);
            }
          })
        ),
        add,
        edit,
        undo,
        redo,
        layouts,
        refresh,
        share,
        status,
        X.saveChip()
      );
      if (state.edit)
        bar.append(
          select(
            'Workspace theme',
            {terminal: 'Terminal', contrast: 'High contrast', midnight: 'Midnight', pine: 'Pine'},
            layout.theme,
            (v) => change(() => (layout.theme = v))
          ),
          button('Reset layout', () =>
            change(() => {
              layout = {...E.layout(), groups: layout.groups};
            })
          )
        );
      if (hidden)
        bar.append(
          button('Show all', () => {
            state.full = null;
            draw();
          })
        );
    }
    function mount(p, i, row) {
      const pane = el('section', 'eq-pane');
      pane.dataset.kind = p.kind;
      pane.setAttribute('aria-label', E.kinds[p.kind]);
      pane.style.flexGrow = p.weight;
      row.append(pane);
      const head = box('head'),
        content = box('content');
      pane.append(head, content);
      const cleanup = [];
      function clear() {
        while (cleanup.length) cleanup.pop()();
      }
      // Changing studies or a research view should leave neighboring search
      // fields, chart zoom, scroll positions and open menus untouched.
      const update = (patch) => {
        if (!active() || !mounted.has(p)) return;
        const focus = document.activeElement,
          label = pane.contains(focus) && focus.getAttribute('aria-label');
        remember();
        Object.assign(p, patch);
        save();
        toolbar();
        render();
        if (label)
          [...pane.querySelectorAll('[aria-label]')]
            .find((n) => n.getAttribute('aria-label') === label)
            ?.focus({preventScroll: true});
      };
      function render() {
        clear();
        const sym = symOf(p),
          name = E.kinds[p.kind];
        const group = select(name + ' link group', {A: 'A', B: 'B', C: 'C', D: 'D', pin: 'Pin'}, p.group, (v) => {
          if (v !== 'pin') state.active = v;
          update({group: v, pin: v === 'pin' ? sym : undefined});
        });
        group.dataset.group = p.group;
        group.title = 'Follow group A–D or pin ' + sym;
        const heading = el('strong', '', name);
        const symbol = button(
          sym,
          () => T.openFinder({title: 'Change ' + name + ' ticker', onPick: (m) => choose(m.symbol, p.group, p)}),
          'Change ' + name + ' ticker'
        );
        const expand = button(
          state.full === i ? '↙' : '⛶',
          () => {
            state.full = state.full === i ? null : i;
            state.edit = false;
            draw();
          },
          (state.full === i ? 'Restore ' : 'Expand ') + name
        );
        const close = button(
          '×',
          () => {
            state.full = null;
            change(() => layout.panes.splice(i, 1));
          },
          'Remove ' + name
        );
        close.disabled = layout.panes.length === 1;
        const list = ['movers', 'watch'].includes(p.kind);
        head.replaceChildren(group, heading, ...(list ? [] : [symbol]), expand, close);
        if (state.edit) {
          const prev = button('←', () => move(i, i - 1), 'Move ' + name + ' earlier'),
            next = button('→', () => move(i, i + 1), 'Move ' + name + ' later');
          prev.disabled = i === 0;
          next.disabled = i === layout.panes.length - 1;
          heading.replaceWith(
            select('Replace ' + name, E.kinds, p.kind, (kind) =>
              change(() => {
                layout.panes[i] = E.layout({panes: [{kind, group: p.group, pin: p.pin}]}).panes[0];
              })
            )
          );
          symbol.remove();
          head.insertBefore(prev, expand);
          head.insertBefore(next, expand);
          expand.remove();
        }
        const body = box('body');
        content.replaceChildren(body);
        const context = {
          ...helpers,
          sym,
          p,
          body,
          update,
          save,
          onCleanup: (fn) => cleanup.push(fn),
          valid: () => active() && body.isConnected,
          pick: (s) => choose(s, p.group, p),
          retry: render
        };
        Promise.resolve()
          .then(() => context.valid() && T.equityPanes[p.kind](context))
          .catch((e) => {
            if (!context.valid()) return;
            T.report('equities-' + p.kind, e);
            body.replaceChildren(note('Data unavailable for ' + sym + '.'), button('Retry', render));
          });
      }
      head.draggable = true;
      head.title = 'Drag to move · Layout for keyboard controls';
      head.ondragstart = (e) => {
        state.drag = i;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', E.kinds[p.kind]);
      };
      head.ondragend = () => {
        state.drag = null;
        board.querySelectorAll('.eq-target').forEach((n) => n.classList.remove('eq-target'));
      };
      pane.ondragover = (e) => {
        if (state.drag != null) {
          e.preventDefault();
          pane.classList.add('eq-target');
        }
      };
      pane.ondragleave = () => pane.classList.remove('eq-target');
      pane.ondrop = (e) => {
        if (state.drag != null) {
          e.preventDefault();
          const from = state.drag;
          state.drag = null;
          pane.classList.remove('eq-target');
          move(from, i);
        }
      };
      mounted.set(p, {pane, render, clear});
      render();
      jump.append(button(E.kinds[p.kind], () => pane.scrollIntoView({block: 'start'})));
    }
    function separator(parent, axis, begin) {
      const horizontal = axis === 'x',
        handle = el('div', 'eq-resize eq-' + axis);
      handle.setAttribute('role', 'separator');
      handle.tabIndex = 0;
      handle.setAttribute('aria-label', horizontal ? 'Resize columns' : 'Resize row');
      handle.setAttribute('aria-orientation', horizontal ? 'vertical' : 'horizontal');
      const finish = (before) => {
        remember(before);
        save();
        toolbar();
      };
      handle.onpointerdown = (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        handle.setPointerCapture(e.pointerId);
        const move = begin(),
          before = structuredClone(layout);
        handle.onpointermove = (v) => move(horizontal ? v.clientX - e.clientX : v.clientY - e.clientY);
        handle.onlostpointercapture = () => {
          handle.onpointermove = null;
          finish(before);
        };
      };
      handle.onkeydown = (e) => {
        const arrows = horizontal ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
        if (!arrows.includes(e.key)) return;
        e.preventDefault();
        const before = structuredClone(layout);
        begin()(e.key === arrows[0] ? -24 : 24);
        finish(before);
      };
      parent.append(handle);
    }
    function clear() {
      for (const m of mounted.values()) m.clear();
      mounted.clear();
    }
    function draw() {
      if (!active()) return;
      if (state.full != null && !layout.panes[state.full]) state.full = null;
      const scroll = host.scrollTop;
      const focus = document.activeElement,
        owner = focus?.closest('.eq-pane'),
        index = owner ? [...board.querySelectorAll('.eq-pane')].indexOf(owner) : -1;
      const label = root.contains(focus) && focus.getAttribute('aria-label');
      root.dataset.theme = layout.theme;
      clear();
      board.replaceChildren();
      jump.replaceChildren();
      title();
      toolbar();
      const columns = single.matches ? 1 : narrowed.matches ? 2 : 3;
      const full = state.full != null;
      root.classList.toggle('eq-full', full);
      root.classList.toggle('eq-edit', !!state.edit);
      const panes = layout.panes;
      for (let i = 0; i < panes.length;) {
        const row = box('row'),
          r = Math.floor(i / columns);
        board.append(row);
        if (full) {
          mount(panes[state.full], state.full, row);
          break;
        }
        if (!single.matches && layout.heights[r]) row.style.height = layout.heights[r] + 'px';
        const n = Math.min(columns, panes.length - i);
        for (let j = 0; j < n; j++, i++) {
          const left = panes[i],
            right = panes[i + 1];
          mount(left, i, row);
          if (j < n - 1)
            separator(row, 'x', () => {
              const a = mounted.get(left).pane,
                b = mounted.get(right).pane;
              const start = a.offsetWidth,
                total = start + b.offsetWidth,
                weight = left.weight + right.weight;
              return (delta) => {
                const desired = (weight * E.clamp(start + delta, 220, total - 220)) / total;
                left.weight = E.clamp(desired, Math.max(0.25, weight - 5), Math.min(5, weight - 0.25));
                right.weight = weight - left.weight;
                a.style.flexGrow = left.weight;
                b.style.flexGrow = right.weight;
              };
            });
        }
        if (!single.matches)
          separator(board, 'y', () => {
            const initial = row.offsetHeight;
            return (delta) => {
              layout.heights[r] = E.clamp(initial + delta, 245, 960);
              row.style.height = layout.heights[r] + 'px';
            };
          });
      }
      if (label) {
        const scope = index < 0 ? bar : board.querySelectorAll('.eq-pane')[index];
        [...(scope?.querySelectorAll('[aria-label]') || [])]
          .find((n) => n.getAttribute('aria-label') === label)
          ?.focus({preventScroll: true});
      }
      host.scrollTop = full ? 0 : scroll;
    }
    draw();
    function listen(node, type, cb) {
      node.addEventListener(type, cb);
      dismiss.push(() => node.removeEventListener(type, cb));
    }
    listen(narrowed, 'change', draw);
    listen(single, 'change', draw);
    listen(window, 'fynx:saved-settings', (e) => {
      const keys = e.detail?.keys || [];
      if (keys.includes('fx-term-' + savedKey) && !library.hidden) showLibrary();
      if (keys.includes('fx-term-' + key)) {
        const a = layout.groups.A;
        layout = E.layout(X.read(key, null));
        layout.groups.A = a;
        state.undo = [];
        state.redo = [];
        draw();
      } else if (keys.includes('fx-term-mywl')) for (const [p, m] of mounted) if (p.kind === 'watch') m.render();
    });
    listen(window, 'storage', (e) => {
      if (e.key === 'fx-term-mywl') for (const [p, m] of mounted) if (p.kind === 'watch') m.render();
    });
    listen(window, 'fx-journal', () => {
      for (const [p, m] of mounted) if (p.kind === 'chart' && p.indicators.includes('journal')) m.render();
    });
    const timer = setInterval(() => {
      if (!active() || document.hidden) return;
      for (const [p, m] of mounted)
        if (
          ['movers', 'news', 'watch', 'chart', 'company'].includes(p.kind) &&
          !m.pane.contains(document.activeElement) &&
          !m.pane.matches(':hover') &&
          !m.pane.querySelector('details[open],input[type=search]:valid:not(:placeholder-shown)') &&
          !m.pane.querySelector('.eq-body')?.scrollTop
        )
          m.render();
    }, 120000);
    const observer = new MutationObserver(() => {
      if (root.isConnected) return;
      observer.disconnect();
      clearInterval(timer);
      clear();
      dismiss.forEach((fn) => fn());
    });
    observer.observe(host, {childList: true});
  }
  PG.add('equities', 'Equities', page);
  T.PAGE_NAMES.push('EQUITIES');
});
