'use strict';
// A stand-in for Stripe, used only by the journey test. It keeps customers, checkouts, subscriptions, invoices and a
// ledger of charges, repeats answers for a repeated idempotency key, and signs webhooks with the real Stripe library.
const http = require('node:http'), {randomBytes} = require('node:crypto');
const DAY = 86400, id = p => p + '_' + randomBytes(8).toString('hex'), copy = x => JSON.parse(JSON.stringify(x));
function parse(text) { const out = {}; for (const [k, v] of new URLSearchParams(text)) { const keys = k.replace(/\]/g, '').split('['); let at = out; keys.forEach((key, i) => { if (i === keys.length - 1) at[key] = v; else at = at[key] ||= {}; }); } return out; }
function create({Stripe, prices, secret, onEvent}) {
  const db = {customers: new Map(), sessions: new Map(), subs: new Map(), invoices: new Map(), methods: new Map(), events: []}, ledger = [], replies = new Map(), calls = []; let shift = 0;
  const now = () => Math.floor(Date.now() / 1000) + shift, list = a => ({object: 'list', data: copy(a), has_more: false}), price = pid => { const p = prices.find(x => x.price === pid); return p && {id: pid, object: 'price', active: true, livemode: true, currency: 'usd', type: 'recurring', unit_amount: p.cents, recurring: {interval: p.interval, interval_count: 1, usage_type: 'licensed'}}; };
  const invoice = (sub, amount, ok) => { const inv = {id: id('in'), object: 'invoice', livemode: true, customer: sub.customer, status: ok ? 'paid' : 'open', amount_paid: ok ? amount : 0, amount_due: amount, attempt_count: 1}; db.invoices.set(inv.id, inv); sub.latest_invoice = inv.id; if (ok && amount) ledger.push({customer: sub.customer, cents: amount, at: now()}); return inv; };
  const view = (sub, expand) => { const x = copy(sub); if (expand) x.latest_invoice = copy(db.invoices.get(sub.latest_invoice) || null); return x; };
  const length = interval => ({week: 7, month: 30, year: 365})[interval] * DAY;
  async function emit(type, object) { const event = {id: id('evt'), object: 'event', type, livemode: true, created: now(), data: {object: copy(object)}}, payload = JSON.stringify(event); db.events.push(event); return onEvent(payload, Stripe.webhooks.generateTestHeaderString({payload, secret})); }
  const routes = [
    ['POST', /^\/v1\/customers$/, (m, b) => { const c = {id: id('cus'), object: 'customer', livemode: true, email: b.email, metadata: b.metadata || {}}; db.customers.set(c.id, c); return c; }],
    ['GET', /^\/v1\/customers\/(\w+)$/, m => db.customers.get(m[1])], ['GET', /^\/v1\/prices\/(\w+)$/, m => price(m[1])],
    ['GET', /^\/v1\/subscriptions$/, (m, b, q) => list([...db.subs.values()].filter(s => s.customer === q.customer && (!q.status || q.status === 'all' || s.status === q.status)).map(s => view(s, JSON.stringify(q).includes('latest_invoice'))))],
    ['DELETE', /^\/v1\/subscriptions\/(\w+)$/, m => { const s = db.subs.get(m[1]); s.status = 'canceled'; s.ended_at = now(); return s; }],
    ['GET', /^\/v1\/payment_methods\/(\w+)$/, m => db.methods.get(m[1])],
    ['GET', /^\/v1\/checkout\/sessions$/, (m, b, q) => list([...db.sessions.values()].filter(s => s.customer === q.customer && s.status === q.status))],
    ['GET', /^\/v1\/checkout\/sessions\/(\w+)$/, m => { const s = db.sessions.get(m[1]); return s && {...s, subscription: s.subscription ? view(db.subs.get(s.subscription), true) : null}; }],
    ['POST', /^\/v1\/checkout\/sessions\/(\w+)\/expire$/, m => { const s = db.sessions.get(m[1]); s.status = 'expired'; return s; }],
    ['POST', /^\/v1\/checkout\/sessions$/, (m, b) => { const s = {id: id('cs'), object: 'checkout.session', livemode: true, status: 'open', mode: b.mode, customer: b.customer, client_reference_id: b.client_reference_id, metadata: b.metadata, success_url: b.success_url, cancel_url: b.cancel_url, subscription: null, order: {price: b.line_items[0].price, subscription: b.subscription_data}}; s.url = 'https://checkout.stripe.com/c/pay/' + s.id; db.sessions.set(s.id, s); return s; }],
    ['POST', /^\/v1\/billing_portal\/configurations$/, () => ({id: 'bpc_1', object: 'billing_portal.configuration'})], ['POST', /^\/v1\/billing_portal\/sessions$/, (m, b) => ({id: id('bps'), url: `https://billing.stripe.com/p/session/${b.customer}?back=${encodeURIComponent(b.return_url)}`})]];
  const server = http.createServer((req, res) => { let body = ''; req.on('data', d => { body += d; }); req.on('end', () => {
    const url = new URL(req.url, 'http://x'), key = req.headers['idempotency-key'], send = (status, value) => { res.writeHead(status, {'content-type': 'application/json'}); res.end(JSON.stringify(value)); }; calls.push(req.method + ' ' + url.pathname);
    if (key && replies.has(key)) { const r = replies.get(key); return r.body === body ? send(200, r.value) : send(400, {error: {type: 'idempotency_error', message: 'Keys for idempotent requests can only be used with the same parameters.'}}); }
    for (const [method, pattern, work] of routes) { const m = url.pathname.match(pattern); if (method !== req.method || !m) continue; const value = work(m, parse(body), parse(url.search)); if (!value) return send(404, {error: {type: 'invalid_request_error', message: 'No such object'}}); if (key) replies.set(key, {body, value: copy(value)}); return send(200, value); }
    send(404, {error: {type: 'invalid_request_error', message: 'Not in the stand-in: ' + req.method + ' ' + url.pathname}}); }); });
  const actions = {
    // What a customer sees on Stripe's page.
    summary(sid) { const s = db.sessions.get(sid), p = price(s.order.price); return {cents: p.unit_amount, interval: p.recurring.interval, trial: Number(s.order.subscription?.trial_period_days) || 0, status: s.status, email: db.customers.get(s.customer).email}; },
    async pay(sid, {card = 'card_a', declined = false} = {}) {
      const s = db.sessions.get(sid); if (s.status !== 'open') throw Error('This checkout is closed'); if (declined) return {declined: true}; const p = price(s.order.price), trial = Number(s.order.subscription?.trial_period_days) || 0, pm = {id: id('pm'), object: 'payment_method', card: {fingerprint: card}}; db.methods.set(pm.id, pm);
      const end = now() + (trial ? trial * DAY : length(p.recurring.interval)), sub = {id: id('sub'), object: 'subscription', livemode: true, customer: s.customer, status: trial ? 'trialing' : 'active', metadata: s.order.subscription.metadata, items: {object: 'list', has_more: false, data: [{id: id('si'), quantity: 1, price: p, current_period_end: end}]}, start_date: now(), created: now(), cancel_at_period_end: false, trial_end: trial ? end : null, default_payment_method: pm.id, pause_collection: null};
      invoice(sub, trial ? 0 : p.unit_amount, true); db.subs.set(sub.id, sub); s.status = 'complete'; s.subscription = sub.id; await emit('customer.subscription.created', sub); await emit('checkout.session.completed', {...s, subscription: sub.id}); await emit('invoice.paid', db.invoices.get(sub.latest_invoice)); return {url: s.success_url, sub: sub.id};
    },
    of(customer) { return [...db.subs.values()].filter(s => s.customer === customer).at(-1); },
    async cancelAtEnd(customer) { const s = actions.of(customer); s.cancel_at_period_end = true; await emit('customer.subscription.updated', s); },
    async periodEnds(customer, {fail = false} = {}) {
      const s = actions.of(customer), item = s.items.data[0], cents = item.price.unit_amount; if (s.cancel_at_period_end) { s.status = 'canceled'; s.ended_at = now(); return emit('customer.subscription.deleted', s); }
      item.current_period_end += length(item.price.recurring.interval); s.trial_end = null; invoice(s, cents, !fail); s.status = fail ? 'past_due' : 'active'; await emit('customer.subscription.updated', s); return emit(fail ? 'invoice.payment_failed' : 'invoice.paid', db.invoices.get(s.latest_invoice));
    },
    async fixCard(customer) { const s = actions.of(customer), inv = db.invoices.get(s.latest_invoice); inv.status = 'paid'; inv.amount_paid = inv.amount_due; ledger.push({customer, cents: inv.amount_due, at: now()}); s.status = 'active'; await emit('customer.subscription.updated', s); await emit('invoice.paid', inv); },
    replayLast() { const e = db.events.at(-1), payload = JSON.stringify(e); return onEvent(payload, Stripe.webhooks.generateTestHeaderString({payload, secret})); }};
  return {listen: () => new Promise(r => server.listen(0, '127.0.0.1', () => r(server.address().port))), close: () => server.close(), db, ledger, calls, actions, charged: customer => ledger.filter(x => x.customer === customer).map(x => x.cents)};
}
module.exports = {create};
