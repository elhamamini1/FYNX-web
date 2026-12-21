'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {JSDOM} = require('jsdom');
const {publicSiteFiles} = require('./public-site-files.cjs');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root,file),'utf8');

test('the calculator, Terminal, and related cards point to real local WebP previews', () => {
  const dom = new JSDOM(read('calculator.html'),{url:'https://www.fynxfinanceworld.com/calculator',runScripts:'outside-only'});
  try {
    dom.window.eval(read('assets/js/site-theme-init.js'));
    const preview = dom.window.FynxCardPreview;
    const checked = new Set();
    function check(href, expected) {
      const image = preview(href);
      assert.ok(image,href);
      const src=image.getAttribute('src');
      if(expected) assert.equal(src,expected,href);
      assert.equal(image.loading,'lazy');
      if(checked.has(src)) return;
      checked.add(src);
      const data=fs.readFileSync(path.join(root,src));
      assert.equal(data.toString('ascii',8,12),'WEBP',href);
      assert.ok(data.length>1024,href);
    }
    const cards=dom.window.document.querySelectorAll('#toolsGrid article');
    assert.ok(cards.length>=64);
    for(const card of cards) check(card.querySelector('a').getAttribute('href'),card.querySelector('.tool-preview').getAttribute('src'));
    assert.equal(checked.size,cards.length);
    for(const [,id] of read('assets/js/fynx-toolkit.js').matchAll(/^    (\w+): \['[A-Z]+',/gm)) check('/terminal#'+id);
    for(const [,href] of read('assets/js/related-next.js').matchAll(/^    \w+: \['(\/[^']+)'/gm)) check(href);
    for(const file of publicSiteFiles(root,{extensions:['.html']})) {
      for(const [,links] of read(file).matchAll(/class="(?:hub-directory-links|resource-related-links)">([\s\S]+?)<\/div>/g)){
        for(const [,href] of links.matchAll(/href="(\/[^"]+)"/g)) check(href);
      }
    }
    assert.equal(preview('https://example.org/'),null);
    assert.equal(preview('/../account'),null);
  } finally { dom.window.close(); }
});

test('topic pages never embed a stock photograph while checking sources',()=>{
  for (const desk of ['markets','finance','economics','technology','politics','industries','energy','world']){
    const dom=new JSDOM(read('news/'+desk+'.html'));
    const stories=dom.window.document.querySelector('[data-newsroom-stories]');
    assert.ok(stories, desk);
    assert.equal(stories.querySelector('img,[data-context-photo]'),null,desk);
    dom.window.close();
  }
});

test('the old credits URL leads to the photo gallery with every local licence', async t => {
  const {redirectLocation} = await import('../cloudflare/redirects.mjs');
  const base = 'https://www.fynxfinanceworld.com';
  assert.equal(redirectLocation(base+'/assets/img/context/credits.txt',{}),base+'/data-sources#photos');
  const dom = new JSDOM(read('data-sources.html'),{url:base+'/data-sources#photos',runScripts:'outside-only'});
  t.after(()=>dom.window.close());
  dom.window.eval(read('assets/js/newsroom-media.js'));
  const cards = [...dom.window.document.querySelectorAll('[data-photo-credits] figure')];
  const files = fs.readdirSync(path.join(root,'assets/img/context')).filter(name=>name.endsWith('.jpg'));
  assert.ok(files.length);
  assert.deepEqual(cards.map(card=>card.querySelector('img').src.split('/').pop()).sort(),files.sort());
  for(const card of cards){
    const credits=card.querySelectorAll('figcaption a');
    assert.equal(credits.length,2);
    for(const a of credits){
      assert.match(a.href,/^https?:/);
      assert.ok(a.textContent.trim());
    }
  }
});

test('a provisional story reserves its slot without loading cached photography',()=>{
  const dom=new JSDOM('<main></main>',{runScripts:'outside-only'});
  try{
    const w=dom.window;
    w.eval(read('assets/js/newsroom-media.js'));
    const story={title:'Old story',provisional:true,imageUrl:'https://example.com/old.jpg',url:'https://example.com/a'};
    const frame=w.FYNXNewsroomMedia.cardImage(story,true);
    w.document.body.append(frame);
    assert.equal(frame.getAttribute('aria-busy'),'true');
    assert.equal(frame.querySelector('img,[data-context-photo]'),null);
    assert.doesNotMatch(frame.outerHTML,/old.jpg|background-image/);
  }finally{dom.window.close();}
});

test('late photos only appear on the matching story once decoded',async()=>{
  const dom=new JSDOM('<main></main>',{runScripts:'outside-only'});
  try {
    const w=dom.window, pending=[], images=[];
    w.fetch=()=>new Promise(resolve=>pending.push(data=>resolve({ok:true,text:async()=>JSON.stringify(data)})));
    const create=w.document.createElement.bind(w.document);
    w.document.createElement=tag=>{
      const el=create(tag);
      if(tag==='img')images.push(el);
      return el;
    };
    w.eval(read('assets/js/newsroom-media.js'));
    const stories=['Energy prices','Global trade'].map((title,i)=>({
      id:String(i).repeat(64),title,url:'https://example.org/report/'+i,
      imageUrl:null,imageError:'resolution_pending',reader:{}
    }));
    const cards=stories.map(story=>w.FYNXNewsroomMedia.cardImage(story,true));
    w.document.querySelector('main').append(...cards);
    assert(cards.every(card=>card.getAttribute('aria-busy')==='true' && !card.childElementCount));
    const reply={...stories[0],imageUrl:'https://example.org/report.jpg',imageWidth:640,imageHeight:360,imageCheckedAt:new Date().toISOString()};
    pending[1](reply);
    pending[0](reply);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(images.length,1);
    assert.equal(cards[0].firstChild,null);
    Object.defineProperties(images[0],{naturalWidth:{value:640},naturalHeight:{value:360}});
    let decode;
    images[0].decode=()=>new Promise(resolve=>{decode=resolve;});
    images[0].dispatchEvent(new w.Event('load'));
    assert.equal(cards[0].firstChild,null);
    decode();await new Promise(resolve=>setImmediate(resolve));
    assert.equal(cards[0].firstChild,images[0]);
    assert.equal(stories[0].reader.imageUrl,reply.imageUrl);
    assert.equal(cards[1].dataset.photoSettled,'missing');assert.equal(cards[1].firstChild,null);
    assert.equal(stories[1].imageUrl,null);
  } finally { dom.window.close(); }
});
