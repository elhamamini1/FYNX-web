'use strict';
// Keep the shared company shell and scripts. Rebuild only the authored body.
const fs=require('node:fs'),path=require('node:path');
function build(root) {
  for (const page of require('../content/company-pages.cjs').filter(p=>['apps','help'].includes(p.key))) {
    const file=path.join(root,page.file),html=fs.readFileSync(file,'utf8');
    // A full build adds the related-links block after the authored body first.
    const body=/(<div id="desk-tool" tabindex="-1">)[\s\S]*?(\n  <\/div>\s*(?:(?:<!-- discovery-related:start -->[\s\S]*?<!-- discovery-related:end -->)\s*)?<\/main>)/;
    if(!body.test(html)) throw Error('Missing service page container: '+page.file);
    fs.writeFileSync(file,html.replace(body,(_,a,b)=>a+'\n'+page.body+b));
  }
}
if(require.main===module)build(path.resolve(__dirname,'..'));
module.exports={build};
