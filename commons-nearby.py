"""Build a review queue, never a photo assignment. Python 3, stdlib only.

node build.mjs --web
python commons-nearby.py commonswiki-latest-geo_tags.sql.gz --radius 155 > nearby.tsv
The Wikimedia SQL dump is read as data. It is not executed.
"""
import argparse
import gzip
import json
import math
import re
from collections import defaultdict
from pathlib import Path

WEB = Path(__file__).parent / "dist" / "web"
ROW = re.compile(
    rb"\(\d+,(\d+),'earth',1,(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),"
)


def targets():
    html = (WEB / "index.html").read_text(encoding="utf-8")
    data = json.loads(html.split('id="data">', 1)[1].split("</script>", 1)[0])
    covered = set(data["empireMedia"])
    for item in data["bridge"]:
        if any(not photo.get("context") for photo in item.get("items", [])):
            covered.add(item.get("reg"))
    with gzip.open(WEB / "empire/all.gz", "rt", encoding="utf-8") as source:
        for record in json.load(source):
            if (record[0] not in covered and not record[8] and record[4]
                    and not record[9].get("photoSource")):
                yield record[0], *record[4]


def search(records, lines, radius=65):
    # Index the small target set. Multiple records may share a building.
    grid = defaultdict(list)
    for reg, lng, lat in records:
        scale = math.cos(math.radians(lat))
        dx = math.ceil(radius * 500 / (111300 * scale))
        dy = math.ceil(radius * 500 / 111300)
        for x in range(int(lng * 500) - dx, int(lng * 500) + dx + 1):
            for y in range(int(lat * 500) - dy, int(lat * 500) + dy + 1):
                grid[x, y].append((reg, lng, lat, scale))
    for line in lines:
        for match in ROW.finditer(line):
            page, lat, lng = match.groups()
            x, y = float(lng), float(lat)
            for reg, lon, latitude, scale in grid.get((int(x * 500), int(y * 500)), ()):
                distance = 111300 * math.hypot((lon - x) * scale, latitude - y)
                if distance <= radius:
                    yield reg, int(page), round(distance), x, y


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("dump", type=Path)
    cli.add_argument("--radius", type=int, default=65, help="search radius in metres (1–500)")
    args = cli.parse_args()
    if not 1 <= args.radius <= 500:
        cli.error("--radius must be between 1 and 500 metres")
    with gzip.open(args.dump, "rb") as rows:
        for hit in search(targets(), rows, args.radius):
            print(*hit, sep="\t")

