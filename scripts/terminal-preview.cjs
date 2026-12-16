'use strict';
// The only public Terminal previews are dated browser captures, with no desk payload.
const fs = require('node:fs');
const path = require('node:path');
module.exports = function preview(out) {
  const captures = [
    ['commodities-1214',3420,1850], ['plus-1214',2880,1800],
    ['world-1215',3420,1980], ['ai-lab-1215',3420,1990],
    ['market-board-1215',3420,1973], ['news-1215',3420,1972],
    ['seasonality-1215',3420,1982], ['builder-1215',3420,1982]
  ];
  for (const [desk,width,height] of captures) {
    const file = path.join(out,'assets/img/previews/terminal-'+desk+'.png');
    const data = fs.readFileSync(file);
    if (data.toString('hex',0,8)!=='89504e470d0a1a0a' ||
        data.readUInt32BE(16)!==width || data.readUInt32BE(20)!==height)
      throw Error('Missing or incorrect Terminal capture '+file);
  }
};
