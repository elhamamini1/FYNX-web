(function(root,build){
 if(typeof module==='object'&&module.exports)module.exports=build(require('../../vendor/jstat.min.js'));
 else root.FynxLabs=build(root.jStat);
})(globalThis,j=>{
 const specs={
  binomial:['Trials, success probability',[2,.5],2,'Two independent loans, equal default risk. Count defaults.'],
  poisson:['Mean arrivals',[3],2,'Claims per week at a constant rate. Clustering can increase the tail.'],
  geometric:['Success probability',[.2],4,'Number of independent pitches to the first funding offer, starting at one.'],
  hypgeom:['Pool, distressed, drawn',[20,5,3],1,'Bad credits in a sample without replacement.'],
  uniform:['Minimum, maximum',[0,10],5,'Settlement delay bounded between two dates, equally likely throughout.'],
  normal:['Mean, standard deviation',[0,1],1,'Symmetric forecast errors. Check extreme losses separately.'],
  lognormal:['Mean log, log deviation',[0,.3],1,'Positive project costs with a long right tail.'],
  exponential:['Rate',[.2],5,'Time until a claim when arrivals have no memory.'],
  beta:['Shape α, shape β',[2,5],.5,'A recovery fraction between zero and one.'],
  weibull:['Scale, shape',[4,2],3,'Time to equipment failure with age-dependent hazard.'],
  triangular:['Minimum, maximum, mode',[0,10,4],5,'Budget with a low, high and most plausible cost.'],
  cauchy:['Location, scale',[0,1],1,'Heavy-tail stress for ratios. Mean and variance are undefined.'],
  gumbel:['Location, scale',[0,1],1,'Maximum seasonal loss. Check that block maxima are comparable.']
 };
 function distribution(key,p,x,q){
  if(!Object.hasOwn(specs,key)||p.length!==specs[key][1].length||![...p,x,q].every(Number.isFinite)||q<=0||q>=1)throw Error('Use finite inputs and a quantile probability strictly between zero and one.');
  const [a,b,c]=p,integer=v=>Number.isInteger(v)&&v>=0&&v<=500,unit=v=>v>0&&v<=1;
  const valid={binomial:integer(a)&&a>0&&unit(b),poisson:a>0&&a<=100,geometric:unit(a)&&a>=.0001,hypgeom:p.every(integer)&&a>0&&b<=a&&c<=a,uniform:b>a,triangular:a<c&&c<b,beta:a>0&&b>0,weibull:a>0&&b>0,exponential:a>0};
  if(!(valid[key]??(b>0)))throw Error('Check the bounds. Use positive scales and shapes, ordered limits, whole counts up to 500, and probabilities in (0, 1]. Poisson mean ≤100.');
  const discrete=['binomial','poisson','hypgeom','geometric'].includes(key);
  const fn=key==='geometric'?{pdf:t=>t<1?0:a*(1-a)**(t-1),cdf:t=>t<1?0:1-(1-a)**t}:key==='gumbel'?{pdf:t=>Math.exp(-(t-a)/b-Math.exp(-(t-a)/b))/b,cdf:t=>Math.exp(-Math.exp(-(t-a)/b)),inv:v=>a-b*Math.log(-Math.log(v))}:j[key];
  const density=discrete&&!Number.isInteger(x)?0:fn.pdf(x,...p);
  const cdf=t=>fn.cdf(discrete?Math.floor(t):t,...p);
  let quantile;
  if(discrete){
   let l=0,h=key==='binomial'?a:key==='hypgeom'?c:key==='geometric'?1e6:500;
   while(l<h){const mid=Math.floor((l+h)/2);if(cdf(mid)>=q)h=mid;else l=mid+1;}
   quantile=l;
  }else quantile=fn.inv(q,...p);
  if(![density,cdf(x),quantile].every(Number.isFinite))throw Error('The density is singular or beyond numerical range. Try an interior point.');
  return {discrete,density,cdf:cdf(x),quantile};
 }
 function regression(x,y){
  const n=x.length;
  if(n<3||n!==y.length||![...x,...y].every(Number.isFinite))throw Error('Use at least three matched observations. Small samples are fragile.');
  const sum=a=>a.reduce((s,i)=>s+i,0),mean=a=>sum(a)/n,center=a=>a.map(v=>v-mean(a)),dot=(a,b)=>sum(a.map((v,i)=>v*b[i]));
  const u=center(x),v=center(y),xx=dot(u,u),yy=dot(v,v),xy=dot(u,v);
  if(!xx||!yy)throw Error('Both series must vary for correlation.');
  const beta=xy/xx,alpha=mean(y)-beta*mean(x),residuals=y.map((t,i)=>t-alpha-beta*x[i]),se=Math.sqrt(dot(residuals,residuals)/(n-2)/xx);
  return {mean:mean(y),sd:Math.sqrt(yy/(n-1)),cov:xy/(n-1),correlation:xy/Math.sqrt(xx*yy),beta,alpha,residuals,se,t:se>1e-12?beta/se:null};
 }
 function timeline(amount,annual,growth,periods,due,frequency,date){
  if(![amount,annual,growth,periods,frequency].every(Number.isFinite)||annual<=-100||growth<=-100||!Number.isInteger(periods)||periods<0||periods>120||![1,2,4,12].includes(frequency)||!Number.isFinite(Date.parse(date)))throw Error('Check the date, rates above −100% and 0–120 whole periods.');
  const k=annual/100/frequency,g=growth/100/frequency;
  if(!periods&&k<=g)throw Error('A growing perpetuity needs a discount rate above growth.');
  const start=new Date(date+'T00:00:00Z');
  if(!Number.isFinite(start.getTime())||start.toISOString().slice(0,10)!==date)throw Error('Choose a valid calendar date.');
  return Array.from({length:periods||1},(_,i)=>{
   const period=i+(due?0:1),cash=amount*(1+g)**i,month=start.getUTCMonth()+period*12/frequency;
   const d=new Date(Date.UTC(start.getUTCFullYear(),month+1,0));d.setUTCDate(Math.min(start.getUTCDate(),d.getUTCDate()));
   return [d.toISOString().slice(0,10),cash,periods?cash/(1+k)**period:amount/(k-g)*(due?1+k:1)];
  });
 }
 return {distribution,specs,regression,timeline};
});
