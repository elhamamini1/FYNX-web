// FYNX Enterprise console: connection to Firebase Authentication and the enterpriseConsole function.
// Kept separate from console.js so the interface can be tested without network access.
import { app, auth } from '/auth/firebase.js?v=20261206-clean-urls-1';
import { onAuthStateChanged, reload, sendEmailVerification, signOut } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-functions.js';

const functions = getFunctions(app, 'us-central1');
const callable = httpsCallable(functions, 'enterpriseConsole', { timeout: 30000 });

export function watchUser(callback) {
  return onAuthStateChanged(auth, user => callback(user ? { uid: user.uid, email: user.email || '', emailVerified: !!user.emailVerified, name: user.displayName || '' } : null));
}
export async function call(action, data = {}) {
  const uid = auth.currentUser?.uid;
  const result = (await callable({ action, ...data })).data;
  if (uid !== auth.currentUser?.uid) throw Object.assign(new Error('Your account changed. Reload the page.'), { code: 'aborted' });
  return result;
}
export async function refreshUser() {
  const user = auth.currentUser;
  if (!user) return false;
  await reload(user);
  if (!user.emailVerified || user.uid !== auth.currentUser?.uid) return false;
  await user.getIdToken(true);
  return user.uid === auth.currentUser?.uid;
}
export async function resendVerification() { if (auth.currentUser) await sendEmailVerification(auth.currentUser, { url: location.origin + '/auth/verify?returnTo=' + encodeURIComponent('/enterprise/console' + location.search) }); }
export function logout() { return signOut(auth); }
