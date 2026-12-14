'use strict';
const {InputError} = require('./developer-engine.cjs');

// Public records only. No caller-controlled host, path, fields or filter expressions.
// https://fiscaldata.treasury.gov/api-documentation/
const datasets = {
  debt: ['v2/accounting/od/debt_to_penny', 'debt_held_public_amt,intragov_hold_amt,tot_pub_debt_out_amt'],
  rates: ['v2/accounting/od/avg_interest_rates', 'security_type_desc,security_desc,avg_interest_rate_amt'],
  fx: ['v1/accounting/od/rates_of_exchange', 'country,currency,exchange_rate'],
  auctions: ['v1/accounting/od/auctions_query', 'cusip,security_type,security_term,auction_date,issue_date,maturity_date,high_yield,int_rate']
};
const cache = new Map();
const invalid = message => { throw new InputError(message); };
function query(input) {
  const {dataset, from, to, page = 1, limit = 25} = input;
  if (typeof dataset !== 'string' || !Object.hasOwn(datasets, dataset)) invalid('Choose debt, rates, fx or auctions.');
  if (Object.keys(input).some(k => !['dataset','from','to','page','limit'].includes(k))) invalid('Unexpected Treasury parameter.');
  if (!Number.isInteger(page) || page < 1 || page > 10000 || !Number.isInteger(limit) || limit < 1 || limit > 100) invalid('Use page 1–10000 and limit 1–100.');
  const [path, columns] = datasets[dataset];
  const fields = 'record_date,' + columns;
  const url = new URL('https://api.fiscaldata.treasury.gov/services/api/fiscal_service/' + path);
  const filters = [];
  for (const [value, op] of [[from, 'gte'], [to, 'lte']]) {
    if (value === undefined) continue;
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10) !== value) invalid('Use valid YYYY-MM-DD record dates.');
    filters.push('record_date:' + op + ':' + value);
  }
  if (from && to && from > to) invalid('from must not follow to.');
  const secondary = {rates:'security_desc', auctions:'cusip', fx:'country,currency'};
  url.search = new URLSearchParams({fields, sort:'-record_date' + (secondary[dataset] ? ',' + secondary[dataset] : ''), 'page[size]':limit,'page[number]':page});
  if (filters.length) url.searchParams.set('filter', filters.join(','));
  return {url:url.href, fields:fields.split(','), page, dataset};
}
async function read(input, request = fetch) {
  const {url, fields, page, dataset} = query(input);
  const saved = cache.get(url);
  if (saved && Date.now() - saved.time < 900000) return {...saved.value, cached:true};
  const response = await request(url, {signal: AbortSignal.timeout(6500), redirect:'error'});
  if (!response.ok) throw Error('Treasury unavailable');
  const {data,meta} = await response.json();
  if (!Array.isArray(data) || data.length > (input.limit ?? 25) || !Number.isSafeInteger(meta?.['total-pages'])) throw Error('Unexpected Treasury response');
  const rows = data.map(row => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.record_date) || !fields.every(key => Object.hasOwn(row,key))) throw Error('Incomplete Treasury record');
    return Object.fromEntries(fields.map(k => [k, row[k] === 'null' ? null : row[k]]));
  });
  const value = {source:'U.S. Treasury Fiscal Data', source_url:url, dataset, frequency:'published records', retrieved_at:new Date().toISOString(), cached:false, page, pages:meta['total-pages'], rows};
  if (cache.size >= 60) cache.delete(cache.keys().next().value);
  cache.set(url,{time:Date.now(),value});
  return value;
}
module.exports = {read,query};
