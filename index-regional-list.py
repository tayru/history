"""Index the November 2024 regional list by exact, unique register numbers.

Run from the repository root with PyMuPDF installed:
    python index-regional-list.py list.pdf dist/regional-list.json
This is a bibliographic index. One ensemble may span multiple rows or pages.
Never infer coordinates, names, protection status or construction dates from it.
"""
import argparse
import hashlib
import json
from collections import Counter, defaultdict
from pathlib import Path
import re

import pymupdf

DIGEST = "dd6cb31b722428b09b441921c486988d88d679a44e6c46e3a8a0830b40c901a6"


def index(data, records):
    if hashlib.sha256(data).hexdigest() != DIGEST:
        raise ValueError("Check columns, pagination and edition before re-indexing")
    seen = Counter(o.get("reg") for o in records)
    mentions = defaultdict(list)
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        for page in doc:
            words = page.get_text("words")
            positions = sorted(
                (bottom, int(word[:-1])) for x, _, _, bottom, word, *_ in words
                if 28 <= x <= 36 and re.fullmatch(r"\d{1,4}\.", word)
            )
            for x, _, _, bottom, reg, *_ in words:
                if not (390 <= x < 402 and re.fullmatch(r"\d{15}", reg)):
                    continue
                # Never borrow a position number from a previous page.
                pos = next((i for edge, i in reversed(positions) if edge <= bottom + 1), 0)
                mentions[reg].append([page.number + 1, pos])
    return {reg: refs[0] for reg, refs in sorted(mentions.items())
            if seen[reg] == 1 and len(refs) == 1 and refs[0][1]}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    catalog = []
    for stem in ("history", "region"):
        catalog.extend(json.loads(Path(f"data/{stem}.json").read_bytes())["catalog"])
    result = index(args.pdf.read_bytes(), catalog)
    args.output.write_text(json.dumps(result, separators=(",", ":")) + "\n", encoding="utf-8")
    print(len(result))
