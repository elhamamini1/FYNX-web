'use strict';
// Shared with Firebase Hosting. Generated navigation stays usable without scripts.
const path = require('node:path');
const fs = require('node:fs');
const root = path.resolve(__dirname,'..');
const main = 'https://www.fynxfinanceworld.com';
const data = 'https://data.fynxfinanceworld.com';
function navigation(active) {
  const site = active === 'Data' ? main : '';
  const entries = [['FYNX',site+'/fynx'],['Data',active==='Data'?'/':data+'/'],['API',site+'/api/'],['Enterprise',site+'/enterprise/'],['Terminal',site+'/terminal'],['Trade','https://www.fynxfunded.com/trade/demo'],['Products',site+'/products']];
  return '<nav class="fynx-family" aria-label="FYNX platforms"><div>'+entries.map(([name,href]) =>
    '<a href="'+href+'"'+(name===active?' aria-current="location"':'')+'>'+name+'</a>').join('')+'</div></nav>';
}
function sync(check) {
  for(const folder of ['api','enterprise']){
    for(const file of fs.readdirSync(path.join(root,folder)).filter(f=>f.endsWith('.html'))){
      const f=path.join(root,folder,file),original=fs.readFileSync(f,'utf8');
      const active=folder==='api'?'API':'Enterprise';
      const page=original.replace(/<nav class="fynx-family"[^]*?<\/nav>/g,'')
        .replace('</header>','</header>'+navigation(active))
        .replace(/<body\b(?! data-suite)/,'<body data-suite="'+folder+'"')
        .replace('</head>',original.includes('href="/assets/css/institutional.css') ? '</head>' : '<link rel="stylesheet" href="/assets/css/institutional.css?v=20261231-menu-1"></head>')
        // The menu button opens every FYNX product (assets/js/suite-menu.js). Pages without the button do not load it.
        .replace('</head>',/<button[^>]*(?:menu-toggle|ent-menu)/.test(original) && !original.includes('/assets/js/suite-menu.js') ? '<script src="/assets/js/suite-menu.js?v=20261231-menu-1" defer></script></head>' : '</head>');
      if(original===page) continue;
      if(check) throw Error('Run node scripts/institutional-products.cjs to refresh '+f);
      fs.writeFileSync(f,page);
    }
  }
}
if(require.main===module)sync(process.argv.includes('--check'));
module.exports={navigation,sync};
