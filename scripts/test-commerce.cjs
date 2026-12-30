'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { JSDOM } = require('jsdom');
const { active, PROPOSED, sellable } = require('../backend/consumer-catalog.cjs');
const { PLANS } = require('../backend/consumer-core.cjs');
const { access } = require('../backend/web-access.cjs');
const plans = require('../content/plans-section.cjs');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');

test('the public Wallet page keeps its tools, and the optional pause notice keeps support and privacy paths', t => {
  const {packageWallet} = require('./package-wallet.cjs');
  const target = fs.mkdtempSync(path.join(os.tmpdir(),'wallet-preview-'));
  t.after(() => fs.rmSync(target, {recursive:true,force:true}));
  // The site build publishes the page the owner reopened, byte for byte.
  require('./package-wallet.cjs')(path.join(root,'wallet'),target);
  for (const name of ['index.html','owner.html','wallet-privacy.html','public-site/app.js'])
    assert.ok(fs.readFileSync(path.join(target,name)).equals(fs.readFileSync(path.join(root,'wallet',name))),name);
  packageWallet(path.join(root,'wallet'),target,{paused:true});
  for (const name of ['index.html','owner.html']) {
    const doc = new JSDOM(fs.readFileSync(path.join(target,name),'utf8')).window.document;
    assert.match(doc.body.textContent,/Wallet is paused/);
    assert.ok(doc.querySelector('a[href="/contact"]'));
    assert.ok(doc.querySelector('a[href="mailto:fynxteam5@gmail.com?subject=FYNX%20Finance%20World%20Wallet%20waitlist%20removal"]'));
    assert.equal(doc.querySelector('form,script,iframe'),null);
  }
});

test('demo is reachable for guests and Essential, and paid plans agree with the server', () => {
  const dom = new JSDOM(read('pro.html'),{runScripts:'outside-only'});
  dom.window.eval(read('assets/js/fynx-plan.js'));
  const {document:doc,FYNXPlan:P} = dom.window;
  const rows = [...doc.querySelectorAll('[data-row=terminal] td')].map(td=>td.textContent);
  const cards = [...doc.querySelectorAll('.fxm-plans .fxm-plan')];
  assert.equal(P.CATALOG,active.id);
  assert.deepEqual(cards.map(card=>card.querySelector('.fxm-requires')?.textContent || ''), ['', 'Advanced Terminal labs require Professional', '', '']);
  for (const [i,tier] of [null,'plus','pro','starter'].entries()) {
    const terminal = access({tier}).terminal;
    if (!terminal) {
      assert.equal(rows[i], 'Historical market replay');
      assert.match(cards[i].textContent,/historical prices/i);
      assert.ok(doc.querySelector('#plans .ft-access a[href="/terminal?demo=1"]'));
      assert.match(doc.querySelector('#plans .ft-access').textContent,/Guests enter an email/);
    } else if (terminal==='markets') assert.match(rows[i],/4 panels/);
    else assert.match(rows[i],/Every desk/);
    if (tier) {
      const price = active.prices.find(p=>p.tier===tier && p.interval===PLANS[tier].interval);
      assert.equal(price.cents,PLANS[tier].cents);
      assert.equal(P.PRICES[tier],plans.usd(price.cents));
      assert.equal(P.PERIODS[tier],price.interval);
      const count = price.interval === 'week' ? 52 : 12;
      const total = plans.usd(price.cents * count);
      assert.equal(P.yearlyCost(tier).total, total);
      assert.equal(P.yearlyCost(tier).count, count);
      assert.equal(cards[i].querySelector('h3').textContent, total + 'over a year');
      assert.ok(cards[i].querySelector('.fine').textContent.includes(P.PRICES[tier]));
      assert.match(cards[i].textContent,new RegExp(PLANS[tier].saved+' saved'));
    }
  }
  assert.equal(access({tier:'starter',legacy:true}).terminal,'full');
  assert.equal(access({tier:'plus',legacy:true}).terminal,'full');
  assert.match(doc.querySelector('#billing-help').textContent,/receipts/i);
  assert.match(doc.querySelector('#billing-help').textContent,/Apple/);
  dom.window.close();
});

test('weekly comparison comes from the approved catalog and remains static on an unchanged build', {skip: sellable(PROPOSED)}, () => {
  assert.ok(read('pro.html').includes(plans.renderCurrent(active)));
  const html = plans.renderCurrent(active);
  for (const total of ['$155.48','$119.88','$251.88','$35.60']) assert.ok(html.includes(total));
  assert.ok(!html.includes('$5.99'));
  const changed = {...active,prices:active.prices.map(p=>p.tier==='starter'?{...p,cents:300}:p)};
  const totals = plans.comparison(changed);
  assert.equal(totals.starter,15600);
  assert.equal(totals.starter-totals.plus,3612);
});

test('the free Journal access copy matches the actual sign-in gate',()=>{
  assert.match(read('journal.html'), /data-mode="required" data-tool="journal"/);
  assert.match(read('index.html'), /Trading journal · Free sign-in required/);
  assert.match(read('pro.html'), /Journal with a free account/);
  assert.match(read('tools/position-size.html'), /Open Journal to review a trade \(free sign-in required\)/);
  assert.doesNotMatch(read('CONSUMER-PLANS.md'),/Journal remain free without an account/);
});
