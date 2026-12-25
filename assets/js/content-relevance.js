/* FYNX content relevance: one place that decides whether a story belongs on a section page and which
 * kind of picture may illustrate it. Used by the browser (coverage.js, newsroom-media.js), by Node tests
 * and, through assets/data/content-relevance.json (written by scripts/export-relevance-rules.cjs), by the
 * Python news collector.
 *
 * A story is accepted for a section when its headline has
 *   - a STRONG term for that section (unambiguous: "basketball", "Wimbledon"), or
 *   - a WEAK term (ambiguous: "NBA", "FIA", "ICC", "IRA") together with CONTEXT for the section's family,
 * and none of the section's VETO patterns or the family's off-topic patterns (unless a strong term is present).
 * Sections without rules here keep their existing behaviour.
 *
 * The shared newsroom renderer only shows the current story's verified photo.
 * Legacy eligibility helpers remain available for other specialized surfaces. Sports pages can supply labeled Commons illustrations. */
(function (root) {
  'use strict';
  const SPORT_CONTEXT = 'game|games|match(?:es)?|season|playoffs?|postseason|league|team|teams|coach(?:es)?|players?|rookie|roster|draft(?:ed)?|trade[sd]?|injur(?:y|ies|ed)|win|wins|won|beat|beats|defeat(?:s|ed)?|loss to|score[sd]?|scoring|points|goals?|assists?|rebounds?|tournaments?|championships?|champions?|titles?|fighters?|face-?off|opener|wrestl\\w*|swimm\\w*|sprint(?:er)?s?|expansion (?:bid|team|franchise)|front office|general manager|free agen\\w*|contract extension|preseason|finals?|semifinals?|semi-finals?|quarterfinals?|fight|fights|bout|round|race|lap|pole|innings|wickets?|runs|series|cup|vs\\.?|v\\.|athletes?|olympians?|medals?|stadium|arena|fans|mvp|all-star|halftime|overtime|quarterback|pitcher|striker|goalkeeper|forward|guard|referee|umpire|squad|lineup|kickoff|tip-off|knockout|ko|tko|submission|weigh-in|ranking|seed(?:ed)?|grand slam|nba|wnba|nfl|mlb|nhl|ufc|ncaa|fifa|uefa|premier league|draw|drew|tactics|manager|boss|star|stars|prediction|primetime|practice(?: squad)?|questionable|hall of fame\\w*|tenure|rumou?rs?|cb|qb|wr|rb|dc|oc|\\d+-\\d+';
  const FINANCE_ONLY = 'nasdaq|stock market|stocks? (?:rise|rises|rose|fall|falls|fell|slide|slides|rally|rallies|surge|surges|tumble|tumbles)|shares? (?:rise|rises|rose|fall|falls|fell|jump|jumps|jumped|slump|slumped|surge|surged)|s&p 500|dow jones|wall street|treasury yields?|bond yields?|earnings (?:call|report|beat|miss)|quarterly (?:results|earnings|profit)|ipo|price target|dividend|market cap(?:italisation|italization)?|forex|cryptocurrenc(?:y|ies)|bitcoin|interest rates?|central bank|inflation data';
  const NATURE_ONLY = 'biodiversity|conservation|benefit-sharing|species|wildlife|ecosystem|forest department|national biodiversity authority';
  const POLITICS_ONLY = 'executive order|bill into law|legislation|parliament|senate vote|election results|prime minister|ballot';
  const FAMILIES = Object.freeze({
    sports: ['sports', 'soccer', 'american-football', 'basketball', 'baseball', 'tennis', 'golf', 'hockey', 'boxing', 'mma', 'formula-1', 'cricket', 'olympics', 'college-sports', 'international-sports', 'sports-business', 'transfers', 'teams-players', 'sports-investment'],
    'real-estate': ['real-estate', 'housing-market', 'residential', 'commercial-real-estate', 'luxury-real-estate', 'international-real-estate', 'mortgage-rates', 'renting', 'property-investment', 'construction', 'real-estate-companies', 'reits', 'housing-analysis'],
    earth: ['earth', 'science', 'climate', 'natural-wonders', 'climate-solutions', 'sustainable-business', 'green-living', 'space', 'oceans', 'wildlife', 'natural-disasters', 'environmental-research', 'earth-documentaries', 'weather'],
    health: ['health', 'medical-research', 'nutrition', 'fitness', 'mental-health', 'healthcare-industry', 'public-health'],
    culture: ['culture', 'life-arts', 'travel', 'arts', 'lifestyle', 'style', 'entertainment', 'fashion', 'luxury', 'food', 'books', 'movies', 'music', 'architecture', 'design', 'weekend'],
    'personal-finance': ['personal-finance', 'saving', 'banking', 'credit-cards', 'credit-scores', 'taxes', 'retirement', 'insurance', 'investing', 'debt', 'financial-education'],
    local: ['local-news'],
    business: ['all', 'markets', 'finance', 'economics', 'industries', 'technology', 'artificial-intelligence', 'energy', 'automotive', 'business', 'businessweek', 'politics', 'world', 'united-states', 'breaking', 'live-coverage', 'opinion', 'analysis', 'macro', 'stocks', 'forex', 'commodities', 'crypto', 'education', 'free-expression', 'daily-edition', 'weekly-edition',
      'deals', 'fixed-income', 'etfs', 'private-markets', 'wealth', 'management-work', 'cities', 'equality', 'investigations', 'law']
  });
  // Families whose stories must not be mixed with finance-only headlines.
  const OFF_TOPIC = Object.freeze({
    sports: [FINANCE_ONLY, NATURE_ONLY, POLITICS_ONLY],
    health: [FINANCE_ONLY],
    culture: [FINANCE_ONLY],
    earth: [FINANCE_ONLY]
  });
  const CONTEXT = Object.freeze({sports: SPORT_CONTEXT});
  const DESKS = Object.freeze({
    sports: {strong: 'basketball|wnba|lakers|celtics|knicks|lebron|soccer|premier league|champions league|world cup|fifa|uefa|la liga|serie a|bundesliga|nfl|super bowl|touchdowns?|quarterbacks?|baseball|mlb|world series|home run|tennis|wimbledon|us open tennis|atp tour|wta tour|golf|pga tour|lpga|ryder cup|hockey|nhl|stanley cup|boxing(?! (?:day|week|sales?|deals?))|heavyweight|ufc|mixed martial arts|formula (?:1|one)|grand prix|cricket|ipl|test match|olympics?|olympic games|paralympics?|ncaa|march madness|college football|sports', weak: 'nba|mma|f1|fia|icc|ioc|mls|wbc|odi|t20|ashes|athletes?|players?|coach(?:es)?|stadium'},
    soccer: {strong: 'soccer|premier league|champions league|europa league|world cup qualif\\w*|fifa|uefa|la liga|serie a|bundesliga|ligue 1|arsenal|manchester (?:united|city)|liverpool fc|chelsea fc|real madrid|fc barcelona|tottenham|lionel messi|cristiano ronaldo|kylian mbapp[eé]|erling haaland|goalkeeper|striker|penalty shootout|ballon d.or', weak: 'mls|world cup|liverpool|chelsea|barcelona|inter miami|messi|ronaldo|football', veto: 'veterinar(?:y|ian)|vet warns|multiple listing|real estate|realtor|home listings?'},
    'american-football': {strong: 'american football|nfl|super bowl|quarterbacks?|touchdowns?|kansas city chiefs|green bay packers|dallas cowboys|philadelphia eagles|san francisco 49ers|buffalo bills|baltimore ravens|patrick mahomes|josh allen|lamar jackson|wide receiver|running back|tight end|linebacker|nfl draft', weak: 'patriots|49ers|chiefs|packers|cowboys|eagles|bills|ravens|jets|giants|steelers|football|playoffs?', veto: 'soccer|premier league|fifa|uefa'},
    basketball: {strong: 'basketball|wnba|lakers|celtics|knicks|warriors|bulls|mavericks|mavs|nuggets|bucks|76ers|sixers|timberwolves|grizzlies|pistons|cavaliers|lebron|stephen curry|giannis|nikola joki[cć]|luka don[cč]i[cć]|victor wembanyama|cooper flagg|slam dunk|buzzer.beater|three-pointer|nba (?:finals|draft|playoffs|season|game|all-star|cup|roundup|trade|team|star|player|coach|fans?)', weak: 'nba|heat|suns|nets|hawks|kings|magic|thunder|spurs|rockets|clippers|pelicans|pacers|raptors|hornets|jazz|blazers', veto: 'national biodiversity|biodiversity|benefit-sharing|conservation|crore under'},
    baseball: {strong: 'baseball|mlb|world series|yankees|dodgers|red sox|mets|cubs|astros|blue jays|shohei ohtani|aaron judge|home runs?|innings pitched|pitcher|batting average|spring training|bullpen|no-hitter', weak: 'ohtani|innings|braves|phillies|padres|mariners|orioles|guardians|tigers|twins|royals|rangers|cardinals|giants|rays|reds|pirates|brewers|rockies|nationals|marlins|angels|athletics|white sox|wbc', veto: 'cricket|wickets?|white blood'},
    tennis: {strong: 'tennis|wimbledon|roland garros|french open|australian open|us open tennis|atp (?:tour|finals|rankings?|masters)|wta (?:tour|finals|rankings?)|carlos alcaraz|novak djokovic|jannik sinner|coco gauff|iga [sś]wi[aą]tek|aryna sabalenka|rafael nadal|davis cup|billie jean king cup|united cup|grand slam (?:title|final|champion)', weak: 'atp|wta|djokovic|alcaraz|sinner|gauff|sabalenka|swiatek|nadal|federer|osaka|raducanu|zverev|medvedev|grand slam', veto: 'table tennis|tennis shoes|tennis court (?:home|house)|swimming pool|bedrooms?|cricket|kohli|mlb|baseball|basketball|wnba'},
    golf: {strong: 'golf(?!\\s+cart)|pga tour|lpga|ryder cup|masters tournament|the masters|open championship|liv golf|rory mcilroy|scottie scheffler|tiger woods|birdies?|bogey|hole-in-one|fairway', weak: 'pga|scheffler|mcilroy|masters|woods', veto: 'golf carts?|volkswagen golf|vw golf|gulf'},
    hockey: {strong: 'hockey|nhl|stanley cup|ice hockey|maple leafs|edmonton oilers|vegas golden knights|vancouver canucks|montreal canadiens|boston bruins|new york rangers|connor mcdavid|power play goal|hat trick', weak: 'oilers|bruins|penguins|capitals|lightning|panthers|avalanche|flyers|islanders|sabres|senators|jets|wild|blackhawks|kraken|predators|stars|ducks|sharks|flames|canucks', veto: 'field hockey(?! world)|oil price|crude'},
    boxing: {strong: 'boxing|boxer|heavyweight (?:boxing|champion\\w*|bout|title|fight)|welterweight|middleweight|lightweight title|title bout|undisputed champion|tyson fury|oleksandr usyk|canelo|anthony joshua|naoya inoue|knockout (?:win|punch|blow)', weak: 'wbc|wba|ibf|wbo|fight night|knockout|ko|tko|fury|usyk|joshua', veto: 'boxing (?:day|week|sales?|deals?)|unboxing|boxer (?:dog|puppy|shorts|briefs|rebellion)|box office|white blood|kickboxing class'},
    mma: {strong: 'ufc|mixed martial arts|bellator|cage warriors|one championship|pfl|octagon|jon jones|conor mcgregor|islam makhachev|alex pereira|dana white', weak: 'mma|fight night|submission|knockout|tko', veto: 'container|shipping|port of|crane|maine maritime'},
    'formula-1': {strong: 'formula (?:1|one)|grand prix|max verstappen|lando norris|lewis hamilton|charles leclerc|oscar piastri|george russell|scuderia ferrari|red bull racing|mclaren f1|mercedes f1|pole position|f1 (?:race|season|team|driver|championship|calendar|qualifying|grand prix|title)', weak: 'f1|fia|verstappen|norris|hamilton|leclerc|piastri|pit stop|qualifying', context: 'mercedes|ferrari|mclaren|red bull|williams|alpine|haas|aston martin|sauber|audi|cadillac|racing|kart\\w*|motorsport|crowned|drivers?|power units?|engines?|honda|abu dhabi|monaco|silverstone|monza|las vegas|circuit', veto: 'f1 visa|student visa|federal investigation agency|fia (?:arrests?|raids?|case|probe|official|team arrested)|pakistan.{0,30}fia|f1 key|f1 score|ferrari (?:shares|stock|earnings)'},
    cricket: {strong: 'cricket\\w*|ipl|test match|t20is?|odis? series|ashes (?:test|series)|virat kohli|rohit sharma|jasprit bumrah|ben stokes|pat cummins|steve smith|babar azam|t20 world cup|odi series|run chase|unbeaten century|wickets?|innings victory', weak: 'odi|t20|ashes|icc|bcci|kohli|batters?|bowlers?|innings', veto: 'human ashes|ashes of |scattering|cremat|funeral|batteries|battery|icc (?:judges?|prosecutor|arrest warrant|war crimes)|international criminal court|nasdaq|stock market'},
    olympics: {strong: 'olympics?|olympic games|paralympics?|la28|winter games|summer games|team usa|olympian|gold medal(?:ist)?|international olympic committee', weak: 'ioc|medals?|milan cortina|brisbane 2032', veto: 'indian oil|ioc (?:shares|stock|results|refinery|petrol|fuel|q[1-4])|oil corporation|refinery'},
    'college-sports': {strong: 'college (?:football|sports|basketball|baseball|softball|hockey|gameday)|ncaa|heisman|big ten (?:football|basketball|championship|title)|sec (?:football|championship)|acc (?:football|championship)|big 12 (?:football|championship)|march madness|college football playoff|bowl game|bowl season|final four|transfer portal|nil deal', weak: 'big ten|sec|acc|big 12|bowl|playoff|university|state university|crimson tide|buckeyes|wolverines|longhorns|bulldogs|tigers|wildcats', veto: 'sec filing|securities and exchange|sec (?:charges|probe|lawsuit|fine|investigation|chair)|nasdaq|wall street|stock market|bitcoin'},
    'international-sports': {strong: 'world cup|world championships?|world athletics|olympics?|asian games|commonwealth games|pan american games|national team|international football|davis cup|fifa|uefa|icc (?:world cup|champions trophy|rankings|t20|odi|test)', weak: 'icc|world tour|grand prix|athletics', veto: 'international criminal court|icc (?:judges?|prosecutor|arrest warrant|war crimes|ruling|case)|chess olympiad(?! team)'},
    'sports-business': {strong: 'sports (?:business|betting|rights|media|industry|marketing|franchise|economy)|(?:olympic|nfl|nba|fifa|world cup|team|club|league|jersey|kit) sponsorship|stadium contract|naming rights|broadcast rights|media rights|tv rights|salary cap|transfer fee|franchise valu\\w*|stadium (?:deal|funding|revenue|financing|naming|redevelopment)|league revenue|team sale|club takeover', weak: 'sponsor\\w*|franchise|stadium|club|league|team|athlete', veto: 'restaurant franchise|fast-food franchise|hotel franchise|movie franchise|film franchise|game franchise'},
    transfers: {strong: 'transfer (?:window|news|rumou?rs?|target|deal|talks|fee|gossip|portal|saga|update|request)|loan move|free agency|free agent|deadline day|signs (?:for|with) (?:the )?[A-Z]|trade deadline|traded to', weak: 'signing|signs|signed|trade|traded|move to|joins', veto: 'bill signing|signs (?:bill|law|executive order|agreement|deal with (?:china|russia|ukraine|iran))|signing ceremony|executive order|wire transfer|money transfer|bank transfer|technology transfer|transfer of power|prisoner transfer|book signing'},
    'teams-players': {strong: 'head coach|team news|lineups?|injury (?:update|report)|starting xi|squad (?:announced|named|list)|captain(?:s|cy)? (?:named|armband)|roster (?:move|cut|update)|depth chart|player ratings', weak: 'players?|athletes?|coach(?:es)?|captain|squad|striker|football|rookie|veteran', veto: 'market players|key players|industry players|video game|gamers?|esports? (?:market|company)|media players?|music players?|record players?'},
    'sports-investment': {strong: '(?:town|united|city|fc|afc|team|club|sports|football|stadium|soccer|nfl|nba|mlb|nhl|cricket|ipl)\\b.{0,45}\\b(?:owners?|ownership|invest(?:or|ment)s?|invests?|takeover|sale|valuation|valued at|funding|purchase|stake|private equity)|(?:billionaire|private equity|consortium|sovereign wealth|investment group).{0,50}(?:franchise|football club|soccer club|sports team|stadium|nfl|nba|mlb|nhl|team|club)', weak: 'owners?|ownership|stake|takeover|valuation', veto: 'business club|franchise ownership (?:opportunit|training)|nightclub|\\b4-h\\b|youth club|school club|political|investment club|book club|golf club membership'},
    retirement: {weak: 'ira|retired|pensioners?', strong: 'retire(?:ment|es)|pensions?|pension (?:funds?|plans?|schemes?|age|credit|reform)|401\\(k\\)|social security|roth|annuit\\w*|rmds?|required minimum distribution', context: 'roth|traditional ira|ira (?:account|contribution|rollover|limit|withdrawal)|retire\\w*|savings|tax\\w*|income|benefits?|payments?|paid|pay|state|winter fuel|cost of living|fund\\w*|money|age|nest egg|dwp|hmrc|national insurance|reforms?|bonus|lose|early|£\\d[\\d,.]*|\\$\\d[\\d,.]*|at \\d\\d', veto: 'announces? (?:his|her|their) retirement|considers retirement|retirement (?:from|after) (?:football|soccer|cricket|tennis|boxing|gymnastics|racing|the nfl|the nba|international)|retirement (?:homes?|village|community) plans?|irish republican army|\\bira (?:bomb|attack|member|ceasefire|prisoner|veteran)|inflation reduction act|sinn f[eé]in|retired from (?:football|soccer|cricket|tennis|boxing|nfl|nba)|retires? from (?:football|soccer|cricket|tennis|boxing|nfl|nba|international)|retired (?:police|army|navy|air force|officer|soldier|general|judge|teacher|nurse|firefighter|detective)'},
    // Lifestyle, culture, health and other non-sports desks. The collector's topic words are broad ("design", "landmark",
    // "flight", "diet"), so each desk names its unambiguous subjects (strong), words that need a second signal (weak + context)
    // and phrases that are never about the desk (veto). A desk with only a veto keeps everything else.
    design: {strong: 'interior design\\w*|interior designers?|graphic design\\w*|product design\\w*|fashion designers?|furniture (?:design|makers?|brands?|collections?)|design (?:week|awards?|museum|studios?|trends?|fair|biennale)|home decor|decorating (?:ideas|tips)|typography|furnishings?|furniture', weak: 'design\\w*|designers?|decor\\w*|interiors?', context: 'homes?|house|room|kitchen|bedroom|bathroom|garden|furniture|style|fashion|brands?|studio|architect\\w*|art|artists?|collection|museum|exhibition|living|wallpaper|paint|textiles?|ceramics?|lighting|craft\\w*|stylist|cozy|cosy|space|finds?|shel(?:f|ves)|nooks?', veto: 'killed|dies|died|deaths?|fire at|suffocat\\w*|police|trial design|study design|interior minist\\w*|interior ministry|decorum|decorated (?:soldier|veteran|officer|war hero|police)|by design|designated|designer (?:drugs?|babies|outlet)|designer outlet|vehicle decorations?'},
    architecture: {strong: 'architects?|architectur(?:e|al)|skyscrapers?|historic buildings?|building design|urban planning|interior design|heritage (?:sites?|buildings?)|listed buildings?|restoration projects?', weak: 'landmarks?|renovat\\w+|towers?', context: 'buildings?|towers?|hotels?|museums?|church\\w*|cathedral|house|homes?|bridges?|stations?|theat(?:er|re)|library|school|historic\\w*|heritage|restor\\w*|design|construction|facade|reopen\\w*|tallest|storey|story', veto: 'security architect|software architect|solutions? architect|chief architect of|architect of|architects? of (?:the|a|his|her)|peace architecture|financial architecture|security architecture|architecture of|landmark (?:day|victory|win|ruling|case|deal|decision|agreement|law|legislation|judgment|judgement|trial|settlement|moment|vote|verdict|report|study|agreement|accord|treaty|bill|reform|achievement)|attacks?|attacked|missiles?|airstrikes?|drones?'},
    arts: {strong: 'museums?|art (?:galler(?:y|ies)|exhibitions?|fairs?|auctions?|world|museum|collectors?|collections?|prize|history|basel|installation)|artists?|artworks?|exhibitions?|sculpt\\w+|paintings?|painters?|ballet|opera|orchestras?|symphony|theat(?:er|re)s?|performing arts|arts (?:council|centre|center|festival|funding|scene|venue)|biennale|playwrights?|choreograph\\w*', weak: 'art|arts|galler(?:y|ies)|creative|murals?|concerts?|choirs?', context: 'museum|exhibit\\w*|artists?|collection|festival|culture|cultural|theat\\w+|music|dance|film|craft\\w*|studio|design|painting|sculpture|heritage|show|performance|community|indigenous|local|students?', veto: 'photo galler(?:y|ies)|^galler(?:y|ies):|galler(?:y|ies):|in pictures|box art|spray.painting|martial arts?|state.of.the.art|art of the deal|cover art|key art|nail art|fan art|ai art generator'},
    travel: {strong: 'travel(?:l?ers?|l?ing|s)?|tourism|tourists?|holidaymakers?|cruise (?:ships?|lines?|passengers?|holidays?)|cruises|vacations?|airlines?|airports?|passengers?|destinations?|hotels?|resorts?|itinerar\\w+|backpack\\w+|road trips?|sightseeing', weak: 'flights?|visas?|trains?|trips?|cruise', context: 'holidays?|christmas|passengers?|airports?|airlines?|delays?|delayed|cancel\\w*|routes?|bookings?|tickets?|fares?|travel\\w*|tourists?|destination\\w*|direct|new|winter|summer|weather|safety|europe|beach|divert\\w*|emergency landing|turbulence|pilots?|crew|boarding|baggage|luggage|terminals?', veto: 'spacex|starship|rockets?|test flight|missiles?|honey.trap|robbery|murder\\w*|stabb\\w*|shooting|travel therapy|time travel|tom cruise|flight (?:attendant|risk) (?:charged|arrested)|flight of (?:capital|investors)|fled|fleeing|asylum seekers?|migrants? (?:boat|crossing)'},
    lifestyle: {strong: 'lifestyle|wellness|home decor|interiors?|recipes?|gift guides?|gift ideas|beauty (?:products?|routines?|tips|brands?|trends?)|skin ?care|self.care|dating|relationship (?:advice|tips|experts?)|family life|parenting|weddings?|fashion|style (?:tips|guide|icons?|edit)|wardrobe|outfits?|home tours?|hosting tips', weak: 'holidays?|festive|style|beauty|relationships?|christmas', context: 'gifts?|recipes?|decor\\w*|family|shopping|fashion|food|drinks?|beverages?|cocktails?|party|parties|travel\\w*|wellness|dress\\w*|outfits?|tips|ideas|traditions?|treats?|baking|cookies|desserts?|décor|lights|dogs?|pets?|bags?|jewel\\w*|make.?up|hair', veto: 'senators?|senate|lawmakers|congress|parliament|police|arrest\\w*|crackdown|courts?|judge|blood donors?|sexual|killed|dies|died|death|shooting|stabb\\w*|wrestling|basketball|football|soccer|hockey|tournament|classic'},
    nutrition: {strong: 'nutrition\\w*|nutritionists?|dietitians?|dieticians?|healthy eating|vitamins?|nutrients?|superfoods?|calories?|weight loss|protein (?:bars?|powders?|intake|shakes?)|fib(?:er|re) intake|ultra.processed|mediterranean diet|keto\\w*|intermittent fasting|gut health|probiotics?', weak: 'diet\\w*|protein\\w*|breakfasts?|meals?|foods?|eating|snacks?|sugar', context: 'health\\w*|heart|cholesterol|blood pressure|weight|study|studies|eat\\w*|doctors?|science|gut|sugar|fats?|kids|children|cancer|diabet\\w*|workouts?|gym|fitness|energy|brain|sleep|ageing|aging|longevity|desserts?|recipes?|trends?|aisle|products?|packed|shoppers', veto: 'falcons?|birds?|ornitholog\\w*|united nations|news diet|media diet|diet of (?:news|lies)|horror film|budget diet'},
    'green-living': {strong: 'green living|sustainable living|recycl\\w+|compost\\w*|food waste|eco.friendly|energy efficien\\w*|plastic (?:waste|pollution|free)|single.use plastics?|zero waste|solar panels?|heat pumps?|sustainable fashion|second.hand|thrift\\w*|upcycl\\w+|reusable|refill\\w*|insulation|rewild\\w*', weak: 'garden\\w*|green|sustainab\\w*', context: 'plants?|planting|grow\\w*|wildlife|native|organic|sustainab\\w*|eco\\w*|climate|water|soil|seeds?|allotments?|vegetables?|bees?|birds?|trees?|waste|energy|households?|monty don|tips|winter|jobs?|greenery|time capsules?|packets?|flowers?|lawns?|hedges?', veto: 'gardena|olive garden|franklin.s gardens|crash\\w*|shooting|injured|lee gardens?|madison square garden|garden city|garden state|beer gardens?|kindergarten|covent garden|garden party|green (?:card|bay|light|lit|day|jacket|zone)|greenland|green beret'},
    automotive: {strong: 'automakers?|automotive|carmakers?|car (?:makers?|sales|industry|market|prices|dealers?|dealerships?|recalls?|models?|brands?|of the year)|electric vehicles?|evs?|hybrids?|suvs?|sedans?|pickup trucks?|tesla|hyundai|toyota|volkswagen|ford motor|general motors|stellantis|honda|nissan|bmw|mercedes.benz|byd|kia|porsche|ferrari|jaguar land rover|vehicle (?:sales|recalls?|prices|makers?|registrations?|emissions)|recalls? (?:\\d[\\d,]*) (?:cars|vehicles|suvs|trucks)|charging (?:stations?|points?|network)|autonomous (?:cars?|vehicles?|driving)|self.driving|robotaxis?|motor shows?', weak: 'cars?|motorists?|vehicles?|drivers?|road tax|fuel', context: 'prices?|sales|models?|launch\\w*|engines?|battery|batteries|fuel|dealers?|insurance|tax\\w*|charging|makers?|brands?|reviews?|test drive|new|electric|petrol|diesel|registration|mpg|range|tariffs?|collect\\w*|classic|vintage|auctions?', veto: 'car parks?|parking (?:lots?|garages?)|crash(?:es|ed)?|collisions?|killed|dies|died|dead|injured|stabb\\w*|police|arrest\\w*|stolen|theft|carjack\\w*|hit.and.run|car bomb|motorcade|toyota (?:arena|center|stadium)|honda (?:center|stadium)'},
    'healthcare-industry': {strong: 'healthcare (?:industry|sector|system|providers?|workers?|costs?|compan(?:y|ies)|stocks?|spending|jobs|reform|policy)|health care (?:industry|sector|system|costs?|providers?|workers?|reform)|hospital (?:chains?|systems?|groups?|operators?|mergers?|staff\\w*|funding|budgets?|closures?|beds|trusts?|waiting (?:lists?|times?))|pharmaceutical\\w*|pharma|drugmakers?|biotech\\w*|nhs|medicare|medicaid|health insurers?|health insurance|medical devices?|fda (?:approv\\w*|clears?|clearance)|clinical trials?|drug pric\\w+|nurses? strike|doctors? strike|pharmac(?:y|ies|ists?)|medicine (?:supply|shortages?)|drug shortages?|ambulance (?:service|waits?|delays?|response times?)', weak: 'hospitals?|healthcare|health care|medical|clinics?', context: 'funding|staff\\w*|doctors?|nurses?|beds?|corridors?|waits?|a&e|ambulances?|emergency department|rates?|records?|data|outcomes?|waiting|services?|costs?|jobs|workers|strike\\w*|budgets?|investment|compan(?:y|ies)|mergers?|contracts?|plans?|policy|insurance|systems?|opens?|new|expansion|closes?|closure|shortage', veto: 'rushed to hospital|taken to hospital|hospitali[sz]ed (?:after|following)|airlifted|in hospital after|critical condition|died in hospital|hospital after (?:crash|attack|stabbing|shooting|fall|fire)|seriously injured'},
    health: {veto: 'rushed to hospital|taken to hospital|hospitali[sz]ed (?:after|following)|airlifted|in hospital after (?:crash|attack|stabbing|shooting|fall|fire|rescue)|seriously injured|critical condition after'},
    'mental-health': {veto: 'travel therapy|retail therapy'},
    'credit-scores': {strong: 'credit scores?|credit histor(?:y|ies)|credit reports?|credit bureaus?|fico|vantagescore|experian|equifax|transunion|bad credit|good credit|credit repair|credit limits?|consumer credit|credit builder', weak: 'creditworth\\w*|credit ratings?|credit', context: 'consumers?|borrowers?|loans?|mortgages?|cards?|personal|households?|renters?|tenants?|buy now,? pay later|bnpl', veto: 'creditworthiness (?:of|concerns?)|startups?|sovereign|credit rating (?:agency|agencies)|moody.s|fitch|s&p (?:global )?ratings?|bonds?|downgrad\\w*|openai|country.s credit|nation.s credit'},
    'commercial-real-estate': {veto: 'front office|box office|oval office|post office|home office|office of the|foreign office|prime minister.s office|attorney.s office|sheriff.s office|coroner.s office|office holders?|in office|took office|left office|for office|run for office|office (?:hours|party|christmas party)'},
    // Markets and Work & Life sections (2026-12-25). A story must name the subject; the veto removes the usual look-alikes.
    deals: {strong: 'mergers?|merger agreement|acquisitions?|takeovers?|buyouts?|hostile bid|takeover bid|(?:to|will|agrees? to|agreed to) (?:acquire|buy out)|acquires|completes acquisition|all-stock deal|all-cash deal|ipos?|initial public offering|goes public|going public|spin-?offs?|divest(?:s|ed|iture)?|(?:\\$|€|£)\\s?\\d[\\d.,]*\\s?(?:bn|billion|b|m|million) (?:deal|merger|takeover|acquisition|buyout|offer|bid)', veto: 'video game|xbox|playstation|language acquisition|land acquisition|data acquisition|skill acquisition|talent acquisition|player acquisition|(?:transfer|trade) deadline|nfl|nba|mlb|nhl|quarterback|striker|midfielder|military coup|ipo pattern|anime|season|fans|combat aircraft|youth league|trailer|spin-?off (?:series|show|film|movie)|frieren|elections?|seats|coalition|political part(?:y|ies)|holdouts|fighter jets|arms deal'},
    'fixed-income': {strong: 'bond (?:markets?|yields?|sales?|issuance|issue|funds?|investors?|traders?|rally|sell-?off|prices?|auctions?|offering|rout)|(?:treasury|government|corporate|municipal|sovereign|junk|green|high-yield|convertible|covered|catastrophe|savings|euro|panda) bonds?|treasur(?:y|ies) yields?|treasury (?:notes?|bills?|auctions?|market)|10-year yields?|30-year yields?|gilts?|bunds?|yield curve|fixed[- ]income|credit spreads?|debt sale|bondholders?|eurobonds?|sukuk|credit rating (?:upgrade|downgrade|cut|outlook)', veto: 'james bond|bail bond|bond (?:hearing|set at|reduction|denied|revoked|street)|barry bonds|school bond|bond measure|net asset value|cash distributions?'},
    etfs: {strong: 'etfs?|exchange[- ]traded funds?|index funds?|ishares|spdr|vanguard (?:s&p|total|etf|fund|index)|invesco qqq|proshares|direxion|wisdomtree|(?:spot|leveraged|inverse|thematic|active|bitcoin|gold|bond) etfs?', veto: 'eastern time|net asset value|cash distributions?|notional distributions?'},
    'private-markets': {strong: 'private (?:equity|credit|markets?|capital|debt|assets?)|venture capital|growth equity|leveraged buyouts?|direct lending|secondaries market|series [a-f] (?:round|funding|financing)|(?:seed|funding|financing) round|unicorns?|pre-ipo|blackstone|kkr|apollo global|carlyle|ares management|brookfield|tpg|eqt|limited partners|family offices?|infrastructure funds?', veto: 'apollo (?:\\d+|mission|theat(?:er|re)|hospitals?)|series [a-f] (?:recap|premiere|finale|standings|promotion)|unicorn (?:costume|onesie|cake)|net asset value'},
    wealth: {strong: 'billionaires?|millionaires?|net worth|wealth (?:management|managers?|gap|tax(?:es)?|transfer|advisers?|advisors?)|wealthiest|richest|super-?rich|ultra-?rich|ultra-?wealthy|high-net-worth|private bank(?:s|ing|ers?)?|family fortunes?|inheritance|inherited|heirs?|heiress|estate planning|trust funds?|philanthrop(?:y|ist|ists|ic)|donor-advised|family offices?|financial (?:advisers?|advisors?|planners?)|fortune of', veto: 'heir to the throne|royal heir|wealth of (?:experience|knowledge|information|talent|data)|wheel of fortune|millionaire status|becoming a millionaire|lottery|celebrity|game show|slams|scam'},
    'management-work': {strong: 'workplaces?|remote work(?:ers?|ing)?|hybrid work(?:ing|ers?)?|return[- ]to[- ](?:the[- ])?office|rto mandate|four-day (?:work)?week|layoffs?|laid off|job cuts?|hiring (?:freeze|plans?|slowdown|spree)|hr (?:leaders?|chiefs?|teams?)|human resources|burnout|work-life balance|employee (?:engagement|benefits|retention|morale|turnover)|career (?:advice|change|coach|growth|tips)|job (?:market|seekers?|interviews?|openings?|hunting)|leadership (?:lessons|style|skills|team)|middle managers?|new ceo|names (?:new )?ceo|ceo (?:succession|steps down|to step down|resigns|departs|appointed|ousted)|office workers?|labor unions?|trade unions?|minimum wage|pay (?:rises?|raises?|gap|transparency)', veto: 'coach(?:ing)? staff|head coach|midfielder|quarterback|nfl|nba|transfer window|harry potter|cast of|pension worth|memorials'},
    cities: {strong: 'urban (?:planning|planners?|design|development|renewal|sprawl|transport|mobility|heat)|city (?:planners?|planning|council approves|budget|centre|center|streets|bus|transit)|public transit|mass transit|light rail|subway|metro (?:line|station|extension|rail|expansion)|bike lanes?|cycle lanes?|cycleways?|pedestrian(?:i[sz]ed|i[sz]ation)?|congestion (?:pricing|charge)|zoning|affordable housing|housing (?:crisis|shortage|policy)|homeless(?:ness)?|smart cit(?:y|ies)|walkable|downtown (?:revitali[sz]ation|redevelopment|plan)|high-speed rail|15-minute cit(?:y|ies)', veto: 'subway (?:sandwich|surfers|menu|restaurant|franchise)|pedestrian (?:killed|dies|dead|struck|hit|injured)|manchester city|hotel mayor|stabb|shooting|homicide|murder\\w*|crash|crimes?|punch\\w*|killed|killing|beating|stomping|attack\\w*|charged|arrest\\w*|died|dies'},
    equality: {strong: 'gender (?:equality|gap|pay gap|parity|bias)|equal pay|pay gap|racial (?:equality|equity|justice|bias|discrimination|wealth gap)|racial inequality|civil rights|human rights|women.s rights|lgbtq?\\+?|gay rights|same-sex|transgender|diversity (?:programs?|policies|initiatives|efforts|targets)|dei (?:programs?|policies|rollback|efforts|cuts)|equity and inclusion|disabilit(?:y|ies) (?:rights|access|discrimination)|income inequality|inequality|affirmative action|discrimination|women in (?:leadership|business|tech|finance|boardrooms?)|female (?:ceos?|founders?|directors)|indigenous (?:rights|communities)|voting rights|maternity leave|paternity leave|parental leave', veto: 'private equity|equity market|home equity'},
    investigations: {strong: 'investigat(?:ion|ions|es|ed|ive|ing) (?:finds?|found|reveals?|revealed|shows?|into|by|report|uncovers?|journalis\\w*|whether)|exclusive investigation|probe (?:into|finds?|reveals?|of)|whistle-?blowers?|fraud (?:scheme|charges|case|probe|ring|trial)|ponzi|money laundering|embezzl\\w*|insider trading|corruption (?:probe|scandal|case|charges|trial|inquiry)|bribery|leaked (?:documents|files|emails|memo)|secret (?:documents|recordings|files)|accounting (?:scandal|fraud|irregularities)|sec (?:charges|probe|investigation|lawsuit)|doj (?:probe|investigation|charges)|antitrust (?:probe|investigation)|cover-?up', veto: 'crash investigation|homicide|murder|stabbing|shooting|fire investigat|death investigation|missing (?:girl|boy|woman|man|teen)|house fire|sarcoma|police investigat|christmas message'},
    law: {strong: 'lawsuits?|sues|sued|supreme court|federal (?:judge|court|appeals)|appeals court|court (?:rules?|ruling|orders?|blocks?|upholds?|rejects?|strikes)|class[- ]action|antitrust|settlement (?:with|over|deal|agreement|reached)|settles?(?: lawsuit| claims| charges| case)|regulators?|regulatory (?:approval|filing|crackdown|probe|review)|law firms?|legal (?:battle|challenge|action|fight|team)|attorneys? general|patent (?:lawsuit|dispute|case|infringement|ruling)|judge (?:rules?|orders?|blocks?|dismisses|rejects?|approves?)|injunction|litigation|privacy law|data protection|new law', veto: 'murder|manslaughter|rape|sexual assault|stabbing|homicide|drug (?:charges|dealer)|tennis court|basketball court|judge judy|shooting|killed|murdered|child marriage|vehicles seized'}
  });

  const cache = new Map();
  function rx(source) {
    if (!source) return null;
    if (!cache.has(source)) cache.set(source, new RegExp('(?:^|[^\\p{L}\\p{N}])(?:' + source + ')(?=$|[^\\p{L}\\p{N}])', 'iu'));
    return cache.get(source);
  }
  const familyByDesk = new Map();
  for (const [family, desks] of Object.entries(FAMILIES)) for (const desk of desks) familyByDesk.set(desk, family);
  // City, state, country and region desks, and their two hubs (assets/js/local-news.js and places.js).
  const isPlace = key => /^(?:local|state|country|region)-/.test(key);
  function familyOf(desk) { const key = String(desk || '').toLowerCase(); return familyByDesk.get(key) || (isPlace(key) ? 'local' : null); }
  const textOf = item => typeof item === 'string' ? item : [item?.title, item?.description || item?.summary || ''].filter(Boolean).join(' — ');

  /** Decide whether a headline belongs on a section. Returns {accepted, reason, signals}. */
  function evaluate(item, desk) {
    const text = textOf(item);
    const key = String(desk || '').toLowerCase();
    const family = familyOf(key);
    const rules = DESKS[key];
    if (!text.trim()) return {accepted:false, reason:'empty', signals:[]};
    // Place desks use the Local News place rules, which also consider the publisher.
    if (isPlace(key) && root.FynxLocal?.evaluateDesk) {
      const local = root.FynxLocal.evaluateDesk(typeof item === 'string' ? {title:item} : item, key);
      return {accepted:local.accepted, reason:'local:' + local.reason, signals:[]};
    }
    if (!rules && !OFF_TOPIC[family]) return {accepted:true, reason:'no-rules', signals:[]};
    const strong = rules?.strong && rx(rules.strong).exec(text);
    const veto = rules?.veto && rx(rules.veto).exec(text);
    if (veto) return {accepted:false, reason:'veto', signals:[veto[0].trim()]};
    // The broad Sports desk accepts a story a specific sport desk would accept.
    if (key === 'sports' && !strong) {
      const child = FAMILIES.sports.find(d => d !== 'sports' && DESKS[d]?.strong && evaluate(text, d).accepted && rx(DESKS[d].strong).test(text));
      if (child) return {accepted:true, reason:'child:' + child, signals:[]};
    }
    if (!strong && OFF_TOPIC[family]) for (const bad of OFF_TOPIC[family]) { const m = rx(bad).exec(text); if (m) return {accepted:false, reason:'off-topic', signals:[m[0].trim()]}; }
    if (strong) return {accepted:true, reason:'strong', signals:[strong[0].trim()]};
    if (!rules || (!rules.strong && !rules.weak)) return {accepted:true, reason:'family-ok', signals:[]};
    const weakSource = key === 'sports' ? FAMILIES.sports.map(d => DESKS[d]?.weak).filter(Boolean).join('|') : rules.weak;
    const weak = weakSource && rx(weakSource).exec(text);
    // Any unambiguous term from a sibling section is context too ("Tottenham" makes "striker" a sports word).
    const contextSource = [rules.context, CONTEXT[family], familyStrong(family, key)].filter(Boolean).join('|');
    const context = contextSource && rx(contextSource);
    if (weak && context) {
      // Context must come from somewhere other than the weak term itself.
      const rest = text.slice(0, weak.index) + ' ' + text.slice(weak.index + weak[0].length);
      // A second, different term for the same section also counts ("NBA" + "Pelicans").
      const m = context.exec(rest) || rx(weakSource).exec(rest) || (rules.strong && rx(rules.strong).exec(rest));
      if (m) return {accepted:true, reason:'weak+context', signals:[weak[0].trim(), m[0].trim()]};
      return {accepted:false, reason:'weak-without-context', signals:[weak[0].trim()]};
    }
    return {accepted:false, reason:'no-subject', signals:[]};
  }
  const accepts = (item, desk) => evaluate(item, desk).accepted;
  function familyStrong(family, except) {
    if (family !== 'sports') return '';
    return FAMILIES.sports.filter(d => d !== except && d !== 'sports' && !['sports-business', 'sports-investment', 'transfers', 'teams-players'].includes(d)).map(d => DESKS[d]?.strong).filter(Boolean).join('|');
  }

  /** Which non-business family a headline is clearly about (sports, health…), used to keep finance photos off it. */
  function subjectFamily(item) {
    const text = textOf(item);
    for (const desk of FAMILIES.sports) if (desk !== 'sports' && DESKS[desk]?.strong && rx(DESKS[desk].strong).test(text) && !(DESKS[desk].veto && rx(DESKS[desk].veto).test(text))) return 'sports';
    return null;
  }
  // Public feed and archive categories are search queries. Require evidence
  // in the headline itself, including when supplementing a sparse desk.
  const subjects = {
    finance: /\b(financ\w*|banks?|banking|lenders?|lending|loans?|credit|debt|mortgages?|bonds?|treasur(?:y|ies)|yields?|insurers?|insurance|funds?|invest(?:ments?|ing|ors?)|etfs?|capital markets?|funding|valuation|dividends?|private equity|venture capital|asset manag\w*|wealth management|bancos?|banques?|bonos|fonds|inversi[oó]n)\b/i,
    economics: /\b(econom\w*|inflation|gdp|cpi|pce|payrolls?|labor market|labour market|jobs|wages?|employment|unemployment|jobless|recession|fed|fomc|ecb|boj|boe|central banks?|interest rates?|rate (cuts?|hikes?|decisions?)|trade (deficit|surplus|balance)|tariffs?|pib|empleo|ch[oô]mage|inflaci[oó]n|taux|bce)\b|economía|économi/i,
    technology: /\b(tech|technolog\w*|artificial intelligence|ai|a\.i\.|chips?|semiconductors?|machine learning|digital|internet|computers?|software|hardware|robot\w*|smartphones?|cloud computing|data cent(?:er|re)s?|microsoft|nvidia|alphabet|openai|anthropic|google|meta|amazon|tesla|apple|iphone|android|cyber\w*|quantum|computing|5g|ia|logiciels?|tecnolog\w*)\b|tecnología/i,
    politics: /\b(government|governors?|elections?|politic\w*|parliament|trump|president|white house|senat\w*|congress\w*|prime minister|lawmakers?|legislat\w*|regulat\w*|tariffs?|sanctions?|public policy|fiscal|trade policy|supreme court|ministr\w*|ministers?|democrats?|republicans?|voters?|gobierno|gouvernement|politique|elecciones)\b|política|élection|président/i,
    industries: /\b(industr(?:ial\w*|ies|y)|manufactur\w*|aviation|auto(?:s|motive|makers?)|retail\w*|supply chains?|ship(?:ping|yards?)|steel|pharma\w*|biotech|airlines?|aircraft|aerospace|logistics|factories|factory|mergers?|acquisitions?|boeing|airbus|mining|construction|fabricaci[oó]n|industria\w*|usines?)\b/i,
    energy: /\b(oil|crude|opec|lng|brent|wti|natural gas|gas (prices?|supply|shortage|pipelines?|companies|company|producers?)|energy|electric\w*|renewables?|nuclear (power|plants?|reactors?)|power (plants?|grids?|supply|demand|generation|prices?)|solar|wind (farms?|turbines?|power)|coal|refiner\w*|petroleum|gasoline|utilities|energía|petróleo|pétrole)\b|énergie|électricité/i,
    stocks: /\b(shares?|stocks?|equities|equity markets?|earnings|wall street|nasdaq|s&p|dow jones|ipos?|ftse|dax|cac|stoxx|topix|tsx|ibovespa|nikkei|sensex|nifty|asx|hang seng|stoxx|bourse|bolsa|acciones)\b/i,
    forex: /\b(forex|fx|foreign exchange|currenc\w*|dollars?|sterling|pounds?|euros?|yen|yuan|franc|peso|rupee|usd|gbp|eur|jpy|eurusd|usdjpy|gbpusd|divisas?|devises?)\b/i,
    crypto: /\b(crypto\w*|bitcoin|btc|ether(?:eum)?|eth|stablecoins?|blockchain|solana|xrp|tokens?|coinbase|binance|criptomonedas?)\b/i,
    commodities: /\b(commodit\w*|gold|silver|oil|crude|brent|wti|copper|wheat|corn|metals?|natural gas|opec|bullion|oro|plata|petróleo|pétrole)\b/i,
    world: /\b(global|world|international|war|geopolitic\w*|trade|diploma\w*|united nations|nato|sanctions?|summit|humanitarian|ceasefire|treaty|embassy|foreign minister|china|russia|iran|israel|ukraine|india|asia|europe|africa|middle east|monde|mundo|guerre|guerra)\b/i
  };
  subjects.markets=subjects.stocks;
  subjects.macro=subjects.economics;
  const business=/\b(business\w*|compan(?:y|ies)|ceos?|profits?|revenue|startups?|corporate|markets?|exports?|imports?|trade deals?|sales|entreprises?|empresas?)\b/i;
  const commentary=/\b(opinion|commentary|editorial|op-ed|columns?|analysis|outlook for|perspective|my view|guest essay|explainer|explained|case (?:for|against)|why|how(?![ -]to\b)|should|what .+ (?:means?|teach(?:es)?|signals?|reveals?|tells?)|opinión|análisis|analyse|avis|tribune)\b/i;
  function matchesTopic(item,desk,opinion=false) {
    const title=String(item?.title||'').trim();
    if(!title)return false;
    const analysis=opinion || desk==='opinion' || desk==='analysis';
    if(analysis && !commentary.test(title) && !/^(analysis|opinion|commentary|editorial|guest-essay)$/i.test(item.editorialType||''))return false;
    if(desk==='culture' && opinion)return accepts(item,desk);
    if(!analysis && !subjects[desk])return accepts(item,desk);
    if(subjectFamily(title) && !/\b(earnings|ipo|acquisition|broadcast rights|revenue|shares|sponsorship|merger)\b/i.test(title))return false;
    if(desk==='opinion'||desk==='analysis')return business.test(title)||Object.values(subjects).some(rx=>rx.test(title)&&rx!==subjects.world);
    // An event interrupted by a blackout can be about the event alone.
    // Keep outage coverage when the headline discusses the system or its users.
    if(desk==='energy' && /\b(power outages?|blackouts?)\b/i.test(title)
      && /\b(grids?|utilities|service|customers?|homes?|households?|residents?|infrastructure|transmission|substations?|restor\w*|widespread|nationwide)\b/i.test(title))return true;
    if(desk==='industries' && opinion && business.test(title))return true;
    return subjects[desk]?.test(title) || false;
  }

  // Desks whose context photographs come from the FYNX finance and business library.
  const PHOTO_FAMILIES = new Set(['business']);
  /** May a finance/business context photo illustrate this story on this desk? */
  function mayUseFinancePhoto(item, desk) {
    const family = familyOf(desk);
    if (family && !PHOTO_FAMILIES.has(family)) return false;
    return !subjectFamily(item);
  }
  const LABELS = {sports:'Sports', 'real-estate':'Real Estate', earth:'Earth & Science', health:'Health', culture:'Life & Arts', 'personal-finance':'Personal Finance', local:'Local News', business:'Business'};
  function deskLabel(desk) {
    const entry = root.FynxSections?.desks?.[desk];
    if (entry?.label) return entry.label;
    return String(desk || '').split('-').map(w => w ? w[0].toUpperCase() + w.slice(1) : w).join(' ');
  }
  /** A typographic stand-in when no verified story photo exists: never a stock photo from another subject. */
  function sectionTile(doc, desk, item) {
    const family = familyOf(desk) || subjectFamily(item) || 'business';
    const tile = doc.createElement('span');
    tile.className = 'fx-section-tile fx-section-tile-' + family;
    tile.dataset.sectionTile = desk || family;
    tile.setAttribute('role', 'img');
    const label = deskLabel(desk) || LABELS[family];
    tile.setAttribute('aria-label', label + ' coverage · no publisher photo available');
    const kicker = doc.createElement('span'); kicker.className = 'fx-section-tile-kicker'; kicker.textContent = 'FYNX ' + (LABELS[family] || '');
    const name = doc.createElement('span'); name.className = 'fx-section-tile-name'; name.textContent = label;
    tile.append(kicker, name);
    if (!doc.getElementById('fx-section-tile-style')) {
      const st = doc.createElement('style'); st.id = 'fx-section-tile-style';
      st.textContent = '.fx-section-tile{position:absolute;inset:0;container-type:inline-size;display:flex;flex-direction:column;justify-content:flex-end;gap:4px;padding:14px 16px;background:#0b0b0b;color:#fff;overflow:hidden;font-family:Inter,Arial,sans-serif}'
        + '.fx-section-tile::before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(135deg,rgba(255,255,255,.06) 0 1px,transparent 1px 14px);pointer-events:none}'
        + '.fx-section-tile-kicker{position:relative;font:800 10px/1.2 Inter,Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;opacity:.7}'
        + '.fx-section-tile-name{position:relative;max-width:100%;font:800 clamp(13px,10cqi,34px)/1.05 Inter,Arial,sans-serif;letter-spacing:-.02em;overflow-wrap:anywhere}'
        + '.fx-thumb .fx-section-tile{padding:6px 8px}.fx-thumb .fx-section-tile-kicker{display:none}.fx-thumb .fx-section-tile-name{font-size:11px;letter-spacing:.04em;text-transform:uppercase}'
        + 'html[data-theme=light] .fx-section-tile,body:not(.dark-mode) .newsroom-main .fx-section-tile{background:#111}';
      doc.head.append(st);
    }
    return tile;
  }
  const api = Object.freeze({FAMILIES, DESKS, OFF_TOPIC, CONTEXT, evaluate, accepts, matchesTopic, familyOf, subjectFamily, mayUseFinancePhoto, sectionTile, deskLabel,
    rules: () => ({version:1, families:FAMILIES, offTopic:OFF_TOPIC, context:CONTEXT, desks:DESKS})});
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FynxRelevance = api;
})(typeof window === 'undefined' ? globalThis : window);
