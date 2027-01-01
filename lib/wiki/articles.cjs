'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {z} = require('zod');
const {review} = require('./editorial.cjs');
const {catalog} = require('./catalog.cjs');
const {essentials} = require('./essentials.cjs');

const categories = {
  personal: ['Personal finance','Budgeting, saving, borrowing and retirement','wallet'],
  markets: ['Financial markets','Equities, bonds, derivatives and currencies','chart'],
  corporate: ['Corporate finance','Funding, capital structure and working capital','building'],
  economics: ['Economics','Prices, employment, trade and monetary policy','globe'],
  investing: ['Investing','Portfolio construction, valuation and research','pie'],
  banking: ['Banking & lending','Deposits, underwriting and payment systems','bank'],
  accounting: ['Accounting & audit','Financial statements, controls and reporting','book'],
  private: ['Private markets','Venture capital, buyouts and fund economics','case'],
  business: ['Business & strategy','Business models, governance and entrepreneurship','building'],
  mathematics: ['Financial mathematics','Compounding, probability, forecasting and statistics','chart'],
  risk: ['Risk & regulation','Market risk, credit risk, supervision and compliance','shield'],
  insurance: ['Insurance & actuarial science','Coverage, premiums, underwriting and reserves','shield'],
  'real-estate': ['Real estate & infrastructure','Mortgages, property valuation and project finance','building'],
  fintech: ['Digital assets & fintech','Digital banking, blockchain, custody and payments','wallet'],
  public: ['Public finance','Government budgets, taxes, debt and global institutions','bank'],
  specialized: ['Specialized finance','Sustainability, trade finance and emerging fields','globe']
};
const reserved = new Set(['subjects','history','growth-2025','professional','a-z','categories','category','editorial-policy','suggest','search','compare','term','formulas','practice','index','book','country']);
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100);
const line = z.string().min(1).max(3000).refine(s => s.trim() === s && !/[<>\x00-\x1f]/.test(s));
const unique = a => new Set(a.map(x => x.toLowerCase())).size === a.length;
const day = z.iso.date().refine(d => d <= new Date().toISOString().slice(0,10));
const section = z.strictObject({
  heading:line, paragraphs:z.array(line).min(1), citations:z.array(z.int().positive()).min(1),
  formula:line.optional(),
  table:z.strictObject({headers:z.array(line).min(2), rows:z.array(z.array(line)).min(1)})
    .refine(t => t.rows.every(row => row.length === t.headers.length)).optional()
});
const source = z.strictObject({
  publisher:line, title:line, pinpoint:line, date:line.optional(),
  url:z.url({protocol:/^https$/,hostname:z.regexes.domain}).refine(s => {
    const url = new URL(s);
    return !url.username && !url.password && !url.port && !/[\s<>"]/.test(s);
  })
});
const schema = z.strictObject({
  id:slug, slug:slug.refine(s => !reserved.has(s)), title:line, author:line,
  revision:z.int().positive(), updatedAt:z.iso.datetime().refine(d => Date.parse(d) <= Date.now()),
  sourceCheckedAt:day, categories:z.array(z.enum(Object.keys(categories))).min(1).refine(unique),
  aliases:z.array(line).refine(unique), level:z.enum(['Beginner','Intermediate','Professional']),
  definition:line, summary:line, jurisdiction:line, sections:z.array(section).min(4),
  sources:z.array(source).min(1), related:z.array(z.strictObject({
    slug, type:z.enum(['related','broader','narrower','contrasts-with','prerequisite','formula-uses'])
  })).min(1)
});
function validate(article) {
  const a = schema.parse(article);
  const used = new Set(a.sections.flatMap(s => s.citations));
  if (used.size !== a.sources.length || Math.max(...used) !== used.size ||
      !unique(a.sections.map(s => s.heading)) || !unique(a.sources.map(s=>s.url)) ||
      !unique([a.slug,...a.related.map(r=>r.slug)])) throw Error('Check references, headings and relations: '+a.slug);
  return a;
}
const equivalents = {'multiple-on-invested-capital':'multiple-of-invested-capital'};
function registry(preview = false) {
  const dir = path.join(__dirname,'../../content/wiki');
  const all = fs.readdirSync(dir).filter(f=>f.endsWith('.json')).map(file=>{
    const raw = JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'));
    const state = review(raw);
    const article = validate(raw);
    if (file !== article.slug+'.json') throw Error('Slug mismatch: '+file);
    return {...article,state};
  });
  for (const key of ['id','title','slug','definition']) {
    if (!unique(all.map(a=>a[key]))) throw Error('Duplicate Wiki '+key);
  }
  const articles = all.filter(a=>a.state.status === 'published' ||
    (preview && ['draft','verified','approved'].includes(a.state.status)));
  const records = new Map(catalog().map(row=>[row.slug,{...row,categories:[row.category]}]));
  // Short Wiki references sit beside the Map's. A signed article with the same
  // name takes the entry over on publication and keeps the short one as a link.
  for (const t of essentials().values()) {
    if (records.has(t.slug)) throw Error('Already in the Map or a glossary: '+t.slug);
    records.set(t.slug,{id:'wiki:'+t.slug,slug:t.slug,title:t.title,definition:t.definition,level:t.level,aliases:t.aliases,
      category:t.category,categories:[t.category],subcategory:'Everyday finance words',related:t.related,href:t.href,source:'Wiki Dictionary',
      body:[t.how,t.why,t.example,t.watch].join(' '),example:t.example,links:[]});
  }
  for (const t of essentials().values()) for (const s of t.related) if (!records.has(s)) throw Error('Broken relation: '+t.slug+' > '+s);
  const known = new Set([...records.keys(), ...all.map(a=>a.slug)]);
  for (const a of all) for (const edge of a.related) {
    if (!known.has(edge.slug)) throw Error('Broken relation: '+edge.slug);
  }
  for (const a of articles) {
    const key = equivalents[a.slug] || a.slug;
    const old = records.get(key);
    a.links = old ? [{href:old.href,source:old.source},...old.links] : [];
    if (old) records.delete(key);
    const {id,slug,title,definition,level,categories,links} = a;
    records.set(slug,{id,slug,title,definition,level,categories,category:categories[0],links,
      aliases:[...new Set([...a.aliases,...(old ? [old.title,...old.aliases] : [])])],
      href:'/wiki/'+slug, source:'FYNX Wiki', subcategory:'In depth', related:a.related.map(r=>r.slug),
      body:[a.summary,a.jurisdiction,...a.sections.flatMap(s=>[s.heading,...s.paragraphs,s.formula])].join(' ')});
  }
  return {articles,records,counts:all.reduce((counts,a)=>{
    counts[a.state.status]=(counts[a.state.status]||0)+1;
    return counts;
  },{})};
}
module.exports = {categories,validate,registry};
