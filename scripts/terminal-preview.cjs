'use strict';
// Only public historical bars go into this compact, date-stamped illustration.
// Do not load a paid desk, session, or a live quote feed to draw the cover.
const fs = require('node:fs');
const path = require('node:path');
module.exports = function preview(out) {
  const symbols = ['BTCUSD','NAS100','SPX500','XAUUSD','EURUSD','USDJPY','US30','ETHUSD'];
  const series = symbols.map(symbol => {
    const record = JSON.parse(fs.readFileSync(path.join(out,'assets/data/research/bars',symbol+'-D1.json'),'utf8'));
    const rows = record.bars.slice(-90);
    if(record.symbol !== symbol || !record.source || rows.length < 30 ||
       rows.some(row => !Number.isFinite(Date.parse(row.time)) ||
         ![row.open,row.high,row.low,row.close].every(n => Number.isFinite(n) && n>0))) {
      throw Error('Invalid preview history for '+symbol);
    }
    return {symbol,source:record.source,date:rows.at(-1).time.slice(0,10),
      closes:rows.map(r=>r.close), ...(symbol==='BTCUSD'?{candles:rows.map(r=>[r.open,r.high,r.low,r.close])}:{})};
  });
  fs.writeFileSync(path.join(out,'assets/data/terminal-preview.json'),JSON.stringify(series));
};
