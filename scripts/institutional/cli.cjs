#!/usr/bin/env node
'use strict';
/* FYNX Institutional Research publisher.
 *   due       [--horizon min]                         which reports should be written now (JSON)
 *   run       --data DIR --out DIR [--mode auto|review] [--only a,b] [--force] [--wait min]
 *             writes due reports into research/, renders the pages and writes the live files into --out
 *   render    renders every page again from the saved records
 *   correct   --id product/date --note "..." [--data DIR]   adds a dated correction; with --data the report is rebuilt as a new edition
 *   seal      --from personal.json --to personal.sealed.json   encrypts the members' data file
 *   withdraw  --id product/date --note "..."
 * Every command accepts --now ISO for tests. Exit code 3 means at least one due report failed its checks. */
const fs = require('node:fs'), path = require('node:path');
const C = require('./calendar.cjs'), F = require('./facts.cjs'), S = require('./signals.cjs'), Live = require('./live.cjs'), Pages = require('./pages.cjs'), Personal = require('../../assets/js/institutional/personal-core.js');
const {compose} = require('./compose.cjs'), {verify} = require('./verify.cjs');
const PRODUCTS = require('../../content/institutional/products.cjs');
const args = argv => { const o = {_: []}; for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (!a.startsWith('--')) o._.push(a); else if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) o[a.slice(2)] = true; else o[a.slice(2)] = argv[++i]; } return o; };
const read = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const save = (f, v, pretty = 0) => { fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f + '.tmp', typeof v === 'string' ? v : JSON.stringify(v, null, pretty) + '\n'); fs.renameSync(f + '.tmp', f); };
const ID = /^(?:morning-note|midday-brief|closing-note|weekly-outlook|monthly-strategy|special-reports)\/\d{4}-\d\d-\d\d(?:-[a-z]+)?$/;

function store(root) {
  const dir = path.join(root, 'research'), records = path.join(dir, 'data/reports'), file = id => { if (!ID.test(id)) throw Error('Not a report id: ' + id); return path.join(records, id + '.json'); };
  const get = id => read(file(id)), list = () => !fs.existsSync(records) ? [] : fs.readdirSync(records).sort().flatMap(p => fs.readdirSync(path.join(records, p)).filter(f => /^\d{4}-\d\d-\d\d(?:-[a-z]+)?\.json$/.test(f)).map(f => read(path.join(records, p, f)))).filter(Boolean).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || b.id.localeCompare(a.id));
  return {dir, get, has: id => fs.existsSync(file(id)), put: r => save(file(r.id), r), keep: r => save(path.join(dir, 'data/versions', `${r.id}.v${r.edition}.json`), r), list, last: (product, before) => list().find(r => r.product === product && r.status === 'published' && (!before || r.date < before)) || null};
}
const SECTOR_NAMES = S.SECTORS.map(x => x[1]);
/* What lists, search and recommendations need: no paid text. */
function entry(r) {
  const words = JSON.stringify(r.sections.map(s => [s.title, s.blocks.map(b => b.text || b.items?.map(i => i.title || i.name))])), symbols = [...new Set(r.sections.filter(s => ['movers', 'stakes', 'reactions', 'ownership', 'volume'].includes(s.id)).flatMap(s => s.blocks.filter(b => b.k === 'table').flatMap(b => b.rows.flatMap(x => x.map(c => c.x).filter(v => /^[A-Z][A-Z-]{0,5}$/.test(v))))))].slice(0, 40);
  const lead = r.sections.find(s => s.id === 'sectors')?.blocks.find(b => b.k === 'heat')?.cells || [], ends = [lead[0], lead[1], lead.at(-1)].filter(Boolean).map(c => c.name);
  return {id: r.id, product: r.product, date: r.date, status: r.status, headline: r.headline, points: r.summary.slice(0, 3).map(x => x.text), summary: r.summary.slice(0, 2).map(x => x.text).join(' '), publishedAt: r.publishedAt, updatedAt: r.updatedAt, session: r.session, edition: r.edition, late: !!r.late, open: !!r.open, corrections: r.corrections.length, symbols, sectors: SECTOR_NAMES.filter(n => ends.includes(n)), topics: [...new Set(r.sections.map(s => s.title))], events: [...words.matchAll(/Federal Reserve|Bank of Japan|inflation|oil|Bitcoin|earnings/gi)].map(m => m[0].toLowerCase()).filter((v, i, a) => a.indexOf(v) === i)};
}

function build(product, date, facts, signals, st, {now, due = null, late = false, trigger = null, id = null, open = false, backfilled = false}) {
  const previous = st.last(product, date), morning = product === 'midday-brief' ? st.get(`morning-note/${date}`) : null;
  const draft = compose({product, date, facts, signals, previous: product === 'special-reports' ? st.last('closing-note') : previous, morning, trigger, now});
  const check = verify(draft, {product, date, facts, now, previous: product === 'special-reports' ? null : previous});
  if (!check.ok) return {error: check.errors.slice(0, 12).join(' | '), check};
  const at = new Date(now).toISOString();
  return {check, record: {v: 1, id: id || `${product}/${date}`, product, name: PRODUCTS[product].name, date, status: 'published', edition: 1, headline: draft.headline.text, headlineRefs: draft.headline.refs, summary: draft.summary, sections: draft.sections, metrics: draft.metrics, risks: draft.risks, session: draft.session, gaps: draft.gaps, scheduledFor: due ? new Date(due).toISOString() : null, publishedAt: at, updatedAt: at, late: late && !backfilled, ...(open ? {open: true} : {}), ...(backfilled ? {backfilled: true} : {}), ...(trigger ? {trigger: {kind: trigger.kind, why: trigger.why, symbol: trigger.symbol || null}} : {}), checks: {numbers: check.checked, cross: check.cross.length}, corrections: [], versions: [{n: 1, at, reason: ''}]}};
}

/* After publication: a report's S&P 500 close and 10-year yield are compared with the source's later history. */
function revisions(st, facts, now) {
  const out = []; for (const r of st.list().filter(x => x.product === 'closing-note' && x.status === 'published' && now - Date.parse(x.publishedAt) < 6 * 864e5)) {
    if (facts.session <= r.session) continue;
    for (const [sym, limit, unit] of [['^GSPC', .0005, ''], ['^TNX', null, '%']]) {
      const was = r.metrics[sym], now2 = facts.quotes[sym]?.history.find(h => h[0] === r.session)?.[1]; if (!was || !Number.isFinite(now2)) continue;
      const big = limit ? Math.abs(now2 / was.p - 1) > limit : Math.abs(now2 - was.p) >= .02; if (!big || r.corrections.some(c => c.key === sym)) continue;
      const name = sym === '^GSPC' ? 'S&P 500 close' : '10-year Treasury yield', text = v => v.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + unit;
      r.corrections.push({at: new Date(now).toISOString(), kind: 'revision', key: sym, note: `The source now lists the ${name} for ${C.shortDate(r.session)} as ${text(now2)}. This report was written with ${text(was.p)}.`}); r.updatedAt = new Date(now).toISOString(); st.put(r); out.push(r.id);
    }
  } return out;
}

/* A real, dated example for readers without a plan: the assets named in the product description. */
function sampleNote(data) { const n = Personal.build({prefs: {horizon: 'swing', region: 'us'}, watchlist: ['NVDA', 'AAPL', 'BTC-USD'], data}); return n.assets.length === 3 ? {session: data.session, names: 'NVIDIA, Apple and Bitcoin', sections: n.sections.filter(s => ['moves', 'exposure', 'trend', 'filings'].includes(s.id)).map(s => ({title: s.title, lines: s.lines.slice(0, 3)}))} : null; }

function render(root, {live = null, sample: note = null, config, now}) {
  const st = store(root), records = st.list(), index = records.map(entry), write = p => save(path.join(root, p.file), p.html);
  // A week can contain more than 14 daily notes. Keep the entire calendar for
  // product pages and exclude editions already published during their lead time.
  const schedule = C.upcoming(config, now, Infinity).filter(x => !st.has(`${x.product}/${x.date}`));
  const shown = live || read(path.join(root, 'research/data/live.json')); if (live) save(path.join(root, 'research/data/live.json'), live);
  const example = note || read(path.join(root, 'research/data/example-note.json')); if (note) save(path.join(root, 'research/data/example-note.json'), note);
  save(path.join(root, 'research/data/index.json'), {version: 1, updatedAt: records[0]?.updatedAt || null, reports: index});
  const sample = index.find(r => r.open && r.status === 'published');
  for (const r of records) { const same = records.filter(x => x.product === r.product && x.status === 'published'), i = same.findIndex(x => x.id === r.id); write(Pages.report(r, {newer: i > 0 ? same[i - 1] : null, older: i >= 0 ? same[i + 1] : null, others: {sample: sample && sample.id !== r.id ? sample : null}})); }
  for (const p of Object.keys(PRODUCTS)) write(Pages.product(p, index, schedule));
  write(Pages.archive(index)); write(Pages.methodology(config)); write(Pages.myNote(example)); if (shown) write(Pages.hub(index, shown, schedule, config));
  save(path.join(root, 'research/feed.xml'), Pages.feed(index));
  return {reports: records.length};
}

/* FYNX's own running record: volumes, forecasts and earnings dates saved before the event, plus what has been handled. */
function remember(old, facts, signals, extra) {
  const m = {version: 1, volumes: [], releases: [], earnings: [], runs: [], ...(old || {})}, v = signals.liquidity?.volumes;
  if (v && !m.volumes.some(d => d.day === facts.session) && extra.closed) m.volumes = [...m.volumes, {day: facts.session, v}].slice(-25);
  const titles = /^(?:Core )?CPI [my]\/[my]$|^Unemployment Rate$|^Non-Farm Employment Change$|^JOLTS Job Openings$/i;
  for (const e of facts.calendar) if (e.currency === 'USD' && titles.test(e.title) && e.forecast && !m.releases.some(x => x.id === e.id)) m.releases.push({id: e.id, time: new Date(e.t).toISOString(), title: e.title, currency: 'USD', forecast: e.forecast});
  m.releases = m.releases.slice(-120);
  for (const e of facts.earnings) { const i = m.earnings.findIndex(x => x.symbol === e.symbol && Math.abs(Date.parse(x.date) - Date.parse(e.date)) < 20 * 864e5); const row = {symbol: e.symbol, name: e.name, date: e.date, time: e.time}; if (i < 0) m.earnings.push(row); else if (m.earnings[i].date >= facts.session) m.earnings[i] = row; }
  m.earnings = m.earnings.filter(e => e.date >= C.addDays(facts.session, -75)).slice(-600);
  if (facts.fed?.effr?.targetTo !== null && facts.fed?.effr) m.fedRange = [facts.fed.effr.targetFrom, facts.fed.effr.targetTo];
  if (extra.fedDecision) m.fedDecision = extra.fedDecision;
  m.runs = [...m.runs, extra.run].slice(-60); return m;
}

function run(o, {root, config, now}) {
  if (!o.data || !o.out) throw Error('run needs --data and --out');
  const st = store(root), mode = o.mode || 'auto', only = o.only ? String(o.only).split(',') : null, done = [], failed = [], raw = F.load(o.data);
  const stories = read(path.join(root, 'intelligence/data/articles.json'))?.articles || [], started = Date.now();
  let due = C.dueNow(config, now, (p, d) => st.has(`${p}/${d}`), Number(o.horizon || 0) * 6e4);
  if (only) { const today = o.date || C.eastern(now).date; due = only.filter(p => p !== 'special-reports').map(p => due.find(d => d.product === p) || (o.force ? {product: p, date: today, due: null, late: false} : null)).filter(d => d && !st.has(`${d.product}/${d.date}`)); }
  due = due.filter(d => o.force || config.products[d.product].mode === mode);
  let facts, signals; try { facts = F.collect(raw, now, {config, stories}); signals = S.all(facts); }
  catch (error) { for (const d of due) failed.push({id: `${d.product}/${d.date}`, error: error.message}); const status = {version: 1, generatedAt: new Date(now).toISOString(), ok: false, error: error.message, failed, freshness: [], schedule: []}; save(path.join(o.out, 'status.json'), status); return {done, failed, revised: []}; }
  const attempt = (product, date, extra) => { try { const r = build(product, date, facts, signals, st, {now, ...extra}); if (r.error) failed.push({id: extra.id || `${product}/${date}`, error: r.error}); else { st.put(r.record); done.push({id: r.record.id, headline: r.record.headline, late: r.record.late, warnings: r.check.warnings}); return true; } } catch (error) { failed.push({id: extra.id || `${product}/${date}`, error: error.message}); } return false; };
  for (const d of due) attempt(d.product, d.date, {due: d.due, late: !!d.late, open: !!o.open, backfilled: !!o.backfilled});
  // Special reports: one for each rule and session, whatever number of runs see it.
  const memory = raw.memory || {}; let fedDecision = null; const special = config.products['special-reports'];
  if (special.enabled && !config.paused && special.mode === mode && (!only || only.includes('special-reports'))) for (const t of S.triggers(facts, memory)) { const date = t.kind === 'fed' ? facts.fed.effr.date : facts.session, id = `special-reports/${date}-${t.kind}`; if (st.has(id)) { if (t.kind === 'fed') fedDecision = t.decision; continue; } if (attempt('special-reports', date, {trigger: t, id}) && t.kind === 'fed') fedDecision = t.decision; }
  const revised = mode === 'auto' ? revisions(st, facts, now) : [], closed = now >= C.at(facts.session, C.isEarlyClose(facts.session) ? '13:20' : '16:20'), live = Live.dashboard(facts, signals, config, now);
  const missed = C.missed(config, now, (p, d) => st.has(`${p}/${d}`)).filter(x => x.date >= (config.startDate || '2026-12-27'));
  const record = {at: new Date(now).toISOString(), mode, done: done.map(d => d.id), failed, revised, seconds: Math.round((Date.now() - started) / 1000)};
  save(path.join(o.out, 'dashboard.json'), live); const mine = Live.personal(facts, signals, now); save(path.join(o.out, 'personal.json'), mine); save(path.join(o.out, 'memory.json'), remember(raw.memory, facts, signals, {run: record, closed, fedDecision}));
  const all = st.list();
  save(path.join(o.out, 'status.json'), {version: 1, generatedAt: new Date(now).toISOString(), ok: !failed.length, paused: config.paused, session: facts.session, failed, revised, missed: missed.map(m => ({product: m.product, date: m.date})), freshness: facts.freshness, missingFiles: facts.missing, gaps: facts.gaps, rejected: facts.rejected, products: Object.fromEntries(Object.entries(config.products).map(([k, p]) => [k, {enabled: p.enabled, mode: p.mode, time: p.time || null, last: all.find(r => r.product === k)?.id || null, published: all.filter(r => r.product === k && r.status === 'published').length}])), schedule: live.schedule, corrections: all.filter(r => r.corrections.length || r.edition > 1 || r.status === 'withdrawn').slice(0, 30).map(r => ({id: r.id, status: r.status, edition: r.edition, versions: r.versions, corrections: r.corrections})), runs: [...(raw.memory?.runs || []), record].slice(-40).reverse(), collecting: {volumeSessions: signals.liquidity?.sessionsSaved || 0, earningsSaved: (raw.memory?.earnings || []).length}});
  if (done.length || revised.length || o.render || !fs.existsSync(path.join(root, 'research.html'))) render(root, {live, sample: sampleNote(mine), config, now});
  return {done, failed, revised};
}

function change(o, {root, config, now}, kind) {
  const st = store(root), id = String(o.id || ''), r = ID.test(id) ? st.get(id) : null; if (!r) throw Error('No such report: ' + id);
  const note = String(o.note || '').replace(/\s+/g, ' ').trim(); if (note.length < 15 || note.length > 600) throw Error('Write a note of 15 to 600 characters that says what was wrong.');
  const at = new Date(now).toISOString(); st.keep(r); let next = {...r, corrections: [...r.corrections]};
  if (kind === 'withdraw') next = {...next, status: 'withdrawn', withdrawnNote: note};
  else if (o.data) { const facts = F.collect(F.load(o.data), now, {config, stories: []}); if (facts.session !== r.session) throw Error(`The data is for ${facts.session}, but this report covers ${r.session}. Add a note without --data.`); const again = build(r.product, r.date, facts, S.all(facts), st, {now, id: r.id, trigger: r.trigger || null, open: r.open}); if (again.error) throw Error(again.error); next = {...again.record, publishedAt: r.publishedAt, scheduledFor: r.scheduledFor, late: r.late, ...(r.backfilled ? {backfilled: true} : {}), corrections: next.corrections, versions: r.versions}; }
  next.edition = r.edition + 1; next.updatedAt = at; next.corrections.push({at, kind: 'correction', note}); next.versions = [...r.versions, {n: next.edition, at, reason: note}]; st.put(next); render(root, {config, now}); return {id, edition: next.edition, status: next.status};
}

async function main() {
  const [command, ...rest] = process.argv.slice(2), o = args(rest), root = path.resolve(o.root || path.join(__dirname, '../..')), config = read(path.join(root, 'content/institutional/config.json')), clock = () => o.now ? Date.parse(o.now) : Date.now();
  if (!config) throw Error('content/institutional/config.json is missing or not valid JSON');
  if (command === 'due') { const st = store(root), list = C.dueNow(config, clock(), (p, d) => st.has(`${p}/${d}`), Number(o.horizon || 0) * 6e4); console.log(JSON.stringify({due: list.map(d => ({...d, mode: config.products[d.product].mode})), next: C.upcoming(config, clock(), 3)})); return; }
  if (command === 'run') { const r = run(o, {root, config, now: clock()}); console.log(JSON.stringify(r, null, 1)); if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `published=${r.done.map(d => d.id).join(' ')}\nrevised=${r.revised.join(' ')}\nfailed=${r.failed.map(f => f.id).join(' ')}\n`); if (r.failed.length) process.exitCode = 3; return; }
  // Members' data is encrypted with the site's public key before it leaves the workflow. Only the membership service can open it.
  if (command === 'seal') { save(String(o.to), require('../protect-membership.cjs').seal('reading', fs.readFileSync(String(o.from), 'utf8'))); fs.rmSync(String(o.from)); console.log('Sealed ' + o.to); return; }
  if (command === 'render') { console.log(JSON.stringify(render(root, {config, now: clock()}))); return; }
  if (command === 'correct' || command === 'withdraw') { console.log(JSON.stringify(change(o, {root, config, now: clock()}, command))); return; }
  throw Error('Commands: due, run, render, correct, withdraw, seal');
}
if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = {run, render, change, store, entry, build, remember, revisions, args};
