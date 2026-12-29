// Guest changes stay in this browser. Account records use the existing UID-scoped
// sync store, one document per path, with a small patch for each change.
import {catalog} from './catalog.js?v=20261228-1';

const key = 'fynx.careers.guest.v1';
const id = book => 'career-' + book.slug;
export function progressStore(render) {
  let temporary = false, guest = {}, previous, lastOwner;
  function readGuest() {
    try {
      const value = JSON.parse(localStorage.getItem(key) || '{}');
      guest = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch { temporary = true; }
  }
  readGuest();

  function refresh() {
    const account = window.FynxAccountSync;
    const store = account?.sync;
    const owner = store?.uid || null;
    const records = owner ? Object.fromEntries(catalog.map(b => [b.slug, account.accountData('progress',id(b)) || {}])) : guest;
    let label = temporary ? 'Storage unavailable. Changes last only on this page.' : 'Saved in this browser only';
    if (owner) {
      if (store.status === 'conflict') label = 'Sync conflict. Review changes in My workspace.';
      else if (!store.ready) label = store.status === 'loading' ? 'Loading your progress…' : 'Account progress unavailable. Retry before saving.';
      else if (store.pending.some(row => row.domain === 'progress' && row.id.startsWith('career-'))) label = 'Waiting for account sync';
      else label = 'FYNX account progress';
    }
    const signature = JSON.stringify([owner,records,label]);
    if (signature === previous) return;
    const switched = previous !== undefined && owner !== lastOwner;
    previous = signature;
    lastOwner = owner;
    render(records,label,switched);
  }

  const writing = new Map();
  async function commit(book, patch, uid) {
    const account = window.FynxAccountSync;
    if (uid !== lastOwner || uid !== (account?.sync.uid || null)) {
      refresh();
      throw Error('Your account changed. Try saving again.');
    }
    if (uid) {
      try {
        const store = await account.requireSync(uid);
        if (uid !== store.uid || uid !== lastOwner) return;
        await store.save('progress',id(book),{title:book.title,...patch});
      } catch {
        const queued = account.sync.pending.some(row => row.domain === 'progress' && row.id === id(book) &&
          Object.entries(patch).every(([k,v]) => row.data?.[k] === v));
        if (uid === account.sync.uid && !queued)
          throw Error('Could not save. Check account sync and try again.');
      } finally { refresh(); }
    } else {
      if (!temporary) readGuest();
      guest[book.slug] = {...guest[book.slug], ...patch};
      try { localStorage.setItem(key,JSON.stringify(guest)); temporary = false; }
      catch { temporary = true; }
      refresh();
    }
  }

  async function change(book,patch) {
    const owner = lastOwner;
    // The account bootstrap is deferred on Learn. Avoid writing guest data
    // while the initial identity is still resolving.
    if (typeof document !== 'undefined' && document.readyState === 'loading')
      await new Promise(resolve => window.addEventListener('DOMContentLoaded',resolve,{once:true}));
    if (!owner && window.FynxAccountSync?.connected) {
      try { await window.FynxAccountSync.connected; }
      catch { throw Error('Could not confirm your account. Reload and try saving again.'); }
    }
    // Each Store.save captures a revision at invocation. Wait for the prior
    // change to this path before reading that revision.
    const slot = JSON.stringify([owner,book.slug]);
    const prior = writing.get(slot);
    const task = prior ? prior.catch(()=>{}).then(()=>commit(book,patch,owner)) : commit(book,patch,owner);
    writing.set(slot,task);
    try { await task; }
    finally { if (writing.get(slot) === task) writing.delete(slot); }
  }

  window.addEventListener('fynx:account-sync',refresh);
  window.addEventListener('storage',e => {
    if ((e.key === key || e.key === null) && !temporary) { readGuest(); refresh(); }
  });
  refresh();
  return change;
}
