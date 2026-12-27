"""Build compact, attributed metadata feeds from GDELT GKG 2.1 public archives.

No scraping or publisher photos, body text or summaries. Skip records that
lack an explicit publisher timestamp. Retain the prior snapshot on outages.
"""
import argparse
import datetime as dt
import hashlib
import html
import io
import json
import re
import urllib.parse
import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CREDIT = "https://www.gdeltproject.org/"
UTC = dt.timezone.utc
FORMAT = "%Y%m%d%H%M%S"
NOW = dt.datetime.now(UTC)
ALIASES = {
    "sports": "soccer american-football basketball baseball tennis golf hockey boxing mma formula-1 cricket olympics college-sports international-sports motorsport wnba athletics cycling",
    "real-estate": "housing-market residential commercial-real-estate luxury-real-estate international-real-estate mortgage-rates renting property-investment construction real-estate-companies reits housing-analysis",
    "earth": "climate natural-wonders climate-solutions green-living oceans wildlife natural-disasters environmental-research earth-documentaries",
    "health": "medical-research nutrition fitness mental-health healthcare-industry public-health",
    "culture": "arts entertainment books music movies",
    "life-arts": "culture lifestyle style travel food architecture design",
    "weekend": "travel food books movies music arts",
    "personal-finance": "saving banking credit-cards credit-scores taxes retirement insurance investing debt financial-education",
    "businessweek": "business economics markets finance industries technology",
    "daily-edition": "world politics businessweek science sports health culture",
    "weekly-edition": "daily-edition",
    "all": "businessweek forex commodities crypto",
    "stocks": "markets", "analysis": "opinion", "macro": "economics"
}


def compile_rules():
    lines = (ROOT / 'news-topics.txt').read_text().strip().splitlines()
    rules = dict(line.split(': ', 1) for line in lines if line)
    return {k: re.compile(r'(?<!\w)(?:'+v+r')(?!\w)', re.I) for k, v in rules.items()}


RULES = compile_rules()

# Shared section relevance (assets/js/content-relevance.js, exported to assets/data/content-relevance.json):
# an ambiguous keyword ("NBA", "FIA", "ICC") needs sports context, and finance-only headlines stay off
# sports, health, culture and science desks. The browser applies the same rules when it renders a desk.
RELEVANCE_FILE = ROOT.parent / 'assets' / 'data' / 'content-relevance.json'
RELEVANCE = json.loads(RELEVANCE_FILE.read_text()) if RELEVANCE_FILE.is_file() else None
_RX = {}


def _rx(source):
    if not source:
        return None
    if source not in _RX:
        _RX[source] = re.compile(r'(?:^|(?<=[^\w]))(?:' + source + r')(?=$|[^\w])', re.I)
    return _RX[source]


def _family(desk):
    for family, desks in (RELEVANCE or {}).get('families', {}).items():
        if desk in desks:
            return family
    return None


def relevant(title, desk):
    """Python twin of FynxRelevance.evaluate(...).accepted (see scripts/test-content-relevance.cjs)."""
    if not RELEVANCE:
        return True
    desks, family = RELEVANCE['desks'], _family(desk)
    rules, off = desks.get(desk), RELEVANCE['offTopic'].get(family or '')
    if not rules and not off:
        return True
    strong = rules and rules.get('strong') and _rx(rules['strong']).search(title)
    if rules and rules.get('veto') and _rx(rules['veto']).search(title):
        return False
    if desk == 'sports' and not strong:
        for child in RELEVANCE['families']['sports']:
            if child != 'sports' and desks.get(child, {}).get('strong') and _rx(desks[child]['strong']).search(title) and relevant(title, child):
                return True
    if not strong and off:
        if any(_rx(bad).search(title) for bad in off):
            return False
    if strong:
        return True
    if not rules or (not rules.get('strong') and not rules.get('weak')):
        return True
    weak_source = '|'.join(desks[d]['weak'] for d in RELEVANCE['families']['sports'] if desks.get(d, {}).get('weak')) if desk == 'sports' else rules.get('weak')
    weak = weak_source and _rx(weak_source).search(title)
    if not weak:
        return False
    siblings = ''
    if family == 'sports':
        siblings = '|'.join(desks[d]['strong'] for d in RELEVANCE['families']['sports']
                            if d not in (desk, 'sports', 'sports-business', 'sports-investment', 'transfers', 'teams-players') and desks.get(d, {}).get('strong'))
    context = '|'.join(x for x in [rules.get('context'), RELEVANCE['context'].get(family or ''), siblings] if x)
    rest = title[:weak.start()] + ' ' + title[weak.end():]
    return bool((context and _rx(context).search(rest)) or _rx(weak_source).search(rest) or (rules.get('strong') and _rx(rules['strong']).search(rest)))
LOCAL = {
    'es': {
        'soccer': 'fútbol|liga|barcelona|real madrid|selección|mundial', 'basketball':'baloncesto|básquet',
        'sports':'deportes|deportistas|deportivo|partido|atletismo', 'tennis':'tenis|tenista',
        'finance':'financiera|banco|bolsa|inversión', 'economics':'economía|inflación|economía global',
        'politics':'gobierno|elecciones|partido político|política|ministro', 'world':'internacional|presidente',
        'health':'salud|médico|sanidad', 'technology':'tecnología', 'climate':'clima|medio ambiente',
        'science':'ciencia|estudio|científicos', 'real-estate':'inmobiliaria|vivienda|hipoteca',
        'movies':'cine|película','arts':'arte|cultura', 'music':'música|concierto','travel':'turismo|viajes'
    },
    'fr': {
        'soccer':'football|ligue|coupe du monde|psg|bleus', 'basketball':'basket', 'sports':'sport|sports|équipe|compétition',
        'finance':'banque|bourse|investissement', 'economics':'économie|inflation|économique',
        'politics':'gouvernement|élections|politique|ministre', 'world':'monde|président',
        'health':'santé|médical', 'technology':'technologie', 'climate':'climat|environnement',
        'science':'sciences|étude|chercheurs', 'real-estate':'immobilier|logement|loyer',
        'movies':'cinéma|film','arts':'art|culture', 'music':'musique|concert','travel':'tourisme|voyages'
    }
}


def promotion(title):
    return re.search((RELEVANCE or {}).get('promotion', r'\b(?:promo code|casino bonus|sponsored content|free spins?)\b'), title, re.I)


def classify(title, lang):
    if promotion(title):
        return set()
    if re.search(r"horoscopes?|zodiac|astrolog(?:y|ical)|tarot reading", title, re.I):
        return set()
    topics = {k for k, rule in RULES.items() if rule.search(title)}
    for k, pattern in LOCAL.get(lang, {}).items():
        if re.search(r'\b(?:'+pattern+r')\b', title, re.I):
            topics.add(k)
    if 'wildlife' in topics and (topics & set(ALIASES['sports'].split()) or
                                 re.search('detroit lions|chicago bears|bengals|sports|nfl|football', title, re.I)):
        topics.discard('wildlife')
    # Keep common false positives out of the corresponding subjects.
    for topic, pattern in {
        "commercial-real-estate":r"\b(?:box|post|met|police|home|foreign|patent|sheriff.s|tax) office\b|\b(?:brawl|stabbing|arrested|murder|shoplifting|car crash|skull fractured|drug bust)\b",
        "boxing":r"boxing day|unboxing|boxer (?:dog|puppy|shorts)",
        "tennis":r"swimming pool|bedrooms?|\b(?:villas?|mansion|cricket|kohli)\b|grand slam.{0,25}(?:mlb|baseball)|tennis shoes|table tennis",
        "medical-research":r"fundrais|charity|sponsor|donates?|donations|raises? (?:money|funds)|festival|benefit concert",
        "earth-documentaries":r"\b(?:football|touchdown|quarterback|nba|nfl|mlb|vs\.?|match highlights|film breakdown|week \d+)\b",
        "cricket":r"human ashes|ashes of |scattering|cremat|funeral|batteries|battery",
        "space":r"samsung galaxy|galaxy (?:s|a|z)\d|los angeles galaxy",
        "golf":r"golf cart|volkswagen",
        "construction":r"\b(?:app|ai|software|web|games?|android|ios|react|python|crypto|blockchain|tech|course)\b",
        "real-estate-companies":r"\b(?:app|ai|software|web|games?|android|ios|react|python|crypto|blockchain|tech|course)\b",
        "sports-investment":r"nightclub|\b4-h\b|youth club|school club|political|investment club",
        "environmental-research":r"climate of|immigration|\bICE\b(?! sheet| cap| shelf)",
        "climate":r"climate of|political climate|investment climate",
        "retirement":r"football|cricket|soccer|nba\b|nfl\b|sport|coach|tennis|retire[sd] from",
        "banking":r"bankrupt|riverbank|river bank|west bank|food bank",
        "insurance":r"premium (?:smartphone|vehicle|suv|fuel|car|watch)|premium economy",
        "travel":r"concert|singer|golf|tennis|basketball|cycling|pga|tour de france",
        "arts":r"martial arts|art of the deal",
    }.items():
        if topic in topics and re.search(pattern,title,re.I):
            topics.discard(topic)
    if 'sports-business' in topics and not re.search(r'sport|franchise|football|soccer|stadium|cup|squad|club|nba|nfl|league|team|cricket|baseball|olympic|fifa|player|athlete|athletic|mlb|f1|basketball|premier', title, re.I):
        topics.discard('sports-business')
    topics = {t for t in topics if relevant(title, t)}
    for group, children in ALIASES.items():
        if topics.intersection(children.split()):
            topics.add(group)
    return topics


# Local News desks (assets/js/local-news.js, exported to assets/data/local-cities.json): a headline that names the
# city or a place in its metro area, or a local publisher's headline that names the city's state or region.
LOCAL_FILE = ROOT.parent / 'assets' / 'data' / 'local-cities.json'
_LOCAL_RULES = json.loads(LOCAL_FILE.read_text()) if LOCAL_FILE.is_file() else {'cities': [], 'localTopics': ''}
# Named CITY_DESKS: LOCAL above holds the per-language local-desk patterns used by classify().
CITY_DESKS = _LOCAL_RULES['cities']


def _top_level(source):
    out, depth, start, i = [], 0, 0, 0
    while i < len(source):
        ch = source[i]
        if ch == '\\':
            i += 2
            continue
        if ch == '(':
            depth += 1
        elif ch == ')':
            depth -= 1
        elif ch == '|' and depth == 0:
            out.append(source[start:i])
            start = i + 1
        i += 1
    out.append(source[start:])
    return out


def _local_rx(source, case_sensitive=False):
    return re.compile(r'(?:^|(?<=[^\w]))(?:' + source + r')(?=$|[^\w])', 0 if case_sensitive else re.I) if source else None


# US states, countries and regions (assets/js/places.js) follow the same rules. A region holds its countries' stories.
PLACE_DESKS = _LOCAL_RULES.get('places', [])
STATE_DESKS = [p for p in PLACE_DESKS if p['kind'] == 'state']
PLACE_KEYS = [p['key'] for p in PLACE_DESKS]
PLACE_LIMIT = 200  # Stories kept per place and language; topic and city desks keep args.limit.
for _c in CITY_DESKS + PLACE_DESKS:
    _terms = _top_level(_c['strong'])
    _upper = [t for t in _terms if re.match(r"^[A-Z][A-Z.\-' ]+(?:\s\(|$)", t) or re.match(r'^[A-Z]{2,}', t)]
    _c['_lower'] = _local_rx('|'.join(t for t in _terms if t not in _upper))
    _c['_upper'] = _local_rx('|'.join(_upper), True)
    _c['_regional'] = _local_rx(_c.get('regional'))
    _c['_veto'] = _local_rx(_c.get('veto'))


_LOCAL_TOPICS = _local_rx(_LOCAL_RULES.get('localTopics'))
_SMALL = re.compile(r'^(?:of|the|and|&|de|la|el|on|at|for|in|a)$', re.I)


def local_headline(title):
    """Drop a trailing publisher name ("… – NBC Bay Area"), as FynxLocal.headline does."""
    text = re.sub(r'\s+', ' ', str(title or '')).strip()
    for _ in range(2):
        m = re.match(r'^(.{12,}?)\s+[–—|-]\s+([^–—|]{1,60})$', text)
        if not m:
            break
        tail = m.group(2).strip()
        words = tail.split(' ')
        if len(words) > 6 or re.search(r'[?!.:,]$', tail) or not all((w[:1].isupper() or w[:1].isdigit() or w[:1] in "&'’.(") or _SMALL.match(w) for w in words):
            break
        text = m.group(1).strip()
    return text


def local_cities(title, url):
    """Python twin of FynxLocal.evaluate(...).accepted (see scripts/test-local-news.cjs)."""
    title = local_headline(title)
    host = re.sub(r'^www\.', '', urllib.parse.urlsplit(url).hostname or '') if url else ''
    found = []
    for c in CITY_DESKS:
        if c['_veto'] and c['_veto'].search(title):
            continue
        if (c['_lower'] and c['_lower'].search(title)) or (c['_upper'] and c['_upper'].search(title)):
            found.append(c['id'])
            continue
        local = any(host == p or host.endswith('.' + p) for p in c['publishers'])
        if local and ((c['_regional'] and c['_regional'].search(title)) or (_LOCAL_TOPICS and _LOCAL_TOPICS.search(title))):
            found.append(c['id'])
    return found


def _names(title, place):
    return bool((place['_lower'] and place['_lower'].search(title)) or (place['_upper'] and place['_upper'].search(title)))


def local_places(title, url):
    """Python twin of FynxLocal.evaluate(...).accepted for states, countries and regions; returns their desk keys."""
    title = local_headline(title)
    host = re.sub(r'^www\.', '', urllib.parse.urlsplit(url).hostname or '') if url else ''
    named = {p['key'] for p in PLACE_DESKS if _names(title, p)}
    found = set()
    for p in PLACE_DESKS:
        key = p['key']
        if p['_veto'] and p['_veto'].search(title):
            continue
        if key in named or any(m in found for m in p.get('members', ())):
            found.add(key)
            continue
        if not any(host == x or host.endswith('.' + x) for x in p['publishers']):
            continue
        if any(s['key'] != key and s['key'] in named for s in STATE_DESKS):
            continue
        if (p['_regional'] and p['_regional'].search(title)) or (_LOCAL_TOPICS and _LOCAL_TOPICS.search(title)):
            found.add(key)
    return [k for k in PLACE_KEYS if k in found]


def place_pools(row, pools):
    """File one English story on every city, state, country and region desk it belongs to."""
    for city in local_cities(row[1], row[2]):
        pools['local-'+city].append(row)
        pools['local-news'].append(row)
    keys = local_places(row[1], row[2])
    for key in keys:
        pools[key].append(row)
    if any(k.startswith('state-') for k in keys):
        pools['local-news'].append(row)
    if any(not k.startswith('state-') for k in keys):
        pools['country-news'].append(row)


def articles(blob):
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        if len(archive.filelist) != 1 or archive.filelist[0].file_size > 220_000_000:
            raise ValueError('Unexpected archive size')
        with archive.open(archive.filelist[0]) as f:
            for line in f:
                cols = line.decode('utf8', 'replace').rstrip('\r\n').split('\t')
                if len(cols) != 27 or cols[2] != '1':
                    continue
                url, lang = cols[4], 'en'
                if cols[25]:
                    lang = {'spa':'es','fra':'fr','fre':'fr'}.get(cols[25][6:9])
                    if not lang:
                        continue
                matches = re.search('<PAGE_TITLE>([^<]+)</PAGE_TITLE>', cols[26])
                stamp = re.search(r'<PAGE_PRECISEPUBTIMESTAMP>(\d{14})</', cols[26])
                if not matches or not stamp or len(url)>1500:
                    continue
                title = ' '.join(html.unescape(matches[1]).split())
                if len(title)<20 or len(title)>300 or promotion(title) or re.search(r'[<>�]|price prediction|press release|buy now',title,re.I):
                    continue
                try:
                    u = urllib.parse.urlsplit(url)
                    if u.scheme!='https' or u.username or u.password or u.port or not u.hostname or not u.path.strip('/'):
                        continue
                    domain = re.sub(r'^www\.', '', u.hostname)
                    if not re.fullmatch(r'[a-z0-9.-]+\.[a-z]{2,}', domain) or domain != cols[3] and not domain.endswith('.'+cols[3]):
                        continue
                    date = dt.datetime.strptime(stamp[1],FORMAT).replace(tzinfo=UTC)
                    if date > NOW or NOW-date>dt.timedelta(days=366):
                        continue
                except ValueError:
                    continue
                yield [date.isoformat().replace('+00:00','Z'),title,url.split('#')[0],lang]


def download(name):
    url = 'https://data.gdeltproject.org/gdeltv2/'+name
    # curl uses the platform trust store on macOS and GitHub Linux runners.
    data = subprocess.run(['curl','-fsS','--proto','=https','--max-time','18',
                           '--max-filesize','24000000','-A',
                           'FYNXFinanceWorld/1.0 (+https://www.fynxfinanceworld.com/contact)',
                           url],check=True,capture_output=True,timeout=22).stdout
    if len(data)>24_000_000:
        raise ValueError('Oversize archive')
    return data


def select(records, limit):
    counts, seen, result = {}, set(), []
    for date,title,url,lang in sorted(records,reverse=True):
        if date < (NOW-dt.timedelta(days=366)).isoformat() or counts.get(lang,0) >= limit:
            continue
        # One agency story often runs under several mastheads ("… | The Advocate"). Keep the newest copy.
        key = re.sub(r'\W+', '', local_headline(title).casefold())
        if url in seen or key in seen:
            continue
        seen.update((url,key))
        counts[lang] = counts.get(lang,0)+1
        result.append([date,title,url,lang,hashlib.sha256(url.encode()).hexdigest()])
    return result


def build(args):
    pools={k:[] for k in [*RULES,*ALIASES,*('local-'+c['id'] for c in CITY_DESKS),*(['local-news'] if CITY_DESKS else []),*PLACE_KEYS,*(['country-news'] if PLACE_KEYS else [])]}
    if args.source:
        files=sorted(args.source.glob('*.gkg.csv.zip'))
    else:
        files=[]
        # International and English files are published at different times.
        for index,ext in [('lastupdate.txt',''),('lastupdate-translation.txt','.translation')]:
            try:
                manifest=download(index).decode('ascii')
                match=re.search(r'/(\d{14})'+re.escape(ext)+r'\.gkg\.csv\.zip',manifest)
                if not match:
                    raise ValueError('No GKG file listed')
                latest=dt.datetime.strptime(match[1], FORMAT)
                files.extend((latest-dt.timedelta(minutes=i*15)).strftime(FORMAT)+ext+'.gkg.csv.zip' for i in range(4))
                # Gradually widen sparse desks without a burst of archive requests.
                # Rotate older time slots across runs while keeping each refresh bounded.
                if not ext:
                    slot = int(latest.replace(tzinfo=UTC).timestamp()) // 1800
                    older = latest - dt.timedelta(days=1 + slot % 30, minutes=15 * ((slot // 30) % 96))
                    files.append(older.strftime(FORMAT)+'.gkg.csv.zip')
            except (OSError,ValueError,subprocess.SubprocessError) as e:
                print('Index unavailable',index,str(e))
    n=0
    for file in files:
        try:
            for row in articles(file.read_bytes() if args.source else download(file)):
                for topic in classify(row[1],row[3]):
                    pools[topic].append(row)
                if row[3] == 'en':
                    place_pools(row, pools)
                n+=1
        except (OSError,ValueError,zipfile.BadZipFile,subprocess.SubprocessError) as e:
            print('Unavailable',str(file), e.stderr.decode('utf8','replace')[:120] if isinstance(e,subprocess.CalledProcessError) else str(e))
    if not n:
        raise RuntimeError('No new records with publication dates')
    args.out.mkdir(exist_ok=True,parents=True)
    stamp=NOW.isoformat(timespec='seconds').replace('+00:00','Z')
    seed={}
    search={}
    if not args.seed:
        base=json.loads((ROOT/'news-seed.json').read_text())
        if PLACE_KEYS and not (args.previous and (args.previous/'news-country-news.json').is_file()):
            # First run with place desks: file the stories already published on the other desks, once.
            known={tuple(r[:4]) for r in base['reports']}
            for file in (args.previous.glob('news-*.json') if args.previous else []):
                if file.name!='news-search-index.json':
                    known.update(tuple(r[:4]) for r in json.loads(file.read_text())['reports'])
            for row in known:
                if row[3]=='en':
                    place_pools(list(row), pools)
        # First run of a new topic: file the stories already published on the other desks, once.
        fresh=[k for k in [*RULES,'weekend'] if args.previous and any(args.previous.glob('news-*.json')) and not (args.previous/('news-'+k+'.json')).is_file()]
        if fresh:
            known={tuple(r[:4]) for file in args.previous.glob('news-*.json') if file.name!='news-search-index.json' for r in json.loads(file.read_text())['reports']}
            for row in known:
                for topic in classify(row[1],row[3]).intersection(fresh):
                    pools[topic].append(list(row))
    for desk,rows in pools.items():
        name='news-'+desk+'.json'
        if args.previous and (args.previous/name).is_file():
            rows.extend(r[:4] for r in json.loads((args.previous/name).read_text())['reports'])
        if not args.seed:
            rows.extend(base["reports"][idx] for idx in base["desks"].get(desk,[]))
        place=desk in PLACE_KEYS or desk=='country-news'
        records=select(rows,min(args.limit,PLACE_LIMIT) if place else args.limit)
        data={'source':CREDIT,'fetchedAt':stamp,'reports':records}
        for date,title,url,lang,digest in records:
            # Place desks repeat stories from every subject; the site search index keeps its topic and city coverage.
            if not place and date>=(NOW-dt.timedelta(days=7)).isoformat():
                search.setdefault(url,[date,title,url,lang,desk])
        if args.seed:
            seed[desk]=[x[:4] for x in records]
        else:
            (args.out/name).write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
        print(desk,len(records))
    if not args.seed:
        index={'source':CREDIT,'fetchedAt':stamp,'reports':sorted(search.values(),reverse=True)[:6000]}
        (args.out/'news-search-index.json').write_text(json.dumps(index,ensure_ascii=False,separators=(',',':'))+'\n')
    if args.seed:
        # Store each publisher record once. The site build emits small per-section files.
        registry,ids={},{}
        for desk,rows in seed.items():
            ids[desk]=[registry.setdefault(tuple(row),len(registry)) for row in rows]
        with (args.out/'news-seed.json').open('w') as f:
            json.dump({'source':CREDIT,'fetchedAt':stamp,'desks':ids,'reports':list(registry)},f,ensure_ascii=False,indent=1)
            f.write('\n')


if __name__ == '__main__':
    p=argparse.ArgumentParser()
    p.add_argument('out',type=Path)
    p.add_argument('--source',type=Path)
    p.add_argument('--previous',type=Path)
    p.add_argument('--limit',type=int,default=400)
    p.add_argument('--seed',action='store_true')
    build(p.parse_args())
