#!/usr/bin/env python3
"""Prepare FYNX's public business degree comparison from pinned College Scorecard ZIPs.

Run with Python 3, optionally passing a directory with the original ZIPs.
When updating the releases, verify all years, dollar bases, field definitions and
suppression codes in the FieldOfStudy_Cohort_Map and FieldOfStudy_Data_Dictionary
tabs at https://collegescorecard.ed.gov/files/CollegeScorecardDataDictionary.xlsx.
Update matching copy, tests and pins together.
"""
import csv
import hashlib
import io
import json
from pathlib import Path
import sys
import urllib.request
import zipfile

BASE = 'https://ed-public-download.scorecard.network/downloads/'
SOURCES = {
    'Institution': ('11022026', '4c31be45bb6defc17a972a8084a88d3d7ba4a4044884ea9529c03c7570a7305d'),
    'Field-of-Study': ('10152026', 'd42cd9ec5ffb4868e0f87f988fdbe10dc6c78adf427f9f6e5026a706d715be06')
}
STATES = set('AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split())
CREDENTIALS = {'3': 'bachelors', '5': 'masters'}
YEARS = [1, 4, 5, 7]
DESTINATION = Path(__file__).resolve().parents[1] / 'assets/data/business-schools.json'


def source_name(key):
    return f'Most-Recent-Cohorts-{key}_{SOURCES[key][0]}.zip'


def rows(key, cache, columns):
    name = source_name(key)
    if cache:
        data = (cache / name).read_bytes()
    else:
        with urllib.request.urlopen(BASE + name, timeout=90) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != SOURCES[key][1]:
        raise ValueError(f'Unexpected data release for {name}. Check the Scorecard dictionary before rebuilding.')
    with zipfile.ZipFile(io.BytesIO(data)) as z, z.open(f'Most-Recent-Cohorts-{key}.csv') as f:
        reader = csv.reader(io.TextIOWrapper(f, encoding='utf-8-sig', newline=''))
        header = next(reader)
        indices = [header.index(k) for k in columns]
        for row in reader:
            yield {k: row[i] for k, i in zip(columns, indices)}


def number(value):
    if value == 'PS':
        return 'PS'
    if value in ('NA', 'NULL', ''):
        return None
    if not value.isdecimal():
        raise ValueError('Unexpected numeric value ' + value)
    return int(value)


def prepare(cache=None):
    # Field-level outcomes are reported by six-digit OPE ID and may repeat for
    # several branch campuses. Use only the corresponding main location.
    identity = ['UNITID', 'OPEID6', 'MAIN']
    cols = identity + ['CURROPER', 'INSTNM', 'CITY', 'STABBR', 'CONTROL']
    schools = {(r['UNITID'], r['OPEID6']): r for r in rows('Institution', cache, cols)
               if r['CURROPER'] == '1' and r['MAIN'] == '1' and r['STABBR'] in STATES}
    measures = ['DEBT_ALL_STGP_EVAL_MDN', 'DEBT_ALL_STGP_EVAL_N']
    for year in YEARS:
        measures += [f'EARN_MDN_{year}YR', f'EARN_COUNT_WNE_{year}YR']
    columns = identity + ['CIPCODE', 'CIPDESC', 'CREDLEV'] + measures
    data = {'version': 1, 'cip': '5202', 'years': YEARS,
            'sources': [BASE + source_name(k) for k in SOURCES],
            'fields': ['UNITID', 'OPEID6', 'INSTNM', 'CITY', 'STABBR', 'CONTROL'] + measures,
            'masters': [], 'bachelors': []}
    seen = set()
    for row in rows('Field-of-Study', cache, columns):
        if row['MAIN'] != '1' or row['CIPCODE'] != data['cip'] or row['CREDLEV'] not in CREDENTIALS:
            continue
        school = schools.get((row['UNITID'], row['OPEID6']))
        if not school:
            continue
        group = CREDENTIALS[row['CREDLEV']]
        key = (group, row['OPEID6'])
        if key in seen or row['CIPDESC'] != 'Business Administration, Management and Operations.':
            raise ValueError(f'Unexpected program or duplicate outcome group {key}')
        seen.add(key)
        data[group].append([school[k] for k in data['fields'][:5]] +
                           [int(school['CONTROL'])] + [number(row[k]) for k in measures])
    for degree in CREDENTIALS.values():
        data[degree].sort(key=lambda r: (r[2].casefold(), r[0]))
        if len(data[degree]) < 500:
            raise ValueError('Incomplete field-of-study file')
        print(degree, len(data[degree]), 'records,', sum(isinstance(r[10], int) for r in data[degree]), 'year-four medians')
    return data


if __name__ == '__main__':
    snapshot = prepare(Path(sys.argv[1]) if len(sys.argv) > 1 else None)
    DESTINATION.write_text(json.dumps(snapshot, separators=(',', ':'), ensure_ascii=False) + '\n', encoding='utf-8')
