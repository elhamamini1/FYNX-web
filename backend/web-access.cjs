'use strict';
const {createHash,privateDecrypt}=require('node:crypto');

// Provisioned outside the repository. Bind both values to the current Admin Auth
// record so neither a recycled address nor an account email change inherits access.
function testPlan(user,env=process.env){
 if(!user?.uid||user.disabled||user.emailVerified!==true||!user.email||!env.FYNX_WEB_TEST_PLANS)return null;
 const hash=createHash('sha256').update(user.uid+'\0'+user.email.trim().toLowerCase()).digest('hex');
 const tier=JSON.parse(env.FYNX_WEB_TEST_PLANS)[hash];
 return ['free','starter','plus','pro'].includes(tier)?tier:null;
}
function access(state){
 const reading=['starter','plus','pro'].includes(state.tier);
 // Keep access previously sold with old monthly plans, including metered labs.
 const terminal=state.tier==='pro'||(reading&&state.legacy===true)?'full':state.tier==='plus'?'markets':null;
 return {reading,terminal};
}
function unlock(state,request,env=process.env){
 const {reading,terminal}=access(state);
 const {scope,wrapped}=request;
 const allowed=scope==='reading'?reading:scope==='markets'?!!terminal:scope==='terminal'&&terminal==='full';
 if(!allowed||typeof wrapped!=='string'||!/^[A-Za-z0-9+/]{512}$/.test(wrapped))return null;
 // OAEP binds the feature at build time. A key for the Terminal cannot be
 // recovered by submitting it with a less privileged feature name.
 try{
  const key=privateDecrypt({key:env.FYNX_WEB_CONTENT_KEY,oaepHash:'sha256',oaepLabel:Buffer.from('fynx-web-v1/'+scope)},Buffer.from(wrapped,'base64'));
  return key.length===32?key.toString('base64'):null;
 }catch{return null;}
}
module.exports={testPlan,access,unlock};
