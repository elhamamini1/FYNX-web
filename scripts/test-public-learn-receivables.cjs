'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{JSDOM}=require('jsdom');
const html=fs.readFileSync(process.env.LEARN_PAGE||path.resolve(__dirname,'../learn.html'),'utf8');
for(const [input,operating,left] of [[0,'$12 million','$8 million'],[8,'$4 million','$0 million'],[9,'$3 million','−$1 million'],[12,'$0 million','−$4 million'],[18,'−$6 million','−$10 million']]){
 test('worked example keeps both labeled results in sync at '+input,t=>{
  const dom=new JSDOM(html,{url:'https://www.fynxfinanceworld.com/learn',runScripts:'outside-only'});t.after(()=>dom.window.close());
  const w=dom.window,d=w.document,g=id=>d.getElementById(id);
  const source=[...d.scripts].find(x=>x.textContent.includes('function showCashFlow()'));
  a.ok(source);w.eval(source.textContent);
  const slider=g('receivables');slider.closest('details').open=true;slider.focus();slider.value=String(input);
  slider.dispatchEvent(new w.Event('input',{bubbles:true}));
  a.equal(slider.getAttribute('aria-valuetext'),input+' million dollars');
  a.equal(g('cash-increase').textContent,'$'+input+' million');
  a.equal(g('cash-operating').textContent,operating);
  a.equal(g('cash-after-equipment').textContent,left);
  a.equal(g('cash-result').tagName,'OUTPUT');a.equal(g('cash-result').getAttribute('aria-atomic'),'true');
  a.equal(d.activeElement,slider);
 });
}
