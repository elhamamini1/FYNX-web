/* Decimal amounts remain signed integer hundredths through comparison and export. */
(function (root, make) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.FynxReconciliation = make();
})(globalThis, function () {
  'use strict';
  const labels = {duplicate:'Duplicate ID',left:'Only in A',right:'Only in B',mismatch:'Amount difference',
    matched:'Exact match',tolerated:'Within tolerance'};
  const exception = r => !['matched','tolerated'].includes(r.status);
  const magnitude = n => n < 0n ? -n : n;
  function money(cents, grouped = false) {
    if (cents == null) return '';
    const value = magnitude(cents), whole = value / 100n;
    return (cents < 0n ? '-' : '') + (grouped ? whole.toLocaleString('en-US') : String(whole)) +
      '.' + String(value % 100n).padStart(2,'0');
  }
  function decimal(raw) {
    let text = String(raw).trim();
    if (text.startsWith('(') && text.endsWith(')')) {
      text = text.slice(1,-1).trim();
      if (/^[+-]/.test(text)) return null;
      text = '-' + text;
    }
    const match = /^([+-]?)(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/.exec(text);
    if (!match || match[2].length > 24) return null;
    const whole = BigInt(match[2].replaceAll(',',''));
    return (match[1] === '-' ? -1n : 1n) * (whole * 100n + BigInt((match[3] || '').padEnd(2,'0')));
  }

  // Read quoted cells (including doubled quotes and line breaks) while retaining
  // physical line numbers. Prefer tabs when pasting grouped numbers from a sheet.
  function parse(text, header = true) {
    if (!text || !text.trim()) throw Error('Paste rows first.');
    if (text.length > 1000000) throw Error('Use at most one million characters.');
    const input = text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n') + '\n';
    const first = input.split('\n').find(line => line.trim()) || '';
    const delimiter = first.replace(/"(?:[^"]|"")*"/g,'').includes('\t') ? '\t' : ',';
    const rows = [];
    let cells = [], field = '', quoted = false, closed = false, start = 1, line = 1;
    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      if (quoted) {
        if (ch === '"' && input[i+1] === '"') { field += '"'; i++; }
        else if (ch === '"') { quoted = false; closed = true; }
        else { field += ch; if (ch === '\n') line++; }
        continue;
      }
      if (ch === delimiter || ch === '\n') {
        cells.push(field.trim());
        if (cells.length > 64) throw Error('Use at most 64 columns.');
        field = ''; closed = false;
        if (ch === '\n') {
          if (cells.length > 1 || cells[0]) rows.push({line:start,cells});
          if (rows.length > 5000 + Number(header)) throw Error('Use at most 5,000 data rows.');
          cells = []; start = ++line;
        }
      } else if (ch === '"' && !field && !closed) quoted = true;
      else if (ch === '"' || (closed && ch.trim())) throw Error('Check the quotes on line ' + start + '.');
      else field += ch;
    }
    if (quoted) throw Error('Close the quote on line ' + start + '.');
    const width = rows[0]?.cells.length || 0;
    if (width < 2) throw Error('Separate at least two columns with commas or tabs.');
    const bad = rows.find(r => r.cells.length !== width);
    if (bad) throw Error('Expected ' + width + ' columns on line ' + bad.line + '.');
    const columns = header ? rows.shift().cells : Array.from({length:width},(_,i) => 'Column ' + (i+1));
    if (!rows.length) throw Error('Include data below the header or disable headers.');
    if (header && columns.some(v => decimal(v) !== null)) throw Error('Check the header setting. The first row contains numbers.');
    const names = columns.map(c => c.toLowerCase().replace(/[\s_-]/g,''));
    const key = names.findIndex(c => /^(?:transactionid|transaction|id|reference|referenceid|key|ref|tradeid|txid|invoiceid)$/.test(c));
    const amount = names.findIndex(c => /^(?:amount|value|total|net|netamount|balance|amt|transactionamount)$/.test(c));
    const currency = names.findIndex(c => /^(?:currency|currencycode|ccy)$/.test(c));
    const used = new Set([key,amount,currency]);
    const available = () => { const i = columns.findIndex((_,n) => !used.has(n)); used.add(i); return i; };
    return {rows,columns,key:key >= 0 ? key : available(),amount:amount >= 0 ? amount : available(),currency};
  }

  function ledger(parsed, mapping, code) {
    const {key,amount,currency} = mapping;
    const indices = [key,amount,...(currency === -1 ? [] : [currency])];
    if (!indices.every(i => Number.isInteger(i) && i >= 0 && i < parsed.columns.length) ||
        new Set(indices).size !== indices.length) throw Error('Choose distinct ID, amount and optional currency columns.');
    const records = new Map();
    let total = 0n;
    for (const {line,cells} of parsed.rows) {
      const id = cells[key], value = decimal(cells[amount]);
      if (!id || id.length > 128 || /[\u0000-\u001F\u007F]/.test(id)) throw Error('Check the ID on line ' + line + '. Use 1–128 characters on one line.');
      if (value === null) throw Error('Check the amount on line ' + line + '. Use numbers with up to two decimals and no currency symbol.');
      if (currency !== -1 && cells[currency].toUpperCase() !== code) throw Error('Currency on line ' + line + ' must be ' + code + '.');
      if (!records.has(id)) records.set(id,[]);
      records.get(id).push({line, value});
      total += value;
    }
    return {records, total, count:parsed.rows.length};
  }
  function compare(a,b,tolerance) {
    if (typeof tolerance !== 'bigint' || tolerance < 0n) throw Error('Enter a nonnegative tolerance with up to two decimals.');
    const rows = [];
    for (const id of new Set([...a.records.keys(),...b.records.keys()])) {
      const left = a.records.get(id) || [], right = b.records.get(id) || [];
      const delta = left.length === 1 && right.length === 1 ? left[0].value - right[0].value : null;
      const status = left.length > 1 || right.length > 1 ? 'duplicate' :
        !left.length ? 'right' : !right.length ? 'left' : delta === 0n ? 'matched' :
        magnitude(delta) <= tolerance ? 'tolerated' : 'mismatch';
      rows.push({id,left,right,status,delta});
    }
    return {rows,exceptions:rows.filter(exception).length,left:a.total,right:b.total,
      difference:a.total-b.total, tolerance};
  }
  function filter(rows, status, search) {
    const q = search.trim().toLowerCase();
    return rows.filter(r => (!q || r.id.toLowerCase().includes(q)) &&
      (status === 'all' || (status === 'exceptions' ? exception(r) : r.status === status)));
  }
  // Preserve every line on both sides of duplicate IDs without pairing them.
  function exportRows(rows, currency, tolerance) {
    const data = [['Transaction ID','Status','Currency','Tolerance','A line','A amount','B line','B amount','A minus B']];
    for (const {id,status,left,right,delta} of rows) {
      const base = [id,labels[status],currency,money(tolerance)];
      if (status === 'duplicate') {
        for (const r of left) data.push([...base,r.line,money(r.value),'','','']);
        for (const r of right) data.push([...base,'','',r.line,money(r.value),'']);
      } else data.push([...base,left[0]?.line,money(left[0]?.value),right[0]?.line,money(right[0]?.value),money(delta)]);
    }
    return data;
  }
  return {labels,money,decimal,parse,ledger,compare,filter,exportRows};
});
