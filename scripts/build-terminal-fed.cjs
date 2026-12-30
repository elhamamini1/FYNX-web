#!/usr/bin/env node
/* Refresh the packaged DOTS fallback with node scripts/build-terminal-fed.cjs.
 * The macro publisher can also call refresh() with the prior projection snapshot.
 * This runs in the dependency-free macro job. Only parse the two official accessible
 * tables, rejecting changed layouts and incomplete releases before publication. */
'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const base = 'https://www.federalreserve.gov/monetarypolicy/';
const source = date => base + 'fomcprojtabl' + date.replaceAll('-', '') + '.htm';
const check = (ok, label) => { if (!ok) throw new Error('Invalid Fed projections: ' + label); };
function table(html, id) {
  const match = html.match(new RegExp('<table\\b[^>]*aria-labelledby="' + id + ' [^"]*"[^>]*>([\\s\\S]*?)</table>', 'i'));
  check(match, id);
  return [...match[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(r =>
    [...r[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(c => c[1]
      .replace(/<sup\b[\s\S]*?<\/sup>/gi, '').replace(/<[^>]+>/g, '').replace(/&nbsp;|&#160;/g, ' ')
      .replace(/&ndash;|&#8211;/g, '–').replace(/\s+/g, ' ').trim()));
}
function projection(html, date) {
  const [header, ...rows] = table(html, 'xt6');
  const years = header.slice(1), n = years.length;
  check(header[0].startsWith('Midpoint of target') && [4,5].includes(n) && years.at(-1) === 'Longer run' &&
    years.slice(0, -1).every((y,i) => Number(y) === Number(date.slice(0,4)) + i), 'horizons');
  const dots = rows.map(([rate, ...cells]) => {
    check(/^\d+\.\d+$/.test(rate) && cells.length === n && cells.every(v => /^\d{0,2}$/.test(v)), 'Figure 2');
    return [Number(rate), ...cells.map(Number)];
  }).filter(r => r.slice(1).some(Boolean));
  const [, labels, ...summary] = table(html, 'xt1');
  check(labels.length === 3*n && labels.every((v, i) => v === years[i % n]), 'Table 1');
  const metric = label => {
    const cells = summary.find(row => row[0].startsWith(label))?.slice(1);
    check(cells?.length === 3*n, label);
    const values = cells.slice(0, n).map((v,i) => {
      if (!v && label === 'Core PCE' && i === n - 1) return null;
      check(/^-?\d+\.\d+$/.test(v), label);
      return Number(v);
    });
    return values;
  };
  const funds = summary.find(r => r[0] === 'Federal funds rate')?.slice(1 + n);
  check(funds?.length === 2*n && funds.every(v => /^-?\d+\.\d+(?:–-?\d+\.\d+)?$/.test(v)), 'policy ranges');
  const medians = metric('Federal funds rate');
  for (let i = 0; i < n; ++i) {
    const levels = dots.flatMap(r => Array(r[i+1]).fill(r[0])).sort((a,b) => a-b);
    const middle = Math.floor(levels.length / 2), med = (levels[middle] + levels[Math.floor((levels.length-1)/2)])/2;
    // Figure 2 rounds individual views to 1/8 point. Table 1 rounds medians to 0.1.
    check(levels.length >= 10 && levels.length <= 19 && Math.abs(med - medians[i]) <= 0.113, 'dot count or median');
  }
  return {date, years, dots, medians, central: funds.slice(0,n), range: funds.slice(n),
    pce: metric('PCE inflation'), core: metric('Core PCE'), jobs: metric('Unemployment rate'), gdp: metric('Change in real GDP')};
}
async function read(url) {
  const r = await fetch(url, {signal: AbortSignal.timeout(12000)});
  if (!r.ok) throw new Error('Fed projections HTTP ' + r.status);
  const text = await r.text();
  check(text.length < 3e6, 'page size');
  return text;
}
async function refresh(previous, now = Date.now(), fetchText = read) {
  const today = new Date(now).toISOString().slice(0,10);
  if (previous?.checked === today && previous?.releases?.length) return previous;
  const calendar = await fetchText(base + 'fomccalendars.htm');
  const dates = [...new Set([...calendar.matchAll(/\/monetarypolicy\/fomcprojtabl(\d{4})(\d{2})(\d{2})\.htm"/g)]
    .map(([,y,m,d]) => [y,m,d].join('-')).filter(d => d <= today))].sort().reverse().slice(0,2);
  check(dates.length === 2 && !(previous?.releases?.[0]?.date > dates[0]), 'release calendar');
  const releases = [];
  for (const date of dates) {
    const saved = previous?.releases?.find(r => r.date === date);
    releases.push(saved || projection(await fetchText(source(date)), date));
  }
  return {checked: today, releases};
}
if (require.main === module) refresh().then(async snapshot => {
  await fs.writeFile(path.join(__dirname, '../assets/data/terminal-fed.json'), JSON.stringify(snapshot, null, 2) + '\n');
  console.log('Federal Reserve releases', snapshot.releases.map(r => r.date));
}).catch(e => { console.error(e.message); process.exitCode = 1; });
module.exports = {projection, refresh};
