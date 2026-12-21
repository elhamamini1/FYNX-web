'use strict';
// Offline checks use the publisher's committed daily histories. Optional snapshots
// exercise the delayed option chain without redistributing vendor data.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const A = require('../assets/js/terminal/monitor-core.js');
const series = symbol => require('../assets/data/research/bars/' + symbol + '-D1.json')
  .bars.map(b => [b.time.slice(0,10), b.close]);
const eur = series('EURUSD'), gbp = series('GBPUSD');
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-9, a+' vs '+b);

test('monitor accepts strictly ordered observations and does not guess at corrupt history', () => {
  assert.equal(A.history({history:eur}),eur);
  for (const q of [null, {}, {history:[eur[0],eur[0]]}, {history:[eur[1],eur[0]]},
    {history:[[eur[0][0],null]]}, {history:[[null,eur[0][1]]]}]) assert.deepEqual(A.history(q),[]);
  assert.equal(A.risk(A.common(eur,[]),21),null);
});

test('pair analytics use only matching dates and match direct return and drawdown calculations', () => {
  const n = 63, history = A.common(eur,gbp.slice(0,-1)), result = A.risk(history,n);
  const days = result.points;
  assert.equal(days.length,n+1);
  assert.ok(days.at(-1)[0] < gbp.at(-1)[0]);
  const euro = new Map(eur), pound = new Map(gbp);
  for (const [d,a,b] of days) {
    assert.equal(euro.get(d), a);
    assert.equal(pound.get(d), b);
  }
  const changes = k => days.slice(1).map((r,i)=>100*(r[k]-days[i][k])/days[i][k]);
  const sum = a => a.reduce((s,v)=>s+v,0);
  const center = a => a.map(v=>v-sum(a)/a.length);
  const x = center(changes(1)), y = center(changes(2));
  const dot = (x,y) => sum(x.map((v,i)=>v*y[i]));
  near(result.corr, dot(x,y)/Math.sqrt(dot(x,x)*dot(y,y)));
  near(result.beta, dot(x,y)/dot(y,y));
  near(result.sigma,Math.sqrt(dot(x,x)/(n-1)));
  near(result.dd,Math.min(...days.map((r,i)=>100*(r[1]/Math.max(...days.slice(0,i+1).map(p=>p[1]))-1))));
  near(A.risk(A.common(eur,eur),n).excess,0);
});

test('rotation replay cannot see future returns or invent a closing date', () => {
  const rows = A.common(eur,gbp), end = rows.at(-21)[0], n = 21;
  const points = A.trail(rows,n,end);
  assert.deepEqual(points,A.trail(rows.slice(0,-20),n,end));
  assert.deepEqual(A.trail(rows.slice(0,-21),n,end),[]);
  const rel = i => rows.at(i)[1]/rows.at(i)[2];
  const move = i => 100*(rel(i)/rel(i-n)-1);
  near(points.at(-1).x,move(-21));
  near(points.at(-1).y,move(-21)-move(-26));
});

test('mean-return diagnostic agrees with the Bartlett covariance matrix and rejects missing values', () => {
  const eq = eur.slice(-64).map(x=>x[1]);
  const m = A.evidence(eq,0,eq.length-1);
  const r = eq.slice(1).map((v,i)=>(v-eq[i])/eq[i]);
  const mu = r.reduce((a,b)=>a+b)/r.length;
  let sum = 0;
  for (const [i,a] of r.entries()) for (const [j,b] of r.entries()) {
    sum += (a-mu)*(b-mu)*Math.max(0,1-Math.abs(i-j)/(m.lags+1));
  }
  near(m.mean,mu);
  near(m.t,mu/Math.sqrt(sum/(r.length*(r.length-1))));
  assert.equal(A.evidence([eq[0],null,eq[2]],0,2),null);
  assert.equal(A.evidence(eq,0,1),null);
  assert.equal(A.evidence(eq.map(()=>eq[0]),0,eq.length-1).t,null);
});

test('call comparison retains negation and original source line numbers', () => {
  const statement = 'No guidance was provided.';
  const matches = A.excerpts('\r\n'+statement+'\r\n\r\n'+statement).find(x=>x.topic==='Outlook');
  assert.deepEqual(matches.hits,[{line:2,s:statement},{line:4,s:statement}]);
  assert.ok(A.excerpts('').every(x=>!x.hits.length));
});

test('an unavailable option chain has no invented nodes',()=>{
  assert.deepEqual(A.surface(null,eur.at(-1)[0]),[]);
  assert.deepEqual(A.surface({},eur.at(-1)[0]),[]);
});

const dir = process.env.FYNX_MONITOR_DATA;
if (dir) test('published Cboe nodes match actual strike, side and expiration and reject missing quotes', () => {
  const feed = JSON.parse(fs.readFileSync(path.join(dir,'options.json'),'utf8'));
  const u = feed.underlyings.SPY, today = feed.generatedAt.slice(0,10);
  const slices = A.surface(u,today);
  const slice = slices.find(s=>s.nodes.size);
  assert.ok(slice.date>today);
  const expiry = u.expiries.find(e=>e.date===slice.date);
  for (const [strike,node] of slice.nodes) {
    const side = strike>=u.price?'call':'put';
    const q = expiry.chain.find(r=>r.strike===strike)[side];
    assert.equal(node.side,side);
    assert.equal(node.iv,q.iv*100);
    assert.ok(node.ask>=node.bid && node.bid>0);
  }
  const [k,point] = slice.nodes.entries().next().value;
  delete expiry.chain.find(r=>r.strike===k)[point.side].bid;
  assert.equal(A.surface(u,today).find(s=>s.date===slice.date).nodes.has(k),false);
  assert.ok(!A.surface(u,slice.date).some(s=>s.date===slice.date));
});

function breadthRegression() {
  const source = fs.readFileSync(path.join(__dirname, '../assets/js/terminal/monitor.js'), 'utf8');
  const start = source.indexOf('    function movers()'), end = source.indexOf('    function rotation(', start);
  assert.ok(start >= 0 && end > start);
  const el = (tag, cls, text = '') => ({tag, cls, textContent:text, children:[], style:{}, attrs:{},
    setAttribute(k,v){this.attrs[k]=v;},append(...n){this.children.push(...n);},replaceChildren(...n){this.children=n;}});
  const exec = new Function('ranked','breadthDirection','card','jump','muted','group','el','btn','T','pick','shortOf','percent','full','select','breadthDates','data','bench','rows','n','staleMarket','quotes',
    source.slice(start,end)+'; return movers();');
  function draw(ranked, direction='all', data=ranked) {
    const picked=[];
    const b=exec(ranked,direction,(title,link)=>{const n=el('card','',title);n.append(link);return n;},()=>el('a'),
      text=>el('p','',text),(cls,...kids)=>{const n=el('div',cls);n.append(...kids);return n;},
      el,(_text,cls,click,aria)=>Object.assign(el('button',cls,aria),{click}),
      {heatColor:(_r,v)=>String(v)},id=>picked.push(id),x=>x,x=>String(x)+'%',x=>x,
      (aria,items,value,change)=>Object.assign(el('select','',aria),{items,value,change}), 'all', data, 'UP', ()=>[], 1, ()=>true, {});
    return {b,picked};
  }
  const {b,picked}=draw([{id:'UP',ret:2},{id:'FLAT',ret:0},{id:'DN',ret:-1}]);
  const locate=tag=>b.children.find(n=>n.tag===tag), filter=locate('select');
  const grid=b.children.find(n=>n.cls==='heat'), summary=b.children.find(n=>n.cls==='pair');
  const status=b.children.find(n=>n.attrs.role==='status'), labels=()=>grid.children.map(n=>n.textContent);
  assert.deepEqual(labels(),['Inspect UP','Inspect FLAT','Inspect DN']);
  const previous=grid.children[2].style.backgroundColor;
  filter.change('down'); assert.deepEqual(labels(),['Inspect DN']);
  assert.equal(grid.children[0].style.backgroundColor,previous);
  grid.children[0].click(); assert.deepEqual(picked,['DN']);
  assert.equal(locate('select'),filter);
  assert.equal(status.textContent,'Showing 1 of 3 ranked markets.');
  assert.deepEqual(summary.children.map(n=>n.textContent),['1 rising','1 flat','1 falling']);
  filter.change('flat'); assert.deepEqual(labels(),['Inspect FLAT']);
  filter.change('up'); assert.deepEqual(labels(),['Inspect UP']);
  filter.change('all'); assert.deepEqual(labels(),['Inspect UP','Inspect FLAT','Inspect DN']);
  const empty=draw([{id:'ONLYUP',ret:1}],'down').b;
  assert.equal(empty.children.find(n=>n.attrs.role==='status').textContent,'No ranked markets match this direction.');
  assert.equal(draw([]).b.children.some(n=>n.tag==='select'),false);
  const close=(from,to)=>[[from,1],[to,2]], dates=close('2026-12-18','2026-12-20');
  const sample=[{id:'UP',ret:2,points:dates},{id:'DOWN',ret:-1,points:dates},
    {id:'DIFF',ret:1,points:close('2026-12-17','2026-12-20')},{id:'OTHER',ret:-2,points:close('2026-12-18','2026-12-19')}];
  const m=draw(sample).b, choices=m.children.filter(x=>x.tag==='select'), box=m.children.find(x=>x.cls==='heat');
  const visible=()=>box.children.map(x=>x.textContent);
  choices[1].change('matched'); assert.deepEqual(visible(),['Inspect UP','Inspect DOWN']);
  assert.match(m.children.find(x=>x.attrs.role==='status').textContent,/2 of 2 markets with benchmark dates 2026-12-18 to 2026-12-20/);
  choices[0].change('down'); assert.deepEqual(visible(),['Inspect DOWN']);
  choices[1].change('all'); assert.deepEqual(visible(),['Inspect DOWN','Inspect OTHER']);
  const stale=draw(sample,'all',[{...sample[0],old:true},...sample.slice(1)]).b;
  stale.children.filter(x=>x.tag==='select')[1].change('matched');
  assert.match(stale.children.find(x=>x.attrs.role==='status').textContent,/Benchmark dates unavailable/);
}

test('Terminal Monitor breadth filters direction without changing the board or heat scale', breadthRegression);

test('Terminal correlation ranks board peers against the benchmark, with pair dates', () => {
  const source = fs.readFileSync(path.join(__dirname, '../assets/js/terminal/monitor.js'), 'utf8');
  const start = source.indexOf('    function benchmarkRelationships()'), end = source.indexOf('    function correlation()', start);
  assert.ok(start >= 0 && end > start);
  const render = new Function('el','shortOf','bench','available','A','rows','n','finite','muted','action','state','pick','fmt','group',
    source.slice(start,end)+'; return benchmarkRelationships();');
  const el = (tag,cls,textContent='') => ({tag,cls,textContent,children:[],attrs:{},isConnected:true,
    append(...kids){this.children.push(...kids);},setAttribute(k,v){this.attrs[k]=v;},addEventListener(k,cb){this[k]=cb;}});
  const state={}, selected=[];
  const draw = available => render(el,x=>x,'BASE',available,A,id=>history[id] || [],5,Number.isFinite,
    x=>el('p','',x),(label,click,aria)=>Object.assign(el('button','',label),{click,aria}),state,id=>selected.push(id),
    x=>x.toFixed(2),(cls,kid)=>{const e=el('div',cls);e.append(kid);return e;});
  const d = ['2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-07','2026-12-08','2026-12-09'];
  const values = (moves, offset=0) => { let price = 100; return [100,...moves.map(m => price *= 1+m)].map((p,i)=>[d[i+offset],p]); };
  const history = {
    BASE:values([.02,-.01,.04,-.02,.03,-.015]),
    NEG:values([-.01,.04,-.02,.03,-.015].map(x=>-x),1),
    WEAK:values([.01,.02,.03,-.015,.021,-.025]),
    FLAT:values([0,0,0,0,0,0]), SHORT:values([.01])
  };
  const panel=draw(['BASE','WEAK','NEG','SHORT','FLAT']);
  assert.equal(panel.open,false);
  assert.match(panel.children[0].textContent,/BASE/);
  const table=panel.children.at(-1).children[0], pairs=table.children.slice(1);
  assert.equal(table.children[0].children[2].textContent,'Shared date range');
  assert.deepEqual(pairs.map(x=>x.children[0].children[0].textContent),['NEG','WEAK']);
  assert.equal(pairs[0].children[1].textContent,'-1.00');
  assert.equal(pairs[0].children[2].textContent,'2026-12-02 to 2026-12-09');
  assert.equal(pairs[0].children[0].children[0].aria,'Compare NEG with BASE');
  pairs[0].children[0].children[0].click();
  assert.deepEqual(selected,['NEG']);
  assert.equal(draw(['BASE','WEAK']).open,true);
  panel.open=false; panel.toggle(); assert.equal(state.benchmarkListOpen,false);
  assert.match(draw(['BASE','FLAT','SHORT']).children[1].textContent,/No other board markets/);
});
