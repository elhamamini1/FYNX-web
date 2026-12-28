// Loopback only. Use the packaged FYNX page, real Worker route and real Bitpont quotes.
// In the local process the Durable Object's timestamp store lasts until the server stops.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {createResearchService} from '../backend/research-data.cjs';
import {createServer as staticServer} from './serve-static-preview.cjs';
import {handle, SolUsdcRelay} from '../cloudflare/domains/worker.mjs';
import {QUOTE_PATH} from '../assets/js/finance/sol-usdc.mjs';

const port = Number(process.env.PORT || 8796);
const host = '127.0.0.1:' + port;
const files = staticServer();
const research = createResearchService();
const values = new Map();
const relay = new SolUsdcRelay({storage: {kv: {get: k => values.get(k), put: (k,v) => values.set(k,v)}}});
const env = {SOL_USDC_PILOT: 'enabled', SOL_USDC: {
  idFromName: name => name, get: () => ({fetch: (url, init) => relay.fetch(new Request(url, init))})
}};
const page = '/tools/trading-costs';
const html = readFileSync(new URL('../dist/tools/trading-costs.html', import.meta.url));

createServer(async (req, res) => {
  try {
    if (req.headers.host !== host || !req.url.startsWith('/') || req.url.startsWith('//')) return res.writeHead(403).end();
    const url = new URL(req.url, 'https://fynxnews.com');
    // Keep the existing shared header's local read-only ticker working.
    if (req.method === 'GET' && url.pathname === '/api/research' && url.searchParams.get('action') === 'quotes') {
      const quotes = await research.query({action: 'quotes', symbols: url.searchParams.get('symbols')});
      return res.writeHead(200, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'}).end(JSON.stringify(quotes));
    }
    if (url.pathname !== page && url.pathname !== QUOTE_PATH) return files.emit('request', req, res);
    const headers = new Headers(req.headers);
    if (url.pathname === QUOTE_PATH) {
      if (headers.get('origin') !== 'http://' + host) return res.writeHead(403).end();
      headers.set('origin', url.origin);
      headers.set('cf-connecting-ip', req.socket.remoteAddress);
    }
    const request = new Request(url, {headers, method: req.method,
      ...(!['GET','HEAD'].includes(req.method) && {body: req, duplex: 'half'})});
    const response = await handle(request, env, () => new Response(html, {headers: {'Content-Type': 'text/html; charset=utf-8'}}));
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(500).end();
  }
}).listen(port, '127.0.0.1', () => console.log('Local SOL review http://' + host + page + '#sol-usdc'));
