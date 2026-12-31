#!/usr/bin/env node
'use strict';
// Starts a feed's regular refresh job when its data branch has not been published for a while.
// Run by .github/workflows/feed-backstop.yml.
const MIN = 60000;
const FEEDS = [
  { branch: 'terminal-data', workflow: 'refresh-terminal-markets.yml', lateAfter: 20 * MIN },
  { branch: 'macro-data', workflow: 'refresh-macro-desk.yml', lateAfter: 20 * MIN },
  { branch: 'world-data', workflow: 'refresh-world-data.yml', lateAfter: 60 * MIN }
];
// A job that started recently may still be running, or may have failed. Either way, starting it
// again at once would not help, so a broken feed can never cause a loop.
const PAUSE = 15 * MIN;

async function restartLate({ api, now = Date.now(), branch = 'main', feeds = FEEDS, log = console.log }) {
  const started = [];
  for (const feed of feeds) {
    try {
      const published = Date.parse((await api(`commits/${feed.branch}`)).commit.committer.date), age = now - published;
      if (!Number.isFinite(age)) throw new Error('no publication time');
      const minutes = Math.round(age / MIN);
      if (age < feed.lateAfter) { log(`${feed.branch}: published ${minutes} min ago, on time.`); continue; }
      const { workflow_runs: runs } = await api(`actions/workflows/${feed.workflow}/runs?per_page=5`);
      if (runs.some(r => r.status !== 'completed' || now - Date.parse(r.created_at) < PAUSE)) { log(`${feed.branch}: ${minutes} min old, its job is running or ran just now.`); continue; }
      await api(`actions/workflows/${feed.workflow}/dispatches`, { ref: branch });
      started.push(feed.workflow);
      log(`${feed.branch}: ${minutes} min old, started ${feed.workflow}.`);
    } catch (e) { log(`::warning::${feed.branch}: ${e.message}`); }
  }
  return started;
}

function github(repo, token) {
  return async (route, body) => {
    const r = await fetch(`https://api.github.com/repos/${repo}/${route}`, {
      method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(15000), body: body && JSON.stringify(body),
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
    });
    if (!r.ok) throw new Error(`GitHub ${r.status} for ${route.split('?')[0]}`);
    return r.status === 204 ? null : r.json();
  };
}
if (require.main === module) restartLate({ api: github(process.env.GITHUB_REPOSITORY, process.env.GH_TOKEN), branch: process.env.BRANCH });
module.exports = { FEEDS, restartLate };
