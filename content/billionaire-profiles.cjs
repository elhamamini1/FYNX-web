'use strict';
// FYNX editorial notes. Keep market values, ranks and changes in the dated feed.
// The exact source name guards against attaching a biography to a reassigned ID.
const profiles = {};
function brief(slug,name,company,sourceUrl,bio,analysis) {
  profiles[slug] = {name,company,sourceUrl,bio,analysis};
}

brief('elon-musk','Elon Musk','Tesla and SpaceX','https://www.tesla.com/elon-musk',
  'Elon Musk helped build two companies around expensive engineering problems. Tesla brought electric cars into mass production. SpaceX developed reusable rockets and built the Starlink satellite internet network.',
  'A Tesla factory spreads its costs across the cars it sells. A rocket booster can spread its manufacturing cost across several flights. In both businesses, the number of times an expensive asset earns revenue matters as much as its technical performance.');
brief('jeff-bezos','Jeff Bezos','Amazon','https://ir.aboutamazon.com/faqs/default.aspx',
  'Jeff Bezos incorporated Amazon in 1994 and opened its online bookstore in July 1995. The company grew into a retailer, a marketplace for other merchants and a supplier of computing power through Amazon Web Services.',
  'A book sold by Amazon, a parcel shipped for a third-party seller and an hour of cloud computing generate different kinds of revenue. Watch the mix. A dollar of retail sales carries inventory and delivery costs that a dollar of cloud revenue does not.');
brief('mark-zuckerberg','Mark Zuckerberg','Meta Platforms','https://about.meta.com/media-gallery/executives/mark-zuckerberg/',
  'Mark Zuckerberg co-founded Facebook in 2004 while studying at Harvard. The company acquired Instagram and WhatsApp and adopted the Meta name in 2021. Advertising across its apps became the core of the business.',
  'Time spent on an app creates opportunities to show ads. What advertisers pay also depends on whether those ads lead to sales. More expensive computing for recommendations can improve that match, but the extra ad revenue must cover the cost.');
const google = 'https://about.google/company-info/our-story/';
brief('larry-page','Larry Page','Alphabet and Google',google,
  'Larry Page met Sergey Brin at Stanford in 1995. They developed a search engine that used links between pages to help rank results and formed Google in 1998. Page later led Alphabet, the parent company created in 2015.',
  'Search can put an advertiser in front of a customer at the moment they ask about a product. The business question for a new search format is whether it preserves that valuable moment while changing the cost of answering the query.');
brief('sergey-brin','Sergey Brin','Alphabet and Google',google,
  'Sergey Brin worked with Larry Page to turn a Stanford research project called Backrub into Google. Their approach treated links from other sites as evidence of a page’s importance. Brin later served as president of Alphabet.',
  'Google funds long-running experiments alongside its established search products. Separating Alphabet’s operating businesses from its early ventures helps readers see how much cash the core business generates and how much goes into uncertain projects.');
brief('michael-dell','Michael Dell','Dell Technologies','https://www.dell.com/en-us/dt/corporate/about-us/leadership/michael-dell.htm',
  'Michael Dell started his computer business in 1984 at age 19. Selling configured PCs directly to customers was an early advantage. Dell Technologies expanded into servers, storage and equipment for data centers.',
  'A server can contain expensive parts that Dell buys from other manufacturers. Large orders can lift sales quickly even when the profit on each system is modest. Gross margin and cash tied up in inventory help put order growth in context.');
brief('larry-ellison','Larry Ellison','Oracle','https://www.oracle.com/corporate/executives/larry-ellison/',
  'Larry Ellison co-founded Oracle in 1977 and served as chief executive until 2014. The company made its name with relational databases, then expanded into enterprise applications and cloud infrastructure.',
  'Moving a critical database can require testing years of business rules and software integrations. That helps explain the durability of support revenue. Cloud services add a second consideration, the cost of building capacity before customers start paying for it.');
brief('steve-ballmer','Steve Ballmer','Microsoft','https://news.microsoft.com/about/',
  'Steve Ballmer joined Microsoft in 1980 as its first business manager. He succeeded Bill Gates as chief executive in 2000 and led the company until 2014. His connection to Microsoft as a shareholder continued after his executive role ended.',
  'A former executive can remain exposed to a business through shares for decades. At Microsoft, the shift from one-time software purchases to subscriptions makes renewal rates and the number of paid seats especially useful measures of demand.');
brief('rob-walton','Rob Walton & family','Walmart','https://corporate.walmart.com/about/board-of-directors/rob-walton',
  'Rob Walton joined his father Sam Walton’s retail business in 1969. He held legal and management roles before chairing Walmart’s board from 1992 to 2015. The ranking combines his wealth with family interests.',
  'Walmart’s scale lets it spread distribution costs across a large volume of goods. Because many everyday products carry small margins, changes in freight, wages and the mix of groceries and general merchandise can have a sizable effect on profit.');
brief('amancio-ortega','Amancio Ortega','Inditex and Zara','https://www.inditex.com/itxcomweb/en/group/history',
  'Amancio Ortega moved from garment manufacturing into retail when the first Zara store opened in A Coruña, Spain, in 1975. Inditex became the parent of Zara and other brands including Massimo Dutti and Bershka.',
  'A garment loses value quickly if a season ends before it sells. Short production runs and frequent replenishment let a retailer test demand, order more of popular designs and limit the stock it eventually has to discount.');
brief('jim-walton','Jim Walton & family','Walmart and Arvest Bank','https://en.wikipedia.org/wiki/Jim_Walton',
  'Jim Walton is a son of Walmart founder Sam Walton. He served on the retailer’s board and has also chaired Arvest Bank. The ranking identifies Walmart as the main source of his family’s wealth.',
  'A public retailer and a family banking business have different valuation signals. Walmart shares trade openly, while valuing a privately held bank requires estimates based on its assets, credit losses and earning power.');
brief('alice-walton','Alice Walton','Walmart','https://crystalbridges.org/about/',
  'Alice Walton is a daughter of Walmart founder Sam Walton. She founded Crystal Bridges Museum of American Art in Bentonville, Arkansas, which opened in 2011. Her place in the ranking stems from family ownership in Walmart.',
  'A valuable stockholding can generate cash through dividends even when the shareholder sells no shares. The distinction matters here because a change in the market value of a stake and the funds available for a gift are two different measures.');
brief('jensen-huang','Jensen Huang','NVIDIA','https://www.nvidia.com/content/timeline/time_93.html',
  'Jensen Huang founded NVIDIA in 1993 with Chris Malachowsky and Curtis Priem. The company’s graphics processors evolved from rendering video games to running many calculations in parallel for scientific computing and artificial intelligence.',
  'A chip purchase often brings a longer commitment to software, networking and developer tools. When assessing demand for a new generation of processors, consider both the cost of switching platforms and how quickly customers can equip their data centers.');
brief('carlos-slim-helu','Carlos Slim Helu & family','América Móvil and Grupo Carso','https://en.wikipedia.org/wiki/Carlos_Slim',
  'Carlos Slim Helú built business interests in Mexico across telecommunications, retail and industry. His family’s holdings include América Móvil, the operator behind mobile services across much of Latin America, and the Grupo Carso conglomerate.',
  'A mobile network needs towers, spectrum and continuous upgrades. Revenue per subscriber helps explain how much each connection earns, while capital spending shows what it costs to keep service competitive across different countries.');
brief('bill-gates','Bill Gates','Microsoft','https://www.gatesfoundation.org/about/leadership/bill-gates',
  'Bill Gates and Paul Allen founded Microsoft in 1975. Gates led the software business through the spread of personal computers and shifted his focus to full-time philanthropy in 2008.',
  'The business that created a fortune may explain only part of its value today. Selling shares, reinvesting the proceeds and donating assets can all change how closely a founder’s estimated wealth tracks the original company.');
brief('changpeng-zhao','Changpeng Zhao','Binance','https://en.wikipedia.org/wiki/Changpeng_Zhao',
  'Changpeng Zhao, often called CZ, founded the crypto exchange Binance in 2017. His earlier work included building trading systems. He stepped down as chief executive of Binance in 2023.',
  'An exchange can earn fees when customers trade in either direction. Trading volume, the effective fee rate and the cost of operating in different jurisdictions all matter. A private ownership stake also lacks a continuously quoted share price.');
brief('bernard-arnault','Bernard Arnault & family','LVMH','https://www.lvmh.com/en/our-group/governance/bernard-arnault',
  'Bernard Arnault began his career in construction before reorganizing the holding company behind Christian Dior. In 1989 he became the majority shareholder of LVMH, a group spanning fashion, jewelry, wines and other luxury goods.',
  'A luxury group can share distribution and negotiating power while each house manages its own designs and prices. Sales at established stores, the share of sales at full price and spending by international travelers reveal different parts of demand.');
brief('francoise-bettencourt-meyers','Francoise Bettencourt Meyers & family','L’Oréal','https://en.wikipedia.org/wiki/Fran%C3%A7oise_Bettencourt_Meyers',
  'Françoise Bettencourt Meyers is the granddaughter of L’Oréal founder Eugène Schueller and the daughter of Liliane Bettencourt. The family’s long-standing shareholding in the French cosmetics group anchors this estimate.',
  'Beauty companies can sell through pharmacies, department stores, salons and online shops. Those channels have different customers and costs. Comparing volume growth with price increases helps show whether customers are buying more products or paying more for each one.');
brief('thomas-peterffy','Thomas Peterffy','Interactive Brokers','https://investors.interactivebrokers.com/en/index.php?f=859',
  'Thomas Peterffy bought a seat on the American Stock Exchange in 1977 and traded options as a market maker. He applied computing to pricing and order execution and went on to build Interactive Brokers.',
  'A brokerage earns commissions on trades and can earn interest on balances and loans. An increase in customer accounts may have a different impact on profit depending on trading activity, interest rates and how much cash those customers hold.');
brief('michael-bloomberg','Michael Bloomberg','Bloomberg LP','https://www.mikebloomberg.com/about/',
  'Michael Bloomberg started a financial information business in 1981 after working at Salomon Brothers. Bloomberg LP built a subscription terminal that brings market data, news, analytics and messaging into a single financial workspace.',
  'A data service becomes harder to replace when teams also use it to communicate and run daily calculations. The number of subscriptions, the renewal rate and the cost of collecting data all influence the value of a privately held information business.');
brief('mukesh-ambani','Mukesh Ambani','Reliance Industries and Jio','https://www.ril.com/about/chairman-managing-director',
  'Mukesh Ambani joined the board of Reliance Industries in 1977. The Indian group expanded from textiles and petrochemicals into refining, a nationwide retail network and mobile services under the Jio brand.',
  'A refinery earns a spread between crude and refined products. A mobile network earns recurring fees from subscribers. Looking at each division separately helps explain why the value of Reliance can change even when oil prices are steady.');
brief('zhang-yiming','Zhang Yiming','ByteDance and TikTok','https://www.bytedance.com/about/',
  'Zhang Yiming founded ByteDance with Rubo Liang in 2012. The company developed Toutiao, Douyin and TikTok, building consumer products around recommendations that help people discover articles and videos.',
  'A recommendation system can attract an audience before users have built a network of contacts. Turning that attention into profit depends on advertising demand and the cost of serving and reviewing video. Private share transactions give only occasional valuation signals.');
brief('gautam-adani-1','Gautam Adani','Adani Group','https://www.adani.com/about-us/leadership/gautam-adani',
  'Gautam Adani founded the Adani Group in India. The group grew from commodity trading into ports, logistics, electricity and airports, connecting the movement of cargo with the infrastructure that handles it.',
  'A port earns money over decades but requires investment well before the first shipment arrives. Cargo volumes, contract terms and the cost of refinancing debt can each change the value left for shareholders.');
brief('zhong-shanshan','Zhong Shanshan','Nongfu Spring and Beijing Wantai','https://en.wikipedia.org/wiki/Zhong_Shanshan',
  'Zhong Shanshan started a bottled water business in China in 1996 that became Nongfu Spring. His business interests also include Beijing Wantai Biological Pharmacy, which develops diagnostics and vaccines.',
  'Bottled water is heavy for its selling price, so distribution distance and access to retail shelves matter. A diagnostics business faces a different test, whether research spending leads to products that receive approval and win repeat orders.');
brief('tadashi-yanai','Tadashi Yanai & family','Fast Retailing and Uniqlo','https://www.fastretailing.com/eng/about/company/profile_yanai.html',
  'Tadashi Yanai built Japan’s Fast Retailing around Uniqlo. The first Uniqlo store opened in Hiroshima in 1984. The brand expanded internationally by selling everyday clothing and developing fabrics for specific uses.',
  'Selling a smaller range of staple designs in large quantities can lower the cost per item. It also makes planning important. A warm winter can leave a retailer with a large quantity of unsold outerwear even if other categories perform well.');
brief('aliko-dangote','Aliko Dangote','Dangote Industries','https://cement.dangote.com/our-history/',
  'Aliko Dangote founded a Nigerian trading business in 1981 that imported bagged cement and food staples. The group moved into local manufacturing and built a cement production network across Africa.',
  'Cement is expensive to move relative to its selling price. A plant close to customers can gain a freight advantage. The price of fuel for kilns and the amount of time a plant runs near capacity help determine whether that advantage turns into profit.');
brief('ma-huateng','Ma Huateng','Tencent','https://www.tencent.com/team/ma-huateng-pony-ma/',
  'Ma Huateng, also known as Pony Ma, co-founded Tencent in 1998. His early work involved internet paging. Tencent grew from messaging into games, payments, advertising and the Weixin and WeChat ecosystem.',
  'A single messaging app can connect customers with merchants, games and payment services. Each activity generates revenue differently. Game launches can create bursts of sales, while payments depend on the number and size of everyday transactions.');
brief('gina-rinehart','Gina Rinehart','Hancock Prospecting','https://www.hancockprospecting.com.au/meet-our-team/',
  'Gina Rinehart took charge of Australia’s Hancock Prospecting in 1992. She led the development of the Roy Hill iron ore project in Western Australia, linking a mine to rail and port facilities for export.',
  'The difference between the price of iron ore and the cost of getting each tonne onto a ship drives mine economics. A private mining group’s estimated value also depends on the life of its reserves and how much it must spend on future production.');
brief('jorge-paulo-lemann','Jorge Paulo Lemann & family','3G Capital and AB InBev','https://en.wikipedia.org/wiki/Jorge_Paulo_Lemann',
  'Jorge Paulo Lemann began in finance in Brazil and co-founded 3G Capital. His investments with long-time partners helped consolidate the brewing industry and brought the group into global food and restaurant businesses.',
  'A bigger brewer can share procurement and distribution across brands. Paying for acquisitions with debt adds interest costs. Long-term value depends on whether the combined business keeps customers and generates enough cash after those payments.');
module.exports = profiles;
