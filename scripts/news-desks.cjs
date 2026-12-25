'use strict';
const {CITIES, PLACES, HUBS, accepts, deskOf} = require('../assets/js/local-news.js');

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
  return result;
}

module.exports = {newsDesks};
