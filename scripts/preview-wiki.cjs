'use strict';
const path = require('node:path');
const fs = require('node:fs');
const {build} = require('./build-wiki.cjs');
const {createServer} = require('./serve-static-preview.cjs');
const dist=path.resolve(__dirname,'../dist');
if (!fs.existsSync(path.join(dist,'wiki.html'))) throw Error('Run npm run vercel-build first');
const release=process.argv[2]==='--release';
const root=release?dist:path.resolve(__dirname,'../output/wiki-preview');
if (!release) {
  fs.rmSync(root,{recursive:true,force:true});
  fs.cpSync(dist,root,{recursive:true});
  build(root,{preview:true});
}
const server=createServer({root,compress:true});
const host=release?'0.0.0.0':'127.0.0.1';
server.listen(Number(process.env.PORT||(release?3000:8788)),host,()=>{
  console.log(release?'Release package':'Unpublished drafts', 'http://'+host+':'+server.address().port+'/wiki');
});
