'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
function fixtureCheck(factory, eq) {
 const fixtures=[[1,2,3],[-1,-2,-3],[0,0,0],[1],[-1],[0],[],[null,NaN,Infinity,0,2,-3],[8,7,6,5,4,3,2,1,-1,-2,-3,-4,-5,-6,-7,-8],[1,1,-1,-1,0],[0,-1,-2,4]];
 for(let i=0;i<40;i++) fixtures.push(Array.from({length:i%19},(_,j)=>((i*13+j*7)%21)-10));
 let checks=0;
 for(const xs of fixtures) for(const plus of [false,true]){
 const ids=xs.map((_,i)=>"S"+i), quotes=Object.fromEntries(ids.map((id,i)=>[id,{changePercent:xs[i],vol20:2}]));
 const host={children:[],append(...xs){this.children.push(...xs)}};
 const el=(tag,cls="",value="")=>({tag,cls,value,children:[],append(...xs){this.children.push(...xs)}});
 let summary="",emptyText="",picked=null;
 const f=factory({S:{},D:()=>({movers:ids}),el,finite:Number.isFinite,signed:x=>String(x),tone:()=>"",tk:x=>x,panel:()=>host,setText:(_,v)=>summary=v,rowButton:(cls,click)=>Object.assign(el("button",cls),{click}),empty:(_,s)=>emptyText=s,shortOf:x=>x,nameOf:x=>x,quoteFor:x=>quotes[x],universe:x=>x,focusOn:x=>picked=x,marketFooter:plus?()=>{}:undefined});
 f.renderMovers();
 const valid=ids.filter(id=>Number.isFinite(quotes[id].changePercent));
 const up=valid.filter(id=>quotes[id].changePercent>0).sort((a,b)=>quotes[b].changePercent-quotes[a].changePercent);
 const down=valid.filter(id=>quotes[id].changePercent<0).sort((a,b)=>quotes[b].changePercent-quotes[a].changePercent).reverse();
 const groups=host.children[0]?.children??[];
 const actual=groups.map(g=>g.children.filter(c=>c.tag==="button").map(c=>c.children[0].value));
 const expected=valid.length?[plus?up:up.slice(0,6),plus?down:down.slice(0,6)]:[];
 eq(actual,expected,"sign/order/limit");checks++;
 eq(summary,valid.length?`${up.length} up · ${down.length} down`:"","counts");checks++;
 eq(Boolean(emptyText),!valid.length,"empty status");checks++;
 const first=groups.flatMap(g=>g.children.filter(c=>c.tag==="button"))[0];
 if(first){first.click();eq(picked,first.children[0].value,"focus action");checks++;}
 if(valid.length){eq(groups.map(g=>g.children[0].value),["GAINERS","LOSERS"],"labels");checks++;}
 eq(ids.map(id=>quotes[id].changePercent).map(String),xs.map(String),"input unchanged");checks++;
 }
 return checks;
}
test('shared Terminal movers show only actual gainers and losers, in both tiers',()=>{
 const window={}; vm.runInNewContext(readFileSync(path.join(__dirname,'../assets/js/terminal/market-panels.js'),'utf8'),{window});
 fixtureCheck(window.FynxMarketPanels,(a,b,label)=>assert.equal(JSON.stringify(a),JSON.stringify(b),label));
});
