/* Quiz and flashcards. Questions are built in the browser from the published definitions; answers are not sent or stored. */
(function (root, make) {
  const api = make();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.WikiPractice = api; api.mount(); }
})(typeof self === 'undefined' ? this : self, function () {
  'use strict';
  const BLANK = '_____', DAY = 86400000;
  const plain = t => t.replace(/ \([^)]*\)$/, '');
  const quote = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function random(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function shuffle(list, next) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  // Hide the answer wherever its name appears, in singular or plural.
  function mask(text, row) {
    const names = [row.title, plain(row.title), ...row.aliases].flatMap(n => [n, n.replace(/ies$/, 'y'), n.replace(/s$/, ''), n + 's']).filter(n => n.length > 2 || /^[A-Z]{2}$/.test(n)).sort((a, b) => b.length - a.length);
    return text.replace(new RegExp('(?<![\\w-])(?:' + [...new Set(names)].map(quote).join('|') + ')(?![\\w-])', 'gi'), BLANK).replace(/_____(?: _____)+/g, BLANK);
  }
  const FIELDS = ['personal', 'investing', 'markets', 'banking'];
  const terms = rows => rows.filter(r => r.kind === 'term' && ['Wiki Dictionary', 'Finance Map'].includes(r.source));
  const everyday = rows => terms(rows).filter(r => r.source === 'Wiki Dictionary' || (r.categories.some(c => FIELDS.includes(c)) && plain(r.title).split(' ').length < 3));
  function question(row, rows, next, kind) {
    const name = plain(row.title), low = name.toLowerCase(), rel = new Set(row.related || []);
    const fits = r => { const n = plain(r.title).toLowerCase(); return r.slug !== row.slug && !rel.has(r.slug) && !(r.related || []).includes(row.slug) && !n.includes(low) && !low.includes(n) && !row.aliases.some(a => r.aliases.some(b => a.toLowerCase() === b.toLowerCase())); };
    const near = shuffle(rows.filter(r => fits(r) && r.categories.some(c => row.categories.includes(c))), next).slice(0, 3);
    const wrong = [...near, ...shuffle(rows.filter(r => fits(r) && !near.includes(r)), next)].slice(0, 3);
    return {kind, slug: row.slug, href: row.href, answer: name, text: mask(kind === 'example' ? row.example : row.definition, row), about: row.definition, choices: shuffle([name, ...wrong.map(r => plain(r.title))], next)};
  }
  function make(rows, seed, count) {
    const next = random(Math.imul(seed, 2654435761) ^ 0x9E3779B9), pool = everyday(rows).sort((a, b) => a.slug < b.slug ? -1 : 1);
    return shuffle(pool, next).slice(0, count).map((row, i) => question(row, pool, next, i % 3 === 2 && row.example ? 'example' : 'definition'));
  }
  const today = () => Math.floor(Date.now() / DAY);

  function el(tag, props, ...kids) { const n = document.createElement(tag); for (const [k, v] of Object.entries(props || {})) if (k in n && k !== 'role') n[k] = v; else n.setAttribute(k, v); n.append(...kids.filter(k => k !== null && k !== undefined)); return n; }
  function ask(box, q, done, opts = {}) {
    const head = el('h2', {tabIndex: -1}, el('span', {className: 'kind', style: 'display:block'}, q.kind === 'example' ? 'Which idea does this example show?' : 'Which word fits?'), q.text.replaceAll(BLANK, '\u2009_____\u2009'));
    const after = el('div', {className: 'after', role: 'status'}), list = el('div', {className: 'choices'});
    for (const c of q.choices) list.append(el('button', {type: 'button', onclick() {
      const right = c === q.answer;
      for (const b of list.children) { b.disabled = true; if (b.dataset.name === q.answer) { b.classList.add('right'); b.append(el('span', {}, 'Correct')); } }
      if (!right) { this.classList.add('wrong'); this.append(el('span', {}, 'Your answer')); }
      after.replaceChildren(el('p', {}, (right ? 'Right. ' : 'Not this time. ') + (q.kind === 'example' || opts.brief ? q.about : 'That is ' + q.answer + '.') + ' ', el('a', {href: q.href}, 'Read more')));
      done(right, after);
    }, 'data-name': c}, c));
    box.append(head, list, after);
    return head;
  }
  function quiz(box, rows) {
    const params = {seed: today(), daily: true};
    function round() {
      const set = make(rows, params.seed, 5), wrong = []; let i = 0, score = 0;
      function show(focus) {
        const bar = el('i', {}); bar.style.width = i / set.length * 100 + '%';
        box.replaceChildren(el('div', {className: 'step'}, el('span', {}, params.daily ? 'Today’s quiz' : 'Extra round'), el('span', {}, `${i + 1} of ${set.length}`)), el('div', {className: 'bar-line'}, bar));
        const q = set[i], head = ask(box, q, (right, after) => {
          if (right) score++; else wrong.push(q);
          bar.style.width = (i + 1) / set.length * 100 + '%';
          const next = el('button', {type: 'button', className: 'button', onclick() { i++; if (i < set.length) show(true); else end(); }}, i + 1 < set.length ? 'Next question' : 'See my score');
          after.append(next); next.focus({preventScroll: true});
        });
        if (focus) head.focus({preventScroll: true});
      }
      function end() {
        const title = el('h2', {tabIndex: -1}, score === 5 ? 'A perfect round.' : score >= 3 ? 'Nicely done.' : 'Good practice.');
        box.replaceChildren(el('p', {className: 'score'}, `${score}/5`), title,
          ...(wrong.length ? [el('ul', {className: 'review'}, ...wrong.map(q => el('li', {}, el('strong', {}, q.answer), el('span', {}, el('a', {href: q.href}, 'Read it again')))))] : []),
          el('div', {className: 'after again'}, el('button', {type: 'button', className: 'button', onclick() { params.seed = Math.floor(Math.random() * 1e9) + 1e6; params.daily = false; round(); }}, 'Try five more')));
        title.focus({preventScroll: true});
      }
      show(false);
    }
    round();
  }
  function cards(rows) {
    const $ = id => document.getElementById(id), face = $('flash'), pick = $('deck'), all = terms(rows);
    let deck = [], total = 0, turned = false;
    function draw() {
      const t = deck[0];
      face.classList.toggle('turned', turned && !!t);
      $('flash-know').disabled = $('flash-again').disabled = !t;
      $('flash-count').textContent = t ? `${total - deck.length + 1} of ${total}` : `${total} of ${total}`;
      if (!t) face.replaceChildren(el('strong', {}, 'That’s the whole deck.'), el('small', {}, 'Tap to shuffle and start again'));
      else if (turned) face.replaceChildren(el('strong', {}, plain(t.title)), el('p', {}, t.definition));
      else face.replaceChildren(el('strong', {}, plain(t.title)), el('small', {}, 'Tap to see what it means'));
    }
    function deal() { const list = pick.value ? all.filter(r => r.categories.includes(pick.value)) : everyday(rows).filter(r => r.source === 'Wiki Dictionary'); deck = shuffle(list, Math.random); total = deck.length; turned = false; draw(); }
    pick.onchange = deal;
    face.onclick = () => { if (!deck.length) return deal(); turned = !turned; draw(); };
    $('flash-know').onclick = () => { deck.shift(); turned = false; draw(); };
    $('flash-again').onclick = () => { deck.push(deck.shift()); turned = false; draw(); };
    deal();
  }
  function mount() {
    const load = () => fetch(document.body.dataset.index, {credentials: 'omit'}).then(r => { if (!r.ok) throw Error('Index unavailable'); return r.json(); });
    const page = document.querySelector('[data-quiz]'), quick = document.getElementById('quick');
    if (page) {
      const tabs = [...document.querySelectorAll('.tabs [role=tab]')];
      const choose = (t, focus) => { for (const x of tabs) { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; document.getElementById(x.getAttribute('aria-controls')).hidden = !on; } if (focus) t.focus(); };
      tabs.forEach((t, i) => { t.onclick = () => choose(t); t.onkeydown = e => { if (/^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); choose(tabs[1 - i], true); } }; });
      document.querySelector('.tabs').hidden = false; choose(tabs[location.hash === '#cards' ? 1 : 0]);
      page.textContent = 'Loading today’s questions…';
      load().then(rows => { quiz(page, rows); cards(rows); }).catch(() => { page.replaceChildren(el('p', {}, 'The questions could not load. Check your connection and '), el('button', {type: 'button', className: 'button', onclick: () => location.reload()}, 'try again')); });
    }
    if (quick && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => { if (!es.some(e => e.isIntersecting)) return; io.disconnect(); load().then(rows => {
        const q = make(rows, today() * 7 + 3, 1)[0], label = quick.firstElementChild; quick.classList.add('live', 'quiz'); quick.replaceChildren(label);
        ask(quick, q, (right, after) => after.append(el('a', {className: 'button', href: '/wiki/practice'}, 'Take today’s five →')), {brief: true});
      }).catch(() => {}); }, {rootMargin: '300px'});
      io.observe(quick);
    }
  }
  return {make, mask, question, terms, everyday, mount, plain};
});
