"""Rank Commons geosearch candidates for manual review. Never imports a photo.

Run python rank-photo-candidates.py --fetch after creating dist/atlas-photo-queue.csv
and a geosearch cache (place ID -> list of Commons geosearch results).
Without --fetch, only the local metadata cache is used.
"""
import argparse
import csv
import html
import json
import re
import time
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen


def normalize(text):
    return " ".join(re.findall(r"[а-яa-z0-9]+", html.unescape(
        re.sub("<[^>]*>", " ", text)).lower().replace("ё", "е")))


def fetch(ids):
    params = dict(action="query", format="json", prop="imageinfo|categories",
                  iiprop="extmetadata|sha1", cllimit=500, pageids="|".join(ids),
                  iiextmetadatafilter="Artist|ImageDescription|LicenseShortName|LicenseUrl|Restrictions")
    while True:
        req = Request("https://commons.wikimedia.org/w/api.php?" + urlencode(params),
                      headers={"User-Agent": "HistoryAtlasResearch/1.0 (https://github.com/tayru/history)"})
        with urlopen(req, timeout=30) as response:
            data = json.load(response)
        if "error" in data:
            raise RuntimeError(data["error"])
        yield from data["query"]["pages"].items()
        if "continue" not in data:
            break
        params.update(data["continue"])
        time.sleep(1)


def populate(ids, path):
    path.mkdir(parents=True, exist_ok=True)
    pending = sorted(i for i in ids if not (path / (i + ".json")).exists())
    for n in range(0, len(pending), 30):
        batch = {}
        for key, page in fetch(pending[n:n+30]):
            if key in batch:
                batch[key].setdefault("categories", []).extend(page.get("categories", []))
            else:
                batch[key] = page
        for key, page in batch.items():
            if key in ids:
                (path / (key + ".json")).write_text(json.dumps(page, ensure_ascii=False), encoding="utf8")
        print(n + len(batch), "/", len(pending), flush=True)
        time.sleep(1)


def rank(row, page):
    info = (page.get("imageinfo") or [{}])[0].get("extmetadata", {})
    text = normalize(" ".join([page.get("title", ""), info.get("ImageDescription", {}).get("value", "")]
                              + [c["title"] for c in page.get("categories", [])]))
    words = set(text.split())
    signals = []
    if row[0] in words:
        signals.append("номер объекта")
    if row[6] and row[6] in words:
        signals.append("ЕГРОКН")
    street, _, house = row[4].partition(",")
    tokens = set(normalize(street).split()) - {"улица", "ул", "переулок", "площадь", "проспект", "пер"}
    num = re.search(r"\d+[а-я]?", normalize(house))
    if num and any(t in words for t in tokens if len(t) > 3) and num[0] in words:
        signals.append("улица и номер")
    special = [t for t in normalize(row[1]).split() if len(t) >= 6 and t not in
               {"жилой", "братская", "могила", "здание", "церковь", "памятник", "усадьба", "котором"}]
    if any(t in words for t in special):
        signals.append("слово из названия")
    return " + ".join(signals), info.get("LicenseShortName", {}).get("value", "")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true")
    parser.add_argument("--geo", type=Path, default=Path("dist/more14.json"))
    parser.add_argument("--queue", type=Path, default=Path("dist/atlas-photo-queue.csv"))
    parser.add_argument("--cache", type=Path, default=Path("dist/candidate-meta"))
    parser.add_argument("--out", type=Path, default=Path("dist/photo-candidates.csv"))
    args = parser.parse_args()
    geo = json.loads(args.geo.read_text(encoding="utf-8-sig"))
    with args.queue.open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.reader(f, delimiter=";"))[1:]
    pairs = [(r, item) for r in rows for item in geo.get(r[0], [])]
    if args.fetch:
        populate({str(v["pageid"]) for _, v in pairs}, args.cache)
    results = []
    for r, v in pairs:
        key = str(int(v["pageid"]))
        path = args.cache / (key + ".json")
        page = json.loads(path.read_text(encoding="utf8")) if path.exists() else {}
        signals, license_name = rank(r, page)
        results.append((r[0], r[1], r[3], r[4], signals, v["dist"], v["title"], license_name,
                        "https://commons.wikimedia.org/?curid=" + key,
                        "Проверить объект и права" if page else "Нет метаданных"))
    results.sort(key=lambda r: ("ЕГРОКН" not in r[4] and "номер объекта" not in r[4],
                                "улица и номер" not in r[4], not r[4], r[5]))
    with args.out.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f, delimiter=";", quoting=csv.QUOTE_ALL)
        writer.writerow(["ID", "Название", "Город", "Адрес", "Совпадения", "Метры", "Файл",
                         "Заявленная лицензия", "Источник", "Статус"])
        for row in results:
            writer.writerow(["'" + s if isinstance(s, str) and s.lstrip().startswith(("=", "-", "+", "@"))
                              else s for s in row])


if __name__ == "__main__":
    main()
