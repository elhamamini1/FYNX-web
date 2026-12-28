'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const M=require('../../assets/js/desk/intelligence-tools-core.js');
const D=require('../../assets/js/desk/common.js');
const registry=require('../../content/intelligence-pages.cjs');
const sections=require('../../assets/js/public-sections.js').groups.flatMap(g=>g.entries);
const products=require('../../content/company-products.cjs').flatMap(g=>g.items);
const data=require('../../assets/data/company-identifiers.json');
const root=path.resolve(__dirname,'../..');
const source=f=>fs.readFileSync(path.join(root,f),'utf8');

test('Each research page has one canonical section, its product link, real controls and local resources',()=>{
 const catalog=require('../../assets/resource-index.json');
 const routes=require('../../assets/config/url-routes.json');
 const seen=new Set();
 for(const p of registry){
   assert.ok(!seen.has(p.href)); seen.add(p.href);
   for(const matches of [sections.filter(e=>e.path===p.href),products.filter(e=>e.href===p.href),catalog.filter(e=>e.url===p.href)])
     assert.equal(matches.length,1,p.href);
   const page=source(p.file);
   assert.equal(routes['/'+p.file],p.href);
   assert.ok(page.includes('id="desk-tool"'));
   assert.ok(page.includes('<h1>'+p.name+'</h1>'));
   assert.ok(page.includes('href="'+p.href+'" aria-current="page"'));
   assert.match(page,/<(?:form|input|select|textarea)\b/);
   for(const [,name] of page.matchAll(/(?:src|href)="\/(assets\/[^?#"]+)(?:\?[^"]+)?"/g))
     assert.ok(fs.existsSync(path.join(root,name)),name);
 }
 const hub=source('research/market-intelligence.html');
 const cards=[...hub.matchAll(/class="mi-card"[^>]*?href="([^"]+)"/g)].map(m=>m[1]);
 assert.ok(cards.length>=40);
 assert.equal(new Set(cards).size,cards.length);
 for(const p of registry.slice(1)) assert.ok(cards.includes(p.href),p.href);
 for(const url of cards.filter(u=>u[0]==='/')){
   const f=url.substring(1).split(/[?#]/)[0];
   assert.ok(fs.existsSync(path.join(root,f+(f.endsWith('/')?'index.html':'.html'))),url);
 }
});

test('SEC lookup preserves all share classes, exchange limitations and unrecognized queries',()=>{
 assert.ok(data.data.length>5000);
 const rows=[[11,'One, Inc','TEST','NYSE'],[11,'One, Inc','TEST.B','OTC'],[12,'Test Related','TESTC',null]];
 const [a,b,c,d,e]=M.identifiers(rows,'TEST,0000000011,test-b,unknown,related,test');
 assert.equal(a.matches.length,1); assert.equal(b.matches.length,2);
 assert.equal(c.matches[0][2],'TEST.B');assert.deepEqual(d.matches,[]);
 assert.equal(e.matches[0][0],12);
 assert.equal(M.identifiers(rows,'11','NYSE')[0].matches.length,1);
 assert.equal(M.identifiers(rows,'','Unknown')[0].matches.length,1);
 assert.throws(()=>M.identifiers(rows,Array.from({length:101},(_,i)=>i).join(',')));
 const byId=M.identifiers(data.data,'0001652044')[0];
 assert.deepEqual(byId.matches,data.data.filter(r=>r[0]===1652044));
});
test('Breadth excludes absent prices and groups industries by the selected sector',()=>{
 const stocks=[{sector:'A',industry:'One',cap:10,change:0},{sector:'A',industry:'Two',cap:20,change:2},
 {sector:'A',industry:'Two',cap:null,change:null},{sector:'B',industry:'One',cap:null,change:null}];
 const [a,b]=M.industries(stocks);
 assert.equal(a.count,3);assert.equal(a.observed,2);assert.equal(a.change,1);
 assert.equal(a.cap,30);assert.equal(a.up,1);assert.equal(b.cap,null);assert.equal(b.change,null);
 assert.equal(M.industries(stocks,'A')[0].name,'Two');
});

test('Document comparison handles repeated phrases, duplicate lines, literal punctuation and moved paragraphs',()=>{
 const [m,n]=M.compare('Margin + margin\r\nMargin + margin\nA.B','a.b\nMARGIN   + margin\nmargin - margin\naxb','margin, A.B, MARGIN');
 assert.equal(m.old,4);assert.equal(m.current,4);
 assert.deepEqual(m.added.map(x=>x.line),[3]);assert.equal(m.removed.length,1);
 assert.equal(n.current,1);assert.equal(n.added.length,0);
 assert.throws(()=>M.compare('', 'doc', 'a'));
 assert.throws(()=>M.compare('doc','doc','   '));
 assert.throws(()=>M.compare('abc\0','a','b'));
 assert.ok(D.csv([['=1+1','@field']]).startsWith("'=1+1,'@"));
});

test('Private equity mark, gross multiple, covenant headroom and exit floor',()=>{
 const rows=[['Asset',16,4,40,10,8,30,5,3]];
 const v=M.portfolio(rows,-20,-1);
 assert.equal(v.base,22);assert.equal(v.stressed,12.4);
 assert.equal(v.breaches,1);assert.equal(v.items[0].headroom,-1);
 assert.equal(v.original,26/16);assert.equal(v.moic,(12.4+4)/16);
 const zero=M.portfolio(rows,-100,0);assert.equal(zero.stressed,0);assert.equal(zero.largest,null);
 const two=M.portfolio([...rows,['Other',10,0,100,1,10,0,0,3]],0,0);
 assert.equal(two.largest,100*22/32);assert.equal(two.moic,36/26);
 assert.throws(()=>M.portfolio(rows,0,-9));assert.throws(()=>M.portfolio(rows,0,''));
 assert.throws(()=>M.portfolio([...rows,...rows],0,0));
 assert.throws(()=>M.portfolio([['Name',1,0,101,10,3,1,1,3]],0,0));
});
test('Holdings import supports pasted tabs, comma quoting, UTF-8 BOM and optional template headers',()=>{
 const line=['Line "One", Ltd','1','0','25','20','9','2','1','3'];
 assert.deepEqual(M.parseRows('\uFEFF'+D.csv([M.columns,line])),[line]);
 assert.deepEqual(M.parseRows(['A',...line.slice(1)].join('\t')),[['A',...line.slice(1)]]);
 assert.throws(()=>M.parseRows('"Oops,1,2,3'));
 assert.throws(()=>M.portfolio(M.parseRows('A,42'),0,0));
});
test('Power economics handle zero discount, units, excess energy, and independent discounted cash flow',()=>{
 const x={'IT capacity':1,'Average load':50,PUE:2,'Grid price':40,'Grid intensity':500,'Plant size':2,'Capacity factor':100,
 'Capital cost':400,'Fixed cost':10,'Variable cost':5,Life:10,'Discount rate':0};
 const r=M.power(x);assert.equal(r.energy,8760);assert.equal(r.output,17520);assert.equal(r.excess,8760);
 assert.equal(r.carbon,4380);assert.equal(r.coverage,100);assert.equal(r.opex,107600);
 assert.equal(r.lcoe,187600/17520);assert.equal(r.breakEven,187600/8760);
 assert.equal(r.npv,10*(8760*40-107600)-800000);
 let pv=-800000;
 for(let i=1;i<=10;i++)pv+=r.annual/1.08**i;
 assert.ok(Math.abs(pv-M.power({...x,'Discount rate':8}).npv)<1e-6);
 assert.throws(()=>M.power({...x,PUE:0.9}));assert.throws(()=>M.power({...x,Life:2.5}));
 assert.throws(()=>M.power({...x,'Grid price':''}));assert.throws(()=>M.power({...x,'Capacity factor':0}));
});
test('Combined regions include member headlines without changing the edition list',()=>{
 const L=require('../../assets/js/local-news.js');
 for(const [title,key,want] of [['Sydney train strike','asia-pacific',true],['Bank of Japan raises rates','asia-pacific',true],
   ['Tunis and Cairo strengthen trade ties','mena',true],['Morocco opens new rail route','mena',true],['Bank of Japan raises rates','mena',false]]){
   assert.equal(L.accepts({title,url:'https://example.com/story'},'region-'+key),want,title);
 }
 for(const k of ['asia-pacific','mena']){
   const r=L.find('region-'+k);assert.ok(r.members.length>=20);
   assert.equal(new Set(r.members).size,r.members.length);
   assert.ok(source('news/region-'+k+'.html').includes('data-local-news="region-'+k+'"'));
 }
});
