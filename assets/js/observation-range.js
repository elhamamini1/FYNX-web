// The chart is server-rendered. A slider only changes the hypothetical mark.
(function () {
  'use strict';
  const number = (x, digits=2) => x.toLocaleString('en-US',{maximumFractionDigits:digits});
  function scenario(price, low, high, bp, shift) {
    if (![price,low,high,shift].every(Number.isFinite) || high<=low ||
        price<low || price>high || (!bp && (low<=0 || shift<=-100))) return null;
    const value = bp ? price+shift/100 : price*(1+shift/100);
    const rank = 100*(value-low)/(high-low);
    const gap = bp ? (high-value)*100 : 100*(high/value-1);
    if (![value,rank,gap].every(Number.isFinite)) return null;
    const text = number(value,bp ? 3 : 6)+(bp?'%':'')+' · '+
      (rank>100?'above the observed high':rank<0?'below the observed low':number(rank,1)+'% of the way from low to high')+
      (rank<100?' · '+number(gap)+(bp?' bp':'%')+' rise to reach the high':'');
    return {value,rank,gap,text};
  }
  if (typeof module==='object' && module.exports) {module.exports={scenario};return;}
  for (const panel of document.querySelectorAll('[data-range-price]')) {
    const slider = panel.querySelector('input[type=range]');
    const label = panel.querySelector('[data-shift]');
    const mark = panel.querySelector('[data-scenario]');
    const output = panel.querySelector('output');
    const bp = panel.dataset.unit==='bp';
    const update = () => {
      const shift = slider.valueAsNumber;
      const result = scenario(+panel.dataset.rangePrice,+panel.dataset.low,+panel.dataset.high,bp,shift);
      if (!result) return;
      label.textContent = (shift>0?'+':'') + number(shift)+(bp?' bp':'%');
      slider.setAttribute('aria-valuetext',label.textContent);
      mark.style.left = Math.max(0,Math.min(result.rank,100))+'%';
      mark.hidden = shift===0;
      output.textContent = (shift===0?'Observed level · ':'Hypothetical level · ')+result.text;
    };
    slider.addEventListener('input',update);
    panel.querySelector('button').addEventListener('click',()=>{slider.value='0';update();});
    update();
    panel.querySelector('fieldset').hidden=false;
  }
})();
