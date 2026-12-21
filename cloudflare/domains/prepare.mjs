// Build from the public Pages output without modifying the business origin.
import {readFileSync as read, writeFileSync as write, mkdirSync, readdirSync, rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,dirname} from 'node:path';
import {Resvg} from '@resvg/resvg-js';
const dir=dirname(fileURLToPath(import.meta.url));
const project=join(dir,'../..'),assets=join(project,'dist/assets');
const routes=read(join(assets,'config/url-routes.json'),'utf8');
const inventory=JSON.parse(routes);
for(const key of ['/news.html','/terminal.html','/api/index.html','/enterprise/index.html']){
 if(!inventory[key])throw Error('Build the public Pages site before deploying. Missing '+key);
}
write(join(dir,'url-routes.json'),routes);
const input=join(assets,'social'),output=join(dir,'static/assets/social');
const fontFiles=[join(project,'scripts/social-assets/Inter.ttf')];
const newsText=s=>s.replaceAll('FYNX Finance World','FYNX').replaceAll('FYNX FINANCE WORLD','FYNX')
 .replaceAll('fynxfinanceworld.com','fynxnews.com')
 .replace(/>Finance World<\/text><text x="157" [^>]*>FYNX<\/text>/g,'>FYNX</text>')
 .replaceAll('Finance World','Market research and tools');
const files=readdirSync(input,{recursive:true});
if(!files.includes('fynx-home.svg'))throw Error('Missing social images');
rmSync(output,{recursive:true,force:true});
for(const f of files) {
 if(!/^(?:products\/)?[\w-]+\.(?:svg|json|png)$/.test(f))continue;
 const target=join(output,f);mkdirSync(dirname(target),{recursive:true});
 if(f.endsWith('.png')&&files.includes(f.replace(/\.png$/,'.svg')))continue;
 if(f.endsWith('.png')){write(target,read(join(input,f)));continue;}
 const text=newsText(read(join(input,f),'utf8'));
 write(target,text);
 if(f.endsWith('.svg')){
  const image=new Resvg(text,{font:{fontFiles,loadSystemFonts:false,defaultFontFamily:'Inter'}});
  write(target.replace(/\.svg$/,'.png'),image.render().asPng());
 }
}
console.log('Prepared',Object.keys(inventory).length,'routes and public social images.');
