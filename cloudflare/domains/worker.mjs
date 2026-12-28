import {retained,business,forward,data,productLinks,sitemap} from './sections.mjs';
import routes from './url-routes.json' with {type:'json'};
import {permanentRedirect} from './redirects.mjs';
import {moveResponse} from './domain-move.mjs';
import {QUOTE_PATH} from '../../assets/js/finance/sol-usdc.mjs';
import {quoteRoute} from './sol-usdc.mjs';
export {SolUsdcRelay} from './sol-usdc.mjs';

// The static sites continue to publish independently. Use their verified origin
// names, never a hostname, path prefix or credentials supplied by a visitor.
const origins = new Map([
  ['fynxnews.com','www.fynxfinanceworld.com'],
  ['blog.fynxnews.com','blog.fynxfinanceworld.com'],
  ['roadmap.fynxnews.com','roadmap.fynxfinanceworld.com'],
  ['site.fynxnews.com','site.fynxfinanceworld.com'],
  ['data.fynxnews.com','fynx-data.web.app']
]);
const main='fynxnews.com';
const bypass='x-fynx-public-origin';
const publicText=/^(?:text\/(?:html|xml|plain|css|javascript)|application\/(?:ld\+json|json|javascript|xml|rss\+xml|atom\+xml|manifest\+json)|image\/svg\+xml)/i;
export function rewrite(source) {
  // Do not change mail addresses, external services, product IDs or .vercel.app.
  return productLinks(source
    .replace(/(?<![\w@.-])(?:www\.)?fynxfinanceworld\.com\b(?!\.\w)/gi,'fynxnews.com')
    .replace(/(?<![\w@.-])(blog|site|roadmap)\.fynxfinanceworld\.com\b(?!\.\w)/gi,'$1.fynxnews.com')
    .replaceAll('fynxfinanceworld\\.com','fynxnews\\.com')
    .replaceAll('www\\.fynxnews\\.com','fynxnews\\.com')
    .replace(/(['"])https:\/\/fynxnews\.com\1,\s*(['"])https:\/\/fynxnews\.com\2/g,
      (_,q)=>['https://fynxnews.com','https://www.fynxnews.com','https://www.fynxfinanceworld.com','https://fynxfinanceworld.com'].map(x=>q+x+q).join(','))
    .replace(/(['"])fynxnews\.com\1,\s*(['"])fynxnews\.com\2/g,(_,q)=>q+'fynxnews.com'+q+','+q+'www.fynxnews.com'+q)
    .replace(/<(small|span|em)>Finance World<\/\1>/gi,'')
    .replace(/\bFYNX Finance World\b(?![ ,.]*(?:Inc\b|LLC\b|Ltd\b|Corporation\b))/gi,'FYNX')
    .replace(/(?<!FYNX )\bFinance World\b(?![ ,.]*(?:Inc\b|LLC\b|Ltd\b|Corporation\b))/g,'FYNX')
    .replaceAll('data-fynx-section="FINANCE WORLD"','data-fynx-section="FYNX"')
    .replaceAll('"alternateName":["FYNX","FYNX Finance"]','"alternateName":["FYNX Finance"]'));
}
function wwwRedirect(url) {
  url.hostname=main;
  url.protocol='https:';
  return new Response(null,{status:301,headers:{Location:url.href,'Cache-Control':'private, no-store'}});
}
export async function handle(request, env, originFetch=fetch) {
  const url=new URL(request.url), host=url.hostname;
  const target=origins.get(host);
  if (!target && host!=='www.'+main) return new Response('Unknown site',{status:404});
  if (host===main && url.pathname===QUOTE_PATH) return quoteRoute(request,env);
  if (!['GET','HEAD'].includes(request.method)) {
    if (request.method==='OPTIONS') return new Response(null,{status:204,headers:{Allow:'GET,HEAD,OPTIONS'}});
    return new Response(null,{status:405,headers:{Allow:'GET,HEAD,OPTIONS'}});
  }
  if (host==='data.fynxnews.com') {
    if (url.pathname==='/sitemap.xml') {url.pathname='/sitemap-data.xml';return forward(url,business);}
    return forward(url,data);
  }
  if ([main,'www.'+main].includes(host)&&retained(url)) {
    if(Object.hasOwn(routes,url.pathname))url.pathname=routes[url.pathname];
    if(['/api','/enterprise'].includes(url.pathname))url.pathname+='/';
    return forward(url,business,!url.pathname.startsWith('/profile/')&&!url.pathname.startsWith('/auth/'));
  }
  if (host==='www.'+main && url.pathname!=='/.well-known/apple-app-site-association') return moveResponse(request,routes)||wwwRedirect(url);
  if (host===main) {
    const redirect=permanentRedirect(request,routes);
    if (redirect) return redirect;
  }
  if (url.protocol==='http:') {
    url.protocol='https:';
    return new Response(null,{status:301,headers:{Location:url.href,'Cache-Control':'private, no-store'}});
  }
  const upstream=new URL('https://'+(target||origins.get(main)));
  upstream.pathname=url.pathname;
  // Content is static. Keep auth and private query values in the browser.
  const v=url.searchParams.get('v');
  if (v && /^[a-z0-9._-]{1,90}$/i.test(v)) upstream.searchParams.set('v',v);
  const headers=new Headers({[bypass]:'pages'});
  const range=request.headers.get('Range');
  if (range && /\.(mp4|m4a|webm|mp3)$/i.test(url.pathname)) headers.set('Range',range);
  const response=await originFetch(new Request(upstream,{method:request.method,redirect:'manual',headers}));
  const out=new Headers(response.headers);
  for(const k of ['set-cookie','alt-svc','report-to','nel','cf-ray','server-timing','content-location']) out.delete(k);
  if (response.status>=300 && response.status<400 && out.has('location')) {
    const dest=new URL(out.get('location'),upstream);
    if (dest.host!==upstream.host || dest.pathname===url.pathname) return new Response('Unexpected origin redirect',{status:502});
    dest.protocol='https:';
    dest.host=host;
    dest.search=url.search;
    return new Response(null,{status:301,headers:{Location:dest.href,'Cache-Control':'private, no-store'}});
  }
  if (env.MOVE!=='enabled') out.set('X-Robots-Tag','noindex');
  if (url.pathname==='/.well-known/apple-app-site-association') out.set('Content-Type','application/json');
  const type=out.get('Content-Type')||'';
  if (publicText.test(type) && !/^\/(?:assets\/vendor\/|wallet\/wallet-assets\/)/.test(url.pathname)) {
    for(const k of ['content-length','content-encoding','etag','content-md5','digest','accept-ranges']) out.delete(k);
    if (type.includes('html')) out.set('Cache-Control','public, max-age=60, must-revalidate');
    if (type.includes('html') && url.search) out.set('Cache-Control','private, no-store');
    let text=null;
    if (request.method!=='HEAD' && response.body) {
      let source=await response.text();
      if (host===main && url.pathname==='/tools/trading-costs' && type.includes('html')
          && response.ok && env.SOL_USDC_PILOT==='enabled' && env.SOL_USDC) {
        source=source.replace('data-finance="trading-costs"', 'data-finance="trading-costs" data-sol-usdc')
          .replace('</head>', '<link rel="stylesheet" href="/assets/css/sol-usdc.css?v=1"></head>');
        out.set('Cache-Control','private, no-store');
      }
      text=rewrite(host===main && url.pathname==='/sitemap.xml' ? sitemap(source,false):source);
    }
    return new Response(text,{status:response.status,headers:out});
  }
  return new Response(response.body,{status:response.status,headers:out});
}
export default {fetch:(request,env)=>handle(request,env)};
