(() => {
  const risk=document.getElementById('risk-budget');
  if(risk){
    // USD quote and account currency. Each .01 lot risks $3 at a .0030 stop.
    const json=document.getElementById('risk-json');
    const toggle=document.getElementById('view-json');
    function compute(){
      const amount=100*parseFloat(risk.value);
      const steps=Math.floor(amount/3);
      const size=(steps/100).toFixed(2);
      document.getElementById('risk-result').textContent=size+' lots';
      json.textContent=JSON.stringify({position_size:size,position_unit:'lots',units:String(steps*1000),risk_amount:amount.toFixed(2),actual_risk_amount:(steps*3).toFixed(2),warnings:[]},null,2);
    }
    risk.onchange=compute;
    toggle.onclick=()=>{
      json.hidden=!json.hidden;
      toggle.setAttribute('aria-expanded',String(!json.hidden));
      toggle.textContent=json.hidden?'View result':'Hide result';
    };
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!json.hidden)toggle.click();});
    compute();
  }
})();
