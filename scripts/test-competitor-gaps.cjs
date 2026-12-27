'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {groups}=require('../assets/js/public-sections.js');
const R=require('../assets/js/content-relevance.js');
const topics=require('../content/topic-sections.cjs');
const P=require('../assets/js/puzzles.js');
const examples=[["asean-business","ASEAN trade talks focus on regional investment"],["credit-unions","Credit unions report loan growth"],["bank-regulation","Bank regulators propose new capital requirements"],["payments-industry","Payment networks invest in instant payments"],["mortgage-origination","Mortgage applications fall as lending costs rise"],["mortgage-servicing","Mortgage servicing rights change hands"],["financial-fraud","Bank fraud alerts warn of account takeover scams"],["cfo-briefing","CFOs rethink cash management and capital spending"],["medicare","Medicare enrollment policy changes for beneficiaries"],["inflation-prices","Consumer price index rises in latest inflation report"]];
test('new desks have unique menu routes, guides, and relevant headline filters',()=>{
 for(const [id,title] of examples){
   const entries=groups.flatMap(g=>g.entries).filter(e=>e.path==='/news/'+id);
   assert.equal(entries.length,1,id);assert.equal(entries[0].build,true,id);
   assert.equal(topics[id].points.length,3,id);assert.equal(topics[id].terms.length,4,id);
   assert.ok(topics[id].sources.length&&topics[id].tools.length,id);
   assert.equal(R.accepts(title,id),true,id);
   assert.equal(R.accepts('Basketball team wins playoffs',id),false,id);
 }
});
test('original word-search puzzles are reproducible, have valid straight-line placements and unique words',()=>{
 for(let seed=0;seed<100;seed++){
   const p=P.wordSearch(seed);assert.deepEqual(p,P.wordSearch(seed));assert.equal(p.grid.length,100);
   assert.match(p.grid.join(''),/^[A-Z]{100}$/);
   assert.equal(p.placements.length,6);assert.equal(new Set(p.placements.map(w=>w.answer)).size,6);
   for(const {answer,cells} of p.placements){
     assert.equal(cells.map(i=>p.grid[i]).join(''),answer);
     const points=cells.map(i=>[Math.floor(i/10),i%10]);
     const [dy,dx]=[points[1][0]-points[0][0],points[1][1]-points[0][1]];
     assert.ok(Math.abs(dx)<=1&&Math.abs(dy)<=1&&(dy||dx));
     points.forEach(([y,x],i)=>{assert.equal(y,points[0][0]+i*dy);assert.equal(x,points[0][1]+i*dx);});
   }
 }
});
test('cipher is reversible and varies with seed',()=>{
 const distinct=new Set();
 for(let seed=0;seed<100;seed++){
   const p=P.cipherPuzzle(seed);assert.deepEqual(p,P.cipherPuzzle(seed));assert.ok(p.shift>=1&&p.shift<=25);
   assert.equal([...p.encoded].map(c=>String.fromCharCode(65+(c.charCodeAt(0)-65-p.shift+26)%26)).join(''),p.answer);
   distinct.add(p.encoded);
 }assert.ok(distinct.size>10);
});
