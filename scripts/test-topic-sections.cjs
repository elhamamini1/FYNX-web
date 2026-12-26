'use strict';
// Topic sections (content/topic-sections.cjs): menu, story rules in the browser and the collector, page content and data panels.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {JSDOM} = require('jsdom');
const root = path.join(__dirname, '..');
const topics = require('../content/topic-sections.cjs');
const relevance = require('../assets/js/content-relevance.js');
const {groups} = require('../assets/js/public-sections.js');
const {newsDesks} = require('./news-desks.cjs');
const slugs = Object.keys(topics);
const {SERIES} = require('./refresh-finance-data.cjs');
const modules = (() => { const w = {}; new Function('window', 'globalThis', fs.readFileSync(path.join(root, 'assets/js/desk-modules.js'), 'utf8'))(w, w); return w.FynxDeskModules; })();

const CASES = [
  // [headline, topic, belongs]
  ['Billionaire Bill Ackman sells shares of a turnaround stock', 'billionaires', true],
  ['How to use a net worth calculator', 'billionaires', false],
  ['Thai Airways appoints first female CEO', 'women-in-business', true],
  ['Thai Airways appoints first female CEO', 'ceos', true],
  ['Cooper Flagg gets his first career triple-double', 'careers', false],
  ['Oracle layoffs: 41,000 job cuts loom', 'careers', true],
  ['Rookie quarterback leads college football playoff upset', 'colleges', false],
  ['Community college tuition rises for spring term', 'colleges', true],
  ['CrowdStrike sees more cyberattacks on hospitals', 'cybersecurity', true],
  ['Tesla cuts Cybertruck price', 'cybersecurity', false],
  ['Lawmakers approve new gaming commission license for casino', 'gaming', false],
  ['Nintendo confirms Switch 2 sales record', 'gaming', true],
  ['Huge blast levels explosives factory, killing at least 11', 'manufacturing', false],
  ['Factory output rises as chip plants expand', 'manufacturing', true],
  ['Christmas cruises: what to expect | Bendigo Advertiser', 'advertising', false],
  ['Tinubu cancels trip - Blueprint Newspapers Limited', 'media-industry', false],
  ['Milwaukee Brewers sign pitcher', 'spirits', false],
  ['Rolex Shanghai Masters final set', 'watches', false],
  ['Who will succeed Sánchez as Spain’s Socialist leader?', 'leadership', false],
  ['One person airlifted to hospital after Christmas morning crash', 'health-tech', false],
  ['Georgia law requires human review of AI health insurance decisions', 'health-tech', true],
  ['No. 21 Ole Miss cruises past Louisiana-Monroe 85-58', 'cruises', false],
  ['Luxury cruise line set to launch first new ship class in a decade', 'cruises', true],
  ['GOP House member tells journalist to "drop dead"', 'obituaries', false],
  ['Veteran actor dies at 79 in West Hollywood', 'obituaries', true],
  ['Township residents can pay real estate taxes online', 'estate-planning', false],
  ['Inheritance Tax receipts hit record in seven months', 'estate-planning', true],
  ['Kazakhstan’s used Visa cards rise 1.6%', 'immigration', false],
  ['Protein chia oats sold at Costco recalled after injury report', 'product-recalls', true],
  ['Goaltender recalled from minor league', 'product-recalls', false],
  ['Households resort to using camping stove to save money', 'hotels', false],
  ['Navy beats Army in football rivalry', 'military', false],
  ['Pentagon awards missile defense contract', 'military', true],
  ['Best 4 stocks to own for the new year', 'stock-picks', true],
  ['Five picks in the NFL mock draft', 'stock-picks', false],
  ['Coach holds press conference before Big Ten conference game', 'conferences', false],
  ['State pension payment dates | Personal Finance | Finance', 'financial-planning', false],
  ['EU fines TikTok over addictive design', 'tech-regulation', true],
  ['Things to do in Orange County this week', 'city-guides', true],
  ['Explosions reported aboard two oil tankers in Strait of Hormuz', 'iran-conflict', true],
  ['Iran beats Japan in Asian Cup football semifinal', 'iran-conflict', false],
  ['Supreme Court to hear appeal of defamation verdict', 'supreme-court', true],
  ['Kerala High Court ruling upheld by Supreme Court of India', 'supreme-court', false],
  ['Talon Metals reports nickel-copper assays', 'us-companies', false],
  ['Costco cuts member prices as tariff refunds arrive', 'us-companies', true],
  ['Nikkei 225 opens slightly higher ahead of rate decision', 'asian-markets', true],
  ['She shares photos from her Japan trip', 'asian-markets', false],
  ['Rupee closes higher against US dollar', 'us-economy', false],
  ['EU leaders move to weaken carbon market', 'carbon-markets', true],
  ['Family killed by carbon monoxide', 'carbon-markets', false],
  ['ECB raises interest rates by a quarter point', 'central-banks', true],
  ['ECB names squad for Ashes cricket series', 'central-banks', false],
  ['Chocolate chip recipe for the holidays', 'semiconductors', false],
  ['Congress sends chip export controls to president', 'semiconductors', true],
  ['NFL playoff picture: what the tie means', 'pictures', false],
  ['Letters to the editor: a new budget', 'letters', true],
  ['Museum buys love letters from 1912', 'letters', false],
  ['Apollo hires Dara Friedman as partner', 'people-moves', true],
  ['Team names new head coach', 'people-moves', false]
];

test('Every topic is in the menu once, with complete and unique reference material', () => {
  const entries = groups.flatMap(g => g.entries);
  const decks = new Set();
  for (const slug of slugs) {
    const t = topics[slug];
    assert.equal(entries.filter(e => e.path === '/news/' + slug && e.build).length, 1, slug + ' in the menu');
    assert.deepEqual([t.points.length, t.terms.length, t.sources.length, t.tools.length], [3, 4, 3, 3], slug);
    assert.ok(!decks.has(t.deck)); decks.add(t.deck);
    for (const [name, detail, url] of t.sources) assert.ok(name && detail && new URL(url).protocol === 'https:', slug + ' ' + url);
    for (const [name, detail, href] of t.tools) assert.ok(name && detail && ['.html', '/index.html'].some(x => fs.existsSync(path.join(root, href + x))), slug + ' ' + href);
    // Figures that change belong in the dated data panels, not in the text.
    assert.doesNotMatch(JSON.stringify(t), /\b20[2-9]\d\b/, slug);
    assert.ok(relevance.DESKS[slug]?.strong && relevance.familyOf(slug), slug + ' has story rules');
  }
});

test('Topic pages accept their own stories and reject name collisions, in the browser and in the collector', () => {
  for (const [title, topic, expected] of CASES) assert.equal(relevance.accepts({title}, topic), expected, `${topic}: ${title}`);
  const {reports} = require('./news-seed.json');
  const titles = [...CASES.map(c => c[0]), ...reports.filter((r, i) => r[3] === 'en' && i % 6 === 0).map(r => r[1])];
  const script = `import importlib.util,json,sys
spec=importlib.util.spec_from_file_location('cn',${JSON.stringify(path.join(root, 'scripts/collect-news.py'))})
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
topics=${JSON.stringify(slugs)}
print(json.dumps([[t for t in topics if t in m.RULES and m.RULES[t].search(x) and m.relevant(x,t)] for x in json.loads(sys.stdin.read())]))`;
  const run = spawnSync('python3', ['-c', script], {input: JSON.stringify(titles), encoding: 'utf8', maxBuffer: 1e8});
  if (run.error?.code === 'ENOENT') return;
  assert.equal(run.status, 0, run.stderr);
  JSON.parse(run.stdout).forEach((found, i) => assert.deepEqual(found, slugs.filter(s => relevance.accepts({title: titles[i]}, s)), titles[i]));
});

test('A story that runs under several mastheads is listed once on a topic page', () => {
  const at = '2026-12-13T08:00:00Z', reports = ['The Advocate', 'The Daily Advertiser', 'Lithgow Mercury'].map((m, i) => [at, `How much tax do billionaires pay each year? | ${m}`, `https://example.org/${i}`, 'en']);
  assert.equal(newsDesks({desks: {}, reports}).billionaires.length, 1);
});

test('Each topic page is built with its guide, terms, sources and tools', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fynx-topics-'));
  for (const d of ['assets/js', 'news', 'content/sections']) fs.mkdirSync(path.join(tmp, d), {recursive: true});
  for (const f of ['assets/js/public-sections.js', 'assets/js/local-news.js', 'assets/js/places.js', 'news/economics.html']) fs.copyFileSync(path.join(root, f), path.join(tmp, f));
  require('./build-sections.cjs').build(tmp);
  for (const slug of slugs) {
    const doc = new JSDOM(fs.readFileSync(path.join(tmp, `news/${slug}.html`), 'utf8')).window.document;
    assert.equal(doc.querySelectorAll('h1').length, 1);
    assert.equal(doc.querySelector('.newsroom-deck').textContent, topics[slug].deck);
    assert.equal(doc.querySelectorAll('.newsroom-guide-points article').length, 3, slug);
    assert.equal(doc.querySelectorAll('.dm-terms dt').length, 4, slug);
    assert.equal(doc.querySelectorAll('.dm-guide .newsroom-source-list a').length, 6, slug);
    assert.ok(doc.querySelector('link[href*="desk-modules.css"]'), slug);
    assert.equal(!!doc.querySelector('[data-desk-module]'), !!modules.DESKS[slug], slug + ' data panel');
  }
  fs.rmSync(tmp, {recursive: true, force: true});
});

test('Every section has a single canonical breadcrumb trail, with a distinct title and description before JavaScript', t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fynx-section-seo-'));
  t.after(() => fs.rmSync(tmp, {recursive: true, force: true}));
  for (const file of ['assets/js/local-news.js', 'assets/js/places.js', 'news/economics.html', 'content/sections/taxes.html']) {
    fs.mkdirSync(path.join(tmp, path.dirname(file)), {recursive: true});
    fs.copyFileSync(path.join(root, file), path.join(tmp, file));
  }
  const {SITE, inspect, transformPage} = require('./build-site-metadata.cjs');
  require('./build-sections.cjs').build(tmp);
  const titles = new Set(), summaries = new Set();
  for (const {slug} of groups.flatMap(g => g.entries).filter(e => e.build)) {
    const file = 'news/' + slug + '.html', url = SITE + '/news/' + slug;
    const {html} = transformPage(file, fs.readFileSync(path.join(tmp, file), 'utf8'));
    const {title, meta, canonical, schemas} = inspect(html);
    assert.equal(canonical, url, file);
    assert.equal(meta['og:url'], url, file);
    assert.equal(meta['twitter:url'], url, file);
    assert.ok(title && !titles.has(title), file);
    assert.ok(meta.description && !summaries.has(meta.description), file);
    assert.doesNotMatch(meta.description, /\b[Nn]ews news\b|undefined|\bmBA\b|\buN\b/, file);
    titles.add(title);
    summaries.add(meta.description);
    const graph = schemas.flatMap(s => s['@graph'] || [s]);
    assert.deepEqual(graph.filter(s => s['@type'] === 'CollectionPage').map(s => [s.url, s.name, s.description]), [[url, title, meta.description]], file);
    assert.equal((html.match(/"@type":"BreadcrumbList"/g) || []).length, 1, file);
    const trail = graph.find(s => s['@type'] === 'BreadcrumbList').itemListElement;
    assert.equal(trail[0].item, SITE + '/news', file);
    assert.equal(trail.at(-1).item, url, file);
    assert.equal(new Set(trail.map(s => s.item)).size, trail.length, file);
    const nav = html.match(/<nav class="newsroom-breadcrumb"[^>]*>(.*?)<\/nav>/)[1];
    assert.deepEqual([...nav.matchAll(/href="([^"]+)"/g)].map(m => SITE + m[1]), trail.slice(0, -1).map(s => s.item), file);
    for (const {item} of trail) assert.ok(fs.existsSync(path.join(root, new URL(item).pathname + '.html')), item);
    assert.ok(html.includes('<noscript><p class="newsroom-rail-intro">'), file);
    assert.doesNotMatch(html, /Stories are listed below|Local stories are listed below/, file);
  }
});

test('Data panels use collected series and show the value, change, date and source', async () => {
  for (const slug of slugs) for (const m of (modules.DESKS[slug] || []).filter(x => x.startsWith('series:'))) assert.ok(SERIES[m.replace('series:', '')], m);
  const month = i => new Date(Date.UTC(2025, i, 1)).toISOString().slice(0, 10);
  const make = (id, value) => { const [name, unit, every, publisher] = SERIES[id]; return {name, unit, every, publisher, url: 'https://fred.stlouisfed.org/series/' + id, retrieved: '2026-12-25T16:45:07Z', points: Array.from({length: 23}, (_, i) => [month(i), value(i)])}; };
  const render = async (desk, body) => {
    const {window: w} = new JSDOM(`<body><div data-desk-module="${desk}"></div>`, {url: 'https://fynxnews.com/news/' + desk, runScripts: 'outside-only'});
    w.fetch = async () => ({ok: !!body, json: async () => body});
    w.eval(fs.readFileSync(path.join(root, 'assets/js/desk-modules.js'), 'utf8'));
    await new Promise(r => setTimeout(r, 30));
    const host = w.document.querySelector('[data-desk-module]'), out = {text: host.textContent, panels: host.querySelectorAll('.dm-panel').length}; w.close(); return out;
  };
  const careers = await render('careers', {series: {UNRATE: make('UNRATE', i => i === 22 ? 4 : 4.4), JTSJOL: make('JTSJOL', i => 7000 + i * 10), CES0500000003: make('CES0500000003', () => 38.1)}});
  assert.equal(careers.panels, 3, 'a series that is not collected yet is left out');
  assert.match(careers.text, /Unemployment rate4\.0% November 2026Down 0\.4 percentage points from a year earlier\./);
  assert.match(careers.text, /7\.2 million/); assert.match(careers.text, /\$38\.10 an hour/); assert.match(careers.text, /Almost unchanged/);
  assert.match(careers.text, /Source: Bureau of Labor Statistics, via FRED · monthly/);
  const retail = await render('retail', {series: {RSXFS: make('RSXFS', () => 654679)}});
  assert.match(retail.text, /\$655 billion/);
  assert.doesNotMatch(careers.text + retail.text, /NaN|undefined|Invalid Date/);
  const offline = await render('careers', null);
  assert.equal(offline.panels, 1); assert.match(offline.text, /unavailable right now/);
});
