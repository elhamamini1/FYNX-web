'use strict';
/* The part of a state, country, region or city page that is in the HTML: a short profile in words, key facts, the places
 * around it and where to look next. Every figure carries its year. Figures older than MAX_AGE years are left out. */
const {STATES, COUNTRIES, REGIONS, CITIES, find} = require('../assets/js/local-news.js');
const {BORDERS, currency} = require('../content/place-context.cjs'), facts = require('../content/place-facts.json');
const MAX_AGE = 4, NOW = Number(facts.retrieved.slice(0, 4));
const esc = v => String(v).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const and = list => list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list.at(-1);
const big = n => { const [d, unit] = n >= 1e12 ? [1e12, ' trillion'] : n >= 1e9 ? [1e9, ' billion'] : n >= 1e6 ? [1e6, ' million'] : [1, '']; const v = n / d; return d === 1 ? Math.round(n).toLocaleString('en') : v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2).replace(/\.0+$|(\.\d)0$/, '$1') + unit; };
const pct = n => Math.abs(n).toFixed(1) + '%', ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const month = d => new Date(d + '-15T12:00:00Z').toLocaleDateString('en-US', {month: 'long', year: 'numeric', timeZone: 'UTC'});
const the = name => /^(?:United|Netherlands|Philippines|Middle|Palestinian|Dominican|Americas)/.test(name) ? 'the ' + name : name, cap = s => s[0].toUpperCase() + s.slice(1);
const url = p => '/news/' + (p.key || 'local-' + p.id), fact = (c, k) => { const f = facts.countries[c.iso2]?.[k]; return f && NOW - f[1] <= MAX_AGE ? {value: f[0], year: f[1]} : null; };
const far = (a, b) => { const r = Math.PI / 180, [, la, oa] = a.cities[0], [, lb, ob] = b.cities[0], h = Math.sin((lb - la) * r / 2) ** 2 + Math.cos(la * r) * Math.cos(lb * r) * Math.sin((ob - oa) * r / 2) ** 2; return Math.asin(Math.sqrt(h)); };
const nearby = (c, n = 8) => COUNTRIES.filter(x => x !== c).sort((a, b) => far(c, a) - far(c, b)).slice(0, n);
const panel = (title, body) => `<section class="dm-panel"><h2 class="dm-h">${esc(title)}</h2>${body}</section>`;
const list = rows => `<dl class="dm-terms">${rows.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>`;
const links = rows => `<div class="newsroom-source-list">${rows.map(([name, text, href]) => `<a href="${href}"><strong>${esc(name)} <span aria-hidden="true">→</span></strong><span>${esc(text)}</span></a>`).join('')}</div>`;
const chips = places => `<nav class="ln-chips" aria-label="Nearby places">${places.map(p => `<a href="${url(p)}">${esc(p.name)}</a>`).join('')}</nav>`;
const wrap = panels => `<div class="dm dm-guide ln-profile">${panels.join('')}</div>`, para = parts => parts.filter(Boolean).map(p => `<p>${esc(p)}</p>`).join('');

function country(c) {
  const pop = fact(c, 'population'), gdp = fact(c, 'gdp'), head = fact(c, 'gdpPerCapita'), growth = fact(c, 'growth'), prices = fact(c, 'inflation'), jobs = fact(c, 'unemployment');
  const region = REGIONS.find(r => r.id === c.regions[0]), name = the(c.name), said = [];
  if (pop) said.push(`${cap(name)} ${c.name.endsWith('Territories') ? 'have' : 'has'} about ${big(pop.value)} people.`);
  if (gdp) {
    const peers = region ? COUNTRIES.filter(x => x.regions.includes(region.id)).map(x => [x, fact(x, 'gdp')]).filter(([, f]) => f).sort((a, b) => b[1].value - a[1].value) : [], at = peers.findIndex(([x]) => x === c) + 1;
    said.push(`Its economy produced $${big(gdp.value)} in ${gdp.year}${head ? `, or $${Math.round(head.value).toLocaleString('en')} for each person` : ''}.${at ? ` That is the ${at === 1 ? '' : ordinal(at) + ' '}largest of the ${peers.length} economies FYNX follows in ${the(region.name)}.` : ''}`);
  }
  const moves = [];
  if (growth) moves.push(Math.abs(growth.value) < .05 ? `Output barely changed in ${growth.year}.` : `Output ${growth.value > 0 ? 'grew' : 'fell'} by ${pct(growth.value)} in ${growth.year}, after inflation.`);
  if (prices) moves.push(Math.abs(prices.value) < .05 ? `Consumer prices were flat in ${prices.year}.` : `Consumer prices ${prices.value > 0 ? 'rose' : 'fell'} by ${pct(prices.value)} in ${prices.year}.`);
  if (jobs) moves.push(`Unemployment was ${pct(jobs.value)} of the labor force in ${jobs.year}.`);
  const money = currency(c.iso2), rows = [['Capital', c.capital], ['Main cities in the forecast', c.cities.map(x => x[0]).join(', ')], ...(money ? [['Currency', money]] : []), ...(c.regions.length ? [['Region', c.regions.map(id => REGIONS.find(r => r.id === id).name).join(', ')]] : [])];
  return wrap([panel(c.name + ' at a glance', para([said.join(' '), moves.join(' ')]) + list(rows) + (said.length ? '<p class="ln-note">Source: <a href="https://data.worldbank.org/" rel="noopener">World Bank Open Data</a> (CC BY 4.0), latest year available.</p>' : '')),
    panel('Follow the economy', links([['Exchange rates', 'What the main currencies trade at, and how far they moved.', '/markets/exchange-rates'], ['Government finances by country', 'Compare revenue, spending, deficits and debt.', '/public-finance'], ['Central bank rates', 'Policy rates and the next decisions.', '/tools/interest-rates'], ['Economic calendar', 'Releases that can move prices this week.', '/calendar']])),
    panel('Nearby', chips([...REGIONS.filter(r => r.members.includes(c.key)), ...nearby(c)]))]);
}
function state(s) {
  const f = facts.states[s.state], next = BORDERS[s.state].split(' ').filter(Boolean).map(code => STATES.find(x => x.state === code)), cities = CITIES.filter(c => c.state === s.state), said = [];
  if (f) {
    const all = Object.values(facts.states).filter(x => x.date === f.date).map(x => x.rate).sort((a, b) => a - b), lower = all.filter(x => x < f.rate).length, higher = all.filter(x => x > f.rate).length, others = all.length - 1;
    said.push(`The unemployment rate in ${s.name} was ${f.rate}% in ${month(f.date)}${f.before === undefined ? '' : f.before === f.rate ? ', the same as a year earlier' : `, ${f.rate > f.before ? 'up' : 'down'} from ${f.before}% a year earlier`}.`);
    said.push(!lower ? 'No other state had a lower rate.' : !higher ? 'No other state had a higher rate.' : `Of the ${others} other states, ${higher} had a higher rate and ${lower} had a lower one.`);
  }
  const rows = [['Capital', s.capital], ['Main cities in the forecast', s.cities.map(x => x[0]).join(', ')], ['Postal code', s.state], ['Local newsrooms FYNX reads', s.publishers.slice(0, 8).join(', ')]];
  return wrap([panel(s.name + ' at a glance', para([said.join(' ')]) + list(rows) + (f ? '<p class="ln-note">Source: <a href="https://www.bls.gov/lau/" rel="noopener">US Bureau of Labor Statistics</a>, seasonally adjusted.</p>' : '')),
    panel('Money and work in ' + s.name, links([['Jobs and employment news', 'Hiring, layoffs and pay across the country.', '/news/employment'], ['Housing market', 'Prices, listings and mortgage rates.', '/news/housing-market'], ['Property tax calculator', 'Turn a mill rate into a yearly bill.', '/public-finance/budget-tracker'], ['Tax Center', 'Federal brackets, dates and calculators.', '/news/taxes']])),
    panel(next.length ? 'Neighboring states' : 'More states', chips([...cities, ...(next.length ? next : ['WA', 'OR', 'CA', s.state === 'AK' ? 'HI' : 'AK'].map(code => STATES.find(x => x.state === code)))]))]);
}
function city(c) {
  const home = STATES.find(s => s.state === c.state), f = facts.states[c.state];
  return wrap([panel(c.name + ' at a glance', para([f ? `${c.name} is in ${home.name}, where unemployment was ${f.rate}% in ${month(f.date)}${f.before === undefined || f.before === f.rate ? '' : `, against ${f.before}% a year earlier`}.` : '']) + list([['State', home.name], ['Local newsrooms FYNX reads', c.publishers.slice(0, 10).join(', ')]]) + (f ? '<p class="ln-note">Source: <a href="https://www.bls.gov/lau/" rel="noopener">US Bureau of Labor Statistics</a>, seasonally adjusted.</p>' : '')),
    panel(`Around ${c.name}`, chips([home, ...BORDERS[c.state].split(' ').filter(Boolean).map(code => STATES.find(x => x.state === code))]))]);
}
function region(r) {
  const rows = r.members.map(key => COUNTRIES.find(c => c.key === key)).map(c => [c, fact(c, 'gdp'), fact(c, 'population'), fact(c, 'growth')]).filter(([, g]) => g).sort((a, b) => b[1].value - a[1].value), total = rows.reduce((s, x) => s + x[1].value, 0), top = rows.slice(0, 3);
  const quick = rows.filter(x => x[3]).sort((a, b) => b[3].value - a[3].value).slice(0, 3);
  return wrap([panel(r.name + ' at a glance', para([`FYNX follows ${r.members.length} countries and territories in ${the(r.name)}. The largest economies are ${and(top.map(([c, g]) => `${the(c.name)} ($${big(g.value)})`))}. Together these three make up ${Math.round(top.reduce((s, x) => s + x[1].value, 0) / total * 100)}% of the total for the ${rows.length} with figures.`,
    `The fastest growth in the latest year came from ${and(quick.map(([c, , , g]) => `${the(c.name)} (${pct(g.value)})`))}.`]) + '<p class="ln-note">Source: <a href="https://data.worldbank.org/" rel="noopener">World Bank Open Data</a> (CC BY 4.0), latest year available for each country.</p>'),
    panel(`Countries in ${the(r.name)}`, chips(r.members.map(key => COUNTRIES.find(c => c.key === key))))]);
}
/** slug: the page's name under /news/, such as country-ghana, state-ohio or local-boise. */
const placeSummary = slug => { const p = find(slug.replace(/^local-/, '')); return p.kind === 'country' ? country(p) : p.kind === 'state' ? state(p) : p.kind === 'region' ? region(p) : city(p); };
/* The weather page links every place that has its own forecast. */
const weatherLinks = () => wrap([panel('Weather by state', `<nav class="ln-chips" aria-label="Weather by state">${STATES.map(p => `<a href="${url(p)}">${esc(p.name)}</a>`).join('')}</nav>`), panel('Weather by country', `<nav class="ln-chips" aria-label="Weather by country">${COUNTRIES.map(p => `<a href="${url(p)}">${esc(p.name)}</a>`).join('')}</nav>`), panel('Weather by city', `<nav class="ln-chips" aria-label="Weather by city">${CITIES.map(p => `<a href="${url(p)}">${esc(p.name)}</a>`).join('')}</nav>`)]);
module.exports = {placeSummary, weatherLinks, nearby, big, the};
