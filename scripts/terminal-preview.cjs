'use strict';
// Public previews use only the dated captures and already public research archive.
const fs = require('node:fs');
const path = require('node:path');
function replay(out) {
  const view = require('./terminal-demo-bundle.cjs')(out);
  const ranges = {};
  const read = file => JSON.parse(fs.readFileSync(path.join(out, 'assets/data/research', file), 'utf8'));
  const symbols = ['SPX500','NAS100','US30','XAUUSD','XAGUSD','BTCUSD','ETHUSD','EURUSD','GBPUSD',
    'USDJPY','USDCHF','USDCAD','AUDUSD','NZDUSD','EURJPY','GBPJPY','EURGBP'];
  const series = symbols.map(symbol => {
    const data = read('bars/' + symbol + '-D1.json');
    if (data.symbol !== symbol || !data.completeBarsOnly || data.timeframe !== 'D1') throw Error('Invalid daily archive for ' + symbol);
    ranges[symbol] = data.bars.slice(-420).map(b=>[b.time.slice(0,10),b.high,b.low]);
    return new Map(data.bars.filter(b => Number.isFinite(b.close) && b.close > 0).map(b => [b.time.slice(0,10), b.close]));
  });
  // Keep all markets on the same UTC opening dates, including short Sunday candles.
  const dates = [...series[0].keys()].filter(date => series.every(values => values.has(date))).sort().slice(-300);
  if (dates.length < 300) throw Error('Not enough shared Terminal replay history');
  const prices = Object.fromEntries(symbols.map((sym,i) => [sym, dates.map(date => series[i].get(date))]));
  const {from,to,source,events:calendar} = read('calendar.json');
  const events = calendar.map(({time,name,currency,impact,forecast,previous}) =>
    ({time,name,currency,impact,forecast,previous}));
  // Only discovery fields kept public by protect-membership. No report bodies.
  const {articles} = JSON.parse(fs.readFileSync(path.join(out, 'intelligence/data/articles.json'), 'utf8'));
  const news = articles.filter(a => a.headline && Number.isFinite(Date.parse(a.publishedAt)) && /^[a-z0-9-]+$/.test(a.slug))
    .slice(0,36).map(({headline,publishedAt,slug,sources}) =>
      ({headline,publishedAt,slug,publishers:sources.map(s=>s.publisher).filter(Boolean).slice(0,3)}));
  fs.writeFileSync(path.join(out, 'assets/data/terminal-ranges.json'), JSON.stringify(ranges));
  fs.writeFileSync(path.join(out, 'assets/data/terminal-replay.json'), JSON.stringify({view,dates,prices,events,calendar:{from,to,source},news}));
}
module.exports = function preview(out) {
  replay(out);
  // Keep the source platform-neutral and ship the Windows shortcut with CRLF.
  const shortcut = path.join(out, 'assets/terminal/FYNX-Terminal.url');
  fs.writeFileSync(shortcut, fs.readFileSync(shortcut, 'utf8').replace(/\r?\n/g, '\r\n'));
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
