'use strict';
// FYNX Data core: one place where every product asks for data.
//
//  get(key) ─▶ cache (fresh?) ─▶ single-flight ─▶ provider chain
//                                                   ├─ circuit breaker (skip a failing provider)
//                                                   ├─ daily spend budget (protect paid quotas)
//                                                   ├─ rate limiter (respect provider limits)
//                                                   └─ fetch with timeout
//              on total failure ─▶ last good value, labelled stale (bounded by staleTtl)
//
// No network or Firebase code lives here, so the logic is fully unit-tested.
// Storage is pluggable: memoryStore() for one instance, firestoreStore() (service.cjs) to share across instances.

class DataError extends Error {
  constructor(message, code = 'unavailable', details = {}) { super(message); this.name = 'DataError'; this.code = code; this.details = details; }
}

function memoryStore({ max = 2000 } = {}) {
  const map = new Map();
  return {
    async get(key) { const v = map.get(key); if (!v) return null; map.delete(key); map.set(key, v); return v; },
    async set(key, value) { map.delete(key); map.set(key, value); while (map.size > max) map.delete(map.keys().next().value); },
    size: () => map.size
  };
}

// Token bucket. Limits are per provider; `perSecond`, `perMinute` or `perDay` may be set.
function rateLimiter({ now = Date.now } = {}) {
  const buckets = new Map();
  const windows = [['perSecond', 1000], ['perMinute', 60000], ['perDay', 86400000]];
  return {
    take(id, limits = {}) {
      const t = now();
      const state = buckets.get(id) || {};
      for (const [name, span] of windows) {
        if (!limits[name]) continue;
        const w = state[name] && t - state[name].start < span ? state[name] : { start: t, count: 0 };
        if (w.count >= limits[name]) return { ok: false, retryInMs: span - (t - w.start), window: name };
        state[name] = w;
      }
      for (const [name] of windows) if (limits[name]) state[name].count += 1;
      buckets.set(id, state);
      return { ok: true };
    }
  };
}

function circuitBreaker({ now = Date.now, threshold = 3, cooldownMs = 60000 } = {}) {
  const state = new Map();
  return {
    allow(id) { const s = state.get(id); return !s || s.failures < threshold || now() - s.openedAt >= cooldownMs; },
    success(id) { state.delete(id); },
    failure(id) { const s = state.get(id) || { failures: 0, openedAt: 0 }; s.failures += 1; if (s.failures >= threshold) s.openedAt = now(); state.set(id, s); },
    status(id) { const s = state.get(id); if (!s || s.failures < threshold) return 'closed'; return now() - s.openedAt >= cooldownMs ? 'half-open' : 'open'; }
  };
}

// Daily upstream-call budget per provider. Stops paid quotas (and bills) from being exceeded.
function spendGuard({ now = Date.now, budgets = {} } = {}) {
  const used = new Map();
  const day = () => new Date(now()).toISOString().slice(0, 10);
  return {
    allow(id) { const b = budgets[id]; if (!b) return true; const u = used.get(id); return !u || u.day !== day() || u.count < b; },
    record(id) { const d = day(), u = used.get(id); used.set(id, u && u.day === d ? { day: d, count: u.count + 1 } : { day: d, count: 1 }); },
    usage(id) { const u = used.get(id); return { used: u && u.day === day() ? u.count : 0, budget: budgets[id] || null }; }
  };
}

function freshness(entry, { ttlMs, staleTtlMs }, t) {
  if (!entry) return 'missing';
  const age = t - entry.storedAt;
  if (age <= ttlMs) return 'fresh';
  if (age <= ttlMs + staleTtlMs) return 'stale';
  return 'expired';
}

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new DataError('Provider timed out.', 'timeout')), ms); })])
    .finally(() => clearTimeout(timer));
}

function createDataClient({ store = memoryStore(), now = Date.now, budgets = {}, limits = {}, breaker, limiter, guard, timeoutMs = 10000 } = {}) {
  breaker = breaker || circuitBreaker({ now });
  limiter = limiter || rateLimiter({ now });
  guard = guard || spendGuard({ now, budgets });
  const inflight = new Map();
  const stats = new Map();
  const stat = id => { if (!stats.has(id)) stats.set(id, { requests: 0, cacheHits: 0, deduplicated: 0, upstreamCalls: 0, failures: 0, staleServed: 0, lastSuccessAt: null, lastFailureAt: null, lastError: null }); return stats.get(id); };

  async function fetchChain(key, providers) {
    const errors = [];
    for (const p of providers) {
      const id = p.sourceId;
      if (!breaker.allow(id)) { errors.push({ source: id, code: 'circuit_open' }); continue; }
      if (!guard.allow(id)) { errors.push({ source: id, code: 'budget_exhausted' }); continue; }
      const slot = limiter.take(id, limits[id]);
      if (!slot.ok) { errors.push({ source: id, code: 'rate_limited', retryInMs: slot.retryInMs }); continue; }
      guard.record(id);
      const s = stat(id); s.upstreamCalls += 1;
      try {
        const value = await withTimeout(Promise.resolve().then(() => p.fetch()), p.timeoutMs || timeoutMs);
        if (p.validate && !p.validate(value)) throw new DataError('Provider returned invalid data.', 'invalid');
        breaker.success(id); s.lastSuccessAt = now();
        return { value, sourceId: id };
      } catch (e) {
        breaker.failure(id); s.failures += 1; s.lastFailureAt = now(); s.lastError = String(e && e.code || e && e.message || e).slice(0, 120);
        errors.push({ source: id, code: e && e.code || 'error' });
      }
    }
    throw new DataError('All providers failed.', 'unavailable', { errors });
  }

  async function get(key, { providers, ttlMs = 300000, staleTtlMs = 86400000, force = false } = {}) {
    if (!Array.isArray(providers) || !providers.length) throw new DataError('No providers configured.', 'misconfigured');
    const primary = providers[0].sourceId;
    stat(primary).requests += 1;
    const t = now();
    const cached = await store.get(key);
    const state = freshness(cached, { ttlMs, staleTtlMs }, t);
    if (!force && state === 'fresh') { stat(cached.sourceId).cacheHits += 1; return envelope(cached, 'fresh', true); }
    if (inflight.has(key)) { stat(primary).deduplicated += 1; return inflight.get(key); }
    const job = (async () => {
      try {
        const { value, sourceId } = await fetchChain(key, providers);
        const entry = { value, sourceId, storedAt: now() };
        await store.set(key, entry);
        return envelope(entry, 'fresh', false);
      } catch (e) {
        if (cached && state !== 'expired') { stat(cached.sourceId).staleServed += 1; return { ...envelope(cached, 'stale', true), error: e.details }; }
        throw e;
      }
    })().finally(() => inflight.delete(key));
    inflight.set(key, job);
    return job;
  }

  function envelope(entry, status, cached) {
    return { data: entry.value, source: entry.sourceId, retrievedAt: new Date(entry.storedAt).toISOString(), status, cached };
  }

  function report() {
    return [...stats.entries()].map(([source, s]) => ({ source, ...s, circuit: breaker.status(source), budget: guard.usage(source),
      savedCalls: s.cacheHits + s.deduplicated }));
  }

  return { get, report, breaker, limiter, guard };
}

module.exports = { DataError, memoryStore, rateLimiter, circuitBreaker, spendGuard, freshness, createDataClient };
