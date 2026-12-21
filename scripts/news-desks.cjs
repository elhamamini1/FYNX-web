'use strict';
const {CITIES, accepts} = require('../assets/js/local-news.js');

// Older snapshots predate city feeds. Keep any collected desks, including
// explicit empty ones, and derive only missing desks from the same snapshot.
function newsDesks({reports, desks}) {
  const result = {...desks};
  const newestFirst = (a, b) => reports[b][0].localeCompare(reports[a][0]);
  const english = reports.map((_, i) => i).filter(i => reports[i][3] === 'en').sort(newestFirst);
  const hub = new Set();
  for (const {id} of CITIES) {
    const key = 'local-' + id;
    result[key] ??= english.filter(i => {
      const [, title, url] = reports[i];
      return accepts({title, url}, id);
    }).slice(0, 80);
    for (const index of result[key]) hub.add(index);
  }
  result['local-news'] ??= [...hub].sort(newestFirst).slice(0, 120);
  return result;
}

module.exports = {newsDesks};
