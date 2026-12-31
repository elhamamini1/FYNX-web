window.FynxExercises=(()=>{
 const D=window.FynxDesk,{el,link}=D,A=window.FynxAcademy,L=window.FynxLabs;
 const text=t=>el('p',null,t),note=t=>el('p',{class:'muted small'},t),btn=(label,onclick)=>el('button',{class:'secondary',type:'button',onclick},label),row=(...x)=>el('div',{class:'actions'},...x),box=(title,...x)=>el('details',null,el('summary',null,title),...x);
 const pretty=v=>Number.isFinite(v)?v.toLocaleString(undefined,{maximumFractionDigits:5}):'Undefined';
 function input(label,initial,type='number'){const e=el('input',{type,step:'any',value:initial});return [el('label',null,label,e),e];}
 function panel(labels,initial,compute){
   const form=el('form',{class:'fv'}),output=el('div',{role:'status'}),fields=initial.map((x,i)=>input(labels[i],x,typeof x==='number'?'number':'text'));
   function run(){
    try{const values=fields.map(([,e])=>{if(!e.value.trim())throw Error('Complete every field.');return e.type==='number'?e.valueAsNumber:e.value;});
      output.replaceChildren(...compute(...values));
    }catch(e){output.replaceChildren(note(e.message));}
   }
   form.append(el('div',{class:'fv-fields'},fields.map(f=>f[0])),row(el('button',{type:'submit',class:'primary'},'Calculate'),btn('Reset',()=>{form.reset();run();})),output);
   form.onsubmit=e=>{e.preventDefault();run();};run();return form;
 }
 function caseView(c){
   const [label,x]=input(c.label,c.initial),[answer,y]=input('Your answer · '+c.result,''),feedback=el('p',{role:'status'});
   const calc=()=>{
    const v=x.valueAsNumber;
    if(!Number.isFinite(v)||Math.abs(v)>1e6||(!['claim','cycle'].includes(c.id)&&v<0)||(['terminal','utility','hedge','policy','attrib','distress','control','flex','wacc','books'].includes(c.id)&&v>100)||c.id==='terminal'&&v>=10||c.id==='utility'&&v>=100)throw Error('Check the range and keep discount rates above perpetual growth.');
    const result=c.compute(v);
    if(!Number.isFinite(result))throw Error('The denominator must be positive.');
    return result;
   };
   function check(show){try{const r=calc();feedback.textContent=(show?'Result':Math.abs(y.valueAsNumber-r)<.011?'Correct':'Try again')+' · '+c.formula+' with x = '+x.value+(show?' gives '+pretty(r):'. Round to two decimals.');}catch(err){feedback.textContent=err.message;}}
   x.oninput=()=>{feedback.textContent='';y.value='';};
   return el('div',{class:'fv'},el('div',{class:'fv-fields'},label,answer),row(btn('Check answer',()=>check(false)),btn('Show calculation',()=>check(true)),btn('Reset',()=>{x.value=c.initial;x.oninput();})),feedback,row(link('Open in model',c.href),link(...A.sources[c.ref],true)));
 }
 // Marking a step redraws the course. Keep its memo only in this page
 // instance and never add it to the shared progress or account record.
 const memos=new Map();
 function attach(view,p){
   const memo=el('textarea',{'aria-label':'Decision memo',rows:6,style:'width:100%'});
   memo.value=memos.get(p.id)||'';
   memo.oninput=()=>memos.set(p.id,memo.value);
   view.querySelector('.dk-steps li:last-child details').append(note('This text stays on the open page. Download it before reloading or leaving.'),memo,row(btn('Download memo',()=>D.download('FYNX-'+p.id+'.txt',p.title+'\n'+memo.value)),btn('Print assignment',()=>window.print())));
   if(['corporate','valuation','philosophies'].includes(p.id))view.append(video(p.id==='philosophies'?'practice':p.id));
 }
 function video(id){
   const path='/assets/media/academy/'+id;
   const e=el('video',{controls:true,preload:'none',playsinline:true,style:'width:100%',src:path+'.mp4','aria-label':id+' walkthrough'},el('track',{kind:'captions',label:'English',srclang:'en',src:path+'.vtt'}));
   const speed=el('select',null,[0.5,0.75,1,1.25,1.5,2].map(n=>el('option',{value:String(n),selected:n===1},n+'×')));
   speed.onchange=()=>{e.defaultPlaybackRate=e.playbackRate=Number(speed.value);};
   e.onratechange=()=>{speed.value=String(e.playbackRate);};
   const key='fynx.academy.'+id;
   e.onloadedmetadata=()=>{const resume=D.store.get(key,0);if(resume>0&&resume<e.duration-1)e.currentTime=resume;};
   e.onpause=()=>D.store.set(key,e.currentTime);e.onended=()=>D.store.set(key,0);
   const chapters=el('div'),transcript=box('Transcript and practice');
   fetch(path+'.json').then(r=>r.json()).then(rows=>{
     for(const [title,time,k] of rows){
       const c=A.cases[k];
       chapters.append(btn(Math.floor(time/60)+':'+String(time%60).padStart(2,'0')+' '+title,()=>{e.onloadedmetadata=null;e.currentTime=time;e.play().catch(()=>{});}));
       transcript.append(el('h4',null,title),...c.body.map(text),caseView(c));
     }
   }).catch(()=>chapters.append(note('Chapter list unavailable. Use the player timeline.')));
   return box('FYNX walkthrough · '+({corporate:'3:30',practice:'2:48',valuation:'4:12'}[id]),note('Original FYNX silent worked examples · fictional figures. Pause to save your place on this browser.'),e,el('label',null,'Playback speed ',speed),chapters,transcript);
 }
 const host=D.$('#modeling');
 if(host&&L){
   const choices=Object.keys(L.specs),select=el('select',{'aria-label':'Distribution'},choices.map(k=>el('option',{value:k},k==='hypgeom'?'Hypergeometric':k==='gumbel'?'Gumbel · extreme value':k)));
   const chart=el('div');
   function explore(){
     const key=select.value,[labels,args,x,example]=L.specs[key];
     chart.replaceChildren(text(example),panel([...labels.split(', '),'Threshold x','Quantile probability'],[...args,x,.95],(...params)=>{
       const q=params.pop(),t=params.pop(),r=L.distribution(key,params,t,q);
       return [text((r.discrete?'Point probability':'Density')+' '+pretty(r.density)+' · P(X ≤ x) '+pretty(r.cdf)+' · Quantile '+pretty(r.quantile)),note('Upper tail '+pretty(1-r.cdf)+'. A density is a height. For a continuous outcome subtract two cumulative probabilities to get an interval probability.')];
     }));
   }
   select.onchange=explore;explore();
   const stats=panel(['Benchmark returns %','Asset returns %'],['1 2 -1 4 2','2 1 -2 5 3'],(x,y)=>{
     const series=a=>a.trim().split(/[\s,]+/).map(Number),r=L.regression(series(x),series(y));
     return [text('Mean '+pretty(r.mean)+'% · Sample deviation '+pretty(r.sd)+' points · Covariance '+pretty(r.cov)+' points² · Correlation '+pretty(r.correlation)),
       text('Intercept '+pretty(r.alpha)+' · Slope '+pretty(r.beta)+' · Slope standard error '+pretty(r.se)+' · t vs zero '+pretty(r.t)),
       note('Residuals in points · '+r.residuals.map(pretty).join(', ')+'. A one-point benchmark move corresponds to the slope in fitted asset points. Standard errors assume independent errors with equal variance. A short sample or perfect fit cannot establish predictability.')];
   });
   const timeline=panel(['First payment ($)','Annual nominal rate %','Annual nominal growth %','Payments (0 = forever)','Advance 1 / arrears 0','Periods per year','Start YYYY-MM-DD'],[1100,10,0,1,0,1,'2026-01-01'],(a,k,g,n,d,f,date)=>{
     if(![0,1].includes(d))throw Error('Use 1 for advance or 0 for arrears.');
     const rows=L.timeline(a,k,g,n,d,f,date);
     return [text('Present value $'+pretty(rows.reduce((s,x)=>s+x[2],0))),...rows.map(([date,cash,pv])=>note(date+' · $'+pretty(cash)+' → $'+pretty(pv)+(n?'':' including all later payments')))];
   });
   const menu=el('select',{'aria-label':'Reading subject'},A.routes.slice(0,3).map(([id,title])=>el('option',{value:id},title))),reading=el('div');
   menu.onchange=()=>reading.replaceChildren(...A.routes.find(r=>r[0]===menu.value)[3].split(' ').map(id=>{
      const c=A.cases[id];return box(c.title,note('FYNX · 28 Dec 2026 · worked study · synthetic inputs'),...c.body.map(text),caseView(c));
   }));menu.onchange();
   const money=box('Three statements · reconcile a sale',panel(['Credit sale ($)','Cash expenses ($)','Collected ($)','Depreciation ($)'],[100,75,60,0],(sales,cost,collected,da)=>{
     if(Math.min(sales,cost,collected,da)<0||collected>sales||sales<=0)throw Error('Check sales and collection amounts.');
     const income=sales-cost-da,cash=collected-cost;
     return [text('Operating profit $'+pretty(income)+' · Margin '+pretty(100*income/sales)+'%'),text('Operating cash $'+pretty(cash)+' · Receivables +$'+pretty(sales-collected)+' · Equipment −$'+pretty(da)),text('Change in assets $'+pretty(cash+sales-collected-da)+' · Change in equity $'+pretty(income)+' · Liabilities unchanged. No tax or financing in this exercise.')];
   }));
   const preference=panel(['Initial wealth ($)','Gain ($)','Loss ($)','Gain probability %','Relative risk aversion (0–5)','Certain final wealth ($)'],[100,60,60,50,1,80],(w,u,d,p,g,certain)=>{
     if(!(w>d&&d>=0&&u>=0&&p>=0&&p<=100&&g>=0&&g<=5&&certain>0))throw Error('Keep final wealth positive in both states. Use 0–100% probability and an aversion coefficient from 0 to 5.');
     const a=w+u,b=w-d,q=p/100,ev=q*a+(1-q)*b,exp=1-g;
     const ce=Math.abs(exp)<1e-6?Math.exp(q*Math.log(a)+(1-q)*Math.log(b)):Math.pow(q*a**exp+(1-q)*b**exp,1/exp);
     if(!Number.isFinite(ce))throw Error('Use smaller wealth amounts.');
     return [text('Expected wealth $'+pretty(ev)+' · Certain equivalent $'+pretty(ce)+' · Risk premium $'+pretty(ev-ce)),
      text(Math.abs(ce-certain)<.005?'Equal utility to the nearest cent.':ce>certain?'The gamble has higher utility.':'The certain amount has higher utility.'),
      note('Utility is wealth raised to 1 − γ divided by 1 − γ, or log wealth when γ = 1. Invert expected utility to find the certain equivalent. Absolute risk aversion γ / wealth = '+pretty(g/w)+' per dollar. Relative aversion = '+pretty(g)+'. A cash deadline constrains capacity. Loss aversion instead weights outcomes around a reference level.')];
   });
   const exposure=panel(['Risk-free %','Levered beta','Equity premium %','Country spread %','Exposure fraction %','Debt weight %','Debt cost %','Usable tax rate %'],[4,1,5,2,50,40,5,25],(rf,b,erp,spread,share,debt,cost,tax)=>{
     if([share,debt,tax].some(x=>x<0||x>100)||spread<0||erp<0||cost<0)throw Error('Check percentages. Use nonnegative spreads and weights between zero and 100%.');
     const inc=spread*share/100,ke=rf+b*erp+inc,k=ke*(1-debt/100)+debt*cost*(1-tax/100)/100;
     return [text('Equity cost '+pretty(ke)+'% · WACC '+pretty(k)+'% · Incremental hurdle '+pretty(inc*(1-debt/100))+' points.'),
       note('Keep currency fixed. Add exposure × spread to the base CAPM result only if the same exposure is absent from the other inputs. Sales geography is an imperfect proxy for operating risk. Compare a zero spread before concluding that a foreign project clears the hurdle.'),link(...A.sources.risk,true),link('Apply a rate in the model','/tools/fair-value#model')];
   });
   const strategies=[
    ['Value','Low price relative to normalized earnings','Annual filings · years','Turnaround costs and permanent decline','Sort on earnings yields available at formation.'],
    ['Growth','Reinvestment earns more than expected','Margins and investment · years','Overpaying and dilution','Hold the starting multiple constant and vary incremental returns.'],
    ['Indexing','Broad exposure at low cost','Index weights · years','Tracking error and fees','Compare net fund returns with total return index.'],
    ['Momentum','Recent winners persist','Monthly prices · months','Turnover and sharp reversals','Rank prior returns excluding the latest month.'],
    ['Information','Prices digest surprises slowly','Release timestamps · days','Latency, spreads and rapid repricing','Trade after publication with a realistic delay.'],
    ['Timing','Risk exposure can vary with conditions','Lagged signals · months','Whipsaw and missed rebounds','Freeze thresholds before testing a later period.'],
    ['Arbitrage','Matched claims converge','Contract terms · until convergence','Borrow cost, recall and broken deals','Stress settlement delay and both legs at executable prices.']
   ];
   const workbook=btn('Download editable practice workbook',async()=>{try{const m=await import('../valuation-export.js');await m.practice(A.cases);}catch{workbook.textContent='Retry workbook download';}});
   host.append(el('h2',null,'Financial modeling academy'),note('Original practice data. Change one assumption and check how the answer moves.'),money,box('Wealth, utility and risk premium',preference,caseView(A.cases.utility)),box('Country exposure and the hurdle rate',note('FYNX · 28 Dec 2026 · original sensitivity study. Compare the cost of financing the same project under two geographic exposures. All inputs are illustrative.'),exposure),box('Regression and residuals',stats),box('Dated cash flows and perpetuities',timeline),box('Probability distributions',note('Choose a model by its support and shape. Compare observed tail frequencies with fitted probabilities on a later sample. Heavy tails can make a normal fit misleading.'),select,chart,link(...A.sources.stats,true)),box('Investment philosophies',note('An efficient market may already reflect public evidence. Test each rule against investable indexing after costs.'),strategies.map(([title,...lines])=>box(title,...lines.map(text))),caseView(A.cases.cost)),box('Reading and research by subject',menu,reading),video('practice'),row(workbook,link('Glossary','/trading-glossary'),link('Company models','/tools/fair-value'),link('Teaching materials','/schools#modeling')));
 }
 return {caseView,attach};
})();
