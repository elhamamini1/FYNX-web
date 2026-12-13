'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const release = require('./build-release-assets.cjs');

test('Terminal chip keyboard focus ships behind the current scoped cache identity', () => {
  const asset = 'assets/js/terminal/app.js';
  const pin = release.SCOPED_ASSET_VERSIONS[asset];
  // The focus fix first shipped with this pin; newer releases carry it forward.
  assert.ok(pin && pin >= '20261210-terminal-keyboard-focus-1', 'app.js must ship at or after the focus-fix release');
  assert.equal(release.ASSET_VERSIONS[asset], pin);
  assert(release.ASSETS.includes(asset));
  const stale = '<script src="/' + asset + '?v=stale"></script>';
  assert.equal(release.rewriteReferences(stale, 'terminal.html', new Set(release.ASSETS)), '<script src="/' + asset + '?v=' + pin + '"></script>');
  const html = fs.readFileSync(path.resolve(__dirname, '../terminal.html'), 'utf8');
  const appScripts = page => [...page.matchAll(/<script\b[^>]*\ssrc="(\/assets\/js\/terminal\/app\.js[^"]*)"[^>]*>/g)].map(m => m[1]);
  const expected = '/' + asset + '?v=' + pin;
  const checkedIn = appScripts(html);
  assert.equal(checkedIn.length, 1, 'the Terminal shell must load app.js exactly once');
  // PR CI reads the checkout; some integration jobs pass in an already-built shell.
  // The known checkout boot pin includes the focus fix, but the release build must
  // actually emit the current scoped URL, not retain or duplicate that earlier pin.
  assert.ok(checkedIn[0] === expected || checkedIn[0] === '/' + asset + '?v=20261213-qlib-1',
    'the Terminal shell must use the known source boot pin or the current release pin');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'fynx-terminal-keyboard-release-'));
  try {
    const builtPage = path.join(temp, 'terminal.html');
    fs.writeFileSync(builtPage, html);
    release.build(temp);
    assert.deepEqual(appScripts(fs.readFileSync(builtPage, 'utf8')), [expected],
      'the emitted Terminal must use only the current focus-compatible app.js URL');
    assert.deepEqual(release.build(temp).changed, [], 'rebuilding must leave the published shell unchanged');
  } finally {
    fs.rmSync(temp, {recursive:true,force:true});
  }
});

test('compact desktop launcher clearance ships in the single Terminal phone stylesheet', () => {
  const asset = 'assets/css/terminal-phone.css';
  const pin = release.SCOPED_ASSET_VERSIONS[asset];
  assert.ok(pin && pin >= '20261213-terminal-assistant-compact-1');
  const css = fs.readFileSync(path.resolve(__dirname, '../', asset), 'utf8');
  assert.match(css, /@media \(min-width:761px\)\{\s*html body\.fx-terminal \.fa-root:not\(\.is-open\)\{bottom:max\(44px,var\(--fa-lift,0px\)\)\}/);
  const shell = fs.readFileSync(path.resolve(__dirname, '../terminal.html'), 'utf8');
  const rewritten = release.rewriteReferences(shell, 'terminal.html', new Set(release.ASSETS));
  const refs = [...rewritten.matchAll(/\bhref="(\/assets\/css\/terminal-phone\.css[^"]*)"/g)].map(match=>match[1]);
  assert.deepEqual(refs, ['/' + asset + '?v=' + pin]);
});
