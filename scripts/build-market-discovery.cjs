'use strict';
// Generate the public market pages with the existing FYNX shell, route and search registries.
const fs = require('node:fs'), path = require('node:path');
const {render} = require('./build-desk-pages.cjs');
const root = path.resolve(__dirname, '..');
const pages = [
  ['trending','Trending','Trending stocks','Rank US-listed stocks by trading activity, volume or price movement. Follow a ticker for the next session and open the reports behind the move.',
    'Trading activity','Estimated turnover is the quoted price times reported volume. It approximates the value traded. The activity lists do not measure how often other readers look up a stock. Your views and watchlist stay in this browser.'],
  ['rankings','Rankings','Company rankings','Rank US-listed companies by market value, earnings, sales or profitability. Compare sectors and countries, then open the individual filings.',
    'How companies are counted','Companies with the same SEC identifier appear once, using the listing with the highest reported market value. Unmatched listings remain separate. Country is the classification supplied by Nasdaq. Only US listings are included.'],
  ['breadth','Breadth','Market breadth','See which stocks are gaining ground, moving above their 50-day and 200-day averages or setting new closing highs. Explore each sector and its members.',
    'Which prices count','The latest dated session is compared with the prior session. Averages include the latest observation and require every close in the window. Highs and lows use the last 20 sessions. Equal prices count as flat. The map shows the largest covered companies by Nasdaq market value.'],
  ['compare','Compare','Compare investments','Compare the price performance of stocks, ETFs, indexes, currencies and commodities over shared dates, alongside size, earnings and market ratios.',
    'Reading the comparison','Each line starts at zero on the first common date. Price returns exclude dividends, costs and currency conversion. Only dates with a price for every plotted series are used. A fund or stock with no price history can still be compared in the table.'],
  ['watchlist','Watchlist','My market watchlist','Track stocks and funds, set price levels and check how each holding contributes to the value and gain of your portfolio.',
    'Private to this browser','Stars, targets and positions are stored on this device. Targets are checked against the displayed snapshot while this page is open. No notifications are sent. Gains exclude dividends, fees, taxes and realized trades.'],
  ['economic-data','Economic data','Economic data explorer','Track inflation, jobs, credit and growth. Compare economic history, monitor liquidity and recession indicators, and save your own dashboard.',
    'Working with economic data','Dates identify observation periods. Monthly and quarterly figures use the first day of the period. Different frequencies use the last observation in each shared month or quarter. Indexing starts at 100. Agencies may revise past readings.'],
  ['filings','SEC filings','SEC filings search','Search recent EDGAR filings by company, ticker, form or SEC identifier. Read an issuer’s filing history and open the original documents.',
    'What the index covers','EDGAR publishes the daily index after the filing day. A filing can appear under multiple entities. Search matches filing metadata, not document text. A company search opens up to 400 recent records, including filings outside the five daily indexes.']
];
// Short answers for people who arrive from a search. General knowledge only: no live figures, so nothing goes stale.
const guides = {
  "trending": [
    [
      "What makes a stock trend?",
      "Usually news: earnings, a forecast, a deal or a change in analyst view. Compare today’s volume with what is normal for that stock. A big move on heavy trading tells you more than the same move on a few shares."
    ],
    [
      "Is a top gainer worth buying?",
      "The list shows what already happened. Small companies appear often because a few trades can move them far. Find the reason in a filing or news report, and check the gap between the buy and sell price first."
    ]
  ],
  "rankings": [
    [
      "What is market cap?",
      "The share price times the number of shares. A $50 stock with 2 billion shares is worth $100 billion. A high share price does not mean a large company."
    ],
    [
      "Why does the order change with each measure?",
      "Market value is what investors pay for a company today. Sales and earnings are what it reported. A company can rank high on one and low on another, so compare more than one before drawing a conclusion."
    ]
  ],
  "breadth": [
    [
      "What does breadth tell you?",
      "An index can rise because a few very large companies rise. Breadth counts how many stocks take part. If the index is up while most stocks are down, the gain is narrow."
    ],
    [
      "What does the 200-day average show?",
      "It is the average closing price over about ten months. The share of stocks above their own average gives a rough picture of the long trend. It reacts late and is not a signal on its own."
    ]
  ],
  "compare": [
    [
      "Why does every line start at zero?",
      "Percent makes different prices comparable. A $10 rise is 10% on a $100 stock and 1% on a $1,000 stock."
    ],
    [
      "Why can the winner change?",
      "The start date decides a lot. A stock bought at a low looks better than the same stock bought at a high. Try more than one period. Dividends are left out here, so high payers look weaker than they were for their owners."
    ]
  ],
  "watchlist": [
    [
      "What belongs on a watchlist?",
      "Stocks and funds you follow for a reason. Write down the price you care about and what would change your mind. A short list is easier to keep up with than a long one."
    ],
    [
      "How is the gain worked out?",
      "Gain = (price now − average cost) × quantity. Ten shares bought at $40 and now at $46 show a gain of $60, before dividends, fees and tax."
    ]
  ],
  "economic-data": [
    [
      "How is yearly inflation worked out?",
      "Divide this month’s price index by the index a year earlier, then subtract one. If it went from 300 to 309, inflation is 3%."
    ],
    [
      "Why did an old number change?",
      "Agencies publish early estimates and correct them as more reports arrive. US job figures are revised in the two months after release, and again once a year."
    ]
  ],
  "filings": [
    [
      "Which filing do you need?",
      "10-K is the yearly report and 10-Q the quarterly one. 8-K reports an important event, usually within four business days. S-1 is filed before selling shares to the public. Form 4 shows trades by company insiders."
    ],
    [
      "Where should you start in a 10-K?",
      "Read the business description and risk factors, then management’s discussion of results. Check cash flow beside profit, and read the notes for debt and unusual items."
    ]
  ]
};
function build() {
  const read = f=>fs.readFileSync(path.join(root,f),'utf8'), write=(f,s)=>fs.writeFileSync(path.join(root,f),s);
  const registry = ['assets/resource-index.json','scripts/site-page-metadata.json','scripts/design-inventory.json','assets/config/url-routes.json'];
  const [index,meta,design,routes]=registry.map(f=>JSON.parse(read(f)));
  let sitemap=read('sitemap.xml');
  for(const [key,label,h1,description,method,note] of pages) {
    const url='/markets/'+key, file=url.slice(1)+'.html', name=h1 + ' – ' + ({trending:'Most active, gainers and losers',rankings:'Market cap and financial results',breadth:'Moving averages and sector heat map',compare:'Stocks, funds and benchmarks',watchlist:'Stocks, ETFs and positions','economic-data':'Growth, liquidity and recession indicators',filings:'EDGAR reports and disclosures'})[key];
    const p={file,name,description,h1,category:'Tools',scripts:['screener-core','discovery-core','discovery',key==='economic-data'?'series':key==='filings'?'filings':'equities'],sources:[]};
    const template=render(read('tools/research-score.html'),p).replace('<body ', '<body data-no-assistant ')
      .replace(/<script src="\/assets\/js\/live-pulse\.js[^>]*><\/script>/,'');
    const nav=pages.map(([slug,text])=>'<a href="/markets/'+slug+'"'+(key===slug?' aria-current="page"':'')+'>'+text+'</a>').join('');
    const main=`<main id="main" class="research-main md" data-market-page="${key}">
  <nav class="md-nav" aria-label="Market tools">${nav}</nav>
  <div class="md-title"><div><h1>${h1}</h1><p>${description}</p></div>
  <div class="md-commands"><button id="md-share" type="button">Copy link</button><button id="md-refresh" data-no-auto-refresh type="button">Refresh ↻</button></div></div>
  <div id="md-notice" role="status"></div>
  <div id="desk-tool" tabindex="-1"><p role="status">Loading market data…</p></div>
  <noscript>Enable JavaScript to search the latest data. <a href="/data-sources">View FYNX sources</a></noscript>
  <section class="md-notes"><div><h2>${method}</h2><p>${note}</p></div><div><h2>Further research</h2>
    <nav aria-label="Further research"><a href="/screener">Stock and ETF screener</a><a href="/earnings">Earnings calendar</a><a href="/insiders">Insider trades</a><a href="/markets/overnight">Overnight desk</a><a href="/macro-desk">Macro Desk</a><a href="/data-sources">Data sources</a><a href="/risk-disclosure">Risk disclosure</a></nav>
  </div></section>
  <section class="md-notes" aria-label="How to read this page">${guides[key].map(([q,a])=>'<div><h2>'+q+'</h2><p>'+a+'</p></div>').join('')}</section>
</main>`;
    let html=template.replace(/<main[\s\S]*<\/main>/,()=>main)
      .replace(/<link rel="stylesheet" href="\/assets\/css\/desk-pages.css[^>]*>/,'<link rel="stylesheet" href="/assets/css/market-discovery.css?v=20261224-1">')
      .replace(/(\/assets\/js\/desk\/[^"?]+\.js)\?v=[^"]+/g,'$1?v=20261224-1');
    if(key==='economic-data'){
      html=html.replace('</head>',`<link rel="stylesheet" href="/assets/css/fynx-calendar.css?v=20261213-research-1">
<link rel="stylesheet" href="/assets/css/economics.css?v=20261228-economics-1">
</head>`).replace('<script src="/assets/js/desk/series.js?v=20261224-1"',`<script src="/assets/js/fynx-calendar.js?v=20261213-research-1" defer></script>
<script src="/assets/js/desk/geo.js?v=20261224-1" defer></script>
<script src="/assets/js/desk/economics.js?v=20261228-economics-1" defer></script>
<script src="/assets/js/desk/series.js?v=20261228-economics-1"`);
    }
    write(file,html);
    const entry={url,title:name,description,category:'Tools',topic:'',keywords:[h1,method,'market tools',label,key==='economic-data'?'FRED BLS CPI UNRATE SOFR treasury yields M2 GDP PCE liquidity recession Sahm credit revisions':'',key==='filings'?'SEC 8-K 10-K 10-Q S-1 IPO EDGAR':''].join(' ').trim()};
    const i=index.findIndex(x=>x.url===url);
    if (i<0) index.splice(index.findLastIndex(x=>x.category==='Tools')+1,0,entry); else index[i]=entry;
    meta[file]={name,description,image:'research'};
    if(!design.some(x=>x.page===file)) design.push({page:file,layout:'standalone',section:'TOOLS'});
    routes['/'+file]=url;
    const loc='<loc>https://www.fynxfinanceworld.com'+url+'</loc>';
    if(!sitemap.includes(loc)) sitemap=sitemap.replace('</urlset>','  <url>'+loc+'</url>\n</urlset>');
  }
  registry.forEach((f,i)=>write(f,JSON.stringify([index,meta,design,routes][i],null,2)+'\n'));
  write('sitemap.xml',sitemap);
}
if(require.main===module) build();
module.exports={pages,guides,build};
