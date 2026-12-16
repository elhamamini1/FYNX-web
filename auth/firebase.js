// /auth/firebase.js

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import { getAuth, browserSessionPersistence, setPersistence } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyDGSYIB_YIpbWyUMJ1d-v00-xADnvaWckk",
  authDomain: "fynx-c7a28.firebaseapp.com",
  projectId: "fynx-c7a28",
  storageBucket: "fynx-c7a28.firebasestorage.app",
  messagingSenderId: "1011050657868",
  appId: "1:1011050657868:web:2c5ad5a1b275e669b05ce9"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// A tiny storage probe can pass even though the Firebase profile and tokens
// won't fit. Never evict account data, pending writes or unknown storage keys.
const feedKey = /^fynx_market_intelligence_v4_[a-z-]+_(all|forex|crypto|stocks|macro|commodities|world|finance|economics|technology|politics|industries|energy|analysis|official)$/;
function hasRoom(name) {
  try {
    const storage = window[name];
    const key = 'fynx_session_probe_' + Math.random().toString(36).slice(2);
    storage.setItem(key, 'x'.repeat(32768));
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function makeRoom() {
  if (hasRoom('localStorage')) return true;
  try {
    const store = window.localStorage;
    for (const key of Object.keys(store)) {
      if (feedKey.test(key) || key === 'fynx_video_library_v1') {
        store.removeItem(key);
        if (hasRoom('localStorage')) return true;
      }
    }
  } catch {
    // Privacy settings can block even access to window.localStorage.
  }
  return false;
}

// Restore any existing session before choosing a store. Recheck capacity
// at the point of sign-in, since feeds can update after a form is opened.
// Never replay a signup, popup or MFA challenge after the provider responds.
export const authPersistenceReady = auth.authStateReady();
export async function prepareSignIn({popup = false} = {}) {
  await authPersistenceReady;
  // OAuth must retain its initial state across the round trip, even when
  // Firebase can persist the resulting login in IndexedDB or localStorage.
  if (popup && !hasRoom('sessionStorage')) {
    throw Object.assign(new Error('The browser cannot save sign-in progress.'), {
      code: 'auth/missing-initial-state'
    });
  }
  if (auth.currentUser || makeRoom()) return;
  if (hasRoom('sessionStorage')) {
    try {
      await setPersistence(auth, browserSessionPersistence);
      return;
    } catch {
      // The browser may still have functional IndexedDB persistence.
    }
  }
  try {
    if (window.indexedDB) return;
  } catch {}
  // In-memory-only sign-in would immediately disappear on the return URL.
  throw Object.assign(new Error('Allow site data for FYNX to keep your session.'), {
    code: 'auth/web-storage-unsupported'
  });
}
