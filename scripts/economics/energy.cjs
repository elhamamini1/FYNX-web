'use strict';

// Form EIA-182 measures the first sale after production. The separately
// licensed Cushing spot price and futures contracts are different series.
// https://www.eia.gov/about/copyrights_reuse.php
const url = 'https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=F003048623&f=M';
const maxBytes = 128 * 1024;
const monthColumns = 'Year Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec';
const pad = n => String(n).padStart(2, '0');

function parseWTI(html) {
  if (!/<title>\s*West Texas Intermediate First Purchase Price \(Dollars per Barrel\)\s*<\/title>/i.test(html))
    throw Error('Unexpected EIA price series');
  const date = html.match(/<td\b[^>]*>\s*Release Date:\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*<\/td>/i);
  const released = date && date[3] + '-' + pad(+date[1]) + '-' + pad(+date[2]);
  if (!released || !Number.isFinite(Date.parse(released)) || new Date(released).toISOString().slice(0, 10) !== released)
    throw Error('Invalid EIA release date');
  const table = html.match(/<thead\b[^>]*>([\s\S]*?)<\/thead>\s*<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i);
  if (!table || table[1].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() !== monthColumns)
    throw Error('Expected monthly EIA history');

  const points = [];
  let previousYear = 0;
  for (const row of table[2].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const [year, ...months] = Array.from(row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi),
      cell => cell[1].replace(/&nbsp;|&#160;/gi, ' ').trim());
    if (year === '' && !months.length) continue; // Spacer spanning 13 columns.
    if (!/^\d{4}$/.test(year) || +year <= previousYear || months.length !== 12)
      throw Error('Invalid EIA year or month columns');
    previousYear = +year;
    months.forEach((value, i) => {
      // Count every column before skipping missing, withheld or inapplicable data.
      if (['', '-', '--', 'NA', 'W'].includes(value)) return;
      const period = year + '-' + pad(i + 1) + '-01';
      if (!/^-?\d+(?:\.\d+)?$/.test(value) || !Number.isFinite(+value) || period > released)
        throw Error('Invalid EIA monthly observation');
      points.push([period, +value]);
    });
  }
  return {
    id: 'wti-first-purchase', name: 'WTI crude oil · first purchase', group: 'Energy', unit: 'USD/bbl',
    frequency: 'Monthly', source: 'U.S. Energy Information Administration · EIA-182 · released ' + released, url,
    description: 'Average price per barrel for West Texas Intermediate crude at its first sale after production. This differs from the Cushing spot price. Recent monthly figures may be revised.',
    points
  };
}

async function collect(request = fetch) {
  const response = await request(url, {
    signal: AbortSignal.timeout(15000), redirect: 'error',
    headers: {Accept: 'text/html', 'User-Agent': 'FYNX Finance World Research (+https://www.fynxfinanceworld.com/contact)'}
  });
  if (!response.ok) throw Error('EIA HTTP ' + response.status);
  let size = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > maxBytes) throw Error('EIA response exceeds size limit');
    chunks.push(chunk);
  }
  const series = parseWTI(Buffer.concat(chunks).toString('utf8'));
  if (series.points.length < 240) throw Error('Incomplete EIA history');
  return [series];
}

module.exports = {collect, parseWTI};
