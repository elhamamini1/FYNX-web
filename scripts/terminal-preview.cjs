'use strict';
// The cover is a static, dated capture. No quote requests or membership
// payloads are needed to render it. Fail the release if a variant is missing.
const fs = require('node:fs');
const path = require('node:path');
module.exports = function preview(out) {
  for (const size of ['', '-mobile']) {
    const dimensions = ['light','dark'].map(theme => {
      const file = path.join(out, 'assets/img/previews/markets-1214-' + theme + size + '.png');
      const data = fs.readFileSync(file);
      if (data.toString('hex',0,8) !== '89504e470d0a1a0a') throw Error('Invalid Terminal capture ' + file);
      return data.readUInt32BE(16) + 'x' + data.readUInt32BE(20);
    });
    if (dimensions[0] !== dimensions[1]) throw Error('Mismatched Terminal preview dimensions');
  }
};
