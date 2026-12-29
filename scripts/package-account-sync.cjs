'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]||path.join(root,'.deploy-work','account-sync')),source=path.join(out,'functions');
fs.mkdirSync(source,{recursive:true});
for(const file of [
  'account-sync.js','account-sync-core.cjs','account-sync-service.cjs','account-sync-membership.cjs','account-sync-delete.cjs',
  'owner-access.cjs','web-access.cjs','consumer-live-policy.cjs','consumer-core.cjs','consumer-offers.cjs','consumer-catalog.cjs'
])fs.copyFileSync(path.join(root,'backend',file),path.join(source,file));
require('./write-function-manifest.cjs')(source,'fynx-account-sync','account-sync.js',['firebase-admin','firebase-functions','stripe']);
fs.writeFileSync(path.join(out,'firebase.json'),JSON.stringify({functions:[{source:'functions',codebase:'fynx-account-sync',runtime:'nodejs22',ignore:['node_modules','.git','*.log']}]},null,2)+'\n');
console.log('Prepared isolated account-sync source: '+out+'. No deployment or Firestore rule replacement performed.');
