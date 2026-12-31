'use strict';

// Offline approvals for static publishing. No browser or account can grant a role.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const staff = require('../../config/wiki-reviewers.json');
const checks = {
  verify:   ['editor',    ['draft'],               'verified'],
  approve:  ['reviewer',  ['verified'],            'approved'],
  reject:   ['reviewer',  ['verified','approved'], 'rejected'],
  publish:  ['publisher', ['approved'],            'published'],
  withdraw: ['publisher', ['published'],           'withdrawn']
};

const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const bytes = decision => Buffer.from('FYNX Wiki decision v1\n' + JSON.stringify(decision));
function requireValid(condition, reason) {
  if (!condition) throw Error('Wiki review: ' + reason);
}

function logPath(id) {
  requireValid(typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/.test(id), 'invalid article id');
  return path.join(__dirname, '../../content/wiki-reviews', id + '.jsonl');
}

function readLog(id) {
  const file = logPath(id);
  if (!fs.existsSync(file)) return [];
  const text = fs.readFileSync(file, 'utf8');
  requireValid(text.endsWith('\n'), 'incomplete decision log');
  return text.trimEnd().split('\n').map(line => JSON.parse(line));
}

function signingKeys(people) {
  const used = new Set();
  const keys = new Map();
  for (const [id, {name, role, publicKey}] of Object.entries(people)) {
    requireValid(/^[a-z0-9-]+$/.test(id) && typeof name === 'string' && name.trim(), 'missing signer identity');
    requireValid(['editor','reviewer','publisher'].includes(role), 'invalid role');
    requireValid(typeof publicKey === 'string' && /^-----BEGIN PUBLIC KEY-----[a-zA-Z0-9+/=\s]+-----END PUBLIC KEY-----\s*$/.test(publicKey), 'expected public PEM');
    requireValid(!used.has(name.trim().toLowerCase()), 'one role per signer');
    used.add(name.trim().toLowerCase());
    const key = crypto.createPublicKey(publicKey);
    const encoded = key.export({type:'spki',format:'der'}).toString('base64');
    requireValid(key.asymmetricKeyType === 'ed25519' && !used.has(encoded), 'expected distinct Ed25519 keys');
    used.add(encoded);
    keys.set(id, key);
  }
  return keys;
}

// An event commits to its predecessor, the concept ID, revision and entire parsed
// JSON record. Keep the log append-only and protect it alongside the trust file.
function assess(article, log, people, now = Date.now()) {
  const keys = signingKeys(people);
  const history = [];
  const digest = hash(article);
  let state = {status:'draft'}, previous = null;
  for (const event of log) {
    const {signature, ...decision} = event;
    const {id, revision, at, action, by, reason, days} = decision;
    requireValid(id === article.id && Number.isSafeInteger(revision) && revision > 0, 'wrong concept or revision');
    requireValid(decision.previous === (previous ? hash(previous) : null), 'broken history');
    requireValid(Date.parse(at) <= now && new Date(at).toISOString() === at && (!previous || at >= previous.at), 'invalid date');
    requireValid(typeof reason === 'string' && reason.trim() && reason.length <= 240 && !/[\x00-\x1f]/.test(reason), 'short public reason required');
    requireValid(typeof action === 'string' && Object.hasOwn(checks, action) && keys.has(by), 'untrusted action or identity');
    const [role, allowed, status] = checks[action];
    requireValid(people[by].role === role && crypto.verify(null, bytes(decision), keys.get(by), Buffer.from(signature, 'base64')), 'wrong role or invalid signature');
    if (!previous || previous.revision !== revision) {
      requireValid(!previous || revision > previous.revision, 'revision must increase');
      state = {status:'draft'};
    } else {
      requireValid(previous.digest === decision.digest, 'content changed within a revision');
    }
    requireValid(allowed.includes(state.status), 'cannot ' + action + ' from ' + state.status);
    if (decision.digest === digest) {
      requireValid(revision === article.revision && Date.parse(article.updatedAt) <= Date.parse(at)
        && article.sourceCheckedAt <= at.slice(0,10), 'decision predates article or source check');
      if (action === 'approve') {
        requireValid(people[by].name.trim().toLowerCase() !== article.author.trim().toLowerCase(), 'author cannot approve');
      }
    }
    if (action === 'verify') state.verifiedAt = at;
    if (action === 'approve') Object.assign(state, {reviewer:people[by].name, approvedAt:at});
    if (action === 'publish') {
      requireValid(Number.isInteger(days) && days >= 1 && days <= 365, 'review interval must be 1 to 365 days');
      history.push({revision, at, reason});
      state.publishedAt = history[0].at;
      state.nextReviewAt = new Date(Date.parse(at) + days * 86400000).toISOString();
    }
    state.status = status;
    previous = event;
  }
  if (previous && previous.digest !== digest) {
    requireValid(article.revision > previous.revision, 'changed article needs a new revision');
    state = {status:'draft'};
  }
  return {...state, history};
}

function review(article) {
  return assess(article, readLog(article.id), staff);
}

// Git supplies the diff against a trusted base. A valid signature alone cannot
// detect removal of the tail of a decision log (e.g. hiding a withdrawal).
function auditRelease(numstat, logs, articles) {
  for (const line of numstat.split('\0').filter(Boolean)) {
    requireValid(line.split('\t')[1] === '0', 'decision history must be append-only');
  }
  for (const [id, log] of logs) {
    const article = articles.get(id);
    requireValid(article, 'missing record for ' + id);
    const last = log.findLast(event => ['publish','withdraw'].includes(event.action));
    if (last?.action === 'publish') {
      requireValid(article.status === 'published', 'approve and publish replacement or withdraw ' + id);
    }
  }
}

function signDecision(article, log, {action, by, reason, days = 90}, privateKey) {
  const decision = {
    id:article.id, revision:article.revision, digest:hash(article), previous:log.length ? hash(log.at(-1)) : null,
    at:new Date().toISOString(), action, by, reason, ...(action === 'publish' && {days})
  };
  return {...decision, signature:crypto.sign(null, bytes(decision), privateKey).toString('base64')};
}

function record(article, options, privateKey) {
  const log = readLog(article.id);
  const event = signDecision(article, log, options, privateKey);
  const next = assess(article, [...log, event], staff);
  const file = logPath(article.id);
  fs.mkdirSync(path.dirname(file), {recursive:true});
  fs.appendFileSync(file, JSON.stringify(event) + '\n');
  return next;
}

module.exports = {review, record, assess, signDecision, auditRelease, readLog};
