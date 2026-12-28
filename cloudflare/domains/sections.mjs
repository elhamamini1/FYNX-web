// Product boundaries. Keep developer tools, enterprise sign-in, Data and
// the server which handles linked accounts on their original origins.
export const news='https://fynxnews.com', business='https://www.fynxfinanceworld.com';
export const data='https://data.fynxfinanceworld.com';
// The Wallet waitlist, App Check and owner passkeys require the Finance World origin.
export const walletPath = path => path === '/wallet' || path.startsWith('/wallet/');
export function stays(path) {
  if (walletPath(path)) return true;
  return /^\/(?:api|finance-api|enterprise|data-sources|profile\/(?:accounts|security))(?:\/|\.html$|$)/.test(path);
}
export function retained(url) {
  if(stays(url.pathname))return true;
  if(!/^\/auth\//.test(url.pathname))return false;
  for(const param of ['returnTo','next','continueUrl']){
    const back=url.searchParams.get(param);
    if(!back)continue;
    try { const target=new URL(back,business); if([news,business].includes(target.origin)&&stays(target.pathname))return true; } catch {}
  }
  return false;
}
export function forward(url,origin,permanent=true) {
  const out=new URL(origin);
  out.pathname=url.pathname;
  out.search=url.search;
  return new Response(null,{status:permanent?301:302,headers:{Location:out.href,
    'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
}
export function sitemap(xml,forBusiness) {
  return xml.replace(/<url(?:\s[^>]*)?>[\s\S]*?<\/url>/gi,match=>{
    const loc=match.match(/<loc>([^<]+)<\/loc>/i)?.[1];
    return loc && stays(new URL(loc).pathname)===forBusiness?match:'';
  }).replace(/\n(?:[ \t]*\n)+/g,'\n');
}
// Only change public links. A fetch('/api/edge/...') is not a page link.
export function productLinks(source) {
  return source.replace(/https:\/\/fynxnews\.com(?=\/(?:api|enterprise|wallet|finance-api|data-sources|profile\/(?:accounts|security))(?:[/.?#"'\s<]|$))/gi,business)
    .replace(/(\bhref\s*=\s*|["']href["']\s*:\s*)(["'])(\/(?:api|enterprise|wallet|finance-api|data-sources|profile\/(?:accounts|security))(?:[/.?#][^"'<>]*)?)\2/gi,
      (_,attr,q,path)=>attr+q+business+path+q)
    .replace(/(["'])(\/(?:api\/|enterprise\/|api\/(?:access|docs|status|pricing|finance|workspace)|finance-api|data-sources|enterprise\/console|profile\/(?:accounts|security)\/?))\1/g,
      (_,q,path)=>q+business+path+q);
}
export function businessHTML(source) {
  return source.replace(/(<meta\s+(?:name="application-name"|property="og:site_name")\s+content=")FYNX"/gi,'$1FYNX Finance World"')
    .replace(/(<title>[^<]*\| )FYNX<\/title>/,'$1FYNX Finance World</title>')
    .replace(/<a\b([^<>]*?)href=(["'])(\/[^"']*)\2([^<>]*?)>/gi,(tag,before,q,path,after)=>{
      if(path.startsWith('//')||stays(path.split(/[?#]/)[0])||/^\/(?:auth|assets|\.well-known)\//.test(path))return tag;
      return '<a'+before+'href='+q+news+path+q+after+'>';
    })
    .replace(/(href="https:\/\/fynxnews.com\/">)Finance World/g,'$1FYNX News');
}
