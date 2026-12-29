import {secureResponse} from './security.mjs';
import routes from './url-routes.json' with { type:'json' };
import {moveResponse} from './domain-move.mjs';
import {retained,walletPath,business,forward,sitemap,businessHTML} from './sections.mjs';
const root='fynxfinanceworld.com', www='www.'+root;
export async function legacy(request,originFetch=fetch) {
  return secureResponse(request, await route(request,originFetch));
}
async function route(request,originFetch=fetch) {
  const url=new URL(request.url),path=url.pathname;
  if(request.headers.get('x-fynx-public-origin')==='pages'||!['GET','HEAD'].includes(request.method))return originFetch(request);
  if([root,www].includes(url.hostname)) {
    const map=path==='/sitemap.xml',robots=path==='/robots.txt';
    if(path==='/sitemap-data.xml') {
      if(url.hostname===root||url.protocol!=='https:')return forward(url,business);
      const urls=['/','/catalog','/sources','/status','/docs'].map(p=>'<url><loc>https://data.fynxfinanceworld.com'+p+'</loc></url>');
      const xml='<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.join('')+'</urlset>';
      return new Response(request.method==='HEAD'?null:xml,{headers:{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public, max-age=300'}});
    }
    const keep=retained(url)||map||robots||/^\/(?:assets|auth|\.well-known|__|fn)\//.test(path)||
      /^\/(?:firebase-messaging-sw\.js|sw\.js|favicon[^/]*|apple-touch-icon\.png|manifest\.webmanifest)$/.test(path);
    if (keep) {
      if(url.hostname===root||url.protocol!=='https:')return forward(url,business);
      // Keep the pinned Wallet release byte-for-byte intact, including its CSP.
      if(path==='/wallet'){url.pathname='/wallet/';return forward(url,business);}
      if(walletPath(path)) {
        // The origin subrequest can already rewrite mailto links before the
        // outgoing no-transform header applies. Only these pages contain them.
        const supportPage=path==='/wallet/owner.html'||path==='/wallet/wallet-privacy.html';
        const res=await originFetch(request,supportPage?{cf:{scrapeShield:false}}:undefined);
        if(!/text\/html/i.test(res.headers.get('content-type')||''))return res;
        const headers=new Headers(res.headers);
        headers.append('Cache-Control','no-transform');
        return new Response(res.body,{status:res.status,statusText:res.statusText,headers});
      }
      if(robots)return new Response(request.method==='HEAD'?null:'User-agent: *\nAllow: /\nSitemap: '+business+'/sitemap.xml\nSitemap: '+business+'/sitemap-data.xml\n',
        {headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'public, max-age=300'}});
      if(Object.hasOwn(routes,path)&&routes[path]!==path){
        url.pathname=routes[path];return forward(url,business);
      }
      if(path==='/api'||path==='/enterprise'){url.pathname+='/';return forward(url,business);}
      const res=await originFetch(request);
      if(res.status!==200||(!map&&!/text\/html/i.test(res.headers.get('content-type')||'')) || path.startsWith('/auth/'))return res;
      const headers=new Headers(res.headers);
      for(const key of ['content-length','content-encoding','etag','content-md5','digest','accept-ranges'])headers.delete(key);
      headers.set('cache-control',url.search?'private, no-store':'public, max-age=60, must-revalidate');
      const body=request.method==='HEAD'?null:map?sitemap(await res.text(),true):businessHTML(await res.text());
      return new Response(body,{headers});
    }
  }
  return moveResponse(request,routes)||originFetch(request);
}
export default {fetch:request=>legacy(request)};
