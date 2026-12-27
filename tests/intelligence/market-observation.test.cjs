'use strict';
const assert = require('node:assert/strict'), test = require('node:test');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const {execFileSync} = require('node:child_process');

const repo = path.resolve(__dirname, '../..');
const now = Date.parse('2026-12-09T06:19:00Z');
const older = '2026-12-04T19:59:00Z', newer = '2026-12-06T11:50:00Z';
const publishedAt = '2026-12-06T07:02:00Z', updatedAt = '2026-12-07T03:34:00Z';
const quote = (name, symbol, asOf, zscore, source) =>
  ({name, symbol, asOf, zscore, assetClass: 'forex', priceText: '100', dayText: '+0.77%', day: .77, source, unit: '%'});
const saved = {
  id: 'legacy-preview', slug: 'legacy-preview', headline: 'Central bank preview',
  sources: [{publisher: 'Synthetic news', title: 'Central bank preview', url: 'https://example.com/report', publishedAt}],
  articleIds: ['old-fixture'], publishedAt, updatedAt, analyzedAt: updatedAt, method: 'data',
  stats: [
    quote('USD/INR', 'INR=X', older, 1.5, 'Synthetic source A'),
    quote('CAD/USD', 'CAD=X', newer, .7, 'Synthetic source B'),
    quote('JPY/USD', 'JPY=X', null, 3, 'Synthetic source C'),
  ],
  themes: [{label: 'Economic events'}], companies: [], dataPoints: [], facts: [], macro: [],
  catalysts: [{title: 'Future rate decision', date: '2026-12-09T19:00:00Z', source: 'Synthetic calendar'}],
  summary: "At FYNX's latest market snapshot.", whyData: 'Prices show a larger-than-usual reaction on the day.',
};
const quoteHistory = Array.from({length: 42}, (_, i) => [new Date(Date.UTC(2026, 9, i + 25)).toISOString().slice(0,10), 100 + i / 5]);

function publisherFixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fynx-observations-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const copied = new Set();
  function copyModule(file) {
    if (copied.has(file)) return;
    copied.add(file);
    fs.mkdirSync(path.dirname(path.join(root,file)),{recursive:true});
    fs.copyFileSync(path.join(repo,file),path.join(root,file));
    if (/\.(?:cjs|js)$/.test(file)) for (const match of fs.readFileSync(path.join(repo,file),'utf8').matchAll(/require\(['"](\.[^'"]+)['"]\)/g)) {
      const dependency=require.resolve(path.resolve(repo,path.dirname(file),match[1]));
      if (dependency.startsWith(repo+path.sep)) copyModule(path.relative(repo,dependency));
    }
  }
  for (const file of [
    'scripts/build-intelligence.cjs', 'scripts/build-site-metadata.cjs', 'scripts/public-site-files.cjs',
    'scripts/url-routing.cjs', 'scripts/site-page-metadata.json', 'scripts/intelligence/analysis.cjs',
    'content/product-seo.cjs', 'content/company-products.cjs', 'content/tool-guides.cjs', 'content/product-guides.cjs', 'assets/js/pro-catalog.js',
    'scripts/intelligence/entities.cjs', 'scripts/intelligence/render.cjs', 'scripts/intelligence/publication.cjs', 'scripts/build-news-seo.cjs', 'backend/news-reader.cjs', 'news/article.html',
  ]) {
    copyModule(file);
  }
  for (const dir of ['intelligence/data', 'fixtures']) fs.mkdirSync(path.join(root, dir), {recursive: true});
  const persistedAI = {...saved, id: 'saved-ai', slug: 'saved-ai', articleIds: ['older-ai-fixture'],
    headline: 'Separate AI fixture', method: 'ai', narrative: {
      overview: 'Synthetic existing overview.', whyItMatters: 'Synthetic existing interpretation.', marketImpact: {forex: 'Synthetic scenario.'}
    }};
  const write = (file, data) => fs.writeFileSync(path.join(root, file), JSON.stringify(data));
  write('intelligence/data/articles.json', {articles: [saved, persistedAI]});
  const fresh = '2026-12-08T18:00:00Z', freshQuote = '2026-12-08T12:00:00Z';
  write('fixtures/markets.json', {quotes: {'GBPUSD=X': {name: 'GBP/USD', asOf: freshQuote, price: 108.2, previousClose: 106.6,
    changePercent: 1.5, vol20: 1, history: quoteHistory, source: 'Synthetic fresh quote'}}});
  const feeds = ['A', 'B'].map(tag => ({
    title: tag === 'A' ? 'Sterling slides as Federal Reserve rate decision approaches' : 'Sterling slides as Federal Reserve rate decision draws near', source: 'Synthetic publisher ' + tag,
    link: 'https://example.com/sterling-' + tag.toLowerCase(), publishedAt: fresh, category: 'forex',
  }));
  feeds.push({title: 'Nvidia reports quarterly revenue growth', source: 'Synthetic unrelated',
    link: 'https://example.com/chip-results', publishedAt: fresh, category: 'stocks'});
  write('fixtures/feeds.json', feeds);
  fs.writeFileSync(path.join(root,'offline.cjs'), "Date.now=()=>"+now+"; globalThis.fetch=()=>{throw Error('Test must be offline')};");
  const run = () => execFileSync(process.execPath, ['-r', './offline.cjs', 'scripts/build-intelligence.cjs', '--offline', 'fixtures'],
    {cwd: root, env: {...process.env, INTELLIGENCE_DUMP: '', INTELLIGENCE_MAX_NEW: '5', ANTHROPIC_API_KEY: ''}, encoding: 'utf8'});
  run();
  const {articles} = JSON.parse(fs.readFileSync(path.join(root, 'intelligence/data/articles.json'), 'utf8'));
  const html = rec => fs.readFileSync(path.join(root, 'intelligence', rec.slug, 'index.html'), 'utf8');
  return {articles, html, persistedAI, freshQuote,root,run,write};
}

test('offline Intelligence publisher uses dated context, not event causation, for both saved and new records', t => {
  const {articles, html, persistedAI, freshQuote} = publisherFixture(t);
  assert.equal(articles.length, 3, 'one new grouped report and two persisted articles');
  const row = articles.find(r => r.id === saved.id), fresh = articles.find(r => ![saved.id, persistedAI.id].includes(r.id));
  const oldHTML = html(row), freshHTML = html(fresh);
  for (const [rec, page] of [[row, oldHTML], [fresh, freshHTML]]) {
    assert.doesNotMatch(rec.whyData, /reaction|responded/i);
    assert.doesNotMatch(rec.summary, /latest market snapshot/i);
    assert.match(rec.whyData, /does not measure a response/);
    assert.match(page, /Market context for linked instruments/);
    assert.match(page, /Market context by asset class/);
    assert.match(page, /href="#analysis"/);
  }
  assert.match(row.summary, /Dec 4, 2026, 7:59 PM UTC/);
  assert.match(row.whyData, /Dec 4, 2026, 7:59 PM UTC.*at least 1\.5×/);
  assert.match(row.whyData, /Dec 6, 2026, 11:50 AM UTC/);
  assert.match(row.whyData, /observation time unavailable/);
  assert.match(row.whyData, /Future rate decision/);
  const heads = [...oldHTML.matchAll(/<th scope="row">([\s\S]*?)<\/th>/g)].map(m => m[1]);
  assert.match(heads[0], /USD\/INR.*datetime="2026-12-04T19:59:00Z".*Synthetic source A/);
  assert.match(heads[1], /CAD\/USD.*datetime="2026-12-06T11:50:00Z".*Synthetic source B/);
  assert.match(heads[2], /JPY\/USD.*Observation time unavailable.*Synthetic source C/);
  assert.doesNotMatch(heads[2], /datetime=/);
  assert.deepEqual(row.stats, saved.stats);
  assert.deepEqual(row.sources, saved.sources);
  assert.equal(row.publishedAt,publishedAt,'first publication is preserved');
  assert.equal(row.updatedAt,new Date(now).toISOString(),'changed explanatory copy receives a real modification time');
  assert.match(oldHTML,/Single report/);
  assert.doesNotMatch(freshHTML,/Single report/);
  assert.match(freshHTML, new RegExp('datetime="' + freshQuote + '"'));
  assert.match(fresh.whyData, /at least 1\.5×/);
  assert.equal(fresh.sources.length, 2);
  const ai = articles.find(r => r.id === persistedAI.id);
  assert.deepEqual(ai.narrative, persistedAI.narrative);
  assert.equal(ai.headline, persistedAI.headline);
  assert.match(html(ai), /Synthetic existing interpretation/);
  assert.match(html(ai), /not a measured response to this story/);
});

test('instrument observations require a timestamp with a known offset', () => {
  const {observationTime} = require('../../scripts/intelligence/render.cjs');
  assert.equal(observationTime('2026-12-06T12:50:00+01:00'), 'Dec 6, 2026, 11:50 AM UTC');
  for (const input of [null, '', '2026-12-06', '2026-12-06T12:50:00', '2026-12-06T99:99:99Z']) {
    assert.equal(observationTime(input), '');
  }
});

test('publisher retains old article bookmarks, source IDs and first publication when the rolling feed expires', t => {
  const {root,run,write,articles,html}=publisherFixture(t);
  const old={...articles[0],id:'archived-bookmark',slug:'archived-bookmark',articleIds:['saved-reader-id'],publishedAt:'2026-10-01T12:00:00Z'}; // older than the current window and the gap allowance
  write('intelligence/data/articles.json',{articles:[...articles,old]});
  run();
  const current=JSON.parse(fs.readFileSync(path.join(root,'intelligence/data/articles.json'))).articles;
  const archived=JSON.parse(fs.readFileSync(path.join(root,'intelligence/data/archive.json'))).articles;
  assert.equal(current.length,3);
  assert.equal(archived.length,1);assert.equal(archived[0].publishedAt,old.publishedAt);
  assert.equal(JSON.parse(fs.readFileSync(path.join(root,'intelligence/data/map.json'))).map['saved-reader-id'],old.slug);
  assert.match(html(old),/Archived brief/);assert.ok(html(old).includes(old.publishedAt));
  assert.ok(fs.readFileSync(path.join(root,'intelligence/sitemap.xml'),'utf8').includes('/intelligence/'+old.slug+'/'));
  assert.ok(!fs.readFileSync(path.join(root,'intelligence/news-sitemap.xml'),'utf8').includes('/intelligence/'+old.slug+'/'));
  const modifications=current.map(r=>r.updatedAt);
  fs.writeFileSync(path.join(root,'offline.cjs'),"Date.now=()=>"+(now+3600000)+"; globalThis.fetch=()=>{throw Error('Test must be offline')};");
  run();
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root,'intelligence/data/articles.json'))).articles.map(r=>r.updatedAt),modifications,'checking the same facts an hour later cannot freshen articles');
});

test('standalone scheduled publisher retains current product guide, static FAQs and publication identity', t => {
  const {root,run}=publisherFixture(t);
  const product=require('../../scripts/product-seo-content.cjs').forFile('intelligence/index.html');
  const inspect=require('../../scripts/build-site-metadata.cjs').inspect;
  const check=()=>{
    const html=fs.readFileSync(path.join(root,'intelligence/index.html'),'utf8');
    assert.equal((html.match(/data-product-seo="intelligence"/g)||[]).length,1);
    assert.ok(html.includes('<h1>'+require('../../scripts/product-seo-content.cjs').esc(product.h1)+'</h1>'));
    assert.ok(html.includes('/assets/css/product-seo.css'));
    for(const item of product.faq){assert.ok(html.includes(require('../../scripts/product-seo-content.cjs').esc(item.question)));assert.ok(html.includes(require('../../scripts/product-seo-content.cjs').esc(item.answer)));}
    const schema=inspect(html).schemas.flatMap(s=>s['@graph']||[s]);
    for(const type of ['CollectionPage','Organization','WebSite','BreadcrumbList'])assert.equal(schema.filter(s=>s['@type']===type).length,1,type);
    assert.equal(schema.find(s=>s['@type']==='BreadcrumbList').itemListElement.at(-1).item,'https://www.fynxfinanceworld.com/intelligence/');
    assert.ok(!schema.some(s=>s['@type']==='FAQPage'),'visible FAQs do not imply a supported Google FAQ rich result');
    assert.ok(!html.includes('adsbygoogle'),'scheduled Intelligence publisher does not activate ads');
  };
  check();run();check();
});

test('frozen clock keeps a single edition through no-op, failed feed, held input and recovery', t=>{
  const {root,run,write,articles,html}=publisherFixture(t);
  const read=file=>fs.readFileSync(path.join(root,file),'utf8');
  const db=()=>JSON.parse(read('intelligence/data/articles.json'));
  const feed=JSON.parse(read('fixtures/feeds.json'));
  const clock=hours=>fs.writeFileSync(path.join(root,'offline.cjs'),
    'Date.now=()=>'+(now+hours*3600000)+'; globalThis.fetch=()=>{throw Error("offline only")};');
  const original=db(), fresh=articles.find(r=>r.slug.startsWith('sterling-'));
  assert.equal(original.articles[0].slug,fresh.slug);
  assert.match(read('intelligence/index.html'),/Latest brief · <time datetime="2026-12-09T06:19:00.000Z"/);
  assert.match(html(fresh),/Before publication.*percent vs prior close/);
  assert.match(html(fresh),/United Kingdom context from/);
  assert.match(html(fresh),/Reporting timeline/);
  clock(1);
  assert.match(run(),/"created":0,"updated":0/);
  assert.deepEqual(db().articles,original.articles);
  assert.notEqual(original.generatedAt,db().generatedAt);
  const previous=db(), page=read('intelligence/index.html');
  write('fixtures/feeds.json',[]);clock(2);
  assert.throws(run,/News feeds unavailable/);
  assert.deepEqual(db(),previous);
  assert.equal(read('intelligence/index.html'),page);
  write('fixtures/feeds.json',feed);
  const market=JSON.parse(read('fixtures/markets.json'));
  write('fixtures/markets.json',{quotes:{}});
  assert.throws(run,/Market snapshot unavailable/);
  assert.deepEqual(db(),previous);
  assert.equal(read('intelligence/index.html'),page);
  write('fixtures/markets.json',market);
  const disputed=feed.map(i=>({...i,title:'Central bank denies fraud investigation into sterling trading'}));
  write('fixtures/feeds.json',disputed);
  assert.match(run(),/"sensitive subject"/);
  const held=JSON.parse(read('intelligence/data/review.json')).items[0];
  assert.equal(held.decision,'pending-review');
  assert.equal(held.at,new Date(now+7200000).toISOString());
  assert.deepEqual(db().articles,previous.articles);
  write('fixtures/feeds.json',feed); clock(3);run();
  assert.equal(db().articles.filter(a=>a.slug===fresh.slug).length,1);
  assert.deepEqual(db().articles,previous.articles);
  assert.match(read('intelligence/index.html'),/Last successful check · <time datetime="2026-12-09T09:19:00.000Z"/);
});

test('unresolved redirects stay held until resolution before screening, and both feed and source IDs route to one brief',t=>{
  const {root,run,write}=publisherFixture(t);
  const files=['articles','archive','map','review'];
  for (const file of files) write('intelligence/data/'+file+'.json',file==='review'?{items:[]}:{articles:[]});
  const feed=JSON.parse(fs.readFileSync(path.join(root,'fixtures/feeds.json'))).slice(0,2);
  const redirects={};
  const wrapped=feed.map((row,i)=>{
    const link='https://news.google.com/rss/articles/fixture'+i;
    redirects[link]=row.link;
    return {...row,link};
  });
  write('fixtures/feeds.json',wrapped);
  assert.match(run(),/"unresolved redirect":1/);
  write('fixtures/redirects.json',redirects);
  assert.match(run(),/"created":1,"updated":0/);
  const read=file=>JSON.parse(fs.readFileSync(path.join(root,'intelligence/data/'+file+'.json')));
  const record=read('articles').articles[0];
  assert.deepEqual(new Set(record.sources.map(s=>s.url)),new Set(feed.map(i=>i.link)));
  for (const row of [...feed,...wrapped]) {
    const id=require('../../backend/news-reader.cjs').articleId(row.link).slice(0,16);
    assert.equal(read('map').map[id],record.slug);
  }
  assert.match(run(),/"created":0,"updated":0/);
  assert.equal(read('articles').articles.length,1);
});

test('a moving feed must not silently replace the observation in an unchanged published brief',t=>{
  const {root,run,write,articles}=publisherFixture(t);
  const previous=articles.find(r=>r.slug.startsWith('sterling-'));
  const snapshot=JSON.parse(fs.readFileSync(path.join(root,'fixtures/markets.json')));
  Object.assign(snapshot.quotes['GBPUSD=X'],{price:108.0,changePercent:1.31,asOf:'2026-12-09T06:29:00Z'});
  write('fixtures/markets.json',snapshot);
  fs.writeFileSync(path.join(root,'offline.cjs'),'Date.now=()=>'+(now+3600000)+';globalThis.fetch=()=>{throw Error("offline only")};');
  const output=run();
  assert.match(output,/"created":0,"updated":0,"held":0/);
  const current=JSON.parse(fs.readFileSync(path.join(root,'intelligence/data/articles.json'))).articles.find(a=>a.slug===previous.slug);
  assert.equal(current.updatedAt,previous.updatedAt);
  assert.deepEqual(current.stats,previous.stats);
  assert.deepEqual(current.dataPoints,previous.dataPoints);
  const feed=JSON.parse(fs.readFileSync(path.join(root,'fixtures/feeds.json')));
  feed.push({...feed[0],source:'Independent follow-up',link:'https://example.org/new-source',publishedAt:'2026-12-09T06:35:00Z'});
  write('fixtures/feeds.json',feed);
  assert.match(run(),/"created":0,"updated":1,"held":0/);
  const next=JSON.parse(fs.readFileSync(path.join(root,'intelligence/data/articles.json'))).articles.find(a=>a.slug===previous.slug);
  assert.equal(next.publishedAt,previous.publishedAt);
  assert.equal(next.stats[0].price,108);
  assert.equal(next.sources.length,3);
  assert.equal(next.updatedAt,new Date(now+3600000).toISOString());
});
