#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {review, record, auditRelease, readLog} = require('../lib/wiki/editorial.cjs');
const {validate} = require('../lib/wiki/articles.cjs');

const dir = path.resolve(__dirname, '../content/wiki');
const [action, slug, by, keyPath, reason, days] = process.argv.slice(2);

function load(filename) {
  const article = JSON.parse(fs.readFileSync(path.join(dir, filename), 'utf8'));
  if (filename !== article.slug + '.json') throw Error('Wiki filename mismatch: ' + filename);
  validate(article);
  return article;
}

if (action === 'audit' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(slug || '')) {
  const diff = execFileSync('git', ['diff','--no-ext-diff','--no-renames','--numstat','-z',slug,'--','content/wiki-reviews/'],
    {cwd:path.resolve(__dirname,'..'),encoding:'utf8'});
  const logsDir = path.join(dir, '../wiki-reviews');
  const logs = new Map();
  for (const name of fs.existsSync(logsDir) ? fs.readdirSync(logsDir) : []) {
    if (!name.endsWith('.jsonl')) throw Error('Unexpected entry in decision logs');
    const id = name.slice(0,-6);
    logs.set(id, readLog(id));
  }
  const articles = new Map();
  for (const name of fs.readdirSync(dir).filter(name => name.endsWith('.json'))) {
    const article = load(name);
    if (articles.has(article.id)) throw Error('Duplicate concept id ' + article.id);
    articles.set(article.id, review(article));
  }
  auditRelease(diff, logs, articles);
  console.log('Checked %d articles and %d decision logs against %s', articles.size, logs.size, slug);
} else if (action === 'status' && !slug) {
  const rows = fs.readdirSync(dir).filter(name => name.endsWith('.json')).sort().map(filename => {
    const article = load(filename);
    const {status, nextReviewAt} = review(article);
    return {slug:article.slug, revision:article.revision, status,
      reviewDue:status === 'published' ? nextReviewAt.slice(0,10) : '',
      overdue:status === 'published' && Date.now() >= Date.parse(nextReviewAt)};
  });
  console.table(rows);
} else if (/^[a-z0-9-]+$/.test(slug || '') && action === 'status') {
  console.log(review(load(slug + '.json')));
} else if (/^[a-z0-9-]+$/.test(slug || '') && ['verify','approve','reject','publish','withdraw'].includes(action) && reason) {
  const article = load(slug + '.json');
  const key = fs.realpathSync(keyPath);
  if (key.startsWith(path.resolve(__dirname, '..') + path.sep)) throw Error('Keep private keys outside the repository');
  console.log(record(article, {action, by, reason, days:days ? Number(days) : undefined}, fs.readFileSync(key)));
} else {
  console.error('Usage: node scripts/wiki-editorial.cjs status [slug]\n' +
    '       node scripts/wiki-editorial.cjs audit <trusted-base-commit-sha>\n' +
    '       node scripts/wiki-editorial.cjs verify|approve|reject|publish|withdraw slug signer private-key-file "public reason" [review-days]');
  process.exitCode = 1;
}
