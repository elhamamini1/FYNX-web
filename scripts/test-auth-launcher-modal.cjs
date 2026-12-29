const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const source = fs.readFileSync(path.resolve(__dirname, '../assets/js/auth-launcher.js'), 'utf8');

function mount() {
  const dom = new JSDOM('<!doctype html><html><head></head><body><main id="page"><a id="signIn" href="/auth/login.html">Sign in</a><button id="other">Other action</button></main><aside id="alreadyInert" inert>Reserved</aside></body></html>', {
    url: 'https://www.fynxfinanceworld.com/home.html',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const { window } = dom;
  window.eval(source);
  const page = window.document.getElementById('page');
  const originalInert = window.document.getElementById('alreadyInert');
  const signIn = window.document.getElementById('signIn');
  return { window, page, originalInert, signIn, close: () => window.close() };
}

test('sign-in prevents focus reaching underlying page and restores previous inert state', () => {
  const ui = mount();
  try {
    ui.signIn.focus();
    ui.window.FynxAuth.open('login');
    const dialog = ui.window.document.querySelector('.fx-signin');
    const close = dialog.querySelector('.fx-signin-close');
    assert.equal(dialog.hidden, false);
    assert.equal(ui.page.hasAttribute('inert'), true);
    assert.equal(ui.originalInert.hasAttribute('inert'), true);
    assert.equal(ui.window.document.activeElement, close);

    // Simulate code or an older WebView trying to focus outside the modal.
    ui.window.document.getElementById('other').focus();
    assert.equal(ui.window.document.activeElement, close);

    ui.window.FynxAuth.close();
    assert.equal(dialog.hidden, true);
    assert.equal(ui.page.hasAttribute('inert'), false);
    assert.equal(ui.originalInert.hasAttribute('inert'), true);
    assert.equal(ui.window.document.activeElement, ui.signIn);
  } finally { ui.close(); }
});

test('opening a second sign-in view preserves the original focus return target', () => {
  const ui = mount();
  try {
    ui.signIn.focus();
    ui.window.FynxAuth.open('login');
    ui.window.FynxAuth.open('signup');
    assert.equal(ui.page.hasAttribute('inert'), true);
    ui.window.document.dispatchEvent(new ui.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert.equal(ui.window.document.querySelector('.fx-signin').hidden, true);
    assert.equal(ui.page.hasAttribute('inert'), false);
    assert.equal(ui.window.document.activeElement, ui.signIn);

    ui.window.FynxAuth.open('forgot');
    assert.equal(ui.page.hasAttribute('inert'), true);
    ui.window.FynxAuth.close();
    assert.equal(ui.page.hasAttribute('inert'), false);
  } finally { ui.close(); }
});

test('the existing login link still opens an in-page dialog', () => {
  const ui = mount();
  try {
    const ev = new ui.window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    ui.signIn.dispatchEvent(ev);
    const dialog = ui.window.document.querySelector('.fx-signin');
    assert.equal(ev.defaultPrevented, true);
    assert.equal(dialog.hidden, false);
    assert.equal(ui.page.hasAttribute('inert'), true);
    assert.match(dialog.querySelector('iframe').src, /\/auth\/login\?embed=1/);
    ui.window.FynxAuth.close();
  } finally { ui.close(); }
});

test('Escape in the same-origin sign-in iframe closes the dialog', () => {
  const ui = mount();
  try {
    ui.signIn.focus();
    ui.window.FynxAuth.open('login');
    const dialog = ui.window.document.querySelector('.fx-signin');
    const frame = dialog.querySelector('iframe');
    assert.ok(frame.contentDocument, 'Same-origin iframe document is available in this test');
    frame.dispatchEvent(new ui.window.Event('load'));
    frame.contentDocument.dispatchEvent(new ui.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert.equal(dialog.hidden, true);
    assert.equal(ui.page.hasAttribute('inert'), false);
  } finally { ui.close(); }
});

// Google and Apple must open from the page itself, with the sign-in window left in place.
function mountProvider(signInWithPopup) {
  const dom = new JSDOM('<!doctype html><html><head></head><body><main id="page"></main></body></html>', {
    url: 'https://fynxnews.com/news', runScripts: 'outside-only', pretendToBeVisual: true
  });
  const { window } = dom, loaded = [];
  class GoogleAuthProvider { constructor() { this.id = 'google.com'; } }
  class OAuthProvider { constructor(id) { this.id = id; } }
  window.loadTestModule = async url => {
    loaded.push(url);
    if (url.includes('gstatic')) return { GoogleAuthProvider, OAuthProvider, signInWithPopup };
    if (url.includes('mfa.js')) return { withMfa: async operation => { try { return await operation(); } catch { return { user: { uid: 'two-step' } }; } } };
    return { auth: { page: true }, authPersistenceReady: Promise.resolve(), prepareSignIn: async options => { assert.equal(options.popup, true); } };
  };
  window.eval(source.replaceAll('import(', 'loadTestModule('));
  return { window, loaded, close: () => window.close() };
}

test('the page behind the window opens Google and Apple and the window stays open', async () => {
  const used = [];
  const ui = mountProvider(async (auth, provider) => { assert.equal(auth.page, true); used.push(provider.id); return { user: { uid: 'reader' } }; });
  try {
    ui.window.FynxAuth.open('login');
    assert.equal(ui.loaded.length, 2, 'the sign-in SDK is ready before the first tap');
    assert.equal((await ui.window.FynxAuth.provider('google')).uid, 'reader');
    assert.equal((await ui.window.FynxAuth.provider('apple')).uid, 'reader');
    assert.deepEqual(used, ['google.com', 'apple.com']);
    assert.equal(ui.window.document.querySelector('.fx-signin').hidden, false);
    assert.equal(ui.window.location.pathname, '/news');
  } finally { ui.close(); }
});

test('provider errors keep their code and two-step accounts are asked for their code', async () => {
  let code = 'auth/popup-closed-by-user';
  const ui = mountProvider(async () => { throw Object.assign(new Error('stopped'), { code }); });
  try {
    await assert.rejects(ui.window.FynxAuth.provider('google'), { code: 'auth/popup-closed-by-user' });
    code = 'auth/multi-factor-auth-required';
    assert.equal((await ui.window.FynxAuth.provider('google')).uid, 'two-step');
  } finally { ui.close(); }
});

test('the two-step prompt keeps focus and Escape does not close the sign-in window', () => {
  const ui = mount();
  try {
    ui.window.FynxAuth.open('login');
    const prompt = ui.window.document.createElement('dialog'); prompt.setAttribute('open', '');
    const code = ui.window.document.createElement('input'); prompt.append(code); ui.window.document.body.append(prompt);
    code.focus();
    assert.equal(ui.window.document.activeElement, code);
    code.dispatchEvent(new ui.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert.equal(ui.window.document.querySelector('.fx-signin').hidden, false);
  } finally { ui.close(); }
});

test('only the active same-origin sign-in frame can send modal messages', () => {
  const ui = mount();
  try {
    ui.window.FynxAuth.open('login');
    const frame = ui.window.document.querySelector('.fx-signin iframe');
    const send = (source,origin,height) => ui.window.dispatchEvent(new ui.window.MessageEvent('message',{
      source,origin,data:{fynxAuth:'size',height}
    }));
    send(ui.window,ui.window.location.origin,500);
    send(frame.contentWindow,'https://other.example',500);
    send(frame.contentWindow,ui.window.location.origin,'500');
    assert.equal(frame.style.height,'');
    send(frame.contentWindow,ui.window.location.origin,500);
    assert.equal(frame.style.height,'500px');
  } finally { ui.close(); }
});
