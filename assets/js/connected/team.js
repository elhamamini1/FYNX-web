// Team reviews use the existing organization service. No personal notebook is synced here.
import {el, $, row, button, small, money, stamp, link} from './evidence.js?v=1';

const views=['Support','Challenge','Need more evidence'];
const signIn='/auth/login?returnTo=%2Fresearch%2Fnotebook%23team-workspace';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sender = item=>({reviewId:item.id,version:item.version});
function describe(draft) {
  const entries=[['Thesis',draft.thesis],['Counterargument',draft.counter],['Supplier or customer',draft.relation],
    ['Target',draft.target?money(draft.target):''],['Review date',draft.due]];
  return el('div',{class:'team-text'},...entries.filter(([,v])=>v).map(([label,text])=>
    el('p',null,el('strong',null,label),el('br'),text)));
}

export function attachTeam(proposals){
  const board=$('team-board'),status=$('team-status'),connect=$('team-connect'),leave=$('team-leave');
  let session=null;
  const active=s=>s===session;
  function close(reason){
    const s=session;session=null;
    if(s){clearInterval(s.timer);s.unsubscribe?.();}
    board.replaceChildren();
    status.textContent=reason;
    connect.textContent='Open team workspace';
    connect.disabled=false;leave.hidden=true;
  }
  function clearText(message){status.replaceChildren(message);}
  function writeError(err,reading){
    const code=err?.code?.replace(/^functions\//,'');
    if(code==='unauthenticated'||code==='aborted')return 'Your sign-in changed. Reopen the workspace.';
    if(code==='permission-denied')return 'Check your email verification, organization and role before reopening the workspace.';
    if(code==='resource-exhausted')return 'Review capacity reached. Check your organization’s existing reviews.';
    if(code==='invalid-argument')return 'Check the ticker, note lengths and target details. The team service may need an update.';
    if(code==='not-found'||code==='failed-precondition')return reading?
      'No active review workspace found. Check your organization settings.':
      'The review changed or is no longer accessible. Reopen the workspace to see its current state.';
    return reading?'Team reviews are unavailable. Reopen to retry or exchange review files.':
      'Update unconfirmed. Reopen the workspace to check before trying again.';
  }
  async function run(action,extra={},automatic=false){
    const s=session;
    if(!s?.uid||s.busy)return;
    const reading=action==='listReviews';
    s.busy=true;connect.disabled=true;
    if(!automatic)clearText(reading?'Checking team access…':'Saving changes…');
    if(!reading)board.inert=true;
    try{
      const payload=reading?{expectedUid:s.uid}:{expectedUid:s.uid,orgId:s.data.orgId,...extra};
      const result=await s.api.call(action,payload);
      if(!active(s))return;
      if(!result?.orgId||!Array.isArray(result.items)||result.items.length>20||
        (s.data&&s.data.orgId!==result.orgId)){
        close('Workspace changed. Reopen it to check your organization.');return;
      }
      // Leave an in-progress reply or preview alone. The server rejects writes to changed versions.
      const changed=!same(result,s.data);
      const preserving=automatic&&s.data&&result.role===s.data.role&&
        (board.contains(document.activeElement)||board.querySelector('[data-editing]'));
      if(changed&&preserving){
        clearText('Team updates available. Finish your reply or refresh to see the latest reviews.');return;
      }
      if(changed||!automatic){
        s.data=result;
        render(s);
      }
      const message={createReview:'Shared with your organization.',respondReview:'Response saved.',closeReview:'Review closed.',deleteReview:'Review deleted.'};
      if(!automatic||changed)clearText((message[action]||'Team reviews updated.')+' '+result.items.length+' of 20 review slots used.');
      connect.textContent='Refresh team reviews';
    }catch(err){if(active(s))close(writeError(err,reading));}
    finally{if(active(s)){s.busy=false;connect.disabled=false;}board.inert=false;}
  }
  function composer(s){
    const picker=el('select',null,el('option',{value:''},'Choose a ticker'));
    const preview=el('div',{'aria-live':'polite'});
    const update=()=>{
      const selected=picker.value;
      picker.replaceChildren(el('option',{value:''},'Choose a ticker'),
        ...proposals().map(p=>el('option',{value:p.symbol},p.symbol)));
      if(selected)picker.value=selected;
    };
    update();
    picker.onfocus=update;
    picker.onchange=()=>{preview.replaceChildren();};
    const prepare=button('Preview team draft',()=>{
      const draft=proposals().find(d=>d.symbol===picker.value);
      if(!draft){preview.textContent='Add a position to your briefing, then choose its ticker.';return;}
      if(!draft.thesis.trim()){preview.textContent='First enter an investment thesis under '+draft.symbol+'.';return;}
      const submit=button('Share '+draft.symbol+' with '+s.data.orgName,()=>{
        if(!active(s)||!same(draft,proposals().find(d=>d.symbol===draft.symbol))){
          preview.textContent='The position changed. Preview the current draft before sharing.';return;
        }
        run('createReview',{draft});
      });
      const cancel=button('Cancel sharing',()=>{preview.replaceChildren();picker.focus();});
      cancel.className='ci-quiet';
      preview.replaceChildren(el('div',{'data-editing':'',class:'team-preview'},
        el('h3',null,draft.symbol+' · '+s.data.orgName),describe(draft),
        small('Your member name and this snapshot will be visible to authorized team members. Remove personal information before sharing. Private edits will not change this snapshot.'),
        row(submit,cancel)));
    });
    return el('div',null,row(el('label',null,'Notebook position',picker),prepare),preview);
  }
  function review(s,item){
    const d=item.draft, replies=item.replies;
    const heading=el('summary',null,d.symbol+' · '+(item.closed?'Closed':'Open')+' · '+replies.length+' responses');
    const box=el('details',{'data-team-review':item.id},heading,
      small('Shared by '+item.author+' · '+stamp(item.createdAt)),describe(d),
      el('p',null,views.map(v=>v+' '+replies.filter(r=>r.stance===v).length).join(' · ')));
    for(const reply of replies)box.append(row(el('strong',null,reply.reviewer+' · '+reply.stance),
      el('span',{class:'ci-wide'},reply.note),small(stamp(reply.updatedAt))));
    if(!item.closed&&s.data.canRespond){
      const own=replies.find(r=>r.mine);
      const selection=el('select',{required:true},el('option',{value:''},'Choose your view'),
        ...views.map(v=>el('option',{value:v},v)));
      const note=el('textarea',{maxlength:500,required:true,rows:2});
      if(own){selection.value=own.stance;note.value=own.note;}
      const form=el('form',{autocomplete:'off'},
        el('label',null,'Your stance',selection),el('label',{class:'ci-wide'},'Evidence for your view',note),
        el('button',{type:'submit'},own?'Update team response':'Share team response'));
      form.oninput=()=>{form.dataset.editing='';note.setCustomValidity('');};
      form.onsubmit=event=>{
        event.preventDefault();
        if(!note.value.trim()){note.setCustomValidity('Include a reason for your view.');note.reportValidity();return;}
        if(active(s))run('respondReview',{...sender(item),stance:selection.value,note:note.value.trim()});
      };
      box.append(small('Only your response and member name are shared. A new response replaces your previous view.'),form);
    }
    if(item.canManage){
      const end=button('Close review',()=>{
        if(active(s)&&confirm('Close this review for all members? It will be read-only.'))run('closeReview',sender(item));
      });
      const remove=button('Delete review',()=>{
        if(active(s)&&confirm('Delete this '+d.symbol+' review and its responses for everyone? This cannot be undone.'))run('deleteReview',sender(item));
      });
      end.className=remove.className='ci-quiet';box.append(row(...(item.closed?[]:[end]),remove));
    }
    return box;
  }
  function render(s){
    const data=s.data;
    const opened=new Set([...board.querySelectorAll('[data-team-review][open]')].map(d=>d.dataset.teamReview));
    board.replaceChildren(el('h3',null,data.orgName+' · '+data.role),
      small('Checks for updates each minute while visible. Close the workspace to clear this view.'));
    if(data.canCreate)board.append(composer(s));
    else if(!data.canRespond)board.append(small('Your role has read-only access.'));
    if(!data.items.length)board.append(el('p',null,'No shared reviews yet.'));
    for(const item of data.items){
      const box=review(s,item);box.open=opened.has(item.id);board.append(box);
    }
  }
  connect.onclick=async()=>{
    if(session){
      if(board.querySelector('[data-editing]')&&!confirm('Refresh and discard your unsent reply or preview?'))return;
      await run('listReviews');return;
    }
    const s=session={};connect.disabled=true;leave.hidden=false;
    clearText('Checking your organization…');
    try{
      const api=await import('/enterprise/console-api.js?v=20261206-clean-urls-1');
      if(!active(s))return;
      s.api=api;
      const stop=api.watchUser(user=>{
        if(!active(s))return;
        if(s.uid&&user?.uid!==s.uid){close('Account changed. Shared reviews cleared.');return;}
        if(!user){
          close('');status.append(link(signIn,'Sign in'),' to review with your team. Download unsaved work before leaving.');return;
        }
        if(!user.emailVerified){close('Verify your email to open team reviews.');return;}
        if(s.uid)return;
        s.uid=user.uid;run('listReviews');
        s.timer=setInterval(()=>{if(active(s)&&!document.hidden)run('listReviews',{},true);},60000);
      });
      if(active(s))s.unsubscribe=stop;else stop();
    }catch{if(active(s))close('Could not connect to team reviews. Local files remain available.');}
  };
  leave.onclick=()=>{close('Workspace closed.');connect.focus();};
  window.addEventListener('pagehide',()=>close('Workspace closed.'));
}
