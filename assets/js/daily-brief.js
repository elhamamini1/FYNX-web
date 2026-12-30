// No email field or persistent browser record. The callable reads the
// signed-in account's verified address only when it is time to send.
import {app,auth} from '/auth/firebase.js?v=20261214-terminal-2';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import {getFunctions,httpsCallable} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-functions.js';
const consent=httpsCallable(getFunctions(app,'us-central1'),'webMailConsent',{timeout:15000});
const login=document.getElementById('daily-login'), button=document.getElementById('daily-choice'), status=document.getElementById('daily-state');
const pending=status.textContent;
let generation=0;
onAuthStateChanged(auth,user=>{
  const session=++generation;
  login.hidden=!!user;
  status.textContent='Check email availability after signing in. The web edition is available now.';
  button.hidden=true;
  button.onclick=null;
  if(!user)return;
  const current=()=>generation===session && auth.currentUser?.uid===user.uid;
  async function request(next){
    button.disabled=true;
    status.textContent=next===undefined?'Checking your signup…':'Saving your choice…';
    try{
      const {data}=await consent({action:next===undefined?'daily-read':'daily-set',expectedUid:user.uid,...(next===undefined?{}:{daily:next})});
      if(!current())return;
      if(typeof data?.daily!=='boolean' || typeof data.active!=='boolean')throw Error('Unknown signup status');
      status.textContent=data.daily?(data.active?'You’re subscribed to the Daily Brief.':'You’re on the list. Email delivery has not started.'):(next===false?'You’re unsubscribed. ': '')+(data.active?'Delivery is available.':pending);
      button.textContent=data.daily?'Unsubscribe from the Daily Brief':'Join the Daily Brief';
      button.onclick=()=>request(!data.daily);
    }catch(error){
      if(!current())return;
      status.textContent=error.code==='functions/failed-precondition'?'Verify your account email before joining.':'We couldn’t confirm your choice. Read the web edition or try again later.';
      button.textContent='Check signup again';
      button.onclick=()=>request();
    }finally{
      if(current()){button.disabled=false;button.hidden=false;}
    }
  }
  request();
});
