import {DISPLAY_MS, params, QUOTE_PATH, readQuote, validParams} from '../../assets/js/finance/sol-usdc.mjs';

const URL_QUOTE = 'https://www.bitpont.com/api/v1/agent/swap/solana/quote';
const MINUTE = 60_000, DAY = MINUTE * 1440;
const IP_LIMIT = 30, SHARED_LIMIT = 300, DAILY_LIMIT = 10_000;
const QUOTE_HEADERS = {'Content-Type': 'application/json', Accept: 'application/json'};
const isJSON = message => /^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(message.headers.get('content-type') || '');

function reply(status, body, headers) {
  return Response.json(body, {status, headers: {
    'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin', ...headers
  }});
}

async function limitedJSON(message, limit) {
  if (Number(message.headers.get('content-length')) > limit || !message.body) throw Error('size');
  const reader = message.body.getReader();
  const decoder = new TextDecoder('utf-8', {fatal: true});
  let text = '', size = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) return JSON.parse(text + decoder.decode());
    if ((size += value.byteLength) > limit) {
      void reader.cancel();
      throw Error('size');
    }
    text += decoder.decode(value, {stream: true});
  }
}

// No forwarding of arbitrary paths, headers, session credentials or auxiliary fields.
export async function quoteRoute(request, env) {
  const url = new URL(request.url);
  if (env.SOL_USDC_PILOT !== 'enabled' || !env.SOL_USDC || url.origin !== 'https://fynxnews.com'
      || url.pathname !== QUOTE_PATH) return reply(404, {error: 'disabled'});
  if (request.method !== 'POST') return reply(405, {error: 'method'}, {Allow: 'POST'});
  const site = request.headers.get('sec-fetch-site');
  const ip = request.headers.get('cf-connecting-ip');
  if (!ip || request.headers.get('origin') !== url.origin || (site && site !== 'same-origin'))
    return reply(403, {error: 'origin'});
  if (!isJSON(request) || request.headers.has('content-encoding')) return reply(415, {error: 'json'});
  if (url.search) return reply(400, {error: 'parameters'});
  let data;
  try { data = await limitedJSON(request, 512); } catch { return reply(400, {error: 'parameters'}); }
  if (!validParams(data) || Object.keys(data).length !== 4) return reply(400, {error: 'parameters'});
  try {
    const relay = env.SOL_USDC.get(env.SOL_USDC.idFromName('sol-usdc'));
    return await relay.fetch('https://internal/quote', {
      method: 'POST', headers: {'X-Client-IP': ip}, body: data.amount
    });
  } catch {
    return reply(503, {error: 'unavailable'});
  }
}

function delay(value, now) {
  if (!value) return 0;
  const seconds = /^\d+$/.test(value) ? Number(value) : (Date.parse(value) - now) / 1000;
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 0;
}

function limited(seconds, status = 429) {
  return {status, body: {error: status === 429 ? 'rate' : 'unavailable'},
    headers: {'Retry-After': String(Math.max(1, Math.ceil(seconds)))}};
}

// One SQLite-backed Durable Object coordinates all edge locations. Only outbound
// timestamps and provider cooldown survive eviction. No quotes or client records do.
export class SolUsdcRelay {
  constructor(ctx) {
    this.kv = ctx.storage.kv;
    this.recent = [];
    this.pending = new Map();
  }

  async fetch(request) {
    const amount = await request.text();
    const ip = request.headers.get('X-Client-IP');
    const now = Date.now();
    this.recent = this.recent.filter(r => now - r.time < MINUTE);
    const client = this.recent.filter(r => r.ip === ip);
    const full = client.length >= IP_LIMIT ? client : this.recent.length >= SHARED_LIMIT ? this.recent : null;
    if (full) return reply(429, {error: 'rate'}, {'Retry-After': String(Math.ceil((full[0].time + MINUTE - now) / 1000))});
    this.recent.push({time: now, ip});

    // Bitpont marks these responses no-store. Share only the pending operation,
    // never a consumed Response, a completed price or a stale fallback.
    if (!this.pending.has(amount)) {
      this.pending.set(amount, this.quote(amount, now).finally(() => this.pending.delete(amount)));
    }
    const result = await this.pending.get(amount);
    return reply(result.status, result.body, result.headers);
  }

  async quote(amount, now) {
    // A single outbound address may serve the whole pilot. Limit that address to
    // 30/min as well. A circular log keeps the sliding 24h check constant-cost.
    const slot = this.kv.get('next') ?? 0;
    const pause = this.kv.get('backoff');
    if (pause?.until > now) return limited((pause.until - now) / 1000, pause.status);
    const until = Math.max(
      (this.kv.get('t' + slot) ?? 0) + DAY,
      (this.kv.get('t' + ((slot + DAILY_LIMIT - IP_LIMIT) % DAILY_LIMIT)) ?? 0) + MINUTE);
    if (until > now) return limited((until - now) / 1000);
    this.kv.put('t' + slot, now);
    this.kv.put('next', (slot + 1) % DAILY_LIMIT);
    const signal = AbortSignal.timeout(6500);
    try {
      const response = await fetch(URL_QUOTE, {
        method: 'POST', headers: QUOTE_HEADERS, body: JSON.stringify(params(amount)), redirect: 'manual', signal
      });
      const time = Date.now();
      const retry = delay(response.headers.get('retry-after'), time);
      const exhausted = response.headers.get('ratelimit-remaining') === '0';
      if (response.status === 429 || exhausted || retry) {
        const seconds = Math.max(retry, exhausted ? delay(response.headers.get('ratelimit-reset'), time) : 0) || 60;
        const status = response.ok || response.status === 429 ? 429 : 503;
        const until = time + seconds * 1000;
        if (!(this.kv.get('backoff')?.until >= until)) this.kv.put('backoff', {until, status});
        if (!response.ok) return limited(seconds, status);
      }
      if (!response.ok || !isJSON(response)) return {status: 502, body: {error: 'unavailable'}};
      const quote = readQuote(await limitedJSON(response, 16384), amount);
      if (!quote || quote.servedAt > time + 5000 || time - quote.servedAt >= DISPLAY_MS)
        return {status: 502, body: {error: 'unavailable'}};
      return {status: 200, body: quote};
    } catch {
      return signal.aborted ? {status: 504, body: {error: 'timeout'}} : {status: 502, body: {error: 'unavailable'}};
    }
  }
}
