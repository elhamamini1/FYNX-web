'use strict';
// The only public Terminal previews are dated browser captures, with no desk payload.
const fs = require('node:fs');
const path = require('node:path');
module.exports = function preview(out) {
  for (const [desk,width,height] of [['commodities',3420,1850],['plus',2880,1800]]) {
    const file = path.join(out,'assets/img/previews/terminal-'+desk+'-1214.png');
    const data = fs.readFileSync(file);
    if (data.toString('hex',0,8)!=='89504e470d0a1a0a' ||
        data.readUInt32BE(16)!==width || data.readUInt32BE(20)!==height)
      throw Error('Missing or incorrect Terminal capture '+file);
  }
};
