'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const R = require('../../assets/js/desk/reconciliation-core.js');
const fragment = require('../../content/reconciliation.cjs');
const source = name => readFileSync(join(__dirname,'../../assets/js/desk',name+'.js'),'utf8');
function ledger(text, code='USD') {
  const p = R.parse(text);
  return R.ledger(p,p,code);
}
test('Pastes accept tabs or quoted CSV, preserve literal IDs and correctly index multiline records',()=>{
  const parsed = R.parse('\uFEFFCurrency,Net Amount,"Transaction ID",note\r\nusd,"(1,234.50)","  0001  ","a\r\nb"\r\nUSD,+1.2,"x""yz",\r\n');
  assert.deepEqual([parsed.key,parsed.amount,parsed.currency],[2,1,0]);
  const rows = R.ledger(parsed,parsed,'USD');
  assert.equal(rows.total,-123330n);
  assert.deepEqual(rows.records.get('0001'),[{line:2,value:-123450n}]);
  assert.deepEqual(rows.records.get('x"yz'),[{line:4,value:120n}]);
  const sheet = R.parse('TEST\t1,000.00\nID\t-20',false);
  assert.equal(R.ledger(sheet,sheet,'USD').total,98000n);
});
test('Invalid amounts, currency, column counts and header assumptions stop comparison before totals',()=>{
  for (const invalid of ['','  ','$100','1e2','(-1)','2.000','1,23.00','NaN','--3','+']) assert.equal(R.decimal(invalid),null);
  assert.throws(()=>R.parse('u,2\nv,3'),/header setting/);
  assert.throws(()=>R.parse('id,amt\nq,"5'),/quote on line 2/);
  assert.throws(()=>R.parse('id,amt\nq,"5"x'),/quotes on line 2/);
  assert.throws(()=>R.parse('id,amt\nq,2,3'),/2 columns on line 2/);
  assert.throws(()=>R.parse('id,amt\n'+'x,1\n'.repeat(5001)),/5,000/);
  assert.throws(()=>R.parse('id,amt\n'+'x'.repeat(1000000)),/million/);
  const parsed = R.parse('id,amt\nq,18');
  assert.throws(()=>R.ledger(parsed,{key:0,amount:0,currency:-1},'USD'),/distinct/);
  assert.throws(()=>ledger('id,amt\n,18'),/ID on line 2/);
  assert.throws(()=>ledger('id,amt\n"hello\nthere",18'),/ID on line 2/);
  assert.throws(()=>ledger('id,amt\nq,'),/amount on line 2/);
  assert.throws(()=>ledger('id,amt,ccy\nq,10,USD\nr,1,EUR'),/Currency on line 3/);
});
test('Comparison uses signed exact minor units, inclusive tolerance and case-sensitive keys',()=>{
  const a = ledger('id,amt\nA,-0.01\nb,9007199254740993.11\nC,10\n01,1\n12,5');
  const b = ledger('id,amt\nA,-0.01\nb,9007199254740993.12\nC,9.98\n1,1\n12,5\nc,10');
  const result = R.compare(a,b,1n);
  assert.deepEqual(result.rows.map(r=>r.status),['matched','tolerated','mismatch','left','matched','right','right']);
  assert.equal(result.difference,-999n);
  assert.equal(result.exceptions,4);
  assert.equal(R.money(result.rows[1].delta),'-0.01');
  assert.equal(R.money(result.rows[1].left[0].value,true),'9,007,199,254,740,993.11');
  assert.deepEqual(R.filter(result.rows,'exceptions',' C ').map(r=>r.id),['C','c']);
  assert.deepEqual(R.filter(result.rows,'mismatch','').map(r=>r.id),['C']);
  assert.throws(()=>R.compare(a,b,-1n),/nonnegative/);
});
test('Equal ledger totals cannot hide repeated IDs and unpaired rows retain independent line numbers',()=>{
  const result = R.compare(ledger('id,amount\nA,4\nA,2\nB,3'),ledger('id,amount\nB,1\nA,6\nB,2'),0n);
  assert.equal(result.exceptions,2);
  assert.equal(result.difference,0n);
  for (const row of result.rows) {
    assert.equal(row.status,'duplicate');
    assert.equal(row.delta,null);
  }
  const data = R.exportRows(result.rows,'USD',0n);
  assert.equal(data.length,7);
  assert.deepEqual(data[1].slice(4),[2,'4.00','','','']);
  assert.deepEqual(data[3].slice(4),['','',3,'6.00','']);
});

function mount(t) {
  const dom = new JSDOM('<main class="md">'+fragment+'</main>',{runScripts:'outside-only',url:'https://fynxnews.com/research/reconciliation'});
  const w=dom.window;
  t.after(()=>w.close());
  const requests=[], downloads=[];
  w.fetch = (...args)=>requests.push(args);
  for (const script of ['common','reconciliation-core']) w.eval(source(script));
  w.FynxDesk.download = (name,text)=>downloads.push({name,text});
  w.eval(source('reconciliation'));
  const get = id=>w.document.getElementById('rc-'+id);
  const enter = (id,value)=>{
    get(id).value=value;
    get(id).dispatchEvent(new w.Event(get(id).tagName==='SELECT'?'change':'input'));
  };
  return {w,get,enter,requests,downloads};
}
test('Browser shows exceptions first, exports filtered rows safely, invalidates stale results and clears on navigation',t=>{
  const {w,get,enter,requests,downloads} = mount(t);
  enter('left','ID,Amount\nA,12.34\n=1+2,3.50\nB,9\nB,5');
  enter('right','Amount\tReference\n12.35\tA\n8\tB\n5\t<img>');
  enter('tolerance','0.01');
  get('compare').click();
  assert.equal(get('results').hidden,false);
  assert.match(get('status').textContent,/1 of 4/);
  assert.equal(get('list').querySelector('tbody').rows.length,3);
  assert.equal(get('list').querySelector('img'),null);
  assert.equal(get('filter').value,'exceptions');
  enter('search','=1');
  get('export').click();
  assert.match(downloads[0].text,/'=1\+2,Only in A,USD,0.01,3,3.50/);
  assert.doesNotMatch(downloads[0].text,/Duplicate ID/);
  assert.equal(w.localStorage.length+w.sessionStorage.length+requests.length,0);
  assert.equal(w.location.search,'');
  enter('left-amount','0');
  assert.equal(get('results').hidden,true);
  assert.equal(get('export').disabled,true);
  get('compare').click();
  assert.match(get('status').textContent,/distinct/);
  w.dispatchEvent(new w.Event('pagehide'));
  for(const id of ['left','right','search']) assert.equal(get(id).value,'');
  for(const id of ['list','summary','status','left-key','right-key']) assert.equal(get(id).textContent,'');
});
test('Browser catches malformed inputs, processes 5,000 rows and exports every filtered page',t=>{
  const {get,enter,downloads} = mount(t);
  enter('code','U1');
  get('compare').click();
  assert.match(get('status').textContent,/currency code/);
  enter('code','eur');
  enter('tolerance','-1');
  get('compare').click();
  assert.match(get('status').textContent,/nonnegative/);
  enter('tolerance','0');
  const input = Array.from({length:5000},(_,i)=>'abc'+i+',1.00').join('\n');
  enter('left',input);
  enter('right',input);
  get('left-header').click();
  get('right-header').click();
  get('compare').click();
  assert.equal(get('filter').value,'all');
  assert.equal(get('list').querySelector('tbody').rows.length,25);
  get('next').click();
  assert.match(get('range').textContent,/26–50 of 5,000/);
  get('export').click();
  assert.equal(downloads[0].text.trim().split('\r\n').length,5001);
  enter('search','absent');
  assert.equal(get('export').disabled,true);
  get('clear').click();
  assert.equal(get('code').value,'USD');
  assert.equal(get('results').hidden,true);
});
