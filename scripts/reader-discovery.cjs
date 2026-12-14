'use strict';
// Package only public discovery fields. The reader must still obtain a
// membership decision before it renders comparisons and the reading tools.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
function discovery(data){
  const quotes=new Map(),conflicts=new Set();
  const stories=data.articles.map(row=>{
    for(const q of row.stats||[]){
      const at=Date.parse(q.asOf),old=quotes.get(q.symbol);
      if(q.stale||!Number.isFinite(at)||at>Date.parse(data.generatedAt)+300000||!Number.isFinite(q.price)||q.price<=0||
         !q.source||!q.name||!q.symbol||!['bp','%'].includes(q.unit)||!Number.isFinite(q.day))continue;
      if(old&&old.time===at&&(old.price!==q.price||old.day!==q.day))conflicts.add(q.symbol);
      if(!old||old.time<at)quotes.set(q.symbol,{symbol:q.symbol,name:q.name,price:q.price,priceText:q.priceText,
        time:at,day:q.day,unit:q.unit,month:q.m1,source:q.source,crypto:q.assetClass==='crypto'});
    }
    // Use full URL hashes whenever possible. Resolved feed redirects may
    // instead retain only the original 16-hex ID and article headline.
    const hashes=(row.sources||[]).flatMap(source=>{
      try {
        const url=new URL(source.url);
        return url.protocol==='https:'?[createHash('sha256').update(url.href).digest('hex')]:[];
      }catch{return [];}
    });
    return {title:row.headline,slug:row.slug,at:Date.parse(row.publishedAt),ids:row.articleIds,hashes,
      companies:(row.companies||[]).map(({name,ticker})=>[name,ticker]),markets:row.markets};
  });
  return {stories,quotes:[...quotes.values()].filter(q=>!conflicts.has(q.symbol))};
}
module.exports=function packageDiscovery(out){
  const dir=path.join(out,'intelligence');
  const data=JSON.parse(fs.readFileSync(path.join(dir,'data/articles.json'),'utf8'));
  fs.writeFileSync(path.join(out,'assets/data/reader-discovery.json'),JSON.stringify(discovery(data)));
  // Also update previously generated archive pages. Keep non-navigating
  // provenance in the structured data and leave image licences intact.
  for(const file of fs.readdirSync(dir,{recursive:true})){
    if(!file.endsWith('.html'))continue;
    const name=path.join(dir,file),html=fs.readFileSync(name,'utf8');
    if(!html.includes('class="fx-sources"'))continue;
    const updated=html.replace(/<ul class="fx-sources">[\s\S]*?<\/ul>/g,block=>
      block.replace(/<a\b[^>]*\bhref="https?:[^"]*"[^>]*>([\s\S]*?)<\/a>/g,'<span>$1</span>'))
      .replace(/<br><span>Original reporting: [^<]+<\/span><\/p>/g,'</p>')
      .replace(/<figcaption>Context image · /g,'<figcaption>Illustrative photo · ');
    if(updated!==html)fs.writeFileSync(name,updated);
  }
};
module.exports.discovery=discovery;
