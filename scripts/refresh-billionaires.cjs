'use strict';
// One complete dated list per observation. The upstream "latest" list alias can be stale.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const api = 'https://raw.githubusercontent.com/komed3/rtb-api/main/api/';
const target = path.resolve(__dirname, '../assets/data/billionaires.json');
const day = 86400000;
const iso = date => new Date(date).toISOString();
const dateOf = time => iso(time).slice(0,10);
const regions = new Intl.DisplayNames('en', {type:'region',fallback:'none'});
// The source sometimes uses the first letters of the name instead of the ISO code.
const aliases = {sl:'SK', bu:'BG', st:'KN', gu:'GG', zi:'ZW', ta:'TZ', ba:'BB', ic:'IS'};
const safeText = s => typeof s === 'string' && s.length <= 160 && s.trim() && !/[<>\x00-\x1f]/.test(s);
const usd = millions => Math.round(millions * 1000) / 1e6;
function checkDate(date) {
  assert(/^\d{4}-\d{2}-\d{2}$/.test(date) && dateOf(date) === date, 'Invalid observation date');
}
function validate(data, date) {
  checkDate(date);
  const rows = data.list;
  assert.equal(data.date, date, 'Mismatched source date');
  assert(Array.isArray(rows) && rows.length >= 2500 && rows.length <= 20000 && rows.length === data.count, 'Incomplete source list');
  let sum = 0;
  const slugs = new Set();
  for (const [i,r] of rows.entries()) {
    assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.uri) && typeof r.uri === 'string' && r.uri.length <= 120 && !slugs.has(r.uri), 'Invalid or duplicate ID');
    slugs.add(r.uri);
    assert(safeText(r.name) && r.rank === i + 1, 'Invalid name or rank');
    assert(Number.isFinite(r.networth) && r.networth >= 0 && r.networth < 1e7 && (!i || r.networth <= rows[i-1].networth), 'Invalid wealth or order');
    assert(/^[a-z]{2}$/.test(r.citizenship) && [r.industry,r.source].every(a => Array.isArray(a) && a.every(safeText)), 'Invalid business details');
    sum += r.networth;
  }
  assert(Number.isFinite(data.total) && Math.abs(sum - data.total) < 1, 'Source total mismatch');
  const eligible = rows.filter(r => r.networth >= 1000);
  assert(eligible.length >= rows.length * 0.9, 'Unexpected number below threshold');
  return eligible;
}
function compose(snapshots, features, photos) {
  const [latest, ...earlier] = snapshots;
  const current = validate(latest, latest.date);
  const previous = earlier.find(s => Date.parse(latest.date) - Date.parse(s.date) === 7 * day);
  const byDate = earlier.map(s => ({date:s.date, rows:new Map(validate(s,s.date).map(r => [r.uri,r]))})).reverse();
  const prior = byDate.find(s => s.date === previous?.date);
  const people = current.map(r => {
    const slug = r.uri;
    const country = regions.of(Object.hasOwn(aliases,r.citizenship) ? aliases[r.citizenship] : r.citizenship.toUpperCase());
    const industry = r.industry.join(', ').replace(/\b\w/g, c => c.toUpperCase()) || 'Unclassified';
    const business = r.source.join(', ') || 'Undisclosed';
    const old = prior?.rows.get(slug);
    const netWorthB = usd(r.networth);
    const person = {slug, name:r.name, rank:r.rank, netWorthB, country:country || 'Unconfirmed', industry, business};
    if (['f','m'].includes(r.gender)) person.gender = r.gender;
    if (Number.isInteger(r.age) && r.age > 0 && r.age <= 120) person.age = r.age;
    if (old && old.name === r.name) {
      person.previousRank = old.rank;
      person.changeB = usd(r.networth - old.networth);
    }
    if (Object.hasOwn(features,slug)) {
      const {name, bio, analysis, sourceUrl, company} = features[slug];
      assert.equal(name, r.name, 'Profile identity changed for ' + slug);
      Object.assign(person,{company,bio,analysis,sourceUrl});
      if (Object.hasOwn(photos,slug)) person.photo = photos[slug];
    }
    person.history = byDate.flatMap(({date,rows}) => {
      const point = rows.get(slug);
      return point?.name === r.name ? [{date, netWorthB:usd(point.networth)}] : [];
    }).concat({date:latest.date,netWorthB});
    return person;
  });
  return {
    asOf:iso(latest.date), ...(previous && {previousAsOf:iso(previous.date)}),
    source:'Forbes estimates via Paul Köhler’s RTB API',
    sourceUrl:'https://github.com/komed3/rtb-api/blob/main/api/list/rtb/' + latest.date,
    sourceCount:latest.count,
    trend:snapshots.map(s => ({date:s.date,netWorthB:usd(s.list.slice(0,10).reduce((total,r)=>total+r.networth,0))})).reverse(),
    people
  };
}
async function read(endpoint, optional = false) {
  const res = await fetch(api+endpoint, {signal:AbortSignal.timeout(20000),redirect:'error'});
  if (optional && res.status === 404) return null;
  if (!res.ok) throw Error('Source HTTP ' + res.status + ' on ' + endpoint);
  const text = await res.text();
  assert(text.length < 10_000_000, 'Oversize response');
  return endpoint === 'latest' ? text.trim() : JSON.parse(text);
}
async function refresh({load=read, now=Date.now(), file=target}={}) {
  const latest = await load('latest');
  checkDate(latest);
  const time = Date.parse(latest);
  assert(time <= now && now-time < 8*day, 'Stale or future source date');
  const old = fs.existsSync(file) && JSON.parse(fs.readFileSync(file,'utf8'));
  if (old) assert(iso(latest) >= old.asOf, 'Source date went backwards');
  const snapshots = [];
  for (let week = 0; week < 9; week++) {
    const date = dateOf(time - 7*week*day);
    try {
      const data = await load('list/rtb/'+date, week > 0);
      if (data) {
        validate(data,date);
        snapshots.push(data);
      } else console.warn('No observation for',date);
    } catch (error) {
      if (week === 0) throw error;
      console.warn('Skipping unavailable comparison', date, error.message);
    }
  }
  const next = compose(snapshots, require('../content/billionaire-profiles.cjs'), require('../content/billionaire-photos.json'));
  if (old) {
    assert(next.people.length >= old.people.length * .9, 'Unexpected loss of coverage');
    if (next.asOf === old.asOf) assert(!old.previousAsOf || next.previousAsOf, 'Comparison temporarily unavailable');
  }
  const {people,...meta} = next;
  const info = JSON.stringify(meta,null,2).slice(0,-2);
  fs.writeFileSync(file+'.tmp', info+',\n  "people": [\n'+people.map(p=>'    '+JSON.stringify(p)).join(',\n')+'\n  ]\n}\n');
  fs.renameSync(file+'.tmp',file);
  console.log(latest,people.length,'qualifying entries,',people.filter(p=>p.changeB != null).length,'one-week comparisons');
}
module.exports = {validate,compose,refresh};
if (require.main === module) refresh().catch(e => {console.error(e);process.exitCode=1;});
