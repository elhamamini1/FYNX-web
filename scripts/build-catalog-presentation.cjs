'use strict';
// Refresh factual catalog copy while retaining the directory's released layout.
const fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const groups=require('../content/company-products.cjs'),{esc}=require('./product-seo-content.cjs');
function build(root=path.resolve(__dirname,'..')){
 fs.writeFileSync(path.join(root,'assets/js/company-products-data.js'),'/* Generated from content/company-products.cjs. */\nwindow.FynxCompanyProducts = '+JSON.stringify(groups, (key,value)=>key==='href' && value.startsWith('/') ? value.replace(/\.html(?=[?#]|$)/,'') : value).replace(/</g,'\\u003c')+';\n');
 const file=path.join(root,'products.html');let html=fs.readFileSync(file,'utf8');const added=require('./build-company-products.cjs').cards(groups.filter(group=>group.id==='more-tools'));
 const marker='<!-- extended-tools -->';
 html=html.replace(/<!-- extended-tools -->[\s\S]*?<!-- extended-tools -->/,'');
 // A full catalog rebuild may have already emitted this group without markers.
 html=html.replace(/<section class="fp-group" data-product-group id="products-more-tools"[^>]*>[\s\S]*?<\/section>/,'');
 // The long tools group runs across the page below the columns, so it never becomes one tall column.
 const at=html.indexOf('<section class="fp-directory-end">');
 if(!html.includes('id="products-business"') || at<0)throw Error('Missing product sections');
 html=html.slice(0,at)+marker+added+marker+html.slice(at);
 const dom=new JSDOM(html,{includeNodeLocations:true}),edits=[];
 for(const item of groups.flatMap(g=>g.items)){
  const li=[...dom.window.document.querySelectorAll('[data-product-item]')].find(li=>li.querySelector('.fp-item-title')?.firstChild?.textContent.trim()===item.name);
  if(!li)throw Error('Missing catalog product: '+item.name);
  const description=li.querySelector('.fp-description'),d=dom.nodeLocation(description);edits.push({start:d.startTag.endOffset,end:d.endTag.startOffset,text:esc(item.description)});
  const status=li.querySelector('.fp-status');if(status){const s=dom.nodeLocation(status);edits.push({start:s.startOffset,end:s.endOffset,text:item.status?`<span class="fp-status">${esc(item.status)}</span>`:''});}
  else if(item.status)edits.push({start:d.startOffset,end:d.startOffset,text:`<span class="fp-status">${esc(item.status)}</span>`});
 }
 for(const e of edits.sort((a,b)=>b.start-a.start))html=html.slice(0,e.start)+e.text+html.slice(e.end);
 fs.writeFileSync(file,html);dom.window.close();console.log(`Catalog descriptions and availability refreshed for ${groups.flatMap(group=>group.items).length} entries.`);
}
module.exports={build};if(require.main===module)build();
