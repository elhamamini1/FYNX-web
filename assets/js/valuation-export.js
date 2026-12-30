// Browser-only workbook writer. Only authored formulas enter formula cells.
// ExcelJS is loaded on request, after the user's explicit export action.
let library;
export async function createWorkbook(title){
  if(!window.ExcelJS)await (library ||= new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='/assets/vendor/exceljs.min.js';script.onload=resolve;script.onerror=()=>{library=null;reject(Error('Cannot load Excel writer.'));};document.head.append(script);
  }));
  const book=new window.ExcelJS.Workbook();
  book.creator='FYNX';book.calcProperties.fullCalcOnLoad=true;
  book.title=title;
  return book;
}
async function create(title){
  const book=await createWorkbook(title);
  const cover=book.addWorksheet('Cover',{views:[{showGridLines:false}]});
  cover.getColumn(2).width=92;
  for(const [cell,text,size] of [['B4',title,26],['B6','FYNX Valuation',17]]){
    const c=cover.getCell(cell);c.value=String(text);c.font={name:'Arial',bold:true,size,color:{argb:'FF152234'}};cover.getRow(c.row).height=size*1.55;
  }
  return book;
}
function sheet(book,name,columns){
  const s=book.addWorksheet(name,{views:[{state:'frozen',ySplit:2,showGridLines:false}]});
  s.columns=columns.map(width=>({width}));s.properties.defaultRowHeight=23;
  return s;
}
function row(s,cells,head=false){
  const r=s.addRow(cells);
  r.height=head?26:22;
  r.eachCell(c=>{
    c.font={name:'Arial',size:10,bold:head,color:{argb:head?'FFFFFFFF':typeof c.value==='number'?'FF1656AC':'FF142131'}};
    c.fill={type:'pattern',pattern:'solid',fgColor:{argb:head?'FF182636':r.number%2?'FFF0F4F8':'FFFFFFFF'}};
    c.alignment={vertical:'middle',indent:1};
    if(!head)c.numFmt='#,##0.0000;[Red](#,##0.0000);"-"';
  });
  return r;
}
const f=(formula,result)=>({formula,...(Number.isFinite(result)?{result}:{})});
export async function save(book,name){
  const bytes=await book.xlsx.writeBuffer(),a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  a.download='FYNX-'+name+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
export async function practice(cases){
  const book=await create('Modeling practice');
  const s=sheet(book,'Exercises',[35,44,42,16,19,40]);
  row(s,['Fictional data','Edit the blue inputs','One change at a time'],true);
  row(s,['Subject','Decision','Assumption','Input','Result','Units'],true);
  for(const x of Object.values(cases)){
    const r=s.rowCount+1;
    row(s,[x.id,x.title,x.label,x.initial,f('IFERROR('+x.formula.replace(/\bx\b/g,'D'+r)+',"Check input")',x.compute(x.initial)),x.result]).height=35;
    for(const col of ['B','C','F'])s.getCell(col+r).alignment={wrapText:true,vertical:'middle'};
  }
  const notes=sheet(book,'Method',[22,100,100]);
  row(notes,['Case','Worked example','Interpretation'],true);
  for(const x of Object.values(cases)){
    const r=row(notes,[x.id,...x.body]);r.height=85;r.eachCell(c=>c.alignment={wrapText:true,vertical:'middle'});
  }
  const more=sheet(book,'Capital decisions',[42,24,24,24,24,28]);
  row(more,['USD millions','Today','Year 1','Year 2','Year 3','Year 4'],true);
  row(more,['Project cash flows',-100,35,35,35,35]);
  row(more,['Required return (%)',10]);
  row(more,['Project NPV',f('NPV(B3/100,C2:F2)+B2')]);
  row(more,['IRR (%)',f('IFERROR(100*IRR(B2:F2),"No solution")')]);
  row(more,['Lease payments',0,8,8,8,8]);
  row(more,['Lease debt at required return',f('NPV(B3/100,C6:F6)')]);
  row(more,['Next dividend / FCFE per share',2,3]);
  row(more,['Equity return and stable growth (%)',10,2]);
  row(more,['Dividend and FCFE values',...['B','C'].map(c=>f('IF(B9>C9,'+c+'8*100/(B9-C9),"Check rates")'))]);
  row(more,['Abandonment proceeds / continuation',40,32]);
  row(more,['Abandonment option at decision date',f('MAX(0,B11-C11)')]);
  row(more,['Expansion value / cost at decision',30,20]);
  row(more,['Expansion option if exercised',f('MAX(0,B13-C13)')]);
  // Keep the short worked cases on one sheet and allow deeper edits on
  // the linked schedules. Scale is common across tabs except per-share data.
  function schedule(name,lines){
    const tab=sheet(book,name,[42,24,92]);
    row(tab,['USD m · shares m','Blue = input','Assumptions and interpretation'],true);
    for(const [label,value,why] of lines){
      const r=row(tab,[label,typeof value==='number'?value:f('IFERROR('+value+',"Check inputs")'),why]);
      r.height=34;r.getCell(3).alignment={wrapText:true,vertical:'middle',indent:1};
    }
    return tab;
  }
  schedule('Financing',[
    ['Market value of equity',60,'Use the same currency and observation date as debt.'],
    ['Market value of debt',40,'Use traded value if available. Carrying value is only a proxy.'],
    ['Unlevered beta',.8,'Comparable operating risk. Assume zero debt beta.'],
    ['Operating tax (%)',25,'Only a usable interest deduction creates a tax shield.'],
    ['Equity beta','IF(AND(B2>0,B3>=0),B4*(1+(1-B5/100)*B3/B2),"Check weights")','Leverage increases the risk borne by shareholders.'],
    ['Risk-free rate (%)',4,'Match currency and maturity to model cash flows.'],
    ['Market risk premium (%)',5,'Fictional estimate for the market portfolio.'],
    ['Country spread (%)',0,'Only the incremental exposure outside the market premium.'],
    ['Cost of equity (%)','B7+B6*B8+B9','CAPM with separate country adjustment.'],
    ['Credit spread (%)',1,'Increment over the same risk-free benchmark.'],
    ['Debt cost (%)','B7+B11','Pretax contractual cost for the exercise.'],
    ['Required return (%)','(B2*B10+B3*B12*(1-B5/100))/(B2+B3)','Weighted operating hurdle. Compare against the next project, not historical ROE.'],
    ['Project NPV at this hurdle', "NPV(B13/100,'Capital decisions'!C2:F2)+'Capital decisions'!B2",'Compare to the independently editable required return on Capital decisions.'],
    ['Loan maturity in years',5,'Level annual payments, no balloon, constant borrowing rate.'],
    ['Annual loan payment','IF(B15>=1,-PMT(B12/100,B15,B3),"Check maturity")','Includes principal and interest.'],
    ['First-year principal','B16-B3*B12/100','Interest is calculated on opening debt.'],
    ['First-year closing loan','MAX(0,B3-B17)','Review funding constraints before adding debt.']
  ]);
  schedule('Allocation',[
    ['Reported operating income',20,'Research spending has been expensed.'],
    ['Current R&D',6,'Three-year life, straight-line amortization starting next year.'],
    ['R&D one year ago',5,'One year of amortization to date.'],
    ['R&D two years ago',4,'Two years of amortization to date.'],
    ['R&D three years ago',3,'Final year of amortization.'],
    ['Annual research amortization','SUM(B4:B6)/3','This is a modeling adjustment. Check actual accounting first.'],
    ['Research capital, end of year','B3+2*B4/3+B5/3','Unamortized vintages.'],
    ['Adjusted EBIT','B2+B3-B7','Add current expense and deduct modeled amortization.'],
    ['Beginning invested capital',100,'Already includes opening research capital.'],
    ['Adjusted return on capital (%)','100*B9*(1-Financing!B5/100)/B10','Compare like periods, currency and operating risk.'],
    ['Operating cash flow',30,'Cash after interest and taxes, before investing.'],
    ['Capital expenditures',12,'Use gross spending consistently with reported cash flow.'],
    ['Required principal payments',10,'No fresh borrowing in this exercise.'],
    ['Payout capacity','MAX(0,B12-B13-B14)','Before additional cash buffers or restrictions.'],
    ['Dividends',4,'Paid before discretionary repurchases.'],
    ['Repurchase price ($)',8,'Assume purchases at one price and no transaction costs.'],
    ['Shares retired','IF(B17>0,MAX(0,B15-B16)/B17,"Check price")','An increase in EPS alone does not establish creation of value.'],
    ['Unfunded payouts','MAX(0,B13+B14+B16-B12)','A deficit needs a financing decision.']
  ]);
  schedule('Claims',[
    ['Next FCFF',100,'Level operating cash flow forever. Use the Pro workbook for varying margins and losses.'],
    ['WACC (%)',10,'Positive nominal discount rate, zero growth.'],
    ['Enterprise value','IF(B3>0,B2*100/B3,"Check WACC")','Includes operating assets only.'],
    ['Debt',200,'Assume constant principal and no other claims.'],
    ['Excess cash',100,'Added separately, with no interest income in operating flows.'],
    ['Shares outstanding',50,'Before potential future dilution.'],
    ['Incremental shares',0,'New shares with no offsetting proceeds in this example.'],
    ['Common equity','B4-B5+B6','Subtract debt exactly once.'],
    ['Per diluted share ($)','IF(B7+B8>0,B9/(B7+B8),"Check shares")','Try 50 extra shares to halve the per-share result.'],
    ['Borrowing cost (%)',5,'Use the tax rate in Financing.'],
    ['Next FCFE ex cash','B2-B5*B11/100*(1-Financing!B5/100)','No net borrowing and no growth.'],
    ['Consistent equity return (%)','100*B12/(B4-B5)','Implied rate for operating equity only. This is a reconciliation.'],
    ['Equity approach per share ($)','(B12*100/B13+B6)/(B7+B8)','Must agree with row 10 when equity and the implied rate are positive.'],
    ['Difference ($)','B14-B10','A nonzero difference flags inconsistent assumptions.'],
    ['Bank book per share ($)',20,'Separate bank case. Treat deposits as operating funding.'],
    ['Next earnings per share ($)',3,'Assume sustainable profitability and clean surplus.'],
    ['Bank equity return (%)',10,'Discount residual income at the equity return.'],
    ['Stable growth (%)',2,'Must remain below the equity return.'],
    ['Bank residual income value ($)','IF(B18>B19,B16+(B17-B16*B18/100)*100/(B18-B19),"Check growth")','Book plus the capitalized excess earnings stream.'],
    ['Private annual sales',5,'Annual sales, separate from recurring revenue.'],
    ['Sales multiple (×)',3,'Illustrative private-company enterprise multiple.'],
    ['Private enterprise value','B21*B22','Deduct net debt and other claims before valuing common equity.']
  ]);
  schedule('Decisions',[
    ['Up-state project value in year 1',30,'Two-state forecast for a pilot.'],
    ['Down-state project value in year 1',8,'The firm can decline expansion.'],
    ['Exercise cost',20,'Paid only on approval.'],
    ['Up-state probability (%)',40,'Subjective scenario probability, not a traded option price.'],
    ['Hurdle (%)',10,'Illustrative discount rate for expected payoffs.'],
    ['Pilot cost today',2,'Paid regardless of eventual exercise.'],
    ['Value of waiting net of pilot','IF(AND(B5>=0,B5<=100,B6> -100),(B5*MAX(0,B2-B4)+(100-B5)*MAX(0,B3-B4))/(100+B6)-B7,"Check rates")','Decision-tree approach. See Capital decisions for expansion and abandonment.'],
    ['Up-state stock ($)',125,'Separate European call. One period, no distributions, complete two-state market.'],
    ['Down-state stock ($)',80,'Terminal state below the forward price.'],
    ['Stock now ($)',100,'Spot price at time zero.'],
    ['Strike ($)',100,'Right to purchase at maturity.'],
    ['Risk-free rate (%)',5,'Per period, simple compounding.'],
    ['Risk-neutral up weight','IF(AND(B9>B11*(1+B13/100),B10<B11*(1+B13/100)),(B11*(1+B13/100)-B10)/(B9-B10),"Check bounds")','A replication weight, separate from the probability in row 5.'],
    ['Call value ($)','(B14*MAX(0,B9-B12)+(1-B14)*MAX(0,B10-B12))/(1+B13/100)','Discount risk-neutral exercise payoffs.'],
    ['Entry enterprise value',100,'Five-year buyout with no fees, distributions or excess cash.'],
    ['Opening debt',50,'Single tranche for this exercise.'],
    ['Annual principal paid',4,'Available after interest, taxes and operating investment.'],
    ['Exit debt','MAX(0,B17-5*B18)','Cap payments at the outstanding balance.'],
    ['Exit enterprise value',130,'Independent exit case, no interim distributions.'],
    ['Sponsor MOIC (×)','IF(AND(B17>=0,B18>=0,B16>B17),MAX(0,B20-B19)/(B16-B17),"Check funding")','For a full cash and maturity schedule use the sponsor model.'],
    ['Sponsor annual IRR (%)','100*(B21^(1/5)-1)','Use dated returns when there are interim payments.']
  ]);
  await save(book,'Practice');
}
export async function download(d){
  const V=window.FynxValuation,r=V.forecast(d);
  const book=await create(String(d.label||'Operating model').slice(0,48));
  const s=sheet(book,'Summary',[34,24,46]),a=sheet(book,'Assumptions',[38,24,70]);
  row(a,['USD millions','Blue · editable','Rates in percentage points'],true);
  const keys=['revenue','margin','growth','wacc','terminal','tax','reinvest','debt','cash','shares','price','assets','preferred','minority','other','losses','dilution','da','capex','wc','target','exit'];
  for(const key of keys){
    const active=!(d.detail?key==='reinvest'||key==='terminal'&&d.exit!=null:['da','capex','wc','exit'].includes(key));
    row(a,[V.fields[key],active&&d[key]!=null&&d[key]!==''?Number(d[key]):null,active?key==='target'?'Blank keeps the initial margin':key==='exit'?'Blank uses stable growth':'Model input':'Inactive in this model']);
  }
  const n=+d.years;
  const drivers=V.drivers(d.detail);
  if(d.stages){
    const changes=sheet(book,'Stages',[15,...drivers.map(()=>32)]);
    row(changes,['Year',...drivers.map(k=>V.fields[k])],true);
    row(changes,['Points','Added to starting path','Last row carries forward','Except for sales growth']);
    d.stages.forEach((stage,i)=>row(changes,[String(i+1),...drivers.map(k=>Number(stage[k]??0))]));
    row(changes,['Guide','A +3 adjustment on 5% growth gives 8% for that year.']);
    row(changes,['Scenarios','Change initial growth and WACC. Annual changes are kept.']);
  }
  row(s,['Model',r.version,n+' years · end of year'],true);
  row(s,['Source',String(d.source||'Manual'),String(d.asOf||'No quote date')]);
  row(s,['Scenario','Per diluted share','Change from base'],true);
  for(const [i,scenario] of V.scenarios(d).entries()){
    const shift=i-1,name=scenario.name;
    const build=sheet(book,name,[14,20,17,18,18,18,20,19,19,18]);
    const expr=v=>'Assumptions!$B$'+v;
    const rate='('+expr(5)+'-'+shift+')/100';
    const growth='('+expr(4)+'+'+(3*shift)+')';
    const guard=(base,k,t,min,max)=>{
      if(!d.stages)return base;
      const adjusted='('+base+'+Stages!$'+String.fromCharCode(66+drivers.indexOf(k))+'$'+(Math.min(n,t)+2)+')';
      return 'IF(AND('+adjusted+'>='+min+','+adjusted+'<='+max+'),'+adjusted+',NA())';
    };
    const dep=t=>guard(expr(19),'da',t,0,100);
    row(build,['USD millions',name,'Growth '+shift*3+' pt','WACC '+(-shift)+' pt'],true);
    row(build,['Year','Sales','EBIT','Tax loss left','Cash tax','NOPAT','Reinvestment','FCFF','Factor','PV'],true);
    for(let t=1;t<=n+1;t++){
      const z=t+2,last=t===n+1;
      const loss=t===1?expr(17):'D'+(z-1);
      const data=i===1?r.rows[t-1]:null;
      const salesRate=last?expr(6):guard(growth,'growth',t,-90,200);
      const margin=guard(expr(3)+'+IF(ISBLANK('+expr(22)+'),0,('+expr(22)+'-'+expr(3)+')*'+Math.min(n,t)+'/'+n+')','margin',t,-500,100);
      const investment=d.detail?'B'+z+'*('+guard(expr(20),'capex',t,0,500)+'+'+guard(expr(21),'wc',t,-100,100)+'-'+dep(t)+')/100':'MAX(0,F'+z+')*'+guard(expr(8),'reinvest',t,0,500)+'/100';
      row(build,[String(t),f((t===1?expr(2):'B'+(z-1))+'*(1+'+salesRate+'/100)',data?.revenue),
        f('B'+z+'*('+margin+')/100',data?.ebit),
        f('MAX(0,'+loss+'-C'+z+')'),f('MAX(0,C'+z+(last?'':'-'+loss)+')*'+guard(expr(7),'tax',t,0,100)+'/100',data?.taxes),f('C'+z+'-E'+z,data?.nopat),
        f(investment,data?.reinvest),
        f('F'+z+'-G'+z,data?.fcff),f('1/(1+'+rate+')^'+t,data?.factor),f('H'+z+'*I'+z,data?.pv)]);
    }
    const m=n+2;
    row(build,['Terminal',f(d.exit!=null?'(C'+m+'+B'+m+'*'+dep(n)+'/100)*'+expr(23):'IF('+rate+'-'+expr(6)+'/100>=0.000999999,H'+(m+1)+'/('+rate+'-'+expr(6)+'/100),"Invalid spread")')]);
    row(build,['Enterprise',f('IF(AND(ISNUMBER(B'+(m+2)+'),B'+(m+2)+'>=0),SUM(J3:J'+m+')+B'+(m+2)+'*I'+m+',"Review")')]);
    row(build,['Equity',f('IFERROR(B'+(m+3)+'+'+expr(10)+'+'+expr(13)+'-'+expr(9)+'-'+expr(14)+'-'+expr(15)+'-'+expr(16)+',"Review")')]);
    row(build,['Per share',f('IFERROR(IF(AND(B'+(m+4)+'>0,'+expr(11)+'>0),B'+(m+4)+'/('+expr(11)+'*(1+'+expr(18)+'/100)^'+n+'),"Review"),"Review")',scenario.value)]);
    row(s,[name,f(name+'!B'+(m+5),scenario.value),f('IFERROR(B'+(i+4)+'-B5,"Review")')]);
  }
  row(s,['Price gap (%)',f('IFERROR((B5/Assumptions!B12-1)*100,"No price")',r.gap)]);
  row(s,['Margin of safety (%)',f('IF(Assumptions!B12>0,IFERROR((1-Assumptions!B12/B5)*100,"Review"),"No price")',r.safety)]);
  row(s,['Snapshot check',f(r.value==null?'IF(ISNUMBER(B5),"Edited case","Review")':'IFERROR(IF(ABS(B5-'+r.value+')<0.00001,"Original value","Edited case"),"Review")')]);
  row(s,['Notes',String(d.notes||'').slice(0,500)]);s.mergeCells('B10:C10');s.getCell('B10').alignment={wrapText:true};s.getRow(10).height=84;
  await save(book,'Valuation');
}
