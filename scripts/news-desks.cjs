'use strict';
const fs = require('node:fs'), path = require('node:path');
const {CITIES, PLACES, HUBS, accepts, deskOf} = require('../assets/js/local-news.js');

const {accepts: relevant} = require('../assets/js/content-relevance.js');

// Topic sections newer than the snapshot use the collector's own rules (scripts/news-topics.txt), with the relevance check.
const NEW_TOPICS = ['deals', 'fixed-income', 'etfs', 'private-markets', 'wealth', 'management-work', 'cities', 'equality', 'investigations', 'law'];
const WEEKEND = ['travel', 'food', 'books', 'movies', 'music', 'arts'];
function topicRules() {
  const lines = fs.readFileSync(path.join(__dirname, 'news-topics.txt'), 'utf8').trim().split('\n');
  return new Map(lines.map(line => { const i = line.indexOf(': '); return [line.slice(0, i), new RegExp('(?<!\\w)(?:' + line.slice(i + 2) + ')(?!\\w)', 'i')]; }));
}

// Older snapshots predate the place feeds (cities, US states, countries and
// regions). Keep any collected desks, including explicit empty ones, and
// derive only missing desks from the same snapshot.
function newsDesks({reports, desks}) {
  const result = {...desks};
  const newestFirst = (a, b) => reports[b][0].localeCompare(reports[a][0]);
  const english = reports.map((_, i) => i).filter(i => reports[i][3] === 'en').sort(newestFirst);
  for (const place of [...CITIES, ...PLACES]) {
    const key = deskOf(place);
    // A region holds its countries' stories, which are already decided at this point.
    const members = place.members && new Set(place.members.flatMap(member => result[member]));
    result[key] ??= english.filter(i => {
      const [, title, url] = reports[i];
      return members?.has(i) || accepts({title, url}, place.key || place.id);
    }).slice(0, 80);
  }
  for (const [hub, places] of Object.entries(HUBS)) {
    const stories = new Set(places.flatMap(place => result[deskOf(place)]));
    result[hub] ??= [...stories].sort(newestFirst).slice(0, 120);
  }
  const rules = topicRules();
  for (const key of NEW_TOPICS) result[key] ??= english.filter(i => rules.get(key).test(reports[i][1]) && relevant({title: reports[i][1]}, key)).slice(0, 80);
  result.weekend ??= [...new Set(WEEKEND.flatMap(key => result[key] || []))].sort(newestFirst).slice(0, 120);
  return result;
}

module.exports = {newsDesks};
