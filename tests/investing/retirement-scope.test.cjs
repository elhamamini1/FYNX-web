'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), {JSDOM} = require('jsdom');
const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const version = require('../../scripts/release-asset-overrides/investing.json')['assets/js/desk/investing-pages.js'];

for (const [slug, id, method, allowed, excluded, domain] of [
  ['social-security', 'social', 'socialSecurity', 'retirement', ['family','survivor','disability','other'], 'www.ssa.gov'],
  ['required-withdrawals', 'rmd', 'withdrawals', 'owner', ['inherited','roth','spouse','plan','other'], 'www.irs.gov']
]) {
  test(slug + ' requires a compatible scope and removes outdated estimates and exports', t => {
    const {window: w} = new JSDOM(read('tools/' + slug + '.html'), {runScripts:'outside-only', url:'https://fynxnews.com/tools/' + slug});
    t.after(() => w.close());
    w.matchMedia = () => ({matches:true});
    const q = selector => w.document.querySelector(selector);
    assert.ok(q('script[src="/assets/js/desk/investing-pages.js?v=' + version + '"]'));
    for (const script of ['common', 'investing-core']) w.eval(read('assets/js/desk/' + script + '.js'));
    let calls = 0;
    const core = w.FynxInvesting;
    w.FynxInvesting = {...core, [method](v) { calls++; return core[method](v); }};
    w.eval(read('assets/js/desk/investing-pages.js'));
    const form = q('#' + id + '-form'), scope = form.elements.scope, output = q('#' + id + '-output'), status = q('#' + id + '-status');
    const choose = value => { scope.value = value; scope.dispatchEvent(new w.Event('change', {bubbles:true})); };
    assert.equal(scope.value, '');
    assert.equal(calls, 0);
    assert.deepEqual(Array.from(scope.options, o => o.value), ['', allowed, ...excluded]);
    for (const value of [...excluded, '']) {
      choose(allowed);
      assert.ok(output.querySelector('table'));
      if (id === 'rmd') assert.match(output.textContent, /CSV/);
      assert.equal(form.elements.birthYear.disabled, false);
      const before = calls;
      choose(value);
      form.requestSubmit();
      assert.equal(calls, before);
      assert.equal(output.childElementCount, 0);
      assert.equal(form.elements.birthYear.disabled, true);
      if (value) {
        const link = status.querySelector('a');
        assert.equal(link.protocol, 'https:');
        assert.equal(link.hostname, domain);
        if (id === 'social' && value !== 'other') assert.equal(link.pathname, '/' + value);
      }
    }
    choose(allowed);
    form.elements.birthYear.value = '';
    form.elements.birthYear.dispatchEvent(new w.Event('input', {bubbles:true}));
    assert.equal(output.childElementCount, 0);
    form.requestSubmit();
    assert.equal(output.childElementCount, 0);
    assert.match(status.textContent, /year of birth|birth year/i);
    form.elements.birthYear.value = '1960';
    form.requestSubmit();
    assert.ok(output.querySelector('table'));
    scope.value = excluded[0];
    w.dispatchEvent(new w.PageTransitionEvent('pageshow', {persisted:true}));
    assert.equal(output.childElementCount, 0);
  });
}
