import {app, auth} from '../../auth/firebase.js?v=20261214-terminal-2';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import {getFirestore, collection, doc, getDocFromServer, onSnapshot, runTransaction, serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
const db = getFirestore(app);
// The paper book and leveraged terminal are different simulations. Never combine
// their balances, expose one user's data to another, or import guest records implicitly.
export function observe(callback) {
  return onAuthStateChanged(auth, user => {
    if (!user?.emailVerified || user.isAnonymous) return callback(null);
    const active = () => user.uid === auth.currentUser?.uid && auth.currentUser?.emailVerified;
    const assertCurrent = () => { if (!active()) throw Error('Account changed.'); };
    const ref = doc(db,'users',user.uid,'practice','shares');
    const read = async r => {
      assertCurrent();
      const snapshot = await getDocFromServer(r);
      assertCurrent();
      return snapshot.data();
    };
    callback({
      active,
      followDemo(receive) {
        // Late account creation and orders from another window can arrive after
        // sign-in. Only pass the confirmed demo field to the rendering code.
        return onSnapshot(doc(db,'users',user.uid), {includeMetadataChanges:true}, snapshot => {
          if (!active() || snapshot.metadata.hasPendingWrites || snapshot.metadata.fromCache) return;
          receive(snapshot.get('fynxDemo'),false);
        },()=>{if (active()) receive(null,true);});
      },
      async league(id) {
        if (!/^[a-zA-Z0-9]{20}$/.test(id)) throw Error('Invalid room.');
        const [game,seat] = await Promise.all([read(doc(db,'tradeLeagues',id)),read(doc(db,'users',user.uid,'leagueSeats',id))]);
        if (!game) throw Error('Unavailable league.');
        return {...game,id,player:seat?.player};
      },
      async enterLeague({id,symbol,day,moves}) {
        assertCurrent();
        if (id && !/^[a-zA-Z0-9]{20}$/.test(id)) throw Error('Invalid room.');
        const game = id ? doc(db,'tradeLeagues',id) : doc(collection(db,'tradeLeagues'));
        const seat = doc(db,'users',user.uid,'leagueSeats',game.id);
        await runTransaction(db,async tx => {
          assertCurrent();
          const prior = id ? (await tx.get(game)).data() : null;
          if (id && (prior?.symbol !== symbol || prior?.day !== day)) throw Error('Game changed.');
          const entries = [...(prior?.entries || []),moves];
          assertCurrent();
          if (prior) tx.update(game,{entries});
          else tx.set(game,{symbol,day,entries,createdAt:serverTimestamp()});
          tx.set(seat,{player:entries.length,enteredAt:serverTimestamp()});
        });
        assertCurrent();
        return game.id;
      },
      async load() {
        const saved = await read(ref);
        if (!saved) return null;
        const account = JSON.parse(saved.snapshot);
        if (account?.version !== 1 || !Number.isFinite(account.cash) || !Number.isInteger(saved.revision)) throw Error('Invalid practice record.');
        return {account, revision:saved.revision};
      },
      async commit(account,revision) {
        const snapshot = JSON.stringify(account);
        if(snapshot.length > 500000) throw Error('Portfolio storage full. Download your journal before resetting.');
        await runTransaction(db,async tx => {
          assertCurrent();
          const previous = await tx.get(ref);
          assertCurrent();
          if ((previous.data()?.revision ?? 0) !== revision) throw Error('Changed on another device. Reload before trading.');
          tx.set(ref,{snapshot, revision:revision+1, updatedAt:serverTimestamp()});
        });
        assertCurrent();
      }
    });
  });
}
