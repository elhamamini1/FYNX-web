'use strict';
const {test} = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const page = read('owner-growth.html'), js = read('assets/js/owner-growth.js'), server = read('backend/growth-report.js');
test('the owner growth page is private, out of search and holds no figures itself', () => {
  assert.match(page, /name="robots" content="noindex,nofollow"/); assert.equal(JSON.parse(read('scripts/site-page-metadata.json'))['owner-growth.html'].noindex, true); assert.doesNotMatch(page, /\$\d|\d+%/);
  for (const f of ['sitemap.xml', 'llms.txt']) if (fs.existsSync(path.join(root, f))) assert.doesNotMatch(read(f), /owner-growth/);
});
test('the browser only asks; the server checks the account record before reading anything', () => {
  assert.match(js, /webOwnerGrowth/); assert.doesNotMatch(js, /@|firestore|isOwner|sk_live|innerHTML/);
  const body = server.slice(server.indexOf('async function handler')); assert(body.indexOf('isOwnerRecord') < body.indexOf('reports()'), 'access is decided first'); assert.match(server, /webOwnerGrowth = functions\.runWith/);
});
test('figures say where they come from and what is missing', () => { for (const text of ['From Stripe', 'From Firebase', 'Only visitors who agreed to be counted', 'including bots', 'Not measured', 'could not be read just now', 'Estimate:']) assert(js.includes(text), text); });
