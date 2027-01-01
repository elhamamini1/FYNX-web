/* Presentation enhancement for the existing Finance World shell.
 * Existing account, notification, navigation and theme controls keep their nodes
 * and handlers. The original page remains usable if this asset cannot load.
 */
(function () {
  'use strict';

  // iPadOS, Android and narrow browser windows retain the original masthead.
  // Load both assets together. Keep the original navigation if either fails.
  function phoneNavigation() {
    if (!/\biPhone\b/i.test(navigator.userAgent) || window.self !== window.top ||
        !window.HTMLDialogElement?.prototype.showModal) return;
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/assets/css/iphone-navigation.css?v=20261229-fit-1';
    const styled = new Promise((resolve, reject) => {
      css.onload = resolve;
      css.onerror = reject;
    });
    document.head.append(css);
    return Promise.all([import('/assets/js/iphone-navigation.js?v=20261230-company-1'), styled])
      .then(([navigation]) => navigation).catch(() => null);
  }
  const phone = phoneNavigation();
  const publicSite = !/^\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?(?:pro|terminal|funded)(?:[./-]|$)/i.test(location.pathname);
  // site-theme-init.js hides the server-rendered masthead's contents (masthead-boot) until the public header has
  // mounted and its stylesheet has loaded, so the logo and links appear once, in place.
  let publicCss = !publicSite, publicMounted = false;
  const revealMasthead = () => { if (publicCss && publicMounted) { document.documentElement?.classList?.remove('masthead-boot'); document.dispatchEvent(new Event('fynx:masthead-ready')); } };
  if (publicSite) {
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = '/assets/css/public-menu.css?v=20270101-pages-1';
    style.onload = style.onerror = () => { publicCss = true; revealMasthead(); };
    document.head.append(style);
  } else document.documentElement?.classList?.remove('masthead-boot');

  let clockInterval;
  let quickAddTimer;
  let quickAddAttempts = 0;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function link(label, href, className) {
    const node = element('a', className, label);
    node.href = href;
    return node;
  }

  function searchForm() {
    const form = element('form', 'terminal-header-search');
    const sports = !!document.querySelector('[data-world-feature="sports"]');
    form.action = sports ? location.pathname : '/explore';
    form.method = 'get';
    form.setAttribute('role', 'search');
    form.setAttribute('aria-label', sports ? 'Search Sports' : 'Search FYNX');
    const input = element('input');
    input.type = 'search';
    input.name = 'q';
    input.placeholder = sports ? 'Search players and teams' : 'Search a ticker, news or tools';
    input.setAttribute('aria-label', sports ? input.placeholder : 'Search a ticker, news or tools');
    const submit = element('button');
    submit.type = 'submit';
    submit.setAttribute('aria-label', 'Search');
    submit.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="10.5" cy="10.5" r="6.5"></circle><path d="m16 16 5 5"></path></svg>';
    form.append(submit, input);
    // Topics and matches under the box (assets/js/header-search.js). The form keeps working by itself if that file cannot load.
    if (!sports && publicSite) input.addEventListener('focus', function () {
      import('/assets/js/header-search.js?v=20261228-billionaires-1').then(panel => panel.attach(form, input)).catch(function () {});
    }, {once: true});
    return form;
  }

  function quickAdd() {
    const action = link('+ Quick Add', '/journal#quick-add', 'terminal-quick-add');
    action.setAttribute('aria-label', 'Quick Add: add a trade in your journal');
    action.addEventListener('click', function (event) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const nativeAction = document.getElementById('quickAddBtn');
      if (!nativeAction) return;
      event.preventDefault();
      beginQuickAdd();
    });
    return action;
  }

  function yourNews() {
    const action = link('Your News', '/news/your-news', 'terminal-your-news');
    action.setAttribute('aria-label', 'Your News: followed topics and reading history');
    if (location.pathname === '/news/your-news') action.setAttribute('aria-current', 'page');
    return action;
  }

  /* Utility-row entry (Bloomberg "Anywhere" style): same type as API / Pro tools, highlighted amber. */
  function terminalUtility() {
    const action = link('', '/terminal', 'terminal-utility-terminal');
    action.setAttribute('aria-label', 'FYNX Terminal · market research and free historical demo');
    const icon = element('span', 'terminal-utility-terminal-icon'); icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = '<svg width="13" height="11" viewBox="0 0 13 11" fill="none" stroke="currentColor" stroke-width="1.4"><rect x=".7" y=".7" width="11.6" height="7.2" rx="1"/><path d="M4.5 10.3h4M6.5 7.9v2.4"/></svg>';
    const dot = element('span', 'terminal-utility-terminal-dot'); dot.setAttribute('aria-hidden', 'true');
    action.append(icon, document.createTextNode('FYNX Terminal'), dot);
    if (location.pathname === '/terminal') action.setAttribute('aria-current', 'page');
    return action;
  }

  /* The Finance Map sits beside the Terminal in the same amber. */
  function mapUtility() {
    const action = link('', '/finance-map', 'terminal-utility-map');
    action.setAttribute('aria-label', 'FYNX Finance Map: all of finance on one page');
    const icon = element('span', 'terminal-utility-terminal-icon'); icon.setAttribute('aria-hidden', 'true');
    icon.innerHTML = '<svg width="13" height="11" viewBox="0 0 13 11" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="4.4" y=".7" width="4.2" height="3" rx=".7"/><rect x=".7" y="7.3" width="3.6" height="3" rx=".7"/><rect x="8.7" y="7.3" width="3.6" height="3" rx=".7"/><path d="M6.5 3.7v1.8M2.5 7.3V5.5h8v1.8"/></svg>';
    action.append(icon, document.createTextNode('FYNX Finance Map'));
    if (location.pathname.replace(/\.html$/, '') === '/finance-map') action.setAttribute('aria-current', 'page');
    return action;
  }

  function cancelQuickAdd() {
    window.clearTimeout(quickAddTimer);
    quickAddTimer = undefined;
    quickAddAttempts = 0;
  }

  function beginQuickAdd() {
    cancelQuickAdd();
    requestQuickAdd();
  }

  function requestQuickAdd() {
    const button = document.getElementById('quickAddBtn');
    const entry = document.getElementById('view-entry');
    if (!button || !entry) return;
    window.clearTimeout(quickAddTimer);
    button.click();
    if (entry.classList.contains('active')) {
      cancelQuickAdd();
      if (typeof entry.scrollIntoView === 'function') entry.scrollIntoView({ block: 'start' });
      return;
    }
    // Journal's native module waits for authentication persistence. Retry its
    // existing action briefly rather than duplicating Journal state or logic.
    if (++quickAddAttempts < 40) quickAddTimer = window.setTimeout(requestQuickAdd, 250);
  }

  function mountTicker(body) {
    const navigation = body.querySelector('.dashboard-container .nav-menu, :scope > .terminal-navigation');
    if (!navigation || body.querySelector('[data-terminal-ticker]')) return;
    const ticker = element('div', 'terminal-ticker-host');
    ticker.dataset.terminalTicker = '';
    ticker.tabIndex = -1;
    ticker.setAttribute('role', 'region');
    ticker.setAttribute('aria-label', 'Market snapshot');
    navigation.after(ticker);
  }

  /* FYNX brand mark (same mark as the FYNX app icon and FYNX Wallet), shown beside the FYNX wordmark. */
  function brandMark(brand) {
    if (publicSite) return;
    if (!brand || brand.querySelector('.terminal-brand-mark')) return;
    const mark = document.createElement('span');
    mark.className = 'terminal-brand-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.innerHTML = '<svg viewBox="0 0 44 44" width="34" height="34" focusable="false"><rect width="44" height="44" rx="10" fill="#fff"/><g transform="translate(7 4)" fill="none" stroke="#202122" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 32C3 18 11 3 17 3c9 0 8 15-1 24L7 34M14 5c-3 10 0 20 12 28"/></g></svg>';
    brand.prepend(mark);
    brand.classList.add('terminal-brand-has-mark');
  }
  function utilityBar(dateChip) {
    const bar = element('div', 'terminal-utility');
    bar.setAttribute('role','region');bar.setAttribute('aria-label','Site information');
    const inner = element('div', 'terminal-header-inner');
    const clock = element('div', 'terminal-header-clock');
    const date = dateChip || element('span');
    date.dataset.terminalDate = '';
    const time = element('time');
    time.dataset.terminalTime = '';
    clock.append(date, element('span', 'terminal-clock-separator', '·'), time);
    const sessions = element('div', 'terminal-header-sessions');
    sessions.dataset.terminalSessions = '';
    const actions = element('div', 'terminal-utility-actions');
    actions.append(terminalUtility(), mapUtility(), link('API', '/api/'), link('Pro tools & plans', '/pro'));
    if (window.FynxEdition) {
      const label = element('label','terminal-edition');
      const select = element('select'); select.dataset.editionSelect = '';
      select.setAttribute('aria-label','News edition');
      window.FynxEdition.editions.forEach(function (edition) {const option=element('option','',edition.label+' edition');option.value=edition.id;select.append(option);});
      select.value=window.FynxEdition.get();
      // Compact face shown on phones; the real select sits on top (16px text, transparent) so iOS never zooms.
      const face=element('span','terminal-edition-face');face.setAttribute('aria-hidden','true');
      const paint=function(){const e=window.FynxEdition.editions.find(function(x){return x.id===select.value;});face.textContent=e?e.label:'Edition';};
      paint();select.addEventListener('change',paint);document.addEventListener('fynx:edition-change',function(){select.value=window.FynxEdition.get();paint();});
      label.append(face,select);actions.append(label);
    }
    inner.append(clock, sessions, actions);
    bar.append(inner);
    return { bar, actions };
  }

  /* One dropdown of the section row: a native disclosure, so it works by click, tap and keyboard. A mouse can also open it by hovering. */
  function menuButton(label,className,groups,quietLabel){
    const box=element('details',className), summary=element('summary',quietLabel?'is-quiet':'',quietLabel?'':label), menu=element('div','terminal-topic-menu');
    if(quietLabel)summary.setAttribute('aria-label',label);
    for(const [title,entries] of groups){
      const group=element('div','terminal-topic-group');group.append(element('strong','',title));
      for (const [text,href] of entries) {
        if (!window.FynxEditorial?.excludes(href)) group.append(link(text,href));
      }
      menu.append(group);
    }
    box.append(summary,menu);
    const links = [...menu.querySelectorAll('a[href]')];
    function markCurrent() {
      // A specific view takes precedence. Other filters keep the page-level selection.
      const page = location.pathname.replace(/\.html$/, '').replace(/^\/[a-z]{2}(?:-[A-Z]{2})?(?=\/)/, '');
      const active = [page + location.search + location.hash, page + location.hash, page + location.search, page]
        .find(path => links.some(a => a.getAttribute('href') === path));
      for (const a of links) {
        if (a.getAttribute('href') === active) a.setAttribute('aria-current','page');
        else a.removeAttribute('aria-current');
      }
    }
    markCurrent();
    box.addEventListener('toggle', () => { if (box.open) markCurrent(); });
    const wide=()=>window.matchMedia('(hover:hover) and (min-width:851px)').matches;
    let timer, hovered=0;
    const later=(run,ms)=>{window.clearTimeout(timer);timer=window.setTimeout(run,ms);};
    const enter=event=>{if(event.pointerType!=='mouse'||!wide())return;later(()=>{if(!box.open){hovered=Date.now();box.open=true;}},140);};
    box.addEventListener('pointerenter',enter);
    box.addEventListener('pointerleave',event=>{if(event.pointerType==='mouse'&&wide())later(()=>{if(!box.contains(document.activeElement)||document.activeElement===summary)box.open=false;},260);});
    // A click just after the hover opened the menu means "open it", not "close it again".
    summary.addEventListener('click',event=>{window.clearTimeout(timer);if(box.open&&Date.now()-hovered<600)event.preventDefault();});
    box.addEventListener('toggle',()=>{if(box.open)box.parentElement?.querySelectorAll(':scope > details[open]').forEach(other=>{if(other!==box)other.open=false;});});
    box.hoverFrom=node=>{node.addEventListener('pointerenter',enter);node.addEventListener('pointerleave',()=>{if(wide())later(()=>{if(!box.matches(':hover'))box.open=false;},260);});};
    document.addEventListener('click',event=>{if(box.open&&!box.contains(event.target))box.open=false;});
    // Escape closes the menu without leaving focus inside a hidden disclosure.
    box.addEventListener('keydown',event=>{
      if(event.defaultPrevented||event.key!=='Escape'||!box.open)return;
      event.preventDefault();event.stopPropagation();box.open=false;summary.focus();
    });
    return box;
  }

  function mountTopics(body) {
    if (!window.FynxEdition || body.querySelector('.terminal-topic-nav')) return;
    const original=body.querySelector('.dashboard-container .nav-menu, :scope > .terminal-navigation');
    if (!original) return;
    // One row for the products. Individual news desks stay in More and in the full directory.
    const nav = element('nav', 'terminal-topic-nav');
    const inner = element('div', 'terminal-topic-inner');
    nav.setAttribute('aria-label', 'Main sections');
    const path = location.pathname.replace(/\.html$/, '').replace(/^\/[a-z]{2}(?:-[A-Z]{2})?(?=\/)/, '');
    const primary = [
      ['Briefing', '/news', /^\/(?:news|billionaires)\//],
      ['Markets', '/markets/stocks', /^\/markets\/(?!(?:dividends|big-investors|ipos|market-valuation)(?:\/|$))/],
      ['Investing', '/markets/stock-ideas', /^\/(?:company|tools\/(?:fair-value|portfolio-checkup)|markets\/(?:dividends|big-investors|ipos|market-valuation))(?:\/|$)/],
      ['Research', '/tools/research-desk', /^\/(?:research|quant-analyst|edge-radar|macro-desk|event-lab|rule-guard|trade-coach|intelligence)(?:\/|$)/],
      ['Crypto', '/crypto', /^\/crypto\//],
      ['Plan & Review', '/calculator', /^\/tools\//],
      ['Calendar', '/calendar'],
      ['Journal', '/journal'],
      ['TV', '/video']
    ];
    const exact = primary.find(([,href]) => path === href);
    // Prefer the more specific section (e.g. Fair Value belongs to Investing).
    const active = exact || primary.find(([, , match]) => match?.test(path));
    for (const item of primary) {
      const [title, href] = item;
      const a = link(title, href);
      if (item === active) a.setAttribute('aria-current', exact ? 'page' : 'location');
      inner.append(a);
    }
    const more=menuButton('More','terminal-topic-more',[
      ['Your workspace', [['All Products','/products'], ['FYNX Trade · Free simulator','https://www.fynxfunded.com/trade/demo'], ['Compare offers','/compare'], ['My briefing','/briefings'], ['Advisor guides','/advisor'], ['Plan risk','/tools/position-size'], ['Saved tools','/explore'], ['Dashboard', '/home'], ['Company Intelligence', '/company'], ['Your News', '/news/your-news'], ['My watchlist', '/markets/watchlist'], ['Economic calendar', '/calendar'], ['Trading journal', '/journal'], ['Calculators', '/calculator'], ['Learn', '/learn'], ['Stock course', '/learn/paths#stock-practice'], ['Explore', '/explore'], ['Profile', '/profile']]],
      ['News', [...window.FynxEdition.sections.map(s => [s.label, s.href]), ['Artificial Intelligence', '/news/artificial-intelligence'], ['Crypto', '/news/crypto-news'], ['Climate & Green', '/news/climate'], ['Local News', '/news/local-news'], ['Country News', '/news/country-news']]],
      ['Work & Life', [['Personal Finance', '/news/personal-finance'], ['Compare insurance', '/personal-finance/insurance#compare'], ['Where to retire', '/personal-finance/retirement-accounts#locations'], ['Property listings', '/news/residential#listings'], ['Wealth', '/news/wealth-management'], ['Billionaires', '/billionaires/'], ['Future of Work', '/news/future-of-work'], ['Business Review', '/business-review'], ['Weekend', '/news/weekend'], ['Lifestyle', '/news/lifestyle'], ['Sports', '/news/sports'], ['Cities', '/news/cities'], ['Equality', '/news/equality'], ['Law & Courts', '/news/law'], ['Leadership', '/news/leadership']]],
      ['Watch & listen', [['FYNX TV', '/video#tv'], ['Live TV', '/video#live'], ['Video', '/video'], ['Audio & podcasts', '/audio'], ['Documentaries', '/video#documentaries'], ['Events and Q&A', '/events'], ['Watch & listen', '/news#watch-listen'], ['Official sources', '/news#official-sources'], ['Newswires', '/news/press-releases#newswires']]],
      ['Explore', [['FYNX Originals', '/originals'], ['Newsletters', '/news/newsletters'], ['Explainers', '/explainers'], ['Graphics', '/graphics'], ['Chart of the Week', '/chart-of-the-week'], ['Investigations', '/news/investigations'], ['Opinion', '/opinion'], ['Puzzles & Games', '/news/puzzles'], ['Weekly Edition', '/news/weekly-edition'], ['FYNX Wiki', '/wiki'], ['Finance Map', '/finance-map'], ['Crypto Desk', '/crypto'], ['Lists & Rankings', '/lists'], ['All topics A to Z', '/topics']]],
      ['Research', [['Market intelligence', '/research/market-intelligence'], ['Portfolio notebook', '/research/notebook'], ['Global risk', '/research/global-risk'], ['Intelligence', '/intelligence/'], ['Research desk', '/tools/research-desk'], ['Quant Analyst', '/quant-analyst'], ['Edge Radar', '/edge-radar/'], ['Macro Desk', '/macro-desk'], ['Event Lab', '/event-lab'], ['Rule Guard', '/rule-guard'], ['Trade Coach', '/trade-coach'], ['Market studies', '/research/studies'], ['Market research', '/research'], ['Market data', '/markets/stocks'], ['Stock Ideas', '/markets/stock-ideas']]],
      ['Help & company', [['Help Center', '/help'], ['Submit a tip', '/submit-a-tip'], ['What’s new', '/updates'], ['About FYNX', '/about'], ['Press', '/press'], ['Careers', '/careers'], ['Advertise & partner', '/partnerships'], ['Contact', '/contact']]]
    ]), menu=more.querySelector('.terminal-topic-menu');
    // Markets has its own menu: news on one side, prices on the other. The link itself still opens the section.
    const marketsLink=inner.querySelector('a[href="/markets/stocks"]');
    if(marketsLink){
      const markets=menuButton('Markets menu','terminal-topic-markets',[
        ['News', [['Markets', '/news/markets'], ['Deals', '/news/deals'], ['Fixed Income', '/news/fixed-income'], ['ETFs', '/news/etfs'], ['FX', '/news/forex'], ['Crypto', '/news/crypto-news'], ['Private Markets', '/news/private-equity'], ['Economic Calendar', '/calendar'], ['Earnings Calendar', '/earnings'], ['Options expirations', '/markets/options-calendar']]],
        ['Data', [['Stocks', '/markets/stocks'], ['World indexes', '/markets/indexes'], ['Futures', '/markets/futures'], ['Rates & Bonds', '/markets/rates-bonds'], ['Currencies', '/markets/exchange-rates'], ['Commodities', '/markets/commodities'], ['Sectors', '/markets/sectors'], ['Energy', '/markets/energy'], ['ETFs', '/markets/etfs'], ['Fund screener', '/markets/funds']]],
        ['Investing', [['Company Intelligence', '/company'], ['Market intelligence', '/research/market-intelligence'], ['Stock Ideas', '/markets/stock-ideas'], ['Stock lists', '/markets/stock-lists'], ['Fair Value', '/tools/fair-value'], ['Dividends', '/markets/dividends'], ['Big Investors', '/markets/big-investors'], ['IPO Watch', '/markets/ipos'], ['Market Valuation', '/markets/market-valuation'], ['Portfolio Checkup', '/tools/portfolio-checkup'], ['Screener', '/screener']]],
        ['Signals', [['Technical ratings', '/markets/technical-ratings'], ['Support and resistance', '/markets/technical-levels'], ['Options activity', '/markets/options-activity'], ['Breakouts', '/markets/stock-lists?list=breakouts'], ['Seasonality', '/markets/seasonality'], ['Chart replay', '/markets/chart-replay'], ['Market ratios', '/markets/ratios'], ['Currency strength', '/markets/currency-strength'], ['Crypto sectors', '/markets/crypto-sectors'], ['Crypto what if', '/markets/crypto-what-if']]]
      ],true);
      marketsLink.after(markets);markets.hoverFrom(marketsLink);
      const prices=element('div','terminal-topic-group terminal-topic-prices');prices.append(element('strong','','Top markets'));markets.querySelector('.terminal-topic-menu').append(prices);
      let loadingPrices=false, snapshot=null, checkedAt=0;
      const note=element('small','','Checking market sources…');
      prices.append(note);
      function showPrices() {
        if (!snapshot) return;
        const wanted=[['^GSPC','/markets/indexes'],['^IXIC','/markets/indexes'],['^TNX','/markets/rates-bonds'],['CL=F','/markets/energy'],['GC=F','/markets/commodities'],['EURUSD=X','/markets/exchange-rates'],['BTC-USD','/markets/crypto']];
        const oldRows = new Map(Array.from(prices.querySelectorAll('a'), a => [a.dataset.symbol, a]));
        const generated=Date.parse(snapshot.generatedAt), now=Date.now(), landing=body.dataset.fynxLayout==='landing';
        let count=0, older=0, tickerCount=0, newest=0;
        for (const [symbol,href] of wanted) {
          const original=snapshot.items.find(x=>x?.symbol===symbol);
          if (!original || !original.label) continue;
          const q=window.FynxQuoteDisplay?.observation(original) || original;
          const observed=Date.parse(q.asOf);
          const provider=q.canonical ? q.source : 'Yahoo Finance';
          const quote=q.canonical?q:{...q,delayed:true,...(landing?{source:provider}:{})};
          if (landing && !window.FynxQuoteDisplay?.landingState?.(original,quote,q.canonical?null:snapshot).current) continue;
          if (!Number.isFinite(q.price) || !Number.isFinite(observed) ||
              observed > (q.canonical ? now : Math.min(now,generated)) + 300000) continue;
          newest=Math.max(newest, observed);
          // A yield moves in basis points, not percentage change in a percentage.
          const yields=symbol==='^TNX', closes=Array.isArray(q.spark)?q.spark:[];
          const move=yields?(closes.length>1 && closes.slice(-2).every(Number.isFinite)?(closes.at(-1)-closes.at(-2))*100:null):q.changePercent;
          const row=oldRows.get(symbol) || link('',href), up=move>0, down=move<0, digits=/=X$/.test(symbol)?4:2;
          const change=Number.isFinite(move)?(up?'▲ ':down?'▼ ':'')+Math.abs(move).toFixed(yields?1:2)+(yields?' bp':'%'):'—';
          const info=window.FynxQuoteDisplay?.session?.(quote,{},!q.canonical && snapshot.stale);
          const stale=info?.stale ?? (q.stale || (!q.canonical && snapshot.stale) || now-observed>45*60000);
          const status=stale?'Older':info?info.label:q.canonical && !q.delayed?'Indicative':'Delayed';
          const date=new Date(observed).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
          const value=q.price.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits})+(yields?'%':'');
          count++;
          if (stale) older++;
          if (q.canonical) tickerCount++;
          row.dataset.symbol=symbol;
          row.title=[q.label,value,change,status,date,provider,q.canonical ? q.basis : 'Previous close'].filter(Boolean).join(' · ');
          row.setAttribute('aria-label',row.title);
          row.replaceChildren(element('span','',q.label+(stale?' *':'')),element('b','',value),element('i',up?'is-up':down?'is-down':'',change));
          if (!row.parentNode) prices.insertBefore(row,note);
          oldRows.delete(symbol);
        }
        for (const row of oldRows.values()) row.remove();
        const stamp=new Date(landing?newest:generated).toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
        if (landing) {
          note.textContent=count?'Quotes may be delayed · Latest '+stamp:'No recent quotes';
          return;
        }
        note.textContent=count?'Delayed snapshot · '+stamp+(tickerCount?' · Ticker updates included':'')+(older?' · * Older quotes':''):'Quotes unavailable';
      }
      // Opening the menu never adds a request to first paint. Refresh an old
      // snapshot on the next open and preserve focused links on ticker updates.
      markets.addEventListener('toggle',async function(){
        if(!markets.open){ document.removeEventListener('fynx:terminal-quotes',showPrices); return; }
        document.addEventListener('fynx:terminal-quotes',showPrices);
        showPrices();
        if(loadingPrices || Date.now()-checkedAt<900000)return;
        loadingPrices=true;
        try {
          const r=await fetch('https://raw.githubusercontent.com/elhamamini1/FYNX-web/terminal-data/pulse.json',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(12000)});
          const data=r.ok?await r.json():null;
          if (!Array.isArray(data?.items) || !Number.isFinite(Date.parse(data.generatedAt)) || Date.parse(data.generatedAt)>Date.now()+300000) throw Error('Market timestamp unavailable');
          snapshot=data;checkedAt=Date.now();showPrices();
        } catch {
          if (snapshot) { snapshot.stale=true; showPrices(); }
          note.textContent=snapshot?'Update failed. '+note.textContent:'Quotes unavailable';
        } finally { loadingPrices=false; }
      });
    }
    inner.append(more);
    nav.append(inner);
    original.before(nav);
    // Keep the original links as a no-script fallback and for the iPhone menu.
    // A page with custom controls or destinations keeps its own row, too.
    const routes = new Set(Array.from(inner.querySelectorAll('a'), a => a.href));
    if (!original.querySelector('button, input, select') &&
        Array.from(original.querySelectorAll('a')).every(a => routes.has(a.href))) {
      original.classList.add('terminal-nav-covered');
    }
    function positionMenu() {
      if (!more.open || !window.matchMedia('(max-width:600px)').matches) { menu.style.top=''; return; }
      const bottom = more.querySelector('summary').getBoundingClientRect().bottom;
      menu.style.top = Math.round(bottom) + 'px';
      menu.style.setProperty('--topic-menu-room', Math.max(44, window.innerHeight - bottom - 12) + 'px');
    }
    more.addEventListener('toggle', positionMenu);
    window.addEventListener('resize', positionMenu, {passive:true});
    window.addEventListener('scroll',function(){if(more.open&&window.matchMedia('(max-width:600px)').matches)more.open=false;},{passive:true});
  }

  // Only warm public navigation documents after intent. Browsers keep normal link
  // handling, history, form submissions and account pages under their own control.
  function warmNavigation() {
    const connection = navigator.connection;
    if (window.matchMedia?.('(prefers-reduced-data: reduce)').matches || connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType || '')) return;
    const destinations = new Set(['/home', '/news', '/video', '/opinion', '/business-review', '/learn', '/calendar', '/calculator', '/explore', '/intelligence/', '/tools/research-desk', '/markets/stocks', '/markets/stock-ideas', '/crypto',
      ...(window.FynxEdition?.sections || []).map(section => section.href)]);
    const warmed = new Set();
    let timer, candidate;
    const cancel = () => { clearTimeout(timer); candidate = null; };
    function intent(event) {
      const a = event.target.closest?.('.terminal-topic-nav a, .terminal-navigation a, .nav-menu a');
      if (!a || a === candidate) return;
      cancel();
      if (warmed.size >= 3 || a.origin !== location.origin || a.search || a.hash || a.pathname === location.pathname || !destinations.has(a.pathname) || warmed.has(a.href)) return;
      candidate = a;
      timer = setTimeout(() => {
        if (document.hidden) return;
        const hint = document.createElement('link');
        hint.rel = 'prefetch'; hint.href = a.href; hint.as = 'document';
        document.head.append(hint); warmed.add(a.href); candidate = null;
      }, event.type === 'pointerdown' ? 0 : 90);
    }
    document.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') intent(e); }, {passive:true});
    document.addEventListener('pointerout', e => { if (candidate && !candidate.contains(e.relatedTarget)) cancel(); }, {passive:true});
    document.addEventListener('pointerdown', e => { if (e.isPrimary && e.button === 0) intent(e); }, {passive:true});
    document.addEventListener('focusin', intent);
    document.addEventListener('focusout', () => { if (candidate) cancel(); });
  }

  warmNavigation();

  function updateClock() {
    if (document.hidden) return;
    const now = new Date();
    const date = document.querySelector('[data-terminal-date]');
    const time = document.querySelector('[data-terminal-time]');
    if (date) date.textContent = now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    if (time) {
      time.dateTime = now.toISOString();
      time.textContent = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    }
  }

  function startClock() {
    updateClock();
    if (!clockInterval) clockInterval = window.setInterval(updateClock, 30000);
  }

  
  function standardizeHeaderOrder(right) {
    if (!right) return;
    // Desired authenticated order: Your News, Notification bell, Quick Add, Avatar, Profile
    const yourNews = right.querySelector('.terminal-your-news, a[href*="/news/your-news"]');
    const bell = right.querySelector('.icon-btn[title="Notifications"], .terminal-account-bell, button[aria-label="Notifications"]');
    const quick = right.querySelector('.terminal-quick-add, a[href*="quick-add"]');
    const avatar = right.querySelector('#avatarInitials, .user-avatar, .fx-acct');
    const profile = right.querySelector('.terminal-account-profile, a[href*="/profile"], a[href*="/auth/login"]');
    const nodes = [yourNews, bell, quick, avatar, profile].filter(Boolean);
    // Move them to the end in the required order (preserves other chips/links that precede them)
    nodes.forEach(function (node) { if (node.parentElement === right) right.appendChild(node); });
  }

  function enhanceWorkspace(body, topBar) {
    const logo = body.querySelector('.nav-logo');
    const left = topBar.querySelector('.top-bar-left') || element('div', 'top-bar-left');
    const right = topBar.querySelector('.top-bar-right');
    if (!logo || !right) return false;

    // The translated title can change before the asynchronous bell module loads.
    if (phone) right.querySelector('a[href="/notifications"]')?.classList.add('terminal-account-bell');
    const utility = utilityBar(topBar.querySelector('#dateChip'));
    body.querySelector('.dashboard-container').before(utility.bar);
    const api = right.querySelector('a[href="/api/"]');
    if (api) utility.actions.querySelector('a[href="/api/"]').replaceWith(api);
    const accountLinks = topBar.querySelector('#publicAccountLinks');
    if (accountLinks) {
      const pro = accountLinks.querySelector('a[href="/pro"]');
      if (pro) utility.actions.querySelector('a[href="/pro"]').replaceWith(pro);
      right.append(accountLinks);
    }

    const title = topBar.querySelector('.page-title');
    if (title && !left.contains(title)) left.append(title);
    left.append(searchForm());
    if (!left.isConnected) topBar.prepend(left);
    const brand = link('', '/', 'terminal-brand');
    brand.setAttribute('aria-label', 'FYNX home');
    const existingWordmark = logo.querySelector('h1');
    if (existingWordmark) brand.append(existingWordmark);
    else brand.append(element('strong', '', 'FYNX'));
    brandMark(brand);
    logo.append(brand);
    topBar.prepend(logo);
    right.prepend(yourNews());
    right.insertBefore(quickAdd(), right.querySelector(':scope > #avatarInitials') || accountLinks || null);
    topBar.classList.add('terminal-masthead');
    body.querySelectorAll('.nav-item.active').forEach(function (item) { item.setAttribute('aria-current', 'page'); });
    standardizeHeaderOrder(right);
    return true;
  }

  /* Same account controls as the workspace pages (bell, photo menu, Profile) for pages
     whose original header has none, so the masthead looks and works the same everywhere. */
  function accountActions() {
    if (document.getElementById('avatarInitials')) return null;
    const box = element('div', 'terminal-account');
    const bell = link('', '/notifications', 'icon-btn terminal-account-bell');
    bell.title = 'Notifications';
    bell.setAttribute('aria-label', 'Notifications');
    bell.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>';
    // Profile and notifications settings page: direct navigation to management UI.
    if (location.pathname === '/profile' || location.pathname === '/notifications') {
      bell.addEventListener('click', function () { location.href = '/notifications'; });
    }
    const avatar = element('div', 'user-avatar');
    avatar.id = 'avatarInitials';
    const account = link('Sign in', '/auth/login?returnTo=' + encodeURIComponent(location.pathname + location.search), 'terminal-account-profile');
    const paint = function () {
      const signedIn = !!(window.FynxIdentity && window.FynxIdentity.uid);
      account.textContent = signedIn ? 'Profile' : 'Sign in';
      account.href = signedIn ? '/profile' : '/auth/login?returnTo=' + encodeURIComponent(location.pathname + location.search);
    };
    paint();
    window.addEventListener('fynx:identity', paint);
    // Same order as the workspace pages' header: Profile, then the bell, then the photo.
    box.append(account, bell, avatar);
    import('/assets/js/account-identity.js?v=20261206-clean-urls-1').catch(function () {});
    if (!document.querySelector('script[data-fx-account-menu]')) {
      const menu = document.createElement('script');
      menu.src = '/assets/js/account-menu.js?v=20261224-black-1';
      menu.defer = true;
      menu.dataset.fxAccountMenu = '1';
      document.head.append(menu);
    }
    return box;
  }

  function enhancePublic(body, header) {
    const container = header.querySelector('.nav-container') || header;
    const utility = utilityBar();
    if (header.id === 'header') header.prepend(utility.bar);
    else header.before(utility.bar);
    const brand = container.querySelector('.logo, .discovery-brand, .brand');
    if (!brand) return false;
    header.classList.add('terminal-masthead');
    container.classList.add('terminal-public-masthead');
    brand.classList.add('terminal-brand');
    brandMark(brand);
    if (brand.classList.contains('discovery-brand') || brand.classList.contains('brand')) {
      Array.from(brand.childNodes).filter(function (node) { return node.nodeType === 3 && node.textContent.trim(); }).forEach(function (node) {
        node.replaceWith(element('strong', '', node.textContent.replace('↗︎', '').trim()));
      });
      const subtitle = brand.querySelector('span');
      if (subtitle) subtitle.classList.add('terminal-brand-subtitle');
    }
    // The plans page names itself like every public page: "FYNX Pro".
    const word = brand.querySelector('strong');
    if (word && word.textContent.trim() === 'FYNX' && /\/pro(?:\.html)?\/?$/.test(location.pathname)) {
      const name = document.createElement('span');
      name.textContent = ' Pro';
      name.style.cssText = 'all:unset!important;font-weight:500!important;white-space:pre!important';
      word.append(name);
      brand.setAttribute('aria-label', 'FYNX Pro, go to the homepage');
    }
    if (brand.classList.contains('logo')) {
      brand.setAttribute('role', 'link');
      brand.setAttribute('tabindex', '0');
      brand.setAttribute('aria-label', 'FYNX home');
      brand.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') brand.click();
      });
    }
    if(body.classList.contains('edge-page')){const wordmark=brand.querySelector('strong');if(wordmark&&!wordmark.textContent.endsWith(' '))wordmark.append(document.createTextNode(' '));}
    brand.after(searchForm());

    // The landing page's original category dropdowns remain available in the
    // utility row. Their original IDs and click handlers are preserved.
    if (header.id === 'header') {
      const categories = container.querySelector(':scope > nav');
      if (categories) {
        categories.classList.add('terminal-category-links');
        utility.actions.prepend(categories);
        const term = utility.actions.querySelector('.terminal-utility-terminal'); if (term) utility.actions.prepend(term);
        // The utility row already provides API; keep one visible destination.
        categories.querySelectorAll('a[href="/api/"], a[href="api/"], a[href="../../api/"]').forEach(action => { const item = action.closest('li'); if (item) item.remove(); else action.remove(); });
      }
      const quickActions = container.querySelector('.fynx-top-actions');
      if (quickActions) {
        quickActions.querySelectorAll('a.fynx-network-btn').forEach(function (action) {
          const path = new URL(action.href, location.href).pathname;
          if (path === '/home' || path === '/pro') {
            action.classList.add('terminal-utility-native-link');
            utility.actions.append(action);
          }
        });
        quickActions.prepend(yourNews(), quickAdd());
        // The entrance page normally has no notification bell or account shortcuts.
        if (phone) {
          const account = accountActions();
          if (account) quickActions.append(account);
        }
      }
      const refreshMenuPosition = function () {
        document.documentElement.style.setProperty('--header-h', header.getBoundingClientRect().height + 'px');
      };
      refreshMenuPosition();
      if (typeof ResizeObserver === 'function') new ResizeObserver(refreshMenuPosition).observe(header);
    } else {
      const actions = container.querySelector(':scope > nav');
      if (actions) {
        actions.prepend(yourNews(), quickAdd());
        const account = accountActions();
        if (account) actions.append(account);
      }
    }
    standardizeHeaderOrder(container.querySelector(':scope > nav') || container);
    return true;
  }

  function enhance() {
    const body = document.body;
    if (!body || !body.hasAttribute('data-fynx-terminal') || body.classList.contains('terminal-masthead-ready')) return;
    const workspaceHeader = body.querySelector('.dashboard-container .top-bar');
    const publicHeader = body.querySelector('#header, .discovery-header, .pro-nav');
    const ready = workspaceHeader ? enhanceWorkspace(body, workspaceHeader) : publicHeader ? enhancePublic(body, publicHeader) : false;
    // Nothing to replace: show the page's own header now.
    if (!ready) { document.documentElement?.classList?.remove('masthead-boot'); return; }
    body.classList.add('terminal-masthead-ready');
    const workspaceNav = body.querySelector('.dashboard-container .nav-menu, :scope > .terminal-navigation');
    if (workspaceNav && !workspaceNav.querySelector('a[href="/quant-analyst"]')) {
      const research = workspaceNav.querySelector('a[href="/tools/research-desk"]');
      if (research) { const quant = link('Quant Analyst', '/quant-analyst', research.className.replace(/active/g, '').trim()); if (/^\/quant-analyst(?:\.html)?\/?$/.test(location.pathname)) quant.setAttribute('aria-current','page'); research.after(quant); }
    }
    if (workspaceNav && !workspaceNav.querySelector('a[href="/edge-radar/"]')) {
      const quant=workspaceNav.querySelector('a[href="/quant-analyst"]');
      if(quant){const edge=link('Edge Radar','/edge-radar/',quant.className.replace(/active/g,'').trim());if(location.pathname.startsWith('/edge-radar'))edge.setAttribute('aria-current','page');quant.after(edge);}
    }
    if (workspaceNav && !workspaceNav.querySelector('a[href="/macro-desk"]')) {
      const edge=workspaceNav.querySelector('a[href="/edge-radar/"]');
      if(edge){const macro=link('Macro Desk','/macro-desk',edge.className.replace(/active/g,'').trim());if(/^\/macro-desk(?:\.html)?\/?$/.test(location.pathname))macro.setAttribute('aria-current','page');edge.after(macro);}
    }
    // Trader tools follow Macro Desk in every section row, including pages whose static row is older.
    if (workspaceNav) {
      let before = workspaceNav.querySelector('a[href="/macro-desk"]');
      for (const [label, href] of [['Event Lab', '/event-lab'], ['Rule Guard', '/rule-guard'], ['Trade Coach', '/trade-coach']]) {
        let item = workspaceNav.querySelector('a[href="' + href + '"]');
        if (!item && before) {
          item = link(label, href, before.className.replace(/active/g, '').trim()); item.append(element('span', 'quant-new-badge', 'NEW')); before.after(item);
          if (location.pathname.replace(/\.html$|\/$/g, '') === href) item.setAttribute('aria-current', 'page');
        }
        before = item || before;
      }
    }
    mountTopics(body);
    mountTicker(body);
    if((body.classList.contains('edge-page')||/^\/(event-lab|rule-guard|trade-coach)(?:\.html)?\/?$/.test(location.pathname))&&window.matchMedia('(max-width:639px)').matches){const current=workspaceNav?.querySelector('[aria-current="page"]');if(current)workspaceNav.scrollLeft=current.offsetLeft-workspaceNav.offsetLeft-workspaceNav.clientWidth/2+current.clientWidth/2;}
    startClock();
    document.addEventListener('visibilitychange', updateClock);
    window.addEventListener('pagehide', function () { window.clearInterval(clockInterval); clockInterval = null; cancelQuickAdd(); });
    window.addEventListener('pageshow', startClock);
    if (location.hash === '#quick-add') beginQuickAdd();
    window.addEventListener('hashchange', function () {
      if (location.hash === '#quick-add') beginQuickAdd();
      else cancelQuickAdd();
    });
    
    // Mount shared notification dropdown only on regular pages.
    // Profile and notifications keep direct navigation (button click handler above).
    // mountNotificationBell itself guards against duplicate mounting via dataset.
    const isSettingsPage = location.pathname === '/profile' || location.pathname === '/notifications';
    if (!isSettingsPage && !document.body.dataset.fynxBellMounted) {
      document.body.dataset.fynxBellMounted = '1';
      import('/assets/js/account-ui.js?v=20261212-phone-1').then(function (m) {
        if (m.mountNotificationBell) m.mountNotificationBell();
      }).catch(function (err) {
        console.warn('[FYNX] notification dropdown unavailable', err && err.message);
      });
    }
    // Auto news ingestion (uses existing ingestNewsNotifications).
    if (!document.querySelector('script[data-fynx-auto-news]')) {
      const s = document.createElement('script');
      s.src = '/assets/js/auto-news-ingest.js?v=20261228-security-1';
      s.defer = true;
      s.dataset.fynxAutoNews = '1';
      document.head.append(s);
    }

    document.dispatchEvent(new CustomEvent('fynx:terminal-header', { bubbles: true }));
    if (publicSite) import('/assets/js/public-menu.js?v=20270101-pages-1').then(menu => menu.mount()).catch(() => {})
      .finally(() => { publicMounted = true; revealMasthead(); });
    phone?.then(navigation => navigation?.mount({ element, link, brandMark, workspaceNav }))
      .finally(()=>document.documentElement.classList.remove('phone-boot'));
  }

  // Deferred scripts execute while readyState is "interactive", before
  // DOMContentLoaded. fynx-nav renders on that event, so both "loading" and
  // "interactive" must wait for it before enhancing the rendered shell.
  function scheduleEnhancement() { queueMicrotask(enhance); }
  if (document.readyState !== 'complete') {
    document.addEventListener('DOMContentLoaded', scheduleEnhancement, { once: true });
    // Also cover a late-injected script after DOMContentLoaded but before load.
    window.addEventListener('load', scheduleEnhancement, { once: true });
  } else scheduleEnhancement();
})();
