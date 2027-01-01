'use strict';
// FYNX Enterprise public page and console: structure, honesty rules and consistency with the server's role rules.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { JSDOM } = require('jsdom');
const core = require('../backend/enterprise-core.cjs');
const root = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('public permissions table matches the roles the server enforces', () => {
  const d = new JSDOM(read('enterprise/index.html')).window.document;
  const table = d.querySelector('.ent-table');
  const heads = [...table.querySelectorAll('thead th')].slice(1).map(th => th.textContent.trim());
  assert.deepEqual(heads, ['Owner', 'Administrator', 'Billing', 'Developer', 'Analyst', 'Viewer']);
  const rows = Object.fromEntries([...table.querySelectorAll('tbody tr')].map(tr => [tr.querySelector('th').textContent.trim(), [...tr.querySelectorAll('td')].map(td => td.classList.contains('yes'))]));
  const expect = {
    'See the organization': ['org.view'], 'See members and API usage': ['members.view', 'usage.view'], 'See quotas': ['quotas.view'],
    'See the agreement and audit log': ['contract.view', 'audit.view'], 'Invite and manage members': ['members.manage'], 'Split API quotas': ['quotas.manage'],
    'Edit settings and white label': ['org.update', 'whitelabel.manage'], 'Manage administrators, hand over ownership, close': ['members.manageAdmins', 'org.transfer', 'org.delete']
  };
  assert.deepEqual(Object.keys(rows).sort(), Object.keys(expect).sort());
  for (const [label, perms] of Object.entries(expect)) {
    core.ROLES.forEach((role, i) => assert.equal(rows[label][i], perms.every(p => core.can(role, p)), `${label} / ${role}`));
  }
});

test('public page makes no unverifiable claims and labels illustrations', () => {
  const html = read('enterprise/index.html'), d = new JSDOM(html).window.document;
  const text = d.body.textContent.replace(/\s+/g, ' ');
  assert.match(d.querySelector('.ent-preview figcaption').textContent, /sample values/i);
  assert.match(text, /name customers only when they say we can/i);
  for (const banned of [/trusted by/i, /SOC ?2 (certified|compliant)/i, /ISO ?27001 certified/i, /\b99\.9+% uptime/i, /our (customers|clients) include/i, /partnered with/i]) assert.doesNotMatch(text, banned);
  // Planned capabilities are visibly marked as not available.
  assert.match(d.querySelector('.ent-planned-label').textContent, /not yet available/i);
  assert.equal(d.querySelectorAll('h1').length, 1);
  assert.equal(d.querySelector('link[rel=canonical]').href, 'https://www.fynxfinanceworld.com/enterprise/');
});

test('every firm type the server accepts appears on the form and the solutions only name existing FYNX APIs', () => {
  const js = read('enterprise/enterprise.js');
  for (const id of Object.keys(core.FIRM_TYPES)) assert.match(js, new RegExp(`\\['${id}', '`), id);
  for (const id of Object.keys(core.INTERESTS)) assert.match(js, new RegExp(`\\['${id}', '`), id);
  const named = [...js.matchAll(/([A-Z][A-Za-z-]+(?: [A-Z][A-Za-z-]+)*) API\b/g)].map(m => m[1]).filter(n => !['FYNX', 'REST'].includes(n));
  const existing = new Set(['Risk', 'Indicators', 'Market Hours', 'Portfolio', 'Prop Firm Rules', 'Finance Tools', 'Options', 'Trade Journal', 'Strategy Lab', 'Pre-Trade Check']);
  for (const n of new Set(named)) assert(existing.has(n), 'Unknown API named on the Enterprise page: ' + n);
  for (const n of new Set(named)) assert(read('api/index.html').includes(n + ' API') || read('api/pricing.html').includes(n + ' API'), n);
});

test('inquiry form posts JSON only to the FYNX function and falls back to email', () => {
  const js = read('enterprise/enterprise.js');
  assert.match(js, /const INQUIRY_URL = 'https:\/\/us-central1-fynx-c7a28\.cloudfunctions\.net\/enterpriseInquiry'/);
  assert.match(js, /mailto:\$\{FALLBACK_EMAIL\}/);
  const d = new JSDOM(read('enterprise/index.html')).window.document;
  const form = d.querySelector('[data-ent-inquiry]');
  for (const name of ['name', 'email', 'company', 'firmType', 'message', 'consent', 'website_confirm']) assert(form.querySelector(`[name="${name}"]`), name);
  assert.equal(form.querySelector('[name="website_confirm"]').closest('[aria-hidden="true"]') !== null, true);
  for (const input of form.querySelectorAll('input[type=text],input[type=email],textarea,select')) assert(d.querySelector(`label[for="${input.id}"]`), input.id);
});

test('console is private, uses the server for every decision and never writes data as HTML', () => {
  const html = read('enterprise/console.html'), js = read('enterprise/console.js');
  const d = new JSDOM(html).window.document;
  assert.match(d.querySelector('meta[name=robots]').content, /noindex/);
  assert(d.body.hasAttribute('data-no-assistant'));
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|outerHTML|document\.write/);
  const used = new Set([...js.matchAll(/call\('([a-zA-Z]+)'/g)].map(m => m[1]));
  const { CONSOLE_ACTIONS } = require('../backend/enterprise-service.cjs');
  for (const a of used) assert(CONSOLE_ACTIONS.includes(a), 'Console calls unknown action ' + a);
  for (const a of CONSOLE_ACTIONS) assert(used.has(a), 'Console never offers action ' + a);
});

test('the research notebook and console cover exactly the actions exposed by the enterprise callable', () => {
  const js = read('assets/js/connected/team.js');
  const { ACTIONS, CONSOLE_ACTIONS, REVIEW_ACTIONS } = require('../backend/enterprise-service.cjs');
  assert.deepEqual([...ACTIONS].sort(), [...CONSOLE_ACTIONS, ...REVIEW_ACTIONS].sort());
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|outerHTML|document\.write/);
  const calls = [...js.matchAll(/\brun\(\s*['"]([a-zA-Z]+)['"]/g)].map(m => m[1]);
  const used = new Set(calls);
  for (const a of used) assert(REVIEW_ACTIONS.includes(a), 'Notebook calls unknown action ' + a);
  for (const a of REVIEW_ACTIONS) assert(used.has(a), 'Notebook never offers action ' + a);
});

test('Enterprise preview, deep links and delivery states work without sending a real inquiry', async () => {
  const dom = new JSDOM(read('enterprise/index.html'), {runScripts:'outside-only', url:'https://www.fynxfinanceworld.com/enterprise/?for=fintech'});
  const w = dom.window, d = w.document, get = selector => d.querySelector(selector);
  let replies = [202, 503, 200], requests = 0;
  w.AbortSignal = AbortSignal;
  w.fetch = async () => {
    const status = replies[requests++];
    return {ok: status < 300, status, json: async () => ({received: status < 300, delayed: status === 202, reference:'local-123'})};
  };
  try {
    w.eval(read('enterprise/enterprise.js'));
    await new Promise(resolve => w.addEventListener('load', resolve, {once:true}));
    assert.equal(get('#inq-type').value, 'fintech');
    assert.equal(get('#panel-fintech').hidden, false);
    for (const button of d.querySelectorAll('.preview-tabs button')) {
      button.click();
      assert.equal(button.getAttribute('aria-pressed'), 'true');
      assert.equal(get('.ent-demo:not([hidden])').id, button.getAttribute('aria-controls'));
      assert.equal(d.querySelectorAll('.ent-demo:not([hidden])').length, 1);
    }
    const submit = async () => {
      get('[data-ent-submit]').click();
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(get('[data-ent-submit]').disabled, false);
      return get('[data-ent-status]').textContent;
    };
    assert.match(await submit(), /valid work email/);
    assert.equal(requests, 0);
    const form = get('[data-ent-inquiry]');
    for (const [name,value] of Object.entries({name:'Test User', email:'test@example.invalid', company:'Example', message:'Example message for local testing.'})) {
      form.elements.namedItem(name).value = value;
    }
    get('[name=interests]').checked = get('[name=consent]').checked = true;
    assert.match(await submit(), /local-123.*delayed/);
    assert.match(await submit(), /could not be confirmed/);
    assert.match(get('[data-ent-status] a').href, /^mailto:/);
    assert.equal(get('#inq-name').value, 'Test User');
    assert.match(await submit(), /was sent.*local-123/);
    assert.equal(get('#inq-name').value, '');
    assert.equal(requests, 3);
  } finally { w.close(); }
});

test('capacity estimates preserve selected coverage, inquiry text and explicit consent', async t=>{
  const url='https://www.fynxfinanceworld.com/enterprise/?operation=markets%2Ffx&datasets=fx-reference-rates,not-a-dataset';
  const {window:w}=new JSDOM(read('enterprise/index.html'),{runScripts:'outside-only',url});
  t.after(()=>w.close());
  const get=selector=>w.document.querySelector(selector);
  let sent=0;
  w.fetch=async()=>{sent++;};
  w.eval(read('assets/js/coverage-index.js'));
  w.eval(read('enterprise/enterprise.js'));
  await new Promise(resolve=>w.addEventListener('load',resolve,{once:true}));
  assert.match(get('#coverage-notes').textContent,/FX reference rates/);
  assert.doesNotMatch(get('#coverage-notes').textContent,/not-a-dataset/);
  assert.equal(new URL(get('#plan-example').href).searchParams.get('endpoint'),'markets/fx');
  assert.equal(get('[data-mode=custom]').getAttribute('aria-pressed'),'true');
  const input=(name,value)=>{
    const field=get('#plan-'+name);
    field.value=value;
    field.dispatchEvent(new w.Event('input'));
  };
  input('items',1000);
  input('days',20);
  input('runs',3);
  input('calls',2);
  assert.equal(get('#plan-total').textContent,'120,000');
  input('seconds',40000);
  assert.ok(get('#plan-save').disabled && get('#plan-add').disabled);
  input('seconds',20);
  assert.equal(get('#plan-rate').textContent,'100');
  input('days',32);
  assert.ok(get('#plan-save').disabled);
  input('days',20);
  get('#inq-message').value='Our existing research process.';
  get('#plan-add').click();
  input('items',500);
  get('#plan-add').click();
  const draft=get('#inq-message').value;
  assert.match(draft,/^Our existing research process/);
  assert.match(draft,/60,000 requests/);
  assert.doesNotMatch(draft,/120,000/);
  assert.match(draft,/markets\/fx/);
  assert.equal(get('[name=consent]').checked,false);
  assert.equal(sent,0);
});

test('the sample console follows the server role rules, quota limit and seat limit', async t => {
  const {window:w} = new JSDOM(read('enterprise/index.html'), {runScripts:'outside-only', url:'https://www.fynxfinanceworld.com/enterprise/'});
  t.after(() => w.close());
  w.TextEncoder = TextEncoder;
  w.eval(read('api/live-engine.js') + ';window.FynxLive=FynxLive;');
  w.eval(read('enterprise/enterprise.js'));
  await new Promise(resolve => w.addEventListener('load', resolve, {once:true}));
  const d = w.document, get = selector => d.querySelector(selector), label = text => get(`.ent-preview [aria-label="${text}"]`);
  const as = role => { get('#org-role').value = role; get('#org-role').dispatchEvent(new w.Event('change')); };
  const message = () => get('[data-org-message]').textContent, text = id => get('#' + id).textContent;
  for (const role of core.ROLES) {
    as(role);
    assert.equal(!get('#overview-demo .org-locked'), core.can(role, 'quotas.view'), role + ' overview');
    assert.equal(!get('#people-demo .org-locked'), core.can(role, 'members.view'), role + ' members');
    assert.equal(!get('#audit-demo .org-locked'), core.can(role, 'audit.view'), role + ' audit');
    assert.equal(!!get('.org-stepper'), core.can(role, 'quotas.manage'), role + ' quota controls');
    assert.equal(!!get('.org-invite'), core.can(role, 'members.manage'), role + ' invite');
  }
  as('owner');
  for (let i = 0; i < 6; i++) label('Add 100,000 calls for Platform engineer').click();
  assert.match(text('overview-demo'), /2,500,000 of 2,500,000/);
  assert.match(message(), /would exceed the organization's 2,500,000/);
  get('.org-invite').click(); get('.org-invite').click();
  assert.match(text('people-demo'), /5 of 5 seats/);
  assert.match(message(), /All 5 starting seats/);
  const role = label('Role for Junior analyst');
  role.value = 'admin'; role.dispatchEvent(new w.Event('change'));
  assert.match(text('audit-demo'), /Role changedJunior analyst, now Administrator\. By Owner/);
  as('admin');
  assert.equal(label('Role for Junior analyst'), null, 'an administrator cannot manage another administrator');
  get('[data-org-reset]').click();
  assert.match(text('overview-demo'), /2,000,000 of 2,500,000/);
  assert.equal(d.querySelectorAll('.ent-solution .ent-example').length, 10);
  get('#wl-years').value = '20';
  get('[data-wl-calculator]').dispatchEvent(new w.Event('submit', {cancelable:true}));
  assert.equal(get('[data-wl-result]').textContent, '46,609.57');
});
