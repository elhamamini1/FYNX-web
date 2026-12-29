'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { before, test } = require('node:test');
const { Store } = require('../assets/js/account-sync-core.js');

let catalog, categories, count, matches, next, prompt, workbook, progressStore;
before(async () => {
  ({ catalog, categories, count, matches, next, prompt, workbook } = await import('../assets/js/careers/catalog.js'));
  ({ progressStore } = await import('../assets/js/careers/progress.js'));
});

// Slugs form both share links and persistent account record IDs.
const slugs = {
  Technology: 'ai-engineer android-developer backend-developer blockchain-developer cloud-engineer cybersecurity-analyst data-engineer data-scientist devops-engineer frontend-developer game-developer ios-developer machine-learning-engineer robotics-engineer software-engineer',
  Finance: 'accountant economist financial-analyst investment-banker portfolio-manager quant-trader risk-analyst',
  Business: 'business-analyst copywriter growth-marketer management-consultant marketing-strategist operations-manager product-manager project-manager sales-manager seo-specialist startup-founder supply-chain-analyst venture-capital-analyst',
  Creative: '3d-artist animator art-director creative-coder film-director game-designer graphic-designer illustrator photographer product-designer sound-designer technical-writer ux-researcher video-editor web-designer',
};

test('all 50 career IDs remain reachable from their categories with 600 distinct projects', () => {
  assert.equal(catalog.length, 50);
  assert.deepEqual(categories, ['All careers', ...Object.keys(slugs)]);
  for (const [name, ids] of Object.entries(slugs)) {
    const careers = matches({ category: categories.indexOf(name), query: '' }, {});
    assert.deepEqual(careers.map(book => book.slug).sort(), ids.split(' '), name);
  }
  const projects = new Set();
  for (const [i, book] of catalog.entries()) {
    assert.equal(book.number, i + 1);
    assert.ok(book.goal.trim() && book.access.trim(), book.title);
    assert.match(book.color, /^#[0-9a-f]{6}$/i);
    for (const [label, href] of [book.resource, book.reference]) {
      assert.ok(label.trim());
      assert.equal(new URL(href).protocol, 'https:', book.slug);
    }
    assert.equal(book.months.length, 12, book.title);
    assert.equal(new Set(book.months.map(row => row[0])).size, 12, book.title);
    for (const row of book.months) {
      assert.equal(row.length, 5);
      assert.ok(row.every(value => typeof value === 'string' && value.trim()), book.title);
      projects.add(row[2]);
    }
  }
  assert.equal(projects.size, 600);
});

test('every internal reading link resolves to an existing FYNX lesson', () => {
  for (const book of catalog) {
    if (book.category === 'Finance') assert.ok(book.reading, book.title);
    if (!book.reading) continue;
    const [label, route] = book.reading;
    assert.ok(label.trim());
    assert.match(route, /^[a-z0-9-]+(?:\/[a-z0-9-]+)+$/);
    assert.ok(fs.existsSync(path.join(__dirname, '..', route + '.html')), route);
  }
});

test('search, saved-only and category filters intersect without changing the featured order', () => {
  const [quant, ai, founder] = catalog;
  const records = {
    [quant.slug]: { saved: true, m0: true },
    [ai.slug]: { saved: true, m1: true, m5: true },
    [founder.slug]: { saved: 'false' },
  };
  const find = options => matches({ query: '', ...options }, records).map(b => b.slug);
  assert.deepEqual(find({ saved: true, category: categories.indexOf('Finance') }), ['quant-trader']);
  assert.deepEqual(find({ query: ' AI---engineer  ' }), ['ai-engineer']);
  assert.deepEqual(find({ saved: true, sort: 'progress' }), ['ai-engineer', 'quant-trader']);
  assert.ok(find({ query: 'KRita' }).includes('illustrator'));
  assert.deepEqual(find({ query: 'xyzNonexistentCareer' }), []);
  const alphabetical = [...catalog].sort((a, b) => a.title.localeCompare(b.title, 'en'));
  assert.deepEqual(find({ sort: 'az' }), alphabetical.map(book => book.slug));
  assert.deepEqual(find({}).slice(0, 3), ['quant-trader', 'ai-engineer', 'startup-founder']);
});

test('resume selects the first unfinished month and ignores invalid flags', () => {
  const book = catalog[0];
  const state = { [book.slug]: { m0: true, m1: 'true', m2: true, m12: true, saved: true } };
  assert.equal(next(book, {}), 0);
  assert.equal(count(book, state), 2);
  assert.equal(next(book, state), 1);
  state[book.slug] = Object.fromEntries(book.months.map((_, i) => ['m' + i, true]));
  assert.equal(count(book, state), 12);
  assert.equal(next(book, state), -1);
  state[book.slug].m7 = false;
  assert.equal(next(book, state), 7);
});

test('each tutor prompt includes the actual monthly assignment and a distinct honors review', () => {
  for (const book of catalog) {
    for (const [i, row] of book.months.entries()) {
      const standard = prompt(book, i, false);
      const advanced = prompt(book, i, true);
      for (const value of [book.title, book.goal, book.resource[1], 'month ' + (i + 1) + ' of 12', ...row]) {
        assert.ok(standard.includes(value) && advanced.includes(value), book.slug + ' / ' + value);
      }
      assert.doesNotMatch(standard, /honors review/i);
      assert.match(advanced, /honors review/i);
      assert.ok(advanced.includes('“'+row[4]+'”'));
      assert.match(advanced, /anonymized/i);
    }
  }
});

test('workbook exports all 12 projects and only the selected career’s checked months', () => {
  const [a, b] = catalog;
  const text = workbook(a, { [a.slug]: { m1: true, m11: true }, [b.slug]: { m0: true } });
  const sections = text.split(/^## Month /m);
  assert.equal(sections.length, 13);
  for (const value of [a.title, a.access, a.resource[1], a.reference[1]]) assert.ok(sections[0].includes(value));
  for (const [i, row] of a.months.entries()) {
    const section = sections[i + 1];
    assert.ok(section.startsWith(String(i + 1) + ' '));
    assert.ok(row.every(value => section.includes(value)));
    assert.ok(section.includes(i === 1 || i === 11 ? '- [x]' : '- [ ]'));
  }
});

function browser(t) {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const win = new EventTarget();
  for (const [key, value] of Object.entries({ localStorage: storage, window: win })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
  }
  function mount() {
    const view = {};
    view.change = progressStore((records, label, switched) => Object.assign(view, { records, label, switched }));
    return view;
  }
  return { data, storage, win, mount };
}

// Run the same account queue used by Learn with an in-memory transport.
function accountBrowser(t) {
  const env = browser(t);
  const writes = [];
  const sync = new Store({
    storage: env.storage,
    changed: () => env.win.dispatchEvent(new Event('fynx:account-sync')),
    call: async request => {
      if (request.action === 'read') return { records: [] };
      writes.push(request);
      const [mutation] = request.mutations;
      return { records: [{ ...mutation, revision: 1 }], applied: [mutation.mutationId] };
    },
  });
  const account = env.win.FynxAccountSync = {
    sync,
    accountData: (domain, id) => sync.record(domain, id)?.data,
    requireSync: async uid => {
      if (!sync.ready || sync.uid !== uid) throw Error('Not ready');
      return sync;
    },
  };
  return { ...env, account, sync, writes, view: env.mount() };
}

test('guest progress survives reloads and follows changes or clearing in another tab', async t => {
  const { mount, win, data } = browser(t);
  const book = catalog[0];
  const view = mount();
  await view.change(book, { saved: true });
  await view.change(book, { m3: true });
  assert.deepEqual(mount().records[book.slug], { saved: true, m3: true });
  const [key] = data.keys();
  data.set(key, JSON.stringify({ [book.slug]: { m9: true } }));
  win.dispatchEvent(Object.assign(new Event('storage'), { key }));
  assert.deepEqual(view.records[book.slug], { m9: true });
  data.clear();
  win.dispatchEvent(Object.assign(new Event('storage'), { key: null }));
  assert.deepEqual(view.records, {});
});

test('blocked browser storage retains only page-local guest changes and reports the limitation', async t => {
  const { mount, storage } = browser(t);
  storage.getItem = storage.setItem = () => { throw Error('Blocked'); };
  const view = mount();
  const book = catalog[0];
  await view.change(book, { saved: true });
  await view.change(book, { m4: true });
  assert.deepEqual(view.records[book.slug], { saved: true, m4: true });
  assert.match(view.label, /unavailable|only on this page/i);
  assert.deepEqual(mount().records, {});
});

test('guest, signed-in and switched accounts never import or overwrite each other’s progress', async t => {
  const { view, sync, writes } = accountBrowser(t);
  const book = catalog[0];
  await view.change(book, { m0: true, saved: true });
  assert.equal(writes.length, 0);
  await sync.switchUser('alice', 'cache-a');
  assert.equal(count(book, view.records), 0);
  await view.change(book, { m1: true, updated: 123 });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].expectedUid, 'alice');
  const [mutation] = writes[0].mutations;
  assert.equal(mutation.domain, 'progress');
  assert.equal(mutation.id, 'career-' + book.slug);
  assert.deepEqual(mutation.data, { title: book.title, m1: true, updated: 123 });
  assert.equal(view.records[book.slug].m1, true);
  await sync.switchUser('bob', 'cache-b');
  assert.equal(count(book, view.records), 0);
  assert.ok(!view.records[book.slug]?.saved);
  await sync.switchUser(null, null);
  assert.equal(view.switched, true);
  assert.deepEqual(view.records[book.slug], { m0: true, saved: true });
});

test('a user switch while a save waits for sync prevents a write under the next UID', async t => {
  const { account, sync, view, writes } = accountBrowser(t);
  await sync.switchUser('alice', 'cache-a');
  let release;
  account.requireSync = () => new Promise(resolve => { release = resolve; });
  const inFlight = view.change(catalog[0], { m1: true });
  await sync.switchUser('bob', 'cache-b');
  release(sync);
  await inFlight;
  assert.equal(writes.length, 0);
  assert.equal(count(catalog[0], view.records), 0);
});

test('failed account loading surfaces a save error and never falls back to guest storage', async t => {
  const { view, sync } = accountBrowser(t);
  sync.call = async () => { throw Error('Offline'); };
  await sync.switchUser('alice', 'cache-a');
  assert.match(view.label, /unavailable/i);
  await assert.rejects(view.change(catalog[0], { m1: true }), /save|sync/i);
  await sync.switchUser(null, null);
  assert.deepEqual(view.records, {});
});

test('offline changes remain visibly queued and an older pending edit cannot mask a failed second save', async t => {
  const { view, sync } = accountBrowser(t);
  const book = catalog[0];
  await sync.switchUser('alice', 'cache-a');
  const transport = sync.call;
  sync.call = async () => { throw Error('Offline'); };
  await view.change(book, { m1: true });
  assert.equal(view.records[book.slug].m1, true);
  assert.match(view.label, /waiting|pending/i);
  await assert.rejects(view.change(book, { m2: true }), /save|sync/i);
  assert.equal(sync.pending.length, 1);
  assert.ok(!view.records[book.slug].m2);
  sync.call = transport;
  await sync.flush();
  assert.equal(sync.pending.length, 0);
  assert.doesNotMatch(view.label, /waiting|pending/i);
  assert.equal(view.records[book.slug].m1, true);
});

test('a conflict keeps the local draft visible and points the learner to account recovery', async t => {
  const { view, sync } = accountBrowser(t);
  const book = catalog[0];
  await sync.switchUser('alice', 'cache-a');
  sync.call = async ({ mutations: [{ domain, id }] }) => {
    throw Object.assign(Error('Conflict'), { details: { conflicts: [{ domain, id }] } });
  };
  await view.change(book, { saved: true });
  assert.match(view.label, /conflict/i);
  assert.match(view.label, /workspace/i);
  assert.equal(view.records[book.slug].saved, true);
});

test('a full account outbox fails before any network write or optimistic completion', async t => {
  const { storage, sync, view, writes } = accountBrowser(t);
  await sync.switchUser('alice', 'cache-a');
  storage.setItem = () => { throw Error('Quota exceeded'); };
  await assert.rejects(view.change(catalog[0], { m1: true }), /save|sync/i);
  assert.equal(sync.pending.length, 0);
  assert.equal(writes.length, 0);
  assert.equal(count(catalog[0], view.records), 0);
});

test('calendar exports 12 full-day deadlines, clamping leap days without month drift', async () => {
  const {calendar} = await import('../assets/js/careers/calendar.js');
  const book = catalog[0];
  const url = 'https://fynxnews.com/learn#careers/quant-trader';
  const file = calendar(book,'2028-01-31',url,new Date('2027-12-31T01:02:03Z'));
  assert.ok(file.split('\r\n').every(line=>Buffer.byteLength(line) <= 75));
  const unfolded = file.replaceAll('\r\n ','');
  assert.equal((unfolded.match(/BEGIN:VEVENT/g) || []).length,12);
  assert.match(unfolded,/DTSTAMP:20271231T010203Z/);
  assert.match(unfolded,/DTSTART;VALUE=DATE:20280229\r\nDTEND;VALUE=DATE:20280301/);
  assert.match(unfolded,/DTSTART;VALUE=DATE:20280331/);
  assert.match(unfolded,/DTEND;VALUE=DATE:20290101/);
  assert.ok(unfolded.includes('URL:'+url+'/12\r\n'));
  assert.throws(()=>calendar(book,'2027-02-29',url),RangeError);
});

test('rapid edits use the revision acknowledged for the preceding save', async t=>{
  const {view, sync, writes} = accountBrowser(t);
  await sync.switchUser('alice', 'cache-a');
  await Promise.all([view.change(catalog[0], {saved:true}), view.change(catalog[0], {m0:true})]);
  assert.equal(writes[1].mutations[0].expectedRevision,1);
});

test('saving during initial account resolution cannot leak to guest or import into the next account', async t=>{
  const {view, account, sync, writes, data} = accountBrowser(t);
  let finish;
  account.connected = new Promise(resolve=>{finish = resolve;});
  const pending = view.change(catalog[0], {saved:true});
  await sync.switchUser('alice','cache-a');
  finish();
  await assert.rejects(pending,/account changed/);
  assert.equal(writes.length,0);
  assert.ok(!data.has('fynx.careers.guest.v1'));
});
