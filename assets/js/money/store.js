/* FYNX Money records: one private set of records behind every page under /personal-finance.
 * Two places, never mixed: "device" (this browser only, no sign-in) and "account" (the reader's own FYNX account, through the
 * existing account sync service, only after they choose it). Nothing is copied between the two without a click.
 *
 * In the account, records use the calculatorPresets domain because the sync server accepts a fixed list of domains.
 * Ids start with "money.": one record for each kind, one for each month of income and spending,
 * and one for each page with saved scenarios, so records stay small. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const M = root.FynxMoney || (node && require('./core.js'));
  const KEY = 'fynx_money_v1', DOMAIN = 'calculatorPresets', PREFIX = 'money.', RECORD_LIMIT = 115000, DEVICE_LIMIT = 4e6;
  const KINDS = Object.keys(M.KINDS), LABELS = {tx: 'Income and spending', recurring: 'Bills and regular income', budgets: 'Budget', assets: 'Assets', debts: 'Debts', goals: 'Savings goals', deposits: 'Deposits', policies: 'Insurance policies', holdings: 'Investments', targets: 'Investment targets', snapshots: 'Net worth history', settings: 'Settings', projects: 'Saved scenarios', checks: 'Checklists', accounts: 'Account security', documents: 'Estate documents', beneficiaries: 'Beneficiaries'};
  const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/, bytes = v => new TextEncoder().encode(JSON.stringify(v)).length;
  const chunkOf = (kind, id) => kind === 'tx' ? PREFIX + 'tx.' + id.slice(0, 7) : kind === 'projects' ? PREFIX + 'projects.' + id.split('.')[0] : PREFIX + kind;
  const kindOf = id => id.slice(PREFIX.length).split('.')[0];
  /* The newer edit of each item wins, so two devices can add different items at the same time. A deletion is an edit too. */
  function mergeItems(a, b) { const by = new Map(); for (const x of [...(a || []), ...(b || [])]) { const old = by.get(x.id); if (!old || (x.u || 0) >= (old.u || 0)) by.set(x.id, x); } return [...by.values()]; }
  /* Records from storage or a backup are checked with the same rules as the forms. */
  function valid(kind, items) { const out = []; for (const x of Array.isArray(items) ? items : []) { if (!x || typeof x.id !== 'string' || !ID.test(x.id)) continue; const u = Number.isFinite(x.u) ? x.u : 0; if (x.x) { out.push({id: x.id, u, x: 1}); continue; } const {value} = M.clean(kind, x); if (value && (kind !== 'tx' || /^\d{4}-\d{2}/.test(x.id))) out.push({...value, id: x.id, u}); } return out; }

  class Store {
    constructor({storage, now = () => Date.now(), uuid = () => crypto.randomUUID()}) { Object.assign(this, {storage, now, uuid}); this.remote = null; this.listeners = new Set(); this.chunks = new Map(); this.problem = ''; this.queue = Promise.resolve(); this.cache = new Map(); this.readDevice(); }
    // ---- reading
    // Reads are remembered until the next change, because one page asks for the same records many times.
    once(key, read) { if (!this.cache.has(key)) this.cache.set(key, read()); return this.cache.get(key); }
    get mode() { return this.once('mode', () => this.remote?.sync.uid && this.accountRows().length ? 'account' : 'device'); }
    get signedIn() { return !!this.remote?.sync.uid; }
    accountRows() { return this.remote.sync.records(DOMAIN).filter(r => r.id.startsWith(PREFIX) && KINDS.includes(kindOf(r.id))); }
    readDevice() {
      this.chunks = new Map(); this.unreadable = false; this.cache.clear();
      let raw;
      try { raw = this.storage.getItem(KEY); this.storageBlocked = false; }
      catch (_) { this.storageBlocked = this.unreadable = true; return; }
      try { if (!raw) return; const saved = JSON.parse(raw); if (saved.version !== 1 || typeof saved.records !== 'object') throw Error();
        for (const [id, items] of Object.entries(saved.records)) if (id.startsWith(PREFIX) && KINDS.includes(kindOf(id))) this.chunks.set(id, valid(kindOf(id), items)); }
      catch (_) { this.unreadable = true; }
    }
    items(chunk) { return this.mode === 'account' ? this.once(chunk, () => this.accountItems(chunk)) : this.chunks.get(chunk) || []; }
    accountItems(chunk) { return valid(kindOf(chunk), this.remote.sync.record(DOMAIN, chunk)?.data?.items); }
    chunkIds() { return this.mode === 'account' ? this.once('ids', () => this.accountRows().map(r => r.id)) : [...this.chunks.keys()]; }
    list(kind) { return this.chunkIds().filter(id => kindOf(id) === kind).flatMap(id => this.items(id)).filter(x => !x.x); }
    get(kind, id) { return this.list(kind).find(x => x.id === id) || null; }
    get settings() { return {currency: 'USD', ...this.get('settings', 'default')}; }
    get empty() { return KINDS.every(k => k === 'settings' || !this.list(k).length); }
    deviceEmpty() { return ![...this.chunks].some(([id, items]) => kindOf(id) !== 'settings' && items.some(x => !x.x)); }
    // ---- writing
    /* changes: [{kind, id?, data} | {kind, id, remove: true}]. Everything is checked before anything is saved. */
    async save(changes) {
      const u = this.now(), byChunk = new Map(), ids = [];
      for (const c of changes) {
        let item;
        if (c.remove) item = {id: c.id, u, x: 1};
        else { const {value, errors} = M.clean(c.kind, c.data); if (errors) throw Object.assign(Error('Check the highlighted fields.'), {fields: errors}); item = {...value, id: c.id || (c.kind === 'tx' ? value.date.slice(0, 7) + '.' : '') + this.uuid().slice(0, 18), u}; }
        if (!ID.test(item.id)) throw Error('Invalid record.');
        const chunk = chunkOf(c.kind, item.id); if (!byChunk.has(chunk)) byChunk.set(chunk, []); byChunk.get(chunk).push(item); ids.push(item.id);
      }
      const account = this.mode === 'account', uid = this.remote?.sync.uid;
      const task = async () => { if (account) { if (this.remote.sync.uid !== uid) throw Error('Your account changed. Nothing was saved.'); await this.saveAccount(byChunk); } else this.saveDevice(byChunk); this.emit(); return ids; };
      const result = this.queue.then(task, task); this.queue = result.catch(() => {}); return result;
    }
    saveDevice(byChunk) {
      this.readDevice(); // Another tab may have saved since this page was opened.
      if (this.storageBlocked) throw Error('This browser blocks storage. Enable site storage and reload to save your records.');
      if (this.unreadable) throw Error('The records saved in this browser cannot be read. Download them from My records before you save anything new.');
      const next = new Map(this.chunks); for (const [chunk, items] of byChunk) next.set(chunk, mergeItems(next.get(chunk), items).filter(x => !x.x)); this.writeDevice(next);
    }
    writeDevice(chunks) {
      const raw = JSON.stringify({version: 1, records: Object.fromEntries([...chunks].filter(([, items]) => items.length))});
      if (raw.length > DEVICE_LIMIT) throw Error('This browser has no more room for records. Download a copy, then remove older months.');
      try { this.storage.setItem(KEY, raw); } catch (_) { throw Error('This browser would not save the record. Storage may be full or turned off.'); }
      this.chunks = chunks;
    }
    async saveAccount(byChunk) {
      const sync = this.remote.sync, build = () => [...byChunk].map(([id, items]) => { const merged = mergeItems(this.accountItems(id), items), data = {name: 'FYNX Money: ' + LABELS[kindOf(id)], calculator: 'FYNX Money', items: merged}; if (bytes(data) > RECORD_LIMIT) throw Error('There are too many records in one group. Remove some and try again.'); return {domain: DOMAIN, id, data}; });
      for (let attempt = 0; ; attempt++) {
        const changes = build();
        try { for (let i = 0; i < changes.length; i += 4) await this.remote.saveMany(changes.slice(i, i + 4)); return; }
        catch (error) {
          const mine = sync.conflicts.filter(c => c.domain === DOMAIN && c.id.startsWith(PREFIX));
          if (mine.length && mine.length === sync.conflicts.length && attempt < 3) { for (const c of mine) await sync.resolveConflict(c.domain, c.id, false); continue; }
          // Offline: the change is in the account outbox on this device and is sent when the connection returns.
          if (!sync.conflicts.length && changes.every(c => sync.pending.some(p => p.domain === DOMAIN && p.id === c.id))) return;
          throw error;
        }
      }
    }
    // ---- moving, copying and deleting
    connect(remote) { this.remote = remote; remote.subscribe(() => this.emit()); }
    async moveToAccount() {
      if (!this.signedIn) throw Error('Sign in first.'); await this.remote.requireSync();
      const uid = this.remote.sync.uid, chunks = [...this.chunks]; if (!chunks.some(([id]) => id === PREFIX + 'settings')) chunks.push([PREFIX + 'settings', [{id: 'default', currency: 'USD', u: 1}]]);
      await this.saveAccount(new Map(chunks)); await this.remote.sync.queue;
      // Remove the copy in this browser only after the account confirms it has everything.
      if (this.remote.sync.uid !== uid || this.remote.sync.pending.some(p => p.id.startsWith(PREFIX))) { this.emit(); return false; }
      this.storage.removeItem(KEY); this.chunks = new Map(); this.emit(); return true;
    }
    export() { return {app: 'FYNX Money', version: 1, exported: new Date(this.now()).toISOString(), records: Object.fromEntries(this.chunkIds().map(id => [id, this.items(id).filter(x => !x.x)]).filter(([, items]) => items.length))}; }
    rawDevice() { return this.storage.getItem(KEY) || ''; }
    /* Read a backup made by export(). An item here is kept if it was edited after the backup. A deleted item comes back. */
    async import(source) {
      let saved; try { saved = JSON.parse(source); } catch (_) { throw Error('This is not a FYNX Money backup.'); }
      if (saved?.app !== 'FYNX Money' || saved.version !== 1 || !saved.records || typeof saved.records !== 'object') throw Error('This is not a FYNX Money backup.');
      const byChunk = new Map(); let count = 0;
      for (const [id, items] of Object.entries(saved.records)) if (id.startsWith(PREFIX) && KINDS.includes(kindOf(id))) for (const item of valid(kindOf(id), items)) if (!item.x) { const chunk = chunkOf(kindOf(id), item.id); if (this.items(chunk).some(x => x.id === item.id && x.x)) item.u = this.now(); if (!byChunk.has(chunk)) byChunk.set(chunk, []); byChunk.get(chunk).push(item); count++; }
      if (!count) throw Error('This backup has no records in it.');
      if (this.mode === 'account') await this.saveAccount(byChunk); else this.saveDevice(byChunk); this.emit(); return count;
    }
    /* Delete every money record from the place in use: this browser, or the FYNX account on every device. */
    async deleteAll() {
      if (this.mode === 'account') { const rows = this.accountRows(); for (let i = 0; i < rows.length; i += 40) await this.remote.saveMany(rows.slice(i, i + 40).map(r => ({domain: DOMAIN, id: r.id, deleted: true}))); }
      else { this.storage.removeItem(KEY); this.chunks = new Map(); this.unreadable = false; }
      this.emit();
    }
    subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
    emit() { this.cache.clear(); for (const fn of this.listeners) fn(this); }
  }
  const api = {Store, KEY, DOMAIN, PREFIX, LABELS, mergeItems, valid, chunkOf, kindOf};
  root.FynxMoneyStore = api; if (node) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
