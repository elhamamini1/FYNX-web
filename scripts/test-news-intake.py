"""Fixture-only GDELT regression. No writes, network, or real publications."""
import importlib.util
import io
import json
import os
from pathlib import Path
import zipfile

root = Path(os.environ.get('NEWS_BASE', Path(__file__).resolve().parents[1]))
spec = importlib.util.spec_from_file_location('collector', root / 'scripts/collect-news.py')
collector = importlib.util.module_from_spec(spec)
spec.loader.exec_module(collector)
titles = [
    'Casino operator reports record quarterly earnings',
    'Casino bonus for new players with free spins',
    'MLB Lockout Threatens 2027 Baseball Season',
    'MLB broadcast revenue at risk in lockout',
    'APTOPIX Federal Reserve Warsh',
    'Manufacturing output rises in December',
]
lines = []
for index, title in enumerate(titles):
    fields = [''] * 27
    fields[2:5] = ['1', 'publisher.example', f'https://publisher.example/article/{index}']
    stamp = collector.NOW.strftime(collector.FORMAT)
    fields[26] = f'<PAGE_TITLE>{title}</PAGE_TITLE><PAGE_PRECISEPUBTIMESTAMP>{stamp}</PAGE_PRECISEPUBTIMESTAMP>'
    lines.append('\t'.join(fields))
buffer = io.BytesIO()
with zipfile.ZipFile(buffer, 'w') as stream:
    stream.writestr('fixture.csv', '\n'.join(lines))
observed = [row[1] for row in collector.articles(buffer.getvalue())]
print(json.dumps({title: title in observed for title in titles}, indent=2))
assert observed == [title for i, title in enumerate(titles) if i != 1]
