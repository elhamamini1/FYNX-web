/* FYNX research fallback (Vercel serverless). Same read-only service as the Cloud Function
 * (backend/research-data.cjs): ?action=directory | financials&cik= | earnings&cik=&symbol= | filings&cik= | insiders&cik= | history | quotes |
 * exposure&cik= | statements&cik= | fulltext&q=&forms=&from=&to=&cik=&offset= | formd&cik=&accession= | capital&cik= | terms&cik=&accession=.
 * Used by the Research desk when the primary endpoint is rate-limited by SEC EDGAR, so company
 * financials still load. SEC is called with a declared User-Agent and paced below its fair-access limit. */
'use strict';
const {createResearchService} = require('../backend/research-data.cjs');
const service = createResearchService();
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Methods', 'GET'); return res.status(204).end(); }
  if (req.method !== 'GET') return res.status(405).json({error: 'Use GET.'});
  try {
    const q = req.query || {}, body = await service.query({action: String(q.action || ''), cik: q.cik, symbol: q.symbol, symbols: q.symbols, q: q.q, forms: q.forms, from: q.from, to: q.to, offset: q.offset, accession: q.accession});
    res.setHeader('Cache-Control', q.action === 'capital' ? 'public, s-maxage=600, stale-while-revalidate=300' : q.action === 'quotes' || q.action === 'equity' ? 'public, s-maxage=60, stale-while-revalidate=300' : q.action === 'fulltext' ? 'public, s-maxage=1800, stale-while-revalidate=3600' : 'public, s-maxage=21600, stale-while-revalidate=86400');
    return res.status(200).json(body);
  } catch (e) {
    return res.status(e.status === 400 ? 400 : 502).json({error: e.message || 'Research data is unavailable. Please retry.'});
  }
};
