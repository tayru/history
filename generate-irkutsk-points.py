"""Find candidate locations in the OSM building extract, then export reviewed matches.
Run from the root of the repository. Requires osmium and shapely."""

import gzip
import hashlib
import json
import math
import re
import sys
from collections import defaultdict
from pathlib import Path

import osmium as osm
from shapely.geometry import Point, Polygon


def load(path):
    return json.loads(
        gzip.decompress(path.read_bytes())
        if path.suffix == ".gz"
        else path.read_text(encoding="utf-8")
    )


def norm(text):
    return re.sub(r"\s+", " ", text.strip().lower().replace("ё", "е")).strip()


def street(text):
    name = norm(re.sub(r"\b(улица|переулок|ул\.|пер\.)(\s+|$)", "", norm(text)))
    return {
        "с. разина": "степана разина",
        "с. перовской": "софьи перовской",
        "горького": "максима горького",
    }.get(name, name)


root = Path("data/empire")
base = load(root / "38.gz")
facts = load(root / "details.json.gz")
added = load(root / "point-expansion.json")
excluded = {r["reg"] for r in load(Path("data/coordinate-review.json"))}
rows = defaultdict(list)
for reg, title, year, address, pt, *_ in base:
    if pt or facts[reg].get("pt") or facts[reg].get("approx") or reg in excluded:
        continue
    a = norm(address or "")
    m = re.search(
        r"(?:^|,\s*)(?:г\.|город|село|с\.|деревня|поселок|рабочий поселок|п\.)\s+([^,]+),\s*((?:улица|переулок|ул\.|пер\.)\s+[^,]+),\s*(?:дом |д\. |здание |строение )?(\d+\s*[а-я]?)$",
        a,
    )
    if not m:
        continue
    place, st, h = m.groups()
    rows[(street(st), h.replace(" ", ""))].append((place, reg, title, address))
source = Path(sys.argv[1])
print("sha256", hashlib.sha256(source.read_bytes()).hexdigest(), flush=True)
places = []
for node in osm.FileProcessor(source, osm.osm.NODE).with_filter(osm.filter.KeyFilter("place")):
    if node.tags.get("place") in (
        "city",
        "town",
        "village",
        "hamlet",
        "isolated_dwelling",
    ) and node.tags.get("name"):
        places.append((norm(node.tags["name"]), node.location.lon, node.location.lat))
matches = defaultdict(list)
for w in (
    osm.FileProcessor(source)
    .with_locations()
    .with_filter(osm.filter.EntityFilter(osm.osm.WAY))
    .with_filter(osm.filter.KeyFilter("addr:housenumber"))
):
    if not (w.is_closed() and w.tags.get("building") and w.tags.get("addr:street")):
        continue
    key = street(w.tags["addr:street"]), norm(w.tags["addr:housenumber"]).replace(" ", "")
    if key not in rows:
        continue
    if not all(n.location.valid() for n in w.nodes):
        continue
    poly = Polygon((n.lon, n.lat) for n in w.nodes)
    if poly.is_empty or not poly.is_valid:
        continue
    pt = poly.representative_point()
    x, y = pt.x, pt.y
    if not poly.contains(Point(round(x, 5), round(y, 5))):
        continue
    near = min(places, key=lambda p: (0.6 * (p[1] - x)) ** 2 + (p[2] - y) ** 2)
    d = 111 * math.hypot((near[1] - x) * math.cos(math.radians(y)), near[2] - y)
    city = norm(w.tags.get("addr:city", ""))
    for place, reg, title, address in rows[key]:
        if city and city != place:
            continue
        if near[0] != place or d > 4:
            continue
        if bool(re.search(r"\b(пер\.|переулок)", norm(address))) != (
            "переулок" in norm(w.tags["addr:street"])
        ):
            continue
        matches[reg].append(
            [
                w.id,
                w.version,
                [round(x, 5), round(y, 5)],
                dict(w.tags),
                title,
                address,
                near[0],
                round(d, 2),
            ]
        )

# Approved after checking the registry, building attributes and address collisions.
# Registry number -> (OSM way, version). © OpenStreetMap contributors, ODbL 1.0.
approved = {
    "381710921620015": (103155583, 3),  # иркутск, улица Марата, 34
    "382111366930005": (80238976, 6),  # иркутск, улица Чкалова, 7
    "381710921480015": (80927137, 4),  # иркутск, улица Сурикова, 22А
    "382111366810005": (311475891, 3),  # киренск, улица Зайцева, 1
    "382311395990005": (1154741366, 2),  # оек, Коммунистическая улица, 15
    "382311395930005": (1155010327, 2),  # оек, улица Кирова, 195
    "382311395700005": (1154741841, 2),  # оек, улица Кирова, 68
    "382311395100005": (1026357894, 2),  # хомутово, Колхозная улица, 22
    "382311395610005": (1026357788, 2),  # хомутово, Партизанская улица, 12
    "382311395140005": (1034729924, 3),  # тайшет, улица Ленина, 101
    "382311396850005": (1026357811, 2),  # хомутово, Колхозная улица, 29
    "382311399670005": (1026614148, 2),  # куда, улица Ленина, 26
    "382311399710005": (1154695650, 2),  # оек, улица Кирова, 64
    "382311399720005": (1154999309, 2),  # оек, улица Кирова, 157
    "382311399740005": (1154999250, 2),  # оек, улица Кирова, 136
    "382311399820005": (1514370538, 1),  # усть-балей, Пионерский переулок, 11
    "382411408060005": (902652399, 2),  # нижнеудинск, улица Кашика, 152
    "382411411730004": (927470609, 2),  # введенщина, улица Мира, 64
    "382411411760004": (885160665, 3),  # введенщина, улица Мира, 35
    "382411411740004": (707972920, 1),  # олха, Заречная улица, 11
    "382411411920004": (1007594268, 2),  # максимовщина, Советская улица, 5
    "382411412550004": (1026613758, 2),  # куда, улица Ленина, 9
    "382411416030004": (701412761, 2),  # нижнеудинск, улица Сбитнева, 73
    "382411422460004": (1154999304, 2),  # оек, улица Кирова, 155
    "382511439880005": (830618278, 4),  # иркутск, улица Марата, 62
    "381710829070006": (674839271, 3),  # иркутск, улица Франк-Каменецкого, 25
    "382511440300005": (129387443, 1),  # иркутск, улица Сухэ-Батора, 14
    "382411412590005": (1007593940, 2),  # максимовщина, Заречная улица, 20
    "382311395270005": (1016811828, 2),  # грановщина, улица Загоскина, 68
    "382511439970005": (132395506, 4),  # иркутск, Профсоюзная улица, 19
    "382311395120004": (1221523990, 1),  # тайшет, Северовокзальная улица, 15
    "382311395130004": (454656878, 4),  # тайшет, Северовокзальная улица, 1
    "382511440220005": (129207356, 3),  # иркутск, улица Степана Разина, 34
    "382311399750005": (1154695649, 2),  # оек, улица Кирова, 66
    "382411418280004": (326262021, 2),  # усть-балей, Ангарская улица, 2
    "382311399630005": (1016811860, 2),  # грановщина, улица Загоскина, 42А
    "382111367060005": (243286190, 1),  # иркутск, улица Свердлова, 17
    "382411422710005": (132994072, 3),  # иркутск, улица Свердлова, 45
    "382511439860005": (129207327, 1),  # иркутск, улица Марата, 44
    "382511440330005": (133241734, 2),  # иркутск, улица Ударника, 3
    "382111366500005": (130010056, 2),  # иркутск, улица Сухэ-Батора, 16
    "382511439960005": (129903987, 4),  # иркутск, Пионерский переулок, 2
    "382511440270005": (132994089, 6),  # иркутск, улица Свердлова, 41
    "381610617820005": (136468060, 6),  # иркутск, Напольная улица, 3
    "381710866880005": (654871929, 1),  # иркутск, Красноказачья улица, 11
    "381710867030005": (673732721, 1),  # иркутск, улица Николаева, 4
    "381610676310005": (130638314, 3),  # иркутск, улица Тимирязева, 38
    "381711281850005": (130638319, 5),  # иркутск, Партизанская улица, 13Б
    "381610617890005": (655841537, 1),  # иркутск, Латвийская улица, 7
    "382511439350065": (610259448, 2),  # нижнеудинск, Иркутский переулок, 15
    "382511439350095": (902969720, 2),  # нижнеудинск, Армейская улица, 2
    "382311395020004": (454656885, 2),  # тайшет, Северовокзальная улица, 16
    "382411429850005": (544189721, 2),  # черемхово, Первомайская улица, 174
    "381710829020005": (132994093, 2),  # иркутск, Пролетарская улица, 5
    "381711282660005": (103155489, 3),  # иркутск, улица Горького, 19
    "382411422590005": (673732731, 1),  # иркутск, улица Николаева, 21
}


def export(matches):
    occupied = {tuple(p) for reg, _, _, _, pt, *_ in base if (p := pt or facts[reg].get("pt"))}
    occupied.update(tuple(e["pt"]) for e in added.values() if e.get("source") != "osm")
    out = {}
    for reg, (wid, version) in approved.items():
        (rec,) = matches[reg]
        w, v, pt, _tags, _title, _address, p, _d = rec
        if (
            w != wid
            or version != v
            or tuple(pt) in occupied
            or (reg in added and added[reg]["source"] != "osm")
        ):
            raise ValueError(f"Проверить заново {reg}")
        if not any(t.startswith("Памятник градостроительства") for t in facts[reg]["types"]):
            raise ValueError(f"Недопустимый тип объекта {reg}")
        occupied.add(tuple(pt))
        out[reg] = {
            "pt": pt,
            "region": "38",
            "ref": facts[reg]["ref"],
            "checked": "2026-12-19",
            "source": "osm",
            "revision": f"https://www.openstreetmap.org/way/{w}/history/{v}",
            "match": "building-address",
            "approx": True,
            "attribution": "© OpenStreetMap contributors",
            "licence": "https://www.openstreetmap.org/copyright",
        }
    Path(sys.argv[2]).write_text(
        json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(len(out), "приблизительных адресных ориентиров")


export(matches)
