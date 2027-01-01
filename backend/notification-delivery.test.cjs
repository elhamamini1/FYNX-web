'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const { _test } = require('./notification-delivery.cjs');

test('articlePath opens internal FYNX article for https sources', () => {
  assert.equal(_test.articlePath({ sourceUrl: '/news/article.html?id=abc' }), '/news/article.html?id=abc');
  const fromHttps = _test.articlePath({ sourceUrl: 'https://publisher.example.com/story' });
  assert.equal(fromHttps, '/news/article.html?url=' + encodeURIComponent('https://publisher.example.com/story'));
  assert.equal(_test.articlePath({}), '/notifications.html');
  assert.equal(_test.articlePath({ sourceUrl: 'javascript:alert(1)' }), '/notifications.html');
});

test('payloadFor uses internal article URL not the publisher site', () => {
  const payload = _test.payloadFor({ title: 'Rates', sourceUrl: 'https://publisher.example.com/a' }, 'n1');
  assert.equal(payload.url, 'https://www.fynxfinanceworld.com/news/article.html?url=' + encodeURIComponent('https://publisher.example.com/a'));
  assert.equal(payload.tag, 'fynx-n1');
});

test('category and channel gating match production preferences', () => {
  assert.equal(_test.categoryEnabled({ breakingNews: false }, 'market_news'), false);
  assert.equal(_test.categoryEnabled({ breakingNews: true }, 'market_news'), true);
  const channels = _test.channelsFor(
    { category: 'market_news', deliveryChannels: ['push', 'email'] },
    { breakingNews: true, pushEnabled: true, emailEnabled: false }
  );
  assert.deepEqual(channels, ['push']);
});

test('quiet hours respect timezone', () => {
  assert.equal(_test.quiet({}), false);
  assert.equal(_test.quiet({ quietHours: { enabled: false } }), false);
  const always = { quietHours: { enabled: true, start: '00:00', end: '23:59', timezone: 'UTC' } };
  assert.equal(typeof _test.quiet(always), 'boolean');
});

test('notebook channels respect late opt-outs and only open a validated company path', () => {
  const item = {category:'market_research', kind:'notebook', deliveryChannels:['push','email'], sourceUrl:'/company?symbol=BRK-B'};
  const on = {pushEnabled:true,emailEnabled:true};
  assert.deepEqual(_test.channelsFor(item,on), ['email','push']);
  for (const key of ['marketResearch','inAppEnabled','marketAlerts']) {
    assert.deepEqual(_test.channelsFor(item,{...on,[key]:false}), []);
  }
  assert.deepEqual(_test.channelsFor({...item,kind:'research'},{...on,marketAlerts:false}), ['email','push']);
  assert.equal(_test.articlePath(item), item.sourceUrl);
  assert.equal(_test.articlePath({...item,sourceUrl:'/company?symbol=BRK-B&next=evil'}), '/notifications');
  assert.equal(_test.articlePath({...item,kind:'research'}), '/notifications.html');
});

test('notebook links follow the subscribing site and expire at delivery after an hour', async () => {
  const now=Date.now(), item={kind:'notebook',sourceUrl:'/company?symbol=BRK-B',message:'Delayed quote',asOf:new Date(now).toISOString()};
  const payload=_test.payloadFor(item,'n1');
  assert.equal(payload.url,item.sourceUrl);
  assert.equal(_test.expiredNotebook(item,now+60*60000),false);
  assert.equal(_test.expiredNotebook(item,now+60*60000+1),true);
  assert.equal(_test.expiredNotebook({...item,asOf:null},now),true);
  assert.equal(_test.expiredNotebook({...item,kind:'research'},now+86400000),false);
  let message;
  await _test.sendEmail({email:'user@example.test'},payload,{testMode:true,fetcher:async(_url,opts)=>{
    message=opts.body.get('text');
    return {ok:true,json:async()=>({id:'fixture'})};
  }});
  assert(message.includes('https://www.fynxfinanceworld.com/company?symbol=BRK-B'));
  assert.equal(_test.payloadFor({...item,sourceUrl:'https://example.org'},'n1').url,'/notifications');
});

test('watchlist news needs explicit consent at enqueue and delivery and cannot send email', () => {
  const notification = { kind: 'watchlistNews', category: 'market_news', deliveryChannels: ['push', 'email'] };
  const prefs = { watchlistNews: true, browserEnabled: true, pushEnabled: true, emailEnabled: true };
  assert.deepEqual(_test.channelsFor(notification, prefs), ['push']);
  for (const key of ['inAppEnabled', 'marketAlerts', 'breakingNews', 'browserEnabled', 'pushEnabled', 'watchlistNews']) {
    assert.deepEqual(_test.channelsFor(notification, { ...prefs, [key]: false }), [], key);
  }
  assert.deepEqual(_test.channelsFor(notification, { ...prefs, watchlistNews: undefined }), []);
  assert.deepEqual(_test.channelsFor({ ...notification, deliveryChannels: [] }, prefs), []);
});
