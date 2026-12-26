// The example on the API home page: risk in, position size out. The request and the response always show the same numbers.
(() => {
  const risk=document.getElementById('risk-budget');
  if(!risk)return;
  const json=document.getElementById('risk-json');
  const samples=[...document.querySelectorAll('[data-example] code')].map(node=>({node,text:node.textContent}));
  function compute(){
    // USD quote and account currency. Each .01 lot risks $3 at a .0030 stop.
    const percent=String(parseFloat(risk.value)), amount=100*Number(percent);
    const steps=Math.floor(amount/3), size=String(steps/100);
    document.getElementById('risk-result').textContent=size+' lots';
    json.textContent=JSON.stringify({request_id:'9f2c…',status:200,result:{position_size:size,position_unit:'lots',units:String(steps*1000),risk_amount:amount.toFixed(2),actual_risk_amount:(steps*3).toFixed(2),warnings:[]}},null,2);
    for(const {node,text} of samples)node.textContent=text.replace(/("?risk_percent"?\s*:\s*")[^"]*(")/,(all,before,after)=>before+percent+after);
  }
  risk.onchange=compute;
  compute();
})();
