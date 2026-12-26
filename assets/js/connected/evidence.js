// Public read-only data. Market and news requests use only instrument identifiers.
export const {el, getJSON, money, num, pct, compact, stamp, finite} = window.FynxDesk;
export const ticker = text => /^[A-Z][A-Z0-9.-]{0,9}$/.test(text) && !/[.-]$|[.-]{2}/.test(text);
export const $ = id => document.getElementById(id);
export const row = (...items) => el('div', {class:'ci-row'}, items.map(item=>item instanceof Node?item:el('span',null,item)));
export const small = text => el('small', null, text);
export const link = (href, label) => el('a', {href}, label);
export const button = (label, onclick) => el('button',{type:'button', onclick},label);
export const today = () => new Date().toISOString().slice(0,10);
export const symbolURL = (path, symbol) => path + '?symbol=' + encodeURIComponent(symbol);
export const normalize = s => s.toUpperCase().replace('.', '-');
export function market(params) {
  const base = /\.vercel\.app$/.test(location.hostname) ? '' : 'https://fynxfinanceworld.vercel.app';
  return getJSON(base + '/fn/market.js?' + new URLSearchParams(params), 18000);
}
export function usable(q, symbol) {
  return q && normalize(String(q.symbol)) === normalize(symbol) && finite(q.price) &&
    q.price > 0 && /^[A-Z]{3}$/.test(q.currency) && Date.parse(q.asOf) <= Date.now()+60000;
}
export const price = q => q.currency === 'USD' ? money(q.price) : num(q.price)+' '+q.currency;
export const age = q => Date.now()-Date.parse(q.asOf)>86400000 ? 'Older quote' : 'Delayed';
export async function news(symbol) {
  const url='https://us-central1-fynx-c7a28.cloudfunctions.net/webMarketFeed?';
  const {items} = await getJSON(url+new URLSearchParams({kind:'symbol',q:symbol,windowHours:'168'}),22000);
  if (!Array.isArray(items)) throw Error('Invalid news feed');
  const seen=new Set();
  return items.map(item=>({title:item.title, url:item.link || item.sourceUrl, source:item.source || item.author,
    date:item.pubDate || item.publishedAt})).filter(n=>{
      if (!n.title || !/^https:\/\//i.test(n.url) || seen.has(n.url) || !Number.isFinite(Date.parse(n.date))) return false;
      seen.add(n.url);
      return true;
    }).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
}
export function stories(items, limit=4) {
  if (!items.length) return el('p',null,'No dated headlines returned for this symbol.');
  return el('ul',null,items.slice(0,limit).map(n=>el('li',null,
    small((n.source || 'Publisher')+' · '+stamp(n.date)),
    link('/news/article?'+new URLSearchParams({url:n.url}),n.title))));
}
document.querySelector('[data-print]')?.addEventListener('click',()=>window.print());
