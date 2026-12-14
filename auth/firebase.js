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

// Let Firebase restore existing sessions first. Avoid replaying a signup,
// popup or MFA challenge after it has already succeeded on the server.
export const authPersistenceReady = auth.authStateReady().then(async () => {
  if (auth.currentUser || makeRoom() || !hasRoom('sessionStorage')) return;
  try {
    await setPersistence(auth, browserSessionPersistence);
  } catch {
    // Firebase may still have functional IndexedDB persistence.
  }
});
