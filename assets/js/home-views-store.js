/* FYNX My Home: where a reader's choices live.
 *   Signed in: users' existing account record "preferences/default", field homeViews, through the shared account sync
 *              (identity check, revisions, retry-safe changes). Only the changed fields are sent, so another device's
 *              edits and every other preference are kept.
 *   Guest:     this browser, and only after an explicit choice. Never copied to an account without a click.
 * A change made before the account has loaded, or offline, waits in a copy that belongs to that account only. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.FynxHomeViewsStore = api;
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const GUEST = 'fynx.homeViews.v1', WAITING = 'fynx.homeViews.waiting.';
  function create({core: C, storage, account, changed = () => {}, later = (f, ms) => setTimeout(f, ms), delay = 900}) {
    const get = k => { try { return JSON.parse(storage.getItem(k) || 'null'); } catch { return null; } };
    const put = (k, v) => { try { v === null ? storage.removeItem(k) : storage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
    let uid, state = C.empty(), waiting = null, waitKey = null, epoch = 0, timer = null, busy = false, retry = 0, blocked = false, loaded = false;
    const raw = () => account?.accountData('preferences')?.[C.FIELD] ?? null;
    // Our change is safe once the account's own outbox has it.
    const outbox = () => !!account?.sync.pending?.some(m => m.domain === 'preferences' && m.id === 'default' && m.data && C.FIELD in m.data);
    // Offline, the account's own cached copy on this device still belongs to this reader and can be shown.
    const usable = () => !!uid && account?.sync.uid === uid && (account.sync.ready || ['unavailable', 'pending', 'conflict'].includes(account.sync.status));
    function status() {
      if (uid === undefined) return 'loading';
      if (!uid) return blocked ? 'blocked' : Object.keys(get(GUEST) || {}).length ? 'device' : 'guest';
      if (!loaded) return waiting ? 'pending' : 'loading';
      return waiting || outbox() || busy ? 'pending' : account.sync.ready ? 'saved' : 'offline';
    }
    const emit = why => changed({state, uid, status: status(), why});
    const applied = (base, w) => { const from = w.reset ? null : base; return w.patch ? C.merge(from, w.patch) : from; };
    const settle = () => { state = C.read(waiting ? applied(raw(), waiting) : raw()); };
    // {reset, patch}: a reset that has not been sent yet is sent before the choices made after it.
    function keep(value) { waiting = value; if (waitKey) put(waitKey, waiting); }
    async function identity(next, key) {
      if (next === uid) return;
      epoch++; clearTimeout(timer); busy = false; retry = 0; loaded = false; uid = next; waitKey = key ? WAITING + key : null; waiting = null; state = C.empty();
      if (next === null) state = C.read(get(GUEST));
      else if (waitKey) { const w = get(waitKey); if (w && (w.reset === true || w.patch)) waiting = {reset: w.reset === true, patch: w.patch || null}; }
      if (next && usable()) { loaded = true; settle(); }
      emit('identity'); if (next && waiting && loaded) flush();
    }
    function refresh() {
      if (!usable()) return;
      const before = JSON.stringify(state), was = status(), firstLoad = !loaded; loaded = true; settle();
      if (firstLoad || before !== JSON.stringify(state)) emit(firstLoad ? 'loaded' : 'remote'); else if (was !== status()) emit('status');
      if (waiting && !busy) schedule(retry ? 15000 : delay);
    }
    const schedule = ms => { clearTimeout(timer); timer = later(flush, ms); };
    async function flush() {
      if (!uid || !waiting || busy || !account.sync.ready || account.sync.uid !== uid) return;
      const run = epoch, sent = waiting; busy = true; emit('status');
      try {
        // A record another device changed first: keep both. Only our own fields are applied on top of theirs.
        if (outbox() && account.sync.conflicts?.some(c => c.domain === 'preferences' && c.id === 'default')) await account.sync.resolveConflict('preferences', 'default', true);
        await account.save('preferences', 'default', {[C.FIELD]: sent.reset ? null : sent.patch});
        if (run !== epoch) return;
        retry = 0;
      } catch (_) {
        if (run !== epoch) return;
        retry++;
        if (account.sync.conflicts?.some(c => c.domain === 'preferences' && c.id === 'default') && outbox()) { try { await account.sync.resolveConflict('preferences', 'default', true); } catch (_) {} if (run !== epoch) return; }
        if (!confirmed(sent)) { busy = false; emit('status'); schedule(Math.min(60000, 4000 * 2 ** Math.min(retry, 4))); return; }
      }
      // Accepted by the account or held in its outbox: only newer local changes still wait here.
      if (sent.reset) keep(waiting === sent ? (sent.patch ? {reset: false, patch: sent.patch} : null) : waiting && {...waiting, reset: false});
      else if (waiting === sent) keep(null);
      busy = false; settle(); emit('status'); if (waiting) schedule(delay);
    }
    // Read back from the account record including its outbox, so a change is only released once it is really held there.
    const confirmed = sent => { const now = raw(); return sent.reset ? now === null : JSON.stringify(C.read(C.merge(now, sent.patch))) === JSON.stringify(C.read(now)); };
    /** Save a new state. Returns false when nothing changed. */
    function commit(next, why = 'edit') {
      const patch = C.diff(state, C.read(next)); if (!patch) return false;
      state = C.read(next);
      if (uid) { keep({reset: waiting?.reset === true, patch: C.merge(waiting?.patch || {}, patch)}); if (loaded) schedule(delay); }
      else if (uid === null) blocked = !put(GUEST, state);
      emit(why); return true;
    }
    /** Remove every personal Home choice, and nothing else. */
    function reset() { state = C.empty(); if (uid) { keep({reset: true, patch: null}); if (loaded) schedule(0); } else put(GUEST, null); emit('reset'); }
    return {bind: a => { account = a; }, identity, refresh, flush, commit, reset, guest: () => { const g = C.read(get(GUEST)); return C.hasInterests(g) || Object.keys(g.timelines).length ? g : null; }, reload: () => { if (uid === null) { state = C.read(get(GUEST)); emit('remote'); } },
      clone: () => C.read(JSON.parse(JSON.stringify(state))), get state() { return state; }, get uid() { return uid; }, get status() { return status(); }, get loaded() { return uid === null || loaded; }};
  }
  return {create, GUEST, WAITING};
});
