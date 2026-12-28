'use strict';
// Generate the research pages from the same terminal shell used by fund research.
const fs = require('node:fs');
const pages = require('../content/intelligence-pages.cjs');
const {register} = require('./build-desk-pages.cjs');
const school={id:'business-schools',short:'Compare degrees',name:'Compare business schools',category:'Learning',image:'research',
  description:'Compare U.S. business administration degrees by graduate earnings and federal borrowing. Add your own costs and aid to compare offers.',
  file:'learn/business-schools.html',href:'/learn/business-schools',keywords:'MBA graduate earnings debt federal borrowing business programs bachelor master cost aid rankings'};
const specialised = new Set(['offering-book','business-schools','credit-monitor','index-lab','reconciliation','trade-flows']);
function build() {
  const all=[...pages,school];
  register(all,p=>p.href);
  const {transformPage} = require('./build-site-metadata.cjs');
  const {ASSETS,rewriteReferences} = require('./build-release-assets.cjs');
  const assets = new Set(ASSETS);
  const template = fs.readFileSync('markets/funds.html','utf8');
  const top = template.slice(0,template.indexOf('<main ')).replace(/<!-- page-schema:start -->.*?<!-- page-schema:end -->/s,'');
  const footer = template.slice(template.indexOf('</main>'),template.indexOf('<script src="/assets/js/desk/'));
  for (const p of all) {
    const tool = specialised.has(p.id) ? p.id : 'intelligence-tools';
    const body = require('../content/'+p.id+'.cjs');
    const tabs = p===school ? [{href:'/news/business-schools',short:'Business schools'},school,{href:'/learn/paths',short:'Courses'}] : pages;
    const nav = tabs.map(q=>'<a href="'+q.href+'"'+(q===p?' aria-current="page"':'')+'>'+q.short+'</a>').join('');
    const modules = ['common',...(['market-intelligence','credit-monitor','index-lab'].includes(p.id)?['screener-core']:[]), tool+'-core',tool];
    const scripts = modules.map(s=>'<script src="/assets/js/desk/'+s+'.js?v=20261228-1" defer></script>').join('\n');
    const html = top.replace('fund-calendar.css',tool+'.css')
      .replace('</head>', '<link rel="stylesheet" href="/assets/css/intelligence-nav.css"></head>')+
      '<main id="main" class="research-main md" data-mi="'+p.id+'">\n'+
      '<nav class="md-nav" aria-label="'+(p===school?'Business education':'Market intelligence')+'">'+nav+'</nav>\n'+
      '<div class="md-title"><div><h1>'+p.name+'</h1><p>'+p.description+'</p></div></div>\n'+
      (body.includes('id="desk-tool"')?body:'<div id="desk-tool" tabindex="-1">'+body+'</div>')+
      '\n'+footer+scripts+template.slice(template.indexOf('\n\n<script type="module" src="/assets/js/account-sync.js'));
    fs.writeFileSync(p.file,rewriteReferences(transformPage(p.file,html).html,p.file,assets));
  }
}
if(require.main===module) build();
module.exports = {build};
