/* Stock purchase budget. Integer 1e-8 USD units keep whole-share boundaries exact. */
(function(root){
  'use strict';
  const scale=100000000n;
  function amount(input,decimals){
    if(typeof input!=='string')return null;
    const raw=input.trim();
    if(!/^(?:\d{1,12}(?:\.\d{1,8})?|\.\d{1,8})$/.test(raw))return null;
    const [whole,part='']=raw.split('.');
    if(part.length>decimals)return null;
    return BigInt(whole||'0')*scale+BigInt(part.padEnd(8,'0'));
  }
  function estimate(budgetText,priceText,feeText=''){
    const budget=amount(budgetText,2),price=amount(priceText,8),fee=amount(feeText===''?'0':feeText,2);
    if(budget===null||budget<=0n)return {error:'cash'};
    if(price===null||price<=0n)return {error:'price'};
    if(fee===null)return {error:'fee'};
    const shares=budget>fee?(budget-fee)/price:0n;
    const spend=shares?shares*price+fee:0n;
    const shortfall=(shares+1n)*price+fee-budget;
    const cents=scale/100n;
    const extraCash=(shortfall+cents-1n)/cents*cents;
    return {shares,spend,left:budget-spend,extraCash};
  }
  const dollars=value=>'$'+(value/scale).toLocaleString('en-US')+'.'+
    (value%scale).toString().padStart(8,'0').replace(/0+$/,'').padEnd(2,'0');
  if(typeof module==='object'&&module.exports){module.exports={estimate,dollars};return;}
  const doc=root.document, byId=id=>doc.getElementById('stock-budget-'+id);
  const form=byId('form');
  if(!form)return;
  const inputs=['cash','price','fee'].map(byId),result=byId('result'),status=byId('status');
  const messages={cash:'Enter a positive cash amount with up to two decimal places.',
    price:'Enter a positive share price with up to eight decimal places.',
    fee:'Enter a nonnegative fee with up to two decimal places, or leave it blank.'};
  const clear=()=>{
    result.hidden=true;
    for(const key of ['shares','spend','left','extra'])byId(key).textContent='';
    inputs.forEach(input=>input.removeAttribute('aria-invalid'));
    status.textContent='';
  };
  form.addEventListener('input',()=>{
    if(result.hidden&&!status.textContent)return;
    const wasVisible=!result.hidden;
    clear();
    if(wasVisible)status.textContent='Inputs changed. Calculate again to refresh the estimate.';
  });
  form.addEventListener('reset',clear);
  form.addEventListener('submit',event=>{
    event.preventDefault();clear();
    const values=inputs.map(input=>{
      const text=input.value.trim();
      return text && root.FynxDecimalInput ? root.FynxDecimalInput.normalize(text) : text;
    });
    const value=estimate(...values);
    if(value.error){
      status.textContent=messages[value.error];
      byId(value.error).setAttribute('aria-invalid','true');
      return;
    }
    const shares=value.shares.toLocaleString('en-US');
    byId('shares').textContent=shares;
    byId('spend').textContent=dollars(value.spend);
    byId('left').textContent=dollars(value.left);
    byId('extra').textContent=dollars(value.extraCash);
    result.hidden=false;
    const extra=' Extra cash to fit at least one more share: '+dollars(value.extraCash)+'.';
    status.textContent=(value.shares?`Whole shares: ${shares}. Cash remaining: ${dollars(value.left)}.`:
      'No whole shares fit. No fee is charged in the estimate for zero shares.')+extra;
  });
})(globalThis);
