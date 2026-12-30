/* FYNX Practice Trading. Keep market routes separate from executable orders and private account data. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FynxTrade = api;
})(globalThis, function () {
  'use strict';
  const markets = [
    ['Stocks','NVDA','Nvidia'], ['Stocks','AAPL','Apple'], ['Stocks','TSLA','Tesla'],
    ['Stocks','MSFT','Microsoft'], ['Stocks','AMZN','Amazon'], ['Stocks','META','Meta'], ['Stocks','GOOGL','Alphabet'],
    ['Crypto','BTC','Bitcoin'], ['Crypto','ETH','Ether'], ['Crypto','SOL','Solana'], ['Crypto','XRP','XRP'],
    ['Forex','EURUSD','EUR / USD'], ['Forex','GBPUSD','GBP / USD'], ['Forex','AUDUSD','AUD / USD'],
    ['Forex','USDCHF','USD / CHF'], ['Forex','USDCAD','USD / CAD'], ['Forex','EURGBP','EUR / GBP'],
    ['Indices','SP500','US 500'], ['Indices','XYZ100','US 100'], ['Commodities','GOLD','Gold'], ['Commodities','SILVER','Silver']
  ].map(([group, code, label]) => ({
    group, code, label, id: group === 'Forex' ? 'FX:'+code : group === 'Crypto' ? 'HL:'+code : 'HL:xyz:'+code,
    lesson: ({Forex:'forex', Stocks:'stocks', Crypto:'crypto', Commodities:'futures', Indices:'indices'})[group],
    replay: ({Forex:'EURUSD', Crypto:'BTCUSD', Commodities:'XAUUSD', Stocks:'SPX500', Indices:'NAS100'})[group]
  }));
  const market = input => markets.find(m => m.code === input);
  function destination(code, mode = 'demo') {
    const match = market(code);
    if (!match || !['demo','charts'].includes(mode)) return null;
    return 'https://www.fynxfunded.com/trade/' + mode + '?m=' + encodeURIComponent(match.id);
  }
  // Both players use the same completed daily bids. The link contains only a date,
  // an instrument and ten decisions. It never carries a score, balance or identity.
  const rounds = 10, lookback = 32;
  const series = {SPX500:'US 500', NAS100:'US 100', BTCUSD:'Bitcoin', ETHUSD:'Ether', EURUSD:'EUR / USD', GBPUSD:'GBP / USD', XAUUSD:'Gold'};
  function challenge(fragment) {
    const match = /^#games\/([A-Z0-9]+)\/(\d{4}-\d{2}-\d{2})\/([LSC]{10})$/.exec(fragment);
    return match && Object.hasOwn(series, match[1]) ? {symbol:match[1], day:match[2], moves:match[3]} : null;
  }
  function sample(data, symbol, day, random = Math.random) {
    if (!Object.hasOwn(series,symbol) || data?.symbol !== symbol || !Array.isArray(data.bars)) throw Error('Market history unavailable.');
    const bars = data.bars, n = bars.length - rounds - lookback;
    const offset = day ? bars.findIndex(b => b.time.slice(0,10) === day) - lookback + 1 : Math.floor(random() * (n + 1));
    if (offset < 0 || offset > n) throw Error('That historical period is no longer in the archive.');
    const slice = bars.slice(offset, offset + lookback + rounds);
    if (slice.some((b,i) => !(Number.isFinite(b.close) && b.close > 0 && Number.isFinite(Date.parse(b.time))) || (i && b.time <= slice[i-1].time))) throw Error('Incomplete market history.');
    return slice;
  }
  function score(bars, moves) {
    if (typeof moves !== 'string' || !/^[LSC]{0,10}$/.test(moves) || bars.length < lookback + moves.length) throw Error('Invalid match.');
    let equity = 100000, wins = 0, high = equity, drawdown = 0;
    const turns = [...moves].map((move,i) => {
      const bar = bars[lookback+i], change = bar.close / bars[lookback+i-1].close - 1;
      const gain = equity * change * ({L:1,S:-1,C:0})[move];
      if (gain > 0) wins++;
      equity = Math.max(0,equity+gain);
      high = Math.max(high,equity);
      drawdown = Math.max(drawdown,(1-equity/high)*100);
      return {day:bar.time.slice(0,10), move, change, gain, equity};
    });
    return {equity,wins,drawdown,turns,hold:100000*bars[lookback+moves.length-1].close/bars[lookback-1].close};
  }
  // An archived bid history is never presented as the current quote.
  function demoSummary(raw) {
    try {
      const s = JSON.parse(raw), a = s.state;
      if (s.v !== 1 || !Number.isFinite(a.balance) || !(s.plan.size > 0 && Number.isFinite(s.plan.size)) ||
          !Array.isArray(a.positions) || !Array.isArray(a.orders) || !Number.isFinite(s.updatedAt) || s.updatedAt <= 0) return null;
      return {balance:a.balance, size:s.plan.size, positions:a.positions.length, orders:a.orders.length, updated:s.updatedAt};
    } catch {return null;}
  }
  function standings(bars, entries) {
    if (!Array.isArray(entries) || !entries.length || entries.length > 32) throw Error('Invalid league size.');
    const board = entries.map((moves,i) => {
      if (typeof moves !== 'string' || !/^[LSC]{10}$/.test(moves)) throw Error('Invalid entry.');
      const result = score(bars,moves);
      return {player:i+1, cents:Math.round(result.equity*100), drawdown:result.drawdown};
    }).sort((a,b)=>b.cents-a.cents || a.player-b.player);
    let rank = 1;
    return board.map((p,i)=>{
      if(i && p.cents!==board[i-1].cents) rank=i+1;
      return {...p,rank};
    });
  }
  function roomId(hash) {return /^#league\/([A-Za-z0-9]{20})$/.exec(hash)?.[1] || null;}
  return {standings,roomId,markets,market,destination,series,rounds,lookback,challenge,sample,score,demoSummary};
});
