'use strict';
// One mailbox can have many spellings: capitals, +tags, and dots at Gmail.
module.exports = function mailbox(email) { let [name, host] = String(email || '').trim().toLowerCase().split('@'); if (!host) return ''; if (host === 'googlemail.com') host = 'gmail.com'; name = name.split('+')[0]; return (host === 'gmail.com' ? name.replace(/\./g, '') : name) + '@' + host; };
