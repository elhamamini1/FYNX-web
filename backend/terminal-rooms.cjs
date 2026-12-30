'use strict';
// Bounded, server-only rooms. The caller checks membership before entering.
// A random key links the author's private record to posts. Never publish that key,
// the Firebase UID, a profile field or a list of individual voters.
const {randomUUID} = require('node:crypto');
const DAY = 86400000, KEEP = 50;
const roomName = /^(?:main|perp:(?:[a-zA-Z0-9-]{1,16}:)?[a-zA-Z0-9][a-zA-Z0-9.&_-]{0,31})$/;
const privateInfo = /[@<>]|(?:https?|ftp):|www\.|[\p{L}0-9-]+\.[\p{L}]{2,}\b|0x[a-f0-9]{32,}|(?:\d[ ()+.\-]*){9}/iu;
function message(data, fail) {
  const alias = typeof data.alias === 'string' ? data.alias.trim() : '';
  const text = typeof data.text === 'string' && data.text.length <= 500 ? data.text.normalize('NFKC').trim() : '';
  if (data.publish !== true) fail('failed-precondition','Choose Post to share your message with room members.');
  if (!/^[A-Za-z][A-Za-z0-9_-]{1,17}$/.test(alias) || /fynx|admin|moderator|support|official|\d{7}/i.test(alias))
    fail('invalid-argument','Choose a nickname with 2–18 letters, digits, underscores or hyphens. Start with a letter and avoid staff names.');
  if (!text || text.length > 280 || /[\p{Cc}\p{Cf}\p{Cs}]/u.test(text) || privateInfo.test(text))
    fail('invalid-argument','Use 1–280 characters. Keep links, contact details and wallet addresses out of chat.');
  return {alias,text};
}
async function terminalRoom({db,uid,data,fail,now = Date.now()}) {
  const {room,op} = data;
  if (!uid || data.accountUid !== uid) fail('unauthenticated','Your account changed. Reopen chat.');
  if (typeof room !== 'string' || !roomName.test(room) || !['read','post','vote','delete','join','leave'].includes(op))
    fail('invalid-argument','Choose a valid room and action.');
  if (op === 'vote' && !['bull','bear',null].includes(data.vote)) fail('invalid-argument','Choose bull or bear.');
  if (op === 'delete' && (typeof data.id !== 'string' || !/^[0-9a-f-]{36}$/.test(data.id))) fail('invalid-argument','Invalid message.');
  const post = op === 'post' ? message(data,fail) : null;
  const ref = db.collection('fynxTerminalRooms').doc(room);
  // The existing account erasure path recursively removes this private key, throttle and daily ballots.
  const member = db.collection('fynxAccountSyncUsers').doc(uid).collection('terminalRooms').doc('member');
  const day = new Date(now).toISOString().slice(0,10);
  return db.runTransaction(async tx => {
    const stored = (await tx.get(ref)).data() || {}, person = (await tx.get(member)).data() || {};
    const key = person.key || randomUUID(), tag = person.tag || randomUUID().slice(0,5);
    // Active count only. Never disclose member keys. A closed tab drops
    // out after two minutes even if the user could not leave explicitly.
    const presence = Object.fromEntries(Object.entries(stored.presence || {}).filter(([,seen]) => seen > now - 120000));
    if (op === 'join') {
      if (!presence[key] && Object.keys(presence).length >= 500) fail('resource-exhausted','This room is full. Try again later.');
      presence[key] = now;
    } else if (op === 'leave') delete presence[key];
    const messages = (stored.messages || []).filter(m => m.at > now - DAY).slice(-KEEP);
    const counts = stored.day === day ? {...stored.counts} : {bull:0,bear:0};
    const choices = person.day === day ? {...person.choices} : {};
    const before = choices[room] || null;
    if (op === 'post') {
      if (person.lastPost && now - person.lastPost < 12000) fail('resource-exhausted','Allow 12 seconds between posts.');
      messages.push({...post,at:now,key,tag,id:randomUUID()});
      if (messages.length > KEEP) messages.shift();
      person.lastPost = now;
    } else if (op === 'delete') {
      const index = messages.findIndex(m => m.id === data.id && m.key === key);
      if (index < 0) fail('permission-denied','Only your own current posts can be removed.');
      messages.splice(index,1);
    } else if (op === 'vote' && data.vote !== before) {
      if (!before && Object.keys(choices).length >= 100) fail('resource-exhausted','Daily room limit reached.');
      if (before) counts[before] = Math.max(0,counts[before]-1);
      if (data.vote) { counts[data.vote]++; choices[room] = data.vote; }
      else delete choices[room];
    }
    if (op !== 'read' && !(op === 'vote' && data.vote === before)) {
      tx.set(member,{key,tag,day,choices,lastPost:person.lastPost || 0});
      tx.set(ref,{day,counts,messages,presence});
    }
    return {room,day,counts,active:Object.keys(presence).length,vote:choices[room] || null,asOf:now,
      messages:messages.map(m => ({id:m.id,at:m.at,by:m.alias + '·' + m.tag,text:m.text,mine:m.key === key}))};
  });
}
module.exports = {terminalRoom};
