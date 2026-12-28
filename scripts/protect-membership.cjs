'use strict';
// Last Pages step, after localization. No private key is available to the build.
const fs=require('node:fs'),path=require('node:path');
const {createCipheriv,publicEncrypt,randomBytes,createPublicKey,createHash}=require('node:crypto');
const publicKey=createPublicKey(fs.readFileSync(path.join(__dirname,'membership-public.pem')));
function seal(scope,text,key=publicKey){
 const bytes=randomBytes(32),iv=randomBytes(12);
 const cipher=createCipheriv('aes-256-gcm',bytes,iv);
 const payload=Buffer.concat([iv,cipher.update(text,'utf8'),cipher.final(),cipher.getAuthTag()]);
 const wrapped=publicEncrypt({key,oaepHash:'sha256',oaepLabel:Buffer.from('fynx-web-v1/'+scope)},bytes);
 return {wrapped:wrapped.toString('base64'),payload:payload.toString('base64')};
}
const scripts='<link rel="stylesheet" href="/assets/css/membership.css?v=20261213-reader-2"><script defer src="/assets/js/fynx-plan.js?v=20261213-member-1"></script><script defer src="/assets/js/membership.js?v=20261224-research-1"></script>';
function addScripts(html){
 return html.includes('src="/assets/js/membership.js')?html:html.replace('</head>',scripts+'</head>');
}
function article(html,key=publicKey){
 if(!html.includes('data-intel-id='))return html;
 const start=html.search(/<section\b[^>]*\bid="overview"/);
 const end=html.search(/<section\b[^>]*\bid="(?:related|sources)"/);
 if(start<0||end<=start||!html.slice(start,end).includes('id="analysis"'))throw Error('Unrecognized Intelligence article');
 const record=seal('reading',html.slice(start,end),key);
 const gate='<div class="member-article" data-member-read><p>FYNX Intelligence · <a href="/pro#plans">View reading plans</a></p></div><script type="application/json" id="member-story">'+JSON.stringify(record)+'</script>';
 return addScripts(html.slice(0,start)+gate+html.slice(end)).replace(/"isAccessibleForFree"\s*:\s*true/g,'"isAccessibleForFree":false,"hasPart":{"@type":"WebPageElement","isAccessibleForFree":false,"cssSelector":".member-article"}');
}
const researchWall='data-label="FYNX Research" data-lead="Read the full report, build a note for your own assets and ask questions about any edition." data-offer="Full research reports, My Note, the research assistant and Intelligence briefs"';
// Institutional research: everything between the member markers is sealed. Free sections, sources and corrections stay readable.
function research(html,key=publicKey){
 if(!html.includes('data-research-id='))return html;
 const open='<!-- member:start -->',close='<!-- member:end -->',start=html.indexOf(open),end=html.indexOf(close);
 if(start<0&&end<0){if(!html.includes('class="ir-open"')&&!html.includes('This report was withdrawn'))throw Error('Research report without member markers');return html;}
 if(start<0||end<=start||html.indexOf(open,start+1)>=0||!html.slice(start,end).includes('id="ir-report"'))throw Error('Unrecognized research report');
 const record=seal('reading',html.slice(start+open.length,end),key);
 return addScripts(html.slice(0,start)+'<div class="member-article" data-member-read '+researchWall+'><p>FYNX Research · <a href="/pro#plans">View reading plans</a></p></div><script type="application/json" id="member-story">'+JSON.stringify(record)+'</script>'+html.slice(end+close.length));
}
function protectResearch(dir,key=publicKey){
 const base=path.join(dir,'research');if(!fs.existsSync(base))return 0;
 // Records and earlier versions hold the full text. Only the public index and dashboard snapshot are published.
 for(const name of ['reports','versions'])fs.rmSync(path.join(base,'data',name),{recursive:true,force:true});
 let count=0;
 for(const entry of fs.readdirSync(dir,{recursive:true})){
  if(!entry.endsWith('.html')||!/(?:^|\/)research\/[a-z-]+\/[^/]+\.html$/.test(entry))continue;
  const name=path.join(dir,entry),html=fs.readFileSync(name,'utf8');
  let next;try{next=research(html,key);}catch(e){throw Error(entry+': '+e.message);}
  if(next!==html){fs.writeFileSync(name,next);count++;}
 }
 return count;
}
function plusShell(shell){
 // Only ship the shared navigation and the market renderers with Plus. Full desk
 // plugins, account bridges and the page router stay in the Professional release.
 const fragment=require('jsdom').JSDOM.fragment(shell);
 const parts=['.fx-skip','.fx-top','.fx-deskbar','#fx-quotes','.fx-news','#fx-main','#fx-keys'];
 return parts.map(selector=>{
  const part=fragment.querySelector(selector);
  if(!part)throw Error('Missing Terminal section '+selector);
  if(selector==='#fx-main')part.replaceChildren();
  return part.outerHTML;
 }).join('');
}
function terminal(dir,key){
 const file=path.join(dir,'terminal.html');
 let html=fs.readFileSync(file,'utf8');
 const start=html.indexOf('<a class="fx-skip"'),end=html.indexOf('<noscript>',start);
 if(start<0||end<start)throw Error('Unrecognized Terminal shell');
 const shell=html.slice(start,end),code=[],shared=[];
 html=html.slice(0,start)+html.slice(end);
 html=html.replace(/<script\b[^>]*\bsrc="(\/assets\/js\/terminal\/[\w-]+\.js)(?:\?[^"]*)?"[^>]*><\/script>/g,(tag,src)=>{
  if(src.endsWith('/gate.js'))return tag;
  if(tag.includes('type="module"'))return ''; // Import the account bridges after authorization.
  const filename=path.join(dir,src);
  const source=fs.readFileSync(filename,'utf8');
  code.push(source);
  if(src==='/assets/js/terminal/market-panels.js'||src==='/assets/js/terminal/phone.js')shared.push(source);
  // The public Research Score form uses this same pure, data-free formula library.
  // Still bundle it for Terminal and remove all private application modules.
  if (src !== '/assets/js/terminal/ratings-core.js') fs.unlinkSync(filename);
  return '';
 });
 if(code.length<30||!shell.includes('fx-command')||fs.existsSync(path.join(dir,'assets/js/terminal/app.js')))throw Error('Terminal application was not packaged');
 const bundle=(scope,content)=>{
  const data=JSON.stringify(seal(scope,content,key));
  const url='/assets/'+scope+'-'+createHash('sha256').update(data).digest('hex').slice(0,16)+'.json';
  fs.writeFileSync(path.join(dir,url),data);
  return url;
 };
 const full=bundle('terminal',JSON.stringify({shell,code}));
 const plusPath=path.join(dir,'assets/js/markets-desk.js');
 const marketsShell=plusShell(shell);
 if(shared.length!==2)throw Error('Missing Terminal navigation or market renderers');
 const markets=bundle('markets',JSON.stringify({shell:marketsShell,code:[...shared,fs.readFileSync(plusPath,'utf8')]}));
 fs.unlinkSync(plusPath);
 fs.writeFileSync(file,html.replace('<body ','<body data-full="'+full+'" data-markets="'+markets+'" '));
}
function protect(dir,key=publicKey){
 const intel=path.join(dir,'intelligence/data'),file=path.join(intel,'articles.json');
 const data=JSON.parse(fs.readFileSync(file,'utf8'));
 // Preserve attributed discovery metadata and delayed quote inputs used by
 // the public news service. Exclude analysis, excerpts, narrative and notes.
 data.articles=data.articles.map(({id,slug,headline,publishedAt,updatedAt,articleIds,sources,stats,companies,themes,markets})=>({id,slug,headline,publishedAt,updatedAt,articleIds,sources,stats,companies,themes,markets}));
 fs.writeFileSync(file,JSON.stringify(data));
 for(const f of ['archive.json','review.json'])fs.rmSync(path.join(intel,f),{force:true});
 let count=0;
 for(const entry of fs.readdirSync(dir,{recursive:true})){
  if(!entry.endsWith('.html')||!entry.includes('intelligence/'))continue;
  const name=path.join(dir,entry),html=fs.readFileSync(name,'utf8');
  if(html.includes('data-intel-id=')){
   try{fs.writeFileSync(name,article(html,key));count++;}catch(e){throw Error(entry+': '+e.message);}
  }else if(html.includes('data-intel-search'))fs.writeFileSync(name,addScripts(html));
 }
 if(!data.articles.length||count<data.articles.length)throw Error('Missing protected articles');
 const reports=protectResearch(dir,key);
 terminal(dir,key);
 console.log('Protected '+count+' Intelligence pages, '+reports+' research reports and both Terminal experiences.');
}
if(require.main===module)protect(path.resolve(process.argv[2]||'dist'));
module.exports={researchWall,seal,article,research,protectResearch,protect,plusShell,scripts};
