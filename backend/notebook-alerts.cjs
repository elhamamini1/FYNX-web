'use strict';
// Private server-owned rules. The market proxy only receives a deduplicated list of symbols.
const {randomUUID} = require('node:crypto');
const PROXY = 'https://fynxfinanceworld.vercel.app/fn/market.js?op=quotes&symbols=';
const SOURCE = 'Yahoo Finance (delayed)', RULE_LIMIT = 10, ACCOUNT_LIMIT = 25, BATCH = 25;
const MAX_AGE = 30 * 60000, TZ = 'America/New_York';
const sessions = require('../assets/js/desk/sessions-core.js');
function session(ms, graceMinutes = 0) {
  if (!Number.isFinite(ms)) return false;
  const {date, minutes, session: phase} = sessions.now(ms);
  if (phase === 'regular') return true;
  // The shared calendar marks the closing minute as post-market. Accept the closing print
  // and allow the scheduler alone to wait for delayed quotes after either closing time.
  return phase === 'post' && (graceMinutes > 0 || ms % 60000 === 0) &&
    sessions.sessionAt(date, minutes - graceMinutes - 1) === 'regular';
}
function symbolOf(raw) {
  const value = typeof raw === 'string' ? raw.trim().toUpperCase().replace('.', '-') : '';
  return /^[A-Z][A-Z0-9]{0,5}(?:-[A-Z])?$/.test(value) ? value : '';
}
function validRule(r) {
  return r?.consent === true && !!r.symbol && symbolOf(r.symbol) === r.symbol &&
    ['above','below'].includes(r.direction) && Number.isFinite(r.threshold) && r.threshold > 0 && r.threshold <= 1e8 &&
    Number.isFinite(r.move) && r.move >= 0 && r.move <= 10000 &&
    typeof r.email === 'boolean' && typeof r.push === 'boolean';
}
function stored(doc) {
  const rules = doc.data()?.rules;
  return Array.isArray(rules) ? rules.slice(0, RULE_LIMIT).filter(r => validRule(r) && Number.isSafeInteger(r.createdAt) &&
    r.createdAt > 0 && typeof r.id === 'string' && /^[0-9a-f-]{36}$/.test(r.id)) : [];
}
function settings(user, prefs = {}) {
  return {
    enabled: prefs.marketResearch !== false && prefs.inAppEnabled !== false && prefs.marketAlerts !== false,
    emailReady: !!user.email && user.emailVerified === true && prefs.emailEnabled === true,
    pushReady: prefs.pushEnabled === true
  };
}
function timestamp(raw) {
  if (typeof raw !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(raw)) return NaN;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) && new Date(ms).toISOString() === (raw.length === 20 ? raw.slice(0, -1) + '.000Z' : raw) ? ms : NaN;
}
function quoteFor(body, symbol, now) {
  if (body?.source !== SOURCE || body.stale || body.saved || body.errors?.[symbol]) return null;
  const q = body.quotes?.[symbol];
  if (!q || q.stale || q.saved || symbolOf(q.symbol) !== symbol || q.currency !== 'USD' ||
      !['EQUITY','ETF'].includes(q.type) || q.timezone !== TZ ||
      !Number.isFinite(q.price) || q.price <= 0 || !Number.isFinite(q.previousClose) || q.previousClose <= 0 ||
      !Number.isFinite(q.changePercent)) return null;
  const asOf = timestamp(q.asOf), fetched = timestamp(body.fetchedAt);
  if (!session(asOf) || !(asOf <= fetched && fetched <= now && now - asOf <= MAX_AGE)) return null;
  const change = Math.round((q.price / q.previousClose - 1) * 1e8) / 1e6;
  if (!Number.isFinite(change) || Math.abs(change - q.changePercent) > 0.000001) return null;
  return {price:q.price, change, asOf};
}
function matches(rule, quote, now) {
  return !!quote && quote.asOf >= rule.createdAt && quote.asOf <= now && now - quote.asOf <= MAX_AGE &&
    (rule.direction === 'above' ? quote.price >= rule.threshold : quote.price <= rule.threshold) &&
    Math.abs(quote.change) >= rule.move;
}
function notification(uid, rule, quote, prefs) {
  const link = '/company?symbol=' + rule.symbol;
  const asOf = new Date(quote.asOf).toISOString();
  return {
    userId: uid, category: 'market_research', kind: 'notebook', title: rule.symbol + ' met both notebook conditions',
    message: 'USD ' + quote.price + ' (' + (quote.change > 0 ? '+' : '') + quote.change + '% vs prior close). ' +
      'At or ' + rule.direction + ' USD ' + rule.threshold + ' with an absolute move of at least ' + rule.move + '%. ' +
      SOURCE + ' as of ' + asOf + '. This one-time alert is complete.',
    source: SOURCE, sourceUrl: link, link, asOf,
    deliveryChannels: ['email','push'].filter(c => rule[c] && prefs[c + 'Ready']),
    read: false, archived: false
  };
}

module.exports = function notebookAlerts({admin, fail, clock = Date.now, fetcher = fetch}) {
  const db = () => admin.firestore();
  const accounts = () => db().collection('fynxNotebookAlerts');
  const prefsRef = uid => db().doc('users/' + uid + '/account/notificationPreferences');
  function replace(tx, ref, rules) {
    if (rules.length) tx.set(ref, {rules});
    else tx.delete(ref);
  }
  async function handle(data, uid, user) {
    if (data.expectedUid !== uid || !uid || uid.includes('/')) fail('permission-denied', 'Your account changed. Reload before managing alerts.');
    const symbol = symbolOf(data.symbol), {action, direction, threshold, move, consent, email, push} = data;
    const request = {symbol, direction, threshold, move, consent, email, push};
    if (action === 'notebookSet' && !validRule(request)) fail('invalid-argument', 'Confirm a valid price, day move and delivery choice.');
    if (action === 'notebookDelete' && !symbol) fail('invalid-argument', 'Choose the saved symbol.');
    const ref = accounts().doc(uid);
    return db().runTransaction(async tx => {
      const [account, preferences] = await Promise.all([tx.get(ref), tx.get(prefsRef(uid))]);
      let rules = stored(account);
      const prefs = settings(user, preferences.data());
      const prior = rules.find(r => r.symbol === symbol);
      if (action === 'notebookSet') {
        if (!prefs.enabled || (email && !prefs.emailReady) || (push && !prefs.pushReady))
          fail('failed-precondition', 'Review notification preferences and email verification before enabling this alert.');
        if (!prior && rules.length >= RULE_LIMIT) fail('resource-exhausted', 'Remove an alert before adding another.');
        // Retrying an identical save must preserve its original activation and deduplication ID.
        if (!prior || Object.keys(request).some(k => prior[k] !== request[k])) {
          rules = rules.filter(r => r !== prior).concat({...request, id: randomUUID(), createdAt: clock()});
          replace(tx, ref, rules);
        }
      } else if (action === 'notebookDelete' && prior) {
        rules = rules.filter(r => r !== prior);
        replace(tx, ref, rules);
      }
      return {...prefs, rules: rules.map(({symbol, direction, threshold, move, email, push, createdAt}) =>
        ({symbol, direction, threshold, move, email, push, createdAt}))};
    });
  }
  async function consume(uid, candidates, quotes) {
    const user = await admin.auth().getUser(uid);
    if (user.disabled) return 0;
    const ref = accounts().doc(uid);
    return db().runTransaction(async tx => {
      // Revocation, edits or another worker consuming a rule invalidate this transaction.
      const [account, preferences] = await Promise.all([tx.get(ref), tx.get(prefsRef(uid))]);
      const prefs = settings(user, preferences.data());
      if (!prefs.enabled) return 0;
      const current = stored(account), now = clock();
      const fired = current.filter(r => candidates.has(r.id) && matches(r, quotes.get(r.symbol), now));
      if (!fired.length) return 0;
      for (const r of fired) {
        const notice = notification(uid, r, quotes.get(r.symbol), prefs);
        tx.create(db().doc('users/' + uid + '/notifications/notebook-' + r.id),
          {...notice, timestamp: admin.firestore.FieldValue.serverTimestamp()});
      }
      replace(tx, ref, current.filter(r => !fired.includes(r)));
      return fired.length;
    });
  }
  async function deliver() {
    const out = {accounts: 0, symbols: 0, unavailable: 0, notified: 0, failed: 0};
    if (!session(clock(), 30)) return out;
    // Rotate across bounded pages, including after provider failures, so a bad feed cannot block later accounts.
    const cursor = db().doc('fynxResearchAlerts/notebookCursor');
    const after = (await cursor.get()).data()?.after;
    const query = accounts().orderBy(admin.firestore.FieldPath.documentId()).limit(ACCOUNT_LIMIT);
    let page = await (after ? query.startAfter(after) : query).get();
    if (after && !page.docs.length) page = await query.get();
    out.accounts = page.docs.length;
    const users = page.docs.map(doc => ({uid: doc.id, rules: stored(doc)}));
    const symbols = [...new Set(users.flatMap(u => u.rules.map(r => r.symbol)))].sort();
    out.symbols = symbols.length;
    const quotes = new Map();
    for (let i = 0; i < symbols.length; i += BATCH) {
      const batch = symbols.slice(i, i + BATCH);
      try {
        const res = await fetcher(PROXY + batch.join(','), {headers: {Accept:'application/json'}, redirect:'error', signal:AbortSignal.timeout(12000)});
        if (!res.ok) continue;
        const body = await res.json();
        for (const symbol of batch) {
          const quote = quoteFor(body, symbol, clock());
          if (quote) quotes.set(symbol, quote);
        }
      } catch { /* A failed batch leaves its rules armed for another pass. */ }
    }
    out.unavailable = symbols.length - quotes.size;
    for (const {uid, rules} of users) {
      const candidates = new Set(rules.filter(r => matches(r, quotes.get(r.symbol), clock())).map(r => r.id));
      if (!candidates.size) continue;
      try { out.notified += await consume(uid, candidates, quotes); }
      catch { out.failed++; } // Keep other accounts independent and avoid logging personal information.
    }
    if (after || out.accounts === ACCOUNT_LIMIT) await cursor.set({after: out.accounts === ACCOUNT_LIMIT ? page.docs.at(-1).id : null});
    return out;
  }
  return {handle, deliver, forget: uid => accounts().doc(uid).delete()};
};
