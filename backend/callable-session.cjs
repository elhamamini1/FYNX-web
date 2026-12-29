'use strict';

// Firebase verified the token signature. Also compare the original authentication
// time to the current Admin Auth record before acting on a privileged request.
function currentSession(auth, user, now = Date.now()) {
  const signedIn = auth?.token?.auth_time;
  if (!auth?.uid || auth.uid !== user?.uid || user.disabled || auth.token?.firebase?.sign_in_provider === 'anonymous') return false;
  if (!Number.isSafeInteger(signedIn) || signedIn <= 0 || signedIn * 1000 > now + 60000) return false;
  const validAfter = Date.parse(user.tokensValidAfterTime || '1970-01-01T00:00:00Z');
  return Number.isFinite(validAfter) && signedIn * 1000 >= validAfter;
}

module.exports = { currentSession };
