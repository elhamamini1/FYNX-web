import {auth,app} from '../../auth/firebase.js?v=20261206-clean-urls-1';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import {getFirestore,collection,onSnapshot} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
const status=document.getElementById('homeStatsStatus');
function recordedCurrency(trade){
 const code=typeof trade.currency==='string'?trade.currency.trim().toUpperCase():'';
 return /^[A-Z]{3}$/.test(code)&&code!=='XXX'?code:null;
}
function render(trades,available=false){
 const values=trades.map(t=>t.pl??t.pnl);
 const complete=available&&values.every(value=>(typeof value==='number'||typeof value==='string'&&value.trim()!=='')&&Number.isFinite(Number(value)));
 const currencies=trades.map(recordedCurrency);
 const currency=currencies[0];
 const missingCurrency=currencies.includes(null);
 const mixedCurrency=new Set(currencies.filter(Boolean)).size>1;
 // A win is still positive within its own unit, but the amounts cannot be added across units.
 const pnl=complete&&currency&&!missingCurrency&&!mixedCurrency?values.reduce((sum,value)=>sum+Number(value),0):null;
 let shown='—';
 try{if(Number.isFinite(pnl))shown=pnl.toLocaleString('en-US',{style:'currency',currency,currencyDisplay:currency==='USD'?'symbol':'code'});}
 catch{shown=currency+' '+pnl.toFixed(2);}
 document.getElementById('homePnl').textContent=shown;
 document.getElementById('homeTrades').textContent=trades.length;
 document.getElementById('homeWinRate').textContent=complete&&trades.length?(values.filter(value=>Number(value)>0).length/trades.length*100).toFixed(1)+'%':'—';
 if(!complete)return 'Some trades have no recorded realized P/L. Complete those records in Journal to view your results.';
 if(missingCurrency)return 'Some trades have no recorded currency. Combined P/L is unavailable. Review your trades in Journal.';
 if(mixedCurrency)return 'Trades use different currencies. Combined P/L is unavailable. Review your trades in Journal.';
 return null;
}
// Errors that clear on their own: the client retries these with backoff before asking the person to act.
const TRANSIENT=new Set(['unavailable','deadline-exceeded','internal','aborted','cancelled','unknown','resource-exhausted']);
// Errors caused by an expired or not-yet-refreshed ID token: refresh the token once, then resubscribe.
const AUTH_ERRORS=new Set(['permission-denied','unauthenticated']);
const BACKOFF=[2000,5000,10000,20000,30000];
const errorCode=error=>typeof error?.code==='string'?error.code.replace(/^firestore\//,''):'unknown';
const timers=typeof setTimeout==='function'?{set:setTimeout,clear:clearTimeout}:null;
function report(error){try{globalThis.FynxMonitor?.report?.('save','home-journal-sync',error);}catch{}}

// Shares one snapshot with the Home edge band and desk rail so neither opens a second subscription.
// detail: {state, trades, code?, stale?, attempt?, retryAt?, syncedAt?, fromCache?}
//   waiting     the account is known and the first snapshot has not arrived yet
//   synced      trades came from the journal (fromCache marks a snapshot the device served while offline)
//   retrying    a temporary error; the client reconnects on its own at retryAt
//   unavailable automatic retries ran out or the error needs a manual retry; trades are the last verified copy
//   signed-out  no account
let latest = {state:'waiting', trades:[]};
function announce() {
 if (typeof CustomEvent === 'function') document.dispatchEvent(new CustomEvent('fynx:home-journal',{detail:latest}));
}
function share(state,trades=[],extra={}){
 latest = {state,trades,...extra};
 announce();
}
document.addEventListener?.('fynx:request-home-journal', announce);
const retry = document.getElementById('homeJournalRetry');
let stop, epoch = 0, userForView = null, verifiedUid = null, verifiedTrades = [], verifiedAt = 0;
let attempt = 0, retryTimer = null, refreshedToken = false;

function showRetry(visible, loading = false) {
 if (!retry) return;
 retry.hidden = !visible;
 retry.disabled = loading;
 retry.textContent = loading ? 'Reconnecting…' : 'Retry journal sync';
}
function cancelRetry(){ if (retryTimer && timers) timers.clear(retryTimer); retryTimer = null; }

function connect(user, manual = false) {
 // Every new subscription invalidates callbacks from the prior user or attempt.
 const request = ++epoch;
 cancelRetry();
 stop?.();
 stop = null;
 if (manual) attempt = 0;
 showRetry(manual && !!user, manual && !!user);
 // Keep the last verified figures visible during a same-account retry.
 // Clear them immediately on sign-out or whenever the account changes.
 const preserve = !!user && verifiedUid === user.uid;
 if (!preserve) {
  render([]);
  verifiedUid = null;
  verifiedTrades = [];
  verifiedAt = 0;
  refreshedToken = false;
  attempt = 0;
  if (user) share('waiting');
 }
 if (!user) {
  status.textContent = 'Sign in to load your results.';
  share('signed-out');
  return;
 }
 status.textContent = manual
  ? preserve ? 'Reconnecting to your saved journal… Showing previously synced figures until updated.' : 'Reconnecting to your saved journal…'
  : preserve ? 'Refreshing your saved journal… Showing previously synced figures until updated.' : 'Loading your saved journal…';
 const failed = error => {
  if (request !== epoch) return;
  stop?.();
  stop = null;
  const code = errorCode(error);
  report(error);
  // An ID token that has not been refreshed since a password change, email verification or a long sleep
  // makes the rules reject the read. Refresh it once and resubscribe before reporting a failure.
  if (AUTH_ERRORS.has(code) && !refreshedToken && typeof user.getIdToken === 'function' && auth.currentUser?.uid === user.uid) {
   refreshedToken = true;
   status.textContent = 'Refreshing your sign-in to reach your journal…';
   Promise.resolve().then(() => user.getIdToken(true)).then(() => { if (request === epoch) connect(user); }, () => { if (request === epoch) giveUp(code); });
   return;
  }
  if (TRANSIENT.has(code) && timers && attempt < BACKOFF.length) {
   const wait = BACKOFF[attempt++];
   const stale = !!verifiedTrades.length || verifiedUid === user.uid;
   status.textContent = stale
    ? 'Connection to your journal dropped. Showing your last synced figures while FYNX reconnects.'
    : 'Connection to your journal dropped. Reconnecting…';
   showRetry(true);
   share('retrying', verifiedTrades, {code, attempt, retryAt: Date.now() + wait, stale, syncedAt: verifiedAt || null});
   retryTimer = timers.set(() => { retryTimer = null; if (request === epoch && auth.currentUser?.uid === user.uid) connect(user); }, wait);
   return;
  }
  giveUp(code);
 };
 function giveUp(code) {
  // Preserve the last verified figures, but label them as potentially stale.
  status.textContent = AUTH_ERRORS.has(code)
   ? 'Journal sync unavailable: your sign-in could not be confirmed. Sign out and back in, then retry.'
   : 'Journal sync unavailable. Displayed figures may be out of date. Retry to reconnect.';
  showRetry(true);
  share('unavailable', verifiedTrades, {code, stale: !!verifiedAt, syncedAt: verifiedAt || null});
 }
 try {
  stop = onSnapshot(
   collection(getFirestore(app), 'users', user.uid, 'trades'),
   snapshot => {
    if (request !== epoch) return;
    const trades = snapshot.docs.map(d => d.data());
    const fromCache = !!snapshot.metadata?.fromCache;
    verifiedUid = user.uid;
    attempt = 0;
    refreshedToken = false;
    if (!fromCache) { verifiedTrades = trades; verifiedAt = Date.now(); }
    // Share before drawing: a drawing problem on this page must never leave the other panels waiting.
    share('synced', trades, {fromCache, syncedAt: verifiedAt || null});
    let note = null;
    try { note = render(trades, true); } catch (error) { report(error); }
    status.textContent = fromCache
     ? 'Showing the copy of your journal saved on this device. FYNX will update it when the connection returns.'
     : note || (snapshot.empty ? 'Record your first trade in Journal.' : 'Synced with your saved journal');
    showRetry(false);
   },
   failed
  );
 } catch (error) {
  failed(error);
 }
}

render([]);
showRetry(false);
onAuthStateChanged(auth, user => {
 userForView = user;
 connect(user);
});
function manualRetry() {
 const user = auth.currentUser;
 if (!user || user.uid !== userForView?.uid) {
  // Do not reconnect the old account while Firebase is changing sessions.
  userForView = user || null;
  connect(userForView);
  return;
 }
 connect(user, true);
}
retry?.addEventListener('click', manualRetry);
// The Home edge band offers its own retry button; it routes here so there is only one subscription.
document.addEventListener?.('fynx:retry-home-journal', manualRetry);
// Coming back online or back to the tab reconnects a journal that gave up.
globalThis.addEventListener?.('online', () => { if (['retrying','unavailable'].includes(latest.state) && auth.currentUser) connect(auth.currentUser); });
