'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {JSDOM} = require('jsdom');
const {countries} = require('../../lib/wiki/atlas-data.cjs');
const {atlas} = require('../../lib/wiki/atlas.cjs');
const {notes} = require('../../lib/wiki/atlas-notes.cjs');

// Keep the offline suite deterministic. Check each new source with its publisher
// before extending this list, including any regional or international agencies.
const publishers = {
  AE:['centralbank.ae'], AU:['rba.gov.au'], BR:['bcb.gov.br'], CA:['bankofcanada.ca'],
  CH:['snb.ch'], CN:['hkex.com.hk','hkma.gov.hk'], DE:['deutsche-finanzagentur.de'],
  FR:['aft.gouv.fr'], GB:['dmo.gov.uk','bankofengland.co.uk'], IN:['rbi.org.in'],
  JP:['boj.or.jp','mof.go.jp'], SA:['ndmc.gov.sa'], SG:['bis.org'],
  TW:['twse.com.tw','cbc.gov.tw','cdic.gov.tw'], US:['treasurydirect.gov','federalreserve.gov','helpwithmybank.gov'],
  VA:['economy-finance.ec.europa.eu','ior.va','asif.va'], ZA:['resbank.co.za']
};
const profiles = countries();

test('U.S. profile distinguishes policy tools from rates and limits deposit coverage by ownership', () => {
  const policy = notes.US.find(n => n.publisher === 'Federal Reserve Board');
  assert.match(policy.text, /target range for the federal funds rate/);
  assert.match(policy.text, /reserve balances/);
  assert.match(policy.text, /overnight reverse repurchase/);
  assert.doesNotMatch(policy.text, /%/);
  const insurance = notes.US.find(n => n.title.includes('FDIC'));
  assert.match(insurance.text, /per depositor at each insured bank for each ownership category/);
  assert.match(insurance.text, /share that limit/);
  assert.match(insurance.text, /Stocks and mutual funds remain uninsured by the FDIC/);
});

test('atlas notes map to real economies and cite distinct institutional sources', () => {
  assert.deepEqual(Object.keys(notes).sort(), Object.keys(publishers).sort());
  const names = new Set(profiles.map(p => p.code));
  const texts = new Set();
  for (const [code, entries] of Object.entries(notes)) {
    assert.ok(names.has(code), code);
    assert.ok(entries.length >= 2);
    assert.equal(new Set(entries.map(n => n.title)).size, entries.length);
    assert.equal(new Set(entries.map(n => n.url)).size, entries.length);
    for (const {title, text, publisher, url} of entries) {
      for (const s of [title, text, publisher]) {
        assert.equal(s.trim(), s);
        assert.ok(s.length && !/[<>\x00-\x1f]/.test(s));
      }
      assert.ok(!texts.has(text), title);
      texts.add(text);
      const source = new URL(url);
      assert.equal(source.protocol, 'https:');
      assert.equal(source.username + source.password + source.port, '');
      assert.ok(publishers[code].includes(source.hostname.replace(/^www\./, '')), url);
      assert.notEqual(source.pathname, '/');
    }
  }
});

test('institutional context and citations remain readable even without World Bank observations', () => {
  const pages = atlas(profiles, {title:'Country finance atlas', intro:'', stat:''}, '');
  const byRoute = new Map(pages.map(p => [p.route, p.content]));
  for (const profile of profiles) {
    const entries = notes[profile.code];
    const observed = Object.keys(profile.indicators).length > 0;
    if (!observed) assert.ok(entries?.length, profile.name);
    if (!entries) continue;
    const doc = JSDOM.fragment(byRoute.get('/wiki/country/' + profile.code.toLowerCase()));
    assert.equal(Boolean(doc.querySelector('#indicators')), observed);
    const section = doc.querySelector('#institutions');
    assert.ok(section, profile.name);
    for (const {title, text, publisher, url} of entries) {
      assert.ok(section.textContent.includes(title));
      assert.ok(section.textContent.includes(text));
      const link = [...section.querySelectorAll('a')].find(a => a.getAttribute('href') === url);
      assert.ok(link?.textContent.includes(publisher), title);
    }
  }
});
