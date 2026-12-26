// The notebook remains usable if sign-in or the separate growth service is unavailable.
import {el, button, link, row, small, finite, ticker, normalize} from './evidence.js?v=1';

let auth, invoke, owner, list, status, refresh, preferences;
const settings = '/notifications#market-preferences';
const signIn = '/auth/login?returnTo=%2Fresearch%2Fnotebook%23cloud-alerts';
const uid = user => user && !user.isAnonymous ? user.uid : null;
const current = session => session === owner && session.id === uid(auth?.currentUser);
const supported = symbol => typeof symbol === 'string' && ticker(symbol) && /^[A-Z][A-Z0-9]{0,5}(?:-[A-Z])?$/.test(symbol);
const valid = r => supported(r?.symbol) &&
  ['above','below'].includes(r.direction) && finite(r.threshold) && r.threshold > 0 && r.threshold <= 1e8 &&
  finite(r.move) && r.move >= 0 && r.move <= 10000;
const describe = r => r.symbol + ' at or ' + r.direction + ' $' + r.threshold +
  ' and a move of at least ' + r.move + '% in either direction since the prior close.';
const sameRule = (a,b) => ['symbol','direction','threshold','move'].every(key => a[key] === b[key]);
const snapshot = p => ({symbol:normalize(p.symbol),direction:p.direction,threshold:p.threshold,move:p.move});
const ignoreDrafts = () => document.querySelectorAll('[data-alert-draft]').forEach(node => node.replaceChildren());

function showRules(session) {
  const {rules, enabled, emailReady, pushReady} = session.data;
  preferences.textContent = [
    enabled ? 'In-app alerts enabled.' : 'Alerts paused by account preferences. Check in-app, market and research alerts.',
    emailReady ? 'Email available.' : 'Email requires a verified address and email alerts.',
    pushReady ? 'Push enabled in settings. Device permission is also required.' : 'Push requires browser notifications.'
  ].join(' ');
  list.replaceChildren(...rules.map(rule => {
    const channels = ['In-app'];
    if (rule.email) channels.push(emailReady ? 'email' : 'email unavailable');
    if (rule.push) channels.push(pushReady ? 'push' : 'push unavailable');
    const remove = button('Remove ' + rule.symbol + ' alert', () => {
      if (current(session) && !session.busy && confirm('Remove the saved background alert for ' + rule.symbol + '?')) {
        request(session, {action:'notebookDelete',symbol:rule.symbol});
      }
    });
    remove.className = 'ci-quiet';
    return row(el('div',{class:'ci-wide'}, describe(rule), small(channels.join(' · '))), remove);
  }));
}
async function request(session, payload, feedback) {
  if (!current(session) || session.busy) return;
  const setting = payload.action === 'notebookSet', reading = payload.action === 'notebookRead';
  session.busy = true;
  refresh.disabled = true;
  const message = text => {
    status.textContent = text;
    if (feedback?.isConnected) feedback.textContent = text;
  };
  ignoreDrafts();
  message(reading ? 'Checking saved alerts…' : setting ? 'Saving your alert…' : 'Removing your alert…');
  try {
    const {data} = await invoke({...payload, expectedUid:session.id});
    if (!current(session)) return;
    if (!Array.isArray(data?.rules) || data.rules.length > 10 ||
        !data.rules.every(r => valid(r) && typeof r.email === 'boolean' && typeof r.push === 'boolean') ||
        !['enabled','emailReady','pushReady'].every(k => typeof data[k] === 'boolean')) throw Error();
    const saved = data.rules.find(r => r.symbol === payload.symbol);
    if (setting && (!saved || !sameRule(saved,payload) || saved.push !== payload.push || saved.email !== payload.email)) throw Error();
    if (!reading && !setting && saved) throw Error();
    session.data = data;
    showRules(session);
    message(reading ? data.rules.length + ' of 10 background alerts saved.' :
      setting ? 'Saved ' + payload.symbol + ' for one alert. Manage it under Background alerts.' :
      'Removed the saved alert for ' + payload.symbol + '.');
  } catch (error) {
    if (!current(session)) return;
    // A timeout does not establish whether the server applied a write.
    session.data = null;
    list.replaceChildren();
    preferences.textContent = '';
    message(error?.code === 'functions/unauthenticated' ? 'Please sign in again to manage alerts.' :
      reading ? 'Background alerts unavailable. You can still check both conditions in this tab.' :
      'Change unconfirmed. Refresh saved alerts and check your notification preferences before retrying.');
  } finally {
    if (current(session)) { session.busy = false; refresh.disabled = false; }
  }
}

export async function attachAlerts(container,onAccountChange) {
  if (!container) return;
  list = el('div');
  status = el('p',{role:'status'},'Checking account…');
  preferences = small('');
  refresh = button('Refresh saved alerts', () => {
    if (owner?.id) request(owner, {action:'notebookRead'});
  });
  refresh.hidden = true;
  container.append(
    el('p',null,'Open a ticker’s two-condition alert to save one rule per US stock or ETF. A saved rule remains separate from this notebook, even if you remove the position.'),
    small('FYNX checks batches every five minutes on US trading days, from 9:30 a.m. ET until 30 minutes after the regular or early close. Quotes may be up to 30 minutes old. Your check can take longer and may miss moves. Rules expire after one match. Delivery depends on settings and quiet hours and is not guaranteed.'),
    status, preferences, list, el('div',{class:'ci-links ci-hide-print'},refresh,link(settings,'Notifications and preferences →')));
  try {
    const [config, identity, sdk] = await Promise.all([
      import('/auth/firebase.js?v=20261214-terminal-2'),
      import('https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/10.12.5/firebase-functions.js')
    ]);
    auth = config.auth;
    invoke = sdk.httpsCallable(sdk.getFunctions(config.app,'us-central1'),'webResearchAlerts',{timeout:20000});
    identity.onAuthStateChanged(auth,user => {
      if (owner?.id && owner.id !== uid(user)) onAccountChange?.();
      owner = {id:uid(user)};
      ignoreDrafts();
      preferences.textContent = '';
      list.replaceChildren();
      refresh.hidden = !owner.id;
      if (owner.id) request(owner,{action:'notebookRead'});
      else status.replaceChildren(link(signIn,'Sign in'), ' to manage background alerts. Download your notebook before leaving.');
    });
  } catch {
    status.textContent = 'Could not connect to background alerts. Reload to retry. Local checks still work.';
  }
}

export function ruleButton(p) {
  const draft = el('div',{'data-alert-draft':'',role:'status'});
  const review = button('Review background alert', () => {
    draft.replaceChildren();
    const session = owner;
    if (!session?.id || !current(session) || !session.data || session.busy) {
      draft.append(link('#cloud-alerts','Check sign-in and refresh saved alerts first →'));
      return;
    }
    const {rules,enabled,emailReady,pushReady} = session.data;
    if (!enabled) {
      draft.append('Alerts are paused. ',link(settings,'Review notification preferences →'));
      return;
    }
    const rule = snapshot(p);
    if (!supported(rule.symbol)) {
      draft.textContent = 'Use a US stock or ETF symbol with up to six letters or digits and an optional share class.';
      return;
    }
    if (!valid(rule)) {
      draft.textContent = 'Set a positive alert price and a minimum absolute day move (0 to 10,000%).';
      return;
    }
    const prior = rules.find(r => r.symbol === rule.symbol);
    if (!prior && rules.length >= 10) {
      draft.append(link('#cloud-alerts','Remove one of your ten saved alerts first →'));
      return;
    }
    const channels = el('select',null,el('option',{value:'app'},'In-app only'),
      emailReady ? el('option',{value:'email'},'In-app and email') : null,
      pushReady ? el('option',{value:'push'},'In-app and push') : null,
      emailReady && pushReady ? el('option',{value:'both'},'In-app, email and push') : null);
    const approve = button((prior ? 'Replace' : 'Enable') + ' one-time alert for ' + rule.symbol, () => {
      if (!current(session) || !sameRule(rule,snapshot(p))) {
        draft.textContent = 'The rule or account changed. Review it again before saving.';
        return;
      }
      request(session,{action:'notebookSet',...rule,consent:true,
        email:['email','both'].includes(channels.value), push:['push','both'].includes(channels.value)}, draft);
    });
    const cancel = button('Cancel', () => { draft.replaceChildren(); review.focus(); });
    cancel.className = 'ci-quiet';
    draft.append(el('p',null,describe(rule)),el('label',null,'Delivery for ' + rule.symbol,channels),
      small((prior ? 'This replaces your saved rule and channels. ' : '') +
        'Store this rule and delivery choices in your FYNX account. Share counts and notes stay out of the alert. Checks use delayed data and may miss moves.'),
      row(approve,cancel),link('#cloud-alerts','View saved alerts and delivery limits →'));
  });
  return el('div',{class:'ci-hide-print'},review,draft);
}
