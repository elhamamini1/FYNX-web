/* One accessible product directory, independent of page/account logic. */
(function () {
 'use strict';
 function element(tag, cls, text) {const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
 function setupFilter(scope) {
  const search=scope.querySelector('[data-company-products-search]');if(!search)return;
  const items=Array.from(scope.querySelectorAll('[data-product-item]'));
  const groups=Array.from(scope.querySelectorAll('[data-product-group]'));
  const columns=Array.from(scope.querySelectorAll('.fp-menu-column'));
  const count=scope.querySelector('[data-company-products-count]');
  const empty=scope.querySelector('[data-product-empty]');
  // The flagship feature mirrors an existing item; it must not inflate result counts.
  const featured=scope.querySelector('.fp-featured');
  const shortcuts=scope.querySelector('.fp-shortcuts');
  const normalize=text=>text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu,'').replace(/[()]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const keywords=new Map((window.FynxCompanyProducts||[]).flatMap(group=>group.items.map(row=>[row.href,row.keywords])));
  const searchable=items.map(item=>{
   const href=item.querySelector('a')?.getAttribute('href');
   const fields=Array.from(item.querySelectorAll('.fp-item-title, .fp-site, .fp-status, .fp-description'),field=>field.textContent);
   return {item,href,text:normalize([...fields,keywords.get(href)].join(' '))};
  });
  // Extend active searches only. Keep the curated directory available if
  // offline, and use the same local public index as the header when online.
  const extra=element('section','fp-group');
  const heading=element(featured?'h3':'h2','','Related tools & resources'),list=element('ul');
  extra.append(heading,list);extra.hidden=true;
  empty.after(extra);
  // The long tools group opens with a few rows. Search always looks through all of it.
  const long=groups.find(group=>group.id==='products-more-tools'||group.dataset.productGroup==='more-tools');
  let expanded=false,more;
  if(long){
   more=element('button','fp-more');more.type='button';
   more.addEventListener('click',()=>{expanded=!expanded;fold();});
   long.append(more);
  }
  function fold(searching=!!search.value.trim()){
   if(!long)return;
   long.classList.toggle('fp-folded',!expanded&&!searching);
   more.hidden=searching;more.setAttribute('aria-expanded',String(expanded));
   more.textContent=expanded?'Show fewer':'Show all '+long.querySelectorAll('[data-product-item]').length;
  }
  let library, loading;
  function filter(){
   const query=search.value.trim().slice(0,100),terms=normalize(query).split(' ').filter(Boolean);
   if(shortcuts)shortcuts.hidden=terms.length>0;
   fold(terms.length>0);
   const lookup=terms.length && query.length>=2;
   if(lookup&&!library&&!loading){
    loading=import('./header-search.js?v=20261228-billionaires-1').then(async module=>{
     const rows=(await module.loadLibrary()).filter(r=>r && typeof r.title==='string' &&
      (['Tools','Markets'].includes(r.category)||['/learn/business-schools','/learn/paths','/macro-desk','/billionaires/'].includes(r.url)) &&
      !['/','/explore','/financial-terminal','/finance-api'].includes(r.url));
     if(rows.length && search.isConnected){
      library=value=>module.directoryLinks(value,rows);
      filter();
     }
    }).catch(()=>{}).finally(()=>{loading=null;});
   }
   const links=lookup&&library?library(query):new Map();
   let matches=0;
   searchable.forEach(({item,text,href})=>{
    const result=links.get(href);
    // Keep the original card if its canonical page matched. If a specific
    // screen matched, show the direct link once in place of its parent.
    item.hidden=result?result.href!==href:!terms.every(term=>text.includes(term));
    if(!item.hidden){matches++;links.delete(href);}
   });
   // The featured card is a duplicate of the catalog entry, not an independent search result.
   if(featured)featured.hidden=!!terms.length&&!searchable.some(({item,href})=>!item.hidden&&href===featured.getAttribute('href'));
   groups.forEach(group=>{group.hidden=!Array.from(group.querySelectorAll('[data-product-item]')).some(item=>!item.hidden);});
   columns.forEach(column=>{column.hidden=!Array.from(column.querySelectorAll('[data-product-group]')).some(group=>!group.hidden);});
   list.replaceChildren();
   const related=[...links.values()].slice(0,8);
   for(const {href,label} of related){
    const li=element('li'),a=element('a','',label);a.href=href;li.append(a);list.append(li);
   }
   if(links.size>related.length){
    const li=element('li'),a=element('a','','Search the full library →');
    a.href='/explore?q='+encodeURIComponent(query);li.append(a);list.append(li);
   }
   extra.hidden=!related.length;
   count.textContent=matches+' of '+items.length+' products & resources'+(related.length?' · '+related.length+' related':'');
   if(empty)empty.hidden=matches+related.length>0;
  }
  search.addEventListener('input',filter);filter();
  const wrapper=scope.querySelector('[data-product-filter]');if(wrapper)wrapper.hidden=false;
 }
 function init() {
  const trigger=document.querySelector('[data-company-products-open]');
  if(!trigger||trigger.dataset.ready)return;trigger.dataset.ready='true';
  const launch=document.getElementById('fynx-products-launch');
  function mount(){const actions=document.querySelector('.terminal-utility-actions');if(actions&&!actions.contains(trigger)){const categories=actions.querySelector('.terminal-category-links');if(categories)categories.after(trigger);else actions.prepend(trigger);launch.hidden=true;}}
  mount();document.addEventListener('fynx:terminal-header',mount);
  if(document.body.classList.contains('fp-directory'))setupFilter(document.querySelector('main'));
  if(!Array.isArray(window.FynxCompanyProducts)||typeof HTMLDialogElement==='undefined'||typeof HTMLDialogElement.prototype.showModal!=='function')return;
  const dialog=element('dialog','fp-dialog');dialog.id='fynx-products-dialog';dialog.setAttribute('aria-labelledby','fp-menu-title');
  const shell=element('div','fp-shell');
  const top=element('div','fp-menu-top');
  const heading=element('h2','','The company & its products');heading.id='fp-menu-title';
  const close=element('button','fp-close','×');close.type='button';close.dataset.companyProductsClose='';close.setAttribute('aria-label','Close Company & Products');
  const searchWrap=element('div','fp-menu-search');
  const label=element('label','fp-search-label','Find a product or tool');label.htmlFor='fp-menu-search';
  const search=element('input','fp-search');search.type='search';search.id='fp-menu-search';search.dataset.companyProductsSearch='';search.placeholder='Find a product…';
  searchWrap.append(label,search);top.append(heading,searchWrap,close);
  const layout=element('div','fp-menu-layout');const columns=element('div','fp-menu-groups');
  const ordered=[['data-enterprise','products','company','support'],['research','media'],['tools','intelligence'],['intelligence-research','industry','business']];
  function groupSection(id){
   const group=window.FynxCompanyProducts.find(value=>value.id===id);if(!group)return null;
   const section=element('section','fp-group');section.dataset.productGroup=id;
   const list=element('ul');
   group.items.forEach(item=>{
    if(window.FynxEditorial?.excludes(item.href))return;
    const li=element('li');li.dataset.productItem='';
    const a=element('a');a.href=item.href;a.append(element('span','fp-item-title',item.name));
    if(item.site)a.append(element('span','fp-site',item.site));
    if(item.status)a.append(element('span','fp-status',item.status));
    a.append(element('span','fp-description',item.description));li.append(a);list.append(li);
   });
   section.append(element('h3','',group.title),list);return section;
  }
  ordered.forEach(ids=>{const column=element('div','fp-menu-column');column.append(...ids.map(groupSection).filter(Boolean));columns.append(column);});
  // Every FYNX website sits above the columns. The long tools list runs across the menu below them.
  const websites=groupSection('websites'),moreTools=groupSection('more-tools');
  if(websites)websites.classList.add('fp-websites');
  if(moreTools)moreTools.classList.add('fp-wide');
  const empty=element('p','fp-empty','No matches. Try a different product, topic or tool.');empty.dataset.productEmpty='';empty.hidden=true;layout.append(empty,...[websites,columns,moreTools].filter(Boolean));
  // Flagship product: a featured card above the columns, with a live-style preview of the terminal desks.
  const flagship=window.FynxCompanyProducts.flatMap(group=>group.items).find(item=>item.featured);
  if(flagship){const card=element('a','fp-featured');card.href=flagship.href;
   const preview=element('span','fp-featured-preview');preview.setAttribute('aria-hidden','true');
   const bar=element('span','fp-featured-bar');bar.append(element('b','','FYNX'),element('i','','TERMINAL'),element('em','','PREVIEW'));preview.append(bar);
   const desks=element('span','fp-featured-desks');(flagship.desks||[]).slice(0,6).forEach((d,i)=>desks.append(element('span',i===0?'on':'',d.toUpperCase())));preview.append(desks);
   const cells=element('span','fp-featured-grid');for(let i=0;i<8;i++)cells.append(element('span',''));preview.append(cells);
   const text=element('span','fp-featured-text');text.append(element('span','fp-featured-kicker',flagship.status||'Flagship'),element('span','fp-featured-title',flagship.name),element('span','fp-featured-desc',flagship.description));
   const list=element('span','fp-featured-list');(flagship.desks||[]).forEach(d=>list.append(element('span','',d)));text.append(list,element('span','fp-featured-cta','Open terminal →'));
   card.append(preview,text);layout.prepend(card);}
  const footer=element('div','fp-menu-footer');const directory=element('a','fp-directory-link','All products & details →');directory.href='/products';
  const count=element('p','fp-count');count.dataset.companyProductsCount='';count.setAttribute('role','status');count.setAttribute('aria-live','polite');footer.append(directory,count);
  shell.append(top,layout,footer);dialog.append(shell);document.body.append(dialog);setupFilter(dialog);
  function positionMenu(){const header=document.querySelector('#header, .terminal-masthead, .company-header, .discovery-header, .accounts-header, .fp-directory-header');const utility=document.querySelector('.terminal-utility')||launch;const anchor=window.innerWidth<=700?utility:header||utility;const bottom=anchor?anchor.getBoundingClientRect().bottom:0;dialog.style.setProperty('--fp-menu-top',Math.max(0,Math.min(bottom,window.innerWidth<=700?60:160))+'px');}
  window.addEventListener('resize',()=>{if(dialog.open)positionMenu();});
  trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls',dialog.id);trigger.setAttribute('aria-expanded','false');
  function finish(){trigger.setAttribute('aria-expanded','false');document.documentElement.classList.remove('fp-menu-open');trigger.focus({preventScroll:true});}
  function hide(){if(dialog.open)dialog.close();}
  trigger.addEventListener('click',event=>{if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;if(dialog.open){event.preventDefault();hide();return;}if(typeof window.closeAllBars==='function')window.closeAllBars();if(typeof window.closeMobileMenu==='function')window.closeMobileMenu();document.querySelectorAll('.fynx-menu.open').forEach(menu=>menu.classList.remove('open'));document.querySelectorAll('.terminal-topic-more[open]').forEach(menu=>menu.removeAttribute('open'));positionMenu();try{dialog.showModal();}catch(error){return;}event.preventDefault();trigger.setAttribute('aria-expanded','true');document.documentElement.classList.add('fp-menu-open');search.focus({preventScroll:true});});
  close.addEventListener('click',hide);dialog.addEventListener('close',finish);dialog.addEventListener('cancel',event=>{event.preventDefault();hide();});dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();hide();}});
  dialog.addEventListener('click',event=>{if(event.target===dialog)hide();});
  // Keep the directory open for native new-tab/window gestures and explicit new-tab links.
  dialog.addEventListener('click',event=>{const a=event.target.closest('a');if(!a||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||a.target.toLowerCase()==='_blank'||a.hasAttribute('download'))return;hide();});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
/* Site-wide: schedule 15-minute updates (assets/js/auto-refresh.js). */
(function () {
 if (typeof document === 'undefined' || /^\/terminal(\.html)?$/.test(location.pathname) || document.querySelector('script[data-fx-auto-refresh]')) return;
 const s = document.createElement('script'); s.src = '/assets/js/auto-refresh.js?v=20261212-quality-1'; s.defer = true; s.dataset.fxAutoRefresh = '1';
 document.head.append(s);
})();

/* Site-wide: an email account must verify its address before using FYNX. The check loads only in
   browsers that have signed in before, so guests never download the sign-in SDK for it. */
(function () {
 if (typeof document === 'undefined' || /^\/auth\//.test(location.pathname) || document.querySelector('script[data-fx-verify-guard]')) return;
 let hint = false; try { hint = !!localStorage.getItem('fynx_auth_email') || localStorage.getItem('mode') === 'live'; } catch (_) {}
 if (!hint) return;
 const s = document.createElement('script'); s.type = 'module'; s.src = '/assets/js/email-verify-guard.js?v=20261206-clean-urls-1'; s.dataset.fxVerifyGuard = '1';
 document.head.append(s);
})();

/* Site-wide: "Sign in" / "Create account" links open the sign-in window over the current page. */
(function () {
 if (typeof document === 'undefined' || /^\/auth\//.test(location.pathname) || document.querySelector('script[data-fx-auth-launcher]')) return;
 const s = document.createElement('script'); s.src = '/assets/js/auth-launcher.js?v=20261228-security-1'; s.defer = true; s.dataset.fxAuthLauncher = '1';
 document.head.append(s);
})();

/* The free-account line on tool guides is for visitors. Hide it once a session is known, and on language
   editions, where it is not translated yet. Tool pages know the reader through account-sync.js, not FynxIdentity;
   the sign-in hint covers the first moments and is cleared at sign-out. */
(function () {
 if (typeof document === 'undefined') return;
 const hinted = () => { try { return !!localStorage.getItem('fynx_auth_email'); } catch (_) { return false; } };
 const signedIn = () => { const known = window.FynxIdentity || (window.FynxAccountSync?.settled && window.FynxAccountSync.sync); return known ? !!known.uid : hinted(); };
 const paint = () => { const hide = signedIn() || !/^en\b/i.test(document.documentElement.lang || 'en'); document.querySelectorAll('[data-account-invite]').forEach(el => { el.hidden = hide; }); };
 window.addEventListener('fynx:identity', paint);
 // account-sync.js is a module, so it is ready by the load event. Follow it from then on.
 window.addEventListener('load', () => { const account = window.FynxAccountSync; if (!account) return; account.connected?.then(() => { account.settled = true; account.subscribe(paint); paint(); }).catch(() => {}); }, {once: true});
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint, {once: true}); else paint();
})();

/* Publishing pages share one directory. Embedded calculators and application
   panels keep their own chrome. The server-rendered legal notice is the fallback. */
(function () {
  'use strict';
  const groups = [
    ['Explore', [['Workspace','/home'],['Newsroom','/news'],['Your News','/news/your-news'],['Intelligence','/intelligence/'],['FYNX Originals','/originals'],['Explainers','/explainers'],['Graphics','/graphics'],['Chart of the Week','/chart-of-the-week'],['Newsletters','/news/newsletters'],['Puzzles & Games','/news/puzzles'],['Opinion','/opinion'],['All topics A to Z','/topics']]],
    ['News', [['Markets','/news/markets'],['Economics','/news/economics'],['Finance','/news/finance'],['Technology','/news/technology'],['Artificial Intelligence','/news/artificial-intelligence'],['Politics','/news/politics'],['Crypto','/news/crypto-news'],['Climate & Green','/news/climate'],['World','/news/world']]],
    ['Work & Life', [['Wealth','/news/wealth-management'],['Business Review','/business-review'],['Future of Work','/news/future-of-work'],['Cities','/news/cities'],['Equality','/news/equality'],['Sports','/news/sports'],['Weekend','/news/weekend']]],
    ['Market data', [['Stocks','/markets/stocks'],['World indexes','/markets/indexes'],['Commodities','/markets/commodities'],['Rates & Bonds','/markets/rates-bonds'],['Currencies','/markets/exchange-rates'],['Futures','/markets/futures'],['Sectors','/markets/sectors'],['ETFs','/markets/etfs'],['Earnings calendar','/earnings'],['Lists & Rankings','/lists']]],
    ['Market signals', [['Technical ratings','/markets/technical-ratings'],['Support and resistance','/markets/technical-levels'],['Options activity','/markets/options-activity'],['Seasonality','/markets/seasonality'],['Chart replay','/markets/chart-replay'],['Market ratios','/markets/ratios'],['Currency strength','/markets/currency-strength'],['Crypto sectors','/markets/crypto-sectors'],['Crypto what if','/markets/crypto-what-if']]],
    ['Watch & listen', [['Video','/video'],['Live & replays','/video#broadcasts'],['Audio & podcasts','/audio'],['Events and Q&A','/events'],['Watch & listen','/news#watch-listen']]],
    ['Tools & learning', [['Calculators','/calculator'],['Economic calendar','/calendar'],['Trading journal','/journal'],['Learn','/learn'],['FYNX for Schools','/schools'],['Research desk','/tools/research-desk'],['FYNX Data','https://data.fynxfinanceworld.com/'],['All resources','/explore']]],
    ['Products', [['FYNX Terminal','/terminal'],['FYNX Trade · Free simulator','https://www.fynxfunded.com/trade/demo'],['FYNX Wiki','/wiki'],['Compare offers','/compare'],['My briefing','/briefings'],['Advisor guides','/advisor'],['Plans','/pro'],['Member benefits','/member-benefits'],['Our apps','/apps'],['FYNX API','/api/'],['iPhone availability','/apps#iphone'],['iPhone app tour','https://site.fynxnews.com/'],['FYNX Data','https://data.fynxfinanceworld.com/'],['FYNX Enterprise','/enterprise/'],['All products','/products']]],
    ['Company & help', [['Help Center','/help'],['Submit a tip','/submit-a-tip'],['What’s new','/updates'],['About FYNX','/about'],['Founder','/founder'],['Careers','/careers'],['Press','/press'],['Contact & support','/contact'],['Accessibility','/accessibility'],['Data sources','/data-sources'],['Editorial policy','/intelligence/method#m2'],['AI use','/intelligence/method#m4'],['Corrections','/intelligence/method#m5'],['Commercial disclosures','/affiliate-disclosure'],['Cookie settings','/cookie-policy#cookie-settings']]],
    ['Commercial services', [['FYNX Funded · Paid evaluations paused','https://www.fynxfunded.com/'],['Partner directory · Affiliate links','/partners']]]
  ];
  function create(tag, cls, label) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (label) n.textContent = label;
    return n;
  }
  function add() {
    if (window.top !== window.self || document.getElementById('fynx-footer') || document.querySelector('body.fx-terminal')) return;
    const body = document.body;
    let foot = [...body.querySelectorAll('footer')].filter(f => !f.closest('main, article, dialog, aside, [role="dialog"]')).at(-1);
    if (!foot && body.dataset.fynxLayout === 'workspace') {
      foot = create('footer');
      body.append(foot);
    }
    // Research desks keep their source notes in a footer inside the page. The shared footer follows the page.
    const main = body.querySelector('main');
    const inner = !foot && (body.hasAttribute('data-fynx-terminal') || body.querySelector('.fw-compact')) && main;
    if (inner) { foot = create('footer'); main.after(foot); }
    // API pages end with their own footer, links and risk notes.
    if (!foot || /^\/api\//.test(location.pathname)) return;
    const legal = foot.querySelector('[data-fynx-legal]') || create('div', 'fynx-legal');
    if (!legal.hasAttribute('data-fynx-legal')) {
      const template = create('template');
      template.innerHTML = "<div class=\"fynx-legal\" data-fynx-legal><p><strong>Risk warning:</strong> Trading forex, CFDs, futures, options, crypto and stocks carries a high risk of loss and is not suitable for everyone. Leveraged products can lose money quickly. FYNX provides education, research and tools only. Nothing on this site is financial, investment or tax advice, and FYNX is not a broker or a registered investment adviser.</p><p>Market data may be delayed or indicative and comes from third parties including Yahoo Finance, Nasdaq, Coinbase, FRED and SEC EDGAR. News stories credit and link their original publishers.</p><nav aria-label=\"Legal and company information\"><a href=\"/about\">About</a><a href=\"/contact\">Contact</a><a href=\"/privacy\">Privacy</a><a href=\"/terms\">Terms</a><a href=\"/cookie-policy\">Cookies</a><a href=\"/risk-disclosure\">Risk disclosure</a><a href=\"/affiliate-disclosure\">Affiliate disclosure</a><a href=\"/data-sources\">Data sources</a></nav></div>";
      legal.append(...template.content.firstElementChild.children);
      legal.dataset.fynxLegal = '';
    }
    // Product-specific navigation and source notes remain in their original contexts.
    const special = !inner && (foot.matches('.md-footer,.quant-disclaimer') || /^\/(api|edge-radar)\//.test(location.pathname));
    const shared = special ? create('footer') : foot;
    if (special) foot.after(shared);
    shared.id = 'fynx-footer';
    const wrap = create('div','ff-wrap'), brand = create('a','ff-brand','FYNX');
    brand.href = '/'; brand.dir = 'ltr'; brand.setAttribute('aria-label','FYNX home');
    const mark = create('img'); mark.src = '/apple-touch-icon.png'; mark.width = mark.height = 36; mark.alt = ''; mark.loading = 'lazy';
    brand.prepend(mark);
    const nav = create('nav','ff-nav');
    nav.setAttribute('aria-label','Browse FYNX');
    const seen = new Set(['/']);
    const key = a => a.origin === location.origin ? a.pathname.replace(/\.html$/, '') + a.search + a.hash : a.href;
    for (const [name, links] of groups) {
      const group = create('div','ff-group');
      group.append(create('h2','',name));
      for (const [text, url] of links) {
        if (window.FynxEditorial?.excludes(url)) continue;
        const a = create('a','',text);
        a.href = url;
        if (url.startsWith('https:')) { a.target = '_blank'; a.rel = 'noopener'; }
        seen.add(key(a)); group.append(a);
      }
      if (group.querySelector('a')) nav.append(group);
    }
    const more = create('div','ff-more');
    for (const a of legal.querySelectorAll('nav a')) {
      if (seen.has(key(a))) a.remove();
      else seen.add(key(a));
    }
    // The rights and ownership links every page needs, including pages whose own legal notice is older.
    const rights = legal.querySelector('nav');
    for (const [text, url] of [['Do Not Sell or Share My Personal Information','/privacy#do-not-sell'],['Ad choices','/cookie-policy#ad-choices'],['Trademarks','/terms#trademarks']]) {
      const a = create('a','',text); a.href = url;
      if (rights && !seen.has(key(a))) { seen.add(key(a)); rights.append(a); }
    }
    // Preserve page-specific destinations such as Intelligence's methodology.
    if (!special) for (const a of foot.querySelectorAll('a[href]')) {
      if (window.FynxEditorial?.excludes(a.href) || window.FynxEditorial?.excludes(a.pathname)) continue;
      if (legal.contains(a) || seen.has(key(a)) || a.getAttribute('href').startsWith('#')) continue;
      seen.add(key(a)); more.append(a);
    }
    const extra = foot.querySelector(':scope > p');
    if (!special && extra && !extra.querySelector('a')) legal.prepend(extra);
    const copy = create('div', 'copyright', '© ' + new Date().getFullYear() + ' FYNX Finance World Inc. · United States');
    wrap.append(brand, nav);
    if (more.children.length) wrap.append(more);
    wrap.append(legal,copy);
    shared.replaceChildren(wrap);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add, {once:true});
  else add();
})();

/* Pages without site-theme-init.js still get the privacy choices (consent.js). */
(function () {
  if (typeof document === 'undefined' || !document.head || window.FynxConsent || document.querySelector('script[data-fynx-consent]')) return;
  const s = document.createElement('script'); s.src = '/assets/js/consent.js?v=20261227-journeys-1'; s.defer = true; s.dataset.fynxConsent = '1'; document.head.append(s);
})();
