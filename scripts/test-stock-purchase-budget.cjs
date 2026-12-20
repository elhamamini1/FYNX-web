'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const file=path.join(__dirname,'../assets/js/stock-purchase-budget.js');
const api=fs.existsSync(file)?require(file):{};
test('the stock page provides a separate whole-share budget form',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../tools/stock.html'),'utf8');
 a.match(html,/id="stock-budget-form"/);
 a.match(html,/stock-purchase-budget\.js\?v=/);
 a.match(html,/id="stock-budget-status" role="status"/);
});
for(const [n,args,out] of [
 ['1500 USD at 10 USD',['1500','10'],[150n,150000000000n,0n]],
 ['fixed fee and leftover',['1500','10','1'],[149n,149100000000n,900000000n]],
 ['exact decimal whole-share boundary',['0.30','0.1'],[3n,30000000n,0n]],
 ['sub-cent price',['0.01','0.00333334'],[2n,666668n,333332n]],
 ['fee leaves no whole shares',['10','10','1'],[0n,0n,1000000000n]],
 ['fee exceeds cash',['5','1','6'],[0n,0n,500000000n]],
]){
 test(n,()=>{const r=api.estimate(...args);a.deepEqual([r.shares,r.spend,r.left],out);});
}
for(const [args,error] of [[['0','1'],'cash'],[['1.001','1'],'cash'],[['1','0'],'price'],[['10','0.000000001'],'price'],[['10','1','-0.5'],'fee'],[['10','1',null],'fee']]){
 test('rejects invalid '+error+': '+args.join('/'),()=>a.deepEqual(api.estimate(...args),{error}));
}
test('formats exact dollars without rounding away positive cash',()=>{
 a.equal(api.dollars(333332n),'$0.00333332');a.equal(api.dollars(100000000000n),'$1,000.00');
});

test('extra cash for at least one more share rounds up to a cent and includes one fee',()=>{
 for(const [args,want] of [
   [['1500','10'],1000000000n],
   [['1500','10','1'],100000000n],
   [['0.30','0.10'],10000000n],
   [['0.01','0.00333334'],1000000n],
   [['5','1','6'],200000000n],
   [['10','10','1'],100000000n],
   [['0.01','0.02000001'],2000000n],
   [['0.01','0.00000001'],1000000n],
 ]){
   a.equal(api.estimate(...args).extraCash,want);
 }
});
test('whole-share budget extra cash clears when inputs change',()=>{
 const source=fs.readFileSync(file,'utf8');
 const vm=require('node:vm');
 const nodes=Object.fromEntries(['form','cash','price','fee','result','status','shares','spend','left','extra'].map(key=>
   [key,{handlers:{},value:'',textContent:'',attr:{},addEventListener(k,fn){this.handlers[k]=fn;},
     removeAttribute(k){delete this.attr[k];},setAttribute(k,v){this.attr[k]=v;}}]));
 const node=id=>nodes[id.slice('stock-budget-'.length)];
 nodes.cash.value='1500';nodes.price.value='10';nodes.fee.value='1';
 vm.runInNewContext(source,{document:{getElementById:node}});
 nodes.form.handlers.submit({preventDefault(){}});
 a.equal(nodes.extra.textContent,'$1.00');
 a.match(nodes.status.textContent,/Extra cash to fit at least one more share: \$1\.00/);
 nodes.form.handlers.input();
 a.equal(nodes.extra.textContent,'');
 a.equal(nodes.result.hidden,true);
});
