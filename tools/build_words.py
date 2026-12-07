#!/usr/bin/env python3
"""Build the per-letter word files in public/words/ from two open sources.

Sources (downloaded on demand into tools/.cache/, pinned to fixed commits and
checked against SHA-256 sums, so every build produces the same word files):
  * enz/german-wordlist (CC0): which words are valid, with correct capitalisation.
  * hermitdave/FrequencyWords, de_full 2018 (CC BY-SA 4.0): how common a word is.

public/words/ is not tracked in git: `npm run build` runs this script first.
To update a source, change its commit and checksum below.

Output: public/words/<letter>.json for a..z, each
  {"w": ["Abend", ...], "t": "1243..."}
where t[i] is the rarity tier of w[i]:
  1 = everyday, 2 = common, 3 = uncommon, 4 = rare / not in the frequency list.
Words starting with Ä/Ö/Ü are filed under A/O/U.

Usage: python3 tools/build_words.py [--if-missing]
  --if-missing  do nothing if public/words/ is already complete (used by `npm run dev`)
"""

import hashlib
import json
import math
import re
import sys
import urllib.request
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "tools" / ".cache"
OUT = ROOT / "public" / "words"

WORDS = (
    "https://raw.githubusercontent.com/enz/german-wordlist/"
    "1071d87d9535b57b80ec076c699f2578a28ee9dc/words",
    "20095928ca70974fb5d86e44f10181cee16e2831b0d4b1a4ddd12c261aebc5e9",
)
FREQ = (
    "https://raw.githubusercontent.com/hermitdave/FrequencyWords/"
    "525f9b560de45753a5ea01069454e72e9aa541c6/content/2018/de/de_full.txt",
    "a5fc13f4efaaf70fd9226d11295fd3cd4c2264852ee1fad22c0abaf64acec8dc",
)

VALID = re.compile(r"^[a-zäöüßA-ZÄÖÜ][a-zäöüß]+$")  # no hyphens, digits, ALLCAPS
FOLD = {"ä": "a", "ö": "o", "ü": "u"}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def fetch(source: tuple[str, str], name: str) -> Path:
    url, checksum = source
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / name
    if not path.exists() or sha256(path) != checksum:
        print(f"downloading {url}")
        urllib.request.urlretrieve(url, path)
        if sha256(path) != checksum:
            path.unlink()
            raise SystemExit(f"checksum mismatch for {url}")
    return path


def zipf_tiers(freq_path: Path) -> dict[str, int]:
    counts: dict[str, int] = {}
    total = 0
    with freq_path.open(encoding="utf-8") as f:
        for line in f:
            parts = line.split()
            if len(parts) != 2:
                continue
            word, n = parts[0], int(parts[1])
            total += n
            if word not in counts:
                counts[word] = n
    tiers = {}
    for word, n in counts.items():
        zipf = math.log10(n / total * 1e9)  # occurrences per billion words, log scale
        if zipf >= 4.0:
            tiers[word] = 1
        elif zipf >= 3.0:
            tiers[word] = 2
        elif zipf >= 2.0:
            tiers[word] = 3
        # rarer than that: tier 4, same as not listed
    return tiers


def main() -> None:
    if "--if-missing" in sys.argv[1:] and all(
        (OUT / f"{c}.json").exists() for c in "abcdefghijklmnopqrstuvwxyz"
    ):
        return
    words_path = fetch(WORDS, "german-wordlist.txt")
    freq_path = fetch(FREQ, "de_full.txt")
    tiers = zipf_tiers(freq_path)

    buckets: dict[str, dict[str, int]] = defaultdict(dict)
    with words_path.open(encoding="utf-8") as f:
        for line in f:
            word = line.strip()
            if len(word) < 3 or not VALID.match(word):
                continue
            key = word.lower()
            first = FOLD.get(key[0], key[0])
            if first == "ß":
                continue
            buckets[first].setdefault(word, tiers.get(key, 4))

    OUT.mkdir(parents=True, exist_ok=True)
    for letter in sorted(buckets):
        # Keep one spelling per lower-case form ("Essen"/"essen"): the capitalised
        # one, which sorts first among equal lower-case keys.
        seen = set()
        words, tier_str = [], []
        for word in sorted(buckets[letter], key=lambda w: (w.lower(), w)):
            key = word.lower()
            if key in seen:
                continue
            seen.add(key)
            words.append(word)
            tier_str.append(str(buckets[letter][word]))
        data = {"w": words, "t": "".join(tier_str)}
        (OUT / f"{letter}.json").write_text(
            json.dumps(data, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        hist = {t: tier_str.count(t) for t in "1234"}
        print(f"{letter}: {len(words):6d} words  tiers {hist}")


if __name__ == "__main__":
    main()
