"""Reduce the GeoNames cities5000.zip export to the weather search fields.

GeoNames data is licensed CC BY 4.0. Keep the attribution in world-weather.js.
https://download.geonames.org/export/dump/
"""
import argparse
import json
import zipfile
from pathlib import Path


def build(archive, target):
    places = []
    with zipfile.ZipFile(archive) as data, data.open("cities5000.txt") as source:
        for row in source:
            fields = row.decode("utf8").rstrip("\r\n").split("\t")
            name, ascii_name = fields[1:3]
            lat, lon = float(fields[4]), float(fields[5])
            if not name or not -90 <= lat <= 90 or not -180 <= lon <= 180:
                raise ValueError("Invalid city or coordinates")
            city = [name, ascii_name if name != ascii_name else "", fields[8],
                    fields[10], lat, lon, fields[17]]
            places.append((int(fields[14]), city))
    if not places:
        raise ValueError("No cities in the export")
    ordered = [city for _, city in sorted(places, reverse=True)]
    target.write_text(json.dumps(ordered, ensure_ascii=False, separators=(",", ":")) + "\n",
                      encoding="utf8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    build(args.archive, args.output)
