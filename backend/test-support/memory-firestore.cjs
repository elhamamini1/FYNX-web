'use strict';
// Small in-memory Firestore for unit tests: documents, merges, increments, deletes, simple queries and transactions
// that reject reads after writes, as the real service does.
const INC = Symbol('increment'), DEL = Symbol('delete');
const plain = v => v && typeof v === 'object' && !Array.isArray(v) && !v[INC] && v !== FieldValue.deleted;
const FieldValue = {increment: n => ({[INC]: n}), deleted: {[DEL]: true}, delete: () => FieldValue.deleted};
const clone = v => Array.isArray(v) ? v.map(clone) : plain(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) : v;
function apply(old, patch, merge) {
  const out = merge ? {...old} : {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === FieldValue.deleted) delete out[key];
    else if (value && value[INC] !== undefined) out[key] = (Number(merge ? old?.[key] : 0) || 0) + value[INC];
    else if (plain(value)) out[key] = apply(merge && plain(old?.[key]) ? old[key] : {}, value, merge);
    else out[key] = clone(value);
  }
  return out;
}
function createFirestore() {
  const data = new Map(); let serial = 0, writes = 0;
  const error = code => Object.assign(new Error(code), {code});
  const snap = path => ({exists: data.has(path), id: path.split('/').pop(), ref: doc(path), data: () => data.has(path) ? clone(data.get(path)) : undefined, get: key => data.get(path)?.[key]});
  function doc(path) {
    return {path, id: path.split('/').pop(), firestore: db, get: async () => snap(path), collection: name => collection(path + '/' + name),
      set: async (value, options) => { writes++; if (options?.mergeFields) { const next = {...data.get(path)}; for (const f of options.mergeFields) next[f] = apply({}, {[f]: value[f]}, false)[f]; data.set(path, next); } else data.set(path, apply(data.get(path), value, !!options?.merge)); },
      create: async value => { if (data.has(path)) throw error('already-exists'); writes++; data.set(path, apply({}, value, false)); },
      update: async value => { if (!data.has(path)) throw error('not-found'); writes++; data.set(path, apply(data.get(path), value, true)); },
      delete: async () => { writes++; data.delete(path); }};
  }
  function collection(path, rules = []) {
    const query = {doc: id => doc(path + '/' + (id || 'auto' + ++serial)), add: async value => { const r = doc(path + '/auto' + ++serial); await r.set(value); return r; },
      where: (field, op, value) => collection(path, [...rules, ['where', field, op, value]]), orderBy: (field, direction = 'asc') => collection(path, [...rules, ['order', field, direction]]), limit: n => collection(path, [...rules, ['limit', n]]), select: () => collection(path, rules),
      count: () => ({get: async () => ({data: () => ({count: run().length})})}), get: async () => { const docs = run(); return {docs, size: docs.length, empty: !docs.length, forEach: fn => docs.forEach(fn)}; }};
    function run() {
      let rows = [...data.keys()].filter(k => k.startsWith(path + '/') && !k.slice(path.length + 1).includes('/')).sort().map(snap);
      const at = (row, field) => field.split('.').reduce((v, k) => v?.[k], data.get(row.ref.path));
      const ops = {'==': (a, b) => a === b, '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b, in: (a, b) => b.includes(a)};
      for (const [kind, a, b, c] of rules) {
        if (kind === 'where') rows = rows.filter(r => at(r, a) !== undefined && ops[b](at(r, a), c));
        if (kind === 'order') rows = rows.filter(r => at(r, a) !== undefined).sort((x, y) => (at(x, a) < at(y, a) ? -1 : at(x, a) > at(y, a) ? 1 : 0) * (b === 'desc' ? -1 : 1));
      }
      const max = rules.find(r => r[0] === 'limit'); return max ? rows.slice(0, max[1]) : rows;
    }
    return query;
  }
  let lock = Promise.resolve();
  const db = {collection, doc, _data: data, get _writes() { return writes; },
    runTransaction: fn => { const work = lock.then(async () => { const pending = []; const result = await fn({get: async r => { if (pending.length) throw new Error('Transaction reads must come before writes'); return r.get(); }, set: (...a) => { pending.push(['set', ...a]); }, create: (...a) => { pending.push(['create', ...a]); }, update: (...a) => { pending.push(['update', ...a]); }, delete: (...a) => { pending.push(['delete', ...a]); }}); for (const [op, r] of pending) if (op === 'create' && data.has(r.path)) throw error('already-exists'); for (const [op, r, ...rest] of pending) await r[op](...rest); return result; }); lock = work.catch(() => {}); return work; }};
  return db;
}
// Loads a module with stand-ins for named packages. Other requires resolve normally.
function loadWith(file, stubs) {
  const Module = require('node:module'), original = Module._load, path = require('node:path').resolve(file);
  Module._load = function (request, ...rest) { return Object.hasOwn(stubs, request) ? stubs[request] : original.call(this, request, ...rest); };
  try { delete require.cache[path]; return require(path); } finally { Module._load = original; }
}
class HttpsError extends Error { constructor(code, message) { super(message); this.code = code; } }
function firebaseStubs(db, users = new Map()) {
  const trigger = {https: {onCall: f => f, onRequest: f => f, HttpsError}, pubsub: {schedule: () => ({timeZone() { return this; }, onRun: f => f})}, auth: {user: () => ({onCreate: f => f, onDelete: f => f})}};
  const firestore = Object.assign(() => db, {FieldValue});
  return {'firebase-functions/v1': {...trigger, runWith: () => trigger}, 'firebase-functions/logger': {info() {}, warn() {}, error() {}, write() {}},
    'firebase-admin': {firestore, auth: () => ({getUser: async uid => { if (!users.has(uid)) throw Object.assign(new Error('auth/user-not-found'), {code: 'auth/user-not-found'}); return users.get(uid); }, listUsers: async (max, token) => { const all = [...users.values()], from = Number(token) || 0, page = all.slice(from, from + max); return {users: page, pageToken: from + max < all.length ? String(from + max) : undefined}; }})}};
}
module.exports = {createFirestore, loadWith, firebaseStubs, HttpsError, FieldValue};
