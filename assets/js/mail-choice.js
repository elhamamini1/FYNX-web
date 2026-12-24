/* The reader's yes or no to FYNX emails, kept in their account (webMailConsent). Shown only when email is switched on. */
let services;
async function call(data) {
  services ||= Promise.all([import('/auth/firebase.js?v=20261206-clean-urls-1'), import('https://www.gstatic.com/firebasejs/10.12.5/firebase-functions.js')]).then(([config, sdk]) => sdk.httpsCallable(sdk.getFunctions(config.app, 'us-central1'), 'webMailConsent', {timeout: 15000}));
  try { return (await (await services)(data)).data; } catch (error) { services = null; throw error; }
}
export const setMail = consent => call({action: 'set', consent});
export async function mountMail(host) {
  if (!host || !window.FYNX_GROWTH?.mail) return;
  const label = document.createElement('label'), box = document.createElement('input'), text = document.createElement('span'), note = document.createElement('p');
  label.style.cssText = 'display:flex;gap:12px;align-items:center;min-height:44px;cursor:pointer'; box.type = 'checkbox'; box.style.cssText = 'width:20px;height:20px;flex:none'; box.disabled = true; note.setAttribute('role', 'status'); note.style.cssText = 'margin:4px 0 0;font-size:13px';
  text.textContent = 'Email me tips for getting started and a weekly summary. I can stop at any time.'; label.append(box, text); host.append(label, note); host.hidden = false;
  try { box.checked = (await call({action: 'read'})).consent; box.disabled = false; } catch { note.textContent = 'Your email choice could not be loaded. Reload to try again.'; return; }
  box.addEventListener('change', async () => {
    const wanted = box.checked; box.disabled = true; note.textContent = 'Saving…';
    try { box.checked = (await setMail(wanted)).consent; note.textContent = box.checked ? 'Saved. FYNX emails are on.' : 'Saved. FYNX emails are off.'; }
    catch (error) { box.checked = !wanted; note.textContent = /failed-precondition/.test(error?.code || '') ? 'Confirm your email address first, then turn this on.' : 'That was not saved. Try again.'; }
    box.disabled = false; box.focus();
  });
}
const host = document.querySelector('[data-mail-choice]'); if (host) mountMail(host);
