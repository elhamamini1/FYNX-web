'use strict';
// Which email, if any, a reader should get next. Pure decisions; growth-mail.js does the storage and sending.
// Every message here needs the reader's own yes. Receipts, renewals and failed payments are sent by Stripe and
// address checks by Firebase, so they are not repeated here.
const HOUR = 3600000, DAY = 24 * HOUR, SITE = 'https://fynxnews.com';
const link = (path, id) => SITE + path + (path.includes('?') ? '&' : '?') + 'utm_source=email&utm_campaign=' + id;
const MESSAGES = Object.freeze({
  welcome: {subject: 'Welcome to FYNX', intro: 'Your account is ready. It keeps your watchlists, research notes and saved results together on every device you sign in to.', action: ['Set up your dashboard', '/home?setup=1'], more: 'It takes two quick choices, and you can change them later.'},
  watchlist: {subject: 'Build your first watchlist', intro: 'Add up to eight markets to your dashboard. You will see their latest delayed prices and the headlines that mention them.', action: ['Open your dashboard', '/home']},
  tools: {subject: 'Three free tools to try', intro: 'Position size: work out lots from your balance, risk and stop.\nEconomic calendar: see this week’s releases in your own time zone.\nTrading journal: record your plan, result and notes for each trade.', action: ['See every free tool', '/calculator']},
  pro: {subject: 'What the paid plans add', intro: 'Your free account stays free. The paid plans add FYNX briefs, journal analytics, stress tests and the Terminal. The comparison table shows what each plan includes and what it costs.', action: ['Compare plans', '/pro#plans']},
  checkout: {subject: 'Your FYNX checkout was not finished', intro: 'You opened a checkout and did not complete it. You have not been charged through that page.', action: ['Return to the plans', '/pro#plans'], more: 'If something went wrong, reply to this email or contact support.'},
  inactive: {subject: 'Your FYNX workspace is still here', intro: 'You have not visited for a few weeks. Your watchlists, notes and journal are kept as you left them.', action: ['Open your dashboard', '/home']},
  daily: {subject:'FYNX Daily Brief',intro:'Recent market briefs from FYNX Intelligence',action:['Read the daily briefing','/briefings']},
  weekly: {subject: 'This week on FYNX', intro: '', action: ['Read more on FYNX', '/intelligence/']}
});
// [message, earliest age of the consent, latest age]. Missing a window skips that message for good.
const SEQUENCE = Object.freeze([['welcome', 0, 3], ['watchlist', 1, 5], ['tools', 3, 8], ['pro', 5, 12]].map(([id, from, to]) => Object.freeze({id, from: from * DAY, to: to * DAY})));
// At most one a day and four in any seven days. The weekly email waits until the first week is over.
const GAP = 20 * HOUR, WEEK_MAX = 4;

/* person: {verified, disabled, paid, lastActive, checkoutAt}, contact: {consent, consentAt, sent: {id: time}} */
function nextMessage(person, contact, now = Date.now(), {weekly = false} = {}) {
  if (!person?.verified || person.disabled || contact?.consent !== true || !Number.isFinite(contact.consentAt)) return null;
  const sent = contact.sent && typeof contact.sent === 'object' ? contact.sent : {}, times = Object.values(sent).filter(Number.isFinite), age = now - contact.consentAt;
  if (times.some(t => now - t < GAP) || times.filter(t => now - t < 7 * DAY).length >= WEEK_MAX) return null;
  if (!person.paid && Number.isFinite(person.checkoutAt) && now - person.checkoutAt >= 20 * HOUR && now - person.checkoutAt <= 4 * DAY && !(now - (sent.checkout || 0) < 60 * DAY)) return 'checkout';
  for (const step of SEQUENCE) { if (sent[step.id] || step.id === 'pro' && person.paid) continue; if (age >= step.from && age < step.to) return step.id; }
  if (Number.isFinite(person.lastActive) && now - person.lastActive > 90 * DAY) return null;
  if (Number.isFinite(person.lastActive) && now - person.lastActive > 21 * DAY) return now - (sent.inactive || 0) < 120 * DAY ? null : 'inactive';
  return weekly && age >= 7 * DAY && !(now - (sent.weekly || 0) < 6 * DAY) ? 'weekly' : null;
}
const decode = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(amp|lt|gt|quot|#39|apos);/g, (_, e) => ({amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'"}[e])).replace(/[\u0000-\u001f]+/g, ' ').trim();
// Headlines for the weekly email come from the published news sitemap. Too few recent ones means no email.
function readStories(xml, now = Date.now()) {
  const list = [];
  for (const [block] of String(xml).matchAll(/<url>[\s\S]*?<\/url>/g)) {
    const url = block.match(/<loc>([^<]+)<\/loc>/)?.[1], title = decode(block.match(/<news:title>([\s\S]*?)<\/news:title>/)?.[1] || ''), at = Date.parse(block.match(/<news:publication_date>([^<]+)</)?.[1] || '');
    if (/^https:\/\/fynxnews\.com\/intelligence\/[a-z0-9-]+\/$/.test(url || '') && title && title.length <= 200 && at <= now + HOUR && now - at < 4 * DAY) list.push({url, title, at});
  }
  return list.sort((a, b) => b.at - a.at).slice(0, 5);
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
function compose(id, {stopUrl, address, stories = []}) {
  const m = MESSAGES[id]; if (!m || !/^https:\/\//.test(stopUrl || '') || !address || String(address).trim().length < 10) throw Error('Email is missing required details');
  if (id === 'daily' && !stories.length) throw Error('No fresh briefs');
  if (id === 'weekly' && stories.length < 3) throw Error('Not enough recent stories');
  const [label, path] = m.action, href = link(path.split('#')[0], id) + (path.includes('#') ? '#' + path.split('#')[1] : ''), why = id==='daily'?'You subscribed to the FYNX Daily Brief.':'You get these because you said yes to FYNX emails.', legal = 'FYNX provides research tools, not investment advice.';
  const intro = id === 'weekly' ? 'Recent stories from FYNX Intelligence:' : m.intro, listed = ['daily','weekly'].includes(id) ? stories.map(s => ({title: s.title, url: link(s.url.slice(SITE.length), id)})) : [];
  const text = [intro, ...listed.map(s => `${s.title}\n${s.url}`), `${label}: ${href}`, m.more, `${why} ${legal}\nStop these emails: ${stopUrl}\nFYNX, ${address}`].filter(Boolean).join('\n\n');
  const p = s => `<p style="margin:0 0 16px;font:16px/1.55 Arial,sans-serif;color:#111815">${s}</p>`;
  const html = `<!doctype html><html lang="en"><body style="margin:0;padding:24px;background:#ffffff"><div style="max-width:560px;margin:0 auto"><p style="margin:0 0 24px;font:700 20px Arial,sans-serif;color:#111815">FYNX</p><h1 style="margin:0 0 16px;font:700 22px/1.3 Arial,sans-serif;color:#111815">${esc(m.subject)}</h1>${intro.split('\n').map(x => p(esc(x))).join('')}${listed.map(s => p(`<a href="${esc(s.url)}" style="color:#174c3b">${esc(s.title)}</a>`)).join('')}<p style="margin:8px 0 24px"><a href="${esc(href)}" style="display:inline-block;padding:13px 20px;background:#174c3b;color:#ffffff;font:700 16px Arial,sans-serif;text-decoration:none;border-radius:5px">${esc(label)}</a></p>${m.more ? p(esc(m.more)) : ''}<p style="margin:32px 0 0;padding-top:16px;border-top:1px solid #d9dddb;font:13px/1.5 Arial,sans-serif;color:#4d5953">${esc(why)} ${esc(legal)}<br><a href="${esc(stopUrl)}" style="color:#4d5953">Stop these emails</a><br>FYNX, ${esc(address)}</p></div></body></html>`;
  return {subject: m.subject, text, html};
}
module.exports = {MESSAGES, SEQUENCE, nextMessage, readStories, compose, DAY, HOUR};
